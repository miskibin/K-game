import assert from 'node:assert/strict';
import test from 'node:test';
import { CASTLES, HOMES } from '../shared/map.ts';
import { Siege } from '../shared/siege.ts';
import type { Snapshot } from '../shared/types.ts';
import { Tension } from '../client/src/tension.ts';

test('a real keep under assault triggers the score without three defending soldiers', () => {
  const match = new Siege(1, ['king']), keep = CASTLES[1];
  const attack = new Tension(), defence = new Tension();
  for (let i = 0; i < 8; i++) match.add(0, 'knight', { x: keep.x - 26, z: keep.z - 10 + i * 2 });
  let a = 0, d = 0;
  for (let i = 0; i < 40; i++) {
    match.step();
    const seen = match.view(0);
    assert.ok(!seen.foes.some(u => u.mode === 'fight'));
    a = attack.read(seen, HOMES[0], -99);
    d = defence.read(match.view(1), HOMES[1], -99);
  }
  assert.equal(a, 2);
  assert.equal(d, 2);
  assert.ok(attack.front && attack.front.size >= 8);
  const empty = { ...match.view(0), events: [], units: [], foes: [] };
  for (let i = 0; i <= 12; i++) a = attack.read({ ...empty, time: empty.time + i }, HOMES[0], -99);
  assert.equal(a, 0);
  assert.equal(attack.front, null);
});

test('one knight drawing repeated fire does not sound like an army', () => {
  const match = new Siege(1, ['king']), keep = CASTLES[1], music = new Tension();
  match.add(0, 'knight', { x: keep.x - 26, z: keep.z });
  for (let i = 0; i < 50; i++) {
    match.step();
    assert.notEqual(music.read(match.view(0), HOMES[0], -99), 2);
    assert.equal(music.front, null);
  }
});

test('three fighters breaching a gate count, a group passing through does not', () => {
  const match = new Siege(1, ['king']), t = new Tension();
  for (let i = 0; i < 3; i++) match.add(0, 'knight', { x: 10, z: 5 + i });
  const scene = match.view(0);
  scene.towers = [{ ...scene.towers[0], kind: 'gate', side: 1, x: 12, z: 6 }];
  for (let i = 1; i < 60; i++) {
    scene.time = i / 10;
    scene.events = i === 30 || i === 42 ? [{ e: 'hit', fx: 10, fz: 5, x: 12, z: 6, side: 1, king: false, kind: 'blade', n: 10 }] : [];
    const level = t.read(scene, HOMES[0], -99);
    if (i < 30) assert.equal(level, 0);
    if (i === 50) assert.equal(level, 2);
  }
});

test('a lone fighter elsewhere does not hide a second battle', () => {
  const t = new Tension(), troop = (x: number) => ({ role: 'knight', mode: 'fight', x, z: 50 });
  const s = { units: [troop(-120), troop(10), troop(12), troop(15)], foes: [troop(8), troop(9), troop(11)] } as unknown as Snapshot;
  for (let i = 0; i < 40; i++) t.read({ ...s, time: i / 10 }, { x: 0, z: 0 }, -99);
  assert.equal(t.front?.size, 6);
});
