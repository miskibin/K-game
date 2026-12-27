import assert from 'node:assert/strict';
import test from 'node:test';
import { CFG } from '../shared/config.ts';
import { layouts } from '../client/src/world/fields.ts';
import { CASTLES, SPREAD, choice, dist, useMap } from '../shared/map.ts';
import { Siege, barred, border, footprint, gap, half, inland, localOffset, onPlot, snap, within, type Thing } from '../shared/siege.ts';
import { parse } from '../shared/validate.ts';
import type { Build, P } from '../shared/types.ts';
import { house } from './houses.ts';

const near = (a: P, b: P) => assert.ok(dist(a, b) < 1e-9, `${JSON.stringify(a)} is not ${JSON.stringify(b)}`);

test('a building turns by quarters on the grid', () => {
  const p = { x: 21, z: 13 }, plain = snap('barracks', p), left = snap('barracks', p, [], 1);
  assert.equal(plain.rot, 0); assert.deepEqual(half(plain), [6, 8]); assert.deepEqual(half(left), [8, 6]);
  for (const turn of [0, 1, 2, 3]) {
    const t = snap('barracks', p, [], turn), [w, d] = half(t);
    // Whichever way it faces, its edges lie on the grid.
    for (const v of [t.x - w, t.x + w, t.z - d, t.z + d]) assert.equal(Math.abs(v % CFG.siege.cell), 0);
    near(localOffset(t, onPlot(t, 2, 9).x - t.x, onPlot(t, 2, 9).z - t.z), { x: 2, z: 9 });
    assert.ok(Math.abs(gap(t, onPlot(t, 0, footprint(t)[1] + 1)) - 1) < 1e-9);
  }
  near(onPlot(left, 0, 8), { x: left.x + 8, z: left.z });
  near(onPlot({ ...left, rot: 1.57 }, 0, 8), { x: left.x + 8, z: left.z });
  for (const kind of ['tower', 'trap', 'gate'] as Build[]) assert.deepEqual(snap(kind, p, [], 1), snap(kind, p));
});

test('an order may turn a building, but only by quarters', () => {
  const o = { t: 'build', ids: [], x: 1, z: 2, what: 'farm' }, read = (q: object) => parse(JSON.stringify({ m: 'order', o: { ...o, ...q } }));
  assert.deepEqual(read({ turn: 3 }), { m: 'order', o: { ...o, turn: 3 } }); assert.deepEqual(read({}), { m: 'order', o });
  for (const turn of [0, 4, -1, 0.5, '1', null]) assert.equal(read({ turn }), null);
});

test('the border is a square on the grid, as large as the circle it replaced', () => {
  for (const id of new Set([2, 3, 4].flatMap(choice))) {
    useMap(id); CASTLES.forEach((c, i) => {
      const side = i as 0, r = border(side), circle = Math.PI * (72 * SPREAD[i]) ** 2;
      assert.equal(r % CFG.siege.cell, 0); assert.ok(Math.abs((2 * r) ** 2 / circle - 1) < 0.06, id);
      assert.ok(inland({ x: c.x + r, z: c.z - r }, side)); assert.ok(!inland({ x: c.x + r + 1, z: c.z }, side));
      const out = (kind: Build): Thing => ({ x: c.x + r + 20, z: c.z, kind, rot: 0 });
      for (const k of ['hut', 'farm', 'orchard', 'hopyard', 'quarry', 'shaft'] as const) assert.ok(within(out(k), side));
      for (const k of ['cottage', 'barracks', 'tower', 'mill', 'gate'] as const) assert.equal(barred(out(k), side, [], [], []), 'far');
    });
  }
});

test('people work at buildings that face any way', () => {
  for (const turn of [undefined, 1, 2, 3] as const) {
    const s = new Siege(4), c = CASTLES[0];
    s.stock[0].wood = 900; s.stock[0].food = 900;
    house(s, 0, 'barn', { x: c.x + 18, z: c.z - 14 }); house(s, 0, 'depot', { x: c.x + 24, z: c.z + 2 }).rot = ((turn ?? 0) * Math.PI) / 2;
    const at = (what: Build, x: number, z: number) => s.order(0, { t: 'build', ids: [], what, x: c.x + x, z: c.z + z, ...(turn ? { turn } : {}) });
    at('farm', -34, -10); at('hut', 0, -40); at('barracks', 18, 24);
    const mine = () => s.view(0).towers.filter((t) => t.side === 0 && t.kind !== 'barn' && t.kind !== 'depot');
    assert.equal(mine().length, 3); for (const t of mine()) assert.equal(t.rot, [0, 1.57, 3.14, -1.57][turn ?? 0]);
    for (let i = 0; i < CFG.tick * 150; i++) s.step();
    assert.ok(mine().every((t) => t.built === 1)); const made = (s as unknown as { made: { food: number; wood: number }[] }).made[0]; assert.ok(made.food > 60 && made.wood > 40, `${turn}: ${JSON.stringify(made)}`);
  }
});

test('only fields that face the same way join', () => {
  const a = { x: 6, z: 6, side: 0 as const, kind: 'farm' as const, rot: 0 }, plans = (p: typeof a, q: typeof a) => { const m = layouts([p, q]); return [m.get(p)!, m.get(q)!]; };
  assert.ok(plans(a, { ...a, x: 18, rot: 1.57 }).every((q) => q.style === 'single'));
  // Side by side after a quarter turn is the same pair as before it.
  assert.deepEqual(plans({ ...a, rot: 1.57 }, { ...a, z: -6, rot: 1.57 }), plans(a, { ...a, x: 18 }));
});
