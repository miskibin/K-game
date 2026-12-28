import assert from 'node:assert/strict';
import test from 'node:test';
import { choice, useMap } from '../shared/map.ts';
import { Room } from '../shared/room.ts';
import { Siege } from '../shared/siege.ts';
import { WILD } from '../shared/sim.ts';
import { GRADES, TRAIL } from '../shared/trail.ts';
import type { ServerMsg } from '../shared/types.ts';

const enter = (stage: number, grade: (typeof GRADES)[number]) => { const got: ServerMsg[] = [], r = new Room('solo', 'solo'); r.march({ stage, grade }); r.join('Ty', (m) => got.push(m), 'me'); r.handle(0, { m: 'ready', on: true }); return { r, got }; };

test('every skirmish starts at once with its own land, lords and goods', () => {
  TRAIL.forEach((q, i) => { assert.ok(choice(q.foes.length + 1).includes(q.map), q.id); for (const grade of GRADES) {
    const { r, got } = enter(i, grade), start = got.find((m) => m.m === 'start')!; assert.equal(start.m === 'start' && start.map, q.map); assert.equal(start.m === 'start' && start.side, 0);
    assert.deepEqual(start.m === 'start' && start.realms.slice(1).map((v) => [v.lord, v.team, v.bot]), q.foes.map((f) => [f.lord, 1, true])); for (const [k, n] of Object.entries(q.mine?.[grade] ?? {})) assert.equal(r.sim!.stock[0][k as 'wood'], n, `${q.id} ${grade} ${k}`);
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
