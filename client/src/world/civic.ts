import { height } from './terrain.ts';
import { keepSpire } from './roofs.ts';
import type { FieldStyle } from './fields.ts';
import * as THREE from 'three';
import type { Side } from '../../../shared/types.ts';
import { CASTLE_SCALE, CASTLES } from '../../../shared/map.ts';
import { C, Geo, ROOF, WORN, rng, solidMat } from './geo.ts';
import { gable, pane, flag, ivy, cloth, door, furrow } from './parts.ts';
import type { Moving } from './strong.ts';

const oak = '#825137',
  dark = '#50312a',
  hay = '#e2af62',
  milk = '#ffe8b5',
  brass = '#ebac44',
  hoop = '#484052';
const red = ['#b14734', '#cb6340', '#a54434', '#de7851'];
const slate = ['#3d5966', '#557581', '#496676', '#527d84'];
const half = Math.PI / 2;

function keg(g: Geo, x: number, y: number, z: number, size = 1) {
  g.at(
    x,
    y,
    z,
    0,
    () => {
      g.loft(
        [
          [0, 0, 0, 0.46],
          [0, 0.65, 0, 0.56],
          [0, 1.3, 0, 0.46],
        ],
        10,
        '#a36639',
        undefined,
        0.18
      );
      for (const h of [0.16, 0.65, 1.14]) g.band(h === 0.65 ? 0.57 : 0.51, 0.09, 10, hoop, 0, h, 0);
      g.cyl(0.42, 0.42, 0.04, 10, '#c38b50', 0, 1.3, 0);
      g.cyl(0.075, 0.075, 0.05, 6, dark, 0.24, 1.33, 0);
    },
    size
  );
}
function fruit(g: Geo, x: number, y: number, z: number, tone: string) {
  g.lump(0.16, tone, x, y, z, 0.04, 0, 1.05);
  // Two folds catch the light along the midrib of each leaf.
  const a = [x, y+.14, z], b = [x+.17, y+.23, z-.045];
  g.tri(a,b,[x+.06,y+.17,z-.091],'#548137');
  g.tri(a,[x+.117,y+.18,z+.043],b,'#97b442');
}
export function crate(g: Geo, x: number, y: number, z: number, tone: string) {
  g.at(x, y, z, 0, () => {
    g.box(1.3, 0.32, 0.78, dark, 0, 0.16, 0);
    for (const k of [-1, 1]) {
      for (const h of [0.12, 0.34]) g.box(1.36, 0.18, 0.08, '#bc8248', 0, h, k * 0.4);
      g.box(0.09, 0.46, 0.88, oak, k * 0.65, 0.23, 0);
    }
    for (let i = 0; i < 8; i++) fruit(g, ((i % 4) - 1.5) * 0.31, 0.45 + (i % 3) * 0.035, i < 4 ? -0.16 : 0.16, tone);
  });
}
function lamp(g: Geo, x: number, y: number, z: number) {
  g.cyl(0.17, 0.17, 0.46, 6, '#ffb439', x, y, z);
  for (const k of [-1, 1]) g.cyl(0.11, 0.25, 0.16, 6, dark, x, y + k * 0.24, z);
  g.cyl(0.03, 0.03, 0.35, 5, hoop, x, y + 0.48, z);
}
export function garden(side: Side, hops: boolean, style: FieldStyle = 'single') {
  const joined = style !== 'single';
  const g = new Geo(722),
    r = rng(60);
  if (!joined) for (const sign of [-1, 1]) {
    g.at(sign * 5.45, 0, 0, half, () => {
      for (let j = -2; j <= 2; j++) g.box(0.19, 1.32, 0.19, oak, j * 2.6, 0.55, 0, [0, 0, 0.08 * r()]);
      for (const h of [0.43, 0.92]) g.box(10.6, 0.16, 0.12, '#b48456', 0, h, 0);
    });
    for (const h of [0.43, 0.92]) g.box(3.9, 0.15, 0.13, oak, sign * 3.48, h, 5.25);
    for (const x of [1.6, 5.3]) g.box(0.2, 1.25, 0.2, oak, sign * x, 0.53, 5.25);
  }
  if (style !== 'rows') g.at(joined ? -5.84 : -5.4, 1.15, joined ? 5.84 : 5.2, 0.25, () => flag(g, 1.9, WORN[side].main, milk, 1.4));
  for (const z of style === 'rows' ? [-3.65, 0.35, 4.35] : joined ? [-3.65, 0.35] : [-3.35, 0.65]) {
    if (hops) {
      g.box(joined ? 12 : 9.8, 0.18, 0.17, oak, 0, 4.52, z);
      for (const dz of [-0.32, 0.32]) furrow(g, rng(dz < 0 ? 39 : 413), joined ? -5.8 : -5, joined ? 5.8 : 5, z + dz, 0.48, '#977049', 0.115);
      for (const x of joined ? [-5.62, 0, 5.62] : [-4.7, 0, 4.7]) {
        g.cyl(0.095, 0.16, 4.8, 6, oak, x, 2.26, z);
        g.box(0.13, 1.45, 0.14, oak, x + Math.sign(-x || 1) * 0.52, 4, z, [0, 0, Math.sign(x || -1) * 0.78]);
        g.cyl(0.16, 0.16, 0.2, 6, hay, x, 4.52, z);
      }
      for (let n = joined ? -1 : 0; n < (joined ? 9 : 8); n++) {
        const x = (n - 3.5) * (joined ? 1.2 : 1.13);
        g.cyl(0.025, 0.025, 4.25, 4, hay, x, 2.36, z);
        for (let i = 0; i < 10; i++) {
          const a = 2.2 * i + n,
            y = 0.5 + i * 0.41;
          g.lump(
            0.36 + 0.18 * r(),
            ['#516d30', '#759337', '#a7bc48'][Math.floor(i / 4)],
            x + 0.21 * Math.cos(a),
            y,
            z + 0.19 * Math.sin(a),
            0.24,
            0,
            0.95, 0.12, true
          );
          if (i % 3 === 0) {
            const u = x + 0.16 * Math.cos(a);
            g.lump(0.15, '#c6ce50', u, y-.09, z+.43, .14, 0, 1.46, .14, true);
            for (const k of [-1, 1])
              g.tri([u-.09, y+.1*k, z+.55], [u+.045, y-.13+.1*k, z+.58], [u+.135, y+.08+.1*k, z+.49], k < 0 ? '#e5e784' : '#9fb739');
          }
        }
      }
    } else
      for (const x of joined ? [-4, 0, 4] : [-3.6, 0, 3.6]) {
        const h = 3.12 + r() * 0.6;
        g.loft(
          [
            [x, 0, z, 0.47],
            [x - 0.15, 1, z, 0.23],
            [x + 0.12, h, z, 0.14],
          ],
          7,
          oak
        );
        for (let i = 0; i < 5; i++) {
          const a = i * 1.257,
            dx = Math.sin(a),
            dz = Math.cos(a);
          g.loft(
            [
              [x, 1.36, z, 0.16],
              [x + dx * 0.92, h - 0.4, z + dz * 0.92, 0.07],
            ],
            5,
            oak
          );
          g.lump(0.86 + r() * 0.22, i % 2 ? '#7b9b36' : '#628432', x + dx * 0.87, h - 0.38, z + dz * 0.87, 0.14, 1, 0.95, 0.12, true);
          for (let j = 0; j < 2; j++)
            fruit(g, x + dx * 1.7 + dz * (j - 0.5) * 0.66, h - 0.8 + j * 0.56, z + dz * 1.7 - dx * (j - 0.5) * 0.66, j ? '#ee5028' : '#c02922');
        }
        g.lump(1.23, '#96ae3e', x, h + 0.33, z, 0.18, 1, 0.9, 0.13, true);
        for (let i = 0; i < 5; i++) fruit(g, x + Math.sin(i * 1.31) * 1.03, h + 0.95, z + Math.cos(i * 1.31) * 1.03, '#f0371a');
        g.lump(0.69, '#547533', x, 0.15, z, 0.26, 0, 0.54);
        for (let i = 0; i < 3; i++) fruit(g, x + 0.86 * Math.cos(i * 2.2), 0.202, z + 0.9 * Math.sin(i * 2.2), '#e54a23');
      }
  }
  if (style === 'rows') return g.ground(0.7, 3);
  for (let i = 0; i < 38; i++) {
    const x = (r() - 0.5) * 10,
      z = 3.7 + r() * 1.25;
    if (Math.abs(x) < 1.6) continue;
    for (let k = -1; k <= 1; k++)
      g.tri([x-.09,.06,z+.035*k],[x+.09,.07,z-.05*k],[x+.22*k,.38-.04*k*k,z-.14*k], k ? '#638037' : '#95ae4a');
    g.ball(0.09, i % 2 ? milk : '#f2b642', x, 0.37, z);
  }
  for (const x of [2.67, 4.2]) crate(g, x, 0.045, 4.1, hops ? '#b4ce4b' : '#db3524');
  if (hops) {
    // Drying frame with loose cones and hop sacks.
    for (const x of [-4.6, -2.14]) for (const z of [3.47, 4.52]) g.box(0.12, 1.33, 0.12, oak, x, 0.73, z);
    for (const z of [3.43, 4.53]) g.box(2.72, 0.25, 0.13, oak, -3.37, 1.34, z);
    for (let i = 0; i < 9; i++) {
      const x = -4.53 + i * 0.29;
      g.box(0.26, 0.12, 1.14, hay, x, 1.19, 3.98);
      for (let j = 0; j < 4; j++) g.lump(0.163, j % 2 ? '#92ac40' : '#c3d157', x, 1.41, 3.61 + j * 0.24, 0.14, 0);
    }
    for (const x of [-3.88, -2.78])
      g.loft(
        [
          [x, 0.03, 2.77, 0.43],
          [x, 0.64, 2.77, 0.51],
          [x, 1.3, 2.77, 0.19],
          [x, 1.5, 2.77, 0.31],
        ],
        8,
        '#efd8ab'
      );
  } else
    g.at(-3.55, 0.03, 3.12, 0, () => {
      for (const x of [-0.42, 0.42]) g.box(0.1, 3.74, 0.11, oak, x, 1.76, -0.55, [-0.32, 0, 0]);
      for (let j = 1; j <= 7; j++) g.box(0.95, 0.09, 0.13, hay, 0, j * 0.44, -j * 0.145);
    });
  return g.ground(0.7, 3);
}

function lodge(g: Geo, side: Side, w: number, d: number, h: number, inn: boolean) {
  const s = WORN[side],
    r = rng(94);
  g.box(w * 2 + 0.28, 0.97, d * 2 + 0.28, C.stoneDark, 0, 0.34, 0);
  g.box(w * 2, h - 0.72, d * 2, inn ? '#ffdea6' : '#e9c790', 0, (h + 0.72) / 2, 0);
  for (const k of [-1, 1]) {
    g.at(0, 0, 0, k * half, () => {
      g.tri([-d, h, w], [d, h, w], [0, h + 2.35, w], milk);
      g.box(0.2, 2.3, 0.2, oak, 0, h + 1.1, w);
      for (const y of [0.86, h]) g.box(2 * d, 0.21, 0.17, dark, 0, y, w);
      g.at(0, 2.42, w, 0, () => pane(g, g, r, s.main, false));
    });
    for (const x of [-w, 0, w]) g.box(0.22, h, 0.22, dark, x, h / 2, k * d);
    for (const y of [0.84, h, ...(inn ? [3.16] : [])]) g.box(2 * w + 0.2, 0.22, 0.21, dark, 0, y, k * d);
    for (const x of [-w * 0.5, w * 0.5]) {
      g.at(x, inn ? 4.25 : 2.27, k * d, k > 0 ? 0 : Math.PI, () => pane(g, g, r, s.main, inn));
      if (inn) for (const b of [-1, 1]) g.box(0.15, 2.05, 0.17, oak, x + b * 1.24, 4.27, k * d, [0, 0, -b * 0.48]);
    }
  }
  gable(g, r, w, d, h, 2.45, inn ? red : slate, false);
  g.at(inn ? -0.52 : -0.91, 0.31, d + 0.11, 0, () => door(g, 1.48, 2.38, s.cloak));
  g.box(1.94, 0.36, 0.56, C.stoneLight, inn ? -0.52 : -0.91, 0.17, d + 0.34);
  ivy(g, r, -w + 0.25, h - 0.22, d + 0.15, 1.05, 2.2);
}
function brewery(side: Side) {
  const g = new Geo(732);
  g.at(-0.77, 0, -1.62, 0, () => lodge(g, side, 2.36, 1.54, 3.62, false));
  // Copper kettle and swan neck rising above the slate roof.
  g.at(1.98, 0, -1.05, 0, () => {
    g.cyl(1.36, 1.52, 1.28, 12, '#90432e', 0, 0.61, 0);
    g.loft(
      [
        [0, 1.1, 0, 1.19],
        [0, 1.8, 0, 1.49],
        [0, 4.6, 0, 1.49],
        [0, 5.45, 0, 1.38],
        [0, 6.12, 0, 0.78],
        [0, 6.5, 0, 0.36],
        [0, 7.48, 0, 0.35],
      ],
      14,
      '#c66a33',
      undefined,
      0.095
    );
    for (const y of [1.86, 4.43, 5.06]) g.cyl(1.535, 1.535, 0.15, 14, y === 4.43 ? brass : dark, 0, y, 0);
    for (let i = 0; i < 14; i++) g.at(0, 0, 0, i * Math.PI / 7, () => {
      g.box(0.043, 2.4, 0.046, '#924425', 0, 3.16, 1.49);
      for (const y of [2.03,4.27]) g.box(0.086, 0.087, 0.077, brass, 0, y, 1.52);
    });
    for (const y of [2.99, 3.09]) g.cyl(1.52, 1.52, 0.065, 14, y < 3 ? dark : brass, 0, y, 0);
    g.cyl(0.58, 0.58, 0.14, 10, hoop, 0, 7.41, 0);
    g.cone(0.78, 0.74, 10, '#4e8d80', 0, 7.94, 0);
    g.ball(0.13, brass, 0, 8.35, 0);
    g.cyl(0.14, 0.14, 1.65, 7, brass, 0, 2.13, 1.98, [half, 0, 0]);
    g.cyl(0.16, 0.16, 0.46, 7, brass, 0, 1.96, 2.76);
    g.cyl(0.98, 1.06, 1.2, 12, oak, 0, 0.59, 3.21);
    for (const y of [0.31, 1.14]) g.cyl(1.08, 1.08, 0.12, 12, hoop, 0, y, 3.21);
    g.cyl(0.97, 0.97, 0.05, 12, '#f6b338', 0, 1.21, 3.21);
  });
  for (const x of [-3, -1.87]) keg(g, x, 0.025, 2.83);
  keg(g, -2.46, 1.29, 2.83, 0.77);
  g.at(-2.7, 5, -1.63, 0, () => flag(g, 2.82, WORN[side].main, milk));
  return g.ground();
}
function tankard(g: Geo, x: number, y: number, z: number) {
  g.cyl(0.145, 0.13, 0.32, 8, '#ce7f29', x, y + 0.16, z);
  g.add(new THREE.TorusGeometry(0.09, 0.027, 4, 8), brass, x + 0.14, y + 0.17, z);
  g.lump(0.16, milk, x, y + 0.33, z, 0.1, 0, 0.45);
}
function inn(side: Side) {
  const g = new Geo(971);
  g.at(-0.66, 0, -1.34, 0, () => lodge(g, side, 3.97, 1.8, 5.52, true));
  // Projecting dormer above the door.
  g.at(-1.04, 5.25, 0.04, 0, () => {
    g.box(1.84, 1.7, 2.42, '#ffdea6', 0, 0.76, 0);
    for (const k of [-1, 1]) g.at(0, 0, 0, k * half, () => g.tri([-1.21, 1.61, 0.92], [1.21, 1.61, 0.92], [0, 2.91, 0.92], milk));
    gable(g, rng(777), 0.92, 1.21, 1.6, 1.28, slate, false);
    g.at(0, 0.82, 1.22, 0, () => pane(g, g, rng(19), WORN[side].main, false), 0.8);
  });
  g.box(0.91, 4.48, 0.93, '#9b5039', 1.64, 6.52, -2.35);
  for (const y of [8.44, 8.79]) g.box(1.16, 0.19, 1.18, dark, 1.64, y, -2.35);
  g.box(0.19, 0.17, 2.34, dark, 3.12, 4.5, 1.6);
  g.box(0.15, 1.6, 0.15, oak, 3.12, 4, 1.32, [0.87, 0, 0]);
  g.at(3.68, 0, -0.8, 0, () => {
    for (const x of [0, 1.18]) keg(g, x, 0.025, 0);
    keg(g, 0.59, 1.3, 0, 0.85);
  });
  g.at(-3.35, 0, 2.23, 0, () => {
    for (const x of [-1, 1]) g.box(0.21, 1.12, 0.78, oak, x, 0.54, 0);
    for (const z of [-0.32, 0, 0.32]) g.box(2.94, 0.13, 0.31, '#af7849', 0, 1.13, z);
    for (const x of [-0.92, 0.1, 0.79]) tankard(g, x, 1.2, 0.04);
    for (const x of [-1, 1]) g.cyl(0.35, 0.38, 0.72, 8, oak, x, 0.365, 1.01);
  });
  for (const x of [-2.26, 0.34]) lamp(g, x, 2.42, 0.8);
  g.at(-4.42, 5.94, -1.4, 0, () => flag(g, 3.8, WORN[side].main, milk, 2.1));
  g.at(1.73, 1.18, 3.07, 0, () => {
    g.box(2.38, 1.18, 0.76, oak, 0, -0.59, 0);
    for (let i = -3; i <= 3; i++) g.box(0.317, 1.08, 0.065, i % 2 ? '#ba7d42' : '#9d592f', i * 0.333, -0.6, 0.39);
    for (const y of [-0.19, -1.03]) g.box(2.44, 0.115, 0.11, dark, 0, y, 0.42);
    for (const x of [-1.1, 1.1]) {
      g.box(0.15, 1.15, 0.13, dark, x, -0.59, 0.44);
      for (const y of [-0.19, -1.03]) g.ball(0.054, brass, x, y, 0.5);
    }
    g.box(2.55, 0.15, 0.85, hay);
    for (const x of [-0.9, -0.35, 0.32]) tankard(g, x, 0.08, 0);
  });
  return g.ground();
}
function stall(g: Geo, col: string, fruitColor: string) {
  for (const x of [-2, 2]) for (const z of [-1.25, 1.25]) g.box(0.14, 3.24, 0.14, oak, x, 1.66, z);
  g.box(4.39, 0.14, 0.15, dark, 0, 3.85, 0);
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.63,
      tone = i % 2 ? col : milk;
    for (const k of [-1, 1]) {
      g.box(0.639, 0.1, 1.87, tone, x, 3.43, k * 0.79, [k * 0.53, 0, 0]);
      g.box(0.628, 0.28, 0.11, tone, x, 2.87, k * 1.58);
      // A scalloped cloth hem with a woven border.
      for (let j = -2; j < 2; j++) {
        const hem = (i: number, dy: number) => [x + k*i*.157, 2.49+.056*i*i+dy, k*1.643];
        g.quad(hem(j,0),hem(j+1,0),hem(j+1,.065),hem(j,.065),tone,.65);
        g.quad(hem(j,.065),hem(j+1,.065),[hem(j+1,0)[0],2.96,k*1.643],[hem(j,0)[0],2.96,k*1.643],tone);
      }
    }
  }
  g.box(4.16, 1.04, 0.86, oak, 0, 0.52, 1.03);
  for (let i = -5; i <= 5; i++) {
    const x = i * .37;
    g.quad([x-.174,.11,1.48],[x+.174,.11,1.48],[x+.174,.99,1.48],[x-.174,.99,1.48], i%2 ? '#ad6939' : '#c48245');
    g.tri([x-.06,.24,1.49],[x+.028,.24,1.49],[x+.05,.9,1.49],oak);
  }
  for (const h of [.14,.98]) g.box(4.21,.135,.12,dark,0,h,1.52);
  for (const x of [-1.94,1.94]) g.box(.15,1.08,.14,oak,x,.55,1.54);
  for (let j = -1; j <= 1; j++) crate(g, j * 1.35, 1.05, 1.03, j ? fruitColor : '#f6c441');
  for (const x of [-1.3, 1.3]) keg(g, x, 0.025, -0.56, 0.86);
  lamp(g, 1.7, 2.26, 0.6);
}
function market(side: Side) {
  const g = new Geo(129),
    r = rng(132);
  // Broken courses of paving, with the terrain visible between the stones.
  for (let j = -3; j <= 5; j++) for (let i = -4; i <= 4; i++) {
    const x = i * 0.88 + (j % 2) * 0.43, z = j * 0.65;
    if (Math.hypot(x, (z - 0.25) * 1.16) > 2.8 + r() * 1.28 || r() < 0.09) continue;
    g.box(0.71 + r() * 0.12, 0.17, 0.54 + r() * 0.055, ['#c5ad8a', '#bca282', '#d2bc9e'][Math.floor(r() * 3)],
      x, 0.052 + r() * 0.026, z, [0, (r() - 0.5) * 0.1, 0]);
  }
  g.at(-2.65, 0, -3.3, 0, () => stall(g, '#ca4831', '#c63221'));
  g.at(2.57, 0, -3.3, 0, () => stall(g, WORN[side].main, '#83ad40'));
  g.at(-3.65, 0, 2.52, half, () => stall(g, '#288877', '#9a4a74'));
  for (const x of [3.36, 4.55]) keg(g, x, 0.025, 3.95);
  for (const k of [-1, 1]) {
    g.box(0.14, 5.12, 0.14, dark, 5.12 * k, 2.54, 0.35);
    g.at(5.12 * k, 4.9, 0.35, 0, () => flag(g, 1.6, WORN[side].main, milk));
    g.box(5.26, 0.044, 0.054, oak, k * 2.56, 4.66, 0.35, [0, 0, k * 0.133]);
  }
  for (let i = -6; i <= 6; i++) {
    const x = i * 0.74,
      y = 4.34 + Math.abs(x) * 0.13;
    g.tri([x - 0.31, y, 0.35], [x, y - 0.68, 0.35], [x + 0.31, y, 0.35], [milk, '#d94f38', brass, WORN[side].main][(i + 8) % 4]);
  }
  // A cut stone pedestal, brass collars and a pointer on the merchant's scales.
  g.cyl(.34,.52,.36,8,C.stone,3.66,.19,1.95);
  for (const y of [.4,3.3,3.72]) g.cyl(.155,.155,.145,8,brass,3.66,y,1.95);
  g.box(0.15, 3.83, 0.15, dark, 3.66, 1.91, 1.95);
  g.ball(0.22, brass, 3.66, 3.91, 1.95);
  return g.ground();
}

export const civicModels = { orchard: (s: Side) => garden(s, false), hopyard: (s: Side) => garden(s, true), brewery, inn, market };
export const civicMotion: Partial<Record<string, Moving[]>> = {
  inn: [
    {
      at: [3.12, 4.41, 2.31],
      turn: 0,
      geo: () => {
        const g = new Geo(44);
        for (const x of [-0.41, 0.41]) g.cyl(0.035, 0.035, 0.68, 5, hoop, x, -0.32, 0);
        g.cyl(0.91, 0.91, 0.19, 12, dark, 0, -1.24, 0, [half, 0, 0]);
        for (const k of [-1, 1]) {
          g.cyl(0.8, 0.8, 0.04, 12, '#316354', 0, -1.24, k * 0.11, [half, 0, 0]);
          g.at(-0.08, -1.71, k * 0.26, 0, () => tankard(g, 0, 0, 0), 2.3);
        }
        return g;
      },
      move: (o, t) => {
        o.rotation.x = 0.095 * Math.sin(1.76 * t) + 0.03 * Math.sin(t * 3.55);
      },
    },
  ],
  brewery: [
    {
      at: [1.98, 1.2, 1.71],
      turn: 0,
      geo: () => {
        const g = new Geo(81);
        g.cyl(0.05, 0.063, 0.63, 6, '#ffe091', 0, 0.3, 0);
        for (let i = 0; i < 10; i++) g.lump(0.16, milk, 0.55 * Math.sin(i * 2.4), 0.072, 0.45 + 0.54 * Math.cos(i * 2.4), 0.11, 0, 0.5);
        return g;
      },
      move: (o, t, b) => {
        o.visible = b;
        o.scale.y = 0.94 + 0.09 * Math.sin(t * 7);
      },
    },
  ],
  market: [
    {
      at: [3.66, 3.57, 2.1],
      turn: 0,
      geo: () => {
        const g = new Geo(66);
        g.box(2.55, 0.09, 0.11, brass);
        g.tri([-.123,0,.07],[0,-.52,.07],[.123,0,.07], brass);
        g.cyl(.108,.108,.13,8,hoop,0,0,.08,[half,0,0]);
        for (const k of [-1, 1]) {
          g.cyl(0.54, 0.28, 0.22, 10, brass, 1.12 * k, -1, 0);
          for (const dx of [-1, 1]) g.box(0.034, 1.04, 0.034, hoop, k * 1.12 + 0.19 * dx, -0.46, 0, [0, 0, dx * 0.4]);
        }
        return g;
      },
      move: (o, t) => {
        o.rotation.z = 0.091 * Math.sin(t * 1.4) + 0.034 * Math.cos(t * 2.2);
      },
    },
  ],
};

// Add wings behind the keep, leaving the gate, fire and granary approaches clear.
export function civicForts() {
  const group = new THREE.Group(),
    mat = solidMat();
  const tiers = CASTLES.map((p, side) => {
    const root = new THREE.Group(),
      team = ROOF[side];
    root.position.set(p.x, height(p.x,p.z), p.z);
    root.rotation.y = p.rot;
    root.scale.setScalar(CASTLE_SCALE);
    group.add(root);
    return [0, 1].map((level) => {
      const g = new Geo(251 + level);
      for (const k of [-1, 1])
        g.at(k * 6.82, 0, -4.88, 0, () => {
          if (!level) {
            g.loft(
              [
                [0, -0.6, 0, 2.54],
                [0, 1, 0, 2.18],
                [0, 6.4, 0, 1.89],
                [0, 7.12, 0, 2.31],
                [0, 7.58, 0, 2.31],
              ],
              10,
              C.stone
            );
            for (const y of [1.22, 4.45, 7.6]) g.cyl(y > 7 ? 2.45 : 2.22, y > 7 ? 2.45 : 2.22, 0.19, 10, C.stoneLight, 0, y, 0);
            for (let i = 0; i < 10; i++)
              g.at(0, 0, 0, (i * Math.PI) / 5, () => {
                g.box(0.81, 0.8, 0.42, C.stoneLight, 0, 7.98, 2.04);
                if (i % 2) g.box(0.2, 1.03, 0.15, dark, 0, 5.43, 1.9);
              });
            g.at(0, 6.65, 2.12, 0, () => cloth(g, { main: team, trim: brass }, 1.26, 2.53));
            g.box(2.75, 6.6, 3.12, C.stone, -k * 2.1, 3.23, 0);
          } else {
            g.cyl(1.9, 1.92, 4.26, 10, C.stone, 0, 9.73, 0);
            for (let i = 0; i < 10; i++)
              g.at(0, 0, 0, (i * Math.PI) / 5, () => {
                g.box(0.52, 1.45, 0.18, dark, 0, 10.19, 1.86);
                g.box(0.29, 1.19, 0.18, '#ffcb71', 0, 10.19, 1.89);
                g.box(0.23, 0.89, 0.53, C.stoneLight, 0, 11.58, 1.96);
              });
            g.cyl(2.43, 2.41, 0.25, 10, C.stoneLight, 0, 11.94, 0);
            keepSpire(g, 12.05, 2.71, 5.86, team);
            g.at(0, 17.92, 0, 0, () => flag(g, 2.69, team, brass, 2.2));
          }
        });
      const mesh = new THREE.Mesh(g.ground().build(), mat);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.visible = false;
      root.add(mesh);
      return mesh;
    });
  });
  return { group, tiers };
}
