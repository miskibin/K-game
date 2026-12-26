import * as THREE from 'three';
import { MAP, W, H, FORESTS, HAMLETS, dist, inSite } from '../../../shared/map.ts';
import type { P } from '../../../shared/types.ts';
import { C, Geo, rng } from './geo.ts';
import { height } from './terrain.ts';

/** Small fields of the balk. Each lies behind a fence of its own, so its ground may end where the fence does. Looks alone: a building pushes a whole plot aside. */
export interface Plot { x: number; z: number; w: number; d: number; rot: number; r: number; crop: Crop; hedge: boolean }
export type Crop = 'cabbage' | 'sunflower' | 'flax' | 'stubble' | 'hops';
export const SOIL: Record<Crop, string> = { cabbage: '#86694a', sunflower: '#8a6d45', flax: '#80764a', stubble: '#c3a458', hops: '#857048' };
const ORDER: Crop[] = ['stubble', 'cabbage', 'sunflower', 'flax', 'stubble', 'hops'];

/** The plots of this match that still stand. Animals walk around them. */
export let PLOTS: (Plot & { live: () => boolean })[] = [];
export const fence = (list: typeof PLOTS) => { PLOTS = list; };
/** The closest place outside the plot that `p` is in, or null when it is in none. */
export function beside(p: P, pad = 0.7): P | null {
  for (const q of PLOTS) { const dx = p.x - q.x, dz = p.z - q.z; if (dx * dx + dz * dz > (q.r + pad) ** 2) continue; const s = Math.sin(q.rot), k = Math.cos(q.rot), a = dx * k - dz * s, b = dx * s + dz * k, u = q.w / 2 + pad - Math.abs(a), v = q.d / 2 + pad - Math.abs(b); if (u <= 0 || v <= 0 || !q.live()) continue; return u < v ? onPlot(q, a + Math.sign(a || 1) * u, b) : onPlot(q, a, b + Math.sign(b || 1) * v); }
  return null;
}

/** A point given in metres from the middle of a plot, along its sides. */
export const onPlot = (q: Plot, a: number, b: number): P => { const s = Math.sin(q.rot), k = Math.cos(q.rot); return { x: q.x + a * k + b * s, z: q.z - a * s + b * k }; };

/** Where the plots lie: in twos and threes with a green path between them, never wall to wall. `ok` says whether a spot is free for that many metres around. */
export function layPlots(ok: (x: number, z: number, pad: number) => boolean): Plot[] {
  const out: Plot[] = []; if (MAP !== 'balk') return out;
  const r = rng(808), most = 14, SEG = 2;
  for (let i = 0; i < 9000 && out.length < most; i++) {
    const w = SEG * (6 + Math.floor(r() * 4)), d = SEG * (4 + Math.floor(r() * 3)), R = Math.hypot(w, d) / 2, by = out.length % 3 ? out[out.length - 1] : null;
    // People dig near their homes.
    const home = HAMLETS[Math.floor(i / 7) % HAMLETS.length], turn = r() * 6.283, away = 27 + r() * 24; let at = { x: home.x + Math.cos(turn) * away, z: home.z + Math.sin(turn) * away }, rot = (r() - 0.5) * 0.9; if (by && i % 40) { const side = r() < 0.5; at = side ? onPlot(by, (r() < 0.5 ? -1 : 1) * (by.w / 2 + w / 2 + 4), (r() - 0.5) * 4) : onPlot(by, (r() - 0.5) * 4, (r() < 0.5 ? -1 : 1) * (by.d / 2 + d / 2 + 4)); rot = by.rot; }
    const q: Plot = { ...at, w, d, rot, r: R, crop: ORDER[out.length % ORDER.length], hedge: out.length % 3 === 1 };
    if (Math.abs(q.x) > W / 2 - R - 3 || Math.abs(q.z) > H / 2 - R - 3 || FORESTS.some((f) => dist(f, q) < f.r + R + 2)) continue;
    const grid = [-1, -0.5, 0, 0.5, 1].flatMap((a) => [-1, -0.5, 0, 0.5, 1].map((b) => onPlot(q, (a * w) / 2, (b * d) / 2))), ys = grid.map((p) => height(p.x, p.z));
    if (Math.max(...ys) - Math.min(...ys) > 1.6 || grid.some((p) => !ok(p.x, p.z, 1.5) || out.some((o) => inSite({ ...o, kind: 'field', rich: false }, p, 3)))) continue;
    out.push(q);
  }
  return out;
}

// ---------- what grows there ----------
function cabbage() { const g = new Geo(501); g.lump(0.24, '#a9c878', 0, 0.2, 0, 0.12, 1, 0.9); for (let i = 0; i < 7; i++) { const a = i * 0.9, c = Math.cos(a), s = Math.sin(a), y = i % 2 ? 0.24 : 0.16; g.quad([c * 0.1 - s * 0.13, 0.04, s * 0.1 + c * 0.13], [c * 0.1 + s * 0.13, 0.04, s * 0.1 - c * 0.13], [c * 0.42 + s * 0.16, y, s * 0.42 - c * 0.16], [c * 0.42 - s * 0.16, y, s * 0.42 + c * 0.16], i % 2 ? '#7fa65a' : '#6c9550'); } return g; }
function sunflower() { const g = new Geo(502); g.cyl(0.03, 0.045, 1.7, 5, '#6f9148', 0, 0.85, 0); for (const [y, a] of [[0.5, 0.4], [0.8, 2.6], [1.1, 4.4]]) { const c = Math.cos(a), s = Math.sin(a); g.tri([0, y, 0], [c * 0.42 - s * 0.14, y + 0.12, s * 0.42 + c * 0.14], [c * 0.42 + s * 0.14, y + 0.12, s * 0.42 - c * 0.14], '#7da354'); g.tri([c * 0.42 - s * 0.14, y + 0.12, s * 0.42 + c * 0.14], [c * 0.62, y - 0.02, s * 0.62], [c * 0.42 + s * 0.14, y + 0.12, s * 0.42 - c * 0.14], '#6c9148'); }
  // The heads look up at the sun, so they can be seen from above.
  for (let i = 0; i < 12; i++) { const a = i * 0.5236, R = i % 2 ? 0.5 : 0.44, y = (v: number, u: number, up = 0) => [Math.cos(v) * u, 1.78 + Math.sin(v) * u * 0.6 + up * 0.8, 0.1 - Math.sin(v) * u * 0.8 + up * 0.6]; g.quad(y(a, 0.1, 0.02), y(a - 0.25, 0.3, 0.03), y(a, R), y(a + 0.25, 0.3, 0.03), i % 2 ? '#f7c93e' : '#eeb02e'); } g.cyl(0.15, 0.17, 0.08, 9, '#5e4026', 0, 1.81, 0.13, [0.93, 0, 0]); return g; }
function flax() { const g = new Geo(503), q = rng(503); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.08 + Math.sqrt(i / 9) * 0.42, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.5 + q() * 0.22, w = 0.03; g.tri([x - w, 0, z], [x + w, 0, z], [x + 0.03, h, z], '#7f9c58'); g.tri([x, 0, z - w], [x, 0, z + w], [x + 0.03, h, z], '#92ad66'); g.ball(0.075, i % 3 ? '#6f86d0' : '#93a6e2', x + 0.03, h + 0.03, z, 0, 0.7); } return g; }
function stubble() { const g = new Geo(504), q = rng(504); for (let i = 0; i < 12; i++) { const x = -0.5 + (i / 11) + (q() - 0.5) * 0.06, h = 0.16 + q() * 0.12, z = (q() - 0.5) * 0.14; g.box(0.045, h, 0.045, i % 3 ? '#e0bf6c' : '#c9a24c', x, h / 2, z, [(q() - 0.5) * 0.5, 0, (q() - 0.5) * 0.5]); } return g; }
function hop() { const g = new Geo(505); g.cyl(0.04, 0.06, 3, 5, C.timber, 0, 1.45, 0); for (let i = 0; i < 9; i++) { const a = i * 2.1, y = 0.3 + i * 0.29, d = 0.13; g.lump(0.25 - i * 0.012, i % 2 ? '#6f9a48' : '#5f8a40', Math.cos(a) * d, y, Math.sin(a) * d, 0.2, 1, 0.95); if (i > 2) g.ball(0.07, '#c3d68a', Math.cos(a) * 0.32, y - 0.08, Math.sin(a) * 0.32, 0, 1.4); } return g; }
function shock() { const g = new Geo(506); for (let i = 0; i < 6; i++) { const a = i * 1.047, x = Math.cos(a) * 0.55, z = Math.sin(a) * 0.55; g.loft([[x * 1.5, 0, z * 1.5, 0.3], [x * 0.9, 0.8, z * 0.9, 0.17], [x * 0.5, 1.45, z * 0.5, 0.34], [x * 0.4, 1.7, z * 0.4, 0.1]], 7, i % 2 ? '#e0b650' : '#cfa040'); } return g; }

// ---------- what stands around it ----------
/** Two metres of woven hazel along x. */
function wattle() { const g = new Geo(511); for (let i = 0; i < 3; i++) g.cyl(0.045, 0.06, 1.02, 5, i % 2 ? '#7a5c40' : '#6b4f38', -1 + i * 0.99, 0.42, 0, [0.03 * (i - 1), 0, 0.03 * (i - 1)]); for (let y = 0; y < 6; y++) for (let i = 0; i < 4; i++) { const k = (i + y) % 2 ? 0.05 : -0.05; g.box(0.54, 0.075, 0.045, ['#a98a5e', '#97794f', '#b99a6c'][(y + i) % 3], -0.75 + i * 0.5, 0.13 + y * 0.12, k, [0, (i + y) % 2 ? 0.16 : -0.16, (y % 3 - 1) * 0.02]); } return g; }
/** Two metres of hedge, with hips in it. */
function hedge() { const g = new Geo(512); for (let i = 0; i < 3; i++) g.lump(0.58 + (i % 2) * 0.09, ['#5d7f3c', '#6b8f45', '#527236'][i], -0.68 + i * 0.68, 0.46 + (i % 2) * 0.07, (i - 1) * 0.06, 0.16, 1, 0.95); for (let i = 0; i < 4; i++) g.ball(0.06, '#c8403a', -0.8 + i * 0.5, 0.7 + (i % 2) * 0.16, 0.5, 0); return g; }
/** The way in: two posts and a gate that somebody left ajar. */
function gate() { const g = new Geo(513), t = '#8a6646'; for (const x of [-0.95, 0.95]) { g.cyl(0.08, 0.1, 1.35, 6, '#6b4f38', x, 0.6, 0); g.cone(0.11, 0.14, 6, '#7a5c40', x, 1.33, 0); } g.at(-0.88, 0, 0, -0.9, () => { for (const y of [0.3, 0.62, 0.94]) g.box(1.6, 0.09, 0.06, t, 0.85, y, 0); g.box(1.62, 0.08, 0.05, '#7a593c', 0.85, 0.62, 0.05, [0, 0, 0.38]); for (const x of [0.1, 1.6]) g.box(0.08, 0.86, 0.07, '#7a593c', x, 0.62, 0); }); return g; }

export interface Seat { x: number; z: number; s: number; rot: number; r: number; of: P }
/** All pieces of all plots, by shape. `leafy` ones sway a little, and only fences, hedges and tall things cast a shadow. */
export function plotPieces(plots: Plot[]): { geo: THREE.BufferGeometry; leafy: boolean; shadow: boolean; list: Seat[] }[] {
  const r = rng(515), lists = new Map<string, Seat[]>(), put = (k: string, q: Plot, a: number, b: number, s = 1, turn = 0) => { if (!lists.has(k)) lists.set(k, []); lists.get(k)!.push({ ...onPlot(q, a, b), s, rot: q.rot + turn, r: q.r * 0.8, of: { x: q.x, z: q.z } }); };
  for (const q of plots) {
    const w = q.w / 2, d = q.d / 2, side = q.hedge ? 'hedge' : 'wattle'; for (let a = -w + 1; a < w; a += 2) { put(side, q, a, -d); put(Math.abs(a - 1) < 1.01 && a >= 0 && a < 2 ? 'gate' : 'wattle', q, a, d); } for (let b = -d + 1; b < d; b += 2) for (const k of [-1, 1]) put('wattle', q, k * w, b, 1, Math.PI / 2);
    // Rows run along the plot, with room to walk by the fence.
    const row = (k: string, da: number, db: number, s: number, vary: number, edge = 1.3) => { const n = Math.floor((q.w - 2 * edge) / da), m = Math.floor((q.d - 2 * edge) / db); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) if (r() > 0.05) put(k, q, (i - n / 2) * da + (r() - 0.5) * 0.12, (j - m / 2) * db + (r() - 0.5) * 0.12, s + r() * vary, (r() - 0.5) * 0.5); };
    if (q.crop === 'cabbage') row('cabbage', 1.05, 1.25, 1, 0.45); else if (q.crop === 'sunflower') row('sunflower', 1.05, 1.5, 0.85, 0.3, 1.5); else if (q.crop === 'flax') row('flax', 0.85, 0.95, 0.9, 0.4); else if (q.crop === 'hops') row('hop', 1.5, 1.7, 0.85, 0.2, 1.6);
    else { const at = [-0.5, 0, 0.5].map((k, i) => ({ a: k * (q.w - 4), b: (i % 2 ? 0.2 : -0.2) * (q.d - 4) })); for (const p of at) put('shock', q, p.a, p.b, 0.95 + r() * 0.15, r() * 6); const n = Math.floor(q.w - 2.4), m = Math.floor((q.d - 2.2) / 0.9); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const a = i - n / 2, b = (j - m / 2) * 0.9; if (at.every((p) => Math.hypot(p.a - a, p.b - b) > 1.5)) put('stubble', q, a, b, 1); } }
  }
  const make: Record<string, [() => Geo, boolean, boolean]> = { cabbage: [cabbage, true, false], sunflower: [sunflower, true, true], flax: [flax, true, false], stubble: [stubble, false, false], hop: [hop, true, true], shock: [shock, false, true], wattle: [wattle, false, true], hedge: [hedge, true, true], gate: [gate, false, true] };
  return [...lists].map(([k, list]) => ({ geo: make[k][0]().build(), leafy: make[k][1], shadow: make[k][2], list }));
}
