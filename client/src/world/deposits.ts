import * as THREE from 'three';
import { ORES, ROCKS, dist } from '../../../shared/map.ts';
import { Geo, duskify, rng } from './geo.ts';

/**
 * Where stone and iron come to the surface: tilted beds of rock that break off in steps, split boulders beside them, and rubble that thins out into
 * the grass. Limestone is pale and warm. Iron ore is dark, with rusty beds between the others and a vein that catches the light.
 */
export type Vein = 'stone' | 'iron';
const TONE: Record<Vein, { bed: string[]; top: string; seam: string; glint?: string }> = {
  stone: { bed: ['#b5ab9b', '#a1978a', '#c4baa8', '#8f877e'], top: '#d2c9b8', seam: '#7b736c' },
  iron: { bed: ['#635b62', '#544d56', '#7d4a3b', '#6e6468'], top: '#7c7072', seam: '#8f5038', glint: '#959aa8' },
};
/** Beds of rock on top of each other, some thick and some thin. `lean` is how far they tip along x. They break off in steps towards the front and steeply at the back, and corners are missing. */
function beds(g: Geo, r: () => number, k: Vein, o: { x?: number; z?: number; w: number; d: number; h: number; n: number; lean: number; turn: number; taper: number }) {
  const t = TONE[k], N = 13, rim = Array.from({ length: N }, (_, i) => { const a = ((i + (r() - 0.5) * 0.8) / N) * 6.283, s = Math.sin(a), c = Math.cos(a), q = 1 / Math.max(Math.abs(s) * 0.86 + Math.abs(c) * 0.24, Math.abs(c) * 0.86 + Math.abs(s) * 0.24), v = 0.8 + r() * 0.26; return [s * q * v, c * q * v]; });
  const thick = Array.from({ length: o.n }, () => 0.35 + r() * r() * 1.5), sum = thick.reduce((a, b) => a + b, 0);
  g.at(o.x ?? 0, 0, o.z ?? 0, o.turn, () => {
    let y = -0.45, below: number[][] | null = null; const from = Math.floor(r() * 4), gone = rim.map(() => 0);
    for (let l = 0; l < o.n; l++) {
      const f = l / Math.max(1, o.n - 1), high = ((o.h + 0.45) * thick[l]) / sum, col = t.bed[(from + l) % 4], other = t.bed[(from + l + 1) % 4], shade = 0.88 + r() * 0.18, slip = (r() - 0.5) * 0.07;
      // What broke off stays gone further up.
      rim.forEach(([, b], i) => { gone[i] += r() * o.taper * (0.18 + Math.max(0, b) * 0.5) * (l ? 1 : 0); if (l && r() > 0.8) gone[i] += 0.12 + r() * 0.14; });
      const ring = (h: number, q: number) => rim.map(([a, b], i) => { const v = Math.max(0.22, 1 - gone[i]) * q, x = (a * o.w * v) / 2 + slip * o.w, z = (b * o.d * v) / 2 - f * o.taper * 0.16 * o.d; return [x, h + x * o.lean + z * o.lean * 0.4, z]; });
      const foot = ring(y, 1), head = ring(y + high * 0.9, 0.975), lip = ring(y + high, 0.93);
      for (let i = 0; i < N; i++) { const j = (i + 1) % N, c = r() > 0.74 ? other : col; if (below) g.quad(below[i], below[j], foot[j], foot[i], r() > 0.4 ? t.top : col, 0.72 + r() * 0.2); g.quad(foot[i], foot[j], head[j], head[i], c, shade * (0.84 + r() * 0.26)); g.quad(head[i], head[j], lip[j], lip[i], c, shade * (1.02 + r() * 0.12)); }
      if (l === o.n - 1) { const mid = [0, 1, 2].map((q) => lip.reduce((a, p) => a + p[q], 0) / N); mid[1] += 0.05; for (let i = 0; i < N; i++) g.tri(lip[i], lip[(i + 1) % N], mid, t.top, 0.86 + r() * 0.16); }
      // Lumps of bare metal sit in the beds.
      if (t.glint && l) for (let i = 0; i < N; i++) if (r() > 0.88) { const p = foot[i], q = head[(i + 1) % N], v = r(); g.lump(0.06 + r() * 0.06, t.glint, p[0] * (1 - v) + q[0] * v, p[1] * 0.5 + q[1] * 0.5, p[2] * (1 - v) + q[2] * v, 0.3, 0, 0.8, 0.2); }
      below = lip; y += high;
    }
  });
}
/** The heart of a deposit, a boulder that split off, and a few small stones. */
export function depositGeo(k: Vein, part: 0 | 1 | 2): THREE.BufferGeometry {
  const g = new Geo(360 + part + (k === 'iron' ? 10 : 0)), r = rng((k === 'iron' ? 91 : 71) + part), t = TONE[k];
  if (part === 0) { beds(g, r, k, { x: -0.7, z: -0.5, w: 3.5, d: 3.2, h: 2.9, n: 8, lean: 0.24, turn: 0.1, taper: 0.5 }); beds(g, r, k, { x: 1.75, z: 0.1, w: 2.5, d: 2.7, h: 1.75, n: 6, lean: 0.3, turn: -0.12, taper: 0.55 }); beds(g, r, k, { x: 0.3, z: 2, w: 2.3, d: 1.4, h: 0.7, n: 3, lean: 0.2, turn: 0.3, taper: 0.4 }); beds(g, r, k, { x: -2.4, z: 1.1, w: 1.3, d: 1.5, h: 0.85, n: 3, lean: 0.34, turn: 0.7, taper: 0.4 }); }
  if (part === 1) { beds(g, r, k, { w: 2, d: 1.6, h: 1.05, n: 5, lean: 0.3, turn: 0, taper: 0.5 }); beds(g, r, k, { x: 1.25, z: 0.6, w: 1.1, d: 0.9, h: 0.4, n: 2, lean: -0.25, turn: 1, taper: 0.3 }); }
  if (part === 2) for (let i = 0; i < 7; i++) { const a = i * 2.4, d = 0.25 + i * 0.16, s = 0.34 - i * 0.032; g.lump(s, i === 1 && t.glint ? t.seam : t.bed[i % 4], Math.cos(a) * d, s * 0.35, Math.sin(a) * d, 0.24, i < 2 ? 1 : 0, 0.72, 0.12); }
  return g.ground(0.7, 1.4).build();
}
/** Weathered stone: grain, darker streaks and pale edges of the beds, without a picture. */
export function depositMat() {
  const mat = duskify(new THREE.MeshLambertMaterial({ vertexColors: true })), base = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, q) => { base.call(mat, s, q); s.fragmentShader = s.fragmentShader.replace('void main() {', `float dh(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    float dn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(dh(i), dh(i + vec3(1, 0, 0)), f.x), mix(dh(i + vec3(0, 1, 0)), dh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(dh(i + vec3(0, 0, 1)), dh(i + vec3(1, 0, 1)), f.x), mix(dh(i + vec3(0, 1, 1)), dh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
    void main() {`).replace('#include <color_fragment>', '#include <color_fragment>\n float grainy = dn(vW * vec3(1.1, 2.6, 1.1)) * 0.6 + dn(vW * 5.5) * 0.4; diffuseColor.rgb *= 0.80 + grainy * 0.42; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.83, 0.66), smoothstep(0.58, 0.78, dn(vW * 0.9 + 4.0)) * 0.55);'); };
  mat.customProgramCacheKey = () => 'deposit'; return mat;
}
/** Where the three parts lie. A quarry or a shaft in the middle takes the place of whatever is close to it. */
export function deposits(k: Vein, r: () => number): { x: number; z: number; s: number; rot: number }[][] {
  const all: { x: number; z: number; s: number; rot: number }[][] = [[], [], []];
  for (const q of k === 'stone' ? ROCKS : ORES) {
    const s = 'rich' in q && !q.rich ? 0.78 : 1, way = (dist(q, { x: 0, z: 0 }) * 7.3) % 6.283, put = (part: number, a: number, d: number, size: number, rot: number) => all[part].push({ x: q.x + Math.cos(a) * d * s, z: q.z + Math.sin(a) * d * s, s: size * s, rot });
    // All beds of one place tip the same way, more or less.
    const rot = 0.4 + Math.sin(way) * 0.5; put(0, way, 0.9, 1.12, rot); for (let i = 0; i < 5; i++) put(1, way + 0.9 + i * 1.2 + r() * 0.4, 4 + r() * 1.7, 0.75 + r() * 0.55, rot + (r() - 0.5) * 0.7); for (let i = 0; i < 9; i++) put(2, way + i * 0.7 + r() * 0.4, 3.4 + r() * 3.6, 0.75 + r() * 0.8, r() * 6.283);
  }
  return all;
}
