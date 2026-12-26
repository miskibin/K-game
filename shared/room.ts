import { Bot } from './bot.ts';
import { CFG } from './config.ts';
import { CHOICE, HOMES, type MapId } from './map.ts';
import { Sim } from './sim.ts';
import { Siege } from './siege.ts';
import { Warlord } from './warlord.ts';
import type { Chair, ClientMsg, GameMode, Land, Level, Look, Lord, Realm, ServerMsg, Side, Skill } from './types.ts';

/** `table`: people over the network. `solo`: one person and bots, inside the page. */
export type RoomKind = 'table' | 'solo' | 'tutorial';
interface Seat extends Omit<Chair, 'online'> { token: string; send: ((m: ServerMsg) => void) | null; goneAt: number }
export const plain = (skin: number): Look => ({ skin, trim: 0, hair: 0, extra: 0, queen: false });
const isSkill = (k: string): k is Skill => k === 'easy' || k === 'normal' || k === 'hard', isBot = (s: Seat): s is Seat & { kind: Skill } => isSkill(s.kind);
/** Bots at one table have different manners unless somebody wants it otherwise. */
const LORDS: Lord[] = ['gromislaw', 'baron', 'gromislaw', 'baron'];
const NAMES = ['Bot', 'Bot Bolko', 'Bot Mieszko', 'Bot Dobrawa'];

/** One table with four chairs. Runs on the server, and in the browser for solo play. */
export class Room {
  seats: Seat[] = [0, 1, 2, 3].map((i) => this.empty(i, i < 2 ? 'open' : 'closed'));
  phase: 'lobby' | 'play' | 'end' = 'lobby';
  sim: Sim | null = null;
  /** Which side each seat plays, or -1. Moves on with every rematch, so that everybody gets every corner. */
  private sideOf: number[] = [-1, -1, -1, -1]; private rounds = 0;
  private bots: { mind: Bot | Warlord; side: Side }[] = [];
  /** Which game is played here. The host may change it between matches. */
  game: GameMode = 'hoods';
  /** Where the stronghold mode is played. What does not fit the number of kingdoms gives way to the usual land. */
  land: Land = 'realm';
  private chosen(n: number): MapId { const all = CHOICE[n > 2 ? 1 : 0]; return this.land === 'any' ? all[Math.floor(Math.random() * all.length)] : all.includes(this.land) ? this.land : all[0]; }
  private pausedLeft: number | null = null; private realms: Realm[] = [];
  emptySince = 0;
  readonly code: string;
  readonly kind: RoomKind;
  private now: () => number;
  static readonly SEAT_HOLD = 60;

  constructor(code: string, kind: RoomKind = 'table', now: () => number = () => Date.now() / 1000) {
    this.code = code; this.kind = kind; this.now = now; this.emptySince = now();
    if (kind !== 'table') { this.sit(1, 'easy'); if (kind === 'tutorial') this.seats[1].name = 'Mistrz kaptura'; }
  }
  private empty(i: number, kind: 'open' | 'closed'): Seat { return { kind, lord: LORDS[i], name: '', look: plain(i), ready: false, level: 'even', team: i, token: '', send: null, goneAt: 0 }; }
  /** A bot has its own strength, and the page shows no handicap for it, so none may linger from whoever sat here before. */
  private sit(i: number, kind: Skill) { const s = this.seats[i]; Object.assign(s, { kind, name: NAMES[i], look: { skin: (i * 2 + 1) % 8, trim: 0, hair: i, extra: 0, queen: i === 3 }, level: 'even', ready: true, token: '', send: null }); }
  /** The first person at the table. */
  private get host() { return this.seats.findIndex((s) => s.kind === 'human'); }
  get used() { return this.seats.some((s) => s.send); }

  /** Returns the seat index, or null when the room is full. */
  join(name: string, send: (m: ServerMsg) => void, token: string, known?: string): number | null {
    let i = known ? this.seats.findIndex((s) => s.token && s.token === known) : -1;
    if (i < 0) {
      i = this.seats.findIndex((s) => s.kind === 'open');
      if (i < 0) return null; const { level, team, look, lord } = this.seats[i];
      this.seats[i] = { kind: 'human', name: name || (i ? 'Gość' : 'Gospodarz'), look, lord, level, team, token, ready: this.kind === 'tutorial', send, goneAt: 0 }; this.sideOf[i] = -1;
    } else { const s = this.seats[i]; s.send = send; s.goneAt = 0; if (name) s.name = name; }
    this.tellRoom(); const side = this.sideOf[i] as Side;
    if (this.phase === 'play' && side >= 0) { send({ m: 'start', game: this.game, map: this.sim!.map, side, realms: this.realms }); if (this.pausedLeft !== null && !this.missing()) this.unpause(); }
    if (this.phase === 'end' && this.sim?.over && side >= 0) send({ m: 'end', summary: this.sim.over, side });
    this.maybeStart();
    return i;
  }

  /** The connection dropped. The seat is kept for a while. */
  drop(i: number, send?: (m: ServerMsg) => void) {
    const s = this.seats[i];
    if (s.kind !== 'human' || (send && s.send !== send)) return;
    s.send = null; s.goneAt = this.now(); s.ready = false;
    if (!this.used) this.emptySince = this.now();
    this.tellRoom();
  }
  /** The player left on purpose, or did not come back. The others play on. */
  leave(i: number) {
    const side = this.sideOf[i]; if (this.seats[i].kind !== 'human') return;
    const { level, team } = this.seats[i]; this.seats[i] = { ...this.empty(i, 'open'), level, team }; this.sideOf[i] = -1;
    if (!this.used) this.emptySince = this.now();
    if (this.phase === 'play' && side >= 0 && this.sim && !this.sim.over) { if (this.host < 0) { this.phase = 'lobby'; this.sim = null; } else { this.sim.defeat([side as Side], 'left'); if (this.sim.over) this.finished(); else if (this.pausedLeft !== null && !this.missing()) this.unpause(); } }
    this.tellRoom();
  }

  handle(i: number, msg: ClientMsg) {
    const s = this.seats[i], idle = this.phase !== 'play', host = i === this.host;
    if (!s || s.kind !== 'human') return;
    if (msg.m === 'look') { if (idle) { s.look = msg.look; this.tellRoom(); } }
    else if (msg.m === 'level') { if (idle && (host || msg.seat === i) && this.seats[msg.seat].level !== msg.level) this.deal(() => { this.seats[msg.seat].level = msg.level; }); }
    else if (msg.m === 'team') { if (idle && (host || msg.seat === i) && this.seats[msg.seat].team !== msg.team) this.deal(() => { this.seats[msg.seat].team = msg.team; }); }
    else if (msg.m === 'chair') { const q = this.seats[msg.seat]; if (idle && host && q.kind !== 'human' && q.kind !== msg.kind) this.deal(() => { if (isSkill(msg.kind)) this.sit(msg.seat, msg.kind); else this.seats[msg.seat] = { ...this.empty(msg.seat, msg.kind), team: q.team, level: q.level, lord: q.lord }; }); }
    else if (msg.m === 'lord') { const q = this.seats[msg.seat]; if (idle && host && isBot(q) && q.lord !== msg.lord) this.deal(() => { q.lord = msg.lord; }); }
    else if (msg.m === 'game') { if (idle && host && this.kind !== 'tutorial' && this.game !== msg.game) this.deal(() => { this.game = msg.game; }); }
    else if (msg.m === 'land') { if (idle && host && this.land !== msg.land) this.deal(() => { this.land = msg.land; }); }
    else if (msg.m === 'ready' && idle) { s.ready = msg.on; this.tellRoom(); this.maybeStart(); }
    else if (msg.m === 'order' && !idle && this.pausedLeft === null) this.sim!.order(this.sideOf[i] as Side, msg.o);
    else if (msg.m === 'surrender' && !idle) { this.sim!.defeat([this.sideOf[i] as Side], 'surrender'); if (this.sim!.over) this.finished(); }
  }
  /** New terms: nobody is dragged into a match they did not agree to. */
  private deal(f: () => void) { f(); for (const q of this.seats) if (q.kind === 'human') q.ready = false; this.tellRoom(); }

  /** Call `CFG.tick` times per second. */
  tick() {
    if (this.phase !== 'play' || !this.sim) { for (let i = 0; i < 4; i++) { const s = this.seats[i]; if (s.kind === 'human' && !s.send && this.now() - s.goneAt > Room.SEAT_HOLD && this.used) this.leave(i); } return; }
    const gone = this.missing();
    if (gone) {
      const left = Math.ceil(Room.SEAT_HOLD - (this.now() - gone.goneAt));
      if (left <= 0) { this.pausedLeft = null; this.leave(this.seats.indexOf(gone)); return; }
      if (left !== this.pausedLeft) { this.pausedLeft = left; this.all({ m: 'pause', left }); }
      return;
    }
    if (this.pausedLeft !== null) this.unpause();
    const sim = this.sim; sim.step();
    this.seats.forEach((s, i) => { if (s.send && this.sideOf[i] >= 0) s.send({ m: 'snap', s: sim.view(this.sideOf[i] as Side) }); });
    // Bots look around only when they are about to think: a view is the dearest part of a step.
    for (const { mind, side } of this.bots) if (!sim.over && !sim.out[side] && mind.due(sim.time)) for (const o of mind.think(sim.view(side))) sim.order(side, o);
    if (sim.over) this.finished();
  }

  /** Somebody who still plays has lost the connection. */
  private missing() { return this.seats.find((s, i) => s.kind === 'human' && !s.send && this.sideOf[i] >= 0 && !this.sim?.out[this.sideOf[i]]); }
  private unpause() { this.pausedLeft = null; this.all({ m: 'pause', left: null }); }
  private all(m: ServerMsg) { for (const s of this.seats) s.send?.(m); }

  /** Why the match cannot start yet, or null when it can. */
  private wait(): boolean {
    const in2 = this.seats.filter((s) => s.kind !== 'closed'); return in2.length < 2 || in2.some((s) => s.kind === 'open' || !s.ready || (s.kind === 'human' && !s.send)) || new Set(in2.map((s) => s.team)).size < 2;
  }
  private maybeStart() {
    if (this.phase === 'play' || this.wait()) return;
    if (this.phase === 'end' && this.kind !== 'tutorial') this.rounds++;
    // Allies sit in neighbouring corners.
    const at = [0, 1, 2, 3].filter((i) => this.seats[i].kind !== 'closed').sort((a, b) => this.seats[a].team - this.seats[b].team || a - b), n = at.length, order = at.map((_, k) => at[(k + this.rounds) % n]);
    this.sideOf = [0, 1, 2, 3].map((i) => order.indexOf(i)); const taken = new Set<number>();
    // Two players never look alike: the later one at the table gets another colour.
    const skins = new Map(at.slice().sort((a, b) => Number(isBot(this.seats[a])) - Number(isBot(this.seats[b])) || a - b).map((i) => { let k = this.seats[i].look.skin; while (taken.has(k)) k = (k + 1) % 8; taken.add(k); return [i, k] as const; }));
    this.realms = order.map((i) => { const s = this.seats[i]; return { name: s.name, look: { ...s.look, skin: skins.get(i)! }, level: s.level, team: s.team, bot: isBot(s), lord: s.lord }; });
    const seed = Math.floor(Math.random() * 2 ** 31), levels: Level[] = this.realms.map((r) => r.level), teams = this.realms.map((r) => r.team);
    if (this.kind === 'tutorial') {
      this.game = 'hoods'; this.sim = new Sim(seed, []);
      const h = HOMES[0]; this.sim.add(0, 'king', { x: h.x, z: h.z - 3 }); this.sim.add(0, 'knight', { x: h.x + 5, z: h.z + 1 }); this.sim.add(0, 'peasant', { x: h.x - 5, z: h.z + 1 });
      this.sim.add(1, 'king', { x: 5, z: -4 }).hp = 90; this.sim.add(1, 'peasant', { x: 1, z: -7 });
      this.sim.stock[0] = { food: 16, wood: 38 }; this.sim.skyAt = Infinity; // rain would wash the lesson away
      // The rival king passed the first village on his way to the island.
      for (let k = 0; k < 16; k++) { const t = k / 15; this.sim.traces.push({ x: -41.5 + 13 * t, z: -56 + 18.5 * t, a: 0.6, king: true, born: 260, side: 1, known: 0 }); }
    } else this.sim = this.game === 'siege' ? new Siege(seed, CFG.siege.start, levels, teams, this.chosen(levels.length)) : new Sim(seed, CFG.start, levels, teams);
    this.botSeed = seed;
    this.makeBots(order, teams);
    this.phase = 'play'; this.pausedLeft = null;
    for (const s of this.seats) if (s.kind === 'human') s.ready = false;
    this.tellRoom();
    this.seats.forEach((s, i) => s.send?.({ m: 'start', game: this.game, map: this.sim!.map, side: this.sideOf[i] as Side, realms: this.realms }));
  }
  private botSeed = 0;
  private makeBots(order: number[], teams: number[]) {
    // Solo bots must continue their own random stream across a reload.
    const random = this.kind === 'solo' ? () => {
      this.botSeed = (Math.imul(this.botSeed, 1664525) + 1013904223) >>> 0;
      return this.botSeed / 4294967296;
    } : Math.random;
    this.bots = this.kind === 'tutorial' ? [] : order.flatMap((i, side) => { const { kind: k, lord } = this.seats[i]; return isSkill(k) ? [{ mind: this.game === 'siege' ? new Warlord(side as Side, k, random, teams, lord, this.sim!.map, this.botSeed) : new Bot(side as Side, k, random, teams, lord), side: side as Side }] : []; });
    for (const b of this.bots) if (b.mind instanceof Warlord) b.mind.kin = this.bots.map((q) => q.side);
  }

  /** Only local matches can be persisted. Never send this unfiltered state over the wire. */
  checkpoint() {
    if (this.kind !== 'solo' || this.phase !== 'play' || !this.sim || this.sim.over) throw new Error('No active solo match');
    const seats = this.seats.map(({ kind, lord, name, look, ready, level, team }) => ({ kind, lord, name, look, ready, level, team }));
    return { version: 1, game: this.game, seats, sideOf: this.sideOf, rounds: this.rounds, realms: this.realms,
      sim: this.sim.checkpoint(), botSeed: this.botSeed, bots: this.bots.map(b => b.mind.checkpoint()) };
  }

  static restore(data: ReturnType<Room['checkpoint']>) {
    if (data.version !== 1 || !['siege', 'hoods'].includes(data.game) || data.seats.length !== 4 ||
      data.seats[0].kind !== 'human' || data.realms.length < 2 || data.realms.length > 4 ||
      data.bots.length !== data.realms.length - 1 || !Array.isArray(data.sim.units) || !Number.isFinite(data.sim.time))
      throw new Error('Invalid solo save');
    const room = new Room('solo', 'solo');
    room.game = data.game; room.rounds = data.rounds; room.realms = data.realms; room.sideOf = data.sideOf;
    room.seats = data.seats.map((s, i) => ({ ...s, token: i === 0 ? 'me' : '', send: null, goneAt: 0 }));
    const levels = data.realms.map(r => r.level), teams = data.realms.map(r => r.team);
    const sim = data.game === 'siege' ? new Siege(1, [], levels, teams, CHOICE[levels.length > 2 ? 1 : 0].find((q) => q === data.sim.map)) : new Sim(1, [], levels, teams);
    if (sim.map !== data.sim.map || data.sim.over || !(data.sim.fence instanceof Uint8Array)) throw new Error('Invalid map');
    sim.restore(data.sim); room.sim = sim;
    room.makeBots(teams.map((_, side) => data.sideOf.indexOf(side)), teams);
    room.bots.forEach((b, i) => b.mind.restore(data.bots[i]));
    room.botSeed = data.botSeed; room.phase = 'play';
    return room;
  }

  reconnectSolo(send: (m: ServerMsg) => void) {
    if (this.kind !== 'solo' || !this.sim) throw new Error('Not a local match');
    this.join('', send, 'me', 'me');
    send({ m: 'snap', s: this.sim.view(this.sideOf[0] as Side) });
  }

  private finished() {
    this.phase = 'end';
    this.seats.forEach((s, i) => { if (s.kind === 'human') s.ready = false; if (this.sideOf[i] >= 0) s.send?.({ m: 'end', summary: this.sim!.over!, side: this.sideOf[i] as Side }); });
    this.tellRoom();
  }
  private tellRoom() {
    const chairs = this.seats.map(({ kind, lord, name, look, ready, level, team, send }): Chair => ({ kind, lord, name, look, ready, level, team, online: kind !== 'human' || !!send }));
    this.seats.forEach((s, i) => s.send?.({ m: 'room', code: this.code, seat: i, token: s.token, phase: this.phase, chairs, game: this.game, land: this.land }));
  }
}
