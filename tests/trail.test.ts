import assert from 'node:assert/strict';
import test from 'node:test';
import { CFG } from '../shared/config.ts';
import { choice, useMap } from '../shared/map.ts';
import { Room } from '../shared/room.ts';
import { Siege } from '../shared/siege.ts';
import { WILD } from '../shared/sim.ts';
import { GRADES, TRAIL } from '../shared/trail.ts';
import type { ServerMsg } from '../shared/types.ts';

const enter = (stage: number, grade: (typeof GRADES)[number]) => { const got: ServerMsg[] = [], r = new Room('solo', 'solo'); r.march({ stage, grade }); r.join('Ty', (m) => got.push(m), 'me'); r.handle(0, { m: 'ready', on: true }); return { r, got }; };

test('every skirmish starts at once with its own land, lords and goods', () => {
  TRAIL.forEach((q, i) => { const allies = q.allies ?? []; assert.ok(choice(allies.length + q.foes.length + 1).includes(q.map), q.id); for (const grade of GRADES) {
    const { r, got } = enter(i, grade), start = got.find((m) => m.m === 'start')!; assert.equal(start.m === 'start' && start.map, q.map); assert.equal(start.m === 'start' && start.side, 0);
    assert.deepEqual(start.m === 'start' && start.realms.slice(1).map((v) => [v.lord, v.team, v.bot]), [...allies.map((f) => [f.lord, 0, true]), ...q.foes.map((f) => [f.lord, 1, true])]); const deed = q.deed?.[grade]; assert.deepEqual((r.sim as Siege).deed, deed ?? null); assert.equal((r.sim as Siege).armistice, deed?.t === 'night' || deed?.t === 'fair' ? Infinity : q.armistice?.[grade] ?? 0); for (const [k, n] of Object.entries(q.mine?.[grade] ?? {})) assert.equal(r.sim!.stock[0][k as 'wood'], n, `${q.id} ${grade} ${k}`);
  } }); useMap('realm');
});

test('the terms of a skirmish cannot be changed, and another try starts in the same castle', () => {
  const { r, got } = enter(3, 'normal'); r.handle(0, { m: 'surrender' }); assert.equal(r.phase, 'end');
  r.handle(0, { m: 'land', land: 'crown' }); r.handle(0, { m: 'chair', seat: 1, kind: 'closed' }); r.handle(0, { m: 'team', seat: 1, team: 0 }); r.handle(0, { m: 'level', seat: 0, level: 'light' });
  r.handle(0, { m: 'ready', on: true }); const starts = got.filter((m) => m.m === 'start'); assert.equal(starts.length, 2); assert.deepEqual(starts.map((m) => m.m === 'start' && [m.map, m.side, m.realms.length]), [['wells', 0, 3], ['wells', 0, 3]]); useMap('realm');
});

test('a saved skirmish still knows which one it is', () => {
  const { r } = enter(1, 'hard'); for (let i = 0; i < 40; i++) r.tick(); const back = Room.restore(structuredClone(r.checkpoint())), got: ServerMsg[] = []; back.reconnectSolo((m) => got.push(m));
  const room = got.find((m) => m.m === 'room'); assert.deepEqual(room?.m === 'room' && room.trek, { stage: 1, grade: 'hard' }); useMap('realm');
});

test('a wolf that was chasing somebody of a fallen kingdom goes on living', () => {
  const s = new Siege(3, ['king', 'knight'], ['even', 'even', 'even'], [0, 1, 1], 'wells'), prey = s.units.find((u) => u.side === 2 && u.role === 'knight')!, wolf = s.add(WILD, 'wolf', { x: prey.x + 9, z: prey.z });
  wolf.post = { x: wolf.x, z: wolf.z }; wolf.target = prey; s.defeat([2], 'surrender'); assert.equal(s.over, null); assert.equal(wolf.target, null); for (let i = 0; i < 100; i++) s.step(); assert.ok(wolf.post); useMap('realm');
});

test('during the armistice no kingdom can harm another, and afterwards it can', () => {
  const s = new Siege(3, ['king'], ['even', 'even'], [0, 1], 'realm'), mine = s.add(0, 'knight', { x: 0, z: 0 }), theirs = s.add(1, 'knight', { x: 3, z: 0 });
  s.armistice = 8; const whole = [mine.hp, theirs.hp]; for (let i = 0; i < 2; i++) s.step(); const key = s.view(0).foes.find((f) => f.side === 1 && f.role === 'knight')!.id; s.order(0, { t: 'attack', ids: [mine.id], target: key }); for (let i = 0; i < 70; i++) s.step();
  assert.deepEqual([mine.hp, theirs.hp], whole); assert.equal(mine.target, null); assert.ok(s.view(0).armistice);
  for (let i = 0; i < 60; i++) s.step(); assert.ok(mine.hp < whole[0] || theirs.hp < whole[1]); assert.equal(s.view(0).armistice, undefined); useMap('realm');
});

test('in the split skirmish each ally digs only his own, and the ally proposes a fair exchange', () => {
  const stage = TRAIL.findIndex((q) => q.split), { r, got } = enter(stage, 'normal'), sim = r.sim as Siege;
  assert.deepEqual([sim.banned[0], sim.banned[1], sim.banned[2]], [['quarry'], ['shaft'], []]);
  sim.order(0, { t: 'build', ids: [], x: 0, z: 0, what: 'quarry' }); assert.ok(sim.view(0).events.some((e) => e.e === 'denied' && e.why === 'ally'));
  sim.stock[1].stone = 200; sim.stock[1].iron = 0; let offer; for (let i = 0; i < 100 * CFG.tick && !offer; i++) { r.tick(); offer = sim.view(0).offers?.find((o) => o.from === 1 && o.give.stone); }
  assert.ok(offer?.want.iron, String(got.length)); useMap('realm');
});
