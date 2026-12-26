import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CFG } from '../shared/config.ts';
import { HOMES, dist } from '../shared/map.ts';
import { Room } from '../shared/room.ts';
import { Siege } from '../shared/siege.ts';
import { Tactics } from '../shared/tactics.ts';
import type { ClientMsg, Lord, MyUnit, Order, ServerMsg, Snapshot } from '../shared/types.ts';
import { parse } from '../shared/validate.ts';
import { Warlord } from '../shared/warlord.ts';

const run = (s: Siege, sec: number) => { for (let i = 0; i < sec * CFG.tick; i++) s.step(); };

test('a good player saves the wounded, strikes the weakest and leaves a lost fight', () => {
  const me = (id: number, hp: number, x = 0): MyUnit => ({ id, role: 'knight', x, z: 0, hp, mode: 'fight' }) as unknown as MyUnit, foe = (id: string, hp: number, x = 1) => ({ id, role: 'knight', x, z: 0, hp }), home = { x: -100, z: 0 }, see = (units: MyUnit[], foes: object[]) => ({ time: 50, units, foes, towers: [] }) as unknown as Snapshot;
  let out: Order[] = [], mind = new Tactics(), s = see([me(1, 1), me(2, 1), me(3, 0.1)], [foe('a', 0.9), foe('b', 0.2)]); assert.equal(mind.fight(s, s.units, home, false, [], out), false);
  assert.deepEqual(out.find((o) => o.t === 'move'), { t: 'move', ids: [3], ...home }); assert.ok(mind.resting(s.units[2])); assert.deepEqual(out.find((o) => o.t === 'attack'), { t: 'attack', ids: [1, 2], target: 'b' });
  const crowd = ['a', 'b', 'c', 'd', 'e'].map((id) => foe(id, 1)); out = []; mind = new Tactics(); s = see([me(1, 1), me(2, 1)], crowd); assert.equal(mind.fight(s, s.units, home, false, [], out), true); assert.ok(mind.running(s)); assert.deepEqual(out, [{ t: 'move', ids: [1, 2], ...home }]);
  out = []; assert.equal(new Tactics().fight(s, s.units, home, true, [], out), false, 'nobody runs when there is nothing to save'); assert.ok(out.every((o) => o.t === 'attack'));
});

test('the host gives every bot a level and manners; nobody else may, and nonsense is refused', () => {
  const r = new Room('x'), got: ServerMsg[] = []; r.join('A', (m) => got.push(m), 'a'); r.join('B', () => {}, 'b'); const say = (i: number, m: ClientMsg) => { const ok = parse(JSON.stringify(m)); assert.ok(ok); r.handle(i, ok); };
  say(0, { m: 'chair', seat: 2, kind: 'hard' }); assert.equal(r.seats[2].kind, 'hard'); const was = r.seats[2].lord, other: Lord = was === 'baron' ? 'gromislaw' : 'baron';
  say(1, { m: 'lord', seat: 2, lord: other }); assert.equal(r.seats[2].lord, was); say(0, { m: 'lord', seat: 2, lord: other }); assert.equal(r.seats[2].lord, other); say(0, { m: 'lord', seat: 1, lord: other === 'baron' ? 'gromislaw' : 'baron' }); assert.equal(r.seats[1].lord, 'baron', 'a person has no lord to choose');
  const room = got.findLast((m) => m.m === 'room') as Extract<ServerMsg, { m: 'room' }>; assert.equal(room.chairs[2].lord, other); assert.equal(room.chairs[2].kind, 'hard');
  for (const bad of [{ m: 'lord', seat: 2, lord: 'nobody' }, { m: 'lord', seat: 9, lord: 'baron' }, { m: 'chair', seat: 2, kind: 'godlike' }]) assert.equal(parse(JSON.stringify(bad)), null);
});

for (const lord of ['baron', 'gromislaw', 'hrabina'] as const) test(`${lord}: a hard bot takes the castle of an easy one`, () => {
  let a = 9; const rnd = () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; }, s = new Siege(6), bots = [new Warlord(0, 'hard', rnd, [0, 1], lord), new Warlord(1, 'easy', rnd, [0, 1], lord)];
  while (!s.over && s.time < 2400) { s.step(); for (const k of [0, 1] as const) if (bots[k].due(s.time)) for (const o of bots[k].think(s.view(k))) s.order(k, o); } assert.equal(s.over?.winner, 0);
});

test('eighty people sent around a corner all arrive', () => {
  const s = new Siege(3), ids: number[] = []; for (let i = 0; i < 80; i++) ids.push(s.add(0, 'knight', { x: HOMES[0].x + (i % 10) * 1.4, z: HOMES[0].z + 24 + Math.floor(i / 10) * 1.4 }).id);
  const to = { x: 0, z: 0 }; s.order(0, { t: 'move', ids, ...to }); run(s, 90); const all = s.units.filter((u) => ids.includes(u.id) && u.alive), there = all.filter((u) => dist(u, to) < 25).length; assert.ok(there >= all.length * 0.95, `${there} of ${all.length}`);
});
