import type * as THREE from 'three';
import { MAP, W, H, FORESTS, biomeAt, dist } from '../../../shared/map.ts';
import type { P } from '../../../shared/types.ts';
import { Geo, rng } from './geo.ts';
import { noise2 } from './coast.ts';

/**
 * Wild flowers of the balk, each kind in a crowd of its own: thick in the middle, a few strays around it, no line where it ends.
 * Looks alone. Every plant gives way by itself, so a building only takes a bite out of a crowd.
 */
export type Bloom = 'sunflower' | 'poppy' | 'lupin' | 'daisy' | 'flax';
export interface Drift { x: number; z: number; r: number; seed: number; bloom: Bloom }
const ORDER: Bloom[] = ['sunflower', 'poppy', 'lupin', 'sunflower', 'daisy', 'flax'];
/** Metres between two plants, and size. */
const SOWN: Record<Bloom, { gap: number; s: number; vary: number }> = { sunflower: { gap: 0.95, s: 0.85, vary: 0.45 }, poppy: { gap: 0.95, s: 1, vary: 0.5 }, lupin: { gap: 0.9, s: 1, vary: 0.55 }, daisy: { gap: 0.95, s: 1, vary: 0.5 }, flax: { gap: 0.9, s: 0.9, vary: 0.45 } };

/** The crowds of this match. */
export let DRIFTS: Drift[] = [];
/** How far the thick part of a crowd reaches in a direction: a lobed shape, never a circle. */
const reach = (q: Drift, a: number) => q.r * (0.8 + 0.2 * Math.sin(2 * a + q.seed) + 0.14 * Math.sin(3 * a + q.seed * 2.3) + 0.07 * Math.sin(5 * a + q.seed * 4.1));
/** Animals and big things walk around sunflowers. The closest place beside those that `p` stands in, or null. */
export function beside(p: P, pad = 0.6): P | null {
  for (const q of DRIFTS) { if (q.bloom !== 'sunflower') continue; const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz); if (d > q.r * 1.25 + pad) continue; const a = Math.atan2(dz, dx), R = reach(q, a) + pad; if (d < R) return { x: q.x + Math.cos(a) * R, z: q.z + Math.sin(a) * R }; }
  return null;
}
/** Is there no crowd of flowers within `pad` metres? */
export const clear = (p: P, pad: number) => DRIFTS.every((q) => { const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz); return d > q.r * 1.25 + pad || d > reach(q, Math.atan2(dz, dx)) + pad; });

/** Sows the land. `ok` says whether a spot is free for that many metres around. */
export function sow(ok: (x: number, z: number, pad: number) => boolean) {
  DRIFTS = []; if (MAP !== 'balk') return;
  const r = rng(808), most = 30;
  for (let i = 0; i < 9000 && DRIFTS.length < most; i++) {
    // Two or three crowds lie near each other, and then comes open grass.
    const n = DRIFTS.length, by = n % 5 === 1 || n % 5 === 3 ? DRIFTS[n - 1] : null, R = by ? 4.5 + r() * 2.5 : 7 + r() * 4, a = r() * 6.283, d = by ? by.r + R + 1 + r() * 4 : 0;
    const x = by && i % 60 ? by.x + Math.cos(a) * d : (r() - 0.5) * (W - 30), z = by && i % 60 ? by.z + Math.sin(a) * d : (r() - 0.5) * (H - 30);
    if (Math.abs(x) > W / 2 - R - 4 || Math.abs(z) > H / 2 - R - 4 || biomeAt({ x, z }) !== 'meadow' || !ok(x, z, R * 0.6) || FORESTS.some((f) => dist(f, { x, z }) < f.r + R) || DRIFTS.some((q) => dist(q, { x, z }) < q.r + R + (q === by ? 0.5 : 10))) continue;
    DRIFTS.push({ x, z, r: R, seed: r() * 6.283, bloom: ORDER[n % ORDER.length] });
  }
}
/** Every single plant, by kind. */
export function plants(ok: (x: number, z: number) => boolean): { geo: THREE.BufferGeometry; tall: boolean; list: { x: number; z: number; s: number; rot?: number }[] }[] {
  const r = rng(515), lists = new Map<Bloom, { x: number; z: number; s: number; rot?: number }[]>();
  for (const q of DRIFTS) {
    const { gap, s, vary } = SOWN[q.bloom], list = lists.get(q.bloom) ?? []; lists.set(q.bloom, list); const far = q.r * 1.9;
    for (let u = -far; u <= far; u += gap) for (let v = -far; v <= far; v += gap) {
      const x = q.x + u + (r() - 0.5) * gap * 0.95, z = q.z + v + (r() - 0.5) * gap * 0.95, d = Math.hypot(x - q.x, z - q.z) / reach(q, Math.atan2(z - q.z, x - q.x)), dice = r(), size = r();
      // Full in the middle with small gaps, thinner and thinner outwards; the last strays stand alone.
      const thick = d < 0.55 ? 0.93 : d < 1 ? 0.93 - (d - 0.55) * 1.35 : d < 1.8 ? 0.2 * (1.8 - d) ** 2 : 0;
      if (dice > thick * (0.72 + noise2(x * 0.3 + 7, z * 0.3) * 0.7) || !ok(x, z)) continue;
      list.push({ x, z, s: (s + size * vary) * (1 - Math.min(0.28, d * 0.18)), rot: q.bloom === 'sunflower' ? 0.25 + (r() - 0.5) * 0.7 : undefined });
    }
  }
  return [...lists].map(([k, list]) => ({ geo: MAKE[k]().build(), tall: k === 'sunflower', list }));
}

const MAKE: Record<Bloom, () => Geo> = {
  sunflower: () => {
    const g = new Geo(502); g.cyl(0.03, 0.045, 1.7, 5, '#6f9148', 0, 0.85, 0); for (const [y, a] of [[0.5, 0.4], [0.8, 2.6], [1.1, 4.4]]) { const c = Math.cos(a), s = Math.sin(a); g.tri([0, y, 0], [c * 0.42 - s * 0.14, y + 0.12, s * 0.42 + c * 0.14], [c * 0.42 + s * 0.14, y + 0.12, s * 0.42 - c * 0.14], '#7da354'); g.tri([c * 0.42 - s * 0.14, y + 0.12, s * 0.42 + c * 0.14], [c * 0.62, y - 0.02, s * 0.62], [c * 0.42 + s * 0.14, y + 0.12, s * 0.42 - c * 0.14], '#6c9148'); }
    // The heads look up at the sun, so they can be seen from above.
    for (let i = 0; i < 12; i++) { const a = i * 0.5236, R = i % 2 ? 0.5 : 0.44, y = (v: number, u: number, up = 0) => [Math.cos(v) * u, 1.78 + Math.sin(v) * u * 0.6 + up * 0.8, 0.1 - Math.sin(v) * u * 0.8 + up * 0.6]; g.quad(y(a, 0.1, 0.02), y(a - 0.25, 0.3, 0.03), y(a, R), y(a + 0.25, 0.3, 0.03), i % 2 ? '#f7c93e' : '#eeb02e'); } g.cyl(0.15, 0.17, 0.08, 9, '#5e4026', 0, 1.81, 0.13, [0.93, 0, 0]); return g;
  },
  poppy: () => stems(503, 5, 0.5, (g, x, y, z, i) => { for (let k = 0; k < 4; k++) { const a = k * 1.571 + i, c = Math.cos(a), s = Math.sin(a); g.quad([x, y, z], [x + (c - s * 0.75) * 0.13, y + 0.09, z + (s + c * 0.75) * 0.13], [x + c * 0.21, y + 0.12, z + s * 0.21], [x + (c + s * 0.75) * 0.13, y + 0.09, z + (s - c * 0.75) * 0.13], k % 2 ? '#e0452f' : '#c93628'); } g.ball(0.05, '#3a2a30', x, y + 0.06, z, 0); }),
  daisy: () => stems(504, 6, 0.42, (g, x, y, z, i) => { for (let k = 0; k < 6; k++) { const a = k * 1.047 + i, c = Math.cos(a), s = Math.sin(a); g.quad([x, y + 0.01, z], [x + (c - s * 0.4) * 0.11, y + 0.03, z + (s + c * 0.4) * 0.11], [x + c * 0.18, y + 0.02, z + s * 0.18], [x + (c + s * 0.4) * 0.11, y + 0.03, z + (s - c * 0.4) * 0.11], k % 2 ? '#fffaf0' : '#f1e9da'); } g.ball(0.05, '#f0b83c', x, y + 0.03, z, 0, 0.7); }),
  flax: () => stems(505, 8, 0.52, (g, x, y, z, i) => g.ball(0.085, i % 3 ? '#6f86d0' : '#93a6e2', x, y + 0.02, z, 0, 0.7)),
  lupin: () => stems(506, 4, 0.45, (g, x, y, z, i) => { const [low, top] = i % 3 ? ['#7f62b8', '#b49ae0'] : ['#c06a9c', '#eab0cc']; g.loft([[x, y - 0.06, z, 0.09], [x, y + 0.08, z, 0.105], [x, y + 0.26, z, 0.075]], 6, low); g.loft([[x, y + 0.25, z, 0.075], [x, y + 0.42, z, 0.045], [x, y + 0.54, z, 0.01]], 6, top); }),
};
/** A bunch of thin stems with leaves, each carrying a flower. */
function stems(seed: number, n: number, high: number, flower: (g: Geo, x: number, y: number, z: number, i: number) => void) {
  const g = new Geo(seed), q = rng(seed); for (let i = 0; i < n; i++) { const a = i * 2.4, d = 0.06 + Math.sqrt(i / n) * 0.44, x = Math.cos(a) * d, z = Math.sin(a) * d, h = high + q() * 0.24; g.quad([x - 0.022, 0, z], [x + 0.022, 0, z], [x + 0.018, h, z], [x - 0.018, h, z], '#6f9a48'); g.tri([x, h * 0.1, z], [x + Math.cos(a) * 0.2, h * 0.5, z + Math.sin(a) * 0.2], [x + 0.05, h * 0.38, z - 0.05], i % 2 ? '#86b058' : '#759f4c'); flower(g, x, h, z, i); } return g;
}
