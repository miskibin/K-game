import assert from 'node:assert/strict';
import test from 'node:test';
import { level, recorded } from '../client/src/levels.ts';
import { Voices } from '../client/src/voices.ts';

/** A stand-in for the audio of the page: it only notes which file was played. */
function stage() {
  const played: string[] = [], ctx = { currentTime: 0, createBufferSource: () => ({ buffer: null as unknown, playbackRate: { value: 1 }, connect: (g: unknown) => g, stop() {}, start() { played.push((this.buffer as { file: string }).file); } }), createGain: () => ({ gain: { value: 0, setTargetAtTime() {} }, connect: (o: unknown) => o }) };
  const v = new Voices(ctx as unknown as AudioContext, {} as AudioNode, ''), bank = (v as unknown as { bank: Map<string, unknown> }).bank;
  const load = (line: string) => { let n = 0; while (recorded(`voice/${line}-${n + 1}`)) { n++; bank.set(`voice/${line}-${n}`, { file: `voice/${line}-${n}`, duration: 0.5 }); } return n; };
  return { v, ctx, played, load };
}

test('a battle is many voices: no cry comes back before several others were heard', () => {
  const { v, ctx, played, load } = stage(); assert.ok(level('voice/cry-hurt-1') > 0);
  for (const line of ['cry-hurt', 'cry-die']) {
    const n = load(line), rest = Math.floor(n / 2); assert.ok(n >= 7, line); played.length = 0;
    for (let i = 0; i < 300; i++) { ctx.currentTime += 10; v.world(line, 1); }
    assert.equal(played.length, 300); assert.equal(new Set(played).size, n);
    played.forEach((f, i) => assert.ok(!played.slice(Math.max(0, i - rest), i).includes(f), `${f} came back too soon`));
  }
});

test('a line with a single take can be said again and again', () => {
  const { v, ctx, played, load } = stage(); assert.equal(load('hrabina-win'), 1);
  for (let i = 0; i < 5; i++) { ctx.currentTime += 10; v.world('hrabina-win', 1); }
  assert.equal(played.length, 5);
});

test('the portrait follows the selected take on the audio clock until news interrupts', () => {
  const { v, ctx, load } = stage();
  assert.equal(v.exact('baron-lost', 2), null);
  load('baron-lost');
  v.on = false;
  assert.equal(v.exact('baron-lost', 2), null);
  v.on = true;
  ctx.currentTime = 20;
  const clip = v.exact('baron-lost', 2)!;
  assert.equal(clip.take, 'baron-lost-2');
  ctx.currentTime += .25;
  assert.equal(clip.position(), .25);
  load('news-danger');
  v.news('news-danger');
  assert.equal(clip.position(), -1);
});
