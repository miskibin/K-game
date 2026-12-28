import * as THREE from 'three';
import type { Blow, Goods, Mode, Role, Side } from '../../../shared/types.ts';
import type { Skin } from '../skins.ts';
import { wildGeo, wildPart } from './beasts.ts';
import { crowd } from './crowd.ts';
import { Figure } from './figure.ts';
import { C, Geo, WORN } from './geo.ts';
import { Pelt } from './pelt.ts';

/*
 * A horse with a hussar in the saddle. The horse looks towards +z and stands on zero. Its feet stay where they touch the
 * ground: every leg has a place to stand on and two joints that find it, as with people.
 */
interface Coat { body: string; belly: string; mane: string; leg: string; sock: string; blaze: boolean }
const COATS: Coat[] = [
  { body: '#8a5230', belly: '#9c6540', mane: '#2b1d1a', leg: '#6d3f27', sock: '#2f211d', blaze: true }, { body: '#b0683a', belly: '#c07c4a', mane: '#d9b075', leg: '#a05c33', sock: '#f0e6d6', blaze: true },
  { body: '#b9bcc6', belly: '#cfd1d8', mane: '#71768a', leg: '#9a9eac', sock: '#767b8c', blaze: false }, { body: '#4a3a38', belly: '#594644', mane: '#1d1619', leg: '#3c2f2e', sock: '#e8dfd2', blaze: true },
];
/** Along the back: z, height of the middle, half width, half height. The cloth and the straps lie on the same shape. */
const BARREL = [[-1.5, 2.02, 0.16, 0.24], [-1.32, 2.05, 0.44, 0.46], [-0.95, 2.06, 0.6, 0.58], [-0.4, 1.99, 0.57, 0.56], [0.15, 1.96, 0.56, 0.58], [0.65, 2.01, 0.55, 0.62], [1.05, 2.08, 0.46, 0.56], [1.32, 2.14, 0.26, 0.38], [1.42, 2.16, 0.1, 0.18]];
const at = (z: number) => { let i = 1; while (i < BARREL.length - 1 && BARREL[i][0] < z) i++; const a = BARREL[i - 1], b = BARREL[i], t = Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0]))); return a.map((v, k) => v + (b[k] - v) * t); };
/** A point on the hide, `a` away from the spine, lifted by `up`. */
const hide = (z: number, a: number, up: number) => { const [, y, w, h] = at(z); return [Math.sin(a) * (w + up), y + Math.cos(a) * (h + up), z]; };
const girdle = (g: Geo, z: number, wide: number, col: string, up = 0.035) => { for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283, b = ((i + 1) / 18) * 6.283; g.quad(hide(z + wide, a, up), hide(z + wide, b, up), hide(z - wide, b, up), hide(z - wide, a, up), col, i % 2 ? 0.95 : 1.04); } };

function trunkGeo(c: Coat, s: Skin, draft:boolean) {
  const g = new Pelt(41); g.loft(BARREL.map(([z, y, w, h]) => [0, y, z, w, h]), 14, c.body, c.belly, 0.035);
  // Haunches, shoulders and a chest with two muscles.
  g.swell(0.4, 1.8, -1.05, 0.42, 0.09).swell(0.36, 1.75, 0.92, 0.34, 0.08).swell(0.17, 1.95, 1.3, 0.2, 0.05);
  if(draft){
    // Felt under the backband, leather traces, and a padded collar braced by two wooden hames.
    const hideBrown='#4c2b1d', brass='#ac8250';
    girdle(g,.1,.23,'#968369',.045);
    girdle(g,.1,.106,hideBrown,.072);
    girdle(g,.1,.063,'#865237',.08);
    for(const k of [-1,1]){
      const collar=[[0,1.66,1.38,.13],[.38*k,1.78,1.22,.16],[.58*k,2.1,1.02,.16],
        [.48*k,2.48,.78,.145],[.24*k,2.76,.58,.13],[0,2.78,.53,.115]];
      g.loft(collar,9,'#38241b','#231915');
      g.loft(collar.map(([x,y,z])=>[x*1.14,y,z+.09,.047]),7,'#91623d');
      g.loft([[k*.58,2.04,1.06,.056],[k*.69,1.94,.1,.06],[k*.66,1.88,-1.05,.05],
        [k*.4,1.82,-1.43,.05],[0,1.82,-1.52,.045]],7,hideBrown);
      g.loft([[k*.65,2.05,.1,.048],[k*.73,1.49,.1,.05],[k*.74,1.29,.1,.044]],6,hideBrown);
      for(const [x,y,z] of [[.69,2.1,1.08],[.68,1.95,.1],[.73,1.36,.1]]){
        g.cyl(.084,.084,.072,8,brass,k*x,y,z,[0,0,Math.PI/2]);
        g.cyl(.043,.043,.08,8,'#47342b',k*x,y,z,[0,0,Math.PI/2]);
      }
    }
    return g;
  }
  // A long cloth in team colours: a wide border, points along the hem with gold on every tip, and a device on both sides.
  const Z0 = -1.24, Z1 = 0.62, n = 9, m = 7, reach = 1.98, lay = (z0: number, z1: number, a0: number, a1: number, up: number, col: string, k: number) => g.quad(hide(z0, a0, up), hide(z1, a0, up), hide(z1, a1, up), hide(z0, a1, up), col, k);
  for (const k of [-1, 1]) for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const z0 = Z0 + ((Z1 - Z0) * i) / n, z1 = Z0 + ((Z1 - Z0) * (i + 1)) / n, a0 = (reach * j) / m, a1 = (reach * (j + 1)) / m, edge = i === 0 || i === n - 1 || j === m - 1; lay(z0, z1, k * a0, k * a1, 0.045 + a0 * 0.028, edge ? s.trim : s.main, ((i + j) % 2 ? 0.95 : 1.04) * (1 - a0 * 0.05)); }
  for (const k of [-1, 1]) for (let i = 0; i < n; i++) { const z0 = Z0 + ((Z1 - Z0) * i) / n, z1 = Z0 + ((Z1 - Z0) * (i + 1)) / n, a = hide(z0, k * reach, 0.1), b = hide(z1, k * reach, 0.1), d = [(a[0] + b[0]) / 2 + k * 0.04, a[1] - 0.24, (z0 + z1) / 2]; g.tri(a, b, d, i % 2 ? s.main : s.trim); g.ball(0.04, C.gold, d[0], d[1] - 0.02, d[2], 0); }
  for (const k of [-1, 1]) { const p = hide(-0.8, k * 1.18, 0.12); g.at(p[0], p[1], p[2], (k * Math.PI) / 2, () => { g.box(0.36, 0.36, 0.04, s.trim, 0, 0, 0, [-0.36, 0, 0.785]); g.box(0.2, 0.2, 0.06, s.main, 0, 0, 0.012, [-0.36, 0, 0.785]); g.ball(0.055, C.gold, 0, 0.01, 0.05, 1); }); }
  // Straps: under the belly, around the chest with bosses, and behind over the rump.
  girdle(g, 0.12, 0.06, '#5b3d2a', 0.12); for (let i = 0; i < 13; i++) { const a = -1.5 + i * 0.25, q = (b: number, up: number) => { const x = Math.sin(b) * 0.6, z = 0.62 + Math.cos(b) * 0.84; return [x, 1.98 + up + Math.sin(b) ** 2 * 0.2, z]; }; const b = a + 0.25; if (i < 12) { g.quad(q(a, -0.06), q(b, -0.06), q(b, 0.07), q(a, 0.07), '#6b3f2a', i % 2 ? 0.95 : 1.05); } if (i % 2 === 0) { const p = q(a, 0); g.ball(0.055, C.gold, p[0] * 1.03, p[1], p[2] * 1.01, 1); } } g.loft([[0, 1.95, 1.46, 0.02], [0, 1.84, 1.49, 0.12, 0.03], [0, 1.68, 1.48, 0.02]], 6, s.main);
  // The saddle, high in front and behind.
  g.loft([[0, 2.6, -0.42, 0.32, 0.07], [0, 2.56, -0.1, 0.3, 0.08], [0, 2.6, 0.24, 0.24, 0.08]], 9, '#6b3f2a'); g.loft([[0, 2.58, -0.4, 0.33, 0.09], [0, 2.8, -0.54, 0.27, 0.06], [0, 2.88, -0.58, 0.12, 0.04]], 8, '#7d4b32'); g.loft([[0, 2.6, 0.24, 0.2, 0.08], [0, 2.8, 0.38, 0.12, 0.07], [0, 2.89, 0.42, 0.05, 0.05]], 8, '#7d4b32'); g.ball(0.07, C.gold, 0, 2.92, 0.43, 1); g.box(0.4, 0.04, 0.04, C.gold, 0, 2.88, -0.61);
  // A rolled blanket behind the saddle.
  g.cyl(0.14, 0.14, 0.95, 9, s.dark, 0, 2.76, -0.78, [0, 0, Math.PI / 2]); for (const x of [-0.28, 0.28]) g.cyl(0.152, 0.152, 0.06, 9, '#5b3d2a', x, 2.76, -0.78, [0, 0, Math.PI / 2]); return g;
}
/** The legs in the saddle. */
function seatGeo() {
  const g = new Geo(48);
  // The legs of the rider: wide red breeches, yellow boots, and a stirrup under each. The right one also holds the foot of the lance.
  for (const k of [-1, 1]) {
    g.loft([[k * 0.16, 2.72, -0.1, 0.22, 0.22], [k * 0.46, 2.62, 0.1, 0.24, 0.23], [k * 0.7, 2.4, 0.32, 0.2, 0.2], [k * 0.75, 2.24, 0.34, 0.15, 0.17]], 9, '#8a2f2f', undefined, 0.05); g.loft([[k * 0.75, 2.34, 0.34, 0.16, 0.17], [k * 0.79, 2.0, 0.22, 0.135, 0.15], [k * 0.79, 1.66, 0.12, 0.105, 0.115], [k * 0.79, 1.52, 0.12, 0.11, 0.12]], 9, '#cf9a3c', undefined, 0.05); g.cyl(0.17, 0.17, 0.05, 9, '#e6b85a', k * 0.755, 2.33, 0.33);
    g.loft([[k * 0.79, 1.53, 0.02, 0.09, 0.08], [k * 0.79, 1.5, 0.2, 0.11, 0.09], [k * 0.8, 1.49, 0.4, 0.085, 0.06], [k * 0.8, 1.53, 0.52, 0.03, 0.03]], 7, '#cf9a3c'); g.box(0.22, 0.04, 0.24, C.gold, k * 0.79, 1.41, 0.22); for (const x of [-0.11, 0.11]) g.box(0.03, 0.3, 0.05, C.gold, k * 0.79 + x, 1.54, 0.22); g.box(0.05, 0.62, 0.05, '#5b3d2a', k * 0.72, 2.0, 0.3, [0.12, 0, k * 0.12]); g.cone(0.035, 0.14, 5, C.gold, k * 0.79, 1.56, -0.1, [-Math.PI / 2, 0, 0]);
  }
  g.cyl(0.085, 0.07, 0.24, 8, '#5b3d2a', 0.95, 1.52, 0.3); g.cyl(0.095, 0.095, 0.04, 8, C.gold, 0.95, 1.64, 0.3);
  return g;
}
/** From the withers up. The mane falls in locks to the right, with a few to the left. */
function neckGeo(c: Coat, s: Skin) {
  const g = new Pelt(42), p = [[-0.14, -0.16, 0.38, 0.6], [0.3, 0.22, 0.29, 0.48], [0.78, 0.5, 0.21, 0.36], [1.16, 0.68, 0.175, 0.28], [1.34, 0.74, 0.12, 0.19]]; g.loft(p.map(([y, z, w, h]) => [0, y, z, w, h]), 11, c.body, undefined, 0.035);
  const r = (i: number) => ((Math.sin(i * 78.2) * 43758.5) % 1 + 1) % 1; for (let i = 0; i < 11; i++) { const t = i / 10, y = 0.36 + t * 1.12, z = -0.3 + t * 0.72, k = i % 4 === 1 ? -1 : 1, l = 0.46 + r(i) * 0.22; g.loft([[k * 0.02, y, z, 0.07, 0.11], [k * 0.17, y - 0.06, z + 0.03, 0.06, 0.12], [k * (0.27 - t * 0.05), y - l * 0.6, z + 0.02 + r(i + 3) * 0.08, 0.045, 0.1], [k * (0.27 - t * 0.05), y - l, z + 0.06, 0.012, 0.03]], 6, c.mane, undefined, 0.14); }
  g.loft([[0, 0.24, -0.4, 0.05, 0.08], [0, 0.72, -0.1, 0.06, 0.12], [0, 1.2, 0.18, 0.06, 0.12], [0, 1.52, 0.42, 0.05, 0.08]], 6, c.mane, undefined, 0.12);
  // A braided band across the crest.
  for (const k of [-1, 1]) g.box(0.03, 0.05, 0.34, s.trim, k * 0.245, 0.6, 0.36, [-0.5, 0, 0]); return g;
}
/** The poll is the origin; the nose points forward and down. */
function headGeo(c: Coat, s: Skin, draft:boolean) {
  const g = new Pelt(43); g.loft([[0, 0.02, -0.2, 0.12, 0.16], [0, 0.03, 0.02, 0.185, 0.25], [0, -0.1, 0.3, 0.17, 0.235], [0, -0.3, 0.62, 0.12, 0.165], [0, -0.45, 0.86, 0.115, 0.135], [0, -0.53, 1.0, 0.1, 0.11], [0, -0.57, 1.06, 0.05, 0.06]], 10, c.body, undefined, 0.035);
  g.loft([[0, -0.41, 0.8, 0.122, 0.14], [0, -0.53, 0.99, 0.108, 0.118], [0, -0.575, 1.07, 0.05, 0.055]], 9, c.mane, undefined, 0.05); g.loft([[0, -0.2, 0.28, 0.1, 0.12], [0, -0.42, 0.58, 0.07, 0.08], [0, -0.56, 0.78, 0.05, 0.05]], 7, c.body); if (c.blaze) for (const [y, z, w] of [[0.1, 0.27, 0.11], [-0.03, 0.46, 0.09], [-0.17, 0.66, 0.07]]) g.box(w, 0.03, 0.26, '#f4ede2', 0, y + 0.045, z, [0.6, 0, 0]);
  for (const k of [-1, 1]) { g.ball(0.062, '#1b1418', k * 0.158, 0.02, 0.27, 1); g.ball(0.02, '#ffffff', k * 0.2, 0.05, 0.29, 0); g.box(0.05, 0.03, 0.17, c.body, k * 0.165, 0.09, 0.26, [0.3, 0, 0]); g.ball(0.035, '#1b1418', k * 0.07, -0.46, 1.04, 0); g.loft([[k * 0.1, 0.2, -0.06, 0.07, 0.05], [k * 0.13, 0.36, -0.06, 0.075, 0.045], [k * 0.12, 0.52, -0.02, 0.01]], 6, c.body); g.loft([[k * 0.1, 0.24, -0.015, 0.035, 0.02], [k * 0.13, 0.36, -0.01, 0.04, 0.015], [k * 0.12, 0.47, 0.01, 0.008]], 5, '#c79a86'); }
  g.loft([[0, 0.26, -0.08, 0.08, 0.08], [0.02, 0.22, 0.16, 0.08, 0.05], [-0.02, 0.04, 0.34, 0.015]], 6, c.mane, undefined, 0.14);
  // The bridle, with gold on the brow and a tuft of feathers between the ears.
  const band = (y: number, z: number, w: number, h: number, tilt: number) => { g.at(0, y, z, 0, () => { for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, b = ((i + 1) / 12) * 6.283, q = (t: number, d: number) => { const u = Math.sin(t) * w, v = Math.cos(t) * h; return [u, v * Math.cos(tilt) - d * Math.sin(tilt), v * Math.sin(tilt) + d * Math.cos(tilt)]; }; g.quad(q(a, 0.035), q(b, 0.035), q(b, -0.035), q(a, -0.035), '#6b3f2a', i % 2 ? 0.95 : 1.05); } }); };
  band(-0.33, 0.66, 0.135, 0.18, 0.62); band(-0.02, 0.13, 0.2, 0.265, 0.3); for (const k of [-1, 1]) { g.loft([[k * 0.19, 0.0, 0.16, 0.022], [k * 0.145, -0.32, 0.64, 0.022]], 4, '#6b3f2a'); g.ball(0.05, C.gold, k * 0.205, 0.06, 0.12, 1); g.cyl(0.06, 0.06, 0.03, 8, C.gold, k * 0.15, -0.37, 0.66, [0, 0, Math.PI / 2]); } g.ball(0.055, C.gold, 0, 0.2, 0.25, 1);
  if(draft)return g;
  g.cyl(0.04, 0.05, 0.1, 6, C.gold, 0, 0.33, -0.04); for (let i = 0; i < 3; i++) g.loft([[0, 0.36, -0.04, 0.03], [(i - 1) * 0.08, 0.62, -0.06, 0.06, 0.05], [(i - 1) * 0.15, 0.82, -0.2, 0.05, 0.05], [(i - 1) * 0.17, 0.84, -0.34, 0.01]], 5, i === 1 ? s.trim : s.main); return g;
}
const tailGeo = (c: Coat, tip: boolean) => { const g = new Pelt(44); if (!tip) { g.loft([[0, 0.02, 0.1, 0.09], [0, 0.05, -0.12, 0.12], [0, -0.14, -0.3, 0.16], [0, -0.5, -0.36, 0.18, 0.17]], 8, c.mane, undefined, 0.14); return g; } for (const [x, z, l] of [[0, 0, 1], [-0.08, 0.04, 0.8], [0.08, -0.03, 0.88]]) g.loft([[x * 0.6, 0.06, z, 0.13, 0.14], [x, -0.36 * l, z - 0.04, 0.13, 0.14], [x * 1.2, -0.74 * l, z + 0.02, 0.07, 0.08], [x, -0.95 * l, z + 0.08, 0.01]], 7, c.mane, undefined, 0.14); return g; };
/** One metre of rein along z. It is stretched from the bit to the hand. */
const reinGeo = (s: Skin) => { const g = new Geo(47); g.box(0.035, 0.055, 1, s.trim, 0, 0, 0.5); return g; };
/** Lengths of the upper and the lower half of a leg, in front and behind. */
const UP = [0.78, 0.84], LOW = [0.88, 0.9];
const upper = (c: Coat, hind: boolean) => { const g = new Pelt(45), l = UP[hind ? 1 : 0]; if (hind) g.loft([[0, 0.24, 0.06, 0.22, 0.36], [0, -0.12, 0.06, 0.2, 0.3], [0, -0.46, 0.0, 0.125, 0.17], [0, -l, -0.02, 0.095, 0.125]], 9, c.body, undefined, 0.035); else g.loft([[0, 0.22, 0, 0.17, 0.26], [0, -0.14, 0, 0.165, 0.21], [0, -0.5, 0.01, 0.112, 0.13], [0, -l, 0.01, 0.1, 0.115]], 9, c.body, undefined, 0.035); return g; };
const lower = (c: Coat, hind: boolean) => {
  const g = new Pelt(46), l = LOW[hind ? 1 : 0]; g.lump(0.112, c.leg, 0, 0, hind ? -0.03 : 0.02, 0.02, 1, 1.15, 0.03); g.loft([[0, -0.02, 0, 0.09, 0.11], [0, -0.2, 0, 0.068, 0.082], [0, -l + 0.32, 0, 0.066, 0.078]], 8, c.leg, undefined, 0.03); g.loft([[0, -l + 0.36, 0, 0.069, 0.081], [0, -l + 0.25, 0, 0.092, 0.105], [0, -l + 0.13, 0.05, 0.078, 0.082]], 8, c.sock, undefined, 0.03);
  g.loft([[0, -l + 0.16, 0.05, 0.088, 0.095], [0, -l + 0.08, 0.085, 0.126, 0.145]], 9, '#33292a', undefined, 0.03); return g;
};

/** Where each foot is within one round, and how long it stays on the ground: at a walk one after another, at a gallop hind pair, front pair, and a moment in the air. Order: front left, front right, hind left, hind right. */
const WALK = [0.25, 0.75, 0, 0.5], GALLOP = [0.52, 0.66, 0, 0.13], LEG = [[-0.27, 1.62, 0.86], [0.27, 1.62, 0.86], [-0.3, 1.7, -0.98], [0.3, 1.7, -0.98]], SPOT = [0.1, 0.02, -0.1, 0.06];
const V = new THREE.Vector3(), mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Has the same handles as `Figure`, so that a match treats both alike. */
export class Rider {
  root = new THREE.Group(); private horse = new THREE.Group(); private trunk = new THREE.Group(); private neck: THREE.Object3D; private head: THREE.Object3D; private tail: THREE.Object3D; private brush: THREE.Object3D; private legs: { up: THREE.Object3D; low: THREE.Object3D }[] = []; private reins: THREE.Object3D[] = []; private seat: THREE.Object3D;
  /** The one in the saddle. */ readonly man: Figure;
  heading = 0; moving = 0; mode: Mode = 'idle'; masked = false; fall = -1; own = false; load: Goods | null = null; tint = 0; ring: { size: number; color: THREE.Color; on?: boolean } | null = null; readonly side: Side; role: Role | null = 'rider'; plain = false;
  /** Somebody to run down is ahead: the lance comes down. */ couch = false; /** Called with every beat of the hooves on the ground. */ onHoof: ((hard: number) => void) | null = null;
  private phase = Math.random(); private speed = 0; private clock = Math.random() * 9; private rear = 0; private surge = 0; private hurt = 0; private back = new THREE.Vector2(); private floor = 0; private bend = 0; private look = { t: 0, yaw: 0, nod: 0, y: 0, n: 0 }; private paw = { t: 4 + Math.random() * 8, k: 0, leg: 0 }; private way = 1; private last = [0, 0, 0, 0];
  private readonly draft:boolean;
  constructor(side: Side, kind = 0, skin = WORN[side], draft=false) {
    this.draft=draft;
    this.side = side; const i = Math.abs(Math.floor(kind)) % COATS.length, c = COATS[i], n = draft ? 'draft' : skin.name;
    if(draft)skin={...skin,trim:'#523624'}; this.root.rotation.order = 'YXZ'; this.horse.scale.setScalar(1.12); this.root.add(this.horse); this.horse.add(this.trunk);
    wildPart(wildGeo(`hb${i}${n}`, () => trunkGeo(c, skin,draft)), this.trunk); this.neck = wildPart(wildGeo(`hn${i}${n}`, () => neckGeo(c, skin)), this.trunk, 0, 2.2, 0.92); this.head = wildPart(wildGeo(`hh${i}${n}`, () => headGeo(c, skin,draft)), this.neck, 0, 1.36, 0.72); this.tail = wildPart(wildGeo(`ht${i}`, () => tailGeo(c, false)), this.trunk, 0, 2.3, -1.4); this.brush = wildPart(wildGeo(`hu${i}`, () => tailGeo(c, true)), this.tail, 0, -0.48, -0.36);
    for (let k = 0; k < 4; k++) { const hind = k > 1, up = wildPart(wildGeo(`h1${i}${hind}`, () => upper(c, hind)), this.horse), low = wildPart(wildGeo(`h2${i}${hind}`, () => lower(c, hind)), up, 0, -UP[hind ? 1 : 0], 0); this.legs.push({ up, low }); }
    if(!draft) for (let k = 0; k < 2; k++) { const o = wildPart(wildGeo(`hr${n}`, () => reinGeo(skin)), this.trunk); o.userData.small = true; o.rotation.order = 'YXZ'; this.reins.push(o); }
    this.seat = wildPart(wildGeo('hs', seatGeo), this.trunk); this.man = new Figure(side, skin); this.man.role = 'rider'; this.man.own = true; this.man.masked = false; this.man.root.position.set(0, 1.64, -0.1); if(draft){
      this.seat.removeFromParent();
      this.horse.position.z=1.35;
      this.horse.scale.set(1.24,1.09,1.12);
    }else this.trunk.add(this.man.root);
  }
  show() { crowd.people.add(this); }
  hide() { crowd.people.delete(this); }
  strike(kind: Blow, wind: number) { this.man.strike(kind, wind); if (kind === 'charge') this.surge = 1; else if (Math.random() < 0.3) this.rear = 1; }
  flinch(fx: number, fz: number, hard: number) { this.hurt = 1; const dx = this.root.position.x - fx, dz = this.root.position.z - fz, d = Math.hypot(dx, dz) || 1; this.back.set((dx / d) * hard * 0.4, (dz / d) * hard * 0.4); if (Math.random() < 0.25) this.rear = Math.max(this.rear, 0.8); }
  update(dt: number) {
    this.clock += dt; const t = this.clock, man = this.man; this.speed += (this.moving - this.speed) * Math.min(1, dt * 6); if (this.speed < 0.05) this.speed = 0; this.hurt = Math.max(0, this.hurt - dt * 4.5); this.tint = Math.max(0, this.hurt * 1.4 - 0.4); this.rear = Math.max(0, this.rear - dt * 1.25); this.surge = Math.max(0, this.surge - dt * 1.6);
    let d = this.heading - this.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); const turn = d * Math.min(1, dt * 6); this.root.rotation.y += turn; this.bend += (Math.max(-0.4, Math.min(0.4, d)) - this.bend) * Math.min(1, dt * 7);
    if (this.fall >= 0) return this.drop(dt);
    // Between a walk and a gallop; the ground covered in one round grows with the speed.
    const v = this.speed / 1.12, run = Math.max(0, Math.min(1, (v - 2.6) / 2.6)), on = Math.min(1, v / 0.9), duty = mix(0.62, 0.36, run), half = Math.min(0.86, mix(0.36 + v * 0.05, 0.52 + v * 0.035, run)), was = this.phase; this.phase = (this.phase + (v * duty * dt) / (2 * half)) % 1;
    const beat = this.phase * Math.PI * 2, rear = Math.sin(Math.min(1, this.rear) * Math.PI) ** 1.4, surge = Math.sin(this.surge * Math.PI), breath = Math.sin(t * 1.7) * 0.012, still = 1 - on;
    const bob = on * mix(Math.cos(beat * 2) * 0.025, Math.sin(beat - 2.5) * 0.13 + 0.05, run) + breath * still, pitch = on * mix(0, Math.sin(beat - 0.5) * 0.085, run) - rear * 0.5 - surge * 0.05 + this.hurt * 0.05; this.tip(pitch, -this.bend * 0.28 * run + this.hurt * 0.05, bob + rear * 0.12, surge * 0.35, -0.3 - rear * 0.6);
    // The feet.
    this.paw.t -= dt; if (this.paw.t < 0 && still > 0.9) { this.paw = { t: 6 + Math.random() * 12, k: 1.8, leg: Math.random() < 0.5 ? 0 : 1 }; } this.paw.k = on > 0.1 ? 0 : Math.max(0, this.paw.k - dt);
    for (let i = 0; i < 4; i++) {
      const hind = i > 1, A = UP[hind ? 1 : 0], B = LOW[hind ? 1 : 0], [x, y, z] = LEG[i], p = (((this.phase - mix(WALK[i], GALLOP[i], run)) % 1) + 1) % 1; let fz: number, fy = 0;
      if (p < duty) fz = half * (1 - (2 * p) / duty); else { const w = (p - duty) / (1 - duty); fz = -half * Math.cos(w * Math.PI); fy = Math.sin(w * Math.PI) * mix(0.2, hind ? 0.42 : 0.55, run) * on; }
      const down = p < duty ? 1 : 0; if (down && !this.last[i] && on > 0.3 && was !== this.phase) this.onHoof?.(run); this.last[i] = down;
      fz = z + mix(SPOT[i], fz, on) + (hind ? 0 : 0.03); if (i === this.paw.leg && this.paw.k > 0) { const k = Math.abs(Math.sin(this.paw.k * 5.2)); fy += k * 0.3; fz += 0.12 + Math.cos(this.paw.k * 5.2) * 0.2; }
      if (!hind) { fy += rear * (0.95 + (i ? 0.22 : 0)); fz += rear * 0.42; } else fz += rear * 0.25;
      V.set(x, y, z).applyEuler(this.trunk.rotation).add(this.trunk.position); const dz = fz - V.z, dy = V.y - fy, L = Math.min(A + B - 0.004, Math.max(0.34, Math.hypot(dz, dy))), lean = Math.atan2(dz, dy), a1 = Math.acos(Math.max(-1, Math.min(1, (A * A + L * L - B * B) / (2 * A * L)))), a2 = Math.PI - Math.acos(Math.max(-1, Math.min(1, (A * A + B * B - L * L) / (2 * A * B)))), k = hind ? -1 : 1, { up, low } = this.legs[i];
      up.position.copy(V); up.rotation.set(-(lean + k * a1), 0, 0); low.rotation.x = k * a2;
    }
    // Neck and head answer to the gait; at rest the horse looks around, nods and shakes its mane.
    const q = this.look; if ((q.t -= dt) < 0) { q.t = 1.6 + Math.random() * 4; q.yaw = (Math.random() - 0.5) * 0.9; q.nod = Math.random() < 0.3 ? 0.5 : Math.random() * 0.12; } q.y += ((this.mode === 'idle' ? q.yaw * still : 0) - q.y) * Math.min(1, dt * 2.6); q.n += ((this.mode === 'idle' ? q.nod * still : 0) - q.n) * Math.min(1, dt * 2.2);
    this.neck.rotation.set(run * 0.34 + on * mix(Math.sin(beat * 2) * 0.05, Math.sin(beat + 0.9) * 0.11, run) + q.n * 0.7 - pitch * 0.45 + rear * 0.1 + surge * 0.12, q.y * 0.5 + this.bend * 0.6, 0); this.head.rotation.set(-run * 0.36 + on * Math.sin(beat * 2 + 1) * 0.04 + q.n * 0.3 + (this.mode === 'fight' ? 0.16 : 0) - rear * 0.15 + Math.sin(t * 0.9) * 0.02 * still, q.y * 0.5 + this.bend * 0.3, 0);
    this.reins.forEach((o, i) => { const k = i ? 1 : -1; V.set(k * 0.17, -0.38, 0.68).applyEuler(this.head.rotation).add(this.head.position).applyEuler(this.neck.rotation).add(this.neck.position); const dx = k * 0.05 - 0.12 - V.x, dy = 2.94 + man.root.position.y - 1.64 - V.y, dz = 0.52 - V.z, l = Math.hypot(dx, dy, dz); o.position.copy(V); o.rotation.set(-Math.asin(dy / l), Math.atan2(dx, dz), 0); o.scale.set(1, 1, l); });
    this.tail.rotation.set(run * 1.02 + on * 0.16 + Math.sin(beat + 1) * 0.1 * on - rear * 0.2, 0, Math.sin(t * 1.6) * 0.09 + Math.max(0, Math.sin(t * 0.63) - 0.86) * Math.sin(t * 11) * 2.2 * still); this.brush.rotation.set(run * 0.5 + Math.sin(beat - 0.3) * 0.17 * on, 0, Math.sin(t * 1.6 - 0.8) * 0.14);
    if(this.draft)return;
    // The rider goes with the horse, a little later, and keeps upright.
    man.mode = this.mode; man.ride = this.speed; man.couch = this.couch || this.surge > 0.35; man.heading = 0; man.look = null; man.fall = -1; man.tint = 0; man.root.position.set(0, 1.64 + on * run * Math.max(0, Math.sin(beat - 3.3)) * 0.1, -0.1); man.root.rotation.x = -pitch * 0.72; man.update(dt); man.root.rotation.x = -pitch * 0.72; if (this.hurt > 0) { this.root.position.x += this.back.x * this.hurt * 0.4; this.root.position.z += this.back.y * this.hurt * 0.4; }
  }
  /** Tilts the body around a point inside it, `z` from the middle, and moves it up and ahead. */
  private tip(pitch: number, roll: number, up: number, ahead: number, z: number) { const o = this.trunk; o.rotation.set(pitch, 0, roll); V.set(0, 1.9, z).applyEuler(o.rotation); o.position.set(-V.x, 1.9 - V.y + up, z - V.z + ahead); }
  /** The front legs give way, the horse rolls over on its side, and the rider is thrown clear over its shoulder. */
  private drop(dt: number) {
    for (const o of this.reins) o.visible = false;
    if (!this.fall) { this.floor = this.root.position.y; this.way = Math.random() < 0.5 ? 1 : -1; } this.fall += dt; const f = this.fall, k = Math.min(1, f / 0.75), e = k * k * (3 - 2 * k), kneel = Math.sin(Math.min(1, f / 0.55) * Math.PI) * 0.3, w = this.way, man = this.man;
    this.horse.rotation.z = -w * e * 1.42; this.horse.position.y = e * 0.42 + Math.max(0, 1 - Math.abs(f - 0.85) * 6) * 0.07; this.horse.position.x = w * e * -0.9; this.tip(kneel, 0, 0, 0, -0.6); this.seat.visible = false; this.neck.rotation.set(0.25 + e * 0.45, 0, -w * e * 0.12); this.head.rotation.set(0.1, 0, 0); this.tail.rotation.set(0.5, 0, 0);
    const kick = Math.max(0, 1 - f / 1.5); this.legs.forEach(({ up, low }, i) => { const hind = i > 1, [x, y, z] = LEG[i], s = Math.sin(f * 13 + i * 1.9) * kick; V.set(x, y, z).applyEuler(this.trunk.rotation).add(this.trunk.position); up.position.copy(V); up.rotation.set((hind ? 0.35 : -0.75) * e + s * 0.32, 0, 0); low.rotation.x = (hind ? -0.55 : 1.15) * e + s * 0.25; });
    // Thrown in an arc in the frame of the horse, turned back so that he lies flat on the ground.
    if (man.root.parent === this.trunk) { this.root.add(man.root); man.root.scale.setScalar(1.12); } const a = Math.min(1, f / 0.8), arc = Math.sin(a * Math.PI) * 0.75; man.ride = 0; man.couch = false; man.mode = 'idle'; man.fall = 0.6; man.update(dt); man.root.scale.setScalar(1.12); man.root.position.set(w * a * 1.5, 1.84 * (1 - a * a) + arc + a * 0.5, -0.1 + a * 2.5); man.root.rotation.set(a * 1.5, w * a * 0.7, 0, 'YXZ');
    this.root.position.y = this.floor - Math.max(0, f - 2.2) * 1.8; this.root.position.x += this.back.x * dt * 3 * (1 - k); this.root.position.z += this.back.y * dt * 3 * (1 - k);
  }
}
