import { YARD_SECTIONS } from './types.ts';
import { CFG } from './config.ts';
import { twins, useMap, type MapId, DENS, FORESTS, H, PACKS, SHRINES, VILLAGE_R, W, WONDERS, HAMLETS, HOMES, FIELDS, SITES, bank, dist, inSite, roadDist, solid, forestAt, fromCastle, anyCastle, isHome, onBridge, HOME_FIELD, type Site } from './map.ts';
import { HARD, blocked, cell, clear, findPath, nearestFree, newFence, refenced } from './path.ts';
import { Sight } from './sight.ts';
import { shortfall, ARSENAL, STORES, type Equipment, KINDS_OF_GOODS } from './types.ts';
import type { GardenCrop, Card, Blow, Boon, Buyable, EndReason, Foe, GameEvent, Goods, Level, Offer, Mode, MyUnit, Order, P, Print, Role, Side, Snapshot, Stance, Stock, Summary, TowerView, Weather } from './types.ts';

/** People, beasts and buildings alike: everything that stands somewhere and can be struck. */
export interface Unit extends P {
  crop?: GardenCrop;
  facing?: number;
  /** Siege only. A disengagement order lasts to the destination, a halt lasts briefly. */
  directMove?: boolean;
  haltUntil?: number;
  /** A marching fighter has already struck this opponent in passing. */
  passed?: number;
  batch?: number;
  paidWood?: number;
  rebuilding?: boolean;
  previousWall?: Pick<Unit,'built'|'hp'|'level'|'up'|'batch'>;
  tempered?: boolean;
  kit?: Equipment;
  id: number; side: Side; role: Role; alive: boolean; lostAt: number | null; hp: number;
  path: P[]; mode: Mode; masked: boolean; unseen: number; still: number;
  /** Who it fights, whether it chose the fight itself, and where it stood before. */
  target: Unit | null; auto: boolean; post: P | null; swing: number; repath: number; hurt: number;
  turnedAt?: number; stance?: Stance; struckAt?: number;
  guard: boolean;
  /** Gathering: which site, how long the current load has taken, and what is carried. */
  site: number | null; work: number; load: Goods | null; amount: number;
  crown: number; stride: number; outside: number;
  /** For towers: level, how far built, and seconds left of an upgrade. For people: the tower they build or mend. */
  blows: number; push: P;
  level: number; built: number; up: number; paused?: boolean; build: Unit | null;
  /** Where an interrupted march was going, or whom it was after. */
  goal: P | null; after: Unit | null;
  rot: number; kills: number; den: number;
  /** Times stronger than usual, for buildings. The house of a village a worker lives in, or -1. */
  tough: number; folk: number;
  /** Riders: metres covered since the last blow or halt. */ run?: number;
}
export interface Hit { flaming?: true; by: Unit | null; /** Whose archers, when nobody in particular strikes. */ side?: Side; from: P; to: Unit; dmg: number; kind: Blow; passing?: boolean }
/** A blow on its way: it lands at `at`, on a person or, for fire, on a place. */
interface Swing { by: Unit; to: Unit; spot: P; kind: Blow; at: number; passing?: boolean; origin?: P }
interface Capture { side: Side; k: number; paused: boolean }
interface Trace extends P { a: number; king: boolean; born: number; side: Side; /** One bit for each side that has read it. */ known: number }

/** Beasts belong to a third party that never gets a view. */
export const WILD = 9 as unknown as Side;
const F = CFG.fort, BEAST = new Set<Role>(['wolf', 'troll', 'dog']);
export const BUILT: ReadonlySet<Role> = new Set<Role>(['tower', 'wall', 'trap', 'gate', 'barracks', 'cottage', 'house', 'lair', 'hut', 'farm', 'quarry', 'mill', 'bakery', 'shaft', 'smithy', 'orchard', 'hopyard', 'brewery', 'inn', 'market', ...ARSENAL, ...STORES, ...YARD_SECTIONS, 'well', 'playground']);
/** Nobody attacks these on their own; it takes an order. */
export const QUIET = new Set<Role>(['wall', 'trap', 'troll', 'gate', 'barracks', 'cottage', 'house', 'lair', 'hut', 'farm', 'quarry', 'mill', 'bakery', 'shaft', 'smithy', 'orchard', 'hopyard', 'brewery', 'inn', 'market', ...ARSENAL, ...STORES, ...YARD_SECTIONS, 'well', 'playground']);
const PEOPLE: ReadonlySet<Role> = new Set((Object.keys(CFG.hp) as Role[]).filter((r) => !BUILT.has(r) && !BEAST.has(r)));
export const isPerson = (r: Role) => PEOPLE.has(r);
export type Work = TowerView['kind'];
const T = CFG.tower;
export const maxHp = (u: { role: Role; level: number; tough: number }) => (u.role === 'tower' ? T.hp[u.level] : u.role === 'wall' || u.role === 'gate' ? CFG.wall.hp[u.level] : CFG.hp[u.role]) * u.tough;
const CALM = { aggro: CFG.aggro, leash: CFG.leash, crowd: true };
export const isFighter = (r: Role) => r === 'knight' || r === 'templar' || r === 'thief' || r === 'witch' || r === 'archer' || r === 'bomber' || r === 'spear' || r === 'rider';

/**
 * Authoritative game state. Knows everything; `view()` is the only way out to a player.
 * This class holds the rules of the hooded kings. Other modes extend it, see `siege.ts`.
 */
export class Sim {
  /** The land for two kingdoms, and for three or four. */
  static lands = (n: number): MapId => (n > 2 ? 'glen' : 'valley');
  readonly map: MapId;
  /** Every kingdom, the team of each, and whose king has fallen. */
  readonly sides: Side[]; teams: number[]; /** Teams of the table. Pacts made during the match change `teams`, never this: a shared victory needs a shared start. */ sworn: number[]; out: boolean[];
  /** Are people hidden under hoods, with footprints and spies? */
  get hoods() { return true; }
  time = 0;
  /** Everyone and everything that stands. The fallen move to `fallen`, so that loops stay short. */
  units: Unit[] = []; fallen: Unit[] = [];
  stock: Stock[];
  earned: number[];
  owners: (Side | null)[];
  captures: (Capture | null)[];
  traces: Trace[] = [];
  felled: number[];
  queue: { id?: number; paid?: Partial<Stock>; role: Role; left: number; kit?: Equipment }[][];
  over: Summary | null = null;
  /** Castle levels, blessings, chests and shrines. */
  forts: number[]; boons: ({ kind: Boon; until: number } | null)[]; chests: P[] = []; chestAt = Infinity; shrines: { ready: number; side: Side; k: number }[];
  protected fence: Uint8Array; protected dens: { at: P; role: 'wolf' | 'troll'; back: number }[] = [];
  weather: Weather = 'sun';
  /** When the weather turns next. */
  skyAt: number = CFG.weatherEvery[0];
  readonly log: Pick<Summary, 'paths' | 'crowns' | 'captures' | 'kills' | 'goods'> = { paths: [], crowns: [], captures: [], kills: [], goods: [] };
  /** Everything gathered so far, side by side. Nobody sees it before the match is over. */
  protected made: Record<Goods, number>[] = [];
  private book() { for (const s of this.sides) this.log.goods[s].push(KINDS_OF_GOODS.map((k) => Math.round(this.made[s][k]))); }

  protected events: GameEvent[][];
  /** What each side currently calls the rival units it can see. */
  protected names: Map<Unit, string>[];
  /** Whom each side has recognised through a spy, for as long as they stay in sight. */
  protected spied: Set<Unit>[];
  protected foundKing: Set<Unit>[];
  protected alarmAt: number[];
  /** For each side: which walls are in its way. */
  protected bits: number[] = [];
  protected hits: Hit[] = []; private swings: Swing[] = [];
  protected nextId = 1;
  n = 0;
  private randomState: number;
  protected rnd() {
    this.randomState = (this.randomState + 0x6d2b79f5) | 0;
    let t = Math.imul(this.randomState ^ (this.randomState >>> 15), 1 | this.randomState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** How hard each side has it. Both players know. */
  readonly levels: Level[];

  constructor(seed = 1, start: readonly Role[] = CFG.start, levels: Level[] = ['even', 'even'], teams?: readonly number[], map?: MapId) {
    const n = levels.length, per = <T>(f: () => T): T[] => levels.map(f); this.map = useMap(map ?? (this.constructor as typeof Sim).lands(n)); this.sides = levels.map((_, i) => i as Side); this.teams = [...(teams ?? this.sides)]; this.sworn = [...this.teams]; this.out = per(() => false);
    this.stock = per(() => ({ ...CFG.startStock })); this.earned = per(() => 0); this.owners = HAMLETS.map(() => null); this.captures = HAMLETS.map(() => null); this.felled = FORESTS.map(() => 0); this.queue = per(() => []); this.forts = per(() => 0); this.boons = per(() => null); this.shrines = SHRINES.map(() => ({ ready: 0, side: 0 as Side, k: 0 })); this.fence = newFence();
    this.log.paths = per(() => []); this.log.goods = per(() => []); this.made = per(() => ({ food: 0, wood: 0, stone: 0, flour: 0, bread: 0, iron: 0, arms: 0, apples: 0, hops: 0, ale: 0, gold: 0, bows: 0, armor: 0, shields: 0, gears: 0 })); this.log.kills = per(() => 0); this.events = per(() => []); this.names = per(() => new Map()); this.spied = per(() => new Set()); this.foundKing = per(() => new Set()); this.alarmAt = per(() => -99); this.eyes = per(() => new Sight()); this.far = per(() => new Sight());
    this.sortBits();
    this.levels = levels; levels.forEach((l, s) => { const n = CFG.handicap[l].stock; this.stock[s].food += n; this.stock[s].wood += n; });
    this.randomState = seed >>> 0;
    if (start === CFG.start) { this.chestAt = CFG.chest.first; this.dens = [...PACKS.map((at) => ({ at, role: 'wolf' as const, back: 0 })), ...DENS.map((at) => ({ at, role: 'troll' as const, back: 0 }))]; }
    for (const side of this.sides) {
      start.forEach((role, i) => { const h = HOMES[side], k = side === 1 || side === 2 ? -1 : 1, row = Math.floor(i / 4), x = ((i % 4) - 1.5) * 4.6 + (row - 0.5) * 2.3, z = (row - 0.5) * 7; this.add(side, role, { x: h.x + x * k, z: h.z + z * k }); });
    }
  }

  /** IndexedDB keeps shared unit references, maps, sets and typed arrays intact.
   * Rebuild visibility caches and bound functions on the fresh instance. */
  checkpoint() {
    return Object.fromEntries(Object.entries(this).filter(([key, value]) =>
      typeof value !== 'function' && !['eyes', 'far', 'xs', 'zs'].includes(key)));
  }

  restore(state: Record<string, unknown>) {
    Object.assign(this, state);
    // Matches saved before the books were kept: they start empty.
    this.log.goods ??= this.sides.map(() => Array.from({ length: Math.floor(this.time / CFG.tally) }, () => KINDS_OF_GOODS.map(() => 0)));
  }

  protected sortBits() { this.bits = this.sides.map((s) => this.sides.reduce<number>((b, q) => b | (this.friend(s, q) ? 16 << q : 1 << q), 0)); }
  /** Teams have changed: old friends may bar the way now, and new friends must not go on fighting each other. */
  protected realign() {
    this.sortBits(); this.blink();
    for (const s of this.sides) for (const m of [this.names[s], this.spied[s], this.foundKing[s]]) for (const u of [...m.keys()]) if (this.friend(u.side, s)) m.delete(u);
    for (const u of this.units) {
      // A wall or another soldier can temporarily mask the original attack order.
      if (u.after && this.friend(u.after.side, u.side)) u.after = null;
      if (u.target && this.friend(u.target.side, u.side)) this.calm(u);
    }
    this.hits = this.hits.filter((h) => !h.by || !this.friend(h.by.side, h.to.side)); this.swings = this.swings.filter((q) => !this.friend(q.by.side, q.to.side));
    this.captures = this.captures.map((c, i) => (c && this.owners[i] !== null && this.friend(c.side, this.owners[i]!) ? null : c));
  }

  add(side: Side, role: Role, p: P): Unit {
    const u: Unit = {
      ...nearestFree(p), id: this.nextId++, side, role, alive: true, lostAt: null, hp: CFG.hp[role], path: [], mode: 'idle', masked: this.hoods, unseen: 0, still: 0,
      // Keep the same object layout as troops receive orders and take hits.
      target: null, auto: false, post: null, passed: undefined, directMove: false, haltUntil: undefined, struckAt: undefined, stance: undefined, turnedAt: undefined,
      swing: 0.2, repath: 0, hurt: -99, guard: false, site: null, work: 0, load: null, amount: 0, crown: 0, stride: 0, outside: 0, blows: 0, push: { x: 0, z: 0 }, level: 0, built: 1, up: 0, build: null, goal: null, after: null, rot: 0, kills: 0, den: -1, tough: 1, folk: -1,
    };
    if (!isPerson(role)) u.masked = false;
    this.units.push(u); this.blink();
    return u;
  }
  /** Do these two stand together? Beasts are friends of nobody but beasts. */
  friend(a: Side, b: Side) { return a === b || this.teams[a] === this.teams[b]; }
  /** May these two not touch each other now? Friends never may. */
  protected spared(a: Side, b: Side) { return this.friend(a, b); }
  protected foesOf(side: Side) { return this.sides.filter((s) => !this.friend(s, side)); }

  protected mine(side: Side, ids: unknown): Unit[] {
    if (!Array.isArray(ids)) return [];
    const selected = ids.length > 12 ? new Set(ids) : null;
    return this.units.filter(u => u.alive && u.side === side && u.folk < 0 && isPerson(u.role) && (selected ? selected.has(u.id) : ids.includes(u.id)));
  }
  protected emit(side: Side | 'both', e: GameEvent) { if (side === 'both') for (const q of this.events) q.push(e); else this.events[side]?.push(e); }
  /** Tells only those who can see the place. */
  protected show(p: P, e: GameEvent) { for (const s of this.sides) if (this.sees(s, p)) this.events[s].push(e); }
  /** The people a player commands. */
  protected alive(side: Side) { return this.units.filter((u) => u.alive && u.side === side && u.folk < 0 && isPerson(u.role)); }
  /** Everything a side has built. */
  works = (side: Side) => this.units.filter((u) => u.alive && u.side === side && BUILT.has(u.role));
  towers = (side: Side) => this.units.filter((u) => u.alive && u.side === side && u.role === 'tower');

  // ---------- orders ----------
  order(side: Side, o: Order) {
    if (this.over || this.out[side]) return; useMap(this.map);
    if (o.t === 'undo' || o.t === 'unqueue' || o.t === 'dismiss' || o.t === 'rebuild') return;
    if (o.t === 'escort' || o.t === 'defend' || o.t === 'patrol' || o.t === 'ping' || o.t === 'rally' || (o.t === 'move' && o.append)) return;
    if (o.t === 'buy') return this.buy(side, o.role);
    if (o.t === 'crown') return this.crown(side, o.id);
    if (o.t === 'upgrade') return this.upgrade(side, o.id);
    if (o.t === 'fort') return this.strengthen(side);
    if (o.t === 'develop' || o.t === 'policy' || o.t === 'trade' || o.t === 'standing' || o.t === 'production' || o.t === 'raze' || o.t === 'man' || o.t === 'propose' || o.t === 'offer' || o.t === 'pact' || o.t === 'answer' || o.t === 'betray' || o.t === 'choose') return;
    if (!("ids" in o)) return;
    const us = this.mine(side, o.ids);
    if (!us.length) return;
    if (o.t === 'attack') {
      const t = this.aimed(side, o.target);
      if (!t || !t.alive) return;
      for (const u of us) this.attack(u, t);
      return;
    }
    if (o.t === 'build' && o.what !== 'tower' && o.what !== 'trap') return;
    if (o.t === 'build' || o.t === 'help' || o.t === 'wall') {
      const t = o.t === 'help' ? this.works(side).find((q) => q.id === o.id) : o.t === 'wall' ? this.raise(side, { x: o.ax, z: o.az }, { x: o.bx, z: o.bz }) : this.found(side, o, o.what as 'tower' | 'trap'); if (!t) return;
      for (const u of us) { const site = u.site; this.drop(u); u.build = t; u.site = site; this.go(u, this.by(u, t)); }
      return;
    }
    for (const u of us) {
      const direct = o.t === 'move' && ((!this.hoods && !!o.formation) || this.directMarch(u));
      this.drop(u);
      if (direct) u.directMove = true;
    }
    if (o.t === 'move') {
      const c = nearestFree(o), cx = us.reduce((s, u) => s + u.x, 0) / us.length, cz = us.reduce((s, u) => s + u.z, 0) / us.length;
      const formation = this.hoods ? undefined : o.formation;
      const a = formation?.angle ?? Math.atan2(c.x - cx, c.z - cz);
      // Whoever finds a way of his own leads: those who come after him join it as far along as they can see. A crowd that stands together needs one search.
      const leads: { u: Unit; way: P[] }[] = [];
      const places = this.places(us, a, formation?.files), sa = Math.sin(a), ca = Math.cos(a);
      us.forEach((u, i) => {
        if (formation) u.facing = a;
        const [f, r] = places[i];
        u.goal = us.length === 1 ? c : { x: c.x + sa * f + ca * r, z: c.z + ca * f - sa * r };
        const lead = (goal: P) => {
          this.go(u, goal);
          if (u.path.length > 1) leads.push({ u, way: u.path.slice() });
        };
        if (!leads.length) return lead(u.goal);
        const g = nearestFree(u.goal), bit = this.bit(u);
        // In open terrain each soldier can walk straight to the assigned slot.
        if (formation && clear(u, g, this.fence, bit)) { u.path = [g]; u.mode = 'walk'; return; }
        const close: { u: Unit; way: P[]; distance: number }[] = [];
        for (const q of leads) {
          const distance = (u.x - q.u.x) ** 2 + (u.z - q.u.z) ** 2;
          if (distance < 45 * 45) close.push({ u: q.u, way: q.way, distance });
        }
        // Check the final segment lazily, only for leaders actually considered.
        close.sort((p, q) => p.distance - q.distance);
        let first: typeof close[number] | undefined;
        const end = (way: P[]) => {
          if (formation || clear(way[way.length - 2] ?? u, g, this.fence, bit)) way[way.length - 1] = g;
          u.path = way; u.mode = 'walk';
        };
        for (const q of close) {
          const way = q.way;
          if (formation && !clear(way[way.length - 2] ?? q.u, g, this.fence, bit)) continue;
          first ??= q;
          // A shortcut to the leader's last point might miss our own slot.
          let k = Math.min(3, way.length - (formation ? 2 : 1));
          while (k >= 0 && !clear(u, way[k], this.fence, bit)) k--;
          if (k >= 0) return end(way.slice(k));
        }
        if (first) {
          const to = findPath(u, first.u, this.fence, bit);
          if (to.length && dist(to[to.length - 1], first.u) < 2) {
            const way = [...to, ...first.way]; leads.push({ u, way }); return end(way.slice());
          }
        }
        lead(u.goal);
      });
    } else if (o.t === 'gather') {
      if (!SITES[o.site]) return;
      us.forEach((u, i) => { u.site = o.site; if (u.load) this.carry(u); else this.go(u, spot(SITES[o.site], u.id + i)); });
    } else if (o.t === 'guard') for (const u of us) if (u.role !== 'king') u.guard = true;
  }
  /** Whom an attack order names. */
  protected aimed(side: Side, key: string): Unit | null { for (const [u, id] of this.names[side]) if (id === key) return u; return null; }
  /** Where to stand to work on a building or to strike it, and whether somebody already stands there. */
  protected by(u: Unit, t: Unit): P { return beside(t, u.id); }
  protected close(u: Unit, t: Unit) { return dist(u, t) <= 4.5 || dist(u, nearestFree(this.by(u, t))) <= 0.8; }
  /** How far a building reaches from its middle, for blows. */
  protected bulk(t: Unit): number { return BUILT.has(t.role) ? 1.6 : 0; }
  protected reach(u: Unit, _t: Unit): number { return CFG.reach[u.role]; }
  /** Is this one out of reach for blows and shoves from the ground? */
  protected above(_: Unit) { return false; }
  /** How much of a blow gets through. */
  protected scale(_: Hit) { return 1; }
  protected buildSec(r: Role): number { return r === 'tower' ? T.buildTime : r === 'wall' ? CFG.wall.buildTime : CFG.trap.buildTime; }
  /** A building fell. */
  protected toppled(_t: Unit, _by: Unit | null) { this.refence(); }
  /** Why a tower cannot stand here, or null when it can. */
  static badSpot(p: P): boolean { return solid(p) || blocked(p) || bank(p) < 3 || roadDist(p) < 2.6 || FIELDS.some((q) => inSite(q, p, 1)) || HAMLETS.some((h) => dist(h, p) < CFG.captureRadius + 1); }
  /** Where walls may stand: anywhere people can walk, roads included, but not on bridges or squares. */
  static badWall(p: P): boolean { return solid(p) || blocked(p) || bank(p) < 0.4 || !!onBridge(p, 1.5) || HAMLETS.some((h) => dist(h, p) < 4) || HOMES.some((h) => dist(h, p) < 3); }
  /** Far enough from the homes of everybody else? */
  protected clearOf(side: Side, p: P, r: number) { return HOMES.every((h, s) => s === side || dist(h, p) >= r); }
  protected pay1(side: Side, c: Partial<Stock>): boolean {
    const s = this.stock[side];
    for (const k of KINDS_OF_GOODS) if ((s[k] ?? 0) < (c[k] ?? 0)) {
      this.emit(side, this.hoods ? { e: 'denied', why: k } : { e: 'denied', why: k, missing: shortfall(s, c)! });
      return false;
    }
    for (const k of KINDS_OF_GOODS) if (c[k]) s[k] = (s[k] ?? 0) - c[k]!; return true;
  }
  protected begun(side: Side, role: Work, p: P): Unit { const t = this.add(side, role, p); t.x = p.x; t.z = p.z; t.built = 0; t.hp = maxHp(t) * 0.15; return t; }
  protected found(side: Side, p: P, what: 'tower' | 'trap'): Unit | null {
    const far = this.clearOf(side, p, T.keepOut) && this.sees(side, p), all = this.works(side).filter((u) => u.role === what);
    if (all.length >= (what === 'tower' ? T.max : CFG.trap.max)) { this.emit(side, { e: 'denied', why: 'many' }); return null; }
    if (!far || (what === 'tower' ? Sim.badSpot(p) : Sim.badWall(p)) || this.units.some((u) => u.alive && u.role === what && dist(u, p) < (what === 'tower' ? T.spacing : 3) && (u.side === side || what === 'tower'))) { this.emit(side, { e: 'denied', why: 'place' }); return null; }
    return this.pay1(side, what === 'tower' ? T.cost[0] : { wood: CFG.trap.cost }) ? this.begun(side, what, p) : null;
  }
  /** Lays out a line of wall and returns the piece to start with. */
  protected raise(side: Side, a: P, b: P): Unit | null {
    const L = CFG.wall, d = Math.min(L.line, dist(a, b)), n = Math.max(1, Math.round(d / L.len)), k = dist(a, b) || 1, ux = (b.x - a.x) / k, uz = (b.z - a.z) / k; let first: Unit | null = null, bad = false;
    for (let i = 0; i < n; i++) {
      const p = { x: a.x + ux * L.len * (i + 0.5), z: a.z + uz * L.len * (i + 0.5) };
      if (Sim.badWall(p) || !this.sees(side, p) || !this.clearOf(side, p, T.keepOut) || this.units.some((u) => u.alive && u.role === 'wall' && dist(u, p) < 2.2)) { bad = true; continue; }
      if (this.works(side).filter((u) => u.role === 'wall').length >= L.max) { this.emit(side, { e: 'denied', why: 'many' }); break; }
      if (!this.pay1(side, { wood: L.cost })) break; const w = this.begun(side, 'wall', p); w.rot = Math.atan2(ux, uz); first ??= w;
    }
    if (!first && bad) this.emit(side, { e: 'denied', why: 'place' }); this.refence(); return first;
  }
  protected refence() {
    this.fence.fill(0); refenced(this.fence);
    for (const u of this.units) if (u.alive && u.role === 'wall') for (let k = -4; k <= 4; k++) for (const o of [-0.35, 0.35]) this.fence[cell({ x: u.x + Math.sin(u.rot) * k * 0.5 + Math.cos(u.rot) * o, z: u.z + Math.cos(u.rot) * k * 0.5 - Math.sin(u.rot) * o })] |= 1 << u.side;
  }
  /** Which walls are in this unit's way: those of everybody else. */
  protected bit(u: Unit): number { return u.side === WILD ? 15 : this.bits[u.side] & 15; }
  protected shut(u: Unit, p: P) { return blocked(p) || (this.fence[cell(p)] & this.bit(u)) !== 0; }
  protected upgrade(side: Side, id: number) {
    const t = this.works(side).find((q) => q.id === id); if (!t || t.built < 1 || t.up > 0) return;
    if (t.role === 'wall') {
      // The whole connected wall turns to stone, as far as the timber lasts.
      const all = this.works(side).filter((u) => u.role === 'wall'), run = [t]; for (let i = 0; i < run.length; i++) for (const w of all) if (!run.includes(w) && dist(w, run[i]) < CFG.wall.len * 1.5) run.push(w);
      for (const w of run) if (w.level === 0 && w.built >= 1 && w.up <= 0) { if (!this.pay1(side, { wood: CFG.wall.stone })) return; w.up = 4; } return;
    }
    const c = t.role === 'tower' && T.cost[t.level + 1]; if (c && this.pay1(side, c)) t.up = T.upgradeTime;
  }
  protected strengthen(side: Side) { const c = F.cost[this.forts[side]]; if (c && this.pay1(side, c)) { this.forts[side]++; this.emit(side, { e: 'fort', level: this.forts[side] }); } }
  /** How many people a side may have. */
  limit(side: Side) { return CFG.maxUnits + this.forts[side] * F.units; }
  protected go(u: Unit, p: P) { u.path = findPath(u, p, this.fence, this.bit(u)); u.mode = u.path.length ? 'walk' : 'idle'; }
  protected directMarch(_u: Unit) { return false; }
  protected attack(u: Unit, t: Unit) { this.drop(u); u.target = t; u.repath = 0; u.mode = 'walk'; }
  /** Forget the current order. */
  protected drop(u: Unit) { if (u.directMove) u.directMove = false; if (u.haltUntil) u.haltUntil = 0; if (u.facing !== undefined) u.facing = undefined; u.path = []; u.target = null; u.post = null; u.auto = false; u.guard = false; u.site = null; u.work = 0; u.build = null; u.goal = null; u.after = null; u.mode = 'idle'; }
  /** The fight is over: back to whatever this unit was doing. */
  protected calm(u: Unit) {
    const post = u.post, auto = u.auto; u.target = null; if (u.side === WILD) { u.path = []; u.mode = 'idle'; return; } u.post = null; // A beast keeps its den.
    u.auto = false; u.path = []; u.mode = 'idle';
    if (u.after?.alive) { u.target = u.after; u.after = null; u.repath = 0; return; } u.after = null;
    if (u.goal) { this.go(u, u.goal); return; }
    if (u.build) this.go(u, this.by(u, u.build)); else if (u.site !== null) { if (u.load) this.carry(u); else this.go(u, spot(SITES[u.site], u.id)); } else if (auto && post && !u.guard && dist(u, post) > 3) this.go(u, post);
  }
  protected buy(side: Side, role: Buyable) {
    if (role === 'catapult' || role === 'bomber' || role === 'templar' || role === 'medic' || role === 'spear' || role === 'rider') return; const cost = CFG.cost[role], s = this.stock[side];
    if (cost === undefined) return;
    if (this.alive(side).length + this.queue[side].length >= this.limit(side)) return this.emit(side, { e: 'denied', why: 'limit' });
    for (const k of ['food', 'wood'] as const) if (s[k] < cost[k]) return this.emit(side, { e: 'denied', why: k });
    s.food -= cost.food; s.wood -= cost.wood;
    this.queue[side].push({ role, left: CFG.spawnTime - this.forts[side] });
  }
  protected crown(side: Side, id: number) {
    const u = this.mine(side, [id])[0]; if (!u || u.role === 'king') return;
    if (this.stock[side].wood < CFG.crownCost) return this.emit(side, { e: 'denied', why: 'wood' });
    this.stock[side].wood -= CFG.crownCost; u.crown = CFG.crownTime; this.log.crowns.push({ side, time: this.time, x: round(u.x), z: round(u.z) });
  }

  // ---------- perception ----------
  /** Is this place in the side's sight? With `more`, whoever sees farther than 20 m sees so much farther still. */
  sees(side: Side, p: P, more = 0): boolean {
    if (this.gone[side] || this.bared === side) return true;
    const e = more ? this.far[side] : this.eyes[side]; if (!e.fresh || (more && this.farBy !== more)) this.look(side, e, more);
    return e.has(p);
  }
  /** What every side sees, sorted by place, and the same for what shows from `farBy` metres farther. Refreshed twice a step. */
  private eyes: Sight[] = []; private far: Sight[] = []; private farBy = 0;
  /** People have moved: whoever asks next looks again. */
  protected blink() { for (const e of this.eyes) e.fresh = false; for (const e of this.far) e.fresh = false; }
  /** Allies share what they see. */
  private look(side: Side, out: Sight, more: number) {
    if (more && more !== this.farBy) { this.farBy = more; for (const e of this.far) e.fresh = false; }
    const add = (p: P, r: number) => out.add(p.x, p.z, r > 20 ? r + more : r), r = this.sight(), eye = this.eye(), home = eye.home, ours = this.sides.map((s) => this.friend(s, side)); out.clear();
    for (const s of this.sides) if (ours[s] && !this.out[s]) add(HOMES[s], home); HAMLETS.forEach((h, i) => { const o = this.owners[i]; if (o !== null && ours[o]) add(h, eye.hamlet); });
    for (const u of this.units) if (u.alive && ours[u.side] && (u.built > 0 || this.hoods) && (u.role !== 'wall' || u.id % 2)) add(u, u.role === 'tower' ? eye.tower : BUILT.has(u.role) ? eye.house : r);
  }
  /** Where people of a group stand when they arrive: metres forward and sideways. */
  protected places(us: Unit[], _way: number, _files?: number): [number, number][] { return us.map((_, i) => slot(i)); }
  /** Those who march together keep together. */
  protected drill(_dt: number) {}
  protected held(_u: Unit) { return false; }
  protected eye(): { home: number; unit: number; hamlet: number; tower: number; house: number } { return { home: CFG.visionHome, unit: CFG.visionUnit, hamlet: CFG.visionHamlet, tower: T.vision, house: 7 }; }
  /** How far people see in this weather. */
  sight() { return this.eye().unit * (this.weather === 'fog' ? CFG.fogSight : 1); }
  /** Teams without a king left. They watch the rest of the match from above. */
  protected gone: boolean[] = [];
  protected near(side: Side, p: P, r: number) { return this.units.some((u) => u.alive && u.side === side && u.folk < 0 && isPerson(u.role) && dist(u, p) < r); }
  hidden(u: Unit) { return u.masked && u.still >= CFG.ambushStill && forestAt(u) >= 0; }
  protected visibleTo(side: Side, u: Unit) {
    if (u.role === 'trap') return this.units.some((q) => q.alive && this.friend(q.side, side) && q.role === 'thief' && dist(q, u) < CFG.spy);
    if (isPerson(u.role) && this.blessed(side, 'sight')) return true;
    return this.sees(side, u) && (!this.hidden(u) || this.gone[side] || this.bared === side || this.sides.some((s) => this.friend(s, side) && this.near(s, u, CFG.ambushReveal)));
  }
  blessed(side: Side, kind: Boon) { const b = this.boons[side]; return !!b && b.kind === kind && b.until > this.time; }
  /** Does this side know who hides under the hood? */
  knows(side: Side, u: Unit) { return !u.masked || this.spied[side].has(u); }
  /** A king with a fighter at his side is hard to hurt. */
  shielded(k: Unit) { return k.role === 'king' && this.units.some((u) => u.alive && u.side === k.side && isFighter(u.role) && dist(u, k) < CFG.shieldRadius); }

  zone(): number | null {
    if (this.time < CFG.zoneStart) return null;
    const k = Math.min(1, (this.time - CFG.zoneStart) / (CFG.zoneEnd - CFG.zoneStart));
    return CFG.zoneFrom + (CFG.zoneTo - CFG.zoneFrom) * k;
  }

  // ---------- simulation ----------
  step() {
    if (this.over) return; useMap(this.map);
    const dt = 1 / CFG.tick;
    this.n++; this.time = this.n / CFG.tick; this.blink(); this.spare = 2;
    if (this.n % CFG.tick === 0 && this.units.some((u) => !u.alive)) { for (const u of this.units) if (!u.alive) { this.fallen.push(u); for (const s of this.sides) { this.names[s].delete(u); this.spied[s].delete(u); this.foundKing[s].delete(u); } } this.units = this.units.filter((u) => u.alive); }
    this.economy(dt); this.sky(); this.wonders(dt); this.drill(dt);
    if (this.n % 3 === 0) this.watch();
    // Whoever moves second reaches the other first, so the order turns around every step.
    const turn = this.units.slice(); if (this.n % 2) turn.reverse();
    for (const u of turn) if (u.alive) { if (BUILT.has(u.role)) { if (u.built < 1 || u.up > 0 || u.role === 'tower' || u.role === 'trap' || u.hp < maxHp(u)) this.stand(u, dt); } else if (u.side === WILD) this.prowl(u, dt); else { this.advance(u, dt); this.deliver(u); } }
    this.spread();
    this.land(); this.walls();
    this.resolve();
    if (this.over) return;
    this.flags(dt);
    this.closing(dt);
    if (this.over) return;
    this.blink(); this.updateNames(dt);
    if (this.n % (CFG.tally * CFG.tick) === 0) this.book();
    if (this.n % (2 * CFG.tick) === 0) for (const s of this.sides) if (!this.out[s]) { const k = this.king(s); this.log.paths[s].push({ x: round(k.x), z: round(k.z) }); }
    if (this.n % CFG.tick === 0) this.traces = this.traces.filter((t) => this.time - t.born < CFG.printLife);
  }
  /** Weather is the same for everyone and depends on nothing but chance. */
  protected weatherDuration() {
    const [a, b] = CFG.weatherEvery;
    return (a + this.rnd() * (b - a)) * (this.weather === 'sun' ? 1 : CFG.weatherShare);
  }
  /** What may come after the sun. */
  protected get skies(): readonly Weather[] { return ['fog', 'rain', 'fog', 'storm']; }
  protected sky() {
    if (this.time < this.skyAt) return; const was = this.weather;
    this.weather = was === 'sun' ? this.skies[Math.floor(this.rnd() * this.skies.length)] : 'sun';
    this.skyAt = this.time + this.weatherDuration(); this.emit('both', { e: 'weather', kind: this.weather });
  }
  protected towerReach(level: number): number { return T.range[level]; }
  protected towerAim(target: Unit): P { return { x: target.x, z: target.z }; }
  protected grow(t: Unit) { t.level++; }
  /** A tower grows, and shoots at the nearest rival once it stands. */
  protected stand(t: Unit, dt: number) {
    if (t.up > 0 && (t.up -= dt) <= 0) { const was = maxHp(t); t.up = 0; this.grow(t); t.hp += maxHp(t) - was; if (t.role === 'tower') this.emit(t.side, { e: 'built', x: round(t.x), z: round(t.z), level: t.level, kind: 'tower' }); }
    if (t.built < 1 || (t.role !== 'tower' && t.role !== 'trap')) return;
    if (t.role === 'trap') { const f = this.units.find((q) => q.alive && !this.friend(q.side, t.side) && !BUILT.has(q.role) && dist(q, t) < CFG.trap.radius); if (f) { this.hits.push({ by: null, from: { x: t.x + 0.1, z: t.z }, to: f, dmg: CFG.trap.dmg, kind: 'stab' }); this.show(t, { e: 'trap', x: round(t.x), z: round(t.z) }); t.alive = false; t.lostAt = this.time; } return; }
    const pot = t.level === 3; t.mode = 'fight'; if ((this.n + t.id) % (CFG.tick * (pot ? 2 : 1))) return; let best: Unit | null = null, bd = this.towerReach(t.level);
    for (const f of this.units) if (f.alive && !this.friend(f.side, t.side) && !BUILT.has(f.role)) { const d = dist(t, f); if (d < bd && this.visibleTo(t.side, f)) { bd = d; best = f; } }
    if (!best) return; const from = { x: t.x, z: t.z };
    if (!pot) { this.hits.push({ by: t, from, to: best, dmg: T.dmg[t.level], kind: 'arrow' }); return; }
    // The highest tower hurls pots of fire.
    const spot = this.towerAim(best);
    this.swings.push({ by: t, to: best, spot, kind: 'magic', at: this.time + CFG.wind.tower - 0.001 }); this.show(t, { e: 'wind', x: round(spot.x), z: round(spot.z), fx: round(t.x), fz: round(t.z), kind: 'magic', t: CFG.wind.tower, side: t.side });
  }
  protected construct(u: Unit, dt: number) {
    const t = u.build!;
    if (!t.alive || (t.built >= 1 && t.hp >= maxHp(t))) {
      // On to the next unfinished work nearby, then back to the old job.
      const next = this.works(u.side).filter((w) => w.built < 1 && dist(w, u) < 45).sort((a, b) => dist(a, u) - dist(b, u))[0]; u.build = next ?? null;
      if (next) this.go(u, this.by(u, next)); else if (u.site !== null) this.go(u, spot(SITES[u.site], u.id)); else u.mode = 'idle'; return;
    }
    if (u.path.length) return; if (!this.close(u, t)) { this.go(u, nearestFree(this.by(u, t))); if (!u.path.length) u.build = null; return; }
    u.mode = 'work'; u.still = 0; const k = u.role === 'peasant' ? 1 : 0.5, sec = this.buildSec(t.role);
    if (t.built < 1) { const d = Math.min(1 - t.built, (dt * k) / sec); t.built += d; t.hp += maxHp(t) * 0.85 * d; if (t.built > 0.9999) { t.built = 1; this.emit(t.side, { e: 'built', x: round(t.x), z: round(t.z), level: 0, kind: t.role as Work }); } }
    else t.hp = Math.min(maxHp(t), t.hp + T.repair * k * dt);
  }

  // ---------- surprises ----------
  protected bless(side: Side, kind: Boon = (['might', 'swift', 'sight'] as const)[Math.floor(this.rnd() * 3)]) { this.boons[side] = { kind, until: this.time + CFG.boon[kind] }; for (const s of this.sides) this.emit(s, { e: 'boon', kind, mine: s === side, side }); }
  protected wonders(dt: number) {
    this.dens.forEach((d, i) => {
      if (d.back > this.time || this.zone() !== null || this.units.some((u) => u.alive && u.den === i)) return;
      for (let k = 0; k < (d.role === 'wolf' ? 3 : 1); k++) { const u = this.add(WILD, d.role, { x: d.at.x + Math.cos(k * 2.1) * 2.6, z: d.at.z + Math.sin(k * 2.1) * 2.6 }); u.den = i; u.post = { x: u.x, z: u.z }; }
    });
    if (this.time >= this.chestAt) {
      this.chestAt = this.time + CFG.chest.every;
      // Always in pairs, one on each side of the valley.
      for (let k = 0; k < 40 && this.chests.length < CFG.chest.max && this.zone() === null; k++) { const p = { x: round((this.rnd() - 0.5) * (W - 38)), z: round((this.rnd() - 0.5) * (H - 36)) }, all = twins(p).map((q) => ({ x: round(q.x), z: round(q.z) })); if (all.some((q) => solid(q) || bank(q) < 3) || HOMES.some((h) => dist(h, p) < 38) || HAMLETS.some((h, i) => dist(h, p) < VILLAGE_R[i] + 3) || WONDERS.some((h) => dist(h, p) < 12) || this.chests.some((c) => dist(c, p) < 25)) continue; this.chests.push(...all); break; }
    }
    for (const c of [...this.chests]) { const u = this.units.find((q) => q.alive && q.side !== WILD && isPerson(q.role) && dist(q, c) < 2); if (u) { this.chests = this.chests.filter((q) => q !== c); this.open(u.side, c); } }
    this.shrines.forEach((q, i) => {
      if (q.ready > this.time) return; const at = this.sides.filter((s) => this.near(s, SHRINES[i], CFG.shrine.radius)); if (!at.length || at.some((s) => !this.friend(s, at[0]))) { if (!at.length) q.k = 0; return; }
      if (!at.includes(q.side)) { q.side = at[0]; q.k = 0; } q.k += dt / CFG.shrine.time; if (q.k >= 1) { q.k = 0; q.ready = this.time + CFG.shrine.rest; this.bless(q.side); }
    });
  }
  protected open(side: Side, c: P) {
    const roll = this.rnd(), at = { x: round(c.x), z: round(c.z) };
    if (roll < 0.6) { const kind: Goods = roll < 0.3 ? 'food' : 'wood'; this.stock[side][kind]! += CFG.chest.goods; this.earned[side] += CFG.chest.goods; this.made[side][kind] += CFG.chest.goods; this.emit(side, { e: 'chest', ...at, gift: kind, n: CFG.chest.goods }); }
    else if (roll < 0.75 && this.alive(side).length < this.limit(side)) { this.add(side, 'knight', { x: c.x + 1.8, z: c.z + 1.2 }); this.emit(side, { e: 'chest', ...at, gift: 'knight', n: 1 }); }
    else if (roll < 0.87) { this.emit(side, { e: 'chest', ...at, gift: 'boon', n: 1 }); this.bless(side); }
    else { for (const k of [-1, 1]) { const u = this.add(WILD, 'wolf', { x: c.x + k * 3.5, z: c.z + 1 }); u.post = { x: u.x, z: u.z }; } this.emit(side, { e: 'chest', ...at, gift: 'wolves', n: 2 }); }
  }
  /** Beasts guard their den: they chase whoever comes close, but not far. */
  protected prowl(u: Unit, dt: number) {
    u.swing = Math.max(0, u.swing - dt); if (u.push.x || u.push.z) { const p = { x: u.x + u.push.x * 0.5, z: u.z + u.push.z * 0.5 }; if (!this.shut(u, p)) { u.x = p.x; u.z = p.z; } u.push = { x: 0, z: 0 }; }
    const post = u.post!, t = u.target;
    if (t && (!t.alive || dist(u, post) > CFG.wild.leash || dist(t, u) > 24)) { u.target = null; this.go(u, post); }
    else if (t && dist(u, t) <= CFG.reach[u.role] + this.bulk(t) + (u.mode === 'fight' ? 1 : 0)) { u.path = []; u.mode = 'fight'; if (u.swing <= 0) this.begin(u, t); return; }
    else if (t && (u.repath -= dt) <= 0) { u.mode = 'walk'; this.chase(u, t); }
    if (!u.target && dist(u, post) < 6) { u.hp = Math.min(maxHp(u), u.hp + 12 * dt); let bd: number = CFG.wild.aggro; if ((this.n + u.id) % 4 === 0) for (const q of this.units) if (Math.abs(q.x - u.x) < bd && q.alive && q.side !== WILD && isPerson(q.role) && !this.hidden(q) && dist(q, u) < bd) { bd = dist(q, u); u.target = q; u.repath = 0; } }
    this.walk(u, (u.role === 'troll' ? 0.7 : 1.05) * CFG.speed * dt); if (!u.path.length && u.mode === 'walk' && !u.target) u.mode = 'idle';
  }

  /** Moves along the path and returns the distance covered. */
  protected walk(u: Unit, left: number) {
    let moved = 0;
    while (left > 0 && u.path.length) {
      const p = u.path[0], d = dist(u, p);
      const look = (r: number) => (d > 0.01 ? this.fence[cell({ x: u.x + ((p.x - u.x) / d) * Math.min(d, r), z: u.z + ((p.z - u.z) / d) * Math.min(d, r) })] : 0), ahead = (this.fence[cell(p)] | look(1.1)) & this.bit(u);
      // Something new stands in the way for good: look for another path. A corner that is merely close by does not count, or people would walk on the spot beside it.
      if ((this.fence[cell(p)] | look(0.4)) & this.bit(u) & HARD && this.time - (u.turnedAt ?? -9) > 1.5) {
        // Once is enough: a route that has just been found may still brush a corner, and that is fine.
        u.turnedAt = this.time; const end = u.goal ?? u.path[u.path.length - 1]; u.path = []; if (u.target) return moved; const goal = u.goal; this.go(u, end); u.goal = goal; if (!u.path.length) return moved; continue;
      }
      if (ahead & ~HARD) {
        // Beside a breach a crowd easily pushes somebody against the wall. He walks round its end if there is a way, instead of hacking at it.
        if (!this.hoods && this.time - (u.turnedAt ?? -9) > 1.5) {
          u.turnedAt = this.time; const bit = this.bit(u), way = findPath(u, u.path[u.path.length - 1], this.fence, bit); let from: P = u;
          if (way.length && way.every((q) => { const ok = clear(from, q, this.fence, bit); from = q; return ok; })) { u.path = way; const q = way[0], k = dist(u, q) || 1, m = Math.min(left, k); u.x += ((q.x - u.x) / k) * m; u.z += ((q.z - u.z) / k) * m; return moved + m; }
        }
        // A wall in the way: break it, then carry on.
        const w = this.units.filter((q) => q.alive && (q.role === 'wall' || q.role === 'gate') && !this.friend(q.side, u.side) && dist(q, u) < 9).sort((a, b) => dist(a, u) - dist(b, u))[0];
        if (w && u.target !== w) { u.after = u.target; u.target = w; u.auto = false; u.path = []; u.repath = 0; return moved; }
      }
      if (d <= left) { u.x = p.x; u.z = p.z; u.path.shift(); left -= d; moved += d; }
      else { u.x += ((p.x - u.x) / d) * left; u.z += ((p.z - u.z) / d) * left; moved += left; left = 0; }
    }
    return moved;
  }
  king(side: Side) { return this.units.find((u) => u.side === side && u.role === 'king')!; }

  protected economy(dt: number) {
    if (this.n % (CFG.regrow * CFG.tick) === 0) this.felled = this.felled.map((f) => Math.max(0, f - 1));
    for (const s of this.sides) {
      if (this.out[s]) continue; const g = ((1 + this.forts[s] * F.income) / CFG.castleEvery + this.owners.filter((o) => o === s).length / CFG.hamletEvery) * CFG.handicap[this.levels[s]].gain * dt;
      this.stock[s].food += g; this.stock[s].wood += g; this.earned[s] += 2 * g; this.made[s].food += g; this.made[s].wood += g;
      for (const q of this.queue[s]) q.left -= dt;
      while (this.queue[s][0]?.left <= 0) {
        const { role } = this.queue[s].shift()!;
        const u = this.add(s, role, fromCastle(s, { x: 0, z: 6 }));
        if (role === 'peasant') this.order(s, { t: 'gather', ids: [u.id], site: HOME_FIELD[s] });
        else this.go(u, { x: HOMES[s].x + (this.rnd() - 0.5) * 14, z: HOMES[s].z + (this.rnd() - 0.5) * 14 });
        this.emit(s, { e: 'spawn', role });
      }
    }
  }

  /** How close a rival has to come before somebody goes at him unasked, and how far he follows. With `crowd` he leaves a rival to others if enough of them are at him. */
  protected temper(_: Unit): { aggro: number; leash: number; crowd: boolean } { return CALM; }
  /** Has he followed this rival too far from his place? */
  protected strays(u: Unit, _t: Unit, d: number) { return d > this.temper(u).leash; }
  /** Does he leave the march for a fight? */
  protected eager(_: Unit) { return false; }
  /** A stronghold assault can continue against buildings once the defenders are gone. */
  protected raidTarget(_u: Unit): Unit | null { return null; }
  /** Fighters without orders look after themselves and their king. */
  protected watch() {
    const on = new Map<Unit, number>(); for (const q of this.units) if (q.alive && q.target) on.set(q.target, (on.get(q.target) ?? 0) + 1);
    const prey = this.sides.map((s) => this.units.filter((f) => f.alive && !this.friend(f.side, s) && !QUIET.has(f.role)));
    for (const u of this.units) {
      if (!u.alive || !isFighter(u.role) || u.site !== null || u.build || u.target || (u.mode !== 'idle' && !u.guard)) continue;
      const king = this.king(u.side), { aggro, crowd } = this.temper(u); let best: Unit | null = null, bd = Infinity;
      for (const f of prey[u.side]) {
        if (!u.guard && Math.abs(f.x - u.x) > aggro + 6) continue;
        const near = Math.min(dist(u, f), u.guard ? dist(king, f) : Infinity) + (f.role === 'tower' ? 6 : 0), d = near + (u.role === 'thief' && f.role === 'witch' && this.knows(u.side, f) ? -5 : 0) + 1.6 * (on.get(f) ?? 0);
        if (d < bd && (crowd ? d : near) < aggro && this.visibleTo(u.side, f)) { bd = d; best = f; }
      }
      if (best) { u.target = best; u.auto = true; u.post = { x: u.x, z: u.z }; u.repath = 0; }
    }
  }

  protected advance(u: Unit, dt: number) {
    if (u.push.x || u.push.z) { const k = Math.min(1, dt * 7), p = { x: u.x + u.push.x * k, z: u.z + u.push.z * k }; if (!this.shut(u, p)) { u.x = p.x; u.z = p.z; } u.push = Math.hypot(u.push.x, u.push.z) < 0.1 ? { x: 0, z: 0 } : { x: u.push.x * (1 - k), z: u.push.z * (1 - k) }; }
    u.crown = Math.max(0, u.crown - dt); u.swing = Math.max(0, u.swing - dt);
    if (u.hp < maxHp(u) && this.time - u.hurt > CFG.healAfter && isHome(u.side, u)) u.hp = Math.min(maxHp(u), u.hp + CFG.heal * dt);
    const t = u.target;
    if (t) {
      const home = u.guard ? this.king(u.side) : u.post;
      if (!t.alive || !this.visibleTo(u.side, t) || (u.auto && home && this.strays(u, t, dist(u, home)))) this.calm(u);
      else if (dist(u, t) <= this.reach(u, t) + this.bulk(t) + (u.mode === 'fight' ? 1 : 0)) {
        u.path = []; u.mode = 'fight'; u.still = 0;
        if (u.swing <= 0) this.begin(u, t);
        return;
      } else { u.mode = 'walk'; if ((u.repath -= dt) <= 0) this.chase(u, t); }
    } else this.attend(u, dt);
    const moved = this.walk(u, CFG.speed * dt * (this.blessed(u.side, 'swift') ? CFG.boon.speed : 1)); const held = this.held(u); if (u.goal && !u.path.length && !u.target && !held) { u.goal = null; if (u.directMove) u.directMove = false; }
    if (u.build && !u.target) this.construct(u, dt); else if (u.site !== null && !u.target) this.gather(u, dt);
    if (moved > 0) { u.still = 0; this.walked(u, moved); }
    else u.still += dt;
    if (!u.path.length && u.mode === 'walk' && !u.target && !held) u.mode = 'idle';
  }

  /** A bodyguard keeps by his king. */
  protected attend(u: Unit, dt: number) {
    if (!u.guard || (u.repath -= dt) > 0) return;
    const k = this.king(u.side), [f, r] = SLOTS[1 + (u.id % 6)], p = { x: k.x + r * 1.3, z: k.z + f * 1.3 }; u.repath = 0.5;
    if (dist(u, p) > 2.2) this.go(u, p);
  }

  /** Follows a moving target. Only a few people a step may look for a way around; the rest keep walking and ask again. */
  protected spare = 0;
  protected chase(u: Unit, t: Unit) {
    const bit = this.bit(u); u.repath = dist(u, t) < 8 ? 0.2 : 0.6;
    if (dist(u, t) < 45 && clear(u, t, this.fence, bit)) u.path = [{ x: t.x, z: t.z }];
    // A way that still leads there is good enough. If the first ones looked for a new one again and again, those behind them would never get their turn and stand.
    else if (!this.hoods && u.path.length && dist(u.path[u.path.length - 1], t) < this.bulk(t) + 2.5 + dist(u, t) * 0.15) return;
    else if (this.spare-- > 0) { u.path = findPath(u, this.bulk(t) > 1.6 ? this.by(u, t) : t, this.fence, bit); if (!u.path.length) u.repath = 1.5; } else u.repath = 0.1;
  }
  /** What kind of blow comes next. */
  protected manner(u: Unit, t: Unit): Blow { return u.role === 'witch' ? 'magic' : u.role === 'archer' ? 'arrow' : u.role === 'bomber' ? 'bomb' : (u.role === 'knight' || u.role === 'templar') && u.blows % CFG.sweepEvery === 0 ? 'sweep' : u.role === 'thief' && (t.mode !== 'fight' || t.target !== u) && !BUILT.has(t.role) ? 'stab' : u.role === 'troll' ? 'sweep' : 'blade'; }
  protected begin(u: Unit, t: Unit, passing = false) {
    u.swing = CFG.strike[u.role]; u.blows++;
    const attack = this.manner(u, t), wind = CFG.wind[u.role];
    // A passing cut cannot sweep or knock the other marcher off course.
    const kind = passing && (attack === 'sweep' || attack === 'charge') ? 'blade' : attack;
    const swing: Swing = { by: u, to: t, spot: { x: t.x, z: t.z }, kind, passing, at: this.time + wind - 0.001 };
    // A passing blow commits at contact. Neither marcher has to stop for the
    // animation. Stationary bows also lock shots inside true firing range.
    if (passing || (!this.hoods && kind === 'arrow' && !BUILT.has(t.role) && dist(u, t) <= this.reach(u, t))) {
      swing.origin = { x: u.x, z: u.z };
    }
    this.swings.push(swing);
    const e: GameEvent = { e: 'wind', x: round(t.x), z: round(t.z), fx: round(u.x), fz: round(u.z), kind, t: wind, side: u.side };
    if (kind === 'stone') {
      for (const s of this.sides) if (this.sees(s, u) && this.visibleTo(s, t)) this.emit(s, e);
    } else this.show(u, e);
    if (u.masked) { u.masked = false; u.unseen = 0; }
  }
  /** Resolve attacks after their delay. A released arrow keeps its launch position if the archer moves. */
  protected land() {
    const now = this.swings.filter((q) => q.at <= this.time); if (!now.length) return; this.swings = this.swings.filter((q) => q.at > this.time);
    for (const { by, to, spot, kind, origin, passing } of now) {
      if (kind === 'stone' && (by.target !== to || this.friend(by.side, to.side) || !this.visibleTo(by.side, to) || dist(by,to) < CFG.siege.catapult.min)) continue;
      if (!by.alive || (!origin && by.mode !== 'fight')) continue;
      if (origin && (!to.alive || this.friend(by.side, to.side) || !this.visibleTo(by.side, to))) continue;
      const from = origin ?? { x: by.x, z: by.z };
      const dmg = (passing ? CFG.siege.fray.passing : 1) * (by.role === 'tower' ? T.dmg[by.level] : CFG.dmg[by.role]) *
        (kind === 'stab' ? CFG.stab : 1) * this.experience(by) * (this.blessed(by.side, 'might') ? CFG.boon.dmg : 1);
      const foes = (p: P, r: number) => this.units.filter((q) => q.alive && !this.friend(q.side, by.side) && dist(q, p) < r + Math.max(0, this.bulk(q) - 0.2) && q.role !== 'trap');
      if (kind === 'magic') this.show(spot, { e: 'blast', x: round(spot.x), z: round(spot.z) }); else if (kind === 'bomb') this.show(spot, { e: 'blast', x: round(spot.x), z: round(spot.z), small: true });
      if (kind === 'magic' || kind === 'bomb') for (const q of foes(spot, kind === 'bomb' ? CFG.siege.bomb.radius : CFG.fireRadius)) this.hits.push({ by, from, to: q, dmg, kind, passing });
      else if (kind === 'sweep') for (const q of foes(to.alive ? to : spot, CFG.sweepRadius)) { this.hits.push({ by, from, to: q, dmg, kind, passing }); if (!BUILT.has(q.role) && q.role !== 'troll') { const d = dist(q, by) || 1; const p = this.hoods ? CFG.sweepPush : CFG.siege.fray.sweep; q.push = { x: ((q.x - by.x) / d) * p, z: ((q.z - by.z) / d) * p }; } }
      else if (to.alive && (origin || dist(by, to) < this.reach(by, to) + Math.max(1.6, this.bulk(to)))) { this.hits.push({ by, from, to, dmg, kind, passing }); if (kind === 'charge' && !BUILT.has(to.role) && to.role !== 'spear' && to.role !== 'ram' && to.role !== 'troll') { const d = dist(to, by) || 1, p = CFG.siege.charge.push; to.push = { x: ((to.x - by.x) / d) * p, z: ((to.z - by.z) / d) * p }; } }
    }
  }
  /** How far apart these two stand. */
  protected room(a: Unit, b: Unit): number { return a.role === 'tower' || b.role === 'tower' ? 2.3 : a.role === 'rider' && b.role === 'rider' && a.side === b.side ? HORSES : a.mode === 'fight' || b.mode === 'fight' ? 3 : a.role === 'rider' || b.role === 'rider' ? 2.4 : 1.5; }
  /** Where `u` ends up when `_by` pushes him `k` metres that way. */
  protected shove(u: Unit, _by: Unit, dx: number, dz: number, k: number): P { return { x: u.x + dx * k, z: u.z + dz * k }; }
  /** Bound to his place by work, so nobody moves him. */
  protected rooted(u: Unit): boolean { return u.mode === 'work'; }
  /** How far each of two people `d` metres apart gives way in one step when they should stand `wide` metres apart. */
  protected press(_a: Unit, _b: Unit, d: number, wide: number): number { return Math.min(0.09, (wide - d) / 2) * (wide === 2.3 ? 4 : wide === HORSES ? 2.6 : wide === 3 ? 1.9 : 1); }
  /** Figures keep a little distance, so that a group never melts into one. */
  protected spread() {
    const us = this.units.filter((u) => u.alive && !this.rooted(u) && (u.role === 'tower' || !BUILT.has(u.role)) && !this.above(u)), n = us.length;
    if (!this.hoods && n >= 160) return this.spreadCrowd(us);
    // Nearly every pair is far apart, so positions lie side by side in plain arrays and most pairs cost one comparison.
    if (this.xs.length < n) { this.xs = new Float64Array(n * 2); this.zs = new Float64Array(n * 2); } const xs = this.xs, zs = this.zs; for (let i = 0; i < n; i++) { xs[i] = us[i].x; zs[i] = us[i].z; }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const ex = xs[i] - xs[j]; if (ex >= HORSES || ex <= -HORSES) continue; const ez = zs[i] - zs[j]; if (ez >= HORSES || ez <= -HORSES) continue;
      const d = Math.sqrt(ex * ex + ez * ez);
      if (d >= HORSES) continue;
      const a = us[i], b = us[j];
      if (!this.separate(a, b, d)) continue;
      xs[i] = a.x; zs[i] = a.z; xs[j] = b.x; zs[j] = b.z;
    }
  }

  private separate(a: Unit, b: Unit, d: number) {
    const wide = this.room(a, b);
    if (d >= wide) return false;
    const k = this.press(a, b, d, wide);
    const ang = d < 0.05 ? a.id * 2.4 : Math.atan2(b.z - a.z, b.x - a.x), dx = Math.cos(ang), dz = Math.sin(ang);
    const p = this.shove(a, b, -dx, -dz, k), q = this.shove(b, a, dx, dz, k);
    if (a.role !== 'tower' && !this.shut(a, p)) { a.x = p.x; a.z = p.z; }
    if (b.role !== 'tower' && !this.shut(b, q)) { b.x = q.x; b.z = q.z; }
    return true;
  }

  // Scratch space only. The index is rebuilt every tick and never saved.
  #bands = new Uint32Array(0);
  /** One bit per unit in each axis band. A band includes its two neighbours,
   * so intersecting X and Z gives every possible contact. Visit bits in the
   * same order as the simple loop: each shove affects the following pairs. */
  private spreadCrowd(us: Unit[]) {
    const words = Math.ceil(us.length / 32), width = Math.ceil(HORSES);
    const radius = Math.ceil(Math.max(W, H) / (2 * width)), axis = (2 * radius + 3) * words;
    if (this.#bands.length < 2 * axis) this.#bands = new Uint32Array(2 * axis);
    const bands = this.#bands;
    bands.fill(0, 0, 2 * axis);
    const band = (x: number) => (Math.max(-radius, Math.min(radius, Math.floor(x / width))) + radius + 1) * words;
    const toggle = (slot: number, bit: number) => {
      bands[slot - words] ^= bit;
      bands[slot] ^= bit;
      bands[slot + words] ^= bit;
    };
    for (let i = 0; i < us.length; i++) {
      const word = i >>> 5, bit = 1 << (i & 31);
      toggle(band(us[i].x) + word, bit);
      toggle(axis + band(us[i].z) + word, bit);
    }
    for (let i = 0; i < us.length; i++) {
      const a = us[i];
      let x = band(a.x), z = axis + band(a.z);
      for (let word = (i + 1) >>> 5; word < words; word++) {
        let mask = word === (i >>> 5) ? -1 << ((i + 1) & 31) : -1;
        while (true) {
          const candidates = bands[x + word] & bands[z + word] & mask;
          if (!candidates) break;
          const bit = candidates & -candidates;
          mask = ~(bit | (bit - 1)); // only indices above this one, even if a changes band
          const b = us[word * 32 + 31 - Math.clz32(bit)];
          const d = dist(a, b);
          if (d >= HORSES) continue;
          const bx = band(b.x), bz = axis + band(b.z);
          if (!this.separate(a, b, d)) continue;
          // Only b can be a candidate again. Re-read a's query position too.
          x = band(a.x); z = axis + band(a.z);
          const nx = band(b.x), nz = axis + band(b.z);
          if (bx !== nx) { toggle(bx + word, bit); toggle(nx + word, bit); }
          if (bz !== nz) { toggle(bz + word, bit); toggle(nz + word, bit); }
        }
      }
    }
  }
  private xs = new Float64Array(256); private zs = new Float64Array(256);

  /** Footprints appear only where the rival was not watching: tracks tell where someone went, not who walks right there. */
  protected walked(u: Unit, moved: number) {
    if (!this.hoods) return; u.stride += moved;
    if (u.stride < CFG.printEvery) return;
    u.stride = 0;
    if (onBridge(u) || anyCastle(u) || this.weather === 'rain' || this.weather === 'storm' || this.sides.some((s) => !this.out[s] && !this.friend(s, u.side) && this.visibleTo(s, u))) return;
    const next = u.path[0] ?? u.target ?? u;
    this.traces.push({ x: round(u.x), z: round(u.z), a: round(Math.atan2(next.x - u.x, next.z - u.z)), king: u.role === 'king' || u.crown > 0, born: this.time, side: u.side, known: 0 });
  }

  // ---------- work ----------
  /** Heads for the nearest place that takes goods: home or an own village. */
  protected carry(u: Unit) {
    const p = [HOMES[u.side], ...HAMLETS.filter((_, i) => this.owners[i] === u.side)].sort((a, b) => dist(a, u) - dist(b, u))[0];
    this.go(u, { x: p.x + ((u.id * 7) % 5) - 2, z: p.z + ((u.id * 3) % 5) + 0.5 });
  }
  protected gather(u: Unit, dt: number) {
    if (u.path.length) return;
    if (u.load) { this.carry(u); return; }
    let q = SITES[u.site!]; const f = u.site! - FIELDS.length;
    // Nothing left to fell: on to the nearest forest that still stands.
    if (f >= 0 && u.folk < 0 && this.felled[f] >= CFG.trees) {
      const n = FORESTS.map((_, i) => i).filter((i) => this.felled[i] < CFG.trees).sort((a, b) => dist(FORESTS[a], u) - dist(FORESTS[b], u))[0];
      if (n === undefined) { u.mode = 'idle'; return; } u.site = FIELDS.length + n; q = SITES[u.site];
    }
    if (!inSite(q, u, 1.5)) { this.go(u, spot(q, u.id)); if (!u.path.length) u.site = null; return; }
    u.mode = 'work'; u.still = 0; u.work += dt * CFG.handicap[this.levels[u.side]].gain;
    if (u.work < CFG.gatherTime) return;
    u.work = 0; u.load = f >= 0 ? 'wood' : 'food'; u.amount = this.armful(u) * (q.rich ? 2 : 1);
    if (f >= 0 && u.folk < 0) { const i = u.site! - FIELDS.length; this.felled[i]++; this.show(u, { e: 'tree', x: round(u.x), z: round(u.z), forest: i }); }
    this.carry(u);
  }
  protected armful(u: Unit): number { return CFG.load * (u.role === 'peasant' ? CFG.peasantLoad : 1); }
  /** Is this a place that takes goods? */
  protected store(u: Unit) { return dist(u, HOMES[u.side]) <= CFG.dropRadius || HAMLETS.some((h, i) => this.owners[i] === u.side && dist(u, h) < CFG.dropRadius); }
  /** Hands over the goods at home or in an own village, then goes back to work. */
  protected deliver(u: Unit) {
    if (!u.load || !this.store(u)) return;
    this.pay(u.side, u.load, u.amount, u, false); u.load = null; u.amount = 0;
    if (u.site !== null && !u.target) this.go(u, spot(SITES[u.site], u.id));
  }
  protected pay(side: Side, kind: Goods, n: number, p: P, loot: boolean) { this.stock[side][kind] = (this.stock[side][kind] ?? 0) + n; this.earned[side] += n; this.made[side][kind] += n; this.emit(side, { e: 'gain', x: round(p.x), z: round(p.z), n, kind, loot }); }

  // ---------- fighting ----------
  /** Archers on the castle walls shoot at rivals who come close. */
  protected walls() {
    if (this.n % CFG.tick) return;
    for (const s of this.sides) {
      if (this.out[s]) continue; let best: Unit | null = null, bd: number = F.range[this.forts[s]];
      for (const f of this.units) if (f.alive && !this.friend(f.side, s) && !BUILT.has(f.role)) { const d = dist(HOMES[s], f); if (d < bd && this.visibleTo(s, f)) { bd = d; best = f; } }
      if (best) this.hits.push({ by: null, side: s, from: fromCastle(s, { x: 0, z: 10 }), to: best, dmg: F.dmg[this.forts[s]], kind: 'arrow' });
    }
  }
  /** All blows of one moment land together, so nobody gains from being listed first. */
  /** Does he go at whoever has just hit him? */
  protected minds(_u: Unit, _by: Unit) { return true; }
  protected observesLoss(side: Side, u: Unit) { return this.sees(side, u); }
  protected damaged(_h: Hit) {}
  protected experience(by: Unit): number { return by.kills >= CFG.vetKills ? CFG.vetDmg : 1; }
  protected worthy(_by:Unit,_victim:Unit) { return true; }
  protected wagon(_u: Unit) { return false; }
  protected prepareHit(_h: Hit) {}
  /** A blow that may not land at all, see the armistice of the stronghold. */
  protected harmless(_h: Hit) { return false; }
  protected dropLoad(t: Unit, by: Unit | null) {
    if (by && t.load && by.alive && by.side !== WILD) this.pay(by.side, t.load, t.amount, by, true);
  }
  protected resolve() {
    const dead = new Map<Unit, Hit>();
    for (const h of this.hits) {
      const t = h.to; if (!t.alive || this.harmless(h)) continue;
      this.prepareHit(h);
      const n = h.dmg * this.scale(h) * (this.shielded(t) ? CFG.shield : 1) * (h.by && isPerson(h.by.role) ? CFG.handicap[this.levels[h.by.side]].deal : 1) * (isPerson(t.role) ? CFG.handicap[this.levels[t.side]].take : 1); t.hurt = this.time;
      // hurt also tracks the attacker for visibility. Only the recipient loses pace.
      if (!this.hoods && !h.passing && n > 0 && isFighter(t.role)) t.struckAt = this.n;
      for (const u of [h.by, t]) if (u && isPerson(u.role)) { u.masked = false; u.unseen = 0; u.hurt = this.time; }
      for (const [q, m] of this.parry(t, n)) {
        q.hp -= m; q.hurt = this.time;
        const e: GameEvent = { e: 'hit', x: round(q.x), z: round(q.z), fx: round(h.from.x), fz: round(h.from.z), kind: h.kind, n: Math.round(m), side: q.side, king: q.role === 'king' };
        if (h.flaming) e.flaming = true;
        if (h.kind === 'stone' || h.flaming) {
          // A hit on a visible wall must never pinpoint a launcher in the fog.
          for (const s of this.sides) if (this.sees(s, q)) this.emit(s, this.sees(s, h.from) ? e : { ...e, fx:e.x, fz:e.z });
        } else this.show(q, e);
        if (q.hp <= 0) dead.set(q, h);
      }
      if (BUILT.has(t.role)) this.damaged(h);
      if (h.by && !BUILT.has(t.role) && t.role !== 'ram' && t.role !== 'catapult' && !t.target && (t.mode !== 'walk' || t.guard || this.eager(t)) && this.minds(t, h.by)) { t.target = h.by; t.auto = true; if (t.side !== WILD) t.post = { x: t.x, z: t.z }; t.repath = 0; }
      if (t.side !== WILD && t.role !== 'wall') if (t.role === 'king' || this.time - this.alarmAt[t.side] > 8) { if (this.time - this.alarmAt[t.side] > 3) this.emit(t.side, { e: 'alarm', x: round(t.x), z: round(t.z), king: t.role === 'king' }); this.alarmAt[t.side] = this.time; }
    }
    this.hits = [];
    const lost: Side[] = [];
    for (const [t, h] of dead) {
      const by = h.by; if (t.role === 'king') { t.hp = 0; lost.push(t.side); continue; }
      if (by && by.side !== WILD && isPerson(by.role) && !BUILT.has(t.role) && this.worthy(by,t) && ++by.kills === CFG.vetKills) { by.hp = Math.min(maxHp(by), by.hp + maxHp(by) * 0.4); this.emit(by.side, { e: 'vet', x: round(by.x), z: round(by.z), role: by.role }); }
      if (t.load && t.amount > 0) this.dropLoad(t, by);
      for (const s of this.sides) if (s === t.side || this.observesLoss(s, t)) this.emit(s, { e: 'slain', x: round(t.x), z: round(t.z), mine: s === t.side, role: t.role, side: t.side });
      const won = by ? by.side : h.side ?? (this.sides.length === 2 && t.side !== WILD ? this.foesOf(t.side)[0] : undefined); if (isPerson(t.role) && won !== undefined && won !== WILD) this.log.kills[won]++; this.kill(t); if (BUILT.has(t.role)) this.toppled(t, by); if (t.side === WILD) this.tamed(t, by);
    }
    if (lost.length) this.defeat(lost, 'king');
  }
  /** Who really feels a blow of `n` against `t`, and how much of it. */
  protected parry(t: Unit, n: number): [Unit, number][] { return [[t, n]]; }
  /** Kings have fallen, or players gave up. The match ends when one team is left; until then their kingdoms crumble and the others play on. */
  defeat(lost: Side[], reason: 'king' | 'zone' | 'left' | 'surrender') {
    if (this.over) return; useMap(this.map); lost = lost.filter((s) => !this.out[s]); if (!lost.length) return; for (const s of lost) this.out[s] = true;
    const live = this.sides.filter((s) => !this.out[s]), left = [...new Set(live.map((s) => this.sworn[s]))]; if (left.length < 2) return this.finish(left[0] ?? null, left.length ? reason : 'draw');
    for (const s of lost) {
      this.emit('both', { e: 'fallen', side: s }); this.queue[s] = []; this.owners = this.owners.map((o) => (o === s ? null : o)); this.captures = this.captures.map((c) => (c?.side === s ? null : c));
      for (const u of this.units) if (u.alive && u.side === s) this.kill(u);
    }
    this.gone = this.sides.map((s) => !live.some((q) => this.friend(q, s)));
    this.refence();
    // Clearing just the target left survivors stuck in fight mode without an opponent.
    for (const u of this.units) if (u.alive && u.target && !u.target.alive) this.calm(u);
  }
  /** The last beast of a den leaves something behind. */
  protected tamed(t: Unit, by: Unit | null) {
    if (t.den < 0 || this.units.some((u) => u.alive && u.den === t.den)) return; const troll = t.role === 'troll'; this.dens[t.den].back = this.time + (troll ? CFG.wild.trollBack : CFG.wild.packBack); if (!by || by.side === WILD) return;
    const n = troll ? CFG.wild.trollGift : CFG.wild.packGift; this.pay(by.side, 'food', n, t, true); this.pay(by.side, 'wood', n, { x: t.x + 2, z: t.z }, true); if (troll) this.bless(by.side);
  }
  protected kill(u: Unit) { u.alive = false; u.lostAt = this.time; this.drop(u); }

  protected canClaim(_side: Side, _hamlet: number) { return true; }
  protected capture(side: Side, hamlet: number) {
    this.captures[hamlet] = null;
    this.owners[hamlet] = side;
    this.log.captures.push({ side, time:this.time, hamlet });
    this.emit('both', {e:'captured',hamlet,side});
    this.blink();
  }
  /** A village goes to whoever stands in it unopposed. */
  protected flags(dt: number) {
    if (!HAMLETS.length) return;
    // Group eligible people once for all villages, preserving army and side order.
    const folk = this.sides.map((): Unit[] => []);
    for (const u of this.units) {
      if (!u.alive || u.folk >= 0 || !folk[u.side] || !isPerson(u.role)) continue;
      if (this.hoods || u.role === 'king' || isFighter(u.role)) folk[u.side].push(u);
    }
    HAMLETS.forEach((h, i) => {
      const at = this.sides.filter((s) => folk[s].some((u) => Math.abs(u.x - h.x) < CFG.captureRadius && dist(u, h) < CFG.captureRadius)), o = this.owners[i]; let c = this.captures[i];
      if (at.some((s) => !this.friend(s, at[0]))) { if (c) c.paused = true; return; }
      if (!at.length || (o !== null && this.spared(o, at[0]))) { this.captures[i] = null; return; }
      const s = c && at.includes(c.side) && this.canClaim(c.side,i) ? c.side : at.find(q => this.canClaim(q,i));
      if (s === undefined) { if (c) c.paused = true; return; }
      if (!c || c.side !== s) { c = this.captures[i] = { side: s, k: 0, paused: false }; if (this.owners[i] !== null) this.emit(this.owners[i]!, { e: 'raid', hamlet: i }); }
      c.paused = false; c.k += dt / CFG.captureTime; if (c.k < 1) return;
      this.capture(s,i);
    });
  }

  protected closing(dt: number) {
    if (this.time === CFG.zoneWarn) this.emit('both', { e: 'zone', stage: 'warn' });
    if (this.time === CFG.zoneStart) this.emit('both', { e: 'zone', stage: 'start' });
    if (this.time === CFG.allUnmasked) this.emit('both', { e: 'zone', stage: 'unmask' });
    const r = this.zone();
    if (r === null) return;
    const gone: Side[] = [];
    for (const u of this.units) if (u.alive && isPerson(u.role)) {
      if (this.time >= CFG.allUnmasked) { u.masked = false; u.unseen = 0; }
      if (Math.hypot(u.x, u.z) <= r) { u.outside = 0; continue; }
      u.outside += dt;
      if (u.outside < CFG.zoneGrace) continue;
      if (u.role === 'king') gone.push(u.side); else { this.kill(u); this.emit(u.side, { e: 'zoneLoss', role: u.role }); }
    }
    if (gone.length) { this.defeat(gone, 'zone'); if (this.over) return; }
    if (this.time >= CFG.hardEnd) {
      const teams = [...new Set(this.sides.filter((s) => !this.out[s]).map((s) => this.teams[s]))], sum = (f: (s: Side) => number) => teams.map((t) => ({ t, n: this.sides.filter((s) => this.teams[s] === t).reduce<number>((n, s) => n + f(s), 0) })).sort((p, q) => q.n - p.n);
      const c = sum((s) => this.owners.filter((o) => o === s).length); if (c[0].n !== c[1].n) return this.finish(c[0].t, 'hamlets');
      const d = sum((s) => this.earned[s]), tie = d[0].n - d[1].n < 1; this.finish(tie ? null : d[0].t, tie ? 'draw' : 'goods');
    }
  }

  /** Rival units get a fresh random name every time they come back into sight. */
  protected updateNames(dt: number) {
    for (const s of this.sides) { const spies = this.hoods ? this.units.filter((q) => q.alive && this.friend(q.side, s) && q.role === 'thief') : []; for (const u of this.units) {
      // In plain sight nothing hangs on a tenth of a second: people are looked up every other step, buildings every third.
      if (!this.hoods && (this.n + u.id) % (BUILT.has(u.role) ? 3 : 2)) continue;
      // Houses and lairs stand on the map of both players; see `standing`.
      if (this.friend(u.side, s) || u.role === 'house' || u.role === 'lair') continue;
      const vis = u.alive && this.visibleTo(s, u);
      if (!vis) { this.names[s].delete(u); this.spied[s].delete(u); }
      else {
        if (!this.names[s].has(u)) this.names[s].set(u, Math.floor(this.rnd() * 2 ** 40).toString(36));
        for (const q of spies) if (dist(q, u) < CFG.spy) { this.spied[s].add(u); break; }
      }
      if (u.role === 'king') { const k = vis && this.knows(s, u), f = this.foundKing[s]; if (k && !f.has(u)) { f.add(u); this.emit(s, { e: 'found', x: round(u.x), z: round(u.z) }); } else if (!k) f.delete(u); }
    } }
    if (this.hoods) for (const u of this.units) if (isPerson(u.role)) { if (this.time - u.hurt < 4 || this.spotted(u)) u.unseen = 0; else if (!u.masked && (u.unseen += dt) >= CFG.rehood) u.masked = true; }
  }

  /** Does any rival still in the game see this one? Those who only watch do not count. */
  protected spotted(u: Unit) { return this.sides.some((s) => !this.gone[s] && this.names[s].has(u)); }
  /** `winner` is a team. */
  finish(winner: number | null, reason: EndReason) {
    if (this.over) return; useMap(this.map); this.book();
    this.over = {
      winner, teams: [...this.sworn], reason, time: this.time, ...this.log,
      units: [...this.fallen, ...this.units].filter((u) => isPerson(u.role) && u.folk < 0).sort((a, b) => a.id - b.id).map((u) => ({ side: u.side, role: u.role, lostAt: u.lostAt, ...(!this.hoods && isFighter(u.role) && u.kills ? {victories:u.kills} : {}) })),
      earned: this.earned.map(Math.round),
    };
  }

  /** Whose view is being taken without any fog. Set only while `panorama` runs, so neither the rules nor the bots ever notice. */
  private bared: Side | null = null;
  // ---------- the only way out ----------
  /** The view of a player who takes pictures and wants the whole land in them. `Room` lets it out only in a match against bots alone. */
  panorama(side: Side): Snapshot {
    const own = this.names[side], all = new Map(own);
    for (const u of this.units) if (u.alive && !all.has(u) && !this.friend(u.side, side) && u.role !== 'house' && u.role !== 'lair') all.set(u, `p${u.id}`);
    this.bared = side; this.names[side] = all; try { return this.view(side); } finally { this.bared = null; this.names[side] = own; }
  }
  /** Everything `side` may know right now. Collects its events and newly found footprints. */
  view(side: Side): Snapshot { return this.snapshot(side, this.works(side)); }
  protected snapshot(side: Side, works: Unit[]): Snapshot {
    useMap(this.map);
    const rivals = this.foesOf(side).filter(s => !this.gone[s]);
    const units: MyUnit[] = [];
    for (const u of this.units) {
      if (!u.alive || u.side !== side || u.folk >= 0 || !isPerson(u.role)) continue;
      let told = false;
      for (const s of rivals) if (this.names[s].has(u) && this.knows(s, u)) { told = true; break; }
      // Build the owner's row in wire order without allocating spread objects per soldier.
      const q = { id: u.id, role: u.role } as MyUnit;
      if (!this.hoods && isFighter(u.role)) q.victories = u.kills;
      if (u.kit) q.kit = u.kit;
      q.x = round(u.x); q.z = round(u.z); q.mode = u.mode; q.hp = share(u);
      q.masked = !told; q.guard = u.guard; q.shield = this.shielded(u); q.vet = u.kills >= CFG.vetKills;
      if (u.facing !== undefined) q.facing = u.facing;
      if (u.stance) q.stance = u.stance;
      q.crown = Math.ceil(u.crown); q.hidden = this.hidden(u); q.outside = round(u.outside);
      q.seen = told || this.spotted(u); q.site = u.site; q.load = u.load;
      const aim = u.target ?? u.path[u.path.length - 1];
      q.aim = aim ? { x: round(aim.x), z: round(aim.z), foe: !!u.target } : null;
      units.push(q);
    }
    const foes: Foe[] = [];
    for (const [u, id] of this.names[side]) if (u.alive && !BUILT.has(u.role)) {
      const known = this.knows(side, u), f: Foe = { id, side: u.side, x: round(u.x), z: round(u.z), mode: u.mode, masked: !known, load: u.load };
      if (known) { f.role = u.role; f.hp = share(u); if (u.kills >= CFG.vetKills) f.vet = true; }
      if (known && u.load && this.wagon(u)) f.wagon = true;
      foes.push(f);
    }
    foes.sort((a, b) => (a.id < b.id ? -1 : 1));
    const allies = this.sides.filter(s => s !== side && this.friend(s, side));
    const mates: Foe[] = !allies.length ? [] : this.units.filter((u) => u.alive && u.side !== side && u.side !== WILD && this.friend(u.side, side) && isPerson(u.role)).map((u) => ({ id: `a${u.id}`, side: u.side, x: round(u.x), z: round(u.z), mode: u.mode, masked: false, load: u.load, role: u.role, hp: share(u), ...(u.load && this.wagon(u) ? {wagon:true as const} : {}), ...(u.kills >= CFG.vetKills ? { vet: true } : {}) }));
    const towers: TowerView[] = [];
    const tv = (t: Unit, key: string, id: number | null): TowerView => {
      const shown: TowerView = {
        kind: t.role as Work, rot: round(t.rot), key, id, side: t.side, x: round(t.x), z: round(t.z),
        level: t.level, hp: share(t), built: round(t.built),
        up: t.up > 0 ? round(1 - t.up / (t.role === 'wall' || t.role === 'gate' ? 4 : T.upgradeTime)) : null,
      };
      if (t.crop) shown.crop = t.crop;
      return shown;
    };
    for (const t of works) towers.push(tv(t, `t${t.id}`, t.id));
    for (const s of allies) for (const t of this.works(s)) towers.push(tv(t, `a${t.id}`, null));
    for (const [u, id] of this.names[side]) if (u.alive && BUILT.has(u.role)) towers.push(tv(u, id, null));
    const prints: Print[] = [];
    // Strongholds leave no footprints. Skip the per-player grid and army scan
    // whenever there are no tracks to discover in either mode.
    if (this.traces.length) {
      const eyes: number[] = [], I2 = CFG.inspect ** 2; for (const u of this.units) if (u.alive && u.side === side && isPerson(u.role)) eyes.push(u.x, u.z);
      // Most footprints are far from everybody: coarse squares near own people sort those out at once.
      const C = CFG.inspect + 1, wide = Math.ceil(W / C) + 3, near = new Uint8Array(wide * (Math.ceil(H / C) + 3)), square = (x: number, z: number) => (Math.floor((z + H / 2) / C) + 1) * wide + Math.floor((x + W / 2) / C) + 1; for (let i = 0; i < eyes.length; i += 2) for (const d of [-wide, 0, wide]) { const c = square(eyes[i], eyes[i + 1]) + d; near[c - 1] = near[c] = near[c + 1] = 1; }
      const close = (t: P) => { if (!near[square(t.x, t.z)]) return false; for (let i = 0; i < eyes.length; i += 2) { const x = eyes[i] - t.x, z = eyes[i + 1] - t.z; if (x * x + z * z < I2) return true; } return false; };
      for (const t of this.traces) if (!(t.known & (1 << side)) && !this.friend(t.side, side) && close(t)) { t.known |= 1 << side; prints.push({ x: t.x, z: t.z, a: t.a, king: t.king, age: Math.round(this.time - t.born) }); }
    }
    const forests: [number, number][] = [];
    FORESTS.forEach((f, i) => { if (this.sees(side, f)) forests.push([i, this.felled[i]]); });
    const events = this.events[side]; this.events[side] = [];
    return {
      time: this.time, side, stock: { food: Math.floor(this.stock[side].food), wood: Math.floor(this.stock[side].wood) },
      queue: this.queue[side].map((q) => ({ ...(q.id ? {id:q.id} : {}), role: q.role, left: round(q.left), ...(q.kit ? {kit:q.kit} : {}) })), units, foes, mates, towers, out: [...this.out], weather: this.weather,
      chests: this.chests.filter((c) => this.sees(side, c)).map((c) => ({ x: round(c.x), z: round(c.z) })), shrines: this.shrines.map((q, i) => ({ rest: Math.ceil(Math.max(0, q.ready - this.time)), k: this.sees(side, SHRINES[i]) ? round(q.k) : 0 })),
      boon: this.boons[side] && this.boons[side]!.until > this.time ? { kind: this.boons[side]!.kind, left: Math.ceil(this.boons[side]!.until - this.time) } : null, castle: this.forts[side], castles: this.sides.map((s) => (this.sees(side, HOMES[s]) ? this.forts[s] : null)), limit: this.limit(side),
      hamlets: HAMLETS.map((h, i) => {
        const visible = this.sees(side, h), c = this.captures[i];
        return { owner: this.owners[i], visible, flag: visible && c ? { side: c.side, k: round(c.k), paused: c.paused } : null };
      }),
      forests, prints, events, zone: this.zone(), ...this.more(side, units.length),
    };
  }
  /** What only some modes have. */
  protected more(_: Side, _army: number): Pick<Snapshot, 'folk' | 'standing' | 'people' | 'free'> & { stock?: Stock; teams?: number[]; traitors?: Side[]; offers?: Offer[]; flow?: Record<Goods, number>; card?: Card | null; dogs?: Foe[] } { return { folk: [], standing: [], people: 0, free: 0 }; }
}

export const share = (u: Unit) => round(Math.max(0, u.hp) / maxHp(u));
/** A place to work at, different for every unit. */
export const spot = (q: Site, n: number): P => {
  if (q.kind === 'field') { const a = (((n * 37) % 100) / 100 - 0.5) * (q.w - 3), b = (((n * 61) % 100) / 100 - 0.5) * (q.d - 3), s = Math.sin(q.rot), k = Math.cos(q.rot); return { x: q.x + a * k + b * s, z: q.z - a * s + b * k }; }
  const a = n * 2.4, d = q.r * (0.35 + ((n * 37) % 50) / 100); return { x: q.x + Math.cos(a) * d, z: q.z + Math.sin(a) * d };
};
const beside = (t: P, n: number): P => ({ x: t.x + Math.cos(n * 2.4) * 3, z: t.z + Math.sin(n * 2.4) * 3 });
export const round = (v: number) => Math.round(v * 100) / 100;
/** Formation offsets: forward, right. The first unit walks in the middle. */
/** Two horses side by side need this much room. */
const HORSES = 3.6;
const SLOTS: [number, number][] = [[0, 0], [2.2, 0], [-1.3, -1.9], [-1.3, 1.9], [1.2, 2.8], [1.2, -2.8], [-3.2, 0], [3.6, 1.6], [3.6, -1.6], [-3, 3], [-3, -3], [4.8, 0], [-5, 1.5], [-5, -1.5], [5, 3.2], [5, -3.2], [-6.6, 0], [-5, 4.4]];
/** Beyond the hand-made formation people stand on a widening spiral. */
const slot = (i: number): [number, number] => (i < SLOTS.length ? SLOTS[i] : [Math.cos(i * 2.4) * 1.75 * Math.sqrt(i), Math.sin(i * 2.4) * 1.75 * Math.sqrt(i)]);
