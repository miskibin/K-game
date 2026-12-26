import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MODEL, Piece, scaffoldGeo } from '../client/src/world/fort.ts';
import { Geo } from '../client/src/world/geo.ts';
import { farmGeo, PATCHES } from '../client/src/world/strong.ts';
import { DRAW } from '../client/src/world/wonders.ts';
import { buildingPlan } from '../shared/warlord.ts';
import { useMap } from '../shared/map.ts';

test('construction pads sit above the terrain after sinking each piece', () => {
  useMap('realm');
  for (const kind of Object.keys(MODEL) as (keyof typeof MODEL)[]) {
    const piece = new Piece(0, kind, 0, 0, 0, 0);
    const pos = scaffoldGeo(kind, 0).pos;
    let raised = 0;
    for (let i = 0; i < pos.length; i += 9) {
      const y = pos[i + 1] + piece.root.position.y;
      if (pos[i + 1] !== pos[i + 4] || pos[i + 1] !== pos[i + 7]) continue;
      const area = Math.abs((pos[i+3]-pos[i]) * (pos[i+8]-pos[i+2]) - (pos[i+6]-pos[i]) * (pos[i+5]-pos[i+2])) / 2;
      if (area < 1) continue;
      assert.ok(Math.abs(y) > 0.025, kind);
      if (y > 0 && y < 0.2) raised += area;
    }
    piece.dispose();
    assert.ok(raised > 5, kind);
  }
});

test('the oak doorway is unobstructed from threshold to arch', () => {
  const geo = new Geo();
  DRAW.oak(geo, new Geo());
  const mesh = new THREE.Mesh(geo.build(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  for (const x of [-0.5, -0.18, 0.18, 0.5]) for (const y of [0.62, 1, 1.5, 2.2]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 7), new THREE.Vector3(0, 0, -1));
    const hit = ray.intersectObject(mesh)[0];
    assert.ok(hit && hit.point.z > 3.3 && hit.point.z < 3.6);
  }
});

test('regional farm yards preserve all harvest patches', () => {
  for (const v of [0, 1, 2, 3]) {
    const plain = farmGeo(0, v, 'yard').pos;
    for (const land of ['snow', 'desert'] as const) {
      const yard = farmGeo(0, v, 'yard', land).pos;
      assert.notDeepEqual(plain, yard);
      assert.ok(yard.every(Number.isFinite));
    }
    for (let i = 0; i < PATCHES; i++) assert.ok(farmGeo(0, v, i).pos.length > 0);
  }
});

test('four kingdoms have distinct opening priorities and defensive plans', () => {
  const plans = ([0, 1, 2, 3] as const).map(side => buildingPlan(side, 'baron', 4));
  assert.equal(new Set(plans.map(p => p.slice(0, 10).map(t => t.kind).join())).size, 4);
  assert.equal(new Set(plans.map(p => JSON.stringify(p.filter(t => t.kind === 'wall' || t.kind === 'tower')))).size, 4);
  for (const plan of plans) {
    assert.ok(plan.findIndex(p => p.kind === 'gate') < plan.findIndex(p => p.kind === 'wall'));
    assert.ok(plan.some(p => p.kind === 'barracks'));
  }
});
