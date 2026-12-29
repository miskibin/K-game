import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../shared/config.ts';
import { GRANARIES } from '../shared/map.ts';
import { Room } from '../shared/room.ts';
import type { Siege } from '../shared/siege.ts';
import { stores } from './houses.ts';

function reload(r: Room) {
  const copy = Room.restore(structuredClone(r.checkpoint()));
  copy.reconnectSolo(() => {});
  return copy;
}

test('solo bots wait for the two completed starting buildings, even after a save at 2×', () => {
  let r = new Room('local', 'solo');
  r.game = 'siege';
  r.join('Player', () => {}, 'me');
  r.handle(0, { m: 'ready', on: true });
  const g = GRANARIES[0];
  const advance = (seconds: number) => { for (let i = 0; i < seconds * CFG.tick; i++) r.tick(2); };
  const buildings = () => r.sim!.works(1);
  advance(15);
  assert.equal(buildings().length, 0);
  r.handle(0, { m: 'order', o: { t: 'build', what: 'depot', ids: [], x: g.x + 14, z: g.z } });
  advance(30);
  assert.equal(r.sim!.works(0).find(u => u.role === 'depot')?.built, 1);
  r = reload(r);
  advance(5);
  assert.equal(buildings().length, 0);
  r.handle(0, { m: 'order', o: { t: 'build', what: 'barn', ids: [], x: g.x, z: g.z } });
  const barn = r.sim!.works(0).find(u => u.role === 'barn')!;
  assert.ok(barn);
  for (let n = 0; n < 30 * CFG.tick && barn.built < 1; n++) {
    assert.equal(buildings().length, 0);
    r.tick(2);
  }
  assert.equal(barn.built, 1);
  advance(5);
  assert.ok(buildings().some(u => u.role === 'barn'));
  assert.ok(buildings().some(u => u.role === 'depot'));
  r.handle(0, { m: 'order', o: { t: 'raze', id: barn.id } });
  assert.equal(barn.alive, false);
  r = reload(r);
  assert.equal(r.checkpoint().waitingForStores, false);
});

test('a rematch resets the opening and follows the human to the opposite castle', () => {
  const r = new Room('local', 'solo');
  r.game = 'siege';
  r.join('Player', () => {}, 'me');
  const start = () => r.handle(0, { m: 'ready', on: true });
  start();
  stores(r.sim as Siege);
  r.tick();
  assert.ok(r.sim!.works(1).length);
  r.handle(0, { m: 'surrender' });
  start();
  assert.equal(r.checkpoint().sideOf[0], 1);
  for (let i = 0; i < 30; i++) r.tick();
  assert.equal(r.sim!.works(0).length, 0);
  stores(r.sim as Siege, 1);
  for (let i = 0; i < 30; i++) r.tick();
  assert.ok(r.sim!.works(0).length);
});
