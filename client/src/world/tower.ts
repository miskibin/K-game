import { buildingMaterial } from './fractures.ts';
import * as THREE from 'three';
import { watchPost } from './architecture.ts';
import { OPEN } from '../../../shared/map.ts';
import type { Side } from '../../../shared/types.ts';
import { litMesh, C, Geo, WORN, glowMat, rng, solidMat } from './geo.ts';
import { archer, brazier, cloth, door, flag, ivy, masonry, slit, spire } from './parts.ts';

const mat = solidMat(), glow = glowMat(); mat.side = THREE.DoubleSide;
/** Timber lookout, stone tower, roofed keep: every level is taller and sturdier. */
export function shape(side: Side, level: number) {
  const g = new Geo(60 + level), l = new Geo(1), r = rng(9 + level), s = WORN[side], H = [4.6, 5.6, 6.8, 7.8][level] + (OPEN ? 1.7 : 0), w = [1.5, 1.7, 1.95, 2.3][level];
  if (side !== 0) watchPost(g, l, side, level, H, w, s.roof);
  else {
    const four = (fn: (k: number) => void) => { for (let k = 0; k < 4; k++) g.at(0, 0, 0, k * 1.5708, () => l.at(0, 0, 0, k * 1.5708, () => fn(k))); };
    if (level === 0) {
      for (const x of [-1, 1]) for (const z of [-1, 1]) { g.loft([[x * w * 1.02, 0, z * w * 1.02, 0.2], [x * w * 0.8, H, z * w * 0.8, 0.16]], 7, C.timber); g.lump(0.48, C.stone, x * w * 1.02, 0.12, z * w * 1.02, 0.15, 1, 0.7); g.cyl(0.24, 0.24, 0.16, 7, '#c0a67c', x * w * 0.91, H * 0.5, z * w * 0.91); }
      four((k) => { for (const m of [-1, 1]) g.box(0.15, 3.1, 0.13, C.timberDark, 0, 1.75, w * 0.93, [-0.04, 0, m * 0.86]); g.box(w * 1.86, 0.2, 0.2, C.timberDark, 0, 3.05, w * 0.87); g.box(w * 1.8, 0.16, 0.16, C.timberDark, 0, 0.62, w * 0.97); for (const m of [-1, 1]) g.box(0.13, 0.95, 0.13, C.timberDark, m * w * 0.72, H - 0.42, w * 1.05, [0.55, 0, 0]); if (k === 1) { for (const x of [-0.27, 0.27]) g.box(0.09, H + 0.5, 0.09, C.timber, x, H / 2 + 0.1, w * 1.24, [-0.07, 0, 0]); for (let i = 0; i < 9; i++) g.box(0.56, 0.07, 0.08, '#9a7450', 0, 0.4 + i * 0.52, w * 1.41 - i * 0.036); } });
    } else {
      // Battered foot, walls that lean in a little, a string course, buttresses.
      const box = (y0: number, w0: number, y1: number, w1: number, c: string) => { for (let k = 0; k < 4; k++) g.at(0, 0, 0, k * 1.5708, () => g.quad([-w0, y0, w0], [w0, y0, w0], [w1, y1, w1], [-w1, y1, w1], c, k % 2 ? 0.98 : 1.02)); };
      box(0, w + 0.5, 1.15, w + 0.22, C.stoneDark); box(1.15, w + 0.22, 1.24, w, C.stoneLight); g.box(w * 2, H - 1, w * 2, C.stone, 0, H / 2 + 0.5, 0); masonry(g, r, w * 2 + 0.06, w * 2 + 0.06, 1.25, H - 0.35, 14 + level * 4); g.box(w * 2 + 0.24, 0.14, w * 2 + 0.24, '#8d90a0', 0, H * 0.55 - 0.18, 0); g.box(w * 2 + 0.36, 0.18, w * 2 + 0.36, C.stoneLight, 0, H * 0.55, 0);
      g.at(0, 1.05, w + 0.1, 0, () => door(g, 1, 1.75, '#5f3d30')); for (let i = 0; i < 4; i++) g.box(1.5 + i * 0.12, 0.28, 0.42, C.stoneLight, 0, 0.92 - i * 0.27, w + 0.42 + i * 0.36);
      four((k) => { slit(g, level > 1 ? l : null, 0, H * 0.55 + 0.95, w + 0.02, 0.24, 0.8); if (k) slit(g, null, 0, H * 0.33, w + 0.02, 0.18, 0.7); for (const m of [-0.72, -0.24, 0.24, 0.72]) g.box(0.26, 0.5, 0.42, C.stoneDark, m * w * 1.2, H - 0.28, w + 0.12, [-0.35, 0, 0]); if (level > 1) for (const m of [-1, 1]) g.loft([[m * w * 0.86, 0.9, w + 0.28, 0.3, 0.22], [m * w * 0.86, H * 0.4, w + 0.14, 0.26, 0.16], [m * w * 0.86, H * 0.52, w, 0.2, 0.05]], 4, '#767a8a'); }); if (level < 3) g.at(0, 0, 0, 1.5708, () => ivy(g, r, -w * 0.4, 0.4, w, w * 1.1, H * 0.62));
    }
    // Platform, parapet and banners.
    g.box(w * 2 + 0.9, 0.3, w * 2 + 0.9, level ? C.stoneLight : C.timber, 0, H + 0.1, 0); if (!level) for (let i = 0; i < 7; i++) g.box(0.5, 0.06, w * 2 + 0.96, i % 2 ? '#7d5a45' : '#8a6550', (i - 3) * 0.55, H + 0.27, 0, undefined, 0.08);
    four((k) => {
      if (level) { g.box(w * 2 + 0.8, 0.42, 0.3, C.stone, 0, H + 0.45, w + 0.28); for (const o of [-1, 0, 1]) { g.box(0.74, 0.62, 0.38, C.stoneLight, o * (w * 0.94), H + 0.94, w + 0.28, undefined, 0.07); g.box(0.82, 0.1, 0.46, '#b3b5c0', o * (w * 0.94), H + 1.28, w + 0.28); } } else { for (const y of [0.55, 0.98]) g.box(w * 2 + 0.9, 0.13, 0.12, C.timber, 0, H + y, w + 0.36); for (const o of [-1, -0.33, 0.33, 1]) g.box(0.17, 0.95, 0.15, C.timberDark, o * (w + 0.3), H + 0.62, w + 0.36); }
      if (k % 2 === 0) g.at(0, H - 0.04, w + 0.47, 0, () => cloth(g, s, 0.95, level ? 1.5 : 1.4));
    });
    if (level === 0 || level === 2) { for (const x of [-1, 1]) for (const z of [-1, 1]) { g.box(0.18, 2.3, 0.18, C.timber, x * w * 0.86, H + 1.4, z * w * 0.86); g.box(0.1, 0.8, 0.1, C.timberDark, x * w * 0.7, H + 2.25, z * w * 0.86, [0, 0, x * -0.75]); } g.box(w * 1.95, 0.16, w * 1.95, C.timberDark, 0, H + 2.5, 0); spire(g, 0, H + 2.55, 0, w * 1.72, 2.1, 4, s.roof, 0.785); l.box(0.2, 0.28, 0.2, C.glow, 0, H + 2.15, 0, undefined, 0); g.box(0.28, 0.06, 0.28, '#2a2733', 0, H + 2.32, 0); }
  }
  // The highest one carries a great fire bowl on a swinging arm.
  if (level === 3) {
    for (const x of [-1, 1]) { for (const e of [-1, 1]) g.box(0.28, 2.7, 0.28, C.timber, x * 0.85, H + 1.5, 0.15 + e * 0.35, [e * -0.25, 0, 0]); g.box(0.24, 0.24, 1.7, C.timberDark, x * 0.85, H + 0.4, 0.15); } g.cyl(0.14, 0.14, 2.2, 8, C.gold, 0, H + 2.6, 0.15, [0, 0, Math.PI / 2]); g.loft([[0, H + 1.8, -1.9, 0.2, 0.2], [0, H + 2.6, 0.15, 0.22, 0.24], [0, H + 3.95, 2.7, 0.11, 0.11]], 5, C.timberDark); g.box(1.1, 0.95, 1, '#4f5262', 0, H + 1.5, -1.9); for (const x of [-0.4, 0.4]) g.box(0.12, 1.02, 1.08, '#2a2733', x, H + 1.5, -1.9); brazier(g, l, 0, H + 4.02, 2.75, 1.5);
    if (side === 0) for (const k of [0, 1, 2, 3]) g.at(0, 0, 0, k * 1.5708 + 0.785, () => { const z = w * 1.46; g.loft([[0, H - 1.7, z - 0.35, 0.1], [0, H - 0.7, z, 0.62], [0, H + 1.75, z, 0.56]], 9, C.stone); g.cyl(0.68, 0.62, 0.22, 9, C.stoneLight, 0, H + 1.8, z); g.cyl(0.66, 0.66, 0.14, 9, C.stoneLight, 0, H - 0.6, z); g.box(0.16, 0.6, 0.1, '#1d1a26', 0, H + 0.75, z + 0.56); spire(g, 0, H + 1.9, z, 0.82, 1.7, 9, s.roof); });
  }
  for (const [x, z, a] of level ? [[-0.65, 0.5, -0.4], [0.7, 0.2, 0.5]] : [[0, 0.35, 0.2]]) g.at(x, H + 0.28, z, 0, () => archer(g, s, a));
  if (level % 2) g.at(w * 0.8, H + 0.25, -w * 0.8, 0, () => flag(g, 3.2, s.main, s.trim));
  return { body: g.ground(0.62, 2.4).build(), light: l.build(), top: H };
}
const scaffold = () => { const g = new Geo(77); for (const x of [-1, 1]) for (const z of [-1, 1]) g.box(0.16, 5.4, 0.16, '#b08a5c', x * 2.1, 2.7, z * 2.1); for (let y = 1.2; y < 5.4; y += 1.7) for (let k = 0; k < 4; k++) g.at(0, 0, 0, k * 1.5708, () => { g.box(4.4, 0.12, 0.12, '#a07a50', 0, y, 2.1); g.box(4.2, 0.08, 0.7, '#c19a68', 0, y + 0.2, 1.8); }); for (let i = 0; i < 5; i++) g.cyl(0.17, 0.17, 1.9, 6, '#8a6343', -2.9 + (i % 3) * 0.35, 0.2 + Math.floor(i / 3) * 0.3, 2.9, [Math.PI / 2, 0, 0]); return g.build(); };

let frame: THREE.BufferGeometry | null = null;
export class Tower {
  root = new THREE.Group(); private walls = new THREE.Group(); private poles = new THREE.Mesh((frame ??= scaffold()), mat); private level = -1; private fall = -1; top = 5;
  readonly side: Side;
  constructor(side: Side, x: number, y: number, z: number) { this.side = side; this.root.position.set(x, y - 0.1, z); this.root.rotation.y = side ? Math.PI : 0; this.poles.castShadow = true; this.root.add(this.walls, this.poles); }
  set(level: number, built: number, busy: boolean, damage = 0) {
    if (level !== this.level) { this.level = level; this.dispose(); this.walls.clear(); const q = shape(this.side, level), m = new THREE.Mesh(q.body, mat); m.castShadow = m.receiveShadow = true; this.walls.add(m, litMesh(q.light, glow)); this.top = q.top; }
    if (OPEN) (this.walls.children[0] as THREE.Mesh).material = buildingMaterial(damage);
    if (this.done < 1 && built >= 1) { this.pop = 1; this.onDone?.(); } this.done = built; this.walls.visible = built >= 1; this.poles.visible = built < 1 || busy; this.poles.scale.set(1, built < 1 ? 0.45 + Math.min(1, Math.floor(built * 3 + 1) / 3) * 0.75 : 1.2, 1);
  }
  collapse() { this.fall = 0; }
  /** False once the ruin has sunk out of sight. */
  private done = 1; private pop = 0; onDone: (() => void) | null = null;
  update(dt: number) { if (this.pop > 0) { this.pop = Math.max(0, this.pop - dt * 2.2); const b = Math.sin(this.pop * Math.PI * 2) * this.pop * 0.07; this.walls.scale.set(1 - b * 0.6, 1 + b, 1 - b * 0.6); } if (this.fall < 0) return true; this.fall += dt; this.walls.rotation.z = this.fall * this.fall * 0.5; this.root.position.y -= dt * 4.5; return this.fall < 1.8; }
  dispose() {
    this.walls.traverse(c => {
      if (c instanceof THREE.Mesh) c.geometry.dispose();
      if (c instanceof THREE.InstancedMesh) { c.material.dispose(); c.dispose(); }
    });
  }
}
