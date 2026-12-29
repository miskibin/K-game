import * as T from 'three';
import { Geo, ROOF, rng, facadeMat, solidMat, lights } from '../world/geo.ts';
import { keepSpire } from '../world/roofs.ts';
import { brazier, flag, slit, cloth, hip, masonry } from '../world/parts.ts';
import { treeModels } from '../world/nature.ts';
import { CASTLE_SCALE, HOMES } from '../../../shared/map.ts';
import { standY } from '../world/terrain.ts';
import type { Stage } from '../world/stage.ts';
import { X, Z } from './plan.ts';

const blue = ROOF[0],
  gold = '#f3c469',
  stone = '#9795a0',
  pale = '#cac5bf',
  slate = '#505266',
  dark = '#555164',
  white = '#e1d5b9',
  ink = '#263b64';
export function palace(s: Stage) {
  const g = new Geo(57),
    l = new Geo(21),
    rand = rng(621);
  const built = s.lamps?.built;
  // The keep and its upgrades share the original castle transform.
  s.scene.traverse((o) => {
    if (o.position.x === X && o.position.z === Z && o.scale.x === CASTLE_SCALE) {
      const before = o.matrixWorld.clone().invert();
      o.scale.set(1.93, 2.04, 1.93);
      o.position.z = Z - 6;
      o.updateMatrix();
      o.updateMatrixWorld(true);
      if (built) for (const p of built.torches) {
        if (Math.hypot(p.x - X, p.z - Z) < 6) p.applyMatrix4(before).applyMatrix4(o.matrixWorld);
      }
    }
  });
  // Replace the starting campfire in the centre of the courtyard with a compass rose.
  const fire = s.stands?.group.children.at(-HOMES.length);
  if (fire) fire.visible = false;
  if (built) {
    const atCamp = (p: { x: number; z: number }) => p.x === HOMES[0].x && p.z === HOMES[0].z + 3;
    built.flames = built.flames.filter(p => !atCamp(p));
    for (const g of built.glows) if ((g.fire && atCamp(g)) || (g.dusk && Math.hypot(g.x-X, g.z-Z)<6)) g.k = 0;
  }
  const trees = treeModels(true, true);
  const ground = new T.Group();
  ground.position.set(X, standY(X, Z), Z);
  s.scene.add(ground);
  const at = (x: number, z: number, a: number, f: () => void) => g.at(x, 0, z, a, () => l.at(x, 0, z, a, f));
  const mast = (x: number, z: number, h: number) => {
    g.cyl(0.078, 0.12, h, 8, dark, x, h / 2, z);
    g.ball(0.2, gold, x, h + 0.09, z);
    g.at(x, h - 0.36, z, 0, () => cloth(g, { main: blue, trim: gold }, 1.42, 3.8));
  };
  const pillar = (x: number, z: number, h = 1.35) => {
    g.box(0.98, h, 0.98, stone, x, h / 2, z);
    g.box(1.11, 0.22, 1.11, pale, x, h, z);
    brazier(g, l, x, h + 0.1, z, 0.85);
  };
  function turret(x: number, z: number, R: number, H: number, spire: number) {
    at(x, z, 0, () => {
      g.loft(
        [
          [0, -0.4, 0, R * 1.12],
          [0, 2, 0, R],
          [0, H - 2, 0, R],
          [0, H - 1, 0, R * 1.14],
          [0, H, 0, R * 1.14],
        ],
        12,
        stone,
        undefined,
        0.1,
      );
      for (let y of [2, H * 0.45, H - 7, H - 1, H]) g.cyl(R * (y >= H - 1 ? 1.18 : 1.04), R * (y >= H - 1 ? 1.18 : 1.05), 0.28, 12, pale, 0, y, 0);
      for (let i = 0; i < 12; i++) {
        let a = (i * Math.PI) / 6 + Math.PI / 12;
        at(0, 0, a, () => {
          slit(g, l, 0, H - 4.45, R * 0.97, 0.74, 2.92);
          g.box(0.58, 1.05, 0.74, slate, 0, H - 1.42, R * 1.02);
          if (i % 2 === 0) g.at(0, H - 7.5, R, 0, () => cloth(g, { main: blue, trim: gold }, 1.4, 4.1));
          for (let j = 0; j < 7; j++) g.box(1, 0.48, 0.13, rand() > 0.5 ? pale : slate, rand() - 0.5, rand() * (H - 3) + 1, R * 0.966);
        });
      }
      g.cone(R * 1.14, spire, 10, '#22335c', 0, H + 0.27 + spire / 2, 0);
      keepSpire(g, H + 0.28, R * 1.22, spire, blue);
      g.at(0, H + spire, 0, 0, () => flag(g, 4.2, blue, gold, 3.8));
    });
  }
  turret(0, -24, 5.25, 36, 14);
  for (let k of [-1, 1]) {
    turret(k * 10, -24, 3.2, 24, 10);
    turret(k * 22, -11, 3.05, 16, 8);
    if (k === 1) g.box(38, 13, 9, stone, 0, 6.45, -23);
    at(k * 22, -1, (-k * Math.PI) / 2, () => {
      g.box(22, 9, 6.3, stone, 0, 4.45, 0);
      masonry(g, rand, 22, 6.35, 1, 8.9, 45);
      hip(g, 0, 9, 0, 23, 7.5, 4.5, blue);
      for (let i = -9; i <= 9; i += 3) {
        for (let side of [-1, 1]) slit(g, l, i, 6.55, 3.19 * side, 0.86, 2.45);
      }
      for (let j = 0; j < 6; j++) {
        const x = (j - 2.5) * 3.55;
        for (let i = 0; i < 10; i++) {
          const a = ((i + 0.5) * Math.PI) / 10;
          g.box(0.57, 0.45, 0.82, i % 2 ? pale : stone, x + 1.73 * Math.cos(a), 2.66 + 1.68 * Math.sin(a), 5.24, [0, 0, a - Math.PI / 2]);
        }
        for (let side of [-1, 1]) {
          g.cyl(0.22, 0.31, 2.8, 8, stone, x + side * 1.76, 1.4, 5.24);
          g.box(0.77, 0.23, 0.81, pale, x + side * 1.76, 2.63, 5.24);
        }
      }
      g.box(21.85, 0.45, 3.08, pale, 0, 4.65, 4.17);
      for (let j = -10; j <= 10; j++) g.box(0.18, 1, 0.22, pale, j, 5.27, 5.48);
      g.box(21.85, 0.24, 0.31, stone, 0, 5.84, 5.48);
      for (let x of [-9, -3, 3, 9]) g.at(x, 5.72, 5.66, 0, () => cloth(g, { main: blue, trim: gold }, 1.15, 2.03));
    });
    turret(k * 22, 11, 2.62, 11.4, 6.55);
    for (let z of [-5, 3, 19, 25]) mast(k * 8.6, z, 6.6);
    for (let z of [-5, 2, 20, 27]) pillar(k * 5.5, z);
    for (let z of [16, 22, 27]) {
      const x = k * 13;
      g.box(5, 0.58, 4.5, stone, x, 0.3, z);
      g.box(5.2, 0.19, 4.67, pale, x, 0.65, z);
      g.box(4.9, 0.55, 4.36, '#416333', x, 0.95, z);
      for (let t = 0; t < 45; t++)
        g.ball(
          0.13 + rand() * 0.16,
          t % 4 === 0 ? '#fac65a' : t % 3 === 0 ? '#bd4554' : '#547d34',
          x + rand() * 4.6 - 2.3,
          1.2 + rand() * 0.25,
          z + rand() * 4 - 2,
        );
      const tree = new T.Mesh(trees[z === 22 ? 8 : 4], solidMat());
      tree.position.set(x, 1.18, z);
      tree.scale.setScalar(0.87);
      tree.castShadow = tree.receiveShadow = true;
      ground.add(tree);
    }
  }
  for (let j = 0; j < 6; j++) {
    g.box(9.4 - j * 0.4, 0.195, 0.65, j % 2 ? pale : stone, 0, 0.13 + j * 0.16, -5.7 - j * 0.6);
  }
  const line = (x: number, z: number, w: number, d: number, col: string, y = 0.104) => g.box(w, 0.026, d, col, x, y, z);
  for (let k of [-1, 1]) {
    line(k * 4.55, 10, 0.39, 31, slate);
    line(k * 4.2, 10, 0.14, 31, white);
    line(k * 10.4, 3, 0.44, 22, pale);
    line(k * 10.6, 10, 7.6, 0.6, slate);
  }
  const disc = (r: number, h: number, col: string) => g.cyl(r, r, 0.028, 72, col, 0, h, 10);
  disc(7.5, 0.135, slate);
  disc(7.08, 0.157, white);
  disc(6.76, 0.18, ink);
  disc(5.86, 0.203, gold);
  disc(5.66, 0.224, slate);
  for (let i = 0; i < 24; i++) g.at(0, 0.222, 10, (i * Math.PI) / 12, () => g.box(0.51, 0.035, 0.51, white, 0, 0, 6.33, [0, 0.785, 0]));
  for (let i = 0; i < 8; i++)
    g.at(0, 0.255, 10, (i * Math.PI) / 4, () => {
      const end = i % 2 ? 4.03 : 5.48;
      g.tri([0, 0, 0], [-1.21, 0, 1.42], [0, 0, end], white);
      g.tri([0, 0, 0], [0, 0, end], [1.21, 0, 1.42], gold);
    });
  disc(1.62, 0.266, ink);
  disc(1.4, 0.285, gold);
  disc(1.1, 0.307, white);
  const mesh = new T.Mesh(g.build(), facadeMat());
  mesh.castShadow = mesh.receiveShadow = true;
  ground.add(mesh, lights(l));
  s.lamps?.track(ground);
}
export function square(s: Stage) {
  const g = new Geo(27),
    l = new Geo(17),
    rand = rng(141);
  const h = (x: number, z: number) => standY(x + X, z + Z);
  g.at(0, 0, 84, 0, () => {
    for (const [r, y, d, c] of [
      [3.5, 0.12, 0.19, slate],
      [3.22, 0.25, 0.16, pale],
      [2.98, 0.4, 0.18, stone],
      [2.52, 0.62, 0.48, slate],
      [2.59, 0.91, 0.16, pale],
      [2.31, 1, 0.04, '#5caec1'],
      [0.58, 1.65, 1.4, pale],
      [0.86, 2.1, 0.22, stone],
      [1.24, 2.38, 0.33, pale],
      [1.3, 2.58, 0.1, white],
      [1.19, 2.64, 0.045, '#75c6d8'],
      [0.24, 3.01, 0.92, stone],
    ] as const)
      g.cyl(r, r, d, 24, c, 0, y, 0);
    g.ball(0.34, gold, 0, 3.55, 0);
    for (let i = 0; i < 8; i++)
      g.at(0, 0, 0, (i * Math.PI) / 4, () => {
        for (let j = 0; j < 20; j++) {
          let t = j / 20;
          g.ball(0.065 + rand() * 0.044, rand() < 0.4 ? '#84c4da' : '#c6e7ea', 0, 2.6 + 0.26 * t - 1.82 * t * t, 1.25 + 0.68 * t);
        }
      });
  });
  for (const k of [-1, 1]) {
    for (const z of [38, 46, 54, 62, 74, 94, 112]) {
      const x = (z <= 46 ? 6.55 : z < 74 ? 3.5 : z < 100 ? 8.8 : 3.25) * k,
        y = h(x, z);
      g.box(0.78, 1.56, 0.78, slate, x, y + 0.51, z);
      g.box(0.96, 0.21, 0.96, pale, x, y + 1.32, z);
      brazier(g, l, x, y + 1.48, z, 0.81);
      g.cyl(0.07, 0.1, 5.25, 8, '#5f4329', x + 0.6 * k, y + 2.56, z);
      g.ball(0.15, gold, x + 0.6 * k, y + 5.23, z);
      g.at(x + 0.6 * k, y + 5.07, z, -0.11, () => cloth(g, { main: blue, trim: gold }, 1.13, 2.38));
    }
  }
  const mesh = new T.Mesh(g.build(), facadeMat());
  mesh.castShadow = mesh.receiveShadow = true;
  const decor = new T.Group();
  decor.position.set(X, 0, Z);
  s.scene.add(decor);
  decor.add(mesh, lights(l));
  s.lamps?.track(decor);
  return decor;
}
