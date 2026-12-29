import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../shared/config.ts';
import { CASTLES } from '../shared/map.ts';
import { Siege } from '../shared/siege.ts';
import { maxHp } from '../shared/sim.ts';
import type { Build, Commodity, Order } from '../shared/types.ts';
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
    for (const value of [0, 1, 2, 3, 4]) assert.ok(read({ t: 'policy', key, value }));
    for (const value of [-1, 0.5, 5, '1', null]) assert.equal(read({ t: 'policy', key, value }), null);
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
test('small purchases use the quoted amount and cannot overdraw the treasury', () => {
  const s = new Siege(1), st = s.stock[0], wood = st.wood;
  const order = { t: 'trade', good: 'wood', buy: true, small: true } as const;
  assert.deepEqual(read(order), { m: 'order', o: order });
  for (const small of [0, 1, -1, 'true', null, false]) assert.equal(read({ ...order, small }), null);
  assert.equal(read({ ...order, buy: false }), null);
  st.gold = 30;
  s.order(0, order);
  assert.equal(st.wood, wood + 10);
  assert.equal(st.gold, 15);
  s.order(0, order);
  s.order(0, order);
  assert.equal(st.wood, wood + 20);
  assert.equal(st.gold, 0);
  for (const good of Object.keys(CFG.siege.civic.prices) as Commodity[]) {
    const [lot, price] = CFG.siege.civic.prices[good], n = CFG.siege.civic.small[good];
    assert.ok(n > 0 && n < lot);
    const before = st[good] ?? 0;
    st.gold = price;
    s.order(0, { ...order, good });
    assert.equal(st[good], before + n);
    assert.equal(st.gold, price - Math.ceil(n * price / lot));
  }
});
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
test('old policy levels keep their meaning and new intermediate levels survive reload', () => {
  const s = new Siege(7), state = structuredClone(s.checkpoint());
  delete state.policyLevels;
  Object.assign((state.councils as object[])[0], { tax: 1, ration: 2 });
  s.restore(state);
  assert.equal(s.view(0).council!.tax, 2);
  assert.equal(s.view(0).council!.ration, 4);
  s.order(0, { t:'policy', key:'tax', value:1 });
  s.order(0, { t:'policy', key:'ration', value:3 });
  const copy = new Siege(7);
  copy.restore(structuredClone(s.checkpoint()));
  assert.equal(copy.view(0).council!.tax, 1);
  assert.equal(copy.view(0).council!.ration, 3);
});
test('each step raises tax receipts or food consumption and changes mood', () => {
  for (const key of ['tax', 'ration'] as const) {
    const samples = ([0,1,2,3,4] as const).map(value => {
      const s = new Siege(7);
      s.order(0, { t:'policy', key, value });
      s.step();
      return { ...s.stock[0], target:s.view(0).council!.target };
    });
    samples.slice(1).forEach((q,i) => {
      const prev = samples[i];
      if (key === 'tax') assert.ok(q.gold! > prev.gold! && q.target < prev.target);
      else assert.ok(q.food < prev.food && q.target > prev.target);
    });
  }
});
test('meals, taxation and happiness affect actual stocks and arrival times', () => {
  const rich = new Siege(6, ['king']),
    poor = new Siege(6, ['king']);
  rich.order(0, { t: 'policy', key: 'tax', value: 0 });
  rich.order(0, { t: 'policy', key: 'ration', value: 4 });
  poor.order(0, { t: 'policy', key: 'tax', value: 4 });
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
    s.order(0, { t: 'policy', key: 'tax', value: 4 });
    for (let n = 1; n < CFG.tick; n++) s.step();
    s.order(0, { t: 'policy', key: 'tax', value: 0 });
    s.step();
  }
  assert.ok(s.view(0).council!.mood < CFG.siege.civic.base);
});
