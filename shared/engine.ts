import { Bot } from './bot.ts';
import { CFG } from './config.ts';
import type { MapId } from './map.ts';
import { Siege } from './siege.ts';
import type { GameMode, Lord, Order, Plan, Side, Skill, Snapshot, Summary } from './types.ts';
import { Warlord } from './warlord.ts';
import { Packer, type WireMsg } from './wire.ts';

/*
 * A match may be reckoned by the computer of one of the players instead of the server. The table itself (seats, their secret tokens, pauses,
 * who left) stays on the server: `Far` stands there in place of the simulation, `Engine` runs it at the player's.
 * Everybody still gets only what `Sim.view()` lets out, but the computer that reckons knows everything, so this is for friends.
 */
type Why = 'left' | 'surrender';
/** From the table to the computer that reckons. */
export type Ask = { t: 'order'; side: Side; o: Order } | { t: 'defeat'; side: Side; why: Why } | { t: 'whole'; side: Side } | { t: 'hold'; on: boolean } | { t: 'stop' };
/** The answer. What a side sees is packed already. */
export type Say = { t: 'view'; side: Side; w: WireMsg } | { t: 'out'; out: boolean[] } | { t: 'over'; summary: Summary };

export interface Mind { mind: Bot | Warlord; side: Side }
export function minds(game: GameMode, list: { side: Side; skill: Skill; lord: Lord }[], teams: number[], map: MapId, random: () => number = Math.random, seed = 0): Mind[] {
  const all = list.map(({ side, skill, lord }): Mind => ({ side, mind: game === 'siege' ? new Warlord(side, skill, random, teams, lord, map, seed) : new Bot(side, skill, random, teams, lord) }));
  for (const b of all) if (b.mind instanceof Warlord) b.mind.kin = all.map((q) => q.side);
  return all;
}
/** Bots look around only when they are about to think: a view is the dearest part of a step. */
export function think(bots: Mind[], sim: { over: Summary | null; out: boolean[]; time: number; view(s: Side): Snapshot; order(s: Side, o: Order): void }, canBuild = true) {
  for (const { mind, side } of bots) if (!sim.over && !sim.out[side] && mind.due(sim.time)) for (const o of mind.think(sim.view(side), canBuild)) sim.order(side, o);
}

/** Runs a match for the whole table. Call `tick` as often as a room is ticked. */
export class Engine {
  readonly sim: Siege; held = true;
  private bots: Mind[]; private people: Set<Side>; private packs = new Map<Side, Packer>(); private out = '';
  private mine: Side; private say: (m: Say) => void; private own: (m: WireMsg) => void;
  constructor(plan: Plan, say: (m: Say) => void, own: (m: WireMsg) => void) {
    this.say = say; this.own = own; this.mine = plan.mine; this.people = new Set(plan.people);
    this.sim = new Siege(plan.seed, CFG.siege.start, plan.levels, plan.teams, plan.map); this.bots = minds('siege', plan.bots, plan.teams, plan.map, Math.random, plan.seed);
  }
  /** The connection to the table is new, so nobody there has anything to build on. */
  fresh() { for (const s of [...this.packs.keys()]) if (s !== this.mine) this.packs.delete(s); this.out = ''; this.news(); }
  whole(side: Side = this.mine) { this.packs.delete(side); }
  /** The player at this computer does not wait for the network. */
  order(o: Order) { if (!this.held && !this.sim.over) this.sim.order(this.mine, o); }
  hear(a: Ask) {
    if (a.t === 'hold') this.held = a.on; else if (a.t === 'whole') this.whole(a.side); else if (this.sim.over) return;
    else if (a.t === 'order') this.sim.order(a.side, a.o);
    else if (a.t === 'defeat') { if (a.why === 'left') this.people.delete(a.side); if (!this.sim.out[a.side]) this.sim.defeat([a.side], a.why); this.news(); }
  }
  tick() {
    if (this.held || this.sim.over) return; const sim = this.sim; sim.step();
    for (const side of this.people) { let p = this.packs.get(side); if (!p) this.packs.set(side, (p = new Packer())); const w = p.pack({ m: 'snap', s: sim.view(side) }); if (side === this.mine) this.own(w); else this.say({ t: 'view', side, w }); }
    think(this.bots, sim); this.news();
  }
  private news() { const out = String(this.sim.out); if (out !== this.out) { this.out = out; this.say({ t: 'out', out: this.sim.out.slice() }); } if (this.sim.over) this.say({ t: 'over', summary: this.sim.over }); }
}

/** What the table holds while the match runs elsewhere. */
export class Far {
  over: Summary | null = null; out: boolean[]; readonly map: MapId; readonly key: string; readonly seat: number; readonly plan: Plan;
  /** Since when nobody reckons, in seconds, or null. */
  goneAt: number | null;
  private send: ((a: Ask) => void) | null = null; private late: Ask[] = [];
  constructor(plan: Plan, seat: number, key: string, now: number) { this.plan = plan; this.map = plan.map; this.seat = seat; this.key = key; this.goneAt = now; this.out = plan.teams.map(() => false); }
  /** An order given into the void is lost, as on any broken line. That somebody left must not be. */
  ask(a: Ask) { if (this.send) this.send(a); else if (a.t === 'defeat') this.late.push(a); }
  attach(send: (a: Ask) => void, held: boolean) { this.send?.({ t: 'stop' }); this.send = send; this.goneAt = null; for (const a of this.late.splice(0)) send(a); send({ t: 'hold', on: held }); }
  detach(send: (a: Ask) => void, now: number) { if (this.send === send) { this.send = null; this.goneAt = now; } }
  stop() { this.ask({ t: 'stop' }); this.send = null; }
  order(side: Side, o: Order) { this.ask({ t: 'order', side, o }); }
  defeat([side]: Side[], why: Why) { this.out[side] = true; this.ask({ t: 'defeat', side, why }); }
}
