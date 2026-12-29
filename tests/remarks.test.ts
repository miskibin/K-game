import assert from 'node:assert/strict';
import test from 'node:test';
import { recorded } from '../client/src/levels.ts';
import { remarks, Steward } from '../client/src/remarks.ts';
import { lackLine } from '../client/src/voices.ts';
import { CFG } from '../shared/config.ts';
import { useMap } from '../shared/map.ts';
import { Siege } from '../shared/siege.ts';
import { EQUIPMENT, KINDS_OF_GOODS, type Snapshot, type TowerView } from '../shared/types.ts';

useMap('realm');
const base = new Siege(5).view(0), shop: TowerView = { kind: 'mill', side: 0, id: 1, key: 't1', x: 0, z: 0, rot: 0, level: 0, hp: 1, built: 1, up: null, crew: [1, 1] };
/** A quiet town that gives no reason for any remark. */
const calm: Snapshot = { ...base, time: 100, castle: 0, people: 10, limit: 20, free: 1, towers: [], stock: { food: 100, wood: 100 }, council: { tax: 2, ration: 2, mood: 60, target: 60, varied: true, served: true } };
const heard = (change: Partial<Snapshot>) => remarks({ ...calm, ...change }).map((r) => r.line);
const council = (change: object) => ({ council: { ...calm.council!, ...change } });

test('every good that can be missing for a purchase has four recorded lines', () => {
  for (const good of KINDS_OF_GOODS) {
    if ((EQUIPMENT as readonly string[]).includes(good)) { assert.equal(lackLine(good), null); continue; }
    const line = lackLine(good); assert.ok(line, good); for (let n = 1; n <= 4; n++) assert.ok(recorded(`voice/${line}-${n}`), `${line}-${n}`);
  }
});

test('the advisor sees what the town lacks, wants and has too much of', () => {
  assert.deepEqual(heard({}), []);
  assert.deepEqual(heard({ towers: [{ ...shop, kind: 'hut', lack: 'wood' }] }), ['news-forest']);
  assert.deepEqual(heard({ towers: [{ ...shop, lack: 'food' }] }), ['news-nofood']);
  assert.deepEqual(heard({ towers: [{ ...shop, lack: 'food', paused: true }, { ...shop, lack: 'food', side: 1 }] }), []);
  const crammed = { people: 20, free: 0 };
  assert.deepEqual(heard(crammed), ['news-homes']);
  assert.deepEqual(heard({ ...crammed, towers: [{ ...shop, crew: [0, 1] }] }), ['news-hands']);
  assert.deepEqual(heard({ ...crammed, towers: [{ ...shop, kind: 'cottage', built: 0.5 }] }), [], 'a cottage is on its way');
  assert.deepEqual(heard(council({ mood: 50, target: 43, tax: 3 })), ['news-taxes']);
  assert.deepEqual(heard(council({ mood: 50, target: 42, ration: 1 })), ['news-rations']);
  assert.deepEqual(heard(council({ mood: 20, target: 0 })), ['news-sad']);
  assert.deepEqual(heard(council({ mood: 90, target: 90 })), ['news-happy']);
  assert.deepEqual(heard({ time: 300, ...council({ varied: false }) }), ['news-wantfruit']);
  assert.deepEqual(heard({ castle: 1, ...council({ served: false }) }), ['news-wantale']);
  assert.deepEqual(heard({ free: 8 }), ['news-idle']);
  assert.deepEqual(heard({ stock: { food: 900, wood: 900, stone: 900, gold: 900 } }), ['news-muchwood', 'news-muchfood', 'news-muchstone', 'news-muchgold']);
});

test('every remark is recorded', () => {
  for (const l of ['homes', 'hands', 'forest', 'muchwood', 'muchfood', 'muchstone', 'muchgold', 'sad', 'taxes', 'rations', 'happy', 'wantale', 'wantfruit', 'idle']) assert.ok(recorded(`voice/news-${l}-2`), l);
});

/** What is said when the same town is looked at every two seconds. */
const listen = (town: Snapshot, from: number, to: number, s = new Steward(), free = true, quiet?: number) => {
  const said: [number, string][] = [];
  for (let time = from; time < to; time += 2) { const r = s.hear({ ...town, time }, free, quiet); if (r) said.push([time, r.line]); }
  return said;
};
const homes = { people: 20, free: 0 }, rich = { stock: { food: 900, wood: 100 } }, sour = council({ mood: 50, target: 43, tax: 3 });

test('important remarks come first and small talk needs a long silence', () => {
  assert.deepEqual(listen({ ...calm, ...homes, ...rich, ...sour }, 0, 700), [[90, 'news-homes'], [240, 'news-taxes'], [390, 'news-homes'], [690, 'news-homes']], 'small talk is skipped while there is more to say');
  assert.deepEqual(listen({ ...calm, ...rich }, 0, 1400), [[300, 'news-muchfood']]);
});

test('with much talk the less important remarks wait', () => {
  const town = { ...calm, ...rich, ...sour };
  assert.deepEqual(listen({ ...town, ...homes }, 0, 400, undefined, true, 10), []);
  assert.deepEqual(listen({ ...town, ...homes }, 0, 380, undefined, true, 30).map((q) => q[1]), ['news-homes']);
  assert.deepEqual(listen(town, 0, 500, undefined, true, 90).map((q) => q[1]), ['news-taxes']);
});

test('nothing is said during a battle or about a passing state', () => {
  assert.deepEqual(listen({ ...calm, ...homes }, 0, 400, undefined, false), []);
  const s = new Steward(); s.hear({ ...calm, time: 0 }, true); s.hear({ ...calm, ...homes, time: 100 }, true); assert.equal(s.hear({ ...calm, ...homes, time: 106 }, true), null);
});

test('the advisor speaks up in a real match', () => {
  const g = new Siege(5, CFG.siege.start), s = new Steward(), lines: string[] = [];
  for (let i = 0; i < 300 * CFG.tick; i++) { g.step(); if (i % (2 * CFG.tick) === 0) { const r = s.hear(g.view(0), true); if (r) lines.push(r.line); } }
  assert.ok(lines.length >= 1 && lines.length <= 4, lines.join());
});
