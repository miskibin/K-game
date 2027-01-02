import { H, HOMES, MAP, W, ledges, onMap, solid, type MapId } from './map.ts';
import type { P } from './types.ts';

/** A* on a one metre grid, then straightened by line of walk. Every land has a grid of its own. */
let N = 0, grid: Uint8Array = new Uint8Array(0), g = new Float32Array(0), from = new Int32Array(0), mark = new Uint32Array(0), shut = new Uint32Array(0), stamp = 0;
const ci = (x: number) => Math.max(0, Math.min(W - 1, Math.floor(x + W / 2)));
const cj = (z: number) => Math.max(0, Math.min(H - 1, Math.floor(z + H / 2)));
const at = (i: number, j: number): P => ({ x: i - W / 2 + 0.5, z: j - H / 2 + 0.5 });
const grids = new Map<MapId, Uint8Array>();
onMap(() => {
  N = W * H; g = new Float32Array(N); from = new Int32Array(N); mark = new Uint32Array(N); shut = new Uint32Array(N); stamp = 0;
  const old = grids.get(MAP); if (old) { grid = old; return; }
  grid = new Uint8Array(N); grids.set(MAP, grid); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) grid[j * W + i] = solid({ x: i - W / 2 + 0.5, z: j - H / 2 + 0.5 }) ? 1 : 0;
  // Eagles renders stepped cliffs over the smooth slopes used by solid().
  // Check the rendered drop to adjacent cells before flooding reachable ground.
  if (MAP === 'eagles') {
    const heights = new Float32Array(N);
    for (let c = 0; c < N; c++) heights[c] = ledges(at(c % W, Math.floor(c / W)));
    const offsets = [-W-1, -W, -W+1, -1, 1, W-1, W, W+1];
    for (let c = 0; c < N; c++) {
      if (grid[c]) continue;
      for (const step of offsets) {
        const limit = Math.abs(step) === 1 || Math.abs(step) === W ? 0.9 : 0.9 * Math.SQRT2;
        if (Math.abs(heights[c] - heights[c + step]) > limit) { grid[c] = 1; break; }
      }
    }
  }
  // Pockets that nobody can walk into count as solid, so that no work is ever ordered there.
  const open = new Uint8Array(N), todo = [cj(HOMES[0].z) * W + ci(HOMES[0].x)]; open[todo[0]] = 1;
  while (todo.length) { const c = todo.pop()!; for (const d of [-1, 1, -W, W]) { const n = c + d; if (n >= 0 && n < N && !grid[n] && !open[n]) { open[n] = 1; todo.push(n); } } }
  for (let c = 0; c < N; c++) if (!open[c]) grid[c] = 1;
});
export const blocked = (p: P) => grid[cj(p.z) * W + ci(p.x)] === 1;

/** Closest walkable point, searched in growing rings. */
export function nearestFree(p: P): P {
  if (!blocked(p)) return { x: p.x, z: p.z };
  const i0 = ci(p.x), j0 = cj(p.z);
  for (let r = 1; r < 40; r++) {
    let best: P | null = null, bd = Infinity;
    for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) {
      if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== r || i < 0 || j < 0 || i >= W || j >= H || grid[j * W + i]) continue;
      const q = at(i, j), d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < bd) { bd = d; best = q; }
    }
    if (best) return best;
  }
  return { x: 0, z: 0 };
}

/**
 * What was built during a match. The low four bits are walls of each side: rivals may break through, so paths lead
 * across them at a price. The high four bits stop the friends of each side for good, like houses and one's own walls.
 */
export const HARD = 0xf0;
export const newFence = () => new Uint8Array(N);
/** What is known about wide areas, for each fence: one bit a cell for every kind of `hard` that was asked about. */
const wide = new WeakMap<Uint8Array, { open: Uint8Array; kinds: number[] }>();
/** The fence has changed: forget what was known about it. */
export const refenced = (fence: Uint8Array) => { const w = wide.get(fence); if (w) { w.open.fill(0); w.kinds.length = 0; } };
export const cell = (p: P) => cj(p.z) * W + ci(p.x);
export function clear(a: P, b: P, fence?: Uint8Array, bit = 0): boolean {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.35), dx = b.x - a.x, dz = b.z - a.z;
  for (let k = 1; k <= n; k++) { const c = cj(a.z + (dz * k) / n) * W + ci(a.x + (dx * k) / n); if (grid[c] || (fence && fence[c] & bit)) return false; }
  return true;
}

/** Closest place outside a building, for goals inside one. */
function beyond(p: P, fence: Uint8Array | undefined, hard: number): P {
  if (!fence || !hard || !(fence[cell(p)] & hard)) return p;
  for (let r = 1; r < 12; r++) for (let k = 0; k < 16; k++) { const q = { x: p.x + Math.cos(k * 0.3927) * r, z: p.z + Math.sin(k * 0.3927) * r }; if (!blocked(q) && !(fence[cell(q)] & hard)) return q; }
  return p;
}
const LARGE = 5000, todo = new Int32Array(LARGE + 8);
/** Is `b` in a small yard closed off from `a`? Looks around `b` only, and remembers what turned out to be open land. */
function closed(S: number, T: number, fence: Uint8Array, hard: number): boolean {
  let w = wide.get(fence); if (!w) wide.set(fence, (w = { open: new Uint8Array(N), kinds: [] }));
  let i = w.kinds.indexOf(hard); if (i < 0 && w.kinds.length < 8) i = w.kinds.push(hard) - 1; const flag = i < 0 ? 0 : 1 << i, open = w.open; if (open[T] & flag) return false;
  stamp++; let end = 1; todo[0] = T; mark[T] = stamp;
  for (let k = 0; k < end; k++) { const c = todo[k]; if (c === S) return false; if (end > LARGE) { for (let q = 0; q < end; q++) open[todo[q]] |= flag; return false; } for (let q = 0; q < 4; q++) { const n = q === 0 ? c - 1 : q === 1 ? c + 1 : q === 2 ? c - W : c + W; if (n < 0 || n >= N || mark[n] === stamp || grid[n] || fence[n] & hard) continue; mark[n] = stamp; todo[end++] = n; } }
  return true;
}
/** A heap of cells to visit, cheapest first. It is kept between searches, so that a search allocates nothing. */
let hk = new Float64Array(4096), hv = new Int32Array(4096), size = 0;
function push(f: number, v: number) {
  if (size === hk.length) { const k = new Float64Array(size * 2), q = new Int32Array(size * 2); k.set(hk); q.set(hv); hk = k; hv = q; }
  let i = size++; while (i > 0) { const q = (i - 1) >> 1; if (hk[q] <= f) break; hk[i] = hk[q]; hv[i] = hv[q]; i = q; }
  hk[i] = f; hv[i] = v;
}
function pop(): number {
  const top = hv[0], n = --size, f = hk[n], v = hv[n]; if (!n) return top;
  let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= f) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; }
  hk[i] = f; hv[i] = v; return top;
}
/** Does the straight line stay on the roads? */
function along(a: P, b: P, on: Uint8Array): boolean {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.35); for (let k = 0; k <= n; k++) if (!on[cell({ x: a.x + ((b.x - a.x) * k) / (n || 1), z: a.z + ((b.z - a.z) * k) / (n || 1) })]) return false; return true;
}
/** `roads` are places where one walks faster, by kind, with the price of a metre on each. */
export function findPath(a: P, goal: P, fence?: Uint8Array, bit = 0, roads?: { on: Uint8Array; ease: readonly number[] }): P[] {
  const b = beyond(nearestFree(goal), fence, bit & HARD), s = nearestFree(a);
  if (!roads && clear(s, b, fence, bit)) return [b];
  const S = cj(s.z) * W + ci(s.x), T = cj(b.z) * W + ci(b.x), hard = bit & HARD;
  // When there is no way in, people walk up to whatever is in the way and stop.
  const stop = !!fence && hard > 0 && (closed(S, T, fence, hard) || closed(T, S, fence, hard)); stamp++;
  const ti = T % W, tj = (T / W) | 0;
  const h = (c: number) => { const dx = Math.abs((c % W) - ti), dy = Math.abs(((c / W) | 0) - tj); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  const guess = roads ? Math.min(...roads.ease) : 1.25;
  g[S] = 0; mark[S] = stamp; from[S] = -1; size = 0; push(h(S) * guess, S);
  while (size) {
    const c = pop();
    if (c === T) break;
    if (shut[c] === stamp) continue;
    shut[c] = stamp;
    const i = c % W, j = (c / W) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const x = i + di, y = j + dj;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const n = y * W + x;
      if (grid[n] || shut[n] === stamp || (di && dj && (grid[j * W + x] || grid[y * W + i]))) continue;
      if (!stop && fence && fence[n] & hard) continue;
      const ng = g[c] + (di && dj ? 1.414 : 1) * (roads ? roads.ease[roads.on[n]] : 1) + (fence && fence[n] & bit ? (stop ? 3 : 16) : 0);
      if (mark[n] !== stamp || ng < g[n]) { mark[n] = stamp; g[n] = ng; from[n] = c; push(ng + h(n) * guess, n); }
    }
  }
  if (mark[T] !== stamp) return [];
  const raw: P[] = [b];
  for (let c = from[T]; c >= 0 && c !== S; c = from[c]) raw.push(at(c % W, (c / W) | 0));
  raw.reverse(); if (stop) { const k = raw.findIndex((p) => fence![cell(p)] & hard); if (k >= 0) raw.length = k; if (!raw.length) return []; }
  const out: P[] = [];
  let cur = s, k = 0;
  while (k < raw.length) {
    let n = Math.min(raw.length - 1, k + 60);
    if (roads) {
      // Straighten only as far as the ground stays the same, or a shortcut would leave the road that was worth the detour.
      const way = roads.on[cell(raw[k])] > 0; let e = k; while (e < n && roads.on[cell(raw[e + 1])] > 0 === way) e++; n = e;
      if (way) { if (clear(cur, raw[k], fence, bit)) { out.push(raw[k]); cur = raw[k]; } while (n > k && !along(cur, raw[n], roads.on)) n--; }
    }
    while (n > k && !clear(cur, raw[n], fence, bit)) n--;
    out.push(raw[n]); cur = raw[n]; k = n + 1;
  }
  return out;
}
