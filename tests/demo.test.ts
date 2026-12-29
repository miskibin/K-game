import test from 'node:test';
import assert from 'node:assert/strict';
import { X, Z, buildings, streets, valley, crops } from '../client/src/demo/plan.ts';
import { layouts, type Plot } from '../client/src/world/fields.ts';
import { standY } from '../client/src/world/terrain.ts';
import { SIZE } from '../shared/siege.ts';

test('Crown Hill keeps cottages off the roads and crops in joined squares', () => {
  valley();
  const fields: Plot[] = [];
  for (const [kind, x, z, turn, crop] of crops) {
    for (const dx of [-6, 6]) for (const dz of [-6, 6]) fields.push({ x: x + dx, z: z + dz, side: 0, rot: (turn * Math.PI) / 2, crop, kind });
  }
  const styles = [...layouts(fields).values()].map((v) => v.style);
  assert.equal(styles.filter((k) => k === 'yard').length, 8);
  assert.equal(styles.filter((k) => k === 'rows').length, 24);
  const lots = [...buildings.map(([kind, x, z, turn]) => ({ kind, x, z, turn })), ...fields.map(({ kind, x, z }) => ({ kind, x, z, turn: 0 }))].map(
    ({ kind, x, z, turn }) => {
      const [w, d] = kind === 'wall' ? [4, 4] : SIZE[kind];
      return { kind, x, z, w: (turn % 2 ? d : w) / 2, d: (turn % 2 ? w : d) / 2 };
    },
  );
  const roads = streets();
  assert.ok(roads.some((r) => r.paved && r.x === X && r.z === Z + 84));
  assert.ok(roads.some((r) => !r.paved && r.x === X - 76 && r.z === Z + 84));
  for (const [i, lot] of lots.entries()) {
    const { x, z, w, d, kind } = lot;
    const desc = kind + ' at ' + x + ',' + z;
    assert.ok(!lots.slice(i + 1).some((t) => Math.abs(t.x - x) < w + t.w && Math.abs(t.z - z) < d + t.d), desc + ' overlaps another building');
    if (kind === 'gate') continue;
    assert.ok(!roads.some((t) => Math.abs(t.x - X - x) < w + 2 && Math.abs(t.z - Z - z) < d + 2), desc + ' overlaps a street');
    if (kind === 'cottage') assert.ok(Math.abs(standY(X + x, Z + z)) < 0.1, desc + ' off level ground');
  }
});
