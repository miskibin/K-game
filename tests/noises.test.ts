import assert from 'node:assert/strict';
import test from 'node:test';
import { recorded } from '../client/src/levels.ts';
import { Fauna, KIND } from '../client/src/world/beasts.ts';
import { CALLS, FEET, MUTE, STEPS, footfalls, singer, voiceOf } from '../client/src/world/noises.ts';
import { useMap } from '../shared/map.ts';

const TURN = Math.PI * 2;
/** Watches one animal of every kind on the land for a while and notes what is heard. */
function listen(d: number, seconds: number, dt = 1 / 30) {
  const f = new Fauna(), calls: { kind: string; t: number }[] = [], steps = new Map<string, number>(), all = (f as unknown as { all: { kind: string; root: { position: { x: number; z: number } } }[] }).all; let t = 0;
  f.onCall = (kind) => calls.push({ kind, t }); f.onStep = (kind) => steps.set(kind, (steps.get(kind) ?? 0) + 1);
  for (const a of new Map(all.map((q) => [q.kind, q])).values()) for (let i = 0; i < seconds / dt; i++, t += dt) f.update(dt, [], { x: a.root.position.x, z: a.root.position.z, d }, t);
  f.dispose(); return { calls, steps, t };
}

test('feet are heard once for every beat of a gait, however long a frame takes', () => {
  for (const frame of [0.01, 0.13, 0.9]) { let n = 0, at = 0; for (let i = 0; at < TURN * 25 - 0.001; i++) { const to = Math.min(TURN * 25, at + frame); n += footfalls(at, to, 4); at = to; } assert.equal(n, 100); }
  assert.equal(footfalls(1.2, 1.2, 4), 0);
});

test('every animal has a voice or is known to have none, and every walker has feet', () => {
  for (const kind of Object.keys(KIND)) { assert.equal(recorded(`voice/${voiceOf(kind)}-1`), !MUTE.has(kind), kind); if (!['fish', 'eagle'].includes(kind)) assert.ok(FEET[kind], kind); }
});

test('the closest animal sings most, the same kind seldom twice', () => {
  const all = [{ who: { kind: 'cow' }, d: 2 }, { who: { kind: 'sheep' }, d: 30 }], count = (last: string) => { let n = 0; for (let i = 0; i < 100; i++) if (singer(all, last, (i + 0.5) / 100)!.kind === 'cow') n++; return n; };
  assert.ok(count('') > 75); assert.ok(count('cow') < count('')); assert.equal(singer([], ''), null);
});

test('animals in the picture call now and then and rustle as they walk, and from high above they are silent', () => {
  useMap('balk'); const near = listen(40, 40); assert.ok(near.steps.size >= 4, [...near.steps.keys()].join()); assert.ok(near.calls.length > 5);
  assert.ok(near.calls.length < near.t / 2, `${near.calls.length} calls in ${near.t} s`);
  assert.ok(near.calls.some((c) => c.kind.startsWith('cow')), 'cows ring their bells');
  assert.equal(listen(STEPS + 1, 5).steps.size, 0); assert.ok(CALLS > STEPS);
});
