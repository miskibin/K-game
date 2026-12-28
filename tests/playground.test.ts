import assert from 'node:assert/strict';
import test from 'node:test';
import { useMap } from '../shared/map.ts';
import { crowd } from '../client/src/world/crowd.ts';
import { Pet } from '../client/src/world/dachshund.ts';
import { Piece } from '../client/src/world/fort.ts';
import { yardHeight } from '../client/src/world/playground.ts';
import { height } from '../client/src/world/terrain.ts';

test('a rotated playground keeps one litter through its upgrade and clears it on collapse', () => {
  useMap('pass');
  const before = crowd.people.size;
  const yard = new Piece(0, 'playground', 20, 1.08, 12, Math.PI / 2);
  try {
    for (const level of [0, 1]) {
      yard.set(level, 1, false);
      yard.litter!.set([4, 0]);
      const pups = [...crowd.people].filter((q): q is Pet => q instanceof Pet);
      assert.equal(pups.length, 4);
      let peak = 0;
      for (let frame = 0; frame < 20 * 30; frame++) {
        yard.update(1 / 30);
        const { x, y, z } = pups[0].root.position;
        assert.ok(y >= 1.089 && Math.abs(x - 20) < 4 && Math.abs(z - 12) < 4);
        peak = Math.max(peak, y);
      }
      assert.equal(peak > 1.8, level === 1);
      yard.litter!.set([0, 4]);
      yard.update(1 / 30);
      for (const pup of pups) {
        assert.equal(pup.trick, 'sleep');
        assert.equal(pup.root.rotation.x, 0);
        assert.equal(pup.root.rotation.z, 0);
      }
      yard.near = false;
      yard.update(1 / 30);
      assert.ok(pups.every(q => !q.root.visible));
      yard.near = true;
    }
    yard.collapse();
    assert.equal(crowd.people.size, before + 1);
  } finally { yard.dispose(); }
  assert.equal(crowd.people.size, before);
});

test('the uphill edge of a buildable yard on the pass clears the terrain', () => {
  useMap('pass');
  const x = -180, z = 8, floor = yardHeight(x, z) - 0.08 + 0.09;
  assert.ok(floor > height(x, z) + 0.5);
  for (let i = -3.8; i <= 3.8; i += 0.2) for (let j = -3.8; j <= 3.8; j += 0.2)
    assert.ok(floor >= height(x + i, z + j));
});

test('annex pups clear both obstacles, run outside the water and leave with their toys', () => {
  const before = crowd.people.size;
  for (const kind of ['dogrun','dogpond'] as const) {
    const section = new Piece(0, kind, 12, 1.08, 16, Math.PI / 2);
    try {
      section.joinYard([{kind:'playground',x:20,z:16,rot:0}]);
      section.set(0,1,false);
      const pups = [...crowd.people].filter((q): q is Pet => q instanceof Pet);
      assert.equal(pups.length, 2);
      const toys = [...crowd.people].filter(q => q !== section && !(q instanceof Pet));
      assert.equal(toys.length, kind === 'dogpond' ? 2 : 0);
      let jumps = 0, taps = 0;
      const nose = pups[0].root.position.clone();
      for (let i = 0; i < 360; i++) {
        section.update(1/30);
        for (const pup of pups) {
          const {x,y,z} = pup.root.position;
          assert.ok(Math.abs(Math.hypot(x-12,z-16) - 2.48) < 0.001);
          assert.ok(y >= 1.089);
          // After the quarter turn, local +x points along world -z.
          if (kind === 'dogrun' && Math.abs((x-12)*Math.cos(0.69) + (z-16)*Math.sin(0.69)) < 0.6) {
            assert.ok(y > 1.7);
            jumps++;
          }
          if (kind === 'dogpond') assert.ok(y < 1.1);
        }
        if (kind === 'dogpond') {
          const ball = toys.find(q => Math.hypot(q.root.position.x-12, q.root.position.z-16) > 2);
          assert.ok(ball && ball.root.position.y >= 1.32);
          pups[0].mouth.getWorldPosition(nose);
          if (nose.distanceTo(ball.root.position) < 0.30) taps++;
        }
      }
      assert.ok(kind === 'dogrun' ? jumps > 0 : taps > 0);
      section.near = false;
      section.update(1/30);
      assert.ok(toys.every(q => !q.root.visible));
      section.joinYard([]);
      section.set(0,1,false);
      section.update(1/30);
      assert.ok(pups.every(q => !crowd.people.has(q)));
    } finally { section.dispose(); }
    assert.equal(crowd.people.size, before);
  }
});
