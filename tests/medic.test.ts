import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CFG } from '../shared/config.ts';
import { Siege } from '../shared/siege.ts';
import { Sim } from '../shared/sim.ts';
import type { GameEvent, Order } from '../shared/types.ts';
import { parse } from '../shared/validate.ts';

const { medic: M, ward: W } = CFG.siege, F = { x: -60, z: -20 }, run = (s: Siege, sec: number) => { for (let i = 0; i < sec * CFG.tick; i++) s.step(); };

test('a medic is hired in the stronghold only', () => {
  const o: Order = { t: 'buy', role: 'medic' }, msg = { m: 'order', o }; assert.deepEqual(parse(JSON.stringify(msg)), msg);
  const hoods = new Sim(5); hoods.order(0, o); assert.equal(hoods.queue[0].length, 0);
  const s = new Siege(5); s.stock[0].bread = 50; s.stock[0].gold = 20; s.order(0, o); assert.equal(s.queue[0].length, 0); s.add(0, 'barracks', { x: -122, z: -80 }); s.order(0, o); assert.equal(s.queue[0][0]?.role, 'medic');
});

test('he walks to the worst wounded friend near him, heals him and never fights', () => {
  const s = new Siege(5, ['king']), m = s.add(0, 'medic', F), a = s.add(0, 'knight', { x: F.x + 10, z: F.z }), b = s.add(0, 'knight', { x: F.x - 9, z: F.z }), far = s.add(0, 'knight', { x: F.x + 45, z: F.z }); a.hp = 40; b.hp = 150; far.hp = 40;
  run(s, 3); assert.ok(a.hp > 40, 'the worst one first'); assert.equal(b.hp, 150); assert.equal(m.mode, 'work');
  run(s, 25); assert.equal(a.hp, CFG.hp.knight * CFG.siege.soldierTough); assert.equal(b.hp, CFG.hp.knight * CFG.siege.soldierTough); assert.equal(far.hp, 40, 'too far away');
});

test('sent against a rival he comes along, but strikes nobody', () => {
  const s = new Siege(5, ['king']), m = s.add(0, 'medic', F), foe = s.add(1, 'peasant', { x: F.x + 18, z: F.z }); run(s, 0.3); const seen = s.view(0).foes.find((f) => f.role === 'peasant')!; s.order(0, { t: 'attack', ids: [m.id], target: seen.id }); run(s, 4); assert.ok(m.x > F.x + 3); assert.equal(foe.hp, CFG.hp.peasant); assert.equal(m.target, null);
});

test('an order comes before the wounded', () => {
  const s = new Siege(5, ['king']), m = s.add(0, 'medic', F), a = s.add(0, 'knight', { x: F.x + 8, z: F.z }); a.hp = 20; run(s, 0.5);
  s.order(0, { t: 'move', ids: [m.id], x: F.x - 30, z: F.z }); run(s, 9); assert.ok(m.x < F.x - 25, `${m.x}`);
});

test('fresh wounds close slower, and engines are not for him', () => {
  const s = new Siege(5, ['king']), a = s.add(0, 'knight', F), r = s.add(0, 'ram', { x: F.x + 3, z: F.z + 3 }); s.add(0, 'medic', { x: F.x + 2, z: F.z }); a.hp = 20; r.hp = 100; run(s, 1); const calm = a.hp; a.hp = 20; for (let i = 0; i < CFG.tick; i++) { a.hurt = s.time; s.step(); }
  assert.ok(Math.abs(calm - 20 - M.heal) < 2 && Math.abs(a.hp - 20 - M.rush) < 1.5, `${calm} ${a.hp}`); assert.equal(r.hp, 100);
});

test('people beside a templar feel less of every blow, once and not himself', () => {
  const blow = (near: number, templars = 1) => { const s = new Siege(5, ['king']), k = s.add(0, 'knight', F); for (let i = 0; i < templars; i++) s.add(0, 'templar', { x: F.x + near, z: F.z + i }); const foe = s.add(1, 'archer', { x: F.x - 10, z: F.z }); foe.target = k; k.guard = false; for (let i = 0; i < 40 && k.hp === CFG.hp.knight * CFG.siege.soldierTough; i++) { k.target = null; s.step(); } return { lost: CFG.hp.knight * CFG.siege.soldierTough - k.hp, s, k }; };
  const plain = blow(W.radius + 6).lost, one = blow(2), two = blow(2, 2).lost; assert.ok(plain > 0); assert.ok(Math.abs(one.lost / plain - W.take) < 0.02, `${one.lost} ${plain}`); assert.ok(Math.abs(two - one.lost) < 0.01);
  const v = one.s.view(0); assert.equal(v.units.find((u) => u.role === 'knight')?.ward, true); assert.equal(v.units.find((u) => u.role === 'templar')?.ward, undefined); assert.equal(v.units.find((u) => u.role === 'king')?.ward, undefined);
});

test('rivals learn of shelter and healing only what they see', () => {
  const s = new Siege(5, ['king']), a = s.add(0, 'knight', { x: -110, z: -60 }); s.add(0, 'medic', { x: -108, z: -60 }); s.add(0, 'templar', { x: -112, z: -60 }); a.hp = 20; const seen: GameEvent[] = [], own: GameEvent[] = [];
  for (let i = 0; i < 5 * CFG.tick; i++) { s.step(); seen.push(...s.view(1).events); own.push(...s.view(0).events); }
  assert.ok(own.some((e) => e.e === 'cure')); assert.ok(!seen.some((e) => e.e === 'cure'));
  s.add(1, 'knight', { x: -100, z: -50 }).hp = 9999; run(s, 0.5); const foes = s.view(1).foes; assert.ok(foes.some((f) => f.role === 'medic')); assert.ok(!foes.some((f) => 'ward' in f));
});
