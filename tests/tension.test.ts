import assert from 'node:assert/strict';
import test from 'node:test';
import { CASTLES, HOMES } from '../shared/map.ts';
import { Siege } from '../shared/siege.ts';
import type { Snapshot } from '../shared/types.ts';
import { Tension } from '../client/src/tension.ts';

test('a small assault on a keep has a sound field on both sides without ducking music', () => {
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
  assert.equal(a, 0);
  assert.equal(d, 0);
  assert.ok(defence.front && defence.front.size >= 8);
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
    assert.equal(level, 0);
    if (i < 30) assert.equal(t.front, null);
    if (i === 50) assert.equal(t.front?.size, 6);
  }
});

test('a lone fighter elsewhere does not hide a second battle', () => {
  const t = new Tension(), troop = (x: number) => ({ role: 'knight', mode: 'fight', x, z: 50 });
  const s = { units: [troop(-120), troop(10), troop(12), troop(15)], foes: [troop(8), troop(9), troop(11)] } as unknown as Snapshot;
  for (let i = 0; i < 40; i++) t.read({ ...s, time: i / 10 }, { x: 0, z: 0 }, -99);
  assert.equal(t.front?.size, 6);
});

test('neither side gets a music cue on approach and a large volley ducks the score', () => {
  const match = new Siege(1, ['king']), keep = CASTLES[1];
  const ids = Array.from({ length: 12 }, (_, i) => match.add(0, 'knight', { x: keep.x - 60, z: keep.z - 11 + i * 2 }).id);
  match.order(0, { t: 'move', ids, x: keep.x - 18, z: keep.z });
  const listeners = [new Tension(), new Tension()];
  let contact = false;
  for (let i = 0; i < 110; i++) {
    match.step();
    for (const side of [0, 1] as const) {
      const s = match.view(side);
      if (s.events.some(e => e.e === 'hit')) contact = true;
      const level = listeners[side].read(s, HOMES[side], -99);
      assert.equal(level, contact ? 2 : 0);
    }
  }
  assert.ok(contact);
});

test('a field army closing in never triggers a music cue', () => {
  const match = new Siege(1, ['king']), t = new Tension(), s = match.view(0);
  s.units = Array.from({ length: 5 }, (_, i) => ({ ...s.units[0], x: 0, z: i, role: 'knight', mode: 'walk' }));
  s.foes = Array.from({ length: 4 }, (_, i) => ({ id: String(i), side: 1, x: 24, z: i, mode: 'idle', masked: false, role: 'knight', load: null }));
  const move = (time: number, x: number) => {
    s.time = time;
    for (const u of s.units) u.x = x;
    return t.read(s, HOMES[0], -99);
  };
  assert.equal(move(0, 0), 0);
  assert.equal(move(1, -3), 0);
  assert.equal(move(2, 0), 0);
  assert.equal(move(7, 3), 0);
  assert.equal(move(9, -3), 0);
  assert.equal(move(11, 0), 0);
});

test('only contact in a large engagement ducks music, and distant hits cannot prolong it', () => {
  const match = new Siege(1, ['king']), t = new Tension(), s = match.view(0);
  const hit = { e: 'hit', fx: 0, fz: 5, x: 2, z: 5, side: 1, king: false, kind: 'blade', n: 10 } as const;
  s.units = Array.from({ length: 6 }, (_, i) => ({ ...s.units[0], x: 0, z: i, role: 'knight', mode: 'fight' }));
  s.foes = Array.from({ length: 5 }, (_, i) => ({ id: String(i), side: 1, x: 2, z: i, mode: 'fight', masked: false, role: 'knight', load: null }));
  const read = (time: number, events: Snapshot['events']) => t.read({ ...s, time, events }, HOMES[0], -99);
  assert.equal(read(1, [hit]), 0);
  assert.equal(t.front?.size, 11);
  s.foes.push({ ...s.foes[0], id: '5' });
  assert.equal(read(2, []), 0);
  assert.equal(read(3, [hit]), 2);
  assert.equal(read(6, [{ ...hit, x: 150 }]), 2);
  assert.equal(read(9, []), 0);
});
