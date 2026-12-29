import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { royalCoat, royalHair } from './royal.ts';
import { features, workSleeve, villagerCoat, villagerHead, villagerHem } from './villagers.ts';
import { OPEN } from '../../../shared/map.ts';
import { equipmentModel } from './military.ts';
import * as THREE from 'three';
import type { Skin } from '../skins.ts';
import type { GardenCrop, Blow, Goods, Mode, Role, Side } from '../../../shared/types.ts';
import { WILD, crowd } from './crowd.ts';
import { C, Geo, TEAM, WORN, duskify } from './geo.ts';

/*
 * A rival under a hood: one cloak and one set of movements for every role, so nothing betrays who it is.
 * Own people, and rivals who were recognised, wear the full costume of their role.
 */
type Ring = number[][];
function ring(n: number, y: number, rx: number, rz: number, fold: number, dz = 0): Ring {
  return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + 0.26, k = 1 + (i % 2 ? -fold : fold); return [Math.sin(a) * rx * k, y, Math.cos(a) * rz * k + dz]; });
}
function skin(g: Geo, a: Ring, b: Ring, color: string, shade = 1) { const n = a.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n; g.quad(a[i], a[j], b[j], b[i], color, shade * (i % 2 ? 0.93 : 1.05)); } }
/** A stack of rings: [height, half width, half depth, fold]. */
function body(g: Geo, rows: [number, number, number, number][], colors: string[], n = 12) { const r = rows.map(([y, a, b, f]) => ring(n, y, a, b, f)); for (let i = 1; i < r.length; i++) skin(g, r[i - 1], r[i], colors[Math.min(colors.length - 1, i - 1)], 0.96 + i * 0.03); }

function band(g: Geo, s: Skin) {
  const at = (a: number, y: number, r: number, fn: () => void) => g.at(Math.sin(a) * r, y, Math.cos(a) * r * 0.95, a, fn);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283;
    if (s.band === 'stripes' && i % 2 === 0) at(a, 0.62, 0.86, () => g.box(0.13, 0.72, 0.04, s.trim, 0, 0, 0, [-0.2, 0, 0]));
    if (s.band === 'diamonds') at(a, 0.52, 0.89, () => g.box(0.17, 0.17, 0.04, s.trim, 0, 0, 0, [-0.2, 0, 0.785]));
    if (s.band === 'patches' && i % 3 === 0) at(a + 0.2, 0.6 + (i % 2) * 0.35, 0.83 - (i % 2) * 0.09, () => { g.box(0.3, 0.3, 0.04, s.main, 0, 0, 0, [-0.2, 0, 0.15]); g.box(0.3, 0.035, 0.05, s.trim, 0, 0.15, 0.01, [-0.2, 0, 0.15]); });
  }
}
export function cloak(s: Skin) {
  const g = new Geo(1), n = 16, c = s.cloak;
  body(g, [[0.08, 0.93, 0.89, 0.1], [0.13, 0.95, 0.91, 0.1], [0.27, 0.91, 0.87, 0.1], [0.6, 0.8, 0.76, 0.085], [1.0, 0.7, 0.65, 0.06], [1.45, 0.6, 0.53, 0.04], [1.85, 0.59, 0.47, 0.02], [2.2, 0.27, 0.25, 0]], [s.trim, s.trim, c], n);
  // Shoulder cape in two layers, sewn with a trim.
  skin(g, ring(n, 1.42, 0.83, 0.71, 0.07), ring(n, 1.51, 0.81, 0.69, 0.07), s.trim); skin(g, ring(n, 1.51, 0.81, 0.69, 0.07), ring(n, 1.8, 0.7, 0.58, 0.04), s.main, 0.96); skin(g, ring(n, 1.8, 0.7, 0.58, 0.04), ring(n, 2.06, 0.47, 0.4, 0.02), s.main, 1.05); skin(g, ring(n, 2.06, 0.47, 0.4, 0.02), ring(n, 2.28, 0.27, 0.25, 0), s.main, 1.1);
  // Wide sleeves folded in front, hands hidden inside.
  for (const k of [-1, 1]) { g.loft([[k * 0.56, 1.72, 0.05, 0.17, 0.16], [k * 0.66, 1.38, 0.2, 0.19, 0.18], [k * 0.48, 1.18, 0.5, 0.19, 0.18], [k * 0.16, 1.14, 0.7, 0.18, 0.17], [k * 0.02, 1.13, 0.71, 0.19, 0.18]], 8, c); g.loft([[k * 0.08, 1.135, 0.71, 0.2, 0.19], [k * 0.015, 1.13, 0.715, 0.205, 0.195]], 8, s.trim); }
  g.box(0.05, 0.9, 0.05, s.dark, 0, 0.62, 0.8, [0.18, 0, 0]); g.ball(0.1, s.trim, 0, 2.02, 0.45, 1); g.ball(0.05, s.main, 0, 2.02, 0.54); for (const k of [-1, 1]) g.box(0.035, 0.42, 0.035, s.trim, k * 0.06, 1.8, 0.56, [-0.35, 0, k * 0.1]); band(g, s); return g.build();
}
/** Origin at the neck, opening towards +z. */
export function hood(s: Skin) {
  const g = new Geo(2), c = s.cloak, n = 14, y = 0.3;
  /** Pointed at the top, narrow at the chin. */
  const arch = (w: number, top: number, bot: number, z: number, lean: number): Ring => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, sn = Math.sin(a), cs = Math.cos(a), t = Math.max(0, cs); return [sn * w * (cs < 0 ? 1 - cs * cs * 0.18 : 1 - t * t * 0.16), y + (cs > 0 ? cs * top + t ** 6 * 0.08 : cs * bot), z + t * lean]; });
  const rim = arch(0.42, 0.6, 0.42, 0.38, 0.2), lip = arch(0.475, 0.665, 0.455, 0.33, 0.19), mid = arch(0.525, 0.67, 0.47, 0.03, 0.02), rear = arch(0.47, 0.56, 0.44, -0.28, -0.06), back = arch(0.26, 0.33, 0.3, -0.52, -0.14), inner = arch(0.345, 0.48, 0.36, 0.24, 0.1), tip = [0, y + 0.3, -0.98];
  const S = (a: Ring, b: Ring, col: string, k = 1) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; g.quad(a[i], a[j], b[j], b[i], col, k * (i % 2 ? 0.95 : 1.05)); } };
  S(rim, lip, s.trim, 1.08); S(lip, mid, c, 1.2); S(mid, rear, c, 1.1); S(rear, back, c, 0.98); for (let i = 0; i < n; i++) g.tri(back[i], back[(i + 1) % n], tip, c, i % 2 ? 0.86 : 0.96); g.ball(0.055, s.trim, 0, y + 0.29, -1.0);
  S(inner, rim, '#15131f'); for (let i = 1; i < n - 1; i++) g.tri(inner[0], inner[i + 1], inner[i], '#07060c');
  for (const k of [-1, 1]) g.ball(0.042, '#ffe9b0', k * 0.12, 0.34, 0.3, 0, 0.7); return g.build();
}
export const logs = () => { const g = new Geo(9); for (const [x, y] of [[-0.2, 0], [0.2, 0], [0, 0.32]]) { g.cyl(0.19, 0.19, 1.9, 7, '#7a553c', x, y, 0, [Math.PI / 2, 0, 0]); for (const s of [-1, 1]) g.cyl(0.15, 0.15, 0.04, 7, '#dcb98a', x, y, s * 0.96, [Math.PI / 2, 0, 0]); } return g.build(); };
/** Two poles and rungs, standing upright; the foot is the origin. */
const flour = () => new Geo(9).lump(0.56, '#f4efe4', 0, 0, 0, 0.1, 1, 0.95, 0.04, true).cyl(0.16, 0.24, 0.24, 6, '#d9cdb4', 0, 0.55, 0).box(0.1, 0.1, 0.9, '#8a6a42', -0.18, 0.5, 0.45, [0.3, 0, 0]).build();
const grainBag = () => {
  const g = new Geo(18);
  g.loft([[0,-.52,0,.24],[0,-.38,0,.38],[0,.16,0,.37],[0,.48,0,.18],[0,.58,0,.22]],9,'#dab574');
  g.band(.387,.12,9,'#995433',0,-.22,0);
  g.cyl(.224,.211,.07,9,'#edc683',0,.58,0);
  g.cyl(.18,.18,.018,9,'#8e5e2e',0,.62,0);
  return g.build();
};
const sack = () => new Geo(9).lump(0.56, '#d8b36a', 0, 0, 0, 0.1, 1, 0.95, 0.06, true).cyl(0.16, 0.24, 0.24, 6, '#b98f4c', 0, 0.55, 0).box(0.1, 0.1, 0.9, '#8a6a42', -0.18, 0.5, 0.45, [0.3, 0, 0]).build();
/** A tub of ore, and a bundle of new arms for the shoulder. */
const oreLoad = () => { const g = new Geo(9); g.box(0.95, 0.4, 0.66, '#7a5846', 0, -0.1, 0); for (const k of [-1, 1]) { g.box(1.02, 0.08, 0.72, '#5a6072', 0, 0.04 + k * 0.1 - 0.08, 0); g.box(0.12, 0.09, 0.5, '#8a6448', k * 0.54, 0.02, 0); } for (const [x, y, z, r, c] of [[-0.26, 0.2, 0.05, 0.25, '#a4553a'], [0.24, 0.2, -0.05, 0.27, '#8a4632'], [0, 0.36, 0.04, 0.24, '#b8694a'], [0.05, 0.18, 0.22, 0.17, '#6f6a78']] as const) g.lump(r, c, x, y, z, 0.2, 0, 0.85); for (const [x, y, z] of [[-0.2, 0.42, 0.14], [0.26, 0.42, 0.05], [0.04, 0.55, 0.12]]) g.box(0.13, 0.06, 0.09, '#d9dce8', x, y, z, [0.3, 0.5, 0.2]); return g.build(); };
const armsLoad = () => { const g = new Geo(9); const blade = (x: number, y: number, z: number, a: number) => g.at(x, y, z, a, () => { g.box(0.12, 0.035, 1.25, '#c9cfdd', 0, 0, 0.3); g.box(0.44, 0.08, 0.09, C.gold, 0, 0, -0.35); g.cyl(0.045, 0.045, 0.34, 6, '#5b3d2f', 0, 0, -0.54, [Math.PI / 2, 0, 0]); g.ball(0.075, C.gold, 0, 0, -0.75, 1); }); blade(-0.12, 0, 0.1, 0.05); blade(0.12, 0.05, 0, -0.06); blade(0, 0.13, 0.16, 0.02); for (const x of [-0.06, 0.08]) { g.cyl(0.035, 0.035, 2.5, 6, '#8a6343', x, 0.22, 0, [Math.PI / 2, 0, 0]); g.loft([[x, 0.22, 1.2, 0.05], [x, 0.22, 1.36, 0.1, 0.05], [x, 0.22, 1.75, 0.01]], 6, '#c9cfdd'); } for (const z of [-0.2, 0.7]) g.box(0.52, 0.36, 0.1, '#8a5a34', 0, 0.09, z); return g.build(); };
const blocks = () => { const g = new Geo(9); g.box(0.85, 0.6, 0.6, '#b4b7c3', 0, 0, 0, undefined, 0.06).box(0.6, 0.5, 0.5, '#8f93a2', 0.08, 0.52, 0, [0, 0.3, 0], 0.06).box(1, 0.1, 0.1, '#8a6a42', 0, -0.36, 0.2); return g.build(); };
type Who = 'king' | 'knight' | 'templar' | 'medic' | 'thief' | 'witch' | 'peasant' | 'archer' | 'bomber' | 'spear' | 'rider';
const armoured = (role: Role | null) => role === 'knight' || role === 'templar';
const LINEN = '#fff1cf', CROSS = '#ba2237';
/** A small round bomb with a lit fuse. */
function bomb(g: Geo, r: number, x: number, y: number, z: number, lit = false) { g.ball(r, '#2b2a35', x, y, z, 2); g.cyl(r * 0.34, r * 0.38, r * 0.34, 7, '#4a4a58', x, y + r, z); g.cyl(r * 0.09, r * 0.09, r * 0.7, 4, '#cdb387', x + r * 0.12, y + r * 1.4, z, [0, 0, -0.35]); if (lit) { g.ball(r * 0.34, '#ff8a2a', x + r * 0.26, y + r * 1.8, z, 1); g.ball(r * 0.2, '#ffe27a', x + r * 0.26, y + r * 1.95, z + r * 0.12, 1); } }
/** Boot and trouser leg; under a cloak only the dark boot shows. The shin hangs from the knee, the thigh from the hip. */
const BENCH = new Set<Task>(['mine', 'build', 'fletch', 'knead', 'bake', 'lay', 'forge', 'blow', 'quench', 'serve', 'stir', 'pour', 'scoop', 'saw']);
const HIP = 1.02, KNEE = 0.54;
function leg(role: Who | null, thigh: boolean, siege = OPEN) {
  const g = new Geo(3), [boot, cloth] = { king: ['#4a2f2a', '#d9cfbf'], knight: ['#7d8498', '#959cb0'], templar: ['#4c5467', '#697486'], medic: ['#5a4030', '#c9bfa6'], thief: ['#2a2530', '#3a3541'], witch: ['#2a2036', '#3a2a4a'], peasant: ['#5a4030', '#7d6a50'], archer: ['#4a3426', '#6d6248'], bomber: ['#3a2c26', '#75593f'], spear: ['#5b4130', '#77705f'], rider: ['#c08a34', '#8a2f2f'], none: ['#2a2028', '#2a2028'] }[role ?? 'none'];
  if (thigh) { g.at(0, -HIP, 0, 0, () => { g.loft([[0, 0.46, 0.01, 0.1, 0.1], [0, 0.54, 0.02, 0.145, 0.155], [0, 0.8, 0.02, 0.17, 0.18], [0, 1.08, 0, 0.2, 0.2]], 8, cloth); if (armoured(role)) g.loft([[0, 0.62, 0.05, 0.155, 0.15], [0, 0.95, 0.05, 0.19, 0.18]], 8, '#8b92a6'); }); return g.build(); }
  g.at(0, -KNEE, 0, 0, () => {
    if (siege && role) {
      // A shaped heel and raised toe box replace the square sole.
      const sole = (y: number, w: number, d: number, z: number) =>
        Array.from({length:8}, (_,i) => {const a=i*Math.PI/4; return [w*Math.sin(a), y, z+d*Math.cos(a)];});
      const base = sole(0,.147,.273,.114), welt = sole(.056,.154,.28,.114), toe = sole(.131,.147,.256,.1);
      skin(g,base,welt,'#382324'); skin(g,welt,toe,boot);
      skin(g,toe,sole(.219,.123,.14,-.003),boot);
      for(let i=0;i<base.length;i++) g.tri(base[(i+1)%base.length],base[i],[0,0,.114],'#241b21');
    } else {
      g.loft([[0, 0.1, -0.14, 0.1, 0.09], [0, 0.1, 0.06, 0.13, 0.11], [0, 0.075, 0.24, 0.125, 0.075], [0, 0.06, 0.35, 0.07, 0.04]], 7, boot); g.box(0.24, 0.04, 0.5, '#1d181c', 0, 0.02, 0.08);
    }
    g.loft([[0, 0.12, -0.01, 0.125, 0.13], [0, 0.34, -0.02, 0.14, 0.15], [0, 0.54, 0, 0.155, 0.16], [0, 0.6, 0.01, 0.1, 0.1]], 8, boot); if (!role) return;
    if (armoured(role)) { g.ball(0.13, '#aab1c4', 0, 0.58, 0.1); g.box(0.05, 0.34, 0.05, '#b9c0d2', 0, 0.34, 0.14, [0.03, 0, 0]); } else {
      // Only a sleeve is visible over the solid shin. Do not draw internal discs.
      const cuff = role === 'king' ? '#e8e0d0' : boot;
      if (siege) g.band(.17,.09,8,cuff,0,.5,0);
      else g.cyl(.17,.175,.09,8,cuff,0,.5,0);
      if (role === 'thief' || role === 'peasant' || role === 'spear') {
        const strap = role === 'thief' ? '#6a5038' : role === 'spear' ? '#a8906a' : '#c0a67c';
        for (const y of [.24,.38]) {
          if (siege) g.band(.158,.033,8,strap,0,y,-.014);
          else g.cyl(.15,.15,.035,8,strap,0,y,-.01);
        }
      }
    }
  }); return g.build();
}

const HAIR: Record<Who, string> = { king: '#80705f', knight: '#5a3d2b', templar: '#503020', medic: '#8d8a86', thief: '#2e2730', witch: '#a9a5b8', peasant: '#96673a', archer: '#6b4a30', bomber: '#c0562a', spear: '#8a5a34', rider: '#4a3226' };
/** Head with a chin, a nose and real eyelids. The neck is the origin. */
function face(g: Geo, role: Who, skin: Skin, v = 0, dyed?: string, lady = false, siege = OPEN) {
  const hair = role === 'peasant' ? (siege && dyed) || [HAIR.peasant, '#5a3a2a', '#7a7268', '#b5602e'][v]   : dyed ?? HAIR[role], pale = role === 'witch' ? '#cfae98' : role === 'peasant' ? [C.skin, '#e2b594', '#c98f6c', '#ecc3a2'][v] : C.skin, shade = '#b98768';
  if (siege && role === 'peasant') { villagerHead(g, skin, v, pale, hair); return hair; }
  if (siege && (role === 'king' || role === 'thief')) { features(g, lady ? '#e5b292' : pale, hair, role==='thief'); return hair; }
  g.loft([[0, -0.12, 0, 0.17, 0.17], [0, 0.1, 0.01, 0.15, 0.15]], 8, shade);
  // A closed visor fully replaces the face. Keep the neck below its rim.
  if (armoured(role)) return hair;
  g.loft([[0, 0.03, 0.1, 0.09, 0.08], [0, 0.1, 0.06, 0.19, 0.21], [0, 0.24, 0.03, 0.275, 0.29], [0, 0.42, 0.01, 0.3, 0.31], [0, 0.58, -0.01, 0.27, 0.28], [0, 0.7, -0.03, 0.13, 0.15]], 10, pale, undefined, 0.03);
  g.loft(lady ? [[0, 0.42, 0.29, 0.025, 0.02], [0, 0.33, 0.335, 0.03, 0.03], [0, 0.28, 0.33, 0.04, 0.03], [0, 0.26, 0.29, 0.02]] : [[0, 0.45, 0.3, 0.035, 0.03], [0, 0.34, 0.37, 0.045, 0.05], [0, 0.27, 0.35, 0.06, 0.045], [0, 0.25, 0.3, 0.03]], 5, role === 'witch' ? pale : '#cf9a78');
  for (const k of [-1, 1]) { g.box(0.085, 0.06, 0.03, '#f4eee6', k * 0.12, 0.4, 0.3, [0, k * 0.3, 0]); g.box(0.045, 0.06, 0.035, role === 'witch' ? '#3a7a6a' : '#2a2026', k * 0.115, 0.4, 0.306, [0, k * 0.3, 0]); g.box(0.105, 0.025, 0.05, shade, k * 0.12, 0.44, 0.3, [0, k * 0.3, 0]); g.box(0.115, lady ? 0.02 : 0.035, 0.05, hair, k * 0.125, lady ? 0.5 : 0.485, 0.3, [0, k * 0.3, role === 'witch' || role === 'thief' ? k * 0.12 : k * 0.02]); g.loft([[k * 0.27, 0.42, 0.02, 0.03, 0.03], [k * 0.33, 0.36, 0, 0.025, 0.07], [k * 0.29, 0.28, 0.02, 0.02, 0.03]], 5, pale); }
  g.box(0.1, 0.022, 0.03, '#8d5345', 0, 0.165, 0.27); for (const k of [-1, 1]) g.box(0.045, 0.02, 0.03, '#8d5345', k * 0.065, 0.177, 0.262, [0, k * 0.3, k * 0.5]); if (lady) for (const k of [-1, 1]) { g.box(0.12, 0.03, 0.05, '#2a2026', k * 0.128, 0.436, 0.318, [0, k * 0.35, k * -0.16]); g.ball(0.05, '#e79a8c', k * 0.17, 0.27, 0.235, 0, 0.7); } if (lady) g.box(0.105, 0.036, 0.03, '#c8434e', 0, 0.167, 0.276); return hair;
}
/** The little thing that all people of a player wear, if he likes. */
function trinket(g: Geo, s: Skin, role: Who, siege: boolean, v=0) {
  const e = s.extra ?? 0;
  if (!e) return;
  const hat = role === 'witch' ? .2 : !siege ? 0 : role==='peasant' ? [.167,.014,.135,.108][v] : role==='king' ? (s.queen ? .001 : -.045) : .064;
  const flower = (x: number, y: number, z: number, r: number, c: string) => { for (let i = 0; i < 5; i++) { const a = i * 1.257; g.ball(r * 0.62, c, x + Math.sin(a) * r * 0.75, y + Math.cos(a) * r * 0.75, z, 0, 0.9); } g.ball(r * 0.5, '#ffd23f', x, y, z + r * 0.45, 0); };
  if (e === 1) flower(0.31, 0.62 + hat, 0.27, 0.14, '#ff9ec7'); else if (e === 2) for (let i = 0; i < 9; i++) { const a = i * 0.698, r = 0.4 + hat * 0.15; if (i % 3 === 2) g.box(0.16, 0.1, 0.05, '#6fa04c', Math.sin(a) * r, 0.6 + hat, Math.cos(a) * r - 0.02, [0, a, 0.3]); else g.at(Math.sin(a) * r, 0.6 + hat, Math.cos(a) * r - 0.02, a, () => flower(0, 0, 0, 0.085, ['#ff9ec7', '#fff6e4', '#9cc8ff'][i % 3])); }
  else if (e === 3) { const y = 0.72 + hat; for (const k of [-1, 1]) { g.loft([[0.3, y, 0.2, 0.05, 0.05], [0.3 + k * 0.13, y + 0.06, 0.23, 0.05, 0.12], [0.3 + k * 0.22, y + 0.04, 0.22, 0.03, 0.1]], 6, '#ff6fa8'); g.loft([[0.3, y, 0.22, 0.05, 0.03], [0.3 + k * 0.08, y - 0.2, 0.26, 0.05, 0.02]], 5, '#e8558f'); } g.ball(0.07, '#ffd0e2', 0.3, y, 0.27, 1); }
  else if (e === 4) { g.cyl(0.29, 0.36, 0.17, 12, s.trim, 0, 0, 0.01, undefined, 0.08); g.cyl(0.36, 0.34, 0.12, 12, s.main, 0, -0.1, 0.01, undefined, 0.08); g.loft([[0.16, -0.06, 0.33, 0.1, 0.05], [0.2, -0.36, 0.44, 0.11, 0.04], [0.22, -0.66, 0.46, 0.11, 0.03]], 6, s.main); g.box(0.22, 0.09, 0.09, s.trim, 0.22, -0.62, 0.46); }
  else if (e === 5) for (const k of [-1, 1]) { const y = role === 'witch' ? .95 : !siege ? (role === 'king' ? .86 : .88)
      : role==='king' ? 1.017 : role==='peasant' ? [.999,.822,1.023,.941][v] : .933; g.cone(0.15, 0.32, 4, s.hair ?? '#3a3038', k * 0.24, y, 0.02, [0.1, 0.785, k * -0.32]); g.cone(0.085, 0.2, 4, '#f3a6b8', k * 0.235, y - 0.03, 0.085, [0.1, 0.785, k * -0.32]); }
}
/** Swept horsehair, with a bright ridge above the shaded underside. */
function plume(g: Geo, s: Skin, tall: boolean) {
  const scale = tall ? 1 : .79;
  const path = [[.82,.05,.058],[.99,.042,.098],[1.113,-.059,.124],[1.158,-.224,.136],
    [1.098,-.39,.133],[.956,-.52,.114],[.737,-.602,.072],[.526,-.638,.012]];
  g.loft(path.map(([y,z,r]) => [0,.82+(y-.82)*scale,z*scale,r*.69,r]), 7,s.main,s.dark,.065);
}

/** A rounded great helm with a continuous brass rim. The visor follows the
 * curvature of the steel instead of extending past it at the temples. */
function greatHelm(g: Geo, s: Skin) {
  const steel = '#8d96ab', brass = '#edbb5f';
  const levels = [[-.082,.332],[-.03,.389],[.018,.394],[.365,.424],[.505,.421],[.55,.427],[.736,.397],[.79,.381],[.856,.311],[.864,.014]];
  const rings = levels.map(([y,r]) => ring(16,y,r,r,0,-.021));
  for (let i=1; i<rings.length; i++) {
    const a=rings[i-1], b=rings[i];
    for (let j=0; j<16; j++) {
      const k=(j+1)%16, front=(a[j][2]+a[k][2])*.5;
      const band=i===2 || i===5 || i===7;
      const color = band ? brass : i===4 && front>.226 ? '#17192a' : i>7 ? '#afb7c7' : steel;
      g.quad(a[j],a[k],b[k],b[j],color,i===1?.58:1);
    }
    if (i<=8) {
      const cross = (w: number, h: number) => [w,levels[h][0],levels[h][1]-.017];
      g.quad(cross(-.046,i-1),cross(.046,i-1),cross(.046,i),cross(-.046,i),brass);
    }
  }
  for(const k of [-1,1]) for(const x of [.115,.21]) {
    const z = Math.sqrt(.401**2-x*x)-.021;
    g.box(.039,.145,.024,'#242630',k*x,.178,z,[.065,k*x*2.7,0]);
  }
  plume(g,s,true);
}

// The visor and nasal follow the same profile as the rounded helmet.
function sallet(g: Geo, s: Skin) {
  const levels = [[.01,.332,.297],[.079,.346,.324],[.268,.376,.41],[.375,.388,.396],
    [.45,.386,.385],[.557,.366,.36],[.74,.277,.267],[.851,.107,.116],[.869,.002,.003]];
  const rows = levels.map(([y,w,d])=>ring(12,y,w,d,0,-.015));
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1], b=rows[i];
    for(let j=0;j<12;j++){
      const k=(j+1)%12;
      const front=(a[j][2]+a[k][2])*.5;
      const c=i===4 && front>.165 ? '#17192a' : i===1 ? '#797f92' : i<=3?'#98a1b6':'#c3c9d8';
      g.quad(a[j],a[k],b[k],b[j],c);
    }
    if(i>1 && i<7){
      const p=(j:number,k:number)=>[k*.031,levels[j][0],rows[j][0][2]+.01];
      g.quad(p(i-1,-1),p(i-1,1),p(i,1),p(i,-1),C.gold);
    }
  }
  for(const k of [-1,1]){
    g.ball(.048,C.gold,k*.37,.411,0);
    for(const y of [.172,.237])for(const x of [.072,.152]){
      const z=.31+(y-.079)*.439-(x-.093)*.54;
      g.box(.029,.031,.023,'#252537',k*x,y,z,[.39,k*.49,0]);
    }
  }
  plume(g,s,false);
}

/** Costume without the arms. Feet at zero, neck at 2.12. */
/** Four kinds of common people: a bearded man in straw, a woman in a kerchief, a man in a felt cap, a youth. */
export const LOOKS = 4;
export function costume(role: Who, s: Skin, what: 'both' | 'body' | 'head' = 'both', v = 0, siege = OPEN) {
  const g = new Geo(7), Y = what === 'head' ? 0 : 2.12, steel = '#a4abbd', bright = '#c3c9d8';
  if (what === 'head') { /* only what sits on the neck */ } else if (siege && role === 'king') {
    royalCoat(g,s);
  } else if (role === 'king' && s.queen) {
    // A gown with a wide skirt, open in front over a pale underskirt, a laced bodice and puffed shoulders.
    body(g, [[0.06, 0.98, 0.94, 0.1], [0.16, 0.95, 0.91, 0.1], [0.55, 0.76, 0.72, 0.08], [0.95, 0.52, 0.48, 0.05], [1.24, 0.33, 0.29, 0.01], [1.55, 0.42, 0.36, 0], [1.76, 0.41, 0.32, 0], [1.93, 0.27, 0.22, 0], [2.0, 0.14, 0.14, 0], [2.14, 0.13, 0.13, 0]], [s.trim, s.main, s.main, s.main, s.main, s.main, C.skin], 16);
    for (let i = 0; i < 4; i++) { const a = -0.42 + i * 0.21, b = a + 0.21, p = (t: number, r: number, y: number) => [Math.sin(t) * r, y, Math.cos(t) * r * 0.96 + 0.02]; const rows = [[0.07, 1.0], [0.55, 0.8], [0.95, 0.56], [1.22, 0.36]]; for (let q = 1; q < rows.length; q++) g.quad(p(a, rows[q - 1][1], rows[q - 1][0]), p(b, rows[q - 1][1], rows[q - 1][0]), p(b, rows[q][1], rows[q][0]), p(a, rows[q][1], rows[q][0]), '#f3ead8', i % 2 ? 0.95 : 1.04); }
    for (const k of [-1, 1]) g.loft([[k * 0.44, 0.08, 0.94, 0.045], [k * 0.34, 0.56, 0.75, 0.04], [k * 0.23, 0.96, 0.52, 0.035], [k * 0.13, 1.23, 0.34, 0.03]], 5, s.trim);
    for (let i = 0; i < 12; i++) { const a = i * 0.5236 + 0.26; if (Math.cos(a) > 0.88) continue; g.at(Math.sin(a) * 0.86, 0.36, Math.cos(a) * 0.82, a, () => g.box(0.12, 0.12, 0.03, s.trim, 0, 0, 0, [-0.35, 0, 0.785])); }
    g.cyl(0.35, 0.37, 0.09, 14, C.gold, 0, 1.24, 0); g.ball(0.07, '#b8323c', 0, 1.24, 0.34, 1); for (let i = 0; i < 3; i++) for (const k of [-1, 1]) g.box(0.16, 0.025, 0.02, s.trim, 0, 1.36 + i * 0.1, 0.35 + i * 0.03, [-0.15, 0, k * 0.55]);
    for (const k of [-1, 1]) g.lump(0.22, s.main, k * 0.5, 1.82, 0, 0.05, 1, 0.9); g.loft([[-0.36, 1.86, 0.12, 0.05], [-0.18, 1.74, 0.31, 0.05], [0, 1.7, 0.36, 0.05], [0.18, 1.74, 0.31, 0.05], [0.36, 1.86, 0.12, 0.05]], 6, '#f7f1e6'); for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.24; g.ball(0.035, '#f4f1ee', Math.sin(a) * 0.25, 1.95 - Math.cos(a) * 0.06, 0.05 + Math.cos(a) * 0.2, 0); } g.ball(0.055, s.main, 0, 1.86, 0.3, 1);
    // A light train from the shoulders.
    const p = (t: number, r: number, y: number) => [Math.sin(t) * r, y, Math.cos(t) * r * 0.95 - 0.04], rows = [[0.05, 1.22], [0.34, 1.08], [1.0, 0.74], [1.6, 0.54], [1.95, 0.42]]; for (let i = 0; i < 8; i++) { const a = Math.PI + (i - 4) * 0.27, b = a + 0.27, f = i % 2 ? 0.96 : 1.05; for (let k = 1; k < rows.length; k++) { const [y0, r0] = rows[k - 1], [y1, r1] = rows[k]; g.quad(p(b, r0, y0), p(a, r0, y0), p(a, r1, y1), p(b, r1, y1), k === 1 ? '#efe8da' : s.dark, f); g.quad(p(a, r0 * 0.95, y0 + 0.02), p(b, r0 * 0.95, y0 + 0.02), p(b, r1 * 0.95, y1), p(a, r1 * 0.95, y1), s.trim, 0.7 * f); } }
  } else if (role === 'king') {
    body(g, [[0.26, 0.66, 0.62, 0.09], [0.4, 0.63, 0.59, 0.08], [0.8, 0.52, 0.47, 0.06], [1.2, 0.42, 0.36, 0.03], [1.55, 0.5, 0.38, 0.01], [1.8, 0.5, 0.37, 0.01], [2.14, 0.2, 0.19, 0]], [s.trim, s.main], 14);
    // A long cape, open in front, lined with the trim, and an ermine collar.
    const p = (t: number, r: number, y: number) => [Math.sin(t) * r, y, Math.cos(t) * r * 0.95 - 0.04], rows = [[0.1, 1.06], [0.34, 1.0], [1.0, 0.74], [1.6, 0.6], [2.0, 0.44]]; for (let i = 0; i < 12; i++) { const a = Math.PI + (i - 6) * 0.3, b = a + 0.3, f = i % 2 ? 0.96 : 1.05; for (let k = 1; k < rows.length; k++) { const [y0, r0] = rows[k - 1], [y1, r1] = rows[k], fold = (r: number, o: number) => r * (1 + (((i + o) % 2) * 2 - 1) * 0.045 * (1.2 - y0 * 0.4)); g.quad(p(b, fold(r0, 1), y0), p(a, fold(r0, 0), y0), p(a, fold(r1, 0), y1), p(b, fold(r1, 1), y1), k === 1 ? '#efe8da' : s.dark, f); g.quad(p(a, r0 * 0.93, y0 + 0.02), p(b, r0 * 0.93, y0 + 0.02), p(b, r1 * 0.93, y1), p(a, r1 * 0.93, y1), s.trim, 0.7 * f); } }
    skin(g, ring(14, 1.7, 0.7, 0.58, 0.05), ring(14, 1.95, 0.55, 0.47, 0.04), '#efe8da'); skin(g, ring(14, 1.95, 0.55, 0.47, 0.04), ring(14, 2.18, 0.28, 0.27, 0.02), '#f7f1e6'); for (let i = 0; i < 14; i++) { const a = i * 0.449; g.box(0.035, 0.1, 0.05, '#2a2530', Math.sin(a) * (0.6 - (i % 2) * 0.08), 1.84 + (i % 2) * 0.12, Math.cos(a) * (0.51 - (i % 2) * 0.07), [-0.5, 0, 0]); }
    for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.2; g.ball(0.05, C.gold, Math.sin(a) * 0.52, 1.72 - Math.cos(a) * 0.14, 0.36 + Math.cos(a) * 0.12, 0); } g.ball(0.1, '#b8323c', 0, 1.52, 0.46, 1);
    g.cyl(0.46, 0.46, 0.12, 14, '#5a3a2a', 0, 1.18, 0); g.box(0.2, 0.17, 0.06, C.gold, 0, 1.18, 0.41); g.box(0.16, 0.8, 0.04, s.trim, 0, 0.72, 0.53, [-0.24, 0, 0]); for (const y of [0.5, 0.75, 1]) g.box(0.08, 0.08, 0.04, s.main, 0, y, 0.6 - (y - 0.5) * 0.26, [-0.24, 0, 0.785]);
  } else if (armoured(role)) {
    body(g, [[0.7, 0.5, 0.42, 0.05], [0.95, 0.45, 0.38, 0.03], [1.15, 0.41, 0.33, 0], [1.5, 0.52, 0.41, 0], [1.8, 0.51, 0.38, 0], [2.0, 0.34, 0.28, 0], [2.18, 0.2, 0.2, 0]], ['#7f869a', '#8b92a6', steel, bright, steel, '#8b92a6'], 12);
    // The scarf belongs to the breastplate. Turning the helmet should
    // neither twist the tail through the cross nor drag it off the shoulder.
    if(siege && s.extra===4){
      body(g,[[1.909,.444,.374,0],[1.959,.442,.384,0],[2.046,.408,.372,0],[2.088,.395,.36,0]],
        [s.trim,s.main,s.trim]);
      g.loft([[.221,1.996,.321,.071,.037],[.264,1.857,.408,.074,.025],
        [.276,1.712,.45,.071,.02],[.263,1.54,.488,.067,.021]],8,s.main);
      g.loft([[.263,1.54,.488,.068,.022],[.255,1.491,.491,.068,.022]],8,s.trim);
    }
    const coat = role === 'templar' ? LINEN : s.main, emblem = role === 'templar' ? CROSS : s.trim;
    // Surcoat in team colours over the plate, split at the sides.
    for (const k of [1, -1]) { const q = (x: number, y: number, z: number) => [x * k, y, z * k], rows = [[0.38, 0.33, 0.56], [0.8, 0.31, 0.5], [1.14, 0.29, 0.39], [1.5, 0.31, 0.46], [1.86, 0.24, 0.4]]; for (let i = 1; i < rows.length; i++) { const [y0, w0, z0] = rows[i - 1], [y1, w1, z1] = rows[i]; g.quad(q(-w0, y0, z0 - 0.05), q(0, y0, z0 + 0.02), q(0, y1, z1 + 0.02), q(-w1, y1, z1 - 0.05), coat, 1.02); g.quad(q(0, y0, z0 + 0.02), q(w0, y0, z0 - 0.05), q(w1, y1, z1 - 0.05), q(0, y1, z1 + 0.02), coat, 0.93); if (i === 1) { g.quad(q(-w0, y0 - 0.07, z0 - 0.04), q(0, y0 - 0.07, z0 + 0.03), q(0, y0, z0 + 0.03), q(-w0, y0, z0 - 0.04), emblem); g.quad(q(0, y0 - 0.07, z0 + 0.03), q(w0, y0 - 0.07, z0 - 0.04), q(w0, y0, z0 - 0.04), q(0, y0, z0 + 0.03), emblem, 0.93); } } g.box(0.1, 0.42, 0.04, emblem, 0, 1.52, k * 0.48); g.box(0.32, 0.1, 0.04, emblem, 0, 1.58, k * 0.475); }
    g.cyl(0.45, 0.45, 0.11, 12, '#4f362a', 0, 1.12, 0); g.box(0.17, 0.15, 0.06, C.gold, 0, 1.12, 0.45); g.box(0.16, 0.22, 0.14, '#5f4433', -0.38, 1.0, 0.24, [0, -0.7, 0]); g.box(0.09, 0.85, 0.06, '#4a342a', -0.5, 0.78, -0.12, [0.45, 0, 0.12]);
    if (siege) for (const k of [-1,1]) {
      // One fitted shoulder plate with two raised flanges. The lower
      // plate tucks beneath the rolled brass lip.
      g.loft([[k*.565,2.117,0,.082,.104],[k*.581,2.039,0,.206,.217],
        [k*.604,1.887,0,.279,.283],[k*.61,1.78,0,.248,.239],
        [k*.638,1.704,0,.24,.221]],9,bright,undefined,.025);
      g.band(.286,.056,9,s.trim,k*.612,1.835,0,[0,0,k*.18]);
      g.band(.249,.052,9,steel,k*.639,1.711,0,[0,0,k*.2]);
    }
    else for (const k of [-1, 1]) { g.lump(0.27, bright, k * 0.58, 1.9, 0, 0.02, 1, 0.82, 0.05); g.cyl(0.25, 0.29, 0.07, 10, s.trim, k * 0.61, 1.8, 0, [0, 0, k * 0.35]); g.cyl(0.22, 0.25, 0.1, 10, steel, k * 0.635, 1.71, 0, [0, 0, k * 0.35]); }
  } else if (role === 'thief') {
    body(g, [[0.7, 0.5, 0.44, 0.09], [0.95, 0.43, 0.37, 0.06], [1.2, 0.35, 0.3, 0.02], [1.55, 0.45, 0.35, 0], [1.8, 0.46, 0.34, 0], [2.14, 0.19, 0.18, 0]], ['#3c3743', '#443e4b', '#4a4452', '#46404e'], 12);
    // Bandolier with knives, a belt of pouches, and a ragged half cape.
    g.box(0.09, 1.0, 0.04, '#6b4d34', 0, 1.56, 0.385, [-0.06, 0, 0.62]); g.box(0.09, 1.0, 0.04, '#6b4d34', 0, 1.56, -0.37, [0.06, 0, -0.62]); for (let i = 0; i < 3; i++) { const t = (i - 1) * 0.2; g.box(0.05, 0.17, 0.03, '#b9c1d2', t * 1.05 - 0.02, 1.52 + t * 1.3 * -1, 0.42, [0, 0, -0.95]); g.box(0.05, 0.1, 0.04, '#2a2228', t * 1.05 + 0.08, 1.59 - t * 1.3, 0.43, [0, 0, -0.95]); }
    g.cyl(0.39, 0.4, 0.1, 12, '#6b4d34', 0, 1.17, 0); g.box(0.13, 0.13, 0.05, C.gold, 0, 1.17, 0.36); for (const [x, z, a] of [[-0.25, 0.29, -0.6], [0.26, 0.28, 0.6], [0.4, -0.02, 1.57]]) g.at(x, 1.05, z, a, () => { g.box(0.17, 0.18, 0.1, '#7d5d40'); g.box(0.18, 0.07, 0.11, '#6b4d34', 0, 0.07, 0.005); });
    for (let i = 0; i < 8; i++) { const a = 2.15 + i * 0.27, b = a + 0.27, p = (t: number, r: number, y: number) => [Math.sin(t) * r, y, Math.cos(t) * r * 0.9], lo = 0.7 + ((i * 3) % 4) * 0.09, lo2 = 0.7 + ((i * 3 + 3) % 4) * 0.09, k = i % 2 ? 0.9 : 1.04; g.quad(p(b, 0.7, lo2), p(a, 0.7, lo), p(a, 0.56, 1.4), p(b, 0.56, 1.4), s.main, k); g.quad(p(b, 0.56, 1.4), p(a, 0.56, 1.4), p(a, 0.4, 2.02), p(b, 0.4, 2.02), s.main, k * 1.05); }
    skin(g, ring(12, 1.9, 0.46, 0.4, 0.06), ring(12, 2.08, 0.4, 0.36, 0.05), s.main, 0.95); skin(g, ring(12, 2.08, 0.4, 0.36, 0.05), ring(12, 2.26, 0.27, 0.27, 0.02), s.main, 1.05); g.loft([[0.2, 1.98, 0.36, 0.09, 0.05], [0.27, 1.7, 0.42, 0.11, 0.04], [0.3, 1.42, 0.42, 0.12, 0.03]], 6, s.main); g.box(0.24, 0.07, 0.08, s.trim, 0.3, 1.44, 0.42);
  } else if (role === 'witch') {
    const v = ['#43346a', '#4b3b74', '#54427f', '#4b3b74', '#54427f'];
    body(g, [[0.06, 0.9, 0.86, 0.13], [0.2, 0.87, 0.83, 0.13], [0.5, 0.7, 0.66, 0.1], [0.9, 0.53, 0.49, 0.07], [1.28, 0.35, 0.3, 0.02], [1.6, 0.43, 0.34, 0], [1.82, 0.43, 0.33, 0], [2.14, 0.18, 0.17, 0]], [s.trim, ...v], 16);
    // Overskirt parted in front, a sash, bottles at the belt and stars on the hem.
    for (let i = 0; i < 10; i++) { const a = 0.55 + i * 0.518, b = a + 0.518, p = (t: number, r: number, y: number) => [Math.sin(t) * r, y, Math.cos(t) * r * 0.95], lo = 0.44 + (i % 2) * 0.1, lo2 = 0.44 + ((i + 1) % 2) * 0.1; g.quad(p(a, 0.8, lo), p(b, 0.8, lo2), p(b, 0.4, 1.27), p(a, 0.4, 1.27), s.dark, i % 2 ? 0.95 : 1.08); }
    g.cyl(0.385, 0.41, 0.17, 14, s.main, 0, 1.27, 0); g.loft([[0.16, 1.24, 0.36, 0.08, 0.04], [0.2, 0.9, 0.5, 0.09, 0.03], [0.22, 0.62, 0.64, 0.1, 0.02]], 5, s.main); for (const [x, c] of [[-0.3, '#5ac8a0'], [-0.18, '#d06a8a']] as const) { g.ball(0.075, c, x, 1.08, 0.4, 1); g.cyl(0.03, 0.03, 0.08, 5, '#d8cba8', x, 1.17, 0.39); }
    for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.35; g.at(Math.sin(a) * 0.8, 0.36, Math.cos(a) * 0.76, a, () => g.box(0.1, 0.1, 0.03, s.trim, 0, 0, 0, [-0.4, 0, 0.785])); }
    skin(g, ring(14, 1.68, 0.62, 0.52, 0.08), ring(14, 1.92, 0.5, 0.43, 0.05), s.main); skin(g, ring(14, 1.92, 0.5, 0.43, 0.05), ring(14, 2.18, 0.26, 0.25, 0.02), s.main, 1.08); g.ball(0.085, C.cyan, 0, 1.92, 0.46, 1); g.cyl(0.11, 0.11, 0.04, 8, C.gold, 0, 1.92, 0.43, [1.4, 0, 0]);
  } else if (role === 'medic') {
    // A long pale gown, an apron with a green cross, a mantle in team colours and a satchel full of herbs and bandages.
    body(g, [[0.16, 0.8, 0.76, 0.1], [0.45, 0.7, 0.66, 0.08], [0.9, 0.52, 0.47, 0.05], [1.2, 0.38, 0.33, 0.02], [1.55, 0.45, 0.36, 0], [1.8, 0.45, 0.34, 0], [2.14, 0.19, 0.18, 0]], [s.main, '#e2d9c3', '#e9e1cd', '#efe8d6', '#efe8d6', '#efe8d6'], 14);
    g.loft([[0, 1.78, 0.36, 0.2, 0.03], [0, 1.2, 0.36, 0.24, 0.03], [0, 0.85, 0.5, 0.3, 0.03], [0, 0.4, 0.7, 0.34, 0.03]], 7, '#fffaf0'); g.box(0.1, 0.34, 0.04, '#3f9a55', 0, 1.56, 0.4, [-0.04, 0, 0]); g.box(0.34, 0.1, 0.04, '#3f9a55', 0, 1.57, 0.402, [-0.04, 0, 0]);
    g.cyl(0.4, 0.41, 0.09, 12, '#6b4d34', 0, 1.18, 0); g.box(0.08, 1.05, 0.035, '#6b4d34', 0, 1.6, 0.39, [-0.06, 0, 0.62]);
    g.at(0.5, 0.98, 0.1, 1.35, () => { g.box(0.42, 0.34, 0.18, '#8a6645'); g.box(0.44, 0.13, 0.2, '#6b4d34', 0, 0.12, 0.01); g.cyl(0.07, 0.07, 0.2, 8, '#fffaf0', -0.1, 0.24, 0, [0, 0, 1.5]); for (const x of [0.06, 0.15]) g.ball(0.08, '#6fa04c', x, 0.25, 0, 0, 1.3); });
    for (const [x, c] of [[-0.3, '#5ac8a0'], [-0.18, '#d06a8a']] as const) g.ball(0.07, c, x, 1.06, 0.36, 1);
    skin(g, ring(12, 1.72, 0.58, 0.49, 0.06), ring(12, 1.94, 0.48, 0.41, 0.04), s.main); skin(g, ring(12, 1.94, 0.48, 0.41, 0.04), ring(12, 2.2, 0.26, 0.25, 0.02), s.main, 1.07);
  } else if (role === 'bomber') {
    // A stout fellow: a tunic in team colours under a scorched leather apron, a string of bombs across the chest and a basket of them on the back.
    body(g, [[0.6, 0.57, 0.52, 0.07], [0.9, 0.56, 0.53, 0.05], [1.2, 0.55, 0.53, 0.02], [1.5, 0.55, 0.47, 0], [1.8, 0.49, 0.38, 0], [2.14, 0.2, 0.19, 0]], [s.main, s.main, s.main, s.main, s.main], 14);
    g.loft([[0, 1.72, 0.4, 0.2, 0.04], [0, 1.45, 0.49, 0.3, 0.04], [0, 1.15, 0.55, 0.34, 0.04], [0, 0.8, 0.56, 0.35, 0.03], [0, 0.52, 0.57, 0.33, 0.03]], 7, '#6b4a33'); for (const [x, y] of [[0.16, 0.74], [-0.2, 0.62], [-0.08, 0.95]]) g.ball(0.07, '#2f2520', x, y, 0.59, 1, 0.8);
    g.cyl(0.575, 0.575, 0.1, 14, '#3f2c20', 0, 1.12, 0); g.box(0.17, 0.15, 0.05, C.gold, 0, 1.12, 0.6);
    for (let i = 0; i < 4; i++) { const k = i / 3; bomb(g, 0.115, 0.34 - k * 0.64, 1.76 - k * 0.42, 0.47 + Math.sin(k * 3.14) * 0.1); }
    g.at(0, 1.45, -0.58, 0, () => { g.cyl(0.36, 0.27, 0.62, 10, '#a67c46', 0, 0, 0); for (const y of [-0.2, 0.02, 0.24]) g.cyl(0.35 + y * 0.12, 0.35 + y * 0.12, 0.05, 10, '#7d5a30', 0, y, 0); bomb(g, 0.17, -0.15, 0.36, 0.05); bomb(g, 0.17, 0.16, 0.36, 0.06); bomb(g, 0.17, 0, 0.38, -0.16); });
    skin(g, ring(12, 1.92, 0.4, 0.34, 0.05), ring(12, 2.2, 0.25, 0.25, 0.02), s.trim, 0.96);
  } else if (role === 'spear') {
    // A quilted coat, stitched in long seams, under a short tabard in team colours, and a round shield slung over the back.
    body(g, [[0.6, 0.55, 0.49, 0.07], [0.9, 0.49, 0.43, 0.05], [1.17, 0.42, 0.36, 0.01], [1.5, 0.51, 0.41, 0], [1.8, 0.5, 0.38, 0], [2.0, 0.35, 0.3, 0], [2.16, 0.2, 0.2, 0]], ['#b9a884', '#c6b591', '#d2c29e', '#cbba96', '#c6b591'], 14);
    for (let i = 0; i < 14; i++) { const a = i * 0.4488, sn = Math.sin(a), cs = Math.cos(a); g.box(0.024, 0.52, 0.03, '#978661', sn * 0.525, 0.87, cs * 0.465, [cs * -0.16, 0, sn * 0.16]); if (Math.abs(cs) < 0.72) g.box(0.024, 0.56, 0.03, '#a8966f', sn * 0.475, 1.47, cs * 0.39); } skin(g, ring(14, 0.56, 0.57, 0.51, 0.07), ring(14, 0.64, 0.555, 0.495, 0.07), '#8d7c58');
    for (const k of [1, -1]) { const q = (x: number, y: number, z: number) => [x * k, y, z * k], rows = [[0.5, 0.3, 0.56], [0.85, 0.28, 0.505], [1.16, 0.26, 0.42], [1.5, 0.3, 0.47], [1.95, 0.22, 0.36]]; for (let i = 1; i < rows.length; i++) { const [y0, w0, z0] = rows[i - 1], [y1, w1, z1] = rows[i]; g.quad(q(-w0, y0, z0 - 0.05), q(0, y0, z0 + 0.02), q(0, y1, z1 + 0.02), q(-w1, y1, z1 - 0.05), s.main, 1.02); g.quad(q(0, y0, z0 + 0.02), q(w0, y0, z0 - 0.05), q(w1, y1, z1 - 0.05), q(0, y1, z1 + 0.02), s.main, 0.93); if (i === 1) for (let n = 0; n < 4; n++) { const a = -w0 + (n * w0) / 2, b = a + w0 / 2, za = z0 + 0.02 - Math.abs(a / w0) * 0.07, zb = z0 + 0.02 - Math.abs(b / w0) * 0.07; g.tri(q(a, y0, za), q((a + b) / 2, y0 - 0.15, (za + zb) / 2 + 0.01), q(b, y0, zb), s.trim, n % 2 ? 0.94 : 1.04); } } g.box(0.3, 0.075, 0.03, s.trim, 0, 1.45, k * 0.495, [0, 0, 0.7]); g.box(0.3, 0.075, 0.03, s.trim, 0, 1.45, k * 0.5, [0, 0, -0.7]); }
    g.cyl(0.455, 0.46, 0.12, 14, '#5b3d2a', 0, 1.14, 0); g.box(0.17, 0.16, 0.05, C.gold, 0, 1.14, 0.46); g.box(0.09, 0.09, 0.06, '#5b3d2a', 0, 1.14, 0.465); g.at(0.4, 1.0, 0.16, 1.1, () => { g.box(0.2, 0.2, 0.12, '#7d5d40'); g.box(0.21, 0.08, 0.13, '#6b4d34', 0, 0.08, 0.005); }); g.at(-0.46, 0.92, 0.1, 0, () => { g.box(0.07, 0.42, 0.1, '#4a342a', 0, -0.05, 0, [0.2, 0, 0.1]); g.cyl(0.035, 0.035, 0.17, 6, '#8a6343', 0.01, 0.24, 0.05, [0.2, 0, 0.1]); g.ball(0.05, '#c3c9d8', 0.01, 0.34, 0.07); });
    // Straps of the shield, then the shield itself: boards, a rim with rivets and a boss.
    g.box(0.085, 1.05, 0.035, '#5f4330', 0, 1.6, 0.41, [-0.06, 0, 0.62]); for (const k of [-1, 1]) { g.lump(0.23, '#c6b591', k * 0.55, 1.88, 0, 0.03, 1, 0.8, 0.05); g.cyl(0.2, 0.235, 0.09, 9, '#9aa1b3', k * 0.6, 1.88, 0, [0, 0, k * 0.5]); }
    g.at(0, 1.42, -0.5, Math.PI, () => { const R = [Math.PI / 2 + 0.1, 0, 0] as [number, number, number]; g.cyl(0.62, 0.62, 0.07, 18, '#8a9080', 0, 0, 0, R); g.cyl(0.57, 0.6, 0.07, 18, s.main, 0, 0, 0.04, R); for (let i = 0; i < 4; i++) g.box(0.13, 1.1, 0.03, s.trim, 0, 0, 0.085, [0.1, 0, i * 0.785]); g.cyl(0.24, 0.27, 0.05, 14, '#9aa1b3', 0, 0, 0.1, R); g.ball(0.17, '#c3c9d8', 0, 0, 0.12, 2, 1); for (let i = 0; i < 12; i++) { const a = i * 0.5236; g.ball(0.032, '#e6ebf4', Math.sin(a) * 0.585, Math.cos(a) * 0.585, 0.07 - Math.cos(a) * 0.055, 0); } });
    skin(g, ring(12, 1.86, 0.45, 0.4, 0.03), ring(12, 2.05, 0.37, 0.34, 0.02), '#7f869a'); skin(g, ring(12, 2.05, 0.37, 0.34, 0.02), ring(12, 2.24, 0.26, 0.26, 0.01), '#8f96aa');
  } else if (role === 'rider') {
    // A winged hussar: a ribbed breastplate with a gold cross, a coat in team colours, the skin of a big cat over the shoulder. The legs belong to the saddle.
    body(g, [[0.84, 0.6, 0.58, 0.07], [0.98, 0.54, 0.52, 0.05], [1.17, 0.41, 0.36, 0], [1.5, 0.53, 0.43, 0], [1.8, 0.52, 0.4, 0], [2.0, 0.34, 0.29, 0], [2.18, 0.2, 0.2, 0]], [s.trim, s.main, '#aeb6c8', bright, '#aeb6c8', C.gold], 14);
    for (let i = 0; i < 3; i++) g.cyl(0.43 + i * 0.03, 0.42 + i * 0.03, 0.05, 14, i % 2 ? '#d7dce8' : '#8f97ab', 0, 1.25 + i * 0.09, 0); g.box(0.07, 0.3, 0.035, C.gold, 0, 1.68, 0.445, [-0.1, 0, 0]); g.box(0.21, 0.07, 0.035, C.gold, 0, 1.73, 0.445, [-0.1, 0, 0]); for (const k of [-1, 1]) g.loft([[k * 0.42, 1.9, 0.2, 0.03], [k * 0.36, 1.6, 0.4, 0.03], [k * 0.4, 1.28, 0.27, 0.03]], 5, C.gold);
    g.cyl(0.44, 0.47, 0.15, 14, s.trim, 0, 1.13, 0); g.loft([[-0.3, 1.12, 0.34, 0.08, 0.05], [-0.36, 0.9, 0.5, 0.1, 0.04], [-0.38, 0.7, 0.58, 0.12, 0.03]], 6, s.trim); g.box(0.24, 0.06, 0.06, C.gold, -0.38, 0.7, 0.58);
    for (const k of [-1, 1]) for (let i = 0; i < 3; i++) g.loft([[k * (0.5 + i * 0.06), 2.0 - i * 0.12, -0.02, 0.2 - i * 0.015, 0.24], [k * (0.66 + i * 0.035), 1.9 - i * 0.12, -0.02, 0.05, 0.2]], 7, i % 2 ? '#8f97ab' : bright, undefined, 0.03);
    { const spot = (x: number, y: number, z: number) => g.ball(0.045, '#4a2c1c', x, y, z, 0, 0.8); g.loft([[0.42, 2.03, 0.16, 0.2, 0.06], [0.5, 2.06, -0.1, 0.24, 0.07], [0.3, 1.86, -0.42, 0.3, 0.06], [0.02, 1.45, -0.5, 0.36, 0.05], [-0.22, 1.02, -0.6, 0.33, 0.05], [-0.34, 0.72, -0.72, 0.14, 0.04]], 8, '#e0a850', '#e9bd6e'); g.loft([[0.42, 2.0, 0.18, 0.1, 0.06], [0.3, 1.86, 0.4, 0.09, 0.05], [0.12, 1.78, 0.47, 0.07, 0.04]], 6, '#e0a850'); for (const [x, y, z] of [[0.45, 1.98, -0.32], [0.2, 1.9, -0.47], [0.36, 1.68, -0.5], [0.04, 1.62, -0.56], [0.2, 1.42, -0.57], [-0.12, 1.36, -0.58], [0.02, 1.18, -0.63], [-0.26, 1.1, -0.65], [-0.1, 0.94, -0.7]]) spot(x, y, z); }
    // The wings: frames of red wood that bend forward over the head, with eagle feathers all the way down.
    for (const k of [-1, 1]) { const w = (t: number) => [k * (0.27 + t * 0.2 - t * t * 0.06), 1.2 + t * 2.75, -0.6 - Math.sin(t * 2.2) * 0.42 + t * t * 0.62], P = Array.from({ length: 9 }, (_, i) => w(i / 8)); g.loft(P.map((p, i) => [...p, 0.055 - i * 0.003]), 6, '#a23a30'); for (const i of [0, 3, 6]) g.ball(0.075, C.gold, P[i][0], P[i][1], P[i][2], 1); g.ball(0.08, C.gold, ...(P[8] as [number, number, number]), 1);
      for (let i = 0; i < 15; i++) { const t = 0.1 + (i / 14) * 0.9, a = w(t), b = w(t + 0.02), dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dy, dz), ny = dz / l, nz = -dy / l, len = 0.42 + Math.sin(t * 3) * 0.16, droop = -0.16, x = a[0] + k * 0.015 * (i % 2), h = 0.115, tip = [x + k * 0.05, a[1] + ny * len + droop, a[2] + nz * len], mid = [x + k * 0.02, a[1] + ny * len * 0.62 + droop * 0.35, a[2] + nz * len * 0.62], up = [0, (dy / l) * h, (dz / l) * h], c = i % 5 === 2 ? s.main : i % 2 ? '#ffffff' : '#ece6da'; const A = [a[0], a[1] - up[1], a[2] - up[2]], B = [a[0], a[1] + up[1], a[2] + up[2]], D = [mid[0], mid[1] - up[1] * 1.15, mid[2] - up[2] * 1.15], E = [mid[0], mid[1] + up[1] * 1.15, mid[2] + up[2] * 1.15]; g.quad(A, B, E, D, c, 1.02); g.tri(D, E, tip, i % 5 === 2 ? s.dark : '#9a887a', 1); } }
  } else if (role === 'archer') {
    // Leather jerkin over a tunic in team colours, a quiver on the back and a horn at the belt.
    body(g, [[0.62, 0.52, 0.46, 0.08], [0.9, 0.46, 0.4, 0.05], [1.18, 0.38, 0.33, 0.02], [1.55, 0.47, 0.37, 0], [1.8, 0.47, 0.35, 0], [2.14, 0.19, 0.18, 0]], [s.main, s.main, '#7d5c3e', '#8a6645', '#7d5c3e'], 12);
    for (const k of [-1, 1]) g.box(0.07, 0.8, 0.04, '#5f4330', k * 0.12, 1.55, 0.39, [-0.05, 0, k * -0.12]); g.cyl(0.42, 0.42, 0.11, 12, '#4a3222', 0, 1.15, 0); g.box(0.14, 0.14, 0.05, C.gold, 0, 1.15, 0.4); g.box(0.09, 1.05, 0.04, '#5f4330', 0, 1.6, 0.4, [-0.06, 0, -0.62]); g.loft([[0.34, 1.0, 0.24, 0.03], [0.42, 0.9, 0.3, 0.05], [0.44, 0.78, 0.22, 0.07]], 6, '#e6dcc4');
    g.at(-0.14, 1.72, -0.42, 0, () => { g.loft([[0.16, -0.5, 0, 0.1], [0, 0, 0, 0.13], [-0.12, 0.36, 0, 0.14]], 8, '#6b4a30'); for (let i = 0; i < 6; i++) { const x = -0.13 + (i % 3) * 0.08 - 0.06, z = (i > 2 ? 0.06 : -0.05); g.cyl(0.014, 0.014, 0.5, 4, '#c9a878', x - 0.04, 0.56, z, [0, 0, 0.32]); g.box(0.07, 0.16, 0.015, i % 2 ? s.trim : '#f4efe4', x - 0.1, 0.76, z, [0, 0, 0.32]); } });
    skin(g, ring(12, 1.86, 0.44, 0.38, 0.05), ring(12, 2.24, 0.25, 0.25, 0.02), s.main, 0.96);
  } else if (siege) {
    villagerCoat(g, s, v, what === 'both');
  } else {
    const linen = [['#d8cbae', '#dfd3b8', '#e6dbc2'], ['#9a8468', '#a8906f', '#efe3cc'], ['#b9a988', '#c4b594', '#cbbd9c'], ['#d9cdb0', '#e3d7bb', '#f0e6cf']][v];
    if (v === 1) body(g, [[0.2, 0.74, 0.7, 0.1], [0.5, 0.66, 0.62, 0.09], [0.9, 0.52, 0.47, 0.06], [1.18, 0.38, 0.33, 0.02], [1.55, 0.46, 0.38, 0.01], [1.8, 0.44, 0.34, 0.01], [2.14, 0.18, 0.17, 0]], [s.trim, linen[0], linen[1], linen[1], linen[2], linen[2]], 14);
    else body(g, [[0.68, 0.53, 0.47, 0.09], [0.9, 0.47, 0.41, 0.06], [1.18, 0.42, 0.36, 0.02], [1.55, 0.5, 0.39, 0.01], [1.8, 0.49, 0.37, 0.01], [2.14, 0.2, 0.19, 0]], linen, 12);
    // Waistcoat in team colours, open in front, with patches, a belt, a rope and an apron.
    for (let i = 0; i < 12; i++) { const a = 0.36 + i * 0.4633, b = a + 0.4633, p = (t: number, r: number, y: number, d = 0.8) => [Math.sin(t) * r, y, Math.cos(t) * r * d], k = i % 2 ? 0.94 : 1.04; g.quad(p(a, 0.47, 1.16, 0.88), p(b, 0.47, 1.16, 0.88), p(b, 0.55, 1.56), p(a, 0.55, 1.56), s.main, k); g.quad(p(a, 0.55, 1.56), p(b, 0.55, 1.56), p(b, 0.44, 1.94), p(a, 0.44, 1.94), s.main, k * 1.05); }
    for (const k of [-1, 1]) g.loft([[k * 0.17, 1.17, 0.41, 0.03], [k * 0.2, 1.56, 0.445, 0.03], [k * 0.17, 1.94, 0.36, 0.03]], 5, s.trim); for (const y of [1.3, 1.5, 1.7]) g.ball(0.028, '#8a6a42', 0, y, 0.4 + (y === 1.5 ? 0.01 : 0)); g.box(0.16, 0.15, 0.03, s.dark, 0.34, 1.38, 0.32, [0, 0.75, 0.1]);
    g.cyl(0.445, 0.45, 0.1, 12, '#5f4330', 0, 1.14, 0); g.box(0.14, 0.13, 0.05, '#b08a4a', 0, 1.14, 0.41); g.loft([[0, 1.08, 0.42, 0.24, 0.03], [0, 0.8, 0.49, 0.27, 0.03], [0, 0.6, 0.53, 0.25, 0.03]], 6, '#b3966c'); g.box(0.17, 0.15, 0.03, '#8d7350', 0.07, 0.78, 0.53, [-0.12, 0, 0.1]); g.cyl(0.13, 0.13, 0.06, 9, '#c2a676', -0.44, 0.98, 0.1, [0, 0, 1.57]);
    skin(g, ring(10, 1.98, 0.35, 0.31, 0.05), ring(10, 2.17, 0.23, 0.23, 0.02), s.trim, 0.95); g.tri([-0.1, 2.02, 0.34], [0.1, 2.02, 0.34], [0, 1.82, 0.4], s.trim);
  }
  if (what !== 'body') g.at(0, Y, 0, 0, () => {
    const queen = role === 'king' && !!s.queen, hair = face(g, role, s, v, queen ? s.hair ?? '#8a4b26' : s.hair, queen, siege);
    if (siege && role === 'king') {
      royalHair(g, s, hair);
      if (s.extra !== 4) trinket(g,s,role,true);
      return;
    }
    if(!(siege && armoured(role) && s.extra===4)) trinket(g,s,role,siege,v);
    if (siege && role === 'peasant') return;
    if (!armoured(role)) g.loft([[0, 0.16, -0.1, 0.2, 0.17], [0, 0.32, -0.08, 0.32, 0.26], [0, 0.52, -0.06, 0.335, 0.29], [0, 0.68, -0.04, 0.27, 0.27], [0, 0.77, -0.04, 0.1, 0.12]], 10, hair, undefined, 0.1);
    if (queen) {
      // Long hair over the shoulders, a braid around the head and a tall slender crown.
      for (const k of [-1, 1]) g.loft([[k * 0.2, 0.62, 0.12, 0.1, 0.12], [k * 0.31, 0.38, 0.1, 0.08, 0.12], [k * 0.33, 0.05, 0.08, 0.09, 0.11], [k * 0.3, -0.3, 0.16, 0.08, 0.09], [k * 0.27, -0.62, 0.22, 0.03]], 7, hair, undefined, 0.1); g.loft([[0, 0.5, -0.22, 0.29, 0.13], [0, 0.1, -0.3, 0.3, 0.13], [0, -0.4, -0.36, 0.25, 0.1], [0, -0.85, -0.44, 0.14, 0.06], [0, -1.02, -0.46, 0.03]], 8, hair, undefined, 0.1);
      for (let i = 0; i < 12; i++) { const a = i * 0.5236; g.ball(0.075, hair, Math.sin(a) * 0.315, 0.6 + Math.cos(a) * 0.03, Math.cos(a) * 0.315 - 0.02, 0, 0.8); }
      g.cyl(0.285, 0.275, 0.09, 14, C.gold, 0, 0.73, -0.02); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, tall = i === 0 ? 0.36 : i % 2 ? 0.17 : 0.25; g.at(Math.sin(a) * 0.28, 0.77, Math.cos(a) * 0.28 - 0.02, a, () => { g.cone(0.055, tall, 4, '#e8bb58', 0, tall / 2, 0, [0.12, 0.785, 0]); g.ball(i ? 0.03 : 0.05, i % 2 ? '#f4f1ee' : s.main, 0, tall + 0.02, 0.03, 1); }); } g.ball(0.045, '#b8323c', 0, 0.74, 0.27, 1); for (const k of [-1, 1]) g.ball(0.035, C.gold, k * 0.34, 0.24, 0.05);
    } else if (role === 'king') {
      // Combed beard and moustache under a low crown with a velvet cap.
      g.loft([[0, 0.2, 0.17, 0.22, 0.13], [0, 0.06, 0.2, 0.23, 0.15], [0, -0.1, 0.24, 0.15, 0.11], [0, -0.26, 0.26, 0.04, 0.04]], 8, hair, undefined, 0.12); for (const k of [-1, 1]) { g.loft([[0, 0.21, 0.33, 0.035], [k * 0.1, 0.2, 0.33, 0.04], [k * 0.21, 0.15, 0.27, 0.012]], 5, '#92816e'); g.loft([[k * 0.25, 0.42, 0.12, 0.05, 0.08], [k * 0.23, 0.2, 0.16, 0.06, 0.09]], 5, hair); }
      g.cyl(0.36, 0.345, 0.15, 12, C.gold, 0, 0.66, -0.02); g.cyl(0.372, 0.372, 0.035, 12, '#e8bb58', 0, 0.59, -0.02); g.lump(0.31, s.main, 0, 0.76, -0.02, 0.05, 1, 0.75); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, x = Math.sin(a), z = Math.cos(a); g.at(x * 0.355, 0.72, z * 0.355 - 0.02, a, () => { g.cone(0.085, 0.23, 4, '#e0b04c', 0, 0.09, 0, [0, 0.785, 0]); g.ball(0.032, '#f7e2a4', 0, 0.22, 0); g.ball(0.035, i % 2 ? '#b8323c' : '#e9f1f7', 0, -0.06, 0.02); }); } g.box(0.05, 0.14, 0.05, C.gold, 0, 1.04, -0.02); g.box(0.12, 0.045, 0.05, C.gold, 0, 1.06, -0.02);
    } else if (siege && role === 'templar') {
      greatHelm(g,s);
    } else if (role === 'templar') {
      // Flat-topped great helm, brass brow, paired eye slits and breathing holes.
      g.cyl(0.405, 0.38, 0.87, 12, '#7b8293', 0, 0.34, 0);
      g.cyl(0.375, 0.415, 0.08, 12, bright, 0, 0.8, 0);
      for (const y of [-0.065, 0.53, 0.75]) g.cyl(0.415, 0.415, 0.045, 12, C.gold, 0, y, 0);
      g.box(0.085, 0.86, 0.055, C.gold, 0, 0.34, 0.4);
      for (const k of [-1, 1]) {
        g.box(0.26, 0.085, 0.055, '#161520', k * 0.17, 0.41, 0.36, [0, k * 0.42, 0]);
        for (const y of [0.09, 0.19]) for (const x of [0.12, 0.225]) g.ball(0.031, '#242533', k * x, y, 0.401 - x * x * 1.6);
      }
      g.loft([[0, 0.81, 0, 0.09], [0, 1.16, -0.06, 0.15], [0, 1.13, -0.38, 0.12], [0, 0.74, -0.59, 0.025]], 7, s.main);
    } else if (siege && armoured(role)) {
      sallet(g,s);
    } else if (armoured(role)) {
      g.loft([[0, 0.06, -0.02, 0.3, 0.29], [0, 0.3, 0, 0.35, 0.36], [0, 0.55, -0.01, 0.35, 0.36], [0, 0.76, -0.03, 0.25, 0.27], [0, 0.88, -0.04, 0.07, 0.09]], 12, bright, undefined, 0.04); g.loft([[0, 0.02, 0.2, 0.17, 0.13], [0, 0.22, 0.24, 0.22, 0.17], [0, 0.34, 0.25, 0.22, 0.14]], 8, steel);
      g.box(0.5, 0.055, 0.1, '#15131f', 0, 0.41, 0.33); g.box(0.055, 0.5, 0.07, C.gold, 0, 0.5, 0.36, [-0.06, 0, 0]); for (const k of [-1, 1]) { g.ball(0.06, C.gold, k * 0.35, 0.42, 0.02); for (const y of [0.16, 0.23]) g.box(0.03, 0.03, 0.05, '#15131f', k * 0.1, y, 0.4); } g.cyl(0.32, 0.34, 0.06, 12, '#8b92a6', 0, 0.03, -0.02);
      g.loft([[0, 0.84, 0.1, 0.05, 0.07], [0, 1.04, 0.02, 0.08, 0.13], [0, 1.1, -0.2, 0.09, 0.15], [0, 0.94, -0.42, 0.08, 0.13], [0, 0.66, -0.56, 0.05, 0.09], [0, 0.4, -0.6, 0.015, 0.02]], 7, s.main, undefined, 0.12);
    } else if (role === 'witch') {
      for (const k of [-1, 1]) g.loft([[k * 0.24, 0.5, 0.1, 0.08, 0.12], [k * 0.3, 0.2, 0.12, 0.08, 0.1], [k * 0.29, -0.14, 0.2, 0.07, 0.08], [k * 0.25, -0.42, 0.26, 0.02]], 6, hair, undefined, 0.12); g.loft([[0, 0.4, -0.25, 0.25, 0.1], [0, 0, -0.3, 0.26, 0.1], [0, -0.45, -0.4, 0.14, 0.06]], 7, hair, undefined, 0.12);
      // A bent hat with a wavy brim.
      const n = 16, brim = (r: number, y: number): Ring => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283; return [Math.sin(a) * r, y + Math.sin(a * 2 + 0.6) * r * 0.1, Math.cos(a) * r * 0.96 - 0.02]; }); skin(g, brim(0.36, 0.62), brim(0.82, 0.58), s.dark, 0.8); skin(g, brim(0.82, 0.58), brim(0.85, 0.62), s.trim); skin(g, brim(0.85, 0.62), brim(0.36, 0.7), s.dark, 1.1);
      g.loft([[0, 0.64, -0.02, 0.37, 0.36], [0, 0.9, -0.03, 0.27, 0.27], [0.03, 1.2, -0.09, 0.18, 0.18], [0.1, 1.44, -0.22, 0.115, 0.11], [0.2, 1.52, -0.42, 0.06, 0.06], [0.26, 1.44, -0.58, 0.012]], 10, s.main, undefined, 0.07); g.cyl(0.345, 0.375, 0.13, 12, s.trim, 0, 0.74, -0.02); g.box(0.16, 0.16, 0.05, C.gold, 0, 0.74, 0.35, [-0.1, 0, 0]); g.box(0.08, 0.08, 0.06, s.dark, 0, 0.74, 0.355, [-0.1, 0, 0]);
    } else if (role === 'medic') {
      // A white coif with a band in team colours, and a grey beard.
      g.loft([[0, 0.17, 0.19, 0.17, 0.1], [0, 0.04, 0.2, 0.16, 0.1], [0, -0.1, 0.2, 0.06, 0.05]], 7, hair, undefined, 0.12);
      g.loft([[0, -0.02, -0.1, 0.27, 0.22], [0, 0.3, -0.11, 0.36, 0.29], [0, 0.6, -0.05, 0.37, 0.34], [0, 0.8, -0.06, 0.26, 0.27], [0, 0.88, -0.08, 0.06, 0.07]], 11, '#fffaf0', undefined, 0.04); g.cyl(0.385, 0.38, 0.09, 12, s.main, 0, 0.62, -0.03);
    } else if (role === 'bomber') {
      // A cooking pot for a helmet, goggles, a singed moustache and soot all over the face.
      for (const k of [-1, 1]) { g.loft([[0, 0.21, 0.35, 0.05], [k * 0.14, 0.19, 0.34, 0.06], [k * 0.27, 0.27, 0.26, 0.05], [k * 0.36, 0.38, 0.2, 0.012]], 6, hair); g.cyl(0.115, 0.115, 0.07, 10, '#8a6a42', k * 0.135, 0.41, 0.34, [Math.PI / 2, 0, 0]); g.cyl(0.085, 0.085, 0.08, 10, '#9fe0e8', k * 0.135, 0.41, 0.345, [Math.PI / 2, 0, 0]); g.cone(0.08, 0.3, 4, hair, k * 0.36, 0.5, -0.06, [0, 0, k * -1.2]); g.ball(0.05, '#5a4a44', k * 0.2, 0.25, 0.27, 0, 0.7); }
      g.cyl(0.35, 0.35, 0.045, 12, '#4a3426', 0, 0.44, -0.01); g.cyl(0.36, 0.39, 0.34, 14, '#59606f', 0, 0.75, -0.02); g.cyl(0.42, 0.42, 0.05, 14, '#7d8597', 0, 0.59, -0.02); g.loft([[0, 0.91, -0.02, 0.36, 0.36], [0, 0.99, -0.02, 0.24, 0.24], [0, 1.01, -0.02, 0.05, 0.05]], 12, '#4b515f'); for (const k of [-1, 1]) g.box(0.16, 0.05, 0.2, '#7d8597', k * 0.44, 0.8, -0.02); g.box(0.1, 0.05, 0.05, s.main, 0, 0.75, 0.37); g.cyl(0.385, 0.395, 0.09, 14, s.main, 0, 0.7, -0.02);
      g.cyl(0.018, 0.018, 0.22, 4, '#cdb387', 0.03, 1.1, -0.02, [0, 0, -0.3]); g.ball(0.06, '#ffb03a', 0.07, 1.22, -0.02, 1);
    } else if (role === 'spear') {
      // A kettle hat with a wide brim over a mail hood, and a short beard.
      g.loft([[0, 0.14, 0.2, 0.17, 0.08], [0, 0.04, 0.18, 0.14, 0.08], [0, -0.03, 0.15, 0.05, 0.05]], 7, hair, undefined, 0.12); for (const k of [-1, 1]) g.loft([[0, 0.215, 0.335, 0.035], [k * 0.12, 0.18, 0.32, 0.04], [k * 0.19, 0.1, 0.27, 0.012]], 5, hair);
      g.loft([[0, -0.06, -0.06, 0.29, 0.26], [0, 0.2, -0.1, 0.345, 0.28], [0, 0.48, -0.07, 0.345, 0.31], [0, 0.62, -0.05, 0.3, 0.3]], 11, '#7f869a', undefined, 0.12); for (const k of [-1, 1]) { g.loft([[k * 0.25, 0.0, 0.17, 0.05, 0.07], [k * 0.315, 0.3, 0.16, 0.05, 0.09], [k * 0.3, 0.55, 0.14, 0.05, 0.1]], 6, '#8f96aa', undefined, 0.12); g.box(0.035, 0.4, 0.035, '#5b3d2a', k * 0.3, 0.32, 0.26, [0.05, 0, k * -0.12]); }
      const n = 18, brim = (r: number, y: number): Ring => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283; return [Math.sin(a) * r, y - Math.max(0, Math.abs(Math.sin(a)) - 0.3) * r * 0.05, Math.cos(a) * r - 0.02]; }); skin(g, brim(0.35, 0.58), brim(0.63, 0.47), '#7f869a', 0.85); skin(g, brim(0.63, 0.47), brim(0.645, 0.51), '#d7dce8'); skin(g, brim(0.645, 0.51), brim(0.37, 0.64), '#aab1c4', 1.04); for (let i = 0; i < 12; i++) { const a = i * 0.5236; g.ball(0.024, '#e6ebf4', Math.sin(a) * 0.56, 0.555, Math.cos(a) * 0.56 - 0.02, 0); }
      g.cyl(0.375, 0.38, 0.09, 14, s.main, 0, 0.66, -0.02); g.loft([[0, 0.66, -0.02, 0.365, 0.365], [0, 0.82, -0.02, 0.335, 0.335], [0, 0.95, -0.02, 0.21, 0.21], [0, 1.01, -0.02, 0.05, 0.05]], 12, bright, undefined, 0.04); for (const r of [0, 1.5708]) g.loft([[Math.sin(r) * -0.36, 0.72, Math.cos(r) * -0.36 - 0.02, 0.025], [Math.sin(r) * -0.24, 0.96, Math.cos(r) * -0.24 - 0.02, 0.025], [0, 1.03, -0.02, 0.025], [Math.sin(r) * 0.24, 0.96, Math.cos(r) * 0.24 - 0.02, 0.025], [Math.sin(r) * 0.36, 0.72, Math.cos(r) * 0.36 - 0.02, 0.025]], 5, '#8f96aa'); g.ball(0.05, C.gold, 0, 1.05, -0.02, 1);
    } else if (role === 'rider') {
      // A pointed eastern helmet: a bar over the nose, flaps on the cheeks, a tail of plates on the neck. And a proud moustache.
      for (const k of [-1, 1]) g.loft([[0, 0.215, 0.35, 0.045], [k * 0.13, 0.19, 0.345, 0.055], [k * 0.26, 0.17, 0.29, 0.04], [k * 0.37, 0.24, 0.24, 0.012]], 6, hair);
      g.loft([[0, 0.55, -0.02, 0.36, 0.36], [0, 0.7, -0.02, 0.36, 0.36], [0, 0.88, -0.02, 0.26, 0.26], [0, 1.02, -0.02, 0.12, 0.12], [0, 1.16, -0.02, 0.03, 0.03]], 12, bright, undefined, 0.03); for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.52; g.loft([[Math.sin(a) * 0.365, 0.7, Math.cos(a) * 0.365 - 0.02, 0.02], [Math.sin(a) * 0.27, 0.88, Math.cos(a) * 0.27 - 0.02, 0.02], [Math.sin(a) * 0.12, 1.03, Math.cos(a) * 0.12 - 0.02, 0.015]], 4, C.gold); } g.ball(0.06, C.gold, 0, 1.18, -0.02, 1); g.cyl(0.38, 0.385, 0.08, 14, C.gold, 0, 0.58, -0.02);
      g.loft([[0, 0.6, 0.3, 0.27, 0.035], [0, 0.565, 0.45, 0.2, 0.03], [0, 0.545, 0.52, 0.08, 0.02]], 7, '#aeb6c8'); g.box(0.045, 0.36, 0.03, C.gold, 0, 0.44, 0.4); g.ball(0.06, C.gold, 0, 0.64, 0.38, 1); for (const k of [-1, 1]) { g.loft([[k * 0.35, 0.56, 0.06, 0.03, 0.13], [k * 0.34, 0.32, 0.1, 0.03, 0.12], [k * 0.27, 0.06, 0.16, 0.025, 0.05]], 6, '#aeb6c8'); g.ball(0.045, C.gold, k * 0.375, 0.34, 0.1, 1); } for (let i = 0; i < 4; i++) g.loft([[0, 0.54 - i * 0.12, -0.33 - i * 0.045, 0.28 - i * 0.012, 0.05], [0, 0.42 - i * 0.12, -0.38 - i * 0.05, 0.29 - i * 0.012, 0.05]], 8, i % 2 ? '#8f97ab' : '#c3c9d8', undefined, 0.03);
      g.loft([[0.2, 0.74, 0.32, 0.03], [0.27, 0.98, 0.26, 0.07], [0.3, 1.22, 0.08, 0.07], [0.28, 1.3, -0.12, 0.012]], 6, s.main);
    } else if (role === 'archer') {
      g.loft([[0, 0.12, 0.2, 0.15, 0.08], [0, 0.03, 0.17, 0.12, 0.07]], 7, '#5a3d28', undefined, 0.1);
      // A pointed hood that frames the face.
      g.loft([[0, -0.05, -0.08, 0.3, 0.27], [0, 0.3, -0.12, 0.37, 0.3], [0, 0.62, -0.1, 0.35, 0.32], [0, 0.82, -0.16, 0.2, 0.22], [0, 0.88, -0.42, 0.09, 0.1], [0, 0.74, -0.66, 0.02]], 10, s.main, undefined, 0.07); for (const k of [-1, 1]) g.loft([[k * 0.24, 0.08, 0.2, 0.06, 0.09], [k * 0.31, 0.38, 0.17, 0.06, 0.1], [k * 0.2, 0.68, 0.16, 0.07, 0.09]], 6, s.dark); g.loft([[-0.18, 0.7, 0.17, 0.05], [0, 0.75, 0.2, 0.06], [0.18, 0.7, 0.17, 0.05]], 6, s.dark);
    } else if (siege && role === 'thief') {
      // The felt, hatband and brim share rings. The feather is pinned to
      // the side so the eyes stay visible from the usual camera angle.
      const hat = [[.549,.369,.376,-.029],[.596,.381,.392,-.028],
        [.66,.366,.377,-.035],[.753,.328,.333,-.071],
        [.86,.225,.257,-.108],[.932,.091,.119,-.164],[.94,0,0,-.179]]
        .map(([y,w,d,z])=>ring(12,y,w,d,0,z));
      for(let j=1;j<hat.length;j++) skin(g,hat[j-1],hat[j],j===2?s.trim:s.dark);
      const brim=hat[0].map(([x,y,z])=>[x*1.12,y+.04*x,z+Math.max(0,z)*.51]);
      skin(g,brim,hat[0],s.dark,.73);
      skin(g,brim,hat[1],s.dark,1.1);
      g.loft([[.337,.601,.062,.032],[.419,.869,-.05,.082,.038],
        [.417,1.049,-.249,.071,.032],[.378,1.101,-.494,.006]],7,s.trim);
      g.ball(.061,C.gold,.362,.626,.08);
    } else if (role === 'thief') {
      g.loft([[-0.27, 0.4, 0.2, 0.02, 0.05], [-0.14, 0.4, 0.31, 0.02, 0.07], [0, 0.4, 0.345, 0.02, 0.06], [0.14, 0.4, 0.31, 0.02, 0.07], [0.27, 0.4, 0.2, 0.02, 0.05]], 4, '#1b1820'); for (const k of [-1, 1]) g.box(0.07, 0.04, 0.03, '#f1ead8', k * 0.12, 0.4, 0.345, [0, k * 0.3, k * 0.1]); g.box(0.09, 0.05, 0.03, hair, 0, 0.09, 0.27);
      // Hunter's cap with a long feather.
      g.loft([[0, 0.55, -0.02, 0.38, 0.4], [0, 0.7, -0.05, 0.33, 0.35], [0, 0.86, -0.1, 0.2, 0.26], [0, 0.92, -0.16, 0.05, 0.12]], 10, s.dark, undefined, 0.06); g.loft([[0, 0.6, 0.3, 0.32, 0.04], [0, 0.55, 0.52, 0.2, 0.03], [0, 0.5, 0.68, 0.03, 0.02]], 7, s.dark); g.cyl(0.375, 0.39, 0.07, 12, s.trim, 0, 0.62, -0.03); g.loft([[0.33, 0.66, 0, 0.03, 0.02], [0.4, 0.92, -0.14, 0.075, 0.02], [0.4, 1.12, -0.36, 0.08, 0.02], [0.34, 1.16, -0.6, 0.01]], 6, s.trim);
    } else if (v === 1) {
      // A kerchief knotted under the chin, and a braid.
      g.loft([[0, 0.02, -0.1, 0.24, 0.2], [0, 0.3, -0.1, 0.36, 0.3], [0, 0.58, -0.05, 0.365, 0.33], [0, 0.76, -0.06, 0.24, 0.26], [0, 0.82, -0.08, 0.05, 0.06]], 11, s.main, undefined, 0.05); g.loft([[0, 0.62, 0.22, 0.27, 0.07], [0, 0.7, 0.14, 0.26, 0.1]], 8, s.trim); for (const k of [-1, 1]) g.loft([[k * 0.3, 0.45, 0.12, 0.05, 0.08], [k * 0.25, 0.18, 0.18, 0.05, 0.07], [k * 0.05, 0.02, 0.24, 0.04, 0.04]], 6, s.main); g.tri([-0.24, 0.12, -0.28], [0.24, 0.12, -0.28], [0, -0.26, -0.36], s.main); g.loft([[0.16, 0.05, -0.2, 0.07], [0.27, -0.2, 0.08, 0.07], [0.29, -0.46, 0.2, 0.06], [0.29, -0.6, 0.23, 0.02]], 6, hair, undefined, 0.2);
    } else if (v === 2) {
      // Felt cap with a turned-up brim, and a big moustache.
      g.loft([[0, 0.54, -0.03, 0.37, 0.38], [0, 0.66, -0.03, 0.4, 0.41], [0, 0.7, -0.03, 0.34, 0.35], [0, 0.92, -0.08, 0.25, 0.27], [0.06, 1.02, -0.16, 0.08, 0.1]], 10, s.dark, undefined, 0.05); g.cyl(0.395, 0.385, 0.09, 12, s.main, 0, 0.62, -0.03); for (const k of [-1, 1]) g.loft([[0, 0.215, 0.33, 0.04], [k * 0.12, 0.19, 0.32, 0.05], [k * 0.24, 0.1, 0.25, 0.015]], 6, hair); g.loft([[0, 0.1, 0.21, 0.12, 0.07], [0, 0.02, 0.19, 0.08, 0.05]], 6, '#a59c90');
    } else if (v === 3) {
      // Ruffled hair under a headband.
      for (const [x, y, z, q] of [[0, 0.78, 0.02, 0.2], [-0.18, 0.72, 0.1, 0.16], [0.17, 0.73, 0.12, 0.17], [0.02, 0.7, 0.24, 0.13], [-0.24, 0.56, -0.12, 0.16], [0.25, 0.56, -0.1, 0.16], [0, 0.6, -0.26, 0.2]]) g.lump(q, hair, x, y, z, 0.16, 1, 0.9); g.cyl(0.335, 0.335, 0.07, 12, s.main, 0, 0.56, -0.01, [0.08, 0, 0]);
    } else {
      g.loft([[0, 0.16, 0.2, 0.17, 0.09], [0, 0.07, 0.19, 0.16, 0.1], [0, 0, 0.16, 0.07, 0.06]], 7, '#8a5f38', undefined, 0.12); const n = 14, brim = (r: number, y: number): Ring => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283; return [Math.sin(a) * r, y - Math.abs(Math.sin(a)) * r * 0.07 + Math.sin(a * 3) * 0.02, Math.cos(a) * r - 0.02]; });
      skin(g, brim(0.34, 0.6), brim(0.76, 0.58), '#b39050', 0.85); skin(g, brim(0.76, 0.58), brim(0.77, 0.62), '#a07e42'); skin(g, brim(0.77, 0.62), brim(0.36, 0.67), '#d0ae68'); g.loft([[0, 0.6, -0.02, 0.38, 0.38], [0, 0.8, -0.02, 0.34, 0.34], [0, 0.95, -0.02, 0.24, 0.24], [0, 0.99, -0.02, 0.08, 0.08]], 11, '#c9a65f', undefined, 0.07); g.cyl(0.375, 0.385, 0.08, 12, s.main, 0, 0.69, -0.02); g.loft([[0.12, 0.17, 0.3, 0.012], [0.3, 0.13, 0.46, 0.01]], 4, '#d9c06a');
    }
  });
  if (siege && armoured(role)) {
    // Reflected sky across polished steel. Darken under the brow and at
    // the chin, preserving the coloured plume, tabard and brass edging.
    for (let i=0; i<g.pos.length; i+=3) {
      const r=g.col[i], b=g.col[i+2];
      if (b<=r || b>r*1.68 || r<.13) continue;
      const x=g.pos[i], y=g.pos[i+1]-Y;
      const light = .72 + .36*Math.cos(8*x+.7) + .29*Math.min(1,Math.max(0,y+.15));
      g.col[i] *= light*.94;
      g.col[i+1] *= light;
      g.col[i+2] *= light*1.08;
    }
  }
  return g.build();
}
/** Bent arm with a hand, from the shoulder. `k` is 1 for the right one, -1 for the left. */
export type Part = 'both' | 'up' | 'low';
const ELBOW = [0.09, -0.42, 0.01] as const;
function limb(g: Geo, role: Who, s: Skin, k: number, part: Part = 'both', siege = OPEN) {
  const [c, low] = { king: s.queen ? [s.main, C.skin] : [s.main, '#efe8da'], knight: ['#8b92a6', '#aab1c4'], templar: ['#788398', '#b6bfce'], medic: ['#efe8d6', C.skin], thief: ['#4a4452', '#2f2a36'], witch: ['#54427f', '#4b3b74'], peasant: ['#e6dbc2', C.skin], archer: [s.main, '#6b4a30'], bomber: [s.main, '#5a4030'], spear: ['#cbba96', '#b9a884'], rider: [s.main, '#aeb6c8'] }[role], w = role === 'king' ? 0.165 : role === 'thief' ? 0.125 : 0.145;
  if (part !== 'low') {
    if (siege && role === 'king') {
      const sleeve = [[-.134,.119,.018],[-.086,.072,.178],[.006,-.079,.208],
        [.062,-.259,.177],[.073,-.318,.169],[.09,-.434,.133]]
        .map(([x,y,w])=>ring(10,y,w,w,0).map(([u,h,z])=>[u+k*x,h,z]));
      for(let j=1;j<sleeve.length;j++) skin(g,sleeve[j],sleeve[j-1],j===4?s.trim:c);
    } else if (siege && role === 'peasant') workSleeve(g, k);
    else {
      const top = siege && !armoured(role)
        ? [[-k*.11,.141,0,w*.45,w*.48],[-k*.083,.086,0,w*1.04,w*1.02],[-k*.038,-.023,0,w*1.27,w*1.22],[k*.029,-.204,0,w*1.08,w*1.06]]
        : [[k*-.03,.06,0,w*.9,w],[k*.04,-.18,0,w*1.05,w*1.1]];
      g.loft([...top, [k*.09,-.44,.01,w*.85,w*.9]], 8, c);
      if (role === 'peasant') g.cyl(w*1.08,w*1.1,.1,8,'#d3c6a8',k*.085,-.4,.01);
    }
    if (part === 'up') g.lump(w*(siege ? .89 : .86), role === 'peasant' ? low : c, k*.09,-.43,.01,0,siege ? 0 : 1);
  }
  if (part === 'up') return;
  if (role === 'witch') g.loft([[k * 0.085, -0.4, 0, w * 0.9, w * 0.9], [k * 0.11, -0.6, 0.14, w * 1.3, w * 1.3], [k * 0.12, -0.72, 0.27, w * 1.8, w * 1.7]], 9, low); else g.loft([[k * 0.09, -0.4, 0, w * (siege && role === 'king' ? .74 : .88), w * (siege && role === 'king' ? .75 : .92)], [k * 0.12, -0.62, 0.15, w * 0.82, w * 0.84], [k * 0.13, -0.77, 0.3, w * 0.66, w * 0.68]], 8, low);
  if (armoured(role)) { g.ball(0.13, '#c3c9d8', k * 0.1, -0.44, -0.02); g.loft([[k * 0.125, -0.66, 0.2, 0.125, 0.125], [k * 0.13, -0.77, 0.31, 0.15, 0.15]], 8, '#c3c9d8'); } else if (role === 'king') g.loft([[k * 0.125, -0.68, 0.22, 0.155, 0.155], [k * 0.13, -0.77, 0.31, 0.16, 0.16]], 8, s.trim); else if (role === 'thief') for (const t of [0.35, 0.7]) g.cyl(0.115, 0.115, 0.03, 8, '#6b4d34', k * (0.09 + 0.04 * t), -0.42 - 0.34 * t, 0.02 + 0.28 * t, [-0.75, 0, 0]);
  if (role === 'spear') { g.cyl(0.135, 0.15, 0.12, 8, '#6b4d34', k * 0.12, -0.67, 0.21, [-0.75, 0, 0]); g.cyl(0.16, 0.165, 0.05, 8, '#a8966f', k * 0.05, -0.2, 0); } else if (role === 'rider') { g.loft([[k * 0.1, -0.46, 0.03, 0.15, 0.15], [k * 0.125, -0.66, 0.2, 0.13, 0.13], [k * 0.13, -0.75, 0.29, 0.145, 0.145]], 8, '#c3c9d8', undefined, 0.03); g.cyl(0.14, 0.14, 0.04, 8, C.gold, k * 0.128, -0.71, 0.25, [-0.75, 0, 0]); }
  if (siege && (role === 'peasant' || role === 'king')) {
    // Round the fingers around the same grip used by the tools.
    g.loft([[k*.13,-.744,.261,.078],[k*.13,-.8,.349,.105,.108],[k*.13,-.828,.415,.084],[k*.13,-.839,.45,.034]],7,C.skin);
    g.loft([[k*.061,-.745,.314,.048],[k*.048,-.756,.388,.041],[k*.064,-.775,.423,.02]],5,C.skin);
    return;
  }
  const hand = role === 'spear' ? '#6b4d34' : armoured(role) ? '#8b92a6' : role === 'thief' ? '#2f2a36' : C.skin; g.loft([[k * 0.13, -0.74, 0.27, 0.07, 0.07], [k * 0.13, -0.8, 0.35, 0.095, 0.1], [k * 0.13, -0.84, 0.43, 0.06, 0.07]], 7, hand); g.loft([[k * 0.05, -0.76, 0.33, 0.035], [k * 0.04, -0.78, 0.43, 0.025]], 5, hand);
}
/** Stand in a relaxed pose without tools. Build directly from the match
 * parts. The lobby can still be on the valley map while previewing Siege. */
export type PreviewRole = 'king' | 'knight' | 'templar' | 'peasant' | 'thief' | 'witch' | null;
export function mannequin(s: Skin, role: PreviewRole, siege: boolean) {
  const arm = new Geo(72);
  if (role) for (const k of [-1,1]) {
    arm.at(k*.56,1.86,0,0,()=>limb(arm,role,s,k,'both',siege));
  }
  const parts = role ? [costume(role,s,'both',0,siege), arm.build()]
    : [cloak(s),hood(s).translate(0,2.12,0)];
  for (const k of [-1,1]) {
    const x = k*(role === 'king' ? .245 : .226);
    parts.push(leg(role,true,siege).translate(x,HIP,0),
      leg(role,false,siege).rotateY(k*.126).translate(x,KNEE,0));
  }
  return parts;
}

/** A blade that narrows to a point, with a dark fuller. */
function blade(g: Geo, len: number, w: number, x: number, y: number, z: number) { const q = (u: number, h: number, d: number) => [x + u, y + h, z + d], tip = q(0, len, 0); for (const d of [1, -1]) for (const u of [1, -1]) { const a = q(u * w, 0, 0), b = q(u * w * 0.78, len * 0.82, 0), c = q(0, 0, d * w * 0.32), e = q(0, len * 0.82, d * w * 0.26), k = d * u > 0 ? 1.08 : 0.86; if (d * u > 0) { g.quad(c, a, b, e, '#c6cddc', k); g.tri(e, b, tip, '#dfe5ee', k); } else { g.quad(a, c, e, b, '#c6cddc', k); g.tri(b, e, tip, '#dfe5ee', k); } } }
/** Where the hand holds the tool, seen from the shoulder. */
const GRIP = [0.13, -0.8, 0.36] as const;
/** Right arm with its tool, or just one of them. The shoulder is the origin; a tool alone starts at the grip. */
export function arm(role: Who, s: Skin, what: 'both' | 'limb' | 'tool' | 'up' | 'low' = 'both') {
  const g = new Geo(8); if (what === 'up') { limb(g, role, s, 1, 'up'); return g.build(); } if (what === 'low') { g.at(-ELBOW[0], -ELBOW[1], -ELBOW[2], 0, () => limb(g, role, s, 1, 'low')); return g.build(); } if (what !== 'tool') limb(g, role, s, 1); if (what === 'limb') return g.build(); const [gx, gy, gz] = what === 'tool' ? [0, 0, 0] : GRIP;
  g.at(gx, gy, gz, 0, () => {
    if (role === 'king') { g.loft([[0, -0.85, 0, 0.03], [0, -0.75, 0, 0.055], [0, 0.95, 0, 0.045]], 7, C.gold); for (const y of [-0.3, 0.3, 0.85]) g.cyl(0.075, 0.075, 0.07, 8, '#e8bb58', 0, y, 0); g.ball(0.15, s.main, 0, 1.14, 0, 1); for (let i = 0; i < 4; i++) g.at(0, 1.14, 0, i * 1.571, () => g.loft([[0, -0.2, 0, 0.03], [0, -0.05, 0.19, 0.03], [0, 0.1, 0.17, 0.028], [0, 0.22, 0, 0.03]], 5, C.gold)); g.box(0.06, 0.2, 0.06, '#f0cb70', 0, 1.42, 0); g.box(0.16, 0.055, 0.06, '#f0cb70', 0, 1.44, 0); }
    else if (armoured(role)) { blade(g, role === 'templar' ? 1.92 : 1.72, 0.085, 0, 0.12, 0); g.loft([[-0.27, 0.13, 0, 0.03, 0.05], [0, 0.08, 0, 0.045, 0.06], [0.27, 0.13, 0, 0.03, 0.05]], 6, C.gold); g.cyl(0.04, 0.045, 0.3, 7, '#4a342a', 0, -0.09, 0); g.ball(0.075, C.gold, 0, -0.27, 0, 1); }
    else if (role === 'thief') { blade(g, 0.72, 0.055, 0, 0.09, 0.02); g.box(0.2, 0.045, 0.07, C.gold, 0, 0.08, 0.02); g.cyl(0.035, 0.035, 0.2, 6, '#2a2228', 0, -0.03, 0.01); g.ball(0.045, C.gold, 0, -0.14, 0.01); }
    else if (role === 'witch') { const b = '#5a4334'; g.loft([[0.02, -0.86, 0, 0.03], [-0.02, -0.3, 0.02, 0.05], [0.03, 0.4, -0.01, 0.045], [-0.02, 1.0, 0.02, 0.05], [0, 1.42, 0, 0.065]], 7, b, undefined, 0.14); for (let i = 0; i < 4; i++) g.at(0, 1.42, 0, i * 1.571 + 0.4, () => g.loft([[0, -0.03, 0, 0.045], [0, 0.14, 0.17, 0.035], [0, 0.36, 0.17, 0.026], [0, 0.52, 0.05, 0.008]], 5, b, undefined, 0.14)); g.ball(0.145, C.cyan, 0, 1.68, 0, 1, 1.25); g.ball(0.05, '#d06a8a', 0.1, 1.2, 0.04); }
    else if (role === 'spear') {
      // A long shaft of ash with an iron foot and a broad leaf for a head.
      g.loft([[0, -1.2, 0, 0.04], [0, 0, 0, 0.047], [0, 2.5, 0, 0.038]], 7, '#a37a4e', undefined, 0.1); g.cone(0.055, 0.24, 6, '#7d8498', 0, -1.24, 0, [Math.PI, 0, 0]); g.loft([[0, -0.2, 0, 0.056], [0, 0.75, 0, 0.054]], 7, '#6b4d34', undefined, 0.16); g.cyl(0.05, 0.06, 0.34, 7, '#8f96aa', 0, 2.5, 0); g.cyl(0.065, 0.065, 0.05, 7, C.gold, 0, 2.36, 0);
      const lf = [[2.62, 0.035], [2.8, 0.13], [2.95, 0.115], [3.3, 0]]; for (let i = 1; i < lf.length; i++) { const [y0, w0] = lf[i - 1], [y1, w1] = lf[i]; for (const d of [1, -1]) for (const u of [1, -1]) { const a = [u * w0, y0, 0], b = [u * w1, y1, 0], c = [0, y0, d * 0.04], e = [0, y1, i === 3 ? 0 : d * 0.035]; if (d * u > 0) g.quad(c, a, b, e, '#dfe5ee', 1.06); else g.quad(a, c, e, b, '#c6cddc', 0.88); } }
    }
    else if (role === 'rider') {
      // A curved sabre.
      const p = (t: number) => [0, 0.1 + t * 1.55, 0.02 - t * t * 0.42], w = (t: number) => 0.075 * (1 - t * 0.35) * (t > 0.88 ? Math.max(0, (1 - t) / 0.12) : 1); for (let i = 0; i < 8; i++) { const a = p(i / 8), b = p((i + 1) / 8), u = w(i / 8), v = w((i + 1) / 8); for (const d of [1, -1]) { const E0 = [0, a[1], a[2] + u], E1 = [0, b[1], b[2] + v], B0 = [d * 0.024, a[1], a[2] - u], B1 = [d * 0.024, b[1], b[2] - v]; if (d > 0) g.quad(E0, B0, B1, E1, '#dfe5ee', 1.05); else g.quad(B0, E0, E1, B1, '#c6cddc', 0.92); } }
      g.loft([[0, 0.12, -0.14, 0.03], [0, 0.09, 0, 0.045], [0, 0.12, 0.17, 0.03]], 6, C.gold); g.loft([[0, 0.1, 0.16, 0.022], [0, -0.06, 0.2, 0.022], [0, -0.2, 0.07, 0.022]], 5, C.gold); g.cyl(0.04, 0.045, 0.28, 7, '#3a2a26', 0, -0.07, 0); g.ball(0.06, C.gold, 0, -0.23, 0.02, 1);
    }
    else if (role === 'medic') {
      // A walking staff with a bundle of herbs tied to it.
      g.loft([[0, -0.86, 0, 0.035], [0, 0.4, 0.02, 0.045], [0, 1.45, 0, 0.05]], 7, '#8a6343', undefined, 0.12); g.cyl(0.075, 0.075, 0.12, 8, '#fffaf0', 0, 1.18, 0); for (let i = 0; i < 6; i++) { const a = i * 1.047; g.loft([[Math.sin(a) * 0.04, 1.2, Math.cos(a) * 0.04, 0.03], [Math.sin(a) * 0.17, 1.48, Math.cos(a) * 0.17, 0.065], [Math.sin(a) * 0.2, 1.7, Math.cos(a) * 0.2, 0.012]], 5, i % 2 ? '#5f9a45' : '#7fb85a'); } g.ball(0.07, '#ffd23f', 0, 1.62, 0, 1);
    }
    else if (role === 'bomber') bomb(g, 0.18, 0, 0.13, 0.05, true);
    else if (role === 'archer') { g.cyl(0.016, 0.016, 1.1, 5, '#d2b184', 0, 0, 0.35, [Math.PI / 2, 0, 0]); g.cone(0.04, 0.14, 4, '#c3c9d8', 0, 0, 0.96, [Math.PI / 2, 0, 0]); for (const a of [0, 1.57]) g.box(0.13, 0.015, 0.2, s.trim, 0, 0, -0.14, [0, 0, a]); }
    else { g.loft([[0, -0.86, 0, 0.035], [0, 0.4, 0.02, 0.045], [0, 1.3, 0, 0.04]], 7, '#7a593f', undefined, 0.12); g.cyl(0.055, 0.05, 0.14, 7, '#6d7384', 0, 1.3, 0); g.loft([[-0.2, 1.42, 0, 0.028], [0, 1.36, 0, 0.035], [0.2, 1.42, 0, 0.028]], 5, '#8a90a0'); for (const k of [-1, 0, 1]) g.loft([[k * 0.2, 1.4, 0, 0.028], [k * 0.21, 1.62, 0.05, 0.024], [k * 0.2, 1.9, 0.02, 0.005]], 5, '#a9b0c0'); }
  });
  return g.build();
}
/** The lance of a rider: a painted shaft, thick at the ball that guards the hand. The grip is the origin. */
export function lanceGeo(s: Skin) {
  const g = new Geo(8); g.loft([[0, -0.95, 0, 0.055], [0, -0.1, 0, 0.05]], 8, '#a23a30'); g.lump(0.13, C.gold, 0, 0.2, 0, 0, 2, 0.8, 0.02); const n = 10; for (let i = 0; i < n; i++) { const y0 = 0.28 + (i * 2.95) / n, y1 = 0.28 + ((i + 1) * 2.95) / n, r = (y: number) => 0.085 - (y / 3.3) * 0.045; g.loft([[0, y0, 0, r(y0)], [0, y1, 0, r(y1)]], 8, i % 2 ? '#f4efe4' : s.main, undefined, 0.03); }
  g.cyl(0.035, 0.06, 0.2, 7, '#8f96aa', 0, 3.32, 0); g.cyl(0.06, 0.06, 0.05, 7, C.gold, 0, 3.22, 0); g.loft([[0, 3.4, 0, 0.03], [0, 3.52, 0, 0.075, 0.03], [0, 3.85, 0, 0.004]], 6, '#dfe5ee'); return g.build();
}
/** A pennon flows towards -z from the shaft; `tail` is its second half, so that it can wave. */
export function pennonGeo(s: Skin, long: boolean, tail: boolean) {
  const g = new Geo(8), L = long ? 0.62 : 0.4, H = long ? 0.23 : 0.17, both = (a: number[], b: number[], c: number[], d: number[], col: string, k: number) => g.quad(a, b, c, d, col, k), n = 3, x = (t: number) => Math.sin((t + (tail ? 1 : 0)) * 3.1) * 0.05 * (tail ? 1.4 : t);
  if (!tail) { for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; both([x(a), -H, -a * L], [x(b), -H * 0.95, -b * L], [x(b), 0, -b * L], [x(a), 0, -a * L], s.trim, i % 2 ? 0.94 : 1.05); both([x(a), 0, -a * L], [x(b), 0, -b * L], [x(b), H * 0.95, -b * L], [x(a), H, -a * L], s.main, i % 2 ? 0.94 : 1.05); } return g.build(); }
  // Two tongues.
  for (const k of [-1, 1]) { const c = k > 0 ? s.main : s.trim; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, y = (t: number) => k * H * 0.95 * (1 - t * 0.15), q = (t: number) => k * t * H * 0.72; both([x(a), q(a), -a * L], [x(b), q(b), -b * L], [x(b), y(b), -b * L], [x(a), y(a), -a * L], c, i % 2 ? 0.92 : 1.04); } }
  return g.build();
}
/** How far behind the bow the hand is when the string is drawn. */
const PULL = 0.93;
/** What the left hand holds, seen from the grip and standing upright: a shield, a second dagger or a bow. */
const LEFT: ReadonlySet<Who> = new Set<Who>(['knight', 'templar', 'thief', 'archer']);
export function item(role: Who, s: Skin, drawn = false, g = new Geo(9)) {
  if (role === 'thief') { blade(g, 0.6, 0.05, 0, -0.68, 0.02); g.box(0.18, 0.045, 0.07, C.gold, 0, -0.09, 0.02); g.cyl(0.033, 0.033, 0.2, 6, '#2a2228', 0, 0.02, 0.01); }
  // A long bow with its string.
  if (role === 'archer') g.at(0, 0, 0.06, 0, () => {
    g.loft([[0, -1.02, -0.3, 0.02], [0, -0.78, -0.12, 0.034], [0, -0.35, 0.05, 0.045], [0, 0, 0.09, 0.05], [0, 0.35, 0.05, 0.045], [0, 0.78, -0.12, 0.034], [0, 1.02, -0.3, 0.02]], 6, '#7a4f2e'); g.cyl(0.055, 0.055, 0.24, 7, '#4a3222', 0, 0, 0.09);
    if (!drawn) g.box(0.014, 2.04, 0.014, '#efe6d2', 0, 0, -0.3); else for (const k of [-1, 1]) g.box(0.014, Math.hypot(1.02, PULL - 0.24), 0.014, '#efe6d2', 0, k * 0.51, -0.3 - (PULL - 0.24) / 2, [k * Math.atan2(PULL - 0.24, 1.02), 0, 0]);
  });
  // A heater shield: bent boards, a rim, and the chevron of the house.
  if (armoured(role)) g.at(-0.11, 0.18, 0.06, 0, () => {
    const rows = [[0.5, 0.4], [0.2, 0.42], [-0.15, 0.36], [-0.42, 0.22], [-0.62, 0.02]], z = (x: number) => 0.1 - x * x * 0.62; const sheet = (grow: number, dz: number, col: string) => { for (let i = 1; i < rows.length; i++) for (const k of [-1, 1]) { const [y0, w0] = rows[i], [y1, w1] = rows[i - 1], G = (y: number) => y + (y > 0.4 ? grow : y < -0.5 ? -grow * 1.4 : 0), a = [k * (w0 + grow), G(y0), z(w0 + grow) + dz], b = [k * (w1 + grow), G(y1), z(w1 + grow) + dz], c = [0, G(y1), z(0) + dz], d = [0, G(y0), z(0) + dz]; if (k > 0) g.quad(d, a, b, c, col, 1.03); else g.quad(a, d, c, b, col, 0.94); } };
    sheet(0.055, 0, role === 'templar' ? s.main : s.trim);
    sheet(0, 0.035, role === 'templar' ? LINEN : s.main);
    sheet(0.03, -0.045, '#5f4433');
    if (role === 'templar') {
      g.box(0.14, 0.83, 0.03, CROSS, 0, 0.01, 0.15);
      for (const k of [-1, 1]) g.box(0.3, 0.14, 0.035, CROSS, k * 0.15, 0.14, 0.125, [0, k * 0.2, 0]);
    } else {
      for (const k of [-1, 1]) g.box(0.4, 0.1, 0.03, s.trim, k * 0.15, 0.02, 0.125, [0, k * 0.3, k * -0.62]);
      g.ball(0.07, C.gold, 0, 0.24, 0.15, 1);
    }
    for (const [x, y] of [[-0.33, 0.42], [0.33, 0.42], [0, -0.5]]) g.ball(0.028, '#f0cb70', x, y, z(x) + 0.06);
  });
  return g;
}
/** Left arm, with what it holds or without. */
export function off(role: Who, s: Skin, part: Part = 'both') {
  const g = new Geo(9); if (part === 'up') { limb(g, role, s, -1, 'up'); return g.build(); }
  g.at(part === 'low' ? ELBOW[0] : 0, part === 'low' ? -ELBOW[1] : 0, part === 'low' ? -ELBOW[2] : 0, 0, () => limb(g, role, s, -1, part));
  if (part === 'both') g.at(-GRIP[0], GRIP[1], GRIP[2], armoured(role) ? -0.42 : 0, () => item(role, s, false, g));
  return g.build();
}

/** What working people hold. The grip is the origin and the shaft runs along y, as with the pitchfork. */
export type Tool = 'paddle' | 'mug' | 'fork' | 'axe' | 'saw' | 'scythe' | 'pick' | 'hammer' | 'broom' | 'rod' | 'peel' | 'shovel' | 'sledge' | 'tongs' | 'sword' | 'arrow' | 'none';
const tools: Record<Tool, (g: Geo) => void> = {
  paddle: g => {
    g.cyl(.044,.045,1.22,7,'#ad733e',0,-.26,0);
    g.box(.22,.37,.075,'#e6b365',0,-.76,0);
    g.ball(.067,'#efc173',0,.35,0);
  },
  mug: g => {
    g.cyl(.146,.13,.31,8,'#ce7f29',0,.02,.15);
    g.lump(.16,'#ffe8b5',0,.19,.15,.1,0,.45);
    for(const y of [-.08,.12]) g.cyl(.15,.15,.033,8,'#613a2c',0,y,.15);
  },
  none: () => {}, fork: () => {},
  axe: (g) => { g.loft([[0, -0.5, 0, 0.045], [0, 0.1, 0.015, 0.04], [0, 0.92, 0, 0.045]], 7, '#8a6343'); g.box(0.09, 0.24, 0.2, '#6d7384', 0, 0.86, 0.02); g.loft([[0, 0.86, 0.1, 0.035, 0.1], [0, 0.86, 0.24, 0.03, 0.15], [0, 0.87, 0.36, 0.008, 0.24]], 6, '#c3c9d8'); g.box(0.07, 0.16, 0.1, '#8a90a2', 0, 0.86, -0.1); },
  saw: (g) => { g.box(0.045, 0.16, 0.22, '#8a6343', 0, 0, 0); g.box(0.02, 0.2, 1.25, '#c3c9d8', 0, -0.03, 0.72); for (let i = 0; i < 9; i++) g.box(0.022, 0.07, 0.07, '#9aa0b0', 0, -0.14, 0.18 + i * 0.13, [0.785, 0, 0]); },
  scythe: (g) => { g.loft([[0, -0.95, 0.05, 0.04], [0, 0, 0, 0.042], [0, 1.25, 0.12, 0.04]], 7, '#8a6343'); g.box(0.07, 0.07, 0.26, '#6a4c3e', 0, 0.35, 0.12); const p = [[0, 1.25, 0.1], [-0.42, 1.31, 0.16], [-0.82, 1.24, 0.2], [-1.12, 1.06, 0.22]]; for (let i = 0; i < 3; i++) { const w = [0.17, 0.15, 0.1][i], w2 = [0.15, 0.1, 0.01][i], a = p[i], b = p[i + 1]; for (const q of [1, -1]) { const A = [a[0], a[1], a[2]], B = [b[0], b[1], b[2]], D = [a[0], a[1] - w, a[2]], E = [b[0], b[1] - w2, b[2]]; if (q > 0) g.quad(D, E, B, A, '#d2d8e4', 1.05); else g.quad(A, B, E, D, '#aeb5c5', 1); } } },
  pick: (g) => { g.loft([[0, -0.5, 0, 0.045], [0, 0.95, 0, 0.045]], 7, '#8a6343'); g.box(0.12, 0.15, 0.16, '#5f6678', 0, 0.93, 0); g.loft([[0, 0.94, 0.05, 0.05], [0, 0.92, 0.34, 0.045], [0, 0.78, 0.62, 0.008]], 6, '#a9b0c0'); g.loft([[0, 0.94, -0.05, 0.05], [0, 0.92, -0.34, 0.045], [0, 0.78, -0.6, 0.008]], 6, '#a9b0c0'); },
  hammer: (g) => { g.cyl(0.035, 0.04, 0.7, 7, '#8a6343', 0, 0.2, 0); g.box(0.15, 0.15, 0.34, '#7d8498', 0, 0.56, 0.02, undefined, 0.04); },
  rod: (g) => { g.loft([[0, -0.4, 0, 0.045], [0, 0.6, 0, 0.034], [0, 2, 0.05, 0.022], [0, 3.1, 0.2, 0.01]], 6, '#a8814e'); g.cyl(0.06, 0.06, 0.1, 7, '#5a4030', 0, 0.12, 0.05, [0, 0, Math.PI / 2]); },
  // The flat shovel of a baker with two loaves on it, and a wooden scoop for flour.
  peel: (g) => {
    g.cyl(0.04, 0.045, 1.32, 6, '#a07a50', 0, 0.23, 0);
    g.box(0.51, 0.66, 0.05, '#c9a274', 0, 1.13, 0);
    for (const y of [0.98, 1.26]) g.ball(0.14, '#d99448', 0, y, -0.13, 1, 0.76);
  },
  shovel: (g) => { g.cyl(0.035, 0.035, 1.5, 6, '#a07a50', 0, 0.2, 0); g.box(0.4, 0.5, 0.05, '#b98f5c', 0, 1.1, 0); for (const k of [-1, 1]) g.box(0.05, 0.5, 0.14, '#a87c4a', k * 0.2, 1.1, 0.05); g.ball(0.17, '#f6f1e6', 0, 1.12, 0.1, 1, 0.8); },
  // For the smith: a heavy hammer, and tongs with a glowing blade.
  sledge: (g) => { g.cyl(0.04, 0.045, 0.95, 7, '#8a6343', 0, 0.28, 0); g.cyl(0.055, 0.055, 0.2, 7, '#5b3d2f', 0, 0, 0); g.box(0.22, 0.22, 0.46, '#7d8498', 0, 0.76, 0.03, undefined, 0.04); g.box(0.23, 0.23, 0.07, '#b4bacb', 0, 0.76, 0.24); },
  tongs: (g) => { for (const k of [-1, 1]) g.box(0.045, 0.85, 0.05, '#4a4f60', k * 0.05, 0.25, 0, [0, 0, k * 0.09]); g.ball(0.06, '#747b90', 0, 0.5, 0, 1); g.loft([[0, 0.62, 0, 0.08, 0.035], [0, 1.25, 0, 0.08, 0.035], [0, 1.45, 0, 0.012]], 5, '#ffb03c', undefined, 0.02); },
  // For the recruits: a sword of wood, and an arrow that lies along the hand.
  sword: (g) => { g.cyl(0.045, 0.045, 0.34, 7, '#6a4c3e', 0, 0, 0); g.ball(0.07, '#8a6343', 0, -0.2, 0, 1); g.box(0.42, 0.08, 0.1, '#8a6343', 0, 0.2, 0); g.loft([[0, 0.24, 0, 0.075, 0.035], [0, 1.1, 0, 0.065, 0.03], [0, 1.3, 0, 0.01]], 6, '#cfa873'); },
  arrow: (g) => { g.cyl(0.016, 0.016, 1.1, 5, '#d2b184', 0, 0, 0.35, [Math.PI / 2, 0, 0]); g.ball(0.045, '#8a6343', 0, 0, 0.92, 1); for (const a of [0, 1.57]) g.box(0.13, 0.015, 0.2, '#efe6d2', 0, 0, -0.14, [0, 0, a]); },
  broom: (g) => { g.cyl(0.035, 0.035, 2, 6, '#a07a50', 0, 0.35, 0); for (let i = 0; i < 9; i++) { const a = i * 0.7; g.loft([[Math.sin(a) * 0.05, 1.2, Math.cos(a) * 0.05, 0.03], [Math.sin(a) * 0.2, 1.8, Math.cos(a) * 0.12, 0.035]], 4, i % 2 ? '#c9a24a' : '#b08c40'); } g.cyl(0.09, 0.07, 0.12, 7, '#8a5a34', 0, 1.24, 0); },
};
/** Sawn boards, and a basket with whatever has been picked. */
const boards = () => { const g = new Geo(9); for (let i = 0; i < 5; i++) g.box(0.3, 0.09, 2.3, ['#d8b283', '#c99f6c', '#e0bd90'][i % 3], (i % 2) * 0.2 - 0.1, Math.floor(i / 2) * 0.1 - 0.05 + (i === 4 ? 0.02 : 0), (i % 3) * 0.06, [0, (i % 2) * 0.03, 0]); return g.build(); };
const harvest = (tone:string) => {
  const g = new Geo(32);
  g.cyl(.48,.36,.38,10,'#b9763a');
  for(const h of [-.11,.04,.2])g.cyl(.465+h*.25,.465+h*.25,.045,10,'#edb75c',0,h,0);
  for(let i=0;i<9;i++)g.lump(.137,tone,i?.33*Math.cos(i*.785):0,i?.23:.33,i?.33*Math.sin(i*.785):0,.12,0);
  return g.build();
};
const bucket = () => {
  const g = new Geo(51);
  g.cyl(.46,.35,.72,12,'#9b6134',0,0,0,undefined,.14);
  for (const y of [-.23,.25]) g.cyl(.425+y*.15,.42+y*.15,.075,12,'#463c31',0,y,0);
  g.cyl(.416,.416,.02,12,'#50bee4',0,.365,0);
  g.add(new THREE.TorusGeometry(.44,.032,5,16,Math.PI),'#514940',0,.23,0);
  return g.build();
};
const smallKeg = () => {
  const g=new Geo(61);
  g.loft([[0,-.42,0,.31],[0,0,0,.39],[0,.42,0,.31]],10,'#ac6638');
  for(const y of [-.27,.27])g.cyl(.36,.36,.075,10,'#464056',0,y,0);
  return g.build();
};
const loaves = () => { const g = new Geo(9); g.cyl(0.5, 0.38, 0.34, 10, '#b98f4c', 0, 0, 0, undefined, 0.04); g.cyl(0.53, 0.53, 0.08, 10, '#d0a860', 0, 0.17, 0); for (let i = 0; i < 7; i++) { const a = i * 1.05, d = i < 6 ? 0.28 : 0; g.lump(0.2, ['#d0893c', '#c47a30', '#dd9c4e'][i % 3], Math.cos(a) * d, i < 6 ? 0.26 : 0.42, Math.sin(a) * d, 0.05, 1, 0.75); } return g.build(); };
const basket = () => { const g = new Geo(9); g.cyl(0.46, 0.34, 0.42, 10, '#b98f4c', 0, 0, 0, undefined, 0.04); g.cyl(0.49, 0.49, 0.08, 10, '#d0a860', 0, 0.21, 0); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.1 + (i / 9) * 0.26; g.ball(0.13, ['#d0402f', '#e08a35', '#8fb45a'][i % 3], Math.cos(a) * d, 0.26 + (i < 4 ? 0.08 : 0), Math.sin(a) * d, 1); } return g.build(); };

const cache = new Map<string, THREE.BufferGeometry>(), rims = TEAM.map((c) => new THREE.Color(c));
const geo = (k: string, f: () => THREE.BufferGeometry) => { let g = cache.get(k); if (!g) cache.set(k, (g = f())); return g; };
// Only the cached costume, not blades, tools or anonymous hoods. Keep real
// creases at plate edges while rounding cheeks, sleeves and folds in cloth.
const tailored = (key: string, make: () => THREE.BufferGeometry) =>
  OPEN ? geo('dress/' + key, () => toCreasedNormals(make(), Math.PI * .34)) : geo(key, make);

const mats: THREE.Material[] = rims.map((_, s) => duskify(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { rim: rims[s], alive: true })); mats[WILD] = duskify(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { alive: true });
/** Drawn only where scenery is in the way, so that nobody is lost behind a tree. */
const ghosts = [0, 1, 2, 3, WILD].reduce<THREE.MeshBasicMaterial[]>((all, s) => { all[s] = ( new THREE.MeshBasicMaterial({ color: TEAM[s] ?? '#e8c890', blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendAlpha: 0.32, depthFunc: THREE.GreaterDepth, depthWrite: false, toneMapped: false })); return all; }, []);
crowd.setup(mats, ghosts);
/** Whether people shine through what hides them. Pictures do without. The shapes stay, because they cast the shadows as well. */
export function shine(on: boolean) { for (const m of Object.values(ghosts)) m.colorWrite = on; }
/** Call after the skins change. */
export function tintFigures() { for (let s = 0; s < 4; s++) { rims[s].set(TEAM[s]).multiplyScalar(0.8); ghosts[s].color.set(TEAM[s]).multiplyScalar(0.8); } crowd.clear(); }

/**
 * A pose is a row of numbers: right arm x, y, z, wrist; left arm x, y, z; and the body: twist, lean, roll, lunge, crouch.
 * A blow runs from wherever the body is to the wind-up, snaps to the strike, holds it for a moment and comes back.
 */
type Pose = readonly number[];
const REST: Pose = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], UPRIGHT: Pose = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.7, 1.22, 0.4, 1.57, 0, 1];
interface Move { up: Pose; hit: Pose; spin?: boolean }
const CHOP: Move = { up: [-2.7, 0, 0.25, 1.7, -0.8, 0.3, 0, -0.35, -0.2, 0.05, -0.2, 0], hit: [-0.7, 0, -0.15, 2.6, -0.2, 0, -0.3, 0.35, 0.36, -0.05, 0.6, 0.12] };
const SLASH: Move = { up: [-0.25, 0.7, 1.3, 2.3, -0.9, 0.3, 0, -0.75, -0.05, 0.08, -0.15, 0.06], hit: [-0.2, -2.1, 1.25, 2.6, 0.3, 0, -0.4, 0.8, 0.2, -0.1, 0.55, 0.1] };
const BACK: Move = { up: [-0.3, -2.2, 1.2, 2.2, -0.5, 0.2, -0.2, 0.75, 0, -0.06, -0.1, 0.06], hit: [-0.2, 0.35, 1.45, 2.7, -0.7, 0.4, -0.2, -0.6, 0.16, 0.1, 0.5, 0.08] };
const THRUST: Move = { up: [0.55, 0, 0.12, 1.05, -1, 0.2, 0, -0.65, 0.02, 0, -0.3, 0.1], hit: [-1.4, 0, -0.1, 2.95, 0.3, 0, -0.3, 0.55, 0.26, 0, 0.85, 0.16] };
const TWIN: Move = { up: [0.5, 0, 0.35, 1.1, 0.5, 0, -0.35, 0, -0.08, 0, -0.35, 0.22], hit: [-1.5, 0, -0.18, 3, -1.35, 0, 0.18, 0.25, 0.32, 0, 1, 0.2] };
const CAST: Move = { up: [-2.55, 0, 0.1, 2.5, -2.3, 0, -0.45, 0, -0.18, 0, -0.1, -0.06], hit: [-1.15, 0, 0, 2.15, -1.45, 0, -0.1, 0.12, 0.3, 0, 0.2, 0.1] };
const DRAW: Move = { up: [-1.62, 0.55, 0.2, 2.1, -1.5, 0.12, 0.1, 1, -0.04, 0, -0.12, 0.06], hit: [-1.2, 1.1, 0.75, 2.2, -1.56, 0.1, 0.06, 1, -0.1, 0, -0.05, 0.05] };
const TOSS: Move = { up: [-2.9, 0, 0.3, 0.4, -1.3, 0.25, 0, -0.45, -0.22, 0.04, -0.3, 0.05], hit: [-0.9, 0, -0.2, 1.6, 0.35, 0, -0.35, 0.45, 0.34, -0.03, 0.45, 0.1] };
const SWEEP: Move = { up: [-0.1, 0.5, 1.35, 2.5, -0.7, 0, -0.5, -1.1, 0.06, 0, -0.1, 0.24], hit: [-0.1, -0.3, 1.5, 2.9, -0.4, 0, -1.2, 0, 0.12, 0, 0.25, 0.16], spin: true };
/*
 * Long weapons are led by the hands, not by the joints: after the usual fourteen numbers come the place of the right hand
 * (x, y, z), how steep the shaft is (0 is level, half a turn of pi upright), how firmly the left hand holds it, and how much of this counts.
 */
const pole = (body: Pose, ...hold: number[]): Pose => [...Array.from({ length: 14 }, (_, i) => body[i] ?? 0), ...hold];
const JAB: Move = { up: pole([0, 0, 0, 0, 0, 0, 0, 0.95, -0.05, 0, -0.32, 0.1], 0.42, 1.42, -0.42, 0.08, 1, 1), hit: pole([0, 0, 0, 0, 0, 0, 0, 0.36, 0.22, 0, 0.9, 0.16], 0.02, 1.5, 0.52, -0.02, 1, 1) };
const HIGH: Move = { up: pole([0, 0, 0, 0, 0, 0, 0, 0.9, -0.12, 0.04, -0.28, 0.02], 0.5, 1.96, -0.34, -0.1, 1, 1), hit: pole([0, 0, 0, 0, 0, 0, 0, 0.3, 0.3, -0.03, 0.82, 0.1], 0.08, 1.86, 0.56, -0.24, 1, 1) };
const LOW: Move = { up: pole([0, 0, 0, 0, 0, 0, 0, 0.95, 0.14, 0, -0.25, 0.3], 0.46, 1.12, -0.38, 0.32, 1, 1), hit: pole([0, 0, 0, 0, 0, 0, 0, 0.4, 0.2, 0, 0.92, 0.3], 0.05, 1.26, 0.54, 0.2, 1, 1) };
const COUCHED = [0.5, 1.36, 0.1, 0.02, 0, 1], CHARGE: Move = { up: pole([0, 0, 0, 0, 0, 0, 0, -0.12, 0.12], 0.52, 1.4, -0.12, 0.05, 0, 1), hit: pole([0, 0, 0, 0, 0, 0, 0, 0.34, 0.44, 0, 0.4], 0.42, 1.5, 0.58, -0.08, 0, 1) };
/** The spear stands on the ground beside him, lies on the shoulder, or is levelled on the run; the lance stands in the stirrup. */
const STAND = [0.7, 1.22, 0.4, 1.57, 0, 1], MARCH = [0.58, 1.56, 0.46, 2.56, 0, 1], LEVEL = [0.3, 1.32, 0.02, 0.1, 1, 1], CARRY = [0.76, 1.34, 0.26, 1.46, 0, 1], POLE_AT = 14;
/** Down from the saddle, on the right side of the horse. */
const HEW: Move = { up: [-2.75, 0, 0.45, 1.5, 0, 0, 0, -0.35, -0.16, -0.06, -0.1], hit: [-0.75, 0, 0.25, 2.35, 0, 0, 0, 0.3, 0.4, -0.2, 0.2] }, CUT: Move = { up: [-0.3, 0.8, 1.45, 2.1, 0, 0, 0, -0.85, -0.04, -0.04], hit: [-0.35, -1.7, 1.3, 2.6, 0, 0, 0, 0.65, 0.3, -0.12, 0.15] };
const MOVES: Record<Who, Move[]> = { spear: [JAB, HIGH, JAB, LOW], rider: [HEW, CUT],  king: [CHOP, SLASH, BACK], knight: [CHOP, SLASH, BACK, THRUST], templar: [THRUST, BACK, CHOP], medic: [THRUST], thief: [THRUST, SLASH, BACK], witch: [CAST], peasant: [THRUST, CHOP, THRUST, SLASH], archer: [DRAW], bomber: [TOSS] };
/** How each one waits for an opening between two blows. */
const READY: Record<Who, Pose> = {
  medic: [-0.5, 0, 0.15, 0.4, -0.9, 0, -0.3, -0.15, 0, 0, 0, 0.02],
  templar: [-0.98, 0, 0.34, 1.35, -1.02, 0.38, 0.05, -0.3, 0.06, 0, 0, 0.12],
  king: [-0.75, 0, 0.2, 1.05, -0.35, 0, -0.3, -0.25, 0.04, 0, 0, 0.07], knight: [-0.85, 0, 0.25, 1.3, -0.85, 0.35, 0.05, -0.3, 0.06, 0, 0, 0.1], thief: [-0.9, 0, 0.3, 2.1, -0.9, 0, -0.35, -0.2, 0.14, 0, 0, 0.18],
  witch: [-0.5, 0, 0.15, 0.4, -0.9, 0, -0.5, -0.15, 0, 0, 0, 0.02], peasant: [-0.7, 0, 0.2, 1.9, -0.95, 0, 0.35, -0.35, 0.08, 0, 0, 0.1], archer: [-0.7, 0.2, 0.1, 1.4, -1.1, 0.1, 0.05, 0.5, 0, 0, 0, 0.05], bomber: [-1.1, 0, 0.25, 0.5, -0.6, 0.2, -0.2, -0.2, 0.05, 0, 0, 0.07],
  spear: pole([0, 0, 0, 0, 0, 0, 0, 0.72, 0.08, 0, 0, 0.13], 0.24, 1.36, 0.04, 0.16, 1, 1), rider: [-1.5, 0, 0.45, 1.25, 0, 0, 0, -0.2, 0.08, -0.04],
};
/** With a pickaxe at a wall: over the head and into the stones, at the height of the chest. Between two blows it rests in both hands. */
const PRISE: Move = { up: [-2.75, 0, -0.1, 1.2, -2.55, 0, 0.25, -0.12, -0.2, 0.03, -0.14, 0.02, -0.4, -0.25], hit: [-1.45, 0, -0.2, 1.95, -1.4, 0, 0.35, 0.1, 0.3, 0, 0.3, 0.12, 0.1, 0] }, PRISING: Pose = [-1.05, 0, -0.2, 1.7, -1, 0, 0.35, 0.05, 0.1, 0, 0, 0.1, -0.25, -0.2];
/** Who takes a pickaxe to a wall: people on foot who fight hand to hand. */
const PRISERS = new Set<Role>(['king', 'knight', 'templar', 'thief', 'spear', 'peasant']);
const SNAP = 0.09, HOLD = 0.07, BACK_TO = 0.34;

const itemGeo = (s: Skin, drawn: boolean) => item('archer', s, drawn).build(), armGeo = (role: Who, s: Skin) => arm(role, s, 'tool');

/** Everyday work. Each is a loop of poses; the tool meets its target at `beat`. */
export type Task = 'serve' | 'stir' | 'chop' | 'saw' | 'scythe' | 'pickup' | 'reach' | 'fletch' | 'mine' | 'build' | 'sweep' | 'warm' | 'sit' | 'talk' | 'cheer' | 'clap' | 'point' | 'shrug' | 'tut' | 'nap' | 'yawn' | 'fish' | 'reel' | 'shake' | 'pour' | 'scoop' | 'knead' | 'bake' | 'lay' | 'blow' | 'forge' | 'quench' | 'bow' | 'stroke' | 'drill' | 'slash' | 'shoot';
interface Loop { sec: number; beat: number | null; tool: Tool | null; keys: [at: number, pose: Pose, snap?: boolean][] }
const LOOPS: Record<Task, Loop> = {
  chop: { sec: 1.25, beat: 0.5, tool: 'axe', keys: [[0.06, [-1.25, 0.1, -0.3, 2.5, -1.2, 0, 0.35, 0.45, 0.2, -0.04, 0.2, 0.13, 0.35, 0.3]], [0.4, [-1.55, 0.25, 0.85, 1.05, -1.55, -0.6, 0.35, -0.95, -0.08, 0.07, -0.14, 0.05, -0.55, -0.35]], [0.5, [-1.25, 0.1, -0.35, 2.55, -1.2, 0, 0.35, 0.55, 0.24, -0.05, 0.24, 0.15, 0.4, 0.3], true], [0.62, [-1.2, 0.1, -0.3, 2.45, -1.15, 0, 0.35, 0.5, 0.22, -0.05, 0.22, 0.14, 0.35, 0.3]]] },
  saw: { sec: 0.85, beat: 0.3, tool: 'saw', keys: [[0, [0.35, 0, 0.05, 0.1, -1.05, 0, 0.1, -0.3, 0.42, 0, 0.04, 0.14, -0.95, 0.25]], [0.42, [-1, 0, 0, 0.2, -1.05, 0, 0.1, 0.12, 0.5, 0, 0.12, 0.17, 0.4, 0.25]]] },
  scythe: { sec: 1.7, beat: 0.42, tool: 'scythe', keys: [[0.02, [-0.65, 0, 0.2, 2.52, -0.95, 0, 0.1, 0.95, 0.26, -0.05, -0.05, 0.14, 0.2, 0]], [0.24, [-0.6, 0, 0.35, 2.56, -0.9, 0, 0, 1.05, 0.28, -0.07, -0.08, 0.17, 0.15, 0]], [0.55, [-0.7, 0, -0.1, 2.52, -0.8, 0, -0.3, -0.85, 0.3, 0.06, 0.14, 0.18, 0.3, 0.2], true], [0.66, [-0.7, 0, -0.1, 2.45, -0.8, 0, -0.3, -0.8, 0.24, 0.05, 0.12, 0.13, 0.25, 0.15]]] },
  pickup: { sec: 2.1, beat: 0.4, tool: 'none', keys: [[0, [-0.7, 0, 0, 0, -0.95, 0, 0.25, 0, 0.12, 0, 0, 0.04, -0.3, -0.35]], [0.3, [-1, 0, -0.1, 0, -0.7, 0, 0.25, 0.2, 0.92, 0, 0.12, 0.4, 0.45, -0.2]], [0.42, [-0.9, 0, -0.15, 0, -0.7, 0, 0.25, 0.16, 0.84, 0, 0.1, 0.42, 0.2, -0.2]], [0.72, [-0.95, 0, -0.75, 0, -0.95, 0, 0.3, -0.35, 0.12, 0, 0, 0.05, -0.55, -0.35]]] },
  // Sort the shafts in the tall sheaf. Keep the harvest basket out of the bowyer's hands.
  fletch: { sec: 1.65, beat: 0.41, tool: 'none', keys: [
    [0, [-0.75, 0, 0, 0, -0.91, 0, 0.24, 0, 0.03, 0, 0, 0, -0.82, -0.58]],
    [0.41, [-1.64, 0, 0.12, 0, -1.32, 0, 0.14, 0.12, 0.18, 0, 0, 0, -0.29, -0.26]],
    [0.69, [-1.27, 0, 0.28, 0, -1.1, 0, 0.19, -0.11, 0.08, 0, 0, 0, -0.91, -0.77]]
  ] },
  reach: { sec: 2.2, beat: 0.36, tool: 'none', keys: [[0, [-0.7, 0, 0, 0, -0.95, 0, 0.25, 0, 0.05, 0, 0, 0.02, -0.3, -0.35]], [0.28, [-2.75, 0, -0.05, 0, -0.95, 0, 0.25, 0.15, -0.16, 0, 0.06, -0.02, 0.45, -0.35]], [0.4, [-2.65, 0, -0.1, 0, -0.95, 0, 0.25, 0.1, -0.12, 0, 0.05, 0, 0.1, -0.35]], [0.72, [-0.95, 0, -0.75, 0, -0.95, 0, 0.3, -0.3, 0.14, 0, 0, 0.04, -0.55, -0.35]]] },
  mine: { sec: 1.45, beat: 0.52, tool: 'pick', keys: [[0.06, [-0.95, 0, -0.2, 2.3, -0.9, 0, 0.35, 0.08, 0.46, 0, 0.18, 0.2, 0.3, 0.3]], [0.42, [-2.75, 0, -0.1, 1.2, -2.55, 0, 0.25, -0.12, -0.2, 0.03, -0.14, 0.02, -0.4, -0.25]], [0.52, [-1, 0, -0.2, 2.35, -0.95, 0, 0.35, 0.1, 0.52, 0, 0.2, 0.24, 0.4, 0.3], true], [0.68, [-0.95, 0, -0.2, 2.25, -0.9, 0, 0.35, 0.08, 0.46, 0, 0.18, 0.21, 0.3, 0.3]]] },
  build: { sec: 0.8, beat: 0.5, tool: 'hammer', keys: [[0, [-1.15, 0, 0, 1.7, -1.1, 0, 0.1, 0.1, 0.12, 0, 0.06, 0.05, 0, 0.15]], [0.36, [-1.85, 0, 0.12, 0.9, -1.1, 0, 0.1, -0.15, 0, 0, 0, 0.03, -0.95, 0.15]], [0.5, [-1.25, 0, 0, 1.85, -1.1, 0, 0.1, 0.12, 0.15, 0, 0.09, 0.06, 0.2, 0.15], true]] },
  // Tips a sack into the hopper: up with it, over, shake it twice.
  pour: { sec: 3.2, beat: 0.5, tool: 'none', keys: [[0, [-1.5, 0, -0.15, 0, -1.5, 0, 0.15, 0, -0.08, 0, 0, 0.05, -0.7, -0.7]], [0.26, [-2.35, 0, -0.12, 0, -2.35, 0, 0.12, 0, -0.14, 0, -0.05, 0, -0.45, -0.45]], [0.46, [-1.95, 0, -0.12, 0, -1.95, 0, 0.12, 0, 0.16, 0, 0.12, 0.02, -0.2, -0.2]], [0.6, [-2.05, 0, -0.1, 0, -2.05, 0, 0.1, 0.05, 0.1, 0, 0.1, 0, -0.3, -0.3]], [0.72, [-1.9, 0, -0.12, 0, -1.9, 0, 0.12, -0.04, 0.2, 0, 0.13, 0.03, -0.15, -0.15]], [0.88, [-1.9, 0, -0.12, 0, -1.9, 0, 0.12, 0, 0.1, 0, 0.05, 0.02, -0.4, -0.4]]] },
  // Flour from the bin into the sack beside him.
  scoop: { sec: 1.8, beat: 0.34, tool: 'shovel', keys: [[0, [-0.75, 0, 0, 2.1, -1, 0, 0.1, 0.15, 0.2, 0, 0, 0.06, -0.2, -0.2]], [0.32, [-0.95, 0, -0.1, 2.25, -1.05, 0, 0.25, 0.3, 0.55, 0, 0.26, 0.26, 0.1, 0.1]], [0.52, [-1.15, 0, 0, 1.75, -1.3, 0, 0.2, 0.05, 0.18, 0, 0.05, 0.06, -0.3, -0.3]], [0.74, [-1, 0.3, 0.45, 2.3, -1.1, 0.3, 0.25, -0.85, 0.26, 0, 0.1, 0.08, -0.1, -0.2]]] },
  // First one hand and then the other sinks into the dough, with the whole back behind it.
  // One hand turns the tap, the other draws the mug towards the counter.
  serve: { sec: 2.8, beat: .58, tool: 'mug', keys: [
    [0,[-.65,0,-.12,0,-.8,0,.24,-.26,.14,0,0,.02,-.58,-.58]],
    [.24,[-1.28,0,-.18,0,-.76,0,.18,-.34,.26,0,.08,.08,-.42,-.8]],
    [.56,[-.86,0,-.15,0,-1.23,0,.22,.24,.31,0,-.06,.08,-.72,-.16]],
    [.78,[-.64,0,-.2,0,-.97,0,.35,.3,.2,0,-.1,.03,-.57,-.56]],
    [1,[-.65,0,-.12,0,-.8,0,.24,-.26,.14,0,0,.02,-.58,-.58]] ] },
  stir: { sec: 1.94, beat: .5, tool: 'paddle', keys: [
    [0,[-.98,0,-.21,0,-.84,0,.28,-.35,.17,0,.12,.02,-.65,-.42]],
    [.25,[-1.26,0,-.21,0,-1.05,0,.22,0,.33,0,.12,.04,-.3,-.24]],
    [.5,[-1.05,0,-.34,0,-.85,0,.24,.35,.19,0,-.12,.02,-.62,-.51]],
    [.75,[-.76,0,-.28,0,-.63,0,.21,0,.1,0,0,.01,-1.03,-.87]],
    [1,[-.98,0,-.21,0,-.84,0,.28,-.35,.17,0,.12,.02,-.65,-.42]] ] },
  knead: { sec: 1.5, beat: 0.25, tool: 'none', keys: [[0, [-0.75, 0, -0.18, 0, -0.95, 0, 0.18, -0.12, 0.2, 0, 0, 0.04, -0.75, -0.25]], [0.25, [-0.98, 0, -0.24, 0, -0.72, 0, 0.2, 0.2, 0.44, 0, 0.12, 0.1, 0.05, -0.85]], [0.5, [-0.95, 0, -0.18, 0, -0.75, 0, 0.18, 0.12, 0.2, 0, 0, 0.04, -0.25, -0.75]], [0.75, [-0.72, 0, -0.2, 0, -0.98, 0, 0.24, -0.2, 0.44, 0, 0.12, 0.1, -0.85, 0.05]]] },
  // The long shovel goes deep into the oven, waits, and comes back.
  bake: { sec: 3.8, beat: 0.42, tool: 'peel', keys: [[0, [0.35, 0, 0.12, 1.35, -0.85, 0.2, 0.05, -0.45, 0.06, 0, -0.25, 0.06, -0.15, -0.35]], [0.34, [-1.05, 0, -0.1, 2.35, -1.15, 0, 0.05, 0.4, 0.24, 0, 0.55, 0.14, 0.05, 0]], [0.58, [-1, 0, -0.1, 2.4, -1.1, 0, 0.05, 0.36, 0.22, 0, 0.5, 0.13, 0, 0]], [0.86, [0.4, 0, 0.12, 1.4, -0.85, 0.2, 0.05, -0.5, 0.02, 0, -0.3, 0.05, -0.2, -0.35]]] },
  // Loaf after loaf from the basket at the hip onto the counter.
  lay: { sec: 1.35, beat: 0.5, tool: 'none', keys: [[0, [-0.95, 0, -0.75, 0, -0.95, 0, 0.3, -0.4, 0.1, 0, 0, 0.03, -0.6, -0.35]], [0.45, [-1.2, 0, 0.1, 0, -0.95, 0, 0.3, 0.3, 0.4, 0, 0.15, 0.08, -0.05, -0.35]], [0.62, [-1.1, 0, 0.12, 0, -0.95, 0, 0.3, 0.22, 0.34, 0, 0.12, 0.07, -0.15, -0.35]]] },
  // Both hands on the lever of the bellows: the weight goes down, and the leather lifts the arms again.
  blow: { sec: 1.15, beat: 0.4, tool: 'none', keys: [[0, [-1.3, 0, -0.08, 0, -1.3, 0, 0.08, 0, 0.02, 0, 0, 0.02, -0.4, -0.4]], [0.42, [-0.75, 0, -0.08, 0, -0.75, 0, 0.08, 0.05, 0.36, 0, 0.1, 0.2, -0.3, -0.3]], [0.55, [-0.78, 0, -0.08, 0, -0.78, 0, 0.08, 0.05, 0.33, 0, 0.1, 0.18, -0.32, -0.32]]] },
  // The left hand keeps the tongs, the right one swings from behind the ear. A small tap follows every blow.
  forge: { sec: 1.2, beat: 0.5, tool: 'sledge', keys: [[0, [-1, 0, -0.05, 1.75, -0.85, 0, 0.18, 0.05, 0.2, 0, 0.06, 0.08, -0.35, -0.4]], [0.38, [-2.65, 0, 0.18, 0.75, -0.85, 0, 0.16, -0.3, -0.1, 0.05, -0.1, 0, -1, -0.45]], [0.5, [-0.95, 0, -0.1, 1.95, -0.85, 0, 0.18, 0.18, 0.32, -0.02, 0.12, 0.13, -0.1, -0.35], true], [0.6, [-1.25, 0, -0.08, 1.6, -0.85, 0, 0.18, 0.1, 0.24, 0, 0.08, 0.09, -0.4, -0.4]], [0.72, [-1, 0, -0.08, 1.85, -0.85, 0, 0.18, 0.12, 0.26, 0, 0.09, 0.1, -0.25, -0.38]]] },
  // The blade goes into the water, hisses, and is lifted out to look along its edge.
  quench: { sec: 2.8, beat: 0.3, tool: 'tongs', keys: [[0, [-1.5, 0, 0, 1.7, -0.5, 0, 0.1, 0, 0.02, 0, 0, 0.02, -0.4, -0.5]], [0.3, [-1.05, 0, -0.05, 2.65, -0.6, 0, 0.1, 0.1, 0.32, 0, 0.12, 0.1, -0.1, -0.5]], [0.55, [-1.1, 0, -0.05, 2.6, -0.6, 0, 0.1, 0.1, 0.28, 0, 0.1, 0.09, -0.12, -0.5]], [0.78, [-1.75, 0, -0.1, 0.6, -0.6, 0, 0.1, 0.05, -0.04, 0, 0, 0.02, -0.75, -0.5]]] },
  bow: { sec: 2.6, beat: null, tool: 'none', keys: [[0, [0, 0, 0.05, 0, 0, 0, -0.05, 0, 0, 0, 0, 0, 0, 0]], [0.3, [-0.35, 0.3, -0.5, 0, 0.35, 0, -0.35, 0, 0.85, 0, -0.1, 0.1, -1.1, 0]], [0.65, [-0.35, 0.3, -0.5, 0, 0.35, 0, -0.35, 0, 0.8, 0, -0.1, 0.1, -1.1, 0]]] },
  stroke: { sec: 1.2, beat: null, tool: 'none', keys: [[0, [-1.05, 0, 0.1, 0, -0.5, 0, 0.2, 0.2, 0.62, 0, 0.1, 0.5, -0.1, -1.2]], [0.5, [-0.8, 0, -0.15, 0, -0.5, 0, 0.2, 0.05, 0.66, 0, 0.1, 0.5, -0.35, -1.2]]] },
  // Recruits: down from above, across from the side, and a calm shot with the bow.
  // Allow the eased arm to settle onto the pad before the recoil beat, also at 60+ Hz.
  drill: { sec: 1.7, beat: 0.5, tool: 'sword', keys: [[0, [-0.85, 0, 0.25, 1.3, -0.85, 0.35, 0.05, -0.3, 0.06, 0, 0, 0.1]], [0.36, [-2.7, 0, 0.25, 1.7, -0.8, 0.3, 0, -0.35, -0.2, 0.05, -0.2, 0]], [0.46, [-0.68, -0.13, -0.3, 2.27, -0.2, 0, -0.3, -0.07, 0.07, -0.05, -0.1, 0.12], true], [0.62, [-0.62, -0.13, -0.3, 2.29, -0.25, 0, -0.3, -0.07, 0.07, -0.05, -0.1, 0.12]]] },
  slash: { sec: 1.5, beat: 0.5, tool: 'sword', keys: [[0, [-0.85, 0, 0.25, 1.3, -0.85, 0.35, 0.05, -0.3, 0.06, 0, 0, 0.1]], [0.34, [-0.25, 0.7, 1.3, 2.3, -0.9, 0.3, 0, -0.75, -0.05, 0.08, -0.15, 0.06]], [0.46, [-0.17, -1.5, 1.1, 2.51, 0.3, 0, -0.4, 0.15, 0.11, -0.08, -0.04, 0.1], true], [0.64, [-0.17, -1.6, 1.09, 2.49, 0.25, 0, -0.4, 0.11, 0.11, -0.08, -0.04, 0.1]]] },
  shoot: { sec: 3.6, beat: 0.62, tool: 'arrow', keys: [[0, [-0.7, 0.2, 0.1, 1.4, -1.1, 0.1, 0.05, 0.5, 0, 0, 0, 0.05]], [0.34, [-1.62, 0.55, 0.2, 2.1, -1.5, 0.12, 0.1, 1, -0.04, 0, -0.12, 0.06]], [0.6, [-1.62, 0.6, 0.24, 2.1, -1.5, 0.12, 0.1, 1, -0.05, 0, -0.13, 0.06]], [0.63, [-1.2, 1.1, 0.75, 2.2, -1.56, 0.1, 0.06, 1, -0.1, 0, -0.05, 0.05], true], [0.78, [-1.15, 1, 0.7, 2.2, -1.5, 0.1, 0.06, 0.9, -0.06, 0, -0.03, 0.05]]] },
  sweep: { sec: 1.3, beat: null, tool: 'broom', keys: [[0, [-0.7, 0, 0.15, 2.42, -1, 0, 0.1, 0.4, 0.2, 0, 0, 0.05, 0.1, 0]], [0.45, [-0.75, 0, -0.1, 2.42, -0.95, 0, -0.1, -0.4, 0.24, 0, 0.05, 0.07, 0.2, 0.1]]] },
  warm: { sec: 3.4, beat: null, tool: null, keys: [[0, [-1.2, 0, -0.18, 0, -1.2, 0, 0.18, 0, 0.13, 0, 0, 0.03, 0.1, 0.1]], [0.5, [-1.3, 0, -0.26, 0, -1.12, 0, 0.26, 0.05, 0.15, 0.02, 0, 0.04, 0.02, 0.15]]] },
  sit: { sec: 5, beat: null, tool: null, keys: [[0, [-0.85, 0, -0.12, 0, -0.85, 0, 0.12, 0, 0.22, 0, -0.1, 0.56, -0.1, -0.1]], [0.5, [-0.88, 0, -0.12, 0, -0.82, 0, 0.12, 0.03, 0.27, 0.01, -0.1, 0.57, -0.1, -0.15]]] },
  // Both arms up, a hop, and a wave to the other side.
  cheer: { sec: 0.95, beat: null, tool: 'none', keys: [[0, [-2.5, 0, 0.35, 0, -2.5, 0, -0.35, 0.12, 0.06, 0.06, 0, 0.14, -0.7, -0.7]], [0.25, [-3, 0, 0.5, 0, -3, 0, -0.5, 0, -0.1, 0, 0, -0.13, -0.05, -0.05]], [0.5, [-2.5, 0, 0.35, 0, -2.5, 0, -0.35, -0.12, 0.06, -0.06, 0, 0.14, -0.7, -0.7]], [0.75, [-3, 0, 0.2, 0, -3, 0, -0.7, 0, -0.1, 0, 0, -0.13, -0.05, -0.05]]] },
  // Slow and without joy: hands meet, sink, and take their time to meet again.
  clap: { sec: 1.7, beat: null, tool: 'none', keys: [[0, [-0.75, 0, 0.3, 0, -0.75, 0, -0.3, 0, 0.13, 0.05, 0, 0.05, -0.8, -0.8]], [0.38, [-0.85, 0, 0.34, 0, -0.85, 0, -0.34, 0, 0.12, 0.05, 0, 0.04, -0.75, -0.75]], [0.5, [-0.95, 0, -0.42, 0, -0.95, 0, 0.42, 0, 0.16, 0.05, 0, 0.05, -0.75, -0.75], true], [0.66, [-0.9, 0, -0.38, 0, -0.9, 0, 0.38, 0, 0.18, 0.05, 0, 0.06, -0.7, -0.7]]] },
  point: { sec: 1.1, beat: null, tool: 'none', keys: [[0, [-1.5, 0, 0.1, 0, 0.35, 0, -0.55, 0.2, 0.08, 0, 0.12, 0.05, 0, -1.5]], [0.45, [-1.62, 0, 0.14, 0, 0.35, 0, -0.55, 0.28, 0.16, 0, 0.26, 0.08, 0, -1.5], true]] },
  shrug: { sec: 1.9, beat: null, tool: 'none', keys: [[0, [-0.35, 0, 0.45, 0, -0.35, 0, -0.45, 0, 0, 0.03, 0, 0.02, -1, -1]], [0.35, [-0.5, 0, 0.95, 0, -0.5, 0, -0.95, 0, -0.08, 0.1, 0, -0.03, -1.35, -1.35]], [0.7, [-0.5, 0, 0.95, 0, -0.5, 0, -0.95, 0, -0.08, 0.08, 0, -0.03, -1.3, -1.3]]] },
  // Leaning on the broom and shaking the head.
  tut: { sec: 3.2, beat: null, tool: 'broom', keys: [[0, [-0.95, 0, -0.1, 2.9, -0.95, 0, 0.3, 0, 0.1, 0.03, 0, 0.04, -0.4, -0.55]], [0.5, [-0.95, 0, -0.1, 2.9, -0.95, 0, 0.3, 0, 0.14, 0.05, 0, 0.06, -0.4, -0.55]]] },
  nap: { sec: 4.4, beat: null, tool: 'none', keys: [[0, [-0.55, 0, -0.42, 0, -0.55, 0, 0.42, 0, -0.16, 0.05, -0.16, 0.74, -0.75, -0.75]], [0.5, [-0.6, 0, -0.42, 0, -0.6, 0, 0.42, 0, -0.09, 0.06, -0.16, 0.725, -0.75, -0.75]]] },
  yawn: { sec: 2.6, beat: null, tool: 'none', keys: [[0, [-0.2, 0, 0.1, 0, -0.2, 0, -0.1, 0, 0.05, 0, 0, 0.03, -0.3, -0.3]], [0.4, [-2.85, 0, 0.55, 0, -2.6, 0, -0.75, 0.1, -0.2, 0.05, 0, -0.04, -0.7, -0.5]], [0.65, [-2.9, 0, 0.6, 0, -2.7, 0, -0.75, -0.05, -0.22, -0.03, 0, -0.04, -0.5, -0.4]]] },
  fish: { sec: 6, beat: null, tool: 'rod', keys: [[0, [-0.95, 0, -0.1, 2.05, -0.85, 0, 0.3, 0, 0.14, 0, -0.1, 0.56, -0.25, -0.45]], [0.5, [-1, 0, -0.1, 2, -0.85, 0, 0.3, 0.04, 0.18, 0.02, -0.1, 0.57, -0.25, -0.45]]] },
  reel: { sec: 0.7, beat: null, tool: 'rod', keys: [[0, [-1.5, 0, -0.1, 1.05, -1.35, 0, 0.3, 0.1, -0.12, 0.05, -0.12, 0.16, -0.3, -0.5]], [0.5, [-1.7, 0, -0.1, 0.8, -1.5, 0, 0.3, -0.1, -0.24, -0.05, -0.2, 0.2, -0.45, -0.6]]] },
  // A fist after somebody who is long gone.
  shake: { sec: 0.6, beat: null, tool: 'none', keys: [[0, [-2.5, 0, 0.15, 0, 0.3, 0, -0.5, 0.15, 0.12, 0, 0.1, 0.05, -0.95, -1.5]], [0.5, [-2.85, 0, 0.15, 0, 0.3, 0, -0.5, 0.05, 0.02, 0, 0.12, 0.02, -0.55, -1.5]]] },
  talk: { sec: 4.3, beat: null, tool: null, keys: [[0, [-0.1, 0, 0.05, 0, -0.1, 0, -0.05, 0, 0.02, 0, 0, 0, -0.1, -0.1]], [0.16, [-1, 0.2, 0.15, 0, -0.15, 0, -0.05, 0.12, 0.05, 0.02, 0, 0, -0.5, -0.2]], [0.26, [-0.8, -0.2, -0.05, 0, -0.2, 0, -0.05, 0.08, 0.06, 0, 0, 0, -0.75, -0.3]], [0.36, [-1.1, 0.25, 0.2, 0, -0.9, -0.2, -0.2, 0.1, 0.03, 0.02, 0, 0, -0.4, -0.5]], [0.5, [-0.1, 0, 0.05, 0, -0.1, 0, -0.05, -0.06, 0, -0.02, 0, 0, -0.1, -0.1]]] },
};
/** Little things people do while they wait: scratch the head, look into the distance, stretch, put hands on the hips. */
const HABITS: Pose[] = [[-2.5, 0, -0.55, 0, 0, 0, -0.04, 0, 0.05, 0.03, 0, 0, -1.35, 0], [-2.15, -0.3, -0.45, 0, 0, 0, -0.04, 0.1, 0.06, 0, 0.04, 0, -1.3, 0], [-2.9, 0, 0.3, 0, -2.9, 0, -0.3, 0, -0.17, 0, 0, -0.04, -0.3, -0.3], [-0.05, -0.9, 0.55, 0, -0.05, 0.9, -0.55, 0, -0.05, -0.03, 0, 0, -0.9, -0.9]];
/** How each load is held: over the shoulder, or in both arms. */
const HOLDS: Record<'sack' | 'log' | 'front', Pose> = { sack: [-1.85, 0, 0.05, 0, 0, 0, -0.06, 0, 0.12, 0, 0, 0.02, -1.25, -0.15], log: [-2.35, 0, 0.3, 0, 0, 0, -0.06, 0, 0.05, 0.05, 0, 0.03, -1.15, -0.15], front: [-0.85, 0, -0.14, 0, -0.85, 0, 0.14, 0, -0.1, 0, 0, 0.04, -0.35, -0.35] };
const JOINTS = 20, at = (p: Pose, i: number) => p[i] ?? 0;
/** Where the shaft of a tool rests on the shoulder during a walk. */
const SHOULDERED: Pose = [-0.5, 0, 0.12, 1.45, 0, 0, 0, 0, 0, 0, 0, 0, -1.35, 0];

/** How far a tool reaches from the hand, down and up. */
const LONG: Partial<Record<Who, [number, number]>> = { king: [-0.8, 1.4], knight: [-0.25, 1.8], templar: [-0.25, 2], thief: [-0.12, 0.75], witch: [-0.84, 1.8], medic: [-0.84, 1.5], peasant: [-0.84, 1.85], rider: [-0.25, 1.6] };
/** How wide a body is at a height, so that nothing long goes through it. */
function girth(role: Who, y: number) { const low = role === 'king' ? 1.02 : role === 'witch' ? 0.95 : role === 'medic' ? 0.85 : 0.6; return y < 1.2 ? low + (0.55 - low) * Math.max(0, y / 1.2) : y < 2.1 ? 0.56 : y < 3.05 ? 0.45 : role === 'witch' && y < 3.7 ? 0.25 : 0; }
const Y = new THREE.Vector3(0, 1, 0), mirror = (v: readonly [number, number, number] | readonly number[], k: number) => new THREE.Vector3(v[0] * k, v[1], v[2]);
const UPPER = [mirror(ELBOW, -1), mirror(ELBOW, 1)], LOWER = [-1, 1].map((k) => mirror([GRIP[0] - ELBOW[0], GRIP[1] - ELBOW[1], GRIP[2] - ELBOW[2]], k)), SHOULDER = [-1, 1].map((k) => new THREE.Vector3(0.56 * k, 1.86, 0));
const V = Array.from({ length: 8 }, () => new THREE.Vector3()), Q = Array.from({ length: 5 }, () => new THREE.Quaternion()), EU = new THREE.Euler();
// Both arms have the same lengths and resting bend. Compute these once for all workers.
const upper = UPPER[0], lower = LOWER[0];
const bend = Math.atan2(lower.z, -lower.y) - Math.atan2(upper.z, -upper.y);
const span = Math.hypot(upper.y, upper.z) * Math.hypot(lower.y, lower.z);
/** Where a hand is, in metres from the feet, when the arm is turned like this. */
const grip = (i: 0 | 1, arm: THREE.Object3D, fore: THREE.Object3D, out: THREE.Vector3) => out.copy(LOWER[i]).applyQuaternion(fore.quaternion).add(UPPER[i]).applyQuaternion(arm.quaternion).add(SHOULDER[i]);
/** Turns the shoulder and bends the elbow so that the hand comes to `to`, or as close as it can. The elbow points towards (hx, hy, hz). */
function reach(i: 0 | 1, arm: THREE.Object3D, fore: THREE.Object3D, to: THREE.Vector3, hx: number, hy: number, hz: number) {
  const E = UPPER[i], l = LOWER[i], t = V[0].copy(to).sub(SHOULDER[i]), d = Math.max(0.3, Math.min(0.92, t.length())), cos = ((d * d - E.lengthSq() - l.lengthSq()) / 2 - E.x * l.x) / span; t.normalize();
  fore.rotation.x = bend - Math.acos(Math.max(-1, Math.min(1, cos)));
  const g = V[1].copy(l).applyQuaternion(fore.quaternion).add(E).normalize(), q = Q[0].setFromUnitVectors(g, t), e = V[2].copy(E).applyQuaternion(q).addScaledVector(t, -V[2].dot(t)), h = V[3].set(hx, hy, hz); h.addScaledVector(t, -h.dot(t));
  const turn = Math.atan2(V[4].crossVectors(e, h).dot(t), e.dot(h)); arm.quaternion.copy(Q[1].setFromAxisAngle(t, turn).multiply(q));
}
/** Holds something at a given angle to the body, whatever the arm does. */
const steady = (node: THREE.Object3D, arm: THREE.Object3D, fore: THREE.Object3D, want: THREE.Quaternion) => node.quaternion.copy(Q[0].copy(arm.quaternion).multiply(fore.quaternion).invert().multiply(want));

// Keep a chosen turn through a noisy 180° reversal and limit angular speed.
// A long frame after culling should not snap a worker all the way around.
export function walkingTurn(error: number, rate: number, dt: number) {
  let d=Math.atan2(Math.sin(error),Math.cos(error));
  if (Math.abs(d)>2.85 && rate*d<0) d+=Math.sign(rate)*2*Math.PI;
  const step=Math.min(.06,dt);
  const target=Math.max(-5.8,Math.min(5.8,10*d));
  const next=rate+Math.max(-42*step,Math.min(42*step,target-rate));
  return Math.abs(d)<.015 ? 0 : next;
}

export class Figure {
  private turnRate=0;
  root = new THREE.Group();
  private hull = new THREE.Group(); private hooded = new THREE.Group(); private dress = new THREE.Group();
  private legs: { thigh: THREE.Object3D; shin: THREE.Object3D }[] = []; private hand: THREE.Object3D | null = null; private fore: THREE.Object3D | null = null; private tool: THREE.Object3D | null = null; private other: THREE.Object3D | null = null; private item: THREE.Object3D | null = null; private cant = 0; private fore2: THREE.Object3D | null = null; private head: THREE.Object3D | null = null; private shown: Who | null = null;
  /** What this person does right now, and the tool of the trade that comes along on the way there. */
  /** Riders: how fast the horse goes; and whether the lance comes down because somebody stands in the way. */ ride = 0; couch = false; private lance = false; private tilt = 0; private flags: THREE.Object3D[] = [];
  task: Task | null = null; trade: Tool | null = null; /** Carries a bow in the left hand. */ bow = false; /** Called whenever the tool meets its target. */ onBeat: ((t: Task) => void) | null = null; /** Direction worth looking at. */ look: number | null = null;
  /** Wood that has been through the saw. */ sawn = false; /** One of the four kinds of common people. */ kind = 0; private clock = Math.random() * 3; private was = 0; private give = 0; private had: Goods | null = null; private habit = { t: 3 + Math.random() * 12, i: 0, k: 0 }; private gaze = { yaw: 0, nod: 0, t: 0, now: 0, dip: 0 }; private held: Tool | null = null; private size = 1;
  private phase = Math.random() * 6; private open = 0; private lean = 0; private pose: number[] = Array(JOINTS).fill(0); private goal: number[] = Array(JOINTS).fill(0); private turn = Math.floor(Math.random() * 4); private stance = 0;
  heading = 0; moving = 0; /** Walks backwards, facing a rival. */ astern = false; mode: Mode = 'idle'; masked = true; role: Role | null = null; fall = -1;
  /** The owner always sees faces; the rival sees only hoods. */
  own = false;
  bucket = false;
  load: Goods | null = null;
  crop: GardenCrop = 'apples';
  private skirt: THREE.Object3D | null = null;
  private sack: THREE.Object3D | null = null; private carries: string | null = null;
  private blow: { kind: Blow; move: Move; wind: number; t: number } | null = null; private hurt = 0; private block = 0; private back = new THREE.Vector2(); private topple: [number, number] | null = null; private floor = 0; tint = 0; ring: { size: number; color: THREE.Color; on?: boolean } | null = null;
  /** Seconds for which the pickaxe stays in the hands after a blow at a wall. */ private prise = 0; private picked = false;
  get digs() { return this.prise > 0; }
  /** Begins a blow that lands after `wind` seconds. Blows of one person alternate. With `dig` it is a pickaxe that hits a wall. */
  strike(kind: Blow, wind: number, dig = false) { if (dig && PRISERS.has(this.role as Role)) { this.prise = 2.2; this.blow = { kind, move: PRISE, wind: Math.max(0.12, wind), t: 0 }; return; } this.prise = 0; const list = MOVES[(this.role as Who) ?? 'knight'] ?? MOVES.knight; this.blow = { kind, move: kind === 'sweep' ? SWEEP : kind === 'stab' ? TWIN : kind === 'magic' ? CAST : kind === 'charge' ? CHARGE : list[this.turn++ % list.length], wind: Math.max(0.12, wind), t: 0 }; }
  /** Flashes and staggers away from (fx, fz). A knight who sees it coming takes it on the shield. */
  flinch(fx: number, fz: number, hard: number) {
    this.hurt = 1; const dx = this.root.position.x - fx, dz = this.root.position.z - fz, d = Math.hypot(dx, dz) || 1; this.back.set((dx / d) * hard, (dz / d) * hard);
    if (armoured(this.role) && !this.blow && Math.sin(this.heading) * dx + Math.cos(this.heading) * dz < 0) { this.block = 0.45; this.back.multiplyScalar(0.5); }
  }
  /** Where the end of a tool `h` long is now, in the world. */
  tip(h: number, out: THREE.Vector3, depth = 0.2) { out.set(0, h, depth); if (!this.tool) return out.copy(this.root.position); this.tool.updateWorldMatrix(true, false); return out.applyMatrix4(this.tool.matrixWorld); }
  /** Hangs a thing in the right hand. */
  hold(o: THREE.Object3D | null) { if (this.held2) this.held2.removeFromParent(); this.held2 = o; if (o && this.fore) { this.fore.add(o); o.position.set(GRIP[0] - ELBOW[0], GRIP[1] - ELBOW[1], GRIP[2] - ELBOW[2]); } }
  private held2: THREE.Object3D | null = null;
  show() { crowd.people.add(this); }
  hide() { crowd.people.delete(this); }
  readonly side: Side; private skin: Skin;

  constructor(side: Side, skin = WORN[side]) {
    this.side = side; this.skin = skin; const k = skin.name; this.root.rotation.order = 'YXZ';
    this.hooded.userData.geo = geo(`c${k}`, () => cloak(skin)); this.part(geo(`h${k}`, () => hood(skin)), this.hooded).position.y = 2.12;
    for (let i = 0; i < 2; i++) { const thigh = this.part(geo('thigh', () => leg(null, true)), this.root), shin = this.part(geo('shin', () => leg(null, false)), thigh); shin.position.y = KNEE - HIP; this.legs.push({ thigh, shin }); }
    this.hull.add(this.hooded, this.dress); this.dress.visible = false; this.root.add(this.hull); this.root.scale.setScalar(1.12);
  }
  private part(g: THREE.BufferGeometry, to: THREE.Object3D) { const m = new THREE.Object3D(); m.userData.geo = g; to.add(m); return m; }
  private clothe(role: Who) {
    this.shown = role; this.dress.clear(); const v = role === 'peasant' ? this.kind % LOOKS : 0, k = `${this.skin.name}${role}`, E = ELBOW; this.picked = false; this.size = role === 'peasant' ? [1, 0.94, 1.03, 0.92][v] : role === 'templar' ? 1.1 : role === 'rider' ? 1 / 1.12 : 1; this.held = null;
    this.dress.userData.geo = tailored(`d${k}${v}`, () => costume(role, this.skin, 'body', v)); this.head = this.part(tailored(`f${k}${v}`, () => costume(role, this.skin, 'head', v)), this.dress); this.head.position.y = 2.12;
    this.skirt = null;
    if (OPEN && role === 'peasant' && v === 1) {
      this.skirt = this.part(tailored(`skirt/${k}`, () => {
        const g = new Geo(7);
        villagerHem(g, this.skin, v);
        return g.build().translate(0, -HIP, 0);
      }), this.dress);
      this.skirt.position.y = HIP;
    }
    this.hand = this.part(tailored(`a${k}`, () => arm(role, this.skin, 'up')), this.dress); this.hand.position.set(0.56, 1.86, 0); this.fore = this.part(tailored(`b${k}`, () => arm(role, this.skin, 'low')), this.hand); this.fore.position.set(...E);
    this.tool = this.part(geo(`t${k}`, () => arm(role, this.skin, 'tool')), this.fore); this.tool.position.set(GRIP[0] - E[0], GRIP[1] - E[1], GRIP[2] - E[2]); this.tool.userData.small = true;
    // Pennons in two pieces, so that they wave.
    this.flags = []; this.lance = role === 'rider'; if (role === 'spear' || role === 'rider') { const long = role === 'rider', a = this.part(geo(`n${k}`, () => pennonGeo(this.skin, long, false)), this.tool), b = this.part(geo(`m${k}`, () => pennonGeo(this.skin, long, true)), a); a.position.y = long ? 3 : 2.2; b.position.z = long ? -0.62 : -0.4; this.flags = [a, b]; if (long) this.tool.userData.geo = geo(`l${k}`, () => lanceGeo(this.skin)); }
    this.other = this.part(tailored(`o${k}`, () => off(role, this.skin, 'up')), this.dress); this.other.position.set(-0.56, 1.86, 0); this.fore2 = this.part(tailored(`p${k}`, () => off(role, this.skin, 'low')), this.other); this.fore2.position.set(-E[0], E[1], E[2]); if (this.held2) this.hold(this.held2);
    this.item = LEFT.has(role) || this.bow ? this.part(geo(`i${k}${this.bow}`, () => item(this.bow ? 'archer' : role, this.skin).build()), this.fore2) : null; this.item?.position.set(E[0] - GRIP[0], GRIP[1] - E[1], GRIP[2] - E[2]);
  }
  /** Spears and lances: both hands go where the shaft is. The reins stay in the left hand of a rider. */
  private wield(role: Who) {
    const q = this.pose, arm = this.hand!, fore = this.fore!, tool = this.tool!, arm2 = this.other!, fore2 = this.fore2!, w = Math.max(0, Math.min(1, q[POLE_AT + 5])), up = q[POLE_AT + 3] + this.tilt, yaw = -q[7], dir = V[6].set(Math.sin(yaw) * Math.cos(up), Math.sin(up), Math.cos(yaw) * Math.cos(up));
    if (role === 'rider') {
      if (this.fall < 0) reach(0, arm2, fore2, V[5].set(-0.14, 1.36 + Math.sin(this.phase) * 0.02, 0.6).applyAxisAngle(Y, -q[7] * 0.8), -0.7, -1, 0);
      // The sabre comes out when the lance has done its work.
      const on = w > 0.5; if (on !== this.lance) { this.lance = on; const k = `${this.skin.name}rider`; tool.userData.geo = on ? geo(`l${k}`, () => lanceGeo(this.skin)) : geo(`t${k}`, () => armGeo('rider', this.skin)); this.flags[0].visible = on; }
    }
    if (w > 0.01) {
      Q[3].copy(arm.quaternion); const bend = fore.rotation.x; V[5].set(q[POLE_AT], q[POLE_AT + 1], q[POLE_AT + 2]); reach(1, arm, fore, V[5], 0.8, -0.7, -0.5); if (w < 1) { Q[4].copy(arm.quaternion); arm.quaternion.slerpQuaternions(Q[3], Q[4], w); fore.rotation.x = bend + (fore.rotation.x - bend) * w; }
      if (this.fall < 0) steady(tool, arm, fore, Q[2].setFromUnitVectors(Y, dir));
      const two = q[POLE_AT + 4] * w; if (two > 0.02) { const p = grip(1, arm, fore, V[5]), t = Math.max(0.26, Math.min(0.95, V[7].copy(SHOULDER[0]).sub(p).dot(dir))), on = V[7].copy(p).addScaledVector(dir, t); if (two < 1) on.lerp(grip(0, arm2, fore2, V[5]), 1 - two); reach(0, arm2, fore2, on, -0.7, -1, 0.1); }
    }
    // A pennon trails behind in the wind of the ride and hangs down when all is still.
    const [a, b] = this.flags, go = Math.min(1, Math.max(this.moving, this.ride) / 5), t = this.clock * (3 + go * 9), hang = (1 - go) * 1.05; if (a && b) { a.rotation.set(up - Math.PI / 2 - hang - this.tilt, Math.sin(t) * (0.22 - go * 0.08), 0); b.rotation.set(-hang * 0.2, Math.sin(t - 1.4) * (0.4 - go * 0.05), 0); }
  }
  /** Keeps shields and bows upright, and long tools out of the body. */
  private grasp(role: Who, task: Task | null, busy: boolean, run: boolean) {
    const q = this.pose, arm = this.hand!, fore = this.fore!, tool = this.tool!, arm2 = this.other!, fore2 = this.fore2!, item = this.item, b = this.blow;
    if (this.prise > 0) return;
    if (role === 'spear' || role === 'rider') { this.wield(role); if (role === 'spear' || this.lance) return; }
    if (item && armoured(role)) { const up = Math.min(1, Math.max(0, -q[4] / 1.4)); steady(item, arm2, fore2, Q[2].setFromEuler(EU.set(-0.08, -0.5 + up * 0.4 - q[7] * 0.5, 0.05))); }
    if (item && (role === 'archer' || this.bow)) {
      // How far the string is drawn, and whether an arrow lies on it.
      let pull = 0, arrow = busy || !!b, loose = false; const w = role === 'archer' ? this.stance : task === 'shoot' ? 1 : 0;
      if (b) { const t = b.t / b.wind; if (t < 1) pull = Math.min(1, t * 1.25); else { loose = true; const k = Math.min(1, Math.max(0, (b.t - b.wind - 0.12) / 0.4)); pull = 1 - k; arrow = k >= 1; } }
      else if (task === 'shoot') { const t = (this.clock / LOOPS.shoot.sec) % 1; arrow = t < 0.62; pull = t < 0.34 ? t / 0.34 : t < 0.62 ? 1 : Math.max(0, 1 - (t - 0.68) * 4); loose = t >= 0.62; }
      pull = pull * pull * (3 - 2 * pull); const aim = -q[7], G = V[5].set(-0.25 - 0.7 * pull, 1.6 + 0.52 * pull, 0.72 + 0.06 * pull), low = run ? 0.75 : 0.32; const bow = Q[3].setFromEuler(EU.set(low + (0.3 * (1 - pull) - low) * w, aim, 0.1, 'YXZ')); EU.order = 'XYZ';
      if (w > 0.01) {
        const now = grip(0, arm2, fore2, V[6]), way = V[7].set(0, 0, 1).applyQuaternion(bow); G.lerp(now, 1 - w); reach(0, arm2, fore2, G, -0.5, -1, 0); grip(0, arm2, fore2, V[6]);
        const back = V[6].addScaledVector(way, -(0.24 + (PULL - 0.24) * pull + (loose ? 0.1 * pull : 0))); V[5].copy(back); const free = grip(1, arm, fore, V[6]); V[5].lerp(free, 1 - w); reach(1, arm, fore, V[5], 0.7, -0.5 + pull * 0.5, -0.5); steady(tool, arm, fore, bow);
      }
      steady(item, arm2, fore2, bow); const drawn = pull > 0.5 && !loose && w > 0.5; this.bowShapes ??= [];
      item.userData.geo = this.bowShapes[+drawn] ??= geo(`i${this.skin.name}bow${drawn}`, () => itemGeo(this.skin, drawn));
      if (role === 'archer') tool.userData.geo = arrow && w > 0.5 ? (this.arrowShape ??= geo(`t${this.skin.name}archer`, () => armGeo('archer', this.skin))) : undefined;
      return;
    }
    if (role === 'peasant' && (task === 'saw' || task === 'pour')) {
      const inv = Q[3].copy(this.hull.quaternion).invert(), scale = this.root.scale.x;
      const stroke = (1 - Math.cos(2 * Math.PI * this.clock / LOOPS[task].sec)) * .5;
      for (let i = 0; i < 2; i++) {
        const k = i ? 1 : -1;
        const p = task === 'saw'
          ? V[5].set(k * .43, i ? 1.36 : 1.26, i ? .52 + .54 * stroke : 1.28)
          : V[5].set(k * .365, 1.55 + .67 * stroke, .7 + .32 * stroke);
        p.divideScalar(scale).sub(this.hull.position).applyQuaternion(inv);
        reach(i ? 1 : 0, i ? arm : arm2, i ? fore : fore2, p, k, -.55, -.35);
      }
      if (task === 'saw') {
        tool.scale.setScalar(1 / scale);
        steady(tool, arm, fore, inv);
      }
      return;
    }
    if (role === 'peasant' && (task === 'knead' || task === 'bake')) {
      // Work in metres from the floor. Undo the torso lean and the worker's individual height.
      const inv = Q[3].copy(this.hull.quaternion).invert(), scale = this.root.scale.x;
      const press = (1 - Math.cos(4 * Math.PI * this.clock / LOOPS.knead.sec)) / 2;
      const push = Math.min(1, Math.max(0, (q[3] - 1.35) / 1));
      for (let i = 0; i < 2; i++) {
        const k = i ? 1 : -1;
        const p = task === 'knead'
          ? V[5].set(k * 0.23, 1.58 - press * 0.22, 1.04 + press * 0.18 + k * q[7] * 0.3)
          : V[5].set(k * 0.095, 1.45 - push * 0.09, 0.55 + push * 0.27 - k * 0.15);
        p.divideScalar(scale).sub(this.hull.position).applyQuaternion(inv);
        reach(i ? 1 : 0, i ? arm : arm2, i ? fore : fore2, p, k, -0.4, -0.5);
      }
      if (task === 'bake') {
        tool.scale.setScalar(1 / scale);
        steady(tool, arm, fore, inv.multiply(Q[2].setFromEuler(EU.set(Math.PI / 2 + 0.09, -0.08, 0))));
      }
      return;
    }
    if (task === 'stir') {
      // Keep the paddle in the mash. Both hands follow the same shaft.
      const turn = this.clock * 2 * Math.PI / LOOPS.stir.sec;
      const dir = V[6].set(.24 * Math.sin(turn), .89, -.54 + .14 * Math.cos(turn)).normalize();
      const p = V[5].set(.21 + .12 * Math.sin(turn),1.72,.69 + .14 * Math.cos(turn));
      reach(1,arm,fore,p,.7,-1,0);
      const left = grip(1,arm,fore,V[5]).addScaledVector(dir,.25);
      reach(0,arm2,fore2,left,-.7,-1,0);
      steady(tool,arm,fore,Q[2].setFromUnitVectors(Y,dir));
      return;
    }
    if (task === 'serve') {
      steady(tool,arm,fore,Q[2].setFromAxisAngle(V[6].set(1,0,0),-q[8]));
      return;
    }
    const reachOf = role === 'peasant' && this.held !== 'fork' ? undefined : LONG[role]; if (!reachOf || (task && role === 'peasant')) return;
    // Upright blades lean outwards a little, away from the own head.
    const all = Q[2].copy(arm.quaternion).multiply(fore.quaternion).multiply(tool.quaternion); all.premultiply(Q[3].setFromAxisAngle(V[0].set(0, 0, 1), -this.cant)); const p = grip(1, arm, fore, V[5]), a = V[6].copy(Y).applyQuaternion(all);
    for (let n = 0; n < 3; n++) {
      let worst = 0.01, at = 0, px = 0, pz = 0; for (let k = 0; k <= 8; k++) { const t = reachOf[0] + ((reachOf[1] - reachOf[0]) * k) / 8; if (Math.abs(t) < 0.2) continue; const x = p.x + a.x * t, y = p.y + a.y * t, z = p.z + a.z * t, r = girth(role, y), d = Math.sqrt(x * x + z * z); if (r - d > worst) { worst = r - d; at = t; const s = d || 1; px = x / s + 0.35; pz = z / s; } }
      if (!at) break; const s = worst / (Math.hypot(px, pz) || 1) + 0.02, to = V[7].copy(a).multiplyScalar(at); to.x += px * s; to.z += pz * s; to.multiplyScalar(1 / at).normalize(); all.premultiply(Q[3].setFromUnitVectors(a, to)); a.copy(to);
    }
    steady(tool, arm, fore, all);
    // Both hands on the pitchfork in a fight: the left one takes the shaft where it is closest.
    if (role === 'peasant' && this.stance > 0.05) { const t = Math.max(0.3, Math.min(0.95, V[7].copy(SHOULDER[0]).sub(p).dot(a))), on = V[5].addScaledVector(a, t); if (on.distanceTo(SHOULDER[0]) < 1.1) { on.lerp(grip(0, arm2, fore2, V[6]), 1 - this.stance); reach(0, arm2, fore2, on, -0.6, -1, 0); } }
  }
  /** Farther away, small things are left out: see `Crowd`. */
  /** Moves the pose towards `to`; `k` runs from 0 to 1. */
  /** On a wall nobody is drawn through what stands in front of him. */
  plain = false;
  /** One of the recruits in the yard of the barracks: see `Drill`. */
  recruit = false;
  poseDirty = true;
  private legRole: Who | null = null;
  private bowShapes?: THREE.BufferGeometry[];
  private arrowShape?: THREE.BufferGeometry;
  private blend(from: Pose, to: Pose, k: number) { for (let i = 0; i < JOINTS; i++) this.goal[i] = at(from, i) + (at(to, i) - at(from, i)) * k; }
  /** Plays a loop at its present moment and reports the beat. */
  private playing: Task | null = null;
  private play(name: Task) {
    // A job begins with its first movement, not somewhere in the middle.
    if (this.playing !== name) { this.playing = name; if (LOOPS[name].beat !== null) { this.clock = 0; this.was = 0; } }
    const l = LOOPS[name], n = l.keys.length, t = (this.clock / l.sec) % 1; let i = n - 1; while (i >= 0 && l.keys[i][0] > t) i--;
    const a = l.keys[(i + n) % n], b = l.keys[(i + 1) % n], from = i < 0 ? a[0] - 1 : a[0], to = i === n - 1 ? b[0] + 1 : b[0], k = (t - from) / Math.max(0.001, to - from); this.blend(a[1], b[1], b[2] ? k ** 2.4 : k * k * (3 - 2 * k));
    if (l.beat !== null && this.was < l.beat && t >= l.beat) this.onBeat?.(name); this.was = t; return b[2] ? 60 : 24;
  }

  update(dt: number) {
    this.poseDirty = true;
    const run = this.moving > 0.4, bare = this.own || !this.masked, role = this.role as Who | null, busy = this.mode === 'fight' && !run, face = this.own || this.open > 0.5;
    const robe = !(bare && (armoured(role) || role === 'thief' || role === 'peasant' || role === 'archer' || role === 'bomber' || role === 'spear' || role === 'rider')), wide = robe ? 0.6 : 1, v = this.moving / (1.12 * this.size), S = Math.min(0.66, 0.24 + v * 0.075) * wide, pace = Math.min(1, v / 5);
    this.prise = run || this.fall >= 0 ? 0 : Math.max(0, this.prise - dt);
    this.lean += ((run ? 0.05 + pace * 0.11 : 0) - this.lean) * Math.min(1, dt * 8); this.stance += ((busy ? 1 : 0) - this.stance) * Math.min(1, dt * 7);
    // Steps follow the ground that is covered, so feet do not slide.
    this.phase += run ? ((this.astern ? -1 : 1) * Math.PI * v * dt) / (2 * S) : dt * (busy ? 3.4 : 1.7); this.clock += dt;
    const s = Math.sin(this.phase), c = Math.cos(this.phase), b = this.blow, ready = role && (this.prise > 0 ? PRISING : READY[role]), q0 = this.goal, load = this.bucket ? 'stone' : this.task === 'saw' && !run ? null : this.load; let rate = 13, spin = 0, tool: Tool | null = null;
    if (this.had && !load) this.give = 0.55; this.had = load; this.give = Math.max(0, this.give - dt);
    const kit = load==='armor' || load==='shields' || load==='gears' || load==='bows' ? load : null;
    const hold = !load ? null : kit || load === 'apples' || load === 'ale' || load === 'hops' || load === 'stone' || load === 'iron' || load === 'bread' || (load === 'food' && this.trade === 'none') ? 'front' : load === 'wood' || load === 'arms' ? 'log' : 'sack', task = !bare || run || busy || b || this.fall >= 0 ? null : this.task; let sit = 0; if (!task) this.playing = null;
    // Between blows: arms swing with the steps, or the guard is up and the weight shifts from foot to foot.
    if (run) { const a = (0.3 + pace * 0.42) * (robe ? 0.7 : 1); q0.fill(0); q0[0] = c * a - 0.1; q0[2] = 0.1; q0[3] = role === 'peasant' ? 0.3 : 0.45; q0[4] = -c * a - 0.1; q0[6] = -0.1; q0[7] = c * 0.09 * (0.4 + pace); q0[9] = -s * 0.03; q0[12] = -pace * 0.35 - 0.1; q0[13] = -pace * 0.5 - 0.1; rate = 20; }
    else if (busy && ready) { this.blend(ready, ready, 0); q0[0] += s * 0.05; q0[4] -= s * 0.05; q0[8] += c * 0.02; q0[9] += s * 0.025; }
    else if (task) { rate = this.play(task);
      if (role === 'peasant' && task === 'bake') { q0[7] = 0; q0[10] = 0; q0[8] = 0.17 + q0[3] * 0.08; } tool = LOOPS[task].tool; if (task === 'sit' || task === 'fish') sit = 1; else if (task === 'nap') sit = 1.35; }
    else if (this.mode === 'work') { const w = Math.sin(this.phase * 2.8), u = w > 0 ? w : w * 0.6; q0.fill(0); q0[0] = -1.15 + u * 0.75; q0[3] = 1.5 + u * 0.4; q0[4] = -1.05 + u * 0.7; q0[6] = 0.35; q0[7] = 0.12 - u * 0.1; q0[8] = 0.14 + Math.max(0, w) * 0.24; q0[11] = 0.05; rate = 22; }
    else {
      // Waiting: breath, weight on one leg and then on the other, and now and then a habit.
      const shift = Math.sin(this.clock * 0.31 + this.kind * 2); q0.fill(0); q0[0] = s * 0.03; q0[2] = 0.05; q0[4] = -s * 0.03; q0[6] = -0.05; q0[9] = shift * 0.03; q0[7] = shift * 0.06; q0[12] = q0[13] = 0.12;
      const h = this.habit; if (bare && this.mode === 'idle' && !hold) { h.t -= dt; if (h.t < 0) { h.t = 7 + Math.random() * 16; h.i = Math.floor(Math.random() * HABITS.length); h.k = 2.2; } if (h.k > 0) { h.k -= dt; const p = HABITS[h.i]; for (let i = 0; i < JOINTS; i++) if (i !== 3) q0[i] += at(p, i); if (h.i === 0) q0[2] += Math.sin(this.clock * 16) * 0.05; rate = 7; } }
    }
    if (role === 'spear' || role === 'rider') { const p = role === 'rider' ? (this.couch || (this.mode === 'fight' && this.ride > 1.5) ? COUCHED : busy ? null : CARRY) : run ? (this.mode === 'fight' ? LEVEL : MARCH) : busy || this.prise > 0 ? null : STAND; if (p) { for (let i = 0; i < 6; i++) q0[POLE_AT + i] = p[i]; if (p === LEVEL) q0[7] = 0.6; if (p === MARCH) q0[POLE_AT + 3] += s * 0.03; if (p === COUCHED) { q0[7] = 0; q0[8] = 0.2; q0[9] = 0; } if (p === CARRY) { q0[8] += Math.min(0.12, this.ride * 0.015); q0[POLE_AT + 3] -= Math.min(0.16, this.ride * 0.02); } } }
    if (hold && !busy && !b) { const p = HOLDS[hold], sway = run ? 1 : 0.4; for (const i of [0, 1, 2, 12]) q0[i] = at(p, i); if (hold === 'front') for (const i of [4, 5, 6, 13]) q0[i] = at(p, i); q0[7] *= 0.5; q0[8] += at(p, 8); q0[9] += at(p, 9) + s * 0.03 * sway; q0[11] += at(p, 11); }
    else if (run && this.trade && this.trade !== 'none' && this.trade !== 'fork' && this.trade !== 'hammer') { for (const i of [0, 1, 2, 3, 12]) q0[i] = at(SHOULDERED, i); q0[0] += c * 0.05; }
    if (this.give > 0 && !run) { const k = Math.sin((this.give / 0.55) * Math.PI); q0[0] = -1.1 * k; q0[4] = -1.1 * k; q0[8] = 0.6 * k; q0[11] = 0.2 * k; q0[12] = q0[13] = 0.3 * k; rate = 16; }
    if (this.block > 0) { this.block -= dt; q0[4] = -1.45; q0[5] = 0.55; q0[6] = 0.12; q0[7] = 0.35; q0[8] = -0.06; q0[11] = 0.16; q0[13] = 0; rate = 26; }
    if (b) {
      b.t += dt; const after = b.t - b.wind, rest = busy && ready ? ready : role === 'spear' ? UPRIGHT : REST;
      if (after < 0) { const k = b.t / b.wind; this.blend(rest, b.move.up, 1 - (1 - k) ** 2.4); rate = 24; }
      else if (after < SNAP) { this.blend(b.move.up, b.move.hit, (after / SNAP) ** 1.6); rate = 70; }
      else { const k = Math.min(1, Math.max(0, (after - SNAP - HOLD) / BACK_TO)); this.blend(b.move.hit, rest, k * k * (3 - 2 * k)); rate = 34; if (k >= 1) this.blow = null; }
      if (b.move.spin && after > 0) { const k = Math.min(1, after / 0.36); spin = (1 - (1 - k) ** 2) * Math.PI * 2; }
    }
    if (this.fall >= 0) { this.blend([-2.1, 0, 0.7, 1.4, -1.8, 0, -0.8, 0, 0, 0, 0, 0.12, 0.3, 0.3], REST, 0); rate = 9; }
    const q = this.pose, ease = Math.min(1, dt * rate); for (let i = 0; i < JOINTS; i++) q[i] += (q0[i] - q[i]) * ease;

    this.hurt = Math.max(0, this.hurt - dt * 4.5); this.tint = Math.max(0, this.hurt * 1.4 - 0.4); const jolt = this.hurt * this.hurt;
    // A long robe must not dip into the ground, so its wearer bends and crouches less.
    const low = robe ? q[11] * 0.1 : q[11], bow = robe ? q[8] * 0.45 : q[8], bob = run ? (0.02 + pace * 0.045) * (1 + Math.cos(this.phase * 2)) * (robe ? 0.6 : 1) : 0, breath = run ? 0 : Math.sin(this.clock * 1.9) * 0.006;
    this.hull.position.set(run ? 0 : -q[9] * 0.5, breath - low - bob + (robe ? Math.abs(bow) * 0.3 : 0), q[10]); this.hull.rotation.set(this.lean + bow - jolt * 0.32, q[7] + spin, q[9] + jolt * 0.08);
    // Bend from the hips instead of pitching the whole apron into the worktop.
    if (role === 'peasant' && task && BENCH.has(task)) {
      V[0].set(0, HIP, 0).applyQuaternion(this.hull.quaternion);
      this.hull.position.set(-V[0].x, HIP - V[0].y + breath - low, -V[0].z + q[10] * 0.3);
    }
    // In the saddle the body bends at the hips.
    if (role === 'rider') { const e = this.hull; V[0].set(0, HIP, 0).applyEuler(e.rotation); e.position.set(-V[0].x, HIP - V[0].y + breath, -V[0].z + q[10] * 0.3); }
    this.tilt = this.hull.rotation.x;
    const d = this.heading - this.root.rotation.y;
    if (OPEN && role === 'peasant' && !busy) {
      this.turnRate=walkingTurn(d,this.turnRate,dt);
      this.root.rotation.y+=this.turnRate*Math.min(dt,.06);
    } else if (d) this.root.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 9);

    if (role && bare && this.shown !== role) this.clothe(role);
    this.open += ((bare && role ? 1 : 0) - this.open) * Math.min(1, dt * 9); const o = this.own ? 1 : this.open;
    this.dress.visible = face; this.hooded.visible = !face; const pop = 1 - Math.sin(Math.min(1, Math.max(0, o)) * Math.PI) * 0.35; this.hull.scale.set(pop, 1, pop); this.root.scale.setScalar(1.12 * this.size);
    // Keep the skirt upright at the hips as the shoulders reach over
    // the bench. Keep the existing hand targets and the stance unchanged.
    if (this.skirt && face) {
      if (task && BENCH.has(task)) {
        this.skirt.quaternion.copy(this.hull.quaternion).invert()
          .multiply(Q[3].setFromAxisAngle(Y, this.hull.rotation.y));
        this.skirt.scale.y = 1 - Math.min(.25, low);
      } else {
        this.skirt.quaternion.identity();
        this.skirt.scale.y = 1;
      }
    }
    // Legs with knees: each foot stays where it stands until it is lifted. In a fight the feet stand apart and follow the lunge.
    const hipY = HIP - 0.012 - low - bob, A = HIP - KNEE, B = KNEE, legRole = face ? role : null;
    if (legRole !== this.legRole) {
      this.legRole = legRole;
      const T = legRole ? tailored(`h${legRole}`, () => leg(legRole, true)) : geo('thigh', () => leg(null, true));
      const D = legRole ? tailored(`g${legRole}`, () => leg(legRole, false)) : geo('shin', () => leg(null, false));
      for (const { thigh, shin } of this.legs) { thigh.userData.geo = T; shin.userData.geo = D; }
    }
    for (let i = 0; i < 2; i++) {
      const { thigh, shin } = this.legs[i], k = i ? 1 : -1; let fz: number, fy = 0;
      if (run) { const p = (((this.phase + (i ? 0 : Math.PI)) % 6.2832) + 6.2832) % 6.2832; if (p < Math.PI) { fz = S * (1 - (2 * p) / Math.PI); fy = Math.max(0, -fz / S) * 0.06; } else { const w = (p - Math.PI) / Math.PI; fz = -S * Math.cos(w * Math.PI); fy = Math.sin(w * Math.PI) * (0.08 + pace * 0.2) * wide; } fz -= S * 0.08; }
      else fz = this.stance * (i ? -0.22 : 0.3) * wide + q[10] * (i ? 0.15 : 1.25) * wide + sit * 0.42 + (task && !sit ? (i ? -0.12 : 0.14) : 0);
      const hz = q[10] * (robe ? 1 : 0.9), dz = fz - hz, dy = hipY - fy, L = Math.min(A + B - 0.002, Math.max(0.2, Math.sqrt(dz * dz + dy * dy))), turn = Math.atan2(dz, dy), a1 = Math.acos(Math.max(-1, Math.min(1, (A * A + L * L - B * B) / (2 * A * L)))), a2 = Math.PI - Math.acos(Math.max(-1, Math.min(1, (A * A + B * B - L * L) / (2 * A * B))));
      thigh.visible = role !== 'rider' || this.fall >= 0; thigh.position.set(k * (0.2 + this.stance * 0.06), hipY, hz); thigh.rotation.set(-(turn + a1), this.stance * k * 0.22 + (task ? k * 0.1 : 0), 0, 'YXZ'); if (shin.rotation.x !== a2) shin.rotation.x = a2;
    }
    if (this.hand && this.tool && this.other && this.fore && this.fore2 && this.head && face) {
      // For two-handed work grasp() solves both arms directly, independent of the resting pose.
      const reaching = role === 'peasant' && this.prise <= 0 && (task === 'saw' || task === 'pour' || task === 'knead' || task === 'bake');
      if (!reaching) {
        this.hand.rotation.set(q[0], q[1], q[2]); this.other.rotation.set(q[4], q[5], q[6]);
        if (this.fore.rotation.x !== q[12]) this.fore.rotation.x = q[12];
        if (this.fore2.rotation.x !== q[13]) this.fore2.rotation.x = q[13];
      }
      this.tool.rotation.set(q[3], 0, 0);
      if (this.tool.scale.x !== 1) this.tool.scale.setScalar(1);
      // The head keeps level, watches what matters, and otherwise looks around.
      const z = this.gaze; if ((z.t -= dt) < 0) { z.t = 1.4 + Math.random() * 4; z.yaw = run || busy ? 0 : (Math.random() - 0.5) * 1.5; z.nod = (Math.random() - 0.4) * 0.25; }
      let want = z.yaw; if (this.look !== null && !run) want = Math.atan2(Math.sin(this.look - this.root.rotation.y), Math.cos(this.look - this.root.rotation.y)); if ((task && LOOPS[task].beat !== null) || run) want = 0; if (task === 'tut' || task === 'clap') want = Math.sin(this.clock * (task === 'tut' ? 4.4 : 1.8)) * (task === 'tut' ? 0.6 : 0.5); else if (task === 'nap') want = 0.35; want = Math.max(-1.05, Math.min(1.05, want));
      z.now += (want - z.now) * Math.min(1, dt * 5); const nod = task === 'talk' ? Math.sin(this.clock * 2.6) * 0.09 : task === 'sit' || task === 'fish' ? 0.12 : task === 'nap' ? 0.62 : task === 'tut' || task === 'clap' ? 0.24 : task === 'cheer' || task === 'yawn' ? -0.3 : run || busy ? 0 : z.nod; z.dip += (nod - z.dip) * Math.min(1, dt * 5); this.head.rotation.set(-(this.lean + bow) * 0.62 + z.dip, z.now - q[7] * 0.75, -q[9] * 0.8);
      // Common people swap the pitchfork for the tool they need.
      if (role === 'peasant') { const t: Tool = this.prise > 0 ? 'pick' : busy || b ? 'fork' : hold ? 'none' : (tool ?? this.trade ?? 'fork'); if (t !== this.held) { this.held = t; this.tool.userData.geo = t === 'none' ? undefined : t === 'fork' ? geo(`t${this.skin.name}peasant`, () => arm('peasant', this.skin, 'tool')) : geo(`tool-${t}`, () => { const g = new Geo(6); tools[t](g); return g.build(); }); } }
      // Soldiers put the weapon and the shield away for as long as they hack at a wall.
      else if (this.picked !== this.prise > 0) { this.picked = this.prise > 0; this.tool.userData.geo = this.picked ? geo('tool-pick', () => { const g = new Geo(6); tools.pick(g); return g.build(); }) : geo(`t${this.skin.name}${role}`, () => arm(role as Who, this.skin, 'tool')); if (this.item) this.item.visible = !this.picked; if (this.flags[0]) this.flags[0].visible = !this.picked; }
      this.cant += ((b || role === 'rider' || role === 'witch' || role === 'peasant' ? 0 : 0.2) - this.cant) * Math.min(1, dt * 12); this.grasp(role as Who, task, busy, run);
    }

    const cargo = this.bucket ? 'bucket' : task === 'pour' ? 'grainBag' : kit ?? (load ? (load === 'apples' ? this.crop : load === 'hops' || load === 'ale' ? load : load === 'stone' ? 'stone' : load === 'iron' ? 'ore' : load === 'arms' ? 'arms' : load === 'wood' ? (this.sawn ? 'boards' : 'logs') : load === 'bread' ? 'loaves' : load === 'flour' ? 'flour' : hold === 'front' ? 'basket' : 'sack') : (task === 'pickup' || task === 'reach') ? 'basket' : task === 'lay' ? 'loaves' : null);
    if (cargo && cargo !== this.carries) {
      if (this.sack) this.hull.remove(this.sack); this.carries = cargo; this.sack = this.part(geo(kit?cargo+this.skin.name:cargo, {
        armor:()=>equipmentModel('armor',this.side).build().scale(.61,.61,.61),
        shields:()=>equipmentModel('shields',this.side).build().scale(.62,.62,.62),
        bows:()=>equipmentModel('bows',this.side).build().scale(.82,.82,.82),
        gears:()=>equipmentModel('gears',this.side).build().scale(.65,.65,.65),
        bucket, stone: blocks, ore: oreLoad, arms: armsLoad, apples:()=>harvest('#e33321'), pears:()=>harvest('#efcb48'), vegetables:()=>harvest('#8ec643'), pumpkins:()=>harvest('#f48720'), hops:()=>harvest('#b5cc48'), ale:smallKeg, boards, logs, basket, sack, grainBag, flour, loaves }[cargo]), this.hull);
      if (cargo === 'logs' || cargo === 'boards' || cargo === 'arms') { this.sack.position.set(0.52, 2.2, -0.1); this.sack.rotation.x = -0.06; } else if (cargo === 'sack' || cargo === 'flour') this.sack.position.set(0.1, 1.55, -0.76); else this.sack.position.set(0, 1.12, 0.74);
    }
    // A sack that is being emptied lies in both hands and tips over with them.
    if (this.sack && cargo === 'grainBag') {
      const tip = (1 - Math.cos(2 * Math.PI * this.clock / LOOPS.pour.sec)) * .5;
      const inv = Q[3].copy(this.hull.quaternion).invert();
      this.sack.position.set(0, 1.55 + .67 * tip, .85 + .34 * tip).divideScalar(this.root.scale.x).sub(this.hull.position).applyQuaternion(inv);
      this.sack.quaternion.copy(inv).multiply(Q[2].setFromEuler(EU.set(.09 + 1.94 * tip, 0, 0)));
      this.sack.scale.setScalar(1 / this.root.scale.x);
    }
    if (cargo === 'loaves' && this.sack) {
      if (task === 'lay') {
        this.sack.quaternion.copy(this.hull.quaternion).invert();
        this.sack.position.set(-0.26, 1.55, 0.66).divideScalar(this.root.scale.x).sub(this.hull.position).applyQuaternion(this.sack.quaternion);
      } else { this.sack.position.set(0, 1.14, 0.74); this.sack.quaternion.identity(); }
    }
    if (cargo === 'basket' && this.sack) this.sack.position.set(load ? 0 : -0.4, load ? 1.12 : 1.18, load ? 0.74 : 0.56);
    if (this.sack) this.sack.visible = !!cargo;
    if (this.hurt > 0) { this.root.position.x += this.back.x * this.hurt * 0.5; this.root.position.z += this.back.y * this.hurt * 0.5; }
    // Thrown over in the direction of the blow, in a low arc, then flat on the ground.
    if (this.fall >= 0) {
      if (!this.topple) { const h = this.root.rotation.y, f = this.back.x * Math.sin(h) + this.back.y * Math.cos(h), r = this.back.x * Math.cos(h) - this.back.y * Math.sin(h), l = Math.hypot(f, r); this.topple = l > 0.05 ? [f / l, r / l] : [-1, 0]; this.floor = this.root.position.y; }
      this.fall += dt; const k = Math.min(1, this.fall / 0.6), e = k * k * (2.2 - 1.2 * k), [f, r] = this.topple; this.root.rotation.x = f * e * 1.5; this.root.rotation.z = -r * e * 1.5; const bump = this.fall > 0.6 ? Math.max(0, 1 - (this.fall - 0.6) * 5) * Math.sin((this.fall - 0.6) * 16) * 0.12 : 0;
      this.root.position.x += this.back.x * dt * 3.4 * (1 - k); this.root.position.z += this.back.y * dt * 3.4 * (1 - k); this.root.position.y = this.floor + Math.sin(k * Math.PI) * 0.45 + k * 0.3 + bump - Math.max(0, this.fall - 2) * 1.6;
    }
  }
}
