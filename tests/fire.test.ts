import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { useMap } from '../shared/map.ts';
import { Geo, lights, U } from '../client/src/world/geo.ts';
import { brazier } from '../client/src/world/parts.ts';
import { Damage } from '../client/src/world/damage.ts';
import { campGeo } from '../client/src/world/frontier.ts';
import type { TowerView } from '../shared/types.ts';

test('rotated, scaled braziers keep their fire at the fuel and use one batch', () => {
  useMap('realm');
  const g = new Geo(), l = new Geo();
  l.at(2, 1, 4, Math.PI / 2, () => {
    for (const x of [-1, 1]) brazier(g, l, x, 0, 0, .5);
  }, 2);
  const mesh = lights(l);
  const fire = mesh.children[0] as THREE.InstancedMesh;
  assert.equal(fire.count, 2);
  assert.equal((fire.material as THREE.ShaderMaterial).uniforms.uTime, U.uTime);
  const m = new THREE.Matrix4();
  fire.getMatrixAt(0, m);
  assert.ok(new THREE.Vector3().setFromMatrixPosition(m).distanceTo(new THREE.Vector3(2, 1.42, 6)) < 1e-5);
  assert.equal(campGeo(false, 'guard').userData.hearths.length, 1);
  assert.equal(campGeo(true, 'guard').userData.hearths, undefined);
});

test('fire disappears when a burning roof goes out of sight or is extinguished', () => {
  useMap('realm');
  const damage = new Damage();
  const house = { t: { top: 4 }, v: { x: 5, z: 6, rot: 1, burning: true, kind: 'hut' } as TowerView, seen: true };
  const flame = damage.root.children.find(m => m instanceof THREE.InstancedMesh && m.material instanceof THREE.ShaderMaterial) as THREE.InstancedMesh;
  assert.equal(damage.sync([house]).length, 1);
  assert.ok(flame.count > 0);
  damage.sync([{ ...house, seen: false }]);
  assert.equal(flame.count, 0);
  damage.sync([{ ...house, v: { ...house.v, burning: false } }]);
  assert.equal(flame.count, 0);
  damage.dispose();
});
