import * as THREE from 'three';
import { LAVA, OPEN, BRIDGES, FIELDS, HAMLETS, CASTLES, HOMES, PACKS, FORESTS, ROCKS, VILLAGE_R, H, W, bank, biomeAt, dist, inSite, roadDist, solid, type Biome } from '../../../shared/map.ts';
import { blocked } from '../../../shared/path.ts';
import type { Blow, Goods, Mode, P, Role } from '../../../shared/types.ts';
import { WILD, crowd } from './crowd.ts';
export { WILD };
import { C, Geo, rng } from './geo.ts';
import { ponds, type Pond } from '../../../shared/relief.ts';
import { height } from './terrain.ts';

/** Creatures that belong to nobody. `crowd` draws them with its third, neutral material. */
const cache = new Map<string, THREE.BufferGeometry>(), geo = (k: string, f: () => Geo) => { let g = cache.get(k); if (!g) cache.set(k, (g = f().build())); return g; };
const part = (g: THREE.BufferGeometry, to: THREE.Object3D, x = 0, y = 0, z = 0) => { const m = new THREE.Object3D(); m.userData.geo = g; m.position.set(x, y, z); to.add(m); return m; };

type Fur = { fur: string; back: string; belly: string; eye: string };
const COAT: Record<Biome, Fur> = {
  meadow: { fur: '#7d8190', back: '#565a6a', belly: '#c4c4c8', eye: '#ffd24a' }, autumn: { fur: '#8a7a70', back: '#5c4c48', belly: '#cdbfae', eye: '#ffd24a' }, blossom: { fur: '#7d8190', back: '#565a6a', belly: '#c4c4c8', eye: '#ffd24a' },
  snow: { fur: '#e9eef6', back: '#b8c6d8', belly: '#ffffff', eye: '#5ad0ff' }, desert: { fur: '#d9a868', back: '#a87440', belly: '#f0dcb4', eye: '#ff7a3a' }, swamp: { fur: '#5f6e58', back: '#3e4a40', belly: '#93a07c', eye: '#b6ff5a' }, heath: { fur: '#5b5866', back: '#35333f', belly: '#a39aa6', eye: '#e0a0ff' },
  ash: { fur: '#3a3540', back: '#1f1b24', belly: '#6e5a58', eye: '#ff6a1c' },
};
const wolfBody = (c: Fur) => {
  const g = new Geo(5); g.loft([[0, 1.12, -0.86, 0.13, 0.16], [0, 1.14, -0.62, 0.27, 0.32], [0, 1.1, -0.2, 0.25, 0.29], [0, 1.08, 0.2, 0.32, 0.4], [0, 1.14, 0.55, 0.34, 0.45], [0, 1.24, 0.86, 0.22, 0.29]], 9, c.fur, c.belly);
  // Dark saddle, a thick ruff and hackles along the spine.
  g.loft([[0, 1.37, -0.78, 0.13, 0.1], [0, 1.4, -0.3, 0.2, 0.1], [0, 1.47, 0.2, 0.24, 0.12], [0, 1.54, 0.58, 0.22, 0.13], [0, 1.52, 0.8, 0.1, 0.08]], 7, c.back);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; g.cone(0.13, 0.44, 4, i % 2 ? c.fur : c.back, Math.sin(a) * 0.29, 1.22 + Math.cos(a) * 0.33, 0.6, [-1.15, 0, -a * 0.6]); }
  for (let i = 0; i < 6; i++) g.cone(0.08, 0.32, 4, c.back, (i % 2 ? 0.05 : -0.05), 1.6 - i * 0.035, 0.66 - i * 0.26, [-0.95, 0, 0]);
  g.loft([[0, 1.2, -0.72, 0.09], [0, 1.12, -1.0, 0.16], [0, 0.92, -1.3, 0.19], [0, 0.72, -1.52, 0.12]], 6, c.back).loft([[0, 0.78, -1.46, 0.125], [0, 0.6, -1.66, 0.02]], 6, c.belly); return g;
};
const wolfHead = (c: Fur) => {
  const g = new Geo(6); g.loft([[0, -0.08, -0.2, 0.2, 0.24], [0, 0.08, 0.02, 0.28, 0.29], [0, 0.12, 0.26, 0.27, 0.25], [0, 0.07, 0.42, 0.17, 0.17], [0, 0.03, 0.76, 0.1, 0.1]], 8, c.fur, c.belly);
  g.box(0.17, 0.06, 0.34, c.back, 0, 0.17, 0.58, [0.12, 0, 0]); g.box(0.2, 0.07, 0.42, c.belly, 0, -0.13, 0.5, [0.22, 0, 0]); g.box(0.15, 0.05, 0.34, '#7a3038', 0, -0.07, 0.52, [0.12, 0, 0]); g.ball(0.07, '#1d1a24', 0, 0.09, 0.79, 1);
  for (const k of [-1, 1]) { g.cone(0.12, 0.36, 4, c.back, k * 0.17, 0.44, 0.02, [-0.12, 0.4, k * -0.14]); g.cone(0.065, 0.22, 4, c.belly, k * 0.165, 0.42, 0.07, [-0.12, 0.4, k * -0.14]); g.box(0.085, 0.05, 0.05, c.eye, k * 0.15, 0.2, 0.4, [0, k * 0.5, k * 0.35]); g.box(0.15, 0.05, 0.08, c.back, k * 0.15, 0.255, 0.38, [0, k * 0.4, k * 0.4]); g.cone(0.13, 0.36, 4, c.belly, k * 0.25, 0, 0.05, [-0.9, 0, k * 1.1]); for (const z of [0.68, 0.56]) g.cone(0.025, 0.1, 4, '#fff6e6', k * 0.075, -0.05, z, [Math.PI, 0, 0]); } return g;
};
/** Lions of the desert: round ears, a great mane and a tuft on the tail. */
const lionBody = () => {
  const g = new Geo(5), c = '#d3a058', b = '#ecd6a8', m = '#8f5426'; g.loft([[0, 1.1, -0.86, 0.14, 0.17], [0, 1.12, -0.6, 0.29, 0.34], [0, 1.06, -0.15, 0.27, 0.31], [0, 1.08, 0.25, 0.33, 0.4], [0, 1.16, 0.6, 0.35, 0.44], [0, 1.24, 0.88, 0.22, 0.28]], 9, c, b);
  for (let k = 0; k < 2; k++) for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283 + k * 0.26; g.cone(0.16, 0.56, 4, i % 2 ? m : '#a8682f', Math.sin(a) * (0.32 + k * 0.05), 1.24 + Math.cos(a) * (0.36 + k * 0.05), 0.72 - k * 0.22, [-1.25, 0, -a * 0.6]); }
  g.loft([[0, 1.16, -0.8, 0.07], [0, 0.9, -1.2, 0.05], [0, 0.62, -1.45, 0.045], [0, 0.66, -1.7, 0.04]], 6, c); g.lump(0.14, m, 0, 0.68, -1.78, 0.15, 1); return g;
};
const lionHead = () => {
  const g = new Geo(6), c = '#d3a058', b = '#f0dcb0', m = '#8f5426'; for (let k = 0; k < 2; k++) for (let i = 0; i < 13; i++) { const a = (i / 13) * 6.283 + k * 0.24; g.cone(0.15, 0.5, 4, (i + k) % 2 ? m : '#a8682f', Math.sin(a) * 0.3, 0.1 + Math.cos(a) * 0.32, -0.02 - k * 0.14, [Math.cos(a) * -0.5, 0, -a]); }
  g.loft([[0, 0, -0.18, 0.22, 0.25], [0, 0.1, 0.04, 0.28, 0.29], [0, 0.1, 0.28, 0.25, 0.23], [0, 0.03, 0.46, 0.17, 0.16], [0, 0, 0.64, 0.13, 0.12]], 8, c, b); g.box(0.17, 0.09, 0.06, '#4a2a22', 0, 0.09, 0.66); g.box(0.24, 0.08, 0.2, b, 0, -0.12, 0.54);
  for (const k of [-1, 1]) { g.ball(0.1, c, k * 0.23, 0.38, 0.06, 1); g.ball(0.055, m, k * 0.23, 0.38, 0.13, 1); g.box(0.075, 0.06, 0.05, '#ffb52e', k * 0.13, 0.19, 0.42); g.box(0.13, 0.04, 0.07, m, k * 0.13, 0.245, 0.41, [0, 0, k * 0.3]); } return g;
};
const paw = (c: Fur) => new Geo(7).loft([[0, 0.12, 0, 0.13, 0.17], [0, -0.2, -0.02, 0.09, 0.11], [0, -0.4, 0.02, 0.06, 0.07], [0, -0.66, 0, 0.055, 0.06]], 6, c.fur).box(0.17, 0.1, 0.25, c.belly, 0, -0.7, 0.05).box(0.15, 0.04, 0.07, '#2b2630', 0, -0.72, 0.18);

type Hide = { skin: string; dark: string; light: string; moss: string; eye: string };
const HIDE: Record<Biome, Hide> = {
  meadow: { skin: '#8b8f86', dark: '#62665f', light: '#aeb2a6', moss: '#7fa04c', eye: '#ffb02e' }, autumn: { skin: '#94806e', dark: '#665548', light: '#b8a48e', moss: '#c0803a', eye: '#ffb02e' }, blossom: { skin: '#8b8f86', dark: '#62665f', light: '#aeb2a6', moss: '#e09ab8', eye: '#ffb02e' },
  snow: { skin: '#cfe0f2', dark: '#8fb0d4', light: '#f6fbff', moss: '#ffffff', eye: '#39b8ff' }, desert: { skin: '#d8a866', dark: '#a87642', light: '#efcf98', moss: '#c98a4a', eye: '#ff5a2e' }, swamp: { skin: '#6f8464', dark: '#48583f', light: '#94a87e', moss: '#a4c653', eye: '#d6ff4a' }, heath: { skin: '#8a8492', dark: '#5e5868', light: '#b0a9b6', moss: '#a878a8', eye: '#ffb02e' },
  ash: { skin: '#5a525c', dark: '#37313a', light: '#80747e', moss: '#e0561c', eye: '#ff8a2e' },
};
const trollBody = (c: Hide) => { const g = new Geo(11); g.lump(1.35, c.skin, 0, 3.1, 0, 0.12, 2, 0.95, 0.08, true); g.lump(1.05, c.skin, 0, 2.05, 0.05, 0.1, 1, 0.8); g.lump(0.75, c.light, 0, 2.55, 0.72, 0.08, 1, 1.05); for (const k of [-1, 1]) { g.lump(0.7, c.dark, k * 1.25, 3.75, -0.1, 0.16, 1, 0.85); g.lump(0.34, c.moss, k * 1.3, 4.25, -0.15, 0.2, 1, 0.6); } for (let i = 0; i < 5; i++) g.cone(0.3 - i * 0.02, 0.85, 5, i % 2 ? c.dark : c.light, (i % 2 ? 0.25 : -0.2), 4.15 - i * 0.55, -1.05 - (i === 2 ? 0.2 : 0), [-0.9 - i * 0.12, 0, 0]); g.cyl(1.02, 1.15, 0.55, 9, '#6a4c3e', 0, 1.62, 0.02); for (let i = 0; i < 8; i++) { const a = i * 0.785; g.box(0.42, 0.6, 0.1, i % 2 ? '#7d5a44' : '#5c4234', Math.sin(a) * 1.08, 1.3, Math.cos(a) * 1.08, [0, a, 0]); } g.ball(0.22, '#f0e6d2', 0, 1.6, 1.12, 1); for (const k of [-1, 1]) g.box(0.07, 0.08, 0.06, '#2b2630', k * 0.09, 1.62, 1.32); g.box(0.16, 0.05, 0.05, '#2b2630', 0, 1.47, 1.3);
  // Scars, a navel and a string of teeth.
  g.box(0.12, 0.08, 0.06, c.dark, 0, 2.35, 1.4); for (const [x, y, a] of [[-0.55, 3.35, 0.5], [-0.42, 3.22, 0.5], [0.62, 2.95, -0.7]]) g.box(0.06, 0.5, 0.05, c.dark, x, y, 1.14, [-0.25, x * 0.4, a]); for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.24; g.cone(0.07, 0.3, 4, '#f0e6d2', Math.sin(a) * 1.1, 3.72 - Math.cos(a) * 0.42 + Math.abs(a) * 0.12, 0.42 + Math.cos(a) * 0.72, [Math.PI, 0, 0]); } return g; };
const trollHead = (c: Hide) => { const g = new Geo(12); g.lump(0.74, c.skin, 0, 0.3, 0.1, 0.08, 1, 0.92); g.box(1.12, 0.26, 0.42, c.dark, 0, 0.55, 0.52, [0.12, 0, 0]); g.box(0.9, 0.42, 0.5, c.light, 0, -0.1, 0.5); g.cone(0.17, 0.42, 5, c.dark, 0, 0.3, 0.86, [0.5, 0, 0]); for (const k of [-1, 1]) { g.box(0.2, 0.13, 0.1, c.eye, k * 0.3, 0.4, 0.74); g.cone(0.11, 0.46, 5, '#fff6e0', k * 0.32, 0.18, 0.74); g.cone(0.2, 0.75, 5, '#efe4cc', k * 0.62, 0.78, 0, [0, 0, k * -0.75]); g.cone(0.16, 0.5, 4, c.skin, k * 0.82, 0.3, 0, [0, 0, k * -1.5]); } g.lump(0.4, c.moss, 0, 0.82, -0.1, 0.2, 1, 0.5); g.box(0.56, 0.07, 0.08, '#3a2430', 0, 0.02, 0.76); for (const k of [-1, 0, 1]) g.box(0.09, 0.08, 0.07, '#efe4cc', k * 0.15, 0.05, 0.78); for (const k of [-1, 1]) { g.box(0.07, 0.07, 0.06, c.dark, k * 0.07, 0.2, 1.02); g.box(0.34, 0.1, 0.16, c.dark, k * 0.3, 0.53, 0.72, [0.2, 0, k * 0.28]); g.lump(0.17, c.light, k * 0.46, 0.14, 0.52, 0.08, 1, 0.8); } return g; };
const trollArm = (c: Hide, club: boolean) => { const g = new Geo(13); g.lump(0.45, c.skin, 0, -0.55, 0, 0.1, 1, 1.5); g.lump(0.5, c.dark, 0.05, -1.55, 0.2, 0.12, 1, 1.35); g.lump(0.4, c.skin, 0.05, -2.2, 0.35, 0.1, 1, 0.85); for (let i = 0; i < 3; i++) g.loft([[-0.16 + i * 0.2, -2.32, 0.56, 0.11], [-0.18 + i * 0.22, -2.52, 0.66, 0.1], [-0.17 + i * 0.21, -2.66, 0.56, 0.06]], 5, c.light); g.cyl(0.4, 0.44, 0.2, 8, '#6a4c3e', 0.05, -1.95, 0.28, [-0.2, 0, 0]); if (club) { g.cyl(0.42, 0.16, 3, 7, C.timber, 0.05, -2.1, 1.7, [Math.PI / 2 - 0.15, 0, 0]); for (let i = 0; i < 7; i++) { const a = i * 0.9; g.cone(0.11, 0.42, 4, '#d8dce6', 0.05 + Math.cos(a) * 0.45, -1.92 + Math.sin(a) * 0.45, 2.3 + (i % 3) * 0.3, [0, 0, a - 1.57]); } } return g; };
const trollLeg = (c: Hide) => new Geo(14).lump(0.48, c.skin, 0, -0.45, 0, 0.1, 1, 1.4).lump(0.5, c.dark, 0, -1.15, 0.16, 0.12, 1, 0.65).lump(0.16, c.light, -0.26, -1.28, 0.6, 0.08, 1, 0.8).lump(0.18, c.light, 0, -1.28, 0.68, 0.08, 1, 0.8).lump(0.16, c.light, 0.26, -1.28, 0.6, 0.08, 1, 0.8);

/** Wolf or troll. Has the same handles as `Figure`, so that a match treats both alike. */
export class Beast {
  root = new THREE.Group(); private hull = new THREE.Group(); private head: THREE.Object3D; private legs: THREE.Object3D[] = []; private arms: THREE.Object3D[] = [];
  heading = 0; moving = 0; mode: Mode = 'idle'; masked = false; fall = -1; own = false; load: Goods | null = null; tint = 0; ring: { size: number; color: THREE.Color; on?: boolean } | null = null; readonly side = WILD; readonly big: boolean;
  role: Role | null; private phase = Math.random() * 6; private blow: { wind: number; t: number } | null = null; private blows = 0; private guard = 0; private floor = 0; private hips = [0.52, 0.52, -0.5, -0.5]; private to = new THREE.Vector3(); private hurt = 0; private back = new THREE.Vector2();
  constructor(role: 'wolf' | 'troll', at: P) {
    this.root.rotation.order = 'YXZ'; this.role = role; this.big = role === 'troll'; const b = biomeAt(at); this.root.add(this.hull);
    if (this.big) {
      const c = HIDE[b]; part(geo(`tb${b}`, () => trollBody(c)), this.hull); this.head = part(geo(`th${b}`, () => trollHead(c)), this.hull, 0, 4.25, 0.55);
      for (const k of [-1, 1]) { this.arms.push(part(geo(`ta${b}${k}`, () => trollArm(c, k > 0)), this.hull, k * 1.45, 3.75, 0.1)); this.legs.push(part(geo(`tl${b}`, () => trollLeg(c)), this.root, k * 0.62, 1.45, 0)); } this.root.scale.setScalar(1.2);
    } else {
      const c = COAT[b]; part(geo(`wb${b}`, () => (b === 'desert' ? lionBody() : wolfBody(c))), this.hull); this.head = part(geo(`wh${b}`, () => (b === 'desert' ? lionHead() : wolfHead(c))), this.hull, 0, 1.42, 0.75);
      for (const [x, z] of [[-0.24, 0.52], [0.24, 0.52], [-0.24, -0.5], [0.24, -0.5]]) this.legs.push(part(geo(`wl${b}`, () => paw(c)), this.root, x, 0.76, z)); this.root.scale.setScalar(1.35);
    }
  }
  show() { crowd.people.add(this); }
  hide() { crowd.people.delete(this); }
  strike(_: Blow, wind: number) { this.blows++; this.blow = { wind: Math.max(0.12, wind), t: 0 }; }
  flinch(fx: number, fz: number, hard: number) { this.hurt = 1; const dx = this.root.position.x - fx, dz = this.root.position.z - fz, d = Math.hypot(dx, dz) || 1; this.back.set((dx / d) * hard, (dz / d) * hard); }
  update(dt: number) {
    const go = Math.min(1, this.moving / (this.big ? 2 : 3)), run = this.moving > 0.4 ? go : 0, busy = this.mode === 'fight' && !run; this.phase += dt * (run ? (this.big ? 2.4 + this.moving * 0.8 : 5 + this.moving * 1.2) : busy ? 3.6 : 1.8); const s = Math.sin(this.phase), c = Math.cos(this.phase), b = this.blow;
    // `up` gathers strength before the blow, `out` throws it, and both fade while the beast recovers.
    let up = 0, out = 0; if (b) { b.t += dt; const a = b.t - b.wind; if (a < 0) up = 1 - (1 - b.t / b.wind) ** 2.4; else { const z = Math.min(1, Math.max(0, (a - 0.17) / 0.4)); out = Math.min(1, a / 0.1) * (1 - z * z * (3 - 2 * z)); up = Math.max(0, 1 - a / 0.08); if (z >= 1) this.blow = null; } }
    this.guard += ((busy ? 1 : 0) - this.guard) * Math.min(1, dt * 6); this.hurt = Math.max(0, this.hurt - dt * 4.5); this.tint = Math.max(0, this.hurt * 1.4 - 0.4); const g = this.guard, jolt = this.hurt * this.hurt;
    let d = this.heading - this.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); this.root.rotation.y += d * Math.min(1, dt * (this.big ? 5 : 9)); const ease = Math.min(1, dt * 26);
    if (this.big) {
      // Every other blow is a wide swing; the rest come down from above with both fists.
      const wide = b && this.blows % 2 ? 1 : 0, high = 1 - wide; this.hull.position.y = run ? Math.abs(s) * 0.16 * run : s * 0.04 - g * 0.12 - out * 0.2; this.hull.position.z = out * 0.7 - up * 0.25; this.hull.rotation.set(run * 0.12 + g * 0.1 + out * (0.42 * high + 0.18) - up * 0.24 * high - jolt * 0.12, wide * (up * -0.75 + out * 0.85), run ? s * 0.07 : 0); this.head.rotation.set(-this.hull.rotation.x * 0.7 - up * 0.2, -this.hull.rotation.y * 0.6, 0);
      this.legs.forEach((l, i) => { l.rotation.x = run ? s * (i ? 0.5 : -0.5) * run : (i ? 0.16 : -0.2) * g - out * (i ? 0 : 0.25); });
      this.arms.forEach((a, i) => { const k = i ? 1 : -1; this.to.set(run ? s * k * -0.45 * run : 0.08 + s * 0.05 - g * 0.35, 0, k * (0.16 + g * 0.1)); if (b) this.to.set(high * (-2.75 * up + 0.1 * out) + wide * (-0.5 * up - 1.1 * out) + (1 - Math.max(up, out)) * -0.27, wide * (i ? 0.7 * up - 1.3 * out : 0), k * (0.16 + high * up * -0.1) + wide * (i ? 1.1 * Math.max(up, out) : -0.4)); a.rotation.x += (this.to.x - a.rotation.x) * ease; a.rotation.y += (this.to.y - a.rotation.y) * ease; a.rotation.z += (this.to.z - a.rotation.z) * ease; });
    } else {
      // Crouch, leap at the throat, land.
      this.hull.position.set(0, (run ? Math.max(0, s) * 0.2 * run : s * 0.015) - g * 0.08 - up * 0.16 + out * 0.3, out * 1.05 - up * 0.4); this.hull.rotation.set(run ? c * -0.13 * run : g * 0.07 + up * 0.12 - out * 0.32 - jolt * 0.15, 0, jolt * 0.2); this.head.rotation.set(run ? -this.hull.rotation.x * 0.6 : g * 0.12 + s * 0.08 * (1 - g) - up * 0.35 + out * 0.55, run || g > 0.1 ? 0 : Math.sin(this.phase * 0.31) * 0.4, out * 0.25);
      this.legs.forEach((l, i) => { const front = i < 2; l.rotation.x = run ? Math.sin(this.phase + (front ? 0 : 2.3) + (i % 2) * 0.4) * 0.8 * run : (front ? -1 : 1) * out * 0.95 + (front ? -0.12 : 0.14) * g; l.position.y = 0.76 + out * 0.2 + (run ? Math.max(0, s) * 0.12 * run : 0); l.position.z = this.hips[i] + out * 0.8 - up * 0.25; });
    }
    if (this.hurt > 0) { this.root.position.x += this.back.x * this.hurt * 0.4; this.root.position.z += this.back.y * this.hurt * 0.4; }
    if (this.fall >= 0) { if (!this.fall) this.floor = this.root.position.y; this.fall += dt; const k = Math.min(1, this.fall / (this.big ? 0.9 : 0.5)); this.root.rotation.z = k * k * 1.5; this.root.position.y = this.floor + Math.sin(k * Math.PI) * 0.4 + (this.big ? k * 0.9 : k * 0.25) - Math.max(0, this.fall - 2) * (this.big ? 3 : 1.6); this.legs.forEach((l, i) => { l.rotation.x += ((i % 2 ? 0.5 : -0.3) - l.rotation.x) * k; }); }
  }
}

// ---------- harmless animals ----------
/** How an animal is put together: a body, a head on its neck, and legs that swing from the hips. */
interface Kind { body: () => Geo; head: () => Geo; leg: () => Geo; neck: [number, number, number]; hips: [number, number, number][]; s: number; gait: 'walk' | 'hop' | 'waddle'; /** A right wing hinged at its root, and where it is fastened. */ wing?: () => Geo; pin?: [number, number, number]; /** Metres per second: calm and frightened. For those that hop: metres per hop. */ pace: number; flee: number; /** Metres per full stride, or seconds in the air. */ stride: number; graze: number }
const four = (x: number, y: number, z: number, z2 = -z): [number, number, number][] => [[-x, y, z], [x, y, z], [-x, y, z2], [x, y, z2]];
const eyes = (g: Geo, x: number, y: number, z: number, r = 0.045) => { for (const k of [-1, 1]) { g.ball(r, '#17141c', k * x, y, z, 1); g.ball(r * 0.36, '#ffffff', k * (x + r * 0.55), y + r * 0.5, z + r * 0.5); } };
/** A thin leg with a knee and a hoof. */
const shank = (h: number, w: number, c: string, low: string, hoof: string, n = 6) => new Geo(3).loft([[0, w * 0.8, 0, w * 1.15, w * 1.5], [0, -h * 0.28, -0.01, w * 0.8, w * 0.95], [0, -h * 0.48, 0.015, w * 0.58, w * 0.62]], n, c).loft([[0, -h * 0.46, 0.015, w * 0.56, w * 0.6], [0, -h * 0.9, 0, w * 0.48, w * 0.52]], n, low).loft([[0, -h * 0.88, 0, w * 0.55, w * 0.6], [0, -h, w * 0.25, w * 0.66, w * 0.85]], n, hoof);
/** Dachshunds: long, low and very pleased with themselves. A ginger one and a black and tan one. */
const dachshund = (c: string, tan: string, collar: string): Kind => ({
  body: () => {
    const g = new Geo(12); g.loft([[0, 0.5, -0.82, 0.1, 0.12], [0, 0.5, -0.66, 0.2, 0.22], [0, 0.46, -0.3, 0.19, 0.2], [0, 0.45, 0.15, 0.2, 0.22], [0, 0.48, 0.5, 0.22, 0.26], [0, 0.6, 0.72, 0.15, 0.19]], 10, c, tan); g.loft([[0, 0.72, 0.62, 0.185, 0.17], [0, 0.78, 0.68, 0.18, 0.165]], 9, collar); g.ball(0.05, '#ffd15c', 0, 0.62, 0.86, 1); return g;
  },
  head: () => {
    const g = new Geo(13); g.loft([[0, -0.1, -0.14, 0.13, 0.15], [0, 0.08, 0.02, 0.185, 0.18], [0, 0.07, 0.17, 0.155, 0.15], [0, 0, 0.36, 0.09, 0.085], [0, -0.02, 0.55, 0.06, 0.055]], 9, c, tan); g.ball(0.05, '#1d1a20', 0, 0.02, 0.6, 1); g.box(0.05, 0.02, 0.09, '#e88a94', 0, -0.075, 0.54, [0.3, 0, 0]); eyes(g, 0.115, 0.13, 0.19, 0.04); for (const k of [-1, 1]) g.ball(0.025, tan, k * 0.075, 0.2, 0.2, 1);
    for (const k of [-1, 1]) g.loft([[k * 0.15, 0.17, 0, 0.04, 0.08], [k * 0.235, 0.06, 0.02, 0.035, 0.12], [k * 0.25, -0.12, 0.05, 0.035, 0.125], [k * 0.23, -0.24, 0.07, 0.02, 0.06]], 7, c === '#2c2428' ? '#231c20' : '#8a4522'); return g;
  },
  leg: () => new Geo(3).loft([[0, 0.05, 0, 0.075, 0.1], [0, -0.14, 0.01, 0.055, 0.06]], 7, c).loft([[0, -0.12, 0.01, 0.056, 0.062], [0, -0.24, 0.03, 0.065, 0.09]], 7, tan), neck: [0, 0.86, 0.72], hips: four(0.15, 0.25, 0.46, -0.56), s: 1.25, gait: 'walk', pace: 1.9, flee: 5.4, stride: 0.6, graze: 0.55,
});
export const KIND: Record<string, Kind> = {
  jamnik: dachshund('#b5622e', '#dc9a5c', '#3f74c8'), jamniczka: dachshund('#2c2428', '#c98546', '#d8566a'),
  sheep: {
    body: () => { const g = new Geo(1), w = '#efe6d6'; g.lump(0.56, w, 0, 0.98, -0.02, 0.08, 2, 0.88); for (const [x, y, z, r] of [[-0.24, 1.12, 0.32, 0.34], [0.24, 1.1, 0.34, 0.33], [-0.27, 1.12, -0.34, 0.36], [0.26, 1.14, -0.32, 0.35], [0, 1.3, 0.05, 0.36], [0, 1.2, -0.5, 0.3], [-0.38, 0.88, 0, 0.32], [0.38, 0.88, 0, 0.32], [0, 0.95, 0.5, 0.33]]) g.lump(r, y > 1.1 ? '#f8f1e4' : w, x, y, z, 0.1, 1, 0.92, 0.06); g.lump(0.15, w, 0, 1.0, -0.76, 0.1, 1, 1.2); return g; },
    head: () => { const g = new Geo(2), k = '#3c3438'; g.loft([[0, -0.02, -0.1, 0.13, 0.15], [0, 0.04, 0.12, 0.17, 0.19], [0, -0.04, 0.34, 0.12, 0.13], [0, -0.1, 0.46, 0.08, 0.08]], 8, k); g.lump(0.2, '#f8f1e4', 0, 0.2, 0.02, 0.12, 1, 0.8); for (const s of [-1, 1]) g.loft([[s * 0.12, 0.07, 0.06, 0.04, 0.07], [s * 0.28, 0.03, 0.05, 0.03, 0.08], [s * 0.38, -0.03, 0.05, 0.01, 0.03]], 5, k); g.box(0.1, 0.03, 0.03, '#8a6468', 0, -0.1, 0.53); eyes(g, 0.13, 0.06, 0.25, 0.035); return g; },
    leg: () => shank(0.62, 0.085, '#e6dccb', '#3c3438', '#262024'), neck: [0, 1.2, 0.72], hips: four(0.24, 0.62, 0.34), s: 1, gait: 'walk', pace: 0.9, flee: 3.4, stride: 1.1, graze: 0.95,
  },
  deer: {
    body: () => { const g = new Geo(2), c = '#a5703f'; g.loft([[0, 1.46, -0.8, 0.12, 0.15], [0, 1.44, -0.6, 0.28, 0.32], [0, 1.4, -0.15, 0.27, 0.32], [0, 1.42, 0.3, 0.29, 0.37], [0, 1.52, 0.62, 0.2, 0.28]], 9, c, '#dcc3a0'); for (let i = 0; i < 14; i++) { const z = -0.62 + (i % 7) * 0.17, k = i < 7 ? -1 : 1; g.box(0.03, 0.055, 0.07, '#e9d3b0', k * (0.2 + (i % 3) * 0.035), 1.66 - (i % 3) * 0.08, z, [0, 0, k * -0.7]); } g.loft([[0, 1.6, -0.78, 0.07, 0.06], [0, 1.52, -0.94, 0.08, 0.06], [0, 1.38, -0.98, 0.03]], 6, '#f3e6d0'); return g; },
    head: () => {
      const g = new Geo(4), c = '#a5703f'; g.loft([[0, -0.12, -0.12, 0.19, 0.26], [0, 0.28, 0.1, 0.13, 0.17], [0, 0.62, 0.2, 0.11, 0.13]], 8, c, '#e0c8a6'); g.loft([[0, 0.66, 0.08, 0.09, 0.1], [0, 0.72, 0.24, 0.135, 0.14], [0, 0.67, 0.46, 0.09, 0.1], [0, 0.62, 0.64, 0.06, 0.065]], 8, c, '#e0c8a6'); g.ball(0.055, '#231d22', 0, 0.65, 0.68, 1); eyes(g, 0.115, 0.76, 0.33, 0.035);
      for (const k of [-1, 1]) { g.loft([[k * 0.1, 0.78, 0.12, 0.04, 0.06], [k * 0.24, 0.86, 0.08, 0.035, 0.085], [k * 0.36, 0.9, 0.06, 0.008]], 5, '#b98350'); const b = '#cbb189'; g.loft([[k * 0.06, 0.82, 0.16, 0.035], [k * 0.2, 1.08, 0.04, 0.032], [k * 0.36, 1.3, 0.06, 0.026], [k * 0.4, 1.52, 0.2, 0.012]], 5, b); g.loft([[k * 0.12, 0.94, 0.1, 0.024], [k * 0.12, 1.06, 0.3, 0.01]], 4, b); g.loft([[k * 0.3, 1.22, 0.05, 0.024], [k * 0.5, 1.42, -0.02, 0.01]], 4, b); g.loft([[k * 0.37, 1.34, 0.08, 0.02], [k * 0.27, 1.52, 0.08, 0.008]], 4, b); } return g;
    },
    leg: () => shank(1.2, 0.095, '#9c683a', '#8a5a34', '#2c2226'), neck: [0, 1.6, 0.6], hips: four(0.19, 1.2, 0.46, -0.52), s: 1.05, gait: 'walk', pace: 1.3, flee: 6.6, stride: 2, graze: 1.75,
  },
  fox: {
    body: () => { const g = new Geo(3), c = '#c96a30'; g.loft([[0, 0.66, -0.5, 0.08, 0.1], [0, 0.66, -0.34, 0.17, 0.19], [0, 0.63, 0, 0.16, 0.18], [0, 0.65, 0.28, 0.18, 0.22], [0, 0.74, 0.48, 0.12, 0.16]], 8, c, '#f3e8d8'); g.loft([[0, 0.7, -0.44, 0.06], [0, 0.72, -0.66, 0.13], [0, 0.66, -0.94, 0.16], [0, 0.56, -1.16, 0.12]], 7, c).loft([[0, 0.6, -1.09, 0.125], [0, 0.5, -1.32, 0.02]], 7, '#f8f0e4'); return g; },
    head: () => { const g = new Geo(5), c = '#c96a30'; g.loft([[0, -0.03, -0.12, 0.12, 0.13], [0, 0.07, 0.04, 0.17, 0.16], [0, 0.05, 0.2, 0.12, 0.11], [0, 0, 0.4, 0.045, 0.045]], 8, c, '#f8f0e4'); g.ball(0.035, '#1d1a20', 0, 0.02, 0.42, 1); eyes(g, 0.09, 0.1, 0.19, 0.027); for (const k of [-1, 1]) { g.cone(0.075, 0.24, 4, c, k * 0.1, 0.3, 0, [-0.1, 0.5, k * -0.15]); g.cone(0.045, 0.13, 4, '#2c2226', k * 0.108, 0.37, -0.003, [-0.1, 0.5, k * -0.15]); g.cone(0.07, 0.2, 4, '#f8f0e4', k * 0.14, 0, 0.06, [-0.8, 0, k * 1.2]); } return g; },
    leg: () => shank(0.5, 0.062, '#b85e2a', '#2f2529', '#1d181c'), neck: [0, 0.82, 0.5], hips: four(0.11, 0.5, 0.3, -0.32), s: 1.1, gait: 'walk', pace: 1.5, flee: 5.2, stride: 1, graze: 0.25,
  },
  boar: {
    body: () => { const g = new Geo(4), c = '#5e4537'; g.loft([[0, 0.8, -0.72, 0.16, 0.2], [0, 0.86, -0.48, 0.34, 0.37], [0, 0.88, -0.05, 0.37, 0.42], [0, 0.96, 0.32, 0.38, 0.48], [0, 0.9, 0.62, 0.26, 0.34]], 9, c, '#7c6250'); for (let i = 0; i < 9; i++) g.cone(0.06, 0.26, 4, i % 2 ? '#35292a' : '#453434', (i % 2 ? 0.03 : -0.03), 1.4 - Math.abs(i - 2) * 0.035, 0.52 - i * 0.14, [-0.75, 0, 0]); g.loft([[0, 0.96, -0.76, 0.035], [0.04, 0.86, -0.92, 0.025], [0.02, 0.7, -0.93, 0.04]], 5, '#35292a'); return g; },
    head: () => { const g = new Geo(6), c = '#6a4f40'; g.loft([[0, 0.02, -0.14, 0.24, 0.29], [0, 0, 0.14, 0.23, 0.24], [0, -0.1, 0.42, 0.14, 0.14], [0, -0.15, 0.64, 0.1, 0.1]], 8, c, '#80655a'); g.cyl(0.115, 0.115, 0.05, 8, '#a57a70', 0, -0.155, 0.67, [Math.PI / 2, 0, 0]); for (const k of [-1, 1]) { g.box(0.03, 0.04, 0.02, '#3a2628', k * 0.045, -0.15, 0.7); g.loft([[k * 0.12, -0.2, 0.46, 0.04], [k * 0.21, -0.12, 0.54, 0.032], [k * 0.23, 0.04, 0.54, 0.006]], 5, '#f2e8d4'); g.cone(0.1, 0.24, 4, '#4d3a32', k * 0.2, 0.27, -0.02, [-0.3, 0.3, k * -0.5]); } eyes(g, 0.16, 0.05, 0.28, 0.03); return g; },
    leg: () => shank(0.55, 0.1, '#5e4537', '#35292a', '#1f191b'), neck: [0, 0.92, 0.7], hips: four(0.2, 0.55, 0.38, -0.42), s: 1.05, gait: 'walk', pace: 1.1, flee: 4.2, stride: 1, graze: 0.4,
  },
  penguin: {
    body: () => { const g = new Geo(5); g.loft([[0, 0.06, 0, 0.24, 0.2], [0, 0.3, 0.02, 0.36, 0.33], [0, 0.65, 0.02, 0.34, 0.31], [0, 0.98, 0, 0.23, 0.21], [0, 1.14, 0, 0.16, 0.16]], 10, '#2b3040', '#f6f1e6', 0.05); g.cone(0.1, 0.24, 4, '#2b3040', 0, 0.12, -0.28, [-2.2, 0, 0]); g.loft([[0, 0.96, 0.01, 0.238, 0.222], [0, 1.05, 0.005, 0.2, 0.19]], 10, '#2b3040', '#e8b04a', 0.03); for (const k of [-1, 1]) g.loft([[k * 0.21, 0.94, 0, 0.05, 0.1], [k * 0.35, 0.66, 0, 0.04, 0.12], [k * 0.4, 0.38, 0.02, 0.015, 0.04]], 5, '#262b3a'); return g; },
    head: () => { const g = new Geo(6); g.loft([[0, -0.1, 0, 0.17, 0.17], [0, 0.08, 0.01, 0.2, 0.2], [0, 0.22, 0, 0.14, 0.14], [0, 0.28, 0, 0.05]], 9, '#262b3a'); g.cone(0.055, 0.24, 5, '#d98a34', 0, 0.06, 0.28, [Math.PI / 2 + 0.1, 0, 0]); for (const k of [-1, 1]) g.box(0.028, 0.095, 0.09, '#f6f1e6', k * 0.125, 0.08, 0.11, [0, k * 0.8, 0]); eyes(g, 0.12, 0.13, 0.155, 0.025); return g; },
    leg: () => new Geo(7).box(0.16, 0.06, 0.28, '#d98a34', 0, -0.05, 0.08).cyl(0.05, 0.06, 0.1, 5, '#c97a2a', 0, 0, 0), neck: [0, 1.2, 0], hips: [[-0.13, 0.09, 0], [0.13, 0.09, 0]], s: 1.15, gait: 'waddle', pace: 0.55, flee: 1.5, stride: 0.55, graze: 0.15,
  },
  camel: {
    body: () => {
      const g = new Geo(6), c = '#c39a66'; g.loft([[0, 1.75, -1.08, 0.16, 0.2], [0, 1.78, -0.8, 0.4, 0.44], [0, 1.74, -0.2, 0.44, 0.5], [0, 1.78, 0.5, 0.42, 0.52], [0, 1.86, 0.92, 0.26, 0.34]], 9, c, '#dcc09a'); for (const z of [-0.5, 0.42]) { g.loft([[0, 1.95, z, 0.36, 0.42], [0, 2.3, z, 0.27, 0.31], [0, 2.55, z - 0.02, 0.13, 0.15], [0, 2.62, z - 0.03, 0.03]], 8, '#b0854f'); g.lump(0.16, '#8f6a3f', 0, 2.56, z, 0.2, 1, 0.7); }
      // A travelling blanket between the humps.
      g.loft([[-0.52, 1.6, -0.04, 0.24, 0.03], [-0.48, 1.95, -0.04, 0.25, 0.03], [-0.26, 2.22, -0.04, 0.25, 0.04], [0, 2.28, -0.04, 0.25, 0.04], [0.26, 2.22, -0.04, 0.25, 0.04], [0.48, 1.95, -0.04, 0.25, 0.03], [0.52, 1.6, -0.04, 0.24, 0.03]], 6, '#9c3a3a'); for (const k of [-1, 1]) { g.box(0.05, 0.07, 0.48, '#d9b264', k * 0.525, 1.66, -0.04); for (const z of [-0.24, -0.04, 0.16]) g.cone(0.035, 0.13, 4, '#d9b264', k * 0.525, 1.56, z, [Math.PI, 0, 0]); } g.loft([[0, 1.8, -1.1, 0.04], [0, 1.4, -1.22, 0.035], [0, 1.25, -1.2, 0.07]], 5, '#8f6a3f'); return g;
    },
    head: () => { const g = new Geo(7), c = '#c39a66'; g.loft([[0, -0.1, -0.16, 0.22, 0.3], [0, -0.12, 0.3, 0.17, 0.22], [0, 0.2, 0.6, 0.14, 0.17], [0, 0.72, 0.66, 0.125, 0.14]], 8, c); g.loft([[0, 0.78, 0.5, 0.11, 0.12], [0, 0.86, 0.7, 0.15, 0.16], [0, 0.8, 0.98, 0.1, 0.12], [0, 0.72, 1.16, 0.1, 0.1]], 8, c, '#dcc09a'); g.box(0.085, 0.025, 0.03, '#5c4030', 0, 0.69, 1.155); g.lump(0.12, '#8f6a3f', 0, 1.0, 0.62, 0.2, 1, 0.7); eyes(g, 0.13, 0.9, 0.82, 0.035); for (const k of [-1, 1]) g.cone(0.05, 0.16, 4, c, k * 0.13, 1.02, 0.58, [0, 0, k * -0.7]); g.loft([[0, 0.81, 0.9, 0.125, 0.145], [0, 0.79, 0.96, 0.115, 0.135]], 8, '#9c3a3a', '#9c3a3a', 0.03); return g; },
    leg: () => shank(1.45, 0.125, '#b98f5b', '#a87f4e', '#6e5238'), neck: [0, 1.95, 0.95], hips: four(0.26, 1.45, 0.62, -0.68), s: 1.1, gait: 'walk', pace: 0.9, flee: 3, stride: 2.2, graze: 0.45,
  },
  frog: {
    body: () => { const g = new Geo(7), c = '#6b9a48'; g.loft([[0, 0.2, -0.34, 0.1, 0.08], [0, 0.27, -0.16, 0.25, 0.18], [0, 0.34, 0.1, 0.27, 0.2], [0, 0.36, 0.28, 0.23, 0.14], [0, 0.33, 0.4, 0.13, 0.06]], 9, c, '#d3dca4'); g.box(0.36, 0.02, 0.05, '#48703a', 0, 0.33, 0.37, [0, 0, 0]); for (const [x, z] of [[-0.12, -0.05], [0.1, 0.02], [0.02, -0.18], [-0.05, 0.12]]) g.lump(0.05, '#4d7a3a', x, 0.47 - Math.abs(z) * 0.35, z, 0.1, 1, 0.5); for (const k of [-1, 1]) { g.ball(0.085, c, k * 0.14, 0.52, 0.22, 1); g.ball(0.06, '#e8c84a', k * 0.165, 0.54, 0.26, 1); g.ball(0.034, '#17141c', k * 0.18, 0.55, 0.305, 1); g.loft([[k * 0.2, 0.26, 0.2, 0.06], [k * 0.3, 0.14, 0.26, 0.045], [k * 0.27, 0.03, 0.34, 0.04]], 5, c); g.box(0.14, 0.03, 0.13, '#88ac5c', k * 0.28, 0.02, 0.38); } return g; },
    head: () => new Geo(8), leg: () => new Geo(9).loft([[0, 0.04, 0.02, 0.09, 0.12], [0.05, 0.02, 0.2, 0.08, 0.1], [0.07, -0.08, 0.06, 0.055, 0.06], [0.04, -0.15, -0.1, 0.04]], 6, '#5f8c40').box(0.15, 0.03, 0.24, '#88ac5c', 0.06, -0.17, 0.02), neck: [0, 0.4, 0.2], hips: [[-0.23, 0.19, -0.2], [0.23, 0.19, -0.2]], s: 1.15, gait: 'hop', pace: 0.7, flee: 1.5, stride: 0.5, graze: 0,
  },
  rabbit: {
    body: () => { const g = new Geo(8), c = '#b59c82'; g.loft([[0, 0.28, -0.32, 0.1, 0.12], [0, 0.34, -0.16, 0.2, 0.24], [0, 0.34, 0.06, 0.18, 0.21], [0, 0.4, 0.22, 0.12, 0.15]], 8, c, '#efe4d4'); g.ball(0.09, '#fbf6ec', 0, 0.36, -0.38, 1); for (const k of [-1, 1]) g.loft([[k * 0.09, 0.26, 0.16, 0.05], [k * 0.09, 0.06, 0.2, 0.035], [k * 0.09, 0.02, 0.28, 0.03]], 5, '#c8b29a'); return g; },
    head: () => { const g = new Geo(9), c = '#b59c82'; g.loft([[0, -0.02, -0.1, 0.1, 0.11], [0, 0.06, 0.04, 0.14, 0.145], [0, 0.03, 0.18, 0.08, 0.08]], 8, c, '#efe4d4'); g.ball(0.022, '#c98088', 0, 0.045, 0.255); eyes(g, 0.105, 0.09, 0.1, 0.028); for (const k of [-1, 1]) { g.loft([[k * 0.05, 0.16, 0, 0.03, 0.02], [k * 0.08, 0.34, -0.05, 0.055, 0.022], [k * 0.1, 0.52, -0.1, 0.012]], 5, c); g.loft([[k * 0.052, 0.18, 0.02, 0.014, 0.012], [k * 0.08, 0.34, -0.028, 0.03, 0.012], [k * 0.095, 0.46, -0.07, 0.006]], 5, '#dcaaa0'); } return g; },
    leg: () => new Geo(3).loft([[0, 0.12, 0, 0.08, 0.12], [0, 0, 0.02, 0.07, 0.11], [0, -0.12, -0.06, 0.035]], 6, '#a88f76').box(0.075, 0.05, 0.26, '#c8b29a', 0, -0.16, 0.06), neck: [0, 0.5, 0.24], hips: [[-0.15, 0.2, -0.16], [0.15, 0.2, -0.16]], s: 1.15, gait: 'hop', pace: 0.8, flee: 2.3, stride: 0.42, graze: 0.35,
  },
  goose: {
    body: () => { const g = new Geo(31), c = '#e9e4d8'; g.loft([[0, 0.5, -0.5, 0.05, 0.05], [0, 0.46, -0.34, 0.16, 0.15], [0, 0.44, 0, 0.24, 0.23], [0, 0.48, 0.26, 0.17, 0.19], [0, 0.6, 0.36, 0.09, 0.1]], 8, c, '#fbf8f0'); g.cone(0.1, 0.26, 4, '#d4cdbd', 0, 0.55, -0.54, [-1.9, 0, 0]); return g; },
    head: () => { const g = new Geo(32), c = '#f4f0e6'; g.loft([[0, -0.08, -0.06, 0.09, 0.1], [0, 0.16, 0.02, 0.06, 0.065], [0, 0.36, 0, 0.055, 0.06], [0, 0.46, 0.05, 0.08, 0.08], [0, 0.46, 0.15, 0.055, 0.055]], 7, c); g.loft([[0, 0.45, 0.16, 0.045, 0.04], [0, 0.43, 0.3, 0.035, 0.02]], 5, '#e8923a'); eyes(g, 0.065, 0.49, 0.09, 0.018); return g; },
    leg: () => { const g = new Geo(33); g.cyl(0.022, 0.022, 0.24, 5, '#e8923a', 0, -0.1, 0); g.box(0.14, 0.025, 0.16, '#e8923a', 0, -0.22, 0.05); return g; },
    wing: () => new Geo(34).loft([[0, 0, 0.14, 0.03, 0.05], [0.05, -0.05, 0, 0.035, 0.18], [0.04, -0.08, -0.3, 0.025, 0.09], [0.02, -0.02, -0.5, 0.01, 0.02]], 5, '#d9d2c2'), pin: [0.2, 0.56, 0.06],
    neck: [0, 0.62, 0.38], hips: [[-0.1, 0.24, 0], [0.1, 0.24, 0]], s: 1.25, gait: 'waddle', pace: 0.6, flee: 3, stride: 0.5, graze: 1.5,
  },
  duck: {
    body: () => { const g = new Geo(35), c = '#8a6a4a'; g.loft([[0, 0.2, -0.38, 0.05, 0.04], [0, 0.14, -0.24, 0.15, 0.13], [0, 0.12, 0, 0.2, 0.17], [0, 0.15, 0.2, 0.13, 0.13], [0, 0.22, 0.27, 0.06, 0.07]], 8, c, '#d8c6a4'); g.cone(0.07, 0.18, 4, '#f0e8d8', 0, 0.24, -0.4, [-1.1, 0, 0]); return g; },
    head: () => { const g = new Geo(36); g.loft([[0, -0.06, -0.02, 0.06, 0.06], [0, 0.04, 0, 0.055, 0.055]], 7, '#f2ecdf'); g.lump(0.1, '#2f7a55', 0, 0.13, 0.02, 0.03, 1, 1); g.loft([[0, 0.12, 0.09, 0.05, 0.03], [0, 0.1, 0.22, 0.045, 0.014]], 5, '#e8b03a'); eyes(g, 0.075, 0.16, 0.06, 0.017); return g; },
    leg: () => new Geo(37).box(0.02, 0.02, 0.02, '#e8923a', 0, 0.1, 0),
    wing: () => new Geo(38).loft([[0, 0, 0.1, 0.025, 0.04], [0.04, -0.03, 0, 0.03, 0.12], [0.03, -0.03, -0.2, 0.02, 0.06], [0.01, 0.02, -0.33, 0.008, 0.015]], 5, '#6e5238'), pin: [0.165, 0.2, 0.04],
    neck: [0, 0.24, 0.24], hips: [[0, 0, 0]], s: 1.45, gait: 'waddle', pace: 0.7, flee: 3.4, stride: 0.8, graze: 0.4,
  },
  crow: {
    body: () => { const g = new Geo(39), c = '#33313f'; g.loft([[0, 0.26, -0.3, 0.05, 0.03], [0, 0.26, -0.14, 0.1, 0.09], [0, 0.28, 0.04, 0.12, 0.12], [0, 0.34, 0.16, 0.08, 0.09]], 7, c, '#454254'); g.quad([-0.03, 0.28, -0.24], [0.03, 0.28, -0.24], [0.08, 0.22, -0.5], [-0.08, 0.22, -0.5], c); g.quad([-0.08, 0.215, -0.5], [0.08, 0.215, -0.5], [0.03, 0.27, -0.24], [-0.03, 0.27, -0.24], c); return g; },
    head: () => { const g = new Geo(40); g.lump(0.09, '#3a3848', 0, 0.06, 0.03, 0.03, 1, 1); g.cone(0.035, 0.16, 5, '#5a5664', 0, 0.05, 0.16, [Math.PI / 2, 0, 0]); eyes(g, 0.07, 0.09, 0.06, 0.018); return g; },
    leg: () => { const g = new Geo(41); g.cyl(0.012, 0.012, 0.2, 4, '#4a4650', 0, -0.08, 0); g.box(0.05, 0.015, 0.1, '#4a4650', 0, -0.18, 0.02); return g; },
    wing: () => { const g = new Geo(42), c = '#282632'; g.loft([[0, 0, 0.06, 0.02, 0.04], [0.04, -0.04, -0.04, 0.02, 0.1], [0.03, -0.05, -0.24, 0.012, 0.05]], 5, c); return g; }, pin: [0.1, 0.35, 0.08],
    neck: [0, 0.38, 0.18], hips: [[-0.05, 0.19, 0.02], [0.05, 0.19, 0.02]], s: 1.5, gait: 'hop', pace: 0.45, flee: 1.2, stride: 0.26, graze: 1.1,
  },
  hedgehog: {
    body: () => { const g = new Geo(43); g.lump(0.25, '#5d4636', 0, 0.22, -0.03, 0.05, 1, 0.82); g.loft([[0, 0.14, 0.1, 0.15, 0.12], [0, 0.13, 0.24, 0.1, 0.09]], 7, '#c9a47c'); for (let i = 0; i < 46; i++) { const a = i * 2.4, t = (i + 0.5) / 46, y = 1 - t * 1.05, q = Math.sqrt(Math.max(0, 1 - y * y)), x = Math.cos(a) * q, z = Math.sin(a) * q; if (z > 0.72 && y < 0.6) continue; g.cone(0.03, 0.15, 3, i % 3 ? '#7a5e48' : '#d2b48c', x * 0.27, 0.22 + y * 0.22, -0.03 + z * 0.27, [Math.acos(y) * (z < 0 ? -1 : 1) * Math.abs(Math.sin(a)) - 0.25, 0, -x * 1.2]); } return g; },
    head: () => { const g = new Geo(44); g.loft([[0, 0, -0.04, 0.1, 0.09], [0, -0.01, 0.08, 0.065, 0.055], [0, -0.02, 0.18, 0.025, 0.022]], 7, '#d3af86'); g.ball(0.028, '#231d22', 0, -0.01, 0.2, 1); eyes(g, 0.06, 0.035, 0.07, 0.016); for (const k of [-1, 1]) g.ball(0.032, '#b58c66', k * 0.08, 0.07, 0, 0); return g; },
    leg: () => new Geo(45).box(0.06, 0.09, 0.09, '#b58c66', 0, -0.03, 0.01), neck: [0, 0.15, 0.22], hips: four(0.12, 0.08, 0.1), s: 1.4, gait: 'walk', pace: 0.5, flee: 0.5, stride: 0.3, graze: 0.25,
  },
  fish: { body: () => { const g = new Geo(46); g.loft([[0, 0, 0.34, 0.03, 0.03], [0, 0.01, 0.2, 0.06, 0.1], [0, 0, -0.02, 0.07, 0.13], [0, 0, -0.24, 0.03, 0.05]], 6, '#7fa0b4', '#e8eef0'); g.tri([0, 0, -0.22], [0, 0.15, -0.42], [0, -0.13, -0.42], '#e0956a'); g.tri([0, 0, -0.22], [0, -0.13, -0.42], [0, 0.15, -0.42], '#e0956a'); return g; }, head: () => new Geo(1).box(0.01, 0.01, 0.01, '#7fa0b4'), leg: () => new Geo(1).box(0.01, 0.01, 0.01, '#7fa0b4'), neck: [0, 0, 0], hips: [], s: 1.7, gait: 'walk', pace: 1, flee: 1, stride: 1, graze: 0 },
};
const splash = () => { const g = new Geo(47); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.12 + (i % 3) * 0.1; g.lump(0.05 + (i % 3) * 0.015, i % 2 ? '#dff2f4' : '#a8d6dc', Math.cos(a) * d, 0.1 + (i % 4) * 0.09, Math.sin(a) * d, 0.1, 0, 1.3); } return g; };
const SEP: Record<string, number> = { camel: 1.5, deer: 1.15, boar: 1.0, sheep: 0.95, penguin: 0.85, fox: 0.85, rabbit: 0.55, frog: 0.5, goose: 0.6, duck: 0.45, crow: 0.4, hedgehog: 0.4 };
/** Skeleton of an animal: its parts hang from `root` ready to be moved. */
export function animal(kind: string) {
  const k = KIND[kind], root = new THREE.Group(), hull = new THREE.Object3D(), body = part(geo(`a${kind}b`, k.body), hull), head = kind === 'frog' ? new THREE.Object3D() : part(geo(`a${kind}h`, k.head), body, ...k.neck), legs = k.hips.map((h) => part(geo(`a${kind}l`, k.leg), hull, ...h)); root.add(hull); if (kind === 'frog') legs[0].scale.x = -1; const wings = k.wing ? [1, -1].map((e) => { const w = part(geo(`a${kind}w`, k.wing!), body, k.pin![0] * e, k.pin![1], k.pin![2]); w.scale.x = e; w.rotation.order = 'ZYX'; return w; }) : []; return { k, root, hull, body, head, legs, wings };
}
type Creature = ReturnType<typeof animal> & { kind: string; home: P; to: P; wait: number; v: number; scare: number; /** Steps taken, as an angle: it follows the distance covered, so legs never race ahead of the body. */ phase: number; air: number; calm: number; down: number; seed: number; /** Height of a startled hop, seconds left. */ hop?: number; /** Looks around instead of running; a hedgehog rolls up. */ gape?: number; /** Metres above the ground, and where a bird is going to land. */ up?: number; fly?: boolean; pond?: Pond; lead?: Creature; swims?: boolean; wet?: boolean };
const LIVES: Record<Biome, string[]> = { meadow: ['sheep', 'deer', 'rabbit'], autumn: ['boar', 'fox', 'deer'], blossom: ['rabbit', 'deer', 'sheep'], snow: ['penguin', 'penguin', 'fox'], desert: ['camel', 'camel'], swamp: ['frog', 'frog', 'boar'], heath: ['deer', 'sheep', 'rabbit', 'fox'], ash: ['fox', 'boar'] };
/** Small herds that graze, wander and run from people who come close. They have no part in the rules. */
export class Fauna {
  private all: Creature[] = [];
  constructor() {
    const r = rng(404), homes: P[] = [];
    for (let i = 0; i < 1600 && homes.length < 34; i++) {
      const p = { x: (r() - 0.5) * (W - 24), z: (r() - 0.5) * (H - 24) }; if (!open(p) || homes.some((q) => dist(q, p) < 36)) continue; homes.push(p);
      const bm = biomeAt(p), list = LIVES[bm], kind = list[Math.floor(r() * list.length)], sep = SEP[kind] ?? 0.9;
      const count = kind === 'fox' || kind === 'boar' ? 1 : 2 + Math.floor(r() * 2);
      for (let n = 0; n < count; n++) {
        let q: P | null = null;
        for (let t = 0; t < 16; t++) {
          const at = { x: p.x + (r() - 0.5) * 8, z: p.z + (r() - 0.5) * 8 };
          if (!open(at) || biomeAt(at) !== bm) continue;
          if (this.all.some((o) => Math.hypot(o.root.position.x - at.x, o.root.position.z - at.z) < sep + (SEP[o.kind] ?? 0.9))) continue;
          q = at; break;
        }
        if (!q) continue;
        const a = animal(kind);
        a.root.position.set(q.x, height(q.x, q.z), q.z); a.root.rotation.y = r() * 6.28; a.root.scale.setScalar(a.k.s * (0.86 + r() * 0.26));
        crowd.people.add({ root: a.root, side: WILD, tint: 0, ring: null, plain: true });
        this.all.push({ ...a, kind, home: p, to: { ...q }, wait: r() * 6, v: 0, scare: 0, phase: r() * 6, air: -1, calm: r(), down: 0, seed: r() * 40 });
      }
    }
    if (OPEN) this.guests(rng(717));
  }
  private add(kind: string, home: P, q: P, size: number, r: () => number): Creature {
    const a = animal(kind); a.root.position.set(q.x, height(q.x, q.z), q.z); a.root.rotation.y = r() * 6.28; a.root.scale.setScalar(a.k.s * size); crowd.people.add({ root: a.root, side: WILD, tint: 0, ring: null, plain: true });
    const c: Creature = { ...a, kind, home, to: { ...q }, wait: r() * 5, v: 0, scare: 0, phase: r() * 6, air: -1, calm: r(), down: 0, seed: r() * 40 }; this.all.push(c); return c;
  }
  /** Those with a place of their own: frogs and thirsty deer at the ponds, crows at the fields, geese on the banks, ducks with their young on the river, hedgehogs under the trees. */
  private guests(r: () => number) {
    const some = (n: number, gap: number, ok: (p: P) => boolean) => { const out: P[] = []; for (let i = 0; i < 6000 && out.length < n; i++) { const p = { x: (r() - 0.5) * (W - 40), z: (r() - 0.5) * (H - 40) }; if (ok(p) && out.every((q) => dist(q, p) > gap)) out.push(p); } return out; }, near = (p: P, d: number) => { for (let i = 0; i < 12; i++) { const q = { x: p.x + (r() - 0.5) * d, z: p.z + (r() - 0.5) * d }; if (open(q)) return q; } return p; }, mild = (p: P) => !['snow', 'desert'].includes(biomeAt(p)), big = (W * H) / 172800;
    for (const q of ponds()) { const marsh = biomeAt(q) === 'swamp'; for (let i = 0; i < (marsh ? 3 : 1); i++) { const a = r() * 6.28, c = this.add('frog', q, { x: q.x + Math.cos(a) * (q.r + 0.9), z: q.z + Math.sin(a) * (q.r + 0.9) }, 0.62 + r() * 0.2, r); c.pond = q; } if (!marsh) for (let i = 0; i < 2; i++) { const c = this.add('deer', q, rimOf(q, i * 1.1 + 2, 1.7), i ? 0.72 : 1, r); c.pond = q; } }
    for (const f of FIELDS) { const at = { x: f.x + Math.cos(f.rot) * (f.w / 2 + 3.6), z: f.z - Math.sin(f.rot) * (f.w / 2 + 3.6) }; for (let i = 0; i < 4; i++) this.add('crow', at, near(at, 5), 0.9 + r() * 0.2, r); }
    for (const p of some(Math.round(4 * big), 70, (q) => !LAVA && open(q) && mild(q) && bank(q) > 3 && bank(q) < 8)) for (let i = 0; i < 4; i++) this.add('goose', p, near(p, 5), i === 3 ? 0.6 : 0.9 + r() * 0.15, r);
    for (const p of some(Math.round(5 * big), 60, (q) => afloat(q) && mild(q))) { let lead: Creature | undefined; for (let i = 0; i < 4; i++) { const c = this.add('duck', p, { x: p.x - i * 0.7, z: p.z }, i ? 0.5 : 1, r); c.swims = true; c.lead = lead; lead = c; } }
    for (const p of some(Math.round(6 * big), 50, (q) => open(q) && ['autumn', 'meadow', 'heath'].includes(biomeAt(q)) && FORESTS.some((f) => dist(f, q) < f.r + 9 && q.z > f.z + f.r * 0.7))) this.add('hedgehog', p, p, 0.95 + r() * 0.2, r);
    for (let i = 0; i < 2; i++) { const a = animal('fish'), drop = [0, 1].map(() => { const o = new THREE.Group(); part(geo('splash', splash), o); o.visible = false; return o; }); a.root.visible = false; a.root.scale.setScalar(a.k.s); a.root.rotation.order = 'YXZ'; for (const o of [a.root, ...drop]) crowd.people.add({ root: o, side: WILD, tint: 0, ring: null, plain: true }); this.fish.push({ root: a.root, drop, t: -2 - i * 3, x: 0, z: 0, a: 0 }); }
    this.spray = Array.from({ length: 3 }, () => { const o = new THREE.Group(); part(geo('splash', splash), o); o.visible = false; crowd.people.add({ root: o, side: WILD, tint: 0, ring: null, plain: true }); return { o, t: 1 }; });
  }
  private fish: { root: THREE.Object3D; drop: THREE.Object3D[]; t: number; x: number; z: number; a: number }[] = []; private spray: { o: THREE.Object3D; t: number }[] = [];
  /** Water thrown up where something falls in. */
  private plop(x: number, y: number, z: number) { const q = this.spray.reduce((a, b) => (b.t > a.t ? b : a), this.spray[0]); if (q) { q.t = 0; q.o.position.set(x, y, z); } }
  /** Now and then a fish leaps out of the river, where one is looking. */
  private leap(dt: number, view: { x: number; z: number; d: number }) {
    const drops = (o: THREE.Object3D, t: number) => { o.visible = t > 0 && t < 0.6; if (o.visible) { const k = t / 0.6; o.scale.set(0.7 + k * 1.6, Math.max(0.01, Math.sin(k * Math.PI)) * 1.7, 0.7 + k * 1.6); } }; for (const q of this.spray) { q.t += dt; drops(q.o, q.t); }
    for (const f of this.fish) {
      f.t += dt; if (f.t > 1.8) { f.t = -2.5 - Math.random() * 6; f.x = NaN; } if (f.t < 0) { f.root.visible = false; for (const o of f.drop) o.visible = false; continue; }
      if (Number.isNaN(f.x) || f.t <= dt) { let ok = false; if (view.d < 95) for (let i = 0; i < 24 && !ok; i++) { const p = { x: view.x + (Math.random() - 0.5) * view.d * 0.8, z: view.z + (Math.random() - 0.5) * view.d * 0.55 }; if (afloat(p) && afloat({ x: p.x + 1.9, z: p.z })) { f.x = p.x; f.z = p.z; f.a = Math.random() > 0.5 ? 1 : -1; if (f.a < 0) f.x += 1.9; ok = true; } } if (!ok) { f.t = -1; continue; } f.t = dt; for (const [i, o] of f.drop.entries()) o.position.set(f.x + (i ? f.a * 1.9 : 0), POND, f.z); }
      const k = f.t / 0.95; f.root.visible = k < 1; f.root.position.set(f.x + f.a * 1.9 * k, POND - 0.15 + Math.sin(k * Math.PI) * 1.25, f.z); f.root.rotation.set(-Math.cos(k * Math.PI) * 1.05, (f.a * Math.PI) / 2, 0); drops(f.drop[0], f.t); drops(f.drop[1], f.t - 0.9);
    }
  }
  /** Somebody touches the animal at this place: it is startled in its own way. */
  poke(p: P): { kind: string; x: number; z: number } | null {
    let a: Creature | null = null, bd = 2.2; for (const q of this.all) { const d = q.root.visible ? Math.hypot(q.root.position.x - p.x, q.root.position.z - p.z) : 9; if (d < bd) { bd = d; a = q; } } if (!a) return null;
    const at = a.root.position, out = { kind: a.kind, x: at.x, z: at.z }; a.hop = 0.5;
    if (a.kind === 'sheep' || a.kind === 'camel') a.gape = 1.8; else if (a.kind === 'hedgehog') { a.gape = 3.5; a.hop = 0; } else this.startle(a, p); return out;
  }
  private startle(a: Creature, f: P) {
    const p = a.root.position; a.gape = 0;
    if (a.kind === 'frog' && a.pond && !a.wet && !a.pond.dry?.()) { const t = Math.random() * 6.28, d = a.pond.r * 0.45 * Math.random(); a.to = { x: a.pond.x + Math.cos(t) * d, z: a.pond.z + Math.sin(t) * d }; a.scare = 2; a.calm = 0; a.wait = 5 + Math.random() * 5; return; }
    if (a.kind === 'crow') { for (const q of this.all) if (q.kind === 'crow' && !q.fly && dist(q.root.position, p) < 7) { const g = Math.random() * 6.28, l = 9 + Math.random() * 9, to = { x: q.home.x + Math.cos(g) * l, z: q.home.z + Math.sin(g) * l }; q.to = open(to) ? to : { x: q.home.x + Math.random(), z: q.home.z + Math.random() }; q.fly = true; q.up ??= 0; q.scare = 3; q.wait = 3 + Math.random() * 5; } return; }
    const fits = a.swims ? afloat : open; for (const turn of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4]) { const g = Math.atan2(p.x - f.x, p.z - f.z) + turn, l = a.swims ? 6 : 11, q = { x: p.x + Math.sin(g) * l, z: p.z + Math.cos(g) * l }; if (fits(q)) { a.to = q; a.scare = 2; a.wait = 1.5 + Math.random() * 3; if (a.kind === 'goose') a.hop = 0.5; break; } }
  }
  dispose() { const own = new Set<THREE.Object3D>([...this.all.map((a) => a.root), ...this.fish.flatMap((f) => [f.root, ...f.drop]), ...this.spray.map((q) => q.o)]); for (const q of [...crowd.people]) if (own.has(q.root)) crowd.people.delete(q); }
  /** The animal closest to a place, for its voice. */
  nearest(p: P, r: number) { let best: string | null = null, bd = r; for (const a of this.all) { const d = Math.hypot(a.root.position.x - p.x, a.root.position.z - p.z); if (d < bd) { bd = d; best = a.kind; } } return best; }
  update(dt: number, folk: Iterable<P>, view: { x: number; z: number; d: number }, time = 0) {
    const near = [...folk];
    // Nobody stands inside a neighbour.
    if (view.d < 150) for (let i = 0; i < this.all.length; i++) { const a = this.all[i]; if (!a.root.visible || a.fly || a.lead) continue; for (let j = i + 1; j < this.all.length; j++) { const b = this.all[j]; if (!b.root.visible || b.fly || b.lead || a.swims !== b.swims) continue; const A = a.root.position, B = b.root.position, x = A.x - B.x, z = A.z - B.z, R = (girth(a) + girth(b)); if (Math.abs(x) > R || Math.abs(z) > R) continue; const d = Math.hypot(x, z) || 0.01, m = Math.min((R - d) / 2, dt * 1.5); if (m > 0) { A.x += (x / d) * m; A.z += (z / d) * m; B.x -= (x / d) * m; B.z -= (z / d) * m; } } }
    for (const a of this.all) {
      const p = a.root.position; a.root.visible = Math.hypot(p.x - view.x, p.z - view.z) < 45 + view.d * 0.9; if (!a.root.visible) continue;
      if (a.scare < 0.5) { const f = near.find((q) => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 42); if (f) { if (a.kind === 'hedgehog') a.gape = 2.5; else this.startle(a, f); } }
      a.scare = Math.max(0, a.scare - dt); a.gape = Math.max(0, (a.gape ?? 0) - dt); a.hop = Math.max(0, (a.hop ?? 0) - dt);
      if (a.fly) soar(a, dt); else if (a.lead) trail(a, dt); else if (!a.gape) step(a, dt); else a.v = 0;
      if (a.pond && a.kind === 'frog') { const wet = Math.hypot(p.x - a.pond.x, (p.z - a.pond.z) / 0.86) < a.pond.r * 0.94 && a.air < 0 && !a.pond.dry?.(); if (wet && !a.wet) this.plop(p.x, p.y + 0.1, p.z); a.wet = wet; } pose(a, dt, time + a.seed); flourish(a, dt, time + a.seed);
    }
    this.leap(dt, view);
    // Pairwise separation keeps grazing herd members from walking into each other.
    for (let i = 0; i < this.all.length; i++) {
      const a = this.all[i]; if (!a.root.visible || apart(a)) continue;
      const ra = SEP[a.kind] ?? 0.9, A = a.root.position;
      for (let j = i + 1; j < this.all.length; j++) {
        const b = this.all[j]; if (!b.root.visible || apart(b)) continue;
        const B = b.root.position, minD = ra + (SEP[b.kind] ?? 0.9);
        const dx = A.x - B.x, dz = A.z - B.z;
        if (Math.abs(dx) > minD || Math.abs(dz) > minD) continue;
        const d = Math.hypot(dx, dz) || 0.01;
        if (d < minD) {
          const push = Math.min((minD - d) * 0.5, dt * 1.8), nx = dx / d, nz = dz / d;
          const ax = A.x + nx * push, az = A.z + nz * push, bx = B.x - nx * push, bz = B.z - nz * push;
          A.set(ax, height(ax, az), az); B.set(bx, height(bx, bz), bz);
          if (a.v < 0.2) a.to = { x: ax + nx * 0.6, z: az + nz * 0.6 };
          if (b.v < 0.2) b.to = { x: bx - nx * 0.6, z: bz - nz * 0.6 };
        }
      }
    }
  }
}
/** Two dachshunds for every castle. They trot after their king, sit by the fire, wag their tails and enjoy being petted. */
export class Dogs {
  private all: (Creature & { side: number; tail: THREE.Object3D; joy: number; yap: number })[] = []; master: (side: number) => P | null = () => null;
  constructor() {
    for (const side of HOMES.keys()) ['jamnik', 'jamniczka'].forEach((kind, i) => { const a = animal(kind), h = HOMES[side], p = { x: h.x + (i ? 2.6 : -2.6), z: h.z + 1.5 }, c = i ? '#2c2428' : '#b5622e', tail = part(geo(`tail${kind}`, () => new Geo(14).loft([[0, 0, 0, 0.055], [0, 0.12, -0.22, 0.04], [0, 0.34, -0.4, 0.012]], 6, c)), a.body, 0, 0.55, -0.84); a.root.position.set(p.x, height(p.x, p.z), p.z); a.root.scale.setScalar(a.k.s); crowd.people.add({ root: a.root, side: WILD, tint: 0, ring: null, plain: true }); this.all.push({ ...a, tail, side, joy: 0, yap: 0, kind, home: { ...h }, to: { ...p }, wait: 1 + i * 2, v: 0, scare: 0, phase: 0, air: -1, calm: 0, down: 0, seed: i * 7 + side * 3 }); });
  }
  dispose() { for (const a of this.all) for (const q of crowd.people) if (q.root === a.root) crowd.people.delete(q); }
  near(p: P, r = 1.7) { return this.all.find((a) => a.root.visible && Math.hypot(a.root.position.x - p.x, a.root.position.z - p.z) < r) ?? null; }
  /** A happy spin and a hop. */
  pet(p: P): P | null { const a = this.near(p); if (!a) return null; a.joy = 1.6; return { x: a.root.position.x, z: a.root.position.z }; }
  /** Called now and then when one of them, close to the middle of the picture, feels like saying something. */
  onBark: ((at: P) => void) | null = null; private hush = 6;
  update(dt: number, view: { x: number; z: number; d: number }, time: number) {
    if ((this.hush -= dt) < 0) { this.hush = 9 + Math.random() * 16; const near = this.all.filter((a) => a.root.visible && Math.hypot(a.root.position.x - view.x, a.root.position.z - view.z) < 30); if (near.length && view.d < 120) { const a = near[Math.floor(Math.random() * near.length)]; a.yap = 0.7; this.onBark?.({ x: a.root.position.x, z: a.root.position.z }); } }
    // Two long bodies need room: each is a row of three circles, and overlapping ones slide apart.
    for (let i = 0; i < this.all.length; i++) for (let j = i + 1; j < this.all.length; j++) { const p = this.all[i], q = this.all[j]; if (p.side !== q.side) continue; const A = p.root.position, B = q.root.position; if (Math.abs(A.x - B.x) + Math.abs(A.z - B.z) > 5) continue;
      let dx = 0, dz = 0, deep = 0; for (const s of [-0.62, 0, 0.62]) for (const t of [-0.62, 0, 0.62]) { const x = A.x + Math.sin(p.root.rotation.y) * s * p.k.s - B.x - Math.sin(q.root.rotation.y) * t * q.k.s, z = A.z + Math.cos(p.root.rotation.y) * s * p.k.s - B.z - Math.cos(q.root.rotation.y) * t * q.k.s, d = Math.hypot(x, z) || 0.01, over = 0.78 * p.k.s - d; if (over > deep) { deep = over; dx = x / d; dz = z / d; } }
      if (deep > 0) { const m = Math.min(deep / 2, dt * 2.6); A.x += dx * m; A.z += dz * m; B.x -= dx * m; B.z -= dz * m; for (const [a, w] of [[p, 1], [q, -1]] as const) if (a.v < 0.3) { a.to = { x: a.root.position.x + dx * w * 1.1, z: a.root.position.z + dz * w * 1.1 }; a.wait = 3 + Math.random() * 4; } } }
    for (const a of this.all) {
      const p = a.root.position, m = this.master(a.side); if (m) a.home = { x: m.x, z: m.z }; a.root.visible = Math.hypot(p.x - view.x, p.z - view.z) < 45 + view.d * 0.9; const far = Math.hypot(p.x - a.home.x, p.z - a.home.z);
      if (far > 60) { const ox = a.seed % 2 ? 2.6 : -2.6; p.set(a.home.x + ox, height(a.home.x + ox, a.home.z + 1.2), a.home.z + 1.2); a.to = { x: p.x, z: p.z }; } if (far > 6.5 && a.joy <= 0) { a.to = { x: a.home.x - 2.6 - (a.seed % 2) * 1.2, z: a.home.z + 0.4 + (a.seed % 2) * 1.8 }; a.wait = 2 + Math.random() * 3; } a.scare = far > 9 ? 1 : 0;
      if (a.joy > 0) { a.joy -= dt; a.v = 0; a.root.rotation.y += dt * 7; } else { const keep = a.home; a.home = { x: keep.x, z: keep.z }; trot(a, dt); }
      const y = height(p.x, p.z); p.y = y + (a.joy > 0 ? Math.abs(Math.sin(a.joy * 9)) * 0.45 : 0); if (!a.root.visible) continue; pose(a, dt, time + a.seed); a.tail.rotation.y = Math.sin(time * (a.joy > 0 ? 26 : a.v > 0.4 ? 13 : 8) + a.seed) * (a.joy > 0 ? 0.9 : 0.5);
      // Ears and nose up while running; sitting down when there is nothing to do.
      const sit = a.v < 0.1 && a.joy <= 0 && Math.sin(time * 0.21 + a.seed) > 0.1 ? 1 : 0; a.air += ((sit ? -2 : -1) - a.air) * Math.min(1, dt * 4); const k = -1 - a.air; a.hull.rotation.x = -0.32 * k; a.hull.position.y += -0.17 * k; if (k > 0.5) a.head.rotation.x = 0.25 + Math.sin(time * 0.8 + a.seed) * 0.12; if (a.yap > 0) { a.yap -= dt; a.head.rotation.x = -0.25 - Math.abs(Math.sin(a.yap * 14)) * 0.3; }
    }
  }
}
/** Dogs walk where people walk, so they care only about water and walls of the keep. */
function trot(a: Creature, dt: number) {
  const p = a.root.position, dx = a.to.x - p.x, dz = a.to.z - p.z, d = Math.hypot(dx, dz), k = a.k;
  if (d < 0.3) { a.v = Math.max(0, a.v - dt * 6); if ((a.wait -= dt) <= 0) { const g = 1.3 + Math.random() * 3.4, l = 2.6 + Math.random() * 3.6, q = { x: a.home.x + Math.cos(g) * l, z: a.home.z + Math.sin(g) * l }; if (!blocked(q) && bank(q) > 1) a.to = q; a.wait = 2.5 + Math.random() * 6; } return; }
  let e = Math.atan2(dx, dz) - a.root.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); const want = (a.scare > 0 ? k.flee : k.pace) * Math.min(1, 0.3 + d / 1.5) * (Math.abs(e) > 1.2 ? 0.35 : 1); a.v += (want - a.v) * Math.min(1, dt * 4); const m = Math.min(d, a.v * dt); a.root.rotation.y += e * Math.min(1, dt * 7); p.x += (dx / d) * m; p.z += (dz / d) * m; a.phase += (m / k.stride) * Math.PI * 2 * (a.v > 3 ? 0.62 : 1);
}
/** Room an animal takes up, as a radius. */
const girth = (a: Creature) => (a.k.gait === 'walk' && a.kind !== 'hedgehog' ? (a.kind === 'camel' ? 1.5 : a.kind === 'fox' ? 0.6 : 0.95) : a.kind === 'goose' ? 0.5 : 0.36) * a.root.scale.x;
/** A place at the edge of a pond. */
const rimOf = (q: Pond, a: number, out: number): P => ({ x: q.x + Math.cos(a) * (q.r + out), z: q.z + Math.sin(a) * (q.r * 0.86 + out) });
/** Level of the river, and open water away from bridges. */
const POND = -1.2, afloat = (p: P) => !LAVA && bank(p) < -2.1 && Math.abs(p.x) < W / 2 - 8 && Math.abs(p.z) < H / 2 - 8 && BRIDGES.every((b) => dist(b, p) > 7);
/** A bird on its way: up in a moment, straight across, and down again. */
function soar(a: Creature, dt: number) {
  const p = a.root.position, dx = a.to.x - p.x, dz = a.to.z - p.z, d = Math.hypot(dx, dz), m = Math.min(d, 7 * dt); a.up = (a.up ?? 0) + (Math.min(4.2, d * 0.7) - (a.up ?? 0)) * Math.min(1, dt * 3.4); a.v = 0; if (d > 0.3) { p.x += (dx / d) * m; p.z += (dz / d) * m; a.root.rotation.y = Math.atan2(dx, dz); }
  p.y = height(p.x, p.z) + a.up; if (d < 0.35 && a.up < 0.12) { a.fly = false; a.up = 0; a.air = -1; a.calm = 1; p.y = height(p.x, p.z); }
}
/** Ducklings swim in the wake of the one before them. */
function trail(a: Creature, dt: number) {
  const p = a.root.position, l = a.lead!.root.position, h = a.lead!.root.rotation.y, gap = a.lead!.lead ? 0.62 : 0.85, dx = l.x - Math.sin(h) * gap - p.x, dz = l.z - Math.cos(h) * gap - p.z, d = Math.hypot(dx, dz), v = Math.min(4, d * 2.2); a.v = v; if (d > 0.04) { const m = Math.min(d, v * dt); p.x += (dx / d) * m; p.z += (dz / d) * m; let e = (d > 0.25 ? Math.atan2(dx, dz) : h) - a.root.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); a.root.rotation.y += e * Math.min(1, dt * 5); } p.y = POND;
}
/** What `pose` does not know: wings, startled hops, curious looks, spines and wet feet. */
function flourish(a: Creature, dt: number, t: number) {
  const hop = a.hop ?? 0; if (hop > 0) a.hull.position.y += Math.sin((hop / 0.5) * Math.PI) * 0.35; if (a.swims) { a.root.position.y = POND + Math.sin(t * 1.9) * 0.025; a.hull.rotation.z = Math.sin(t * 1.4) * 0.05; }
  if (a.wet) a.hull.position.y -= a.air < 0 ? 0.2 : 0;
  if (a.gape && a.kind !== 'hedgehog') { a.head.rotation.x += (-0.15 - a.head.rotation.x) * Math.min(1, dt * 9); a.head.rotation.y = Math.sin(a.gape * 3.4) * 0.75; }
  if (a.kind === 'hedgehog') { const k = a.gape ? 1 : 0; a.down += (k - a.down) * Math.min(1, dt * 9); a.head.scale.setScalar(1 - a.down * 0.75); a.head.position.z = a.k.neck[2] - a.down * 0.2; a.head.rotation.x = 0; for (const l of a.legs) l.visible = a.down < 0.5; a.body.scale.set(1 + a.down * 0.06, 1 + a.down * 0.16, 1 - a.down * 0.04); a.hull.position.y -= a.down * 0.04; }
  // Folded wings rest along the body; spread ones reach out to the side and beat.
  if (a.wings.length) { const on = a.fly ? 1 : a.scare > 0.4 || hop > 0 ? 0.8 : Math.max(0, Math.sin(t * 0.37) - 0.985) * 50, beat = Math.sin(t * (a.fly ? 17 : 22)); a.wings.forEach((w, i) => { const e = i ? -1 : 1; w.rotation.set(0, e * on * -1.35, e * on * (0.25 + beat * 0.75)); const g = 1 + on * (a.kind === 'crow' ? 1.1 : 0.5); w.scale.set(e * (1 + on * 0.4), 1, g); }); if (a.fly) for (const l of a.legs) l.rotation.x = 1.1; }
}
/** Turns towards the goal and moves on. Those that hop cover ground only while they are in the air. */
function step(a: Creature, dt: number) {
  const p = a.root.position, dx = a.to.x - p.x, dz = a.to.z - p.z, d = Math.hypot(dx, dz), k = a.k, fast = a.scare > 0, was = a.v;
  if (d < 0.35 && a.air < 0) { a.v = Math.max(0, a.v - dt * 4); if ((a.wait -= dt) <= 0) { const g = Math.random() * 6.28, l = Math.random() * 8, q = a.pond ? (a.kind === 'frog' && Math.random() < 0.3 ? { x: a.pond.x + Math.cos(g) * a.pond.r * 0.4, z: a.pond.z + Math.sin(g) * a.pond.r * 0.4 } : rimOf(a.pond, a.kind === 'deer' ? Math.atan2(p.z - a.pond.z, p.x - a.pond.x) + (Math.random() - 0.5) * 1.6 : g, a.kind === 'frog' ? 0.5 + Math.random() * 1.2 : 1.7)) : { x: a.home.x + Math.cos(g) * l * (a.swims ? 1.6 : 1), z: a.home.z + Math.sin(g) * l * (a.swims ? 1.6 : 1) }; if (a.pond || (a.swims ? afloat(q) : open(q) && biomeAt(q) === biomeAt(a.home))) a.to = q; a.wait = (a.swims ? 0.5 : 3) + Math.random() * 8; } if (a.pond && a.kind === 'deer') { let e = Math.atan2(a.pond.x - p.x, a.pond.z - p.z) - a.root.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); a.root.rotation.y += e * Math.min(1, dt * 2.5); } return; }
  let e = Math.atan2(dx, dz) - a.root.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); let m = 0;
  if (k.gait === 'hop') {
    if (a.air < 0) { a.calm -= dt; a.root.rotation.y += e * Math.min(1, dt * 6); if (a.calm <= 0 && Math.abs(e) < 0.7) a.air = 0; a.v = 0; }
    else { a.air += dt / k.stride; m = Math.min(d, ((fast ? k.flee : k.pace) / k.stride) * dt); a.v = 1; if (a.air >= 1) { a.air = -1; a.calm = fast ? 0.12 : 0.5 + Math.random() * 1.6; } }
  } else { const want = (fast ? k.flee : k.pace) * Math.min(1, 0.25 + d / 2) * (Math.abs(e) > 1.2 ? 0.4 : 1); a.v = was + (want - was) * Math.min(1, dt * 2.5); m = Math.min(d, a.v * dt); a.root.rotation.y += e * Math.min(1, dt * (fast ? 5 : 2.6)); }
  if (m > 0) { const q = { x: p.x + (dx / d) * m, z: p.z + (dz / d) * m }; p.set(q.x, height(q.x, q.z), q.z); a.phase += (m / k.stride) * Math.PI * 2 * (k.gait === 'walk' && a.v > k.pace * 1.6 ? 0.62 : 1); }
}
function pose(a: Creature, dt: number, t: number) {
  const { k, hull, body, head, legs } = a, on = Math.min(1, a.v / (k.pace * 0.6)), s = Math.sin(a.phase), soft = Math.min(1, dt * 3);
  // Resting animals lower their heads for a while, then look around.
  const rest = on < 0.2 && a.scare <= 0, eat = rest && Math.sin(t * 0.33) > -0.25 ? 1 : 0; a.down += (eat - a.down) * soft; head.rotation.x = a.down * k.graze + (rest ? Math.sin(t * 3.1) * 0.05 * a.down : s * 0.05 * on); head.rotation.y += ((rest && !eat ? Math.sin(t * 0.9) * 0.6 : 0) - head.rotation.y) * soft;
  if (k.gait === 'hop') { const h = a.air >= 0 ? a.air : 0, up = Math.sin(h * Math.PI), fly = a.air >= 0 ? 1 : 0; hull.position.y = up * (a.scare > 0 ? 0.62 : 0.34); hull.rotation.x = fly * (h - 0.42) * 0.75; for (const l of legs) l.rotation.x = up * 1.15; body.scale.y = 1 - (a.air < 0 && a.calm < 0.12 ? 0.08 : 0) + Math.sin(t * 2.4) * 0.012; return; }
  if (k.gait === 'waddle') { hull.rotation.z = s * 0.14 * on; hull.position.y = Math.abs(s) * 0.03 * on; legs.forEach((l, i) => { l.position.z = (i ? s : -s) * 0.1 * on; }); return; }
  // A calm walk moves the legs crosswise; a run gathers the front and the back pair into a bound.
  const run = Math.max(0, Math.min(1, (a.v / k.pace - 1.6) / 1.2)), swing = (0.42 + run * 0.35) * on; legs.forEach((l, i) => { const cross = Math.sin(a.phase + (i === 0 || i === 3 ? 0 : Math.PI)), pair = Math.sin(a.phase + (i < 2 ? 0 : 2.3) + (i % 2) * 0.35); l.rotation.x = (cross * (1 - run) + pair * run) * swing; });
  hull.position.y = Math.abs(s) * 0.035 * on * (1 - run) + run * Math.max(0, s) * 0.3; hull.rotation.x = run * Math.cos(a.phase) * -0.13; body.scale.y = 1 + Math.sin(t * 1.7) * 0.008;
}
/** Swimmers, birds in the air and frogs at a pond mind their own places. */
const apart = (a: Creature) => !!(a.swims || a.fly || a.lead || a.kind === 'fish' || (a.kind === 'frog' && a.pond));
const open = (p: P) => !solid(p) && HAMLETS.every((h, i) => dist(h, p) > VILLAGE_R[i] + 2) && CASTLES.every((c) => dist(c, p) > (OPEN ? 50 : 20)) && PACKS.every((c) => dist(c, p) > 9) && ROCKS.every((q) => dist(q, p) > 8.5) && bank(p) > 2.5 && roadDist(p) > 3 && FIELDS.every((q) => !inSite(q, p, 1)) && ponds().every((q) => dist(q, p) > q.r + 1) && Math.abs(p.x) < W / 2 - 4 && Math.abs(p.z) < H / 2 - 4 && FORESTS.every((f) => dist(f, p) > f.r + 1);
export { geo as wildGeo, part as wildPart };
