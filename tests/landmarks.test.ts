import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Geo } from '../client/src/world/geo.ts';
import { mill, rotor } from '../client/src/world/windmill.ts';
import { scenes } from '../client/src/world/scenes.ts';
import { sunkenCity } from '../client/src/world/sunken.ts';
import { InstancedMesh, Matrix4, Vector3 } from 'three';
import { bank, useMap } from '../shared/map.ts';
import { TRAIL } from '../shared/trail.ts';

test('the field mill sails clear the gallery and the ground through a full turn', () => {
  const body = new Geo(17), windows = new Geo(1);
  mill(body, windows);
  const blade = rotor();
  const p = blade.geometry.getAttribute('position');
  let radius = 0, back = Infinity;
  for (let i=0; i<p.count; i++) {
    const r = Math.hypot(p.getX(i)*blade.scale.x, p.getY(i)*blade.scale.y);
    radius = Math.max(radius,r);
    if (r > 1) back = Math.min(back, blade.position.z + p.getZ(i)*blade.scale.z);
  }
  assert.ok(radius > 5 && blade.position.y > radius);
  for (const part of [body, windows]) {
    const wall = part.build().getAttribute('position');
    for(let i=0; i<wall.count; i++) {
      const r = Math.hypot(wall.getX(i), wall.getY(i)-blade.position.y);
      // The axle passes through the hub on purpose.
      if (r > 1 && r <= radius) assert.ok(wall.getZ(i) < back);
    }
  }
});

test('each trail map and the balk have scenery of their own with finite geometry', () => {
  // These are told apart by what the terrain or the stage builds (cliffs, open land, the drowned town), not by a scene of their own.
  const maps = [...TRAIL.map(q=>q.map).filter(map => !['eagles','realm','bells'].includes(map)), 'balk' as const];
  for (const map of maps) {
    useMap(map);
    const unique = scenes(map).filter(([make]) =>
      !maps.some(other => other !== map && scenes(other).some(([model]) => make === model)));
    assert.ok(unique.length, map);
    for (const [make] of unique) {
      const geometry = make().body.build();
      geometry.computeBoundingSphere();
      const radius = geometry.boundingSphere!.radius;
      assert.ok(Number.isFinite(radius) && radius > 0, map + ' ' + make.name);
    }
  }
});

test('the lights around the drowned cloister ride the waves clear of the ruins and shores', () => {
  useMap('bells');
  const city = sunkenCity();
  const bowls = city.root.children.find(child => child instanceof InstancedMesh);
  assert.ok(bowls instanceof InstancedMesh);
  const pose = new Matrix4();
  for (let t = 0; t <= 36; t += .25) {
    city.update(t, t / 36);
    const points: Vector3[] = [];
    for (let i = 0; i < bowls.count; i++) {
      bowls.getMatrixAt(i, pose);
      const p = new Vector3().setFromMatrixPosition(pose);
      assert.ok(Math.abs(p.y) < .051 && bank(p) < -1);
      assert.ok(Math.hypot(p.x, p.z) > 25);
      assert.ok(points.every(q => q.distanceTo(p) > 1.5));
      points.push(p);
    }
  }
});
