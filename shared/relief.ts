import { MOUNDS, alp, crag, ledges, mound, CASTLES, FIELDS, FORESTS, GRANARIES, H, HAMLETS, HOMES, HOUSES, MAP, OPEN, PACKS, ROADS, OUTCROPS, VILLAGE_R, W, WONDERS, bank, biomeAt, dist, inSite, roadDist, toUV, twins as same, type Biome, type MapId } from './map.ts';
import type { P } from './types.ts';

/*
 * How high the land lies. The page draws it and the rules read it: nothing stands on a slope, and whoever is higher fights better.
 * On the open lands the hills are symmetric like everything else that matters, so nobody gets a better one.
 */
export function rng(seed: number) {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (i: number, j: number) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
export function noise(x: number, z: number) {
  const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
}
export const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Hills are higher in the snow and flat in the swamp; the change is gradual. */
const HILL: Record<Biome, number> = { meadow: 1, autumn: 1.1, blossom: 0.7, snow: 1.45, desert: 1.25, swamp: 0.35, heath: 1.35 };

/** Small still waters of the open lands, most of them in the swamp. The land is level around them. */
export interface Pond extends P { r: number; /** Has it given way to a building? */ dry?: () => boolean }
const pools = new Map<MapId, Pond[]>();
export function ponds(): Pond[] {
  if (!OPEN) return []; let all = pools.get(MAP); if (all) return all; pools.set(MAP, (all = [])); const r = rng(515); let wet = 0, dry = 0;
  for (let i = 0; i < 6000 && wet + dry < 10; i++) {
    const p = { x: (r() - 0.5) * (W - 50), z: (r() - 0.5) * (H - 50) }, b = biomeAt(p), marsh = b === 'swamp', R = 2.7 + r() * 1.5; if (b === 'snow' || b === 'desert' || (MAP === 'wells' && b !== 'meadow') || (marsh ? wet > 5 : dry > 3)) continue;
    if (bank(p) < 9 || mound(p) > 0.2 || roadDist(p) < 7 || CASTLES.some((q) => dist(q, p) < 74) || HAMLETS.some((q) => dist(q, p) < 24) || OUTCROPS.some((q) => dist(q, p) < 16) || PACKS.some((q) => dist(q, p) < 15) || WONDERS.some((q) => dist(q, p) < 18) || FORESTS.some((q) => dist(q, p) < q.r + 7) || FIELDS.some((q) => inSite(q, p, 9)) || all.some((q) => dist(q, p) < 30) || [0, 1, 2, 3].some((k) => biomeAt({ x: p.x + Math.cos(k * 1.57) * 6, z: p.z + Math.sin(k * 1.57) * 6 }) !== b)) continue;
    all.push({ ...p, r: R }); if (marsh) wet++; else dry++;
  }
  return all;
}

/** The same place as seen by every other kingdom. */
const twins = (x: number, z: number): [number, number][] => !OPEN ? [[x, z]] : same({ x, z }).map((p) => [p.x, p.z]);
/** Kept for each land on a grid of `LV` metres that also covers the coast: how much of a hill is left near roads and buildings, times how hilly the region is. */
const LV = 2, PAD = 66, kept = new Map<MapId, { w: number; h: number; k: Float32Array; broad: Float32Array }>();
function bake() {
  const X = W / 2 + PAD, Z = H / 2 + PAD, w = Math.ceil((2 * X) / LV) + 1, h = Math.ceil((2 * Z) / LV) + 1, k = new Float32Array(w * h).fill(1), broad = new Float32Array(w * h).fill(OPEN ? 1 : 0); let on = k;
  const press = (cx: number, cz: number, r0: number, r1: number) => {
    for (const [x, z] of twins(cx, cz)) for (let j = Math.max(0, Math.floor((z - r1 + Z) / LV)); j <= Math.min(h - 1, (z + r1 + Z) / LV); j++) for (let i = Math.max(0, Math.floor((x - r1 + X) / LV)); i <= Math.min(w - 1, (x + r1 + X) / LV); i++) { const v = smooth(r0, r1, Math.hypot(i * LV - X - x, j * LV - Z - z)); if (v < on[j * w + i]) on[j * w + i] = v; }
  };
  // Include the terrain mesh jitter and interpolation margin around doorsteps.
  for (const p of WONDERS) press(p.x, p.z, 10, 18); for (const p of ROADS.flat()) press(p.x, p.z, 3, 17); for (const c of CASTLES) press(c.x, c.z, OPEN ? 64 : 17, OPEN ? 84 : 30); for (const c of GRANARIES) press(c.x, c.z, 8, 16); for (const c of OUTCROPS) press(c.x, c.z, 8, 15); for (const p of HOMES) press(p.x, p.z, 15, 25);
  HAMLETS.forEach((p, i) => press(p.x, p.z, VILLAGE_R[i] + 4, VILLAGE_R[i] + 13)); for (const q of FIELDS) press(q.x, q.z, q.r, q.r + 9); for (const p of HOUSES) press(p.x, p.z, 5, 12); for (const q of ponds()) press(q.x, q.z, q.r + 2, q.r + 10);
  // Tops and ramps made by hand are smooth, so that there is room to build on them.
  for (const m of MOUNDS) for (const q of m.path) { const r = m.ramps.length ? 50 : q.r + 2; press(q.x, q.z, r, r + 12); }
  // A hill never leans on a cliff: it runs out before the foot, so the rock stands clear.
  const cliffs: P[] = []; if (OPEN && MOUNDS.length) for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) { const p = { x: i * LV - X, z: j * LV - Z }; if (crag(p) && alp(p) < 0.1) cliffs.push(p); }
  for (const p of cliffs) press(p.x, p.z, 5, 20);
  // Broad hills need a longer way down to whatever must lie level. Roads simply climb them.
  if (OPEN) {
    on = broad; for (const p of cliffs) press(p.x, p.z, 9, 44); for (const c of CASTLES) press(c.x, c.z, 72, 110); for (const p of HOMES) press(p.x, p.z, 15, 45); HAMLETS.forEach((p, i) => press(p.x, p.z, VILLAGE_R[i] + 5, VILLAGE_R[i] + 32)); for (const p of [...HOUSES, ...WONDERS]) press(p.x, p.z, 8, 34);
    for (const q of FIELDS) press(q.x, q.z, q.r + 2, q.r + 30); for (const p of OUTCROPS) press(p.x, p.z, 9, 34); for (const q of ponds()) press(q.x, q.z, q.r + 3, q.r + 28); for (const m of MOUNDS) for (const q of m.path) { const r = m.ramps.length ? 62 : q.r + 2; press(q.x, q.z, r, r + 28); }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) broad[j * w + i] *= smooth(3, 28, bank({ x: i * LV - X, z: j * LV - Z }));
  }
  // Regions change slowly, so they are asked for every fourth of these squares and blended in between.
  const S = 4, sw = Math.ceil(w / S) + 2, sh = Math.ceil(h / S) + 2, rough = new Float32Array(sw * sh);
  for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) { const all = twins(i * S * LV - X, j * S * LV - Z); let s = 0; for (const [x, z] of all) for (const [a, b] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]]) s += HILL[biomeAt({ x: x + a, z: z + b })]; rough[j * sw + i] = s / 5 / all.length; }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const u = Math.floor(i / S), v = Math.floor(j / S), f = i / S - u, g = j / S - v, a = v * sw + u; const r = (rough[a] * (1 - f) + rough[a + 1] * f) * (1 - g) + (rough[a + sw] * (1 - f) + rough[a + sw + 1] * f) * g; k[j * w + i] *= r; broad[j * w + i] *= r; }
  // The coarse squares do not mirror each other exactly, so the two halves are evened out.
  if (OPEN && CASTLES.length !== 3) for (let a = 0, b = w * h - 1; a < b; a++, b--) { k[a] = k[b] = (k[a] + k[b]) / 2; broad[a] = broad[b] = (broad[a] + broad[b]) / 2; }
  // Four kingdoms also mirror from left to right.
  if (OPEN && CASTLES.length === 4) for (const q of [k, broad]) for (let j = 0; j < h; j++) for (let i = 0; i < w >> 1; i++) { const a = j * w + i, b = j * w + w - 1 - i; q[a] = q[b] = (q[a] + q[b]) / 2; }
  const out = { w, h, k, broad }; kept.set(MAP, out); return out;
}
/** Height of the land itself, without banks, beaches and bridges. */
export const lift = (x: number, z: number): number => rolling(x, z) + (MOUNDS.length ? ledges({ x, z }) : 0);
function rolling(x: number, z: number): number {
  const { w, h, k, broad } = kept.get(MAP) ?? bake(), u = Math.max(0, Math.min(w - 1.001, (x + W / 2 + PAD) / LV)), v = Math.max(0, Math.min(h - 1.001, (z + H / 2 + PAD) / LV)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = j * w + i;
  const at = (q: Float32Array) => (q[a] * (1 - f) + q[a + 1] * f) * (1 - g) + (q[a + w] * (1 - f) + q[a + w + 1] * f) * g, much = at(k), wide = at(broad); if (much < 0.01 && wide < 0.01) return 0;
  // Knolls, and under them broad hills that are worth holding.
  const wave = (p: number, q: number) => much * (Math.max(0, noise(p * 0.042 + 5, q * 0.042) - 0.32) * (OPEN ? 4.6 : 6.4) + (noise(p * 0.11, q * 0.11 + 9) - 0.5) * 1.3) + (wide > 0 ? wide * smooth(0.36, 0.86, noise(p * 0.019 + 11, q * 0.019 + 3)) * 9 : 0);
  if (!OPEN) return wave(x, z); if (CASTLES.length === 3) { let s = 0; for (const [a, b] of twins(x, z)) s += wave(a, b); return s * 0.42; } if (CASTLES.length > 2) return wave(Math.abs(x), Math.abs(z));
  // One bank decides for both; along the river the two halves melt into each other.
  const t = smooth(-14, 14, toUV({ x, z }).v); return (t > 0 ? t * wave(x, z) : 0) + (t < 1 ? (1 - t) * wave(-x, -z) : 0);
}
