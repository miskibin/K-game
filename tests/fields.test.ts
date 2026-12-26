import test from 'node:test';
import assert from 'node:assert/strict';
import { useMap } from '../shared/map.ts';
import type { TowerView } from '../shared/types.ts';
import { layouts, sections, single, type Plot, type FieldKind } from '../client/src/world/fields.ts';
import { arrangeFields, Piece } from '../client/src/world/fort.ts';
import { farmGeo, PATCHES } from '../client/src/world/strong.ts';

const plot = (x: number, z: number, kind: FieldKind = 'farm'): Plot => ({ side: 0, kind, x, z });
const rails = (fence: number) => sections.filter((_, i) => fence & (1 << i));

test('plots must share an edge, an owner and a crop type', () => {
  const isolated: Plot[] = [plot(0, 0), plot(12, 12), plot(12, 0, 'orchard'), { ...plot(0, 12), side: 1 }, plot(-16, 0)];
  for (const plan of layouts(isolated).values()) assert.deepEqual(plan, single);
});

test('a staggered join leaves the exposed ends fenced', () => {
  const a = plot(0, 0),
    b = plot(12, 4),
    plans = layouts([a, b]);
  assert.deepEqual(
    rails(plans.get(a)!.fence)
      .filter((s) => s.x === 6)
      .map((s) => s.z),
    [-4]
  );
  assert.deepEqual(
    rails(plans.get(b)!.fence)
      .filter((s) => s.x === -6)
      .map((s) => s.z),
    [4]
  );
});

test('a square has one outer gate and a stable yard independent of completion order', () => {
  for (const kind of ['farm', 'hopyard', 'orchard'] as const) {
    const square = [plot(0, 0, kind), plot(12, 0, kind), plot(0, 12, kind), plot(12, 12, kind)];
    const plans = layouts(square);
    assert.deepEqual(plans, layouts(square.slice().reverse()));
    assert.equal(
      [...plans.values()].reduce((n, p) => n + rails(p.fence).length, 0),
      23
    );
    assert.deepEqual(
      [...plans].filter(([, p]) => p.style === 'yard').map(([tile]) => tile),
      [square[kind === 'farm' ? 0 : 2]]
    );
    assert.ok(!rails(plans.get(square[2])!.fence).some((s) => s.z === 6 && s.x === 0));
  }
});

test('finishing and removing a connecting plot updates both neighbours and reuses the original models', () => {
  useMap('crown');
  const keeps = [0, 12, 24].map((x, id) => {
    const t = new Piece(0, 'orchard', x, 0, 0, 0);
    const v: TowerView = { side: 0, id, key: 't' + id, level: 0, x, z: 0, rot: 0, built: id === 1 ? 0.4 : 1, hp: 1, kind: 'orchard', up: null };
    t.set(0, v.built, false);
    return { t, v };
  });
  try {
    const hull = (id: number) => keeps[id].t.root.children[0];
    const initial = hull(0).userData.geo;
    arrangeFields(keeps);
    assert.equal(hull(0).userData.geo, initial);
    keeps[1].v.built = 1;
    keeps[1].t.set(0, 1, false);
    arrangeFields(keeps);
    assert.notEqual(hull(0).userData.geo, initial);
    assert.notEqual(hull(2).userData.geo, initial);
    const joined = hull(2);
    arrangeFields(keeps);
    assert.equal(hull(2), joined);
    arrangeFields([keeps[0], keeps[2]]);
    assert.equal(hull(0).userData.geo, initial);
    assert.equal(hull(2).userData.geo, initial);
  } finally {
    for (const { t } of keeps) t.dispose();
  }
});

test('expanded rows still populate the harvestable patches in all farm variants', () => {
  useMap('crown');
  for (let v = 0; v < 4; v++) {
    for (let i = 0; i < PATCHES; i++) {
      const geo = farmGeo(0, v, i, 'meadow', 'rows');
      assert.ok(geo.pos.length > 0 && geo.pos.every(Number.isFinite));
    }
  }
});
