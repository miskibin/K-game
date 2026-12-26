import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../shared/config.ts';
import { Room } from '../shared/room.ts';
import type { ServerMsg } from '../shared/types.ts';

for (const game of ['siege', 'hoods'] as const) test(`solo ${game} continues after a structured clone, including bots and teams`, () => {
  const match = new Room('local', 'solo');
  match.game = game;
  match.join('Player', () => {}, 'private');
  match.handle(0, { m: 'chair', seat: 2, kind: 'normal' });
  match.handle(0, { m: 'chair', seat: 3, kind: 'hard' });
  match.handle(0, { m: 'team', seat: 0, team: 2 });
  match.handle(0, { m: 'ready', on: true });
  for (let i = 0; i < 450; i++) match.tick();
  const data = structuredClone(match.checkpoint());
  assert.equal('token' in data.seats[0], false);
  assert.throws(() => Room.restore({ ...data, version: 99 }));
  const loaded = Room.restore(data), messages: ServerMsg[] = [];
  loaded.reconnectSolo(m => messages.push(m));
  assert.deepEqual(messages.map(m => m.m), ['room', 'start', 'snap']);
  const start = messages[1];
  assert.ok(start.m === 'start' && start.side === data.sideOf[0] && start.realms.length === 4);
  assert.equal(loaded.sim!.time, match.sim!.time);
  for (let i = 0; i < 300; i++) { match.tick(); loaded.tick(); messages.length = 0; }
  for (const side of match.sim!.sides) {
    const expected = JSON.stringify(match.sim!.view(side));
    assert.ok(JSON.stringify(loaded.sim!.view(side)) === expected, `divergence on side ${side}`);
  }
});

test('only an active solo match can be saved', () => {
  const match = new Room('local', 'solo');
  match.join('Player', () => {}, 'private');
  assert.throws(() => match.checkpoint());
  match.handle(0, { m: 'ready', on: true });
  match.handle(0, { m: 'surrender' });
  assert.throws(() => match.checkpoint());
  const table = new Room('abcd', 'table');
  table.join('Player', () => {}, 'private');
  table.handle(0, { m: 'chair', seat: 1, kind: 'easy' });
  table.handle(0, { m: 'ready', on: true });
  assert.equal(table.phase, 'play');
  assert.throws(() => table.checkpoint());
});

test('a saved marching column keeps its goals and combat stance', () => {
  const match = new Room('local', 'solo');
  match.game = 'siege';
  match.join('Player', () => {}, 'private');
  match.handle(0, { m: 'ready', on: true });
  const sim = match.sim!;
  const ids = Array.from({ length: 12 }, (_, i) => sim.add(0, 'knight', { x: -128, z: -72 + i * 2 }).id);
  sim.order(0, { t: 'stance', ids, stance: 'fury' });
  sim.order(0, { t: 'move', ids, x: 60, z: 30 });
  for (let i = 0; i < 20; i++) match.tick();
  const saved = structuredClone(match.checkpoint());
  assert.ok(saved.sim.columns.length > 0);
  const loaded = Room.restore(saved);
  loaded.reconnectSolo(() => {});
  for (let i = 0; i < 50; i++) { match.tick(); loaded.tick(); }
  const troops = (r: Room) => r.sim!.view(0).units.filter(u => ids.includes(u.id));
  const army = troops(loaded);
  assert.equal(army.length, ids.length);
  assert.ok(army.every(u => u.stance === 'fury'));
  assert.deepEqual(army, troops(match));
});

test('a match saved before the books were kept still loads and ends', () => {
  const match = new Room('local', 'solo'); match.game = 'siege'; match.join('Player', () => {}, 'private'); match.handle(0, { m: 'ready', on: true }); for (let i = 0; i < 600; i++) match.tick();
  const old = structuredClone(match.checkpoint()), sim = old.sim as Record<string, unknown>; delete sim.made; delete sim.sworn; delete (sim.log as Record<string, unknown>).goods;
  const loaded = Room.restore(old); loaded.reconnectSolo(() => {}); for (let i = 0; i < 400; i++) loaded.tick(); loaded.sim!.finish(null, 'draw'); const { goods, time } = loaded.sim!.over!;
  assert.equal(goods.length, 2); assert.equal(goods[0].length, Math.floor(time / CFG.tally) + 1);
});

test('a match saved while dachshunds defend their ruler goes on just the same', () => {
  const match = new Room('local', 'solo');
  match.game = 'siege';
  match.join('Player', () => {}, 'private');
  match.handle(0, { m: 'ready', on: true });
  const sim = match.sim!, king = sim.king(0), dogs = (s: typeof sim) => s.units.filter((u) => u.alive && u.role === 'dog');
  sim.add(0, 'playground', { x: king.x + 14, z: king.z + 14 });
  for (let i = 0; i < (CFG.siege.pack.fresh + 2) * CFG.tick; i++) match.tick();
  const foes = [0, 1, 2].map((i) => sim.add(1, 'knight', { x: king.x + 3, z: king.z + i - 1 }));
  for (const f of foes) f.target = king;
  for (let i = 0; i < 2 * CFG.tick; i++) match.tick();
  assert.equal(dogs(sim).length, CFG.siege.pack.dogs);
  const loaded = Room.restore(structuredClone(match.checkpoint()));
  loaded.reconnectSolo(() => {});
  for (let i = 0; i < 30 * CFG.tick; i++) { match.tick(); loaded.tick(); }
  assert.ok(JSON.stringify(loaded.sim!.view(0)) === JSON.stringify(sim.view(0)));
  assert.deepEqual(dogs(loaded.sim!).map((u) => [u.x, u.z, u.hp]), dogs(sim).map((u) => [u.x, u.z, u.hp]));
});
