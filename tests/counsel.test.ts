import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enclosed, plan, recruitmentHint } from '../client/src/counsel.ts';
import { DENIED } from '../client/src/text.ts';
import { CFG } from '../shared/config.ts';
import { CASTLES, useMap } from '../shared/map.ts';
import { Siege } from '../shared/siege.ts';
import type { Snapshot } from '../shared/types.ts';

useMap('realm'); const S = CFG.siege, C = CASTLES[0];
/** A town with everything the advisor asks for before walls. */
function town(...more: string[]) {
  const s = new Siege(5, S.start), put = (kind: string, x: number, z: number, rot = 0) => { const u = s.add(0, kind as 'wall', { x, z }); u.built = 1; u.rot = rot; return u; };
  ['hut', 'hut', 'farm', 'farm', 'barracks', 'mill', 'bakery', 'quarry', 'shaft', 'smithy', ...more].forEach((k, i) => put(k, C.x - 40 + (i % 5) * 14, C.z - 30 + Math.floor(i / 5) * 14));
  put('barn', C.x + 45, C.z - 40); put('depot', C.x + 45, C.z - 20);
  Object.assign(s.stock[0], { food: 200, wood: 500, stone: 0, bread: 100, arms: 9, gold: 0 });
  const ask = (change: Partial<Snapshot> = {}) => plan({ ...s.view(0), hamlets: s.view(0).hamlets.map((h) => ({ ...h, owner: 0 as const })), limit: 99, ...change }, (o) => o === 0, CASTLES[1]);
  return { s, put, ask };
}
/** A square of walls around the keep. */
const ring = (put: ReturnType<typeof town>['put'], skip = 0) => { const r = 24; for (let k = -r + 2; k < r; k += 4) for (const e of [-r, r]) { if (skip-- <= 0) put('wall', C.x + e, C.z + k); put('wall', C.x + k, C.z + e, Math.PI / 2); } };

test('a wall is advised only to those who have none', () => {
  const t = town(); assert.equal(t.ask().icon, 'wall'); t.put('wall', C.x + 24, C.z); assert.notEqual(t.ask().icon, 'wall');
  // A gate is missing only where the wall really shuts people in.
  const open = town(); ring(open.put, 2); assert.equal(enclosed(C, open.s.view(0).towers), false); assert.equal(open.ask().icon, 'tower');
  const shut = town(); ring(shut.put); assert.equal(enclosed(C, shut.s.view(0).towers), true); assert.equal(shut.ask().icon, 'gate');
});

test('the advisor says what is missing and leaves out what is under way', () => {
  const t = town('tower', 'tower'); t.put('wall', C.x + 24, C.z); const a = t.ask({ free: 3 }); assert.equal(a.icon, 'knight'); assert.equal(a.why, undefined);
  t.s.stock[0].bread = 0; assert.match(t.ask({ free: 3 }).why!, /^Brakuje: chleb/); assert.match(t.ask({ free: 0 }).why!, /^Brak wolnych/);
  assert.equal(t.ask({ limit: 5 }).icon, 'cottage'); t.put('cottage', C.x + 30, C.z + 30).built = 0.4; assert.notEqual(t.ask({ limit: 5 }).icon, 'cottage');
  t.s.stock[0].bread = 100; const queue = Array.from({ length: 12 }, () => ({ role: 'spear' as const, left: 5 })); assert.notEqual(t.ask({ queue }).icon, 'knight');
  Object.assign(t.s.stock[0], S.civic.upgrades[0]); assert.equal(t.ask({ queue }).icon, 'fort');
  const poor = town(); poor.s.stock[0].wood = 0; const v = poor.s.view(0); assert.match(plan({ ...v, towers: v.towers.filter((q) => q.kind === 'barn' || q.kind === 'depot' || q === v.towers.find((h) => h.kind === 'hut')) }, () => false, CASTLES[1]).why!, /^Brakuje: drewno/);
});

test('villages of allies are left alone', () => {
  const t = town(), v = t.s.view(0), all = v.hamlets.map((h) => ({ ...h, owner: 1 as const })); const ask = (ally: boolean) => plan({ ...v, limit: 99, hamlets: all }, (o) => o === 0 || (ally && o === 1), CASTLES[1]).icon;
  assert.equal(ask(false), 'flag'); assert.notEqual(ask(true), 'flag');
});

test('the houses for goods come first', () => {
  const s = new Siege(5, S.start), ask = () => plan(s.view(0), (o) => o === 0, CASTLES[1]), put = (kind: string, x: number) => { s.add(0, kind as 'barn', { x: C.x + x, z: C.z + 30 }).built = 1; };
  assert.equal(ask().icon, 'barn'); assert.equal(ask().why, undefined); put('barn', 0); assert.equal(ask().icon, 'depot'); put('depot', 20); assert.equal(ask().icon, 'hut');
});

test('a recruitment shortage calls for housing only when there is no space', () => {
  const t = town('tower', 'tower');
  t.put('wall', C.x + 24, C.z);
  const s = { ...t.s.view(0), free: 0 };
  assert.equal(t.ask({ free: 0 }).why, recruitmentHint(s));
  assert.match(recruitmentHint(s), /Nowi przychodzą/);
  s.stock.food = 0;
  assert.match(recruitmentHint(s), /jedzenia/);
  s.stock.apples = 12;
  assert.match(recruitmentHint(s), /Nowi przychodzą/);
  s.people = s.limit;
  assert.equal(recruitmentHint(s), DENIED.hands);
  t.put('cottage', C.x + 30, C.z + 30).built = 0.4;
  s.towers = t.s.view(0).towers;
  assert.match(recruitmentHint(s), /Powstają/);
  s.limit = s.people = S.roomDuel;
  assert.equal(recruitmentHint(s), DENIED.spent);
});

test('village and assault advice never retask sentries, patrols or troops on the march', () => {
  const t = town('wall', 'tower', 'tower', 'playground');
  const v = t.s.view(0), soldier = v.units.find(u => u.role === 'knight')!;
  const units = [soldier, { ...soldier, id: 101, duty: C }, { ...soldier, id: 102, high: true },
    { ...soldier, id: 103, patrol: true }, { ...soldier, id: 104, stance: 'hold' as const },
    { ...soldier, id: 105, mode: 'walk' as const }, { ...soldier, id: 106, role: 'ram' as const },
    { ...soldier, id: 107, role: 'ram' as const, mode: 'walk' as const }];
  const village = t.ask({ units, hamlets: v.hamlets });
  assert.equal(village.icon, 'flag');
  assert.deepEqual(village.pick, [soldier.id]);
  const queue = Array.from({ length: 6 }, () => ({ role: 'spear' as const, left: 5 }));
  const assault = t.ask({ units, queue });
  assert.equal(assault.icon, 'fight');
  assert.deepEqual(assault.pick, [soldier.id, 106]);
});
