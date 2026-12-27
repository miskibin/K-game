import * as THREE from 'three';
import { STORES, type Goods, type Side, type Stock, type Storehouse } from '../../../shared/types.ts';
import { kept } from '../../../shared/siege.ts';
import { C, Geo, WORN, rng, solidMat } from './geo.ts';
import { cloth, flag, gable, masonry } from './parts.ts';

/*
 * The houses for goods: a granary, a long storehouse for timber, stone and iron with a doorway on both sides, and an armoury.
 * The roof is a part of its own. It comes off a house of one's own that is not empty, so that everything in it can be seen from above.
 */
const FLOOR = 0.42, EAVE = 3.1, DEEP = 3.3;
const WIDE: Record<Storehouse, number> = { barn: 3.4, depot: 7.3, armory: 3.4 };
export const isStore = (k: string): k is Storehouse => (STORES as readonly string[]).includes(k);
/** The height of the eaves: a roof folds down to here while it comes off. */
export const EAVES = EAVE;
/** A yellow sheaf, tied in the middle: the sign of the granary. */
const sheaf = (g: Geo, x: number, y: number, z: number, k = 1) => { for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.13; g.box(0.07 * k, 1.05 * k, 0.07 * k, i % 2 ? '#e2b954' : '#f0cf72', x + a * 0.9 * k, y, z, [0, 0, -a * 1.5]); g.box(0.13 * k, 0.3 * k, 0.1 * k, '#f6dc8a', x + a * 1.75 * k, y + 0.6 * k, z, [0, 0, -a * 1.5]); } g.box(0.42 * k, 0.15 * k, 0.16 * k, '#a8452f', x, y - 0.06 * k, z); };
/** A stone footing, a floor of planks, posts, and walls low enough to look over. `gates` are the long sides with a doorway. */
function shell(g: Geo, r: () => number, w: number, wall: string[], post: string, gates: readonly number[], floor: [string, string]) {
  g.box(w * 2 + 0.5, 0.36, DEEP * 2 + 0.5, C.stoneDark, 0, 0.16, 0); const boards = Math.round(w * 2.4);
  const width = 2 * w / boards;
  for (let i = 0; i < boards; i++) {
    const x = -w + (i + 0.5) * width, joint = (i % 3 - 1) * 1.42;
    for (const [a, b] of [[-DEEP, joint], [joint, DEEP]]) {
      const l = x - width / 2 + 0.014, r = x + width / 2 - 0.014;
      // The stone base and sill hide the undersides of the planks.
      g.quad([l,FLOOR,a+.015], [l,FLOOR,b-.015], [r,FLOOR,b-.015], [r,FLOOR,a+.015], floor[(i + +(a === joint)) % 2]);
      for (const k of [-1, 1]) {
        const u = x + k * width * 0.3;
        g.tri([u - 0.018, FLOOR + 0.014, a + 0.21], [u, FLOOR + 0.014, b - 0.24], [u + 0.038, FLOOR + 0.014, a + 0.16], floor[0], k < 0 ? 0.62 : 1.25);
      }
    }
  }
  for (let i = 0; i < w * 3; i++) for (const k of [-1, 1]) if (r() > 0.25) g.box(0.6, 0.26, 0.2, r() > 0.5 ? C.stone : C.stoneLight, -w + i * 0.68 + 0.2, 0.18, k * (DEEP + 0.26), undefined, 0.08);
  const planks = (x: number, z: number, long: number, high: number, turn: number) => g.at(x, FLOOR, z, turn, () => { const n = Math.max(1, Math.round(long / 0.62)); for (let i = 0; i < n; i++) g.box(long / n - 0.03, high + (r() - 0.5) * 0.08, 0.14, wall[i % wall.length], -long / 2 + ((i + 0.5) * long) / n, high / 2, 0, undefined, 0.07); g.box(long, 0.16, 0.24, post, 0, high, 0); });
  for (const k of [-1, 1]) { planks(k * w, 0, DEEP * 2, 1.9, Math.PI / 2); const open = gates.includes(k) ? 1.8 : 0, high = k > 0 ? 0.95 : 1.9; if (open) for (const o of [-1, 1]) planks(o * (w + open) / 2, k * DEEP, w - open, high, 0); else planks(0, k * DEEP, w * 2, high, 0); }
  const spots = w > 5 ? [-w, -4.6, -1.8, 1.8, 4.6, w] : [-w, -1.8, 1.8, w];
  for (const x of spots) for (const z of [-DEEP, DEEP]) { g.box(0.3, EAVE - FLOOR, 0.3, post, x, (EAVE + FLOOR) / 2, z); g.box(0.46, 0.2, 0.46, C.stoneLight, x, FLOOR + 0.1, z); }
  for (const k of [-1, 1]) {
    // Braced panels with a continuous sill, visible even with the roof removed.
    g.at(k * w, FLOOR, 0, k * Math.PI / 2, () => {
      g.box(6.6, 0.16, 0.22, post, 0, 0.14, 0);
      for (let i = -1; i <= 1; i++) {
        g.box(0.17, 2.64, 0.24, post, i * 1.65, 1.32, 0);
        g.box(0.24, 0.27, 0.27, '#505263', i * 1.65, 1.78, 0);
      }
      for (let i = 0; i < 4; i++) g.box(0.15, 2.18, 0.19, post, (i - 1.5) * 1.65, 1, 0, [0, 0, i % 2 ? 0.74 : -0.74]);
      g.box(6.7, 0.18, 0.26, post, 0, 2.59, 0);
    });
    if (!gates.includes(k)) continue;
    for (let i = 0; i < 2; i++) for (let j = -1; j <= 1; j++)
      g.box(1.05 - i * 0.06, 0.18, 0.4, i ? C.stone : C.stoneLight, j * (1.09 - i * 0.06), 0.3 - i * 0.17, k * (DEEP + 0.44 + i * 0.32));
    for (const side of [-1, 1]) {
      const x = side * 1.8;
      g.box(0.44, 0.27, 0.44, post, x, 2.77, k * DEEP);
      g.box(0.19, 1.12, 0.22, post, x + side * 0.38, 2.54, k * DEEP, [0, 0, -side * 0.76]);
      for (const y of [0.94, 2.32]) {
        g.box(0.35, 0.2, 0.36, '#484451', x, y, k * DEEP);
        g.box(0.09, 0.09, 0.05, '#cd9f56', x, y, k * (DEEP + 0.19));
      }
    }
  }
  g.underLedge(0, EAVE, 1.5, 0.36);
}
export function storeGeo(side: Side, kind: Storehouse) {
  const g = new Geo(53), r = rng(16), s = WORN[side], w = WIDE[kind];
  if (kind === 'barn') { shell(g, r, w, ['#eadbb8', '#e0cfa8', '#f0e3c4'], C.timber, [1], ['#a07a52', '#8d6a46']); }
  else if (kind === 'depot') {
    shell(g, r, w, ['#8a6446', '#7e5b40', '#94704f'], C.timberDark, [-1, 1], ['#87643f', '#775636']);
    for (const k of [-1, 1]) {
      g.box(0.12, 0.7, DEEP * 1.5, C.timberDark, k * 1.75, FLOOR + 0.3, 0);
      for (const z of [-2.4, 0, 2.4]) g.box(0.24, 0.88, 0.21, C.timber, k * 1.75, FLOOR + 0.44, z);
      for (const x of [3.2, 5.94]) g.box(2.84, 0.14, 0.15, C.timberDark, k * x, 0.91, DEEP + 0.09, [0, 0, k * (x < 4 ? 0.29 : -0.29)]);
    }
    // Braced loading jib. The sling is empty so it never promises stock.
    g.at(w + 0.08, 0, DEEP + 0.35, 0, () => {
      g.box(0.3, 3.05, 0.3, C.timber, 0, 1.52, 0);
      g.box(0.23, 0.26, 1.95, C.timber, 0, 2.91, 0.65);
      g.box(0.17, 1.58, 0.17, C.timberDark, 0, 2.29, 0.54, [0.79, 0, 0]);
      for (const y of [0.32, 1.67, 2.7]) g.box(0.36, 0.16, 0.36, '#454751', 0, y, 0);
      g.cyl(0.25, 0.25, 0.3, 10, '#b88747', 0, 2.78, 1.38, [0, 0, Math.PI / 2]);
      for (const x of [-0.09, 0.09]) g.box(0.045, 1.08, 0.045, '#d8c49a', x, 2.2, 1.38);
      g.add(new THREE.TorusGeometry(0.16, 0.047, 4, 10), '#777882', 0, 1.56, 1.38);
    });
  }
  else {
    shell(g, r, w, [C.stone, C.stoneLight, '#8d90a0'], C.timberDark, [1], ['#8b8f9c', '#7d818f']); masonry(g, r, w * 2 + 0.3, DEEP * 2 + 0.3, 0.2, 1.7, 0);
    for (const k of [-1, 1]) g.at(k * 3.4, 0, 0, k * Math.PI / 2, () => {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) {
        const x = j - 2.5 + (i % 2 ? .18 : -.18), y = .68 + i * .45;
        const tone = [C.stone, C.stoneLight, '#8e8c92'][(i+j)%3];
        g.quad([x-.47,y-.21,.125],[x+.47,y-.21,.125],[x+.47,y+.19,.125],[x-.47,y+.19,.125],tone);
        g.quad([x-.47,y+.19,.125],[x+.47,y+.19,.125],[x+.47,y+.21,.066],[x-.47,y+.21,.066],tone,1.14);
      }
    });
    // Racks along the back wall wait for swords and bows.
    for (const y of [0.5, 1.35]) g.box(w * 2 - 0.6, 0.1, 0.12, '#6b4d38', 0, FLOOR + y, -DEEP + 0.4);
  }
  for (const k of [-1, 1]) g.at(k * (w > 5 ? 4.6 : 2.6), 2.6, DEEP + 0.18, 0, () => cloth(g, s, 0.62, 1.4)); return g.ground(0.66, 2.4);
}
/** A small, open-backed loft. A full house roof here would bury the sign under its overhang. */
function loft(g: Geo, barn: boolean, wall: string, tones: string[]) {
  g.box(1.86, 1.32, 1.9, wall, 0, 0, -0.95);
  g.tri([-0.94, 0.65, 0], [0.94, 0.65, 0], [0, 1.39, 0], wall);
  g.box(1.6, 1.15, 0.08, '#39261f', 0, -0.02, 0.04);
  g.box(2.07, 0.15, 0.3, '#906038', 0, -0.61, 0.08);
  for (const k of [-1, 1]) {
    g.box(0.14, 1.3, 0.19, C.timber, k * 0.84, 0, 0.06);
    g.box(1.55, 0.16, 2.26, C.timberDark, k * 0.58, 0.99, -0.81, [0, 0, -k * 0.62]);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
      // Top and drip edge only. The timber beneath closes the roof.
      const tone = tones[(i + j) % tones.length], z = .36 - j * .46;
      const x = .31 * i, y = 1.65 - .22 * i;
      const a = [k*x, y, z], b = [k*(x+.34), y-.19, z], c = [b[0], b[1], z-.45], d = [a[0], y, z-.45];
      const e = [b[0], b[1]-.12, z], f = [b[0], b[1]-.12, z-.45];
      if (k > 0) { g.quad(a,b,c,d,tone); g.quad(b,e,f,c,tone,.65); }
      else { g.quad(d,c,b,a,tone); g.quad(c,f,e,b,tone,.65); }
    }
    g.box(1.57, 0.14, 0.12, '#a76b3d', k * 0.6, 1.04, 0.36, [0, 0, -k * 0.62]);
  }
  if (barn) sheaf(g, 0, 0, 0.17, 0.79);
  else for (let i = -2; i <= 2; i++) g.box(0.105, 1.13, 0.1, '#ac8256', i * 0.31, 0, 0.13);
}
function buckler(g: Geo, s: typeof WORN[number]) {
  const face: [number, number, number] = [Math.PI / 2, 0, 0];
  for (const k of [-1, 1]) {
    const a = k * 0.79;
    const blade = (y: number, w: number, h: number, c: string) =>
      g.box(w, h, 0.1, c, -Math.sin(a) * y, Math.cos(a) * y * 0.84, -0.38 * y, [-0.57, 0, a]);
    blade(0.42, 0.18, 2.16, '#dde6ee');
    blade(-0.88, 0.13, 0.6, '#773923');
    blade(-0.71, 0.66, 0.13, C.gold);
    blade(-1.22, 0.23, 0.2, C.gold);
  }
  g.cyl(0.84, 0.84, 0.24, 16, C.timberDark, 0, 0, 0.11, face);
  g.cyl(0.81, 0.81, 0.12, 16, s.trim, 0, 0, 0.25, face);
  g.cyl(0.69, 0.69, 0.08, 16, s.main, 0, 0, 0.34, face);
  for (const a of [0, Math.PI / 2]) g.box(0.13, 1.43, 0.05, s.trim, 0, 0, 0.39, [0, 0, a]);
  g.cyl(0.23, 0.31, 0.13, 8, '#505262', 0, 0, 0.47, face);
  g.ball(0.21, '#d6dbe6', 0, 0, 0.53);
}
export function storeRoof(side: Side, kind: Storehouse) {
  const g = new Geo(57), r = rng(18), s = WORN[side], w = WIDE[kind], d = DEEP - 0.1;
  const barn = kind === 'barn', depot = kind === 'depot', rise = barn ? 3.1 : depot ? 2.6 : 2.2;
  const wall = barn ? '#eadbb8' : depot ? '#7e5b40' : C.stoneLight;
  const tones = barn ? ['#d3a04d', '#c18637', '#e3b764', '#c49243'] : depot
    ? ['#616f88', '#4b596d', '#778298', '#526577'] : ['#a8492f', '#893120', '#b75a3c', '#ce6a41'];
  for (const k of [-1, 1]) {
    g.box(w * 2 + 0.3, 0.28, 0.32, C.timber, 0, EAVE - 0.06, k * DEEP);
    g.at(0, 0, 0, (k * Math.PI) / 2, () => {
      g.tri([-d, EAVE, w], [d, EAVE, w], [0, EAVE + rise, w], wall);
      g.box(2 * d, 0.18, 0.18, C.timberDark, 0, EAVE, w + 0.05);
      for (let i = -2; i <= 2; i++) {
        const h = rise * (1 - Math.abs(i) / 3);
        g.box(0.15, h, 0.18, C.timber, i * d / 3, EAVE + h / 2, w + 0.05);
      }
      g.box(d, 0.18, 0.16, C.timber, 0, EAVE + rise * 0.45, w + 0.1);
      g.box(1.5, 0.78, 0.16, '#39261f', 0, EAVE + 0.68, w + 0.15);
      for (let i = -1; i <= 1; i++) g.box(1.54, 0.12, 0.14, '#aa7950', 0, EAVE + 0.68 + i * 0.24, w + 0.26, [-0.38, 0, 0]);
    });
  }
  gable(g, r, w, d, EAVE, rise, tones, barn, 0, depot ? 24 : 14);
  if (barn || depot) {
    for (const k of [-1, 1]) for (const x of barn ? [0] : [-3.92, 3.92])
      g.at(x, EAVE + 0.64, k * 3.83, k > 0 ? 0 : Math.PI, () => loft(g, barn, wall, tones));
  } else {
    g.at(0, EAVE + rise, 0, 0, () => flag(g, 2.2, s.main, s.trim, 1.7));
    g.at(0, EAVE + 0.64, 3.64, 0, () => buckler(g, s));
  }
  return g.ground(0.8, 6);
}

type Make = (g: Geo, step: () => void) => void;
interface Pile { home: Storehouse; full: number; /** One piece for one thing, as with shields. */ each?: boolean; make: Make }
const crate = (g: Geo, x: number, y: number, z: number) => { g.box(1.12, 0.1, 0.8, '#b98f5c', x, y, z); for (const k of [-1, 1]) { g.box(1.12, 0.3, 0.07, '#a87c4a', x, y + 0.15, z + k * 0.38); g.box(0.07, 0.3, 0.8, '#a87c4a', x + k * 0.55, y + 0.15, z); } };
const sack = (g: Geo, x: number, y: number, z: number, a: number, cloth: string) => g.at(x, y, z, a, () => { g.loft([[0, 0, 0, 0.34], [0, 0.32, 0, 0.42], [0, 0.66, 0, 0.28], [0, 0.78, 0, 0.14], [0, 0.92, 0, 0.22]], 8, cloth); g.cyl(0.18, 0.18, 0.08, 7, '#a0713f', 0, 0.76, 0); });
const keg = (g: Geo, x: number, z: number) => { g.loft([[x, FLOOR, z, 0.36], [x, FLOOR + 0.5, z, 0.45], [x, FLOOR + 1, z, 0.36]], 10, '#a36639'); for (const y of [0.2, 0.78]) g.cyl(0.43, 0.43, 0.07, 10, '#4a4d5a', x, FLOOR + y, z); g.cyl(0.33, 0.33, 0.04, 10, '#c38b50', x, FLOOR + 1, z); };
/** The goods, piece by piece. The storehouse keeps the lane between its two doorways free. */
const PILES: Partial<Record<Goods, Pile>> = {
  food: { home: 'barn', full: 300, make: (g, step) => { let n = 0; for (const [y, xs, zs] of [[0, [-2.6, -1.75, -0.9], [-2.5, -1.6, -0.7, 0.2]], [0.5, [-2.2, -1.35], [-2.1, -1.2, -0.3]], [0.95, [-1.8], [-1.7, -0.8]]] as const) for (const z of zs) for (const x of xs) { g.lump(0.66, ['#e6bd58', '#f0cb6c', '#dcb04c'][n % 3], x, FLOOR + 0.25 + y, z, 0.12, 1, 0.66); if (n % 4 === 3) sheaf(g, x, FLOOR + 0.85 + y, z + 0.25, 0.65); n++; step(); } } },
  ale: { home: 'barn', full: 40, make: (g, step) => { for (const [x, z] of [[-2.75, 1.45], [-2.75, 2.45], [-1.8, 1.45], [-1.8, 2.45]]) { keg(g, x, z); step(); } } },
  flour: { home: 'barn', full: 90, make: (g, step) => { for (let y = 0; y < 2; y++) for (let i = 0; i < 3 - y; i++) for (let q = 0; q < 2 - y; q++) { sack(g, 1.05 + i * 0.85 + y * 0.4, FLOOR + y * 0.68, -2.6 + q * 0.85 + y * 0.4, i + q, '#f6f1e6'); step(); } } },
  bread: { home: 'barn', full: 160, make: (g, step) => { let k = 0; for (const y of [0, 0.42]) for (const z of [-0.9, -0.03]) for (let i = 0; i < 2; i++) { const x = 1.35 + i * 1.22; crate(g, x, FLOOR + 0.05 + y, z); for (let q = 0; q < 6; q++) g.lump(0.22, ['#d0893c', '#c47a30', '#e0a255'][k++ % 3], x + ((q % 3) - 1) * 0.35, FLOOR + 0.3 + y, z + (q < 3 ? -0.17 : 0.18), 0.06, 1, 0.75); step(); } } },
  apples: { home: 'barn', full: 90, make: (g, step) => { let k = 0; for (const y of [0, 0.42]) for (let i = 0; i < 2; i++) { const x = 1.35 + i * 1.22; crate(g, x, FLOOR + 0.05 + y, 0.9); for (let q = 0; q < 8; q++) g.ball(0.17, ['#c8402f', '#d8582f', '#9dbb3c'][k++ % 3], x + ((q % 4) - 1.5) * 0.26, FLOOR + 0.3 + y, 0.9 + (q < 4 ? -0.17 : 0.17), 1); step(); } } },
  hops: { home: 'barn', full: 40, make: (g, step) => { for (let i = 0; i < 3; i++) { sack(g, [2.1, 2.9, 2.9][i], FLOOR, [1.85, 1.75, 2.6][i], i, '#a9bd62'); step(); } } },
  wood: { home: 'depot', full: 360, make: (g, step) => { let n = 0; const log = (x: number, y: number, z: number) => { g.cyl(0.27, 0.27, 2.9, 8, n++ % 3 ? '#8a6343' : '#7a553c', x, y, z, [Math.PI / 2, 0, 0]); for (const k of [-1, 1]) { g.cyl(0.21, 0.21, 0.04, 8, '#e0bd8c', x, y, z + k * 1.46, [Math.PI / 2, 0, 0]); g.cyl(0.1, 0.1, 0.05, 7, '#c2966a', x, y, z + k * 1.47, [Math.PI / 2, 0, 0]); } }; for (let y = 0; y < 4; y++) for (let i = 0; i < 8 - y; i++) { log(-6.7 + i * 0.57 + y * 0.285, FLOOR + 0.28 + y * 0.48, -1.45); step(); } for (let y = 0; y < 3; y++) for (let i = 0; i < 8 - y; i++) { log(-6.7 + i * 0.57 + y * 0.285, FLOOR + 0.28 + y * 0.48, 1.6); step(); } } },
  stone: { home: 'depot', full: 180, make: (g, step) => { let n = 0; for (let y = 0; y < 3; y++) for (let q = 0; q < 4 - y; q++) for (let i = 0; i < 6; i++) { g.box(0.72, 0.5, 0.64, ['#a8abb8', '#bcbec9', '#9195a4', '#b1b4c0'][n % 4], 2.5 + i * 0.77, FLOOR + 0.26 + y * 0.52, -2.75 + q * 0.7 + y * 0.35, [0, (((n * 7) % 5) - 2) * 0.03, 0], 0.07); n++; step(); } } },
  iron: { home: 'depot', full: 60, make: (g, step) => { let n = 0; for (const [y, xs, zs] of [[0, [2.5, 3.15, 3.8, 4.45, 5.1], [1.1, 1.75, 2.4]], [0.36, [2.8, 3.45, 4.1, 4.75], [1.4, 2.05]]] as const) for (const z of zs) for (const x of xs) { g.lump(0.36, ['#a4553a', '#8a4632', '#b8694a', '#6f6a78'][n % 4], x, FLOOR + 0.22 + y, z, 0.2, 1, 0.85); g.box(0.16, 0.08, 0.1, '#e3e6f0', x, FLOOR + 0.52 + y, z + 0.08, [0.4, n, 0.3]); n++; step(); } } },
  arms: { home: 'armory', full: 16, each: true, make: (g, step) => { for (let i = 0; i < 16; i++) { const x = -2.85 + i * 0.38; if (i % 3 === 2) { g.cyl(0.045, 0.045, 2.5, 6, '#8a6343', x, FLOOR + 1.25, -2.7, [-0.12, 0, 0]); g.loft([[x, FLOOR + 2.4, -2.84, 0.05], [x, FLOOR + 2.6, -2.86, 0.13, 0.05], [x, FLOOR + 3, -2.91, 0.01]], 6, '#d8deea'); } else { g.box(0.17, 1.35, 0.06, '#d8deea', x, FLOOR + 0.72, -2.68, [-0.1, 0, 0]); g.box(0.46, 0.1, 0.12, '#d2a03c', x, FLOOR + 1.42, -2.75); g.cyl(0.055, 0.055, 0.34, 6, '#5b3d2f', x, FLOOR + 1.63, -2.77); g.ball(0.09, '#d2a03c', x, FLOOR + 1.84, -2.79, 1); } step(); } } },
  bows: { home: 'armory', full: 12, each: true, make: (g, step) => { g.box(0.1, 0.1, 4.6, '#6b4d38', -2.95, FLOOR + 1.3, -0.1); for (let i = 0; i < 12; i++) { const z = -2 + i * 0.36; g.loft([[-2.75, FLOOR + 0.15, z, 0.04], [-2.45, FLOOR + 0.5, z, 0.06], [-2.35, FLOOR + 0.95, z, 0.07], [-2.45, FLOOR + 1.4, z, 0.06], [-2.75, FLOOR + 1.75, z, 0.04]], 6, i % 2 ? '#a5672f' : '#8a5226'); g.box(0.02, 1.6, 0.02, '#f0e6cc', -2.75, FLOOR + 0.95, z); step(); } } },
  shields: { home: 'armory', full: 12, each: true, make: (g, step) => { for (let i = 0; i < 12; i++) { const x = -1.45 + (i % 6) * 0.3, z = i < 6 ? -0.9 : 0.75; g.at(x, FLOOR + 0.62, z, Math.PI / 2, () => { g.cyl(0.6, 0.6, 0.1, 14, '#5b3d2f', 0, 0, 0, [Math.PI / 2 - 0.16, 0, 0]); g.cyl(0.52, 0.52, 0.14, 14, i % 2 ? '#b5472f' : '#e0c06a', 0, 0, 0, [Math.PI / 2 - 0.16, 0, 0]); g.ball(0.15, '#cfd6e4', 0, 0, 0.1, 1); }); step(); } } },
  armor: { home: 'armory', full: 8, each: true, make: (g, step) => { for (let i = 0; i < 8; i++) { const x = 1.35 + (i % 2) * 1.05, z = -1.9 + Math.floor(i / 2) * 0.85; g.box(0.1, 1.2, 0.1, '#6b4d38', x, FLOOR + 0.6, z); g.box(0.5, 0.08, 0.5, '#6b4d38', x, FLOOR + 0.04, z); g.loft([[x, FLOOR + 0.62, z, 0.3, 0.2], [x, FLOOR + 0.9, z, 0.27, 0.2], [x, FLOOR + 1.3, z, 0.4, 0.26], [x, FLOOR + 1.5, z, 0.2, 0.16]], 9, '#c3cad8'); g.box(0.62, 0.08, 0.44, '#8a6343', x, FLOOR + 0.8, z); g.ball(0.2, '#d8deea', x, FLOOR + 1.72, z, 1); g.box(0.26, 0.06, 0.1, '#3a3038', x, FLOOR + 1.7, z + 0.16); step(); } } },
  gears: { home: 'armory', full: 4, each: true, make: (g, step) => { for (let i = 0; i < 4; i++) { const x = 1.5 + (i % 2) * 1.15, y = FLOOR + 0.12 + Math.floor(i / 2) * 0.26, z = 2.2; g.cyl(0.5, 0.5, 0.2, 12, '#8a6343', x, y, z); for (let k = 0; k < 8; k++) g.box(0.2, 0.2, 0.2, '#a87c4a', x + Math.cos(k * 0.785) * 0.55, y, z + Math.sin(k * 0.785) * 0.55, [0, -k * 0.785, 0]); g.cyl(0.16, 0.16, 0.26, 8, '#4a4d5a', x, y, z); step(); } } },
};
interface Heap { m: THREE.Mesh; marks: number[]; pile: Pile; shown: number; want: number; t: number }
interface House { kind: string; side: Side; built: number; at: THREE.Object3D; open(bare: boolean): void }
/** Only the own houses show what is in them. All others keep their roofs, because stocks are a secret. */
export class Stores {
  readonly group = new THREE.Group(); private heaps = new Map<Goods, Heap>(); private yards = Object.fromEntries(STORES.map((k) => [k, new THREE.Group()])) as Record<Storehouse, THREE.Group>;
  constructor() {
    const mat = solidMat(); for (const k of STORES) this.group.add(this.yards[k]);
    for (const [k, pile] of Object.entries(PILES) as [Goods, Pile][]) {
      const g = new Geo(70), marks = [0]; pile.make(g, () => marks.push(g.pos.length / 3)); const m = new THREE.Mesh(g.build(), mat); m.castShadow = m.receiveShadow = true; m.visible = false; m.geometry.setDrawRange(0, 0); this.yards[pile.home].add(m); this.heaps.set(k, { m, marks, pile, shown: 0, want: 0, t: 0 });
    }
    this.reset();
  }
  reset() { for (const h of this.heaps.values()) { h.want = h.shown = 0; h.m.visible = false; } for (const k of STORES) this.yards[k].visible = false; }
  /** What the owner has right now, and the houses he has it in. */
  set(side: Side, s: Stock, houses: Iterable<House>) {
    const mine = new Map<string, House>(); for (const h of houses) if (h.side === side && h.built >= 1 && isStore(h.kind)) mine.set(h.kind, h);
    for (const k of STORES) { const h = mine.get(k); this.yards[k].visible = !!h; if (!h) continue; this.yards[k].position.copy(h.at.position); h.open(kept(k, mine.has('armory')).some((q) => (s[q] ?? 0) >= 1)); }
    for (const [k, h] of this.heaps) { const n = s[k] ?? 0, all = h.marks.length - 1; h.want = n < 1 || !mine.has(h.pile.home) ? 0 : h.pile.each ? Math.min(all, Math.floor(n)) : Math.max(1, Math.min(all, Math.round(all * Math.sqrt(n / h.pile.full)))); }
  }
  update(dt: number) {
    // Pieces come and go one after another.
    for (const h of this.heaps.values()) { if (h.shown === h.want || (h.t -= dt) > 0) continue; h.t = 0.09; h.shown += Math.sign(h.want - h.shown); h.m.visible = h.shown > 0; h.m.geometry.setDrawRange(0, h.marks[h.shown]); }
  }
}
