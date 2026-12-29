import * as THREE from 'three';
import { beside } from './drifts.ts';
import { pastureSites } from './pastureSites.ts';
import { MAP, OPEN, BRIDGES, FIELDS, HAMLETS, CASTLES, PACKS, ROADS, FORESTS, OUTCROPS, VILLAGE_R, H, W, bank, biomeAt, dist, inSite, onBridge, roadDist, solid, type Biome } from '../../../shared/map.ts';
import type { Blow, Goods, Mode, P, Role } from '../../../shared/types.ts';
import { WILD, crowd } from './crowd.ts';
export { WILD };
import { C, Geo, rng } from './geo.ts';
import { Pelt } from './pelt.ts';
import { GRAZERS, WAYS, bites, cues, habit, settle, tug, type HabitName } from './habits.ts';
import { CALLS, FEET, STEPS, belled, footfalls, mute, pause, singer, type Slot } from './noises.ts';
import { ponds, type Pond } from '../../../shared/relief.ts';
import { height } from './terrain.ts';

/** Creatures that belong to nobody. `crowd` draws them with its third, neutral material. */
const cache = new Map<string, THREE.BufferGeometry>(), geo = (k: string, f: () => Geo) => { let g = cache.get(k); if (!g) cache.set(k, (g = f().build())); return g; };
const part = (g: THREE.BufferGeometry, to: THREE.Object3D, x = 0, y = 0, z = 0) => { const m = new THREE.Object3D(); m.userData.geo = g; m.position.set(x, y, z); to.add(m); return m; };

type Fur = { fur: string; back: string; belly: string; eye: string };
const COAT: Record<Biome, Fur> = {
  meadow: { fur: '#7d8190', back: '#565a6a', belly: '#c4c4c8', eye: '#ffd24a' }, autumn: { fur: '#8a7a70', back: '#5c4c48', belly: '#cdbfae', eye: '#ffd24a' }, blossom: { fur: '#7d8190', back: '#565a6a', belly: '#c4c4c8', eye: '#ffd24a' },
  snow: { fur: '#e9eef6', back: '#b8c6d8', belly: '#ffffff', eye: '#5ad0ff' }, desert: { fur: '#d9a868', back: '#a87440', belly: '#f0dcb4', eye: '#ff7a3a' }, swamp: { fur: '#5f6e58', back: '#3e4a40', belly: '#93a07c', eye: '#b6ff5a' }, heath: { fur: '#5b5866', back: '#35333f', belly: '#a39aa6', eye: '#e0a0ff' },
};
const wolfBody = (c: Fur) => {
  const g = new Pelt(5); g.loft([[0, 1.12, -0.86, 0.13, 0.16], [0, 1.14, -0.62, 0.27, 0.32], [0, 1.1, -0.2, 0.25, 0.29], [0, 1.08, 0.2, 0.32, 0.4], [0, 1.14, 0.55, 0.34, 0.45], [0, 1.24, 0.86, 0.22, 0.29]], 9, c.fur, c.belly);
  // Dark saddle, a thick ruff and hackles along the spine.
  g.loft([[0, 1.37, -0.78, 0.13, 0.1], [0, 1.4, -0.3, 0.2, 0.1], [0, 1.47, 0.2, 0.24, 0.12], [0, 1.54, 0.58, 0.22, 0.13], [0, 1.52, 0.8, 0.1, 0.08]], 7, c.back);
  for (let i = 0; i < 13; i++) { const a = (i / 13) * 6.283; g.cone(0.14, 0.46, 7, i % 2 ? c.fur : c.back, Math.sin(a) * 0.29, 1.22 + Math.cos(a) * 0.33, 0.6, [-1.15, 0, -a * 0.6]); }
  for (let i = 0; i < 6; i++) g.cone(0.08, 0.32, 4, c.back, (i % 2 ? 0.05 : -0.05), 1.6 - i * 0.035, 0.66 - i * 0.26, [-0.95, 0, 0]);
  g.loft([[0, 1.2, -0.72, 0.09], [0, 1.12, -1.0, 0.16], [0, 0.92, -1.3, 0.19], [0, 0.72, -1.52, 0.12]], 6, c.back).loft([[0, 0.78, -1.46, 0.125], [0, 0.6, -1.66, 0.02]], 6, c.belly); return g;
};
const wolfHead = (c: Fur) => {
  const g = new Pelt(6); g.loft([[0, -0.08, -0.2, 0.2, 0.24], [0, 0.08, 0.02, 0.28, 0.29], [0, 0.12, 0.26, 0.27, 0.25], [0, 0.07, 0.42, 0.17, 0.17], [0, 0.03, 0.74, 0.085, 0.085]], 8, c.fur, c.belly);
  g.box(0.17, 0.06, 0.34, c.back, 0, 0.17, 0.58, [0.12, 0, 0]); g.box(0.2, 0.07, 0.42, c.belly, 0, -0.13, 0.5, [0.22, 0, 0]); g.box(0.15, 0.05, 0.34, '#7a3038', 0, -0.07, 0.52, [0.12, 0, 0]); g.ball(0.07, '#1d1a24', 0, 0.09, 0.79, 1);
  for (const k of [-1, 1]) { g.cone(0.12, 0.36, 4, c.back, k * 0.17, 0.44, 0.02, [-0.12, 0.4, k * -0.14]); g.cone(0.065, 0.22, 4, c.belly, k * 0.165, 0.42, 0.07, [-0.12, 0.4, k * -0.14]); g.box(0.085, 0.05, 0.05, c.eye, k * 0.15, 0.2, 0.4, [0, k * 0.5, k * 0.35]); g.box(0.15, 0.05, 0.08, c.back, k * 0.15, 0.255, 0.38, [0, k * 0.4, k * 0.4]); g.loft([[k * 0.17, 0.08, 0.16, 0.05, 0.08], [k * 0.27, 0.0, 0.02, 0.06, 0.1], [k * 0.31, -0.08, -0.16, 0.008]], 6, c.belly); for (const z of [0.68, 0.56]) g.cone(0.025, 0.1, 4, '#fff6e6', k * 0.075, -0.05, z, [Math.PI, 0, 0]); } return g;
};
/** Lions of the desert: round ears, a great mane and a tuft on the tail. */
const lionBody = () => {
  const g = new Pelt(5), c = '#d3a058', b = '#ecd6a8', m = '#8f5426'; g.loft([[0, 1.1, -0.86, 0.14, 0.17], [0, 1.12, -0.6, 0.29, 0.34], [0, 1.06, -0.15, 0.27, 0.31], [0, 1.08, 0.25, 0.33, 0.4], [0, 1.16, 0.6, 0.35, 0.44], [0, 1.24, 0.88, 0.22, 0.28]], 9, c, b);
  for (let k = 0; k < 2; k++) for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283 + k * 0.26; g.cone(0.16, 0.56, 4, i % 2 ? m : '#a8682f', Math.sin(a) * (0.32 + k * 0.05), 1.24 + Math.cos(a) * (0.36 + k * 0.05), 0.72 - k * 0.22, [-1.25, 0, -a * 0.6]); }
  g.loft([[0, 1.16, -0.8, 0.07], [0, 0.9, -1.2, 0.05], [0, 0.62, -1.45, 0.045], [0, 0.66, -1.7, 0.04]], 6, c); g.lump(0.14, m, 0, 0.68, -1.78, 0.15, 1); return g;
};
const lionHead = () => {
  const g = new Pelt(6), c = '#d3a058', b = '#f0dcb0', m = '#8f5426'; for (let k = 0; k < 2; k++) for (let i = 0; i < 13; i++) { const a = (i / 13) * 6.283 + k * 0.24; g.cone(0.15, 0.5, 4, (i + k) % 2 ? m : '#a8682f', Math.sin(a) * 0.3, 0.1 + Math.cos(a) * 0.32, -0.02 - k * 0.14, [Math.cos(a) * -0.5, 0, -a]); }
  g.loft([[0, 0, -0.18, 0.22, 0.25], [0, 0.1, 0.04, 0.28, 0.29], [0, 0.1, 0.28, 0.25, 0.23], [0, 0.03, 0.46, 0.17, 0.16], [0, 0, 0.64, 0.13, 0.12]], 8, c, b); g.box(0.17, 0.09, 0.06, '#4a2a22', 0, 0.09, 0.66); g.box(0.24, 0.08, 0.2, b, 0, -0.12, 0.54);
  for (const k of [-1, 1]) { g.ball(0.1, c, k * 0.23, 0.38, 0.06, 1); g.ball(0.055, m, k * 0.23, 0.38, 0.13, 1); g.box(0.075, 0.06, 0.05, '#ffb52e', k * 0.13, 0.19, 0.42); g.box(0.13, 0.04, 0.07, m, k * 0.13, 0.245, 0.41, [0, 0, k * 0.3]); } return g;
};
const beastLimb = (c: Fur) => limb(0.76, 0.105, c.fur, c.belly, '#4a4450', true);

type Hide = { skin: string; dark: string; light: string; moss: string; eye: string };
const HIDE: Record<Biome, Hide> = {
  meadow: { skin: '#8b8f86', dark: '#62665f', light: '#aeb2a6', moss: '#7fa04c', eye: '#ffb02e' }, autumn: { skin: '#94806e', dark: '#665548', light: '#b8a48e', moss: '#c0803a', eye: '#ffb02e' }, blossom: { skin: '#8b8f86', dark: '#62665f', light: '#aeb2a6', moss: '#e09ab8', eye: '#ffb02e' },
  snow: { skin: '#cfe0f2', dark: '#8fb0d4', light: '#f6fbff', moss: '#ffffff', eye: '#39b8ff' }, desert: { skin: '#d8a866', dark: '#a87642', light: '#efcf98', moss: '#c98a4a', eye: '#ff5a2e' }, swamp: { skin: '#6f8464', dark: '#48583f', light: '#94a87e', moss: '#a4c653', eye: '#d6ff4a' }, heath: { skin: '#8a8492', dark: '#5e5868', light: '#b0a9b6', moss: '#a878a8', eye: '#ffb02e' },
};
const trollBody = (c: Hide) => { const g = new Geo(11); g.lump(1.35, c.skin, 0, 3.1, 0, 0.12, 2, 0.95, 0.08, true); g.lump(1.05, c.skin, 0, 2.05, 0.05, 0.1, 1, 0.8); g.lump(0.75, c.light, 0, 2.55, 0.72, 0.08, 1, 1.05); for (const k of [-1, 1]) { g.lump(0.7, c.dark, k * 1.25, 3.75, -0.1, 0.16, 1, 0.85); g.lump(0.34, c.moss, k * 1.3, 4.25, -0.15, 0.2, 1, 0.6); } for (let i = 0; i < 5; i++) g.cone(0.3 - i * 0.02, 0.85, 5, i % 2 ? c.dark : c.light, (i % 2 ? 0.25 : -0.2), 4.15 - i * 0.55, -1.05 - (i === 2 ? 0.2 : 0), [-0.9 - i * 0.12, 0, 0]); g.cyl(1.02, 1.15, 0.55, 9, '#6a4c3e', 0, 1.62, 0.02); for (let i = 0; i < 8; i++) { const a = i * 0.785; g.box(0.42, 0.6, 0.1, i % 2 ? '#7d5a44' : '#5c4234', Math.sin(a) * 1.08, 1.3, Math.cos(a) * 1.08, [0, a, 0]); } g.ball(0.22, '#f0e6d2', 0, 1.6, 1.12, 1); for (const k of [-1, 1]) g.box(0.07, 0.08, 0.06, '#2b2630', k * 0.09, 1.62, 1.32); g.box(0.16, 0.05, 0.05, '#2b2630', 0, 1.47, 1.3);
  // Scars, a navel and a string of teeth.
  g.box(0.12, 0.08, 0.06, c.dark, 0, 2.35, 1.4); for (const [x, y, a] of [[-0.55, 3.35, 0.5], [-0.42, 3.22, 0.5], [0.62, 2.95, -0.7]]) g.box(0.06, 0.5, 0.05, c.dark, x, y, 1.14, [-0.25, x * 0.4, a]); for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.24; g.cone(0.07, 0.3, 4, '#f0e6d2', Math.sin(a) * 1.1, 3.72 - Math.cos(a) * 0.42 + Math.abs(a) * 0.12, 0.42 + Math.cos(a) * 0.72, [Math.PI, 0, 0]); } return g; };
const trollHead = (c: Hide) => { const g = new Geo(12); g.lump(0.74, c.skin, 0, 0.3, 0.1, 0.08, 1, 0.92); g.box(1.12, 0.26, 0.42, c.dark, 0, 0.55, 0.52, [0.12, 0, 0]); g.box(0.9, 0.42, 0.5, c.light, 0, -0.1, 0.5); g.cone(0.17, 0.42, 5, c.dark, 0, 0.3, 0.86, [0.5, 0, 0]); for (const k of [-1, 1]) { g.box(0.2, 0.13, 0.1, c.eye, k * 0.3, 0.4, 0.74); g.cone(0.11, 0.46, 5, '#fff6e0', k * 0.32, 0.18, 0.74); g.cone(0.2, 0.75, 5, '#efe4cc', k * 0.62, 0.78, 0, [0, 0, k * -0.75]); g.cone(0.16, 0.5, 4, c.skin, k * 0.82, 0.3, 0, [0, 0, k * -1.5]); } g.lump(0.4, c.moss, 0, 0.82, -0.1, 0.2, 1, 0.5); g.box(0.56, 0.07, 0.08, '#3a2430', 0, 0.02, 0.76); for (const k of [-1, 0, 1]) g.box(0.09, 0.08, 0.07, '#efe4cc', k * 0.15, 0.05, 0.78); for (const k of [-1, 1]) { g.box(0.07, 0.07, 0.06, c.dark, k * 0.07, 0.2, 1.02); g.box(0.34, 0.1, 0.16, c.dark, k * 0.3, 0.53, 0.72, [0.2, 0, k * 0.28]); g.lump(0.17, c.light, k * 0.46, 0.14, 0.52, 0.08, 1, 0.8); } return g; };
const trollArm = (c: Hide, club: boolean) => { const g = new Geo(13); g.lump(0.45, c.skin, 0, -0.55, 0, 0.1, 1, 1.5); g.lump(0.5, c.dark, 0.05, -1.55, 0.2, 0.12, 1, 1.35); g.lump(0.4, c.skin, 0.05, -2.2, 0.35, 0.1, 1, 0.85); for (let i = 0; i < 3; i++) g.loft([[-0.16 + i * 0.2, -2.32, 0.56, 0.11], [-0.18 + i * 0.22, -2.52, 0.66, 0.1], [-0.17 + i * 0.21, -2.66, 0.56, 0.06]], 5, c.light); g.cyl(0.4, 0.44, 0.2, 8, '#6a4c3e', 0.05, -1.95, 0.28, [-0.2, 0, 0]); if (club) { g.cyl(0.42, 0.16, 3, 7, C.timber, 0.05, -2.1, 1.7, [Math.PI / 2 - 0.15, 0, 0]); for (let i = 0; i < 7; i++) { const a = i * 0.9; g.cone(0.11, 0.42, 4, '#d8dce6', 0.05 + Math.cos(a) * 0.45, -1.92 + Math.sin(a) * 0.45, 2.3 + (i % 3) * 0.3, [0, 0, a - 1.57]); } } return g; };
const trollLeg = (c: Hide) => new Geo(14).lump(0.48, c.skin, 0, -0.45, 0, 0.1, 1, 1.4).lump(0.5, c.dark, 0, -1.15, 0.16, 0.12, 1, 0.65).lump(0.16, c.light, -0.26, -1.28, 0.6, 0.08, 1, 0.8).lump(0.18, c.light, 0, -1.28, 0.68, 0.08, 1, 0.8).lump(0.16, c.light, 0.26, -1.28, 0.6, 0.08, 1, 0.8);

/** Wolf or troll. Has the same handles as `Figure`, so that a match treats both alike. */
export class Beast {
  root = new THREE.Group(); private hull = new THREE.Group(); private head: THREE.Object3D; private legs: THREE.Object3D[] = []; private shins: THREE.Object3D[] = []; private arms: THREE.Object3D[] = [];
  heading = 0; moving = 0; mode: Mode = 'idle'; masked = false; fall = -1; own = false; load: Goods | null = null; tint = 0; ring: { size: number; color: THREE.Color; on?: boolean } | null = null; readonly side = WILD; readonly big: boolean;
  role: Role | null; private phase = Math.random() * 6; private blow: { wind: number; t: number } | null = null; private blows = 0; private guard = 0; private floor = 0; private hips = [0.52, 0.52, -0.5, -0.5]; private to = new THREE.Vector3(); private hurt = 0; private back = new THREE.Vector2();
  constructor(role: 'wolf' | 'troll', at: P) {
    this.root.rotation.order = 'YXZ'; this.role = role; this.big = role === 'troll'; const b = biomeAt(at); this.root.add(this.hull);
    if (this.big) {
      const c = HIDE[b]; part(geo(`tb${b}`, () => trollBody(c)), this.hull); this.head = part(geo(`th${b}`, () => trollHead(c)), this.hull, 0, 4.25, 0.55);
      for (const k of [-1, 1]) { this.arms.push(part(geo(`ta${b}${k}`, () => trollArm(c, k > 0)), this.hull, k * 1.45, 3.75, 0.1)); this.legs.push(part(geo(`tl${b}`, () => trollLeg(c)), this.root, k * 0.62, 1.45, 0)); } this.root.scale.setScalar(1.2);
    } else {
      const c = COAT[b]; part(geo(`wb${b}`, () => (b === 'desert' ? lionBody() : wolfBody(c))), this.hull); this.head = part(geo(`wh${b}`, () => (b === 'desert' ? lionHead() : wolfHead(c))), this.hull, 0, 1.42, 0.75);
      for (const [x, z] of [[-0.24, 0.52], [0.24, 0.52], [-0.24, -0.5], [0.24, -0.5]]) { const l = beastLimb(c), hind = z < 0, up = part(geo(`wl${b}${hind}`, () => l.leg(hind)), this.root, x, 0.76, z); this.legs.push(up); this.shins.push(part(geo(`ws${b}${hind}`, () => l.shin!(hind)), up, ...l.knee!(hind))); } this.root.scale.setScalar(1.35);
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
      this.shins.forEach((l, i) => { l.rotation.x = run ? Math.max(0, -Math.cos(this.phase + (i < 2 ? 0 : 2.3) + (i % 2) * 0.4)) * (i < 2 ? 1.2 : 0.8) * run : out * 0.5 + up * 0.25; });
      this.legs.forEach((l, i) => { const front = i < 2; l.rotation.x = run ? Math.sin(this.phase + (front ? 0 : 2.3) + (i % 2) * 0.4) * 0.8 * run : (front ? -1 : 1) * out * 0.95 + (front ? -0.12 : 0.14) * g; l.position.y = 0.76 + out * 0.2 + (run ? Math.max(0, s) * 0.12 * run : 0); l.position.z = this.hips[i] + out * 0.8 - up * 0.25; });
    }
    if (this.hurt > 0) { this.root.position.x += this.back.x * this.hurt * 0.4; this.root.position.z += this.back.y * this.hurt * 0.4; }
    if (this.fall >= 0) { if (!this.fall) this.floor = this.root.position.y; this.fall += dt; const k = Math.min(1, this.fall / (this.big ? 0.9 : 0.5)); this.root.rotation.z = k * k * 1.5; this.root.position.y = this.floor + Math.sin(k * Math.PI) * 0.4 + (this.big ? k * 0.9 : k * 0.25) - Math.max(0, this.fall - 2) * (this.big ? 3 : 1.6); this.legs.forEach((l, i) => { l.rotation.x += ((i % 2 ? 0.5 : -0.3) - l.rotation.x) * k; }); }
  }
}

// ---------- harmless animals ----------
/** How an animal is put together: a body, a head on its neck, and legs that swing from the hips. */
interface Kind {
  body: () => Geo; head: () => Geo; leg: (hind: boolean) => Geo; neck: [number, number, number]; hips: [number, number, number][]; s: number; gait: 'walk' | 'hop' | 'waddle';
  /** The leg below the knee or the hock, and where it is hinged. */ shin?: (hind: boolean) => Geo; knee?: (hind: boolean) => [number, number, number]; /** From the hip to the ground. */ reach?: number;
  /** The ear on the side where x grows, hinged at its root, and where it sits on the head. */ ear?: () => Geo; lobe?: [number, number, number];
  /** A right wing hinged at its root, and where it is fastened. */ wing?: () => Geo; pin?: [number, number, number];
  /** A tail that swings, hinged at the back. */ tail?: () => Geo; dock?: [number, number, number];
  /** Metres per second: calm and frightened. For those that hop: metres per hop. */ pace: number; flee: number; /** Metres per full stride, or seconds in the air. */ stride: number; graze: number;
}
const four = (x: number, y: number, z: number, z2 = -z): [number, number, number][] => [[-x, y, z], [x, y, z], [-x, y, z2], [x, y, z2]];
const eyes = (g: Geo, x: number, y: number, z: number, r = 0.045) => { for (const k of [-1, 1]) { g.ball(r, '#17141c', k * x, y, z, 1); g.ball(r * 0.36, '#ffffff', k * (x + r * 0.55), y + r * 0.5, z + r * 0.5); } };
/**
 * A leg in two pieces: a muscled thigh and a thin shank with a hoof or a paw. In front it bends at the knee; behind it runs back to the
 * hock and down from there, as with every animal that walks on its toes.
 */
const limb = (h: number, w: number, c: string, low: string, foot: string, paw = false, thigh = 1): Pick<Kind, 'leg' | 'shin' | 'knee' | 'reach'> => {
  const knee = (hind: boolean): [number, number, number] => hind ? [0, -h * 0.5, -h * 0.115] : [0, -h * 0.52, 0.01];
  return { reach: h, knee,
    leg: (hind) => { const [, y, z] = knee(hind), g = new Pelt(3); return hind
      ? g.loft([[0, w * 2.1, 0, w * 0.6 * thigh, w * 1.2 * thigh], [0, w * 0.9, w * 0.2, w * 1.1 * thigh, w * 2 * thigh], [0, y * 0.3, w * 0.35, w * 1.18 * thigh, w * 1.95 * thigh], [0, y * 0.68, z * 0.35, w * 0.8, w * 1.12], [0, y, z, w * 0.52, w * 0.68]], 8, c)
      : g.loft([[0, w * 2, 0, w * 0.55 * thigh, w * 0.95 * thigh], [0, w * 0.7, 0, w * 1.03 * thigh, w * 1.55 * thigh], [0, y * 0.38, 0, w * 0.98 * thigh, w * 1.25 * thigh], [0, y * 0.75, 0.004, w * 0.66, w * 0.78], [0, y, 0.01, w * 0.6, w * 0.66]], 8, c); },
    shin: (hind) => { const [, y, z] = knee(hind), g = new Pelt(4), l = h + y, f = -z * 0.35, up: number[][] = [[0, w * 0.35, 0, w * 0.5, w * 0.56], [0, 0, 0, w * 0.61, w * 0.7], [0, -l * 0.24, f * 0.2, w * 0.44, w * 0.5], [0, -l * 0.62, f * 0.7, w * 0.41, w * 0.46]];
      if (!paw) return g.loft([...up, [0, -l + w * 1.35, f, w * 0.52, w * 0.58], [0, -l + w * 0.8, f + w * 0.12, w * 0.5, w * 0.56]], 8, c).dab(low, 0, -l, f, l * 0.86).loft([[0, -l + w * 1.02, f + w * 0.1, w * 0.64, w * 0.72], [0, -l + w * 0.6, f + w * 0.26, w * 0.7, w * 0.84], [0, -l + w * 0.42, f + w * 0.36, w * 0.75, w * 0.94]], 8, foot);
      return g.loft([...up, [0, -l + w * 0.8, f, w * 0.5, w * 0.55]], 8, c).dab(low, 0, -l, f, l * 0.86).loft([[0, -l + w * 0.62, f - w * 0.3, w * 0.55, w * 0.55], [0, -l + w * 0.6, f + w * 0.35, w * 0.78, w * 0.58], [0, -l + w * 0.45, f + w * 1.05, w * 0.64, w * 0.4]], 8, foot); } };
};
/** A leaf-shaped ear that points along x, cupped towards the front. */
const leaf = (l: number, w: number, c: string, inner: string, droop = 0, up = 0) => new Pelt(9).loft([[0, 0, 0, w * 0.42, 0.028], [l * 0.35, up * 0.4 - droop * 0.25, 0, w, 0.026], [l * 0.75, up * 0.8 - droop * 0.7, 0, w * 0.72, 0.02], [l, up - droop, 0, w * 0.16, 0.012]], 7, c).loft([[l * 0.12, up * 0.12 - droop * 0.06, 0.02, w * 0.25, 0.012], [l * 0.4, up * 0.45 - droop * 0.28, 0.024, w * 0.6, 0.012], [l * 0.8, up * 0.84 - droop * 0.75, 0.016, w * 0.32, 0.008]], 6, inner);
/** An ear that stands up. */
const tine = (h: number, w: number, c: string, inner: string, out = 0.12, back = 0) => new Pelt(9).loft([[0, -h * 0.08, 0, w * 0.8, w * 0.45], [out * 0.35, h * 0.35, -back * 0.3, w, w * 0.34], [out * 0.75, h * 0.72, -back * 0.7, w * 0.62, w * 0.22], [out, h, -back, w * 0.1, w * 0.08]], 7, c).loft([[out * 0.12, h * 0.08, w * 0.24, w * 0.4, w * 0.14], [out * 0.35, h * 0.36, w * 0.2 - back * 0.3, w * 0.66, w * 0.14], [out * 0.78, h * 0.76, w * 0.1 - back * 0.72, w * 0.26, w * 0.1]], 6, inner);
/** A tail that hangs from its root and ends in a tuft. */
const cord = (l: number, w: number, c: string, tuft: string, t = 0.5) => new Pelt(8).loft([[0, 0.03, 0.05, w], [0, -l * 0.2, -0.09, w * 0.8], [0, -l * 0.75, -0.08, w * 0.55]], 6, c).loft([[0, -l * 0.7, -0.08, w * 0.6], [0, -l * 0.88, -0.09, w * (1 + t * 2)], [0, -l * 1.12, -0.07, w * 0.3]], 6, tuft);
/** Tall birds on thin legs: storks and herons. */
const wader = (c: string, dark: string, beak: string, legs: string, crest: boolean, seed: number): Kind => ({
  body: () => { const g = new Pelt(seed); g.loft([[0, 1.05, -0.56, 0.05, 0.04], [0, 1.02, -0.36, 0.15, 0.13], [0, 1.04, 0, 0.21, 0.21], [0, 1.14, 0.24, 0.15, 0.17], [0, 1.24, 0.34, 0.08, 0.09]], 8, c, '#fbf9f2'); for (const k of [-1, 0, 1]) g.loft([[k * 0.05, 1.07, -0.42, 0.06, 0.03], [k * 0.08, 0.99, -0.72, 0.03, 0.012]], 4, dark); return g; },
  head: () => { const g = new Pelt(seed + 1); g.loft([[0, -0.02, -0.02, 0.07, 0.075], [0, 0.14, 0.08, 0.058, 0.063], [0, 0.36, 0.05, 0.048, 0.052], [0, 0.52, 0.07, 0.055, 0.055]], 7, c, '#fbf9f2'); g.loft([[0, 0.54, 0, 0.055, 0.05], [0, 0.57, 0.09, 0.085, 0.085], [0, 0.56, 0.19, 0.05, 0.05]], 7, c); g.loft([[0, 0.565, 0.18, 0.036, 0.024], [0, 0.545, 0.68, 0.007, 0.006]], 5, beak); g.loft([[0, 0.535, 0.18, 0.032, 0.018], [0, 0.53, 0.63, 0.006, 0.005]], 5, beak); eyes(g, 0.068, 0.595, 0.12, 0.018); if (crest) for (const k of [-1, 1]) g.loft([[k * 0.045, 0.62, 0.1, 0.025, 0.02], [k * 0.05, 0.64, -0.06, 0.025, 0.018], [k * 0.02, 0.56, -0.3, 0.005]], 4, dark); return g; },
  leg: () => { const g = new Pelt(seed + 2); g.cyl(0.05, 0.026, 0.22, 5, c, 0, -0.06, 0); g.cyl(0.021, 0.019, 0.78, 5, legs, 0, -0.5, 0); g.ball(0.033, legs, 0, -0.46, 0); for (const a of [-0.5, 0, 0.5, 3.14]) g.box(0.022, 0.018, 0.17, legs, Math.sin(a) * 0.07, -0.88, Math.cos(a) * 0.07, [0, a, 0]); return g; },
  wing: () => { const g = new Pelt(seed + 3); g.loft([[0, 0, 0.2, 0.03, 0.05], [0.05, -0.03, 0.02, 0.04, 0.17], [0.05, -0.05, -0.26, 0.03, 0.15]], 6, c); for (let i = 0; i < 5; i++) g.loft([[0.05, 0.06 - i * 0.05, -0.2, 0.018, 0.035], [0.04, 0.05 - i * 0.045, -0.56 + i * 0.035, 0.012, 0.035], [0.02, 0.05 - i * 0.04, -0.74 + i * 0.06, 0.004, 0.01]], 4, dark); return g; }, pin: [0.165, 1.1, 0.05],
  neck: [0, 1.22, 0.32], hips: [[-0.08, 0.9, 0], [0.08, 0.9, 0]], s: 1.3, gait: 'walk', pace: 0.8, flee: 2, stride: 0.9, graze: 1.9,
});
/** A cow of the pastures: big patches, a pink nose, short horns and a bell. */
const cow = (coat: string, patch: string, seed: number): Kind => ({
  body: () => {
    const g = new Pelt(seed); g.loft([[0, 1.2, -0.98, 0.22, 0.25], [0, 1.15, -0.8, 0.37, 0.4], [0, 1.08, -0.3, 0.42, 0.46], [0, 1.06, 0.2, 0.43, 0.48], [0, 1.15, 0.65, 0.33, 0.41], [0, 1.27, 0.9, 0.2, 0.27]], 10, coat, '#f4ece0');
    g.swell(0.3, 1.14, -0.72, 0.34, 0.055).swell(0.28, 1.0, 0.62, 0.32, 0.05).swell(0.2, 1.52, -0.72, 0.14, 0.035).swell(0, 0.62, -0.05, 0.5, 0.05).swell(0.36, 1.3, -0.36, 0.2, -0.035).swell(0, 0.78, 0.95, 0.22, 0.05);
    for (const [x, y, z, r] of [[0.3, 1.3, -0.62, 0.42], [-0.34, 1.2, -0.12, 0.44], [0.42, 1.12, 0.36, 0.36], [-0.16, 1.4, 0.68, 0.36], [-0.3, 1.1, -0.86, 0.28]]) g.dab(patch, x, y, z, r);
    g.lump(0.21, '#e8b0a4', 0, 0.68, -0.5, 0.03, 1, 0.72); for (const x of [-0.08, 0.08]) for (const z of [-0.58, -0.42]) g.loft([[x, 0.6, z, 0.03], [x * 1.1, 0.5, z, 0.022]], 5, '#d8958a'); return g;
  },
  head: () => {
    const g = new Pelt(seed + 1); g.loft([[0, -0.05, -0.1, 0.18, 0.21], [0, 0.03, 0.02, 0.17, 0.215], [0, 0.13, 0.13, 0.15, 0.18]], 8, patch); g.loft([[0, 0.17, 0.05, 0.15, 0.15], [0, 0.15, 0.24, 0.18, 0.19], [0, 0.04, 0.46, 0.13, 0.145], [0, -0.03, 0.62, 0.15, 0.125]], 8, patch).swell(0.17, 0.2, 0.24, 0.1, 0.025).dab('#f8f1e6', 0, 0.3, 0.3, 0.17).dab('#f8f1e6', 0, 0.16, 0.46, 0.13).dab('#e8b0a4', 0, -0.06, 0.74, 0.25).swell(0.08, 0, 0.72, 0.07, 0.015);
    for (const k of [-1, 1]) { g.ball(0.024, '#7a4a48', k * 0.075, 0.0, 0.69); g.loft([[k * 0.09, 0.28, 0.12, 0.045], [k * 0.21, 0.35, 0.12, 0.036], [k * 0.27, 0.46, 0.15, 0.022], [k * 0.25, 0.55, 0.19, 0.006]], 6, '#efe2c4').dab('#5b4a40', k * 0.25, 0.56, 0.19, 0.12); } eyes(g, 0.17, 0.2, 0.31, 0.036);
    g.loft([[0, -0.02, -0.01, 0.192, 0.24], [0, 0.03, 0.045, 0.186, 0.232]], 16, '#8a5a34', '#8a5a34', 0.02); g.cone(0.085, 0.14, 9, '#d8a83c', 0, -0.24, 0.2); g.ball(0.03, '#8a6420', 0, -0.31, 0.2); return g;
  },
  ...limb(0.84, 0.125, coat, '#efe6d8', '#2c2624'), ear: () => leaf(0.3, 0.085, patch, '#e0aba0', 0.06), lobe: [0.14, 0.22, 0.1], neck: [0, 1.36, 0.88], hips: four(0.25, 0.84, 0.6, -0.68), tail: () => cord(0.8, 0.045, coat, patch), dock: [0, 1.38, -1.05], s: 1.49, gait: 'walk', pace: .78, flee: 2, stride: 1.66, graze: 1.2,
});
const hare = (c: string, pale: string, low: string, tip: string): Kind => ({
  body: () => { const g = new Pelt(8); g.loft([[0, 0.27, -0.3, 0.13, 0.14], [0, 0.33, -0.16, 0.19, 0.225], [0, 0.33, 0.06, 0.165, 0.195], [0, 0.4, 0.22, 0.115, 0.145]], 8, c, pale).swell(0.17, 0.27, -0.16, 0.14, 0.035); g.lump(0.09, '#fbf6ec', 0, 0.36, -0.4, 0.05); for (const k of [-1, 1]) g.loft([[k * 0.09, 0.28, 0.17, 0.055, 0.06], [k * 0.09, 0.14, 0.19, 0.04], [k * 0.09, 0.04, 0.22, 0.035], [k * 0.09, 0.032, 0.28, 0.036, 0.026]], 6, low); return g; },
  head: () => { const g = new Pelt(9); g.loft([[0, -0.03, -0.1, 0.095, 0.105], [0, 0.06, 0.03, 0.13, 0.135], [0, 0.035, 0.15, 0.09, 0.09], [0, 0.02, 0.2, 0.062, 0.06]], 8, c, pale).swell(0.09, 0.0, 0.13, 0.07, 0.02); g.ball(0.02, '#c98088', 0, 0.05, 0.248); eyes(g, 0.108, 0.095, 0.1, 0.028); return g; },
  ear: () => { const g = tine(0.4, 0.05, c, '#dcaaa0', 0.05, 0.1); if (tip) g.loft([[0.04, 0.31, -0.075, 0.037, 0.018], [0.05, 0.41, -0.102, 0.012]], 6, tip); return g; }, lobe: [0.05, 0.17, 0],
  leg: () => new Pelt(3).loft([[0, 0.1, 0, 0.075, 0.11], [0, 0, 0.02, 0.075, 0.12], [0, -0.1, -0.05, 0.04, 0.05]], 6, low).loft([[0, -0.15, -0.08, 0.034, 0.03], [0, -0.165, 0.06, 0.042, 0.028], [0, -0.17, 0.17, 0.034, 0.022]], 6, low), neck: [0, 0.5, 0.24], hips: [[-0.15, 0.2, -0.16], [0.15, 0.2, -0.16]], s: 1.15, gait: 'hop', pace: 0.8, flee: 2.3, stride: 0.42, graze: 0.35,
});
export const KIND: Record<string, Kind> = {
  stork: wader('#f4f1e8', '#26242e', '#dc5a34', '#d9603c', false, 21), heron: wader('#94a4b8', '#3b4558', '#e2a83e', '#8a8250', true, 27),
  turtle: {
    body: () => { const g = new Pelt(51); g.loft([[0, 0.12, -0.36, 0.22, 0.05], [0, 0.12, -0.15, 0.4, 0.06], [0, 0.12, 0.15, 0.41, 0.06], [0, 0.12, 0.36, 0.24, 0.05]], 12, '#8a8a48', '#c9b676'); g.loft([[0, 0.13, -0.4, 0.16, 0.05], [0, 0.15, -0.26, 0.3, 0.19], [0, 0.16, 0, 0.37, 0.27], [0, 0.15, 0.26, 0.3, 0.19], [0, 0.13, 0.4, 0.16, 0.05]], 14, '#59662f'); for (const [x, z] of [[0, 0], [0, 0.23], [0, -0.23], [0.22, 0.12], [0.22, -0.13], [-0.22, 0.12], [-0.22, -0.13], [0.33, 0], [-0.33, 0]]) { const d = Math.min(1, (x / 0.37) ** 2 + (z / 0.44) ** 2), y = 0.15 + Math.sqrt(1 - d) * 0.27; g.box(0.19, 0.05, 0.19, x || z ? '#93a04c' : '#a9b35a', x, y, z, [z * 2.3, 0, -x * 2.6]); } g.loft([[0, 0.12, -0.38, 0.05], [0, 0.1, -0.5, 0.012]], 6, '#7f9148'); return g; },
    head: () => { const g = new Pelt(52), c = '#8ea052'; g.loft([[0, -0.04, -0.12, 0.07, 0.07], [0, 0, 0.06, 0.065, 0.06], [0, 0.04, 0.16, 0.1, 0.09], [0, 0.025, 0.28, 0.06, 0.055]], 7, c, '#d2cc8c'); eyes(g, 0.085, 0.075, 0.19, 0.022); return g; },
    leg: () => new Pelt(53).loft([[0, 0.04, 0, 0.07, 0.075], [0, -0.06, 0.02, 0.07, 0.08], [0, -0.12, 0.05, 0.075, 0.09]], 6, '#7f9148'), neck: [0, 0.18, 0.36], hips: four(0.3, 0.12, 0.26), s: 1.5, gait: 'walk', pace: 0.22, flee: 0.22, stride: 0.34, graze: 0.35,
  },
  ibex: {
    body: () => { const g = new Pelt(54), c = '#8d7763'; g.loft([[0, 1.12, -0.7, 0.16, 0.19], [0, 1.08, -0.5, 0.26, 0.29], [0, 1.04, -0.05, 0.28, 0.335], [0, 1.08, 0.36, 0.28, 0.37], [0, 1.2, 0.62, 0.19, 0.27]], 9, c, '#d8cab4').swell(0.2, 1.06, -0.48, 0.24, 0.05).swell(0.2, 1.0, 0.38, 0.22, 0.04).swell(0, 1.42, 0.35, 0.2, 0.05).dab('#5a493d', 0, 1.46, 0.3, 0.16).dab('#5a493d', 0, 1.42, 0, 0.13).dab('#5a493d', 0, 1.4, -0.35, 0.13); return g; },
    head: () => {
      const g = new Pelt(55), c = '#8d7763', b = '#6b5847'; g.loft([[0, -0.05, -0.08, 0.165, 0.2], [0, 0.18, 0.06, 0.135, 0.175], [0, 0.42, 0.15, 0.1, 0.13]], 8, c, '#c6b49c'); g.loft([[0, 0.48, 0.08, 0.1, 0.11], [0, 0.5, 0.22, 0.125, 0.13], [0, 0.43, 0.42, 0.08, 0.09], [0, 0.39, 0.54, 0.066, 0.066]], 8, c, '#d8cab4').swell(0.12, 0.54, 0.25, 0.07, 0.02); g.box(0.075, 0.05, 0.05, '#2a2224', 0, 0.42, 0.6); eyes(g, 0.115, 0.54, 0.3, 0.032); g.loft([[0, 0.36, 0.44, 0.04, 0.045], [0, 0.26, 0.42, 0.032, 0.035], [0, 0.15, 0.37, 0.006]], 6, '#5a4a40');
      // Long horns that sweep back, with a ring for every year.
      for (const k of [-1, 1]) { const at = (t: number) => { const a = 1.9 - t * 2.5; return [k * (0.075 + t * 0.2), 0.62 + Math.sin(a) * 0.62 - 0.64 + t * 0.2, -0.33 - Math.cos(a) * 0.6 + 0.24 - t * 0.12]; }; g.loft([0, 0.17, 0.34, 0.51, 0.68, 0.85, 1].map((t) => [...at(t), 0.072 * (1.06 - t), 0.088 * (1.06 - t)]), 6, b); for (let i = 1; i < 8; i++) { const p = at(i / 9.5), q = 0.09 * (1.1 - i / 9.5); g.ball(q, '#85705a', p[0], p[1], p[2], 0, 0.5); } } return g;
    },
    ...limb(0.92, 0.1, '#7c6754', '#4c3d35', '#28201f'), ear: () => leaf(0.24, 0.055, '#8d7763', '#c9a998', 0.03), lobe: [0.09, 0.55, 0.1], tail: () => new Pelt(56).loft([[0, -0.02, 0.05, 0.06], [0, 0.05, -0.08, 0.055], [0, 0, -0.18, 0.02]], 6, '#4c3d35'), dock: [0, 1.24, -0.78], neck: [0, 1.24, 0.58], hips: four(0.19, 0.92, 0.42, -0.46), s: 1.15, gait: 'walk', pace: 1.1, flee: 5.6, stride: 1.5, graze: 1.5,
  },
  cow: cow('#f1eadf', '#4a3c3a', 860), cowred: cow('#e9d6b8', '#a4603a', 870),
  donkey: {
    body: () => {
      const g = new Pelt(56), c = '#8f8a90'; g.loft([[0, 1.08, -0.76, 0.16, 0.2], [0, 1.06, -0.54, 0.28, 0.31], [0, 1.02, -0.05, 0.31, 0.355], [0, 1.06, 0.4, 0.27, 0.34], [0, 1.18, 0.62, 0.17, 0.25]], 9, c, '#dcd6d0').swell(0.22, 1.05, -0.52, 0.24, 0.045).swell(0.2, 1.0, 0.44, 0.22, 0.035);
      // The cross that every donkey wears.
      for (const z of [0.55, 0.3, 0.05, -0.2, -0.45, -0.7]) g.dab('#575058', 0, 1.4, z, 0.1); for (const k of [-1, 1]) g.dab('#575058', k * 0.18, 1.32, 0.4, 0.09);
      // Two baskets on a striped blanket: apples on one side, bread on the other.
      g.drape(1.02, 0.34, 0.39, 1.75, [[-0.36, -0.28, '#b8403a'], [-0.28, -0.2, '#f0cf72'], [-0.2, 0.1, '#b8403a'], [0.1, 0.18, '#f0cf72'], [0.18, 0.26, '#b8403a']]);
      for (const k of [-1, 1]) { g.loft([[k * 0.53, 0.66, -0.05, 0.15, 0.2], [k * 0.56, 0.92, -0.05, 0.19, 0.27], [k * 0.56, 1.1, -0.05, 0.22, 0.3]], 8, '#a9824f'); for (const y of [0.74, 0.86, 0.98]) g.loft([[k * 0.55, y, -0.05, 0.17 + (y - 0.7) * 0.16, 0.235 + (y - 0.7) * 0.2], [k * 0.55, y + 0.035, -0.05, 0.175 + (y - 0.7) * 0.16, 0.24 + (y - 0.7) * 0.2]], 14, '#8f6b3d'); g.loft([[k * 0.56, 1.08, -0.05, 0.235, 0.315], [k * 0.56, 1.14, -0.05, 0.235, 0.315]], 14, '#c9a266'); for (let i = 0; i < 6; i++) { const x = k * 0.56 + (i % 2 ? 0.08 : -0.08), z = -0.24 + Math.floor(i / 2) * 0.18; if (k < 0) g.lump(0.095, i % 3 ? '#c8443a' : '#d8a03c', x, 1.17, z, 0.04, 1); else g.loft([[x, 1.12, z, 0.05], [x + 0.02, 1.3, z, 0.055], [x + 0.03, 1.42 - (i % 3) * 0.05, z, 0.035]], 6, '#d29a52'); } } return g;
    },
    head: () => { const g = new Pelt(57), c = '#8f8a90', m = '#ece6de'; g.loft([[0, -0.05, -0.08, 0.15, 0.195], [0, 0.18, 0.08, 0.125, 0.175], [0, 0.42, 0.19, 0.1, 0.14]], 8, c, '#c9c3bf'); g.loft([[0, 0.5, 0.12, 0.1, 0.11], [0, 0.5, 0.26, 0.13, 0.14], [0, 0.4, 0.5, 0.09, 0.105], [0, 0.34, 0.68, 0.094, 0.092]], 8, c, '#c9c3bf').swell(0.12, 0.42, 0.3, 0.11, 0.02).dab(m, 0, 0.3, 0.76, 0.24); for (const k of [-1, 1]) { g.ball(0.02, '#4c464e', k * 0.05, 0.37, 0.762); g.ball(0.05, m, k * 0.108, 0.545, 0.32, 1); } eyes(g, 0.128, 0.55, 0.345, 0.034);
      for (let i = 0; i < 8; i++) g.loft([[0, 0.5 - i * 0.09, 0.02 - i * 0.045, 0.032, 0.06], [0, 0.62 - i * 0.1, -0.02 - i * 0.05, 0.026, 0.05], [0, 0.7 - i * 0.1, -0.07 - i * 0.05, 0.01]], 6, '#4c464e'); g.loft([[0, 0.47, 0.11, 0.05], [0, 0.64, 0.17, 0.045], [0, 0.62, 0.28, 0.015]], 6, '#4c464e'); g.loft([[0, 0.43, 0.42, 0.115, 0.13], [0, 0.41, 0.465, 0.11, 0.127]], 12, '#8a3a34', '#8a3a34', 0.02); return g; },
    ...limb(0.9, 0.098, '#868188', '#c9c3bf', '#2c282e'), ear: () => tine(0.5, 0.075, '#8f8a90', '#e0b8b0', 0.13, 0.08), lobe: [0.075, 0.58, 0.13], tail: () => cord(0.62, 0.04, '#8f8a90', '#4c464e'), dock: [0, 1.2, -0.82], neck: [0, 1.22, 0.58], hips: four(0.19, 0.9, 0.44, -0.5), s: 1.12, gait: 'walk', pace: 0.9, flee: 3, stride: 1.4, graze: 1.35,
  },
  sheep: {
    body: () => { const g = new Pelt(1), w = '#f5ecdd'; g.loft([[0, 1.0, -0.6, 0.27, 0.29], [0, 0.99, -0.38, 0.42, 0.4], [0, 0.98, 0.05, 0.46, 0.43], [0, 1.02, 0.4, 0.38, 0.39], [0, 1.1, 0.6, 0.24, 0.28]], 9, w, '#dccfba', 0.03).curl(0.15, 0.072); return g; },
    head: () => { const g = new Pelt(2), k = '#3c3438'; g.loft([[0, 0.0, -0.06, 0.13, 0.15], [0, 0.04, 0.12, 0.155, 0.17], [0, -0.03, 0.32, 0.105, 0.115], [0, -0.09, 0.44, 0.08, 0.078]], 8, k).swell(0.14, 0.09, 0.2, 0.08, 0.018); g.lump(0.2, '#f8f1e4', 0, 0.17, 0.0, 0.03, 1, 0.8).curl(0.1, 0.05); g.lump(0.25, '#f5ecdd', 0, -0.04, -0.14, 0.03).curl(0.13, 0.06); g.box(0.09, 0.035, 0.03, '#8a6468', 0, -0.075, 0.515); eyes(g, 0.148, 0.08, 0.24, 0.036); return g; },
    ...limb(0.62, 0.085, '#4a4044', '#3c3438', '#262024'), ear: () => leaf(0.27, 0.065, '#3c3438', '#8a6468', 0.1), lobe: [0.12, 0.08, 0.05], tail: () => new Pelt(3).loft([[0, 0, 0.06, 0.09], [0, -0.1, -0.06, 0.1], [0, -0.28, -0.08, 0.06]], 7, '#f5ecdd').curl(0.1, 0.03), dock: [0, 1.1, -0.72], neck: [0, 1.2, 0.72], hips: four(0.22, 0.62, 0.34), s: 1, gait: 'walk', pace: 0.9, flee: 3.4, stride: 1.1, graze: 0.95,
  },
  deer: {
    body: () => { const g = new Pelt(2), c = '#a5703f'; g.loft([[0, 1.46, -0.76, 0.17, 0.2], [0, 1.44, -0.58, 0.255, 0.29], [0, 1.4, -0.12, 0.25, 0.3], [0, 1.42, 0.3, 0.27, 0.35], [0, 1.54, 0.62, 0.18, 0.26]], 9, c, '#dcc3a0').swell(0.2, 1.42, -0.55, 0.24, 0.045).swell(0.19, 1.34, 0.36, 0.22, 0.035).swell(0, 1.1, -0.35, 0.25, -0.03).dab('#f3e6d0', 0, 1.42, -0.95, 0.24); for (let i = 0; i < 14; i++) { const z = -0.6 + (i % 7) * 0.16, k = i < 7 ? -1 : 1, a = 0.62 + (i % 3) * 0.24; g.ball(0.036, '#ecd8b6', k * Math.sin(a) * 0.255, 1.41 + Math.cos(a) * 0.3, z, 0, 0.7); } return g; },
    head: () => {
      const g = new Pelt(4), c = '#a5703f'; g.loft([[0, -0.04, -0.07, 0.16, 0.2], [0, 0.26, 0.08, 0.12, 0.165], [0, 0.62, 0.19, 0.095, 0.12]], 8, c, '#e0c8a6'); g.loft([[0, 0.7, 0.1, 0.09, 0.1], [0, 0.72, 0.24, 0.125, 0.13], [0, 0.67, 0.44, 0.08, 0.09], [0, 0.63, 0.6, 0.06, 0.06]], 8, c, '#e0c8a6').swell(0.12, 0.76, 0.28, 0.07, 0.02); g.box(0.085, 0.06, 0.055, '#231d22', 0, 0.655, 0.655); eyes(g, 0.12, 0.76, 0.33, 0.036);
      for (const k of [-1, 1]) { const b = '#cbb189'; g.loft([[k * 0.06, 0.8, 0.16, 0.036], [k * 0.2, 1.06, 0.04, 0.033], [k * 0.36, 1.3, 0.06, 0.027], [k * 0.4, 1.52, 0.2, 0.01]], 6, b); for (const [p, q] of [[[0.12, 0.94, 0.1], [0.13, 1.08, 0.31]], [[0.3, 1.22, 0.05], [0.5, 1.42, -0.02]], [[0.37, 1.34, 0.08], [0.27, 1.52, 0.08]]]) g.loft([[k * p[0], p[1], p[2], 0.024], [k * (p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.02, (p[2] + q[2]) / 2, 0.019], [k * q[0], q[1], q[2], 0.007]], 5, b); } return g;
    },
    ...limb(1.2, 0.095, '#9c683a', '#8a5a34', '#2c2226'), ear: () => leaf(0.3, 0.08, '#b98350', '#e6c9ae', -0.02, 0.08), lobe: [0.09, 0.79, 0.13], tail: () => new Pelt(5).loft([[0, 0.02, 0.05, 0.06], [0, -0.06, -0.08, 0.07], [0, -0.22, -0.1, 0.02]], 6, '#a5703f', '#fbf4e6'), dock: [0, 1.56, -0.9], neck: [0, 1.6, 0.6], hips: four(0.19, 1.2, 0.46, -0.52), s: 1.05, gait: 'walk', pace: 1.3, flee: 6.6, stride: 2, graze: 1.75,
  },
  fox: {
    body: () => new Pelt(3).loft([[0, 0.66, -0.46, 0.11, 0.13], [0, 0.66, -0.32, 0.15, 0.17], [0, 0.63, 0, 0.145, 0.165], [0, 0.65, 0.26, 0.16, 0.205], [0, 0.75, 0.46, 0.115, 0.16]], 8, '#c96a30', '#f3e8d8').swell(0.12, 0.64, -0.3, 0.15, 0.03).swell(0.12, 0.6, 0.28, 0.14, 0.02).swell(0, 0.58, 0.5, 0.14, 0.04).dab('#f8f0e4', 0, 0.56, 0.56, 0.17),
    head: () => { const g = new Pelt(5), c = '#c96a30'; g.loft([[0, -0.05, -0.12, 0.115, 0.13], [0, 0.07, 0.03, 0.155, 0.145], [0, 0.05, 0.18, 0.105, 0.1], [0, 0.0, 0.3, 0.05, 0.05], [0, -0.005, 0.38, 0.036, 0.036]], 8, c, '#f8f0e4').swell(0.14, 0.02, 0.08, 0.09, 0.035).dab('#f8f0e4', -0.15, -0.02, 0.12, 0.1).dab('#f8f0e4', 0.15, -0.02, 0.12, 0.1); g.ball(0.032, '#1d1a20', 0, 0.012, 0.41, 1); eyes(g, 0.095, 0.105, 0.18, 0.026); return g; },
    ear: () => { const g = tine(0.24, 0.075, '#c96a30', '#f0dcc8', 0.05, 0.02); g.loft([[0.036, 0.165, -0.014, 0.05, 0.026], [0.05, 0.25, -0.02, 0.012]], 6, '#2c2226'); return g; }, lobe: [0.09, 0.17, 0], tail: () => new Pelt(4).loft([[0, 0.02, 0.08, 0.05], [0, 0.02, -0.12, 0.09], [0, -0.05, -0.42, 0.15], [0, -0.16, -0.68, 0.12], [0, -0.23, -0.86, 0.035]], 8, '#c96a30').dab('#f8f0e4', 0, -0.24, -0.88, 0.27), dock: [0, 0.7, -0.52],
    ...limb(0.5, 0.062, '#b85e2a', '#2f2529', '#1d181c', true), neck: [0, 0.82, 0.5], hips: four(0.11, 0.5, 0.3, -0.32), s: 1.1, gait: 'walk', pace: 1.5, flee: 5.2, stride: 1, graze: 0.25,
  },
  boar: {
    body: () => { const g = new Pelt(4), c = '#5e4537'; g.loft([[0, 0.82, -0.68, 0.2, 0.24], [0, 0.86, -0.46, 0.32, 0.35], [0, 0.88, -0.05, 0.36, 0.41], [0, 0.96, 0.32, 0.36, 0.47], [0, 0.92, 0.62, 0.25, 0.34]], 9, c, '#7c6250', 0.09).swell(0.24, 0.8, -0.44, 0.26, 0.04).swell(0.26, 0.84, 0.36, 0.26, 0.04).swell(0, 1.42, 0.3, 0.26, 0.05); for (let i = 0; i < 15; i++) g.loft([[(i % 3 - 1) * 0.035, 1.38 - Math.abs(i - 3) * 0.018, 0.56 - i * 0.075, 0.045, 0.05], [(i % 3 - 1) * 0.045, 1.5 - Math.abs(i - 3) * 0.022, 0.48 - i * 0.075, 0.026, 0.03], [(i % 3 - 1) * 0.05, 1.57 - Math.abs(i - 3) * 0.025, 0.38 - i * 0.075, 0.006]], 5, i % 2 ? '#35292a' : '#453434'); return g; },
    head: () => { const g = new Pelt(6), c = '#6a4f40'; g.loft([[0, 0.02, -0.14, 0.23, 0.29], [0, 0, 0.12, 0.21, 0.23], [0, -0.09, 0.4, 0.125, 0.135], [0, -0.14, 0.6, 0.1, 0.1]], 8, c, '#80655a', 0.08).swell(0.2, -0.06, 0.14, 0.14, 0.03); g.loft([[0, -0.145, 0.62, 0.108, 0.105], [0, -0.15, 0.675, 0.118, 0.112]], 12, '#a57a70'); for (const k of [-1, 1]) { g.ball(0.025, '#3a2628', k * 0.045, -0.145, 0.67); g.loft([[k * 0.1, -0.2, 0.45, 0.036], [k * 0.19, -0.16, 0.53, 0.034], [k * 0.23, -0.05, 0.56, 0.024], [k * 0.22, 0.05, 0.53, 0.005]], 6, '#f2e8d4'); } eyes(g, 0.168, 0.06, 0.27, 0.03); return g; },
    ear: () => { const g = tine(0.25, 0.085, '#4d3a32', '#7a5a50', 0.09, 0.02); return g; }, lobe: [0.14, 0.2, -0.02], tail: () => cord(0.34, 0.03, '#4d3a32', '#35292a'), dock: [0, 0.96, -0.8],
    ...limb(0.55, 0.1, '#5e4537', '#35292a', '#1f191b'), neck: [0, 0.92, 0.7], hips: four(0.2, 0.55, 0.38, -0.42), s: 1.05, gait: 'walk', pace: 1.1, flee: 4.2, stride: 1, graze: 0.4,
  },
  penguin: {
    body: () => { const g = new Pelt(5); g.loft([[0, 0.06, 0, 0.24, 0.2], [0, 0.3, 0.02, 0.36, 0.33], [0, 0.65, 0.02, 0.34, 0.31], [0, 0.98, 0, 0.23, 0.21], [0, 1.14, 0, 0.16, 0.16]], 10, '#2b3040', '#f6f1e6', 0.05); g.cone(0.1, 0.24, 4, '#2b3040', 0, 0.12, -0.28, [-2.2, 0, 0]); g.loft([[0, 0.96, 0.01, 0.238, 0.222], [0, 1.05, 0.005, 0.2, 0.19]], 10, '#2b3040', '#e8b04a', 0.03); for (const k of [-1, 1]) g.loft([[k * 0.21, 0.94, 0, 0.05, 0.1], [k * 0.35, 0.66, 0, 0.04, 0.12], [k * 0.4, 0.38, 0.02, 0.015, 0.04]], 5, '#262b3a'); return g; },
    head: () => { const g = new Pelt(6); g.loft([[0, -0.1, 0, 0.17, 0.17], [0, 0.08, 0.01, 0.2, 0.2], [0, 0.2, 0, 0.15, 0.15]], 9, '#262b3a'); g.cone(0.055, 0.24, 5, '#d98a34', 0, 0.06, 0.28, [Math.PI / 2 + 0.1, 0, 0]); for (const k of [-1, 1]) g.box(0.028, 0.095, 0.09, '#f6f1e6', k * 0.125, 0.08, 0.11, [0, k * 0.8, 0]); eyes(g, 0.12, 0.13, 0.155, 0.025); return g; },
    leg: () => new Pelt(7).box(0.16, 0.06, 0.28, '#d98a34', 0, -0.05, 0.08).cyl(0.05, 0.06, 0.1, 5, '#c97a2a', 0, 0, 0), neck: [0, 1.2, 0], hips: [[-0.13, 0.09, 0], [0.13, 0.09, 0]], s: 1.15, gait: 'waddle', pace: 0.55, flee: 3.6, stride: 0.55, graze: 0.15,
  },
  camel: {
    body: () => {
      const g = new Pelt(6), c = '#c39a66'; g.loft([[0, 1.75, -1.04, 0.2, 0.24], [0, 1.78, -0.8, 0.36, 0.4], [0, 1.74, -0.2, 0.42, 0.48], [0, 1.78, 0.5, 0.4, 0.5], [0, 1.88, 0.92, 0.24, 0.32]], 9, c, '#dcc09a').swell(0.3, 1.72, -0.75, 0.32, 0.05).swell(0.3, 1.66, 0.6, 0.3, 0.05).swell(0, 1.3, -0.5, 0.3, -0.04); for (const z of [-0.5, 0.42]) g.loft([[0, 1.95, z, 0.36, 0.42], [0, 2.22, z, 0.28, 0.33], [0, 2.47, z - 0.02, 0.17, 0.19], [0, 2.58, z - 0.03, 0.07]], 8, '#b88d56').dab('#8f6a3f', 0, 2.66, z - 0.03, 0.32);
      // A travelling blanket between the humps.
      g.drape(1.74, 0.47, 0.54, 1.62, [[-0.3, -0.25, '#d9b264'], [-0.25, -0.12, '#9c3a3a'], [-0.12, -0.07, '#d9b264'], [-0.07, 0.0, '#3f5f86'], [0, 0.05, '#d9b264'], [0.05, 0.18, '#9c3a3a'], [0.18, 0.23, '#d9b264']]); for (const k of [-1, 1]) for (const z of [-0.26, -0.14, -0.03, 0.08, 0.2]) g.loft([[k * 0.5, 1.74, z, 0.02], [k * 0.505, 1.62, z, 0.034], [k * 0.505, 1.54, z, 0.012]], 6, '#d9b264'); return g;
    },
    head: () => { const g = new Pelt(7), c = '#c39a66'; g.loft([[0, -0.06, -0.2, 0.19, 0.25], [0, -0.12, 0.18, 0.165, 0.22], [0, -0.02, 0.45, 0.145, 0.185], [0, 0.3, 0.63, 0.12, 0.15], [0, 0.72, 0.66, 0.1, 0.125]], 8, c).dab('#9a7446', 0, -0.36, 0.2, 0.22); g.loft([[0, 0.84, 0.54, 0.11, 0.12], [0, 0.86, 0.7, 0.135, 0.145], [0, 0.8, 0.96, 0.088, 0.1], [0, 0.735, 1.13, 0.095, 0.09]], 8, c, '#dcc09a').swell(0.13, 0.92, 0.78, 0.08, 0.02).swell(0, 0.78, 1.2, 0.08, 0.02); g.box(0.12, 0.018, 0.04, '#5c4030', 0, 0.7, 1.175); for (const k of [-1, 1]) g.ball(0.015, '#5c4030', k * 0.04, 0.775, 1.185); g.lump(0.12, '#8f6a3f', 0, 0.99, 0.62, 0.05, 1, 0.7).curl(0.08, 0.03); eyes(g, 0.138, 0.91, 0.82, 0.035); g.loft([[0, 0.815, 0.9, 0.108, 0.122], [0, 0.795, 0.955, 0.1, 0.114]], 12, '#9c3a3a', '#9c3a3a', 0.03); return g; },
    ...limb(1.45, 0.125, '#b98f5b', '#a87f4e', '#6e5238', true), ear: () => tine(0.14, 0.045, '#b98f5b', '#8f6a3f', 0.07, 0.04), lobe: [0.1, 0.97, 0.57], tail: () => cord(0.55, 0.042, '#b98f5b', '#8f6a3f'), dock: [0, 1.84, -1.12], neck: [0, 1.95, 0.95], hips: four(0.26, 1.45, 0.62, -0.68), s: 1.1, gait: 'walk', pace: 0.9, flee: 3, stride: 2.2, graze: 0.45,
  },
  frog: {
    body: () => { const g = new Pelt(7), c = '#6b9a48'; g.loft([[0, 0.2, -0.34, 0.1, 0.08], [0, 0.27, -0.16, 0.25, 0.18], [0, 0.34, 0.1, 0.27, 0.2], [0, 0.36, 0.28, 0.23, 0.14], [0, 0.33, 0.4, 0.13, 0.06]], 9, c, '#d3dca4'); g.box(0.36, 0.02, 0.05, '#48703a', 0, 0.33, 0.37, [0, 0, 0]); for (const [x, z] of [[-0.12, -0.05], [0.1, 0.02], [0.02, -0.18], [-0.05, 0.12]]) g.lump(0.05, '#4d7a3a', x, 0.47 - Math.abs(z) * 0.35, z, 0.1, 1, 0.5); for (const k of [-1, 1]) { g.ball(0.085, c, k * 0.14, 0.52, 0.22, 1); g.ball(0.06, '#e8c84a', k * 0.165, 0.54, 0.26, 1); g.ball(0.034, '#17141c', k * 0.18, 0.55, 0.305, 1); g.loft([[k * 0.2, 0.26, 0.2, 0.06], [k * 0.3, 0.14, 0.26, 0.045], [k * 0.27, 0.03, 0.34, 0.04]], 5, c); g.box(0.14, 0.03, 0.13, '#88ac5c', k * 0.28, 0.02, 0.38); } return g; },
    head: () => new Pelt(8), leg: () => new Pelt(9).loft([[0, 0.02, -0.08, 0.085, 0.09], [0.04, 0.03, 0.06, 0.08, 0.1], [0.06, 0.0, 0.19, 0.055, 0.06]], 8, '#5f8c40').loft([[0.065, 0.0, 0.2, 0.05], [0.075, -0.08, 0.05, 0.042], [0.06, -0.145, -0.1, 0.034]], 7, '#5f8c40').box(0.15, 0.03, 0.24, '#88ac5c', 0.06, -0.17, 0.02), neck: [0, 0.4, 0.2], hips: [[-0.23, 0.19, -0.2], [0.23, 0.19, -0.2]], s: 1.15, gait: 'hop', pace: 0.7, flee: 1.5, stride: 0.5, graze: 0,
  },
  rabbit: hare('#b59c82', '#efe4d4', '#c8b29a', ''), hare: hare('#eef1f6', '#ffffff', '#dfe5ee', '#3a3a48'),
  goose: {
    body: () => { const g = new Pelt(31), c = '#e9e4d8'; g.loft([[0, 0.5, -0.5, 0.05, 0.05], [0, 0.46, -0.34, 0.16, 0.15], [0, 0.44, 0, 0.24, 0.23], [0, 0.48, 0.26, 0.17, 0.19], [0, 0.6, 0.36, 0.09, 0.1]], 8, c, '#fbf8f0'); g.loft([[0, 0.5, -0.42, 0.11, 0.07], [0, 0.55, -0.56, 0.1, 0.035], [0, 0.61, -0.68, 0.05, 0.015]], 7, '#d4cdbd'); return g; },
    head: () => { const g = new Pelt(32), c = '#f4f0e6'; g.loft([[0, -0.02, -0.03, 0.078, 0.085], [0, 0.16, 0.02, 0.06, 0.065], [0, 0.36, 0, 0.055, 0.06], [0, 0.46, 0.05, 0.08, 0.08], [0, 0.46, 0.15, 0.055, 0.055]], 7, c); g.loft([[0, 0.45, 0.16, 0.045, 0.04], [0, 0.43, 0.3, 0.035, 0.02]], 5, '#e8923a'); eyes(g, 0.065, 0.49, 0.09, 0.018); return g; },
    leg: () => { const g = new Pelt(33); g.cyl(0.022, 0.022, 0.24, 5, '#e8923a', 0, -0.1, 0); g.box(0.14, 0.025, 0.16, '#e8923a', 0, -0.22, 0.05); return g; },
    wing: () => new Pelt(34).loft([[0, 0, 0.14, 0.03, 0.05], [0.05, -0.05, 0, 0.035, 0.18], [0.04, -0.08, -0.3, 0.025, 0.09], [0.02, -0.02, -0.5, 0.01, 0.02]], 5, '#d9d2c2'), pin: [0.2, 0.56, 0.06],
    neck: [0, 0.62, 0.38], hips: [[-0.1, 0.24, 0], [0.1, 0.24, 0]], s: 1.25, gait: 'waddle', pace: 0.6, flee: 3, stride: 0.5, graze: 1.5,
  },
  duck: {
    body: () => { const g = new Pelt(35), c = '#8a6a4a'; g.loft([[0, 0.2, -0.38, 0.05, 0.04], [0, 0.14, -0.24, 0.15, 0.13], [0, 0.12, 0, 0.2, 0.17], [0, 0.15, 0.2, 0.13, 0.13], [0, 0.22, 0.27, 0.06, 0.07]], 8, c, '#d8c6a4'); g.loft([[0, 0.19, -0.3, 0.08, 0.05], [0, 0.24, -0.41, 0.07, 0.025], [0, 0.31, -0.5, 0.03, 0.012]], 7, '#f0e8d8'); return g; },
    head: () => { const g = new Pelt(36); g.loft([[0, -0.06, -0.02, 0.06, 0.06], [0, 0.04, 0, 0.055, 0.055]], 7, '#f2ecdf'); g.lump(0.1, '#2f7a55', 0, 0.13, 0.02, 0.03, 1, 1); g.loft([[0, 0.12, 0.09, 0.05, 0.03], [0, 0.1, 0.22, 0.045, 0.014]], 5, '#e8b03a'); eyes(g, 0.075, 0.16, 0.06, 0.017); return g; },
    leg: () => new Pelt(37).box(0.02, 0.02, 0.02, '#e8923a', 0, 0.1, 0),
    wing: () => new Pelt(38).loft([[0, 0, 0.1, 0.025, 0.04], [0.04, -0.03, 0, 0.03, 0.12], [0.03, -0.03, -0.2, 0.02, 0.06], [0.01, 0.02, -0.33, 0.008, 0.015]], 5, '#6e5238'), pin: [0.165, 0.2, 0.04],
    neck: [0, 0.24, 0.24], hips: [[0, 0, 0]], s: 1.45, gait: 'waddle', pace: 0.7, flee: 3.4, stride: 0.8, graze: 0.4,
  },
  crow: {
    body: () => { const g = new Pelt(39), c = '#33313f'; g.loft([[0, 0.26, -0.3, 0.05, 0.03], [0, 0.26, -0.14, 0.1, 0.09], [0, 0.28, 0.04, 0.12, 0.12], [0, 0.34, 0.16, 0.08, 0.09]], 7, c, '#454254'); g.quad([-0.03, 0.28, -0.24], [0.03, 0.28, -0.24], [0.08, 0.22, -0.5], [-0.08, 0.22, -0.5], c); g.quad([-0.08, 0.215, -0.5], [0.08, 0.215, -0.5], [0.03, 0.27, -0.24], [-0.03, 0.27, -0.24], c); return g; },
    head: () => { const g = new Pelt(40); g.lump(0.09, '#3a3848', 0, 0.06, 0.03, 0.03, 1, 1); g.cone(0.035, 0.16, 5, '#5a5664', 0, 0.05, 0.16, [Math.PI / 2, 0, 0]); eyes(g, 0.07, 0.09, 0.06, 0.018); return g; },
    leg: () => { const g = new Pelt(41); g.cyl(0.012, 0.012, 0.2, 4, '#4a4650', 0, -0.08, 0); g.box(0.05, 0.015, 0.1, '#4a4650', 0, -0.18, 0.02); return g; },
    wing: () => { const g = new Pelt(42), c = '#282632'; g.loft([[0, 0, 0.06, 0.02, 0.04], [0.04, -0.04, -0.04, 0.02, 0.1], [0.03, -0.05, -0.24, 0.012, 0.05]], 5, c); return g; }, pin: [0.1, 0.35, 0.08],
    neck: [0, 0.38, 0.18], hips: [[-0.05, 0.19, 0.02], [0.05, 0.19, 0.02]], s: 1.5, gait: 'hop', pace: 0.45, flee: 1.2, stride: 0.26, graze: 1.1,
  },
  hedgehog: {
    body: () => { const g = new Pelt(43); g.lump(0.25, '#5d4636', 0, 0.22, -0.03, 0.05, 1, 0.82); g.loft([[0, 0.14, 0.1, 0.15, 0.12], [0, 0.13, 0.24, 0.1, 0.09]], 7, '#c9a47c'); for (let i = 0; i < 46; i++) { const a = i * 2.4, t = (i + 0.5) / 46, y = 1 - t * 1.05, q = Math.sqrt(Math.max(0, 1 - y * y)), x = Math.cos(a) * q, z = Math.sin(a) * q; if (z > 0.72 && y < 0.6) continue; g.cone(0.03, 0.15, 3, i % 3 ? '#7a5e48' : '#d2b48c', x * 0.27, 0.22 + y * 0.22, -0.03 + z * 0.27, [Math.acos(y) * (z < 0 ? -1 : 1) * Math.abs(Math.sin(a)) - 0.25, 0, -x * 1.2]); } return g; },
    head: () => { const g = new Pelt(44); g.loft([[0, 0, -0.04, 0.1, 0.09], [0, -0.01, 0.08, 0.065, 0.055], [0, -0.02, 0.18, 0.025, 0.022]], 7, '#d3af86'); g.ball(0.028, '#231d22', 0, -0.01, 0.2, 1); eyes(g, 0.06, 0.035, 0.07, 0.016); for (const k of [-1, 1]) g.ball(0.032, '#b58c66', k * 0.08, 0.07, 0, 0); return g; },
    leg: () => new Pelt(45).box(0.06, 0.09, 0.09, '#b58c66', 0, -0.03, 0.01), neck: [0, 0.15, 0.22], hips: four(0.12, 0.08, 0.1), s: 1.4, gait: 'walk', pace: 0.5, flee: 0.5, stride: 0.3, graze: 0.25,
  },
  fish: { body: () => { const g = new Pelt(46); g.loft([[0, 0, 0.34, 0.03, 0.03], [0, 0.01, 0.2, 0.06, 0.1], [0, 0, -0.02, 0.07, 0.13], [0, 0, -0.24, 0.03, 0.05]], 6, '#7fa0b4', '#e8eef0'); g.tri([0, 0, -0.22], [0, 0.15, -0.42], [0, -0.13, -0.42], '#e0956a'); g.tri([0, 0, -0.22], [0, -0.13, -0.42], [0, 0.15, -0.42], '#e0956a'); return g; }, head: () => new Pelt(1).box(0.01, 0.01, 0.01, '#7fa0b4'), leg: () => new Pelt(1).box(0.01, 0.01, 0.01, '#7fa0b4'), neck: [0, 0, 0], hips: [], s: 1.7, gait: 'walk', pace: 1, flee: 1, stride: 1, graze: 0 },
  meerkat: {
    body: () => { const g = new Pelt(61), c = '#c9a272'; g.loft([[0, 0.36, -0.4, 0.07, 0.08], [0, 0.36, -0.26, 0.135, 0.14], [0, 0.35, 0.02, 0.125, 0.13], [0, 0.38, 0.26, 0.115, 0.13], [0, 0.44, 0.38, 0.07, 0.08]], 8, c, '#ecdcbc'); for (let i = 0; i < 5; i++) g.dab('#8f6a48', 0, 0.56, -0.26 + i * 0.11, 0.1); g.loft([[0, 0.36, -0.4, 0.045], [0, 0.3, -0.62, 0.035], [0, 0.28, -0.84, 0.024]], 6, c).loft([[0, 0.28, -0.82, 0.026], [0, 0.29, -0.96, 0.006]], 5, '#4a3628'); return g; },
    head: () => { const g = new Pelt(62), c = '#d3ae7e'; g.loft([[0, -0.05, -0.08, 0.08, 0.09], [0, 0.05, 0.02, 0.105, 0.105], [0, 0.04, 0.12, 0.075, 0.07], [0, 0.015, 0.23, 0.028, 0.026]], 8, c, '#f3e8d0'); g.ball(0.024, '#2a2020', 0, 0.02, 0.255, 1); for (const k of [-1, 1]) { g.lump(0.038, '#5a4030', k * 0.06, 0.075, 0.105, 0.02, 1, 0.9); g.ball(0.036, '#6a4c38', k * 0.1, 0.08, -0.01, 1); } eyes(g, 0.076, 0.082, 0.125, 0.02); return g; },
    ...limb(0.28, 0.045, '#c9a272', '#b98f62', '#5a4030', true), neck: [0, 0.5, 0.36], hips: four(0.08, 0.28, 0.24, -0.26), s: 1.45, gait: 'walk', pace: 1.1, flee: 3.6, stride: 0.5, graze: 0.7,
  },
  eagle: {
    body: () => { const g = new Pelt(63), c = '#5e4334'; g.loft([[0, 0.5, -0.5, 0.1, 0.04], [0, 0.52, -0.26, 0.17, 0.15], [0, 0.6, 0.04, 0.23, 0.23], [0, 0.72, 0.2, 0.17, 0.19], [0, 0.82, 0.26, 0.1, 0.11]], 9, c, '#7a5a44'); for (const k of [-1.5, -0.5, 0.5, 1.5]) g.loft([[k * 0.05, 0.52, -0.4, 0.05, 0.025], [k * 0.1, 0.45, -0.82, 0.055, 0.012]], 4, k % 1 ? '#f0e6d4' : '#e2d6c0'); return g; },
    head: () => { const g = new Pelt(64), c = '#f2ebdc'; g.loft([[0, -0.1, -0.06, 0.11, 0.12], [0, 0.03, 0, 0.115, 0.12], [0, 0.12, 0.06, 0.105, 0.105], [0, 0.11, 0.14, 0.06, 0.07]], 8, c); g.loft([[0, 0.12, 0.13, 0.05, 0.055], [0, 0.11, 0.24, 0.036, 0.045], [0, 0.04, 0.3, 0.01, 0.02]], 6, '#e8a834'); for (const k of [-1, 1]) g.box(0.05, 0.03, 0.12, '#cfc4b0', k * 0.085, 0.18, 0.1, [0.2, k * 0.2, 0]); eyes(g, 0.092, 0.145, 0.115, 0.022); return g; },
    leg: () => { const g = new Pelt(65); g.loft([[0, 0.12, 0, 0.09, 0.11], [0, -0.1, 0.02, 0.06, 0.07]], 6, '#6e503e'); g.cyl(0.03, 0.03, 0.2, 5, '#e8a834', 0, -0.2, 0.02); for (const a of [-0.5, 0, 0.5, 3.14]) g.box(0.032, 0.03, 0.17, '#e8a834', Math.sin(a) * 0.08, -0.3, 0.02 + Math.cos(a) * 0.08, [0, a, 0]); return g; },
    wing: () => { const g = new Pelt(66), c = '#5e4334'; g.loft([[0, 0, 0.2, 0.035, 0.06], [0.05, -0.04, 0.02, 0.045, 0.2], [0.05, -0.06, -0.3, 0.035, 0.18]], 6, c); for (let i = 0; i < 6; i++) g.loft([[0.05, 0.1 - i * 0.06, -0.24, 0.02, 0.045], [0.04, 0.09 - i * 0.055, -0.66 + i * 0.03, 0.014, 0.045], [0.02, 0.09 - i * 0.05, -0.9 + i * 0.06, 0.004, 0.012]], 4, i % 2 ? '#3d2b24' : '#4a352b'); return g; }, pin: [0.19, 0.72, 0.1],
    neck: [0, 0.88, 0.26], hips: [[-0.1, 0.32, 0], [0.1, 0.32, 0]], s: 1.5, gait: 'walk', pace: 0.6, flee: 2, stride: 0.7, graze: 0.2,
  },
};
/** A camel of a caravan: carpets, chests and jars where the others have a blanket. */
KIND.packcamel = { ...KIND.camel, body: () => {
  const g = KIND.camel.body() as Pelt; for (const k of [-1, 1]) { g.crate(0.36, 0.62, 0.78, '#8a5a38', k * 0.76, 1.5, -0.04); for (const y of [1.28, 1.72]) g.crate(0.39, 0.07, 0.81, '#d9b264', k * 0.76, y, -0.04); g.cyl(0.15, 0.15, 1.5, 8, k > 0 ? '#3f7f86' : '#b0483a', k * 0.62, 1.98, -0.04, [Math.PI / 2, 0, 0]); for (const z of [-0.66, 0.58]) g.cyl(0.157, 0.157, 0.09, 8, '#ead7ab', k * 0.62, 1.98, z, [Math.PI / 2, 0, 0]); g.loft([[k * 0.68, 1.2, 0.66, 0.1], [k * 0.7, 1.4, 0.66, 0.19], [k * 0.68, 1.66, 0.66, 0.09], [k * 0.68, 1.74, 0.66, 0.12]], 8, '#b8683c'); }
  g.lump(0.3, '#ead7ab', 0, 2.42, -0.04, 0.08, 1, 0.8); g.cyl(0.03, 0.03, 0.9, 4, '#6d4a30', 0, 2.8, -0.04); g.tri([0, 3.25, -0.04], [0, 2.85, -0.04], [0, 3.02, -0.62], '#c2503c'); g.tri([0, 2.85, -0.04], [0, 3.25, -0.04], [0, 3.02, -0.62], '#a8402e'); return g;
} };
const splash = () => { const g = new Pelt(47); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.12 + (i % 3) * 0.1; g.lump(0.05 + (i % 3) * 0.015, i % 2 ? '#dff2f4' : '#a8d6dc', Math.cos(a) * d, 0.1 + (i % 4) * 0.09, Math.sin(a) * d, 0.1, 0, 1.3); } return g; };
const SEP: Record<string, number> = { camel: 1.5, cow: 2.03, cowred: 2.03, donkey: 1.3, ibex: 1.2, stork: 0.7, heron: 0.6, turtle: 0.6, hare: 0.55, deer: 1.15, boar: 1.0, sheep: 0.95, penguin: 0.85, fox: 0.85, rabbit: 0.55, frog: 0.5, goose: 0.6, duck: 0.45, crow: 0.4, hedgehog: 0.4, meerkat: 0.42, eagle: 0.8 };
/** The same shape for the other side. Turned over by its scale it would show its inside: the card draws all of one shape the same way round. */
const flip = (key: string) => { const old = cache.get(`${key}~`); if (old) return old; const g = cache.get(key)!.clone(); for (const name of ['position', 'normal', 'color']) { const a = g.attributes[name].array; for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; } if (name !== 'color') for (let i = 0; i < a.length; i += 3) a[i] *= -1; } cache.set(`${key}~`, g); return g; };
/** Skeleton of an animal: its parts hang from `root` ready to be moved. */
export function animal(kind: string) {
  const k = KIND[kind], root = new THREE.Group(), hull = new THREE.Object3D(), body = part(geo(`a${kind}b`, k.body), hull), head = kind === 'frog' ? new THREE.Object3D() : part(geo(`a${kind}h`, k.head), body, ...k.neck);
  const legs = k.hips.map((h, i) => part(geo(`a${kind}l${i > 1}`, () => k.leg(i > 1)), hull, ...h)), shins = k.shin ? legs.map((l, i) => part(geo(`a${kind}s${i > 1}`, () => k.shin!(i > 1)), l, ...k.knee!(i > 1))) : []; root.add(hull); if (kind === 'frog') legs[0].userData.geo = flip(`a${kind}lfalse`);
  const pair = (key: string, make: () => Geo, to: THREE.Object3D, at: [number, number, number]) => [1, -1].map((e) => { const g = geo(`a${kind}${key}`, make); return part(e > 0 ? g : flip(`a${kind}${key}`), to, at[0] * e, at[1], at[2]); });
  const wings = k.wing ? pair('w', k.wing, body, k.pin!) : [], ears = k.ear ? pair('e', k.ear, head, k.lobe!) : [], tail = k.tail ? part(geo(`a${kind}t`, k.tail), body, ...k.dock!) : null; for (const w of wings) w.rotation.order = 'ZYX'; head.rotation.order = 'YXZ';
  return { k, root, hull, body, head, legs, shins, ears, wings, tail };
}
type Creature = ReturnType<typeof animal> & { kind: string; home: P; to: P; wait: number; v: number; scare: number; /** Steps taken, as an angle: it follows the distance covered, so legs never race ahead of the body. */ phase: number; air: number; calm: number; down: number; seed: number; /** Seconds left of a call with the head held high. */ cry?: number; /** What it does while it stands, for how long already, and seconds until the next time. */ way?: HabitName; since?: number; itch?: number; /** The angle it still has to turn, and how hard it speeds up. */ steer?: number; yawRate?: number; lean?: number; /** Height of a startled hop, seconds left. */ hop?: number; /** Looks around instead of running; a hedgehog rolls up. */ gape?: number; /** Metres above the ground, and where a bird is going to land. */ up?: number; fly?: boolean; pond?: Pond; lead?: Creature; swims?: boolean; wet?: boolean; /** Metres of the nest above the ground, and seconds of a round flight. */ perch?: number; live?: () => boolean; trip?: number; /** Its own trick: seconds since it began, and until the next one. */ act?: number; next?: number; rival?: Creature; /** Places a caravan walks through, over and over. */ route?: P[]; /** A cow’s patch of grass in a fenced pasture. */ patch?: P };
/** Seconds each trick takes: a stork clatters, a heron strikes, a donkey brays and kicks, a fox pounces, a penguin flaps, meerkats stand up to look out, an eagle spreads its wings. */
const TRICK: Record<string, number> = { stork: 2.4, heron: 1.3, donkey: 2.1, fox: 1, penguin: 1.6, meerkat: 4.2, eagle: 2.2 };
const LIVES: Record<Biome, string[]> = { meadow: ['sheep', 'deer', 'rabbit'], autumn: ['boar', 'fox', 'deer'], blossom: ['rabbit', 'deer', 'sheep'], snow: ['penguin', 'penguin', 'fox', 'hare'], desert: ['camel', 'camel'], swamp: ['frog', 'turtle', 'turtle', 'boar'], heath: ['deer', 'sheep', 'rabbit', 'fox'] };
/** Small herds that graze, wander and run from people who come close. They have no part in the rules. */
export class Fauna {
  obstacles(spacing: import('./spacing.ts').Spacing) {
    for(const a of this.all) if(a.root.visible && !a.fly && !a.swims && a.perch===undefined && a.kind!=='fish'){
      const y=a.root.rotation.y;
      spacing.obstacle(a.root.position,girth(a),Math.sin(y)*a.v,Math.cos(y)*a.v);
    }
  }
  private all: Creature[] = [];
  private woods: readonly { x: number; z: number; r: number }[];
  constructor(woods: readonly { x: number; z: number; r: number }[] = [], pastureVisible?: (site: number) => boolean) {
    this.woods = woods;
    const r = rng(404), homes: P[] = [];
    for (let i = 0; i < 1600 && homes.length < 34; i++) {
      const p = { x: (r() - 0.5) * (W - 24), z: (r() - 0.5) * (H - 24) }; if (!open(p) || homes.some((q) => dist(q, p) < 36)) continue; homes.push(p);
      const bm = biomeAt(p), list = MAP === 'wells' && bm !== 'desert' ? ['camel', 'rabbit', 'deer'] : LIVES[bm], kind = list[Math.floor(r() * list.length)], sep = SEP[kind] ?? 0.9;
      const count = kind === 'fox' || kind === 'boar' || kind === 'turtle' ? 1 : 2 + Math.floor(r() * 2);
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
    // Keep each calf beside its mother. Independent patches leave space for
    // a lowered muzzle and a swinging tail, even when both turn towards one another.
    for (const [site, home] of pastureSites().entries()) {
      const turn = r() * Math.PI * 2;
      for (let i = 0; i < 4; i++) {
        const angle = turn + i * Math.PI / 2 + (r() - .5) * .1;
        const patch = { x: home.x + 5 * Math.cos(angle), z: home.z + 5 * Math.sin(angle) };
        const cow = this.add(i < 2 ? 'cow' : 'cowred', home, grass(patch, r), i % 2 ? .56 : .94 + r() * .06, r);
        cow.patch = patch;
        if (pastureVisible) cow.live = () => pastureVisible(site);
      }
    }
  }
  /** Storks move into their nests: one stays at home, its mate looks for frogs below. */
  settle(nests: readonly { kind: string; x: number; z: number; y: number; live: () => boolean }[]) {
    const r = rng(733); for (const n of nests) {
      if (n.kind === 'meerkat') { for (let i = 0; i < 6; i++) { const g = i * 1.05 + r(), l = 2.4 + r() * 1.6, q = { x: n.x + Math.cos(g) * l, z: n.z + Math.sin(g) * l }; if (open(q)) this.add('meerkat', n, q, i > 3 ? 0.66 : 0.95 + r() * 0.12, r).next = 2 + r() * 9; } continue; }
      const a = this.add(n.kind, n, n, 1, r); a.live = n.live; a.perch = n.y - height(n.x, n.z); a.next = r() * 8; a.trip = -10 - r() * 30; if (n.kind === 'stork') for (let i = 0; i < 10; i++) { const g = r() * 6.28, q = { x: n.x + Math.cos(g) * 6, z: n.z + Math.sin(g) * 6 }; if (open(q)) { this.add('stork', n, q, 0.94, r); break; } } }
  }
  /** Called when an animal makes itself heard. */
  onCall: ((kind: string, at: P, young?: boolean) => void) | null = null;
  /** Called when it shakes, digs, tears grass or does something else that makes a small noise. */
  onNoise: ((name: Slot, kind: string, at: P) => void) | null = null;
  /** Called when a foot that can be heard comes down. */
  onStep: ((kind: string, at: P, run: boolean) => void) | null = null;
  private quiet = 3; private last = '';
  /** Now and then one of those in the picture lifts its head and calls. Those with a trick of their own do that instead. */
  private chorus(dt: number, view: { x: number; z: number; d: number }) {
    if ((this.quiet -= dt) > 0) return; this.quiet = pause(view.d); if (view.d > CALLS) return;
    const near = this.all.flatMap((who) => { const p = who.root.position, d = Math.hypot(p.x - view.x, p.z - view.z); return who.root.visible && d < 14 + view.d * 0.45 && !who.fly && !who.rival && who.kind !== 'stork' && who.act === undefined && (belled(who.kind) || !mute(who.kind)) && (!TRICK[who.kind] || who.v < 0.1) ? [{ who, d }] : []; });
    const a = singer(near, this.last); if (!a) return; this.last = a.kind; if (TRICK[a.kind]) a.next = 0; else a.cry ??= 1.5;
  }
  /** The head goes up first, the voice follows. */
  private call(a: Creature, dt: number) {
    if (a.cry === undefined) return; const was = a.cry, p = a.root.position; a.cry -= dt; if (was >= 1.1 && a.cry < 1.1) this.onCall?.(a.kind, { x: p.x, z: p.z }, a.root.scale.x < a.k.s * 0.75); if (a.cry <= 0) a.cry = undefined;
  }
  /** Those that stand about shake, scratch, dig or look round, each kind in its own way. */
  private fidget(a: Creature, dt: number, close: boolean) {
    const p = a.root.position, busy = a.scare > 0 || a.fly || a.gape || a.act !== undefined || a.air >= 0 && a.k.gait === 'hop' || a.perch !== undefined || a.cry !== undefined;
    if (a.way) { const was = a.since!; a.since = was + dt; if (busy) { settle(a); a.way = undefined; return; } if (close) for (const s of cues(a.way, was, a.since)) this.onNoise?.(s, a.kind, { x: p.x, z: p.z }); return; }
    const ways = WAYS[a.kind]; if (!ways || a.rival || a.wet || (a.lead && a.swims)) return; a.itch = (a.itch ?? 1 + Math.random() * 7) - dt; if (a.itch > 0 || busy || a.v > 0.1) return;
    a.itch = 5 + Math.random() * 9; a.way = ways[Math.floor(Math.random() * ways.length)]; a.since = 0;
  }
  /** Feet are heard when they touch the ground, so they keep time with the picture. */
  private tramp(a: Creature, phase: number, air: number) {
    if (!this.onStep || a.fly || a.swims || a.wet || a.perch !== undefined || !FEET[a.kind]) return; const run = a.k.gait === 'walk' && a.v > a.k.pace * 1.6;
    if (a.k.gait === 'hop' ? air >= 0 && a.air < 0 : footfalls(phase, a.phase, a.k.shin && !run ? 4 : 2) > 0) this.onStep(a.kind, { x: a.root.position.x, z: a.root.position.z }, run || a.scare > 0);
  }
  /** Two ibexes: apart, up on the hind legs, together with a crack, and once more. */
  private joust(a: Creature, dt: number) {
    const b = a.rival!, A = a.root.position, B = b.root.position, h = a.home; if (a.scare > 0 || b.scare > 0 || a.gape || b.gape) { a.act = undefined; a.next = 12 + Math.random() * 10; return; }
    if (a.act === undefined) { if ((a.next! -= dt) > 0) return; const ready = [a, b].map((c, i) => { c.to = { x: h.x + (i ? 3 : -3), z: h.z }; c.wait = 1; return Math.hypot(c.root.position.x - c.to.x, c.root.position.z - c.to.z) < 0.5; }); if (ready.every(Boolean)) a.act = 0; return; }
    const was = a.act, t = (a.act += dt), one = 1.9, k = t % one; if (t > one * 3) { a.act = undefined; a.next = 14 + Math.random() * 16; a.wait = b.wait = 2; return; }
    // Rear, rush, crack, reel back. The gap is measured from the middle to each of them.
    const near = 1.42, far = 3, gap = k < 0.7 ? far : k < 1 ? far + (near - far) * ((k - 0.7) / 0.3) ** 2 : near + (far - near) * Math.min(1, (k - 1) / 0.75), up = k < 0.7 ? Math.sin(Math.min(1, k / 0.6) * Math.PI * 0.5) : Math.max(0, 1 - (k - 0.7) / 0.22), hit = k > 1 ? Math.max(0, 1 - (k - 1) / 0.5) : 0;
    if (was % one < 1 && k >= 1) this.onCall?.('horns', { x: h.x, z: h.z });
    [a, b].forEach((c, i) => { const s = i ? 1 : -1, p = i ? B : A; p.x += (h.x + s * gap - p.x) * Math.min(1, dt * 22); p.z += (h.z - p.z) * Math.min(1, dt * 12); p.y = height(p.x, p.z); let e = (i ? -Math.PI / 2 : Math.PI / 2) - c.root.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); c.root.rotation.y += e * Math.min(1, dt * 9); c.v = 0; pose(c, 0, 0); c.down = 0; c.head.rotation.y = 0;
      c.hull.rotation.x = -0.72 * up + hit * -0.1; c.hull.position.y = up * 0.3; c.hull.position.z = up * -0.35; c.head.rotation.x = up * 0.45 + (k > 0.7 && k < 1.1 ? 1.25 : 0) + Math.sin(k * 40) * 0.12 * hit; c.legs.forEach((l, n) => { l.rotation.x = n < 2 ? -1.15 * up : 0.72 * up; }); if (k > 1 && hit <= 0) c.legs.forEach((l, n) => { l.rotation.x = Math.sin(k * 12 + (n === 0 || n === 3 ? 0 : 3.14)) * 0.3; }); });
  }
  private add(kind: string, home: P, q: P, size: number, r: () => number): Creature {
    const a = animal(kind); a.root.position.set(q.x, height(q.x, q.z), q.z); a.root.rotation.y = r() * 6.28; a.root.scale.setScalar(a.k.s * size); crowd.people.add({ root: a.root, side: WILD, tint: 0, ring: null, plain: true });
    const c: Creature = { ...a, kind, home, to: { ...q }, wait: r() * 5, v: 0, scare: 0, phase: r() * 6, air: -1, calm: r(), down: 0, seed: r() * 40 }; this.all.push(c); return c;
  }
  /** Those with a place of their own: frogs and thirsty deer at the ponds, crows at the fields, geese on the banks, ducks with their young on the river, hedgehogs under the trees. */
  private guests(r: () => number) {
    const some = (n: number, gap: number, ok: (p: P) => boolean) => { const out: P[] = []; for (let i = 0; i < 6000 && out.length < n; i++) { const p = { x: (r() - 0.5) * (W - 40), z: (r() - 0.5) * (H - 40) }; if (ok(p) && out.every((q) => dist(q, p) > gap)) out.push(p); } return out; }, near = (p: P, d: number) => { for (let i = 0; i < 12; i++) { const q = { x: p.x + (r() - 0.5) * d, z: p.z + (r() - 0.5) * d }; if (open(q)) return q; } return p; }, mild = (p: P) => !['snow', 'desert'].includes(biomeAt(p)), big = (W * H) / 172800;
    for (const q of ponds()) { const marsh = biomeAt(q) === 'swamp'; for (let i = 0; i < (marsh ? 3 : 1); i++) { const a = r() * 6.28, c = this.add('frog', q, { x: q.x + Math.cos(a) * (q.r + 0.9), z: q.z + Math.sin(a) * (q.r + 0.9) }, 0.62 + r() * 0.2, r); c.pond = q; } if (!marsh) for (let i = 0; i < 2; i++) { const c = this.add('deer', q, rimOf(q, i * 1.1 + 2, 1.7), i ? 0.72 : 1, r); c.pond = q; } }
    // Herons watch the still waters. Two ibexes on every snowy meadow, and on the heights of the gorge, settle who is stronger. Donkeys carry goods around the town.
    for (const q of ponds()) if (mild(q)) { const c = this.add('heron', q, rimOf(q, r() * 6.28, 0.45), 0.9 + r() * 0.15, r); c.pond = q; }
    for (const p of some(Math.round(4 * big), 60, (q) => (biomeAt(q) === 'snow' || (MAP === 'gorge' && biomeAt(q) === 'heath')) && open(q) && [0, 1, 2, 3, 4, 5].every((i) => open({ x: q.x + Math.cos(i) * 5, z: q.z + Math.sin(i) * 5 })))) { const [a, b] = [0, 1].map((i) => this.add('ibex', p, { x: p.x + (i ? 3 : -3), z: p.z }, 1 + r() * 0.1, r)); a.rival = b; a.next = 4 + r() * 8; }
    // One caravan for every kingdom goes to and fro beside the road between its far village and the great oasis.
    if (MAP === 'wells') for (const road of ROADS.filter((_, i) => i >= CASTLES.length)) {
      const beside = (o: number) => road.map((p, i) => { const a = road[Math.max(0, i - 1)], b = road[Math.min(road.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: p.x - ((b.z - a.z) / l) * o, z: p.z + ((b.x - a.x) / l) * o }; }).filter((p, i) => i % 3 === 0 && HAMLETS.every((h, k) => dist(h, p) > VILLAGE_R[k] + 4) && !solid(p) && bank(p) > 3);
      const route = [...beside(2.6), ...beside(-2.6).reverse()]; if (route.length < 6) continue; let lead: Creature | undefined; const from = route[0], to = route[1], turn = Math.atan2(to.x - from.x, to.z - from.z); for (let i = 0; i < 6 && dist(route[0], from) < 16; i++) route.push(route.shift()!); for (let i = 0; i < 4; i++) { const c = this.add(i === 3 ? 'camel' : 'packcamel', from, { x: from.x + Math.sin(turn) * (3 - i) * 4.8, z: from.z + Math.cos(turn) * (3 - i) * 4.8 }, i === 3 ? 0.62 : 1, r); c.root.rotation.y = turn; if (lead) c.lead = lead; else c.route = route.slice(); lead = c; }
    }
    if (MAP === 'market') for (const p of some(7, 16, (q) => open(q) && Math.hypot(q.x, q.z) < 78)) this.add('donkey', p, p, 0.95 + r() * 0.12, r);
    // Pastures of the balk: cows of two coats with their calves, and flocks of sheep with lambs, each on a meadow of its own.
    const pasture = (q: P) => open(q) && biomeAt(q) === 'meadow' && Array.from({ length: 6 }, (_, i) => ({ x: q.x + Math.cos(i) * 6, z: q.z + Math.sin(i) * 6 })).every(open) && this.all.every((a) => dist(a.home, q) > 11) && this.woods.every((g) => dist(g, q) > g.r + 11), mid = MAP === 'balk' ? some(4, 30, (q) => Math.hypot(q.x, q.z) < 72 && pasture(q)) : [];
    if (MAP === 'balk') [...mid, ...some(6, 34, (q) => mid.every((o) => dist(o, q) > 34) && pasture(q))].forEach((p, i) => {
      const cows = i % 3 !== 2, n = cows ? 4 + Math.floor(r() * 2) : 6; for (let k = 0; k < n; k++) { const young = k >= n - (cows ? 1 : 2), kind = cows ? (i % 2 ? 'cowred' : 'cow') : 'sheep', own = SEP[kind]; let q = p; for (let t = 0; t < 30; t++) { const at = near(p, cows ? 15 : 11); q = at; if (this.all.every((o) => dist(o.root.position, at) > own + (SEP[o.kind] ?? 0.9))) break; } this.add(kind, p, q, young ? 0.58 : 0.92 + r() * 0.14, r); }
    });
    for (const f of FIELDS) { const at = { x: f.x + Math.cos(f.rot) * (f.w / 2 + 3.6), z: f.z - Math.sin(f.rot) * (f.w / 2 + 3.6) }; for (let i = 0; i < 4; i++) this.add('crow', at, near(at, 5), 0.9 + r() * 0.2, r); }
    for (const p of some(Math.round(4 * big), 70, (q) => open(q) && mild(q) && bank(q) > 3 && bank(q) < 8)) for (let i = 0; i < 4; i++) this.add('goose', p, near(p, 5), i === 3 ? 0.6 : 0.9 + r() * 0.15, r);
    for (const p of some(Math.round(5 * big), 60, (q) => afloat(q) && mild(q))) { let lead: Creature | undefined; for (let i = 0; i < 4; i++) { const c = this.add('duck', p, { x: p.x - i * 0.7, z: p.z }, i ? 0.5 : 1, r); c.swims = true; c.lead = lead; lead = c; } }
    for (const p of some(Math.round(6 * big), 50, (q) => open(q) && ['autumn', 'meadow', 'heath'].includes(biomeAt(q)) && FORESTS.some((f) => dist(f, q) < f.r + 9 && q.z > f.z + f.r * 0.7))) this.add('hedgehog', p, p, 0.95 + r() * 0.2, r);
    for (let i = 0; i < 2; i++) { const a = animal('fish'), drop = [0, 1].map(() => { const o = new THREE.Group(); part(geo('splash', splash), o); o.visible = false; return o; }); a.root.visible = false; a.root.scale.setScalar(a.k.s); a.root.rotation.order = 'YXZ'; for (const o of [a.root, ...drop]) crowd.people.add({ root: o, side: WILD, tint: 0, ring: null, plain: true }); this.fish.push({ root: a.root, drop, t: -2 - i * 3, x: 0, z: 0, a: 0 }); }
    this.spray = Array.from({ length: 3 }, () => { const o = new THREE.Group(); part(geo('splash', splash), o); o.visible = false; crowd.people.add({ root: o, side: WILD, tint: 0, ring: null, plain: true }); return { o, t: 1 }; });
  }
  /** Every now and then an animal at rest does what it is known for. */
  private trick(a: Creature, dt: number) {
    const long = TRICK[a.kind]; if (!long || a.scare > 0 || a.fly || (a.trip ?? -1) > 0) { a.act = undefined; return; } const p = a.root.position;
    if (a.act === undefined) { a.next = (a.next ?? 3 + Math.random() * 14) - dt; if (a.next > 0 || a.way || a.v > 0.1 || a.air >= 0 || (a.pond && Math.hypot(p.x - a.to.x, p.z - a.to.z) > 0.5)) return; a.act = 0; a.next = (9 + Math.random() * 18) * (a.kind === 'stork' ? 4 : 1); if (a.kind === 'meerkat') for (const q of this.all) if (q !== a && q.home === a.home && q.act === undefined) q.next = 0.1 + Math.random() * 0.7; if (a.kind !== 'heron') this.onCall?.(a.kind, { x: p.x, z: p.z }); return; }
    const was = a.act; a.act += dt; if (a.kind === 'heron' && was < 0.62 && a.act >= 0.62) { const h = a.root.rotation.y; this.plop(p.x + Math.sin(h) * 1.4, p.y - 0.25, p.z + Math.cos(h) * 1.4); this.onCall?.('heron', { x: p.x, z: p.z }); } if (a.act > long) a.act = undefined;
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
  poke(p: P): { kind: string; x: number; z: number; young: boolean } | null {
    let a: Creature | null = null, bd = 2.2; for (const q of this.all) { const d = q.root.visible ? Math.hypot(q.root.position.x - p.x, q.root.position.z - p.z) : 9; if (d < bd) { bd = d; a = q; } } if (!a) return null;
    const at = a.root.position, out = { kind: a.kind, x: at.x, z: at.z, young: a.root.scale.x < a.k.s * 0.75 }; a.hop = 0.5;
    if (TRICK[a.kind] && !['fox', 'penguin', 'heron'].includes(a.kind)) { a.act = 0; a.hop = 0; } else if (a.kind === 'turtle') { a.gape = 3.5; a.hop = 0; } else if (a.kind === 'sheep' || a.kind === 'camel' || a.kind === 'packcamel' || cattle(a)) a.gape = 1.8; else if (a.kind === 'hedgehog') { a.gape = 3.5; a.hop = 0; } else this.startle(a, p); return out;
  }
  private startle(a: Creature, f: P) {
    const p = a.root.position; a.gape = 0;
    if (a.kind === 'frog' && a.pond && !a.wet && !a.pond.dry?.()) { const t = Math.random() * 6.28, d = a.pond.r * 0.45 * Math.random(); a.to = { x: a.pond.x + Math.cos(t) * d, z: a.pond.z + Math.sin(t) * d }; a.scare = 2; a.calm = 0; a.wait = 5 + Math.random() * 5; return; }
    if (a.kind === 'crow') { this.onCall?.('crow', { x: p.x, z: p.z }); for (const q of this.all) if (q.kind === 'crow' && !q.fly && dist(q.root.position, p) < 7) { let to: P = { x: q.home.x + Math.random(), z: q.home.z + Math.random() }; for (let n = 0; n < 8; n++) { const g = Math.random() * 6.28, l = 9 + Math.random() * 9, at = { x: q.home.x + Math.cos(g) * l, z: q.home.z + Math.sin(g) * l }; if (open(at) && dist(at, q.root.position) > 5) { to = at; break; } } q.to = to; if (!q.fly) this.onNoise?.('takeoff', 'crow', { x: p.x, z: p.z }); q.fly = true; q.up ??= 0; q.scare = 3; q.wait = 3 + Math.random() * 5; } return; }
    if (a.kind === 'heron' || a.kind === 'stork') { const g = Math.random() * 6.28; a.to = a.pond ? rimOf(a.pond, Math.atan2(p.z - a.pond.z, p.x - a.pond.x) + 2 + Math.random() * 2, 0.45) : { x: a.home.x + Math.cos(g) * 7, z: a.home.z + Math.sin(g) * 7 }; this.onNoise?.('takeoff', a.kind, { x: p.x, z: p.z }); a.fly = true; a.up ??= 0; a.scare = 2.5; a.act = undefined; a.wait = 6; return; }
    const fits = a.swims ? afloat : open; for (const turn of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4]) { const g = Math.atan2(p.x - f.x, p.z - f.z) + turn, l = a.swims ? 6 : 11, q = { x: p.x + Math.sin(g) * l, z: p.z + Math.cos(g) * l }; if (fits(q)) { a.to = q; a.scare = 2; if (!TRICK[a.kind] && !mute(a.kind) && Math.random() < 0.4) a.cry ??= 1.15; a.wait = 1.5 + Math.random() * 3; if (a.kind === 'goose') a.hop = 0.5; break; } }
  }
  dispose() { const own = new Set<THREE.Object3D>([...this.all.map((a) => a.root), ...this.fish.flatMap((f) => [f.root, ...f.drop]), ...this.spray.map((q) => q.o)]); for (const q of [...crowd.people]) if (own.has(q.root)) crowd.people.delete(q); }
  update(dt: number, folk: Iterable<P>, view: { x: number; z: number; d: number }, time = 0) {
    const near = [...folk]; this.chorus(dt, view);
    // Swimmers drift apart. Those on land walk: see below.
    if (view.d < 150) {
      const walking = this.all.filter((a) => a.root.visible && a.swims && !a.fly && !a.lead && !a.route && a.perch === undefined && a.kind !== 'ibex');
      for (let i = 0; i < walking.length; i++) {
        const a = walking[i], A = a.root.position, ra = girth(a);
        for (let j = i + 1; j < walking.length; j++) {
          const b = walking[j];
          const B = b.root.position, x = A.x - B.x, z = A.z - B.z, R = ra + girth(b);
          if (Math.abs(x) > R || Math.abs(z) > R) continue;
          const d = Math.hypot(x, z) || 0.01, m = Math.min((R - d) / 2, dt * 1.5);
          if (m > 0) { A.x += (x / d) * m; A.z += (z / d) * m; B.x -= (x / d) * m; B.z -= (z / d) * m; }
        }
      }
    }
    for (const a of this.all) {
      const p = a.root.position; a.root.visible = Math.hypot(p.x - view.x, p.z - view.z) < 45 + view.d * 0.9 && (!a.live || a.live()); if (!a.root.visible) continue;
      if (a.scare < 0.5) { const f = near.find((q) => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 42); if (f && a.perch === undefined && !a.route && (!a.lead || a.swims)) { if (a.kind === 'hedgehog' || a.kind === 'turtle') a.gape = 2.5; else if (a.kind === 'donkey' || cattle(a)) a.gape = Math.max(a.gape ?? 0, 0.4); else this.startle(a, f); } }
      a.scare = Math.max(0, a.scare - dt); a.gape = Math.max(0, (a.gape ?? 0) - dt); a.hop = Math.max(0, (a.hop ?? 0) - dt); const { phase, air } = a, speed = a.v; this.call(a, dt);
      if (a.rival) this.joust(a, dt); if (a.kind === 'ibex' && (a.act !== undefined || this.all.some((q) => q.rival === a && q.act !== undefined))) continue;
      if (a.yawRate && (a.gape || a.way || a.act !== undefined)) a.yawRate = 0;
      this.trick(a, dt); this.fidget(a, dt, view.d < STEPS); if (a.perch !== undefined) roost(a, dt); else if (a.act !== undefined || a.way) a.v = 0; else if (a.fly) soar(a, dt); else if (a.lead) trail(a, dt); else if (a.route && !a.gape) march(a, dt); else if (!a.gape) step(a, dt); else a.v = 0;
      if (!a.fly && !a.swims && a.perch === undefined) { const by = beside(p); if (by) { p.x = by.x; p.z = by.z; p.y = height(by.x, by.z); a.to = by; } }
      if (a.pond && a.kind === 'frog') { const wet = Math.hypot(p.x - a.pond.x, (p.z - a.pond.z) / 0.86) < a.pond.r * 0.94 && a.air < 0 && !a.pond.dry?.(); if (wet && !a.wet) this.plop(p.x, p.y + 0.1, p.z); a.wet = wet; } const t = time + a.seed; a.lean = (a.lean ?? 0) + (Math.max(-1, Math.min(1, (a.v - speed) / (dt || 1) / (a.k.pace * 3))) - (a.lean ?? 0)) * Math.min(1, dt * 5);
      if (view.d < STEPS) { this.tramp(a, phase, air); if (!a.way && a.down > 0.85 && a.v < 0.1 && GRAZERS.has(a.kind) && bites(t - dt, t)) this.onNoise?.('graze', a.kind, { x: p.x, z: p.z }); } pose(a, dt, t); flourish(a, dt, t); if (a.way && !habit(a, a.way, a.since!)) a.way = undefined;
    }
    this.leap(dt, view);
    // Herd members give each other room on their own feet: being pushed looked like sliding on ice.
    const herd = this.all.filter((a) => a.root.visible && !apart(a));
    for (let i = 0; i < herd.length; i++) {
      const a = herd[i], ra = SEP[a.kind] ?? 0.9, A = a.root.position;
      for (let j = i + 1; j < herd.length; j++) {
        const b = herd[j];
        const B = b.root.position, minD = ra + (SEP[b.kind] ?? 0.9);
        const dx = A.x - B.x, dz = A.z - B.z;
        if (Math.abs(dx) > minD || Math.abs(dz) > minD) continue;
        const d = Math.hypot(dx, dz) || 0.01;
        if (d < minD) {
          const nx = dx / d, nz = dz / d; giveWay(a, nx, nz, minD - d); giveWay(b, -nx, -nz, minD - d);
        }
      }
    }
  }
}
/** Somebody is too close: whoever is not walking away from him already does so now. `nx`, `nz` point away from the other one. */
function giveWay(a: Creature, nx: number, nz: number, by: number) {
  // A visitor can go around a grazing cow. A target outside its patch would strand it at the edge.
  if (a.patch) return;
  const p = a.root.position, x = a.to.x - p.x, z = a.to.z - p.z, l = Math.hypot(x, z); if (l > 0.35 && x * nx + z * nz > l * 0.3) return;
  const far = by + 0.7; for (const turn of [0, 0.7, -0.7, 1.2, -1.2]) { const c = Math.cos(turn), s = Math.sin(turn), q = { x: p.x + (nx * c - nz * s) * far, z: p.z + (nz * c + nx * s) * far }; if (open(q)) { a.to = q; return; } }
  a.to = { x: p.x, z: p.z };
}
const cattle = (a: { kind: string }) => a.kind === 'cow' || a.kind === 'cowred';
/** Room an animal takes up, as a radius. */
const girth = (a: Creature) => (a.k.gait === 'walk' && a.kind !== 'hedgehog' ? (a.kind === 'camel' ? 1.5 : a.kind === 'meerkat' ? 0.34 : cattle(a) ? 1.25 : a.kind === 'fox' ? 0.6 : 0.95) : a.kind === 'goose' ? 0.5 : 0.36) * a.root.scale.x;
/** A place at the edge of a pond. */
const rimOf = (q: Pond, a: number, out: number): P => ({ x: q.x + Math.cos(a) * (q.r + out), z: q.z + Math.sin(a) * (q.r * 0.86 + out) });
/** Level of the river, and open water away from bridges. */
const POND = -1.2;
function afloat(p: P) {
  if (Math.abs(p.x) >= W / 2 - 8 || Math.abs(p.z) >= H / 2 - 8 || bank(p) >= -2.1) return false;
  // Leave the cloister and the drifting candles clear. Ducks keep to the inlets.
  if (MAP === 'bells') return Math.hypot(p.x, p.z) > 40 && !onBridge(p, 2.5);
  return BRIDGES.every((b) => dist(b, p) > 7);
}
/** Turns bit by bit towards an angle, at `rate` a second, and returns what was missing. */
const face = (o: THREE.Object3D, to: number, k: number) => { let e = to - o.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); o.rotation.y += e * Math.min(1, k); return e; };
/** A bird on its way: up in a moment, straight across, and down along a slope that ends where it lands. */
function soar(a: Creature, dt: number) {
  const p = a.root.position, dx = a.to.x - p.x, dz = a.to.z - p.z, d = Math.hypot(dx, dz); a.v = 0; a.up = (a.up ?? 0) + (Math.min(4.2, Math.max(0, d - 0.8) * 0.65) - (a.up ?? 0)) * Math.min(1, dt * 3.4);
  if (d > 0.02) { const e = d > 0.4 ? face(a.root, Math.atan2(dx, dz), dt * 8) : 0, m = Math.min(d, Math.min(7, 2 + d * 1.3) * Math.max(0.2, Math.cos(e)) * dt); p.x += (dx / d) * m; p.z += (dz / d) * m; }
  p.y = height(p.x, p.z) + a.up; if (d < 0.35 && a.up < 0.12) { a.fly = false; a.up = 0; a.air = -1; a.calm = 1; a.to = { x: p.x, z: p.z }; p.y = height(p.x, p.z); }
}
/** A stork at home, and its round above the fields: out of the nest, a wide circle on still wings, and back. */
function roost(a: Creature, dt: number) {
  const p = a.root.position, h = a.home, top = height(h.x, h.z) + a.perch!, far = a.kind === 'eagle', long = far ? 17 : 11; a.v = 0; a.trip = (a.trip ?? -20) + dt; a.scare = 0; if (a.act !== undefined && a.trip > 0) a.trip = -3;
  if (a.trip <= 0) { a.fly = false; p.set(h.x, top, h.z); if (a.trip > -1.2) face(a.root, Math.atan2(-Math.sin(a.seed), Math.cos(a.seed)), dt * 4); return; } if (a.trip >= long) { a.trip = -25 - Math.random() * 30; a.fly = false; return; }
  // Off with a push and in at speed: slow ends would leave it beating its wings on the spot.
  const k = a.trip / long, r = 0.07, u = (k < r ? (k * k) / (2 * r) : k > 1 - r ? 1 - r - ((1 - k) * (1 - k)) / (2 * r) : k - r / 2) / (1 - r), g = u * 6.283 * (far ? 2 : 1) + a.seed, R = far ? 17 : 13, cx = h.x - Math.cos(a.seed) * R, cz = h.z - Math.sin(a.seed) * R; a.fly = true; p.set(cx + Math.cos(g) * R, top + Math.sin(k * Math.PI) * (far ? 7 : 3.6), cz + Math.sin(g) * R); face(a.root, Math.atan2(-Math.sin(g), Math.cos(g)), dt * 10); a.hull.rotation.z = 0;
}
/** The first camel of a caravan. A place that has been built over is left out. */
function march(a: Creature, dt: number) {
  const p = a.root.position, r = a.route!, to = r[0], dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz); if (d < 1.2 || beside(to)) { r.push(r.shift()!); return; }
  let e = Math.atan2(dx, dz) - a.root.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); a.root.rotation.y += Math.sign(e) * Math.min(Math.abs(e), dt * 0.9); a.v += (a.k.pace * (Math.abs(e) > 1 ? 0.55 : 1) - a.v) * Math.min(1, dt * 2); const m = a.v * dt, h = a.root.rotation.y; p.x += Math.sin(h) * m; p.z += Math.cos(h) * m; p.y = height(p.x, p.z); a.phase += (m / a.k.stride) * Math.PI * 2;
}
/** Ducklings swim in the wake of the one before them, and camels walk in line. */
function trail(a: Creature, dt: number) {
  if (!a.swims) {
    const p = a.root.position, l = a.lead!.root.position, h = a.lead!.root.rotation.y, dx = l.x - Math.sin(h) * 2.4 - p.x, dz = l.z - Math.cos(h) * 2.4 - p.z, d = Math.hypot(dx, dz), want = Math.max(0, Math.min(1.7, (d - 2.1) * 1.6)); a.v += (want - a.v) * Math.min(1, dt * 3); const m = a.v * dt; if (m > 0.0005) { p.x += (dx / d) * m; p.z += (dz / d) * m; let e = Math.atan2(dx, dz) - a.root.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); a.root.rotation.y += e * Math.min(1, dt * 2.6); } p.y = height(p.x, p.z); a.phase += (m / a.k.stride) * (a.k.s / a.root.scale.x) * Math.PI * 2; return;
  }
  const p = a.root.position, l = a.lead!.root.position, h = a.lead!.root.rotation.y, gap = a.lead!.lead ? 0.62 : 0.85, dx = l.x - Math.sin(h) * gap - p.x, dz = l.z - Math.cos(h) * gap - p.z, d = Math.hypot(dx, dz), v = Math.min(4, d * 2.2); a.v = v; if (d > 0.04) { const m = Math.min(d, v * dt); p.x += (dx / d) * m; p.z += (dz / d) * m; let e = (d > 0.25 ? Math.atan2(dx, dz) : h) - a.root.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); a.root.rotation.y += e * Math.min(1, dt * 5); } p.y = POND;
}
/** What `pose` does not know: wings, startled hops, curious looks, spines and wet feet. */
function flourish(a: Creature, dt: number, t: number) {
  const hop = a.hop ?? 0; if (hop > 0) a.hull.position.y += Math.sin((hop / 0.5) * Math.PI) * 0.35; if (a.swims) { a.root.position.y = POND + Math.sin(t * 1.9) * 0.025; a.hull.rotation.z = Math.sin(t * 1.4) * 0.05; }
  if (a.wet) a.hull.position.y -= a.air < 0 ? 0.2 : 0;
  const act = a.act ?? -1, wader = a.kind === 'stork' || a.kind === 'heron' || a.kind === 'eagle';
  // Up on the hind legs, straight as a post, and a slow look to both sides.
  if (a.kind === 'meerkat') { const k = act < 0 ? 0 : Math.min(1, act * 4) * Math.min(1, (4.2 - act) * 4); a.hull.rotation.x = -1.25 * k; if (k) { a.hull.position.y += 0.42 * k; a.hull.position.z = 0.3 * k; a.head.rotation.x = 1.25 * k - 0.1; a.head.rotation.y = Math.sin(act * 2.2 + a.seed) * 0.9 * k; a.legs.forEach((l, i) => { l.rotation.x = i < 2 ? 0.75 * k : 1.25 * k; }); } else a.hull.position.z = 0; }
  if (wader && !a.fly && a.kind !== 'eagle') {
    // One leg is enough to stand on.
    const lift = a.v < 0.05 && Math.sin(t * 0.23) > -0.1 ? 1 : 0; a.hull.userData.k = (a.hull.userData.k ?? 0) + (lift - (a.hull.userData.k ?? 0)) * Math.min(1, dt * 3); const k = a.hull.userData.k as number, l = a.legs[1]; l.rotation.x += k * 0.55; l.scale.y = 1 - k * 0.55; if (a.v > 0.1) a.head.position.z = a.k.neck[2] + Math.sin(a.phase * 2) * 0.07;
    if (a.kind === 'stork' && act >= 0) { const b = Math.min(1, act * 3.5) * Math.min(1, (2.4 - act) * 3); a.head.rotation.set(-2.1 * b + Math.sin(act * 60) * 0.09 * b, 0, 0); a.head.position.y = a.k.neck[1] + 0.06 * b; } else a.head.position.y = a.k.neck[1];
    if (a.kind === 'heron') { const w = act < 0 ? 0 : act < 0.55 ? act / 0.55 : act < 0.62 ? 1 - (act - 0.55) / 0.035 : act < 0.8 ? -1 : -1 + (act - 0.8) / 0.5; a.head.rotation.x = act < 0 ? (a.v < 0.1 ? 0.12 + Math.sin(t * 0.5) * 0.08 : a.head.rotation.x) : w > 0 ? -0.35 * w : -1.95 * w; a.head.scale.y = 1 - Math.max(0, w) * 0.28; a.body.rotation.x = w < 0 ? -0.55 * w : 0; }
  }
  if (a.kind === 'eagle' && !a.fly) { const k = act < 0 ? 0 : Math.min(1, act * 4) * Math.min(1, (2.2 - act) * 3); a.down = 0; a.head.rotation.x = 0.1 - 0.55 * k; a.head.rotation.y = k ? 0 : Math.round(Math.sin(t * 0.7) * 2.4) * 0.42; a.legs.forEach((l) => { l.rotation.x = 0; }); }
  if (a.kind === 'donkey') { a.body.rotation.x = 0; if (act >= 0) { const saw = Math.sin(act * 11), kick = act > 1.3 ? Math.sin(Math.min(1, (act - 1.3) / 0.7) * Math.PI) : 0; a.head.rotation.x = -0.55 * Math.min(1, act * 5) * (1 - kick) + saw * 0.16 * (1 - kick) + kick * 0.5; a.hull.rotation.x = kick * 0.42; a.hull.position.y += kick * 0.32; a.legs.forEach((l, i) => { l.rotation.x = i < 2 ? -0.42 * kick : 1.25 * kick; }); } }
  // Cows chew, flick their ears of flies with a toss of the head, and swing their tails. The small ones caper.
  if (cattle(a) && a.tail) { const flick = Math.max(0, Math.sin(t * 0.7)) ** 3; a.tail.rotation.set(0.12 + flick * 0.35, 0, Math.sin(t * 5.5) * (0.12 + flick * 0.75)); if (a.v < 0.1 && a.down < 0.4) a.head.rotation.z = Math.sin(t * 4.4) * 0.05 + Math.max(0, Math.sin(t * 0.43)) ** 12 * Math.sin(t * 17) * 0.22; else a.head.rotation.z = 0; a.head.position.y = a.k.neck[1] - .55 * a.down;
    a.head.position.z = a.k.neck[2] + .1 * a.down; }
  quirks(a, t);
  if (a.kind === 'fox' && act >= 0) { const k = act, coil = k < 0.3 ? Math.sin((k / 0.3) * Math.PI) : 0, j = Math.max(0, Math.min(1, (k - 0.3) / 0.55)); a.hull.position.y += Math.sin(j * Math.PI) * 1.05 - coil * 0.16; a.hull.position.z = j * 0; a.hull.rotation.x = j > 0 && j < 1 ? -0.75 + j * 1.9 : 0; a.head.rotation.x = j > 0.4 ? 0.7 : -0.2; a.legs.forEach((l, i) => { if (j > 0 && j < 1) l.rotation.x = i < 2 ? -0.9 : 0.9; }); }
  if (a.kind === 'penguin') {
    // Two notes and beating flippers when it is happy; flat on the belly when it is in a hurry.
    const flat = a.scare > 0 && a.v > 0.9 ? 1 : 0; a.air += (flat - Math.max(0, a.air)) * Math.min(1, dt * 7); const k = Math.max(0, a.air); a.hull.rotation.x = k * 1.42; a.hull.position.y += k * 0.34; a.hull.position.z = k * -0.55; if (k > 0.1) { a.head.rotation.x = -1.15 * k; a.hull.rotation.z *= 1 - k * 0.6; } else if (act >= 0) { a.head.rotation.x = -0.75 * Math.min(1, act * 4) * Math.min(1, (1.6 - act) * 4); a.hull.position.y += Math.abs(Math.sin(act * 10)) * 0.09; a.hull.rotation.z = Math.sin(act * 10) * 0.12; }
  }
  if (a.kind === 'turtle') { const k = a.gape ? 1 : 0; a.air += (k - Math.max(0, a.air)) * Math.min(1, dt * (k ? 9 : 1.6)); const q = Math.max(0, a.air); a.head.position.z = a.k.neck[2] - q * 0.3; a.head.scale.setScalar(1 - q * 0.5); a.legs.forEach((l, i) => { l.scale.setScalar(1 - q * 0.8); l.position.x = a.k.hips[i][0] * (1 - q * 0.45); }); a.hull.position.y -= q * 0.06; a.hull.rotation.z = q * Math.sin(t * 6) * 0.03; }
  if (a.gape && cattle(a)) {
    a.head.rotation.y += (.38 * Math.sin(t * .81) - a.head.rotation.y) * (1 - Math.exp(-dt * 2));
  } else if (a.gape && a.kind !== 'hedgehog' && a.kind !== 'turtle') { a.head.rotation.x += (-0.15 - a.head.rotation.x) * Math.min(1, dt * 9); a.head.rotation.y = Math.sin(a.gape * 3.4) * 0.75; }
  if (a.kind === 'hedgehog') { const k = a.gape ? 1 : 0; a.down += (k - a.down) * Math.min(1, dt * 9); a.head.scale.setScalar(1 - a.down * 0.75); a.head.position.z = a.k.neck[2] - a.down * 0.2; a.head.rotation.x = 0; for (const l of a.legs) l.visible = a.down < 0.5; a.body.scale.set(1 + a.down * 0.06, 1 + a.down * 0.16, 1 - a.down * 0.04); a.hull.position.y -= a.down * 0.04; }
  // Folded wings rest along the body; spread ones reach out to the side and beat.
  if (wader) { const glide = a.kind !== 'heron' && (a.trip ?? 0) > 1.6 && (a.trip ?? 0) < 9 ? 0.12 : 1, to = a.fly ? 1 : (a.act ?? -1) > 0 && (a.act ?? 0) < TRICK[a.kind] - 0.4 ? (a.kind === 'eagle' ? 0.8 : a.kind === 'stork' ? 0.16 : 0) : 0; a.down = a.fly ? 0 : a.down; const u = a.hull.userData as { on?: number }, on = (u.on = (u.on ?? 0) + (to - (u.on ?? 0)) * Math.min(1, dt * 6)), beat = Math.sin(t * 7) * glide; a.wings.forEach((w, i) => { const e = i ? -1 : 1; w.rotation.set(0, e * on * -1.45, e * on * (0.12 + beat * 0.55)); w.scale.set(1 + on * 0.5, 1 + on * 0.5, 1 + on * 1.1); }); if (a.fly) { a.legs.forEach((l) => { l.rotation.x = 1.35; l.scale.y = 1; }); a.hull.rotation.x = 0.12; a.head.rotation.set(a.kind === 'heron' ? 0.2 : 0.62, 0, 0); a.hull.rotation.z = a.perch !== undefined ? 0.28 : 0; a.root.position.y += 0; } else if (on > 0.02 && a.perch !== undefined) a.hull.rotation.set(0, 0, 0); } else if (a.wings.length) { const on = a.fly ? 1 : a.scare > 0.4 || hop > 0 ? 0.8 : Math.max(0, Math.sin(t * 0.37) - 0.985) * 50, beat = Math.sin(t * (a.fly ? 17 : 22)); a.wings.forEach((w, i) => { const e = i ? -1 : 1; w.rotation.set(0, e * on * -1.35, e * on * (0.25 + beat * 0.75)); const g = 1 + on * (a.kind === 'crow' ? 1.1 : 0.5); w.scale.set(1 + on * 0.4, 1, g); }); if (a.fly) for (const l of a.legs) l.rotation.x = 1.1; }
}
// A few steps between mouthfuls. The path curves slightly outside the targets.
function grass(patch: P, r: () => number, from?: P): P {
  const angle = from ? Math.atan2(patch.z - from.z, patch.x - from.x) + (r() - .5) * 2.4 : r() * Math.PI * 2;
  const d = .9 + .5 * r();
  return { x: patch.x + d * Math.cos(angle), z: patch.z + d * Math.sin(angle) };
}

// Cattle look into the turn, then follow with their shoulders. Even a tight
// reversal takes several planted steps. Avoid switching sides at +/- pi.
function cattleStep(a: Creature, dt: number, error: number, distance: number, floor = height) {
  const p = a.root.position, scale = a.root.scale.x, rate = a.yawRate ?? 0;
  if (Math.abs(error) > 2.85 && rate * error < 0) error += Math.sign(rate) * 2 * Math.PI;
  const target = THREE.MathUtils.clamp(error * 2.3, -1.02, 1.02);
  a.yawRate = rate + THREE.MathUtils.clamp(target - rate, -2.35*dt, 2.35*dt);
  const angle = a.yawRate * dt;
  a.root.rotation.y += angle;
  a.steer = error;
  const speed = a.k.pace * (.24 + .76 * Math.max(0, Math.cos(error))) * Math.min(1, distance);
  a.v += (speed - a.v) * (1 - Math.exp(-dt * 2.8));
  const q = { x: p.x + Math.sin(a.root.rotation.y) * a.v * dt, z: p.z + Math.cos(a.root.rotation.y) * a.v * dt };
  if (a.patch && dist(q, a.patch) > 1.65) a.v = 0;
  else p.set(q.x, floor(q.x, q.z), q.z);
  const travel = Math.hypot(a.v * dt, .68 * scale * angle);
  a.phase += travel * a.k.s / (scale * a.k.stride) * Math.PI * 2;
}

/** Turns towards the goal and moves on. Those that hop cover ground only while they are in the air. */
function step(a: Creature, dt: number) {
  const p = a.root.position, dx = a.to.x - p.x, dz = a.to.z - p.z, d = Math.hypot(dx, dz), k = a.k, fast = a.scare > 0, was = a.v;
  if (d < 0.35 && a.air < 0) {
    a.yawRate = 0;
    a.v = Math.max(0, a.v - dt * 4);
    if ((a.wait -= dt) <= 0) {
      if (a.patch) {
        a.to = grass(a.patch, Math.random, p);
        a.wait = 3 + Math.random() * 6;
        return;
      }
      const g = Math.random() * 6.28, l = Math.random() * 8, q = a.pond ? (a.kind === 'frog' && Math.random() < 0.3 ? { x: a.pond.x + Math.cos(g) * a.pond.r * 0.4, z: a.pond.z + Math.sin(g) * a.pond.r * 0.4 } : rimOf(a.pond, a.kind !== 'frog' ? Math.atan2(p.z - a.pond.z, p.x - a.pond.x) + (Math.random() - 0.5) * 1.6 : g, a.kind === 'frog' ? 0.5 + Math.random() * 1.2 : a.kind === 'heron' ? 0.45 : 1.7)) : { x: a.home.x + Math.cos(g) * l * (a.swims ? 1.6 : 1), z: a.home.z + Math.sin(g) * l * (a.swims ? 1.6 : 1) }; if (a.pond || (a.swims ? afloat(q) : open(q) && biomeAt(q) === biomeAt(a.home))) a.to = q; a.wait = (a.swims ? 0.5 : 3) + Math.random() * 8;
    }
    if (a.pond && a.kind !== 'frog') { let e = Math.atan2(a.pond.x - p.x, a.pond.z - p.z) - a.root.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); a.root.rotation.y += e * Math.min(1, dt * 2.5); }
    return;
  }
  let e = Math.atan2(dx, dz) - a.root.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); a.steer = e; let m = 0;
  if (cattle(a)) return cattleStep(a, dt, e, d);
  if (k.gait === 'hop') {
    if (a.air < 0) { a.calm -= dt; a.root.rotation.y += Math.sign(e) * Math.min(Math.abs(e) * Math.min(1, dt * 7), dt * 8); if (a.calm <= 0 && Math.abs(e) < 0.3) a.air = 0; a.v = 0; }
    else { a.air += dt / k.stride; m = Math.min(d, ((fast ? k.flee : k.pace) / k.stride) * dt); a.v = 1; if (a.air >= 1) { a.air = -1; a.calm = fast ? 0.12 : 0.5 + Math.random() * 1.6; } }
  } else { // It goes where it looks, so a turn is a tight curve and nobody moves sideways or backwards.
    const want = (fast ? k.flee : k.pace) * Math.min(1, 0.25 + d / 2) * Math.max(0.2, Math.cos(e)); a.v = was + (want - was) * Math.min(1, dt * (want < was ? 6 : 2.5)); m = Math.min(d, a.v * dt); a.root.rotation.y += Math.sign(e) * Math.min(Math.abs(e), Math.max(Math.abs(e) * (fast ? 5 : 2.6), 0.9) * dt); }
  if (m > 0) {
    const h = a.root.rotation.y, q = { x: p.x + Math.sin(h) * m, z: p.z + Math.cos(h) * m };
    p.set(q.x, height(q.x, q.z), q.z);
    a.phase += (m / k.stride) * Math.PI * 2 * (k.gait === 'walk' && a.v > k.pace * 1.6 ? 0.62 : 1) * (k.shin ? k.s / a.root.scale.x : 1);
  }
}
function pose(a: Creature, dt: number, t: number) {
  const { k, hull, body, head, legs } = a, on = Math.min(1, Math.max(Math.abs(a.yawRate ?? 0), a.v / (k.pace * 0.6))), s = Math.sin(a.phase), soft = Math.min(1, dt * 3);
  // Resting animals lower their heads for a while, then look around.
  const rest = on < 0.2 && a.scare <= 0, cry = a.cry === undefined ? 0 : Math.sin(Math.min(1, (1.5 - a.cry) / 0.35, a.cry / 0.35) * Math.PI * 0.5), eat = rest && !cry && !(a.gape && cattle(a)) && Math.sin(t * 0.33) > -0.25 ? 1 : 0; a.down += (eat - a.down) * soft; head.rotation.x = a.down * k.graze + (rest ? (Math.sin(t * 3.1) * 0.05 - (GRAZERS.has(a.kind) ? tug(t) * 0.16 : 0)) * a.down : (k.shin ? Math.cos(a.phase * 2 + 0.6) * 0.07 : s * 0.05) * on) - cry * 0.32; head.rotation.y += ((rest && !eat ? Math.sin(t * 0.9) * 0.6 : Math.max(-0.6, Math.min(0.6, (a.steer ?? 0) * 0.8)) * on) - head.rotation.y) * soft; if (rest) a.steer = 0;
  if (k.gait === 'hop') { const h = a.air >= 0 ? a.air : 0, up = Math.sin(h * Math.PI), fly = a.air >= 0 ? 1 : 0; hull.position.y = up * (a.scare > 0 ? 0.62 : 0.34); hull.rotation.x = fly * (h - 0.42) * 0.75; for (const l of legs) l.rotation.x = up * 1.15; body.scale.y = 1 - (a.air < 0 && a.calm < 0.12 ? 0.08 : 0) + Math.sin(t * 2.4) * 0.012; return; }
  if (k.gait === 'waddle') { hull.rotation.z = s * 0.14 * on; hull.position.y = Math.abs(s) * 0.03 * on; legs.forEach((l, i) => { l.position.z = (i ? s : -s) * 0.1 * on; }); return; }
  const run = Math.max(0, Math.min(1, (a.v / k.pace - 1.6) / 1.2));
  if (k.shin) return tread(a, run, on, s, t);
  // Short legs without a knee: crosswise at a walk, gathered in pairs at a run.
  const swing = (0.42 + run * 0.35) * on; legs.forEach((l, i) => { const cross = Math.sin(a.phase + (i === 0 || i === 3 ? 0 : Math.PI)), pair = Math.sin(a.phase + (i < 2 ? 0 : 2.3) + (i % 2) * 0.35); l.rotation.x = (cross * (1 - run) + pair * run) * swing; });
  hull.position.y = Math.abs(s) * 0.035 * on * (1 - run) + run * Math.max(0, s) * 0.3; hull.rotation.x = run * Math.cos(a.phase) * -0.13; body.scale.y = 1 + Math.sin(t * 1.7) * 0.008;
}
/** When each foot comes down within one stride. A walk goes hind, front, hind, front on one side after the other; a run gathers the pairs. */
const WALK = [0.25, 0.75, 0, 0.5], RUN = [0.5, 0.62, 0, 0.1];
/** A foot stays where it stands while the body passes over it, then folds at the knee and is carried forward. */
function tread(a: Creature, run: number, on: number, s: number, t: number) {
  const { k, hull, body, legs, shins } = a, L = k.reach!, duty = 0.62 - run * 0.24, reach = Math.min(0.62, Math.asin(Math.min(0.58, (duty * k.stride * (1 + run * 0.35)) / (2 * L * k.s)))), at = a.phase / (Math.PI * 2);
  const yaw = (a.yawRate ?? 0) * a.root.scale.x;
  const travel = Math.hypot(a.v, .68 * yaw);
  legs.forEach((l, i) => {
    const hind = i > 1, p = (((at - WALK[i] * (1 - run) - RUN[i] * run) % 1) + 1) % 1; let turn = 0, fold = 0;
    if (p < duty) turn = -1 + (2 * p) / duty; else { const w = (p - duty) / (1 - duty); turn = Math.cos(w * Math.PI); fold = Math.sin(Math.min(1, w * 1.15) * Math.PI); }
    // During a turn the outside hooves travel farther, and the hind legs
    // step across in the opposite direction to the front legs.
    const forward = yaw ? (a.v - yaw * k.hips[i][0]) / travel : 1;
    const across = yaw ? yaw * k.hips[i][2] / travel : 0;
    l.rotation.z = -across * turn * reach * on;
    l.rotation.x = forward * turn * reach * (1 + run * 0.35) * on - fold * (hind ? 0.28 : 0.34) * on; shins[i].rotation.x = Math.max(0, fold) * (hind ? 0.62 : 0.95 + run * 0.3) * on;
    // Straight legs do not reach the ground at the ends of a step, so they are drawn out a little.
    l.scale.y = p < duty ? 1 + (1 / (Math.cos(forward * turn * reach * on) * Math.cos(l.rotation.z)) - 1) * (1 - run) : 1;
  });
  hull.position.y = Math.cos(a.phase * 2) * -0.012 * L * on * (1 - run) + run * Math.max(0, s) * 0.24; hull.position.x = Math.sin(a.phase) * 0.012 * on * (1 - run); hull.rotation.x = run * Math.cos(a.phase) * -0.12; hull.rotation.z = Math.sin(a.phase) * 0.026 * on * (1 - run) - Math.max(-0.12, Math.min(0.12, (a.steer ?? 0) * a.v * 0.03)); if (!a.way) hull.rotation.y = Math.sin(a.phase + 0.8) * 0.035 * on * (1 - run); hull.rotation.x -= (a.lean ?? 0) * 0.07;
  // Standing, it takes the weight off one hind leg and then off the other.
  const idle = 1 - on; if (idle > 0.02) for (const i of [2, 3]) { const r = Math.max(0, Math.min(1, Math.sin(t * 0.27 + i * Math.PI) * 3 - 1)) * idle; legs[i].rotation.x -= 0.2 * r; shins[i].rotation.x += 0.42 * r; hull.rotation.z += (i === 2 ? -0.02 : 0.02) * r; }
  body.scale.set(1 + Math.sin(t * 1.7) * 0.012, 1 + Math.sin(t * 1.7) * 0.006, 1);
}
/** Ears that listen and shake off flies, and tails, each in the manner of its owner. */
function quirks(a: Creature, t: number) {
  const twitch = (o: number) => Math.max(0, Math.sin(t * 0.83 + o)) ** 14 * Math.sin(t * 26), back = a.scare > 0 ? 0.7 : 0;
  a.ears.forEach((w, i) => { const e = i ? -1 : 1, listen = Math.sin(t * 0.31 + i * 1.9) * 0.22; w.rotation.set(-back * 0.6, e * (back * 0.8 + listen + twitch(i * 2.7) * 0.35), e * twitch(i * 2.7) * 0.3); });
  if (!a.tail || cattle(a)) return; const w = a.tail.rotation, go = Math.min(1, a.v / a.k.pace);
  if (a.kind === 'fox') w.set(0.42 - go * 0.34 - (a.scare > 0 ? 0.22 : 0), Math.sin(t * 1.3) * 0.22 + Math.sin(a.phase) * 0.16 * go, 0);
  else if (a.kind === 'sheep' || a.kind === 'deer' || a.kind === 'ibex') { const wag = Math.max(0, Math.sin(t * 0.61)) ** 5; w.set(a.kind === 'deer' && a.scare > 0 ? 1.5 : 0.1, Math.sin(t * 19) * 0.5 * wag, 0); }
  else { const lash = Math.max(0, Math.sin(t * 0.7)) ** 3; w.set(0.08 + go * 0.12, 0, Math.sin(t * (a.kind === 'boar' ? 9 : 4.6)) * (0.1 + lash * 0.6)); }
}
/** Swimmers, birds in the air and frogs at a pond mind their own places. */
const apart = (a: Creature) => !!(a.swims || a.fly || a.lead || a.route || a.perch !== undefined || a.act !== undefined || a.rival || a.kind === 'ibex' || a.kind === 'fish' || (a.kind === 'frog' && a.pond));
const open = (p: P) => !solid(p) && !beside(p) && HAMLETS.every((h, i) => dist(h, p) > VILLAGE_R[i] + 2) && CASTLES.every((c) => dist(c, p) > (OPEN ? 50 : 20)) && PACKS.every((c) => dist(c, p) > 9) && OUTCROPS.every((q) => dist(q, p) > 8.5) && bank(p) > 2.5 && roadDist(p) > 3 && FIELDS.every((q) => !inSite(q, p, 1)) && ponds().every((q) => dist(q, p) > q.r + 1) && Math.abs(p.x) < W / 2 - 4 && Math.abs(p.z) < H / 2 - 4 && FORESTS.every((f) => dist(f, p) > f.r + 1);
/** An animal in the middle of something, for the stand of `gallery.ts`. */
export function caught(kind: string, now: Partial<Creature>): Creature { const c: Creature = { ...animal(kind), kind, home: { x: 0, z: 0 }, to: { x: 0, z: 0 }, wait: 0, v: 0, scare: 0, phase: 1, air: -1, calm: 1, down: 0, seed: 0, ...now }; for (let i = 0; i < 60; i++) { pose(c, 0.05, 1); flourish(c, 0.05, 1); } return c; }
// A full reversal, a few steps and a pause to graze in the model gallery.
export function grazingCow(kind: 'cow' | 'cowred') {
  const a = caught(kind, {});
  a.root.scale.setScalar(a.k.s);
  a.root.position.z = -1.7;
  a.root.rotation.y = Math.PI;
  let time = 0;
  return { root: a.root, update(dt: number) {
    time += dt;
    const z = Math.floor(time / 12) % 2 ? -1.7 : 1.7;
    const p = a.root.position;
    const dx = -p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d > .35) {
      const e = Math.atan2(dx, dz) - a.root.rotation.y;
      cattleStep(a, dt, Math.atan2(Math.sin(e), Math.cos(e)), d, () => 0);
    } else { a.v = Math.max(0, a.v - dt * 4); a.yawRate = 0; }
    pose(a, dt, time - 3); flourish(a, dt, time - 3);
  } };
}

/** An animal that walks for four seconds and rests for four, each time with another habit, for the same stand. */
export function stroll(kind: string) {
  const c = caught(kind, {}), ways = [...new Set(WAYS[kind] ?? [])]; c.root.scale.setScalar(c.k.s); let t = 0, n = -1;
  return { root: c.root, update(dt: number) {
    t += dt; const go = t % 8 < 4 && c.k.gait !== 'hop', turn = Math.floor(t / 8); c.v += ((go ? c.k.pace : 0) - c.v) * Math.min(1, dt * 3); c.phase += ((c.v * dt) / c.k.stride) * Math.PI * 2;
    if (!go && c.v < 0.1 && turn > n && ways.length) { n = turn; c.way = ways[turn % ways.length]; c.since = 0; } if (c.way) c.since! += dt; pose(c, dt, t); flourish(c, dt, t); if (c.way && !habit(c, c.way, c.since!)) c.way = undefined;
  } };
}
export { geo as wildGeo, part as wildPart };
