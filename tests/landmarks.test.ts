import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Geo } from '../client/src/world/geo.ts';
import { mill, rotor } from '../client/src/world/windmill.ts';
import { scenes } from '../client/src/world/scenes.ts';
import { useMap } from '../shared/map.ts';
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
  const maps = [...TRAIL.map(q=>q.map), 'balk' as const];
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
