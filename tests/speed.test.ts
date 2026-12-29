import test from 'node:test';
import assert from 'node:assert/strict';
import { desk } from '../client/src/desk.ts';
import { stores } from './houses.ts';
import type { Siege } from '../shared/siege.ts';
import { Room } from '../shared/room.ts';
import type { Snapshot } from '../shared/types.ts';
import { Unpacker } from '../shared/wire.ts';

test('2× runs twice the rules with the same number of page updates, including after a pause', t => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  t.mock.timers.enable({ apis: ['setInterval'] });
  const wire = new Unpacker(), times: number[] = [];
  const worker = desk(message => {
    if (message.t !== 'msg') return;
    const m = wire.open(message.m);
    if (m?.m === 'snap') { times.push(m.s.time); worker.hear({ t: 'got' }); }
  });
  t.after(() => worker.stop());
  worker.hear({ t: 'solo', kind: 'solo', game: 'siege', name: 'A', lord: 'baron' });
  worker.hear({ t: 'say', m: { m: 'ready', on: true } });
  function advance(speed: number, paused = false) {
    worker.hear({ t: 'pace', speed, paused });
    for (let i = 0; i < 120; i++) { now += 10; t.mock.timers.tick(10); }
    return times.splice(0);
  }
  assert.deepEqual(advance(1), Array.from({length: 12}, (_, i) => (i + 1) / 10));
  assert.deepEqual(advance(2), Array.from({length: 12}, (_, i) => (i + 7) / 5));
  assert.deepEqual(advance(2, true), []);
  assert.equal(advance(2).at(-1), 6);
  assert.equal(advance(1).at(-1), 7.2);
  worker.hear({ t: 'pace', speed: 2, paused: false });
  now += 300;
  t.mock.timers.tick(15);
  assert.deepEqual(times, [7.4]); // let input through before catching up with the rest
  t.mock.timers.tick(30);
  assert.deepEqual(times, [7.4, 7.6, 7.8]);
});

test('solo Siege keeps both steps of events in order and leaves the bots on the same timeline', () => {
  const match = new Room('local', 'solo'), normal: Snapshot[] = [], fast: Snapshot[] = [];
  match.game = 'siege';
  match.join('A', m => { if (m.m === 'snap') normal.push(m.s); }, 'a');
  match.handle(0, { m: 'ready', on: true });
  stores(match.sim as Siege);
  const copy = Room.restore(structuredClone(match.checkpoint()));
  copy.reconnectSolo(m => { if (m.m === 'snap') fast.push(m.s); });
  fast.length = 0;
  for (let i = 0; i < 60; i++) {
    for (const r of [match, copy]) r.handle(0, {m: 'order', o: {t: 'buy', role: 'knight'}});
    match.tick(); copy.tick(2);
    assert.equal(fast.length, 0);
    match.tick(); copy.tick(2);
    const [a, b] = normal.splice(0);
    assert.ok(a.events.some(e => e.e === 'denied'));
    assert.deepEqual(fast.splice(0), [{...b, events: [...a.events, ...b.events]}]);
  }
  assert.deepEqual(copy.checkpoint().bots, match.checkpoint().bots);
});
