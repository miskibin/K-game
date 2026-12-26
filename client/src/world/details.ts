import * as THREE from 'three';
import { H, W, BRIDGES, FORESTS, HAMLETS, OPEN, ROCKS, bank, biomeAt, dist, roadDist } from '../../../shared/map.ts';
import { blocked } from '../../../shared/path.ts';
import type { P } from '../../../shared/types.ts';
import { C, Geo, duskify, rng, solidMat } from './geo.ts';
import { keg } from './buildings.ts';
import { gable } from './parts.ts';
import { HIVES } from './nature.ts';
import { height } from './terrain.ts';

const CLOTH = ['#c8574a', '#d9a441', '#5b86b5', '#6f9a58'];
function stall(g: Geo, r: () => number, tone: string) {
  for (const x of [-1.3, 1.3]) for (const z of [-0.8, 0.8]) g.box(0.13, z > 0 ? 2.1 : 2.6, 0.13, C.timberDark, x, z > 0 ? 1.05 : 1.3, z); g.box(2.8, 0.14, 1.3, C.timber, 0, 0.95, 0.15); g.box(2.8, 0.7, 0.1, C.timberDark, 0, 0.55, 0.78);
  for (let i = 0; i < 6; i++) g.box(0.5, 0.08, 2.1, i % 2 ? '#efe6d2' : tone, -1.25 + i * 0.5, 2.42, 0, [0.27, 0, 0]); for (let i = 0; i < 6; i++) g.box(0.5, 0.26, 0.05, i % 2 ? '#efe6d2' : tone, -1.25 + i * 0.5, 2.03, 1.02);
  for (let i = 0; i < 14; i++) g.ball(0.13, ['#d0402f', '#e0a035', '#86a94a'][Math.floor(i / 5)], -1.1 + (i % 5) * 0.2 + Math.floor(i / 5) * 0.72, 1.1, 0.05 + (i % 3) * 0.2); keg(g, 1.9, 0, 0.3); void r;
}
function well(g: Geo, r: () => number) {
  g.cyl(1, 1.12, 0.95, 12, C.stoneDark, 0, 0.45, 0); for (let y = 0; y < 2; y++) for (let i = 0; i < 10; i++) g.at(0, 0, 0, (i + (y % 2) / 2) * 0.628, () => g.box(0.6, 0.34, 0.2, [C.stone, C.stoneLight, '#8b8e9b'][Math.floor(r() * 3)], 0, 0.22 + y * 0.38, 1.05, undefined, 0.09)); g.cyl(1.16, 1.16, 0.15, 12, C.stoneLight, 0, 0.98, 0); g.cyl(0.8, 0.8, 0.05, 12, '#2b4d66', 0, 1.05, 0);
  for (const x of [-1, 1]) g.box(0.17, 2.2, 0.17, C.timberDark, x, 2, 0); g.cyl(0.1, 0.1, 2.1, 7, C.timber, 0, 2.4, 0, [0, 0, Math.PI / 2]); g.cyl(0.2, 0.15, 0.3, 8, C.timber, 0.15, 1.7, 0); g.box(0.04, 0.6, 0.04, '#c0a67c', 0.15, 2.1, 0); gable(g, r, 1.35, 0.8, 2.95, 0.7, ['#8f5a48', '#9c6552'], false);
}
function cart(g: Geo, r: () => number, load: string) {
  g.box(1.7, 0.13, 2.8, C.timber, 0, 0.95, 0); for (const x of [-0.85, 0.85]) { g.box(0.1, 0.55, 2.8, C.timber, x, 1.28, 0); for (const z of [-0.8, 0.8]) { g.cyl(0.6, 0.6, 0.13, 10, C.timberDark, x * 1.2, 0.6, z, [0, 0, Math.PI / 2]); g.cyl(0.4, 0.4, 0.15, 10, C.timber, x * 1.2, 0.6, z, [0, 0, Math.PI / 2]); } g.box(0.1, 0.1, 1.9, C.timber, x * 0.6, 0.85, 2.2, [0.18, 0, 0]); } for (let i = 0; i < 6; i++) g.lump(0.42, load, (i % 2 - 0.5) * 0.8, 1.35 + r() * 0.15, -1 + Math.floor(i / 2) * 0.85, 0.15, 1, 0.8);
}
function boat(g: Geo) {
  // Planks are thin, so they are drawn from inside and outside.
  const skin = (a: number[], b: number[], c: number[], d: number[], col: string, k: number) => { g.quad(a, b, c, d, col, k); g.quad(d, c, b, a, col, k * 0.86); };
  for (const k of [-1, 1]) { skin([0, 0.1, -2.1], [k * 0.75, 0.05, -0.8], [k * 0.95, 0.62, -0.9], [0, 0.75, -2.5], '#8a6343', 1); skin([k * 0.75, 0.05, -0.8], [k * 0.75, 0.05, 1], [k * 0.95, 0.62, 1.1], [k * 0.95, 0.62, -0.9], '#7a553c', 1); skin([k * 0.75, 0.05, 1], [0, 0.1, 2.1], [0, 0.75, 2.5], [k * 0.95, 0.62, 1.1], '#96704c', 1); g.box(0.08, 0.08, 2.1, C.timberDark, k * 0.96, 0.64, 0.1); }
  for (const e of [-1, 1]) { const z = e > 0 ? 1.1 : -0.9; g.tri([-0.75, 0.12, z], [0.75, 0.12, z], [0, 0.14, e * 2.15], '#6a4c3a'); g.tri([0.75, 0.12, z], [-0.75, 0.12, z], [0, 0.14, e * 2.15], '#6a4c3a'); }
  skin([-0.75, 0.12, -0.9], [0.75, 0.12, -0.9], [0.75, 0.12, 1.1], [-0.75, 0.12, 1.1], '#6a4c3a', 1); for (const z of [-0.5, 0.8]) g.box(1.7, 0.09, 0.35, '#b08a5c', 0, 0.5, z); g.cyl(0.04, 0.04, 2.6, 5, '#c9a878', 0.55, 0.72, 0.1, [Math.PI / 2, 0, 0.12]);
}
/** Small things that make the open realm feel lived in. They stand where nobody may build and nobody bumps into them. */
export function buildDetails(): THREE.Group {
  const group = new THREE.Group(); if (!OPEN) return group; const r = rng(77);
  HAMLETS.forEach((h, k) => {
    const g = new Geo(90 + k); [85, 175, 265, 355].forEach((deg, i) => { const a = (deg * Math.PI) / 180 + (k % 2) * 0.1, p = { x: h.x + Math.cos(a) * 11.6, z: h.z + Math.sin(a) * 11.6 }; if (roadDist(p) < 2.6 || bank(p) < 2) return; const face = Math.atan2(h.x - p.x, h.z - p.z), what = (i + k) % 4; g.at(p.x, height(p.x, p.z), p.z, face, () => { if (what === 0) well(g, r); else if (what === 1) stall(g, r, CLOTH[k % 4]); else if (what === 2) cart(g, r, biomeAt(h) === 'desert' ? '#c98a4a' : '#d9b45c'); else { for (const [x, z] of [[0, 0], [0.9, 0.2], [0.4, 0.9]]) keg(g, x, 0, z); g.box(0.9, 0.8, 0.9, '#a07a50', -1.1, 0.4, 0.2, [0, 0.3, 0]); g.box(0.7, 0.6, 0.7, '#8f6b47', -1, 1.1, 0.2, [0, 0.6, 0]); } }); });
    const m = new THREE.Mesh(g.ground(0.66, 1.6).build(), solidMat()); m.castShadow = m.receiveShadow = true; group.add(m);
  });
  // Fallen trunks and rings of mushrooms at the edges of forests, boats afloat beside the bridges, carts at the quarries.
  for (const half of [0, 1]) {
    const g = new Geo(110 + half), put = (p: P, turn: number, f: () => void, up = 0) => g.at(p.x, height(p.x, p.z) + up, p.z, turn, f);
    for (const f of FORESTS.slice((half * FORESTS.length) / 2, ((half + 1) * FORESTS.length) / 2)) for (let i = 0; i < 4; i++) {
      const a = r() * 6.283, p = { x: f.x + Math.cos(a) * (f.r - 0.6), z: f.z + Math.sin(a) * (f.r - 0.6) }; if (bank(p) < 1.5) continue;
      if (i < 2) put(p, a, () => { g.cyl(0.36, 0.44, 3.6, 8, '#6d5140', 0, 0.36, 0, [0, 0, Math.PI / 2], 0.1); g.cyl(0.3, 0.3, 0.05, 8, '#d8b283', 1.82, 0.36, 0, [0, 0, Math.PI / 2]); g.lump(0.4, '#7c9a55', -0.4, 0.66, 0, 0.2, 1, 0.35); g.cyl(0.12, 0.16, 0.9, 6, '#6d5140', -0.9, 0.85, 0.1, [0.3, 0, 0.6]); });
      else put(p, a, () => { for (let k = 0; k < 7; k++) { const b = k * 0.898, q = 0.16 + r() * 0.12, x = Math.cos(b) * 0.95, z = Math.sin(b) * 0.95; g.cyl(q * 0.35, q * 0.45, q * 2, 6, '#efe4d0', x, q, z); g.lump(q * 1.15, i === 2 ? '#c8463a' : '#c99a5a', x, q * 2.1, z, 0.04, 1, 0.6); } });
    }
    BRIDGES.slice(-8).forEach((b, i) => { if (i % 2 !== half) return; for (let k = 0; k < 90; k++) { const a = r() * 6.283, d = 9 + r() * 9, p = { x: b.x + Math.cos(a) * d, z: b.z + Math.sin(a) * d }, q = bank(p); if (q > -1.7 || q < -2.3) continue; const sx = bank({ x: p.x + 1, z: p.z }) - bank({ x: p.x - 1, z: p.z }), sz = bank({ x: p.x, z: p.z + 1 }) - bank({ x: p.x, z: p.z - 1 }); g.at(p.x, WATER - 0.12, p.z, Math.atan2(sz, -sx) + (r() - 0.5) * 0.2, () => boat(g)); break; } });
    for (const q of ROCKS.slice((half * ROCKS.length) / 2, ((half + 1) * ROCKS.length) / 2)) { const a = r() * 6.283, p = { x: q.x + Math.cos(a) * 7.6, z: q.z + Math.sin(a) * 7.6 }; if (!blocked(p)) put(p, a, () => { cart(g, r, '#a8abb8'); g.cyl(0.05, 0.05, 1.5, 5, '#8a5f3c', 1.5, 0.75, 0.4, [0, 0, 0.3]); g.box(0.9, 0.12, 0.14, '#9aa2b4', 1.3, 1.45, 0.4, [0, 0, 0.3]); }); }
    const m = new THREE.Mesh(g.ground(0.66, 1.6).build(), solidMat()); m.castShadow = m.receiveShadow = true; group.add(m);
  }
  // Water lilies near the banks.
  const pad = new Geo(120); pad.cyl(0.5, 0.5, 0.05, 9, '#6fa05a', 0, 0, 0, undefined, 0.1); pad.cyl(0.32, 0.32, 0.05, 8, '#82b066', 0.72, 0, 0.35, undefined, 0.1); for (let i = 0; i < 6; i++) pad.cone(0.09, 0.32, 4, i % 2 ? '#f7dbe4' : '#ffffff', Math.cos(i * 1.047) * 0.12, 0.15, Math.sin(i * 1.047) * 0.12, [Math.sin(i * 1.047) * 0.6, 0, -Math.cos(i * 1.047) * 0.6]); pad.ball(0.07, '#f0c040', 0, 0.16, 0);
  const at: P[] = []; for (let i = 0; i < 9000 && at.length < 120; i++) { const p = { x: (r() - 0.5) * (W - 10), z: (r() - 0.5) * (H - 10) }, b = bank(p); if (b < -0.9 && b > -2.2 && !['snow', 'desert'].includes(biomeAt(p)) && BRIDGES.every((q) => dist(q, p) > 8)) { at.push(p); for (let k = 0; k < 3; k++) { const q = { x: p.x + (r() - 0.5) * 3, z: p.z + (r() - 0.5) * 3 }; if (bank(q) < -0.7) at.push(q); } } }
  const lily = new THREE.InstancedMesh(pad.build(), duskify(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), at.length), o = new THREE.Object3D(); at.forEach((p, i) => { o.position.set(p.x, WATER + 0.05, p.z); o.rotation.y = r() * 6.28; o.scale.setScalar(0.7 + r() * 0.7); o.updateMatrix(); lily.setMatrixAt(i, o.matrix); }); lily.computeBoundingSphere(); group.add(lily); return group;
}
export let WATER = -1.05;

const bee = () => { const g = new Geo(131); g.ball(0.05, '#f0b428', 0, 0, 0.03, 0).ball(0.045, '#33261e', 0, 0, -0.03, 0); for (const k of [-1, 1]) g.quad([0, 0.03, 0], [k * 0.09, 0.09, 0.02], [k * 0.1, 0.09, -0.05], [0, 0.03, -0.03], '#f4f4f0'); return g.build(); };
/** A few butterflies around the place one looks at, while one is close enough to see them. Two wings each, folding upwards. */
export class Butterflies {
  mesh: THREE.InstancedMesh; private bees = new THREE.InstancedMesh(bee(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), 14); private o = new THREE.Object3D(); private wing = new THREE.Object3D(); private at = Array.from({ length: 9 }, () => ({ x: 1e5, z: 1e5, a: Math.random() * 6.28, k: Math.random() * 9 }));
  constructor() {
    const g = new THREE.BufferGeometry(), v: number[] = [], c: number[] = [], fan = (pts: [number, number][], tone: number) => { for (let i = 1; i < pts.length - 1; i++) for (const q of [pts[0], pts[i], pts[i + 1]]) { v.push(q[0], 0, q[1]); const e = q === pts[0] ? 1 : tone; c.push(e, e, e); } };
    fan([[0, 0.02], [0.05, 0.16], [0.2, 0.22], [0.25, 0.12], [0.16, 0]], 0.72); fan([[0, 0], [0.15, -0.01], [0.18, -0.1], [0.1, -0.17], [0.02, -0.1]], 0.8); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true }), this.at.length * 2); this.mesh.frustumCulled = this.bees.frustumCulled = false; this.mesh.add(this.bees); this.wing.rotation.order = 'YXZ'; this.at.forEach((_, i) => { for (const k of [0, 1]) this.mesh.setColorAt(i * 2 + k, new THREE.Color(['#e8c04a', '#efe9dc', '#d98a4a', '#8fb0dc'][i % 4])); });
  }
  update(dt: number, t: number, c: { x: number; z: number; d: number }) {
    this.mesh.visible = c.d < 60; if (!this.mesh.visible) return; const R = 10 + c.d * 0.45;
    this.at.forEach((b, i) => {
      if (Math.hypot(b.x - c.x, b.z - c.z) > R * 1.3) { const a = Math.random() * 6.28, q = R * (0.3 + Math.random() * 0.8); b.x = c.x + Math.cos(a) * q; b.z = c.z + Math.sin(a) * q; }
      b.a += Math.sin(t * 1.3 + b.k * 7) * dt * 2.4; b.x += Math.sin(b.a) * dt * 1.5; b.z += Math.cos(b.a) * dt * 1.5; const cold = ['snow', 'desert'].includes(biomeAt(b)), flap = 0.25 + Math.abs(Math.sin(t * 10 + b.k)) * 1.1;
      this.o.position.set(b.x, Math.max(WATER, height(b.x, b.z)) + 1.1 + Math.sin(t * 2.2 + b.k) * 0.4 + flap * 0.06, b.z); this.o.rotation.set(-0.35, b.a, 0, 'YXZ'); this.o.scale.setScalar(cold ? 0.001 : 0.85); this.o.updateMatrix();
      for (const k of [0, 1]) { this.wing.rotation.set(0, 0, k ? Math.PI - flap : flap); this.wing.updateMatrix(); this.mesh.setMatrixAt(i * 2 + k, this.wing.matrix.premultiply(this.o.matrix)); }
    }); this.mesh.instanceMatrix.needsUpdate = true;
    // Bees go to and fro between their hive and the flowers around it.
    let hive: (typeof HIVES)[number] | null = null, bd = 30; for (const h of HIVES) { const d = Math.hypot(h.x - c.x, h.z - c.z); if (d < bd && h.live()) { bd = d; hive = h; } } this.bees.visible = !!hive; if (!hive) return;
    for (let i = 0; i < 14; i++) { const u = t * (0.35 + (i % 5) * 0.05) + i * 1.7, out = 0.35 + (0.5 - 0.5 * Math.cos(u)) * (1.2 + (i % 4) * 0.8), a = i * 2.4 + Math.sin(u * 0.7) * 0.7, w = t * 9 + i; this.o.position.set(hive.x + Math.cos(a) * out + Math.sin(w) * 0.07, hive.y + 0.75 + Math.sin(w * 0.8) * 0.1 + Math.sin(u) * 0.25, hive.z + Math.sin(a) * out + Math.cos(w * 1.1) * 0.07); this.o.rotation.set(0, Math.sin(u) > 0 ? Math.PI / 2 - a : -Math.PI / 2 - a, 0); this.o.scale.setScalar(1.25); this.o.updateMatrix(); this.bees.setMatrixAt(i, this.o.matrix); } this.bees.instanceMatrix.needsUpdate = true;
  }
}
