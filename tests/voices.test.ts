import assert from 'node:assert/strict';
import test from 'node:test';
import { level, recorded } from '../client/src/levels.ts';
import { speakerRole, Voices } from '../client/src/voices.ts';

/** A stand-in for the audio of the page: it only notes which file was played. */
function stage() {
  const played: string[] = [], ctx = { currentTime: 0, createBufferSource: () => ({ buffer: null as unknown, playbackRate: { value: 1 }, connect: (g: unknown) => g, stop() {}, start() { played.push((this.buffer as { file: string }).file); } }), createGain: () => ({ gain: { value: 0, setTargetAtTime() {} }, connect: (o: unknown) => o }) };
  const v = new Voices(ctx as unknown as AudioContext, {} as AudioNode, ''), bank = (v as unknown as { bank: Map<string, unknown> }).bank;
  const load = (line: string) => { let n = 0; while (recorded(`voice/${line}-${n + 1}`)) { n++; bank.set(`voice/${line}-${n}`, { file: `voice/${line}-${n}`, duration: 0.5 }); } return n; };
  return { v, ctx, played, load };
}

test('a mixed selection gives each eligible soldier one vote and leaves the ruler as a fallback', t => {
  const units = [
    { id: 1, role: 'king' }, { id: 2, role: 'witch' }, { id: 3, role: 'knight' },
    { id: 4, role: 'archer' }, { id: 5, role: 'archer' },
  ] as const;
  const ids = [1, 2, 3, 4, 5, 6]; // 6 is no longer alive.
  const roll = t.mock.method(Math, 'random');
  let knights = 0, archers = 0;
  for (let i = 0; i < ids.length; ++i) for (let j = 0; j < 3; ++j) {
    const rolls = [i / ids.length, j / 3];
    roll.mock.mockImplementation(() => rolls.shift()!);
    const role = speakerRole(ids, units);
    if (role === 'knight') knights++;
    if (role === 'archer') archers++;
  }
  assert.deepEqual([knights, archers], [6, 12]);
  roll.mock.mockImplementation(() => 0);
  assert.equal(speakerRole([1, 2, 6], units), 'king');
  assert.equal(speakerRole([2, 6], units), undefined);
  assert.equal(speakerRole([1], units), 'king');
  assert.equal(speakerRole([], units), undefined);
});

test('a battle is many voices: no cry comes back before several others were heard', () => {
  const { v, ctx, played, load } = stage(); assert.ok(level('voice/cry-hurt-1') > 0);
  for (const line of ['cry-hurt', 'cry-die']) {
    const n = load(line), rest = Math.floor(n / 2); assert.ok(n >= 7, line); played.length = 0;
    for (let i = 0; i < 300; i++) { ctx.currentTime += 10; v.world(line, 1); }
    assert.equal(played.length, 300); assert.equal(new Set(played).size, n);
    played.forEach((f, i) => assert.ok(!played.slice(Math.max(0, i - rest), i).includes(f), `${f} came back too soon`));
  }
});

test('inaudible hits do not consume a take and simultaneous injuries share a cooldown', t => {
  const { v, ctx, played, load } = stage();
  load('cry-hurt');
  t.mock.method(Math, 'random', () => 0);
  v.world('cry-hurt', 0);
  v.world('cry-hurt', .1, 1.7);
  ctx.currentTime = 2;
  v.world('cry-hurt', .1, 1.7);
  assert.deepEqual(played, ['voice/cry-hurt-1']);
  ctx.currentTime = 2.3;
  v.world('cry-hurt', .1, 1.7);
  assert.equal(played.length, 2);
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
  v.news('news-danger');
  assert.equal(clip.position(), .25, 'a line still loading cannot interrupt the current speaker');
  load('news-danger');
  v.news('news-danger');
  assert.equal(clip.position(), -1);
});

test('one village exchange gets either a rival line or the advisor, including when a lord is on cooldown', async t => {
  const { Rival } = await import('../client/src/rival.ts');
  const { v, load, played, ctx } = stage();
  for (const line of ['baron-lost', 'baron-took', 'news-village', 'news-lostvillage']) load(line);
  Object.assign(globalThis, { window: globalThis });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const random = t.mock.method(Math, 'random', () => 0.9);
  const r = new Rival('baron', 0, 1, v, () => {}, () => 0);
  r.resumeAt(3);
  const capture = (time: number, previous: 0 | 1 | 2 | null, owner: 0 | 1) => {
    ctx.currentTime = time;
    r.receive({ time, units: [], towers: [], hamlets: [{ owner }] } as unknown as import('../shared/types.ts').Snapshot);
    if (!r.village(previous, owner, true)) v.news(owner === 0 ? 'news-village' : 'news-lostvillage');
    t.mock.timers.tick(1000);
    t.mock.timers.tick(1000);
    assert.equal(played.length, 1);
    return played.pop()!;
  };
  assert.match(capture(90, 1, 0), /baron-lost/);
  assert.match(capture(100, 0, 1), /news-lostvillage/);
  assert.match(capture(180, 0, 1), /baron-took/);
  assert.match(capture(270, 2, 0), /news-village/);
  assert.match(capture(280, null, 0), /news-village/);
  random.mock.mockImplementation(() => 0.2);
  assert.match(capture(300, 1, 0), /news-village/);
  r.dispose();
});

test('a lord with nothing to remark on speaks every few minutes, waits for his face and does not repeat himself', async t => {
  const { Rival } = await import('../client/src/rival.ts');
  const { v, ctx, load } = stage(), said: [number, string][] = [];
  for (const line of ['baron-start', 'baron-chat', 'baron-refused', 'baron-bored']) load(line);
  Object.assign(globalThis, { window: globalThis });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let time = 0, face = false;
  const r = new Rival('baron', 0, 1, v, (text) => said.push([time, text]), () => 0, false, () => face);
  const run = (until: number) => { for (; time < until; time++) {
    ctx.currentTime = time; if (time % 20 === 0) r.fight();
    r.receive({ time, units: [], towers: [], hamlets: [] } as unknown as import('../shared/types.ts').Snapshot);
    for (let i = 0; i < 5; i++) t.mock.timers.tick(200);
  } };
  run(10); assert.equal(said.length, 0, 'no words before the portrait is there');
  face = true; run(12); assert.equal(said.length, 1);
  run(900); assert.ok(said.length >= 4 && said.length <= 5, `${said.length} remarks in a quarter of an hour`);
  assert.ok(said.every(([at], i) => !i || at - said[i - 1][0] >= 200));
  run(1500); const chat = said.slice(1).map(([, text]) => text); assert.equal(new Set(chat).size, chat.length);
  assert.equal(r.answer(2, false), false, 'only his own refusals'); run(1530); said.length = 0;
  time = 1700; assert.equal(r.answer(1, false), true); r.dispose();
});

test('every word of the own ruler about dachshunds is recorded, and nothing recorded is without words', async () => {
  const { RULERS } = await import('../client/src/text.ts');
  for (const [who, cues] of Object.entries(RULERS)) for (const [cue, all] of Object.entries(cues) as [string, string[]][]) { all.forEach((_, i) => assert.ok(recorded(`voice/${who}-${cue}-${i + 1}`), `${who}-${cue}-${i + 1}`)); assert.ok(!recorded(`voice/${who}-${cue}-${all.length + 1}`)); }
});

test('villages are attacked and change hands all the time, so the advisor has many words for it', () => {
  for (const [line, n] of [['village', 12], ['lostvillage', 8], ['raid', 9]] as const) for (let i = 1; i <= n; i++) assert.ok(recorded(`voice/news-${line}-${i}`), `${line}-${i}`);
});
