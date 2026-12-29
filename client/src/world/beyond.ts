import * as THREE from 'three';
import { boundScenery } from './bounds.ts';
import { GROUND, Geo, duskify, rng, solidMat } from './geo.ts';
import { noise2 as noise, shore, steepness } from './coast.ts';
import { OPEN } from '../../../shared/map.ts';
import { CFG } from '../../../shared/config.ts';
import { sailing, shipAt } from '../../../shared/ship.ts';
import { treeModels } from './nature.ts';

const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
interface Isle { x: number; z: number; r: number; h: number; snow: boolean; trees: number[] }
/** Islands on the horizon, and how each is shaped: radius, height of the peak, what grows there. */
const isles = (): Isle[] => { const x = GROUND.x, n = GROUND.n, s = GROUND.s; return [
  { x: -x - 105, z: -n * 0.55, r: 62, h: 34, snow: false, trees: [3, 4, 5] }, { x: -x * 0.42, z: -n - 120, r: 74, h: 62, snow: true, trees: [0, 1, 2] }, { x: x * 0.5, z: -n - 150, r: 95, h: 88, snow: true, trees: [1, 2, 12] },
  { x: x + 120, z: -n * 0.2, r: 58, h: 30, snow: false, trees: [6, 7, 9] }, { x: x + 95, z: s * 0.85, r: 46, h: 12, snow: false, trees: [14] }, { x: -x - 90, z: s * 0.8, r: 40, h: 16, snow: false, trees: [3, 5] },
]; };
function island(q: Isle, seed: number) {
  const rings = 34, seg = 64, pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(), sand = new THREE.Color('#d9c493'), grass = [new THREE.Color('#7a9650'), new THREE.Color('#648546')], rock = [new THREE.Color('#8f878c'), new THREE.Color('#776f78')], snow = new THREE.Color('#f1f6fb'), stone = new THREE.Color();
  const cos = Math.cos(seed), sin = Math.sin(seed), height = Math.min(q.h*.54, 29);
  const y = (x: number, z: number) => {
    if (OPEN) {
      // Wide wooded shelves with coves and a few exposed cliffs. No peak
      // at the origin: the two high points sit along an off-centre ridge.
      const u = (x * cos - z * sin) / q.r;
      const v = (z * cos + x * sin) / q.r;
      const ground = noise(u * 3 + seed, v * 3);
      const coast = .78 - Math.hypot(u, 1.26*v) + .36*(ground-.5) + .12*(noise(x*.11,z*.11)-.5);
      const cape = Math.max(0, 1 - 2.3*(u+.3)**2 - 4*(v-.07)**2);
      const bluff = Math.max(0, 1 - 3*(u-.42)**2 - 6*(v+.16)**2);
      return -3.4 + smooth(-.085,.06,coast)*4.5 + smooth(.02,.23,coast) *
        (height * (.15 + .54*cape + .31*bluff + .30*(ground-.5)) + noise(x*.13,z*.13)*1.6);
    }
    const a = Math.atan2(z, x), edge = .78 + noise(Math.cos(a) * 1.6 + seed, Math.sin(a) * 1.6 + 5) * .36;
    const up = Math.max(0, 1 - Math.hypot(x, z) / (q.r * edge));
    const ridge = 1 - Math.abs(noise(x * .028 + seed * 3, z * .028) * 2 - 1);
    const base = -3.2 + smooth(0, .16, up) * 4.4 + noise(x * .09, z * .09 + seed) * 3 * smooth(.1, .4, up);
    return base + up ** 1.7 * q.h * (.55 + ridge * .75);
  };
  for (let i = 0; i <= rings; i++) for (let k = 0; k < seg; k++) { const a = (k / seg) * 6.2832, d = (i / rings) * q.r * 1.12, x = Math.cos(a) * d, z = Math.sin(a) * d; pos.push(x, y(x, z), z); }
  for (let i = 0; i < rings; i++) for (let k = 0; k < seg; k++) { const a = i * seg + k, b = i * seg + ((k + 1) % seg); idx.push(a, b, a + seg, b, b + seg, a + seg); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const nn = g.attributes.normal;
  for (let i = 0; i < pos.length / 3; i++) { const h = pos[i * 3 + 1], steep = 1 - nn.getY(i), t = noise(pos[i * 3] * 0.08, pos[i * 3 + 2] * 0.08); c.copy(grass[0]).lerp(grass[1], t); if (OPEN) c.multiplyScalar(.48 + .39*t); c.lerp(stone.lerpColors(rock[0], rock[1], t), Math.max(smooth(0.22, 0.42, steep), smooth(q.h * 0.45, q.h * 0.75, h) * 0.8)); if (q.snow && !OPEN) c.lerp(snow, smooth(q.h * 0.62, q.h * 0.8, h + t * 9) * (1 - smooth(0.5, 0.75, steep) * 0.6)); c.lerp(sand, 1 - smooth(0.6, 2.6, h + t)); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return { g, y };
}
/** Silhouettes for the forest beyond the playable area. */
export function islandTrees() {
  const canopy = new Geo(811).band(.125, 1.4, 4, '#a39283', 0, .28, 0)
      .lump(1, '#ffffff', 0, 1.32, 0, .14, 0, 1.02, .08, true).build();
  const pines = new Geo(812).band(.12, 1.2, 4, '#987e66', 0, .24, 0)
      .cone(.92, 1.85, 6, '#a6c4bd', 0, 1.34, 0).cone(.73, 1.9, 6, '#c6e2d9', 0, 2, 0)
      .cone(.5, 1.62, 6, '#ebf5f2', 0, 2.64, 0).build();
  return [canopy, pines] as const;
}

/** Beyond the playable coast only the canopy reads. Use two low-detail
 * batches per island instead of the full trees from the playing field. */
function copse(q: Isle, y: (x: number, z: number) => number, seed: number, crown: THREE.BufferGeometry, mat: THREE.Material, pine: boolean) {
  const rand = rng(seed + (pine ? 755 : 711)), o = new THREE.Object3D(), tint = new THREE.Color();
  const trees = new THREE.InstancedMesh(crown, mat, Math.floor(q.r * q.r * (pine ? .043 : .089)));
  const green = new THREE.Color('#193e39'), gold = new THREE.Color('#859945');
  let n = 0;
  for (let i = 0; i < trees.count * 5 && n < trees.count; i++) {
    const x = (rand() * 2 - 1) * q.r, z = (rand() * 2 - 1) * q.r;
    const h = y(x,z);
    if (h < 1.1 || Math.abs(y(x+1.6,z)-h) > 1.6) continue;
    const grove = noise(x*.038 + seed,z*.038);
    if (pine ? grove > .47 : (grove < .31 && rand() > .17)) continue;
    const size = 1.04 + 1.8 * rand();
    o.position.set(q.x+x, h - size*.12, q.z+z);
    o.scale.set(size, size*(.80+rand()*.48), size);
    o.rotation.y = rand()*6.28;
    o.updateMatrix();
    trees.setMatrixAt(n,o.matrix);
    trees.setColorAt(n++,tint.lerpColors(green,gold,(noise(x*.075,z*.075)*.7+rand()*.26)*(pine ? .56 : 1)));
  }
  trees.count = n;
  boundScenery(trees);
  return trees;
}
/** A small merchant ship with full sails; the bow points along +z. */
function shipGeo() {
  const g = new Geo(301), ribs = [[-5.2, 1.1, 1.2], [-3.4, 1.55, 0.5], [0, 1.75, 0.2], [3, 1.35, 0.5], [5.4, 0.12, 1.7]]; for (let i = 1; i < ribs.length; i++) for (const k of [-1, 1]) { const [z0, w0, y0] = ribs[i - 1], [z1, w1, y1] = ribs[i], a = [k * w0 * 0.45, y0 - 1.1, z0], b = [k * w1 * 0.45, y1 - 1.1, z1], c = [k * w1, y1 + 1, z1], d = [k * w0, y0 + 1, z0]; if (k > 0) g.quad(a, d, c, b, i % 2 ? '#8a5a38' : '#7d5032', 1); else g.quad(a, b, c, d, i % 2 ? '#7d5032' : '#8a5a38', 1); g.quad([0, y0 + 0.75, z0], [k * w0, y0 + 0.75, z0], [k * w1, y1 + 0.75, z1], [0, y1 + 0.75, z1], '#c9a070', k > 0 ? 1 : 0.95); }
  g.box(2.2, 2.6, 0.2, '#6f4a30', 0, 1.4, -5.2); g.box(2.4, 1.1, 1.9, '#8a5a38', 0, 2.3, -4.2); g.cyl(0.13, 0.17, 9.6, 7, '#6a4c3e', 0, 5.4, 0.4); g.cyl(0.1, 0.13, 6.6, 7, '#6a4c3e', 0, 4.8, -3.1); g.cyl(0.07, 0.1, 3.6, 6, '#6a4c3e', 0, 3.2, 6.3, [1.1, 0, 0]);
  const sail = (y: number, h: number, w: number, z: number) => { g.cyl(0.07, 0.07, w * 2.1, 6, '#6a4c3e', 0, y + h, z, [0, 0, Math.PI / 2]); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const p = (u: number, v: number) => [(u * 2 - 1) * w * (1 + v * 0.08), y + h * (1 - v), z + Math.sin(u * Math.PI) * Math.sin(v * 2.6) * 1.1], a = p(i / 6, j / 4), b = p((i + 1) / 6, j / 4), c = p((i + 1) / 6, (j + 1) / 4), d = p(i / 6, (j + 1) / 4), t = i % 2 ? '#f3ead6' : '#d2584e'; g.quad(d, c, b, a, t, 1); g.quad(a, b, c, d, t, 0.86); } }; sail(4.2, 4.2, 2.5, 0.6); sail(4, 3, 1.7, -2.9); g.tri([0, 10.4, 0.4], [0, 9.7, 0.4], [0, 10.05, -1.3], '#e2b64e'); g.tri([0, 9.7, 0.4], [0, 10.4, 0.4], [0, 10.05, -1.3], '#e2b64e'); return g;
}
/** The sea around the land: islands on the horizon, rocks in the surf, ships under way and gulls. Nobody can go there. */
export class Sea {
  group = new THREE.Group(); private ships: { m: THREE.Object3D; a: number; r: number; v: number }[] = []; private gulls: THREE.InstancedMesh; private o = new THREE.Object3D(); private flock = Array.from({ length: 26 }, (_, i) => ({ c: Math.floor(i / 5), a: Math.random() * 6.28, r: 5 + Math.random() * 9, h: 9 + Math.random() * 7, v: 0.35 + Math.random() * 0.2, k: Math.random() * 9 }));
  private nests: { x: number; z: number }[] = [];
  constructor() {
    const r = rng(808), mat = duskify(new THREE.MeshLambertMaterial({ vertexColors: true })), leaf = duskify(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), o = this.o;
    const trees = OPEN ? islandTrees() : null;
    const skerries: THREE.Matrix4[] = [];
    isles().forEach((q, i) => {
      const { g, y } = island(q, i * 7.3 + 2), m = new THREE.Mesh(g, mat); m.position.set(q.x, 0, q.z); m.updateMatrix(); m.matrixAutoUpdate = false; this.group.add(m);
      if (trees) {
        const [canopy, pines] = trees;
        this.group.add(copse(q, y, i, canopy, mat, false), copse(q, y, i, pines, mat, true));
        // Reuse the surf rock batches. Group the rocks along exposed shores.
        const roll = rng(531 + i);
        for (let k = 0; k < 380; k++) {
          const x = (roll()*2-1)*q.r, z = (roll()*2-1)*q.r, h = y(x,z);
          if (h < -2.6 || noise(x*.047,z*.047) < (h > 2.4 ? .71 : .48)) continue;
          o.position.set(q.x+x, h-.62, q.z+z);
          o.rotation.set(0, roll()*6, 0);
          o.scale.set(1+roll()*2, .8+roll()*1.7, 1+roll()*1.4);
          o.updateMatrix();
          skerries.push(o.matrix.clone());
        }
        return;
      }
      const byKind = new Map<number, THREE.Matrix4[]>();
      for (let k = 0, n = 0; k < 900 && n < q.r * 1.1; k++) { const a = r() * 6.283, d = Math.sqrt(r()) * q.r * 0.8, x = Math.cos(a) * d, z = Math.sin(a) * d, h = y(x, z); if (h < 2.4 || h > q.h * 0.62 || noise(x * 0.06 + i, z * 0.06) < 0.42 || Math.abs(y(x + 1.5, z) - h) > 1.6) continue; n++; const s = 0.9 + r() * 0.5; o.position.set(q.x + x, h - 0.3, q.z + z); o.rotation.set(0, r() * 6, 0); o.scale.setScalar(s); o.updateMatrix(); const t = q.trees[Math.floor(r() * q.trees.length)]; if (!byKind.has(t)) byKind.set(t, []); byKind.get(t)!.push(o.matrix.clone()); }
      for (const [k, list] of byKind) { const t = new THREE.InstancedMesh(treeModels(false)[k], leaf, list.length); list.forEach((q, i) => t.setMatrixAt(i, q)); boundScenery(t); this.group.add(t); }
    });
    // Rocks worn by the surf, mostly below cliffs.
    const stone = new Geo(302).lump(1.3, '#8d8790', 0, 0.2, 0, 0.24, 1, 1.15).lump(0.8, '#a19aa0', 1.2, -0.1, 0.5, 0.24, 1, 0.8).lump(0.6, '#7d7680', -0.9, -0.2, 0.9, 0.24, 0, 0.8).build(), at: THREE.Matrix4[] = [];
    for (let i = 0; i < 4000 && at.length < 90; i++) { const x = (r() - 0.5) * 2 * GROUND.x, z = r() * (GROUND.n + GROUND.s) - GROUND.n, d = shore(x, z); if (d > -1 || d < -9 || r() > 0.2 + steepness(x, z)) continue; o.position.set(x, -1.5, z); o.rotation.set(0, r() * 6, 0); o.scale.set(0.6 + r() * 1.2, 0.6 + r() * 1.7, 0.6 + r() * 1.2); o.updateMatrix(); at.push(o.matrix.clone()); }
    at.push(...skerries);
    const coasts = new Map<string, THREE.Matrix4[]>();
    for (const m of at) {
      const key = `${Math.floor(m.elements[12] / 180)},${Math.floor(m.elements[14] / 180)}`;
      if (!coasts.has(key)) coasts.set(key, []);
      coasts.get(key)!.push(m);
    }
    for (const list of coasts.values()) {
      const rocks = new THREE.InstancedMesh(stone, mat, list.length);
      list.forEach((q, i) => rocks.setMatrixAt(i, q));
      rocks.castShadow = rocks.receiveShadow = true; boundScenery(rocks); this.group.add(rocks);
    }
    const hull = shipGeo().build(), wood = solidMat(); wood.side = THREE.DoubleSide; for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(hull, wood); m.scale.setScalar(1.15); m.rotation.order = 'YXZ'; this.group.add(m); this.ships.push({ m, a: i * 2.1 + 0.7, r: 34 + i * 16, v: 0.0045 - i * 0.0007 }); }
    const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.18, 0.42, 0.13, 0.05, 0.38, 0.13, -0.14, 0, 0, 0.18, 0.38, 0.13, -0.14, 0, 0, -0.14, 0.42, 0.13, 0.05, 0.95, 0.02, -0.16, 0.38, 0.13, -0.14, 0, 0, 0.18, -0.38, 0.13, -0.14, -0.42, 0.13, 0.05, 0, 0, 0.18, 0, 0, -0.14, -0.38, 0.13, -0.14, -0.42, 0.13, 0.05, -0.38, 0.13, -0.14, -0.95, 0.02, -0.16, 0, 0.04, 0.4, 0.06, 0, 0, -0.06, 0, 0, 0, 0.02, -0.4, -0.05, 0, 0, 0.05, 0, 0], 3));
    this.gulls = new THREE.InstancedMesh(wing, new THREE.MeshBasicMaterial({ color: '#f4f1ea', side: THREE.DoubleSide }), this.flock.length); this.gulls.frustumCulled = false; this.group.add(this.gulls);
    for (let i = 0; i < 9000 && this.nests.length < 6; i++) { const x = (r() - 0.5) * 2 * GROUND.x, z = r() * (GROUND.n + GROUND.s) - GROUND.n, d = shore(x, z); if (d < 3 && d > -4 && this.nests.every((q) => Math.hypot(q.x - x, q.z - z) > 150)) this.nests.push({ x, z }); }
  }
  /** The time of a stronghold match: the first ship then sails where the rules say. */
  clock: number | null = null; private sailed = 0;
  update(dt: number, t: number, view: { x: number; z: number; d: number }) {
    for (const s of this.ships) {
      if (this.clock !== null && s === this.ships[0]) {
        // Snapshots come ten times a second; the ship glides between them.
        this.sailed = Math.abs(this.clock - this.sailed) > 3 ? this.clock : this.sailed + (this.clock - this.sailed) * Math.min(1, dt * 4);
        const p = shipAt(this.sailed), q = shipAt((sailing(this.sailed + 1) && this.sailed >= CFG.siege.ship.start ? this.sailed : CFG.siege.ship.start) + 1); s.m.scale.setScalar(1.7);
        s.m.position.set(p.x, -1.1 + Math.sin(t * 0.9) * 0.14, p.z); s.m.rotation.set(Math.sin(t * 0.8) * 0.03, Math.atan2(q.x - p.x, q.z - p.z), Math.sin(t * 0.6) * 0.05); continue;
      }
      s.a += s.v * dt; const X = GROUND.x + s.r, Z = (GROUND.n + GROUND.s) / 2 + s.r, z0 = (GROUND.s - GROUND.n) / 2, p = (a: number) => { const c = Math.cos(a), q = Math.sin(a), k = 1 / (Math.abs(c) ** 6 + Math.abs(q) ** 6) ** (1 / 6); return [c * k * X, q * k * Z + z0]; }, [x, z] = p(s.a), [x1, z1] = p(s.a + 0.01); s.m.position.set(x, -1.1 + Math.sin(t * 0.9 + s.r) * 0.14, z); s.m.rotation.set(Math.sin(t * 0.8 + s.r) * 0.03, Math.atan2(x1 - x, z1 - z), Math.sin(t * 0.6 + s.r) * 0.05); }
    this.gulls.visible = view.d < 260; if (!this.gulls.visible) return;
    this.flock.forEach((b, i) => { const n = this.nests[b.c % Math.max(1, this.nests.length)] ?? { x: 0, z: 9999 }, a = b.a + t * b.v; this.o.position.set(n.x + Math.cos(a) * b.r, b.h + Math.sin(t * 0.5 + b.k) * 1.6, n.z + Math.sin(a) * b.r); this.o.rotation.set(0, -a, 0.35, 'YXZ'); const flap = Math.sin(t * 7 + b.k) * Math.max(0, Math.sin(t * 0.6 + b.k * 2)); this.o.scale.set(1.25, 1.25 * (1 + flap * 2.2), 1.25); this.o.updateMatrix(); this.gulls.setMatrixAt(i, this.o.matrix); }); this.gulls.instanceMatrix.needsUpdate = true;
  }
}
