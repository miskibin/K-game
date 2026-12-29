import test from 'node:test';
import assert from 'node:assert/strict';
import { BRIDGES, H, W, onBridge, useMap } from '../shared/map.ts';
import { rng } from '../shared/relief.ts';
import { Sight } from '../shared/sight.ts';

test('sight grid agrees with strict circle tests at cell boundaries and beyond the map', () => {
  const view = new Sight(), random = rng(241);
  for (const map of ['realm', 'crown', 'valley', 'glen', 'pass', 'balk', 'wells', 'gorge', 'mire', 'market', 'cherry', 'fen', 'bells', 'eagles'] as const) {
    useMap(map); view.clear();
    const circles = Array.from({ length: 60 }, (_, i) => ({
      x: (random() - 0.5) * W, z: (random() - 0.5) * H, r: [7, 28, 54, 72][i % 4],
    }));
    for (const { x, z, r } of circles) view.add(x, z, r);
    for (let x = -W / 2 - 60; x <= W / 2 + 60; x += 6) for (let z = -H / 2 - 60; z <= H / 2 + 60; z += 6) {
      assert.equal(view.has({ x, z }), circles.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < c.r ** 2));
    }
    view.clear(); view.add(0, 0, 12);
    assert.equal(view.has({ x: 12, z: 0 }), false);
  }
});

test('bridge rejection preserves both axes of every rotated deck including negative padding', () => {
  const random = rng(351);
  for (const map of ['realm', 'crown', 'valley', 'glen', 'pass', 'balk', 'wells', 'gorge'] as const) {
    useMap(map);
    for (const pad of [-0.4, 0, 0.4, 2.5]) for (const b of BRIDGES) for (let i = 0; i < 80; i++) {
      const x = b.x + (random() - 0.5) * (b.len + 10), z = b.z + (random() - 0.5) * (b.len + 10);
      let expected = null;
      for (const bridge of BRIDGES) {
        const dx = x - bridge.x, dz = z - bridge.z, sin = Math.sin(bridge.rot), cos = Math.cos(bridge.rot);
        const l = dx * sin + dz * cos, c = dx * cos - dz * sin;
        if (Math.abs(l) < bridge.len / 2 + pad && Math.abs(c) < bridge.w / 2 + pad) { expected = { b: bridge, l, c }; break; }
      }
      assert.deepEqual(onBridge({ x, z }, pad), expected);
    }
  }
});

test('moving an army across the fog boundary preserves strict sight and clears old positions', () => {
  useMap('crown');
  const view = new Sight();
  for (const r of [42, 68, 95]) for (const direction of [-1, 1]) {
    const x = direction * (W / 2 - 36), z = -H / 2 + 72;
    view.clear();
    for (let i = 0; i < 120; i++) view.add(x - direction * (i % 10), z + Math.floor(i / 10), r);
    for (const delta of [-1e-6, 0, 1e-6]) {
      assert.equal(view.has({ x: x + direction * (r + delta), z }), delta < 0);
      assert.equal(view.has({ x, z: z - r - delta }), delta < 0);
    }
    assert.equal(view.has({ x: -x, z }), false);
  }
});
