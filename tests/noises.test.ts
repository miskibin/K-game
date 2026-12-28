import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { recorded } from '../client/src/levels.ts';
import { Fauna, KIND, animal } from '../client/src/world/beasts.ts';
import { HABITS, WAYS, bites, cues, habit } from '../client/src/world/habits.ts';
import { CALLS, FEET, SLOTS, STEPS, footfalls, singer, takesOf, voiceOf } from '../client/src/world/noises.ts';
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
  for (const kind of Object.keys(KIND)) { assert.ok(recorded(`voice/${voiceOf(kind)}-1`) || kind === 'fish', kind); if (!['fish', 'eagle'].includes(kind)) assert.ok(FEET[kind], kind); }
});

test('young animals have their own calls and each movement has audio', () => {
  for (const cow of ['cow', 'cowred']) assert.equal(voiceOf(cow, true), 'beast-calf');
  assert.equal(voiceOf('sheep', true), 'beast-lamb');
  assert.ok(recorded('voice/beast-purr-1'));
  for (const slot of Object.keys(SLOTS) as (keyof typeof SLOTS)[]) {
    const takes = takesOf(slot);
    assert.ok(takes.length, slot);
    for (const take of takes) assert.equal(readFileSync(new URL('../client/public/audio/sfx/' + take + '.ogg', import.meta.url)).toString('ascii', 0, 4), 'OggS');
  }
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

test('a habit fits its kind, sounds while it lasts and leaves no trace in the pose', () => {
  for (const [kind, ways] of Object.entries(WAYS)) {
    assert.ok(KIND[kind], kind); for (const way of new Set(ways)) {
      const { long, cues: all } = HABITS[way], a = { ...animal(kind), seed: 3 }, look = () => JSON.stringify([a.hull, a.body, a.head].map((o) => [o.position.toArray(), o.rotation.y, o.rotation.z].flat().map((v) => +(v as number).toFixed(4) || 0)));
      const before = look(); let heard = 0, t = 0; for (; habit(a, way, t); t += 0.05) { a.hull.position.y = a.hull.rotation.z = 0; /* the usual pose does this in every frame */ heard += cues(way, t - 0.05, t).length; for (const o of [a.hull, a.body, a.head, ...a.legs, ...a.shins]) assert.ok([o.rotation.x, o.rotation.y, o.rotation.z].every((v) => Number.isFinite(v)), `${kind} ${way}`); }
      a.head.rotation.y = Math.abs(a.head.rotation.y) < 0.12 ? 0 : a.head.rotation.y; assert.equal(look(), before, `${kind} ${way}`); assert.equal(heard, all.length, way); assert.ok(all.every(([at, s]) => at < long && SLOTS[s]), way);
    }
  }
});

test('grass is torn once for every jerk of the head', () => {
  let n = 0; for (let t = 0; t < 60; t += 1 / 30) n += bites(t, t + 1 / 30); assert.ok(n > 25 && n < 45, String(n));
});

test('every place for a sound is described for whoever records it', () => {
  const doc = readFileSync(new URL('../reference/dubbing.md', import.meta.url), 'utf8'); for (const s of Object.keys(SLOTS)) assert.ok(doc.includes(`animal-${s}-1`), s);
  for (const v of ['cow', 'calf', 'lamb', 'meerkat', 'eagle', 'purr']) assert.ok(doc.includes(`beast-${v}-1`), v);
});
