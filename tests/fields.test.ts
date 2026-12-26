import test from 'node:test';
import assert from 'node:assert/strict';
import { useMap } from '../shared/map.ts';
import type { TowerView } from '../shared/types.ts';
import { layouts, sections, single, type Plot, type FieldKind } from '../client/src/world/fields.ts';
import { Siege, neighbouringCrop } from '../shared/siege.ts';
import { duty, type Hand } from '../client/src/world/trades.ts';
import { arrangeFields, look, Piece } from '../client/src/world/fort.ts';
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

test('farms always grow grain and workers match the crop they harvest', () => {
  useMap('crown');
  for (let x = -70; x <= 70; x += 4) assert.equal(look('farm', x, 18), 0);
  const h = { fig: { role: 'peasant', mode: 'work', side: 0 }, px: 0, pz: 0, id: 1 } as Hand;
  for (const [crop, task] of [
    [undefined, 'scythe'],
    ['apples', 'reach'],
    ['pears', 'reach'],
    ['vegetables', 'pickup'],
    ['pumpkins', 'pickup'],
  ] as const) {
    const v: TowerView = {
      kind: crop ? 'orchard' : 'farm',
      crop,
      side: 0,
      x: 0,
      z: 0,
      key: 't1',
      hp: 1,
      built: 1,
      up: null,
      level: 0,
      id: 1,
      rot: 0,
    };
    const d = duty(h, [h], [{ v }], {} as Parameters<typeof duty>[3], true, 0);
    assert.equal(d.task, task);
    assert.equal(d.crop, crop);
  }
});

test('gardens inherit across staggered edges even during construction, and survive the loss of the first plot and a reload', () => {
  const match = () => new Siege(294, ['king', 'peasant'], ['even', 'even', 'even', 'even'], [0, 1, 2, 3], 'crown');
  const sim = match();
  sim.stock[0].wood = 800;
  const ids = sim.units.filter((u) => u.side === 0 && u.role === 'peasant').map((u) => u.id);
  const plant = (x: number, z: number) => {
    sim.order(0, { t: 'build', what: 'orchard', x, z, ids });
    const site = sim.works(0).find((u) => u.role === 'orchard' && u.x === x && u.z === z);
    assert.ok(site && site.built < 1);
    return site;
  };
  const initial = sim.view(0).nextCrop;
  const a = plant(-174, -142);
  assert.equal(a.crop, initial);
  const next = sim.view(0).nextCrop;
  assert.notEqual(next, initial);
  assert.equal(plant(-186, -146).crop, initial);
  assert.equal(plant(-186, -158).crop, initial);
  assert.equal(sim.view(0).nextCrop, next);
  sim.order(0, { t: 'raze', id: a.id });
  assert.equal(a.alive, false);
  const restored = match();
  restored.restore(structuredClone(sim.checkpoint()));
  assert.equal(restored.view(0).nextCrop, next);
  assert.equal(restored.add(0, 'orchard', { x: -174, z: -158 }).crop, initial);
  assert.equal(restored.add(0, 'orchard', { x: 38, z: 38 }).crop, next);
  assert.equal(restored.add(0, 'farm', { x: 50, z: 38 }).crop, undefined);
});

test('bridging different gardens favours the longer edge, breaks ties consistently and preserves the border', () => {
  const a = { ...plot(-12, 4, 'orchard'), crop: 'pears' as const };
  const b = { ...plot(12, 0, 'orchard'), crop: 'pumpkins' as const };
  const at = plot(0, 0, 'orchard');
  assert.equal(neighbouringCrop(at, 0, [a, b]), b.crop);
  assert.equal(neighbouringCrop(at, 1, [b]), undefined);
  assert.equal(
    neighbouringCrop(at, 0, [
      { ...a, z: 12 },
      { ...b, alive: false },
    ]),
    undefined
  );
  a.z = 0;
  assert.equal(neighbouringCrop(at, 0, [b, a]), a.crop);
  assert.equal(neighbouringCrop(at, 0, [a, b]), a.crop);
  assert.deepEqual(layouts([a, { ...at, crop: a.crop }, b]).get(b), single);
});

test('saves predating crop selection keep their apple trees when expanded', () => {
  const match = new Siege(294, ['king']);
  const orchard = match.add(0, 'orchard', { x: 2, z: 2 });
  delete orchard.crop;
  const state = structuredClone(match.checkpoint());
  delete state.gardenSeeds;
  const restored = new Siege(294, ['king']);
  restored.restore(state);
  assert.equal(restored.view(0).towers.find(t => t.kind === 'orchard')?.crop, 'apples');
  assert.equal(restored.add(0, 'orchard', { x: 14, z: 2 }).crop, 'apples');
});
