import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CFG } from '../shared/config.ts';
import { Siege } from '../shared/siege.ts';
import { Sim } from '../shared/sim.ts';
import { parse } from '../shared/validate.ts';

function camp() {
  const s = new Siege(5, ['king', 'peasant', 'peasant']);
  s.stock[0] = { food: 200, wood: 200, bread: 100, arms: 5 };
  const build = (x: number) => s.order(0, { t: 'build', what: 'barracks', ids: [], x, z: -80 });
  const finish = () => {
    const site = s.works(0)[0];
    for (let i = 0; i < 30 * CFG.tick && site.built < 1; i++) s.step();
    assert.equal(site.built, 1);
  };
  return { s, build, finish };
}

test('even an unfinished barracks reserves the single slot until demolition', () => {
  const { s, build, finish } = camp();
  build(-122);
  const first = s.works(0)[0];
  assert.ok(first.built < 1);
  for (const completed of [false, true]) {
    if (completed) finish();
    const wood = s.stock[0].wood;
    build(-156);
    assert.equal(s.stock[0].wood, wood);
    assert.equal(s.works(0).length, 1);
    assert.ok(s.view(0).events.some(e => e.e === 'denied' && e.why === 'many'));
  }
  s.order(0, { t: 'raze', id: first.id });
  build(-156);
  assert.equal(s.works(0).length, 1);
  assert.notEqual(s.works(0)[0].id, first.id);
});

test('one templar costs four knights and trains only in a completed stronghold barracks', () => {
  const { s, build, finish } = camp();
  const o = { t: 'buy', role: 'templar' } as const;
  const msg = { m: 'order', o };
  assert.deepEqual(parse(JSON.stringify(msg)), msg);
  const hoods = new Sim(5);
  hoods.order(0, o);
  assert.equal(hoods.queue[0].length, 0);
  build(-122);
  s.order(0, o);
  assert.equal(s.queue[0].length, 0);
  finish();
  s.forts[0] = 2;
  const { bread, arms } = CFG.siege.hire.knight;
  s.stock[0] = { food: 200, bread: 4 * bread! - 1, wood: 0, arms: 4 * arms!, gold: CFG.siege.hire.templar.gold };
  s.order(0, o);
  assert.equal(s.queue[0].length, 0);
  s.stock[0].bread!++;
  s.stock[0].arms!--;
  s.order(0, o);
  assert.equal(s.queue[0].length, 0);
  assert.equal(s.stock[0].bread, 4 * bread!);
  s.stock[0].arms!++;
  s.order(0, o);
  assert.equal(s.stock[0].bread, 0);
  assert.equal(s.stock[0].arms, 0);
  assert.equal(s.view(0).queue[0].role, 'templar');
  for (let i = 0; i < (CFG.spawnTime + 1) * CFG.tick; i++) s.step();
  const t = s.view(0).units.find(u => u.role === 'templar');
  assert.ok(t);
  assert.equal(s.units.find(u => u.id === t.id)?.hp, CFG.hp.templar * CFG.siege.soldierTough);
});

test('an unsupported templar beats a pair of knights and falls to three in the open', () => {
  for (const count of [2, 3]) {
    const s = new Siege(1, ['king']);
    const t = s.add(0, 'templar', { x: -60, z: -20 });
    const rivals = Array.from({ length: count }, (_, i) => {
      const a = i * 2 * Math.PI / count;
      return s.add(1, 'knight', { x: t.x + 5 * Math.cos(a), z: t.z + 5 * Math.sin(a) });
    });
    for (const u of rivals) u.target = t;
    t.target = rivals[0];
    for (let i = 0; i < CFG.tick * 30 && t.alive && rivals.some(u => u.alive); i++) s.step();
    assert.equal(t.alive, count === 2);
    assert.equal(rivals.some(u => u.alive), count === 3);
  }
});
