import assert from 'node:assert/strict';
import test from 'node:test';
import { CFG } from '../shared/config.ts';
import { GRANARIES, HOMES } from '../shared/map.ts';
import { Siege, kept, roomFor, storeOf } from '../shared/siege.ts';
import { KINDS_OF_GOODS, STORES, type Goods, type P } from '../shared/types.ts';
import { Warlord } from '../shared/warlord.ts';
import { house, stores } from './houses.ts';

const S = CFG.siege, g = () => GRANARIES[0];
class Town extends Siege {
  /** Does somebody with this load hand it in here? */
  hands(at: P, load: Goods) { const u = this.add(0, 'peasant', at); u.load = load; u.amount = 5; this.deliver(u); u.alive = false; return !u.load; }
}

test('every kingdom starts without a house and may put one of each up for free, but the armoury has a price', () => {
  const s = new Town(3); assert.equal(s.works(0).length, 0); s.stock[0].wood = 0;
  const go = (what: 'barn' | 'depot' | 'armory', x: number, z: number) => s.order(0, { t: 'build', what, ids: [], x, z });
  go('barn', g().x, g().z); go('depot', g().x + 14, g().z); assert.deepEqual(s.works(0).map((u) => u.role), ['barn', 'depot']);
  go('armory', g().x, g().z - 14); assert.equal(s.works(0).length, 2, 'no timber, no armoury');
  go('barn', g().x, g().z - 14); assert.equal(s.works(0).length, 2, 'one of each'); assert.equal(s.stock[0].wood, 0);
});

test('goods go into their own house, food through both doorways, and into the yard while there is no house', () => {
  const s = new Town(3), yard = { x: HOMES[0].x, z: HOMES[0].z };
  assert.ok(s.hands(yard, 'food') && s.hands(yard, 'wood') && s.hands(yard, 'bows'));
  const { barn, depot } = stores(s); s.step(); const side = (u: P, k: number) => ({ x: u.x, z: u.z + k * 5 });
  for (const k of [-1, 1]) { assert.ok(s.hands(side(barn, k), 'food'), `doorway ${k}`); assert.ok(!s.hands(side(barn, k), 'wood')); }
  assert.ok(s.hands(side(depot, 1), 'stone')); assert.ok(!s.hands(side(depot, 1), 'bread')); assert.ok(!s.hands(yard, 'food'), 'the yard is no longer used');
  assert.ok(s.hands(side(depot, 1), 'bows'), 'the storehouse keeps arms while there is no armoury');
  const armory = house(s, 0, 'armory', { x: g().x + 26, z: g().z }); s.step(); assert.ok(!s.hands(side(depot, 1), 'bows')); assert.ok(s.hands(side(armory, 1), 'bows'));
});

test('an armoury holds twice as many arms, and every kind of goods has exactly one house', () => {
  for (const k of ['arms', 'bows', 'shields', 'armor', 'gears'] as const) assert.equal(roomFor(k, true), roomFor(k, false) * S.arsenal.armory);
  for (const k of KINDS_OF_GOODS) if (k !== 'gold') assert.deepEqual(STORES.filter((q) => kept(q, true).includes(k)), [storeOf(k)]);
});

test('a farm far from the granary feeds fewer people', () => {
  const yields = (away: number) => {
    const s = new Town(3, ['king', 'peasant', 'peasant', 'peasant']), f = { x: g().x, z: g().z - 14 }; house(s, 0, 'barn', { x: f.x, z: f.z + away }); s.add(0, 'farm', f).built = 1;
    const pace = S as { eat: number }, eat = pace.eat; pace.eat = 1e9; s.stock[0].food = 100; for (let i = 0; i < 150 * CFG.tick; i++) s.step(); pace.eat = eat; return s.stock[0].food - 100;
  };
  const near = yields(12), far = yields(44); assert.ok(near > far * 1.2, `${near} near, ${far} far`);
});

test('bots begin with both houses', () => {
  const s = new Siege(5), bots = s.sides.map((q) => new Warlord(q, 'normal', () => 0.5));
  for (let i = 0; i < 25 * CFG.tick; i++) { if (i % CFG.tick === 0) for (const q of s.sides) for (const o of bots[q].think(s.view(q))) s.order(q, o); s.step(); }
  for (const q of s.sides) assert.deepEqual(s.works(q).filter((u) => u.role === 'barn' || u.role === 'depot').map((u) => u.built), [1, 1]);
});
