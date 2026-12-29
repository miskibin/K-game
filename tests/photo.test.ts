import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stores } from './houses.ts';
import { CFG } from '../shared/config.ts';
import { HOMES } from '../shared/map.ts';
import { Room } from '../shared/room.ts';
import { Siege } from '../shared/siege.ts';
import type { ServerMsg, Snapshot } from '../shared/types.ts';

const sit = (kind: 'solo' | 'table') => {
  const got: Snapshot[] = [], r = new Room('x', kind); r.game = 'siege'; r.join('A', (m: ServerMsg) => { if (m.m === 'snap') got.push(m.s); }, 'a');
  if (kind === 'table') r.join('B', () => undefined, 'b'); return { r, got };
};

test('the picture view shows everybody to one side and leaves no trace', () => {
  const s = new Siege(3, ['king']); s.add(1, 'knight', { x: HOMES[1].x, z: HOMES[1].z + 8 }); for (let i = 0; i < 6; i++) s.step();
  assert.equal(s.view(0).foes.filter((f) => f.side === 1).length, 0); assert.ok(s.panorama(0).foes.filter((f) => f.side === 1).length >= 2);
  assert.equal(s.view(0).foes.filter((f) => f.side === 1).length, 0); assert.equal(s.sees(0, HOMES[1]), false);
  assert.equal(s.view(1).foes.filter((f) => f.side === 0).length, 0);
});

test('only a match against bots alone may be seen whole', () => {
  const { r, got } = sit('solo'); r.handle(0, { m: 'ready', on: true }); assert.equal(r.phase, 'play'); r.photo(true); assert.ok(got.at(-1)!.foes.some((f) => f.side !== got.at(-1)!.side && f.role === 'king'));
  r.photo(false); assert.ok(!got.at(-1)!.foes.some((f) => f.role === 'king'));
  const t = sit('table'); for (const i of [0, 1]) t.r.handle(i, { m: 'ready', on: true }); assert.equal(t.r.phase, 'play'); t.r.photo(true); t.r.tick(); assert.ok(!t.got.at(-1)!.foes.some((f) => f.role === 'king'));
});

test('alone with bots everybody may be in one team, and the bots build and keep the peace', () => {
  const { r } = sit('solo'); r.handle(0, { m: 'team', seat: 1, team: 0 }); r.handle(0, { m: 'ready', on: true }); assert.equal(r.phase, 'play');
  stores(r.sim as Siege);
  for (let i = 0; i < 400 * CFG.tick; i++) r.tick(); const s = r.sim as Siege; assert.equal(s.over, null); assert.deepEqual(s.teams, [0, 0]); assert.ok(s.units.filter((u) => u.alive && u.side === 1 && u.role === 'cottage').length > 0);
  const t = sit('table'); t.r.handle(0, { m: 'team', seat: 1, team: 0 }); for (const i of [0, 1]) t.r.handle(i, { m: 'ready', on: true }); assert.equal(t.r.phase, 'lobby');
});
