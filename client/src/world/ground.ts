import * as THREE from 'three';
import { MAP, OPEN, GRANARIES, ROCKS, ISLE, CASTLES, CASTLE_SCALE, FORESTS, HAMLETS, HOMES, HOME_R, HOUSE_OF, HOUSES, PACKS, ROADS, RUINS, FIELDS, VILLAGE_R, biomeAt, borderAt, dist, type Biome } from '../../../shared/map.ts';
import { ponds } from '../../../shared/relief.ts';
import { GROUND, rng } from './geo.ts';
import type { P } from '../../../shared/types.ts';
import { SAND, noise2, shore } from './coast.ts';
import { GROVE, LAND } from './theme.ts';
import { themeOf } from './villages.ts';

/** The painted ground: soft grass, winding paths and shade under everything that stands on it. */
export const groundTexture: { value: THREE.Texture | null } = { value: null };

const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }, blend = (a: string, b: string, k: number) => { const p = rgb(a), q = rgb(b); return `#${p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join('')}`; };

/** Two lands grow into each other over this many metres on either side of the border. */
const SEAM = 13, ORDER: Biome[] = ['ash', 'swamp', 'desert', 'autumn', 'meadow', 'blossom', 'heath', 'snow'];
/** Squares of land that lie wholly inside one region. Most of the land does, and there the border need not be measured. */
const CELL = 4; let inner: (Biome | null | undefined)[] = [], innerOf = '';
function deep(x: number, z: number): Biome | null {
  if (innerOf !== MAP) { innerOf = MAP; inner = []; } const i = Math.floor((x + GROUND.x) / CELL), j = Math.floor((z + GROUND.n) / CELL), k = (j + 8) * 1024 + i + 8; let v = inner[k];
  // Room to spare: the wavy border bends within a square.
  if (v === undefined) { const e = borderAt({ x: (i + 0.5) * CELL - GROUND.x, z: (j + 0.5) * CELL - GROUND.n }); inner[k] = v = e.m > SEAM + 14 ? e.b : null; } return v;
}
/** The land as it is painted: tongues and islands of one in the other, and how much of the neighbour shows through (0 to 2). */
function seam(x: number, z: number): { b: Biome; next: Biome; mix: number } {
  const sure = deep(x, z); if (sure) return { b: sure, next: sure, mix: 0 }; const e = borderAt({ x, z }); if (e.m > SEAM) return { b: e.b, next: e.next, mix: 0 };
  // Both sides must read the same noise the same way round, so it counts from the lower land to the higher.
  const up = ORDER.indexOf(e.b) > ORDER.indexOf(e.next), share = 0.5 + ((up ? 1 : -1) * e.m) / (2 * SEAM), n = 0.5 + (noise2(x * 0.05 + 40, z * 0.05 + 11) * 0.45 + noise2(x * 0.15 + 7, z * 0.15 + 60) * 0.35 + noise2(x * 0.42 + 21, z * 0.42 + 33) * 0.2 - 0.5) * 1.7, over = share - n, high = up ? e.b : e.next, low = up ? e.next : e.b, d = Math.abs(over);
  return { b: over > 0 ? high : low, next: over > 0 ? low : high, mix: d < 0.13 ? 2 : d < 0.3 ? 1 : 0 };
}
/** What grows at a point. In the open lands plants follow the painted border. */
export const landAt = (p: P): Biome => (OPEN ? seam(p.x, p.z).b : biomeAt(p));
/** Green lands have dry places. */
const GREENS = ['meadow', 'blossom', 'heath', 'swamp'], DRY: Partial<Record<Biome, string>> = { meadow: '#8a9456', blossom: '#98a066', heath: '#8f8258', swamp: '#6b6c48' };

/** The balk is a quilt: blocks of long narrow fields, each strip under another crop, with green balks between them. */
const STRIP: [string, string, string][] = [['#c79a34', '#d8ab40', '#e6bf5c'], ['#a8843f', '#b8934c', '#c8a662'], ['#7f8f3e', '#8f9f48', '#a2b058'], ['#7a5836', '#86623e', '#967249'], ['#cdb45c', '#dcc46c', '#ead484'], ['#6d8a3f', '#7b9948', '#8daa58']], EDGE: [string, string, string] = ['#5f7f38', '#6b8c40', '#7a9b4c'], PAVE: [string, string, string] = ['#a8988c', '#b8a89a', '#c8b9aa'];
export function strip(x: number, z: number): number | null {
  let d = Infinity, e = Infinity, id = 0; for (let i = Math.floor(x / 62) - 1; i <= Math.floor(x / 62) + 1; i++) for (let j = Math.floor(z / 54) - 1; j <= Math.floor(z / 54) + 1; j++) { const n = Math.abs(Math.sin(i * 12.99 + j * 78.23) * 43758.5) % 1, m = Math.abs(Math.sin(i * 39.35 + j * 11.13) * 23421.6) % 1, q = Math.hypot(x - (i + 0.25 + n * 0.5) * 62, z - (j + 0.25 + m * 0.5) * 54); if (q < d) { e = d; d = q; id = Math.floor(n * 997); } else if (q < e) e = q; }
  if (e - d < 5) return null; const a = ((id % 7) / 7) * Math.PI, w = 8 + (id % 3) * 1.5, v = (x * Math.sin(a) + z * Math.cos(a) + Math.sin((x * Math.cos(a) - z * Math.sin(a)) * 0.05) * 2) / w, k = Math.floor(v); return v - k < 0.16 ? -1 : (((k * 5 + id) % 6) + 6) % 6;
}

/** What stands on the ground: its shade, and the colour of what it sheds. */
export interface Shade { x: number; z: number; s: number; drop?: string }
const hex = (c: string) => `#${c.split(',').map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`;
/**
 * Bare earth, leaves or gravel over the ground of the open lands. `far` says how many metres a point lies outside; the edge wanders, thins out over `soft` metres and leaves crumbs behind,
 * so nothing ends along a line. Pieces of one colour are filled together.
 */
function cover(x: CanvasRenderingContext2D, r: () => number, q: P, R: number, far: (p: P) => number, tones: string[], soft = 5, grain = 0.85) {
  const heaps = new Map<string, { m: number; col: string; path: Path2D }>(), step = grain * 0.95;
  for (let j = -R; j <= R; j += step) for (let i = -R; i <= R; i += step) {
    const p = { x: q.x + i + (r() - 0.5) * step, z: q.z + j + (r() - 0.5) * step }, out = far(p); if (out > soft * 1.3) continue;
    const n = noise2(p.x * 0.17 + 50, p.z * 0.17 + 9) * 0.5 + noise2(p.x * 0.5 + 5, p.z * 0.5 + 70) * 0.3 + noise2(p.x * 1.4, p.z * 1.4 + 30) * 0.2 - 0.5, e = out - soft * 0.22 + n * soft * 2.2; let rad = grain * (0.85 + r() * 0.45);
    if (e > 0) { if (e > soft * 0.5 || r() > 0.16 * (1 - e / (soft * 0.5))) continue; rad *= 0.45; }
    // Three steps from the ground around it to its own colour.
    const under = LAND[landAt(p)].ground, m = e > -soft * 0.12 ? 0.62 : e > -soft * 0.3 ? 0.36 : e > -soft * 0.5 ? 0.16 : 0, t = Math.max(0, Math.min(tones.length - 1, Math.floor((0.5 + (noise2(p.x * 0.24 + 31, p.z * 0.24) - 0.5) * 1.5 + (r() - 0.5) * 0.45) * tones.length))), col = blend(tones[t], under, m);
    let own = heaps.get(col); if (!own) heaps.set(col, (own = { m, col, path: new Path2D() })); const heap = own.path, n2 = 5 + Math.floor(r() * 3), a0 = r() * 6.283; for (let k = 0; k < n2; k++) { const a = a0 + (k / n2) * 6.283, d = rad * (0.75 + r() * 0.4), ax = p.x + Math.cos(a) * d, az = p.z + Math.sin(a) * d * 0.85; if (k) heap.lineTo(ax, az); else heap.moveTo(ax, az); } heap.closePath();
  }
  // The blended pieces first: what lies thick covers their edges.
  for (const h of [...heaps.values()].sort((a, b) => b.m - a.m)) { x.fillStyle = h.col; x.fill(h.path); }
}
const shades = (c: string) => [blend(c, '#2c2418', 0.13), blend(c, '#2c2418', 0.05), blend(c, '#fff2d0', 0.03), blend(c, '#fff2d0', 0.13)];
/** Metres outside a rectangle that is turned like a site. */
const outside = (q: { x: number; z: number; rot: number; w: number; d: number }, p: P) => { const dx = p.x - q.x, dz = p.z - q.z, s = Math.sin(q.rot), k = Math.cos(q.rot); return Math.max(Math.abs(dx * k - dz * s) - q.w / 2, Math.abs(dx * s + dz * k) - q.d / 2); };
/** Metres from a line between two points. */
const along = (a: P, b: P, p: P) => { const vx = b.x - a.x, vz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.z - a.z) * vz) / (vx * vx + vz * vz || 1))); return Math.hypot(p.x - a.x - t * vx, p.z - a.z - t * vz); };
/** The ground people of a village trod: the square, the yards and the ways between them, so its shape follows the houses. */
function villageGround(x: CanvasRenderingContext2D, r: () => number, h: P, k: number) {
  const land = LAND[biomeAt(h)].ground, own = HOUSES.filter((_, i) => HOUSE_OF[i] === k), t = themeOf(k), cold = biomeAt(h) === 'snow';
  cover(x, r, h, 24, (p) => Math.min(dist(h, p) - 8.6, ...own.map((q) => Math.min(outside(q, p) - 2.1, along(h, q, p) - 2.6))), shades(blend(cold ? '#a39a88' : '#96805a', land, 0.24)), 4);
  const inner = 7.6; if (t.square === 'green') { cover(x, r, h, 11, (p) => dist(h, p) - 5, shades(cold ? '#cfd9e2' : blend('#6f8a4c', land, 0.45)), 3, 0.7); return; }
  cover(x, r, h, 12, (p) => dist(h, p) - inner, shades(blend(t.square === 'earth' ? '#b89a6c' : '#a2937c', land, 0.1)), 3, 0.7); if (t.square === 'earth') return;
  // Stones laid in rings, with gaps where they were carried off.
  const big = t.square === 'slabs', heaps = [new Path2D(), new Path2D(), new Path2D()], step = big ? 1.15 : 0.78; for (let R = 0.9; R < inner; R += step) { const n = Math.round((R * 6.283) / (step * 1.12)), o = r() * 6; for (let i = 0; i < n; i++) { const a = o + (i / n) * 6.283, p = { x: h.x + Math.cos(a) * R, z: h.z + Math.sin(a) * R }; if (noise2(p.x * 0.5 + 9, p.z * 0.5) * 0.7 + r() * 0.3 > 1.05 - (R / inner) * 0.42) continue; const c = heaps[Math.floor(r() * 3)], u = step * 0.4, v = (3.1416 * R) / n * 0.84, C = Math.cos(a), S = Math.sin(a); [[-u, -v], [u, -v], [u, v], [-u, v]].forEach(([f, g], j) => { const F = f + (r() - 0.5) * 0.14, G = g + (r() - 0.5) * 0.14, ax = p.x + C * F - S * G, az = p.z + S * F + C * G; if (j) c.lineTo(ax, az); else c.moveTo(ax, az); }); c.closePath(); } }
  (big ? ['#b9b4a8', '#a9a59b', '#c4beb0'] : ['#a19c92', '#918d86', '#b0a99b']).forEach((c, i) => { x.fillStyle = blend(c, land, 0.08); x.fill(heaps[i]); });
}
/** Ground of the open lands: a mosaic of small facets in a few clean tones, with cut edges between the regions instead of a blur. */
function mosaic(x: CanvasRenderingContext2D, r: () => number, AREA: number, trees: Shade[]) {
  const X = GROUND.x, N = GROUND.n, S = GROUND.s, step = 2.3, nx = Math.ceil((2 * X) / step), nz = Math.ceil((N + S) / step), any = () => ({ x: (r() - 0.5) * 2 * X, z: r() * (N + S) - N });
  const trace = (to: CanvasRenderingContext2D | Path2D, px: number, pz: number, rad: number, sq: number) => { const n = 6 + Math.floor(r() * 4), a0 = r() * 6.283, t = r() * 3.14, c = Math.cos(t), s = Math.sin(t); for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.283, d = rad * (0.68 + r() * 0.42), u = Math.cos(a) * d, v = Math.sin(a) * d * sq; const ax = px + u * c - v * s, az = pz + u * s + v * c; if (i) to.lineTo(ax, az); else to.moveTo(ax, az); } to.closePath(); }, shard = (px: number, pz: number, rad: number, col: string, sq = 0.7) => { x.fillStyle = col; x.beginPath(); trace(x, px, pz, rad, sq); x.fill(); };
  const ground = (px: number, pz: number): string => { const s = shore(px, pz); if (s < 1) return 'wet'; const e = seam(px, pz); if (s + (noise2(px * 0.2 + 5, pz * 0.2) - 0.5) * 6 < 7.5) return `sand/${e.b}`;
    if (MAP === 'balk' && e.b === 'meadow' && !e.mix && CASTLES.every((q) => Math.hypot(q.x - px, q.z - pz) > 34)) { const k = strip(px, pz); if (k !== null) return `strip/${k}`; }
    if (MAP === 'market') { const far = Math.hypot(px, pz) + (noise2(px * 0.12, pz * 0.12) - 0.5) * 12; if (far < 58) return 'pave'; }
    if (e.mix) return `${e.b}~${e.next}~${e.mix}`; if (!GREENS.includes(e.b)) return e.b; const d = noise2(px * 0.035 + 70, pz * 0.045 + 15) * 0.6 + noise2(px * 0.13 + 9, pz * 0.13 + 80) * 0.4; return d > 0.71 ? `${e.b}~dry~2` : d > 0.62 ? `${e.b}~dry~1` : e.b; };
  const look = (k: string): [string, string, string] => { if (k === 'wet') return ['#a58f66', '#b59f74', '#bda87d']; if (k === 'pave') return PAVE; if (k.startsWith('strip/')) { const n = Number(k.slice(6)); return n < 0 ? EDGE : STRIP[n]; } if (k.startsWith('sand/')) { const c = SAND[k.slice(5) as Biome]; return [blend(c, '#b08f5c', 0.22), c, blend(c, '#ffffff', 0.18)]; } const [own, next, n] = k.split('~'), l = LAND[own as Biome], all: [string, string, string] = [hex(l.spots[1]), l.ground, hex(l.spots[0])]; if (!next) return all;
    // Grass by the snow is withered first and white later.
    const to = next === 'dry' ? DRY[own as Biome]! : next === 'snow' ? '#b3b49a' : LAND[next as Biome].ground, m = (own === 'snow' ? 0.14 : 0.21) * Number(n); return all.map((c) => blend(c, to, m)) as [string, string, string]; };
  const gx = new Float32Array((nx + 1) * (nz + 1)), gz = new Float32Array(gx.length); for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { gx[j * (nx + 1) + i] = -X + (i + (r() - 0.5) * 0.75) * step; gz[j * (nx + 1) + i] = -N + (j + (r() - 0.5) * 0.75) * step; }
  // Paths stay small: a single one over the whole land takes seconds to fill.
  const BLOCK = 12, tiles = new Map<string, Map<number, (Path2D | undefined)[]>>(); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; for (const t of (i + j) % 2 ? [[a, c, b], [b, c, d]] : [[a, c, d], [a, d, b]]) {
      const cx = (gx[t[0]] + gx[t[1]] + gx[t[2]]) / 3, cz = (gz[t[0]] + gz[t[1]] + gz[t[2]]) / 3, k = ground(cx, cz); const at = Math.floor(j / BLOCK) * 1000 + Math.floor(i / BLOCK); let m = tiles.get(k); if (!m) tiles.set(k, (m = new Map())); let q = m.get(at); if (!q) m.set(at, (q = Array.from({ length: 7 }, () => undefined)));
      // Broad patches of light and dark first, a little grain from facet to facet on top.
      const v = (noise2(cx * 0.045 + 3, cz * 0.06 + 8) - 0.5) * 7.5 + (noise2(cx * 0.16, cz * 0.2 + 4) - 0.5) * 3.4 + (r() - 0.5) * 1.1, w = (q[Math.max(0, Math.min(6, Math.round(3 + v)))] ??= new Path2D()); w.moveTo(gx[t[0]], gz[t[0]]); w.lineTo(gx[t[1]], gz[t[1]]); w.lineTo(gx[t[2]], gz[t[2]]); w.closePath();
    }
  }
  // Taller growth and snow lie over the lower. Only snow is thick enough to cast an edge.
  const rank = ['wet', 'sand', 'ash', 'swamp', 'desert', 'autumn', 'meadow', 'blossom', 'heath', 'snow'], of = (k: string) => rank.indexOf(k.split(/[/~]/)[0]); let shaded = false;
  for (const [k, blocks] of [...tiles].sort((a, b) => of(a[0]) - of(b[0]))) {
    const [lo, mid, hi] = look(k), whole = [...blocks.values()].map((tones) => { const all = new Path2D(); for (const t of tones) if (t) all.addPath(t); return all; }); if (k.startsWith('snow') && !shaded) { shaded = true; x.save(); x.translate(0.05, 0.3); x.fillStyle = '#a9b8c6'; for (const [q, m] of tiles) if (q.startsWith('snow~')) for (const tones of m.values()) for (const p of tones) if (p) x.fill(p); x.restore(); } x.fillStyle = mid; x.strokeStyle = mid; x.lineWidth = 0.25; for (const all of whole) { x.fill(all); x.stroke(all); }
    for (const tones of blocks.values()) tones.forEach((t, i) => { if (!t || i === 3) return; x.globalAlpha = 0.3 + Math.abs(i - 3) / 6; x.fillStyle = i < 3 ? lo : hi; x.fill(t); }); x.globalAlpha = 1;
  }
  // Clumps of one colour are filled together: tens of thousands of single fills choke the canvas.
  const clumps = new Map<string, { col: string; path: Path2D }>(), clump = (p: P, k: string, tone: number, rad: number) => { const at = `${k}|${tone}|${Math.floor(p.x / 32)}|${Math.floor(p.z / 32)}`; let c = clumps.get(at); if (!c) clumps.set(at, (c = { col: look(k)[tone], path: new Path2D() })); trace(c.path, p.x, p.z, rad, 0.7); }, spread = (a: number) => { x.globalAlpha = a; for (const c of clumps.values()) { x.fillStyle = c.col; x.fill(c.path); } x.globalAlpha = 1; clumps.clear(); };
  // Stray clumps on both sides of every change, and loose dabs elsewhere.
  for (let i = 0; i < AREA * 15000; i++) { const p = any(), a = r() * 6.283, d = 1 + r() * 2.6, k = ground(p.x, p.z), o = ground(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d); if (k === o || o === 'wet' || k === 'wet' || o.includes('dry')) continue; clump(p, o, 1, 0.25 + r() * 0.6); } spread(1);
  // Small clumps carried a little way over every seam, thicker towards its middle, break up the long edges of the facets.
  for (let i = 0; i < AREA * 130000; i++) { const p = any(), near = seam(p.x, p.z).mix; if (!near || r() > near / 2) continue; const a = r() * 6.283, d = r() * 5.5, k = ground(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d), o = ground(p.x, p.z); if (k === o || k === 'wet' || o === 'wet' || k.includes('/') || o.includes('/')) continue; clump(p, k, Math.floor(r() * 3), 0.2 + r() * r() * 1.15); } spread(0.8);
  for (let i = 0; i < AREA * 5200; i++) { const p = any(), k = ground(p.x, p.z); if (k === 'wet' || k.includes('/')) continue; clump(p, k, r() > 0.45 ? 2 : 0, 0.2 + r() * r() * 1.1); } spread(0.45);
  // Dunes and drifts: a lit back and a shaded lee side, in groups.
  const dune = (px: number, pz: number, l: number, hi: string, lo: string) => { const b = l * (0.16 + r() * 0.08), back = [[-0.28, -0.75], [-0.05, -1], [0.2, -0.7]], keel = [[0.2, -0.35], [-0.05, -0.5], [-0.28, -0.35]], lee = [[0.2, 0.3], [-0.05, 0.45], [-0.28, 0.3]]; x.save(); x.translate(px, pz); x.rotate(0.25 * Math.sin(px * 0.03) + (r() - 0.5) * 0.25); const shape = (col: string, pts: number[][]) => { x.fillStyle = col; x.beginPath(); for (const [u, v] of pts) x.lineTo(u * l, v * b); x.fill(); }; shape(lo, [[-0.5, 0], ...keel.slice().reverse(), [0.5, 0], ...lee]); shape(hi, [[-0.5, 0], ...back, [0.5, 0], ...keel]); x.restore(); };
  for (let i = 0; i < AREA * 2600; i++) { const p = any(), k = ground(p.x, p.z); if ((k !== 'desert' && k !== 'snow') || noise2(p.x * 0.05 + 20, p.z * 0.07) < 0.52 || borderAt(p).m < 8 || ground(p.x - 3, p.z) !== k || ground(p.x + 3, p.z) !== k) continue; if (k === 'desert') dune(p.x, p.z, 3 + r() * 5, 'rgba(246,218,158,.75)', 'rgba(190,140,82,.5)'); else dune(p.x, p.z, 2.5 + r() * 4, 'rgba(252,254,255,.9)', 'rgba(170,192,220,.6)'); }
  // The floor of a forest reaches as far as its trees do, gravel lies around the rocks, bare earth before a lair, mud around still water.
  for (const f of FORESTS) { const own = trees.filter((t) => dist(t, f) < f.r + 6); cover(x, r, f, f.r + 9, (p) => { let d = dist(f, p) - f.r * 0.72; for (const t of own) d = Math.min(d, dist(t, p) - 2.7 * t.s); return d; }, shades(hex(GROVE[f.grove].ground)), 5.5); }
  for (const q of ROCKS) cover(x, r, q, 14, (p) => dist(q, p) - 8, shades('#a3a198'), 4.5); for (const q of PACKS) cover(x, r, q, 11, (p) => dist(q, p) - 5, shades('#8c7556'), 4);
  for (const q of ponds()) cover(x, r, q, q.r + 5, (p) => Math.hypot(p.x - q.x, (p.z - q.z) / 0.86) - q.r - 1.2, shades('#66614a'), 2.6, 0.6);
  // Shade under everything, with what the trees let fall.
  for (const t of trees) { shard(t.x + 0.45 * t.s, t.z + 0.12 * t.s, 2.1 * t.s, 'rgba(30,44,40,.2)', 0.85); shard(t.x + 0.2 * t.s, t.z, 1.25 * t.s, 'rgba(30,44,40,.22)', 0.9); if (t.drop) for (let i = 0; i < 16; i++) { const a = r() * 6.283, d = 0.8 + Math.sqrt(r()) * 3; shard(t.x + Math.cos(a) * d, t.z + Math.sin(a) * d, 0.16 + r() * 0.2, t.drop, 0.6); } }
}

export function paintGround(trees: Shade[]) {
  const AREA = (GROUND.x * (GROUND.n + GROUND.s)) / (232 * 366);
  // As sharp as the graphics card allows.
  const K = Math.min(9, 4096 / (2 * GROUND.x)), c = document.createElement('canvas'); c.width = 2 * GROUND.x * K; c.height = (GROUND.n + GROUND.s) * K;
  const x = c.getContext('2d')!, r = rng(21); x.scale(K, K); x.translate(GROUND.x, GROUND.n); x.lineCap = x.lineJoin = 'round';
  const blob = (px: number, pz: number, rad: number, col: string, a: number, sq = 1) => { x.save(); x.translate(px, pz); x.scale(1, sq); const g = x.createRadialGradient(0, 0, 0, 0, 0, rad); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.55, `rgba(${col},${a * 0.6})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(-rad, -rad, rad * 2, rad * 2); x.restore(); };
  if (OPEN) mosaic(x, r, AREA, trees); else {
  // Regions first, on a small canvas: scaling it up softens the borders.
  const lc = document.createElement('canvas'), st = 2.5; lc.width = Math.ceil((2 * GROUND.x) / st); lc.height = Math.ceil((GROUND.n + GROUND.s) / st); const lx = lc.getContext('2d')!;
  for (let j = 0; j < lc.height; j++) for (let i = 0; i < lc.width; i++) { const gx = (i + 0.5) * st - GROUND.x, gz = (j + 0.5) * st - GROUND.n, b = biomeAt({ x: gx, z: gz }), sh = shore(gx, gz); lx.fillStyle = sh < 1 ? '#b59f74' : sh < 8 ? SAND[b] : LAND[b].ground; lx.fillRect(i, j, 1, 1); }
  x.imageSmoothingQuality = 'high'; x.drawImage(lc, -GROUND.x, -GROUND.n, 2 * GROUND.x, GROUND.n + GROUND.s);
  for (let i = 0; i < AREA * 5600; i++) { const px = (r() - 0.5) * 2 * GROUND.x, pz = r() * (GROUND.n + GROUND.s) - GROUND.n, l = LAND[biomeAt({ x: px, z: pz })]; if (shore(px, pz) < 11) continue; blob(px, pz, 2 + r() * 8, l.spots[r() < 0.5 ? 0 : 1], 0.16 + r() * 0.26, 0.5 + r() * 0.45); }
  // Wind ripples on sand, cracks and puddles in the swamp, blue hollows in the snow.
  for (let i = 0; i < AREA * 8000; i++) {
    const px = (r() - 0.5) * 2 * GROUND.x, pz = r() * (GROUND.n + GROUND.s) - GROUND.n, b = biomeAt({ x: px, z: pz }); if (shore(px, pz) < 10) continue;
    if (b === 'desert') { x.strokeStyle = r() > 0.5 ? 'rgba(255,232,180,.4)' : 'rgba(160,112,66,.28)'; x.lineWidth = 0.22; x.beginPath(); x.moveTo(px, pz); x.bezierCurveTo(px + 1.6, pz - 0.7, px + 3, pz + 0.7, px + 4.6, pz); x.stroke(); }
    else if (b === 'snow' && i % 2) { x.strokeStyle = r() > 0.5 ? 'rgba(255,255,255,.6)' : 'rgba(150,178,212,.3)'; x.lineWidth = 0.3; x.beginPath(); x.moveTo(px, pz); x.quadraticCurveTo(px + 1.5, pz - 0.5, px + 3, pz + 0.1); x.stroke(); }
  }
  for (const f of FORESTS) { blob(f.x, f.z, f.r * 1.45, GROVE[f.grove].ground, 0.95); blob(f.x, f.z, f.r * 1.1, '40,60,48', f.grove === 'dead' ? 0.4 : 0.2); }
  // Short dabs in every direction. Long flat strokes looked like scratches.
  for (let i = 0; i < AREA * 16000; i++) { const px = (r() - 0.5) * 2 * GROUND.x, pz = r() * (GROUND.n + GROUND.s) - GROUND.n, l = LAND[biomeAt({ x: px, z: pz })]; if (shore(px, pz) < 9) continue; x.fillStyle = `rgba(${l.spots[i % 2]},${0.1 + r() * 0.14})`; x.beginPath(); x.ellipse(px, pz, 0.25 + r() * 0.9, 0.18 + r() * 0.45, r() * 3.14, 0, 7); x.fill(); }
  }

  const trace = (p: { x: number; z: number }[], off = 0, wob = 0) => { x.beginPath(); p.forEach((q, i) => { const n = p[Math.min(p.length - 1, i + 1)], b = p[Math.max(0, i - 1)], L = Math.hypot(n.x - b.x, n.z - b.z) || 1, o = off + (wob ? (r() - 0.5) * wob : 0), px = q.x - ((n.z - b.z) / L) * o, pz = q.z + ((n.x - b.x) / L) * o; if (i) x.lineTo(px, pz); else x.moveTo(px, pz); }); x.stroke(); };
  const roads = (col: string, w: number, off = 0, wob = 0) => { x.strokeStyle = col; x.lineWidth = w; for (const p of ROADS) trace(p, off, wob); };
  // In the open realm people only trod the grass a little; the valley has real roads.
  const trod = OPEN; if (trod) { roads('rgba(122,98,66,.12)', 2.4, 0, 0.7); roads('rgba(122,98,66,.1)', 1.5, 0, 0.7); for (const o of [-0.55, 0.55]) roads('rgba(112,88,60,.13)', 0.4, o, 0.25); } else { x.filter = 'blur(7px)'; roads('rgba(70,64,44,.34)', 6.4); x.filter = 'none'; }
  const round = (rad: number, col: string) => { if (OPEN) return; x.fillStyle = col; for (const [h, k] of [...HOMES.map((q) => [q, 1.7] as const)]) { x.beginPath(); for (let i = 0; i <= 30; i++) { const a = (i / 30) * Math.PI * 2, d = rad * k * (0.95 + ((i * 7) % 5) * 0.025); x.lineTo(h.x + Math.cos(a) * d, h.z + Math.sin(a) * d * 0.95); } x.fill(); } };
  const yard = (g: number, col: string) => { if (OPEN) return; x.fillStyle = col; for (const q of CASTLES) { x.save(); x.translate(q.x, q.z); x.rotate(-q.rot); x.scale(CASTLE_SCALE, CASTLE_SCALE); x.fillRect(-g, -g, 2 * g, 2 * g); x.restore(); } };
  if (!OPEN) for (const h of HOMES) { blob(h.x, h.z, HOME_R + 3, '196,190,120', 0.5); }
  if (OPEN) { HAMLETS.forEach((h, k) => villageGround(x, r, h, k)); for (const q of CASTLES) cover(x, r, q, 21, (p) => dist(q, p) - 14.2, shades('#9c8462'), 5); }
  // In the valley each village stands on its own trodden ground, so that its edge is plain to see.
  else HAMLETS.forEach((h, k) => { const R = VILLAGE_R[k], ring = (rad: number, col: string) => { x.fillStyle = col; x.beginPath(); for (let i = 0; i <= 60; i++) { const a = (i / 60) * Math.PI * 2, d = rad * (0.985 + ((i * 7) % 5) * 0.008); x.lineTo(h.x + Math.cos(a) * d, h.z + Math.sin(a) * d); } x.fill(); }; if (k === ISLE) { ring(R - 1.5, '#9a8f5c'); ring(R - 2.4, '#a99a66'); } else { ring(R, '#8d8257'); ring(R - 0.8, '#a59763'); } ring(9.2, '#a78c62'); ring(8.6, '#bda077'); for (let i = 0; i < 240; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 8.3; x.fillStyle = r() > 0.5 ? 'rgba(226,202,160,.5)' : 'rgba(122,100,78,.32)'; x.beginPath(); x.ellipse(h.x + Math.cos(a) * d, h.z + Math.sin(a) * d, 0.34 + r() * 0.3, 0.26 + r() * 0.2, r() * 3, 0, 7); x.fill(); } });
  const solid = (col: string, w: number, off = 0, wob = 0) => { if (!trod) roads(col, w, off, wob); };
  solid('#8a6d4c', 5, 0, 0.25); round(6, '#8a6d4c'); yard(9.6, '#8f7a5e'); solid('#a98760', 4.3, 0, 0.3); round(5.6, '#a98760'); yard(9, '#a08a68'); solid('#c09c70', 3.4, 0, 0.35); round(4.8, '#c09c70');
  // Wheat fields in ploughed rows, and trodden earth around the mines and ruins.
  for (const q of FIELDS) {
    if (OPEN) cover(x, r, q, q.r + 7, (p) => outside(q, p) - 1.6, shades('#86694a'), 3.4);
    x.save(); x.translate(q.x, q.z); x.rotate(-q.rot); const w = q.w / 2, d = q.d / 2; x.filter = 'blur(6px)'; x.fillStyle = 'rgba(96,72,44,.55)'; if (!OPEN) x.fillRect(-w - 1.4, -d - 1.4, q.w + 2.8, q.d + 2.8); x.filter = 'none';
    const winter = biomeAt(q) === 'snow';
    if (!OPEN) { x.fillStyle = winter ? '#dce6ef' : '#8f6d44'; x.fillRect(-w - 0.6, -d - 0.6, q.w + 1.2, q.d + 1.2); }
    // On the open lands every row ends where it likes, so that the field has no frame.
    const row = (z: number, high: number, col: string) => { const a = OPEN ? r() * 1.9 - 0.7 : 0, b = OPEN ? r() * 1.9 - 0.7 : 0; x.fillStyle = col; x.fillRect(-w + a, z, q.w - a - b, high); };
    for (let i = 0; i * 1.25 < q.d; i++) { row(-d + i * 1.25, 0.72, winter ? '#73583f' : '#b98f50'); row(-d + i * 1.25 + 0.78, 0.34, winter ? '#f0f5ff' : 'rgba(70,46,28,.45)'); } x.restore();
  }
  for (const q of RUINS) { blob(q.x, q.z, 10, '170,166,140', 0.8); x.strokeStyle = 'rgba(150,146,134,.7)'; x.lineWidth = 1.2; x.beginPath(); x.arc(q.x, q.z, 3.4, 0, 7); x.stroke(); }
  for (const [o, col, w] of [[-1.1, 'rgba(226,192,142,.4)', 0.34], [0.9, 'rgba(226,192,142,.36)', 0.4], [0.1, 'rgba(214,180,132,.36)', 0.5], [-0.5, 'rgba(120,92,64,.28)', 0.16], [1.4, 'rgba(120,92,64,.26)', 0.16], [-1.55, 'rgba(120,92,64,.22)', 0.14]] as const) solid(col, w, o, 0.3);
  for (let i = 0; i < (trod ? 0 : 420); i++) { const p = ROADS[i % ROADS.length], q = p[Math.floor(r() * p.length)]; blob(q.x + (r() - 0.5) * 2.4, q.z + (r() - 0.5) * 2.4, 0.4 + r() * 1.1, r() > 0.5 ? '232,204,156' : '130,102,72', 0.2, 0.6); }
  for (const q of CASTLES) { x.save(); x.translate(q.x, q.z); x.rotate(-q.rot); x.scale(CASTLE_SCALE, CASTLE_SCALE); for (let i = 0; i < 90; i++) { x.fillStyle = r() > 0.5 ? 'rgba(160,140,122,.2)' : 'rgba(70,60,62,.2)'; x.fillRect((r() - 0.5) * 16, -1 + r() * 9, 0.7 + r() * 0.7, 0.5 + r() * 0.3); } x.restore(); }
  // Shade.
  if (!OPEN) for (const t of trees) blob(t.x + 0.5, t.z + 0.1, 2.3 * t.s, '34,52,44', 0.42, 0.85);
  for (const h of HOUSES) { x.save(); x.translate(h.x, h.z); x.rotate(-h.rot); x.filter = 'blur(9px)'; x.fillStyle = 'rgba(44,48,46,.45)'; x.fillRect(-h.w / 2 - 0.9, -h.d / 2 - 0.9, h.w + 1.8, h.d + 1.8); x.filter = 'none'; x.restore(); }
  for (const q of CASTLES) { x.save(); x.translate(q.x, q.z); x.rotate(-q.rot); x.scale(CASTLE_SCALE, CASTLE_SCALE); x.filter = 'blur(12px)'; x.strokeStyle = OPEN ? 'rgba(0,0,0,0)' : 'rgba(44,46,52,.5)'; x.lineWidth = 3.4; x.beginPath(); x.moveTo(-2.6, 9.7); x.lineTo(-9.7, 9.7); x.lineTo(-9.7, -9.7); x.lineTo(9.7, -9.7); x.lineTo(9.7, 9.7); x.lineTo(2.6, 9.7); x.stroke(); x.fillStyle = 'rgba(44,46,52,.42)'; x.fillRect(-5.2, -9, 10.4, 8.2); x.filter = 'none'; x.restore(); }
  if (!OPEN) for (const q of ROCKS) blob(q.x, q.z, 10, '168,168,172', 0.85);
  for (const g of GRANARIES) { x.filter = 'blur(9px)'; x.fillStyle = 'rgba(70,58,44,.5)'; for (const k of [-1, 1]) x.fillRect(g.x + k * 4.75 - 2.9, g.z - 4.4, 5.8, 8.8); x.filter = 'none'; }
  groundTexture.value?.dispose(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; groundTexture.value = t;
}
