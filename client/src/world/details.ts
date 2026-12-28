import { villagePlots } from '../../../shared/plots.ts';
import * as THREE from 'three';
import { H, W, MAP, BRIDGES, CASTLES, FIELDS, FORESTS, GRANARIES, HAMLETS, HOUSES, OPEN, OUTCROPS, ROCKS, RUINS, VILLAGE_R, WONDERS, bank, biomeAt, dist, roadDist } from '../../../shared/map.ts';
import { crate } from './scenes.ts';
import { blocked } from '../../../shared/path.ts';
import type { P } from '../../../shared/types.ts';
import { C, Geo, duskify, rng, solidMat } from './geo.ts';
import { keg } from './buildings.ts';
import { puddleMesh } from './pool.ts';
import { gable } from './parts.ts';
import { landmark, prop, themeOf } from './villages.ts';
import { height } from './terrain.ts';

import { ponds } from '../../../shared/relief.ts';
export type Footprint = { x: number; z: number; r: number };

const CLOTH = ['#c8574a', '#d9a441', '#5b86b5', '#6f9a58'];
function stall(g: Geo, r: () => number, tone: string) {
  for (const x of [-1.3, 1.3]) for (const z of [-0.8, 0.8]) g.box(0.13, z > 0 ? 2.1 : 2.6, 0.13, C.timberDark, x, z > 0 ? 1.05 : 1.3, z); g.box(2.8, 0.14, 1.3, C.timber, 0, 0.95, 0.15); g.box(2.8, 0.7, 0.1, C.timberDark, 0, 0.55, 0.78);
  for (let i = 0; i < 6; i++) g.box(0.5, 0.08, 2.1, i % 2 ? '#efe6d2' : tone, -1.25 + i * 0.5, 2.42, 0, [0.27, 0, 0]); for (let i = 0; i < 6; i++) g.box(0.5, 0.26, 0.05, i % 2 ? '#efe6d2' : tone, -1.25 + i * 0.5, 2.03, 1.02);
  for (let i = 0; i < 14; i++) g.ball(0.13, ['#d0402f', '#e0a035', '#86a94a'][Math.floor(i / 5)], -1.1 + (i % 5) * 0.2 + Math.floor(i / 5) * 0.72, 1.1, 0.05 + (i % 3) * 0.2); keg(g, 1.9, 0, 0.3); void r;
}
function well(g: Geo, r: () => number, snow: boolean, roof: string[], thatch = false) {
  g.cyl(1, 1.17, 1.45, 12, C.stoneDark, 0, 0.2, 0); for (let y = 0; y < 2; y++) for (let i = 0; i < 10; i++) g.at(0, 0, 0, (i + (y % 2) / 2) * 0.628, () => g.box(0.6, 0.39, 0.25, [C.stone, C.stoneLight, '#8b8e9b'][Math.floor(r() * 3)], 0, 0.17 + y * 0.4, 1.05, undefined, 0.09)); g.cyl(1.16, 1.16, 0.15, 12, C.stoneLight, 0, 0.98, 0); g.cyl(0.8, 0.8, 0.05, 12, '#2b4d66', 0, 1.05, 0);
  for (const x of [-1, 1]) g.box(0.17, 2.2, 0.17, C.timberDark, x, 2, 0); g.cyl(0.1, 0.1, 2.1, 7, C.timber, 0, 2.4, 0, [0, 0, Math.PI / 2]); g.cyl(0.2, 0.15, 0.3, 8, C.timber, 0.15, 1.7, 0); g.box(0.04, 0.6, 0.04, '#c0a67c', 0.15, 2.1, 0); gable(g, r, 1.35, 0.8, 2.95, 0.7, roof, thatch, snow ? 0.85 : 0);
}
function cart(g: Geo, r: () => number, load: string) {
  g.box(1.7, 0.13, 2.8, C.timber, 0, 0.95, 0); for (const x of [-0.85, 0.85]) { g.box(0.1, 0.55, 2.8, C.timber, x, 1.28, 0); for (const z of [-0.8, 0.8]) { g.cyl(0.6, 0.6, 0.13, 10, C.timberDark, x * 1.2, 0.6, z, [0, 0, Math.PI / 2]); g.cyl(0.4, 0.4, 0.15, 10, C.timber, x * 1.2, 0.6, z, [0, 0, Math.PI / 2]); } g.box(0.1, 0.1, 1.9, C.timber, x * 0.6, 0.85, 2.2, [0.18, 0, 0]); } for (let i = 0; i < 6; i++) g.lump(0.42, load, (i % 2 - 0.5) * 0.8, 1.35 + r() * 0.15, -1 + Math.floor(i / 2) * 0.85, 0.15, 1, 0.8);
}
function edgeBeam(g: Geo, a: number[], b: number[], thick: number, h: number, col: string) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  const yaw = Math.atan2(dx, dz), pitch = -Math.asin(dy / len);
  g.box(thick, h, len + 0.04, col, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, [pitch, yaw, 0], 0.04);
}
function boat(g: Geo) {
  const side = (a: number[], b: number[], c: number[], d: number[], outer: string, inner: string, flip: boolean) => {
    if (flip) { g.quad(a, d, c, b, outer, 1); g.quad(a, b, c, d, inner, 0.92); }
    else { g.quad(a, b, c, d, outer, 1); g.quad(a, d, c, b, inner, 0.92); }
  };
  for (const k of [-1, 1]) {
    const b0 = [0, 0.1, -2.1], b1 = [k * 0.72, 0.06, -0.8], b2 = [k * 0.72, 0.06, 1.0], b3 = [0, 0.1, 2.1];
    const t0 = [0, 0.75, -2.5], t1 = [k * 0.92, 0.62, -0.85], t2 = [k * 0.92, 0.62, 1.05], t3 = [0, 0.75, 2.5];
    side(b0, b1, t1, t0, '#8a6343', '#5c3f2c', k < 0);
    side(b1, b2, t2, t1, '#7a553c', '#543a28', k < 0);
    side(b2, b3, t3, t2, '#96704c', '#60422e', k < 0);
    // Raised gunwale rails along the full hull perimeter.
    edgeBeam(g, t0, t1, 0.1, 0.09, C.timberDark);
    edgeBeam(g, t1, t2, 0.1, 0.09, C.timberDark);
    edgeBeam(g, t2, t3, 0.1, 0.09, C.timberDark);
  }
  // Full watertight upward-facing floor covering bow, midship and stern.
  g.tri([0, 0.22, -2.1], [-0.72, 0.22, -0.8], [0.72, 0.22, -0.8], '#6a4c3a', 1);
  g.quad([-0.72, 0.22, -0.8], [-0.72, 0.22, 1.0], [0.72, 0.22, 1.0], [0.72, 0.22, -0.8], '#6d4e3b', 0.98);
  g.tri([-0.72, 0.22, 1.0], [0, 0.22, 2.1], [0.72, 0.22, 1.0], '#6a4c3a', 1);
  // Downward-facing outer bottom hull so low angles never see inside-out gaps.
  g.tri([0, 0.06, -2.1], [0.72, 0.06, -0.8], [-0.72, 0.06, -0.8], '#4b3424', 0.9);
  g.quad([-0.72, 0.06, -0.8], [0.72, 0.06, -0.8], [0.72, 0.06, 1.0], [-0.72, 0.06, 1.0], '#4b3424', 0.9);
  g.tri([-0.72, 0.06, 1.0], [0.72, 0.06, 1.0], [0, 0.06, 2.1], '#4b3424', 0.9);
  g.box(0.12, 0.12, 4.2, '#432d1f', 0, 0.05, 0);
  // Fitted thwart benches inside hull rails.
  for (const z of [-0.42, 0.68]) g.box(1.52, 0.08, 0.34, '#b08a5c', 0, 0.48, z);
  // Resting oar with shaft and flat blade.
  g.cyl(0.036, 0.036, 2.15, 6, '#c9a878', 0.48, 0.57, -0.15, [Math.PI / 2, 0.08, 0]);
  g.box(0.18, 0.035, 0.55, '#b69162', 0.57, 0.56, 1.02, [0.05, 0.08, 0]);
}
function puddle(g: Geo, r: () => number, x: number, z: number, pts: [number, number][], minY: number, maxY: number) {
  const n = pts.length;
  const mud = r() > 0.5 ? '#3d3b2b' : '#353425';
  const water = r() > 0.5 ? '#2f5356' : '#386063';
  const rimY = maxY + 0.07, watY = maxY + 0.095, baseY = minY - 0.08;
  // Faceted mud rim polygon and outward sloped mud skirt embedded into the terrain.
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const ta = [x + a[0], rimY, z + a[1]], tb = [x + b[0], rimY, z + b[1]];
    const ba = [x + a[0] * 1.08, baseY, z + a[1] * 1.08], bb = [x + b[0] * 1.08, baseY, z + b[1] * 1.08];
    g.tri([x, rimY, z], tb, ta, mud, 0.94 + r() * 0.12);
    g.quad(ta, tb, bb, ba, mud, 0.84 + r() * 0.1);
  }
  // Inset faceted dark teal water surface.
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    g.tri([x, watY, z], [x + b[0] * 0.74, watY, z + b[1] * 0.74], [x + a[0] * 0.74, watY, z + a[1] * 0.74], water, 0.94 + r() * 0.14);
  }
  // Crisp highlight facet on the water surface.
  const ga = pts[0], gb = pts[1];
  g.tri([x + ga[0] * 0.15, watY + 0.008, z + ga[1] * 0.15], [x + gb[0] * 0.5, watY + 0.008, z + gb[1] * 0.5], [x + ga[0] * 0.52, watY + 0.008, z + ga[1] * 0.52], '#74a3a0', 1);
}
// Sample all sides of a rigid prop. A centre-only test misses downhill wheels and log ends.
function levelSite(p: P, radius: number, tolerance: number) {
  const centre = height(p.x, p.z);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, x = p.x + Math.cos(a) * radius, z = p.z + Math.sin(a) * radius;
    if (bank({ x, z }) < 1 || Math.abs(height(x, z) - centre) > tolerance) return false;
  }
  return true;
}

/** Small details across the world plus crisp 3D low-poly swamp puddles. Returns exclusion footprints for nature placement. */
export function buildDetails() {
  const yards = HAMLETS.map((): P[] => []);
  const group = new THREE.Group(), footprints: Footprint[] = [], r = rng(77);

  // Crisp 3D low-poly faceted swamp puddles on ALL maps.
  const pg = new Geo(140), puddles: { x: number; z: number; r: number }[] = [];
  const maxPuddles = OPEN ? 52 : 18, tries = OPEN ? 6000 : 3000;
  for (let i = 0; i < tries && puddles.length < maxPuddles; i++) {
    const p = { x: (r() - 0.5) * (W - 14), z: (r() - 0.5) * (H - 14) };
    if (biomeAt(p) !== 'swamp' || bank(p) < 3 || roadDist(p) < 4) continue;
    const rad = 0.85 + r() * 1.45;
    if (puddles.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + rad + 2.2)) continue;
    if (FORESTS.some((f) => dist(f, p) < f.r + rad + 1.5)) continue;
    if (CASTLES.some((c) => dist(c, p) < (OPEN ? 18 : 22))) continue;
    if (HAMLETS.some((h, k) => dist(h, p) < VILLAGE_R[k] + 3)) continue;
    if (HOUSES.some((h) => dist(h, p) < 7)) continue;
    if (ponds().some((q) => dist(q, p) < q.r + rad + 1.5)) continue;
    if (FIELDS.some((q) => dist(q, p) < q.r + 3)) continue;
    if (OUTCROPS.some((q) => dist(q, p) < 10)) continue;
    if (WONDERS.some((q) => dist(q, p) < 10)) continue;
    if (RUINS.some((q) => dist(q, p) < 8)) continue;
    if (GRANARIES.some((q) => dist(q, p) < 8)) continue;
    if (BRIDGES.some((q) => dist(q, p) < 9)) continue;
    const n = 7 + Math.floor(r() * 3), rot = r() * Math.PI * 2;
    const pts: [number, number][] = [];
    for (let k = 0; k < n; k++) {
      const a = rot + (k / n) * Math.PI * 2;
      const d = rad * (0.76 + r() * 0.38);
      pts.push([Math.cos(a) * d, Math.sin(a) * d]);
    }
    const ys = [height(p.x, p.z)];
    for (const q of pts) {
      ys.push(height(p.x + q[0], p.z + q[1]));
      ys.push(height(p.x + q[0] * 0.5, p.z + q[1] * 0.5));
    }
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    if (maxY - minY > 0.12) continue;
    puddle(pg, r, p.x, p.z, pts, minY, maxY);
    puddles.push({ x: p.x, z: p.z, r: rad });
    footprints.push({ x: p.x, z: p.z, r: rad + 0.65 });
  }
  if (OPEN && puddles.length) group.add(puddleMesh(puddles, height));
  else if (puddles.length) {
    const pm = new THREE.Mesh(pg.build(), solidMat());
    pm.receiveShadow = true;
    group.add(pm);
  }

  if (!OPEN) return { group, footprints, yards };

  HAMLETS.forEach((h, k) => {
    const g = new Geo(90 + k), t = themeOf(k), snow = biomeAt(h) === 'snow';
    const plots = OPEN ? villagePlots(k) : [];
    for (const p of plots) footprints.push({...p,r:3.4});
    // Place the well first. Search around the square if the original slot faces a road or a door.
    for (let what = 0; what < 5; what++) {
      const start = 85 + 90 * (what - k) + (k % 2) * 6 + (what === 4 ? 45 : 0);
      let p: P | undefined;
      for (let j = 0; j < 72; j++) {
        const a = (start + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 5) * Math.PI / 180;
        const far = (what === 4 ? 10.6 : 11.6) + ((k * 3 + what * 2) % 4) * 0.7, q = { x: h.x + Math.cos(a) * far, z: h.z + Math.sin(a) * far };
        if (plots.some(p => dist(p,q)<5.4) || roadDist(q) < 2.6 || HOUSES.some(house => dist(house, q) < 6.3)) continue;
        if (yards[k].some(other => dist(other, q) < 5.2) || !levelSite(q, 2, 0.06)) continue;
        p = q;
        break;
      }
      if (!p) continue;
      yards[k].push(p);
      const face = Math.atan2(h.x - p.x, h.z - p.z);
      g.at(p.x, height(p.x, p.z), p.z, face, () => {
        const thing = t.props[what - 1];
        if (what === 0) well(g, r, snow, MAP === 'wells' ? ['#a08a5c', '#8f7a50', '#b09a6a'] : t.roof, MAP === 'wells');
        else if (what === 4) landmark(g, r, t.mark, t, snow);
        else if (thing === 'stall') stall(g, r, CLOTH[k % 4]);
        else if (thing === 'cart') cart(g, r, biomeAt(h) === 'desert' ? '#c98a4a' : '#d9b45c');
        else if (thing !== 'kegs') prop(g, r, thing, snow);
        else { for (const [x, z] of [[0, 0], [0.9, 0.2], [0.4, 0.9]]) keg(g, x, 0, z); crate(g, -1.1, 0.42, 0.2, 0.84, 0.3); crate(g, -1, 1.18, 0.2, 0.62, 0.6); }
      });
      footprints.push({ x: p.x, z: p.z, r: 2.3 });
    }
    const m = new THREE.Mesh(g.ground(0.66, 1.6).build(), solidMat()); m.castShadow = m.receiveShadow = true; group.add(m);
  });

  // Fallen trunks and rings of mushrooms at the edges of forests, carts at the quarries.
  for (const half of [0, 1]) {
    const g = new Geo(110 + half), put = (p: P, turn: number, f: () => void, up = 0) => g.at(p.x, height(p.x, p.z) + up, p.z, turn, f);
    for (const f of FORESTS.slice((half * FORESTS.length) / 2, ((half + 1) * FORESTS.length) / 2)) for (let i = 0; i < 4; i++) {
      const a = r() * 6.283, p = { x: f.x + Math.cos(a) * (f.r - 0.6), z: f.z + Math.sin(a) * (f.r - 0.6) };
      if (bank(p) < 1.5 || roadDist(p) < 3.5) continue;
      if (!levelSite(p, i < 2 ? 1.82 : 1, i < 2 ? 0.12 : 0.07)) continue;
      if (i < 2) {
        put(p, a, () => { g.cyl(0.36, 0.44, 3.6, 8, '#6d5140', 0, 0.36, 0, [0, 0, Math.PI / 2], 0.1); g.cyl(0.3, 0.3, 0.05, 8, '#d8b283', 1.82, 0.36, 0, [0, 0, Math.PI / 2]); g.lump(0.4, '#7c9a55', -0.4, 0.66, 0, 0.2, 1, 0.35); g.cyl(0.12, 0.16, 0.9, 6, '#6d5140', -0.9, 0.85, 0.1, [0.3, 0, 0.6]); });
        footprints.push({ x: p.x, z: p.z, r: 2.3 });
      } else {
        put(p, a, () => { for (let k = 0; k < 7; k++) { const b = k * 0.898, q = 0.16 + r() * 0.12, x = Math.cos(b) * 0.95, z = Math.sin(b) * 0.95; g.cyl(q * 0.35, q * 0.45, q * 2, 6, '#efe4d0', x, q, z); g.lump(q * 1.15, i === 2 ? '#c8463a' : '#c99a5a', x, q * 2.1, z, 0.04, 1, 0.6); } });
        footprints.push({ x: p.x, z: p.z, r: 1.5 });
      }
    }
    for (const q of ROCKS.slice((half * ROCKS.length) / 2, ((half + 1) * ROCKS.length) / 2)) {
      const a = r() * 6.283, p = { x: q.x + Math.cos(a) * 10.6, z: q.z + Math.sin(a) * 10.6 };
      if (!blocked(p) && roadDist(p) > 3 && levelSite(p, 1.5, 0.06)) {
        put(p, a, () => { cart(g, r, '#a8abb8'); g.cyl(0.05, 0.05, 1.5, 5, '#8a5f3c', 1.5, 0.75, 0.4, [0, 0, 0.3]); g.box(0.9, 0.12, 0.14, '#9aa2b4', 1.3, 1.45, 0.4, [0, 0, 0.3]); });
        footprints.push({ x: p.x, z: p.z, r: 2.2 });
      }
    }
    const m = new THREE.Mesh(g.ground(0.66, 1.6).build(), solidMat()); m.castShadow = m.receiveShadow = true; group.add(m);
  }

  // Moored rowboats floating cleanly in shallow river water parallel to the bank, with mooring posts on shore.
  const bg = new Geo(130), boats: P[] = [];
  BRIDGES.slice(-8).forEach((b) => {
    for (let k = 0; k < 120; k++) {
      const a = r() * 6.283, d = 9.5 + r() * 11, p = { x: b.x + Math.cos(a) * d, z: b.z + Math.sin(a) * d };
      const q = bank(p);
      if (q <= -1.3 || q >= -0.75) continue;
      if (BRIDGES.some((br) => dist(br, p) < 9.5)) continue;
      if (boats.some((o) => dist(o, p) < 5.2)) continue;
      // Tangent along riverbank from bank() gradient.
      const eps = 0.6;
      const gx = bank({ x: p.x + eps, z: p.z }) - bank({ x: p.x - eps, z: p.z });
      const gz = bank({ x: p.x, z: p.z + eps }) - bank({ x: p.x, z: p.z - eps });
      const gl = Math.hypot(gx, gz);
      if (gl < 1e-4) continue;
      const tx = -gz / gl, tz = gx / gl;
      const bow = { x: p.x + tx * 2.4, z: p.z + tz * 2.4 }, stern = { x: p.x - tx * 2.4, z: p.z - tz * 2.4 };
      if (bank(bow) > -0.3 || bank(stern) > -0.3) continue;
      const yaw = Math.atan2(tx, tz);
      bg.at(p.x, WATER - 0.06, p.z, yaw, () => boat(bg));
      // Mooring post on the adjacent dry bank.
      const nx = gx / gl, nz = gz / gl;
      for (let s = 1.0; s <= 4.5; s += 0.3) {
        const mp = { x: p.x + nx * s, z: p.z + nz * s };
        if (bank(mp) > 1.15) {
          bg.at(mp.x, height(mp.x, mp.z), mp.z, yaw, () => { bg.cyl(0.11, 0.13, 1.15, 6, C.timberDark, 0, 0.45, 0); });
          break;
        }
      }
      boats.push(p);
      footprints.push({ x: p.x, z: p.z, r: 3.1 });
      break;
    }
  });
  if (boats.length) {
    const bm = new THREE.Mesh(bg.build(), solidMat());
    bm.castShadow = bm.receiveShadow = true;
    group.add(bm);
  }

  // Water lilies sitting on the water surface near the banks (clear of boats).
  const pad = new Geo(120); pad.cyl(0.5, 0.5, 0.05, 9, '#6fa05a', 0, 0, 0, undefined, 0.1); pad.cyl(0.32, 0.32, 0.05, 8, '#82b066', 0.72, 0, 0.35, undefined, 0.1); for (let i = 0; i < 6; i++) pad.cone(0.09, 0.32, 4, i % 2 ? '#f7dbe4' : '#ffffff', Math.cos(i * 1.047) * 0.12, 0.15, Math.sin(i * 1.047) * 0.12, [Math.sin(i * 1.047) * 0.6, 0, -Math.cos(i * 1.047) * 0.6]); pad.ball(0.07, '#f0c040', 0, 0.16, 0);
  const at: P[] = []; for (let i = 0; i < 9000 && at.length < 120; i++) { const p = { x: (r() - 0.5) * (W - 10), z: (r() - 0.5) * (H - 10) }, b = bank(p); if (b < -0.9 && b > -2.2 && !['snow', 'desert'].includes(biomeAt(p)) && BRIDGES.every((q) => dist(q, p) > 8) && boats.every((q) => dist(q, p) > 3.6)) { at.push(p); for (let k = 0; k < 3; k++) { const q = { x: p.x + (r() - 0.5) * 3, z: p.z + (r() - 0.5) * 3 }; if (bank(q) < -0.7 && boats.every((bt) => dist(bt, q) > 3.6)) at.push(q); } } }
  const lily = new THREE.InstancedMesh(pad.build(), duskify(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), at.length), o = new THREE.Object3D(); at.forEach((p, i) => { o.position.set(p.x, WATER + 0.04, p.z); o.rotation.y = r() * 6.28; o.scale.setScalar(0.7 + r() * 0.7); o.updateMatrix(); lily.setMatrixAt(i, o.matrix); }); lily.computeBoundingSphere(); group.add(lily);
  return { group, footprints, yards };
}
export let WATER = -1.25;

/** A few butterflies around the place one looks at, while one is close enough to see them. Two wings each, folding upwards. */
export class Butterflies {
  mesh: THREE.InstancedMesh; private o = new THREE.Object3D(); private wing = new THREE.Object3D(); private at = Array.from({ length: 9 }, () => ({ x: 1e5, z: 1e5, a: Math.random() * 6.28, k: Math.random() * 9 }));
  constructor() {
    const g = new THREE.BufferGeometry(), v: number[] = [], c: number[] = [], fan = (pts: [number, number][], tone: number) => { for (let i = 1; i < pts.length - 1; i++) for (const q of [pts[0], pts[i], pts[i + 1]]) { v.push(q[0], 0, q[1]); const e = q === pts[0] ? 1 : tone; c.push(e, e, e); } };
    fan([[0, 0.02], [0.05, 0.16], [0.2, 0.22], [0.25, 0.12], [0.16, 0]], 0.72); fan([[0, 0], [0.15, -0.01], [0.18, -0.1], [0.1, -0.17], [0.02, -0.1]], 0.8); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true }), this.at.length * 2); this.mesh.frustumCulled = false; this.wing.rotation.order = 'YXZ'; this.at.forEach((_, i) => { for (const k of [0, 1]) this.mesh.setColorAt(i * 2 + k, new THREE.Color(['#e8c04a', '#efe9dc', '#d98a4a', '#8fb0dc'][i % 4])); });
  }
  update(dt: number, t: number, c: { x: number; z: number; d: number }) {
    this.mesh.visible = c.d < 60; if (!this.mesh.visible) return; const R = 10 + c.d * 0.45;
    this.at.forEach((b, i) => {
      if (Math.hypot(b.x - c.x, b.z - c.z) > R * 1.3) { const a = Math.random() * 6.28, q = R * (0.3 + Math.random() * 0.8); b.x = c.x + Math.cos(a) * q; b.z = c.z + Math.sin(a) * q; }
      b.a += Math.sin(t * 1.3 + b.k * 7) * dt * 2.4; b.x += Math.sin(b.a) * dt * 1.5; b.z += Math.cos(b.a) * dt * 1.5; const cold = ['snow', 'desert'].includes(biomeAt(b)), flap = 0.25 + Math.abs(Math.sin(t * 10 + b.k)) * 1.1;
      this.o.position.set(b.x, Math.max(WATER, height(b.x, b.z)) + 1.1 + Math.sin(t * 2.2 + b.k) * 0.4 + flap * 0.06, b.z); this.o.rotation.set(-0.35, b.a, 0, 'YXZ'); this.o.scale.setScalar(cold ? 0.001 : 0.85); this.o.updateMatrix();
      for (const k of [0, 1]) { this.wing.rotation.set(0, 0, k ? Math.PI - flap : flap); this.wing.updateMatrix(); this.mesh.setMatrixAt(i * 2 + k, this.wing.matrix.premultiply(this.o.matrix)); }
    }); this.mesh.instanceMatrix.needsUpdate = true;
  }
}
