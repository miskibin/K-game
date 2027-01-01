import { CFG } from './config.ts';
import { Far, minds, think, type Ask, type Mind, type Say } from './engine.ts';
import { choice, HOMES, type MapId } from './map.ts';
import { Sim } from './sim.ts';
import { Siege } from './siege.ts';
import { fortify } from './fortress.ts';
import { Warlord } from './warlord.ts';
import { TRAIL, isTrek, type Trek } from './trail.ts';
import type { Chair, ClientMsg, GameMode, Land, Level, Look, Lord, Plan, Realm, Reckon, ServerMsg, Side, Skill } from './types.ts';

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
  /** Stands for the simulation while the computer of a player runs it. */
  far: Far | null = null;
  /** Who runs the matches of the stronghold mode. The secrets of the hooded one never leave the server. */
  reckon: Reckon = 'server';
  private get core(): Pick<Sim, 'map' | 'over' | 'out' | 'order'> & { defeat(lost: Side[], why: 'left' | 'surrender'): void } | null { return this.sim ?? this.far; }
  /** Which side each seat plays, or -1. Moves on with every rematch, so that everybody gets every corner. */
  private sideOf: number[] = [-1, -1, -1, -1]; private rounds = 0;
  private bots: Mind[] = [];
  /** One opening per solo match. Losing either building later does not stop construction again. */
  private waitingForStores = false;
  /** Which game is played here. The host may change it between matches. */
  game: GameMode = 'hoods';
  /** Where the stronghold mode is played. What does not fit the number of kingdoms gives way to the usual land. */
  land: Land = 'realm';
  private chosen(n: number): MapId { const all = choice(n); return this.land === 'any' ? all[Math.floor(Math.random() * all.length)] : all.includes(this.land) ? this.land : all[0]; }
  /** This room exists for one skirmish of the trail: no lobby, no other places, no other lords. */
  trek: Trek | null = null;
  /** The only person here takes pictures and sees the whole land. Never at a table with other people. */
  private bare = false;
  private pausedLeft: number | null = null; private realms: Realm[] = [];
  emptySince = 0;
  readonly code: string;
  readonly kind: RoomKind;
  private now: () => number;
  static readonly SEAT_HOLD = 60;
  /** How long the table waits for the computer that runs the match, and how long before it says so. */
  static readonly FAR_HOLD = 30; static readonly FAR_BLINK = 2;

  constructor(code: string, kind: RoomKind = 'table', now: () => number = () => Date.now() / 1000) {
    this.code = code; this.kind = kind; this.now = now; this.emptySince = now();
    if (kind !== 'table') { this.sit(1, 'easy'); if (kind === 'tutorial') this.seats[1].name = 'Mistrz kaptura'; }
  }
  private empty(i: number, kind: 'open' | 'closed'): Seat { return { kind, lord: LORDS[i], name: '', look: plain(i), ready: false, level: 'even', team: i, token: '', send: null, goneAt: 0 }; }
  /** A bot has its own strength, and the page shows no handicap for it, so none may linger from whoever sat here before. */
  private sit(i: number, kind: Skill) { const s = this.seats[i]; Object.assign(s, { kind, name: NAMES[i], look: { skin: (i * 2 + 1) % 8, trim: 0, hair: i, extra: 0, queen: i === 3 }, level: 'even', ready: true, token: '', send: null }); }
  /** Everybody sits down as the skirmish says, and only the player is awaited. */
  march(trek: Trek) {
    const stage = TRAIL[trek.stage]; this.trek = trek; this.game = 'siege'; this.land = stage.map;
    const others = [...(stage.allies ?? []).map((f) => ({ ...f, team: 0 })), ...stage.foes.map((f) => ({ ...f, team: 1 }))];
    for (let i = 1; i < 4; i++) { const q = others[i - 1]; if (q) { this.sit(i, q.skill[trek.grade]); Object.assign(this.seats[i], { lord: q.lord, team: q.team }); } else this.seats[i] = this.empty(i, 'closed'); }
  }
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
    if (this.phase === 'play' && side >= 0) { send({ m: 'start', game: this.game, map: this.core!.map, side, realms: this.realms }); if (this.far) { if (i === this.far.seat) send({ m: 'engine', key: this.far.key, plan: null }); else this.far.ask({ t: 'whole', side }); } if (this.pausedLeft !== null && !this.missing()) this.unpause(); }
    if (this.phase === 'end' && this.core?.over && side >= 0) send({ m: 'end', summary: this.core.over, side });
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
    if (this.phase === 'play' && side >= 0 && this.core && !this.core.over) { if (this.host < 0) { this.phase = 'lobby'; this.sim = null; this.far?.stop(); this.far = null; } else if (this.far?.seat === i) { this.abandon(); return; } else { this.core.defeat([side as Side], 'left'); if (this.core.over) this.finished(); else if (this.pausedLeft !== null && !this.missing()) this.unpause(); } }
    this.tellRoom();
  }

  handle(i: number, msg: ClientMsg) {
    const s = this.seats[i], idle = this.phase !== 'play', host = i === this.host;
    if (!s || s.kind !== 'human') return;
    if (msg.m === 'look') { if (idle) { s.look = msg.look; this.tellRoom(); } }
    else if (this.trek && ['level', 'team', 'chair', 'lord', 'game', 'land', 'reckon'].includes(msg.m)) return;
    else if (msg.m === 'level') { if (idle && (host || msg.seat === i) && this.seats[msg.seat].level !== msg.level) this.deal(() => { this.seats[msg.seat].level = msg.level; }); }
    else if (msg.m === 'team') { if (idle && (host || msg.seat === i) && this.seats[msg.seat].team !== msg.team) this.deal(() => { this.seats[msg.seat].team = msg.team; }); }
    else if (msg.m === 'chair') { const q = this.seats[msg.seat]; if (idle && host && q.kind !== 'human' && q.kind !== msg.kind) this.deal(() => { if (isSkill(msg.kind)) this.sit(msg.seat, msg.kind); else this.seats[msg.seat] = { ...this.empty(msg.seat, msg.kind), team: q.team, level: q.level, lord: q.lord }; }); }
    else if (msg.m === 'lord') { const q = this.seats[msg.seat]; if (idle && host && isBot(q) && q.lord !== msg.lord) this.deal(() => { q.lord = msg.lord; }); }
    else if (msg.m === 'game') { if (idle && host && this.kind !== 'tutorial' && this.game !== msg.game) this.deal(() => { this.game = msg.game; }); }
    else if (msg.m === 'land') { if (idle && host && this.land !== msg.land) this.deal(() => { this.land = msg.land; }); }
    else if (msg.m === 'reckon') { if (idle && host && this.kind === 'table' && this.reckon !== msg.by) this.deal(() => { this.reckon = msg.by; }); }
    else if (msg.m === 'lost') { if (!idle && this.far?.seat === i) this.abandon(); }
    else if (msg.m === 'ready' && idle) { s.ready = msg.on; this.tellRoom(); this.maybeStart(); }
    else if (msg.m === 'order' && !idle && this.pausedLeft === null) this.core!.order(this.sideOf[i] as Side, msg.o);
    else if (msg.m === 'surrender' && !idle) { this.core!.defeat([this.sideOf[i] as Side], 'surrender'); if (this.core!.over) this.finished(); }
  }
  /** New terms: nobody is dragged into a match they did not agree to. */
  private deal(f: () => void) { f(); for (const q of this.seats) if (q.kind === 'human') q.ready = false; this.tellRoom(); }

  /** Call `CFG.tick` times per second. */
  tick(viewEvery: 1 | 2 = 1) {
    if (this.phase !== 'play' || !this.core) { for (let i = 0; i < 4; i++) { const s = this.seats[i]; if (s.kind === 'human' && !s.send && this.now() - s.goneAt > Room.SEAT_HOLD && this.used) this.leave(i); } return; }
    const gone = this.missing();
    if (gone) {
      const left = Math.ceil(Room.SEAT_HOLD - (this.now() - gone.goneAt));
      if (left <= 0) { this.pausedLeft = null; this.leave(this.seats.indexOf(gone)); return; }
      this.pause(left); return;
    }
    if (this.far) {
      const away = this.far.goneAt === null ? 0 : this.now() - this.far.goneAt;
      if (away >= Room.FAR_HOLD) this.abandon(); else if (away > Room.FAR_BLINK) this.pause(Math.ceil(Room.FAR_HOLD - away)); else if (!away && this.pausedLeft !== null) this.unpause();
      return;
    }
    if (this.pausedLeft !== null) this.unpause();
    const sim = this.sim!; sim.step();
    // Solo fast-forward spaces out player views only. Sim.view drains the events since the previous view.
    if (viewEvery === 1 || this.kind !== 'solo' || this.game !== 'siege' || sim.n % 2 === 0 || sim.over)
      this.seats.forEach((s, i) => { if (s.send && this.sideOf[i] >= 0) s.send({ m: 'snap', s: this.bare ? sim.panorama(this.sideOf[i] as Side) : sim.view(this.sideOf[i] as Side) }); });
    if (this.waitingForStores) {
      const player = this.sideOf[0] as Side, own = sim.works(player);
      if (sim.out[player] || (own.some(u => u.role === 'barn' && u.built === 1) && own.some(u => u.role === 'depot' && u.built === 1)))
        this.waitingForStores = false;
    }
    think(this.bots, sim, !this.waitingForStores);
    if (sim.over) this.finished();
  }

  /** The player's view of a solo match that stands still, so that he sees at once what he has just ordered. */
  peek() { const s = this.seats[0], side = this.sideOf[0] as Side; if (this.kind === 'solo' && this.phase === 'play' && this.sim && !this.sim.over && side >= 0) s.send?.({ m: 'snap', s: this.bare ? this.sim.panorama(side) : this.sim.view(side) }); }

  /** Lifts the fog for pictures, or lets it down. The answer comes at once, even while the match stands still. */
  photo(on: boolean) { if (this.kind !== 'solo') return; this.bare = on; const s = this.seats[0], side = this.sideOf[0] as Side; if (this.phase === 'play' && this.sim && !this.sim.over && side >= 0) s.send?.({ m: 'snap', s: on ? this.sim.panorama(side) : this.sim.view(side) }); }

  /** Somebody who still plays has lost the connection. */
  private missing() { return this.seats.find((s, i) => s.kind === 'human' && !s.send && this.sideOf[i] >= 0 && !this.core?.out[this.sideOf[i]]); }
  private pause(left: number) { if (left === this.pausedLeft) return; if (this.pausedLeft === null) this.far?.ask({ t: 'hold', on: true }); this.pausedLeft = left; this.all({ m: 'pause', left }); }
  private unpause() { this.pausedLeft = null; this.far?.ask({ t: 'hold', on: false }); this.all({ m: 'pause', left: null }); }
  private all(m: ServerMsg) { for (const s of this.seats) s.send?.(m); }

  /** The computer that runs the match reports for work. False when there is no such match. */
  attach(key: string, send: (a: Ask) => void): boolean { if (this.phase !== 'play' || this.far?.key !== key) return false; this.far.attach(send, this.pausedLeft !== null); return true; }
  detach(send: (a: Ask) => void) { this.far?.detach(send, this.now()); }
  hear(key: string, say: Say) {
    const far = this.far; if (this.phase !== 'play' || far?.key !== key) return;
    // A view goes on as it is, packed for that player. The cast: whoever sends it on knows both kinds.
    if (say.t === 'view') { const i = this.sideOf.indexOf(say.side); if (i >= 0 && i !== far.seat) this.seats[i].send?.(say.w as ServerMsg); }
    else if (say.t === 'out') { if (say.out.length === far.out.length) far.out = say.out.map((q, s) => q || far.out[s]); }
    else if (say.summary.teams.length === far.out.length) { far.over = say.summary; this.finished(); }
  }
  /** Nobody can go on with this match. Those who are left sit at the table again, and the server runs the next one. */
  private abandon() { this.far?.stop(); this.far = null; this.phase = 'lobby'; this.pausedLeft = null; this.sideOf = [-1, -1, -1, -1]; this.reckon = 'server'; for (const s of this.seats) if (s.kind === 'human') s.ready = false; this.all({ m: 'off' }); this.tellRoom(); }

  /** Alone with bots one may build in peace, with everybody in one team. Such a match has no end of its own. */
  private get peaceful() { return this.kind === 'solo' && this.game === 'siege' && !this.trek; }
  /** Why the match cannot start yet, or null when it can. */
  private wait(): boolean {
    const in2 = this.seats.filter((s) => s.kind !== 'closed'); return in2.length < 2 || in2.some((s) => s.kind === 'open' || !s.ready || (s.kind === 'human' && !s.send)) || (!this.peaceful && new Set(in2.map((s) => s.team)).size < 2);
  }
  private maybeStart() {
    if (this.phase === 'play' || this.wait()) return;
    if (this.phase === 'end' && this.kind !== 'tutorial' && !this.trek) this.rounds++;
    // Allies sit in neighbouring corners.
    const at = [0, 1, 2, 3].filter((i) => this.seats[i].kind !== 'closed').sort((a, b) => this.seats[a].team - this.seats[b].team || a - b), n = at.length, order = at.map((_, k) => at[(k + this.rounds) % n]);
    this.sideOf = [0, 1, 2, 3].map((i) => order.indexOf(i)); const taken = new Set<number>();
    // Two players never look alike: the later one at the table gets another colour.
    const skins = new Map(at.slice().sort((a, b) => Number(isBot(this.seats[a])) - Number(isBot(this.seats[b])) || a - b).map((i) => { let k = this.seats[i].look.skin; while (taken.has(k)) k = (k + 1) % 8; taken.add(k); return [i, k] as const; }));
    this.realms = order.map((i) => { const s = this.seats[i]; return { name: s.name, look: { ...s.look, skin: skins.get(i)! }, level: s.level, team: s.team, bot: isBot(s), lord: s.lord }; });
    this.sim = this.far = null; const seed = Math.floor(Math.random() * 2 ** 31), levels: Level[] = this.realms.map((r) => r.level), teams = this.realms.map((r) => r.team);
    if (this.kind === 'tutorial') {
      this.game = 'hoods'; this.sim = new Sim(seed, []);
      const h = HOMES[0]; this.sim.add(0, 'king', { x: h.x, z: h.z - 3 }); this.sim.add(0, 'knight', { x: h.x + 5, z: h.z + 1 }); this.sim.add(0, 'peasant', { x: h.x - 5, z: h.z + 1 });
      this.sim.add(1, 'king', { x: 5, z: -4 }).hp = 90; this.sim.add(1, 'peasant', { x: 1, z: -7 });
      this.sim.stock[0] = { food: 16, wood: 38 }; this.sim.skyAt = Infinity; // rain would wash the lesson away
      // The rival king passed the first village on his way to the island.
      for (let k = 0; k < 16; k++) { const t = k / 15; this.sim.traces.push({ x: -41.5 + 13 * t, z: -56 + 18.5 * t, a: 0.6, king: true, born: 260, side: 1, known: 0 }); }
    } else if (this.game === 'siege' && this.reckon === 'host' && this.kind === 'table') {
      const seat = this.host, plan: Plan = { seed, map: this.chosen(levels.length), levels, teams, bots: this.botList(order), people: order.flatMap((i, side) => (isBot(this.seats[i]) ? [] : [side as Side])), mine: this.sideOf[seat] as Side };
      this.far = new Far(plan, seat, crypto.randomUUID(), this.now());
    } else this.sim = this.game === 'siege' ? new Siege(seed, CFG.siege.start, levels, teams, this.chosen(levels.length)) : new Sim(seed, CFG.start, levels, teams);
    if (this.trek) { const { mine, theirs } = TRAIL[this.trek.stage], g = this.trek.grade; teams.forEach((t, s) => Object.assign(this.sim!.stock[s], s === this.sideOf[0] ? mine?.[g] : t === teams[this.sideOf[0]] ? undefined : theirs?.[g]));
      if (this.sim instanceof Siege) this.sim.armistice = TRAIL[this.trek.stage].armistice?.[g] ?? 0;
      if (TRAIL[this.trek.stage].split && this.sim instanceof Siege) this.sim.banned = teams.map((t, s) => (s === this.sideOf[0] ? ['quarry'] : t === teams[this.sideOf[0]] ? ['shaft'] : [])); }
    const stage = this.trek && TRAIL[this.trek.stage]; this.posted = [];
    if (stage && this.sim instanceof Siege) {
      const g = this.trek!.grade, me = this.sideOf[0] as Side, siege = this.sim, castle = stage.castle?.[g];
      if (castle) for (const s of siege.sides) if (teams[s] !== teams[me]) { fortify(siege, s, this.realms[s].lord, castle.steps, castle.stone); siege.enroll(s, castle.army); this.posted = siege.settle(s, castle.posts); }
      if (stage.army) siege.enroll(me, stage.army[g]);
      if (stage.deed) siege.pledge(structuredClone(stage.deed[g]));
    }
    // Where time itself is at stake the lords do not wait for anybody.
    this.waitingForStores = this.kind === 'solo' && this.game === 'siege' && !stage?.deed;
    this.botSeed = seed;
    if (this.sim) this.makeBots(order, teams); else this.bots = [];
    this.phase = 'play'; this.pausedLeft = null;
    for (const s of this.seats) if (s.kind === 'human') s.ready = false;
    this.tellRoom();
    this.seats.forEach((s, i) => s.send?.({ m: 'start', game: this.game, map: this.core!.map, side: this.sideOf[i] as Side, realms: this.realms }));
    if (this.far) this.seats[this.far.seat].send?.({ m: 'engine', key: this.far.key, plan: this.far.plan });
  }
  private botSeed = 0;
  /** Guards of the villages a lord held before the match. */
  private posted: number[] = [];
  private botList(order: number[]): Plan['bots'] { return order.flatMap((i, side) => { const s = this.seats[i]; return isBot(s) ? [{ side: side as Side, skill: s.kind, lord: s.lord }] : []; }); }
  private makeBots(order: number[], teams: number[]) {
    // Solo bots must continue their own random stream across a reload.
    const random = this.kind === 'solo' ? () => {
      this.botSeed = (Math.imul(this.botSeed, 1664525) + 1013904223) >>> 0;
      return this.botSeed / 4294967296;
    } : Math.random;
    this.bots = this.kind === 'tutorial' ? [] : minds(this.game, this.botList(order), teams, this.sim!.map, random, this.botSeed);
    if (this.trek) { const q = TRAIL[this.trek.stage], mine = this.sideOf[0] as Side; for (const { mind, side } of this.bots) if (mind instanceof Warlord) { mind.calm = q.calm[this.trek.grade]; mind.deed = q.deed?.[this.trek.grade].t ?? null; if (teams[side] !== teams[mine]) mind.posted = [...this.posted];
      if (q.split && teams[side] === teams[mine]) mind.swap = { to: mine, give: 'stone', want: 'iron' }; } }
  }

  /** Only local matches can be persisted. Never send this unfiltered state over the wire. */
  checkpoint() {
    if (this.kind !== 'solo' || this.phase !== 'play' || !this.sim || this.sim.over) throw new Error('No active solo match');
    const seats = this.seats.map(({ kind, lord, name, look, ready, level, team }) => ({ kind, lord, name, look, ready, level, team }));
    return { version: 1, game: this.game, seats, sideOf: this.sideOf, rounds: this.rounds, realms: this.realms,
      sim: this.sim.checkpoint(), waitingForStores: this.waitingForStores, botSeed: this.botSeed, trek: this.trek, bots: this.bots.map(b => b.mind.checkpoint()) };
  }

  static restore(data: ReturnType<Room['checkpoint']>) {
    if (data.version !== 1 || !['siege', 'hoods'].includes(data.game) || data.seats.length !== 4 ||
      data.seats[0].kind !== 'human' || data.realms.length < 2 || data.realms.length > 4 ||
      data.bots.length !== data.realms.length - 1 || !Array.isArray(data.sim.units) || !Number.isFinite(data.sim.time))
      throw new Error('Invalid solo save');
    const room = new Room('solo', 'solo');
    if (isTrek(data.trek)) room.trek = data.trek; // Saves from before the trail have none.
    room.game = data.game; room.rounds = data.rounds; room.realms = data.realms; room.sideOf = data.sideOf;
    room.seats = data.seats.map((s, i) => ({ ...s, token: i === 0 ? 'me' : '', send: null, goneAt: 0 }));
    const levels = data.realms.map(r => r.level), teams = data.realms.map(r => r.team);
    const sim = data.game === 'siege' ? new Siege(1, [], levels, teams, choice(levels.length).find((q) => q === data.sim.map)) : new Sim(1, [], levels, teams);
    if (sim.map !== data.sim.map || data.sim.over || !(data.sim.fence instanceof Uint8Array)) throw new Error('Invalid map');
    sim.restore(data.sim); room.sim = sim;
    room.makeBots(teams.map((_, side) => data.sideOf.indexOf(side)), teams);
    room.bots.forEach((b, i) => b.mind.restore(data.bots[i]));
    // Existing saves predate the opening delay. Let their bots continue building.
    room.waitingForStores = data.waitingForStores === true;
    room.botSeed = data.botSeed; room.phase = 'play';
    return room;
  }

  reconnectSolo(send: (m: ServerMsg) => void) {
    if (this.kind !== 'solo' || !this.sim) throw new Error('Not a local match');
    this.join('', send, 'me', 'me');
    send({ m: 'snap', s: this.sim.view(this.sideOf[0] as Side) });
  }

  private finished() {
    this.phase = 'end'; this.far?.stop();
    this.seats.forEach((s, i) => { if (s.kind === 'human') s.ready = false; if (this.sideOf[i] >= 0) s.send?.({ m: 'end', summary: this.core!.over!, side: this.sideOf[i] as Side }); });
    this.tellRoom();
  }
  private tellRoom() {
    const chairs = this.seats.map(({ kind, lord, name, look, ready, level, team, send }): Chair => ({ kind, lord, name, look, ready, level, team, online: kind !== 'human' || !!send }));
    this.seats.forEach((s, i) => s.send?.({ m: 'room', code: this.code, seat: i, token: s.token, phase: this.phase, chairs, game: this.game, land: this.land, reckon: this.reckon, ...(this.trek ? { trek: this.trek } : {}) }));
  }
}
