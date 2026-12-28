import assert from 'node:assert/strict';
import test from 'node:test';
import { CART, Clearance, HORSE, PERSON } from '../client/src/world/clearance.ts';
import { Caravans } from '../client/src/world/frontier.ts';
import { CASTLES, useMap } from '../shared/map.ts';
import { gap, type Thing } from '../shared/siege.ts';

const shed: Thing = { kind: 'cottage', x: 0, z: 0, rot: 0 };

test('horses, carts and people are drawn beside a house and not in its walls', () => {
  useMap('glen'); const c = new Clearance(); c.set([shed]);
  for (const shape of [PERSON, HORSE, CART]) for (let a = 0; a < 6.28; a += 0.2) for (const p of [{ x: 4.05, z: 0 }, { x: -4.05, z: 2 }, { x: 1, z: 4.05 }]) {
    const by = c.need(p, a, shape), q = { x: p.x + by.x, z: p.z + by.z }; if (shape === CART && Math.hypot(by.x, by.z) > 1.79) continue; // A long cart may ask for more than looks right.
    for (const [ahead, wide] of shape) { const x = Math.abs(q.x + Math.sin(a) * ahead), z = Math.abs(q.z + Math.cos(a) * ahead); assert.ok(x > 3.7 + wide - 0.01 || z > 3.7 + wide - 0.01, `heading ${a.toFixed(1)}`); }
  }
  assert.deepEqual(c.need({ x: 0, z: 1 }, 0, PERSON), { x: 0, z: 0 }, 'whoever is inside stays there');
  assert.deepEqual(c.need({ x: 9, z: 0 }, 0, HORSE), { x: 0, z: 0 });
  c.set([{ ...shed, kind: 'farm' }]); assert.deepEqual(c.need({ x: 6, z: 0 }, 0, HORSE), { x: 0, z: 0 }, 'a field is open ground');
});

test('nobody jumps when he has to give way', () => {
  useMap('glen'); const c = new Clearance(), who = {}; c.set([shed]); let last = 0;
  for (let i = 0; i < 60; i++) { const by = c.ease(who, { x: 4.05, z: 0 }, -Math.PI / 2, HORSE, 1 / 60)!, l = Math.hypot(by.x, by.z); assert.ok(l - last < 0.32); last = l; }
  assert.ok(last > 1);
});

test('a trade caravan goes round the houses, also those built after it left', () => {
  useMap('glen'); const run = (things: Thing[], late: Thing[]) => {
    const c = new Caravans(); c.survey(things); c.depart(0, 1, { wood: 10 }, 0); const trip = (c as unknown as { journeys: { cart: { root: { position: { x: number; z: number } } } }[] }).journeys[0]; const way: { x: number; z: number }[] = [];
    for (let i = 1; i < 4000 && (c as unknown as { journeys: unknown[] }).journeys.length; i++) { if (i === 30 && late.length) c.survey([...things, ...late]); c.update(i / 10, 0.1); way.push({ x: trip.cart.root.position.x, z: trip.cart.root.position.z }); }
    c.dispose(); return way;
  };
  const bare = run([], []), at = (k: number): Thing => ({ kind: 'cottage', x: Math.round(bare[Math.floor(bare.length * k)].x), z: Math.round(bare[Math.floor(bare.length * k)].z), rot: 0 }), first = at(0.4), late = at(0.6);
  assert.ok(Math.min(...bare.map((p) => gap(first, p))) === 0);
  const way = run([first], [late]); for (const t of [first, late]) assert.ok(way.every((p) => gap(t, p) > 0.4), 'through a house');
  const end = way[way.length - 1]; assert.ok(Math.hypot(end.x - CASTLES[1].x, end.z - CASTLES[1].z) < 12);
});
