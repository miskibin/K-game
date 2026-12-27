import * as THREE from 'three';
import { seams, type Thing } from '../../../shared/siege.ts';
import { MAP } from '../../../shared/map.ts';
import type { TowerView } from '../../../shared/types.ts';
import { WORN, solidMat } from './geo.ts';
import { wildGeo } from './beasts.ts';
import { rampartGeo } from './strong.ts';

/** Short pieces that close a wall up to a rock or to the water, where a whole one has no room. */
export class Seams {
  readonly root = new THREE.Group(); private key = ''; private readonly look = solidMat();
  private readonly ground: (x: number, z: number) => number;
  constructor(ground: (x: number, z: number) => number) { this.ground = ground; }
  sync(all: Iterable<TowerView>) {
    const list = seams([...all].filter((v) => v.built > 0) as (TowerView & Thing)[]), key = JSON.stringify(list); if (key === this.key) return;
    this.key = key; this.root.clear();
    for (const { side, from, to, level } of list) {
      const dx = to.x - from.x, dz = to.z - from.z, flat = Math.hypot(dx, dz), a = this.ground(from.x, from.z), b = this.ground(to.x, to.z);
      const piece = new THREE.Mesh(wildGeo(`seam/${MAP}/${WORN[side].name}${Math.min(1, level)}`, () => rampartGeo(side, level)), this.look); piece.castShadow = piece.receiveShadow = true; piece.position.set((from.x + to.x) / 2, (a + b) / 2 - 0.15, (from.z + to.z) / 2);
      // It climbs with the ground.
      piece.rotation.order = 'YXZ'; piece.rotation.y = Math.atan2(dx, dz); piece.rotation.x = -Math.atan2(b - a, flat); piece.scale.z = Math.hypot(flat, b - a) / 4;
      this.root.add(piece);
    }
  }
}
