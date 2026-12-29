import * as M from '../../../shared/map.ts';
import type { GardenCrop, TowerView } from '../../../shared/types.ts';
import { standY } from '../world/terrain.ts';
import type { FieldKind } from '../world/fields.ts';
import type { Square } from '../world/paving.ts';

// All plans use local coordinates, in metres relative to the castle.
export const X = -104,
  Z = -80;
/** Only called in the standalone tour, before the first terrain sample. */
export function valley() {
  M.useMap('realm');
  for (const q of M.LANDS) if (q.x < 60 && q.z < 110 && q.z > -140 && q.b !== 'blossom') q.b = 'meadow';
  M.LANDS.push({ x: -10, z: -95, b: 'meadow' }, { x: -176, z: 67, b: 'meadow' });
  for (let a of [M.CASTLES, M.HOMES, M.GRANARIES]) Object.assign(a[0], { x: X, z: Z + (a === M.HOMES ? 8.4 : 0) });
  for (let a of [M.HOUSES, M.HAMLETS, M.ORES, M.ROCKS, M.OUTCROPS, M.PACKS, M.WONDERS, M.FIELDS, M.SITES, M.FORESTS])
    for (let q of a) if (q.x < 24 && q.z < 80) q.x += 215;
  for (let [x, z, r, grove] of [
    [-98, -60, 24, 'oak'],
    [-64, -73, 21, 'pine'],
    [5, -79, 20, 'oak'],
    [70, -66, 26, 'pine'],
    [114, -36, 21, 'oak'],
    [-120, 14, 13, 'oak'],
    [-124, 103, 10, 'pine'],
    [-53, 141, 12, 'oak'],
  ] as const)
    M.FORESTS.push({ x: X + x, z: Z + z, r, grove });
  M.MOUNDS.push({
    path: [{ x: X, z: Z, r: 52 }],
    h: 7,
    peak: 0,
    ramps: [0, 1, 2, 3].map((k) => ({ rot: (k * Math.PI) / 2, w: 6, from: 49, run: 16 })),
  });
  for (let [x, z, h, peak, r] of [
    [-123, -89, 10, 24, 29],
    [-80, -101, 14, 32, 28],
    [-30, -105, 10, 13, 20],
    [54, -104, 10, 27, 34],
    [97, -97, 9, 23, 24],
    [144, -75, 13, 32, 31],
    [-156, -8, 12, 22, 16],
  ])
    M.MOUNDS.push({
      path: [
        { x: X + x, z: Z + z, r },
        { x: X + x + 22, z: Z + z + 9, r: r * 0.75 },
      ],
      h,
      peak,
      ramps: [],
    });
  M.ROADS.length = 0;

  // Flatten the building lots in the relief grid without spawning extra farmland.
  const count = M.FIELDS.length;
  for (const [x, z, r] of [
    [0, 85, 62],
    [-76, 82, 60],
    [-76, 136, 54],
    [-81, 0, 46],
    [86, 18, 59],
    [-22, 118, 42],
    [6, -54, 29],
  ])
    M.FIELDS.push({ x: X + x, z: Z + z, r, kind: 'field', w: 2 * r, d: 2 * r, rot: 0, rich: false });
  try {
    standY(X, Z);
  } finally {
    M.FIELDS.length = count;
  }
}
export function streets() {
  const squares = new Map<string, Square>();
  function road(a: number, b: number, c: number, d: number, paved = true) {
    for (let x = a; x <= c; x += 4)
      for (let z = b; z <= d; z += 4) {
        squares.set(x + ':' + z, { x: x + X, z: z + Z, paved });
      }
  }
  road(-20, -8, 20, 20);
  road(-28, -28, 28, -24);
  road(-4, 24, 4, 28);
  for (const k of [-1, 1]) {
    road(20 * k, -24, 20 * k, 28);
    road(28 * k, -24, 28 * k, 28);
    road(-28, k * 28, 28, k * 28);
  }
  function path(p: boolean, ...args: [number, number][]) {
    let [x, z] = args.shift()!;
    for (let [u, v] of args) {
      road(Math.min(x, u), Math.min(z, v), Math.max(x, u), Math.max(z, v), p);
      x = u;
      z = v;
    }
  }
  path(false, [-104, -28], [-76, -28], [-76, 116], [-100, 116]);
  path(false, [-76, 12], [-100, 12], [-100, 24]);
  path(false, [-76, -4], [-96, -4], [-96, -28]);
  path(false, [-100, 68], [-36, 68], [-36, 116], [-76, 116], [-76, 144]);
  path(false, [-76, 84], [-108, 84]);
  path(false, [-76, 36], [-60, 36], [-60, 48]);
  path(false, [-100, 152], [-76, 152], [-76, 144]);
  path(false, [-36, 116], [-24, 116]);
  path(false, [0, -32], [0, -68], [20, -68]);
  path(false, [-20, -68], [0, -68]);
  path(false, [72, -40], [72, 44], [44, 44], [44, 48], [32, 48], [32, 84]);
  path(false, [72, -28], [104, -28]);
  path(false, [72, 4], [100, 4]);
  path(false, [72, 40], [104, 40], [104, 56], [88, 56], [88, 72], [96, 72]);
  path(false, [32, 84], [52, 84]);
  path(true, [-76, 0], [72, 0]);
  path(true, [-36, 84], [32, 84]);
  road(-12, 76, 12, 92);
  road(0, 28, 0, 120);
  road(0, 120, 8, 120);
  road(8, 124, 8, 128);
  path(true, [-36, 104], [24, 104], [24, 100]);
  path(true, [-32, 68], [0, 68]);
  road(-4, 32, 4, 44);

  path(true, [28, 84], [28, 104], [24, 104]);
  road(20, 100, 20, 100);
  path(
    false,
    [20, 144],
    [24, 144],
    [24, 152],
    [28, 152],
    [28, 164],
    [32, 164],
    [32, 172],
    [36, 172],
    [36, 184],
    [40, 184],
    [40, 188],
    [60, 188],
    [60, 192],
    [96, 192],
  );
  return [...squares.values()];
}
export const crops: [FieldKind, number, number, number, GardenCrop?][] = [
  ['farm', -94, 50, 0],
  ['farm', -94, 100, 0],
  ['farm', -42, 134, 2],
  ['orchard', -56, 84, 0, 'apples'],
  ['orchard', -94, 136, 2, 'vegetables'],
  ['orchard', 50, 66, 2, 'pears'],
  ['farm', 92, 24, 0],
  ['hopyard', 92, -10, 0],
];
export type Lot = [TowerView['kind'], number, number, number, number?, number?, number?];
export const buildings: Lot[] = [
  ['market', -20, 76, 1],
  ['inn', 20, 76, -1],
  ['bakery', -20, 94, 1],
  ['brewery', 20, 94, -1],
  ['tower', -5, 116, 0, 2, 1.31],
  ['tower', 5, 116, 0, 2, 1.31],
  ['gate', 0, 116, 1, 1, 1.36, 1.35],
  ['barracks', -58, -28, 1],
  ['armory', -68, -12, -1],
  ['smithy', -68, 12, -1],
  ['shieldmaker', -68, 26, -1],
  ['armorer', -86, 20, 2],
  ['bowyer', -86, 4, 0],
  ['engineer', -102, 4, 0],
  ['hut', -102, -36, 0],
  ['hut', -88, -36, 0],
  ['hut', -68, -42, 0],
  ['hut', -110, 26, 1],
  ['hut', 84, -36, 0],
  ['hut', 104, -36, 0],
  ['hut', -27, -60, 0],
  ['depot', -108, -14, 1],
  ['depot', 14, -76, 0],
  ['mill', -66, 58, 0, 1, 1.16],
  ['mill', -58, 106, 0, 1, 1.22],
  ['mill', 64, 34, 0, 1, 1.18],
  ['mill', -20, 130, 0, 1, 1.12],
  ['barn', -46, 106, 0],
  ['barn', -86, 76, 1],
  ['barn', 64, -34, 1],
  ['tower', -86, 30, 0, 2, 1.18],
  ['tower', -68, -24, 0, 1, 1.2],
  ['tower', 110, 4, 0, 2, 1.14],
  ['tower', 37, 94, 0, 2, 1.2],
  ['tower', -28, 124, 0, 1, 1.18],
  ['tower', -12, -64, 0, 2, 1.12],
];
for (const [x, z, t] of [
  [-30, 76, 1],
  [-28, 94, -1],
  [-16, 112, 2],
  [14, 110, 2],
  [9, 70, -1],
  [22, 64, 1],
  [-51, 60, 0],
  [-84, -16, 1],
  [-100, 76, 0],
  [-68, 42, -1],
  [-94, 30, 2],
  [-68, 126, 0],
  [-68, 142, -1],
  [54, -28, 1],
  [64, 25, 1],
  [94, 48, 2],
  [80, 48, 2],
  [80, -48, 0],
  [46, 92, 1],
  [54, 38, 0],
  [-66, -58, 0],
  [-28, -71, 0],
  [28, -64, 2],
]) {
  buildings.push(['cottage', x, z, t, z < 68 || Math.abs(x) > 39 ? 0 : 1]);
}
buildings.push(['cottage', -38, 60, 0, 1], ['cottage', -20, 62, 0, 1]);
