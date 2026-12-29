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
    await tick(247, 'sun');
    assert.equal(requested.length, 2);
    await tick(248, 'sun');
    assert.equal(requested.at(-1), '/audio/music/day-hymn-2.ogg');
  } finally {
    if (oldContext === undefined) delete globals.AudioContext; else globals.AudioContext = oldContext;
    if (oldAudio === undefined) delete globals.Audio; else globals.Audio = oldAudio;
  }
});
