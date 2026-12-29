import assert from 'node:assert/strict';
import test from 'node:test';
import { CalmRotation } from '../client/src/calmMusic.ts';
import { LANDS, useMap } from '../shared/map.ts';

const yes = () => 0, no = () => 0.9;

test('river is in the ordinary Siege rotation; autumn only on maps with autumn land', () => {
  const music = new CalmRotation();
  for (const map of ['realm', 'cherry', 'bells', 'pass', 'wells'] as const) {
    useMap(map);
    const autumn = LANDS.some(l => l.b === 'autumn');
    const before = music.reset(true, autumn, 0, yes);
    const round = Array.from({ length: autumn ? 5 : 4 }, () => music.next());
    assert.equal(new Set(round).size, round.length);
    assert.ok(round.includes('river'));
    assert.equal(round.includes('autumn'), autumn);
    assert.equal(round.includes('mist'), false);
    assert.equal(round.at(-1), before);
  }
  music.reset(false, true, 0, yes);
  assert.deepEqual(Array.from({ length: 3 }, () => music.next()), ['council', 'hymn', 'bed']);
});

test('some nights have music, a silent night makes the next one likelier, and pieces alternate', () => {
  const music = new CalmRotation(), at = (dusk: number, now: number, roll: number, free = true) => music.night(dusk, now, free, () => roll);
  music.reset(true, true, 0, yes);
  assert.equal(at(0.9, 0, 0), null, 'joining at night is not a nightfall');
  at(0, 10, 0); assert.equal(at(0.1, 280, 0), null, 'still light');
  const first = at(0.4, 290, 0.7); assert.ok(first === 'mist' || first === 'dread'); assert.equal(music.asleep, true);
  assert.equal(at(1, 300, 0), null, 'one piece a night');
  at(0, 360, 0); assert.equal(music.asleep, false);
  assert.equal(at(0.4, 650, 0.7), null, 'a second night in a row is less likely');
  at(0, 720, 0); const next = at(0.4, 1010, 0.7); assert.ok(next && next !== first);
  at(0, 1080, 0); assert.equal(at(0.4, 1370, 0, false), null, 'not in a battle');
  assert.ok(at(1, 1380, 0), 'but soon after it');
  at(0, 1440, 0); at(0.4, 1730, 0, false); assert.equal(at(1, 1770, 0), null, 'too late');
  let nights = 0, played = 0; const r = new CalmRotation(); r.reset(true, false, 0);
  for (; nights < 4000; nights++) { r.night(0, 0, true); if (r.night(1, 0, true)) played++; }
  assert.ok(played > 2100 && played < 2500, `${played} of ${nights}`);
  music.reset(false, true, 0, yes); at(0, 0, 0); assert.equal(at(1, 1, 0), null, 'hoods unchanged'); assert.equal(music.asleep, false);
});

test('fog music is an occasional onset cue after at least a minute of silence', () => {
  const music = new CalmRotation();
  music.reset(true, true, 0, yes);
  assert.equal(music.fog('fog', 100, true, yes), false, 'initial fog is not an onset');
  music.fog('sun', 101, true, yes);
  assert.equal(music.fog('fog', 102, true, yes), false, 'opening is not interruptible');
  music.rest(110);
  music.fog('sun', 132, true, yes);
  assert.equal(music.fog('fog', 150, true, yes), false, 'short rest');
  assert.equal(music.fog('fog', 200, true, yes), false, 'no late trigger during same fog');
  music.fog('sun', 201, true, yes);
  assert.equal(music.fog('fog', 202, false, yes), false, 'not during music, combat or ending');
  music.fog('sun', 210, true, yes);
  assert.equal(music.fog('fog', 211, true, no), false, 'random roll can decline');
  music.fog('sun', 212, true, yes);
  assert.equal(music.fog('fog', 213, true, yes), true);
  assert.equal(music.fog('fog', 214, true, yes), false, 'only a single roll for each onset');
  assert.equal(music.next(), 'council', 'weather cue does not advance ordinary rotation');
  music.reset(false, true, 300, yes);
  music.rest(310); music.fog('sun', 400, true, yes);
  assert.equal(music.fog('fog', 405, true, yes), false, 'hoods unchanged');
});

import { Music } from '../client/src/music.ts';
import { recorded } from '../client/src/levels.ts';
import { existsSync } from 'node:fs';

test('new tracks are packaged and have measured playback trims', () => {
  for (const id of ['music/autumn-road', 'music/lanterns-in-the-mist', 'music/the-river-keeper']) {
    assert.ok(recorded(id), id);
    assert.ok(existsSync(new URL('../client/public/audio/' + id + '.ogg', import.meta.url)), id);
  }
});

test('Music uses snapshot weather to play a finite mist cue and then resumes the ordinary rotation', async t => {
  const requested: string[] = [], media: MockAudio[] = [];
  class MockAudio {
    loop = true; onended: (() => void) | null = null; currentTime = 0;
    constructor(_url: string) { media.push(this); }
    play() { return Promise.resolve(); }
    pause() {}
  }
  class MockContext {
    static current: MockContext;
    currentTime = 0; destination = {};
    constructor() { MockContext.current = this; }
    createGain() { return { gain: { value: 0, setTargetAtTime() {} }, connect() {} }; }
    createMediaElementSource() { return { connect() {} }; }
  }
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(Math, 'random', () => 0);
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    requested.push(url);
    return new Response(new Uint8Array([0]));
  });
  const globals = globalThis as unknown as Record<string, unknown>;
  const oldContext = globals.AudioContext, oldAudio = globals.Audio;
  globals.AudioContext = MockContext; globals.Audio = MockAudio;
  const flush = () => new Promise<void>(resolve => setImmediate(resolve));
  try {
    const music = new Music();
    music.match(true, true);
    const tick = async (now: number, weather: 'sun' | 'fog') => {
      MockContext.current.currentTime = now;
      music.setTension(0, false, weather);
      await flush();
    };
    await tick(0, 'sun');
    assert.deepEqual(requested, []);
    await tick(12, 'sun');
    assert.deepEqual(requested, ['/audio/music/quiet-council.ogg']);
    assert.equal(media[0].loop, false);
    MockContext.current.currentTime = 35; media[0].onended!();
    await tick(100, 'fog');
    assert.equal(requested.at(-1), '/audio/music/lanterns-in-the-mist.ogg');
    assert.equal(media[1].loop, false);
    await tick(101, 'fog');
    assert.equal(requested.length, 2);
    MockContext.current.currentTime = 153; media[1].onended!();
    await tick(192, 'sun');
    assert.equal(requested.length, 2);
    await tick(193, 'sun');
    assert.equal(requested.at(-1), '/audio/music/day-hymn-2.ogg');
    // Nightfall: a night piece takes over from the day piece.
    MockContext.current.currentTime = 220; music.setTension(0, false, 'sun', 0.5); await flush();
    assert.equal((music as unknown as { calm: string }).calm, 'mist');
    const before = requested.length;
    MockContext.current.currentTime = 340; music.setTension(0, false, 'sun', 0.5); await flush(); assert.equal(requested.length, before, 'no day piece in the dark');
    music.setTension(0, false, 'sun', 0.1); await flush(); assert.equal((music as unknown as { resting: boolean }).resting, true, 'it fades at daybreak');
    MockContext.current.currentTime = 380; music.setTension(0, false, 'sun', 0); await flush(); assert.match(requested.at(-1)!, /music-bed|autumn-road|river-keeper/);
  } finally {
    if (oldContext === undefined) delete globals.AudioContext; else globals.AudioContext = oldContext;
    if (oldAudio === undefined) delete globals.Audio; else globals.Audio = oldAudio;
  }
});
