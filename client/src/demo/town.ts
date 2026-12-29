import * as T from 'three';
import type { Stage } from '../world/stage.ts';
import { rng, solidMat } from '../world/geo.ts';
import { standY } from '../world/terrain.ts';
import { Piece, look } from '../world/fort.ts';
import { CHIMNEY } from '../world/strong.ts';
import { Tower } from '../world/tower.ts';
import { layouts, type Plot } from '../world/fields.ts';
import { treeModels } from '../world/nature.ts';
import { roadMesh } from '../world/paving.ts';
import { SIZE } from '../../../shared/siege.ts';
import { X, Z, streets, buildings, crops, type Lot } from './plan.ts';
import { palace, square } from './palace.ts';

export function town(s: Stage) {
  const units: Piece[] = [];
  const squares = streets();
  for (const { x, z } of squares) s.woods.tidy(x, z, 2, 2);
  const paving = roadMesh(squares);
  s.scene.add(paving);
  const put = (...[kind, x, z, turn, level = 1, scale = 1, ys = scale]: Lot) => {
    x += X;
    z += Z;
    let y = standY(x, z);
    let u = kind === 'tower' ? new Tower(0, x, y, z) : new Piece(0, kind, x, y, z, (turn * Math.PI) / 2);
    if (u instanceof Tower) s.scene.add(u.root);
    s.woods.tidy(x, z, ['gate', 'wall'].includes(kind) ? 2 : 4, ['gate', 'wall'].includes(kind) ? 2 : 4);
    u.set(level, 1, false);
    if (u instanceof Piece) {
      u.busy = true;
      u.open = kind === 'gate';
      units.push(u);
    }
    u.update(0.75);
    u.root.scale.set(scale, ys, scale);
    return u;
  };
  s.woods.tidy(X, Z, 33, 33);
  for (let k of [-1, 1]) {
    for (let l of [-1, 1]) {
      put('tower', k * 32, l * 32, 0, 2, 1.42, 1.47);
      for (let i = 1; i <= 7; i++) {
        put('wall', 4 * i * k, l * 32, 1, 1, 1, 1.19);
        put('wall', 32 * k, 4 * i * l, 0, 1, 1, 1.19);
      }
    }
    put('gate', 0, k * 32, 1, 1, 1.4, 1.48);
    put('gate', k * 32, 0, 0, 1, 1.26, 1.28);
    put('tower', k * 5, 32, 0, 2, 1.26, 1.36);
    put('tower', k * 32, 16, 0, 1, 1.12, 1.15);
    put('tower', k * 32, -16, 0, 2, 1.15, 1.26);
    put('tower', k * 24, -23, 0, 2, 1.75, 2);
  }

  palace(s);
  const decor = square(s);
  for (const lot of buildings) {
    const piece = put(...lot);
    const [kind, x, z, , level] = lot;
    if (kind === 'cottage' && x % 3 !== 0) {
      const [a, b, c] = CHIMNEY[look('cottage', X + x, Z + z)];
      s.fx.hearths.push(new T.Vector3(a, b + (level ? 2.45 : 0), c).applyQuaternion(piece.root.quaternion).add(piece.root.position));
    }
  }
  const fields: (Plot & { piece: Piece })[] = [];
  const lots = buildings.slice();
  for (const [kind, cx, cz, t, crop] of crops) {
    for (const ox of [-6, 6])
      for (const oz of [-6, 6]) {
        const x = cx + ox,
          z = cz + oz,
          rot = (t * Math.PI) / 2;
        s.woods.tidy(X + x, Z + z, 6.1, 6.1);
        const piece = new Piece(0, kind, X + x, standY(X + x, Z + z), Z + z, rot, crop);
        piece.set(0, 1, false);
        fields.push({ piece, kind, side: 0, x: X + x, z: Z + z, rot, crop });
        lots.push([kind, x, z, t]);
      }
  }
  for (const [plot, plan] of layouts(fields)) plot.piece.setField(plan);
  const things = lots.map(([k, x, z, t]) => {
    let [w, d] = k === 'wall' ? [4, 4] : SIZE[k];
    if (t % 2) [w, d] = [d, w];
    return { k, x, z, w: w * 0.5, d: d * 0.5 };
  });
  const rand = rng(141);
  const h = (x: number, z: number) => standY(x + X, z + Z);
  const models = treeModels(true, true),
    trees = models.map((): number[][] => []);
  function plant(k: number, x: number, z: number, scale: number) {
    let y = h(x, z);
    if (
      y < -0.55 ||
      things.some((t) => Math.abs(t.x - x) < t.w + 1.6 && Math.abs(t.z - z) < t.d + 1.6) ||
      squares.some((t) => Math.abs(t.x - X - x) < 3.15 && Math.abs(t.z - Z - z) < 3.15)
    )
      return;
    trees[k].push([x, y - 0.23, z, scale]);
  }
  for (let [x, z, r, n, t] of [
    [-116, 110, 15, 16, 1],
    [-64, 158, 13, 10, 0],
    [-43, 155, 8, 7, 0],
    [-23, 126, 9, 10, 0],
    [-12, 139, 8, 6, 0],
    [-116, 82, 9, 6, 1],
    [-114, 50, 18, 22, 1],
    [66, 62, 7, 4, 0],
    [81, 52, 16, 19, 0],
    [99, 47, 10, 12, 1],
    [110, 7, 14, 16, 1],
    [42, 92, 6, 5, 0],
    [29, 112, 6, 5, 0],
    [-59, -55, 19, 34, 1],
    [-92, -47, 13, 25, 1],
    [-110, -17, 13, 22, 1],
    [49, -66, 17, 28, 1],
    [34, -48, 11, 14, 1],
    [-32, -47, 13, 16, 1],
    [108, -42, 15, 23, 1],
    [102, -1, 7, 7, 0],
    [-46, 23, 9, 5, 0],
    [-48, -25, 8, 9, 1],
    [41, 27, 6, 6, 1],
    [30, 38, 5, 4, 0],
    [51, -11, 6, 7, 0],
    [-20, 48, 6, 4, 0],
    [16, 49, 6, 4, 0],
    [-126, 3, 16, 28, 1],
    [-118, -74, 15, 45, 1],
    [14, -83, 9, 15, 1],
    [87, -74, 18, 28, 1],
  ]) {
    for (let i = 0; i < n; i++) {
      let a = rand() * 6.28,
        d = r * Math.sqrt(rand()),
        u = x + Math.sin(a) * d,
        v = z + Math.cos(a) * d;
      if (
        lots.some(([, b, c]) => Math.abs(u - b) < 5.2 && Math.abs(v - c) < 5.2) ||
        Math.abs(v) < 4 ||
        Math.abs(u) < 5 ||
        (Math.abs(u) < 35 && Math.abs(v) < 35) ||
        (u > 36 && u < 49 && v > 50 && v < 87)
      )
        continue;
      let k = t && rand() < 0.86 ? Math.floor(rand() * 3) : [3, 4, 5, 5, 6, 8, 9][Math.floor(rand() * 7)];
      plant(k, u, v, (0.79 + rand() * 0.78) * (t ? 1.32 : 1));
    }
  }
  for (let [x, z, k] of [
    [-26, 61, 8],
    [-44, 66, 8],
    [-49, 100, 6],
    [-89, 83, 4],
    [-28, 102, 3],
    [-13, 108, 5],
    [-7, 99, 4],
    [7, 99, 4],
    [-11, 66, 4],
    [11, 66, 4],
    [18, 56, 8],
    [32, 110, 5],
    [42, 94, 5],
    [-54, 112, 3],
    [-69, 76, 4],
    [-62, 130, 9],
    [-30, 135, 5],
    [90, 58, 4],
    [-31, 58, 8],
    [-23, 52, 4],
    [25, 43, 9],
    [-8, 56, 4],
    [8, 56, 5],
    [8, 48, 4],
    [-8, 48, 5],
    [8, 40, 5],
    [-8, 40, 4],
    [-30, 88, 9],
    [-14, 98, 4],
    [-26, 89, 5],
    [21, 72, 8],
    [32, 67, 3],
    [25, 108, 5],
    [-9, 123, 8],
    [-20, 117, 6],
    [-46, 82, 9],
    [-57, 86, 3],
    [-81, 58, 4],
    [-88, 56, 5],
    [52, 17, 4],
    [16, 118, 17],
    [-31, 125, 17],
    [-46, 119, 4],
    [17, 105, 4],
    [-81, -6, 8],
    [-70, 13, 5],
    [-103, -32, 1],
    [-93, -37, 2],
    [-61, -20, 3],
    [-51, -3, 8],
    [47, -6, 9],
    [39, 8, 4],
    [-39, 8, 4],
  ])
    plant(k, x, z, 0.91 + rand() * 0.27);
  trees.forEach((arr, i) => {
    if (!arr.length) return;
    let m = new T.InstancedMesh(models[i], solidMat(), arr.length),
      o = new T.Object3D();
    arr.forEach(([x, y, z, scale], j) => {
      o.position.set(x, y, z);
      o.rotation.y = rand() * 6.28;
      o.scale.setScalar(scale);
      o.updateMatrix();
      m.setMatrixAt(j, o.matrix);
    });
    m.castShadow = true;
    m.receiveShadow = true;
    decor.add(m);
  });

  return { units, things };
}
