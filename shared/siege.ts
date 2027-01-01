import { EASE, campsites, charters, distanceToRoad, helps, rank, roadCost, roadLength, roadSite, straight, strip, yardAt, yardCost } from './frontier.ts';
import type { CampKind, Kingdom, Road, EndReason } from './types.ts';
import { villagePlots } from './plots.ts';
import { CFG, smallPurchase } from './config.ts';
import { mound, SPREAD, choice, HOUSE_OF, useMap, FIELDS, FORESTS, CASTLES, HAMLETS, HOMES, HOUSES, PACKS, ROCKS, ROCK_R, SITES, VILLAGE_R, bank, dist, fromCastle, inSite, solid, type MapId, W, H, ORES, OUTCROPS, MAP, onBridge } from './map.ts';
import { lift, rng } from './relief.ts';
import { Column, ranks } from './march.ts';
import { CRAZES, mustering, trailhead, type Deed, type DeedView, type Way } from './deeds.ts';
import { sailing, shipAt, spotted } from './ship.ts';
import { HARD, blocked, cell, clear, findPath, nearestFree } from './path.ts';
import { BUILT, QUIET, Sim, WILD, isFighter, isPerson, maxHp, round, share, spot, type Hit, type Unit, type Work } from './sim.ts';
import type { Weather, ArsenalShop, Equipment, Storehouse, Council, Standing, Commodity, Bag, Build, Buyable, Card, Fate, FateNews, Foe, Folk, Goods, Level, Offer, Order, P, Role, Side, SitePlan, Snapshot, Stock, Terms } from './types.ts';
import { isYardSection, ARSENAL, EQUIPMENT, STORES, VILLAGE_WORKS, type VillageWork, type Improvement, GARDEN_CROPS, type GardenCrop, KINDS_OF_GOODS } from './types.ts';

/*
 * The stronghold mode: open land, everyone in plain sight, walls that stop everybody, villages that work for whoever holds them.
 * The upper part knows only geometry. The page uses it too, to show where something would stand.
 */
const S = CFG.siege, D = S.pack, F = S.fate, G = S.cell, near = (v: number, off = 0) => Math.round((v - off) / G) * G + off;
// Use the snapped centre, independent of how the building was rotated.
export function cottageTier(side: Side, at: P) {
  const d = dist(CASTLES[side], at);
  return d <= S.housing.inner ? 2 : d <= S.housing.outer ? 1 : 0;
}
export const beds = (side: Side, at: P) => S.housing.beds[cottageTier(side, at)];
/** Count surviving kingdoms, including allies. A disconnected player still owns a town. */
export const populationCap = (out: readonly boolean[]) => { const n = out.filter((lost) => !lost).length; return n > 3 ? S.roomCrowd : n > 2 ? S.roomMax : S.roomDuel; };
/** Whether these cottages, sites and storeys under way included, already hold everybody a kingdom may have. One more would be wasted. */
export const crowded = (side: Side, out: readonly boolean[], cottages: readonly (P & { level: number; up: number | null })[]) =>
  cottages.reduce((n, c) => n + beds(side, c) + (c.level || c.up ? S.extraBeds : 0), S.room as number) >= populationCap(out);
export interface Thing extends P { kind: Work | 'house' | 'lair'; rot: number }
/** Footprints in metres. Walls and gates span one edge or diagonal of the grid. */
export const SIZE: Record<Build | 'house' | 'lair', readonly [number, number]> = { tower: [4, 4], trap: [3, 3], gate: [1, 4], barracks: [12, 16], cottage: [8, 8], hut: [8, 8], farm: [12, 12], quarry: [8, 8], mill: [8, 8], bakery: [8, 8], shaft: [8, 8], smithy: [8, 8], orchard: [12,12], hopyard: [12,12], brewery: [8,8], inn: [12,8], market: [12,12], bowyer:[8,8], shieldmaker:[8,8], armorer:[8,8], engineer:[12,8], barn: [8, 8], depot: [16, 8], armory: [8, 8], well: [8, 8], playground: [8, 8], dogrun: [8, 8], dogpond: [8, 8], house: [7, 7], lair: [9, 9] };
/** Sections share a full edge with the original 8 m yard. */
export function yardSlots(yard: P) {
  const [w,d] = SIZE.playground;
  return [{x:yard.x+w,z:yard.z}, {x:yard.x-w,z:yard.z}, {x:yard.x,z:yard.z+d}, {x:yard.x,z:yard.z-d}];
}
export const besideYard = (a: P, b: P) =>
  (a.x === b.x && Math.abs(a.z - b.z) === SIZE.playground[1]) ||
  (a.z === b.z && Math.abs(a.x - b.x) === SIZE.playground[0]);

/** Houses of the villages first, then the lairs. Orders and snapshots speak of them by their place in this list. */
export const standing = (): Thing[] => [...HOUSES.map((h) => ({ x: h.x, z: h.z, kind: 'house' as const, rot: h.rot })), ...PACKS.map((p) => ({ ...p, kind: 'lair' as const, rot: 0 }))];
export const isWall = (k: string): k is 'wall' | 'gate' => k === 'wall' || k === 'gate';
/** Siege uses 0, π/2 and ±π/4. The network rounds angles to hundredths. */
export const diagonal = (rot: number) => Math.abs(Math.abs(rot) - Math.PI / 4) < 0.01 ? Math.sign(rot) : 0;
export const wallScale = (rot: number) => diagonal(rot) ? Math.SQRT2 : 1;
const slant = (t: Thing) => isWall(t.kind) ? diagonal(t.rot) : 0;
/** Whatever has no front stands the same way round for ever: a gate follows its wall. */
export const turnable = (kind: string) => !isWall(kind) && kind !== 'tower' && kind !== 'trap';
/** Quarter turns to the left of a kingdom's building. Village houses stand at any angle and keep square plots along the axes. */
export const quarter = (t: Thing) => turnable(t.kind) && t.kind !== 'house' && t.kind !== 'lair' ? Math.round(t.rot / (Math.PI / 2)) & 3 : 0;
const ANGLES = [0, Math.PI / 2, Math.PI, -Math.PI / 2], SIN = [0, 1, 0, -1], COS = [1, 0, -1, 0];
/** Half extents in world axes. */
export function half(t: Thing): [number, number] {
  if (slant(t)) { const r = G / 2 + 0.5 * Math.SQRT1_2; return [r, r]; }
  if (isWall(t.kind)) return Math.abs(Math.sin(t.rot)) > 0.5 ? [G / 2, 0.5] : [0.5, G / 2];
  const [w, d] = SIZE[t.kind]; return quarter(t) & 1 ? [d / 2, w / 2] : [w / 2, d / 2];
}
/** Half extents in the frame of `localOffset`: diagonal walls have their own, and so has a building that was turned. */
export function footprint(t: Thing): [number, number] {
  if (slant(t)) return [0.5, G * Math.SQRT1_2];
  if (isWall(t.kind)) return half(t);
  const [w, d] = SIZE[t.kind]; return [w / 2, d / 2];
}
export function localOffset(t: Thing, x: number, z: number): P {
  const k = slant(t), q = quarter(t);
  if (q) return { x: x * COS[q] - z * SIN[q], z: x * SIN[q] + z * COS[q] };
  return k ? { x: (x - k * z) * Math.SQRT1_2, z: (z + k * x) * Math.SQRT1_2 } : { x, z };
}
/** A place given from the middle of a building whose front faces +z, wherever that building has been turned to. */
export function onPlot(t: Thing, x: number, z: number): P {
  const k = slant(t), q = quarter(t);
  if (q) return { x: t.x + x * COS[q] + z * SIN[q], z: t.z + z * COS[q] - x * SIN[q] };
  return k ? { x: t.x + (x + k * z) * Math.SQRT1_2, z: t.z + (z - k * x) * Math.SQRT1_2 } : { x: t.x + x, z: t.z + z };
}
/** Distance from a point to the edge of a building; 0 inside. */
export function gap(t: Thing, p: P) {
  const [w, d] = footprint(t), q = localOffset(t, p.x - t.x, p.z - t.z);
  return Math.hypot(Math.max(0, Math.abs(q.x) - w), Math.max(0, Math.abs(q.z) - d));
}
/** The place on the grid a building takes when the pointer is at `p`. A gate prefers to replace a wall. `turn` counts quarter turns to the left. */
export function snap(kind: Build, p: P, all: readonly Thing[] = [], turn = 0): Thing {
  const rot = turnable(kind) ? ANGLES[turn & 3] : 0;
  if (kind === 'gate') {
    let best: Thing | null = null, bd = 3; for (const t of all) if (t.kind === 'wall' && dist(t, p) < bd) { bd = dist(t, p); best = t; } if (best) return { x: best.x, z: best.z, kind, rot: best.rot };
    const a = { x: near(p.x), z: near(p.z, G / 2), kind, rot: 0 }, b = { x: near(p.x, G / 2), z: near(p.z), kind, rot: Math.PI / 2 }; return dist(b, p) <= dist(a, p) ? b : a;
  }
  if (kind === 'trap') return { x: round(p.x), z: round(p.z), kind, rot: 0 };
  // A quarry and a mine jump to their deposit even from a little farther: they can stand nowhere else.
  if (kind === 'quarry' || kind === 'shaft') { const q = (kind === 'quarry' ? ROCKS : ORES).find((v) => dist(v, p) < ROCK_R + 5); if (q) return { x: q.x, z: q.z, kind, rot }; }
  const [w, d] = half({ x: 0, z: 0, kind, rot }).map((v) => v * 2), odd = (v: number) => ((v / G) % 2 ? G / 2 : 0); return { x: near(p.x, kind === 'tower' ? 0 : odd(w)), z: near(p.z, kind === 'tower' ? 0 : odd(d)), kind, rot };
}
export const corner = (p: P): P => ({ x: near(p.x), z: near(p.z) });
/** One straight leg and one diagonal, or the original square bend for old orders and Ctrl. */
export function course(a: P, b: P, diagonal = false): Thing[] {
  a = corner(a); b = corner(b);
  const out: Thing[] = [], dx = b.x - a.x, dz = b.z - a.z;
  const nx = Math.abs(dx) / G, nz = Math.abs(dz) / G, both = diagonal ? Math.min(nx, nz) : 0;
  let { x, z } = a;
  function leg(count: number, sx: number, sz: number) {
    const rot = sx && sz ? sx * sz * Math.PI / 4 : sx ? Math.PI / 2 : 0;
    for (let i = 0; i < count; i++) {
      out.push({ x: x + sx * G / 2, z: z + sz * G / 2, kind: 'wall', rot });
      x += sx * G; z += sz * G;
    }
  }
  const X = Math.sign(dx), Z = Math.sign(dz);
  if (nx >= nz) { leg(nx - both, X, 0); leg(nz - both, 0, Z); }
  else { leg(nz - both, 0, Z); leg(nx - both, X, 0); }
  leg(both, X, Z);
  return out;
}
/** Two diagonals can cross at the same centre. Only an identical span is already paid for. */
export function sameSpan(t: Thing, q: Thing) {
  return dist(t, q) < 0.5 && Math.abs(t.rot - q.rot) < 0.01;
}
/** Compare actual grid endpoints. Nearby parallel walls must not share a walkway. */
function joined(a: Unit, b: Unit) {
  if (!diagonal(a.rot) && !diagonal(b.rot)) return dist(a, b) < G * 1.1;
  if (Math.abs(a.x - b.x) > G || Math.abs(a.z - b.z) > G) return false;
  const ax = Math.round(Math.sin(a.rot)) * G / 2, az = Math.round(Math.cos(a.rot)) * G / 2;
  const bx = Math.round(Math.sin(b.rot)) * G / 2, bz = Math.round(Math.cos(b.rot)) * G / 2;
  for (const i of a.role === 'tower' ? [0] : [-1, 1]) for (const j of b.role === 'tower' ? [0] : [-1, 1]) {
    if (a.x + i * ax === b.x + j * bx && a.z + i * az === b.z + j * bz) return true;
  }
  return false;
}
/** Where a road cannot run, because a house stands there. Walls and gates let it through. */
export const overbuilt = (all: readonly Thing[]) => (p: P) => all.some((t) => !isWall(t.kind) && t.kind !== 'trap' && Math.abs(t.x - p.x) < 20 && Math.abs(t.z - p.z) < 20 && gap(t, p) < 1);
/** Would it stand on a slope? The larger it is, the more the ground under it may differ; a wall follows the land a little. */
export function steep(t: Thing): boolean {
  const [w, d] = footprint(t); let low = Infinity, high = -Infinity;
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const p = onPlot(t, w * i / 2, d * j / 2), y = lift(p.x, p.z); if (y < low) low = y; if (y > high) high = y; }
  return high - low > (isWall(t.kind) ? S.slope.wall : S.slope.base + S.slope.size * 2 * Math.max(w, d));
}
/** Is there an outcrop of stone right here? */
export const onRock = (p: P) => ROCKS.some((q) => dist(q, p) < 1);
/** The deposit of iron right here. */
export const oreAt = (p: P) => ORES.find((q) => dist(q, p) < 1);
/** Does it stand on the deposit it needs? Stone is cut only on outcrops and iron dug only from ore. */
export const rooted = (t: Thing) => (t.kind === 'quarry' ? onRock(t) : t.kind !== 'shaft' || !!oreAt(t));
/** Is the ground itself fit for this? */
export function fits(t: Thing): boolean {
  const [w, d] = footprint(t), rock = t.kind === 'quarry' || t.kind === 'shaft'; if (!rooted(t)) return false; if (HOMES.some((h) => gap(t, h) < 6)) return false;
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
    const p = onPlot(t, w * (i / 2 - 1) * 0.97, d * (j / 2 - 1) * 0.97);
    if (solid(p) || blocked(p) || bank(p) < 1.6 || (!rock && OUTCROPS.some((q) => dist(q, p) < ROCK_R)) || FIELDS.some((q) => inSite(q, p, 0.6)) || FORESTS.some((q) => dist(q, p) < q.r + 0.5) || HAMLETS.some((h, k) => dist(h, p) < VILLAGE_R[k])) return false;
  }
  return !steep(t);
}
const shores = new Map<string, P | null>();
/** From the end of a wall: the rock or the water close by, when the ground leaves no room for one more piece towards it. */
function shore(v: P): P | null {
  const key = `${MAP}/${v.x}/${v.z}`, known = shores.get(key); if (known !== undefined) return known;
  let out: P | null = null;
  // Keeps are solid too, but nobody wants to be shut out of his own.
  if (!solid(v) && CASTLES.every((c) => dist(c, v) > 16)) search: for (let r = 0.25; r <= S.seam; r += 0.25) for (let k = 0; k < 32; k++) {
    const a = k * Math.PI / 16, p = { x: v.x + Math.cos(a) * r, z: v.z + Math.sin(a) * r }; if (!solid(p) || onBridge(p, 1)) continue;
    const o = Math.round(k / 4) * Math.PI / 4, next = course(v, { x: v.x + Math.round(Math.cos(o)) * G, z: v.z + Math.round(Math.sin(o)) * G }, true)[0];
    if (!fits(next)) out = { x: v.x + Math.cos(a) * (r + 0.6), z: v.z + Math.sin(a) * (r + 0.6) };
    break search;
  }
  shores.set(key, out); return out;
}
export interface Seam { side: Side; from: P; to: P; /** The stage of the wall it belongs to. */ level: number }
/** Loose ends of walls that lean on a rock or on water. The rules close them and the page shows it. */
export function seams(walls: readonly (Thing & { side: Side; level: number })[]): Seam[] {
  const ends = new Map<string, { side: Side; at: P; level: number; n: number }>();
  for (const w of walls) if (isWall(w.kind)) for (const k of [-1, 1]) {
    const at = { x: w.x + k * Math.round(Math.sin(w.rot)) * G / 2, z: w.z + k * Math.round(Math.cos(w.rot)) * G / 2 }, key = `${w.side}/${at.x}/${at.z}`, e = ends.get(key);
    if (e) e.n++; else ends.set(key, { side: w.side, at, level: w.kind === 'wall' ? w.level : 0, n: 1 });
  }
  const out: Seam[] = [];
  for (const e of ends.values()) if (e.n === 1) { const to = shore(e.at); if (to) out.push({ side: e.side, from: e.at, to, level: e.level }); }
  return out;
}
/** Does it clash with something that stands already? Walls may run into towers, and a gate may take the place of a wall. */
export function clash(t: Thing, q: Thing): boolean {
  if (isWall(t.kind) && isWall(q.kind)) return dist(t, q) < 0.5 && !(t.kind === 'gate' && q.kind === 'wall' && sameSpan(t, q)); if ((isWall(t.kind) && q.kind === 'tower') || (isWall(q.kind) && t.kind === 'tower')) return false;
  const [a, b] = half(t), [c, d] = half(q);
  if (Math.abs(t.x - q.x) >= a + c - 0.7 || Math.abs(t.z - q.z) >= b + d - 0.7) return false;
  // Separating axes of the diagonal as well as the plot. A corner may touch the wall.
  const wall = slant(t) ? t : slant(q) ? q : null;
  if (!wall) return true;
  const p = localOffset(wall, t.x - q.x, t.z - q.z), r = (wall === t ? c + d : a + b) * Math.SQRT1_2;
  const [w, depth] = footprint(wall);
  return Math.abs(p.x) < r + w - 0.7 && Math.abs(p.z) < r + depth - 0.7;
}
/** Where the people of a village work. */
export const siteOf = (hamlet: number) => SITES.map((q, i) => [dist(q, HAMLETS[hamlet]), i]).sort((a, b) => a[0] - b[0])[0][1];

/** Why something cannot be built. */
export type Bar = 'yard' | 'ground' | 'far' | 'steep' | 'close' | 'castle' | 'taken' | 'ore' | 'rock';
/** Metres from the keep to each side of the square border, on the lines of the grid. */
export const border = (side: Side) => near(S.border * SPREAD[side]);
/** Does it stand inside the border? */
export const inland = (t: P, side: Side) => Math.max(Math.abs(t.x - CASTLES[side].x), Math.abs(t.z - CASTLES[side].z)) <= border(side);
/** What lives off the land may stand anywhere on it: at a deposit, by a wood, on good soil. */
export const roams = (kind: string) => kind === 'quarry' || kind === 'shaft' || kind === 'hut' || kind === 'farm' || kind === 'orchard' || kind === 'hopyard';
/** A kingdom has its borders, but its farms, orchards, lumber camps, quarries and mines may lie beyond them. */
export const within = (t: Thing, side: Side) => roams(t.kind) || inland(t, side);
/** What stands in the way of a building, as far as its owner knows: the rival castles, the soldiers and the buildings that he can see. The page asks the same question. */
export function barred(t: Thing, side: Side, castles: readonly P[], soldiers: readonly P[], things: readonly Thing[]): Bar | null {
  if (castles.some((h) => dist(h, t) < S.keepOut)) return 'castle'; if (!within(t, side)) return 'far'; if (!rooted(t)) return t.kind === 'shaft' ? 'ore' : 'rock'; if (!fits(t)) return steep(t) ? 'steep' : 'ground'; if (things.some((q) => clash(t, q))) return 'taken'; return soldiers.some((f) => dist(f, t) < S.foeGap) ? 'close' : null;
}

// ---------- rules ----------
interface Post { unit: Unit | null; back: number }
/** What somebody from the castle does: fetch at `aim`, saw at the hut, bring it home. */
interface Shift { second: number; work: number; travel: number; output: number }
interface Job { hiding?: number; at: Unit; stage: 'get' | 'fetch' | 'saw' | 'home'; aim: P; t: number; wood: number; row: number; /** Seconds walked since the last load. The way to a new place is not counted. */ way?: number; /** Stands idle for want of goods or trees. */ dry?: boolean; /** What exactly is missing. */ lack?: Goods; /** Rests, because there is plenty in store. */ full?: boolean }
/** Somebody on a wall, or on the way up or down. `route` leads over the tops of walls. */
interface Climb { on: Unit; slot: number; route: Unit[]; stage: 'to' | 'up' | 'along' | 'stand' | 'down'; t: number; goal: Unit; then: Order | null; /** Where a leap began. */ from?: P | null }
/** A small dachshund: at home while `out` is null. `rest` counts the seconds of peace until it can run out again. */
interface Pup { out: Unit | null; rest: number }
/** One that is out. `far` is how long it has been away from where it should be, `dig` what is left of its way under the ground. */
interface Hound { pup: Pup; home: Unit; far: number; dig: number }
type Shop = keyof typeof S.jobs;
/** `folk` of people who live in the castle; villagers carry the number of their house. */
export const TOWN = 1000;
/** What a building costs somebody who already has `have` of them. */
export const priceOf = (kind: Work, have: number): Partial<Stock> => ({ wood: !have && S.gift.includes(kind) ? 0 : S.cost[kind].wood + (S.dearer[kind] ?? 0) * have });
/** What comes back for it at most: never more than was paid, so a gift cannot be turned into wood. */
const refund = (b: Unit): number => Math.min(S.cost[b.role as Work].wood, b.paidWood ?? Infinity);
/** May `a` and `b` join forces? The page asks the same question. */
export function allies(a: Side, b: Side, teams: readonly number[], out: readonly boolean[]) {
  if (a === b || teams[a] === undefined || teams[b] === undefined || out[a] || out[b] || teams[a] === teams[b]) return false; const live = teams.map((_, s) => s).filter((s) => !out[s]), size = (s: Side) => live.filter((q) => teams[q] === teams[s]).length;
  return new Set(live.map((s) => teams[s])).size > 2 && (size(a) === 1 || size(b) === 1);
}
/** These fight from afar. */
const SHOOTS: ReadonlySet<Role> = new Set<Role>(['archer', 'bomber']);
/** How much higher `a` stands than `b`: from -1 to 1, and 0 where it makes no difference. */
export const uphill = (a: P, b: P) => { const d = lift(a.x, a.z) - lift(b.x, b.z); return Math.abs(d) < S.hill.least ? 0 : Math.max(-1, Math.min(1, d / S.hill.full)); };
/** Do two castles stand almost at each other's gates? */
export const tight = () => CASTLES.length === 2 && dist(CASTLES[0], CASTLES[1]) < S.close.apart;
export const arrivalRate = ({ mood }: Council) => Math.min(S.civic.maxArrival,Math.max(S.civic.minArrival,mood / S.civic.base));
export function extensionCost(kind: string): Bag | undefined {
  return Object.hasOwn(S.extensions,kind) ? S.extensions[kind as keyof typeof S.extensions] : undefined;
}
function crewSize(role: Shop, level: number) {
  return S.jobs[role].crew + (role === 'bakery' && level ? S.extraBakers : 0);
}
export const isArsenal = (kind:string): kind is ArsenalShop => ARSENAL.includes(kind as ArsenalShop);

/** A paid kit stays with its recruit even if the shop later burns down. */
export function enlist(role: Buyable, stock: Stock): { cost:Bag; kit?:Equipment; duration:number } {
  const cost = S.hire[role as keyof typeof S.hire];
  const kit = S.arsenal.classes[role];
  if (!kit || !stock[kit]) return {cost, duration: CFG.spawnTime};
  const equipped = {...cost, [kit]:1};
  if (kit==='bows' || kit==='shields') delete equipped.wood;
  if (kit==='gears') equipped.wood = Math.max(0, cost.wood! - S.arsenal.partsSaving);
  return {kit, cost:equipped, duration: CFG.spawnTime*S.arsenal.training};
}

/** Which house takes these goods. Without one they are left in the yard of the keep; arms go to the storehouse until there is an armoury. */
export const isEquipment = (k: string): k is Equipment => (EQUIPMENT as readonly string[]).includes(k);
export const storeOf = (k: Goods): Storehouse => (k === 'arms' || (EQUIPMENT as readonly string[]).includes(k) ? 'armory' : k === 'wood' || k === 'stone' || k === 'iron' ? 'depot' : 'barn');
/** Everything a house keeps. Without an armoury the storehouse takes in the arms too. */
export const kept = (house: Storehouse, armory: boolean) => KINDS_OF_GOODS.filter((k) => k !== 'gold' && (storeOf(k) === house || (house === 'depot' && !armory && storeOf(k) === 'armory')));
/** How many pieces of one kind fit in store. */
export const roomFor = (kind: Equipment | 'arms', armory: boolean) => (kind === 'arms' ? S.plenty : S.arsenal.storage[kind]) * (armory ? S.arsenal.armory : 1);
/** The finished houses for goods in this very tick. They are asked for by everybody who carries something. */
const houses = new WeakMap<Siege, { n: number; of: (Unit | undefined)[][] }>();
function arsenalBlock(role: ArsenalShop, stock: Stock, armory: boolean) {
  const job=S.jobs[role], kind=job.makes as Equipment;
  if ((stock[kind] ?? 0)+job.load > roomFor(kind, armory)) return 'full';
  if ((stock[job.from!] ?? 0)<job.take) return job.from!;
  if (job.also) for (const k of Object.keys(job.also) as Goods[]) {
    if ((stock[k] ?? 0)<job.also[k]!) return k;
  }
}
/** How much longer one round of work takes, the way included. */
const pace = () => S.slow * S.toil;
export const isShop = (r: string): r is Shop => r in S.jobs;
/** Prefer the longest common edge, then the northernmost and westernmost neighbour.
 * A bridge never replants either of the existing gardens. Used for previews and construction. */
export function neighbouringCrop(at: P, side: Side, plots: readonly (P & {side: Side; crop?: GardenCrop; alive?: boolean})[]) {
  const [w, d] = SIZE.orchard;
  let best: typeof plots[number] | undefined, length = 0;
  for (const p of plots) {
    if (!p.crop || p.side !== side || p.alive === false) continue;
    const dx = Math.abs(p.x - at.x), dz = Math.abs(p.z - at.z);
    const edge = dx === w ? d - dz : dz === d ? w - dx : 0;
    if (edge <= 0 || edge < length) continue;
    if (edge === length && best && (p.z > best.z || (p.z === best.z && p.x >= best.x))) continue;
    best = p;
    length = edge;
  }
  return best?.crop;
}

const guards = (t: { role: Role }) => isWall(t.role) || t.role === 'tower';
/** All that has been paid for a piece of wall, a gate or a tower. */
export function worth(t: { role: Role; level: number }): Bag {
  const all = isWall(t.role) ? [{ stone: S.wallStone }] : S.towerUp, sum: Bag = { ...S.cost[t.role as 'wall'] };
  for (const c of all.slice(0, t.level) as Bag[]) for (const k of Object.keys(c) as Goods[]) sum[k] = (sum[k] ?? 0) + c[k]!;
  return sum;
}
const L = S.logistics;
/** Orders of somebody with a town. An army on the march has none. */
const SETTLED: ReadonlySet<Order['t']> = new Set<Order['t']>(['build', 'wall', 'fort', 'buy', 'trade', 'standing', 'develop', 'road', 'pave', 'unroad', 'policy', 'upgrade', 'rebuild']);
export class Siege extends Sim {
  private roads: Road[][] = this.sides.map(()=>[]);
  private kingdoms: (Kingdom|null)[] = this.sides.map(()=>null);
  private camps: (P & {kind:CampKind; held: Side|null; seconds:number; taken:boolean; known:Side[]})[] = [];
  private spoils = this.sides.map(()=>0);

  private roadOrder(side:Side,o:Extract<Order,{t:'road'|'pave'|'unroad'}>) {
    const all=this.roads[side];
    if(o.t==='road'){
      const r=o.yard ? yardAt(o,{x:o.bx,z:o.bz},o.paved) : straight(o,{x:o.bx,z:o.bz});
      if(all.length>=L.roads) return this.emit(side,{e:'denied',why:'many'});
      if(!roadSite(r,side,this.owners.map(owner=>({owner})),overbuilt(this.works(side).map(this.thing)))) return this.emit(side,{e:'denied',why:'place'});
      const {wood,stone}=yardCost(r,all);
      if((wood || stone) && this.pay1(side,{wood,stone})) this.roads[side]=[...all,r];
      return;
    }
    const r=all[o.index];
    if(!r || r.x!==o.x || r.z!==o.z || r.bx!==o.bx || r.bz!==o.bz) return;
    if(o.t==='unroad') this.roads[side]=all.filter((_,i)=>i!==o.index);
    else if(!r.paved && this.pay1(side,{stone:roadCost({...r,paved:true},all)})) this.roads[side]=all.map((q,i)=>i===o.index ? {...r,paved:true} : q);
  }
  /** Workers and haulers favour nearby roads. Troop orders keep their normal routes. */
  protected override go(u:Unit,p:P) {
    const roads=u.folk>=0 && u.side!==WILD ? this.roads[u.side] : [];
    if(!roads.length || !helps(u,p,roads)) return super.go(u,p);
    u.path=findPath(u,p,this.fence,this.bit(u),{on:strip(roads),ease:EASE}); u.mode=u.path.length ? 'walk' : 'idle';
  }

  private surveyCamps() {
    for(const c of this.camps) {
      if(c.taken) {
        for(const s of this.sides) if(!c.known.includes(s) && this.sees(s,c)) c.known.push(s);
        continue;
      }
      const parties=this.sides.map(()=>0);
      for(const u of this.units) if(u.alive && u.side!==WILD && isFighter(u.role) && !this.above(u) && dist(u,c)<=L.campRadius) parties[u.side]++;
      const present=this.sides.filter(s=>parties[s]>0);
      if(present.length!==1 || parties[present[0]]<L.party) { c.held=null; c.seconds=0; continue; }
      const s=present[0];
      if(c.held!==s) {c.held=s;c.seconds=0;}
      if(++c.seconds<L.wait) continue;
      c.taken=true; c.known.push(s);
      this.spoils[s]++;
      for(const [good,n] of Object.entries(L.rewards[c.kind ?? 'guard'])) this.pay(s,good as Goods,n,c,false);
    }
  }

  override finish(winner:number|null,reason:EndReason) {
    if(this.over) return;
    super.finish(winner,reason);
    Object.assign(this.over!,{kingdoms:this.kingdoms.slice(),spoils:this.spoils.slice(),
      paved:this.roads.map(roads=>Math.round(roads.reduce((m,r)=>m+(r.paved?roadLength(r):0),0)))});
  }
  protected override experience(u:Unit) { return isFighter(u.role) ? L.skill[rank(u.kills)] : super.experience(u); }
  protected override worthy(u:Unit,t:Unit) { return !isFighter(u.role) || isFighter(t.role) || t.role==='wolf' || t.role==='troll' || t.role==='ram' || t.role==='catapult'; }
  protected override wagon(u:Unit) { return !!u.load && u.folk>=0 && (u.folk!==TOWN ? this.owners[HOUSE_OF[u.folk]]===u.side : u.load==='stone' || u.load==='iron'); }
  private specialty(s:Side) { const k=this.kingdoms[s]; return k ? charters[k] : undefined; }

  private improvements: Improvement[][] = HAMLETS.map(() => []);
  private completed(i: number, kind: VillageWork) {
    return this.improvements[i]?.some(q => q.kind === kind && q.left === 0);
  }
  private develop(side: Side, i: number, work: VillageWork) {
    if (!Number.isInteger(i) || this.owners[i] !== side || !VILLAGE_WORKS.includes(work)) return;
    const list = this.improvements[i];
    if (this.captures[i] || list.length >= S.village.slots || list.some(q => q.kind === work || q.left > 0)) return;
    if (this.pay1(side, S.village.costs[work])) {
      list.push({ kind: work, left: S.village.seconds * S.slow });
      this.refence();
    }
  }
  // Cosmetic rolls never advance combat or weather randomness.
  private gardenSeeds: number[];
  private nextCrop(side: Side) {
    return GARDEN_CROPS[Math.floor(rng(this.gardenSeeds[side])() * GARDEN_CROPS.length)];
  }
  override add(side: Side, role: Role, p: P): Unit {
    const u = super.add(side, role, p);
    if (isFighter(role) || role === 'medic') { u.tough = S.soldierTough; u.hp = maxHp(u); }
    if (role === 'orchard' && this.gardenSeeds) {
      const inherited = neighbouringCrop(p, side, this.units);
      u.crop = inherited ?? this.nextCrop(side);
      if (!inherited) this.gardenSeeds[side]++;
    }
    return u;
  }
  static override lands = (n: number): MapId => choice(n)[0];
  override get hoods() { return false; }
  /** Houses and lairs, in the order of `standing()`. */
  stands: Unit[] = []; private posts: Post[] = []; private work: number[] = []; private jobs = new Map<Unit, Job>(); private climbs = new Map<Unit, Climb>(); private came = this.sides.map(() => 0); private hungry = this.sides.map(() => 0);
  constructor(seed = 1, start: readonly Role[] = S.start, levels: Level[] = ['even', 'even'], teams?: readonly number[], map?: MapId) {
    super(seed, start, levels, teams, map);
    const kinds=['guard','trade','wood'] as const;
    this.camps=campsites().map((p,i)=>({...p,kind:kinds[((seed>>>0)+i)%kinds.length],held:null,seconds:0,taken:false,known:[]}));
    this.gardenSeeds = this.sides.map(side => seed ^ Math.imul(side + 1, 0x9e3779b9));
    for (const u of this.units) if (u.role === 'orchard') u.crop = 'apples';
    this.skyAt = this.weatherDuration(); this.work = HAMLETS.map((_, i) => siteOf(i)); this.posts = HOUSES.map(() => ({ unit: null, back: 0 }));
    for (const s of this.sides) { const extra = CFG.handicap[levels[s]].stock; this.stock[s] = { food: S.stock.food + extra, wood: S.stock.wood + extra, stone: S.stock.stone, flour: 0, bread: S.stock.bread + extra, iron: 0, apples: 0, hops: 0, ale: 0, bows: 0, shields: 0, armor: 0, gears: 0, gold: S.civic.gold, arms: S.stock.arms + Math.round(extra / 20) }; }
    for (const s of this.sides) { const k = this.king(s); if (k) { k.tough = this.sides.length > 2 || tight() ? S.kingToughCrowd : S.kingTough; k.hp = maxHp(k); } }
    for (const q of standing()) { const u = this.add(WILD, q.kind as Role, q); u.x = q.x; u.z = q.z; u.rot = q.rot; this.stands.push(u); }
    if (start === S.start) { this.dens = PACKS.map((at) => ({ at, role: 'wolf' as const, back: 0 })); }
    for (const u of this.units) if (u.role === 'peasant') u.folk = TOWN;
    this.refence();
  }

  // ---------- building ----------
  private thing = (u: Unit): Thing => ({ x: u.x, z: u.z, kind: u.role as Thing['kind'], rot: u.rot });
  private built = () => this.units.filter((u) => u.alive && BUILT.has(u.role));
  /** Rival soldiers this side can see. */
  private menace(side: Side) { return this.units.filter((u) => u.alive && u.side !== WILD && !this.friend(u.side, side) && u.folk < 0 && isPerson(u.role) && this.visibleTo(side, u)); }
  private bar(side: Side, t: Thing, foes = this.menace(side)): Bar | null {
    if (isYardSection(t.kind) && !this.works(side).some(q => q.role === 'playground' && q.built === 1 && besideYard(t,q))) return 'yard';
    return barred(t, side, this.foesOf(side).map((s) => HOMES[s]), foes, this.built().filter((u) => u.side === side || (u.side !== WILD && this.friend(u.side, side)) || this.visibleTo(side, u)).map(this.thing)); }
  /** The first blow of a hammer: from now on the scaffold is there for everybody. Only now does it show if something unseen stood in the way. */
  private start(b: Unit): boolean {
    const t = this.thing(b); if (this.built().some((q) => q !== b && q.role !== 'trap' && q.built > 0 && clash(t, this.thing(q)))) { this.kill(b); this.pay(b.side, 'wood', refund(b), b, false); this.emit(b.side, { e: 'denied', why: 'taken' }); return false; }
    b.built = 0.001; this.refence(); return true;
  }
  private raised(side: Side, t: Thing): Unit { const u = this.begun(side, t.kind as Work, t); u.rot = t.rot; if (isWall(t.kind)) { u.tough = S.wallTough; u.hp = maxHp(u) * 0.15; } return u; }
  private full(side: Side, kind: Work) { if (this.works(side).filter((u) => u.role === kind).length < S.max[kind]) return false; this.emit(side, { e: 'denied', why: 'many' }); return true; }
  /** Refuses more beds than the kingdom may fill. */
  private packed(side: Side) { if (!crowded(side, this.out, this.works(side).filter((u) => u.role === 'cottage'))) return false; this.emit(side, { e: 'denied', why: 'full' }); return true; }
  // Batches group one gesture. Counters stay private to each player.
  private serial = this.sides.map(()=>0);
  private sites = this.sides.map(() => [] as (Omit<SitePlan,'wood'> & {batch: number; repair?: boolean})[]);

  private markLoss(u: Unit) {
    if (u.side === WILD || !BUILT.has(u.role) || u.role === 'trap') return;
    const sites = this.sites[u.side];
    if (sites.some(q => q.kind === u.role && sameSpan(q,this.thing(u)))) return;
    if (sites.length >= S.commands.sites) {
      const oldest = sites.findIndex(q => q.ruin);
      if (oldest < 0) return;
      sites.splice(oldest,1);
    }
    const kind = u.role as Work;
    sites.push({id:++this.serial[u.side], batch:0, x:u.x, z:u.z, rot:u.rot, kind, ruin:true});
  }
  /** Reservations are private and non-blocking. Only real foundations affect the world. */
  private reserve(side: Side, o: Extract<Order,{t:'build'|'wall'}>) {
    const sites = this.sites[side], own = this.works(side), batch = ++this.serial[side];
    const queued = sites.filter(p => !p.ruin);
    const plots = o.t === 'wall' ? course({x:o.ax,z:o.az},{x:o.bx,z:o.bz},o.diagonal).slice(0,60)
      : [snap(o.what,o,[...own.map(this.thing),...queued],o.turn)];
    if (o.t === 'build' && this.locked(side,S.civic.requires[o.what])) return;
    const foes = this.menace(side);
    let why: Bar | 'many' | null = null;
    for (const plot of plots) {
      const kind = plot.kind as Work;
      const count = own.filter(q => q.role === kind).length + queued.filter(q => q.kind === kind).length;
      if (count >= S.max[kind] || sites.length >= S.commands.sites) { why = 'many'; break; }
      if (kind === 'cottage' && this.packed(side)) return;
      const bar = this.bar(side,plot,foes);
      if (bar || queued.some(q => clash(plot,q))) { why = bar ?? 'taken'; continue; }
      const site = {id:++this.serial[side], batch, kind, x:plot.x, z:plot.z, rot:plot.rot};
      sites.push(site); queued.push(site);
    }
    if (!sites.some(q => q.batch === batch) && why) this.emit(side,{e:'denied',why});
    this.fund(side);
  }
  private rebuild(side: Side, id?: number) {
    const batch = ++this.serial[side];
    for (const q of this.sites[side]) if (q.ruin && (id === undefined || q.id === id)) {
      delete q.ruin;
      q.repair = true;
      q.batch = batch;
    }
    this.fund(side);
  }
  /** Recheck cost, limits and visible obstructions at payment time, including after loading a save. */
  private fund(side: Side) {
    const sites = this.sites[side];
    if (!sites.some(q => !q.ruin)) return;
    let foes: Unit[] | undefined;
    let changed = false;
    for (const q of [...sites]) {
      if (q.ruin || !sites.includes(q)) continue;
      const own = this.works(side), count = own.filter(w => w.role === q.kind).length;
      if (count >= S.max[q.kind] || (q.kind === 'cottage' && crowded(side,this.out,own.filter(w => w.role === 'cottage')))) continue;
      if (q.kind !== 'wall' && (S.civic.requires[q.kind] ?? 0) > this.forts[side]) continue;
      const wood = priceOf(q.kind,count).wood!;
      if (this.stock[side].wood < wood) break;
      if (this.bar(side,q,foes ??= this.menace(side))) continue;
      if (!this.pay1(side,{wood})) break;
      sites.splice(sites.indexOf(q),1);
      const u = this.foundation(side,q,q.batch,wood);
      changed = true;
      if (q.repair) u.rebuilding = true;
    }
    if (changed) this.refence();
  }
  private foundation(side: Side, t: Thing, batch: number, wood: number) {
    const replaced = t.kind === 'gate' && this.works(side).find(w => w.role === 'wall' && sameSpan(t,this.thing(w)));
    if (replaced) this.kill(replaced);
    const u = this.raised(side,t);
    u.batch = batch;
    u.paidWood = wood;
    if (replaced) u.previousWall = {built:replaced.built, hp:replaced.hp, level:replaced.level, up:replaced.up, batch:replaced.batch};
    // Building over rubble manually removes the old marker.
    const sites = this.sites[side];
    for (let i=sites.length-1;i>=0;i--) {
      const q = sites[i];
      // A paid wall may itself be waiting for a gate ordered on the same span.
      if (t.kind === 'wall' && q.kind === 'gate' && !q.ruin && sameSpan(t,q)) continue;
      if (clash(t,q) || (q.ruin && isWall(t.kind) && isWall(q.kind) && sameSpan(t,q))) sites.splice(i,1);
    }
    return u;
  }
  private undo(side: Side) {
    const works = this.works(side).filter(w => w.built < 1 && w.batch);
    const batch = Math.max(0,...works.map(w => w.batch!),...this.sites[side].map(q => q.batch));
    if (!batch) return;
    this.sites[side] = this.sites[side].filter(q => {
      if (q.batch !== batch) return true;
      if (!q.repair) return false;
      q.ruin = true; q.batch = 0; return true;
    });
    for (const u of works) if (u.batch === batch) {
      this.kill(u);
      this.stock[side].wood += Math.floor(u.paidWood! * (u.built ? S.back : 1));
      if (u.previousWall && this.works(side).filter(w=>w.role==='wall').length < S.max.wall) {
        const w = this.raised(side,{...this.thing(u),kind:'wall'});
        Object.assign(w,u.previousWall,{paidWood:S.cost.wall.wood});
      }
      if (u.rebuilding) this.markLoss(u);
    }
    this.refence();
  }
  private cancelRecruit(side: Side, id: number) {
    const queue = this.queue[side], index = queue.findIndex(q=>q.id === id);
    if (index < 0) return;
    const [q] = queue.splice(index,1);
    const paid = q.paid ?? enlist(q.role as Buyable,{food:0,wood:0,...(q.kit ? {[q.kit]:1} : {})}).cost;
    const stock = this.stock[side];
    for (const k of KINDS_OF_GOODS) if (paid[k]) stock[k] = (stock[k] ?? 0) + paid[k]!;
    this.add(side,'peasant',fromCastle(side,{x:0,z:3})).folk = TOWN;
  }
  protected override found(side: Side, p: P & { turn?: number }, what: Build): Unit | null {
    if (this.locked(side, S.civic.requires[what])) return null;
    const own = this.works(side), t = snap(what, p, own.map(this.thing), p.turn); if (this.full(side, what) || (what === 'cottage' && this.packed(side))) return null;
    const bar = this.bar(side, t); if (bar) { this.emit(side, { e: 'denied', why: bar }); return null; } const wood = priceOf(what, own.filter((u) => u.role === what).length).wood!;
    if (!this.pay1(side,{wood})) return null;
    const u = this.foundation(side,t,++this.serial[side],wood);
    this.refence(); return u;
  }
  protected override raise(side: Side, a: P, b: P, diagonal = false): Unit | null {
    let first: Unit | null = null, bad: Bar | null = null; const foes = this.menace(side), mine = this.works(side).filter((u) => isWall(u.role)).map(this.thing);
    const batch = ++this.serial[side];
    for (const t of course(a, b, diagonal).slice(0, 60)) { if (mine.some((q) => sameSpan(q, t))) continue; const bar = this.bar(side, t, foes); if (bar) { bad ??= bar; continue; } if (this.full(side, 'wall') || !this.pay1(side, S.cost.wall)) break; const u = this.foundation(side, t,batch,S.cost.wall.wood); first ??= u; }
    if (!first && bad) this.emit(side, { e: 'denied', why: bad }); this.refence(); return first;
  }
  private routes = new Map<Unit, { points: P[]; patrol: boolean }>();
  private rallies = new Map<Side, P>();
  private nextPing = new Map<Side, number>();
  private inside(p: P) { return Math.abs(p.x) < W / 2 && Math.abs(p.z) < H / 2; }

  private route(side: Side, o: Extract<Order, { t: 'move' | 'patrol' }>) {
    if (!this.inside(o)) return;
    const dest = { x: o.x, z: o.z }, launch: number[] = [];
    for (const u of this.mine(side, o.ids)) {
      if (this.climbs.has(u)) continue;
      if (o.t === 'patrol') {
        if (!isFighter(u.role) || dist(u, dest) < S.commands.minPatrol) continue;
        this.duties.delete(u);
        this.routes.set(u, { points: [{ x: u.x, z: u.z }, dest], patrol: true });
        launch.push(u.id);
      } else if (u.goal || u.target || u.path.length || this.routes.has(u)) {
        const route = this.routes.get(u) ?? { points: [], patrol: false };
        if (route.patrol) { route.patrol = false; route.points = []; }
        if (route.points.length < S.commands.waypoints) route.points.push(dest);
        this.routes.set(u, route);
      } else launch.push(u.id);
    }
    if (launch.length) this.marchTo(side, launch, dest);
  }
  private marchTo(side: Side, ids: number[], p: P) {
    super.order(side, { t: 'move', ids, x: p.x, z: p.z });
    this.muster(side, ids, p);
  }
  private followRoutes() {
    // Points from one order are shared. March together when several soldiers arrive together.
    const groups = new Map<P, { side: Side; ids: number[] }>();
    for (const [u, route] of this.routes) {
      if (!u.alive || this.out[u.side]) { this.routes.delete(u); continue; }
      if (u.target || u.goal || u.path.length) continue;
      const next = route.points.shift()!;
      if (route.patrol) route.points.push(next);
      if (!route.points.length) this.routes.delete(u);
      const group = groups.get(next) ?? { side: u.side, ids: [] };
      group.ids.push(u.id); groups.set(next, group);
    }
    for (const [to, g] of groups) this.marchTo(g.side, g.ids, to);
  }

  // Compare the requested point, not the individual slots in a formation.
  // Stop, a queued waypoint or any other unit order must break the sequence.
  private lastMarch = new Map<Side, P & { tick: number; ids: Set<number> }>();
  private repeatMarch(side: Side, o: Extract<Order, { t: 'move' }>) {
    const last = this.lastMarch.get(side);
    if (last && this.n - last.tick <= S.commands.repeatSeconds * CFG.tick &&
        dist(o, last) <= S.commands.repeatRadius && last.ids.size === o.ids.length &&
        o.ids.every(id => last.ids.has(id))) {
      last.tick = this.n;
      return true;
    }
    this.lastMarch.set(side, { x: o.x, z: o.z, tick: this.n, ids: new Set(o.ids) });
    return false;
  }

  private duties = new Map<Unit, { center: P; leader?: Unit; offset: P; last?: P }>();
  private station(side: Side, o: Extract<Order,{t:'escort'|'defend'}>) {
    const leader = o.t === 'escort' ? this.mine(side,[o.id])[0] : undefined;
    if (o.t === 'escort' ? !leader : !this.inside(o)) return;
    const center = o.t === 'escort' ? leader! : nearestFree(o);
    // Validate before dismounting anyone, including a leader in the selection.
    let index = 0;
    const group = this.mine(side,o.ids).filter(u => {
      if (u === leader || !isFighter(u.role)) return false;
      const climb = this.climbs.get(u);
      if (!climb) return true;
      if (climb.stage === 'to') { this.climbs.delete(u); return true; }
      this.descend(u, o, index++);
      return false;
    });
    if (!group.length) return;
    const a = Math.atan2(center.x-group[0].x,center.z-group[0].z), sin = Math.sin(a), cos = Math.cos(a);
    const slots = ranks(group,a);
    for (const u of group) { this.duties.delete(u); this.drop(u); this.routes.delete(u); u.stance = undefined; }
    // Whoever comes later, down from a wall for example, takes a place that is still free.
    const taken: P[] = [];
    if (!leader) for (const [u,q] of this.duties) if (u.side === side && !q.leader && dist(q.center,center) < 1) taken.push({x:q.center.x+q.offset.x,z:q.center.z+q.offset.z});
    group.forEach((u,i) => {
      const [f,r] = slots[i], k = Math.min(1,S.defence.follow/(Math.hypot(f,r)||1));
      let offset = {x:k*(sin*f+cos*r), z:k*(cos*f-sin*r)};
      if (!leader) {
        const p = this.vacant(u,{x:center.x+offset.x,z:center.z+offset.z},taken);
        taken.push(p); offset = {x:p.x-center.x,z:p.z-center.z};
      }
      if (leader) u.repath = 0;
      this.duties.set(u,{center,leader,offset});
    });
  }
  /** The closest place to stand around `p` that is neither built over nor somebody's already. */
  private vacant(u: Unit, p: P, taken: readonly P[]): P {
    for (let r = 0; r < 14; r += 1) for (let k = 0; k < (r ? 12 : 1); k++) {
      const q = {x:p.x+Math.cos(k*0.5236)*r,z:p.z+Math.sin(k*0.5236)*r};
      // Leave a little room to the wall as well, or the crowd pushes him into it.
      if ([[0,0],[0.8,0],[-0.8,0],[0,0.8],[0,-0.8]].some(([x,z]) => this.shut(u,{x:q.x+x,z:q.z+z})) || taken.some(t => dist(t,q) < 1.6)) continue;
      return q;
    }
    return p;
  }

  private onDuty(u: Unit, prey: Unit[]) {
    const duty = this.duties.get(u);
    if (!duty) return false;
    const {leader,center,offset,last} = duty;
    if (leader && (!leader.alive || leader.side !== u.side)) {
      this.duties.delete(u);
      this.drop(u);
      return false;
    }
    const radius = leader ? S.defence.follow : S.defence.radius, far = radius+S.defence.after;
    if (u.target && dist(center,u.target) <= far && dist(center,u) <= far) return true;
    if (u.target) { this.drop(u); duty.last = undefined; }
    if (dist(u,center) <= radius+2) {
      const t = this.pickFoe(u,prey.filter(q => isFighter(q.role) && dist(center,q)<=radius),radius*2);
      if (t) {
        this.engage(u,t);
        u.post = {x:center.x+offset.x,z:center.z+offset.z};
        return true;
      }
    }
    if (leader) return true; // see `attend`
    let slot = {x:center.x+offset.x,z:center.z+offset.z};
    if (dist(u,slot)>2.5 && (!last || dist(last,slot)>2 || !u.path.length && this.n%CFG.tick<3)) {
      // Somebody has built there since.
      if (this.shut(u,slot)) { slot = this.vacant(u,slot,[]); duty.offset = {x:slot.x-center.x,z:slot.z-center.z}; }
      this.go(u,slot);
      duty.last = slot;
    }
    return true;
  }
  /** Whom somebody walks beside, his king or whoever he escorts. */
  private charge(u: Unit): Unit | undefined { return u.guard ? this.king(u.side) : this.duties.size ? this.duties.get(u)?.leader : undefined; }
  /** The bodyguards of each leader, counted once a step. */
  private suites = { n: -1, by: new Map<Unit, Unit[]>() };
  private suite(leader: Unit) {
    const q = this.suites;
    if (q.n !== this.n) { q.n = this.n; q.by.clear(); for (const u of this.units) { const k = u.alive && u.folk < 0 && !this.climbs.has(u) ? this.charge(u) : undefined; if (k) { const all = q.by.get(k); if (all) all.push(u); else q.by.set(k, [u]); } } }
    return q.by.get(leader) ?? [];
  }
  /**
   * Bodyguards stand in rings, everybody in a place of his own. While their leader walks they aim ahead of him:
   * following the spot where he has just been, they would arrive and set off again twice a second.
   */
  protected override attend(u: Unit, dt: number) {
    const leader = this.charge(u); if (!leader || (u.repath -= dt) > 0) return;
    const D = S.defence, near = D.ring + (leader.role === 'catapult' || leader.role === 'ram' ? 1.6 : 0); u.repath = 0.3;
    let i = this.suite(leader).indexOf(u), r = near, room = Math.floor(Math.PI * 2 * r / D.elbow); if (i < 0) i = u.id % room;
    while (i >= room) { i -= room; r += D.rings; room = Math.floor(Math.PI * 2 * r / D.elbow); }
    const a = i / room * Math.PI * 2 + r, way = leader.path[0], d = way ? dist(leader, way) : 0, ahead = d > 0.5 ? CFG.speed * this.stride(leader) * 0.5 + 1.2 : 0;
    const from = ahead ? { x: leader.x + (way.x - leader.x) / d * ahead, z: leader.z + (way.z - leader.z) / d * ahead } : leader, bit = this.bit(u);
    // Between walls the ring closes up.
    let p: P | null = null; for (const k of [1, 0.7, 0.45]) { const q = { x: from.x + Math.cos(a) * r * k, z: from.z + Math.sin(a) * r * k }; if (!this.shut(u, q) && clear(leader, q, this.fence, bit)) { p = q; break; } }
    if (!p) { if (dist(u, leader) < r + 2) { if (!ahead) u.path = []; return; } p = leader; }
    // Whoever has arrived is not sent off again for a shove.
    if (ahead || dist(u, p) > (u.path.length ? 0.7 : 1.7)) { const end = u.path[u.path.length - 1]; if (!end || dist(end, p) > 0.4) this.go(u, p); }
  }
  /** Where those who hold their place were told to stand. They come back exactly there, or every rival would lure them a step farther. */
  private anchors = new Map<Unit, P>();
  protected override drop(u: Unit) { this.anchors.delete(u); super.drop(u); }

  override order(side: Side, o: Order) {
    if (this.over || this.out[side]) return;
    useMap(this.map);
    if(o.t==='charter'){
      // The first enlargement of the castle brings the choice, for people and bots alike.
      if(this.forts[side] && !this.kingdoms[side] && Object.hasOwn(charters,o.kind)) this.kingdoms[side]=o.kind;
      return;
    }
    if (this.marching(side) && SETTLED.has(o.t)) return this.emit(side, { e: 'denied', why: 'march' });
    if(o.t==='road'||o.t==='pave'||o.t==='unroad') return this.roadOrder(side,o);
    if (o.t === 'move' && o.formation) {
      const {files,angle} = o.formation;
      if (!this.inside(o) || !Number.isInteger(files) || files < 1 || files > S.march.maxFiles || !Number.isFinite(angle) || Math.abs(angle)>Math.PI || o.append) return;
    }
    if (o.t === 'defend' || o.t === 'escort') {
      this.lastMarch.delete(side);
      return this.station(side,o);
    }
    if (this.duties.size && o.t === 'move' && this.inside(o)) {
      for (const u of this.mine(side,o.ids)) this.duties.delete(u);
    }
    if (o.t === 'guard') for (const u of this.mine(side,o.ids)) {
      this.duties.delete(u);
      u.stance = undefined;
      u.repath = 0;
    }
    // A king who sets off with his guards in the same selection keeps them: they walk around him anyway.
    if (o.t === 'move' && !o.formation) {
      const all = this.mine(side,o.ids);
      if (all.some(u => u.role === 'king')) {
        const suite = new Set(all.filter(u => u.guard && !this.climbs.has(u)));
        if (suite.size) { for (const u of suite) { this.drop(u); u.guard = true; } o = {...o, ids: all.filter(u => !suite.has(u)).map(u => u.id)}; }
      }
    }
    if (o.t === 'unqueue') return this.cancelRecruit(side,o.id);
    if (o.t === 'undo') return this.undo(side);
    if (o.t === 'dismiss') {
      const id = o.id, q = this.sites[side].find(p => p.id === id);
      if (!q) return;
      if (q.repair && !q.ruin) { q.ruin = true; q.batch = 0; }
      else this.sites[side].splice(this.sites[side].indexOf(q),1);
      return;
    }
    if (o.t === 'rebuild') return this.rebuild(side,o.id);
    if (o.t === 'build' && this.banned[side]?.includes(o.what)) return this.emit(side, { e: 'denied', why: 'ally' });
    if ((o.t === 'wall' || o.t === 'build') && o.plan) return this.reserve(side,o);
    if (o.t === 'develop') return this.develop(side, o.hamlet, o.work);
    if (o.t === 'fort') return this.strengthen(side);
    if (o.t === 'policy') { this.councils[side][o.key] = o.value; return; }
    if (o.t === 'trade') return this.tradeLot(side, o);
    if (o.t === 'standing') { if (o.buy || o.sell !== null) this.deals[side][o.good] = { buy: o.buy, sell: o.sell }; else delete this.deals[side][o.good]; return; }
    if (o.t === 'ping') {
      if (!this.inside(o) || (this.nextPing.get(side) ?? 0) > this.time) return;
      this.nextPing.set(side, this.time + S.commands.pingEvery);
      for (const q of this.sides) if (!this.out[q] && this.friend(q, side)) this.emit(q, { e: 'ping', side, x:o.x, z:o.z });
      return;
    }
    if (o.t === 'rally') {
      if (!o.point) this.rallies.delete(side);
      else if (this.barracks(side) && this.inside(o.point)) this.rallies.set(side, { ...o.point });
      return;
    }
    if (o.t === 'move' && !o.formation && !o.append) {
      if (this.repeatMarch(side, o)) return;
    } else if ('ids' in o) this.lastMarch.delete(side);
    if (o.t === 'patrol' || (o.t === 'move' && o.append)) return this.route(side, o);
    if (o.t === 'production') {
      // Derive the type from a live workplace owned by the sender. A late click
      // on rubble cannot switch a replacement or somebody else's production.
      const id = o.id, mine = this.works(side), shop = mine.find(b => b.id === id);
      if (!shop || shop.built < 1 || !isShop(shop.role)) return;
      for (const b of mine) if (b === shop || (o.all && b.role === shop.role && b.built >= 1)) b.paused = o.paused;
      return;
    }
    if (o.t === 'raze') {
      const id = o.id, t = this.works(side).find((q) => q.id === id); if (!t || this.over || this.out[side]) return; const n = Math.floor(refund(t) * (t.built === 0 ? 1 : S.back * (t.built < 1 ? 1 : share(t))));
      this.kill(t); this.refence(); if (n) this.pay(side, 'wood', n, t, false); return;
    }
    // Everything goes up on its own, and people find their work themselves.
    if (o.t === 'build' || o.t === 'wall') { if (this.over || this.out[side]) return; useMap(this.map); if (o.t === 'build') this.found(side, o, o.what); else this.raise(side, { x: o.ax, z: o.az }, { x: o.bx, z: o.bz }, o.diagonal); return; }
    if (o.t === 'propose') return this.proposeTerms(side,o.to,o.terms);
    if (o.t === 'offer' || o.t === 'pact' || o.t === 'answer' || o.t === 'betray') { if (this.over || this.out[side]) return; useMap(this.map); if (o.t === 'offer') this.trade(side, o.to, o.give, o.want); else if (o.t === 'pact') this.propose(side, o.to); else if (o.t === 'answer') this.reply(side, o.id, o.yes, o.tribute); else this.betray(side); return; }
    if (o.t === 'choose') { const c = this.asked[side]; if (this.over || this.out[side] || !c || c.id !== o.id) return; useMap(this.map); const lack = this.short(side, F.cards[c.kind][o.pick].cost); if (lack) return this.emit(side, { e: 'denied', why: lack }); this.choose(side, o.pick); return; }
    if (o.t === 'stance') { for (const u of this.mine(side, o.ids)) if (isFighter(u.role)) {
      if (this.duties.delete(u) || (o.stance && u.guard)) this.drop(u);
      if (u.haltUntil) u.haltUntil = 0;
      if (u.stance === 'fury' && o.stance !== 'fury' && u.auto && u.target) this.calm(u);
      u.stance = o.stance ?? undefined; this.anchors.delete(u);
    } return; }
    if (o.t === 'attack') {
      // Validate before cancelling a route or sending anyone down from a wall.
      const t = this.aimed(side, o.target);
      if (!t?.alive || this.spared(side,t.side) || !this.visibleTo(side,t)) return;
      const building = BUILT.has(t.role);
      let i = 0; const follow: number[] = [];
      for (const u of this.mine(side, o.ids)) {
        // Engines cannot strike people. A new group order takes them along even if they were hitting a building.
        if ((u.role === 'ram' && !building) || (u.role === 'catapult' && (!building || t.side === WILD || t.role === 'trap'))) { if (o.ids.length > 1 || !(u.target?.alive && u.mode === 'fight')) follow.push(u.id); continue; }
        this.duties.delete(u);
        this.routes.delete(u);
        this.care.delete(u);
        if (this.climbs.has(u)) { this.descend(u, o, i++); continue; }
        this.attack(u, t);
      }
      if (follow.length) this.order(side, { t: 'move', ids: follow, x: t.x, z: t.z });
      return;
    }
    if (o.t === 'stop') {
      for (const u of this.mine(side, o.ids)) {
        this.duties.delete(u);
        this.routes.delete(u);
        this.care.delete(u);
        const climb = this.climbs.get(u);
        if (climb?.stage === 'to') this.climbs.delete(u);
        else if (climb) { climb.then = null; climb.route = []; climb.goal = climb.on; }
        this.drop(u);
        u.haltUntil = this.time + S.commands.stopSeconds;
      }
      return;
    }
    if ((this.routes.size || this.care.size) && (o.t === 'move' || o.t === 'guard')) {
      for (const u of this.mine(side, o.ids)) { this.routes.delete(u); this.care.delete(u); }
    }
    if (o.t === 'man') return this.man(side, o.ids, o.id);
    // Keep an assigned slot for soldiers who must first climb down. A later
    // individual move to the centre would erase the width of the formation.
    if (o.t === 'move' && o.formation && this.climbs.size) {
      const us = this.mine(side,o.ids);
      if (us.some(u=>this.climbs.has(u))) {
        const { angle, files } = o.formation, center = nearestFree(o), sin = Math.sin(angle), cos = Math.cos(angle);
        const slots = ranks(us,angle,files);
        for (const [i,u] of us.entries()) {
          const [f,r] = slots[i];
          const move = {...o, ids:[u.id], x:center.x+sin*f+cos*r, z:center.z+cos*f-sin*r};
          if (this.climbs.has(u)) this.descend(u,move,0);
          else super.order(side,move);
        }
        return;
      }
    }
    if (o.t === 'crown' || o.t === 'gather' || o.t === 'help') return;
    // Whoever stands on a wall comes down first, unless he can do it from where he is.
    if (this.climbs.size && 'ids' in o) { const up = this.units.filter((u) => u.side === side && this.climbs.has(u) && (o as { ids: number[] }).ids.includes(u.id)); if (up.length) { const rest = (o as { ids: number[] }).ids.filter((id) => !up.some((u) => u.id === id)); up.forEach((u, i) => this.descend(u, o, i)); if (!rest.length) return; o = { ...o, ids: rest } as Order; } }
    super.order(side, o); if (o.t === 'move') this.muster(side, o.ids, o, !!o.formation);
  }
  // ---------- marching ----------
  private columns: Column[] = [];
  override restore(state: Record<string, unknown>) {
    super.restore(state);
    // Structured clone keeps the goal and walker references but strips class methods.
    for (const column of this.columns) Object.setPrototypeOf(column, Column.prototype);
    // Matches saved while there were ladders and spies to hire.
    this.units = this.units.filter((u) => (u.role as string) !== 'ladder'); for (const s of this.sides) this.queue[s] = this.queue[s].filter((q) => (q.role as string) !== 'ladder' && q.role !== 'thief');
    for (const s of this.sides) for (const q of this.queue[s]) q.id ??= ++this.serial[s];
    if (!state.councils) for (const s of this.sides) this.stock[s].gold ??= S.civic.gold;
    // Three-position saves used 0, 1 and 2 for the extremes and midpoint.
    if (state.councils && !state.policyLevels) {
      const levels: readonly (0 | 2 | 4)[] = [0, 2, 4];
      this.councils = this.councils.map(c => ({ ...c, tax: levels[c.tax] ?? c.tax, ration: levels[c.ration] ?? c.ration }));
    }
    // Older orchards were all apple trees.
    for (const u of this.units) if (u.role === 'orchard') u.crop ??= 'apples';
    // Matches saved before there was iron.
    for (const s of this.sides) for (const k of KINDS_OF_GOODS) { this.flow[s][k] ??= 0; this.made[s][k] ??= 0; this.stock[s][k] ??= 0; }
  }
  protected override places(us: Unit[], way: number, files?: number) { return !files && us.length < S.march.men ? super.places(us, way) : ranks(us, way, files); }
  private muster(side: Side, ids: number[], to: P, keepGoals = false) {
    const set = new Set(ids), us = this.units.filter((u) => u.alive && u.side === side && set.has(u.id) && u.goal && u.path.length && !this.climbs.has(u)); if (us.length < S.march.men) return;
    const c = { x: us.reduce((n, u) => n + u.x, 0) / us.length, z: us.reduce((n, u) => n + u.z, 0) / us.length };
    const d2 = (u: Unit) => (u.x - c.x) ** 2 + (u.z - c.z) ** 2;
    const head = us.reduce((a, b) => d2(a) <= d2(b) ? a : b), end = nearestFree(to), way = [{ x: head.x, z: head.z }, ...head.path.slice(0, -1), end].filter((p, i, all) => !i || dist(p, all[i - 1]) > 0.5);
    if (way.length < 2 || !clear(way[way.length - 2], end, this.fence, this.bit(head))) return; const run = this.homeward(side, end), col = run ? null : new Column(us, way, keepGoals); if (!col || col.total < S.march.far) { for (const u of us) u.goal = u.path[u.path.length - 1]; return; } this.columns.push(col);
  }
  /** Whoever goes home does not wait for the others. It may be a retreat. */
  private homeward(side: Side, p: P) { return dist(p, HOMES[side]) < S.march.home; }
  protected override held(u: Unit) { return !!u.goal && this.columns.some((c) => c.holds(u)); }
  protected override drill(dt: number) {
    this.crossings = null;
    if (this.n % 5 === 0) for (const s of this.sides) {
      if (!this.out[s] && this.sites[s].length && this.stock[s].wood >= S.cost.wall.wood) this.fund(s);
    }
    if (this.routes.size && this.n % 5 === 0) this.followRoutes();
    this.burn(); this.smother(); this.collect(); if (this.n % 5 === 0) this.line();
    if (!this.columns.length) return; const look = this.n % 3 === 0, bit = (u: unknown) => this.bit(u as Unit);
    this.columns.forEach((c, i) => c.step(CFG.speed * dt, look || (this.n + i) % 3 === 0, this.fence, bit, (u, p) => this.go(u as Unit, p))); this.columns = this.columns.filter((c) => !c.over);
  }
  // ---------- soldiers in a fight ----------
  // A new destination disengages the soldiers who were already busy.
  // A single walker in a fresh selection cannot suppress everybody else's Fury.
  protected override directMarch(u: Unit) {
    return u.stance === 'fury' && !!(u.target || u.goal || u.mode === 'fight') && !this.routes.get(u)?.patrol;
  }
  private halted(u: Unit) { return (u.haltUntil ?? 0) > this.time; }
  private mood(u: Unit) { return u.guard ? undefined : u.stance; }
  protected override temper(u: Unit) {
    if (u.guard) return super.temper(u); const s = this.mood(u), t = S.stance[s ?? 'calm']; if (s === 'hold' && SHOOTS.has(u.role)) return { aggro: CFG.reach[u.role], leash: t.leash, crowd: false }; return t;
  }
  protected override raidTarget(u: Unit, stationary = false) {
    // Prefer a firing tower, then economic buildings. Isolated wall sections
    // are last; walk() already breaks through walls that block the approach.
    let best: Unit | null = null, rank = Infinity, distance = Infinity;
    for (const t of this.units) {
      if (!t.alive || t.side === WILD || !BUILT.has(t.role) || t.role === 'trap' || this.spared(u.side, t.side)) continue;
      const priority = t.role === 'tower' ? 0 : isWall(t.role) ? 2 : 1;
      if (priority > rank) continue;
      const d = dist(u, t);
      if (d >= S.stance.fury.aggro || (priority === rank && d >= distance)) continue;
      if (stationary && d > this.reach(u, t) + this.bulk(t)) continue;
      if (!this.visibleTo(u.side, t)) continue;
      best = t; rank = priority; distance = d;
    }
    return best;
  }
  /** Fury engages on the initial march, never during a disengagement or recall. */
  protected override eager(u: Unit) {
    if (!u.goal || u.directMove || this.climbs.has(u)) return false;
    if (this.routes.get(u)?.patrol && !this.mood(u)) return true;
    return this.mood(u) === 'fury' && !this.homeward(u.side, u.goal);
  }
  protected override minds(u: Unit, by: Unit) { const q = this.duties.get(u); if (q && dist(q.center, by) > (q.leader ? S.defence.follow : S.defence.radius) + S.defence.after) return false; return !u.directMove && !this.halted(u) && u.role !== 'medic' && (this.mood(u) !== 'hold' || dist(u, by) < this.temper(u).aggro + this.bulk(by)); }
  // ---------- who goes at whom ----------
  /** Blades and bows at each target. Counted afresh with every look around and kept up to date in between. */
  private onto = new Map<Unit, { blades: Unit[]; bows: number }>();
  /** Squares of the land where somebody of a team fights a person, see `alert`. */
  private alarms = new Set<number>();
  private square(team: number, x: number, z: number) { return (team * 512 + Math.floor((x + W / 2) / S.fray.call)) * 512 + Math.floor((z + H / 2) / S.fray.call); }
  /** Do friends fight close by, or has he just struck or been struck himself? Then the battle is not over. */
  private alert(u: Unit) { return this.time - u.hurt < S.fray.calm || this.alarms.has(this.square(this.teams[u.side], u.x, u.z)); }
  private join(u: Unit, t: Unit) { let q = this.onto.get(t); if (!q) this.onto.set(t, (q = { blades: [], bows: 0 })); if (SHOOTS.has(u.role)) q.bows++; else if (isFighter(u.role) && !q.blades.includes(u)) q.blades.push(u); }
  /** Fighters without orders look after themselves and their king, and nobody stands idle beside a battle. */
  protected override watch() {
    this.onto.clear(); this.alarms.clear();
    for (const q of this.units) {
      if (!q.alive || !q.target || q.folk >= 0) continue; this.join(q, q.target);
      if (q.mode === 'fight' && q.side !== WILD && !BUILT.has(q.role) && !BUILT.has(q.target.role) && !this.above(q)) for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) this.alarms.add(this.square(this.teams[q.side], q.x + x * S.fray.call, q.z + z * S.fray.call));
    }
    const prey = this.sides.map((s) => this.prey(s));
    const guns = this.units.filter(q => q.alive && q.role === 'catapult');
    this.shelterWorkers(prey);
    for (const u of this.units) {
      if (!u.alive || !isFighter(u.role) || this.above(u) || u.site !== null || u.build || u.directMove || this.halted(u)) continue;
      if (this.onDuty(u,prey[u.side])) continue;
      if (guns.length && !u.target && !u.guard && !u.stance && u.mode === 'idle' && !this.routes.has(u)) {
        const gun = guns.find(q => q.side === u.side && dist(q,u)<S.defence.aid);
        if (gun) {
          const danger = this.pickFoe(u,prey[u.side].filter(q => isFighter(q.role) && dist(q,gun)<S.defence.follow),S.fray.join);
          if (danger) { this.engage(u,danger); continue; }
        }
      }
      const t = u.target, raids = !!t && u.auto && !u.guard && u.stance === 'fury' && BUILT.has(t.role);
      if (t && !raids) { if (u.mode === 'walk' && !BUILT.has(t.role)) this.rethink(u, t, prey[u.side]); continue; }
      const back = !t && u.mode === 'walk' && !u.guard && !u.goal && !this.climbs.has(u);
      if (!t && u.mode !== 'idle' && !u.guard && !back && !this.eager(u)) continue;
      const best = this.pickFoe(u, prey[u.side], back ? (this.time - u.hurt < S.fray.calm ? S.stance.calm.aggro : S.fray.back) : undefined) ?? (!raids && this.mood(u) === 'fury' ? this.raidTarget(u) : null);
      if (best) this.engage(u, best, !raids);
    }
  }
  private prey(side: Side) { return this.units.filter((f) => f.alive && !this.spared(f.side, side) && (!QUIET.has(f.role) || this.horde.has(f))); }
  private engage(u: Unit, t: Unit, post = true) { u.target = t; u.auto = true; if (post) u.post = this.mood(u) === 'hold' ? this.anchor(u) : { x: u.x, z: u.z }; u.repath = 0; this.join(u, t); }
  private anchor(u: Unit): P { let p = this.anchors.get(u); if (!p) this.anchors.set(u, (p = { x: u.x, z: u.z })); return { ...p }; }
  /** Whom somebody goes at unasked: the closest rival who still has room around him. `range` overrides how far he looks; workers are no reason to go farther or to leave the way back. */
  private pickFoe(u: Unit, prey: readonly Unit[], range?: number, busy = range !== undefined): Unit | null {
    const mood = this.mood(u), fury = mood === 'fury', bow = SHOOTS.has(u.role), t = this.temper(u), king = u.guard ? this.king(u.side) : null, shot = CFG.reach[u.role];
    const far = range ?? (mood !== 'hold' && !u.guard && this.alert(u) ? Math.max(t.aggro, S.fray.join) : t.aggro), meek = busy ? 0 : fury || king ? far : Math.min(far, S.fray.hunt + 2), scan = bow ? Math.max(far, shot + S.hill.reach + S.upReach) : far;
    let best: Unit | null = null, bd = Infinity;
    for (const f of prey) {
      if (fury && f.role === 'tower') continue; // ranked with the other buildings
      // Other fights can overlap on one axis. Discard distant ranks before
      // computing reach, terrain height or the number already fighting them.
      if (!king && (Math.abs(f.x - u.x) > scan || Math.abs(f.z - u.z) > scan)) continue;
      const d = dist(u, f), near = Math.min(d, king ? dist(king, f) : Infinity) + (f.role === 'tower' ? 6 : 0); if (near >= bd) continue;
      // Up on a wall no sword reaches him.
      if (!bow && !BUILT.has(f.role) && this.above(f)) continue;
      const on = this.onto.get(f), n = bow ? on?.bows ?? 0 : on?.blades.length ?? 0, cost = near + (bow ? 0.8 : 1.2) * n + (!bow && n >= S.fray.ring ? 8 : 0); if (cost >= bd) continue;
      if (t.crowd && !bow && n >= S.fray.ring && f.role !== 'tower') continue;
      // Whoever shoots never lets a rival go who is within range already.
      if (near >= (f.role === 'peasant' ? meek : far) && !(bow && !BUILT.has(f.role) && d <= this.reach(u, f))) continue;
      if (this.visibleTo(u.side, f)) { bd = cost; best = f; }
    }
    return best;
  }
  /** On the way to one rival somebody may meet another one. He turns only for a good reason, or he would never get anywhere. */
  private rethink(u: Unit, t: Unit, prey: readonly Unit[]) {
    if ((this.n + u.id) % 2) return; const bow = SHOOTS.has(u.role), d = dist(u, t);
    // An order stands, unless there is no room left around the one it names.
    if (!u.auto) { if (bow || this.mood(u) === 'fury' || d > S.fray.near || (this.onto.get(t)?.blades.filter((q) => q !== u && dist(q, t) < d).length ?? 0) < S.fray.ring) return; const f = this.pickFoe(u, prey); if (f && f !== t) { this.engage(u, f); u.after = t; } return; }
    const f = this.pickFoe(u, prey); if (!f || f === t) return; const k = dist(u, f); if (k + S.fray.stick < d || (k <= this.reach(u, f) && d > this.reach(u, t) + 1)) this.engage(u, f, false);
  }
  /** The closest rival building that a catapult can hit without taking a step. A tower goes before the rest, because it shoots back. */
  private nextRuin(u: Unit) {
    let best: Unit | null = null, bd = Infinity;
    for (const t of this.units) {
      if (!t.alive || !BUILT.has(t.role) || t.role === 'trap' || t.side === WILD || this.spared(t.side, u.side)) continue; const d = dist(u, t), cost = d - (t.role === 'tower' ? 100 : 0);
      if (cost < bd && d >= S.catapult.min && d <= this.reach(u, t) + this.bulk(t) && this.visibleTo(u.side, t)) { bd = cost; best = t; }
    }
    return best;
  }
  /** One rival down: on to the next one, and only then back to where he stood. */
  protected override calm(u: Unit) {
    if (u.role === 'catapult' && u.target && !u.target.alive) { const next = this.nextRuin(u); if (next) { u.target = next; u.path = []; u.repath = 0; return; } }
    const duty = this.duties.get(u);
    if (duty) {
      duty.last = undefined;
      return super.calm(u);
    }
    const post = u.post, next = u.after?.alive || !isFighter(u.role) || u.guard || u.build || u.site !== null || this.climbs.has(u) || (u.goal && !this.eager(u)) || !(u.target && !u.target.alive) ? null : this.pickFoe(u, this.prey(u.side), undefined, true);
    if (next && (!u.auto || !post || !this.strays(u, next, dist(u, post)))) { this.engage(u, next, !u.auto || !post); u.path = []; u.mode = 'walk'; return; }
    super.calm(u);
    const own = this.mood(u) === 'hold' && !u.target && !u.goal && !this.climbs.has(u) ? this.anchors.get(u) : undefined; if (own && !u.path.length && dist(u, own) > 0.8) this.go(u, own);
  }
  /** A rival at arm's length is not left alone because the own place is far. */
  protected override strays(u: Unit, t: Unit, d: number) { const { leash } = this.temper(u); if (t.role === 'peasant' && this.mood(u) !== 'fury' && !u.guard) return d > Math.min(leash, S.fray.hunt); return d > leash && (this.mood(u) === 'hold' || u.guard || BUILT.has(t.role) || d > leash * S.fray.far || dist(u, t) > S.fray.near); }
  /** Blades spread around a rival instead of queueing behind each other. */
  protected override chase(u: Unit, t: Unit) {
    super.chase(u, t); if (SHOOTS.has(u.role) || BUILT.has(t.role) || t.mode === 'walk' || u.path.length !== 1) return;
    const d = dist(u, t), r = Math.max(S.fray.foe, this.reach(u, t) - 0.4), others = this.onto.get(t)?.blades; if (!others || d > r + 6) return;
    const at = Math.atan2(u.z - t.z, u.x - t.x), taken: number[] = [];
    for (const q of others) if (q !== u && q.alive && q.target === t) { const k = dist(q, t); if (k < r + 1.5 && (q.mode === 'fight' || k < d)) taken.push(Math.atan2(q.z - t.z, q.x - t.x)); }
    const need = 2 * Math.asin(Math.min(1, S.fray.gap / 2 / r)), free = (a: number) => taken.every((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > need * 0.85), hand = u.id % 2 ? 1 : -1, on = (a: number, k: number) => ({ x: t.x + Math.cos(a) * k, z: t.z + Math.sin(a) * k });
    for (let i = 0; i < 8; i++) for (const s of i ? [hand, -hand] : [1]) {
      const a = at + s * i * need * 0.5; if (!free(a)) continue; const p = on(a, r); if (this.shut(u, p)) continue;
      // Around the others, not through them.
      u.path = i > 2 ? [on(at + s * i * need * 0.25, r + 1.8), p] : [p]; return;
    }
    // No room: he waits a step behind the others.
    if (d < r + 2.5) u.path = [];
  }
  protected override room(a: Unit, b: Unit) {
    const R = S.fray, wide = super.room(a, b); if (a.role === 'tower' || b.role === 'tower' || (a.mode !== 'fight' && b.mode !== 'fight')) return wide;
    return this.friend(a.side, b.side) ? (a.role === 'rider' ? b.role === 'rider' ? R.horses : R.horse : b.role === 'rider' ? R.horse : R.gap) : R.foe;
  }
  /** A medic binds wounds in the thick of it, and gives way there like the rest. */
  protected override rooted(u: Unit) { return u.role !== 'medic' && super.rooted(u); }
  /** Around a fight people press in from behind all the time, so the push has to be stronger than their steps. */
  protected override press(a: Unit, b: Unit, d: number, wide: number) {
    const busy = (u: Unit) => u.mode === 'fight' || (u.target !== null && isFighter(u.role));
    return a.role !== 'tower' && b.role !== 'tower' && (busy(a) || busy(b)) ? Math.min(S.fray.press, (wide - d) / 2) : super.press(a, b, d, wide);
  }
  /** Whoever strikes stands firm, and those who walk go around him. */
  protected override shove(u: Unit, by: Unit, dx: number, dz: number, k: number) {
    if (u.mode === 'fight') return super.shove(u, by, dx, dz, k * S.fray.firm);
    const p = u.path[0]; if (by.mode !== 'fight' || !p) return super.shove(u, by, dx, dz, k);
    const px = p.x - u.x, pz = p.z - u.z, side = px * -dz + pz * dx || (u.id % 2) - 0.5, s = Math.sign(side) * 0.8;
    return super.shove(u, by, dx * 0.6 - dz * s, dz * 0.6 + dx * s, k);
  }
  /** What part of his pace somebody walks at so that the line holds, and where those who shoot step back to. */
  private backAt = new Map<Unit,number>();
  private tempo = new Map<Unit, number>(); private shelter = new Map<Unit, P>();
  /** People sent at one target get there together, swords first. Whoever shoots stays behind the swords. */
  private line() {
    const L = S.line, was = this.shelter; this.tempo.clear(); this.shelter = new Map(); const pace = (u: Unit) => S.pace[u.role] ?? 1, foes: Unit[] = [], blades: Unit[] = [], bows: Unit[] = [], sent = new Map<Unit, Unit[]>();
    for (const u of this.units) {
      if (!u.alive || BUILT.has(u.role) || !isPerson(u.role) || u.folk >= 0) { if (u.alive && u.side === WILD) foes.push(u); continue; } if (this.above(u)) continue;
      const far = SHOOTS.has(u.role); if (!far && u.role !== 'peasant' && u.role !== 'medic' && u.role !== 'ram' && u.role !== 'catapult') { foes.push(u); if (u.role !== 'king') blades.push(u); } else if (far && u.mode === 'fight' && !u.guard && this.mood(u) !== 'hold') bows.push(u);
      if (u.target && !u.auto && u.mode === 'walk' && this.mood(u) !== 'fury') { const all = sent.get(u.target); if (all) all.push(u); else sent.set(u.target, [u]); }
    }
    for (const [t, all] of sent) if (all.length > 1) {
      const d = new Map(all.map((u) => [u, dist(u, t)]));
      // Horses wait for nobody.
      for (const u of all) {
        if (u.role === 'rider') continue;
        if (d.get(u)! < this.reach(u, t) + this.bulk(t) + 4) continue; let least = pace(u), n = 0, sum = 0;
        for (const q of all) if (q !== u && q.side === u.side && dist(q, u) < L.mates) { least = Math.min(least, pace(q)); if (!SHOOTS.has(q.role) && q.role !== 'rider' && isFighter(q.role)) { n++; sum += d.get(q)!; } }
        const early = SHOOTS.has(u.role) && n > 0 && d.get(u)! < sum / n + 3; if (early || least < pace(u)) this.tempo.set(u, (least / pace(u)) * (early ? L.yield : 1));
      }
    }
    for (const u of bows) {
      // Away from every blade that is too close, the closest ones first. Once on the way he goes on until there is room to breathe.
      const room = was.has(u) ? L.clear : L.safe; let x = 0, z = 0, close = false;
      for (const q of foes) { if (Math.abs(q.x - u.x) > L.clear || Math.abs(q.z - u.z) > L.clear || this.friend(q.side, u.side)) continue; const d = dist(q, u) || 0.1; if (d > L.clear) continue; if (d < room) close = true; const k = (L.clear - d) / d; x += (u.x - q.x) * k; z += (u.z - q.z) * k; }
      const d = Math.hypot(x, z); if (!close || d < 0.01) continue;
      // Unsupported archers get one short retreat, never an endless chase.
      if (!blades.some((q) => Math.abs(q.x - u.x) < L.shelter && this.friend(q.side, u.side) && dist(q, u) < L.shelter)) {
        if (u.role !== 'archer' || (this.backAt.get(u) ?? -Infinity) + S.defence.stepBack > this.time) continue;
        if (!clear(u,{x:u.x+x/d*3,z:u.z+z/d*3},this.fence,this.bit(u))) continue;
        this.backAt.set(u,this.time);
      }
      this.shelter.set(u, { x: u.x + (x / d) * 6, z: u.z + (z / d) * 6 });
    }
  }
  protected stride(u: Unit): number {
    const slowed = u.struckAt !== undefined && this.n - u.struckAt <= S.stagger.seconds * CFG.tick;
    const village = u.folk >= 0 && u.folk !== TOWN ? HOUSE_OF[u.folk] : -1;
    const cart = u.load && this.owners[village] === u.side && this.completed(village, 'stable');
    // Bodyguards keep the pace of whoever they walk with, and hurry when they fall behind.
    const lord = u.target ? undefined : this.charge(u), late = lord && dist(u,lord) > S.defence.follow ? S.defence.hurry : 1;
    if (lord && lord !== u && late === 1 && lord.path.length && lord.role !== 'peasant' && !this.charge(lord)) return Math.min(S.pace[u.role] ?? 1, this.stride(lord));
    let road=1;
    if(u.folk>=0 && u.side!==WILD) for(const r of this.roads[u.side]) {
      if(distanceToRoad(u,r)>L.width) continue;
      road=r.paved ? L.paved : L.dirt;
      if(r.paved) break;
    }
    return road * late * (cart ? S.village.transport : this.wagon(u) ? L.wagon : 1) * (S.pace[u.role] ?? 1) * (slowed ? S.stagger.pace : 1);
  }
  /** Keep pace through a swing against a retreating soldier. Stopping for the
   * wind-up alone lets an equally fast target escape before the first hit. */
  private followThrough(u: Unit, dt: number) {
    const t = u.target;
    if (!t || u.mode !== 'fight' || t.mode !== 'walk' || (u.role !== 'knight' && u.role !== 'templar' && u.role !== 'spear' && u.role !== 'thief' && u.role !== 'rider')) return;
    const d = dist(u, t), reach = this.reach(u, t);
    const step = CFG.speed * this.stride(u) * dt;
    if (!reach || d <= reach - step) return;
    const k = Math.min(d - reach + step, step) / d;
    const p = { x: u.x + (t.x - u.x) * k, z: u.z + (t.z - u.z) * k };
    if (!this.shut(u, p)) { u.x = p.x; u.z = p.z; }
  }
  /** A step back between two shots, never so far that the target gets out of range. */
  private yieldBack(u: Unit, dt: number) {
    const p = this.shelter.get(u), t = u.target; if (!p || !t || u.mode !== 'fight' || u.swing <= 0.1 || u.swing > CFG.strike[u.role] - CFG.wind[u.role] - 0.1) return;
    const d = dist(u, p), v = CFG.speed * this.stride(u) * S.line.retreat * dt; if (d < 0.5) return; const q = { x: u.x + ((p.x - u.x) / d) * v, z: u.z + ((p.z - u.z) / d) * v };
    if (!this.shut(u, q) && dist(q, t) < Math.max(dist(u, t), this.reach(u, t) + this.bulk(t) - 0.5)) { u.x = q.x; u.z = q.z; }
  }
  /** Bombs of those who fell with one in their hands. */
  private fuses: { at: number; p: P; side: Side }[] = [];
  protected override kill(u: Unit) {
    if (u.alive && u.built >= 1 && u.hp <= 0) this.markLoss(u);
    this.duties.delete(u); this.anchors.delete(u); this.records.delete(u); this.backAt.delete(u); this.routes.delete(u); this.fires.delete(u); this.soaked.delete(u); this.buckets.delete(u); this.care.delete(u);
    if (u.role === 'barracks' && !this.works(u.side).some(q => q !== u && q.role === 'barracks' && q.built >= 1)) this.rallies.delete(u.side);
    if (u.role === 'bomber' && u.alive) this.fuses.push({ at: this.time + S.bomb.fuse, p: { x: u.x, z: u.z }, side: u.side }); super.kill(u); }
  // Only actual cargo becomes loot. The original owner can recover it too.
  private loot: (P & { kind: Goods; amount: number; end: number })[] = [];
  protected override dropLoad(t: Unit) {
    if (t.load) this.loot.push({x:t.x,z:t.z,kind:t.load,amount:t.amount,end:this.n + CFG.tick*S.loot.seconds});
  }
  private collect() {
    if (!this.loot.length) return;
    this.loot = this.loot.filter(p => {
      if (this.n >= p.end) return false;
      const taker = this.units.find(u => u.alive && u.side !== WILD && u.folk < 0 && u.goal &&
        (isFighter(u.role) || u.role === 'king' || u.role === 'medic') && !this.above(u) &&
        dist(u,p) <= S.loot.reach && clear(u,p,this.fence,this.bit(u)));
      if (!taker) return true;
      this.pay(taker.side,p.kind,p.amount,p,true);
      return false;
    });
  }

  private fires = new Map<Unit, { side: Side; next: number; left: number; secondary?: boolean }>();
  private soaked = new Map<Unit, number>();
  // One attendant per well. Like a moving part of the building, he neither
  // occupies a population slot nor supplies vision or a combat target.
  private buckets = new Map<Unit, P & { home:P; path:P[]; target:Unit | null }>();
  private wet() { return this.weather === 'rain' || this.weather === 'storm'; }
  private combustible(t: Unit) {
    return t.alive && t.built >= 1 && t.hp > 0 && !this.fires.has(t) && !this.soaked.has(t)
      && !isWall(t.role) && t.role !== 'tower' && t.role !== 'trap' && t.role !== 'well';
  }
  private ignite(t: Unit, side: Side, secondary = false) {
    this.fires.set(t, { side, next:this.time + 1, left:S.fire.seconds, secondary });
  }
  protected override prepareHit(h: Hit) {
    if (h.kind === 'arrow' && h.by?.role === 'archer' && BUILT.has(h.to.role) && !this.wet() &&
        this.works(h.by.side).some(q => q.role === 'bowyer' && q.level > 0 && q.built === 1)) h.flaming = true;
  }
  protected override damaged(h: Hit) {
    const t = h.to, side = h.by?.side ?? h.side;
    if (side === undefined || t.side === WILD || this.friend(side,t.side) || this.wet() || !this.combustible(t)) return;
    if (h.flaming) {
      this.ignite(t,side);
    } else if ((h.kind === 'bomb' || h.kind === 'stone') && share(t) <= S.fire.threshold) this.ignite(t,side);
  }
  private spreadFire(t: Unit, side: Side) {
    const [w,d] = half(this.thing(t));
    let best: Unit | undefined, distance = Infinity;
    for (const q of this.works(t.side)) {
      if (!this.combustible(q)) continue;
      const [x,z] = half(this.thing(q));
      const gap = Math.hypot(Math.max(0, Math.abs(t.x-q.x)-w-x), Math.max(0, Math.abs(t.z-q.z)-d-z));
      if (gap <= S.fire.gap && gap < distance) { best=q; distance=gap; }
    }
    if (best) this.ignite(best,side,true);
  }
  private dispatch(t: Unit) {
    for (const run of this.buckets.values()) if (run.target === t) return;
    const wells = this.works(t.side).filter(q => q.role === 'well' && q.built === 1 &&
      !this.buckets.has(q) && dist(t,q) <= S.fire.range).sort((a,b) => dist(a,t)-dist(b,t));
    for (const well of wells) {
      const home = this.by(t,well), end = this.by(well,t);
      if (home === well || end === t) continue;
      const path = findPath(home,end,this.fence,this.bit(well));
      if (gap(this.thing(t),path.at(-1) ?? home) > 2.5) continue;
      this.buckets.set(well,{...home,home,path,target:t});
      break;
    }
  }
  private carryWater() {
    for (const [well,r] of this.buckets) {
      const bit = this.bit(well);
      if (!well.alive || this.out[well.side]) { this.buckets.delete(well); continue; }
      if (r.target && !this.fires.has(r.target)) {
        r.target = null;
        r.path = findPath(r,r.home,this.fence,bit);
      }
      let left = S.fire.speed / CFG.tick;
      while (r.path.length && left > 0) {
        const p = r.path[0], d = dist(r,p), k = Math.min(1,left/(d || 1));
        const next = {x:r.x+(p.x-r.x)*k,z:r.z+(p.z-r.z)*k};
        if (!clear(r,next,this.fence,bit)) { r.path=[]; break; }
        r.x=next.x; r.z=next.z;
        if (d <= left) r.path.shift();
        left-=d;
      }
      if (r.path.length) continue;
      const t = r.target;
      if (!t) { this.buckets.delete(well); continue; }
      if (gap(this.thing(t),r) <= 2.5) {
        this.fires.delete(t);
        this.soaked.set(t,this.time+S.fire.protection);
      }
      r.target=null;
      r.path=findPath(r,r.home,this.fence,bit);
    }
  }
  private smother() {
    for (const [t,end] of this.soaked) if (this.time >= end) this.soaked.delete(t);
    for (const [t,f] of this.fires) {
      if (this.wet() || !t.alive || this.friend(t.side,f.side) || this.out[f.side]) { this.fires.delete(t); continue; }
      if (this.n % 5 === 0) this.dispatch(t);
    }
    this.carryWater();
    for (const [t,f] of this.fires) {
      if (this.time < f.next) continue;
      this.hits.push({ by:null, side:f.side, from:t, to:t, kind:'fire', dmg:S.fire.damage });
      f.next++;
      if (--f.left <= 0) this.fires.delete(t);
      else if (!f.secondary && S.fire.seconds-f.left === S.fire.spreadAt) this.spreadFire(t,f.side);
    }
  }
  private burn() {
    if (!this.fuses.length) return; const now = this.fuses.filter((f) => f.at <= this.time); if (!now.length) return; this.fuses = this.fuses.filter((f) => f.at > this.time);
    for (const { p, side } of now) { this.show(p, { e: 'blast', x: round(p.x), z: round(p.z), small: true }); for (const q of this.units) if (q.alive && !this.friend(q.side, side) && q.role !== 'trap' && dist(q, p) < S.bomb.last + Math.max(0, this.bulk(q) - 0.2)) this.hits.push({ by: null, side, from: p, to: q, dmg: CFG.dmg.bomber, kind: 'bomb' }); }
  }
  /** Houses and lairs stand where the map shows them, so people march there from anywhere. */
  protected override visibleTo(side: Side, u: Unit) { return u.role === 'house' || u.role === 'lair' || (BUILT.has(u.role) && u.role !== 'trap' ? u.built > 0 && this.sees(side, u, S.sightHouse) : super.visibleTo(side, u)); }
  // A siege engine can see a building beyond normal unit sight. Remove its model on
  // a witnessed collapse, but never broadcast distant village houses, lairs or traps.
  protected override observesLoss(side: Side, u: Unit) {
    return u.side !== WILD && BUILT.has(u.role) && u.role !== 'trap' ? this.visibleTo(side, u) : super.observesLoss(side, u);
  }
  protected override aimed(side: Side, key: string) { const n = /^s(\d+)$/.exec(key); return n ? this.stands[Number(n[1])] ?? null : super.aimed(side, key); }
  // ---------- on the walls ----------
  protected override above(u: Unit) { const c = this.climbs.get(u); return !!c && c.stage !== 'to'; }
  private tops(side: Side) { return this.works(side).filter((u) => (isWall(u.role) || u.role === 'tower') && u.built >= 1); }
  /** The tops of all walls connected with this one, and how to get from it to each. */
  private spread2(from: Unit): Map<Unit, Unit | null> { const all = this.tops(from.side), seen = new Map<Unit, Unit | null>([[from, null]]), todo = [from]; for (let i = 0; i < todo.length; i++) for (const w of all) if (!seen.has(w) && joined(w, todo[i])) { seen.set(w, todo[i]); todo.push(w); } return seen; }
  private place2(c: Climb): P { const w = c.on, o = w.role === 'tower' ? 0.6 : 1; return { x: w.x + Math.sin(w.rot) * o * (c.slot ? 1 : -1), z: w.z + Math.cos(w.rot) * o * (c.slot ? 1 : -1) }; }
  private man(side: Side, ids: number[], id: number) {
    const all = this.tops(side), goal = all.find((w) => w.id === id), us = this.mine(side, ids).filter((u) => u.role !== 'ram' && u.role !== 'catapult' && u.role !== 'rider'); if (!goal || !us.length) return; const seen = this.spread2(goal), taken = new Set<string>(); for (const [u, c] of this.climbs) if (!us.includes(u)) taken.add(`${c.goal.id}/${c.slot}`);
    // The piece that was pointed at first, then its neighbours, then any other wall close by.
    const order = [...seen.keys(), ...all.filter((w) => !seen.has(w)).sort((p, q) => dist(p, goal) - dist(q, goal))];
    for (const u of us) {
      let at: Unit | null = null, slot = 0; for (const w of order) { for (let k = 0; k < S.stand && !at; k++) if (!taken.has(`${w.id}/${k}`)) { at = w; slot = k; } if (at) break; } if (!at) return; taken.add(`${at.id}/${slot}`); const was = this.climbs.get(u);
      // Only a reserved slot supersedes that soldier's route.
      this.routes.delete(u);
      this.care.delete(u);
      if (was && was.stage !== 'to') { u.target = null; const back = this.spread2(was.on); if (back.has(at)) this.climbs.set(u, { ...was, goal: at, slot, stage: 'along', route: this.track(was.on, at), then: null }); else this.climbs.set(u, { ...was, goal: was.on, route: [], stage: 'along', then: { t: 'man', ids: [u.id], id: at.id } }); continue; }
      // No stairs anywhere: people walk up to the wall and leap.
      this.duties.delete(u);
      this.drop(u); this.climbs.set(u, { on: at, slot, route: [], stage: 'to', t: 0, goal: at, then: null, from: null }); this.go(u, this.by(u, at));
    }
  }
  /** Tops of walls from one to another, without the first. */
  private track(a: Unit, b: Unit): Unit[] { const back = this.spread2(b), out: Unit[] = []; for (let w: Unit | null | undefined = back.get(a); w; w = back.get(w)) out.push(w); return a === b ? [] : out; }
  private descend(u: Unit, o: Order, i: number) {
    const c = this.climbs.get(u)!; if (c.stage === 'to') { this.climbs.delete(u); super.order(u.side, { ...o, ids: [u.id] } as Order); return; }
    u.haltUntil = 0;
    if (o.t === 'attack' && c.stage !== 'down') { const t = this.aimed(u.side, o.target); if (t && dist(u, t) <= this.reach(u, t) + this.bulk(t) && SHOOTS.has(u.role)) { c.then = null; c.route = []; c.goal = c.on; u.target = t; u.auto = false; return; } }
    const e = c.on; const a = i * 2.4, r = Math.sqrt(i) * 1.7; this.climbs.set(u, { ...c, goal: e, route: [], stage: 'along', then: o.t === 'move' ? { ...o, ids: [u.id], x: o.x + Math.cos(a) * r, z: o.z + Math.sin(a) * r } : ({ ...o, ids: [u.id] } as Order) }); u.target = null;
  }
  /** Where somebody lands who leaps off a wall: on the side he is going to, if there is room. */
  private below(u: Unit, c: Climb): P {
    const w = c.on, r = isWall(w.role) ? 1.9 : 3.3, o = c.then, to = o && o.t === 'move' ? o : o && o.t === 'attack' ? this.aimed(u.side, o.target) ?? HOMES[u.side] : HOMES[u.side], nx = Math.cos(w.rot), nz = -Math.sin(w.rot), side = (to.x - w.x) * nx + (to.z - w.z) * nz >= 0 ? 1 : -1;
    for (const k of [side, -side]) for (const slip of [0, 1.6, -1.6]) { const p = { x: w.x + nx * r * k + Math.sin(w.rot) * slip, z: w.z + nz * r * k + Math.cos(w.rot) * slip }; if (!blocked(p) && !(this.fence[cell(p)] & this.bit(u))) return p; } return this.by(u, w);
  }
  private fallOff(u: Unit) { this.climbs.delete(u); u.target = null; u.path = []; u.mode = 'idle'; this.hits.push({ by: null, from: { x: u.x + 0.1, z: u.z }, to: u, dmg: S.drop, kind: 'blade' }); }
  /** Whom each medic looks after right now. */
  private care = new Map<Unit, Unit>();
  private wounded(u: Unit, q: Unit) { return q !== u && q.alive && q.folk < 0 && q.hp < maxHp(q) && isPerson(q.role) && q.role !== 'ram' && q.role !== 'catapult' && this.friend(q.side, u.side) && this.above(q) === this.above(u); }
  /** A medic without other orders walks up to the wounded around him. Under way, or beside his ruler, he stays with what he was told. */
  private tend(u: Unit, dt: number) {
    const M = S.medic, up = this.above(u); if (u.target && dist(u, u.target) < M.behind + this.bulk(u.target)) this.drop(u);
    if (this.halted(u) || u.target || this.climbs.get(u) && !up || (u.mode === 'walk' && !u.guard && !u.goal && !this.care.has(u))) return; const bound = u.guard || !!u.goal, least = up || bound ? M.reach : M.seek;
    let q = this.care.get(u); if (q && (!this.wounded(u, q) || dist(u, q) > least * 1.3)) q = undefined;
    if (!q || (this.n + u.id) % 10 === 0) {
      // The worst wounds first, the closer ones before the others, and nobody whom another medic already looks after.
      let low = Infinity; for (const f of this.units) {
        if (Math.abs(f.x - u.x) > least || !this.wounded(u, f)) continue; const d = dist(u, f); if (d > least) continue;
        let k = share(f) + d / 30 - (f === q ? 0.15 : 0); for (const [m, t] of this.care) if (m !== u && m.alive && t === f) k += 0.4; if (k < low) { low = k; q = f; }
      }
    }
    if (!q) { if (this.care.delete(u) && !bound) { u.path = []; u.mode = 'idle'; } return; } this.care.set(u, q);
    if (dist(u, q) > M.reach) { if (!bound && !up && (!u.path.length || (this.n + u.id) % 6 === 0)) this.go(u, q); return; }
    // On the march he binds wounds in passing: an order to go comes first.
    if (!bound || !u.path.length && !u.goal) { u.path = []; u.mode = 'work'; u.still = 0; }
    q.hp = Math.min(maxHp(q), q.hp + (this.time - q.hurt < M.fresh ? M.rush : M.heal) * dt); if ((this.n + u.id) % CFG.tick === 0) this.show(q, { e: 'cure', x: round(q.x), z: round(q.z) });
  }
  private templars() {
    if (this.guardians.n !== this.n) this.guardians = { n: this.n, all: this.units.filter((q) => q.role === 'templar') };
    return this.guardians.all;
  }
  /** Is a friendly templar close enough to shelter him? */
  private warded(u: Unit, templars = this.templars()) {
    return templars.length > 0 && isPerson(u.role) && !['king', 'templar', 'ram', 'catapult'].includes(u.role) && templars.some((q) => q.alive && this.friend(q.side, u.side) && dist(q, u) < S.ward.radius);
  }
  private guardians: { n: number; all: Unit[] } = { n: -1, all: [] };
  /** Both sides have moved. A brief encounter uses the weapon's normal
   * cooldown but never sets a target, touches the path or starts a pursuit. */
  protected override land() {
    let ranks: Map<number, Unit[]> | undefined;
    for (const u of this.units) {
      if (!u.alive || !u.goal || u.mode !== 'walk' || u.target) {
        if (u.passed !== undefined) u.passed = undefined;
        continue;
      }
      if (u.swing > 0 || !isFighter(u.role) || this.climbs.has(u) || this.halted(u)) continue;
      // Build once, only on ticks with a ready marcher. Quiet workers and
      // structures are not reasons to use a passing attack.
      if (!ranks) {
        ranks = new Map();
        for (const f of this.units) {
          if (!f.alive || !isFighter(f.role)) continue;
          const slot = Math.floor(f.x / S.fray.call), row = ranks.get(slot);
          if (row) row.push(f); else ranks.set(slot, [f]);
        }
      }
      const ahead = u.path[0] ?? u.goal, dx = ahead.x - u.x, dz = ahead.z - u.z;
      const range = CFG.reach[u.role] + (SHOOTS.has(u.role) ? S.hill.reach + S.upReach : 0);
      let best: Unit | null = null, nearest = Infinity;
      for (let i = Math.floor((u.x - range) / S.fray.call); i <= Math.floor((u.x + range) / S.fray.call); i++) {
        const row = ranks.get(i);
        if (!row) continue;
        for (const f of row) {
          if (Math.abs(u.z - f.z) > range || this.spared(u.side, f.side)) continue;
          // Meet a soldier ahead or abreast. Do not fight backwards while fleeing.
          if ((f.x - u.x) * dx + (f.z - u.z) * dz < 0) continue;
          const d = dist(u, f);
          if (d >= nearest || d > range || d > this.reach(u, f) || !this.visibleTo(u.side, f)) continue;
          if (!SHOOTS.has(u.role) && !clear(u, f, this.fence, this.bit(u))) continue;
          best = f; nearest = d;
        }
      }
      if (best?.id === u.passed) continue;
      if (best) this.begin(u, best, true);
      u.passed = best?.id;
    }
    super.land();
  }
  protected override advance(u: Unit, dt: number) { this.stir(u, dt); if (u.role === 'medic' && u.alive) this.tend(u, dt); }
  private crossings: Unit[] | null = null;
  /** Between full tactical scans, a ready bow can intercept a brief crossing.
   * Check only nearby, moving enemies. Never interrupt a move to take a shot. */
  private passingTarget(u: Unit, high: boolean) {
    const max = CFG.reach.archer + S.hill.reach + (high ? S.highReach : S.upReach);
    let best: Unit | null = null, nearest = Infinity;
    const moving = this.crossings ??= this.units.filter(f => f.mode === 'walk' && !BUILT.has(f.role) && !QUIET.has(f.role));
    for (const f of moving) {
      if (!f.alive || Math.abs(f.x - u.x) > max || Math.abs(f.z - u.z) > max || this.spared(u.side, f.side)) continue;
      const d = dist(u, f);
      if (d >= nearest || d > max || d > this.reach(u, f) || !this.visibleTo(u.side, f)) continue;
      best = f; nearest = d;
    }
    return best;
  }
  private stir(u: Unit, dt: number) {
    if (u.role === 'dog') return this.hound(u, dt);
    if (u.role === 'catapult' && u.target && (dist(u,u.target) < S.catapult.min || this.friend(u.side,u.target.side))) this.drop(u);
    const c = this.climbs.get(u);
    if (!c && u.role === 'archer' && !u.target && u.mode === 'idle' && !u.goal && !u.directMove && u.swing <= dt && this.n % 3 && !this.halted(u)) {
      const t = this.passingTarget(u, false);
      if (t) this.engage(u, t);
    }
    if (!c) { super.advance(u, dt); this.followThrough(u, dt); if (this.shelter.size) this.yieldBack(u, dt); return; }
    if (!c.on.alive || !c.goal.alive) { if (c.stage === 'to') { this.climbs.delete(u); return; } if (!c.on.alive) { this.fallOff(u); return; } c.goal = c.on; c.route = []; }
    if (c.stage === 'to') { if (u.target) { this.climbs.delete(u); return; } super.advance(u, dt); if (u.path.length) return; if (gap(this.thing(c.on), u) > 3) { this.climbs.delete(u); return; } c.stage = 'up'; c.t = 0; return; }
    u.swing = Math.max(0, u.swing - dt); u.push = { x: 0, z: 0 }; u.path = [];
    if (c.stage === 'up' || c.stage === 'down') {
      u.mode = 'idle'; if (!c.from) { c.from = { x: u.x, z: u.z }; c.t = 0; } const k = Math.min(1, (c.t += dt) / S.climb), w = c.on, end = c.stage === 'up' ? { x: w.x, z: w.z } : this.below(u, c); u.x = c.from.x + (end.x - c.from.x) * k; u.z = c.from.z + (end.z - c.from.z) * k; if (k < 1) return; c.from = null;
      if (c.stage === 'up') { c.stage = 'along'; return; } const then = c.then; this.climbs.delete(u); if (this.fence[cell(u)] & this.bit(u)) this.refence(); if (then) {
        this.order(u.side, then);
        if (then.t === 'move' && u.goal) u.directMove = true;
      }
      return;
    }
    if (c.stage === 'along') {
      const next = c.route[0] ?? null; if (next && !next.alive) { c.route = this.track(c.on, c.goal); if (!c.route.length && c.on !== c.goal) c.goal = c.on; return; }
      const p = next ?? (c.then ? c.on : this.place2(c)), d = dist(u, p), v = CFG.speed * 0.8 * this.stride(u) * dt; u.mode = 'walk'; if (d > v) { u.x += ((p.x - u.x) / d) * v; u.z += ((p.z - u.z) / d) * v; u.path = [{ x: p.x, z: p.z }]; return; }
      u.x = p.x; u.z = p.z; if (next) { c.on = next; c.route.shift(); return; } u.mode = 'idle'; c.t = 0; c.stage = c.then ? 'down' : 'stand'; return;
    }
    // Standing guard: shoot whoever comes close, or strike those who climb over right here.
    u.still += dt; let t = u.target; if (t && (!t.alive || !this.visibleTo(u.side, t) || dist(u, t) > this.reach(u, t) + this.bulk(t) + 0.5)) t = u.target = null;
    const raid = this.mood(u) === 'fury' && SHOOTS.has(u.role);
    if (!this.halted(u) && (!t || (raid && u.auto && BUILT.has(t.role))) && (this.n + u.id) % 3 === 0) {
      let bd = Infinity;
      for (const f of this.units) {
        if (!f.alive || this.friend(f.side, u.side) || f.role === 'trap' || (BUILT.has(f.role) && (raid || f.role !== 'tower'))) continue;
        const d = dist(u, f);
        if (d < bd && d <= this.reach(u, f) + this.bulk(f) && this.visibleTo(u.side, f)) { bd = d; t = f; }
      }
      if (!t && raid) t = this.raidTarget(u, true);
      u.target = t;
      u.auto = !!t;
    }
    else if (!t && u.role === 'archer' && u.swing <= 0 && !this.halted(u)) {
      t = this.passingTarget(u, true);
      if (t) { u.target = t; u.auto = true; }
    }
    if (!t) { u.mode = 'idle'; return; } u.mode = 'fight'; if (u.swing <= 0) this.begin(u, t);
  }
  protected override reach(u: Unit, t: Unit) {
    const far = SHOOTS.has(u.role), up = this.above(u); if (far) return CFG.reach[u.role] + (up ? S.highReach : u.role === 'archer' && !BUILT.has(t.role) && this.above(t) ? S.upReach : 0) + S.hill.reach * Math.max(0, uphill(u, t));
    // Swords do not reach from the ground to the top of a wall, nor back.
    return !BUILT.has(t.role) && up !== this.above(t) ? 0 : CFG.reach[u.role];
  }
  protected override grow(t: Unit) { super.grow(t); if (isWall(t.role)) t.tough = S.stoneTough; }
  protected override upgrade(side: Side, id: number) {
    const t = this.works(side).find((q) => q.id === id); if (!t || t.built < 1 || t.up > 0) return;
    const cost = extensionCost(t.role);
    if (cost) {
      if (!t.level && !(t.role === 'cottage' && this.packed(side)) && !this.locked(side, 1) && this.pay1(side, cost)) t.up = CFG.tower.upgradeTime;
      return;
    }
    if (t.role === 'tower') { if (t.level === 2 && this.locked(side, S.civic.finalTower)) return; const c = S.towerUp[t.level]; if (c && this.pay1(side, c)) t.up = CFG.tower.upgradeTime; return; } if (!isWall(t.role)) return;
    // The whole connected wall turns to stone, as far as the timber lasts.
    const all = this.works(side).filter((u) => isWall(u.role) || u.role === 'tower'), run = [t]; for (let i = 0; i < run.length; i++) for (const w of all) if (!run.includes(w) && joined(w, run[i])) run.push(w);
    for (const w of run) if (isWall(w.role) && w.level === 0 && w.built >= 1 && w.up <= 0) { if (!this.pay1(side, { stone: S.wallStone })) return; w.up = 4; }
  }
  protected override strengthen(side: Side) {
    const cost = S.civic.upgrades[this.forts[side]];
    if (cost && this.pay1(side,cost)) this.emit(side, { e:'fort', level:++this.forts[side] });
  }
  private locked(side: Side, level = 0) {
    if (this.forts[side] >= level) return false;
    this.emit(side, { e:'denied', why:level === 1 ? 'keep' : 'citadel' });
    return true;
  }
  protected override towerAim(target: Unit): P {
    const p = target.path[0];
    if (!p || target.mode !== 'walk') return super.towerAim(target);
    const lead = CFG.speed * this.stride(target) * CFG.wind.tower * S.towerLead;
    const k = Math.min(1, lead / Math.max(0.01, dist(target, p)));
    return { x: target.x + (p.x - target.x) * k, z: target.z + (p.z - target.z) * k };
  }
  /** Houses mend for nothing. Whatever defends the castle takes timber and stone, little by little. */
  private mend(t: Unit, dt: number) {
    const full = maxHp(t), k = Math.min(1 - t.hp / full, S.mend * dt), st = this.stock[t.side];
    if (guards(t)) {
      if (this.wants(t)) return;
      for (const [g, n] of Object.entries(worth(t)) as [Goods, number][]) st[g] = Math.max(0, (st[g] ?? 0) - n * k * S.mendPrice);
    }
    t.hp = Math.min(full, t.hp + full * k);
  }
  /** What a damaged wall or tower waits for. */
  private wants(t: Unit): Goods | undefined { return (Object.entries(worth(t)) as [Goods, number][]).find(([g, n]) => n && (this.stock[t.side][g] ?? 0) < 1)?.[0]; }
  protected override stand(t: Unit, dt: number) {
    if (t.built < 1) { let n = 0; for (const [u, b] of this.helps) if (b === t && u.alive && u.mode === 'work') n++; if (!n || (t.built === 0 && !this.start(t))) return; const d = Math.min(1 - t.built, (dt * (1 + S.hand * (n - 1))) / (S.sec[t.role as Work] * S.slow)); t.built += d; t.hp += maxHp(t) * 0.85 * d; if (t.built > 0.9999) { t.built = 1; this.emit(t.side, { e: 'built', x: round(t.x), z: round(t.z), level: 0, kind: t.role as Work }); } return; }
    if (t.side !== WILD && t.hp < maxHp(t) && this.time - t.hurt > S.mendAfter) this.mend(t, dt);
    super.stand(t, dt);
  }
  override limit(side: Side) {
    let places: number = S.room;
    for (const u of this.works(side)) if (u.role === 'cottage' && u.built >= 1) places += beds(side, u) + (u.level ? S.extraBeds : 0);
    return Math.min(populationCap(this.out), places);
  }
  /** Own walls stop their owner, gates let him through, and houses stop everyone. */
  protected override refence() {
    super.refence(); const f = this.fence;
    for (const u of this.units) {
      if (!u.alive || !BUILT.has(u.role) || u.built === 0 || u.role === 'trap' || u.role === 'farm' || u.role === 'orchard' || u.role === 'hopyard') continue;
      if (isWall(u.role)) {
        const own = 1 << u.side, bits = own | (u.role === 'wall' ? 16 << u.side : 0);
        // Cover both sides of every grid vertex, including the seam between diagonals.
        const dx = Math.round(Math.sin(u.rot)), dz = Math.round(Math.cos(u.rot));
        for (let k = -G; k <= G; k++) for (const o of [-0.35, 0.35]) {
          f[cell({ x: u.x + dx * k * 0.48 + dz * o, z: u.z + dz * k * 0.48 - dx * o })] |= bits;
        }
        continue;
      }
      const [w, d] = half(this.thing(u)), in2 = u.role === 'tower' ? 0.4 : 0.7; for (let x = u.x - w + in2; x <= u.x + w - in2 + 0.01; x += 0.5) for (let z = u.z - d + in2; z <= u.z + d - in2 + 0.01; z += 0.5) f[cell({ x, z })] |= HARD;
    }
    // Rivals may break through a seam like through its wall, and it falls together with it.
    for (const q of seams(this.units.filter((u) => u.alive && isWall(u.role) && u.built > 0).map((u) => ({ ...this.thing(u), side: u.side, level: u.level })))) {
      const d = dist(q.from, q.to), x = (q.to.x - q.from.x) / d, z = (q.to.z - q.from.z) / d;
      for (let l = 0; l <= d; l += 0.25) for (const o of [-0.6, -0.2, 0.2, 0.6]) f[cell({ x: q.from.x + x * l + z * o, z: q.from.z + z * l - x * o })] |= 17 << q.side;
    }
    this.improvements?.forEach((list,i) => list.forEach((_,j) => {
      const p = villagePlots(i)[j];
      for (let x=-1.5;x<=1.5;x+=0.5) for (let z=-1.5;z<=1.5;z+=0.5) f[cell({x:p.x+x,z:p.z+z})] |= HARD;
    }));
    // Nobody is walled in alive.
    for (const u of this.units) if (u.alive && !BUILT.has(u.role) && !this.above(u) && f[cell(u)] & this.bit(u) & HARD) for (let r = 1, done = false; r < 14 && !done; r++) for (let k = 0; k < 16; k++) { const p = { x: u.x + Math.cos(k * 0.3927) * r, z: u.z + Math.sin(k * 0.3927) * r }; if (!blocked(p) && !(f[cell(p)] & this.bit(u))) { u.x = p.x; u.z = p.z; if (u.path.length && u.goal) this.go(u, u.goal); done = true; break; } }
  }
  protected override bit(u: Unit) { return u.side === WILD ? 15 | HARD : this.bits[u.side]; }
  protected override by(u: Unit, t: Unit): P {
    const thing = this.thing(t), [w, d] = footprint(thing), bit = this.bit(u); let best: P = t, bd = Infinity;
    for (let k = 0; k < 16; k++) {
      const a = k * 0.3927, c = Math.cos(a), s = Math.sin(a), m = Math.max(Math.abs(c), Math.abs(s)), p = onPlot(thing, (c / m) * (w + 1.2), (s / m) * (d + 1.2)); if (blocked(p) || this.fence[cell(p)] & bit) continue;
      const v = dist(u, p) + ((u.id * 7 + k * 5) % 16) * 0.22; if (v < bd) { bd = v; best = p; }
    }
    return best;
  }
  protected override close(u: Unit, t: Unit) { return gap(this.thing(t), u) < 2.6; }
  protected override bulk(t: Unit) { if (!BUILT.has(t.role)) return 0; if (isWall(t.role) || t.role === 'trap') return 1.8; const [w, d] = half(this.thing(t)); return (w + d) / 2 + 0.9; }

  // ---------- fighting ----------
  protected override manner(u: Unit, t: Unit) {
    if (u.role === 'catapult') return 'stone';
    if (u.role === 'spear') return 'thrust'; if (u.role !== 'rider') return super.manner(u, t);
    const run = u.run ?? 0; u.run = 0; return run >= S.charge.run && !BUILT.has(t.role) ? 'charge' : 'blade';
  }
  protected override scale(h: Hit) {
    const kit = h.by?.kit, building = BUILT.has(h.to.role);
    const attack = kit==='gears' && building ? S.arsenal.siege :
      kit==='bows' && h.kind==='arrow' && !building ? S.arsenal.arrow : 1;
    const defense = h.to.kit==='armor' ? S.arsenal.protection :
      h.to.kit==='shields' && h.kind==='arrow' ? S.arsenal.block : 1;
    if (h.kind === 'stone' || h.kind === 'fire') return building ? attack*(h.to.built < 1 ? S.frail : 1) : 0;
    const protectedByPost = isFighter(h.to.role) && this.owners.some((owner,i) =>
      owner === h.to.side && this.completed(i,'post') && dist(h.to, HAMLETS[i]) < CFG.captureRadius);
    const arms = h.by?.tempered && !BUILT.has(h.to.role) ? S.tempered : 1;
    const signature=h.by && this.specialty(h.by.side)?.soldier===h.by.role && !building ? L.specialty : 1;
    return signature * attack * defense * arms * (this.warded(h.to) ? S.ward.take : 1) * (protectedByPost ? S.village.shelter : 1) * this.felt(h) * ((h.by && S.versus[h.by.role]?.[h.to.role]) ?? 1) * (h.kind === 'charge' && h.to.role !== 'spear' ? S.charge.dmg : 1);
  }
  private felt(h: Hit) {
    const by = h.by?.role, t = h.to.role; if (t === 'ram') return h.kind === 'arrow' ? S.arrowOnRam : 1; const high = this.above(h.to) && !(h.by && this.above(h.by)) && (h.kind === 'arrow' || h.kind === 'magic' || h.kind === 'bomb') ? S.highShield : 1; if (!BUILT.has(t)) return by === 'ram' ? 0 : high * (h.by ? 1 + S.hill.deal * uphill(h.from, h.to) : 1); if (by === 'archer') return 0.12;
    const k = isWall(t) ? S.onWall : t === 'tower' ? S.onTower : S.onHouse; return (h.to.built < 1 ? S.frail : 1) * (by === 'ram' ? k.ram : h.kind === 'bomb' ? k.bomb : k.other);
  }
  /** Several archers in the keep, each with a target of his own while there are enough. */
  protected override walls() {
    if (this.n % CFG.tick) return;
    this.owners.forEach((side,i) => {
      if (side === null || this.out[side] || !this.completed(i,'watch')) return;
      const origin = villagePlots(i)[this.improvements[i].findIndex(q=>q.kind==='watch')];
      let target: Unit | undefined, nearest: number = S.village.reach;
      for (const u of this.units) {
        if (!u.alive || !isFighter(u.role) || this.friend(u.side,side)) continue;
        const d = dist(u,origin);
        if (d < nearest && this.visibleTo(side,u)) { nearest = d; target = u; }
      }
      if (target) this.hits.push({ by:null, side, from:origin, to:target, kind:'arrow', dmg:S.village.arrow });
    });
    for (const s of this.sides) {
      if (this.out[s]) continue; const at = this.units.filter((f) => f.alive && !this.friend(f.side, s) && !BUILT.has(f.role) && dist(CASTLES[s], f) < S.range && this.visibleTo(s, f)).sort((a, b) => dist(CASTLES[s], a) - dist(CASTLES[s], b)); if (!at.length) continue;
      for (let i = 0; i < S.archers; i++) this.hits.push({ by: null, side: s, from: fromCastle(s, { x: i * 1.6 - 3.2, z: -3 }), to: at[i % at.length], dmg: S.arrow, kind: 'arrow' });
    }
  }
  protected override walk(u: Unit, left: number) {
    if(this.map==='eagles' && u.path.length && (u.role==='ram'||u.role==='catapult'||u.role==='templar'||u.role==='knight')){
      const p=u.path[0],d=dist(u,p),k=Math.min(1,2/(d||1));
      const rise=mound({x:u.x+(p.x-u.x)*k,z:u.z+(p.z-u.z)*k})-mound(u);
      if(rise>0)left*=1-S.hill.heavyClimb*Math.min(1,rise);
    }
    if (this.columns.length && u.goal) for (const c of this.columns) if (c.has(u)) { left *= c.pace(u); break; } left *= this.stride(u) * (this.tempo.get(u) ?? 1); const moved = super.walk(u, left); if (u.role === 'rider') u.run = moved > 0 ? (u.run ?? 0) + moved : 0; return moved; }
  protected override toppled(t: Unit, by: Unit | null) {
    this.refence();
    if (by && t.side !== WILD && isWall(t.role) && t.built >= 1 && !this.friend(t.side,by.side)) {
      const guards = this.units.filter(q => q.alive && q.side === t.side && isFighter(q.role) && q.mode === 'idle' &&
        !q.guard && !q.stance && !q.target && !this.duties.has(q) && !this.routes.has(q) &&
        !this.climbs.has(q) && !this.halted(q) && dist(q,t)<S.defence.breach);
      guards.sort((a,b) => dist(a,t)-dist(b,t));
      const home = HOMES[t.side], d = Math.max(1,dist(home,t));
      for (const q of guards.slice(0,4)) {
        const k = SHOOTS.has(q.role) ? 8 : 3;
        this.go(q,{x:t.x+(home.x-t.x)*k/d,z:t.z+(home.z-t.z)*k/d});
      }
    }
    const i = this.stands.indexOf(t); if (i < 0) return;
    if (t.role === 'house') { const p = this.posts[i]; if (p.unit?.alive) this.leave(p.unit); p.back = Infinity; return; }
    this.dens.forEach((d) => { if (dist(d.at, t) < 1) d.back = Infinity; }); if (by && by.side !== WILD) for (const g of ['food', 'wood'] as const) this.pay(by.side, g, S.lairGift, { x: t.x + (g === 'wood' ? 2 : 0), z: t.z }, true);
  }

  // ---------- the dachshunds ----------
  /** Who lives in each playground, who is out right now, and when somebody last raised a hand against each ruler. */
  private litters = new Map<Unit, Pup[]>(); private hounds = new Map<Unit, Hound>(); private assault = this.sides.map(() => -99); private abroad = this.sides.map(() => false);
  private pack(side: Side) { return [...this.hounds.keys()].filter((u) => u.alive && u.hp > 0 && u.side === side); }
  private peace(side: Side) { return this.time - this.assault[side] > D.calm; }
  /** Tells the owner, and rivals who see the ruler. */
  private bark(side: Side, now: 'out' | 'down' | 'home') { const k = this.king(side); for (const s of this.sides) if (s === side || (now !== 'home' && k?.alive && this.visibleTo(s, k))) this.emit(s, { e: 'pack', side, now }); }
  /** Somebody strikes at the ruler: everyone who is fit runs out. */
  private rouse(side: Side) {
    this.assault[side] = this.time; if (this.out[side]) return; let n = 0;
    for (const [b, all] of this.litters) if (b.alive && b.side === side) for (const pup of all) { if (pup.out || pup.rest > 0) continue; const u = this.add(side, 'dog', b); u.tough = this.sides.length > 2 ? S.kingToughCrowd / S.kingTough : 1; u.hp = maxHp(u); Object.assign(u, this.nook(u, onPlot(this.thing(b), (n % 4 - 1.5) * 1.3, 5.2), 0)); pup.out = u; this.hounds.set(u, { pup, home: b, far: 0, dig: 0 }); n++; }
    if (n) { this.abroad[side] = true; this.bark(side, 'out'); }
  }
  protected override begin(u: Unit, t: Unit, passing = false) {
    if (t.role === 'king') this.rouse(t.side);
    super.begin(u, t, passing);
  }
  /**
   * The closest dog takes the blow for its ruler. While they are still on their way he is hurt but does not fall, and what would have felled him costs a dog.
   * So every blow wears down either him or them, wherever they are, and nobody is ever safe for good.
   */
  protected override parry(t: Unit, n: number): [Unit, number][] {
    if (t.role !== 'king') return [[t, n]]; this.rouse(t.side); const all = this.pack(t.side).sort((a, b) => dist(a, t) - dist(b, t)); if (!all.length) return [[t, n]];
    const q = all.find((u) => !this.hounds.get(u)!.dig); if (q && dist(q, t) <= D.near) return [[q, n]]; const left = Math.max(0, t.hp - 1), hurt: [Unit, number] = [t, Math.min(n, left)], rest: [Unit, number] = [all[0], n - left]; return n <= left ? [hurt] : left > 0 ? [hurt, rest] : [rest];
  }
  /** Free ground around a place, at least `r` metres away from it. */
  private nook(u: Unit, p: P, r: number): P {
    const bit = this.bit(u), ok = (q: P) => !blocked(q) && !(this.fence[cell(q)] & bit), all: P[] = []; for (let d = r; d < 14; d += 0.8) for (let k = 0; k < (d ? 12 : 1); k++) { const a = k * 0.5236 + u.id * 1.7, q = { x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d }; if (!ok(q)) continue; if (clear(q, p, this.fence, bit)) return q; if (all.length < 1) all.push(q); }
    return all[0] ?? nearestFree(p);
  }
  private hound(u: Unit, dt: number) {
    const q = this.hounds.get(u), king = this.king(u.side); if (!q || !king?.alive) return this.leave(u); const bit = this.bit(u), home = this.peace(u.side), door = onPlot(this.thing(q.home), 0, 5.2);
    if (u.push.x || u.push.z) { const p = { x: u.x + u.push.x * 0.5, z: u.z + u.push.z * 0.5 }; if (!this.shut(u, p)) { u.x = p.x; u.z = p.z; } u.push = { x: 0, z: 0 }; } u.swing = Math.max(0, u.swing - dt); u.still = 0;
    // Under the ground: in here, out there.
    if (q.dig > 0) {
      const was = q.dig; q.dig = Math.max(0, was - dt); u.mode = 'work'; u.path = []; u.target = null; if (was <= D.dig || q.dig > D.dig) { if (!q.dig) { u.mode = 'idle'; q.far = 0; } return; }
      if (home) return this.kennel(u, q); Object.assign(u, this.nook(u, king, 2.2)); return;
    }
    if (home) { if (u.target) { u.target = null; u.path = []; u.repath = 0; q.far = 0; } if (!q.home.alive || (q.far += dt) > D.run * 3) { q.dig = D.dig * 2; return; } if (dist(u, door) < 1.6) return this.kennel(u, q); return this.trot(u, q, door, dt); }
    // The one closest to the ruler stays with him; the others go for whoever attacks.
    const away = dist(u, king), first = !this.pack(u.side).some((o) => o !== u && !this.hounds.get(o)!.dig && (dist(o, king) < away || (dist(o, king) === away && o.id < u.id))), range = first ? 4.5 : D.bite, fair = (f: Unit) => f.alive && !BUILT.has(f.role) && f.role !== 'ram' && f.role !== 'catapult' && !this.above(f) && !this.friend(f.side, u.side) && dist(f, king) < range && (f.side !== WILD || f.target === king) && this.visibleTo(u.side, f) && clear(u, f, this.fence, bit);
    let t = u.target; if (t && !fair(t)) t = u.target = null;
    if (!t && (this.n + u.id) % 3 === 0) { let bd = Infinity; for (const f of this.units) { if (Math.abs(f.x - king.x) > range || !fair(f)) continue; const d = dist(u, f) + (f.target === king ? 0 : 7) + [...this.hounds.keys()].filter((o) => o !== u && o.target === f).length * 2; if (d < bd) { bd = d; t = f; } } u.target = t; }
    if (t) { q.far = 0; if (dist(u, t) <= this.reach(u, t)) { u.path = []; u.mode = 'fight'; if (u.swing <= 0) this.begin(u, t); return; } u.path = [{ x: t.x, z: t.z }]; u.mode = 'walk'; this.walk(u, CFG.speed * D.speed * dt); return; }
    if (away > D.near) { if ((q.far += dt) > D.run) { q.dig = D.dig * 2; return; } } else q.far = 0;
    const a = u.id * 1.5708, post = { x: king.x + Math.cos(a) * 2.2, z: king.z + Math.sin(a) * 2.2 }; this.trot(u, q, away > 4 ? king : this.shut(u, post) ? u : post, dt);
  }
  /** Runs somewhere, and digs when there is no way. */
  private trot(u: Unit, q: Hound, p: P, dt: number) {
    if (dist(u, p) < 0.9) { u.path = []; u.mode = 'idle'; return; } const bit = this.bit(u); u.repath -= dt;
    if (clear(u, p, this.fence, bit)) u.path = [{ x: p.x, z: p.z }]; else if (u.repath <= 0 && this.spare-- > 0) { this.go(u, p); u.repath = 0.8; if (!u.path.length && dist(u, p) > D.near) { q.dig = D.dig * 2; return; } }
    if (u.path.length) u.mode = 'walk'; this.walk(u, CFG.speed * D.speed * dt); if (u.target) { u.target = u.after = null; u.path = []; q.dig = D.dig * 2; } else if (!u.path.length) u.mode = 'idle';
  }
  /** Back in the playground, to bed if it was hurt. */
  private kennel(u: Unit, q: Hound) { q.pup.out = null; q.pup.rest = (1 - share(u)) * D.heal; this.leave(u); }
  private litter() {
    for (const b of this.units) if (b.alive && b.role === 'playground' && b.built >= 1 && !this.litters.has(b)) this.litters.set(b, Array.from({ length: D.dogs }, () => ({ out: null, rest: D.fresh })));
    for (const [b, all] of this.litters) {
      if (!b.alive) { this.litters.delete(b); continue; }
      for (const p of all) if (p.out && !p.out.alive) { p.out = null; p.rest = D.heal; }
      if (!this.peace(b.side) || !all.some(p => p.rest > 0)) continue;
      // Preserve wounds when a section is completed or lost, even during a raid.
      let seconds = D.heal;
      for (const u of this.units) if (u.alive && u.side === b.side && u.built === 1 && isYardSection(u.role) && besideYard(b, u))
        seconds -= D.secondsPerSection;
      const recovered = (5 / CFG.tick) * D.heal / seconds;
      for (const p of all) if (p.rest > 0) p.rest = Math.max(0, p.rest - recovered);
    }
    for (const s of this.sides) if (this.abroad[s] && !this.pack(s).length) { this.abroad[s] = false; if (!this.out[s]) this.bark(s, this.peace(s) ? 'home' : 'down'); }
    for (const u of this.hounds.keys()) if (!u.alive) this.hounds.delete(u);
  }

  protected override weatherDuration() {
    const [min, max] = this.weather === 'sun' ? S.clearSeconds : S.badWeatherSeconds;
    return min + this.rnd() * (max - min);
  }

  readonly policyLevels = S.civic.tax.length;
  private councils: Council[] = this.sides.map(() => ({
    tax:2, ration:2, mood:S.civic.base, target:S.civic.base, varied:false, served:false
  }));
  private servedUntil = this.sides.map(() => 0);

  private tradeLot(side: Side, o: Extract<Order,{t:'trade'}>) {
    this.deal(side, o.good, o.buy, o.small);
  }
  private deal(side: Side, good: Commodity, buy: boolean, small = false) {
    const [lot,price,sale] = S.civic.prices[good];
    const part = buy && small ? smallPurchase(good) : null;
    if (!this.pay1(side,buy ? { gold:part?.gold ?? price } : { [good]:lot })) return false;
    const kind = buy ? good : 'gold';
    const stock = this.stock[side], amount = buy ? part?.amount ?? lot : sale * this.craze(good);
    stock[kind] = (stock[kind] ?? 0) + amount;
    this.flow[side][kind] += amount;
    return true;
  }
  /** What everybody told his market to buy and to sell. */
  private deals: Standing[] = this.sides.map(() => ({}));
  /** A market trades one lot at a time by itself: first what is needed most, then what there is most to spare of. The owner may trade by hand meanwhile. */
  private broker(side: Side) {
    const list = Object.entries(this.deals[side]) as [Commodity, NonNullable<Standing[Commodity]>][]; if (!list.length) return;
    if (!this.works(side).some((t) => t.role === 'market' && t.built === 1)) return;
    const st = this.stock[side], prices = S.civic.prices, have = (k: Commodity) => st[k] ?? 0;
    const need = list.filter(([k, q]) => have(k) < q.buy && (st.gold ?? 0) >= prices[k][1]).sort((a, b) => have(a[0]) / a[1].buy - have(b[0]) / b[1].buy)[0];
    if (need) { this.deal(side, need[0], true); return; }
    const spare = list.filter(([k, q]) => q.sell !== null && have(k) - prices[k][0] >= q.sell).sort((a, b) => (have(b[0]) - b[1].sell!) / prices[b[0]][0] - (have(a[0]) - a[1].sell!) / prices[a[0]][0])[0];
    if (spare) this.deal(side, spare[0], false);
  }

  private household(s: Side, n: number, dt: number) {
    const c = this.councils[s], cfg = S.civic, st = this.stock[s], flow = this.flow[s];
    const meal = n * dt * cfg.rations[c.ration] / S.eat;
    const apples = Math.min(st.apples ?? 0,Math.max(meal * cfg.fruitShare,meal - st.food));
    const grain = Math.min(st.food,meal - apples);
    st.food -= grain; flow.food -= grain;
    st.apples = (st.apples ?? 0) - apples; flow.apples -= apples;
    const fed = st.food + st.apples > 1;
    const gold = fed ? n * cfg.tax[c.tax] * dt / 60 : 0;
    st.gold = (st.gold ?? 0) + gold; flow.gold += gold; this.made[s].gold += gold; this.earned[s] += gold;
    // Tax, consumption and mood use the same interval, including short-lived policies.
    c.varied = apples > 0 && grain > 0;
    c.served = this.servedUntil[s] > this.time;
    c.target = fed ? Math.max(0, Math.min(100, cfg.base + cfg.taxMood[c.tax] + cfg.foodMood[c.ration]
      + (c.varied ? cfg.variety : 0) + (c.served ? cfg.tavern : 0))) : 0;
    c.mood += Math.sign(c.target - c.mood) * Math.min(cfg.adjust * dt, Math.abs(c.target - c.mood));
    return fed;
  }
  // ---------- goods ----------
  /** What came in and went out lately, fading with time. */
  private flow = this.sides.map(() => ({ food: 0, wood: 0, stone: 0, flour: 0, bread: 0, iron: 0, arms: 0, apples: 0, hops: 0, ale: 0, gold: 0, bows: 0, shields: 0, armor: 0, gears: 0 }) as Record<Goods, number>);
  protected override pay(side: Side, kind: Goods, n: number, p: P, loot: boolean) { super.pay(side, kind, n, p, loot); if (!loot) this.flow[side][kind] += n; }
  protected override economy(dt: number) {
    const work = dt / S.slow;
    for (let i=0; i<this.improvements.length; i++) {
      const current = this.improvements[i].at(-1);
      if (current?.left && this.owners[i] !== null && !this.captures[i]) current.left = Math.max(0, current.left - dt);
    }
    const fade = Math.exp(-dt / S.flowOver); for (const f of this.flow) for (const k in f) f[k as Goods] *= fade;
    if (this.n % Math.round(S.regrow * S.slow * CFG.tick) === 0) this.felled = this.felled.map((f) => Math.max(0, f - 1));
    if (this.agreements.length || this.offers.some(o=>o.terms)) this.pruneTerms();
    if (this.offers.length) this.offers = this.offers.filter((q) => q.until > this.time && !this.out[q.from] && !this.out[q.to]);
    for (const s of this.sides) {
      if (this.out[s] || this.marching(s)) continue; const g = (CFG.handicap[this.levels[s]].gain * work) / CFG.castleEvery, st = this.stock[s], n = this.people(s); st.food += g; st.wood += g; this.earned[s] += 2 * g; this.made[s].food += g; this.made[s].wood += g; this.flow[s].food += g; this.flow[s].wood += g;
      if (this.n % Math.round(S.civic.pace * CFG.tick) === 0) this.broker(s);
      const rate = arrivalRate(this.councils[s]);
      if (this.household(s,n,work)) { this.hungry[s] = 0; if (n < this.limit(s) && this.idle(s).length < S.waiting && (this.came[s] += rate * work * CFG.handicap[this.levels[s]].gain) >= S.arrive) { this.came[s] = 0; const u = this.add(s, 'peasant', fromCastle(s, { x: 0, z: 3 })); u.folk = TOWN; } }
      else if ((this.hungry[s] += dt) >= S.starve) { this.hungry[s] = 0; const u = this.idle(s)[0] ?? this.town(s)[0]; if (u) this.leave(u); }
      const q = this.queue[s];
      if (!q.length) continue;
      const b = this.barracks(s), slots = Math.min(q.length, b?.level ? 2 : 1);
      // Advance the original trainees once, even when both finish on the same tick.
      // A prepared recruit in lane two may finish before the first.
      for (let i=0, index=0; i<slots; i++) {
        if ((q[index].left -= work) > 0) { index++; continue; }
        const [{role,kit}] = q.splice(index,1);
        const at = b ? onPlot(this.thing(b), slots > 1 ? i * 3 - 1.5 : 0, 9.2) : fromCastle(s, { x: 0, z: 3 });
        const u = this.add(s, role, at);
        if(kit) u.kit=kit;
        if ((role === 'knight' || role === 'rider' || role === 'templar') &&
            this.works(s).some(t => t.role === 'smithy' && t.level && !t.paused)) u.tempered = true;
        this.evade(u);
        const rally = b && this.rallies.get(s);
        if (rally) this.marchTo(s, [u.id], rally);
        else {
          const x = (this.rnd() - 0.5) * 12, z = b ? this.rnd() * 1.6 : 3 + this.rnd() * 5;
          this.go(u, b ? onPlot({ ...this.thing(b), ...at }, x, z) : { x: at.x + x, z: at.z + z });
        }
        this.emit(s, { e: 'spawn', role });
      }
    }
    if (this.n % 5 === 0) { this.villages(); if (this.n % CFG.tick === 0) this.fates(); this.litter(); for (const u of this.climbs.keys()) if (!u.alive) this.climbs.delete(u); } if (this.n % 10 === 0) this.hire(); for (const [u, j] of this.jobs) this.toil(u, j, dt);
  }
  private town(side: Side) { return this.units.filter((u) => u.alive && u.side === side && u.folk === TOWN); }
  private idle(side: Side) { return this.town(side).filter((u) => !this.jobs.has(u) && !u.target); }
  /** Everyone who eats at the castle. Villagers live on their own. */
  people(side: Side) { return this.alive(side).length + this.town(side).length + this.queue[side].length; }
  /** Free people take empty places, the closest one first; the rest gather around the fire. */
  /** Whoever has no place yet lends a hand at a building site or mends what was damaged; the others sit by the fire or stroll about. */
  private helps = new Map<Unit, Unit>(); private whims = new Map<Unit, { at: P; until: number }>();
  /** Sites first, in the order they were asked for, one builder each before anybody gets a second one. Takes those people out of `free`. */
  private build(s: Side, free: Unit[], protectedWorker?: Unit) {
    const all = this.works(s).filter((b) => b.built < 1), foes = all.length ? this.menace(s) : []; for (const b of this.scared) if (!b.alive || b.side === s) this.scared.delete(b); for (const [b, t] of this.lost) if (!b.alive || t < this.time) this.lost.delete(b);
    for (const b of all) if (this.lost.has(b) || foes.some((f) => dist(f, b) < S.foeGap)) this.scared.add(b);
    for (const [u, b] of this.helps) if (u.side === s && (!u.alive || u.folk !== TOWN || !b.alive || this.jobs.has(u) || u.target || !this.needs(b))) { this.helps.delete(u); if (u.alive && u.mode === 'work') u.mode = 'idle'; }
    const sites = all.filter((b) => this.needs(b)), n = new Map<Unit, number>(); for (const b of this.helps.values()) n.set(b, (n.get(b) ?? 0) + 1); const left = free.filter((u) => !this.helps.has(u) || this.helps.get(u)!.built >= 1);
    const give = (u: Unit, b: Unit) => { this.helps.set(u, b); this.whims.delete(u); n.set(b, (n.get(b) ?? 0) + 1); u.repath = 0; if (u.mode === 'work') u.mode = 'idle'; this.go(u, this.spot4(b, u, n.get(b)!)); };
    for (let k = 0; k < S.hands; k++) for (const b of sites) { if (!left.length) break; if ((n.get(b) ?? 0) > k || (k && isWall(b.role))) continue; let i = 0; for (let q = 1; q < left.length; q++) if (dist(left[q], b) < dist(left[i], b)) i = q; give(left.splice(i, 1)[0], b); }
    // Nobody is free: a few leave their work, those with empty hands first.
    let busy = 0; for (const [u, b] of this.helps) if (u.side === s && b.built < 1) busy++;
    for (const b of sites) { if (busy >= S.draft) break; if (n.get(b)) continue; const u = this.town(s).filter((q) => q !== protectedWorker && this.jobs.has(q) && !q.target && !this.committed(q, this.jobs.get(q)!)).sort((p, q) => dist(p, b) + (p.load ? 40 : 0) - dist(q, b) - (q.load ? 40 : 0))[0]; if (!u) break; this.jobs.delete(u); u.load = null; give(u, b); busy++; }
    for (let i = free.length - 1; i >= 0; i--) if ((this.helps.get(free[i])?.built ?? 1) < 1) free.splice(i, 1);
  }
  /** Where to stand while building. At a wall that is the side of the castle, so that nobody shuts himself out. */
  private spot4(b: Unit, u: Unit, k: number): P {
    if (!isWall(b.role)) return this.side4(b, u.id + k); const c = CASTLES[b.side], x = Math.sin(b.rot + Math.PI / 2), z = Math.cos(b.rot + Math.PI / 2), o = (c.x - b.x) * x + (c.z - b.z) * z > 0 ? 1.7 : -1.7; return { x: b.x + x * o, z: b.z + z * o };
  }
  private lend(s: Side, free: Unit[]) {
    const left = free.filter((u) => !this.helps.has(u)), n = new Map<Unit, number>(); for (const b of this.helps.values()) n.set(b, (n.get(b) ?? 0) + 1);
    for (const b of this.works(s)) if (b.built >= 1) for (let k = n.get(b) ?? 0; k < S.hands && left.length && this.needs(b); k++) { left.sort((p, q) => dist(p, b) - dist(q, b)); if (dist(left[0], b) > 75) break; const u = left.shift()!; this.helps.set(u, b); this.whims.delete(u); this.go(u, this.side4(b, u.id + k)); }
    for (const [u, b] of this.helps) if (u.side === s && !u.path.length) {
      if (gap(this.thing(b), u) < 3.4) { u.mode = 'work'; u.still = 0; continue; } if ((u.repath -= 1) > 0) continue;
      this.go(u, this.spot4(b, u, 0)); u.repath = 3; if (!u.path.length || dist(u.path[u.path.length - 1], b) > 12) { u.path = []; this.helps.delete(u); if (b.built < 1) this.lost.set(b, this.time + 8); }
    }
    // A ring around the fire that grows with the number of people, so that nobody stands inside somebody else.
    left.sort((p, q) => p.id - q.id).forEach((u, i) => {
      if (u.mode !== 'idle') return; const h = HOMES[s]; let w = this.whims.get(u);
      if (!w || w.until < this.time) {
        const a = i * 2.4 + 0.6, r = 2.5 + Math.sqrt(i) * 1.05, fire = { x: h.x + Math.cos(a) * r, z: h.z + 3 + Math.sin(a) * r * 0.9 }, near = this.works(s).filter((b) => b.built >= 1 && !isWall(b.role) && b.role !== 'trap' && b.role !== 'farm' && dist(b, h) < 42), b = near.length && this.rnd() < 0.3 ? near[Math.floor(this.rnd() * near.length)] : null;
        w = { at: b ? onPlot(this.thing(b), (this.rnd() - 0.5) * 4, footprint(this.thing(b))[1] + 1.4 + this.rnd() * 1.5) : fire, until: this.time + (b ? 9 : 16) + this.rnd() * 18 }; this.whims.set(u, w);
      }
      if (dist(u, w.at) > 1.1 && !u.path.length) { this.go(u, w.at); if (!u.path.length) w.until = 0; }
    });
    for (const u of this.whims.keys()) if (!u.alive || this.jobs.has(u)) this.whims.delete(u);
  }
  private needs(b: Unit) { return b.alive && (b.built < 1 ? !this.scared.has(b) : !isWall(b.role) && b.role !== 'trap' && (b.hp < maxHp(b) * 0.97 && this.time - b.hurt > S.mendAfter)); }
  /** Sites with rival soldiers close by, or that nobody finds a way to: they wait. */
  private scared = new Set<Unit>(); private lost = new Map<Unit, number>();
  /** A place right beside a building, another one for every helper. */
  private side4(b: Unit, k: number): P { const t = this.thing(b), [w, d] = footprint(t), i = k % 4, o = 1.1; return i < 2 ? onPlot(t, (i ? 1 : -1) * w * 0.4, d + o) : onPlot(t, (i === 2 ? 1 : -1) * (w + o), d * 0.3); }
  private assign(u: Unit, b: Unit) {
    const j: Job = { at: b, stage: 'fetch', aim: b, t: 0, wood: -1, row: 0 };
    this.jobs.set(u,j);
    this.helps.delete(u);
    this.whims.delete(u);
    u.load = null;
    this.fetch(u,j);
  }

  /** Reserve a small working food chain, even if the lumber camps were built
   * first. A lone worker can harvest, mill and bake in turn. Never take two
   * workers for a single available batch. */
  private priorities(s: Side, shops: Unit[]) {
    const st = this.stock[s], food = st.food, list: Unit[] = [];
    const first = (role: Shop) => {
      const shop = shops.find(b => b.role === role);
      if (shop) list.push(shop);
    };
    if (food <= S.spare) first('farm');
    if ((st.bread ?? 0) < S.stock.bread) {
      if ((st.flour ?? 0) >= S.jobs.bakery.take) first('bakery');
      if (food >= S.spare + S.jobs.mill.take) first('mill');
    }
    const lowGrain = food < S.spare + S.jobs.mill.take * S.reserveBatches;
    if (food > S.spare && lowGrain) first('farm');
    // One farmhand is not enough for a large kingdom living off its reserves.
    if (food <= S.spare && (this.flow[s].food ?? 0) <= 0) {
      const fields = shops.filter(b => b.role === 'farm');
      const hands = Math.ceil(this.people(s) * S.foodHorizon / (S.eat * S.jobs.farm.load));
      const slots = fields.flatMap(b => Array<Unit>(S.jobs.farm.crew).fill(b));
      list.push(...slots.slice(1,hands));
    }
    const surplus = st.wood >= S.timberSurplus && food > S.spare && lowGrain && (st.bread ?? 0) < S.stock.bread;
    if (st.wood < S.stock.wood || surplus) first('hut');
    // Keep one woodcutter. A second pair of hands in the fields is more
    // useful than another pile of logs while the bakery is short of food.
    if (surplus && S.jobs.farm.crew > 1) first('farm');
    // Staff one orchard and the next step of the drinks chain before duplicate shops.
    if ((st.apples ?? 0) < S.jobs.orchard.load * S.reserveBatches) first('orchard');
    if (shops.some(b => b.role === 'inn')) {
      if ((st.ale ?? 0) >= S.jobs.inn.take) first('inn');
      if ((st.hops ?? 0) >= S.jobs.brewery.take && st.wood >= S.jobs.brewery.also!.wood!) first('brewery');
      if ((st.hops ?? 0) < S.jobs.brewery.take * S.reserveBatches) first('hopyard');
    }
    // Fill an empty rack before staffing duplicate production slots. Never
    // displace food or the last lumberjack. Paid deliveries remain committed.
    if (food > S.spare && shops.some(b=>isArsenal(b.role))) {
      if (!list.some(b=>b.role==='hut')) first('hut');
      for (const kind of ARSENAL) if (!st[S.jobs[kind].makes]) first(kind);
    }
    return list;
  }

  private hire() {
    for (const s of this.sides) {
      if (this.out[s]) continue;
      const shops = this.works(s).filter(b => isShop(b.role) && !b.paused && b.built >= 1 &&
        !(isArsenal(b.role) && arsenalBlock(b.role,this.stock[s],this.armed(s))));
      const workers = this.town(s), free = workers.filter(u => !this.jobs.has(u) && !u.target);
      const priority = this.priorities(s,shops), reserved = new Set<Unit>();
      const fill = (b: Unit) => {
        const staffed = workers.find(u => !reserved.has(u) && this.jobs.get(u)?.at === b);
        if (staffed) { reserved.add(staffed); return staffed; }
        const available = free.length ? free : workers.filter(u => {
          const j = this.jobs.get(u);
          return j && !reserved.has(u) && !u.target && !this.committed(u,j);
        });
        const u = available.sort((p,q) => dist(p,b)-dist(q,b))[0];
        if (!u) return;
        if (free.length) free.shift();
        this.assign(u,b);
        reserved.add(u);
        return u;
      };
      // Even a long wall project must leave a farmer during a grain shortage.
      const farmer = this.stock[s].food <= S.spare && priority[0]?.role === 'farm' ? fill(priority.shift()!) : undefined;
      this.build(s,free,farmer);
      for (const b of priority) fill(b);
      const busy = new Map<Unit, number>();
      for (const j of this.jobs.values()) busy.set(j.at, (busy.get(j.at) ?? 0) + 1);
      for (const b of shops) for (let n = busy.get(b) ?? 0; n < crewSize(b.role as Shop, b.level) && free.length; n++) {
        free.sort((p,q) => dist(p,b)-dist(q,b));
        this.assign(free.shift()!,b);
      }
      this.lend(s, free);
    }
  }
  /** Picks the next place to work at. */
  private fetch(u: Unit, j: Job) {
    j.t = 0; j.row = 0; u.repath = 0; if (S.jobs[j.at.role as Shop].from) { j.stage = 'get'; this.carry(u); j.aim = u.path[u.path.length - 1] ?? u; return; }
    j.stage = 'fetch'; const b = j.at, a = this.rnd() * 6.283, r = Math.sqrt(this.rnd());
    if (b.role === 'hut') { const n = FORESTS.map((_, i) => i).filter((i) => this.felled[i] < CFG.trees).sort((p, q) => dist(FORESTS[p], b) - dist(FORESTS[q], b))[0]; j.wood = n ?? -1; if (n !== undefined) j.dry = false; // Woodcutters begin at the edge that faces their hut.
      if (n === undefined) j.aim = this.by(u, b); else { const F = FORESTS[n], to = Math.atan2(b.z - F.z, b.x - F.x) + (a / 6.283 - 0.5) * 1.9, R = F.r * (0.6 + r * 0.32); j.aim = { x: F.x + Math.cos(to) * R, z: F.z + Math.sin(to) * R }; } }
    else if (b.role === 'orchard' || b.role === 'hopyard') {
      j.aim = onPlot(this.thing(b), (Math.floor(r * 3) - 1) * 3.6, a < Math.PI ? -1.6 : 2.4);
    }
    else j.aim = b.role === 'farm' ? onPlot(this.thing(b), (this.rnd() - 0.5) * 8, (this.rnd() - 0.2) * 5.6) : this.by(u, b);
    this.go(u, j.aim);
  }
  /** Never discard a paid batch, felled tree or delivery when changing jobs. */
  private committed(u: Unit, j: Job) {
    return j.stage === 'saw' || (j.stage === 'home' && !!u.load) ||
      (j.stage === 'fetch' && !!S.jobs[j.at.role as Shop].from);
  }
  // Keep the paid batch, its destination and the time already worked.
  private shelterWorkers(prey: Unit[][]) {
    if (!this.jobs.size) return;
    const threats = prey.map(list => list.filter(q => isFighter(q.role)));
    // A passing scout cannot shut down the economy. Fear a raid or a direct attack.
    for (const [u,j] of this.jobs) {
      if (!u.alive || (j.hiding ?? 0)>this.time) continue;
      const danger = threats[u.side].find(q => Math.abs(q.x-u.x)<S.defence.refuge &&
        dist(q,u)<S.defence.refuge && this.visibleTo(u.side,q));
      if (!danger || (danger.target !== u && !threats[u.side].some(q => q !== danger &&
        Math.abs(q.x-u.x)<S.defence.refuge && dist(q,u)<S.defence.refuge && this.visibleTo(u.side,q)))) continue;
      const d = dist(u,danger) || 1;
      const away = {x:u.x+(u.x-danger.x)*8/d,z:u.z+(u.z-danger.z)*8/d};
      const home = HOMES[u.side];
      const safe = dist(u,home)>10 && dist(danger,home)>dist(u,home) ? home : nearestFree(away);
      this.go(u,safe);
      if (u.path.length) {
        u.target = null;
        u.auto = false;
        u.post = null;
        j.hiding = this.time+S.defence.panic;
      }
    }
  }

  private records = new Map<Unit,Shift[]>();
  private sample(b: Unit) {
    let list = this.records.get(b);
    if (!list) this.records.set(b,list=[]);
    const second = Math.floor(this.time);
    if (list.at(-1)?.second !== second) {
      while (list.length && list[0].second < second-60) list.shift();
      list.push({second,work:0,travel:0,output:0});
    }
    return list.at(-1)!;
  }

  // Time shares use the available worker slots, including unstaffed ones.
  private report(side: Side) {
    const reports = new Map<number,NonNullable<import('./types.ts').TowerView['shift']>>();
    const now = Math.floor(this.time);
    for (const [b,list] of this.records) {
      if (b.side !== side || !b.alive) continue;
      const seconds = Math.min(60,now-list[0].second);
      if (!seconds) continue;
      let work=0, travel=0, output=0;
      for (const q of list) if (q.second >= now-60 && q.second < now) {
        work+=q.work; travel+=q.travel; output+=q.output;
      }
      const slots = crewSize(b.role as Shop,b.level)*seconds*CFG.tick;
      reports.set(b.id,{seconds,work:Math.round(100*work/slots),travel:Math.min(100-Math.round(100*work/slots),Math.round(100*travel/slots)),output:Math.round(output)});
    }
    return reports;
  }

  private toil(u: Unit, j: Job, dt: number) {
    if (!u.alive || !j.at.alive) { this.jobs.delete(u); if (u.alive) { u.load = null; u.mode = 'idle'; } return; }
    const sample = this.sample(j.at);
    if (j.hiding !== undefined) {
      if (j.hiding > this.time) return;
      delete j.hiding;
      u.path = [];
      u.mode = 'idle';
      u.repath = 0;
      if (j.stage === 'home' || j.stage === 'get') this.carry(u);
      else this.go(u,j.aim);
    }
    if (u.target) return;
    if (u.path.length) sample.travel++;

    if ((j.at.paused || (isArsenal(j.at.role) && arsenalBlock(j.at.role,this.stock[u.side],this.armed(u.side)))) && !this.committed(u,j)) {
      this.jobs.delete(u);
      u.path = [];
      u.mode = 'idle';
      return;
    }
    if (u.path.length && j.way !== undefined) j.way += dt;
    if (j.stage === 'home' && !u.load) { this.fetch(u, j); return; } if (u.path.length) return;
    if (j.stage === 'get' && this.store(u)) { const w = S.jobs[j.at.role as Shop], st = this.stock[u.side]; if ((j.t -= dt) > 0) return; const need: Bag = { [w.from!]: w.take, ...w.also }, full = w.makes === 'arms' && (st.arms ?? 0) >= roomFor('arms', this.armed(u.side)), lack = (Object.keys(need) as Goods[]).find((k) => (st[k] ?? 0) < need[k]! + (k === 'food' ? S.spare : 0)); j.full = full; if (lack || full) { u.mode = 'idle'; j.t = 1; j.dry = !full; j.lack = lack; return; } j.dry = false; for (const k of Object.keys(need) as Goods[]) { st[k]! -= need[k]!; this.flow[u.side][k] -= need[k]!; } u.load = w.from; u.amount = w.take; j.stage = 'fetch'; j.t = 0; j.aim = this.door(u, j.at); this.go(u, j.aim); return; }
    if (dist(u, j.aim) > 2.4) { if ((u.repath -= dt) > 0) return; this.go(u, j.aim); u.repath = u.path.length ? 0.2 : 3; return; }
    const w = S.jobs[j.at.role as Shop]; if (j.stage === 'home' || j.stage === 'get') { this.carry(u); j.aim = u.path[u.path.length - 1] ?? j.aim; return; }
    if (j.stage === 'fetch' && j.at.role === 'hut' && (j.wood < 0 || this.felled[j.wood] >= CFG.trees)) { j.dry = j.wood < 0; if ((j.t += dt) > 3) this.fetch(u, j); return; }
    // A harvest goes along the rows, not all in one place.
    if (j.at.role === 'farm' && j.t > pace() * w.sec * (j.row === 0 ? 0.34 : 0.67) && j.row < 2) { j.row++; const b = this.thing(j.at), at = localOffset(b, u.x - b.x, u.z - b.z); j.aim = onPlot(b, Math.max(-4.6, Math.min(4.6, at.x + (j.row === 1 ? 2.2 : -1.2) * (u.id % 2 ? 1 : -1))), Math.max(-1.4, Math.min(4.6, at.z + 1.4))); this.go(u, j.aim); if (u.path.length) return; }
    sample.work++;
    if (w.from) u.load = null; u.mode = 'work'; u.still = 0; if ((j.t += dt * (this.specialty(u.side)?.shop===j.at.role ? L.industry : 1) * CFG.handicap[this.levels[u.side]].gain * (j.at.role === 'hut' ? this.zeal(u.side) : 1)) < pace() * (j.stage === 'saw' ? S.saw : j.at.role === 'shaft' && !oreAt(j.at)?.rich ? w.sec * S.lean : w.sec) + (pace() - 1) * (j.way ?? 0)) return; j.t = j.way = 0; u.mode = 'idle'; u.amount = w.load + (j.at.role === 'mill' && j.at.level ? S.extraFlour : 0);
    if (j.stage === 'fetch' && j.at.role === 'hut') { this.felled[j.wood]++; this.show(u, { e: 'tree', x: round(u.x), z: round(u.z), forest: j.wood }); u.load = 'wood'; this.heap(u); j.stage = 'saw'; j.aim = this.door(u, j.at); this.go(u, j.aim); return; }
    if (j.at.role === 'inn') {
      sample.output++;
      this.servedUntil[u.side] = this.time + S.civic.serve * pace();
      j.stage = 'home';
      return;
    }
    u.load = w.makes; j.stage = 'home'; this.heap(u); this.carry(u); j.aim = u.path[u.path.length - 1] ?? this.by(u, j.at);
  }
  /** What longer rounds of work have earned beyond whole goods, for each kind. */
  private leftover: Bag[] = this.sides.map(() => ({}));
  /** A slower round brings more. Kits and arms for which there is no room wait. */
  private heap(u: Unit) {
    const kind = u.load!, over = this.leftover[u.side], due = (over[kind] ?? 0) + u.amount * (S.toil - 1);
    const room = kind === 'arms' || isEquipment(kind) ? Math.max(0, roomFor(kind, this.armed(u.side)) - (this.stock[u.side][kind] ?? 0) - u.amount) : Infinity;
    const more = Math.min(room, Math.floor(due + 1e-6)); over[kind] = Math.min(due - more, 1); u.amount += more;
  }
  private zeal(side: Side) { const r = this.rested[side]; return r.rest > this.time ? 0 : r.haste > this.time ? F.haste[0] : 1; }
  /** The yard in front of a workplace. */
  private door(u: Unit, b: Unit): P { const p = onPlot(this.thing(b), -0.15, 3.95); return blocked(p) || this.fence[cell(p)] & this.bit(u) ? this.by(u, b) : p; }
  /** Wheat on its way to the mill is not handed in again. */
  protected override deliver(u: Unit) {
    const job = this.jobs.get(u);
    if (job && job.stage !== 'home') return;
    const loaded = u.load, amount = u.amount;
    super.deliver(u);
    if (job && job.at.alive && loaded && !u.load) this.sample(job.at).output += amount;
    if (!loaded || u.load || u.folk < 0 || u.folk === TOWN) return;
    const i = HOUSE_OF[u.folk];
    if (this.owners[i] !== u.side) return;
    if (this.completed(i,'granary')) this.pay(u.side,'food',S.village.grain,u,false);
    if (this.completed(i,'sawmill')) this.pay(u.side,'wood',S.village.timber,u,false);
    if (this.completed(i,'fair')) this.pay(u.side,'gold',S.village.gold,u,false);
  }
  private evade(u: Unit) { if (this.fence[cell(u)] & this.bit(u) & HARD) this.refence(); }
  private barracks(side: Side) { return this.works(side).find((u) => u.role === 'barracks' && u.built >= 1); }
  protected override buy(side: Side, role: Buyable) {
    if (role === 'peasant' || role === 'witch' || role === 'thief') return; if (!this.barracks(side)) return this.emit(side, { e: 'denied', why: 'barracks' });
    if (this.locked(side, S.civic.requires[role])) return;
    if (role === 'catapult' && this.alive(side).filter(u => u.role === role).length + this.queue[side].filter(q => q.role === role).length >= S.catapult.limit)
      return this.emit(side, { e:'denied', why:'many' });
    // A soldier is somebody who had no work.
    const b = this.barracks(side)!, u = this.idle(side).sort((p, q) => dist(p, b) - dist(q, b))[0]; if (!u) return this.emit(side, { e: 'denied', why: 'hands' }); const {cost,kit,duration}=enlist(role,this.stock[side]);
    if (!this.pay1(side,cost)) return;
    this.leave(u);
    this.queue[side].push({id:++this.serial[side],paid:{...cost},role,left:duration,...(kit?{kit}:{})});
  }
  /** One worker for every house that stands, on his own, for whoever holds the village. */
  private villages() {
    this.posts.forEach((p, i) => {
      const k = HOUSE_OF[i], side = this.owners[k]; let u = p.unit;
      if (u && !u.alive) { p.unit = u = null; if (p.back !== Infinity) p.back = this.time + S.folkBack; }
      if (u && u.side !== side) { this.leave(u); p.unit = u = null; p.back = Math.min(p.back, this.time); }
      if (!u && side !== null && p.back <= this.time) { const h = HOUSES[i]; u = p.unit = this.add(side, 'peasant', { x: h.x + Math.sin(h.rot) * 5, z: h.z + Math.cos(h.rot) * 5 }); u.folk = i; }
      // Whoever lost the way tries again after a while.
      if (u && u.site === null && !u.target && this.n % 20 === 0) { u.site = this.work[k]; if (u.load) this.carry(u); else this.go(u, spot(SITES[u.site], u.id)); }
    });
  }
  /** Goes away without a fight: the village has a new master, or the house is gone. */
  private leave(u: Unit) { u.alive = false; u.lostAt = this.time; this.drop(u); }
  protected override armful(u: Unit) { return u.folk === TOWN ? u.amount : u.folk >= 0 ? (this.sides.length > 2 ? S.haulCrowd : S.haul) : super.armful(u); }
  private armed(side: Side) { return !!this.house(side, 'armory'); }
  private house(side: Side, kind: Storehouse) {
    let c = houses.get(this); if (c?.n !== this.n) houses.set(this, c = { n: this.n, of: this.sides.map((s) => STORES.map((k) => this.units.find((b) => b.side === s && b.role === k && b.alive && b.built >= 1))) });
    const b = c.of[side][STORES.indexOf(kind)]; return b?.alive ? b : undefined;
  }
  /** Where somebody brings his load, or fetches what his workshop needs. Null is the yard of the keep, while no house takes such goods. */
  private depot(u: Unit): Unit | null {
    const j = this.jobs.get(u), k = storeOf(u.load ?? (j ? S.jobs[j.at.role as Shop].from : null) ?? 'food');
    return this.house(u.side, k) ?? (k === 'armory' ? this.house(u.side, 'depot') : null) ?? null;
  }
  protected override store(u: Unit) { const b = this.depot(u); return b ? gap(this.thing(b), u) < 2.3 : dist(u, HOMES[u.side]) < 5; }
  protected override carry(u: Unit) {
    const b = this.depot(u), k = ((u.id * 5) % 12) / 11 - 0.5; if (!b) { const h = HOMES[u.side]; this.go(u, { x: h.x + k * 6, z: h.z + 1.5 }); return; }
    // The granary has a doorway on both of its long sides, the others only in front.
    const t = this.thing(b), [, d] = footprint(t), way = b.role === 'depot' && localOffset(t, u.x - b.x, u.z - b.z).z < 0 ? -1 : 1, door = (s: number) => onPlot(t, k * 3.4, s * (d + 1.3)), shut = (p: P) => blocked(p) || !!(this.fence[cell(p)] & this.bit(u));
    const at = [door(way), ...(b.role === 'depot' ? [door(-way)] : [])].find((p) => !shut(p)); this.go(u, at ?? this.by(u, b));
  }
  protected override gather(u: Unit, dt: number) {
    if (!u.path.length && u.load) { if ((u.repath -= dt) > 0) return; this.carry(u); u.repath = u.path.length ? 0 : 2; return; }
    // The way counts as well, as in `toil`: it is owed before the work begins.
    if (u.path.length) u.work -= dt * (1 - 1 / pace());
    const had = u.load; super.gather(u, dt / pace()); if (!had && u.load) this.heap(u);
  }

  // ---------- diplomacy ----------
  // Only the two signatories see the terms. A village changes hands in public.
  private nextProposal = this.sides.map(() => 0);
  private agreements: { from: Side; to: Side; terms: Terms; protected: number[]; until: number; march: number }[] = [];
  private active(from: Side, to: Side, terms: Terms) {
    if (from === to || !this.sides.includes(to) || this.out[from] || this.out[to]) return false;
    if (terms.kind === 'joint') {
      return this.friend(from,to) && this.sides.includes(terms.target) && !this.out[terms.target] &&
        !this.friend(from,terms.target);
    }
    return !this.friend(from,to) && this.owners[terms.hamlet] === to;
  }
  private credible(from: Side, to: Side, terms: Terms) {
    if (!this.active(from,to,terms)) return false;
    const d = S.diplomacy;
    if (terms.kind === 'joint') return this.alive(from).filter(u => isFighter(u.role)).length >= CFG.bots.negotiation.force;
    const at = HAMLETS[terms.hamlet];
    const force = this.alive(from).filter(u => isFighter(u.role) && !this.above(u) && dist(u,at) < d.vicinity && this.visibleTo(to,u));
    return force.length >= d.pressure && force.some(u => dist(u,at) < CFG.captureRadius);
  }
  private proposeTerms(from: Side, to: Side, terms: Terms) {
    if (this.shun[from] > this.time) return this.emit(from,{e:'denied',why:'shunned'});
    if (this.nextProposal[from] > this.time || !this.credible(from,to,terms)) return;
    if (this.offers.some(o => o.terms && (o.from===from || o.to===to || (o.from===to && o.to===from)))) return;
    if (this.agreements.some(a => a.until>this.time && (a.terms.kind==='joint' && terms.kind==='joint'
      ? [a.from,a.to].some(q => q===from || q===to)
      : [a.from,a.to].includes(from) && [a.from,a.to].includes(to)))) return;
    this.nextProposal[from]=this.time+S.diplomacy.cooldown;
    this.offers.push({id:this.nextId++,from,to,kind:terms.kind,terms:{...terms},give:{},want:{},until:this.time+S.diplomacy.answer});
    this.emit(to,{e:'offer',from,kind:terms.kind});
  }
  private acceptTerms(from: Side, to: Side, terms: Terms, tribute: boolean) {
    const d = S.diplomacy, joint = terms.kind==='joint';
    if (terms.kind==='demand') {
      if (tribute) {
        this.hand(to,from,{wood:d.tribute});
      } else {
        this.capture(from,terms.hamlet);
        // A negotiated transfer cannot be used to settle the advisor's conquest wager.
        if (this.wager) this.wager.held[terms.hamlet]=from;
      }
    }
    const held = joint ? [] : this.owners.flatMap((owner,i) => owner===to ? [i] : []);
    if (!joint && !tribute) held.push(terms.hamlet);
    for (const i of held) {
      const by=this.captures[i]?.side;
      if (by===from || by===to) this.captures[i]=null;
    }
    this.agreements.push({from,to,terms,protected:held,until:this.time+(joint?d.campaign:d.protection),march:this.time+(joint?d.march:0)});
    const result = joint ? 'joint' : tribute ? 'tribute' : 'cession';
    this.emit(from,{e:'agreed',with:to,result});
    this.emit(to,{e:'agreed',with:from,result});
    this.pruneTerms();
  }
  private pruneTerms() {
    this.agreements=this.agreements.filter(a => {
      if (a.until<=this.time || this.out[a.from] || this.out[a.to]) return false;
      if (a.terms.kind==='joint') return this.active(a.from,a.to,a.terms);
      const village = a.terms.hamlet;
      a.protected=a.protected.filter(i=> this.owners[i]===a.to || (i===village && this.owners[i]===a.from));
      return a.protected.length>0;
    });
    this.offers=this.offers.filter(o => {
      if (!o.terms) return true;
      if (o.until<=this.time || !this.credible(o.from,o.to,o.terms)) return false;
      return o.kind!=='joint' || !this.agreements.some(a => a.terms.kind==='joint' &&
        (a.from===o.from || a.from===o.to || a.to===o.from || a.to===o.to));
    });
  }
  protected override canClaim(side: Side, i: number) {
    if (this.offers.some(o=>o.from===side && o.terms?.kind==='demand' && o.terms.hamlet===i)) return false;
    return !this.agreements.some(a=>a.until>this.time && a.protected.includes(i) &&
      ((side===a.from && this.owners[i]===a.to) || (side===a.to && this.owners[i]===a.from)));
  }

  private offers: (Omit<Offer, 'left'> & { until: number })[] = []; private traitors: Side[] = [];
  private afford(side: Side, b: Bag) { const s = this.stock[side]; return (Object.keys(b) as Goods[]).every((k) => Math.floor(s[k] ?? 0) >= b[k]!); }
  private hand(from: Side, to: Side, b: Bag) { for (const k of Object.keys(b) as Goods[]) { this.stock[from][k] = (this.stock[from][k] ?? 0) - b[k]!; this.stock[to][k] = (this.stock[to][k] ?? 0) + b[k]!; } }
  /** A new offer takes the place of an older one of the same kind. */
  private put(from: Side, to: Side, kind: Offer['kind'], give: Bag, want: Bag) { this.offers = this.offers.filter((q) => q.from !== from || q.to !== to || q.kind !== kind); this.offers.push({ id: this.nextId++, from, to, kind, give, want, until: this.time + S.offer }); this.emit(to, { e: 'offer', from, kind }); }
  private trade(side: Side, to: Side, give: Bag, want: Bag) {
    if (side === to || !(to in this.sides) || this.out[to]) return; if (this.shun[side] > this.time) return this.emit(side, { e: 'denied', why: 'shunned' }); const lack = (Object.keys(give) as Goods[]).find((k) => (this.stock[side][k] ?? 0) < give[k]!); if (lack) return this.emit(side, { e: 'denied', why: lack });
    if (Object.keys(want).length) return this.put(side, to, 'trade', give, want); if (!Object.keys(give).length) return;
    this.hand(side, to, give); this.emit(side, { e: 'deal', with: to, gave: give, got: {}, asked: true }); this.emit(to, { e: 'deal', with: side, gave: {}, got: give, asked: false });
  }
  /** Two kingdoms may join forces while somebody is left to fight, and only when one of them stands alone. */
  mayAlly(a: Side, b: Side) { return allies(a, b, this.teams, this.out); }
  private propose(side: Side, to: Side) { if (!this.mayAlly(side, to)) return; this.put(side, to, 'pact', {}, {}); }
  private reply(side: Side, id: number, yes: boolean, tribute=false) {
    const o = this.offers.find((q) => q.id === id && q.to === side); if (!o || this.out[o.from]) return; const no = () => { this.offers = this.offers.filter((q) => q !== o); this.emit(o.from, { e: 'refused', by: side, kind: o.kind }); };
    if (o.until<=this.time || (tribute && o.kind!=='demand')) return;
    if (!yes) return no();
    if (o.terms) {
      if (!this.credible(o.from,side,o.terms)) return no();
      if (tribute && this.stock[side].wood < S.diplomacy.tribute) return this.emit(side,{e:'denied',why:'wood'});
      this.offers=this.offers.filter(q=>q!==o);
      this.acceptTerms(o.from,side,o.terms,tribute);
      return;
    }
    if (o.kind === 'pact') { if (!this.mayAlly(o.from, side)) return no(); this.offers = this.offers.filter((q) => q !== o); this.ally(o.from, side); return; }
    if (!this.afford(side, o.want)) return this.emit(side, { e: 'denied', why: (Object.keys(o.want) as Goods[]).find((k) => (this.stock[side][k] ?? 0) < o.want[k]!)! }); if (!this.afford(o.from, o.give)) return no();
    this.offers = this.offers.filter((q) => q !== o); this.hand(o.from, side, o.give); this.hand(side, o.from, o.want); this.emit(o.from, { e: 'deal', with: side, gave: o.give, got: o.want, asked: true }); this.emit(side, { e: 'deal', with: o.from, gave: o.want, got: o.give, asked: false });
  }
  private ally(a: Side, b: Side) {
    const alone = (s: Side) => !this.sides.some((q) => q !== s && !this.out[q] && this.friend(q, s)), [one, all] = alone(a) ? [a, b] : [b, a], old = this.teams[one], next = this.teams[all];
    this.teams = this.teams.map((t) => (t === old ? next : t)); this.realign(); this.refence(); this.offers = this.offers.filter((q) => q.kind !== 'pact' || this.mayAlly(q.from, q.to)); this.pruneTerms(); this.emit('both', { e: 'pact', a, b });
  }
  /** Seconds of the match during which no kingdom may harm another. Some skirmishes of the trail begin with such a time. */
  armistice = 0;
  /** The goal of a skirmish that has one of its own, and how far it has come. Everything here is plain data, so a saved match keeps it. */
  deed: Deed | null = null;
  private feat = { wave: 0, howled: null as null | { road: Way; at: number }, road: 0, bands: [] as boolean[], craze: 0, turnAt: 0, song: [] as number[] };
  /** Beasts of the night. They have no den: they go for the castle. */
  private horde = new Set<Unit>();
  /** An army on the march: nobody settles, nothing is built and nothing is bought. */
  private marching(side: Side) { return this.deed?.t === 'march' && side === 0; }
  /** The match is played for a goal of its own. Called once, before the first step. */
  pledge(deed: Deed) {
    this.deed = deed; const q = this.feat; q.road = Math.floor(this.rnd() * 3); q.song = [...new Set(this.sworn)].map(() => 0);
    if (deed.t === 'night' || deed.t === 'fair') this.armistice = Infinity;
    if (deed.t === 'fair') { q.craze = Math.floor(this.rnd() * CRAZES.length); q.turnAt = deed.every; }
    if (deed.t === 'bells') q.turnAt = deed.every;
    if (deed.t === 'march') { q.bands = HAMLETS.map(() => true); for (const u of this.units) if (u.side === 0 && u.folk === TOWN) this.leave(u); }
  }
  /** Soldiers who stand ready before the match begins, in ranks in front of the keep. */
  enroll(side: Side, roles: readonly Role[]) { const h = HOMES[side]; roles.forEach((role, i) => this.add(side, role, { x: h.x + ((i % 6) - 2.5) * 3.2, z: h.z + 10 + Math.floor(i / 6) * 3.4 })); }
  /** Before the match `side` holds every village but the one closest to the first castle, each with at least `n` guards. Gives back who they are. */
  settle(side: Side, n: number): number[] {
    const far = HAMLETS.map((h, i) => ({ h, i, d: dist(h, HOMES[0]) })).sort((a, b) => a.d - b.d).slice(1), out: number[] = [];
    far.forEach(({ h, i, d }, k) => {
      this.owners[i] = side;
      for (let j = 0; j < n + Math.floor(k / 2); j++) { const u = this.add(side, j % 3 === 1 ? 'archer' : j % 4 === 3 ? 'knight' : 'spear', { x: h.x + (HOMES[0].x - h.x) / d * 4 + Math.cos(j * 2.4) * 3.4, z: h.z + (HOMES[0].z - h.z) / d * 4 + Math.sin(j * 2.4) * 3.4 }); out.push(u.id); }
    });
    return out;
  }
  /** Something that has stood since before the match. Says whether there was room for it. */
  erect(side: Side, t: Thing, level = 0): boolean {
    if (!fits(t) || !rooted(t) || this.works(side).some((u) => clash(t, this.thing(u)))) return false;
    const u = this.raised(side, t); u.built = 1; u.level = level; if (isWall(t.kind) && level) u.tough = S.stoneTough; u.hp = maxHp(u); this.refence(); return true;
  }
  /** A night of stars, a dry fair, and mist over the drowned bells. */
  protected override get skies(): readonly Weather[] { const t = this.deed?.t; return t === 'night' || t === 'fair' ? ['sun'] : t === 'bells' ? ['fog'] : super.skies; }
  /** Gold in the treasuries of each team. */
  private purses() { return this.feat.song.map((_, t) => Math.floor(this.sides.reduce<number>((n, s) => n + (this.sworn[s] === t && !this.out[s] ? this.stock[s].gold ?? 0 : 0), 0))); }
  private holding() { return this.feat.song.map((_, t) => this.owners.filter((o) => o !== null && this.sworn[o] === t).length); }
  /** The good the fair is after, and how much more it pays. */
  private craze(good: Commodity) { return this.deed?.t === 'fair' && CRAZES[this.feat.craze] === good ? this.deed.times : 1; }
  /** Once a second: has somebody reached the goal? */
  private judge() {
    const d = this.deed, q = this.feat; if (!d || this.over) return;
    if (d.t === 'night') return this.watchNight(d);
    if (d.t === 'march') {
      // With no castle to go home to, wounds close in the villages the army has freed.
      for (const u of this.units) if (u.alive && u.side === 0 && u.folk < 0 && isPerson(u.role) && u.hp < maxHp(u) && this.time - u.hurt > CFG.healAfter && HAMLETS.some((h, i) => this.owners[i] === 0 && dist(h, u) < S.horde.rest)) u.hp = Math.min(maxHp(u), u.hp + CFG.heal);
      const rival = this.sworn.find((t) => t !== this.sworn[0]) ?? null;
      // Without soldiers nothing can be won any more, so nobody has to wait for the night.
      if (!this.units.some((u) => u.alive && u.side === 0 && isFighter(u.role))) return this.finish(rival, 'rout');
      if (this.time >= d.until) this.finish(rival, 'dusk'); return;
    }
    if (d.t === 'fair') {
      const gold = this.purses(), most = Math.max(...gold);
      if (most >= d.purse && gold.filter((n) => n === most).length === 1) return this.finish(gold.indexOf(most), 'purse');
      if (this.time < q.turnAt) return;
      q.turnAt += d.every; q.craze = (q.craze + 1 + Math.floor(this.rnd() * (CRAZES.length - 1))) % CRAZES.length; this.emit('both', { e: 'craze', good: CRAZES[q.craze] }); return;
    }
    if (this.time < q.turnAt) return;
    q.turnAt += d.every; const gain = this.holding(); gain.forEach((n, t) => { q.song[t] += n; }); this.emit('both', { e: 'toll', gain });
    const most = Math.max(...q.song); if (most >= d.song && q.song.filter((n) => n === most).length === 1) this.finish(q.song.indexOf(most), 'toll');
  }
  private watchNight(d: Extract<Deed, { t: 'night' }>) {
    const q = this.feat, roads = ['east', 'north', 'south'] as const;
    for (const u of this.horde) if (!u.alive) this.horde.delete(u);
    if (this.time >= d.until) return this.finish(this.sworn[0], 'dawn');
    const next = d.waves[q.wave];
    if (!q.howled && next && this.time >= next[0]) {
      // Never the same road twice in a row, so a good wall on one side is not enough.
      q.road = (q.road + 1 + Math.floor(this.rnd() * 2)) % 3; const road = roads[q.road], p = trailhead(road); q.howled = { road, at: this.time + S.horde.howl };
      this.emit(0, { e: 'horde', x: round(p.x), z: round(p.z), road, wave: q.wave + 1, come: false });
    }
    if (q.howled && this.time >= q.howled.at && next) {
      const { road } = q.howled, p = trailhead(road), [, wolves, trolls] = next; q.howled = null; q.wave++;
      for (let i = 0; i < wolves + trolls; i++) { const u = this.add(WILD, i < trolls ? 'troll' : 'wolf', { x: p.x + Math.cos(i * 2.4) * 1.9 * Math.sqrt(i + 1), z: p.z + Math.sin(i * 2.4) * 1.9 * Math.sqrt(i + 1) }); u.post = { x: u.x, z: u.z }; this.horde.add(u); }
      this.emit(0, { e: 'horde', x: round(p.x), z: round(p.z), road, wave: q.wave, come: true });
    }
  }
  /** A beast of the night goes for the ruler and tears at whoever and whatever is closer on its way. */
  protected override prowl(u: Unit, dt: number) {
    if (!this.horde.has(u)) return super.prowl(u, dt);
    u.swing = Math.max(0, u.swing - dt); if (u.push.x || u.push.z) { const p = { x: u.x + u.push.x * 0.5, z: u.z + u.push.z * 0.5 }; if (!this.shut(u, p)) { u.x = p.x; u.z = p.z; } u.push = { x: 0, z: 0 }; }
    const king = this.king(0);
    if (u.target && !u.target.alive) { u.target = null; u.after = null; }
    if ((this.n + u.id) % 10 === 0) {
      // Whoever gnaws at a wall lets go of it only for somebody right beside him.
      const gnaws = !!u.target && isWall(u.target.role); let best = gnaws ? u.target! : king, near = gnaws ? S.horde.bite : Math.min(dist(u, king), S.horde.scent);
      for (const q of this.units) {
        if (!q.alive || q.side !== 0 || q.built <= 0 || q.role === 'trap' || isWall(q.role) || this.above(q)) continue;
        const d = dist(u, q) + (BUILT.has(q.role) ? S.horde.shy : 0); if (d < near) { near = d; best = q; }
      }
      if (best !== u.target) { u.target = best; u.repath = 0; }
    }
    const t = u.target ?? king;
    if (dist(u, t) <= CFG.reach[u.role] + this.bulk(t) + (u.mode === 'fight' ? 1 : 0)) { u.path = []; u.mode = 'fight'; if (u.swing <= 0) this.begin(u, t); return; }
    if ((u.repath -= dt) <= 0) { u.mode = 'walk'; this.chase(u, t); }
    this.walk(u, (u.role === 'troll' ? 0.7 : 1.05) * CFG.speed * dt);
  }
  protected override capture(side: Side, hamlet: number) {
    super.capture(side, hamlet); const d = this.deed, q = this.feat; if (d?.t !== 'march' || side !== 0 || !q.bands[hamlet]) return;
    q.bands[hamlet] = false; const all = d.bands[q.bands.filter((b) => !b).length - 1] ?? d.bands[d.bands.length - 1];
    all.forEach((role, i) => this.add(0, role, mustering(hamlet, i))); this.emit(0, { e: 'band', x: round(HAMLETS[hamlet].x), z: round(HAMLETS[hamlet].z), n: all.length });
  }
  private told(): DeedView | undefined {
    const d = this.deed, q = this.feat; if (!d) return; const left = (at: number) => Math.max(0, Math.ceil(at - this.time));
    if (d.t === 'night') return { t: 'night', left: left(d.until), of: d.until, wave: q.wave, waves: d.waves.length, next: d.waves[q.wave] ? left(d.waves[q.wave][0]) : null, beasts: this.horde.size };
    if (d.t === 'march') return { t: 'march', left: left(d.until), of: d.until, bands: [...q.bands] };
    if (d.t === 'fair') return { t: 'fair', goal: d.purse, gold: this.purses(), craze: CRAZES[q.craze], times: d.times, left: left(q.turnAt) };
    return { t: 'bells', goal: d.song, song: [...q.song], held: this.holding(), left: left(q.turnAt) };
  }
  /** What a side may never build in this match. A skirmish of the trail may keep stone from one ally and iron from the other. */
  banned: Build[][] = [];
  /** May these two sides not touch each other now? Beasts know no armistice. */
  protected override spared(a: Side, b: Side) { return this.friend(a, b) || (this.time < this.armistice && a !== WILD && b !== WILD); }
  protected override harmless(h: Hit) { const by = h.by?.side ?? h.side; return this.time < this.armistice && by !== undefined && by !== h.to.side && this.spared(by, h.to.side); }
  /** Only friends are left, but not all of them sat down as one team: such a peace ends one day. */
  truce() { const live = this.sides.filter((s) => !this.out[s]); return live.every((s) => this.friend(s, live[0])) && live.some((s) => this.sworn[s] !== this.sworn[live[0]]); }
  override defeat(lost: Side[], reason: 'king' | 'zone' | 'left' | 'surrender') { const before = this.truce(); super.defeat(lost, reason); this.pruneTerms(); if (!this.over && !before && this.truce()) this.emit('both', { e: 'truce' }); }
  /** With no common rival the pact is fulfilled. Whoever ends it goes with his own team, keeps his soldiers and is no traitor. */
  private part(side: Side) {
    const own = this.sides.filter((q) => this.sworn[q] === this.sworn[side] && this.friend(q, side)), was = this.sides.filter((q) => !this.out[q] && this.friend(q, side) && !own.includes(q)), next = Math.max(...this.teams, ...this.sworn) + 1;
    for (const q of own) this.teams[q] = next; this.realign(); this.refence(); for (const u of this.units) if (u.alive) u.swing = Math.max(u.swing, S.shock); this.pruneTerms(); this.emit('both', { e: 'betrayed', by: side, heir: was[0], n: 0, was, fair: true });
  }
  /** Leaving one's friends is easy. The soldiers, however, have seen it, and they go over to the one who was betrayed. */
  private betray(side: Side) {
    const was = this.sides.filter((q) => q !== side && !this.out[q] && this.friend(q, side)); if (!was.length) return; if (this.truce()) return this.part(side); const heir = was.slice().sort((p, q) => dist(CASTLES[p], CASTLES[side]) - dist(CASTLES[q], CASTLES[side]))[0], men = this.alive(side).filter((u) => u.role !== 'king'), king = this.king(side);
    this.teams[side] = this.sworn[side] = Math.max(...this.teams, ...this.sworn) + 1; if (!this.traitors.includes(side)) this.traitors.push(side); this.queue[side] = []; this.offers = this.offers.filter((q) => q.from !== side && q.to !== side);
    for (const u of men) { this.duties.delete(u); this.routes.delete(u); this.climbs.delete(u); this.drop(u); u.guard = false; u.load = null; u.site = null; u.side = heir; u.mode = 'idle'; u.path = []; u.swing = S.shock; }
    this.realign(); this.refence(); for (const u of men) { this.evade(u); if (king && u.role !== 'ram' && u.role !== 'catapult') { u.target = king; u.repath = 0; u.mode = 'walk'; } }
    this.pruneTerms(); this.emit('both', { e: 'betrayed', by: side, heir, n: men.length, was });
  }

  // ---------- questions of the advisor ----------
  private asked: (Omit<Card, 'left'> & { until: number })[] | null[] = this.sides.map(() => null); private pile: Fate[][] = this.sides.map(() => []); private askAt = this.sides.map(() => this.between(F.first)); private shun = this.sides.map(() => 0);
  /** Cards that both kingdoms answer without knowing what the other one says. */
  private pairs: { kind: Fate; sides: [Side, Side]; said: (0 | 1 | null)[] }[] = []; private debts: { from: Side; to: Side; at: number }[] = []; private wager: { sides: [Side, Side]; held: (Side | null)[] } | null = null;
  /** Woodcutters at rest, and after that in high spirits. */
  private rested = this.sides.map(() => ({ rest: 0, haste: 0 }));
  private between([a, b]: readonly number[]) { return a + this.rnd() * (b - a); }
  private short(side: Side, b: Bag) { return (Object.keys(b) as Goods[]).find((k) => (this.stock[side][k] ?? 0) < b[k]!) ?? null; }
  private tell(side: Side, news: FateNews, who: Side) { this.emit(side, { e: 'fate', news, who }); }
  private move(from: Side | null, to: Side | null, b: Bag) { for (const k of Object.keys(b) as Goods[]) { const n = from === null ? b[k]! : Math.min(b[k]!, Math.floor(this.stock[from][k] ?? 0)); if (from !== null) this.stock[from][k] = (this.stock[from][k] ?? 0) - n; if (to !== null) this.stock[to][k] = (this.stock[to][k] ?? 0) + n; } }
  private settlers(side: Side, n: number) { for (let i = 0; i < n; i++) { const u = this.add(side, 'peasant', fromCastle(side, { x: (i - n / 2) * 1.5, z: 6 })); u.folk = TOWN; } }
  private depart(side: Side, n: number, hut = false) { const us = this.town(side).sort((a, b) => Number(this.jobs.has(a)) - Number(this.jobs.has(b))).filter((u) => !hut || this.jobs.get(u)?.at.role === 'hut').slice(0, n); for (const u of us) { this.jobs.delete(u); this.leave(u); } return us.length; }
  private ask(side: Side, kind: Fate, who: Side) { this.asked[side] = { id: this.nextId++, kind, who, until: this.time + F.stand }; }
  private fates() {
    if (this.deed?.t === 'march') return; // Nobody rides after an army with such questions.
    for (const w of this.debts.filter((q) => q.at <= this.time && !this.asked[q.to])) { this.debts = this.debts.filter((q) => q !== w); if (!this.out[w.from] && !this.out[w.to]) this.ask(w.to, 'debt', w.from); }
    if (this.wager) { const [a, b] = this.wager.sides, i = this.owners.findIndex((o, k) => o !== this.wager!.held[k] && (o === a || o === b)); if (this.out[a] || this.out[b]) this.wager = null; else if (i >= 0) { const won = this.owners[i]!, lost = won === a ? b : a; this.wager = null; this.move(null, won, F.cards.bet[0].gain); this.tell(won, 'betWon', lost); this.tell(lost, 'betLost', won); } else this.wager.held = [...this.owners]; }
    for (const s of this.sides) {
      if (this.out[s]) continue; const c = this.asked[s]; if (c) { if (this.out[c.who]) this.asked[s] = null; else if (c.until <= this.time) { this.tell(s, 'alone', c.who); const pick = this.rnd() < 0.5 && !this.short(s, F.cards[c.kind][0].cost) ? 0 : 1; this.choose(s, this.short(s, F.cards[c.kind][pick].cost) ? 0 : pick, true); } continue; }
      if (this.askAt[s] > this.time) continue; const foes = this.foesOf(s).filter((q) => !this.out[q]); if (!foes.length) continue;
      // Nobody reads a letter with a sword at his throat.
      if (this.units.filter((u) => u.alive && u.side === s && u.folk < 0 && u.mode === 'fight').length > 1) { this.askAt[s] = this.time + 20; continue; }
      if (!this.pile[s].length) { const all = (Object.keys(F.cards) as Fate[]).filter((k) => k !== 'debt' && k !== 'bill'); for (let i = all.length - 1; i > 0; i--) { const k = Math.floor(this.rnd() * (i + 1)); [all[i], all[k]] = [all[k], all[i]]; } this.pile[s] = all; }
      const who = foes[Math.floor(this.rnd() * foes.length)], i = this.pile[s].findIndex((k) => this.fit(s, k, who)); if (i < 0) { this.askAt[s] = this.time + 30; continue; }
      const [kind] = this.pile[s].splice(i, 1); this.askAt[s] = this.time + this.between(F.every); this.ask(s, kind, who);
      if (kind === 'bet' || kind === 'auction') { this.pairs.push({ kind, sides: [s, who], said: [null, null] }); this.pile[who] = this.pile[who].filter((k) => k !== kind); this.askAt[who] = Math.max(this.askAt[who], this.time + F.every[0] / 2); this.ask(who, kind, s); }
    }
  }
  /** Only questions that make sense right now, with enough in store for a real choice. */
  private fit(s: Side, k: Fate, who: Side) {
    if (F.cards[k].some((q) => this.short(s, q.cost))) return false;
    if (k === 'bet' || k === 'auction') return !this.asked[who] && !this.wager && F.cards[k].every((q) => !this.short(who, q.cost)); if (k === 'loggers') return this.works(s).filter((u) => u.role === 'hut' && u.built >= 1).length > 1; if (k === 'granary') return this.stock[who].food >= 60 && this.town(s).length > 3; if (k === 'refugees') return this.people(s) < S.roomMax - F.folk; if (k === 'goat') return !this.asked[who]; return true;
  }
  private choose(side: Side, pick: 0 | 1, lazy = false) {
    const c = this.asked[side]; if (!c) return; this.asked[side] = null; const { kind, who } = c, { cost, gain } = F.cards[kind][pick], first = pick === 0;
    const pair = this.pairs.find((q) => q.kind === kind && q.sides.includes(side)); if (pair) { pair.said[pair.sides.indexOf(side)] = lazy ? 1 : pick; if (pair.said.every((q) => q !== null)) { this.pairs = this.pairs.filter((q) => q !== pair); this.both(pair.kind, pair.sides, pair.said as (0 | 1)[]); } return; }
    this.move(side, null, cost); const mine = () => this.move(null, side, gain);
    switch (kind) {
      case 'merchant': mine(); if (!first) { this.shun[side] = this.time + F.shun; this.tell(side, 'shunned', who); } break;
      case 'refugees': if (first) this.settlers(side, F.folk); else { this.settlers(who, F.folk); this.tell(who, 'guests', side); } break;
      case 'loggers': if (first) this.rested[side] = { rest: this.time + F.rest, haste: this.time + F.rest + F.haste[1] }; else if (this.depart(side, 2, true)) this.tell(side, 'quit', who); break;
      case 'cake': if (first) { const k = this.king(side); if (k) k.hp = maxHp(k); } else this.cheer(side); break;
      case 'birthday': if (first) { this.move(null, who, cost); this.tell(who, 'gift', side); } else this.tell(who, 'empty', side); break;
      case 'granary': if (!first) { mine(); this.tell(side, 'thanks', who); this.tell(who, 'warned', side); } else if (this.rnd() < 0.5) { this.move(who, side, gain); this.tell(side, 'loot', who); this.tell(who, 'robbed', side); } else { const n = this.depart(side, 2); this.settlers(who, n); this.tell(side, 'caught', who); this.tell(who, 'captives', side); } break;
      case 'cook': if (!first) { this.move(null, who, F.cards.cook[0].cost); this.tell(who, 'cook', side); } break;
      case 'loan': if (first) { this.move(null, who, cost); this.debts.push({ from: side, to: who, at: this.time + F.due }); this.tell(who, 'lent', side); } else this.tell(who, 'noLoan', side); break;
      case 'debt': if (first) { this.move(null, who, cost); this.tell(who, 'repaid', side); } else this.tell(who, 'unpaid', side); break;
      case 'goat': if (first) { mine(); this.tell(who, 'goat', side); } else if (!this.asked[who]) this.ask(who, 'bill', side); break;
      case 'bill': if (first) { this.move(null, who, cost); this.tell(who, 'paid', side); } else for (const s of this.sides) if (s !== side) this.tell(s, 'unpaidBill', side); break;
      case 'letter': if (first) { mine(); this.move(null, who, gain); this.tell(who, 'letter', side); } else { this.cheer(side); this.tell(who, 'readout', side); } break;
    }
  }
  private cheer(side: Side) { this.boons[side] = { kind: 'might', until: this.time + F.cheer }; for (const s of this.sides) this.emit(s, { e: 'boon', kind: 'might', mine: s === side, side }); }
  private both(kind: Fate, [a, b]: [Side, Side], [x, y]: (0 | 1)[]) {
    if (kind === 'bet') { if (x === 0 && y === 0 && !this.short(a, F.cards.bet[0].cost) && !this.short(b, F.cards.bet[0].cost)) { this.move(a, null, F.cards.bet[0].cost); this.move(b, null, F.cards.bet[0].cost); this.wager = { sides: [a, b], held: [...this.owners] }; this.tell(a, 'betOn', b); this.tell(b, 'betOn', a); } else { if (y) this.tell(a, 'betOff', b); if (x) this.tell(b, 'betOff', a); } return; }
    this.move(a, null, F.cards.auction[x].cost); this.move(b, null, F.cards.auction[y].cost); if (x === y) { this.tell(a, 'bidTie', b); this.tell(b, 'bidTie', a); return; } const [won, lost] = x < y ? [a, b] : [b, a]; this.move(null, won, F.cards.auction[0].gain); this.tell(won, 'bidWon', lost); this.tell(lost, 'bidLost', won);
  }

  // ---------- the rest ----------
  protected override wonders() {
    if (this.n % 10) return; this.dens.forEach((d, i) => { if (d.back > this.time || this.units.some((u) => u.alive && u.den === i)) return; for (let k = 0; k < 3; k++) { const u = this.add(WILD, d.role, { x: d.at.x + Math.cos(k * 2.1 + 0.5) * 6.4, z: d.at.z + Math.sin(k * 2.1 + 0.5) * 6.4 }); u.den = i; u.post = { x: u.x, z: u.z }; } });
  }
  protected override eye() { return S.eyes; }
  protected override towerReach(level: number) { return S.towerReach[level]; }
  override zone() { return null; }
  /** There is no closing fog: a siege lasts until a king falls. */
  protected override closing() { if (this.n % CFG.tick === 0) { this.lookout(); this.surveyCamps(); this.judge(); } }
  /** By side: when the ship last rang for its king. */
  private rung: number[] = [];
  /** A king who hides by the sea, away from his own land, is given away by the ship that passes. */
  private lookout() {
    if (!sailing(this.time)) return;
    const ship = shipAt(this.time);
    for (const s of this.sides) {
      const k = this.out[s] ? null : this.king(s);
      if (!k?.alive || this.time < (this.rung[s] ?? -Infinity) + S.ship.rest || dist(k, CASTLES[s]) <= S.land || !spotted(ship, k) || this.escorted(k)) continue;
      this.rung[s] = this.time; this.emit('both', { e: 'bell', side: s, x: round(k.x), z: round(k.z) });
    }
  }
  /** Has this king an army around him? Then he hides from nobody. */
  private escorted(k: Unit) {
    let n = 0; for (const u of this.units) if (u.alive && isFighter(u.role) && u !== k && this.friend(u.side, k.side) && dist(u, k) <= S.ship.cover && ++n >= S.ship.escort) return true; return false;
  }
  protected override more(side: Side, army: number) {
    // Count castle residents while writing the owner's existing rows.
    // Village workers appear here too but never take up a bed in town.
    let people = army + this.queue[side].length, free = 0;
    const folk: Folk[] = [];
    for (const u of this.units) {
      if (!u.alive || u.side !== side || u.folk < 0) continue;
      if (u.folk === TOWN) {
        people++;
        if (!this.jobs.has(u) && !u.target) free++;
      }
      const person: Folk = { id: u.id, x: round(u.x), z: round(u.z), mode: u.mode, hp: share(u), load: u.load };
      if (this.wagon(u)) person.wagon = true;
      folk.push(person);
    }
    const list: [number, number][] = []; this.stands.forEach((u, i) => { if (u.hp < maxHp(u) && this.sees(side, u)) list.push([i, u.alive ? Math.max(0.01, share(u)) : 0]); }); const st = this.stock[side]; return { folk, standing: list, people, free, stock: { food: Math.floor(st.food), wood: Math.floor(st.wood), stone: Math.floor(st.stone ?? 0), flour: Math.floor(st.flour ?? 0), bread: Math.floor(st.bread ?? 0), iron: Math.floor(st.iron ?? 0), arms: Math.floor(st.arms ?? 0),
      bows: st.bows ?? 0, shields: st.shields ?? 0, armor: st.armor ?? 0, gears: st.gears ?? 0,
      apples: Math.floor(st.apples ?? 0), hops: Math.floor(st.hops ?? 0), ale: Math.floor(st.ale ?? 0), gold: Math.floor(st.gold ?? 0) },
      council: { ...this.councils[side], mood: Math.round(this.councils[side].mood) }, deals: structuredClone(this.deals[side]), card: ((c) => c && { id: c.id, kind: c.kind, who: c.who, left: Math.max(0, Math.ceil(c.until - this.time)) })(this.asked[side]), flow: Object.fromEntries(Object.entries(this.flow[side]).map(([k, q]) => [k, Math.round((q * 60) / S.flowOver)])) as Record<Goods, number>, teams: [...this.teams], traitors: [...this.traitors], dogs: [...this.hounds.keys()].filter((u) => u.alive && this.friend(u.side, side)).map((u): Foe => ({ id: `d${u.id}`, side: u.side, x: round(u.x), z: round(u.z), mode: u.mode, masked: false, load: null, role: 'dog', hp: share(u) })), offers: this.offers.filter((q) => q.from === side || q.to === side).map(({ until, ...q }) => ({ ...q, ...(q.terms ? { terms:{...q.terms} } : {}), left: Math.max(0, Math.ceil(until - this.time)) })) };
  }
  /** Shows the owner how many work in each place. */
  override view(side: Side): Snapshot {
    const works = this.works(side), v = this.snapshot(side, works), rally = this.rallies.get(side);
    if (this.banned[side]?.length) v.banned = this.banned[side];
    const deed = this.told(); if (deed) v.deed = deed;
    // A peace without an end is a matter of the deed, not of a clock.
    if (this.time < this.armistice && this.armistice < Infinity) v.armistice = Math.ceil(this.armistice - this.time);
    if (this.loot.length) {
      const visible = this.loot.filter(p => this.sees(side,p));
      if (visible.length) v.spoils = visible.map(({x,z,kind,amount,end}) =>
        ({x:round(x), z:round(z), kind, amount, left:(end-this.n)/CFG.tick}));
    }
    for (const [well,run] of this.buckets) if (well.side === side) {
      (v.buckets ??= []).push({id:well.id, x:round(run.x), z:round(run.z), full:!!run.target});
    }
    v.kingdom=this.kingdoms[side] ?? undefined;
    v.roads=this.roads[side].map(r=>({...r}));
    v.camps=this.camps.map(c=>({x:c.x,z:c.z,kind:c.kind ?? 'guard',...(c.taken && (c.known.includes(side) || this.sees(side,c)) ? {taken:true as const} :
      c.held===side ? {progress:c.seconds/L.wait} : {})}));

    if (this.sites[side].length) {
      const counts = new Map<Work, number>();
      for (const w of works) counts.set(w.role as Work, (counts.get(w.role as Work) ?? 0)+1);
      v.sites = this.sites[side].slice().sort((a,b)=>Number(!!a.ruin)-Number(!!b.ruin)).map(({id,kind,x,z,rot,ruin}) => {
        const n = counts.get(kind) ?? 0;
        counts.set(kind,n+1);
        return {id,kind,x,z,rot,wood:priceOf(kind,n).wood!,...(ruin ? {ruin} : {})};
      });
    }
    v.hamlets.forEach((h,i) => {
      if (h.visible && this.improvements[i].length) h.works = this.improvements[i].map(q => ({kind:q.kind,left:Math.ceil(q.left)}));
    });
    v.nextCrop = this.nextCrop(side);
    if (this.nextProposal[side]>this.time) v.proposalWait=Math.ceil(this.nextProposal[side]-this.time);
    const signed = this.agreements.filter(a=>a.from===side || a.to===side);
    if (signed.length) v.accords=signed.map(a=>({from:a.from,to:a.to,terms:{...a.terms},protected:[...a.protected],
      left:Math.ceil(a.until-this.time), marchIn:Math.max(0,Math.ceil(a.march-this.time))}));
    if (rally && works.some(u => u.role === 'barracks' && u.built >= 1)) v.rally = { ...rally };
    const templars = this.templars();
    if (templars.length) {
      const near = new Set<number>();
      for (const u of this.units) if (u.side === side && u.alive && u.folk < 0 && this.warded(u, templars)) near.add(u.id);
      if (near.size) for (const u of v.units) if (near.has(u.id)) u.ward = true;
    }
    const owned = this.duties.size || this.routes.size ? new Map(v.units.map(u => [u.id,u])) : null;
    if (owned && this.duties.size) {
      for (const [u,{center,leader}] of this.duties) {
        const shown = owned.get(u.id);
        if (shown && (!leader || owned.has(leader.id))) shown.duty = {x:round(center.x),z:round(center.z),...(leader ? {escort:leader.id} : {})};
      }
    }
    if (owned && this.routes.size) {
      for (const [u, route] of this.routes) {
        const shown = owned.get(u.id);
        if (!shown) continue;
        shown.route = route.points.map(p => ({ ...p }));
        if (route.patrol) shown.patrol = true;
      }
    }
    // Annotate only buildings already in this player's snapshot.
    if (this.fires.size) for (const t of v.towers) {
      for (const u of this.fires.keys()) if (u.side === t.side && u.role === t.kind && dist(t,u) < 0.1) t.burning = true;
    }
    // Own walls and towers whose repair waits for goods.
    const torn = new Map<number, Goods>(); for (const b of works) if (guards(b) && b.built >= 1 && b.hp < maxHp(b)) { const g = this.wants(b); if (g) torn.set(b.id, g); }
    if (torn.size) for (const t of v.towers) if (t.id !== null && torn.has(t.id)) t.lack = torn.get(t.id)!;
    // Whoever sees a playground sees how many are at play there.
    for (const t of v.towers) if (t.kind === 'playground') for (const [b, all] of this.litters) if (b.x === t.x && b.z === t.z) {
      const home = all.filter((q) => !q.out), up = home.filter((q) => q.rest <= 0).length;
      t.pups = [up, home.length - up];
    }
    const paused = new Set(works.filter(b => b.paused).map(b => b.id));
    const reports = this.report(side);
    const n = new Map<number, number>(), dry = new Map<number, Goods>(), sated = new Set<number>(); for (const j of this.jobs.values()) { if (j.at.side !== side) continue; n.set(j.at.id, (n.get(j.at.id) ?? 0) + 1); if (j.dry) dry.set(j.at.id, j.lack ?? 'wood'); if (j.full) sated.add(j.at.id); } for (const t of v.towers) if (t.id !== null && isShop(t.kind)) { const report = reports.get(t.id); if (report) t.shift = report; t.crew = [n.get(t.id) ?? 0, crewSize(t.kind, t.level)]; if (paused.has(t.id)) { t.paused = true; continue; } if(isArsenal(t.kind) && !t.crew[0]){
      const reason=arsenalBlock(t.kind,v.stock,this.armed(side));
      if(reason==='full') t.full=true;
      else if(reason) t.lack=reason;
    }
    const lack = dry.get(t.id); if (lack) t.lack = lack; if (sated.has(t.id)) t.full = true; } const high = new Set<number>(); for (const u of this.climbs.keys()) if (u.side === side && this.above(u)) high.add(u.id); if (high.size) for (const u of v.units) if (high.has(u.id)) u.high = true; if (this.climbs.size) for (const f of [...v.foes, ...v.mates]) for (const [u] of this.climbs) if (u.side !== side && this.above(u) && Math.abs(u.x - f.x) + Math.abs(u.z - f.z) < 0.05) f.high = true; return v;
  }
  /** For tests and bots. */
  static price(kind: Work): Partial<Stock> { return S.cost[kind]; }
  static person = isPerson; static free = nearestFree;
}
