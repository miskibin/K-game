import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { shape } from '../client/src/world/tower.ts';
import { course, diagonal } from '../shared/siege.ts';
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
      const area = Math.abs((pos[i+3]-pos[i]) * (pos[i+8]-pos[i+2]) - (pos[i+6]-pos[i]) * (pos[i+5]-pos[i+2])) / 2, ys = [1, 4, 7].map((k) => pos[i + k] + piece.root.position.y);
      // A level face must not lie in the plane of the ground: the two would flicker.
      if (area >= 1 && ys[0] === ys[1] && ys[0] === ys[2]) assert.ok(Math.abs(ys[0]) > 0.025, kind);
      // The earth of the plot is bumpy, and its edge sinks. What counts is how much of it stays in sight.
      if (ys[0] + ys[1] + ys[2] > 0.09 && Math.max(...ys) < 0.2) raised += area;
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

test('kingdom towers keep their firing heights and have distinct geometry at every tier', () => {
  for (const map of ['realm', 'crown'] as const) {
    useMap(map);
    for (let tier = 0; tier < 4; tier++) {
      const towers = ([0, 1, 2, 3] as const).map(side => shape(side, tier));
      assert.equal(new Set(towers.map(t => t.top)).size, 1);
      const outlines = towers.map(({ body, top }) => {
        const points = body.attributes.position;
        assert.ok(points.array.every(Number.isFinite));
        const profile = Array.from({ length: 10 }, () => 0);
        for (let i = 0; i < points.count; i++) {
          const band = Math.floor(points.getY(i) / top * 6);
          if (band >= 0 && band < profile.length) profile[band] = Math.max(profile[band], Math.round(Math.hypot(points.getX(i), points.getZ(i)) * 10));
        }
        return profile.join(',');
      });
      assert.equal(new Set(outlines).size, 4);
    }
  }
});

test('all castle plans use diagonals, with gates on the course and no overlapping runs', () => {
  const plans = (['baron', 'hrabina', 'gromislaw'] as const).flatMap(lord => [
    buildingPlan(0, lord, 2), ...([0, 1, 2, 3] as const).map(side => buildingPlan(side, lord, 4)),
  ]);
  for (const plan of plans) {
    const walls = plan.flatMap(p => p.kind === 'wall' ? course({x: p.a[0], z: p.a[1]}, {x: p.b[0], z: p.b[1]}, true) : []);
    assert.ok(walls.some(w => diagonal(w.rot)));
    assert.equal(new Set(walls.map(p => [p.x, p.z].join())).size, walls.length);
    for (const gate of plan) if (gate.kind === 'gate') {
      assert.ok(walls.some(p => p.x === gate.x && p.z === gate.z));
    }
  }
});
