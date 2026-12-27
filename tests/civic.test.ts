import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../shared/config.ts';
import { CASTLES } from '../shared/map.ts';
import { stores } from './houses.ts';
import { Siege, townDemand, collectionRate, taxYield } from '../shared/siege.ts';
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
test('trading by hand needs no market, only funds, and never has to wait', () => {
  const s = new Siege(1),
    order: Order = { t: 'trade', good: 'wood', buy: false };
  const st = s.stock[0],
    old = { ...st };
  s.order(0, order);
  const [lot, price, value] = CFG.siege.civic.prices.wood;
  assert.equal(st.wood, old.wood - lot);
  assert.equal(st.gold, old.gold! + value);
  st.gold = price - 1;
  const wood = st.wood;
  s.order(0, { ...order, buy: true });
  assert.equal(st.wood, wood);
  st.gold = 2 * price;
  s.order(0, { ...order, buy: true }); s.order(0, { ...order, buy: true });
  assert.equal(st.wood, wood + 2 * lot); assert.equal(st.gold, 0);
});
const read = (o: object) => parse(JSON.stringify({ m: 'order', o }));
test('a market keeps stocks between the limits of its owner, and only while it stands', () => {
  const s = new Siege(1, ['king']), { prices } = CFG.siege.civic, st = s.stock[0];
  for (const o of [{ good: 'stone', buy: 40, sell: null }, { good: 'arms', buy: 0, sell: 6 }] as const) s.order(0, { t: 'standing', ...o });
  Object.assign(st, { stone: 0, arms: 20, gold: 500 }); run(s, 30); assert.equal(st.stone, 0); assert.equal(st.arms, 20);
  const b = site(s, 'market', -25, 0); b.built = 1;
  run(s, 60); assert.equal(st.stone, Math.ceil(40 / prices.stone[0]) * prices.stone[0]); assert.ok(st.arms! >= 6 && st.arms! < 6 + prices.arms[0]);
  // Without gold it sells first, and it leaves the rest alone.
  Object.assign(st, { stone: 0, arms: 12, gold: 0, iron: 90 }); run(s, 60); assert.ok(st.arms! < 9); assert.equal(st.iron, 90);
  s.order(0, { t: 'standing', good: 'stone', buy: 0, sell: null }); assert.equal(s.view(0).deals!.stone, undefined);
  const copy = new Siege(1, ['king']); copy.restore(structuredClone(s.checkpoint())); assert.deepEqual(copy.view(0).deals, s.view(0).deals);
  assert.ok(read({ t: 'standing', good: 'wood', buy: 40, sell: 80 })); assert.ok(read({ t: 'standing', good: 'wood', buy: 0, sell: null }));
  for (const bad of [{ buy: 80, sell: 40 }, { buy: -1, sell: null }, { buy: 1.5, sell: null }, { buy: 1e6, sell: null }, { buy: 0 }]) assert.equal(read({ t: 'standing', good: 'wood', ...bad }), null);
  assert.equal(read({ t: 'standing', good: 'gold', buy: 1, sell: null }), null);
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
  delete state.deals;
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

test('the town needs more than one garden at scale and an active inn restores tax revenue', () => {
  function town(people: number, beer: boolean) {
    const s = new Siege(5);
    stores(s);
    Object.assign(s.stock[0], { food: 5000, wood: 5000 });
    for (let i = s.people(0); i < people; i++) {
      s.add(0, 'spear', { x: CASTLES[0].x + 8 + i % 15, z: CASTLES[0].z + 16 + Math.floor(i / 15) });
    }
    site(s, 'orchard', -22, 10);
    if (beer) {
      site(s, 'hopyard', -22, -7);
      site(s, 'brewery', 21, -18);
      site(s, 'inn', 21, 10);
    }
    run(s, 120);
    const start = s.stock[0].gold!;
    let mood = 0, varied = 0, served = 0;
    for (let i = 0; i < 120; i++) {
      run(s, 1);
      const c = s.view(0).council!;
      mood += c.mood;
      varied += Number(c.varied);
      served += Number(c.served);
    }
    assert.equal(s.people(0), people);
    return { mood: mood / 120, varied, served, income: s.stock[0].gold! - start };
  }
  const small = town(20, false), large = town(100, false), inn = town(100, true);
  assert.ok(small.varied > 100 && small.mood > CFG.siege.civic.base);
  assert.ok(large.varied < 60 && large.mood < CFG.siege.civic.base);
  assert.ok(inn.served > 100 && inn.mood > large.mood + 15);
  assert.ok(inn.income > large.income * 1.4);
});

test('town pressure is bounded and tax collection responds to current morale', () => {
  const c = CFG.siege.civic, council = new Siege(7).view(0).council!;
  assert.equal(townDemand(c.demand.free), 0);
  assert.equal(townDemand(c.demand.free + 1), 1);
  assert.equal(townDemand(CFG.siege.roomDuel), c.demand.max);
  assert.equal(collectionRate({ ...council, mood: 0 }), c.minCollection);
  assert.equal(collectionRate({ ...council, mood: 100 }), 1);
  assert.equal(taxYield(100, { ...council, tax: 0 }), 0);
  assert.ok(taxYield(100, { ...council, mood: 100 }) < c.prices.wood[1]);
});
