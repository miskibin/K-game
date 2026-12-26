import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../shared/config.ts';
import { CASTLES } from '../shared/map.ts';
import { Siege } from '../shared/siege.ts';
import { maxHp } from '../shared/sim.ts';
import type { Build, Order } from '../shared/types.ts';
import { parse } from '../shared/validate.ts';

function site(s: Siege, role: Build, x: number, z: number) {
  const c = CASTLES[0],
    b = s.add(0, role, { x: c.x + x, z: c.z + z });
  b.built = 1;
  b.hp = maxHp(b);
  return b;
}
const run = (s: Siege, sec: number) => {
  for (let i = 0; i < sec * CFG.tick; i++) s.step();
};
test('the council accepts only complete rates and priced lots', () => {
  const read = (o: object) => parse(JSON.stringify({ m: 'order', o }));
  for (const key of ['tax', 'ration']) {
    assert.ok(read({ t: 'policy', key, value: 2 }));
    for (const value of [-1, 0.5, 3, '1', null]) assert.equal(read({ t: 'policy', key, value }), null);
  }
  for (const good of Object.keys(CFG.siege.civic.prices)) assert.ok(read({ t: 'trade', good, buy: false }));
  for (const good of ['gold', '__proto__', 'food ']) assert.equal(read({ t: 'trade', good, buy: true }), null);
  assert.equal(read({ t: 'policy', key: 'mood', value: 1 }), null);
  assert.equal(read({ t: 'trade', good: 'wood', buy: 1 }), null);
});
test('castle tiers gate the brewery, cavalry, elites, catapults and last tower upgrade before payment', () => {
  const s = new Siege(7);
  site(s, 'barracks', -22, 0);
  const tower = site(s, 'tower', 22, 0);
  tower.level = 2;
  const stock = s.stock[0];
  Object.assign(stock, { food: 1000, arms: 50, bread: 1000, wood: 2000, stone: 500, gold: 500 });
  const initial = { ...stock };
  s.order(0, { t: 'build', ids: [], what: 'brewery', x: -122, z: -80 });
  s.order(0, { t: 'buy', role: 'rider' });
  assert.deepEqual(stock, initial);
  assert.equal(s.works(0).length, 2);
  s.order(0, { t: 'fort' });
  s.order(0, { t: 'buy', role: 'rider' });
  assert.equal(s.queue[0].length, 1);
  const mid = { ...stock };
  s.order(0, { t: 'upgrade', id: tower.id });
  for (const role of ['templar', 'catapult'] as const) s.order(0, { t: 'buy', role });
  assert.deepEqual(stock, mid);
  s.order(0, { t: 'fort' });
  s.order(0, { t: 'upgrade', id: tower.id });
  assert.ok(tower.up > 0);
  for (const role of ['templar', 'catapult'] as const) s.order(0, { t: 'buy', role });
  assert.equal(s.queue[0].length, 3);
  const end = { ...stock };
  s.order(0, { t: 'fort' });
  assert.equal(s.view(0).castle, 2);
  assert.deepEqual(stock, end);
});
test('market requires a finished building and funds, shares cooldown across goods and persists it', () => {
  const s = new Siege(1),
    order: Order = { t: 'trade', good: 'wood', buy: false };
  const b = site(s, 'market', -25, 0),
    st = s.stock[0],
    old = { ...st };
  b.built = 0.99;
  s.order(0, order);
  assert.deepEqual(st, old);
  b.built = 1;
  s.order(0, order);
  const [lot, , value] = CFG.siege.civic.prices.wood;
  assert.equal(st.wood, old.wood - lot);
  assert.equal(st.gold, old.gold! + value);
  const copy = new Siege(1);
  copy.restore(structuredClone(s.checkpoint()));
  copy.order(0, { t: 'trade', good: 'food', buy: true });
  assert.deepEqual(copy.stock[0], st);
  run(copy, 6);
  copy.stock[0].gold = 0;
  const wood = copy.stock[0].wood;
  copy.order(0, { ...order, buy: true });
  assert.equal(copy.stock[0].wood, wood);
  copy.stock[0].gold = 100;
  copy.order(0, { ...order, buy: true });
  assert.equal(copy.stock[0].wood, wood + lot);
});
test('meals, taxation and happiness affect actual stocks and arrival times', () => {
  const rich = new Siege(6, ['king']),
    poor = new Siege(6, ['king']);
  rich.order(0, { t: 'policy', key: 'tax', value: 0 });
  rich.order(0, { t: 'policy', key: 'ration', value: 2 });
  poor.order(0, { t: 'policy', key: 'tax', value: 2 });
  poor.order(0, { t: 'policy', key: 'ration', value: 0 });
  run(rich, 50);
  run(poor, 50);
  assert.ok(rich.stock[0].gold! < poor.stock[0].gold!);
  assert.ok(rich.stock[0].food < poor.stock[0].food);
  assert.ok(rich.people(0) > poor.people(0));
  for (const s of [rich, poor]) assert.ok(s.view(0).council!.mood >= 0 && s.view(0).council!.mood <= 100);
});
test('actual deliveries supply the inn and orchard, then serving expires when paused', () => {
  const s = new Siege(5);
  s.stock[0].food = 500;
  site(s, 'orchard', -22, 10);
  site(s, 'hopyard', -22, -7);
  site(s, 'brewery', 21, -18);
  const inn = site(s, 'inn', 21, 10);
  let varied = false,
    served = false;
  for (let i = 0; i < 250; i++) {
    run(s, 1);
    const c = s.view(0).council!;
    varied ||= c.varied;
    served ||= c.served;
  }
  assert.ok(varied);
  assert.ok(served);
  s.order(0, { t: 'production', id: inn.id, paused: true, all: false });
  run(s, 95);
  assert.equal(s.view(0).council!.served, false);
});

test('older saves get a treasury without adding any free buildings or unlocking units', () => {
  const s = new Siege(7),
    state = structuredClone(s.checkpoint());
  delete state.councils;
  delete state.servedUntil;
  delete state.marketReady;
  for (const stock of state.stock as typeof s.stock) delete stock.gold;
  const copy = new Siege(7);
  copy.restore(state);
  run(copy, 1);
  assert.equal(copy.view(0).castle, 0);
  assert.ok(copy.view(0).stock.gold! >= CFG.siege.civic.gold);
  assert.equal(copy.view(0).council!.mood, CFG.siege.civic.base);
});

test('changing tax for the last tick of each second cannot hide the previous levy', () => {
  const s = new Siege(7);
  for (let i = 0; i < 5; i++) {
    s.order(0, { t: 'policy', key: 'tax', value: 2 });
    for (let n = 1; n < CFG.tick; n++) s.step();
    s.order(0, { t: 'policy', key: 'tax', value: 0 });
    s.step();
  }
  assert.ok(s.view(0).council!.mood < CFG.siege.civic.base);
});
