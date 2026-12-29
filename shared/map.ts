import type { P, Side } from './types.ts';

/**
 * The land of the current match. Everything is symmetric under a 180 degree turn: (x, z) -> (-x, -z).
 *
 * Two kingdoms play in the `valley` of the hooded kings, or in the stronghold mode on the open `realm`, in the snowy `pass` or on the narrow `balk`. With
 * four the matches move to `glen`, `crown`, `market` or `bells`, where the keeps are reflected in both axes. Three may
 * also play on the islands of the `mire`, where everything is repeated after a third of a turn. The values below are
 * live bindings: `useMap` swaps them all at once. A simulation calls it before it does anything, so matches on different
 * lands can share one server. Nothing here may be kept in a constant outside a function; see `onMap`.
 */
export type MapId = 'valley' | 'realm' | 'pass' | 'balk' | 'glen' | 'crown' | 'mire' | 'market' | 'wells' | 'eagles' | 'gorge' | 'cherry' | 'fen' | 'bells';
/** Lands to choose from in the stronghold mode, for so many kingdoms. The first one is the usual. */
export const choice = (n: number): readonly MapId[] => (n > 3 ? ['crown', 'market', 'bells'] : n > 2 ? ['mire', 'wells', 'crown'] : ['realm', 'pass', 'balk', 'gorge', 'cherry', 'fen', 'eagles']);
export const CHOICE: readonly MapId[] = [2, 3, 4].flatMap(choice);
export let MAP: MapId = 'valley';
/** Open lands belong to the stronghold mode: no walled yards or villages, houses that fall, lairs. */
export let OPEN = false;
export let W = 384, H = 288;
export const mirror = (p: P): P => ({ x: -p.x, z: -p.z });
export const dist = (a: P, b: P) => { const x = a.x - b.x, z = a.z - b.z; return Math.sqrt(x * x + z * z); };

/** Castles are modelled 20 units wide and drawn at this scale. */
export const CASTLE_SCALE = 1.2;
export let CASTLES: { x: number; z: number; rot: number }[] = [];
export const CASTLE_R = 10;
/** On a land for three, the point around which everything is repeated lies this far south of the middle. */
let hub = 0;
const S3 = Math.sqrt(3) / 2;
/** The same place as each kingdom sees it, the given one first: after half a turn, after thirds of a turn, or mirrored in both axes. */
export function twins(p: P): P[] {
  if (CASTLES.length === 3) { const z = p.z - hub; return [p, { x: -0.5 * p.x + S3 * z, z: hub - S3 * p.x - 0.5 * z }, { x: -0.5 * p.x - S3 * z, z: hub + S3 * p.x - 0.5 * z }]; }
  return CASTLES.length > 3 ? [p, { x: -p.x, z: p.z }, { x: -p.x, z: -p.z }, { x: p.x, z: -p.z }] : [p, mirror(p)];
}
/** World point to castle space. The gate faces local +z. */
export function toCastle(side: Side, p: P): P {
  const c = CASTLES[side], dx = (p.x - c.x) / CASTLE_SCALE, dz = (p.z - c.z) / CASTLE_SCALE, s = Math.sin(c.rot), k = Math.cos(c.rot);
  return { x: dx * k - dz * s, z: dx * s + dz * k };
}
export function fromCastle(side: Side, p: P): P {
  const c = CASTLES[side], s = Math.sin(c.rot), k = Math.cos(c.rot);
  return { x: c.x + (p.x * k + p.z * s) * CASTLE_SCALE, z: c.z + (p.z * k - p.x * s) * CASTLE_SCALE };
}
export const anyCastle = (p: P) => CASTLES.some((_, s) => inCastle(s as Side, p));
export const inCastle = (side: Side, p: P) => { const l = toCastle(side, p); return Math.abs(l.x) < CASTLE_R && Math.abs(l.z) < CASTLE_R; };
export const gate = (side: Side, out = 13) => fromCastle(side, { x: 0, z: out });
/** Outcrops of stone in the realm, the only places for a quarry. */
export let ROCKS: P[] = [];
/** How far each kingdom may build, as a share of the usual: an island is cramped, a plain is not. */
export let SPREAD: number[] = [];
export const ROCK_R = 7;
/** Deposits of iron, the only places for a mine: a poor one beside every castle, and `rich` ones between the kingdoms that are worth a fight. */
export interface Ore extends P { rich: boolean }
export let ORES: Ore[] = [];
/** Rocks and ores together: nothing grows or wanders there. */
export let OUTCROPS: P[] = [];
/** The green in front of each castle: matches start here, and nobody can be attacked here early on. */
export const HOME_R = 14;
export let HOMES: P[] = [];
/** Granaries of the realm: goods end up here. They cannot be harmed. */
/** Level ground next to each keep where a granary fits well. Nothing stands there until somebody builds it. */
export let GRANARIES: P[] = [];
export const isHome = (side: Side, p: P) => dist(HOMES[side], p) < HOME_R || inCastle(side, p);

export let HAMLETS: P[] = [];
/** For each side: the village and the field closest to home. For each house: its village. */
export let HOME_HAMLET: number[] = []; export let HOME_FIELD: number[] = []; export let HOUSE_OF: number[] = [];
/** The village on the island of the valley, which has no wall. */
export let ISLE = 1;
/** Wheat fields (rectangles, `w` along local x) and forests (circles). */
export interface Site extends P { r: number; kind: 'field' | 'forest'; rich: boolean; w: number; d: number; rot: number }
const field = (x: number, z: number, w: number, d: number, rot: number, rich: boolean): Site => ({ x, z, w, d, rot, r: Math.hypot(w, d) / 2, kind: 'field', rich });
export let FIELDS: Site[] = [];
/** Is a point inside a site, or within `pad` metres of it? */
export function inSite(q: Site, p: P, pad = 0): boolean {
  if (q.kind === 'forest') return dist(q, p) < q.r + pad;
  const dx = p.x - q.x, dz = p.z - q.z, s = Math.sin(q.rot), k = Math.cos(q.rot); return Math.abs(dx * k - dz * s) < q.w / 2 + pad && Math.abs(dx * s + dz * k) < q.d / 2 + pad;
}
/** Old stone circles, just to look at. */
export let RUINS: P[] = [];

export interface House extends P { rot: number; w: number; d: number; kind: number; mill?: 'water' | 'wind' }
/** A house of the village around `c`, facing its flag. */
const round = (c: P, deg: number, r: number, kind: number): House => { const a = (deg * Math.PI) / 180, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r; return { x, z, rot: Math.atan2(c.x - x, c.z - z), w: 6.6, d: 5.2, kind }; };
/** Radius of the ground that belongs to each village. */
export let VILLAGE_R: number[] = [];
export let HOUSES: House[] = [];

/** Plans of the villages on open land: where each house stands around the flag, and how far it is turned away from it. Always four houses, so every village is worth the same. */
const PLANS: [number, number, number][][] = [
  // A green with a house at each corner; a street; a crescent; two farmsteads.
  [[45, 10.6, 0], [138, 11.6, 0.25], [222, 10.4, -0.2], [318, 12, 0.1]], [[66, 10.2, 0.42], [116, 12.2, -0.46], [246, 10.2, 0.42], [296, 12.2, -0.46]], [[24, 12.4, 0], [68, 11.6, 0], [112, 11.6, 0], [156, 12.4, 0]], [[34, 11.8, 0.6], [78, 11.8, -0.6], [214, 11.8, 0.6], [258, 11.8, -0.6]],
  // A corner with a house across; a row and a house across; a loose arc that opens to the fields; a close and a gatehouse.
  [[0, 10, 0], [45, 13.8, 0], [90, 10, 0], [222, 11.4, 0.5]], [[42, 13.6, 0.7], [90, 10.2, 0], [138, 13.6, -0.7], [285, 11, 0.15]], [[18, 14.6, 0.5], [66, 10, 0.1], [120, 10.6, -0.2], [166, 14, -0.7]], [[60, 10.4, -0.9], [120, 10.4, 0.9], [168, 13.2, 0.2], [330, 12.6, 0]],
];
/** Puts the plan of a village down, turned so that the roads run between its houses. */
function settle(c: P, k: number, roads: P[][]): House[] {
  const near = roads.flat().filter((p) => dist(p, c) < 26); let best: House[] = [], most = -Infinity;
  for (let turn = 0; turn < 360; turn += 5) for (const flip of [1, -1]) {
    const all = PLANS[k % 8].map(([deg, r, off], i) => { const h = round(c, turn + deg * flip, r, i % 2 ? 1 : 3); return { ...h, rot: h.rot + off * flip, w: [6.6, 6, 7, 6.3][(i + k) % 4], d: [5.2, 5.4, 4.9][(i * 2 + k) % 3] }; });
    const room = Math.min(...all.map((h) => Math.min(...near.map((p) => dist(p, h))))); if (room > most + 0.05) { most = room; best = all; }
  }
  return best;
}

/** River axis: u runs along the water, v across it. */
export const toUV = (p: P) => ({ u: 0.8 * p.x - 0.6 * p.z, v: 0.6 * p.x + 0.8 * p.z });
export const fromUV = (u: number, v: number): P => ({ x: 0.8 * u + 0.6 * v, z: -0.6 * u + 0.8 * v });
let bends = [9, 32], isle = 30;
/** Square lands have two rivers that cross in the middle, with a round island of this radius between them; 0 elsewhere. */
let cross = 0;
/** Has this land a river at all? */
let river = true;
const sway = (t: number) => 5 * Math.sin(t / 27) * Math.min(1, Math.max(0, (Math.abs(t) - cross) / 30));
const arm = (t: number, v: number) => Math.abs(v - sway(t)) * 0.985;
const bend = (u: number) => bends[0] * Math.sin(u / bends[1]);
const split = (u: number) => (isle && Math.abs(u) < 50 ? isle * Math.cos((Math.PI * u) / 100) ** 2 : 0);
export const RIVER_W = 5.6;
/** Still waters with ragged shores around bent lines, each as wide as its points say. */
let LAKES: (P & { r: number })[][] = [];
/** Dry land in open water, drawn like the lakes. Where there are islands, everything else is water. */
let ISLES: (P & { r: number })[][] = [];
/** How deep inside the widest stretch of a line a point lies, and how wide that stretch is. */
function along(path: (P & { r: number })[], x: number, z: number, rag: number): [number, number] {
  let deep = -Infinity, wide = 1; const n = path.length;
  for (let i = 0; i < Math.max(1, n - 1); i++) {
    const a = path[i], b = path[Math.min(i + 1, n - 1)], vx = b.x - a.x, vz = b.z - a.z, l = vx * vx + vz * vz, t = l ? Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / l)) : 0, r = a.r + (b.r - a.r) * t, d = r + Math.min(r, 30) * rag - Math.hypot(x - a.x - vx * t, z - a.z - vz * t); if (d > deep) { deep = d; wide = r; }
  }
  return [deep, wide];
}
function lakes(p: P): number {
  const { sin, cos } = Math; let deep = -99;
  for (const q of CASTLES.length === 3 ? twins(p) : [p]) { const x = q.x + 2.6 * sin(q.x * 0.06 + q.z * 0.083) + 1.2 * sin(q.z * 0.23 - q.x * 0.12), z = q.z + 2.6 * sin(q.x * 0.077 - q.z * 0.052) + 1.2 * sin(q.x * 0.24 + q.z * 0.09), rag = 0.1 * cos(q.x * 0.29 + q.z * 0.16) + 0.08 * cos(q.x * 0.12 - q.z * 0.33); for (const l of LAKES) deep = Math.max(deep, along(l, x, z, rag)[0]); }
  return -deep * 0.95;
}
function isles(p: P): number {
  const { sin, cos } = Math, x = p.x + 2.4 * sin(p.x * 0.07 + p.z * 0.083) + 1.1 * sin(p.z * 0.23 - p.x * 0.12), z = p.z + 2.4 * sin(p.x * 0.077 - p.z * 0.062) + 1.1 * sin(p.x * 0.24 + p.z * 0.09), rag = 0.07 * cos(p.x * 0.19 + p.z * 0.13) + 0.04 * cos(p.x * 0.12 - p.z * 0.33);
  let deep = -99; for (const l of ISLES) deep = Math.max(deep, along(l, x, z, rag)[0]); return deep * 0.95;
}
/** Distance to the river bank: negative means water. */
export function bank(p: P): number {
  if (MAP === 'bells') {
    // The inlets end within 154 m and never reach 47 m sideways, including
    // bank noise. Leave room for the full 28 m relief blend before culling.
    const x = Math.abs(p.x), z = Math.abs(p.z);
    if (x > 188 || z > 188 || (x > 80 && z > 80)) return 99;
  }
  if (!river) return ISLES.length ? isles(p) : LAKES.length ? lakes(p) : 99;
  if (cross) { const r = Math.hypot(p.x, p.z); return Math.min(Math.abs(r - cross), Math.max(cross - r, Math.min(arm(p.x, p.z), arm(p.z, p.x)))) - RIVER_W; }
  const { u, v } = toUV(p);
  let d = Infinity;
  for (let k = -3; k <= 3; k++) {
    const uu = u + k * 2, b = bend(uu), w = split(uu);
    d = Math.min(d, Math.hypot(uu - u, v - b - w), Math.hypot(uu - u, v - b + w));
  }
  return d - RIVER_W;
}
export interface Bridge extends P { rot: number; len: number; w: number }
const bridge = (u: number, v: number): Bridge => ({ ...fromUV(u, v), rot: Math.atan2(0.6, 0.8), len: 17, w: 6 });
export let BRIDGES: Bridge[] = [];
/** Position along (l) and across (c) a bridge. */
export function onBridge(p: P, pad = 0): { b: Bridge; l: number; c: number } | null {
  for (const b of BRIDGES) {
    const dx = p.x - b.x, dz = p.z - b.z, reach = (b.len + b.w) / 2 + 2 * pad;
    if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
    const s = Math.sin(b.rot), k = Math.cos(b.rot), l = dx * s + dz * k, c = dx * k - dz * s;
    if (Math.abs(l) < b.len / 2 + pad && Math.abs(c) < b.w / 2 + pad) return { b, l, c };
  }
  return null;
}

/**
 * Heights made by hand: the land around the line `path` is `h` metres high, as far as the `r` of its points says, and rises by `peak` more towards the
 * middle. The edge falls as a crag that nobody climbs, except along ramps about `w` metres wide each way, which start `from` metres from the
 * middle in the direction `rot` and go down over `run` metres.
 */
export interface Mound { path: (P & { r: number })[]; h: number; peak: number; ramps: { rot: number; w: number; from: number; run: number }[] }
export let MOUNDS: Mound[] = [];
const ease = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
/** A mound with a high middle and no way up is a mountain: one body with a crest, spurs that run down from it and gullies between them. */
const mountain = (m: Mound) => m.peak >= 3 && !m.ramps.length;
function massif(m: Mound, x: number, z: number): number {
  const { sin, abs, hypot, min, max } = Math; let y = 0;
  // Most ridges are one segment. Neither the projected foot nor its
  // interpolated radius can extend beyond the wider endpoint plus roughness.
  if (m.path.length <= 2) {
    const a = m.path[0], b = m.path[1] ?? a;
    const r = (max(a.r, b.r) + 2.5 + m.h * .2) * 1.101;
    if (x < min(a.x, b.x) - r || x > max(a.x, b.x) + r ||
        z < min(a.z, b.z) - r || z > max(a.z, b.z) + r) return 0;
  }
  // Creases of the rock, sharp along the spurs. They are the same after half a turn.
  const spur = 1 - abs(sin(x * 0.115 + z * 0.07 + 1.1 * sin(z * 0.06 - x * 0.035))), side = 1 - abs(sin(z * 0.135 - x * 0.06 + 1.2 * sin(x * 0.07 + z * 0.03))), fine = 1 - abs(sin(x * 0.29 - z * 0.21 + 1.4 * sin(z * 0.13 + x * 0.08)));
  // Horns and notches along the crest: two sets of creases that cross, so that a point stands up where both are high.
  const horn = (1 - abs(sin(x * 0.26 + z * 0.17 + 0.9 * sin(z * 0.11)))) * (1 - abs(sin(z * 0.24 - x * 0.19 + 0.9 * sin(x * 0.12)))), chip = 1 - abs(sin(x * 0.47 + z * 0.39 + sin(z * 0.23 - x * 0.17)));
  const rough = spur * 0.45 + side * 0.35 + fine * 0.2, n = m.path.length;
  for (let i = 0; i < max(1, n - 1); i++) {
    const a = m.path[i], b = m.path[min(i + 1, n - 1)], vx = b.x - a.x, vz = b.z - a.z, l = vx * vx + vz * vz, t = l ? max(0, min(1, ((x - a.x) * vx + (z - a.z) * vz) / l)) : 0, foot = a.r + (b.r - a.r) * t + 2.5 + m.h * 0.2;
    const up = 1 - hypot(x - a.x - vx * t, z - a.z - vz * t) / (foot * (0.82 + 0.28 * rough)); if (up <= 0) continue;
    // Narrow ends stay low, so the crest climbs from there to the summits.
    const top = min(m.h + m.peak, foot * (m.peak < 5 ? 1.3 : min(1.12, 0.68 + foot * 0.018)));
    y = max(y, top * (up * (0.72 + 0.28 * up)) * (0.60 + 0.56 * rough) + min(1, up * 2.2) * (top * 0.21 * (horn - 0.22) + 1.5 * (chip - 0.36)));
  }
  return y;
}
/** Height of the mounds at a point. Nature draws no straight lines, so everything is bent; the bends are the same after half a turn. */
export function mound(p: P): number { return relief(p, false); }
/** The same heights with their edges broken into ledges, as they are seen. The rules ask for the plain slope: nobody walks on a ledge. */
export function ledges(p: P): number { return relief(p, true); }
function relief(p: P, broken: boolean): number {
  if (MAP === 'bells') return bellRidge(p);
  return CASTLES.length > 2 ? Math.max(...twins(p).map((q) => heap(q, broken))) : heap(p, broken);
}
/** Where an edge breaks into ledges, from 0 to 1. In between it is a plain rocky slope. The same after half a turn, being a product of two odd waves. */
const shelved = (x: number, z: number) => ease((Math.sin(x * 0.071 + z * 0.043) * Math.sin(z * 0.063 - x * 0.027) - 0.02) / 0.2);
/** The same for a place on the land. */
export function shelf(p: P): number { let best = -1, k = 0; for (const q of CASTLES.length > 2 ? twins(p) : [p]) { const y = heap(q), [x, z] = bent(q); if (y > best) { best = y; k = shelved(x, z); } } return k; }
/** Steps of a broken edge, from 0 to 1. Ledges are wide in one place and gone in another. */
function steps(u: number, h: number, x: number, z: number): number {
  if (u <= 0 || u >= 1) return u <= 0 ? 0 : 1; const { sin, cos, abs, floor } = Math, inside = Math.min(1, 5 * u * (1 - u));
  // The plain slope has ribs and hollows of its own.
  const rib = (1 - abs(sin(x * 0.17 + z * 0.12 + sin(z * 0.08)))) * 0.6 + (1 - abs(sin(z * 0.31 - x * 0.23))) * 0.4, plain = Math.max(0, Math.min(1, ease(u) + (rib - 0.4) * 0.3 * inside)), much = shelved(x, z);
  if (much <= 0) return plain;
  const n = Math.max(2, Math.round(h / 3.6)), wander = 0.62 * sin(x * 0.09 + z * 0.02) * sin(z * 0.08) + 0.2 * cos(x * 0.21 + z * 0.18), s = Math.max(0, Math.min(n - 0.001, u * n + wander * inside)), i = floor(s);
  return plain * (1 - much) + (much * (i + ease((s - i) / 0.42))) / n;
}
const bent = (p: P): [number, number] => [p.x + 5 * Math.sin(p.x * 0.05 + p.z * 0.073) + 2.2 * Math.sin(p.z * 0.19 - p.x * 0.11), p.z + 5 * Math.sin(p.x * 0.067 - p.z * 0.045) + 2.2 * Math.sin(p.x * 0.21 + p.z * 0.09)];
function heap(p: P, broken = false): number {
  if(MAP==='eagles')return Math.max(eyrie(p,broken),Math.abs(p.z)>80 && Math.abs(p.x)<60 ? alp(p) : 0);
  let y = 0; const { sin, cos } = Math, [x, z] = bent(p), rag = 0.1 * cos(p.x * 0.31 + p.z * 0.17) + 0.09 * cos(p.x * 0.13 - p.z * 0.37) + 0.05 * cos(p.x * 0.71 - p.z * 0.53);
  for (const m of MOUNDS) {
    if (mountain(m)) { y = Math.max(y, massif(m, x, z)); continue; }
    const FALL = m.h < 12 ? 2.6 + m.h * 0.68 : 6.4 + m.h * 0.28, n = m.path.length, [deep, wide] = along(m.path, x, z, rag), inset = Math.min(3.4, wide * 0.3), u = 1 - (inset - deep) / FALL;
    const far = Math.max(0, ...m.ramps.map((q) => q.from + q.run)); if (deep < -FALL && !m.ramps.length) continue; let k = broken ? steps(u, m.h, x, z) : ease(u);
    if (far) { const cx = m.path.reduce((s, q) => s + q.x, 0) / n, cz = m.path.reduce((s, q) => s + q.z, 0) / n; for (const q of m.ramps) { const s = sin(q.rot), c = cos(q.rot), l = (x - cx) * s + (z - cz) * c, o = Math.abs((x - cx) * c - (z - cz) * s); if (l > 0) { const down = Math.max(0, Math.min(1, 1 - (l - q.from) / q.run)); k = Math.max(k, down * (1 - ease((o - q.w - 5 * (1 - down)) / (FALL + 2)))); } } }
    y = Math.max(y, m.h * k + (deep > 0 ? m.peak * ease(deep / wide) * (0.8 + 2 * rag) : 0));
  }
  return y;
}
/** Height of the mountains alone. */
export function alp(p: P): number {
  if (MAP === 'bells') return bellRidge(p);
  if (MAP==="eagles" && (Math.abs(p.z)<=80 || Math.abs(p.x)>=60))return 0;
  if (!MOUNDS.some(mountain)) return 0; let y = 0;
  for (const q of CASTLES.length > 2 ? twins(p) : [p]) { const [x, z] = bent(q); for (const m of MOUNDS) if (mountain(m)) y = Math.max(y, massif(m, x, z)); }
  return y;
}
/** Too steep to walk: the face of a mound, and a mountain all the way up from its foot. */
export function crag(p: P): boolean {
  if (!MOUNDS.length) return false; if (alp(p) > 2.2) return true; const e = 0.6, x = mound({ x: p.x + e, z: p.z }) - mound({ x: p.x - e, z: p.z }), z = mound({ x: p.x, z: p.z + e }) - mound({ x: p.x, z: p.z - e }); return Math.hypot(x, z) > 0.75 * 2 * e;
}

/** Regions of the valley. They differ in looks only, so both sides play the same map. */
export type Biome = 'meadow' | 'snow' | 'desert' | 'swamp' | 'autumn' | 'blossom' | 'heath';
export let LANDS: (P & { b: Biome })[] = [];
/** The land at a point, with wavy borders. */
const wavy = (p: P): P => ({ x: p.x + 9 * Math.sin(p.z * 0.085) + 3 * Math.sin(p.z * 0.31), z: p.z + 9 * Math.sin(p.x * 0.077 + 1) + 3 * Math.sin(p.x * 0.29) });
export function biomeAt(p: P): Biome {
  const q = wavy(p); let best: Biome = 'meadow', d = Infinity;
  for (const l of LANDS) { const e = (l.x - q.x) ** 2 + (l.z - q.z) ** 2; if (e < d) { d = e; best = l.b; } } return best;
}
/** The land at a point, the nearest other land, and about how many metres it is to the border between them. */
export function borderAt(p: P): { b: Biome; next: Biome; m: number } {
  const q = wavy(p); if (!LANDS.length) return { b: 'meadow', next: 'meadow', m: Infinity }; let a = LANDS[0], o = a, d = Infinity, e = Infinity;
  for (const l of LANDS) { const x = l.x - q.x, z = l.z - q.z, k = x * x + z * z; if (k < d) { if (a.b !== l.b) { o = a; e = d; } a = l; d = k; } else if (k < e && l.b !== a.b) { o = l; e = k; } }
  return { b: a.b, next: o.b, m: e === Infinity ? e : (e - d) / (2 * dist(a, o)) };
}
export type Grove = 'oak' | 'autumn' | 'birch' | 'blossom' | 'snow' | 'palm' | 'dead' | 'pine';
export interface Forest extends P { r: number; grove: Grove }
export let FORESTS: Forest[] = [];
export const forestAt = (p: P) => FORESTS.findIndex((f) => dist(f, p) < f.r);
/** The handiest forest for each side, as an index into SITES. */
export let NEAR_WOOD: readonly number[] = [0, 0];
/** Everything that can be worked: fields first, then forests. */
export let SITES: Site[] = [];

/** Point on a bridge axis, `l` metres from its middle. */
const end = (b: Bridge, l: number): P => ({ x: b.x + Math.sin(b.rot) * l, z: b.z + Math.cos(b.rot) * l });
/** Rounds a polyline with a Catmull-Rom curve. */
function curve(p: P[]): P[] {
  const out: P[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], n = Math.max(2, Math.round(dist(b, c) / 2.5));
    for (let k = 0; k < n; k++) { const t = k / n, f = (w: number, x: number, y: number, z: number) => 0.5 * (2 * x + (y - w) * t + (2 * w - 5 * x + 4 * y - z) * t * t + (3 * x - w - 3 * y + z) * t * t * t); out.push({ x: f(a.x, b.x, c.x, d.x), z: f(a.z, b.z, c.z, d.z) }); }
  }
  out.push(p[p.length - 1]); return out;
}
export let ROADS: P[][] = [];
export function roadDist(p: P): number {
  let d = Infinity;
  for (const r of ROADS) for (let i = 1; i < r.length; i++) {
    const a = r[i - 1], b = r[i], vx = b.x - a.x, vz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.z - a.z) * vz) / (vx * vx + vz * vz)));
    d = Math.min(d, Math.hypot(p.x - a.x - t * vx, p.z - a.z - t * vz));
  }
  return d;
}

/** Where roads enter a village. */
export let GATES: (P & { hamlet: number; rot: number })[] = [];
/** The low wall around the two villages on dry land. */
const wall = (p: P) => !OPEN && HAMLETS.some((h, k) => k !== ISLE && Math.abs(dist(h, p) - VILLAGE_R[k]) < 0.75) && GATES.every((g) => dist(g, p) > 3.4);
export const villageAt = (p: P) => HAMLETS.findIndex((h, k) => dist(h, p) < VILLAGE_R[k]);

export let LAMPS: P[] = [];

/** Places with a story. The first four are shrines, the last two are dens of trolls. */
export type Wonder = 'oak' | 'pyramid' | 'dragon' | 'beacon' | 'hut' | 'ice' | 'mill' | 'fountain' | 'well';
export let WONDERS: (P & { kind: Wonder })[] = [];
export let SHRINES: P[] = [];
export let DENS: P[] = [];
/** Wolves live here, three to a pack. In the realm every pack has a lair that can be torn down. */
export let PACKS: P[] = [];

export function solid(p: P): boolean {
  if (Math.abs(p.x) > W / 2 - 4 || Math.abs(p.z) > H / 2 - 4) return true;
  if (onBridge(p, 0.2)) return !onBridge(p, -0.4) && bank(p) < 0.8;
  if (bank(p) < 0.6 || crag(p)) return true;
  if (MAP==='eagles'){
    // The lip and the ledges flanking each spring occupy the top of the cliff.
    const x=136-Math.abs(p.x),z=p.x<0?p.z:-p.z;
    if(x+z>74 && x+z<108 && Math.abs(x-z)<8)return true;
  }
  for (let s = 0; s < CASTLES.length; s++) {
    const l = toCastle(s as Side, p), ax = Math.abs(l.x), az = Math.abs(l.z);
    if (!OPEN && ax < 11 && az < 11 && (ax > 8.4 || az > 8.4) && !(l.z > 0 && ax < 2)) return true;
    if (ax < 4.8 && l.z < -1.5 && l.z > -9) return true;
  }
  if (wall(p)) return true;
  for (const q of WONDERS) if (dist(q, p) < 4.6) return true;
  for (const q of RUINS) if (dist(q, p) > 5 && dist(q, p) < 7 && Math.sin(Math.atan2(p.z - q.z, p.x - q.x) * 8) > 0.35) return true;
  // Houses of the realm can be torn down, so the simulation keeps track of them.
  if (!OPEN) for (const h of HOUSES) {
    const dx = p.x - h.x, dz = p.z - h.z, s = Math.sin(h.rot), k = Math.cos(h.rot);
    if (Math.abs(dx * k - dz * s) < h.w / 2 + 0.7 && Math.abs(dx * s + dz * k) < h.d / 2 + 0.7) return true;
  }
  return false;
}

// ---------- the two lands ----------
const both = <T extends P>(q: T[]): T[] => [...q, ...q.map((v) => ({ ...v, ...mirror(v) }))];
/** Everything that follows from castles, villages, forests and roads. The order matters: each step looks at the ones before. */
function finish(half: House[], roads: P[][], whole = false) {
  HOUSES = whole ? half : [...half, ...half.map((h) => ({ ...h, ...mirror(h), rot: h.rot + Math.PI }))];
  HOUSE_OF = HOUSES.map((h) => HAMLETS.map((q, i) => [dist(q, h), i]).sort((a, b) => a[0] - b[0])[0][1]);
  SITES = [...FIELDS, ...FORESTS.map((f): Site => ({ x: f.x, z: f.z, r: f.r, kind: 'forest', rich: false, w: 0, d: 0, rot: 0 }))];
  ROADS = whole ? roads : [...roads, ...roads.map((r) => r.map(mirror))]; GATES = [];
  if (!OPEN) HAMLETS.forEach((h, k) => {
    for (const road of ROADS) for (let i = 1; i < road.length; i++) {
      const a = road[i - 1], b = road[i], da = dist(a, h) - VILLAGE_R[k], db = dist(b, h) - VILLAGE_R[k]; if (da * db > 0) continue;
      const t = da / (da - db || 1), p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      if (GATES.every((g) => dist(g, p) > 5)) GATES.push({ ...p, hamlet: k, rot: Math.atan2(p.x - h.x, p.z - h.z) });
    }
  });
  // A lamp every now and then beside the roads.
  const L: P[] = [];
  for (const road of roads) for (let i = 9; i < road.length - 3; i += 11) { const a = road[i], b = road[i + 1], d = dist(a, b) || 1, s = i % 2 ? 3.3 : -3.3, p = { x: a.x + ((b.z - a.z) / d) * s, z: a.z - ((b.x - a.x) / d) * s }; if (bank(p) > 2 && HOMES.every((h) => dist(p, h) > 9) && !FIELDS.some((q) => inSite(q, p, 1)) && GATES.every((g) => dist(g, p) > 5) && roadDist(p) > 2.6 && [...L, ...L.map(mirror)].every((l) => dist(l, p) > 9)) L.push(p); }
  LAMPS = whole ? L : [...L, ...L.map(mirror)];
}
function valley() {
  W = 384; H = 288; bends = [9, 32]; isle = 30; cross = 0; ISLE = 1; ORES = []; HOME_HAMLET = [0, 2]; HOME_FIELD = [0, 2]; GRANARIES = []; ROCKS = [];
  CASTLES = [{ x: -116, z: -82, rot: 0.86 }, { x: 116, z: 82, rot: 0.86 + Math.PI }]; HOMES = [gate(0, 24), gate(1, 24)];
  // Seven villages: one near each castle, the island, one farther out on each bank, and one at each far end of the river.
  HAMLETS = [{ x: -46, z: -64 }, { x: 0, z: 0 }, { x: 46, z: 64 }, { x: 34, z: -75 }, { x: -34, z: 75 }, { x: 94, z: -120 }, { x: -94, z: 120 }]; VILLAGE_R = [17, 16, 17, 15, 15, 15, 15];
  const near = field(-121, -32, 19, 15, 0.12, false), rich = field(3, -55, 19, 12, -0.1, true), far = field(60, -128, 19, 12, 0.08, true);
  FIELDS = [near, rich, { ...near, ...mirror(near) }, { ...rich, ...mirror(rich) }, far, { ...far, ...mirror(far) }]; RUINS = [{ x: -68, z: -96 }, { x: 68, z: 96 }];
  BRIDGES = [bridge(0, -30), bridge(0, 30), bridge(-82, bend(-82)), bridge(82, bend(82)), bridge(-150, bend(-150)), bridge(150, bend(150))];
  LANDS = [
    { x: -96, z: -66, b: 'meadow' }, { x: -38, z: -58, b: 'meadow' }, { x: -106, z: 6, b: 'autumn' }, { x: -70, z: 18, b: 'autumn' }, { x: 0, z: 0, b: 'blossom' }, { x: 24, z: -36, b: 'blossom' }, { x: -24, z: 38, b: 'blossom' },
    { x: 40, z: -84, b: 'snow' }, { x: 84, z: -92, b: 'snow' }, { x: 126, z: -70, b: 'snow' }, { x: 100, z: 62, b: 'desert' }, { x: 106, z: 4, b: 'desert' }, { x: 60, z: 20, b: 'desert' }, { x: 48, z: 70, b: 'desert' }, { x: -44, z: 84, b: 'swamp' }, { x: -100, z: 76, b: 'swamp' }, { x: 6, z: 84, b: 'autumn' },
    // The outer ring.
    { x: -160, z: -118, b: 'heath' }, { x: -172, z: -60, b: 'heath' }, { x: -64, z: -128, b: 'heath' }, { x: 14, z: -126, b: 'snow' }, { x: 96, z: -124, b: 'snow' }, { x: 164, z: -110, b: 'snow' }, { x: 168, z: -40, b: 'heath' },
    { x: 166, z: 30, b: 'desert' }, { x: 160, z: 112, b: 'desert' }, { x: 64, z: 126, b: 'blossom' }, { x: -20, z: 126, b: 'autumn' }, { x: -96, z: 124, b: 'swamp' }, { x: -164, z: 104, b: 'swamp' }, { x: -168, z: 34, b: 'autumn' }, { x: -168, z: -10, b: 'meadow' },
  ];
  const F: (P & { r: number })[] = [
    { x: -128, z: 24, r: 13 }, { x: -80, z: -12, r: 14 }, { x: -14, z: -93, r: 11 }, { x: 80, z: -92, r: 14 }, { x: 28, z: -42, r: 11 }, { x: -126, z: 64, r: 12 },
    { x: -160, z: -22, r: 14 }, { x: -62, z: -126, r: 13 }, { x: 18, z: -124, r: 12 }, { x: -160, z: -92, r: 13 },
  ];
  const G: [Grove, Grove][] = [['birch', 'palm'], ['autumn', 'palm'], ['oak', 'autumn'], ['snow', 'dead'], ['blossom', 'blossom'], ['dead', 'snow'], ['oak', 'palm'], ['pine', 'blossom'], ['snow', 'autumn'], ['pine', 'palm']];
  FORESTS = [...F.map((f, i) => ({ ...f, grove: G[i][0] })), ...F.map((f, i) => ({ ...mirror(f), r: f.r, grove: G[i][1] }))];
  NEAR_WOOD = [FIELDS.length + 1, FIELDS.length + F.length + 1];
  WONDERS = [{ x: -76, z: -36, kind: 'oak' }, { x: 76, z: 36, kind: 'pyramid' }, { x: 128, z: -127, kind: 'dragon' }, { x: -128, z: 127, kind: 'beacon' }, { x: -104, z: 56, kind: 'hut' }, { x: 104, z: -56, kind: 'ice' }];
  SHRINES = WONDERS.slice(0, 4); DENS = [{ x: -96, z: 60 }, { x: 96, z: -60 }]; PACKS = [{ x: 6, z: -97 }, { x: -6, z: 97 }, { x: -130, z: -2 }, { x: 130, z: 2 }, { x: 162, z: -92 }, { x: -162, z: 92 }];
  const half: House[] = [
    round(HAMLETS[0], -44, 12.2, 1), round(HAMLETS[0], -90, 12.4, 3), round(HAMLETS[0], -137, 12.2, 1), round(HAMLETS[0], 117, 12, 3),
    round(HAMLETS[1], -65, 12.6, 1), round(HAMLETS[1], -9, 12.6, 3),
    round(HAMLETS[3], -62, 10.6, 3), round(HAMLETS[3], -118, 10.6, 1), round(HAMLETS[3], 100, 10.6, 1),
    round(HAMLETS[5], -52, 10.6, 1), round(HAMLETS[5], -112, 10.6, 3), round(HAMLETS[5], 108, 10.6, 3),
    { x: -46.5, z: 6.7, rot: -2.5, w: 6.6, d: 5.6, kind: 1, mill: 'water' },
    { x: -134, z: -48, rot: 0.9, w: 5, d: 5, kind: 2, mill: 'wind' },
  ];
  const b0 = BRIDGES[0], b2 = BRIDGES[2], b4 = BRIDGES[4];
  const roads: P[][] = [
    [gate(0, 6), gate(0, 14), HOMES[0], { x: -70, z: -60 }, HAMLETS[0], { x: -38, z: -50 }, end(b0, -10), end(b0, 10), { x: -8, z: -11 }, HAMLETS[1]],
    [HOMES[0], { x: -101, z: -46 }, { x: -103, z: -18 }, { x: -103, z: 6 }, { x: -93, z: 27 }, end(b2, -11), end(b2, 10), { x: -52, z: 67 }, HAMLETS[4]],
    [HAMLETS[0], { x: -28, z: -69 }, { x: -8, z: -73 }, { x: 14, z: -77 }, HAMLETS[3]],
    [HAMLETS[3], { x: 50, z: -80 }, { x: 60, z: -106 }, { x: 78, z: -117 }, HAMLETS[5]],
    [{ x: -93, z: 27 }, { x: -106, z: 42 }, { x: -126, z: 45 }, { x: -145, z: 54 }, { x: -148, z: 74 }, { x: -136, z: 87 }, end(b4, -11), end(b4, 10), HAMLETS[6]],
  ].map(curve);
  finish(half, roads);
}
/** Wide and open: room to build, one river, eight villages, lairs that can be torn down. Every kind of land has its place. */
function realm() {
  // Both keeps face the camera, so nobody plays behind his own castle.
  W = 480; H = 360; bends = [13, 46]; isle = 0; cross = 0; ISLE = -1; HOME_HAMLET = [0, 4]; HOME_FIELD = [0, 2]; RUINS = []; SHRINES = [];
  // Landmarks to find the way by, at the far edges where they take no room from anybody.
  WONDERS = [{ x: -220, z: 106, kind: 'beacon' }, { x: 220, z: -106, kind: 'oak' }, { x: -52, z: -160, kind: 'dragon' }, { x: 52, z: 160, kind: 'hut' }, { x: -222, z: -60, kind: 'oak' }, { x: 222, z: 60, kind: 'pyramid' }]; DENS = [];
  CASTLES = [{ x: -140, z: -96, rot: 0 }, { x: 140, z: 96, rot: 0 }]; HOMES = [gate(0, 7), gate(1, 7)]; GRANARIES = both([{ x: -120, z: -100 }]);
  // First the villages of the north-west bank, then their twins across the river.
  HAMLETS = both([{ x: -84, z: -28 }, { x: -206, z: -6 }, { x: -20, z: -116 }, { x: 92, z: -146 }]); VILLAGE_R = HAMLETS.map(() => 15);
  FIELDS = both([field(-54, -10, 18, 12, 0.1, false), field(124, -160, 20, 12, 0, false)]).map((f) => ({ ...f }));
  BRIDGES = [0, -105, 105, -210, 210].map((u) => ({ ...bridge(u, bend(u)), w: 8, len: 18 }));
  LANDS = [
    { x: -140, z: -96, b: 'meadow' }, { x: -104, z: -70, b: 'meadow' }, { x: -190, z: -100, b: 'meadow' }, { x: -160, z: -150, b: 'meadow' }, { x: -90, z: -120, b: 'meadow' }, { x: -84, z: -24, b: 'heath' }, { x: -40, z: -50, b: 'heath' }, { x: -206, z: -10, b: 'autumn' }, { x: -196, z: 40, b: 'autumn' }, { x: -150, z: 0, b: 'autumn' }, { x: -130, z: 60, b: 'autumn' },
    { x: -20, z: -120, b: 'snow' }, { x: 40, z: -130, b: 'snow' }, { x: 100, z: -150, b: 'snow' }, { x: 60, z: -80, b: 'snow' }, { x: -20, z: -165, b: 'snow' }, { x: 0, z: 0, b: 'blossom' }, { x: 40, z: -24, b: 'blossom' }, { x: -40, z: 24, b: 'blossom' }, { x: 200, z: -140, b: 'heath' }, { x: 150, z: -70, b: 'heath' }, { x: 206, z: -30, b: 'heath' }, { x: 206, z: 30, b: 'desert' },
    { x: 140, z: 96, b: 'desert' }, { x: 104, z: 70, b: 'desert' }, { x: 190, z: 100, b: 'desert' }, { x: 160, z: 150, b: 'desert' }, { x: 84, z: 26, b: 'desert' }, { x: 84, z: 130, b: 'desert' }, { x: 20, z: 116, b: 'swamp' }, { x: -40, z: 130, b: 'swamp' }, { x: 30, z: 165, b: 'swamp' }, { x: -96, z: 150, b: 'swamp' }, { x: 14, z: 48, b: 'blossom' }, { x: 66, z: 84, b: 'desert' }, { x: -60, z: 80, b: 'swamp' }, { x: -200, z: 140, b: 'autumn' },
  ];
  const F: (P & { r: number })[] = [{ x: -132, z: -154, r: 13 }, { x: -210, z: -146, r: 14 }, { x: -214, z: 34, r: 13 }, { x: 10, z: -146, r: 13 }, { x: 46, z: -88, r: 12 }, { x: -150, z: 38, r: 12 }], G: [Grove, Grove][] = [['oak', 'palm'], ['birch', 'palm'], ['autumn', 'pine'], ['snow', 'dead'], ['snow', 'blossom'], ['autumn', 'palm']];
  FORESTS = [...F.map((f, i) => ({ ...f, grove: G[i][0] })), ...F.map((f, i) => ({ ...mirror(f), r: f.r, grove: G[i][1] }))]; NEAR_WOOD = [FIELDS.length, FIELDS.length + F.length];
  ROCKS = both([{ x: -192, z: -84 }, { x: -148, z: -8 }, { x: 60, z: -112 }]); ORES = both([{ x: -188, z: -60, rich: false }, { x: -32, z: 32, rich: true }]);
  PACKS = both([{ x: -58, z: -88 }, { x: -168, z: 84 }, { x: 24, z: -58 }]);
  const roads = [
    [{ x: -140, z: -46 }, { x: -122, z: -36 }, HAMLETS[0], { x: -48, z: -26 }, end(BRIDGES[0], -12), end(BRIDGES[0], 10)],
    [{ x: -158, z: -48 }, { x: -184, z: -36 }, HAMLETS[1], { x: -196, z: 22 }, { x: -190, z: 66 }, end(BRIDGES[3], -12), end(BRIDGES[3], 10)],
    [{ x: -84, z: -108 }, { x: -52, z: -112 }, HAMLETS[2], { x: 24, z: -118 }, { x: 60, z: -134 }, HAMLETS[3], { x: 124, z: -138 }, end(BRIDGES[4], -12), end(BRIDGES[4], 10)],
    [HAMLETS[0], { x: -96, z: 6 }, end(BRIDGES[1], -12), end(BRIDGES[1], 10)],
  ].map(curve);
  // No two villages are built alike, so the houses are the one thing here without a twin across the river.
  const all = [...roads, ...roads.map((r) => r.map(mirror))]; finish(HAMLETS.flatMap((h, k) => settle(h, k, all)), all, true); LAMPS = [];
}

/** A few spots of other lands in one large region. */
function mostly(b: Biome, spots: (P & { b: Biome })[]) {
  LANDS = spots.slice(); const X = W / 2 + 40, Z = H / 2 + 40, S = 52;
  for (let x = -X; x <= X; x += (2 * X) / Math.round((2 * X) / S)) for (let z = -Z; z <= Z; z += (2 * Z) / Math.round((2 * Z) / S)) if (spots.every((q) => Math.hypot(q.x - x, q.z - z) > 34)) LANDS.push({ x, z, b });
}
/** What the lands of one biome for two have in common: no river, both keeps face the camera, everything has a twin. */
function plain(w: number, h: number, keep: P) {
  W = w; H = h; river = false; MOUNDS = []; isle = 0; cross = 0; ISLE = -1; RUINS = []; SHRINES = []; DENS = []; BRIDGES = [];
  CASTLES = [{ ...keep, rot: 0 }, { ...mirror(keep), rot: 0 }]; HOMES = [gate(0, 7), gate(1, 7)]; GRANARIES = both([{ x: keep.x + 20, z: keep.z - 4 }]);
}
const groves = (F: [number, number, number, Grove, Grove][]) => { FORESTS = [...F.map(([x, z, r, grove]) => ({ x, z, r, grove })), ...F.map(([x, z, r, , grove]) => ({ x: -x, z: -z, r, grove }))]; NEAR_WOOD = [FIELDS.length, FIELDS.length + F.length]; };
/** Two citadels above a saddle, with a steep central approach and two winding flank roads.
 * The local x-axis points at the enemy. Keep the centre lines identical to the painted roads. */
function bendPass(d:number, side:number) {
  const t=ease((d-48)/94);
  return side>0 ? 14*Math.sin(6.28*t)*(.8+.24*Math.cos(4*t)) : -11*Math.sin(6.28*t)+5*Math.sin(9.42*t);
}
function eyrie(p:P, broken:boolean) {
  const sign=p.x<0?1:-1, x=136+sign*p.x,z=sign*p.z,d=Math.hypot(x,z);
  if(d<54)return 22;
  if(d>139)return 0;
  // Broad spurs and recesses shape the skyline. Keep the spring at its original lip.
  const spring=ease((Math.abs(x-z)+Math.max(0,60-x-z)-7)/20);
  const spur=5+7*Math.sin(x*.071-z*.04)+5*Math.cos(z*.102+x*.031)+3*Math.sin(z*.2+x*.05);
  const edge=65+3*Math.sin(x*.14+z*.09)+1.8*Math.sin(x*.25-z*.18)+spring*spur*ease((x+74)/24);
  const u=(Math.max(54,edge-4)+14-d)/14;
  let y=22*(broken?steps(u,22,x,z):ease(u));
  const ramp=(along:number,offset:number,width:number)=>{
    if(along<40 || along>132 || Math.abs(offset)>width+22)return;
    const skirt=14+5*Math.sin(along*.13+Math.sign(offset)*1.6)+3*Math.cos(along*.24);
    if(Math.abs(offset)>width+skirt)return;
    const t=ease((along-65)/67);
    y=Math.max(y,22*(1-t)*(1-ease((Math.abs(offset)-width)/skirt)));
  };
  // The northern spur dies away farther down the pass. A notch splits the opposite rim.
  if(x>56 && x<114 && Math.abs(z)<43){
    const north=z<0, end=north?114:105;
    const toe=12+3*Math.sin(x*.163+Math.sign(z))+1.2*Math.cos(.32*x);
    const outer=35+4*Math.sin(x*.21+z*.13)+3*Math.cos(.16*x);
    const u=Math.min((Math.abs(z)-toe)/8,(outer-Math.abs(z))/8,(x-56)/15,(end-x)/16);
    const h=north ? 28+6*Math.cos((x-86)*.17)+3*Math.cos(.31*x+.17*z)
      : 27+6*Math.sin((x-79)*.2)+2*Math.cos(.3*x-.18*z);
    y=Math.max(y,h*(broken?steps(u,h,x,z):ease(u)));
  }
  ramp(x,z,8.5);
  ramp(Math.abs(z),x-bendPass(Math.abs(z),Math.sign(z)),9);
  return y;
}
function eagles(){
  plain(480,352,{x:-136,z:0});
  // Match the second gate to the rotated roads and resource sites.
  CASTLES[1].rot=Math.PI; HOMES[1]=gate(1,7);
  HOME_HAMLET=[0,2]; HOME_FIELD=[0,1];
  MOUNDS=[...CASTLES.map(c=>({path:[{...c,r:65}],h:22,peak:0,ramps:[]})),
    ...[1,-1].map(k=>({path:[{x:12*k,z:163*k,r:22},{x:-6*k,z:136*k,r:17},{x:8*k,z:116*k,r:7}],h:12,peak:23,ramps:[]}))];
  const lake=[{x:-79,z:57,r:13},{x:-61,z:66,r:9},{x:-44,z:56,r:6},{x:-23,z:58,r:4}];
  LAKES=[lake,lake.map(p=>({...p,...mirror(p)}))];
  HAMLETS=both([{x:-66,z:-111},{x:-29,z:92}]);VILLAGE_R=HAMLETS.map(()=>15);
  FIELDS=both([field(-102,-26,18,12,.12,false)]);
  groves([[-177,-24,12,'pine','pine'],[-183,83,14,'pine','pine'],[-44,-144,10,'pine','pine'],[-54,-49,10,'pine','pine']]);
  ROCKS=both([{x:-161,z:39},{x:-66,z:106}]);
  ORES=both([{x:-113,z:-43,rich:false},{x:-22,z:31,rich:true}]);
  PACKS=both([{x:-188,z:-118},{x:-85,z:138}]);
  WONDERS=both([{x:-203,z:138,kind:'beacon' as const}]);
  mostly('heath',both([{x:-136,z:0,b:'meadow'},{x:-160,z:26,b:'meadow'},{x:-60,z:65,b:'autumn'},
    {x:-96,z:42,b:'meadow'},{x:-102,z:-31,b:'meadow'},{x:-140,z:-54,b:'meadow'},
    {x:-40,z:18,b:'heath'},{x:0,z:138,b:'snow'},{x:-60,z:-110,b:'meadow'}]));
  const flank=(k:number)=>Array.from({length:24},(_,i)=>({x:-136+bendPass(42+i*4,k),z:k*(42+i*4)}));
  const roads=[flank(1),flank(-1),curve([{x:-136,z:-134},{x:-96,z:-130},HAMLETS[0],{x:-40,z:-93},{x:29,z:-92}]),
    curve([{x:-136,z:134},{x:-106,z:115},{x:-72,z:90},HAMLETS[1],{x:-7,z:74},{x:0,z:0}])];
  const all=[[{x:-100,z:0},{x:100,z:0}],...roads,...roads.map(r=>r.map(mirror))];
  finish(HAMLETS.flatMap((h,k)=>settle(h,k,all)),all,true); LAMPS=[];
}

/** Snow, and a pass between two ridges. Whoever holds the height in the middle, with its stone, shoots down on both ways through. */
function pass() {
  plain(440, 320, { x: -144, z: -52 }); HOME_HAMLET = [0, 3]; HOME_FIELD = [0, 1];
  MOUNDS = [{ path: [{ x: -9, z: -5, r: 20 }, { x: 0, z: 0, r: 25 }, { x: 9, z: 5, r: 20 }], h: 10, peak: 0, ramps: [{ rot: -Math.PI / 2, w: 8, from: 28, run: 36 }, { rot: Math.PI / 2, w: 8, from: 28, run: 36 }] },
    // Two mountains, broad at the coast and thin where the pass begins, each with a spur; and a few lonely crags.
    ...[1, -1].flatMap((k): Mound[] => [[[34, -186, 19], [26, -160, 22], [21, -136, 24], [6, -112, 13], [-6, -94, 6]], [[24, -140, 13], [48, -128, 7]], [[-32, -66, 5], [-26, -62, 4]], [[-104, 92, 5], [-111, 87, 4]]].map((line, i) => ({ path: line.map(([x, z, r]) => ({ x: x * k, z: z * k, r })), h: [9, 6, 5, 5][i], peak: [22, 9, 3, 3][i], ramps: [] })))];
  HAMLETS = both([{ x: -88, z: 16 }, { x: -76, z: -112 }, { x: -64, z: 108 }]); VILLAGE_R = HAMLETS.map(() => 15);
  FIELDS = both([field(-98, 48, 18, 12, 0.1, false)]);
  groves([[-136, -112, 13, 'pine', 'snow'], [-198, -122, 13, 'snow', 'pine'], [-44, -140, 11, 'snow', 'snow'], [-98, 134, 12, 'birch', 'birch'], [-196, 40, 12, 'pine', 'snow']]);
  ROCKS = [{ x: 0, z: 0 }]; ORES = both([{ x: -192, z: -16, rich: false }, { x: -12, z: 40, rich: true }]); PACKS = both([{ x: -160, z: 104 }, { x: -34, z: 74 }]);
  WONDERS = [{ x: -204, z: 142, kind: 'beacon' }, { x: 204, z: -142, kind: 'dragon' }];
  mostly('snow', both([{ x: -92, z: 20, b: 'meadow' }, { x: -58, z: 38, b: 'meadow' }, { x: -34, z: 62, b: 'meadow' }, { x: -104, z: 50, b: 'meadow' }, { x: -66, z: 92, b: 'meadow' },
    // Larches turn gold where the valley climbs into the snow, and the wind keeps a bare moor by the western ore.
    { x: -98, z: 136, b: 'autumn' }, { x: -132, z: 122, b: 'autumn' }, { x: -70, z: 134, b: 'autumn' }, { x: -198, z: 36, b: 'heath' }, { x: -194, z: -14, b: 'heath' }, { x: 14, z: 62, b: 'snow' }, { x: -22, z: 24, b: 'snow' }, { x: -140, z: 64, b: 'snow' }, { x: -118, z: -10, b: 'snow' }, { x: -66, z: -10, b: 'snow' }]));
  const roads = [
    [{ x: -118, z: -2 }, HAMLETS[0], { x: -56, z: 34 }, { x: -20, z: 50 }, { x: 24, z: 56 }, { x: 66, z: 52 }, { x: 100, z: 44 }], [{ x: -66, z: -52 }, { x: -76, z: -84 }, HAMLETS[1]], [{ x: -56, z: 34 }, { x: -62, z: 72 }, HAMLETS[2]],
  ].map(curve), all = [...roads, ...roads.map((r) => r.map(mirror))]; finish(HAMLETS.flatMap((h, k) => settle(h, k, all)), all, true); LAMPS = [];
}
/** Flat farmland, crowds of wild flowers and grazing herds between two castles that stand almost at each other's gates. Little room, one village in the middle, war from the first minute. */
function balk() {
  plain(336, 272, { x: -72, z: -20 }); HOME_HAMLET = [0, 2]; HOME_FIELD = [0, 2];
  HAMLETS = [...both([{ x: -18, z: -92 }, { x: -122, z: 66 }]), { x: 0, z: 0 }]; VILLAGE_R = HAMLETS.map(() => 15);
  FIELDS = both([field(-96, 92, 18, 12, 0.1, false), field(14, -30, 16, 11, 0, false)]);
  groves([[-64, -84, 13, 'oak', 'autumn'], [-136, -88, 13, 'blossom', 'blossom'], [-30, 110, 12, 'autumn', 'birch']]);
  ROCKS = both([{ x: -76, z: 66 }]); ORES = both([{ x: -120, z: 12, rich: false }, { x: -20, z: 80, rich: true }]); PACKS = both([{ x: -146, z: 108 }]);
  WONDERS = [{ x: 26, z: -62, kind: 'mill' }, { x: -26, z: 62, kind: 'mill' }, { x: -152, z: -120, kind: 'oak' }, { x: 152, z: 120, kind: 'oak' }];
  mostly('meadow', both([{ x: -122, z: 70, b: 'autumn' }, { x: -90, z: 104, b: 'autumn' }, { x: -34, z: 116, b: 'autumn' }, { x: -150, z: 30, b: 'autumn' }, { x: -20, z: -110, b: 'heath' }, { x: 6, z: -128, b: 'heath' }, { x: -50, z: -122, b: 'heath' }, { x: -136, z: -92, b: 'blossom' }, { x: -150, z: -58, b: 'blossom' }, { x: -104, z: -118, b: 'blossom' }, { x: -112, z: -74, b: 'blossom' }]));
  const roads = [[{ x: -30, z: 34 }, { x: -20, z: 14 }, HAMLETS[4]], [HAMLETS[4], { x: -8, z: -40 }, HAMLETS[0]], [{ x: -58, z: 34 }, { x: -92, z: 44 }, HAMLETS[1]]].map(curve), all = [...roads, ...roads.map((r) => r.map(mirror))];
  finish(HAMLETS.flatMap((h, k) => settle(h, k, all)), all, true); LAMPS = [];
}

/** Nothing here is fair, and nobody lives here but the two. One keep sits in a gorge with stone, three ways in and hardly any room; the other has a wide height, much timber and no stone at all. */
function gorge() {
  W = 424; H = 336; river = false; isle = 0; cross = 0; ISLE = -1; RUINS = []; SHRINES = []; DENS = []; BRIDGES = []; HAMLETS = []; VILLAGE_R = []; HOME_HAMLET = []; HOME_FIELD = []; FIELDS = []; SPREAD = [0.86, 1.25];
  CASTLES = [{ x: -120, z: -12, rot: 0 }, { x: 104, z: 8, rot: 0 }]; HOMES = [gate(0, 7), gate(1, 7)]; GRANARIES = [{ x: -100, z: -16 }, { x: 84, z: 12 }];
  const wall = (h: number, peak: number, ...path: [number, number, number][]): Mound => ({ path: path.map(([x, z, r]) => ({ x, z, r })), h, peak, ramps: [] });
  MOUNDS = [wall(10, 18, [-226, -100, 22], [-172, -92, 17], [-126, -98, 21], [-84, -86, 14], [-52, -72, 9]), wall(10, 15, [-226, 70, 17], [-196, 62, 15], [-166, 58, 10]), wall(9, 14, [-108, 62, 15], [-72, 50, 10]), wall(7, 9, [-116, 74, 14], [-104, 104, 11], [-112, 128, 7]), wall(7, 5, [-30, -20, 5], [-24, -11, 4]),
    { path: [{ x: 104, z: 8, r: 86 }, { x: 116, z: 10, r: 86 }], h: 11, peak: 0, ramps: [{ rot: -Math.PI / 2, w: 16, from: 98, run: 44 }, { rot: Math.PI, w: 15, from: 98, run: 42 }, { rot: -0.55, w: 15, from: 98, run: 42 }] }];
  FORESTS = [{ x: -162, z: -54, r: 11, grove: 'autumn' }, { x: 112, z: 70, r: 14, grove: 'pine' }, { x: 164, z: 40, r: 13, grove: 'birch' }, { x: -44, z: -128, r: 13, grove: 'pine' }, { x: -48, z: 116, r: 13, grove: 'autumn' }]; NEAR_WOOD = [0, 1];
  ROCKS = [{ x: -172, z: 6 }, { x: -76, z: -50 }, { x: -20, z: 66 }]; ORES = [{ x: -122, z: -64, rich: false }, { x: 130, z: -50, rich: false }, { x: -4, z: -84, rich: true }, { x: 8, z: 118, rich: true }];
  PACKS = [{ x: 12, z: -130 }, { x: -178, z: 118 }]; WONDERS = [{ x: -178, z: -140, kind: 'beacon' }];
  mostly('heath', [...[[-120, -12], [-168, -20], [-76, -14], [-150, 24], [-160, -58], [-100, 26], [-44, 10], [-60, 104], [-90, -48], [-24, 132]].map(([x, z]) => ({ x, z, b: 'autumn' as const })),
    // The height has pasture on its far side, and a strip of it runs down the northern ramp.
    ...[[160, 34], [166, -14], [136, 62], [138, -44], [104, -104]].map(([x, z]) => ({ x, z, b: 'meadow' as const }))]);
  finish([], [[{ x: -112, z: 20 }, { x: -84, z: 18 }, { x: -58, z: 4 }, { x: -44, z: 14 }, { x: -20, z: 14 }, { x: 4, z: 10 }, { x: 32, z: 8 }], [{ x: -20, z: 14 }, { x: -22, z: 44 }, { x: -36, z: 80 }], [{ x: -44, z: 14 }, { x: -46, z: -30 }, { x: -20, z: -58 }, { x: 40, z: -112 }, { x: 98, z: -128 }, { x: 104, z: -92 }], [{ x: -120, z: 24 }, { x: -134, z: 58 }, { x: -142, z: 104 }, { x: -124, z: 142 }, { x: -88, z: 150 }, { x: -20, z: 142 }, { x: 36, z: 126 }, { x: 58, z: 84 }]].map(curve), true); LAMPS = [];
}

/** The four corners, in the order in which kingdoms sit around the middle: neighbours in this list are neighbours on the map. */
const CORNERS = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const;
const four = <T extends P>(q: T[]): T[] => q.flatMap((v) => CORNERS.map(([a, b]) => ({ ...v, x: v.x * a, z: v.z * b })));
/** A square land for three or four kingdoms: rivers cross in the middle, every corner is a reflection of the first. */
function square(open: boolean) {
  W = H = open ? 500 : 400; cross = 30; isle = 0; ISLE = open ? -1 : 4; RUINS = []; HOME_HAMLET = [0, 1, 2, 3]; HOME_FIELD = [0, 1, 2, 3];
  const across = (t: number): Bridge => ({ x: t, z: sway(t), rot: 0, len: 18, w: open ? 8 : 6 }), along = (t: number): Bridge => ({ x: sway(t), z: t, rot: Math.PI / 2, len: 18, w: open ? 8 : 6 }), d = cross * Math.SQRT1_2;
  const ring = CORNERS.map(([a, b]): Bridge => ({ x: -d * a, z: -d * b, rot: Math.atan2(a, b), len: 17, w: open ? 8 : 6 })), at = open ? [-82, -196, -100, -190] : [-126, -126, -146, -146];
  BRIDGES = [...ring, ...[...new Set([at[0], at[1], -at[0], -at[1]])].map(across), ...[...new Set([at[2], at[3], -at[2], -at[3]])].map(along)];
  // Open castles stand on corners of the building grid, or no plan of walls would fit around them.
  CASTLES = CORNERS.map(([a, b]) => (open ? { x: -148 * a, z: -144 * b, rot: 0 } : { x: -130 * a, z: -130 * b, rot: Math.atan2(a, b) })); HOMES = CASTLES.map((_, s) => gate(s as Side, open ? 7 : 24));
  GRANARIES = open ? four([{ x: -128, z: -148 }]) : []; ROCKS = open ? [...four([{ x: -202, z: -134 }, { x: -158, z: -54 }]), { x: 0, z: 0 }] : []; ORES = open ? four([{ x: -196, z: -112, rich: false }, { x: -26, z: -70, rich: true }]) : [];
  HAMLETS = open ? four([{ x: -92, z: -78 }, { x: -44, z: -190 }]) : [...four([{ x: -68, z: -66 }]), { x: 0, z: 0 }, ...four([{ x: -38, z: -146 }])]; VILLAGE_R = HAMLETS.map((_, i) => (i === ISLE ? 16 : 15));
  const f = (x: number, z: number, w: number, dd: number, rich: boolean) => four([field(x, z, w, dd, 0, rich)]);
  FIELDS = open ? f(-58, -52, 18, 12, false) : [...f(-152, -66, 19, 15, false), ...f(-34, -102, 19, 12, true)];
  const kinds: [Biome, Grove[]][] = [['meadow', ['oak', 'birch', 'oak', 'autumn', 'pine']], ['snow', ['snow', 'pine', 'snow', 'dead', 'snow']], ['desert', ['palm', 'palm', 'oak', 'palm', 'birch']], ['autumn', ['autumn', 'birch', 'autumn', 'pine', 'autumn']]], q = open ? 1 : 0.8;
  FORESTS = (open ? [[-142, -204, 13], [-218, -206, 13], [-222, -80, 12], [-112, -30, 12], [-44, -226, 12]] : [[-66, -128, 13], [-104, -32, 13], [-92, -178, 12], [-178, -102, 12]]).flatMap(([x, z, r], i) => CORNERS.map(([a, b], c) => ({ x: x * a, z: z * b, r, grove: kinds[c][1][i] })));
  NEAR_WOOD = [0, 1, 2, 3].map((s) => FIELDS.length + s);
  LANDS = [{ x: 0, z: 0, b: 'blossom' }, ...CORNERS.flatMap(([a, b]): (P & { b: Biome })[] => [{ x: -34 * a, z: -34 * b, b: 'blossom' }]), { x: 0, z: -110 * q, b: 'heath' }, { x: -130 * q, z: 0, b: 'heath' }, { x: 120 * q, z: 0, b: 'swamp' }, { x: 0, z: 120 * q, b: 'swamp' }, { x: 210 * q, z: 0, b: 'heath' }, { x: 0, z: 214 * q, b: 'swamp' }, ...CORNERS.flatMap(([a, b], c) => [[-150, -146], [-92, -78], [-214, -206], [-214, -62], [-64, -196], [-110, -40]].map(([x, z]) => ({ x: x * a * q, z: z * b * q, b: kinds[c][0] })))];
  const story: Wonder[] = ['oak', 'beacon', 'pyramid', 'dragon']; WONDERS = CORNERS.map(([a, b], c) => ({ x: (open ? -232 : -160) * a, z: (open ? -234 : -30) * b, kind: story[c] })); SHRINES = open ? [] : WONDERS.slice();
  if (!open) WONDERS.push(...CORNERS.map(([a, b], c) => ({ x: -176 * a, z: -176 * b, kind: (['hut', 'ice'] as const)[c % 2] }))); DENS = open ? [] : four([{ x: -164, z: -172 }]); PACKS = four(open ? [{ x: -58, z: -128 }, { x: -150, z: -20 }] : [{ x: -32, z: -64 }]);
  const roads = CORNERS.flatMap(([a, b], s) => {
    const p = (x: number, z: number): P => ({ x: x * a, z: z * b }), A = HAMLETS[s], B = HAMLETS[(open ? 4 : 5) + s], to = (g: Bridge, l: number) => [end(g, -l), end(g, l)].sort((u, v) => dist(u, B) - dist(v, B)), near = (g: Bridge) => [end(g, -12), end(g, 12)].sort((u, v) => dist(u, CASTLES[s]) - dist(v, CASTLES[s])), over = (t: number) => ({ ...across(t * a) }), up = (t: number) => ({ ...along(t * b) }), mid = near(ring[s]);
    return (open ? [
      [p(-140, -98), p(-114, -90), A, p(-52, -70), mid[0], mid[1]], [A, p(-84, -44), near(over(at[0]))[0], end(over(at[0]), 0)], [p(-176, -98), p(-192, -60), near(over(at[1]))[0], end(over(at[1]), 0)], [p(-100, -176), p(-72, -182), B, to(up(at[3]), 12)[0], end(up(at[3]), 0)], [A, p(-52, -96), to(up(at[2]), 12)[0], end(up(at[2]), 0)],
    ] : [
      [gate(s as Side, 6), gate(s as Side, 14), HOMES[s], p(-88, -84), A, p(-46, -48), mid[0], mid[1], p(-9, -10), HAMLETS[ISLE]], [HOMES[s], p(-124, -84), p(-130, -48), near(over(at[0]))[0], end(over(at[0]), 0)], [A, p(-52, -92), p(-50, -122), B, to(up(at[2]), 12)[0], end(up(at[2]), 0)],
    ]);
  }).map(curve);
  // In the small land houses stand around each square, away from the roads; the first corner decides for all four.
  const away = (h: P, r: number) => Math.min(...roads.map((t) => Math.min(...t.map((v) => dist(v, h))))) > r, houses = (c: P, r: number, n: number) => { const out: number[] = []; for (const room of [6.2, 5, 4]) for (let g = 0; g < 36 && out.length < n; g++) { const deg = g * 10 + 5, h = round(c, deg, r, 1); if (away(h, room) && out.every((o) => Math.abs(((deg - o + 540) % 360) - 180) > 58)) out.push(deg); } return out; };
  const list: House[] = []; for (let i = 0; i < HAMLETS.length; i++) { if (i === ISLE) { houses(HAMLETS[i], 12.6, 3).forEach((g, k) => list.push(round(HAMLETS[i], g, 12.6, k % 2 ? 1 : 3))); continue; } const j = i > ISLE && ISLE >= 0 ? i - ISLE - 1 : i % 4, base = i - j, r = 10.6, [a, b] = CORNERS[j]; houses(HAMLETS[base], r, 4).forEach((g, k) => { const t = (g * Math.PI) / 180; list.push(round(HAMLETS[i], (Math.atan2(Math.sin(t) * b, Math.cos(t) * a) * 180) / Math.PI, r, k % 2 ? 1 : 3)); }); }
  finish(open ? HAMLETS.flatMap((h, k) => settle(h, k, roads)) : list, roads, true); if (open) LAMPS = [];
}

/** What the lands of one biome for three or four kingdoms have in common. The first castle decides for all, and things near a castle keep their place in its plan. */
function realms(w: number, h: number, keeps: P[], south = 0) {
  W = w; H = h; hub = south; river = false; MOUNDS = []; LAKES = []; isle = 0; cross = 0; ISLE = -1; RUINS = []; SHRINES = []; DENS = []; BRIDGES = [];
  CASTLES = keeps.map((q) => ({ ...q, rot: 0 })); HOMES = CASTLES.map((_, s) => gate(s as Side, 7)); GRANARIES = seat(20, -4); HOME_HAMLET = HOME_FIELD = CASTLES.map((_, s) => s);
}
/** A place given in metres from each castle, as its builders see it: the rivals come from +x and +z. */
const seat = (x: number, z: number): P[] => CASTLES.map((c) => ({ x: c.x + (c.x > 0 ? -x : x), z: c.z + (c.z > 0 ? -z : z) }));
/** Everything once for each kingdom, turned with it. */
const each = <T extends P>(q: T[]): T[] => q.flatMap((v) => twins(v).map((t, k) => ({ ...v, ...t, ...('rot' in v ? { rot: (v as unknown as { rot: number }).rot + (CASTLES.length === 3 ? [0, 1, -1][k] * (Math.PI * 2) / 3 : 0) } : {}) })));
/** `near` forests stand where the lumber camps of each castle expect them. */
const woods = (near: number, all: [number, number, number, Grove][], kinds: Grove[]) => { FORESTS = [...seat(8, -62).map((p, s) => ({ ...p, r: near, grove: kinds[s % kinds.length] })), ...all.flatMap(([x, z, r, grove]) => each([{ x, z, r, grove }]))]; NEAR_WOOD = CASTLES.map((_, s) => FIELDS.length + s); };
/** Lays the roads for every kingdom and builds the villages beside them. */
function people(roads: P[][]) {
  const all = roads.map(curve).flatMap((r) => { const t = r.map(twins); return CASTLES.map((_, k) => t.map((q) => q[k])); }); finish(HAMLETS.flatMap((h, k) => settle(h, k, all)), all, true); LAMPS = [];
}
const TRIO: P[] = [{ x: 0, z: -128 }, { x: -144, z: 124 }, { x: 144, z: 124 }];
const rel = (x: number, z: number): P => ({ x, z: hub + z });
/** Hardly any land. Each kingdom has an island of its own, just large enough for a castle; the timber stands on islands between neighbours, and the only village and the only good stone on the one in the middle. Whoever holds the bridges holds everything. */
function mire() {
  realms(460, 430, TRIO, 40); SPREAD = [0.9, 0.9, 0.9, 0.9]; HOME_HAMLET = CASTLES.map(() => 0);
  const shift = (x: number, z: number, r: number) => seat(x, z).map((q) => ({ ...q, r })), home = [shift(-6, 2, 69), shift(2, -46, 47)];
  ISLES = [...CASTLES.map((_, s) => home.map((q) => q[s])), ...twins(rel(83, -84)).map((q, k) => [{ ...q, r: 27 }, { ...twins(rel(100, -58))[k], r: 37 }, { ...twins(rel(114, -30))[k], r: 27 }]), [{ x: 0, z: hub, r: 53 }]];
  // Two bridges from every castle, one from every wood to the middle.
  const way = (a: P, b: P, w: number): Bridge[] => twins(a).map((p, k) => {
    // From the deepest water, each end reaches just as far as the shore.
    const q = twins(b)[k], l = dist(p, q), at = (t: number) => ({ x: p.x + ((q.x - p.x) * t) / l, z: p.z + ((q.z - p.z) * t) / l }); let s = 0; for (let t = 0; t < l; t++) if (bank(at(t)) < bank(at(s))) s = t; let e = s; while (bank(at(s)) < 1.6) s -= 0.5; while (bank(at(e)) < 1.6) e += 0.5;
    return { ...at((s + e) / 2), rot: Math.atan2(q.x - p.x, q.z - p.z), len: e - s, w };
  });
  BRIDGES = [...way(rel(37, -127), rel(67, -100), 8), ...way(rel(-37, -127), rel(-67, -100), 8), ...way(rel(42, -24.5), rel(70, -40.5), 9)];
  HAMLETS = [{ x: 0, z: hub }]; VILLAGE_R = [15]; FIELDS = each([field(12, hub - 35, 14, 9, 0.2, false)]);
  woods(12, [[104, hub - 79, 11, 'dead'], [120, hub - 53, 11, 'dead']], ['autumn', 'birch', 'autumn']);
  ROCKS = each([rel(-12, -34)]); ORES = [...seat(32, -50).map((q) => ({ ...q, rich: false })), ...each([{ ...rel(116, -26), rich: true }])]; PACKS = []; WONDERS = [];
  mostly('swamp', [...[...seat(0, 0), ...seat(36, 20), ...seat(34, -34), ...seat(0, 44), ...seat(4, -72)].map((q) => ({ ...q, b: 'autumn' as const })), ...[...seat(-36, 20), ...seat(-30, -34), ...seat(-52, -6)].map((q) => ({ ...q, b: 'heath' as const })), ...[[0, 0], [22, -14], [-22, -14], [0, 24], [0, -30], [28, 16], [-28, 16]].map(([x, z]) => ({ ...rel(x, z), b: 'meadow' as const }))]);
  people([[rel(20, -140), rel(37, -127), rel(67, -100), rel(80, -80), rel(84, -58), rel(70, -40.5), rel(37, -21.5), rel(20, -12), rel(0, 0)], [rel(-20, -140), rel(-37, -127), rel(-67, -100), rel(-80, -80), rel(-84, -58)]]);
}
/** Orchards in bloom around one rich town. Its four quarters stand wall to wall, so whoever holds one looks into the windows of the others. */
function market() {
  realms(440, 440, CORNERS.map(([a, b]) => ({ x: -132 * a, z: -128 * b })));
  HAMLETS = each([{ x: -58, z: -178 }, { x: -28, z: -28 }, { x: -186, z: -40 }]); VILLAGE_R = HAMLETS.map(() => 15); FIELDS = each([field(-40, -84, 17, 11, 0, false), field(-92, -36, 11, 17, 0, false)]);
  woods(13, [[-72, -62, 10, 'blossom'], [-20, -130, 11, 'blossom']], ['oak', 'autumn']);
  // No kingdom has everything. Two corners have the stone, the other two have more timber, so there is something to trade and to fight for.
  const rich = (p: P[]) => [p[0], p[2]], poor = (p: P[]) => [p[1], p[3]]; ROCKS = [...rich(seat(-52, 12)), ...rich(seat(-8, 88))]; FORESTS.push(...poor(seat(-54, 18)).map((p) => ({ ...p, r: 11, grove: 'autumn' as const })), ...poor(seat(-6, 88)).map((p) => ({ ...p, r: 10, grove: 'birch' as const })));
  ORES = [...seat(-34, -60).map((q) => ({ ...q, rich: false })), ...each([{ x: 20, z: -74, rich: true }])]; PACKS = each([{ x: -204, z: -84 }]); WONDERS = [{ x: 0, z: 0, kind: 'fountain' }];
  // Lavender grows between the quarters.
  mostly('blossom', [...each([{ x: -188, z: -22 }, { x: -22, z: -120 }]).map((q) => ({ ...q, b: 'heath' as const })), ...[[0, 0], [40, 0], [0, 40], [-40, -10], [-10, -44], [-44, 40], [36, -36]].flatMap(([x, z]) => seat(x, z).map((q, k) => ({ ...q, b: k % 2 ? 'autumn' as const : 'meadow' as const })))]);
  people([[{ x: -96, z: -84 }, { x: -62, z: -76 }, { x: -50, z: -52 }, { x: -28, z: -28 }, { x: -9, z: -9 }], [{ x: -86, z: -140 }, { x: -68, z: -156 }, { x: -58, z: -178 }, { x: -24, z: -180 }, { x: 0, z: -178 }], [{ x: -132, z: -84 }, { x: -158, z: -62 }, { x: -186, z: -40 }, { x: -188, z: -16 }, { x: -186, z: 0 }], [{ x: -28, z: -28 }, { x: -8, z: -50 }, { x: 0, z: -90 }, { x: 0, z: -178 }]]);
}

const line = (...q: [number, number, number][]) => q.map(([x, z, r]) => ({ ...rel(x, z), r }));

// Only the northwest quarter needs sampling. Reject distant spurs before
// evaluating the ridges of the rock, including the widest foot in the box.
function ridge(h: number, peak: number, ...points: [number, number, number][]) {
  const path = points.map(([x, z, r]) => ({ x, z, r }));
  const radius = (r: number) => 1.1 * (r + 2.5 + h * 0.2); // massif with maximum roughness
  const min = (k: keyof P) => Math.min(...path.map(p => p[k] - radius(p.r)));
  const max = (k: keyof P) => Math.max(...path.map(p => p[k] + radius(p.r)));
  return { path, h, peak, ramps: [], left: min('x'), right: max('x'), top: min('z'), bottom: max('z') };
}
const BELL_RIDGES = [
  ridge(12, 23, [-219, -137, 12], [-193, -172, 25], [-177, -210, 14]),
  ridge(6, 9, [-101, -218, 15], [-79, -207, 10], [-61, -192, 6]),
  ridge(4, 8, [-220, -81, 11], [-202, -65, 7]),
  ridge(5, 7, [-56, -125, 7], [-51, -116, 5]),
];
function bellRidge(p: P): number {
  const [x, z] = bent({ x: -Math.abs(p.x), z: -Math.abs(p.z) });
  let y = 0;
  for (const m of BELL_RIDGES) if (x >= m.left && x <= m.right && z >= m.top && z <= m.bottom) y = Math.max(y, massif(m, x, z));
  return y;
}

/** Four flooded valleys meet at the old bell tower. The bridges connect the
 * iron headlands. A second, much wider way around each inlet leads through
 * a timber village equidistant from the two neighbouring keeps. */
function bells() {
  realms(448, 448, CORNERS.map(([a, b]) => ({ x: -124 * a, z: -124 * b })));
  const arms = [
    line([0, 32, 13], [0, 68, 8], [-3, 92, 12], [12, 118, 18], [2, 134, 13], [-20, 141, 6]),
    line([32, 0, 18], [72, 0, 8], [99, 6, 14], [121, -5, 18], [135, -24, 10], [141, -35, 6]),
  ];
  LAKES = [line([0, 0, 44]), ...arms, ...arms.map(r => r.map(p => ({ ...mirror(p), r: p.r })))];
  BRIDGES = both([{ x: 0, z: -68, rot: Math.PI / 2, len: 24, w: 10 }, { x: -72, z: 0, rot: 0, len: 28, w: 10 }]);
  MOUNDS = BELL_RIDGES;
  HAMLETS = [...four([{ x: -68, z: -68 }]), ...both([{ x: 0, z: -180 }, { x: -180, z: 0 }])];
  VILLAGE_R = HAMLETS.map(() => 15);
  FIELDS = four([field(-44, -94, 16, 11, 0, false)]);
  woods(13, [[-96, -40, 11, 'birch'], [-40, -201, 13, 'pine'], [-202, -38, 12, 'autumn']], ['birch', 'autumn']);
  ROCKS = [...seat(-52, 16), ...four([{ x: -190, z: -82 }])];
  ORES = [...seat(34, -56).map((q) => ({ ...q, rich: false })), ...four([{ x: -44, z: -44, rich: true }])];
  PACKS = four([{ x: -210, z: -105 }]); WONDERS = [];
  mostly('autumn', four([
    { x: -120, z: -122, b: 'meadow' }, { x: -156, z: -102, b: 'meadow' }, { x: -76, z: -76, b: 'meadow' },
    { x: -38, z: -38, b: 'heath' }, { x: -182, z: -177, b: 'heath' }, { x: -195, z: -136, b: 'heath' },
    { x: -56, z: -164, b: 'heath' }, { x: -156, z: -43, b: 'heath' },
  ]));
  const [north, west] = BRIDGES, village = HAMLETS[0];
  people([
    [{ x: -96, z: -98 }, { x: -86, z: -90 }, village],
    [village, { x: -42, z: -65 }, end(north, -19), north],
    [village, { x: -74, z: -46 }, end(west, -20), west],
    [{ x: -86, z: -143 }, { x: -58, z: -157 }, { x: -31, z: -174 }, HAMLETS[4]],
    [{ x: -145, z: -83 }, { x: -159, z: -64 }, { x: -178, z: -35 }, HAMLETS[5]],
  ]);
}

/** Red desert with table mountains. A castle has a handful of palms; the timber grows at the oases, and most of it around the great one in the middle. */
function wells() {
  realms(460, 430, TRIO, 40);
  LAKES = [line([-5, -3, 9], [6, 3, 11]), line([80, -74, 4.5])];
  const table = (h: number, ...q: [number, number, number][]): Mound => ({ path: line(...q), h, peak: 1, ramps: [] });
  MOUNDS = [table(15, [-56, -92, 9], [-68, -78, 13], [-84, -76, 8]), table(13, [104, -140, 10], [122, -132, 8]), table(10, [-26, -64, 4]), table(17, [-34, -58, 3.4]), table(12, [100, -100, 4.5])];
  HAMLETS = each([rel(48, -96), rel(121, -70)]); VILLAGE_R = HAMLETS.map(() => 15); FIELDS = each([field(14, hub - 74, 18, 12, 0.1, false)]);
  woods(9, [[0, hub - 34, 11, 'palm'], [62, hub - 60, 11, 'palm'], [84, hub - 163, 9, 'palm']], ['palm']);
  ROCKS = [...seat(-52, 12), ...each([rel(-112, -92)])]; ORES = [...seat(32, -50).map((q) => ({ ...q, rich: false })), ...each([{ ...rel(-54, -38), rich: true }])]; PACKS = each([rel(-24, -98)]); WONDERS = [...each([rel(36, -36)]).map((q) => ({ ...q, kind: 'well' as const })), { x: -190, z: -170, kind: 'pyramid' }, { x: 190, z: -170, kind: 'pyramid' }];
  mostly('desert', [{ x: 0, z: hub, b: 'meadow' }, ...each([{ ...rel(20, -26), b: 'meadow' as const }, { ...rel(66, -64), b: 'meadow' as const }, { ...rel(84, -78), b: 'meadow' as const },
    // Golden steppe under the table mountains, between the bare sand and the green.
    { ...rel(-66, -84), b: 'autumn' as const }, { ...rel(-104, -88), b: 'autumn' as const }, { ...rel(-40, -58), b: 'autumn' as const },
    // Behind every castle the desert is in flower on one hand, and the steppe comes back on the other.
    ...[[-46, -212], [-78, -194]].map(([x, z]) => ({ ...rel(x, z), b: 'heath' as const })), ...[[62, -196], [84, -168]].map(([x, z]) => ({ ...rel(x, z), b: 'autumn' as const }))])]);
  people([[rel(12, -124), rel(30, -112), rel(48, -96), rel(84, -96), rel(121, -70)], [rel(121, -70), rel(92, -44), rel(58, -40), rel(24, -14)]]);
}

/** A little valley in bloom, half as large as the others. The river parts around one village, and there is timber and stone for everybody but no iron at all: a war of bows, spears and bombs. */
function cherry() {
  plain(296, 244, { x: -84, z: -52 }); river = true; bends = [4, 30]; isle = 25; SPREAD = [0.875, 0.875]; HOME_HAMLET = [0, 1]; HOME_FIELD = [0, 1];
  HAMLETS = [...both([{ x: -12, z: -88 }]), { x: 0, z: 0 }]; VILLAGE_R = HAMLETS.map(() => 15); FIELDS = both([field(20, -98, 15, 11, 0.1, false)]);
  // Two short bridges lead over the island, a longer way round crosses once at either end.
  BRIDGES = both([{ ...bridge(0, -25), w: 8, len: 18 }, { ...bridge(80, bend(80)), w: 8, len: 18 }]);
  groves([[-72, -109, 11, 'blossom', 'blossom'], [-126, 46, 12, 'birch', 'oak'], [64, -100, 11, 'blossom', 'blossom']]);
  ROCKS = both([{ x: -132, z: -16 }, { x: -66, z: 8 }]); ORES = [];
  // A terrace over the ford on each bank, with one easy way up, and mountains where the valley closes.
  const hill = (h: number, peak: number, ramps: Mound['ramps'], ...q: [number, number, number][]) => [1, -1].map((k): Mound => ({ path: q.map(([x, z, r]) => ({ x: x * k, z: z * k, r })), h, peak, ramps: ramps.map((v) => ({ ...v, rot: v.rot + (k < 0 ? Math.PI : 0) })) }));
  MOUNDS = [...hill(8, 14, [], [-150, -112, 17], [-138, -84, 9]), ...hill(6, 9, [], [-142, 84, 13], [-128, 98, 9]), ...hill(6.5, 0, [{ rot: -Math.PI / 2, w: 6, from: 12, run: 24 }], [34, -49, 13], [42, -43, 12])]; PACKS = both([{ x: 98, z: -108 }]); WONDERS = both([{ x: 38, z: -46, kind: 'mill' as const }]);
  mostly('blossom', both([{ x: -82, z: -50, b: 'meadow' }, { x: -108, z: -30, b: 'meadow' }, { x: -130, z: 34, b: 'heath' }, { x: -104, z: 60, b: 'heath' }, { x: -52, z: -62, b: 'blossom' }, { x: 40, z: -84, b: 'blossom' }]));
  const roads = [[{ x: -66, z: -28 }, { x: -42, z: -26 }, end(BRIDGES[0], -12), end(BRIDGES[0], 10), { x: 0, z: 0 }], [{ x: -50, z: -54 }, { x: -32, z: -72 }, HAMLETS[0], { x: 14, z: -78 }, { x: 42, z: -74 }, end(BRIDGES[1], -12), end(BRIDGES[1], 10)]].map(curve), all = [...roads, ...roads.map((r) => r.map(mirror))];
  finish(HAMLETS.flatMap((h, k) => settle(h, k, all)), all, true); LAMPS = [];
}
/** A small bog, red with iron. Three dry ways lead between the pools, and there is no stone anywhere: walls stay of wood, and swords are cheap. */
function fen() {
  plain(284, 224, { x: -84, z: -32 }); SPREAD = [0.875, 0.875]; HOME_HAMLET = [0, 1]; HOME_FIELD = [0, 1];
  const pool = (...q: [number, number, number][]) => [1, -1].map((k) => q.map(([x, z, r]) => ({ x: x * k, z: z * k, r })));
  LAKES = [...pool([-14, 60, 9], [4, 46, 14], [-4, 24, 8]), ...pool([-122, 58, 7], [-108, 50, 8])];
  HAMLETS = both([{ x: -64, z: 66 }]); VILLAGE_R = HAMLETS.map(() => 15); FIELDS = both([field(-92, 90, 16, 11, -0.1, false)]);
  groves([[-72, -91, 12, 'dead', 'dead'], [-126, -94, 11, 'pine', 'pine'], [52, 97, 10, 'dead', 'dead']]);
  ROCKS = []; ORES = both([{ x: -130, z: 4, rich: false }, { x: -32, z: 27, rich: true }, { x: -30, z: -87, rich: true }]); PACKS = both([{ x: -128, z: 94 }]); WONDERS = [];
  // The bog is flat, so the two rusty knolls in it see everything. The best ore lies on top of them, and an old rock wall guards the back.
  const knoll = (h: number, peak: number, ramps: Mound['ramps'], ...q: [number, number, number][]) => [1, -1].map((k): Mound => ({ path: q.map(([x, z, r]) => ({ x: x * k, z: z * k, r })), h, peak, ramps: ramps.map((v) => ({ ...v, rot: v.rot + (k < 0 ? Math.PI : 0) })) }));
  MOUNDS = [...knoll(6, 0, [{ rot: -Math.PI / 2 - 0.5, w: 6, from: 12, run: 22 }, { rot: Math.PI / 2, w: 6, from: 12, run: 22 }], [-34, 26, 13], [-30, 28, 13]), ...knoll(7, 10, [], [-142, -52, 10], [-144, -28, 8])];
  mostly('swamp', both([{ x: -82, z: -30, b: 'meadow' }, { x: -106, z: -34, b: 'meadow' }, { x: -76, z: -62, b: 'meadow' }, { x: -32, z: 22, b: 'heath' }, { x: -30, z: -86, b: 'heath' }, { x: -132, z: 6, b: 'heath' }, { x: -12, z: -6, b: 'swamp' }, { x: -62, z: 40, b: 'swamp' }, { x: -46, z: -14, b: 'swamp' }]));
  const roads = [[{ x: -66, z: -8 }, { x: -46, z: -6 }, { x: -22, z: -4 }, { x: 0, z: 0 }], [{ x: -80, z: 14 }, { x: -72, z: 38 }, HAMLETS[0], { x: -36, z: 80 }, { x: -8, z: 84 }, { x: 22, z: 80 }, { x: 40, z: 60 }, { x: 64, z: 40 }]].map(curve), all = [...roads, ...roads.map((r) => r.map(mirror))];
  finish(HAMLETS.flatMap((h, k) => settle(h, k, all)), all, true); LAMPS = [];
}

const grab = () => ({ W, H, CASTLES, HOMES, GRANARIES, HAMLETS, ISLE, FIELDS, RUINS, VILLAGE_R, HOUSES, bends, isle, BRIDGES, LANDS, FORESTS, NEAR_WOOD, SITES, ROADS, GATES, LAMPS, WONDERS, SHRINES, DENS, PACKS, ROCKS, ORES, OUTCROPS, cross, river, MOUNDS, LAKES, ISLES, hub, SPREAD, OPEN, HOME_HAMLET, HOME_FIELD, HOUSE_OF });
const known = new Map<MapId, ReturnType<typeof grab>>(), followers: (() => void)[] = [];
/** Makes a land the current one. Costs nothing when it already is. */
export function useMap(id: MapId): MapId {
  if (id === MAP && known.has(id)) return id; MAP = id; const m = known.get(id);
  if (m) ({ W, H, CASTLES, HOMES, GRANARIES, HAMLETS, ISLE, FIELDS, RUINS, VILLAGE_R, HOUSES, bends, isle, BRIDGES, LANDS, FORESTS, NEAR_WOOD, SITES, ROADS, GATES, LAMPS, WONDERS, SHRINES, DENS, PACKS, ROCKS, ORES, OUTCROPS, cross, river, MOUNDS, LAKES, ISLES, hub, SPREAD, OPEN, HOME_HAMLET, HOME_FIELD, HOUSE_OF } = m);
  else { OPEN = id !== 'valley' && id !== 'glen'; river = true; MOUNDS = []; LAKES = []; ISLES = []; hub = 0; SPREAD = [1, 1, 1, 1]; const more = { eagles, mire, market, wells, gorge, cherry, fen, bells } as Partial<Record<MapId, () => void>>; if (more[id]) more[id]!(); else if (id === 'valley') valley(); else if (id === 'realm') realm(); else if (id === 'pass') pass(); else if (id === 'balk') balk(); else square(OPEN); OUTCROPS = [...ROCKS, ...ORES]; known.set(id, grab()); }
  for (const f of followers) f(); return id;
}
/** Runs now and after every change of land. */
export function onMap(f: () => void) { followers.push(f); f(); }
useMap('valley');
