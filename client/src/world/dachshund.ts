import * as THREE from 'three';
import { HOMES, bank } from '../../../shared/map.ts';
import { blocked } from '../../../shared/path.ts';
import type { Blow, Goods, Mode, P, Role, Side } from '../../../shared/types.ts';
import { WILD, wildGeo as geo, wildPart as part } from './beasts.ts';
import { crowd } from './crowd.ts';
import { Geo, WORN } from './geo.ts';
import { Pelt } from './pelt.ts';
import { height } from './terrain.ts';

/*
 * Dachshunds: long, low and very pleased with themselves. One puppet serves them all: the pair that lives with every ruler,
 * the small ones of the playground, and the same small ones when they run out to defend him.
 */
export interface Coat { key: string; fur: string; tan: string; ear: string }
export const COATS: Coat[] = [
  { key: 'ginger', fur: '#b5622e', tan: '#dc9a5c', ear: '#8a4522' }, { key: 'black', fur: '#2c2428', tan: '#c98546', ear: '#231c20' },
  { key: 'chocolate', fur: '#6a4230', tan: '#c08a58', ear: '#4c2c20' }, { key: 'cream', fur: '#dcb888', tan: '#f3e2c4', ear: '#b98d5c' },
];
/** The body turns around its middle, this high above the ground. */
const MID = 0.46, SNOUT = [0, -0.05, 0.56] as const;
/** Short glossy hair: a highlight along the flank and a darker saddle, continuous across the three joints. */
function coatShade(g: Geo) {
  for (let i = 0; i < g.pos.length; i += 3) {
    const y = g.pos[i + 1], z = g.pos[i + 2];
    const sheen = Math.max(0, 1 - Math.abs(y - 0.09 + 0.035 * Math.sin(z * 8)) * 9);
    const tone = 0.72 + sheen * 0.57 + 0.08 * Math.cos(z * 17 + y * 12);
    g.col[i] *= tone;
    g.col[i + 1] *= tone;
    g.col[i + 2] *= tone + sheen * 0.18;
  }
  return g;
}
const eye = (g: Geo) => { for (const k of [-1, 1]) { g.ball(0.042, '#17141c', k * 0.115, 0.13, 0.19); g.ball(0.016, '#ffffff', k * 0.138, 0.152, 0.21); } };
const chest = (c: Coat, collar: string) => { const g = new Pelt(12); g.loft([[0, 0, -0.1, 0.07, 0.08], [0, 0, -0.01, 0.155, 0.165], [0, -0.005, 0.12, 0.196, 0.212], [0, 0.02, 0.5, 0.22, 0.26], [0, 0.14, 0.72, 0.15, 0.19]], 10, c.fur, c.tan); coatShade(g); g.loft([[0, 0.26, 0.62, 0.185, 0.17], [0, 0.32, 0.68, 0.18, 0.165]], 9, collar); g.cyl(0.077, 0.077, 0.035, 8, '#edb640', 0, 0.15, 0.889, [Math.PI / 2, 0, 0]);
  for (const k of [-1, 1]) g.ball(0.026, '#ffe597', k * 0.175, 0.285, 0.697); return g; };
const rump = (c: Coat) => coatShade(new Pelt(12).loft([[0, 0.04, -0.82, 0.1, 0.12], [0, 0.04, -0.66, 0.2, 0.22], [0, 0, -0.3, 0.19, 0.2], [0, 0, -0.12, 0.192, 0.205], [0, 0, 0.01, 0.155, 0.165], [0, 0, 0.1, 0.07, 0.08]], 10, c.fur, c.tan));
const skull = (c: Coat) => { const g = new Pelt(13); g.loft([[0, -0.1, -0.14, 0.13, 0.15], [0, 0.08, 0.02, 0.185, 0.18], [0, 0.07, 0.17, 0.155, 0.15], [0, 0, 0.36, 0.09, 0.085], [0, -0.02, 0.55, 0.06, 0.055]], 9, c.fur, c.tan); g.ball(0.067, '#19121a', 0, 0.012, 0.572, 1, 0.85);
  g.ball(0.016, '#897479', -0.022, 0.052, 0.603);
  eye(g);
  for (const k of [-1, 1]) {
    g.ball(0.039, c.tan, k * 0.083, 0.194, 0.183, 0, 0.7);
    g.loft([[k * 0.106, -0.028, 0.22, 0.05], [k * 0.071, -0.026, 0.38, 0.045], [k * 0.048, -0.034, 0.532, 0.025]], 6, c.tan);
  } return g; };
/** The middle, so that no gap opens in the back when both halves bend, and lids that close the eyes. */
const waist = (c: Coat) => coatShade(new Pelt(12).loft([[0, 0, -0.25, 0.14, 0.15], [0, 0, -0.15, 0.187, 0.2], [0, 0, 0, 0.2, 0.213], [0, 0, 0.15, 0.194, 0.208], [0, 0, 0.27, 0.14, 0.16]], 10, c.fur, c.tan));
const lids = (c: Coat) => { const g = new Pelt(20); for (const k of [-1, 1]) g.ball(0.05, c.fur, k * 0.114, 0.132, 0.19); return g; };
const jaw = (c: Coat) => new Pelt(14).loft([[0, 0, 0, 0.07, 0.04], [0, -0.01, 0.2, 0.05, 0.03], [0, 0, 0.32, 0.03, 0.02]], 7, c.tan).box(0.05, 0.02, 0.2, '#e88a94', 0, 0.035, 0.2);
const flap = (c: Coat, k: number) => {
  const g = new Pelt(15);
  g.loft([[0, 0.02, 0, 0.04, 0.08], [k * 0.085, -0.1, 0.02, 0.045, 0.135],
    [k * 0.11, -0.28, 0.05, 0.042, 0.14], [k * 0.081, -0.39, 0.071, 0.029, 0.09],
    [k * 0.067, -0.425, 0.09, 0.012, 0.034]], 8, c.ear);
  return g.ground(0.49, 0.37, -0.42);
};
const whip = (c: Coat) => new Pelt(14).loft([[0, 0, 0, 0.055], [0, 0.12, -0.22, 0.04], [0, 0.34, -0.4, 0.012]], 6, c.fur);
const stump = (c: Coat) => new Pelt(3).loft([[0, 0.05, 0, 0.075, 0.1], [0, -0.14, 0.01, 0.055, 0.06]], 7, c.fur).loft([[0, -0.12, 0.01, 0.056, 0.062], [0, -0.19, 0.033, 0.078, 0.102], [0, -0.247, 0.041, 0.075, 0.108]], 7, c.tan);
/** A quilted blanket in the colours of the kingdom, in two halves like the body under it. */
const quilt = (main: string, trim: string, front: boolean) => { const g = new Geo(16), rows = front ? [[0.02, -0.06, 0.225, 0.226], [0.01, 0.2, 0.246, 0.254], [0.03, 0.46, 0.262, 0.292]] : [[0.02, -0.56, 0.246, 0.25], [0.005, -0.3, 0.234, 0.232], [0.005, 0.06, 0.227, 0.228]]; const ring = (r: number[]) => Array.from({ length: 9 }, (_, i) => { const a = -0.35 + (i / 8) * (Math.PI + 0.7); return [Math.cos(a) * r[2], r[0] + Math.sin(a) * r[3], r[1]]; }); for (let i = 1; i < rows.length; i++) { const a = ring(rows[i - 1]), b = ring(rows[i]); for (let k = 0; k < 8; k++) {
      const border = k === 0 || k === 7;
      const mid = a[k].map((x, j) => (x + a[k+1][j] + b[k][j] + b[k+1][j]) / 4);
      mid[0] *= 1.12; mid[1] *= 1.12;
      const c = border ? trim : main;
      g.tri(a[k], a[k+1], mid, c, 0.68);
      g.tri(a[k+1], b[k+1], mid, c, 1.14);
      g.tri(b[k+1], b[k], mid, c, 0.92);
      g.tri(b[k], a[k], mid, border ? main : c, 0.84);
    }
  }
  for (const k of [-1,1]) {
    const z = front ? 0.29 : -0.42;
    g.box(0.02, 0.125, 0.125, trim, k * 0.258, 0.057, z, [0.785, 0, 0]);
    g.ball(0.041, '#ffdc87', k * 0.278, 0.057, z);
  }
  return g;
};
const kettle = (trim: string) => { const g = new Geo(17); g.loft([[0, 0.2, 0.03, 0.27, 0.27], [0, 0.235, 0.03, 0.27, 0.27]], 12, '#8d94a6'); g.loft([[0, 0.23, 0.03, 0.195, 0.195], [0, 0.32, 0.03, 0.17, 0.17], [0, 0.4, 0.03, 0.05, 0.05]], 10, '#c3c9d8'); g.loft([[0, 0.24, 0.03, 0.202, 0.202], [0, 0.275, 0.03, 0.194, 0.194]], 10, trim); return g; };
const bandage = () => { const g = new Geo(18); g.loft([[0, 0.02, 0.05, 0.215, 0.225], [0, 0.1, 0.0, 0.215, 0.225]], 10, '#f6f1e6', undefined, 0.03); g.box(0.12, 0.1, 0.03, '#e8dcc6', 0.15, 0.23, 0.1, [0, 0.5, 0.4]); return g; };
const star = () => { const g = new Geo(19); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283, b = a + 0.628, d = a - 0.628, p = (t: number, r: number) => [Math.sin(t) * r, Math.cos(t) * r, 0]; for (const z of [0.03, -0.03]) { g.tri([0, 0, z], p(d, 0.05), p(a, 0.13), '#ffe27a', 1.3); g.tri([0, 0, z], p(a, 0.13), p(b, 0.05), '#ffd15c', 1.3); } } return g; };

/** What a dachshund does when it stands in one place. */
export type Trick = 'stand' | 'sit' | 'lie' | 'sleep' | 'belly' | 'dig' | 'bark' | 'bow' | 'sniff' | 'sulk' | 'shake' | 'beg' | 'tug' | 'cower' | 'scratch' | 'stretch';
/** Height, pitch and roll of the body; pitch of the front and the hind half; sideways bend; head; tail; ears; legs. */
interface Stance { y: number; pitch: number; roll: number; front: number; hind: number; bend: number; nod: number; turn: number; tilt: number; tail: number; wag: number; beat: number; ear: number; fl: number; fr: number; hl: number; hr: number; jaw: number; z: number }
const REST: Stance = { y: 0, pitch: 0, roll: 0, front: 0, hind: 0, bend: 0, nod: 0, turn: 0, tilt: 0, tail: 0, wag: 0.45, beat: 8, ear: 0, fl: 0, fr: 0, hl: 0, hr: 0, jaw: 0, z: 0 }, KEYS = Object.keys(REST) as (keyof Stance)[];
const TRICKS: Record<Trick, (t: number, s: Stance) => void> = {
  stand: (t, s) => { s.nod = Math.sin(t * 0.8) * 0.12; s.turn = Math.sin(t * 0.9) * 0.55; },
  sit: (t, s) => { s.pitch = -0.2; s.hind = -0.34; s.y = -0.09; s.fl = s.fr = 0.2; s.hl = s.hr = -1; s.nod = 0.22 + Math.sin(t * 0.8) * 0.1; s.turn = Math.sin(t * 0.7) * 0.6; s.wag = 0.55; },
  lie: (t, s) => { s.y = -0.21; s.front = 0.05; s.fl = -1.35; s.fr = -1.25; s.hl = s.hr = 1.2; s.nod = 0.3 + Math.sin(t * 0.7) * 0.05; s.turn = Math.sin(t * 0.4) * 0.4; s.wag = 0.25; s.beat = 4; },
  sleep: (t, s) => { s.y = -0.215 + Math.sin(t * 1.6) * 0.012; s.front = 0.14; s.bend = 0.5; s.fl = -1.3; s.fr = -1.5; s.hl = 1.2; s.hr = -1.1; s.nod = 0.42; s.turn = 0.5; s.tilt = 0.12; s.wag = 0; s.tail = -0.5; s.ear = -0.1; },
  belly: (t, s) => { s.roll = Math.PI; s.y = -0.25; s.front = -0.1 + Math.sin(t * 2.2) * 0.05; s.bend = Math.sin(t * 2.6) * 0.3; s.nod = -0.5; s.turn = Math.sin(t * 2.6) * 0.2; s.wag = 0.8; s.beat = 14; s.jaw = 0.35; const k = (o: number) => Math.sin(t * 7 + o) * 0.5; s.fl = -0.4 + k(0); s.fr = -0.4 + k(2.4); s.hl = 0.4 + k(4); s.hr = 0.4 + k(1.2); s.ear = 0.6; },
  dig: (t, s) => { s.front = 0.25; s.pitch = 0.04; s.y = 0; s.nod = 0.57 + Math.sin(t * 15) * 0.08; s.tail = 0.5; s.wag = 0.7; s.beat = 17; s.fl = -0.2 + Math.sin(t * 15) * 0.95; s.fr = -0.2 - Math.sin(t * 15) * 0.95; s.z = Math.sin(t * 15) * 0.03; },
  bark: (t, s) => { const k = (t * 1.9) % 1, u = k < 0.3 ? Math.sin((k / 0.3) * Math.PI) : 0; s.front = -0.08 - u * 0.26; s.nod = -0.12 - u * 0.3; s.jaw = u * 0.75; s.fl = s.fr = -u * 0.5; s.tail = 0.55; s.wag = 0.2; s.beat = 20; s.ear = u * 0.5; s.z = u * 0.09; },
  bow: (t, s) => { s.front = 0.4; s.pitch = 0.08; s.y = -0.02; s.fl = -1.3; s.fr = -1.2; s.nod = -0.62 + Math.sin(t * 5) * 0.06; s.tail = 0.6; s.wag = 0.95; s.beat = 19; s.jaw = 0.3; s.ear = 0.15; },
  sniff: (t, s) => { s.front = 0.16; s.nod = 0.62 + Math.sin(t * 9) * 0.05; s.turn = Math.sin(t * 1.5) * 0.4; s.tail = 0.3; s.wag = 0.3; s.beat = 11; },
  sulk: (t, s) => { s.y = -0.2; s.fl = -1.3; s.fr = -1.3; s.hl = s.hr = 1.1; s.nod = -0.18; s.turn = 0.75; s.tilt = -0.28 + Math.sin(t * 0.9) * 0.03; s.wag = 0; s.tail = -0.7; s.ear = -0.18; },
  shake: (t, s) => { s.roll = Math.sin(t * 27) * 0.34; s.turn = Math.sin(t * 27 + 0.9) * 0.5; s.tilt = Math.sin(t * 27 + 0.5) * 0.4; s.ear = 0.7 + Math.sin(t * 27) * 0.6; s.wag = 0.9; s.beat = 27; },
  beg: (t, s) => { s.pitch = -1.12; s.y = 0.12; s.z = -0.2; s.hind = 0.15; s.fl = 0.55 + Math.sin(t * 9) * 0.25; s.fr = 0.55 + Math.sin(t * 9 + 2) * 0.25; s.hl = s.hr = -0.2; s.nod = 0.85; s.wag = 0.8; s.beat = 14; s.jaw = 0.2; },
  tug: (t, s) => { const k = Math.sin(t * 6); s.y = -0.05; s.pitch = -0.06; s.front = 0.16; s.fl = s.fr = -0.65; s.hl = s.hr = -0.55; s.nod = -0.1 + k * 0.12; s.turn = Math.sin(t * 13) * 0.16; s.z = -0.12 + k * 0.05; s.tail = 0.4; s.wag = 0.6; s.beat = 16; },
  scratch: (t, s) => { const k = Math.sin(t * 24) * (Math.sin(t * 1.9) > -0.6 ? 1 : 0); s.pitch = -0.2; s.hind = -0.34; s.y = -0.09; s.bend = 0.34; s.roll = 0.14; s.fl = 0.25; s.fr = 0.15; s.hl = -1; s.hr = -1.75 + k * 0.42; s.nod = 0.34; s.turn = 0.75; s.tilt = -0.42 + k * 0.05; s.ear = 0.12 + Math.abs(k) * 0.14; s.wag = 0.1; s.jaw = 0.12; },
  // First the front goes down, then the hind legs trail behind, and in the middle there is a yawn.
  stretch: (t, s) => { const k = (t % 4.4) / 4.4, a = soft(clamp(k * 5)) * (1 - soft(clamp((k - 0.46) * 7))), b = soft(clamp((k - 0.52) * 6)) * (1 - soft(clamp((k - 0.86) * 7))); s.front = 0.42 * a - 0.16 * b; s.pitch = 0.08 * a - 0.05 * b; s.y = -0.03 * a - 0.06 * b; s.fl = -1.35 * a + 0.35 * b; s.fr = -1.25 * a + 0.45 * b; s.hl = 1.05 * b; s.hr = 1.2 * b; s.nod = -0.6 * a - 0.35 * b; s.jaw = 0.95 * a * Math.sin(clamp((k - 0.14) * 3.6) * Math.PI); s.tail = 0.5 * a + 0.2 * b; s.wag = 0.25; s.ear = 0.1 * a; },
  cower: (t, s) => { s.y = -0.17; s.pitch = 0.05; s.fl = s.fr = -0.9; s.hl = s.hr = -0.7; s.nod = 0.4; s.tilt = Math.sin(t * 30) * 0.03; s.roll = Math.sin(t * 34) * 0.02; s.wag = 0; s.tail = -1; s.ear = -0.2; },
};
/** Seconds that digging in, and coming out, take: as in the rules. */
const BURROW = 0.8;
const mix = (a: number, b: number, k: number) => a + (b - a) * k, clamp = (v: number) => Math.max(0, Math.min(1, v)), soft = (k: number) => k * k * (3 - 2 * k);

/** A dachshund. Has the same handles as `Figure`, so that a match treats both alike. */
export class Dachshund {
  root = new THREE.Group(); heading = 0; moving = 0; mode: Mode = 'idle'; masked = false; fall = -1; own = false; load: Goods | null = null; tint = 0; ring: { size: number; color: THREE.Color; on?: boolean } | null = null; role: Role | null = 'dog';
  readonly side: Side; plain: boolean; private readonly solid: boolean; readonly coat: Coat; readonly size: number;
  /** What it does while it stands. */ trick: Trick = 'stand'; /** Something it looks at, as a world angle. */ look: number | null = null;
  /** What it carries between its teeth hangs here. */ readonly mouth = new THREE.Object3D();
  /** Told when earth should fly: 1 while digging, 3 when it breaks through. */ onEarth: ((at: P, n: number) => void) | null = null;
  private hull = new THREE.Object3D(); private fore = new THREE.Object3D(); private back = new THREE.Object3D(); private head: THREE.Object3D; private chin: THREE.Object3D; private ears: THREE.Object3D[]; private tail: THREE.Object3D; private legs: THREE.Object3D[]; private wrap: THREE.Object3D | null = null; private stars: THREE.Object3D[] = [];
  private eyelids: THREE.Object3D; private blink = 1 + Math.random() * 4; /** Ears and tail are loose: they come after the body, and swing past it. */ private loose = { ear: 0, earV: 0, tail: 0, tailV: 0, y: MID, turn: 0 };
  private s: Stance = { ...REST }; private g: Stance = { ...REST }; private t = Math.random() * 20; private phase = Math.random() * 6; private blow: { wind: number; t: number } | null = null; private hurt = 0; private shove = new THREE.Vector2(); private tumble = 0; private spin = 1; private floor = 0;
  /** Seconds since it began to dig, and whether it is already on the other side. */ private hole: { t: number; up: boolean; earth: number } | null = null;
  constructor(coat: Coat, size: number, who: { side: Side; plain: boolean; collar: string; quilt?: { main: string; trim: string }; helm?: boolean }) {
    this.coat = coat; this.size = size; this.side = who.side; this.plain = this.solid = who.plain; const k = coat.key, q = who.quilt; this.root.rotation.order = 'YXZ'; this.hull.rotation.order = 'YXZ'; this.hull.position.y = MID;
    this.root.add(this.hull); this.hull.add(this.fore, this.back); part(geo(`jc${k}${who.collar}`, () => chest(coat, who.collar)), this.fore); part(geo(`jr${k}`, () => rump(coat)), this.back); part(geo(`jw${k}`, () => waist(coat)), this.hull);
    if (q) for (const [to, f] of [[this.fore, true], [this.back, false]] as const) part(geo(`jq${q.main}${q.trim}${f}`, () => quilt(q.main, q.trim, f)), to);
    this.head = part(geo(`jh${k}`, () => skull(coat)), this.fore, 0, 0.4, 0.72); this.chin = part(geo(`jj${k}`, () => jaw(coat)), this.head, 0, -0.065, 0.24); this.ears = [-1, 1].map((e) => part(geo(`je${k}${e}`, () => flap(coat, e)), this.head, e * 0.15, 0.17, 0)); this.mouth.position.set(...SNOUT); this.head.add(this.mouth); this.eyelids = part(geo(`jy${k}`, () => lids(coat)), this.head); this.eyelids.visible = false;
    this.tail = part(geo(`jt${k}`, () => whip(coat)), this.back, 0, 0.09, -0.8); this.legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, z]) => part(geo(`jl${k}`, () => stump(coat)), z > 0 ? this.fore : this.back, x * 0.15, -0.21, z > 0 ? 0.46 : -0.56));
    if (who.helm) part(geo(`jk${q?.trim}`, () => kettle(q?.trim ?? '#d2a03c')), this.head); this.root.scale.setScalar(size);
  }
  show() { crowd.people.add(this); }
  hide() { crowd.people.delete(this); }
  /** Puts a bandage on, or takes it off. */
  nurse(on: boolean) { if (on && !this.wrap) this.wrap = part(geo('jband', bandage), this.head); if (this.wrap) this.wrap.visible = on; }
  strike(_: Blow, wind: number) { this.blow = { wind: Math.max(0.12, wind), t: 0 }; }
  /** Leaps in the way of a blow and tumbles back from it. */
  flinch(fx: number, fz: number, hard: number) { this.hurt = 1; const dx = this.root.position.x - fx, dz = this.root.position.z - fz, d = Math.hypot(dx, dz) || 1; this.shove.set((dx / d) * hard, (dz / d) * hard); if (this.tumble <= 0) { this.tumble = 0.55; this.spin = Math.random() < 0.5 ? 1 : -1; } }
  // Measure the underside of each moving paw in the dog's own frame. Keep the
  // gallop's airborne phase, and let deliberate burrowing bypass the correction.
  private sole = new THREE.Vector3();
  private paw(leg: THREE.Object3D, end: number) {
    const body = leg.parent!;
    return this.sole.set(0, -0.247, 0.041 + end * 0.108).applyQuaternion(leg.quaternion).add(leg.position)
      .multiply(body.scale).applyQuaternion(body.quaternion).applyQuaternion(this.hull.quaternion);
  }
  /** Extra lift where the surface bends under the dog, relative to its root. */
  clearSurface(surface: (dx: number, dz: number) => number) {
    let lift = 0;
    for (const leg of this.legs) for (let end = -1; end <= 1; end += 2) {
      const p = this.paw(leg, end).add(this.hull.position).multiplyScalar(this.size).applyQuaternion(this.root.quaternion);
      lift = Math.max(lift, surface(p.x, p.z) - p.y);
    }
    this.root.position.y += lift;
  }
  private plantPaws() {
    let low = 0;
    // As the ankle swings the toe or heel touches first.
    for (const leg of this.legs) for (let end = -1; end <= 1; end += 2)
      low = Math.min(low, this.hull.position.y + this.paw(leg, end).y);
    // While begging or sitting, the rump can be lower than either hind paw.
    const rump = this.sole.set(0, 0.04, -0.66).applyQuaternion(this.back.quaternion).applyQuaternion(this.hull.quaternion);
    this.hull.position.y -= Math.min(low, this.hull.position.y + rump.y - 0.22);
  }
  /** It has just turned up in another place, still under the ground there. */
  surface() { this.hole = { t: 0, up: true, earth: 0 }; }
  get under() { return !!this.hole; }
  /** Begins what it does from the start: a stretch has an order. */
  restart() { this.t = 0; }
  /** Turns at once. */
  face(a: number) { this.heading = this.root.rotation.y = a; }

  update(dt: number) {
    this.t += dt; const t = this.t, g = this.g, run = this.moving > 0.35 && this.fall < 0, v = this.moving / this.size; Object.assign(g, REST);
    if (this.mode === 'work' && !this.hole) this.hole = { t: 0, up: false, earth: 0 }; if (this.hole && this.mode !== 'work' && this.hole.t > BURROW) { if (this.hole.up) { this.hole = null; this.t = 0; } else this.surface(); }
    this.plain = this.solid || !!this.hole || this.fall > 1.4; // under the ground nobody shines through
    const busy = this.mode === 'fight' && !run; let trick: Trick = this.hole && !this.hole.up ? 'dig' : busy ? 'bark' : this.trick; let rate = trick === 'shake' || trick === 'dig' || trick === 'bark' ? 26 : 9;
    if (run) {
      // Short legs, many steps: a trot at first, then a gallop in which the whole back bends like a bow.
      const gallop = clamp((v - 2.6) / 1.8), stride = mix(0.62, 1.7, gallop); this.phase += (this.moving * dt * 6.283) / (stride * this.size); const s = Math.sin(this.phase), c = Math.cos(this.phase), amp = Math.min(1, v / 1.1);
      g.fl = mix(s, Math.sin(this.phase + 0.25), gallop) * mix(0.62, 1.05, gallop) * amp; g.fr = mix(-s, s, gallop) * mix(0.62, 1.05, gallop) * amp; g.hl = mix(-s, Math.sin(this.phase + 2.7), gallop) * mix(0.62, 1.1, gallop) * amp; g.hr = mix(s, Math.sin(this.phase + 2.45), gallop) * mix(0.62, 1.1, gallop) * amp;
      g.y = Math.abs(c) * 0.03 * (1 - gallop) + gallop * Math.max(0, c) * 0.24; g.front = gallop * s * 0.24; g.hind = gallop * -s * 0.3; g.pitch = gallop * -c * 0.1; g.roll = s * 0.05 * (1 - gallop); g.bend = -s * 0.07 * (1 - gallop); g.nod = -g.front * 0.7 - 0.06; g.ear = gallop * (0.55 + s * 0.45); g.tail = 0.15 + gallop * 0.25; g.wag = mix(0.55, 0.16, gallop); g.beat = 13; g.jaw = gallop * 0.25; rate = 24;
    } else TRICKS[trick](t, g);
    if (this.look !== null && !run && trick !== 'belly' && trick !== 'sleep') { const a = this.look - this.root.rotation.y; g.turn = Math.max(-1.1, Math.min(1.1, Math.atan2(Math.sin(a), Math.cos(a)))); }
    let lift = 0, sink = 0, roll = 0;
    // A bite: flat to the ground, then the whole length of the dog flies at the boot.
    if (this.blow) { const b = this.blow; b.t += dt; const a = b.t - b.wind; if (a < 0) { const k = soft(b.t / b.wind); g.y = -0.12 * k; g.front = 0.24 * k; g.nod = -0.3 * k; g.z = -0.32 * k; g.fl = g.fr = -0.7 * k; g.hl = g.hr = -0.4 * k; g.jaw = 0.3 * k; g.tail = 0.6; } else { const k = clamp(a / 0.42), o = Math.sin(Math.min(1, k * 1.15) * Math.PI); g.z = o * 0.85; g.y = o * 0.3; g.pitch = -0.38 * o + 0.3 * k * (1 - k); g.front = -0.1 * o; g.nod = 0.3 * o; g.jaw = a < 0.1 ? 1 : 0; g.fl = g.fr = -1.1 * o; g.hl = g.hr = 1 * o; g.ear = 0.8 * o; if (k >= 1) this.blow = null; } rate = 34; }
    if (this.tumble > 0 && this.fall < 0) { this.tumble = Math.max(0, this.tumble - dt); const k = 1 - this.tumble / 0.55; lift = Math.sin(k * Math.PI) * 0.62; roll = this.spin * soft(clamp(k * 1.1)) * 6.283; g.fl = g.fr = -0.9; g.hl = g.hr = 0.9; g.ear = 1; g.jaw = 0.5; rate = 30; }
    const h = this.hole; if (h) {
      h.t += dt; const k = clamp(h.t / BURROW); if ((h.earth -= dt) < 0) { h.earth = 0.07; if (k < 1) this.onEarth?.(this.root.position, 1); }
      if (!h.up) { const d = soft(clamp((k - 0.3) / 0.7)); sink = d * 1.7; g.pitch = d * 1.15; } // nose first, the tail waves goodbye
      else { const was = clamp((h.t - dt) / BURROW), d = clamp((k - 0.4) / 0.6); if (was < 0.4 && k >= 0.4) this.onEarth?.(this.root.position, 3); sink = k < 0.4 ? 2 : (1 - soft(clamp(d * 1.8))) * 1.5; lift = Math.sin(d * Math.PI) * 0.85; g.pitch = k < 0.4 ? -1.3 : -1.2 * (1 - d); g.fl = g.fr = -0.9; g.hl = g.hr = 0.9; g.ear = 0.9; } rate = 30;
    }
    // Beaten: over it goes, four paws in the air and stars around the head. Then it has had enough and digs its way home to bed.
    if (this.fall >= 0) {
      if (!this.fall) this.floor = this.root.position.y; const was = this.fall; this.fall += dt; const f = this.fall; if (!this.stars.length) this.stars = [0, 1, 2].map(() => { const q = part(geo('jstar', star), this.root); q.scale.setScalar(1.25); return q; });
      if (f < 1.45) { const k = clamp(f / 0.45); Object.assign(g, REST); TRICKS.belly(t, g); g.wag = 0; g.roll = 0; roll = this.spin * k * Math.PI; lift = Math.sin(k * Math.PI) * 0.7 + (k >= 1 ? Math.abs(Math.sin((f - 0.45) * 9)) * Math.max(0, 0.75 - f) * 0.4 : 0) - 0.1; g.fl = g.fr = -0.5; g.hl = g.hr = 0.5; g.jaw = 0.6; rate = 20; }
      else { Object.assign(g, REST); TRICKS.dig(t, g); const k = clamp((f - 1.45) / 0.3), d = soft(clamp((f - 1.75) / 0.6)); roll = this.spin * (1 - soft(k)) * Math.PI; lift = Math.sin(k * Math.PI) * 0.3; sink = d * 1.7; g.pitch = d * 1.15; rate = 22; if (Math.floor(was / 0.08) !== Math.floor(f / 0.08) && f < 2.3) this.onEarth?.(this.root.position, 1); }
      this.stars.forEach((q, i) => { const a = f * 5 + i * 2.094, r = 0.34; q.visible = f > 0.35 && f < 1.6; q.position.set(Math.cos(a) * r, 0.95 + Math.sin(f * 7 + i) * 0.05, 0.75 + Math.sin(a) * r); q.rotation.y = -this.root.rotation.y; q.rotation.z = a; }); this.root.position.y = this.floor;
    }
    const s = this.s, e = Math.min(1, dt * rate); for (const k of KEYS) s[k] += (g[k] - s[k]) * (k === 'beat' ? 1 : k === 'roll' && trick !== 'shake' ? Math.min(1, dt * 7) : e);
    this.hurt = Math.max(0, this.hurt - dt * 4.5); this.tint = Math.max(0, this.hurt * 1.4 - 0.4); let d = this.heading - this.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); const spun = d * Math.min(1, dt * 11); this.root.rotation.y += spun;
    const l = this.loose, h2 = Math.max(0.001, dt), calm = !run && !this.hole && this.fall < 0 && !this.blow && this.tumble <= 0; l.turn += ((Math.max(-9, Math.min(9, spun / h2))) - l.turn) * Math.min(1, dt * 14);
    // Turning on the spot takes small steps, and the long back follows the head.
    const pivot = calm && (trick === 'stand' || trick === 'sniff' || trick === 'bow') ? clamp(Math.abs(l.turn) / 2.2) : 0, tread = Math.sin(t * 17) * 0.42 * pivot; const breath = calm ? Math.sin(t * (trick === 'sleep' ? 1.6 : 2.7)) * (trick === 'sleep' ? 0.035 : 0.016) : 0;
    this.hull.position.set(0, MID + s.y + lift - sink, s.z); this.hull.rotation.set(s.pitch, 0, s.roll + roll); const lean = run ? Math.max(-0.4, Math.min(0.4, d * 0.9)) : Math.max(-0.32, Math.min(0.32, l.turn * 0.09)) * (calm ? 1 : 0); this.hull.position.y += Math.abs(tread) * 0.05;
    this.fore.scale.set(1 + breath, 1 + breath * 0.8, 1); this.back.scale.set(1 - breath * 0.35, 1 - breath * 0.35, 1);
    { const steps = Math.min(4, Math.ceil(dt / 0.02)), q = Math.min(dt, 0.08) / steps, rise = Math.max(-5, Math.min(5, (this.hull.position.y - l.y) / h2)); l.y = this.hull.position.y; for (let i = 0; i < steps; i++) { l.earV += (-l.ear * 150 - l.earV * 9 - rise * 26) * q; l.ear += l.earV * q; l.tailV += (-l.tail * 110 - l.tailV * 8 - l.turn * 13) * q; l.tail += l.tailV * q; } l.ear = Math.max(-0.35, Math.min(0.9, l.ear)); l.tail = Math.max(-0.9, Math.min(0.9, l.tail)); }
    if ((this.blink -= dt) < -0.13) this.blink = Math.random() < 0.2 ? 0.16 : 1.6 + Math.random() * 4.2; this.eyelids.visible = this.fall < 0 && (this.blink < 0 || (calm && (trick === 'sleep' || (trick === 'stretch' && s.jaw > 0.3))));
    this.fore.rotation.set(s.front, s.bend + lean * 0.5, 0); this.back.rotation.set(s.hind, -s.bend - lean * 0.5, 0); this.head.rotation.set(s.nod, s.turn, s.tilt); this.chin.rotation.x = s.jaw * 0.55; this.ears.forEach((q, i) => { const k = i ? 1 : -1; q.rotation.z = k * Math.max(0.02, 0.05 + s.ear * 1.25 + l.ear * 0.55 + k * l.turn * 0.035); q.rotation.x = -s.ear * 0.3 - l.ear * 0.35; });
    this.tail.rotation.set(s.tail * 0.8 + l.ear * 0.2, Math.sin(t * s.beat) * s.wag + l.tail, 0); [s.fl, s.fr, s.hl, s.hr].forEach((r, i) => { this.legs[i].rotation.x = r + (i === 0 || i === 3 ? tread : -tread); });
    if (!this.hole && this.fall < 0 && this.tumble <= 0) this.plantPaws();
    if (this.hurt > 0 && this.fall < 0) { this.root.position.x += this.shove.x * this.hurt * 0.6; this.root.position.z += this.shove.y * this.hurt * 0.6; }
  }
}
/** One of the small ones that came out to fight: a quilt in the colours of the kingdom and a kettle helmet. */
export const defender = (side: Side, id: number) => new Dachshund(COATS[id % COATS.length], 1.25, { side, plain: false, collar: WORN[side].trim, quilt: { main: WORN[side].main, trim: WORN[side].trim }, helm: true });

/** One that has a mind of its own: it trots where it is told, and does its tricks there. */
export class Pet extends Dachshund {
  at: P; to: P; speed = 0; private v = 0;
  constructor(coat: Coat, size: number, collar: string, at: P, quiltOf?: { main: string; trim: string }) { super(coat, size, { side: WILD, plain: true, collar, quilt: quiltOf }); this.at = { ...at }; this.to = { ...at }; this.root.position.set(at.x, height(at.x, at.z), at.z); }
  get far() { return Math.hypot(this.to.x - this.at.x, this.to.z - this.at.z); }
  go(p: P, speed: number) { this.to = { x: p.x, z: p.z }; this.speed = speed; }
  stay() { this.to = { ...this.at }; }
  /** Moves on and redraws. `y` lifts it above the ground, on a plank or a cloak. */
  step(dt: number, y = 0, ground = height) {
    const d = this.far; if (d > 0.12) { let e = Math.atan2(this.to.x - this.at.x, this.to.z - this.at.z) - this.root.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); this.heading = Math.atan2(this.to.x - this.at.x, this.to.z - this.at.z); const want = this.speed * Math.min(1, 0.3 + d / 1.2) * (Math.abs(e) > 1.3 ? 0.35 : 1); this.v += (want - this.v) * Math.min(1, dt * 7); const m = Math.min(d, this.v * dt); this.at.x += ((this.to.x - this.at.x) / d) * m; this.at.z += ((this.to.z - this.at.z) / d) * m; } else this.v = Math.max(0, this.v - dt * 14);
    this.moving = this.v; this.root.position.set(this.at.x, ground(this.at.x, this.at.z) + y, this.at.z); this.update(dt);
  }
}

/** Two dachshunds for every castle. They trot after their ruler, sit by the fire, wag their tails and enjoy being petted. */
export interface Lodger { pet: Pet; side: number; kind: 'jamnik' | 'jamniczka'; home: P; wait: number; yap: number; seed: number; /** Strokes in a row, and when the last one was. */ strokes: number; last: number; joy: number; belly: number; /** A scene moves it now. */ busy: boolean; wants: number; /** Seconds that its ruler still makes a fuss of it. */ fond: number; /** What it does with its spare time, and for how long. */ idle: { trick: Trick; left: number } }
/** Sitting and looking about most of the time; the rest is what dogs do. */
const SPARE: [Trick, number, number][] = [['sit', 5, 9], ['stand', 3, 6], ['sniff', 2.5, 5], ['sit', 4, 8], ['lie', 7, 13], ['scratch', 2.4, 3.6], ['stretch', 4.3, 4.3], ['shake', 0.9, 0.9]];
export class Dogs {
  all: Lodger[] = []; master: (side: number) => P | null = () => null; /** Is somebody after this ruler? */ alarm: (side: number) => boolean = () => false;
  constructor() { for (const side of HOMES.keys()) (['jamnik', 'jamniczka'] as const).forEach((kind, i) => { const h = HOMES[side], pet = new Pet(COATS[i], 1.25, i ? '#d8566a' : '#4a9a8a', { x: h.x + (i ? 2.6 : -2.6), z: h.z + 1.5 }); pet.show(); this.all.push({ pet, side, kind, home: { ...h }, wait: 1 + i * 2, yap: 0, seed: i * 7 + side * 3, strokes: 0, last: -9, joy: 0, belly: 0, busy: false, wants: 0, fond: 0, idle: { trick: 'stand', left: 1 + i * 2 } }); }); }
  dispose() { for (const a of this.all) a.pet.hide(); }
  near(p: P, r = 1.7) { return this.all.find((a) => a.pet.root.visible && Math.hypot(a.pet.at.x - p.x, a.pet.at.z - p.z) < r) ?? null; }
  /** A happy spin and a hop. Whoever strokes one again and again has to finish the job: it lies on its back and waits. */
  pet(p: P): P | null {
    const a = this.near(p); if (!a) return null; const q = a.pet; if (a.busy) return { ...q.at }; a.strokes = this.t - a.last < 2.6 ? a.strokes + 1 : 1; a.last = this.t; a.wants = 0; q.stay();
    if (a.belly > 0) a.belly = 40; else if (a.strokes >= 4) { a.belly = 40; a.joy = 0; const mate = this.all.find((o) => o.side === a.side && o !== a); if (mate && !mate.busy) { mate.wants = 14; mate.belly = 0; } } else { a.joy = 1.3; } return { ...q.at };
  }
  /** Its ruler wants to make a fuss of one: it comes and sits down in front. Says where, or nothing when both are busy or far away. */
  visit(side: number, sec: number): P | null {
    const m = this.master(side); if (!m || this.alarm(side)) return null; const free = this.all.filter((a) => a.side === side && !a.busy && a.belly <= 0 && a.wants <= 0 && Math.hypot(a.pet.at.x - m.x, a.pet.at.z - m.z) < 9), a = free[Math.floor(Math.random() * free.length)];
    const at = { x: m.x + 1.15, z: m.z + 2 }; if (!a || blocked(at)) return null; a.fond = sec; a.joy = 0; return at;
  }
  /** Called now and then when one of them, close to the middle of the picture, feels like saying something. */
  onBark: ((at: P) => void) | null = null; private hush = 6; private t = 0;
  update(dt: number, view: { x: number; z: number; d: number }, folk: Iterable<P> = []) {
    this.t += dt; if ((this.hush -= dt) < 0) { this.hush = 9 + Math.random() * 16; const near = this.all.filter((a) => !a.busy && a.pet.root.visible && Math.hypot(a.pet.at.x - view.x, a.pet.at.z - view.z) < 30); if (near.length && view.d < 120) { const a = near[Math.floor(Math.random() * near.length)]; a.yap = 0.8; this.onBark?.({ ...a.pet.at }); } }
    // Two long bodies need room: each is a row of three circles, and overlapping ones slide apart.
    for (let i = 0; i < this.all.length; i++) for (let j = i + 1; j < this.all.length; j++) { const p = this.all[i], q = this.all[j]; if (p.side !== q.side || p.busy || q.busy) continue; const A = p.pet.at, B = q.pet.at; if (Math.abs(A.x - B.x) + Math.abs(A.z - B.z) > 5) continue;
      let dx = 0, dz = 0, deep = 0; for (const s of [-0.62, 0, 0.62]) for (const t of [-0.62, 0, 0.62]) { const a = p.pet.root.rotation.y, b = q.pet.root.rotation.y, x = A.x + Math.sin(a) * s * p.pet.size - B.x - Math.sin(b) * t * q.pet.size, z = A.z + Math.cos(a) * s * p.pet.size - B.z - Math.cos(b) * t * q.pet.size, d = Math.hypot(x, z) || 0.01, over = 0.78 * p.pet.size - d; if (over > deep) { deep = over; dx = x / d; dz = z / d; } }
      if (deep > 0) { const m = Math.min(deep / 2, dt * 2.6); A.x += dx * m; A.z += dz * m; B.x -= dx * m; B.z -= dz * m; for (const [a, w] of [[p, 1], [q, -1]] as const) if (a.pet.moving < 0.3 && a.belly <= 0) { a.pet.to = { x: a.pet.at.x + dx * w * 1.1, z: a.pet.at.z + dz * w * 1.1 }; a.wait = 3 + Math.random() * 4; } } }
    for (const a of this.all) {
      const q = a.pet, m = this.master(a.side); if (m) a.home = { x: m.x, z: m.z }; q.root.visible = Math.hypot(q.at.x - view.x, q.at.z - view.z) < 45 + view.d * 0.9; if (a.busy) continue; a.yap = Math.max(0, a.yap - dt); a.joy = Math.max(0, a.joy - dt); a.wants = Math.max(0, a.wants - dt); const far = Math.hypot(q.at.x - a.home.x, q.at.z - a.home.z), odd = a.seed % 2, alarm = this.alarm(a.side); q.look = null;
      if (far > 60) { q.at = { x: a.home.x + (odd ? 2.6 : -2.6), z: a.home.z + 1.2 }; q.stay(); a.belly = 0; }
      if (alarm) { a.belly = a.joy = a.wants = a.fond = 0; q.go({ x: a.home.x - 1.3 + odd * 2.6, z: a.home.z - 1.6 }, 5.4); q.trick = odd ? 'cower' : 'bark'; q.step(dt); continue; }
      // On its back until somebody comes over, or until it is clear that nobody will.
      if (a.belly > 0) { a.belly -= dt; for (const f of folk) if (a.belly < 37 && (f.x - q.at.x) ** 2 + (f.z - q.at.z) ** 2 < 4) a.belly = 0; q.trick = 'belly'; q.stay(); if (a.belly <= 0) { q.trick = 'shake'; a.joy = 0.7; a.strokes = 0; } q.step(dt); continue; }
      if (a.wants > 0) { const o = this.all.find((k) => k.side === a.side && k !== a)!.pet; if (Math.hypot(q.at.x - o.at.x, q.at.z - o.at.z) > 2.6 || q.far > 0.3) q.go({ x: o.at.x + 1.9, z: o.at.z + 0.9 }, 5.4); q.trick = a.wants % 5 < 2.4 ? 'beg' : 'bow'; if (q.far < 0.3) q.heading = 0; q.step(dt); continue; }
      if (a.fond > 0) { a.fond -= dt; const spot = { x: a.home.x + 1.15, z: a.home.z + 2 }; if (Math.hypot(q.at.x - spot.x, q.at.z - spot.z) > 0.5) q.go(spot, 3.6); if (q.far < 0.3) { q.heading = q.look = Math.atan2(a.home.x - q.at.x, a.home.z - q.at.z); q.trick = a.fond > 3.4 ? 'beg' : a.fond > 0.9 ? 'sit' : 'shake'; } a.wait = 3; a.idle.left = 0; q.step(dt); continue; }
      if (far > 6.5) { q.go({ x: a.home.x - 2.6 - odd * 1.2, z: a.home.z + 0.4 + odd * 1.8 }, far > 9 ? 5.4 : 1.9); a.wait = 2 + Math.random() * 3; }
      else if (q.far < 0.3 && a.joy <= 0 && (a.wait -= dt) < 0 && (a.idle.left <= 0 || a.idle.trick === 'sit' || a.idle.trick === 'stand')) { const g = 1.3 + Math.random() * 3.4, l = 2.6 + Math.random() * 3.6, p = { x: a.home.x + Math.cos(g) * l, z: a.home.z + Math.sin(g) * l }; if (!blocked(p) && bank(p) > 1) q.go(p, 1.9); a.wait = 3 + Math.random() * 6; }
      if (a.joy > 0) { q.stay(); if (q.trick !== 'shake') { q.trick = 'bow'; q.heading += dt * 7; } } else { if (q.far < 0.3 && (a.idle.left -= dt) <= 0) { const [trick, lo, hi] = SPARE[Math.floor(Math.random() * SPARE.length)]; a.idle = { trick, left: lo + Math.random() * (hi - lo) }; if (trick === 'stretch') q.restart(); } q.trick = a.yap > 0 ? 'bark' : a.idle.trick; }
      q.step(dt, a.joy > 0 && q.trick !== 'shake' ? Math.abs(Math.sin(a.joy * 9)) * 0.45 : 0);
    }
  }
}
