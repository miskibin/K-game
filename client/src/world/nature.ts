import type { P } from '../../../shared/types.ts';
import { BULB, lanternSites, shadeCaps, waysideLamp, type WildLight } from './wildLights.ts';
import { landscape, turf } from './turf.ts';
import { wearMap } from './wear.ts';
import * as THREE from 'three';
import { boundScenery } from './bounds.ts';
import { coarse as simple } from './coarse.ts';
import { clear, plants, sow } from './drifts.ts';
import { scenes } from './scenes.ts';
import { MAP, OPEN, GRANARIES, ROCKS, CASTLES, DENS, PACKS, WONDERS, FORESTS, H, HAMLETS, HOMES, HOUSES, LAMPS, RUINS, FIELDS, VILLAGE_R, W, bank, biomeAt, crag, dist, inSite, onBridge, roadDist, type Biome, ORES, OUTCROPS } from '../../../shared/map.ts';
import { CURIOS, hives, menhir, scarecrow, wreck } from './curios.ts';
import type { Glow } from './buildings.ts';
import type { Footprint } from './details.ts';
import { C, Geo, duskify, glowMat, rng, solidMat } from './geo.ts';
import { dryness, paintGround, groundTexture, landAt, type Shade } from './ground.ts';
import { ponds } from '../../../shared/relief.ts';
import { GROVE, LAND } from './theme.ts';
import { height } from './terrain.ts';
import { noise2, shore } from './coast.ts';

/**
 * A crown of overlapping lumps [radius, x, y, z]. Faces buried inside a neighbour are left out, the light falls off towards
 * the bottom of the whole crown, and loose leaves break the outline.
 */
interface Canopy { distant?: boolean; soft?: boolean }
export function crown(g: Geo, r: () => number, balls: number[][], tone: string, o: Canopy & { squash?: number; rough?: number; leaves?: number; low?: number } = {}) {
  const sq = o.squash ?? 0.88, y0 = Math.min(...balls.map((b) => b[2] - b[0] * sq)), y1 = Math.max(...balls.map((b) => b[2] + b[0] * sq)), light = (y: number, k = 1) => { const t = (y - y0) / (y1 - y0); return ((o.low ?? 0.56) + 0.56 * t) * k; };
  const lobes: { start: number; end: number; x: number; y: number; z: number; sq: number }[] = [];
  balls.forEach(([R, x, y, z], n) => {
    // Keep the large lobes on the skyline. A second subdivision on every
    // overlapping lobe just fills the interior and breaks up the light.
    const t = new Geo(Math.floor(r() * 1e6));
    const fine = R > (o.soft ? 1.4 : .95);
    const detail = o.distant ? Number(R > (o.soft ? 1.08 : .95)) : fine ? 2 : 1;
    t.lump(R, '#ffffff', x, y, z, (o.rough ?? .1) * (o.soft ? .78 : 1), detail, sq, 0);
    const p = t.pos, start = g.pos.length / 3;
    for (let i = 0; i < p.length; i += 9) {
      const c = [0, 1, 2].map((k) => (p[i + k] + p[i + 3 + k] + p[i + 6 + k]) / 3); if (balls.some((b, m) => m !== n && Math.hypot(c[0] - b[1], (c[1] - b[2]) / sq, c[2] - b[3]) < b[0] * (o.soft && !o.distant ? .79 : .86))) continue;
      const v = [p.slice(i, i + 3), p.slice(i + 3, i + 6), p.slice(i + 6, i + 9)];
      const variation = o.soft ? .94 + r() * .12 : .92 + r() * .16;
      const k = light(c[1], variation);
      g.tri(v[0], v[1], v[2], tone, k);
      if (R > .6 && r() < (o.leaves ?? .16) * (o.soft ? .54 : 1) && !o.distant) { const d = [c[0] - x, (c[1] - y) * 0.6, c[2] - z], L = Math.hypot(d[0], d[1], d[2]) || 1, e = (0.26 + r() * 0.2) * (o.soft ? .68 : 1); g.tri(v[0].map((q, a) => c[a] + (q - c[a]) * 0.62), v[1].map((q, a) => c[a] + (q - c[a]) * 0.62), c.map((q, a) => q + (d[a] / L) * e), tone, k * 1.1); }
    }
    if (o.soft) lobes.push({ start, end: g.pos.length / 3, x, y, z, sq });
  });
  return lobes;
}

/** Blend each facet with its own ellipsoid normal. A whole crown can have
 * several layers above the same patch of ground, each lit independently. */
function finishTree(g: Geo, lobes: ReturnType<typeof crown>) {
  const geo = g.build(), { position, normal } = geo.attributes;
  const n = new THREE.Vector3(), radial = new THREE.Vector3();
  for (const {start, end, x, y, z, sq} of lobes) {
    for (let i = start; i < end; i++) {
      radial.set(position.getX(i)-x, (position.getY(i)-y)/(sq*sq), position.getZ(i)-z).normalize();
      n.fromBufferAttribute(normal, i).lerp(radial, .52).normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
    }
  }
  return geo;
}
/** Trunk with spreading roots. */
function trunk(g: Geo, r: () => number, path: number[][], bark: string, roots = 5) { g.loft(path, 7, bark, undefined, 0.1); const w = path[0][3]; for (let i = 0; i < roots; i++) { const a = (i / roots) * 6.283 + r() * 0.6, c = Math.cos(a), s = Math.sin(a); g.loft([[c * w * 0.4, 0.55, s * w * 0.4, w * 0.4], [c * w * 1.15, 0.16, s * w * 1.15, w * 0.3], [c * w * 1.9, -0.06, s * w * 1.9, w * 0.12]], 5, bark, undefined, 0.1); } }

function pine(seed: number, tall: number) {
  const g = new Geo(seed), r = rng(seed), tiers = 6, n = 8; trunk(g, r, [[0, -0.1, 0, 0.36], [0.03, 0.8, 0, 0.27], [0, 1.9, 0.02, 0.22]], C.timberDark, 4);
  for (let t = 0; t < tiers; t++) {
    // Every tier is a skirt of branches that droop at the tips.
    const f = t / (tiers - 1), y = 1.15 + f * tall * 0.68, h = tall * (0.33 - f * 0.05), R = 2.2 * (1 - f * 0.74), tip = [(r() - 0.5) * 0.1, y + h, (r() - 0.5) * 0.1], off = r() * 6, col = ['#294d47', '#2f574f', '#366257', '#3e6d5f', '#477867', '#518570'][t];
    const p = Array.from({ length: 2 * n }, (_, k) => { const a = off + (k / (2 * n)) * Math.PI * 2, q = k % 2 ? 0.7 : 0.94 + r() * 0.2; return [Math.cos(a) * R * q, y + (k % 2 ? 0.2 : -0.24 - r() * 0.2), Math.sin(a) * R * q]; });
    for (let i = 0; i < 2 * n; i++) { const a = p[i], b = p[(i + 1) % (2 * n)], m = [a, b].map(([x, , z]) => [x * 0.5, 0, z * 0.5]), k = 0.86 + r() * 0.24, ya = y + h * 0.44, ua = [m[0][0], ya + (i % 2 ? -0.05 : 0.07), m[0][2]], ub = [m[1][0], ya + (i % 2 ? 0.07 : -0.05), m[1][2]]; g.tri(tip, ub, ua, col, k * 1.18); g.quad(ua, ub, b, a, col, k * (i % 2 ? 0.9 : 1)); g.tri(a, b, [0, y + 0.5, 0], '#1b3436'); }
  }
  g.cone(0.1, 0.5, 4, '#5f9478', 0, 1.15 + tall * 0.68 + tall * 0.28 + 0.12, 0); for (let i = 0; i < 5; i++) { const a = r() * 6.28; g.cone(0.09, 0.3, 5, '#7a5a40', Math.cos(a) * 0.95, 2 + r() * tall * 0.3, Math.sin(a) * 0.95, [Math.PI, 0, 0]); }
  return g.build();
}
function oak(canopy: Canopy, seed: number, tone: string, bark = C.timber) {
  const g = new Geo(seed), r = rng(seed), j = () => (r() - 0.5) * 0.5; trunk(g, r, [[0, -0.1, 0, 0.44], [0.04, 0.7, 0, 0.33], [-0.03, 1.7, 0.03, 0.28], [0.05, 3, 0, 0.24], [0, 3.9, 0, 0.12]], bark);
  for (const [x, z] of [[1.05, 0.25], [-1.05, 0.15], [0.1, -0.95], [-0.05, 0.95]]) g.loft([[0, 1.95 + r() * 0.3, 0, 0.17], [x * 0.55, 2.65, z * 0.55, 0.13], [x * 1.1, 3.4, z * 1.1, 0.08]], 5, bark, undefined, 0.1);
  const lobes = crown(g, r, [[1.75, 0, 4.4, 0], [1.25, 1.4 + j() * 0.4, 3.65, 0.4 + j()], [1.2, -1.35, 3.7 + j() * 0.5, 0.3 + j()], [1.1, 0.15, 3.5, 1.25], [1.1, 0.75, 5.3 + j(), -0.35], [1.0, -0.75, 5.15 + j(), 0.2], [1.12, 0, 3.75, -1.3], [0.8, 1.35, 4.75, -0.55], [0.7, -1.5, 4.65, -0.6], [0.62, 0.05, 6.05 + j() * 0.4, 0.1]], tone, canopy);
  return finishTree(g, lobes);
}
/** Slim, light and golden. */
function birch(canopy: Canopy, seed: number, tone: string) {
  const g = new Geo(seed), r = rng(seed); g.loft([[0, -0.1, 0, 0.27], [0.03, 0.5, 0, 0.2], [-0.04, 2.2, 0.03, 0.16], [0.05, 4.2, 0, 0.12], [0.08, 6, 0, 0.05]], 7, '#ece6dc', undefined, 0.05); g.cyl(0.24, 0.31, 0.3, 7, '#4a4244', 0, 0.05, 0);
  for (let i = 0; i < 13; i++) { const a = r() * 6.283, y = 0.45 + i * 0.29; g.at(0, y, 0, a, () => g.box(0.16 + r() * 0.14, 0.06 + r() * 0.05, 0.05, '#38323a', 0, 0, 0.175 - y * 0.012)); } for (const [x, z, y] of [[0.75, 0.2, 2.9], [-0.7, 0.1, 3.3], [0.1, -0.7, 3.6]]) g.loft([[0, y, 0, 0.08], [x, y + 0.85, z, 0.04]], 5, '#d9d2c6');
  const lobes = crown(g, r, [[1.12, 0, 4.2, 0], [1.0, 0.6, 5.1, 0.25], [0.92, -0.5, 5.4, -0.1], [0.8, 0.1, 6.35, 0], [0.7, -0.75, 4.25, 0.5], [0.62, 0.75, 4, -0.45], [0.5, 0.05, 7.05, 0], [0.55, -0.1, 3.5, -0.6]], tone, { ...canopy, squash: 1.1, leaves: 0.3, low: 0.66 });
  return finishTree(g, lobes);
}
/** Fir under heavy snow. */
function firn(seed: number, tall: number) {
  const g = new Geo(seed), r = rng(seed), n = 7; trunk(g, r, [[0, -0.1, 0, 0.36], [0, 0.8, 0, 0.27], [0, 1.8, 0, 0.2]], C.timberDark, 4); g.lump(0.95, '#e8eff7', 0.15, -0.12, 0.1, 0.12, 1, 0.3, 0.03);
  for (let t = 0; t < 5; t++) {
    const f = t / 4, y = 1.2 + f * tall * 0.62, h = tall * (0.34 - f * 0.04), R = 2.15 * (1 - f * 0.7), off = r() * 6, tip = [0, y + h, 0], col = ['#33605c', '#3b6b65', '#44766e', '#4d8177', '#578c80'][t], a = (k: number) => off + (k / (2 * n)) * Math.PI * 2;
    const p = Array.from({ length: 2 * n }, (_, k) => { const q = k % 2 ? 0.74 : 0.96 + r() * 0.14; return [Math.cos(a(k)) * R * q, y + (k % 2 ? 0.14 : -0.26 - r() * 0.14), Math.sin(a(k)) * R * q]; }), s = p.map(([x, yy, z], k) => { const q = (k % 2 ? 0.6 : 0.86) + r() * 0.05; return [x * q, yy + (y + h - yy) * (1 - q) * 0.72 + 0.17, z * q]; });
    for (let i = 0; i < 2 * n; i++) { const j = (i + 1) % (2 * n), k = 0.88 + r() * 0.2, w = (i % 2 ? '#e2ebf5' : '#f6f9fd'); g.quad([p[i][0] * 0.55, y + h * 0.42, p[i][2] * 0.55], [p[j][0] * 0.55, y + h * 0.42, p[j][2] * 0.55], p[j], p[i], col, k); g.tri(p[i], p[j], [0, y + 0.45, 0], '#1f3b40'); g.tri([tip[0], tip[1] + 0.12, tip[2]], s[j], s[i], w, 0.96 + r() * 0.06); g.quad(s[i], s[j], [s[j][0] * 0.96, s[j][1] - 0.16, s[j][2] * 0.96], [s[i][0] * 0.96, s[i][1] - 0.16, s[i][2] * 0.96], '#c3d3e6'); }
  }
  return g.build();
}
function palm(seed: number) {
  const g = new Geo(seed), r = rng(seed), P = [[0, -0.1], [0.08, 0.9], [0.24, 1.9], [0.48, 2.9], [0.8, 3.9], [1.18, 4.8], [1.45, 5.4]]; g.loft(P.map(([x, y], i) => [x, y, 0, 0.36 - i * 0.028]), 7, '#96714a', undefined, 0.12); for (let i = 0; i < 11; i++) { const t = (i + 0.5) / 11 * 5.4, k = P.findIndex((q) => q[1] > t), a = P[k - 1], b = P[k], u = (t - a[1]) / (b[1] - a[1]); g.cyl(0.33 - i * 0.012, 0.27 - i * 0.012, 0.13, 7, i % 2 ? '#7d5c3c' : '#ab8559', a[0] + (b[0] - a[0]) * u, t, 0, [0, i, -0.05 * i * 0.6]); }
  const x = 1.45, y = 5.4; for (let i = 0; i < 11; i++) {
    // Fronds are folded along the rib and cut into leaflets.
    const a = (i / 11) * 6.283 + r() * 0.35, up = i % 3 ? 0.55 : 1.05, c = Math.cos(a), s = Math.sin(a), col = ['#7a9b48', '#6a8e42', '#87a850'][i % 3], len = 2.6 + r() * 0.6, at = (t: number) => [x + c * t * len, y + 0.12 + up * Math.sin(t * 2.2) - t * t * (1.7 - up * 0.4), s * t * len], m = 6;
    for (let k = 0; k < m; k++) { const p = at(k / m), q = at((k + 1) / m), w = 0.5 * Math.sin(((k + 0.9) / (m + 0.6)) * Math.PI) + 0.06; for (const e of [-1, 1]) { const o = [p[0] + (q[0] - p[0]) * 1.15 - s * e * w, (p[1] + q[1]) / 2 - 0.24 * w - 0.05, p[2] + (q[2] - p[2]) * 1.15 + c * e * w]; if (e > 0) g.tri(p, o, q, col, 1.05 - k * 0.05); else g.tri(p, q, o, col, 0.86 - k * 0.04); } }
  }
  for (let i = 0; i < 4; i++) g.ball(0.2, i % 2 ? '#8a5a34' : '#a36c3e', x + Math.cos(i * 1.7) * 0.32, y - 0.18, Math.sin(i * 1.7) * 0.32, 1); return g.build();
}
function cactus(seed: number) {
  const g = new Geo(seed), r = rng(seed), stem = (path: number[][], c: string) => { g.loft(path, 9, c, undefined, 0.09); }; stem([[0, -0.1, 0, 0.36], [0, 0.6, 0, 0.43], [0, 2.2, 0, 0.42], [0, 2.95, 0, 0.36], [0, 3.25, 0, 0.18]], '#6c9654'); stem([[0.3, 1.35, 0, 0.17], [0.78, 1.4, 0, 0.21], [0.98, 1.72, 0, 0.22], [0.99, 2.4, 0, 0.22], [0.99, 2.62, 0, 0.1]], '#74a05a'); stem([[-0.3, 1.8, 0.05, 0.16], [-0.74, 1.86, 0.05, 0.19], [-0.92, 2.14, 0.05, 0.2], [-0.92, 2.7, 0.05, 0.19], [-0.92, 2.9, 0.05, 0.09]], '#6c9654');
  for (let i = 0; i < 34; i++) { const a = Math.floor(r() * 9) * 0.698, y = 0.4 + r() * 2.5; g.at(0, y, 0, a, () => g.cone(0.028, 0.16, 3, '#f0e6c8', 0, 0, 0.45, [1.4, 0, 0])); } for (const [x, y] of [[0, 3.32], [0.99, 2.7], [0.16, 3.22]]) { for (let k = 0; k < 5; k++) g.at(x, y, 0, k * 1.257, () => g.cone(0.07, 0.2, 4, '#e77fa8', 0, 0.05, 0.08, [0.7, 0, 0])); g.ball(0.055, '#ffe08a', x, y + 0.07, 0); } g.lump(0.42, '#d2a878', 0.6, 0.05, 0.42, 0.2, 1, 0.6); return g.build();
}
function deadTree(seed: number) {
  const g = new Geo(seed), r = rng(seed), b = '#5a4f48'; trunk(g, r, [[0, -0.1, 0, 0.48], [0.08, 0.8, 0.02, 0.35], [-0.06, 1.9, 0.05, 0.27], [0.14, 3, -0.04, 0.17], [0.05, 4, 0.05, 0.04]], b, 6);
  for (let i = 0; i < 7; i++) { const a = i * 0.95 + r() * 0.5, y = 1.6 + i * 0.27, l = 1.5 - i * 0.12 + r() * 0.4, c = Math.cos(a), s = Math.sin(a), w = 0.13 - i * 0.009, e = [c * l, y + l * 0.62, s * l]; g.loft([[0, y, 0, w], [c * l * 0.55, y + l * 0.2, s * l * 0.55, w * 0.7], [...e, 0.02]], 5, b, undefined, 0.12); g.loft([[c * l * 0.5, y + l * 0.2, s * l * 0.5, w * 0.5], [c * l * 0.75 - s * 0.35, y + l * 0.72, s * l * 0.75 + c * 0.35, 0.015]], 4, b); if (i % 2) for (let k = 0; k < 3; k++) { const t = 0.35 + k * 0.22, h = 0.45 + r() * 0.6; g.tri([c * l * t - 0.09, y + l * t * 0.45, s * l * t], [c * l * t, y + l * t * 0.45 - h, s * l * t], [c * l * t + 0.09, y + l * t * 0.45, s * l * t], '#8a9c66', 0.85 + r() * 0.3); } }
  g.lump(0.42, '#74905a', 0.3, 0.3, 0.25, 0.2, 1, 0.5); for (let i = 0; i < 3; i++) g.cyl(0.17, 0.1, 0.07, 6, '#c98a5a', 0.33, 0.9 + i * 0.24, 0.08 - i * 0.05); g.ball(0.12, '#1b171a', 0.02, 1.75, 0.27, 1, 1.4); return g.build();
}
function willow(canopy: Canopy, seed: number) {
  const g = new Geo(seed), r = rng(seed); trunk(g, r, [[0, -0.1, 0, 0.58], [0.1, 0.8, 0, 0.42], [-0.05, 1.8, 0.04, 0.36], [0.05, 3, 0, 0.26], [0, 4, 0, 0.1]], '#5d4e42', 6); const lobes = crown(g, r, [[1.55, 0, 4.1, 0], [1.05, 1.15, 3.85, 0.25], [1.05, -1.1, 3.9, -0.2], [0.95, 0.1, 3.8, 1.15], [0.95, -0.1, 3.85, -1.15]], '#718f56', { ...canopy, squash: 0.78 });
  // Curtains of thin hanging boughs.
  for (let i = 0; i < 38; i++) { const a = i * 0.62 + r() * 0.3, d = 1.35 + r() * 0.75, c = Math.cos(a), s = Math.sin(a), y = 3.95 - (d - 1.35) * 0.7, h = 1.7 + r() * 1.5, w = 0.13 + r() * 0.08, o = 0.1 + r() * 0.12, tone = ['#5f8049', '#6b8d50', '#7b9b5b'][i % 3], p = (t: number, k: number) => [c * (d + Math.sin(t * 2.4) * o * 2) - s * w * k, y - h * t, s * (d + Math.sin(t * 2.4) * o * 2) + c * w * k]; g.quad(p(0, -1), p(0, 1), p(0.5, 1.15), p(0.5, -1.15), tone, 1.06); g.tri(p(0.5, -1.15), p(0.5, 1.15), p(1, 0), tone, 0.8); }
  return finishTree(g, lobes);
}
/** Scots pine of the heath: a tall red trunk with flat cushions of needles. */
function scots(canopy: Canopy, seed: number) {
  const g = new Geo(seed), r = rng(seed); trunk(g, r, [[0, -0.1, 0, 0.4], [0.08, 1, 0, 0.29], [-0.08, 2.6, 0.04, 0.23], [0.12, 4.4, 0, 0.17], [0.02, 6, 0, 0.07]], '#8a5f48', 5); for (let i = 0; i < 4; i++) g.loft([[0, 1.3 + i * 0.5, 0, 0.07], [Math.cos(i * 2) * 0.5, 1.4 + i * 0.5, Math.sin(i * 2) * 0.5, 0.02]], 4, '#6d5148');
  const pads: number[][] = [[1.15, 1.1, 4.2, 0.3], [1.05, -1.15, 4.7, -0.1], [0.95, 0.2, 5, -1.05], [0.9, -0.2, 4.35, 1.1], [1.2, 0.1, 6, 0.05], [0.75, 0.8, 5.5, 0.4]]; for (const [, x, y, z] of pads) g.loft([[0, y - 0.75, 0, 0.1], [x * 0.6, y - 0.3, z * 0.6, 0.07], [x, y, z, 0.04]], 5, '#9a6a4e'); const lobes = crown(g, r, pads, '#4f7a62', { ...canopy, squash: 0.46, leaves: 0.45, rough: 0.13 }); return finishTree(g, lobes);
}

/** Every kind of tree, by the number used in `theme.ts`. */
const plant = (style: Canopy) => [pine(1, 6.4), pine(2, 7.4), pine(3, 5.6), oak(style, 4, '#66894c'), oak(style, 5, '#547f4c'), oak(style, 6, '#7b9250'), oak(style, 12, '#bd8446'), oak(style, 13, '#a9643e'), birch(style, 14, '#cfae4c'), birch(style, 15, '#c8c455'), oak(style, 16, '#d498b0', '#6b4a46'), oak(style, 17, '#dcb9c6', '#6b4a46'), firn(18, 6.6), firn(19, 5.2), palm(20), cactus(21), deadTree(22), willow(style, 23), scots(style, 24)];
// The gallery can switch between modes. Never reuse a Siege crown in Sim.
const forests = new Map<number, THREE.BufferGeometry[]>();
const casts = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
export function treeModels(soft: boolean, distant = false) {
  const key = Number(soft) * 2 + Number(distant);
  let models = forests.get(key);
  if (!models) {
    models = plant({ soft, distant });
    forests.set(key, models);
    // The light needs the same silhouette as the colour pass.
    for (const g of models) casts.set(g, simple(g, .004, true));
  }
  return models;
}

interface Loose { x: number; z: number; m: THREE.InstancedMesh; i: number; r: number }
const PATCH = 16;
/** Trees of the forests. They fall one by one and slowly grow back. */
export class Woods {
  private trees: { x: number; z: number; forest: number; m: THREE.InstancedMesh; i: number; full: THREE.Matrix4; down: boolean; t: number; dir: number; /** Size it has now, and the one it had when it was struck down. */ size: number; from: number; /** When it fell: the oldest gaps close first. */ turn: number; gone: boolean; stump: { m: THREE.InstancedMesh; i: number; full: THREE.Matrix4 } | null }[] = []; private turns = 0;
  private known: number[] = FORESTS.map(() => 0); private moving = new Set<number>();
  /** Every tree of the land, also those that nobody can fell. */ readonly all: { x: number; z: number }[] = [];
  add(x: number, z: number, m: THREE.InstancedMesh, i: number) { const forest = FORESTS.findIndex((f) => dist(f, { x, z }) < f.r + 0.1); if (forest >= 0) this.trees.push({ x, z, forest, m, i, full: new THREE.Matrix4().fromArray(m.instanceMatrix.array, i * 16), down: false, t: 1, dir: x * 7, size: 1, from: 1, turn: 0, gone: false, stump: null }); }
  /** The stump of the tree at this very spot. It stays hidden until the tree is down. */
  stump(x: number, z: number, m: THREE.InstancedMesh, i: number) { const q = this.trees.find((t) => t.x === x && t.z === z); if (q) { q.stump = { m, i, full: new THREE.Matrix4().fromArray(m.instanceMatrix.array, i * 16) }; this.bare(q, 0); } }
  private bare(q: Woods['trees'][number], k: number) { if (!q.stump) return; const { m, i, full } = q.stump; m.setMatrixAt(i, new THREE.Matrix4().copy(full).scale(new THREE.Vector3(k, k, k))); m.instanceMatrix.needsUpdate = true; }
  /** Patches of small things, and how far away they are still worth drawing. */
  cells: { m: THREE.InstancedMesh; x: number; z: number; r: number; far: number }[] = []; private crowns: { m: THREE.InstancedMesh; x: number; z: number; near: THREE.BufferGeometry; far: THREE.BufferGeometry }[] = [];
  /** Two shapes of the same tree: from a distance nobody can count the leaves. */
  two(m: THREE.InstancedMesh, far: THREE.BufferGeometry) { const b = m.boundingSphere!; this.crowns.push({ m, x: b.center.x, z: b.center.z, near: m.geometry, far }); }
  private shown: THREE.BufferGeometry[] = [];
  /** Lends the trees their lighter shapes while shadows are drawn. */
  cast(on: boolean) { this.crowns.forEach((c, i) => { if (on) { this.shown[i] = c.m.geometry; c.m.geometry = casts.get(c.m.geometry) ?? c.m.geometry; } else c.m.geometry = this.shown[i]; }); }
  private lastEye = new THREE.Vector3(Infinity, Infinity, Infinity);
  thin(cam: THREE.Vector3) {
    if (cam.equals(this.lastEye)) return;
    this.lastEye.copy(cam);
    const y2 = cam.y * cam.y;
    for (const c of this.crowns) {
      const limit = c.m.geometry === c.far ? 225 : 245;
      c.m.geometry = (c.x - cam.x) ** 2 + (c.z - cam.z) ** 2 + y2 > limit * limit ? c.far : c.near;
    }
    for (const c of this.cells) {
      const reach = c.far * c.far - y2;
      c.m.visible = reach > 0 && (c.x - cam.x) ** 2 + (c.z - cam.z) ** 2 < (c.r + Math.sqrt(reach)) ** 2;
    }
  }
  // Index by the point that gives way (a whole pond can share one point).
  // Restoring a town or erecting a long wall should not scan every grass blade for each piece.
  private patches = new Map<string, Loose[]>();
  private radius = 0;
  private gone: { m: THREE.InstancedMesh; i: number; was: THREE.Matrix4 }[] = [];
  scatter(q: Loose) {
    const key = `${Math.floor(q.x / PATCH)},${Math.floor(q.z / PATCH)}`;
    let patch = this.patches.get(key);
    if (!patch) this.patches.set(key, (patch = []));
    patch.push(q); this.radius = Math.max(this.radius, q.r);
  }
  private *around(x: number, z: number, w: number, d: number) {
    for (let i = Math.floor((x - w) / PATCH); i <= Math.floor((x + w) / PATCH); i++) {
      for (let j = Math.floor((z - d) / PATCH); j <= Math.floor((z + d) / PATCH); j++) {
        const patch = this.patches.get(`${i},${j}`);
        if (patch) yield* patch;
      }
    }
  }
  occupied(x: number, z: number) {
    for (const q of this.around(x, z, 1.6, 1.6)) {
      if (q.r === 0 && Math.abs(q.x - x) < 1.6 && Math.abs(q.z - z) < 1.6 && q.m.castShadow) return true;
    }
    return false;
  }
  tidy(x: number, z: number, w: number, d: number) {
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const q of this.around(x, z, w + this.radius, d + this.radius)) {
      if (Math.abs(q.x - x) >= w + q.r || Math.abs(q.z - z) >= d + q.r) continue;
      const was = new THREE.Matrix4(); q.m.getMatrixAt(q.i, was);
      if (was.elements[0] === 0 && was.elements[5] === 0 && was.elements[10] === 0) continue;
      this.gone.push({ m: q.m, i: q.i, was });
      q.m.setMatrixAt(q.i, none); q.m.instanceMatrix.needsUpdate = true;
    }
    this.trees.forEach((q, i) => { if (Math.abs(q.x - x) < w && Math.abs(q.z - z) < d) { q.gone = true; this.moving.delete(i); this.hits.delete(i); this.bare(q, 0); } });
  }
  /** Is something loose still at this place? */
  has(m: THREE.InstancedMesh, i: number) { return m.instanceMatrix.array[i * 16] !== 0; }
  /** A new match: every tree stands, no stump shows, and whatever gave way to buildings is back. */
  reset() {
    for (const q of this.gone) { q.m.setMatrixAt(q.i, q.was); q.m.instanceMatrix.needsUpdate = true; } this.gone = []; this.moving.clear(); this.hits.clear(); this.known.fill(0);
    for (const q of this.trees) { q.down = q.gone = false; q.t = q.size = q.from = 1; q.m.setMatrixAt(q.i, q.full); q.m.instanceMatrix.needsUpdate = true; this.bare(q, 0); }
  }
  felled(forest: number) { return this.known[forest]; }
  /** Matches the number of felled trees; those nearest to the woodcutters go first, grown ones before saplings. */
  set(forest: number, felled: number, near: { x: number; z: number }[]) {
    while (this.known[forest] < felled) {
      this.known[forest]++; let b = -1, bd = Infinity; this.trees.forEach((q, i) => { if (q.forest !== forest || q.down || q.gone) return; const d = (near.length ? Math.min(...near.map((p) => dist(p, q))) : i) + (q.t < 1 ? 1000 : 0); if (d < bd) { bd = d; b = i; } }); if (b < 0) continue;
      const q = this.trees[b], w = near.find((p) => dist(p, q) < 3.5); if (w) q.dir = Math.atan2(-(q.x - w.x), q.z - w.z); q.down = true; q.t = 0; q.from = q.size; q.turn = ++this.turns; this.moving.add(b);
    }
    while (this.known[forest] > felled) { this.known[forest]--; let b = -1; this.trees.forEach((q, i) => { if (q.forest === forest && q.down && !q.gone && (b < 0 || q.turn < this.trees[b].turn)) b = i; }); if (b >= 0) { this.trees[b].down = false; this.trees[b].t = 0; this.moving.add(b); } }
  }
  /** The standing tree of a forest closest to somebody, leaving out those that others work at. */
  near(p: { x: number; z: number }, taken: Set<number>) { let b = -1, bd = Infinity; this.trees.forEach((q, i) => { if (q.down || q.gone || q.t < 1 || taken.has(i)) return; const d = dist(q, p); if (d < bd) { bd = d; b = i; } }); return b; }
  at(i: number) { return this.trees[i] ?? null; }
  get count() { return this.trees.length; }
  /** The tip of a tree, and `w`, how wide its crown is. */
  top(i: number): (THREE.Vector3 & { w: number }) | null { const q = this.trees[i]; if (!q) return null; const g = q.m.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox!, v = new THREE.Vector3(0, b.max.y * 0.97, 0).applyMatrix4(q.full); return Object.assign(v, { w: (b.max.x - b.min.x) * 0.5 * q.full.getMaxScaleOnAxis() }); }
  stands(i: number) { return i >= 0 && !!this.trees[i] && !this.trees[i].down && !this.trees[i].gone; }
  private hits = new Map<number, number>();
  /** An axe has struck: the crown trembles. */
  hit(i: number) { if (this.stands(i) && this.trees[i].t >= 1) this.hits.set(i, 0.5); }
  update(dt: number) {
    for (const [i, t] of this.hits) { const q = this.trees[i], left = t - dt; if (q.down || left <= 0) { this.hits.delete(i); if (!q.down) { q.m.setMatrixAt(q.i, q.full); q.m.instanceMatrix.needsUpdate = true; } continue; } this.hits.set(i, left); const p = new THREE.Vector3().setFromMatrixPosition(q.full), k = Math.sin(left * 44) * left * 0.05; q.m.setMatrixAt(q.i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationX(k)).multiply(new THREE.Matrix4().makeRotationZ(k * 0.7)).multiply(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z)).multiply(q.full)); q.m.instanceMatrix.needsUpdate = true; }
    const m = new THREE.Matrix4(), a = new THREE.Matrix4(), axis = new THREE.Vector3();
    for (const i of this.moving) {
      // A tree falls in a moment and lies down for good; its stump is uncovered as it tips. A new one is a sapling for a while and hides the stump again.
      const q = this.trees[i]; q.t = Math.min(1, q.t + dt / (q.down ? 1.5 : OPEN ? 24 : 16)); const p = new THREE.Vector3().setFromMatrixPosition(q.full);
      if (q.down) { const k = Math.min(1, q.t / 0.7), s = q.from * (q.t > 0.8 ? Math.max(0.0001, (1 - q.t) / 0.2) : 1); q.size = s; this.bare(q, q.from > 0.5 ? 1 : q.t * 0.6); m.makeTranslation(p.x, p.y, p.z).multiply(a.makeRotationAxis(axis.set(Math.cos(q.dir), 0, Math.sin(q.dir)), k * k * 1.5)).multiply(a.makeScale(s, s, s)); }
      else { const up = Math.min(1, q.t / 0.06), s = Math.max(0.0001, 0.2 * up + 0.8 * Math.max(0, (q.t - 0.25) / 0.75) ** 1.4); q.size = s; this.bare(q, Math.max(0, 1 - q.t / 0.12)); m.makeTranslation(p.x, p.y, p.z).multiply(a.makeScale(s, s, s)); }
      m.multiply(a.makeTranslation(-p.x, -p.y, -p.z)).multiply(q.full); q.m.setMatrixAt(q.i, m); q.m.instanceMatrix.needsUpdate = true; if (q.t >= 1) this.moving.delete(i);
    }
  }
}

/** Gusts run over the grass and bend it, blade by blade. */
function windy<T extends THREE.Material>(mat: T, k: number): T {
  const base = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (s, r) => { base.call(mat, s, r); s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `{ float gust = smoothstep(0.15, 1.0, sin(uTime * 1.5 - root.x * 0.10 - root.z * 0.05 + sin(root.z * 0.06) * 2.0)), lean = (gust * 0.34 + sin(uTime * 2.6 + root.x * 1.3 + root.z) * 0.05) * min(position.y * position.y, 1.4) * ${k.toFixed(2)}; transformed.x += lean; transformed.z += lean * 0.45; }\n#include <project_vertex>`); };
  mat.customProgramCacheKey = () => `${key}w${k}`; return mat;
}
/** Paint the crown in object space so leaves move with branches even when a tree falls. */
function foliage(mat: THREE.MeshLambertMaterial) {
  const base = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + 'foliage';
  mat.onBeforeCompile = (s, r) => {
    base.call(mat, s, r);
    s.uniforms.uLandscape = landscape;
    s.uniforms.uTurf = turf;
    s.vertexShader = 'flat varying vec3 vAxis; varying vec3 vBranch;\n' + s.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      // Choose one texture plane per triangle so the UVs cannot stretch
      // between axes on a rounded edge. The lookup stays in object space.
      vAxis = abs(normal);
      vBranch = position;`);
    s.fragmentShader = 'flat varying vec3 vAxis; varying vec3 vBranch; uniform bool uLandscape; uniform sampler2D uTurf;\n' +
      s.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        if (uLandscape) {
          vec2 uvLeaf = vAxis.y > max(vAxis.x, vAxis.z) ? vBranch.xz : (vAxis.x > vAxis.z ? vBranch.zy : vBranch.xy);
          float dab = texture2D(uTurf, uvLeaf / 8.5).g - 0.5;
          float crown = smoothstep(1.7, 3.2, vBranch.y);
          diffuseColor.rgb *= 1.0 + crown * (vec3(1.27, 1.09, .83) * dab + vec3(0.035, 0.0, -0.055));
        }`);
  };
}
/** Still water with slow pale glints. */
function pool() {
  const mat = duskify(new THREE.MeshLambertMaterial({ vertexColors: true })), base = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (s, r) => { base.call(mat, s, r); s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n float gl = sin(vW.x * 1.1 + sin(vW.z * 1.7 + uTime * 0.5) * 1.3 + uTime * 0.35) * sin(vW.z * 3.1 - uTime * 0.3 + sin(vW.x * 0.8) * 1.2); diffuseColor.rgb += vec3(0.10, 0.16, 0.16) * smoothstep(0.72, 0.78, gl);`); };
  mat.customProgramCacheKey = () => `${key}p`; return mat;
}
/** Beehives of the current land. Bees keep to them until one has to give way. */
/** Tops of the storks' nests. */
/** Groves outside the forests, and rings of stones. Herds keep out of them. */
export let GROVES: { x: number; z: number; r: number }[] = [];
export let NESTS: { kind: string; x: number; z: number; y: number; live: () => boolean }[] = [];
export let HIVES: { x: number; z: number; y: number; live: () => boolean }[] = [];
export function buildNature(glows: Glow[], footprints: Footprint[] = []): { group: THREE.Group; woods: Woods; lush: THREE.Group; wild: WildLight[] } {
  // The realm is wider and much more open.
  const wide = OPEN, AREA = (W * H) / (384 * 288), few = wide ? 0.3 : 1;
  HIVES = []; NESTS = []; GROVES = []; const woods = new Woods(), stumps: { x: number; z: number; s: number }[] = [];
  const group = new THREE.Group(), lush = new THREE.Group(), r = rng(77), dummy = new THREE.Object3D();
  const clearOf = (list: Footprint[], p: { x: number; z: number }, pad = 0) => list.every((f) => Math.hypot(p.x - f.x, p.z - f.z) > f.r + pad);
  // Nothing takes root on a crag or right at its foot.
  const firm = (p: { x: number; z: number }, d = 2.5) => ![[0, 0], [d, 0], [-d, 0], [0, d], [0, -d]].some(([x, z]) => crag({ x: p.x + x, z: p.z + z }));
  const free = (x: number, z: number, pad = 0) => {
    const p = { x, z };
    return clear(p, 1.6 + Math.max(0, pad)) && firm(p, 2.5 + pad) && clearOf(footprints, p, Math.max(0, pad * 0.4)) && bank(p) > 1.4 + pad && roadDist(p) > 3.4 + pad && !onBridge(p, 2) && CASTLES.every((c) => dist(c, p) > (OPEN ? 70 : 19) + pad) && OUTCROPS.every((q) => dist(q, p) > 9 + pad) && GRANARIES.every((c) => dist(c, p) > 9) && HOMES.every((h) => dist(h, p) > 16 + pad) && HOUSES.every((h) => dist(h, p) > 7 + pad) && HAMLETS.every((h, i) => dist(h, p) > VILLAGE_R[i] + 2.5 + pad) && LAMPS.every((l) => dist(l, p) > 1.8) && FIELDS.every((q) => !inSite(q, p, 4 + pad)) && RUINS.every((q) => dist(q, p) > 10 + pad) && WONDERS.every((q) => dist(q, p) > 10 + pad) && DENS.every((q) => dist(q, p) > 8 + pad) && PACKS.every((q) => dist(q, p) > 6.5 + pad);
  };
  // A forest that the rules know is a forest, however close to a castle it lies.
  const grows = (x: number, z: number) => { const p = { x, z }; return firm(p) && clearOf(footprints, p, OPEN ? 1.5 : 0.4) && bank(p) > 1.6 && roadDist(p) > 3 && !onBridge(p, 2) && CASTLES.every((c) => dist(c, p) > 19) && HAMLETS.every((h, i) => dist(h, p) > VILLAGE_R[i] + 2) && FIELDS.every((q) => !inSite(q, p, 2)) && OUTCROPS.every((q) => dist(q, p) > 8) && WONDERS.every((q) => dist(q, p) > 8) && DENS.every((q) => dist(q, p) > 8) && PACKS.every((q) => dist(q, p) > 6.5); };
  const spots: { x: number; z: number; kind: number }[] = [], any = (a: number[]) => a[Math.floor(r() * a.length)];
  const far = (x: number, z: number, d: number) => spots.every((s) => (s.x - x) ** 2 + (s.z - z) ** 2 > d * d);
  for (const f of FORESTS) for (let i = 0; i < f.r * f.r * 0.8; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * f.r, x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d; if (Math.abs(x) < W / 2 - 2 && Math.abs(z) < H / 2 - 2 && grows(x, z) && far(x, z, 3.3)) spots.push({ x, z, kind: any(GROVE[f.grove].trees) }); }
  // Crowds of flowers come before the groves.
  if (wide) sow((x, z, pad) => bank({ x, z }) > pad + 2 && roadDist({ x, z }) > pad + 2.4 && firm({ x, z }, 3) && CASTLES.every((c) => dist(c, { x, z }) > 50) && clearOf(footprints, { x, z }, pad) && HAMLETS.every((h, k) => dist(h, { x, z }) > VILLAGE_R[k] + pad + 1) && FIELDS.every((q) => !inSite(q, { x, z }, pad + 4)) && OUTCROPS.every((q) => dist(q, { x, z }) > 9 + pad) && WONDERS.every((q) => dist(q, { x, z }) > 9 + pad) && PACKS.every((q) => dist(q, { x, z }) > 14) && ponds().every((q) => dist(q, { x, z }) > q.r + pad + 2));
  // Elsewhere: small clumps with open grass between them. The open lands get thick groves instead, a dozen trees of two kinds, tall in the middle and young at the rim.
  const groves: { x: number; z: number; r: number }[] = [], sizes = new Map<object, number>(); if (wide) {
    for (let i = 0; i < 9000 && groves.length < 16 * AREA; i++) {
      const x = (r() - 0.5) * (W - 24), z = (r() - 0.5) * (H - 24), b = biomeAt({ x, z }), l = LAND[b], R = b === 'desert' ? 4 + r() * 2 : 6 + r() * 4.5; if (!free(x, z, 4) || groves.some((g) => dist(g, { x, z }) < 27) || FORESTS.some((f) => dist(f, { x, z }) < f.r + R + 8) || ponds().some((q) => dist(q, { x, z }) < R + 8)) continue;
      const two = [any(l.trees), any(l.trees)]; groves.push({ x, z, r: R }); GROVES.push(groves[groves.length - 1]);
      for (let k = 0; k < R * R * 0.9 + 6; k++) { const a = r() * 6.283, d = Math.sqrt(r()) * R, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d * 0.8; if (!free(px, pz, 1) || !far(px, pz, 2.7)) continue; const p = { x: px, z: pz, kind: two[r() < 0.72 ? 0 : 1] }; sizes.set(p, d > R * 0.72 && r() < 0.6 ? 0.5 + r() * 0.25 : 1.12 - (d / R) * 0.25 + r() * 0.2); spots.push(p); }
    }
    for (let i = 0, n = 0; i < 2000 && n < 16 * AREA; i++) { const x = (r() - 0.5) * (W - 20), z = (r() - 0.5) * (H - 20), l = LAND[biomeAt({ x, z })]; if (r() > l.clumps || !free(x, z, 2) || !far(x, z, 15) || ponds().some((q) => dist(q, { x, z }) < q.r + 4)) continue; n++; spots.push({ x, z, kind: any(l.trees) }); }
  } else for (let i = 0; i < 380 * AREA; i++) {
    const cx = (r() - 0.5) * (W - 10), cz = (r() - 0.5) * (H - 10), l = LAND[biomeAt({ x: cx, z: cz })]; if (r() > l.clumps * few || !free(cx, cz, 2) || !far(cx, cz, 11)) continue;
    for (let k = 0; k < 1 + Math.floor(r() * 4); k++) { const x = cx + (r() - 0.5) * 8, z = cz + (r() - 0.5) * 8; if (free(x, z, 1) && far(x, z, 3.2)) spots.push({ x, z, kind: any(l.trees) }); }
  }
  for (let i = 0; i < 1150 * AREA; i++) { const x = (r() - 0.5) * (W + 80), z = -H / 2 - 40 + r() * (H + 66); if ((Math.abs(x) > W / 2 - 2 || Math.abs(z) > H / 2 - 2) && shore(x, z) > 7.5 && bank({ x, z }) > 2 && far(x, z, 5) && Math.sin(x * 0.12) + Math.cos(z * 0.15 + x * 0.05) > -0.4) spots.push({ x, z, kind: any(LAND[biomeAt({ x, z })].trees) }); }
  woods.all.push(...spots.map((p) => ({ x: p.x, z: p.z })));

  // Some trees of the swamp stand on roots as wide as a hut.
  const kinds = treeModels(wide), farTrees = treeModels(wide, true);
  const foot = wide ? kinds.map((g) => { const p = g.attributes.position; let R = 0; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.9) R = Math.max(R, Math.hypot(p.getX(i), p.getZ(i))); return R * 1.2; }) : [];
  if (wide) for (let i = spots.length - 1; i >= 0; i--) if (!clearOf(footprints, spots[i], foot[spots[i].kind] - 0.4)) spots.splice(i, 1);
  if (!wide) paintGround(spots.map((p) => ({ x: p.x, z: p.z, s: 1 }))); const shade: Shade[] = [], still = (x: number, z: number, pad = 0.4) => ponds().every((q) => dist(q, { x, z }) > q.r + pad);
  const grassMat = duskify(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { sway: 0.014, grass: true, rooted: { ground: groundTexture, top: 0.5, keep: 0.72 } }), stoneMat = duskify(new THREE.MeshLambertMaterial({ vertexColors: true }), { stone: OPEN, rooted: { ground: groundTexture, top: 0.55, keep: 0.72 } });
  const leafMat = duskify(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { sway: 0.014 }), cropMat = duskify(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { sway: 0.014, crop: true });
  if (wide) {
    foliage(leafMat);
    windy(grassMat, 1);
    const base = grassMat.onBeforeCompile;
    grassMat.onBeforeCompile = (s, r) => {
      base.call(grassMat, s, r);
      s.uniforms.uWear = wearMap;
      s.uniforms.uLandscape = landscape;
      s.fragmentShader = 'uniform bool uLandscape;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
        if (uLandscape) {
          float tip = smoothstep(0.02, 0.52, vUp);
          outgoingLight *= mix(vec3(0.65, 0.73, 0.61), vec3(0.95, 1.05, 0.96), tip);
        }
        #include <opaque_fragment>`);
      s.vertexShader = 'uniform sampler2D uWear; uniform bool uLandscape; uniform vec2 uLand;\n' + s.vertexShader.replace('#include <project_vertex>', `
        vec2 trail = texture2D(uWear, root.xz / uLand + 0.5).rg;
        // Flatten the tallest blades into the painted field as the camera
        // pulls back. This keeps isolated tips from sparkling at distance.
        if (uLandscape) transformed.y *= 1.0 - 0.34 * smoothstep(26.0, 94.0, away);
        transformed.y *= 1.0 - smoothstep(0.02, uLandscape ? 0.49 : 0.65, max(trail.x, trail.y));
        #include <project_vertex>`);
    };
  }
  const bloom = wide ? windy(duskify(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), 0.7) : leafMat;
  // Low things lie along the slope; tall ones stand upright on it.
  const UP = new THREE.Vector3(0, 1, 0), normal = new THREE.Vector3(), slant = new THREE.Quaternion();
  const place = (geo: THREE.BufferGeometry, mat: THREE.Material, list: { x: number; z: number; s: number; y?: number; c?: string; rot?: number; /** Gives way together with something else: its place and radius. */ r?: number; of?: { x: number; z: number } }[], shadow = true, trees = false, to = group, far = 1e9, low: THREE.BufferGeometry | null = null, sink = 0.12, lean = false) => {
    // Split by area for culling.
    const cells = new Map<string, typeof list>(), seats: { x: number; z: number; m: THREE.InstancedMesh; i: number }[] = [];
    for (const p of list) { const D = far < 1e9 ? 70 : 105, k = `${Math.floor((p.x + 280) / D)},${Math.floor((p.z + 280) / D)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k)!.push(p); }
    for (const c of cells.values()) {
      const m = new THREE.InstancedMesh(geo, mat, c.length), tint = new THREE.Color();
      c.forEach((p, i) => { dummy.position.set(p.x, (p.y ?? height(p.x, p.z)) - sink, p.z); dummy.rotation.set(0, p.rot ?? r() * 6.283, 0); if (lean) dummy.quaternion.premultiply(slant.setFromUnitVectors(UP, normal.set(height(p.x - 0.8, p.z) - height(p.x + 0.8, p.z), 1.6, height(p.x, p.z - 0.8) - height(p.x, p.z + 0.8)).normalize())); dummy.scale.set(p.s, p.s * (0.92 + r() * 0.2), p.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, tint.set(p.c ?? '#ffffff').multiplyScalar(0.86 + r() * 0.28)); });
      m.castShadow = shadow; m.receiveShadow = true; boundScenery(m, low, 0.8); to.add(m); if (low) woods.two(m, low); if (far < 1e9) { const b = m.boundingSphere!; woods.cells.push({ m, x: b.center.x, z: b.center.z, r: b.radius, far }); } if (wide) c.forEach((p, i) => woods.scatter({ x: (p.of ?? p).x, z: (p.of ?? p).z, m, i, r: p.r ?? 0 })); c.forEach((p, i) => seats.push({ x: p.x, z: p.z, m, i })); if (trees) c.forEach((p, i) => woods.add(p.x, p.z, m, i));
    }
    return seats;
  };
  const lists: { x: number; z: number; s: number }[][] = kinds.map(() => []);
  for (const p of spots) lists[p.kind].push({ x: p.x, z: p.z, s: sizes.get(p) ?? 0.95 + r() * 0.42 });
  if (wide) kinds.forEach((_, i) => { for (const p of lists[i]) shade.push({ x: p.x, z: p.z, s: p.s, drop: i === 10 || i === 11 ? '#f0b8cc' : i === 6 ? '#dd9540' : i === 7 ? '#c4603a' : i === 8 || i === 9 ? '#dcc452' : undefined }); });
  kinds.forEach((g, i) => { if (lists[i].length) place(g, leafMat, lists[i], true, true, group, 1e9, farTrees[i]); });
  for (const p of spots) if (FORESTS.some((f) => dist(f, p) < f.r)) stumps.push({ x: p.x, z: p.z, s: 1 });

  const scatter = (n: number, ok: (x: number, z: number) => boolean, s: () => number, c?: (x: number, z: number) => string) => { const o: { x: number; z: number; s: number; c?: string }[] = []; for (let i = 0; i < n * 6 && o.length < n; i++) { const x = (r() - 0.5) * (W + 8), z = (r() - 0.5) * (H + 6); if (ok(x, z)) o.push({ x, z, s: s(), ...(c ? { c: c(x, z) } : {}) }); } return o; };
  const mat = solidMat();
  for (const q of place(new Geo(81).cyl(0.4, 0.52, 0.55, 7, C.timberDark, 0, 0.25, 0).cyl(0.36, 0.36, 0.05, 7, '#d8b283', 0, 0.54, 0).build(), mat, stumps, false)) woods.stump(q.x, q.z, q.m, q.i);
  /**
   * Nothing stands inside something else. Whatever is put down in the open lands claims a circle as wide as its own shape (`reach`), and `fit` asks for room of that size:
   * off the ways, out of the water, the woods, the villages and the crowns of trees, and clear of every other claim.
   */
  const taken: { x: number; z: number; r: number }[] = wide ? [...footprints.map((q) => ({ x: q.x, z: q.z, r: q.r })), ...ponds().map((q) => ({ x: q.x, z: q.z, r: q.r * 1.15 + 0.5 }))] : [], claim = (x: number, z: number, R: number) => { taken.push({ x, z, r: R }); };
  const room = (x: number, z: number, R: number, gap = 0.5) => taken.every((q) => (q.x - x) ** 2 + (q.z - z) ** 2 > (q.r + R + gap) ** 2);
  const reach = (g: THREE.BufferGeometry) => { const p = g.attributes.position; let R = 0, top = 0; for (let i = 0; i < p.count; i++) { R = Math.max(R, Math.hypot(p.getX(i), p.getZ(i))); top = Math.max(top, p.getY(i)); } return { R, top }; };
  const offTrees = (x: number, z: number, R: number) => spots.every((q) => (q.x - x) ** 2 + (q.z - z) ** 2 > (R + foot[q.kind]) ** 2);
  const level = (x: number, z: number, R: number) => Math.abs(height(x + R, z) - height(x - R, z)) + Math.abs(height(x, z + R) - height(x, z - R)) < 0.35 + R * 0.25;
  const fit = (x: number, z: number, R: number, top = 1, gap = 0.5) => { const p = { x, z }; return Math.abs(x) < W / 2 - R - 1 && Math.abs(z) < H / 2 - R - 1 && room(x, z, R, gap) && roadDist(p) > R + 1.6 && bank(p) > R + 1 && far(x, z, R + (top > 2.2 ? 2.4 : 1.1)) && offTrees(x, z, R + 0.3) && clear(p, R + 0.6) && FIELDS.every((q) => !inSite(q, p, R + 1.8)) && HAMLETS.every((h, k) => dist(h, p) > VILLAGE_R[k] + R + 1) && OUTCROPS.every((q) => dist(q, p) > R + 8.5) && WONDERS.every((q) => dist(q, p) > R + 8) && PACKS.every((q) => dist(q, p) > R + 6.5) && GRANARIES.every((q) => dist(q, p) > R + 8) && !onBridge(p, R + 1.5) && firm(p, R + 1.5); };
  // Things that somebody left behind, a few of each kind, wherever there is room. They give way to buildings like all that grows.
  if (wide) {
    const keepOff = (p: { x: number; z: number }) => CASTLES.every((c) => dist(c, p) > 46);
    // A scarecrow at every field.
    const crows = FIELDS.map((q) => { const a = q.w / 2 + 1.4, b = -q.d / 2 - 0.6, s = Math.sin(q.rot), k = Math.cos(q.rot); return { x: q.x + a * k + b * s, z: q.z - a * s + b * k, s: 1.1, rot: 0.3 }; }).filter((p) => bank(p) > 1); place(scarecrow().build(), mat, crows); for (const p of crows) claim(p.x, p.z, 1.2);
    // What only this land has. It keeps off the ways and out of the woods, and gives way like the rest.
    for (const [make, b, n, R] of scenes()) {
      const q = make(), body = q.body.build(), own = reach(body), list: { x: number; z: number; s: number; rot: number; r: number }[] = [], gap = Math.min(30, Math.sqrt((W * H) / n) * 0.45), town = MAP === 'market' && R > 2.5;
      for (let i = 0; i < 6000 && list.length < n; i++) { const near = town && i % 2, a = r() * 6.283, d = 14 + r() * 48, x = near ? Math.cos(a) * d : (r() - 0.5) * (W - 24), z = near ? Math.sin(a) * d : (r() - 0.5) * (H - 24), s = 0.9 + r() * 0.25, p = { x, z }; if (landAt(p) !== b || !keepOff(p) || list.some((q) => dist(q, p) < (near ? 13 : gap)) || !level(x, z, own.R) || (q.shore && bank(p) > own.R * s + 4) || !fit(x, z, own.R * s, own.top, 2.2)) continue; const water = Math.atan2(bank({ x: x - 1, z }) - bank({ x: x + 1, z }), bank({ x, z: z - 1 }) - bank({ x, z: z + 1 })); list.push({ x, z, s, rot: q.shore ? water : (r() - 0.5) * (town || q.front ? 0.9 : 6.28), r: R * 0.7 }); claim(x, z, own.R * s); }
      if (!list.length) continue; const size = list.map((p) => ({ ...p })), seats = place(body, mat, size, true, false, group, 420, null, q.lean ? 0.02 : 0.12, q.lean); const home = q.home; if (home) NESTS.push(...seats.map((v) => ({ kind: home.kind, x: v.x, z: v.z, y: height(v.x, v.z) + home.y * (list.find((p) => p.x === v.x && p.z === v.z)?.s ?? 1), live: () => woods.has(v.m, v.i) }))); shade.push(...list.map((p) => ({ x: p.x, z: p.z, s: Math.min(1.1, R * 0.32) }))); if (q.lit) { place(q.lit.build(), glowMat(), size, false, false, group, 420); glows.push(...list.slice(0, 26).map((p) => ({ x: p.x, y: 0, z: p.z, r: R + 2.4, color: MAP === 'mire' ? '#a8ff8a' : '#ffb06a', k: 0.4 }))); }
    }
    // Bigger scenes, only a few: standing stones and a cart that broke down long ago.
    const lone = (n: number, R: number, b: Biome[]) => { const out: { x: number; z: number; s: number; r: number }[] = []; for (let i = 0; i < 4000 && out.length < n; i++) { const x = (r() - 0.5) * (W - 40), z = (r() - 0.5) * (H - 40), p = { x, z }; if (!b.includes(biomeAt(p)) || CASTLES.some((c) => dist(c, p) < 70 + R) || out.some((q) => dist(q, p) < 90) || Math.abs(height(x + R, z) - height(x - R, z)) + Math.abs(height(x, z + R) - height(x, z - R)) > 0.9 || !fit(x, z, R, 2, 2.2)) continue; out.push({ x, z, s: 1, r: R * 0.7 }); claim(x, z, R); } return out; };
    const ring = lone(MAP === 'wells' ? 0 : 3, 6.2, ['heath', 'meadow', 'blossom']); for (let k = 0; k < 2; k++) place(menhir(k).build(), mat, ring.flatMap((q) => Array.from({ length: 9 }, (_, i) => ({ x: q.x + Math.cos(i * 0.698) * 4.4, z: q.z + Math.sin(i * 0.698) * 4.4, s: 0.85 + r() * 0.35, rot: Math.PI / 2 - i * 0.698, i })).filter((p) => p.i !== 4 && p.i % 2 === k)));
    GROVES.push(...ring.map((q) => ({ x: q.x, z: q.z, r: 6 })));
    place(menhir(2).build(), mat, ring); shade.push(...ring.map((q) => ({ x: q.x, z: q.z, s: 0.9 }))); const cart = wreck().build(), carts = lone(4, reach(cart).R, ['autumn', 'meadow', 'heath', 'desert']); place(cart, mat, carts); shade.push(...carts.map((q) => ({ x: q.x, z: q.z, s: 0.9 })));
    const skep = hives().build(), bees = groves.filter((g) => ['meadow', 'blossom', 'heath'].includes(biomeAt(g))).map((g) => ({ x: g.x + g.r * 0.5, z: g.z + g.r + 1.6, s: 1.05, rot: 0.3 })).filter((p) => free(p.x, p.z) && fit(p.x, p.z, reach(skep).R * 1.05) && spots.every((q) => Math.abs(q.x - p.x) > 4.5 || q.z < p.z || q.z > p.z + 11)).slice(0, 7); for (const p of bees) claim(p.x, p.z, 1.3); HIVES.push(...place(skep, mat, bees, true, false, group, 420).map((q) => ({ x: q.x, z: q.z, y: height(q.x, q.z), live: () => woods.has(q.m, q.i) })));
    // Small finds last, and never two in one look.
    const at = new Map<string, { g: THREE.BufferGeometry; hive: boolean; R: number; top: number; list: { x: number; z: number; s: number }[] }>(), all: { x: number; z: number }[] = [];
    for (let i = 0; i < 6000 && all.length < 105 * AREA; i++) {
      const x = (r() - 0.5) * (W - 16), z = (r() - 0.5) * (H - 16), p = { x, z }, b = biomeAt(p), kinds = CURIOS[b], k = Math.floor(r() * kinds.length), key = `${b}/${k}`, s = 0.9 + r() * 0.3; if (!keepOff(p) || all.some((q) => dist(q, p) < 19)) continue;
      let v = at.get(key); if (!v) { const g = kinds[k]().build(), { R, top } = reach(g); at.set(key, (v = { g, hive: kinds[k] === hives, R, top, list: [] })); } if (!level(x, z, v.R) || !fit(x, z, v.R * s, v.top, 1.6)) continue; v.list.push({ x, z, s }); all.push(p); claim(x, z, v.R * s);
    }
    for (const { g, hive, list, top } of at.values()) { if (!list.length) continue; const low = top < 1.1 && !hive, seats = place(g, mat, list, true, false, group, 420, null, low ? 0.03 : 0.12, low); shade.push(...list.map((p) => ({ x: p.x, z: p.z, s: 0.55 }))); if (hive) HIVES.push(...seats.map((q) => ({ x: q.x, z: q.z, y: height(q.x, q.z), live: () => woods.has(q.m, q.i) }))); }
  }
  for (let k = 0; k < 4; k++) { const g = new Geo(30 + k); g.lump(0.85, k % 2 ? '#c2b8ae' : '#cfc7bb', 0, 0.25, 0, 0.2, 1, 0.72, 0.08, true); if (k > 1) g.lump(0.45, '#b4b0b4', 0.9, 0.1, 0.3, 0.25, 0, 0.8); let size = 0; const wideOne = wide ? reach(g.build()).R : 0, list = scatter(98 * AREA * (wide ? 0.42 : 1), (x, z) => { if (!(bank({ x, z }) > -0.4 && roadDist({ x, z }) > 2 && free(x, z, -1.2))) return false; if (!wide) return true; size = 0.5 + r() * r() * 1.8; if (!fit(x, z, wideOne * size)) return false; claim(x, z, wideOne * size); return true; }, () => (wide ? size : 0.5 + r() * r() * 1.8), (x, z) => LAND[biomeAt({ x, z })].rock); if (wide) shade.push(...list.map((p) => ({ x: p.x, z: p.z, s: p.s * 0.6 }))); place(g.build(), stoneMat, list); }
  // Outcrops of stone, pale and angular, so that they stand out from afar. A quarry replaces the middle.
  // Deposits of iron: dark rock with rusty faces and glitter in it. A rich one is wider, and its middle stands higher.
  if (ORES.length) {
    const all: { x: number; z: number; s: number }[][] = [[], [], []]; for (const q of ORES) { const n = q.rich ? 34 : 20, wide = q.rich ? 6.8 : 5; for (let i = 0; i < n; i++) { const a = i * 2.4 + 0.7, d = wide * Math.sqrt((i + 0.3) / n); all[i % 3].push({ x: q.x + Math.cos(a) * d, z: q.z + Math.sin(a) * d, s: (0.7 + r() * 0.75) * (1.3 - d / 11) * (q.rich ? 1.12 : 0.95) }); } }
    const glint = (g: Geo, list: number[][]) => { for (const [x, y, z, t] of list) g.box(0.2, 0.12, 0.09, '#e3e6f0', x, y, z, [0.2, t, 0.5], 0.02); return g; };
    place(glint(new Geo(38).box(1.35, 1.4, 1.1, '#6f6a78', 0, 0.55, 0, [0.12, 0, 0.1], 0.06).box(1.2, 0.34, 1.16, '#a4553a', 0.05, 0.72, 0.02, [0.12, 0, 0.42], 0.06).box(0.8, 0.8, 0.9, '#5d5867', 0.8, 0.3, 0.3, [0, 0.5, 0.1], 0.06), [[-0.2, 0.62, 0.62, 0], [0.25, 0.84, 0.62, 0.3], [0.7, 0.72, 0.1, 1.4]]).build(), mat, all[0]);
    place(glint(new Geo(39).box(1.1, 0.95, 1.25, '#827c88', 0, 0.32, 0, [0, 0, -0.14], 0.06).lump(0.55, '#b8694a', -0.55, 0.38, 0.45, 0.2, 1, 0.85).lump(0.4, '#8a4632', 0.5, 0.3, 0.55, 0.2, 1, 0.8), [[-0.6, 0.75, 0.75, 0], [-0.3, 0.55, 0.92, 0.4], [0.55, 0.52, 0.85, 0.2]]).build(), mat, all[1]);
    place(glint(new Geo(40).lump(0.72, '#8a4632', 0, 0.32, 0, 0.22, 1, 0.9).lump(0.42, '#a4553a', 0.6, 0.18, 0.3, 0.22, 1, 0.8).box(0.6, 0.7, 0.55, '#5d5867', -0.55, 0.3, -0.2, [0.2, 0.6, 0.1], 0.06), [[0.1, 0.82, 0.38, 0], [-0.25, 0.6, 0.6, -0.4], [0.68, 0.46, 0.55, 0.3]]).build(), mat, all[2]);
  }
  { const all: { x: number; z: number; s: number }[][] = [[], []]; for (const q of ROCKS) for (let i = 0; i < 26; i++) { const a = i * 2.4, d = 6.4 * Math.sqrt(i / 26); all[i % 2].push({ x: q.x + Math.cos(a) * d, z: q.z + Math.sin(a) * d, s: (0.7 + r() * 0.8) * (1.25 - d / 14) }); } if (ROCKS.length) { place(new Geo(36).box(1.3, 1.5, 1.1, '#b4b7c3', 0, 0.6, 0, [0.12, 0, 0.1], 0.06).box(0.8, 0.9, 0.9, '#8f93a2', 0.8, 0.35, 0.3, [0, 0.5, 0.1], 0.06).build(), mat, all[0]); place(new Geo(37).box(1.1, 1, 1.3, '#a2a6b4', 0, 0.35, 0, [0, 0, -0.14], 0.06).box(0.6, 0.6, 0.7, '#cdd0da', -0.6, 0.25, 0.5, [0.1, 0.8, 0], 0.06).build(), mat, all[1]); } }
  if (wide) {
    // Bushes are small crowns, cut like those of the trees. Half of them grow at the rim of a grove.
    const g = new Geo(50); const lobes = crown(g, rng(50), [[0.8, 0, 0.5, 0], [0.6, 0.78, 0.34, 0.2], [0.52, -0.62, 0.32, 0.34], [0.46, 0.1, 0.4, -0.66]], '#ffffff', { soft: true, squash: 0.86, leaves: 0.22 }); const list: { x: number; z: number; s: number; c: string }[] = [], tint = (x: number, z: number) => LAND[biomeAt({ x, z })].bush, put = (x: number, z: number, s: number) => { const c = tint(x, z); if (c && free(x, z, -0.6) && still(x, z, 1.4) && far(x, z, 1.1 + s * 0.8) && offTrees(x, z, 1.1 * s) && room(x, z, 1.1 * s, 0.2)) { list.push({ x, z, s, c }); claim(x, z, 1.1 * s); } };
    for (const q of groves) for (let k = 0; k < 7; k++) { const a = r() * 6.283, d = q.r * (0.85 + r() * 0.4); put(q.x + Math.cos(a) * d, q.z + Math.sin(a) * d * 0.8, 0.55 + r() * 0.6); } for (let i = 0; i < 90 * AREA; i++) put((r() - 0.5) * (W - 10), (r() - 0.5) * (H - 10), 0.6 + r() * 0.7);
    shade.push(...list.map((p) => ({ x: p.x, z: p.z, s: p.s * 0.6 }))); place(finishTree(g, lobes), leafMat, list);
  } else {
    const bush = new Geo(50).lump(0.85, '#e4e8dc', 0, 0.45, 0, 0.1, 2, 0.8, 0.08, true).lump(0.6, '#ffffff', 0.8, 0.3, 0.2, 0.1, 2, 0.8, 0.08, true).build(); place(bush, leafMat, scatter(330 * AREA * (wide ? 0.4 : 1), (x, z) => LAND[biomeAt({ x, z })].bush !== null && free(x, z, -0.6), () => 0.6 + r() * 0.7, (x, z) => LAND[biomeAt({ x, z })].bush!));
  }
  const s2 = Math.sin;
  // Bent blades in two pieces, many and small: a carpet instead of single spikes.
  const sheaf = (seed: number, n: number, wide: number, tall: number) => { const g = new Geo(seed), q = rng(seed); for (let i = 0; i < n; i++) { const a = i * 2.4, d = 0.08 + Math.sqrt((i + 0.5) / n) * wide, x = Math.cos(a) * d, z = Math.sin(a) * d, h = tall * (0.6 + q() * 0.6) * (1 - d * 0.45), lx = Math.cos(a) * h * 0.42 + (q() - 0.5) * 0.12, lz = Math.sin(a) * h * 0.42 + (q() - 0.5) * 0.12, w = 0.055 + q() * 0.025, c = i % 3 ? '#ffffff' : '#dfe5d2', b = [x + lx * 0.35, h * 0.6, z + lz * 0.35]; g.tri([x - w, 0, z], [x + w, 0, z], [b[0] + w * 0.7, b[1], b[2]], c); g.tri([x - w, 0, z], [b[0] + w * 0.7, b[1], b[2]], [b[0] - w * 0.7, b[1], b[2]], c); g.tri([b[0] - w * 0.7, b[1], b[2]], [b[0] + w * 0.7, b[1], b[2]], [x + lx, h, z + lz], c); } return g; };
  const tuft = wide ? broad(51, 6) : sheaf(51, 9, 0.42, 0.62);
  // The open lands grow fewer, broader blades with a fold: facets one can see.
  function broad(seed: number, n: number) { const g = new Geo(seed), q = rng(seed); for (let i = 0; i < n; i++) { const a = i * 2.4 + q() * 0.5, d = 0.05 + (i / n) * 0.2, c = Math.cos(a), s = Math.sin(a), h = 0.75 - (i / n) * 0.3 + q() * 0.12, o = 0.2 + (i / n) * 0.3, w = 0.085, x = c * d, z = s * d, b = [x + c * o * 0.4, h * 0.6, z + s * o * 0.4], t = [x + c * o, h, z + s * o], l = [x - s * w, 0, z + c * w], e = [x + s * w, 0, z - c * w]; g.tri(l, b, t, '#ffffff', 1.06); g.tri(e, t, b, '#e3ecd0', 0.94); g.tri(l, e, b, '#ffffff'); } return g; }
  // Thick in some places, sparse in others.
  const clearings = WONDERS.map((q) => ({ ...q, r: q.kind === 'oak' ? 5.3 : 4 }));
  const open = (p: { x: number; z: number }) => bank(p) > 1.1 && firm(p) && clearOf(clearings, p) && clearOf(footprints, p, 0.6) && roadDist(p) > (wide ? 0.5 : 2.6) && HAMLETS.every((h, i) => dist(h, p) > VILLAGE_R[i] - 6) && CASTLES.every((c) => dist(c, p) > 14) && GRANARIES.every((c) => dist(c, p) > 7) && FIELDS.every((q) => !inSite(q, p, 1)) && (!wide || (still(p.x, p.z) && taken.every((q) => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 > q.r * q.r * 0.72)));
  const wave = (x: number, z: number) => Math.sin(x * 0.13 + 1) + Math.sin(z * 0.17) + Math.sin((x + z) * 0.07), tall = tuft.build();
  const grassy = (x: number, z: number) => r() < LAND[landAt({ x, z })].tufts * (wide ? Math.min(1, 0.1 + Math.max(0, noise2(x * 0.11 + 3, z * 0.11 + 8) * 0.6 + noise2(x * 0.3, z * 0.3 + 5) * 0.4 - 0.4) * 5) : wave(x, z) > 0 ? 1 : 0.35) && open({ x, z });
  // Meadows are not one lawn: short turf, tall seeding grass in drifts, clover in the hollows, broad leaves here and there.
  const GREEN: Biome[] = wide ? ['meadow', 'blossom', 'heath'] : ['meadow', 'blossom', 'heath', 'autumn', 'swamp'], drift = (x: number, z: number, k: number) => Math.sin(x * 0.061 + k * 2.1) * Math.cos(z * 0.073 - k) + Math.sin((x + z * 0.6) * 0.041 + k * 3.7) * 0.6, lawn = (x: number, z: number, k: number, more: number) => GREEN.includes(landAt({ x, z })) && drift(x, z, k) > more && open({ x, z });
  const dryGrass = new THREE.Color('#d3ae56');
  const mixed = (x: number, z: number) => {
    const land = landAt({ x, z }), c = new THREE.Color(LAND[land].tuft), k = drift(x, z, 5);
    if (wide && land === 'meadow') c.lerp(dryGrass, THREE.MathUtils.smoothstep(dryness(x, z), 0.55, 0.81) * 0.58);
    return `#${c.offsetHSL(k * 0.022, k * 0.05, k * 0.035).getHexString()}`;
  };
  place(tall, grassMat, scatter(13500 * AREA, grassy, () => (wide ? 0.45 + r() * 0.7 : 0.7 + r() * 0.9), mixed), false, false, group, 172, null, 0.04);
  // Stalks with seed heads that bow in the wind.
  const seeds = new Geo(56); { const q = rng(56); for (let i = 0; i < 7; i++) { const a = i * 2.4, d = 0.06 + q() * 0.3, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.85 + q() * 0.5, lx = Math.cos(a) * 0.16, lz = Math.sin(a) * 0.16, w = 0.022; seeds.tri([x - w, 0, z], [x + w, 0, z], [x + lx, h, z + lz], '#dfe3c4'); seeds.tri([x, 0, z - w], [x, 0, z + w], [x + lx, h, z + lz], '#c9cfaa'); const e = 0.05, t = [x + lx * 1.35, h + 0.26, z + lz * 1.35], b = [x + lx * 0.96, h - 0.06, z + lz * 0.96], m = (dx: number, dz: number) => [x + lx * 1.12 + dx, h + 0.07, z + lz * 1.12 + dz]; for (const [p1, p2] of [[m(e, 0), m(0, e)], [m(0, e), m(-e, 0)], [m(-e, 0), m(0, -e)], [m(0, -e), m(e, 0)]]) { seeds.tri(b, p1, p2, '#e8d9a0'); seeds.tri(p1, t, p2, '#f2e6b4'); } } for (let i = 0; i < 5; i++) { const a = i * 1.3 + 0.5, h = 0.4 + q() * 0.2; seeds.tri([Math.cos(a) * 0.1 - 0.05, 0, Math.sin(a) * 0.1], [Math.cos(a) * 0.1 + 0.05, 0, Math.sin(a) * 0.1], [Math.cos(a) * 0.34, h, Math.sin(a) * 0.34], '#ffffff'); } }
  place(seeds.build(), grassMat, scatter(3400 * AREA * (wide ? 0.8 : 1), (x, z) => lawn(x, z, 1, 0.45), () => 0.75 + r() * 0.6, mixed), false, false, group, 172, null, 0.04);
  // Clover: low leaves in threes and white heads.
  const clover = new Geo(57); { const q = rng(57); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.1 + Math.sqrt(i / 9) * 0.5, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.1 + q() * 0.1; for (let k = 0; k < 3; k++) { const b = a + k * 2.094, c = Math.cos(b) * 0.11, s1 = Math.sin(b) * 0.11; clover.quad([x, h, z], [x + c - s1 * 0.6, h + 0.03, z + s1 + c * 0.6], [x + c * 1.7, h + 0.02, z + s1 * 1.7], [x + c + s1 * 0.6, h + 0.03, z + s1 - c * 0.6], k ? '#6f9d4e' : '#82b05c'); } if (i % 3 === 0) clover.ball(0.06, i % 2 ? '#f1e4ea' : '#ffffff', x + 0.07, h + 0.13, z, 0); } }
  place(clover.build(), bloom, scatter(1500 * AREA * (wide ? 0.5 : 1), (x, z) => lawn(x, z, 2, 0.5), () => 0.8 + r() * 0.7), false, false, group, 120, null, 0.01);
  // Burdock and dock: a rosette of broad leaves.
  const leaf = wide ? ['#54703f', '#5f7a48'] : ['#5f8b45', '#6f9b50'], dock = new Geo(58); for (let i = 0; i < 7; i++) { const a = i * 0.898, c = Math.cos(a), s1 = Math.sin(a), l = 0.5 + (i % 3) * 0.12, w = 0.13, p = (t: number, o: number, y: number) => [c * t - s1 * o, y, s1 * t + c * o]; dock.quad(p(0.04, -0.03, 0.02), p(0.04, 0.03, 0.02), p(l * 0.55, w, 0.26), p(l * 0.55, -w, 0.26), i % 2 ? leaf[0] : leaf[1], 0.95); dock.tri(p(l * 0.55, -w, 0.26), p(l * 0.55, w, 0.26), p(l, 0, 0.14), i % 2 ? leaf[0] : leaf[1], 1.05); }
  place(dock.build(), leafMat, scatter(620 * AREA * (wide ? 0.6 : 1), (x, z) => lawn(x, z, 3, 0.1), () => (wide ? 0.55 + r() * 0.5 : 0.8 + r() * 0.8)), false, false, group, 170, null, 0.01);
  // Dry things for dry lands, heather for the heath, frozen blades for the snow.
  const heather = new Geo(59); for (let i = 0; i < 8; i++) { const a = i * 2.4, d = 0.1 + (i / 8) * 0.34, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.34 + (i % 3) * 0.09; heather.box(0.025, h, 0.025, '#6a5a44', x, h / 2, z, [s2(a) * 0.25, 0, -Math.cos(a) * 0.25]); heather.loft([[x * 1.1, h * 0.45, z * 1.1, 0.05], [x * 1.3, h * 0.8, z * 1.3, 0.075], [x * 1.45, h * 1.2, z * 1.45, 0.012]], 5, ['#b06fa8', '#c48abc', '#9a5f9c'][i % 3]); }
  place(heather.build(), bloom, scatter(1500 * AREA, (x, z) => landAt({ x, z }) === 'heath' && drift(x, z, 4) > -0.1 && open({ x, z }), () => 0.8 + r() * 0.8), false, false, group, 200, null, 0.04);
  const straw = sheaf(62, 8, 0.3, 0.9).build(); place(straw, cropMat, scatter(520 * AREA, (x, z) => landAt({ x, z }) === 'desert' && drift(x, z, 6) > 0.05 && open({ x, z }), () => 0.7 + r() * 0.7, () => (r() > 0.5 ? '#c9a662' : '#b8955a')), false, false, group, 200, null, 0.04);
  place(straw, cropMat, scatter(420 * AREA, (x, z) => landAt({ x, z }) === 'snow' && drift(x, z, 7) > 0.1 && open({ x, z }), () => 0.5 + r() * 0.5, () => (r() > 0.5 ? '#c9d8dc' : '#a8b4a8')), false, false, group, 200, null, 0.04);
  const reed = new Geo(52); for (let i = 0; i < 6; i++) { const x = (r() - 0.5) * 0.9, z = (r() - 0.5) * 0.7, h = 1.2 + r() * 0.8; reed.box(0.05, h, 0.05, '#6f8560', x, h / 2, z, [(r() - 0.5) * 0.25, 0, (r() - 0.5) * 0.25]); if (i % 2) reed.cyl(0.08, 0.08, 0.4, 5, C.timber, x, h, z); }
  const reeds = reed.build();
  place(reeds, cropMat, scatter(210 * AREA, (x, z) => { const d = bank({ x, z }); return d > -0.6 && d < 0.7 && !onBridge({ x, z }, 2.5) && clearOf(footprints, { x, z }, 0.6); }, () => 0.8 + r() * 0.5));

  // Flowers in the meadows and ripe wheat in the fields.
  const petal = (col: string, seed: number) => { const g = new Geo(seed); for (let i = 0; i < 4; i++) { const x = (r() - 0.5) * 0.9, z = (r() - 0.5) * 0.9, h = 0.35 + r() * 0.3; g.box(0.03, h, 0.03, '#7f9d4c', x, h / 2, z); g.cone(0.13, 0.14, 5, col, x, h + 0.03, z, [Math.PI, r(), 0], 0.15); g.ball(0.045, '#ffe9a8', x, h + 0.1, z); } return g.build(); };
  const beds = new Map<string, { x: number; z: number; s: number }[]>();
  const clearForFlowers = (p: P) => open(p) && roadDist(p) >= 2.7 && bank(p) >= 1.2
    && (!wide || OUTCROPS.every(q => dist(q, p) >= 8.5))
    && HOUSES.every(h => dist(h, p) >= 5) && HAMLETS.every((h, k) => dist(h, p) >= VILLAGE_R[k] + 1);
  for (let i = 0; i < 5800 * AREA; i++) {
    const x = (r() - 0.5) * (W - 8), z = (r() - 0.5) * (H - 8), p = { x, z }, l = LAND[landAt(p)];
    if (!l.flowers.length || Math.sin(x * 0.11 + 2) * Math.cos(z * 0.13) + Math.sin((x - z) * 0.05) < 0.35 || !clearForFlowers(p)) continue;
    const c = l.flowers[Math.sin(x * 0.7 + z * 0.4) > 0.1 ? 0 : 1];
    if (!beds.has(c)) beds.set(c, []);
    beds.get(c)!.push({ x, z, s: 0.95 + r() * 0.6 });
  }
  // In the open lands: open blossoms on leafy stems, five to a bunch.
  const posy = (col: string, seed: number) => { const g = new Geo(seed), q = rng(seed); for (let i = 0; i < 5; i++) { const a = i * 2.4 + q(), d = 0.12 + i * 0.1, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.32 + q() * 0.3, t = 0.35 + q() * 0.3; g.quad([x - 0.022, 0, z], [x + 0.022, 0, z], [x + 0.022, h, z], [x - 0.022, h, z], '#6f9a48'); g.tri([x, h * 0.2, z], [x + 0.17, h * 0.55, z + 0.05], [x + 0.04, h * 0.5, z - 0.04], '#86b058'); g.tri([x, h * 0.1, z], [x - 0.16, h * 0.42, z + 0.06], [x - 0.05, h * 0.4, z - 0.03], '#7aa650'); for (let k = 0; k < 5; k++) { const b = k * 1.257 + a, u = [x + Math.cos(b) * 0.17, h + 0.07, z + Math.sin(b) * 0.17], e = 0.09; g.quad([x, h, z], [x + Math.cos(b - 0.5) * 0.12, h + 0.05 + e * t, z + Math.sin(b - 0.5) * 0.12], u, [x + Math.cos(b + 0.5) * 0.12, h + 0.05, z + Math.sin(b + 0.5) * 0.12], col, 0.92 + (k % 2) * 0.12); } for (let k = 0; k < 3; k++) { const b = k * 2.094, e = b + 2.094; g.tri([x, h + 0.09, z], [x + Math.cos(e) * 0.055, h + 0.03, z + Math.sin(e) * 0.055], [x + Math.cos(b) * 0.055, h + 0.03, z + Math.sin(b) * 0.055], '#f0b83c', 0.94 + k * 0.05); } } return g.build(); };
  let n = 70;
  for (const [c, list] of beds) {
    const flowers = wide ? list.filter((p, i) => i % 2 && still(p.x, p.z)) : list;
    // Pull existing posies towards a neighbour of their own colour, within the same culling cell.
    // Keep the original site if the new one crosses a path, enters another biome or is occupied.
    if (wide) {
      const patches = new Map<number, P[]>();
      for (const p of flowers) {
        const key = Math.floor((p.x + 280) / 14) + 128 * Math.floor((p.z + 280) / 14);
        const patch = patches.get(key);
        if (!patch) { patches.set(key, [p]); continue; }
        const centre = patch[0], q = { x: centre.x + (p.x - centre.x) * 0.36, z: centre.z + (p.z - centre.z) * 0.29 };
        if (landAt(q) === landAt(p) && clearForFlowers(q) && patch.every(o => dist(o, q) > 1.25)) {
          p.x = q.x;
          p.z = q.z;
        }
        patch.push(p);
      }
    }
    place(wide ? posy(c, n++) : petal(c, n++), bloom, flowers, false, false, group, 260, null, 0.04);
  }
  if (wide) for (const q of plants((x, z) => open({ x, z }) && roadDist({ x, z }) > 2.6 && offTrees(x, z, 0.4) && OUTCROPS.every((o) => dist(o, { x, z }) > 8.5) && CASTLES.every((c) => dist(c, { x, z }) > 30) && HAMLETS.every((h, k) => dist(h, { x, z }) > VILLAGE_R[k] + 1))) place(q.geo, bloom, q.list, q.tall, false, group, q.tall ? 420 : 300, null, 0.04);
  const wheat = new Geo(80); for (let i = 0; i < 9; i++) { const x = (r() - 0.5) * 1.05, z = (r() - 0.5) * 0.5, h = 1.0 + r() * 0.35; wheat.box(0.04, h, 0.04, '#c9a04a', x, h / 2, z, [(r() - 0.5) * 0.16, 0, (r() - 0.5) * 0.16]); wheat.box(0.11, 0.34, 0.11, i % 2 ? '#f0cf72' : '#e2b954', x, h + 0.1, z); }
  const rows: { x: number; z: number; s: number; rot: number }[] = []; for (const q of FIELDS) { const winter = biomeAt(q) === 'snow', s = Math.sin(q.rot), k = Math.cos(q.rot); for (let i = 0; i * 1.0 < q.w - 0.6; i++) for (let j = 0; j * 1.25 < q.d - 0.4; j++) { if (r() < 0.06) continue; const a = -q.w / 2 + 0.6 + i, b = -q.d / 2 + 0.36 + j * 1.25; rows.push({ x: q.x + a * k + b * s, z: q.z - a * s + b * k, s: (winter ? 0.62 : 0.92) + r() * 0.24, rot: q.rot }); } }
  place(wheat.build(), cropMat, rows, false, false, group, 420);

  if (wide) {
    // Still waters: reeds on the far bank, lily pads, stones around.
    const water = new Geo(301), rim = (k: number, y: number, q: number) => Array.from({ length: 11 }, (_, i) => { const a = (i / 11) * 6.283, d = k * (0.93 + ((i * 5) % 7) * 0.02) * q; return [Math.cos(a) * d, y, Math.sin(a) * d * 0.86]; }), outer = rim(1, 0, 1), inner = rim(0.72, 0.004, 1); outer.forEach((p, i) => { const j = (i + 1) % 11; water.quad(p, inner[i], inner[j], outer[j], '#5d9c96', 0.96 + (i % 3) * 0.04); water.tri(inner[i], [0, 0.004, 0], inner[j], '#3f7f86', 0.96 + (i % 2) * 0.05); });
    const P = ponds(), lvl = (q: { x: number; z: number }) => height(q.x, q.z) + 0.12; for (const w of place(water.build(), pool(), P.map((q) => ({ x: q.x, z: q.z, s: q.r, y: lvl(q) + 0.07, rot: 0, r: q.r })), false)) P.find((q) => q.x === w.x && q.z === w.z)!.dry = () => !woods.has(w.m, w.i); const about = (q: { x: number; z: number; r: number }, a: number, d: number, s: number, more = {}) => ({ x: q.x + Math.cos(a) * d, z: q.z + Math.sin(a) * d * 0.86, s, r: q.r, of: q, ...more });
    place(reeds, bloom, P.flatMap((q) => Array.from({ length: 9 }, (_, i) => about(q, 3.5 + (i / 9) * 2.3 + r() * 0.2, q.r * (0.9 + r() * 0.25), 0.7 + r() * 0.5)))); place(new Geo(302).lump(0.34, '#a7a89c', 0, 0.12, 0, 0.2, 0, 0.7, 0.08).lump(0.22, '#8f9288', 0.4, 0.08, 0.16, 0.2, 0, 0.7).build(), mat, P.flatMap((q) => Array.from({ length: 9 }, (_, i) => about(q, i * 0.74 + r() * 0.4, q.r * 1.08 + 0.1, 0.7 + r() * 0.9))));
    const pads = new Geo(303); for (const [x, z, R] of [[0, 0, 0.42], [0.62, 0.34, 0.3], [-0.3, 0.6, 0.26]]) for (let i = 0; i < 8; i++) { const a = 0.35 + (i / 8) * 5.7, b = 0.35 + ((i + 1) / 8) * 5.7; pads.tri([x, 0.01, z], [x + Math.cos(b) * R, 0.02, z + Math.sin(b) * R], [x + Math.cos(a) * R, 0.02, z + Math.sin(a) * R], i % 2 ? '#7cb35c' : '#6ea352'); } for (let k = 0; k < 2; k++) for (let i = 0; i < 6; i++) { const a = i * 1.047 + k * 0.5, u = 0.17 - k * 0.06, h = 0.1 + k * 0.08; pads.tri([Math.cos(a - 0.4) * 0.05, 0.03, Math.sin(a - 0.4) * 0.05], [Math.cos(a) * u, h, Math.sin(a) * u], [Math.cos(a + 0.4) * 0.05, 0.03, Math.sin(a + 0.4) * 0.05], k ? '#ffffff' : '#f4c6d6'); } pads.ball(0.045, '#f2c43c', 0, 0.09, 0);
    place(pads.build(), bloom, P.flatMap((q) => [0.4, 1.9, 5.3].map((a) => about(q, a + r() * 0.6, q.r * (0.35 + r() * 0.3), 0.8 + r() * 0.35, { y: lvl(q) + 0.1 }))), false);
  }

  // Ultra only: a second, thicker layer of grass, ferns and pebbles. Looks alone; nobody can hide in it.
  const blade = sheaf(53, 10, 0.6, 0.42);
  place(blade.build(), grassMat, scatter(24000 * AREA, grassy, () => 0.7 + r() * 0.8, mixed), false, false, lush, 172, null, 0.04);
  const fern = new Geo(54); for (let i = 0; i < 6; i++) { const a = i * 1.047, c = Math.cos(a), s = Math.sin(a), p = (t: number, w: number) => [c * t * 0.95 - s * w, 0.62 * Math.sin(t * 2.5), s * t * 0.95 + c * w]; for (let k = 0; k < 4; k++) for (const e of [-1, 1]) fern.tri(p(k / 4, 0), p(k / 4 + 0.12, e * (0.22 - k * 0.04)), p((k + 1) / 4, 0), i % 2 ? '#6f8f55' : '#5f8049', 0.9 + k * 0.08); }
  const ferns: { x: number; z: number; s: number }[] = []; for (let i = 0; i < 2600; i++) { const f = FORESTS[i % FORESTS.length], a = r() * 6.283, d = Math.sqrt(r()) * f.r * 1.1, x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d; if (f.grove !== 'palm' && f.grove !== 'snow' && free(x, z, -1.4) && clearOf(footprints, { x, z })) ferns.push({ x, z, s: 0.7 + r() * 0.7 }); } place(fern.build(), leafMat, ferns, false, false, lush, 230, null, 0.04);
  place(new Geo(55).lump(0.16, '#ffffff', 0, 0.1, 0, 0.2, 0, 0.6).build(), stoneMat, scatter(1500, (x, z) => bank({ x, z }) > 0.2 && roadDist({ x, z }) > 1.8 && HAMLETS.every((h) => dist(h, { x, z }) > 10.5) && clearOf(footprints, { x, z }, 0.2), () => 0.5 + r() * 1.3, (x, z) => LAND[biomeAt({ x, z })].rock), false, false, lush, 200, null, 0.02);

  // Glowing mushrooms, mostly in forests.
  const wild: WildLight[] = [], lustre: number[] = [];
  const caps = new Geo(60), stems = new Geo(61); let count = 0;
  for (let i = 0; i < 1200 && count < 60; i++) {
    const f = FORESTS[Math.floor(r() * FORESTS.length)], a = r() * 6.283, d = f.r * (0.55 + r() * 0.55), x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d;
    if (!free(x, z, -0.8) || !clearOf(footprints, { x, z }, 0.6) || Math.abs(x) > W / 2 - 4 || Math.abs(z) > H / 2 - 4 || f.grove === 'autumn' || f.grove === 'palm' || f.grove === 'snow' || !far(x, z, 1.3) || (wide && !room(x, z, 1.3))) continue;
    count++; claim(x, z, 1.3); const cyan = r() > 0.42, col = cyan ? C.cyan : C.violet, y = height(x, z);
    for (let k = 0; k < 3; k++) { const s = k ? 0.5 + r() * 0.35 : 1.35, ox = k ? (r() - 0.5) * 1.6 : 0, oz = k ? (r() - 0.5) * 1.3 : 0; stems.cyl(0.09 * s, 0.14 * s, 0.75 * s, 5, '#cfd8dc', x + ox, y + 0.35 * s, z + oz); const start = caps.pos.length;
      caps.cone(0.52 * s, 0.42 * s, 7, col, x + ox, y + 0.85 * s, z + oz, [0, r(), 0], 0.14); caps.cyl(0.52 * s, 0.36 * s, 0.09, 7, col, x + ox, y + 0.62 * s, z + oz);
      if (wide) for (let j = start; j < caps.pos.length; j += 3) {
        const h = (caps.pos[j+1] - y) / s;
        lustre.push(h > .9 ? .12 : h > .64 ? .33 : .65);
      }
    }
    if (wide) wild.push({ at: new THREE.Vector3(x, y + 1.15, z), kind: cyan ? 'mint' : 'lilac' });
    glows.push({ x, y: 0, z, r: 3.6, color: col, k: 0.5, fungus: true });
  }
  // One curiosity after another: giant mushrooms, ice crystals, bones, pumpkins.
  if (wide) {
    const giant = (cap: string) => { const g = new Geo(62); g.loft([[0, -0.1, 0, 0.42], [0.05, 1, 0, 0.26], [-0.04, 2.6, 0, 0.22]], 7, '#e2dbc6', undefined, 0.05); g.cyl(0.42, 0.3, 0.14, 8, '#cfc6ac', 0, 2, 0); g.loft([[0, 2.45, 0, 0.3], [0, 2.5, 0, 1.5], [0, 2.75, 0, 1.6], [0, 3.25, 0, 1.15], [0, 3.6, 0, 0.45]], 9, cap, '#efe6cf', 0.06); for (let k = 0; k < 7; k++) { const a = k * 0.9, d = k ? 1 : 0.1; g.lump(0.2 - (k % 3) * 0.03, '#fff3da', Math.cos(a) * d, 3.35 - d * 0.05, Math.sin(a) * d, 0.08, 0, 0.55); } g.at(0.9, 0, 0.5, 0, () => { g.cyl(0.08, 0.12, 0.7, 6, '#e2dbc6', 0, 0.3, 0); g.cone(0.4, 0.36, 7, cap, 0, 0.75, 0); }); return g.build(); };
    const ice = new Geo(63); for (let k = 0; k < 6; k++) { const a = k * 1.05, d = k ? 0.55 : 0, h = k ? 0.8 + (k % 3) * 0.45 : 2.2, w = k ? 0.2 : 0.34, l = k ? 0.35 : 0.08, c = k % 2 ? '#a9d8f0' : '#c4e8f8'; ice.loft([[Math.cos(a) * d, -0.2, Math.sin(a) * d, w * 0.8], [Math.cos(a) * (d + l * 0.6), h * 0.7, Math.sin(a) * (d + l * 0.6), w], [Math.cos(a) * (d + l), h, Math.sin(a) * (d + l), 0.02]], 5, c, undefined, 0.12); }
    const pumpkins = new Geo(64); for (const [x, z, q] of [[0, 0, 0.5], [0.85, 0.35, 0.36], [-0.3, 0.8, 0.3]]) { for (let k = 0; k < 7; k++) pumpkins.lump(q * 0.55, k % 2 ? '#e58a34' : '#d97828', x + Math.cos(k * 0.898) * q * 0.5, q * 0.62, z + Math.sin(k * 0.898) * q * 0.5, 0.03, 1, 1.15); pumpkins.cyl(0.04, 0.07, 0.2, 5, '#6a7a3c', x, q * 1.35, z, [0.2, 0, 0.2]); } pumpkins.loft([[0.1, 0.05, 0.3, 0.03], [0.5, 0.12, 0.9, 0.03], [1.2, 0.04, 1, 0.015]], 4, '#6f8a42');
    const finds: [THREE.BufferGeometry, Biome, number][] = [[giant('#c4505c'), 'swamp', 9], [giant('#8a9a58'), 'swamp', 6], [ice.build(), 'snow', 12], [pumpkins.build(), 'autumn', MAP === 'wells' || MAP === 'pass' ? 0 : 9]], seen: { x: number; z: number }[] = [];
    for (const [g, b, n] of finds) { const { R, top } = reach(g), list: { x: number; z: number; s: number }[] = []; for (let i = 0; i < 3000 && list.length < n; i++) { const x = (r() - 0.5) * (W - 14), z = (r() - 0.5) * (H - 14); const s = 0.65 + r() * 0.6; if (biomeAt({ x, z }) !== b || !free(x, z, 1) || seen.some((q) => dist(q, { x, z }) < 14) || !fit(x, z, R * s, top, 1)) continue; list.push({ x, z, s }); seen.push({ x, z }); claim(x, z, R * s); }
      if (list.length) {
        const seats = place(g, mat, list);
        if (b === 'snow') for (const {x,z,m,i} of seats) {
          wild.push({ at: new THREE.Vector3(x, height(x,z) + 1.1, z), kind: 'ice', live: () => woods.has(m,i) });
        }
      }
      shade.push(...list.map((p) => ({ x: p.x, z: p.z, s: 0.7 })));
    }
    const sites = lanternSites(wild, (x,z) => level(x,z,.65) && fit(x,z,.85,4.7,1));
    if (sites.length) {
      const iron = duskify(new THREE.MeshLambertMaterial({vertexColors:true}), {alive:true});
      const posts = new THREE.InstancedMesh(waysideLamp(), iron, sites.length);
      sites.forEach(({x,z}, i) => {
        const y = height(x,z);
        dummy.position.set(x,y,z); dummy.rotation.set(0,i*2.39,0); dummy.scale.setScalar(1);
        dummy.updateMatrix(); posts.setMatrixAt(i, dummy.matrix);
        woods.scatter({x,z,r:.9,m:posts,i});
        wild.push({at:new THREE.Vector3(x,y+BULB,z), kind:'lamp', live:()=>woods.has(posts,i)});
      });
      posts.castShadow = posts.receiveShadow = true;
      lush.add(posts);
    }
    paintGround(shade);
  } else for (let i = 0; i < 2350 * AREA; i++) {
    const x = (r() - 0.5) * (W - 14), z = (r() - 0.5) * (H - 14), b = biomeAt({ x, z }); if (r() > (wide ? 0.05 : 0.16) || !free(x, z, 1) || !clearOf(footprints, { x, z }, 1.2) || !far(x, z, 4)) continue; const y = height(x, z);
    if (b === 'swamp') { const h = 2 + r() * 2.6, c = r() > 0.5 ? '#c65a6a' : '#7e8f5e'; stems.cyl(0.22, 0.42, h, 7, '#d9d2bd', x, y + h / 2, z); stems.cone(1.7, 1.2, 9, c, x, y + h + 0.4, z, [0, r(), 0], 0.1); stems.cyl(1.7, 1.2, 0.16, 9, '#efe6cf', x, y + h - 0.18, z); for (let k = 0; k < 5; k++) stems.ball(0.17, '#fff3da', x + Math.cos(k * 1.3) * 0.85, y + h + 0.42, z + Math.sin(k * 1.3) * 0.85); spots.push({ x, z, kind: 0 }); }
    else if (b === 'snow') { for (let k = 0; k < 4; k++) caps.cone(0.34 + r() * 0.2, 1.5 + r() * 1.8, 5, k % 2 ? '#a8e4ff' : '#cdf2ff', x + (r() - 0.5) * 1.4, y + 0.7, z + (r() - 0.5) * 1.4, [(r() - 0.5) * 0.7, 0, (r() - 0.5) * 0.7], 0.1); glows.push({ x, y: 0, z, r: 3.4, color: '#8fdcff', k: 0.35 }); spots.push({ x, z, kind: 0 }); }
    else if (b === 'desert' && r() > 0.5) { stems.at(x, y, z, r() * 6, () => { for (let k = 0; k < 6; k++) for (const s of [-1, 1]) stems.box(0.12, 1.3 - k * 0.1, 0.14, '#f0e6d2', s * (0.62 - k * 0.05), 0.55, k * 0.62, [0, 0, s * 0.42]); stems.box(0.2, 0.2, 4.2, '#e6dac2', 0, 1.1, 1.4); stems.lump(0.6, '#f0e6d2', 0, 0.8, -1.1, 0.1, 1, 0.8); }); spots.push({ x, z, kind: 0 }); }
    else if (b === 'autumn' && r() > 0.6) { for (let k = 0; k < 4; k++) { const a = x + (r() - 0.5) * 2.4, c = z + (r() - 0.5) * 2.4, s = 0.35 + r() * 0.3; stems.ball(s, '#e8842e', a, y + s * 0.7, c, 1, 0.8); stems.box(0.08, 0.2, 0.08, '#5f7a3c', a, y + s * 1.5, c); } spots.push({ x, z, kind: 0 }); }
  }
  const cm = new THREE.Mesh(caps.build(), glowMat()); (cm.material as THREE.MeshBasicMaterial).color.setScalar(0.92); group.add(cm, new THREE.Mesh(stems.build(), mat));
  if (wide) shadeCaps(cm.material, cm.geometry, lustre);
  lush.visible = false; group.add(lush); return { group, woods, lush, wild };
}
