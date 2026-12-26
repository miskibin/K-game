import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CFG } from '../shared/config.ts';
import { CASTLES, HOMES, dist } from '../shared/map.ts';
import { Siege } from '../shared/siege.ts';
import type { Role } from '../shared/types.ts';

const run = (s: Siege, sec: number) => { for (let i = 0; i < sec * CFG.tick; i++) s.step(); };
/** A crowd in no order, archers closest to where it will go. */
const crowd = (s: Siege, n: number) => Array.from({ length: n }, (_, i) => s.add(0, (i < n / 2 ? 'archer' : 'knight') as Role, { x: HOMES[0].x + 12 - Math.floor(i / 6) * 2.4, z: HOMES[0].z + 18 + (i % 6) * 2 }));
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

test('an army falls into ranks on the march, blades in front, and all of it arrives', () => {
  const s = new Siege(3), us = crowd(s, 24), ids = us.map((u) => u.id), to = { x: 60, z: 30 }, from = { x: us[0].x, z: us[0].z }; s.order(0, { t: 'move', ids, ...to }); run(s, 14);
  const ahead = (role: Role) => mean(us.filter((u) => u.role === role).map((u) => dist(u, to))); assert.ok(ahead('knight') < ahead('archer') - 2, `${ahead('knight')} against ${ahead('archer')}`);
  const mid = { x: mean(us.map((u) => u.x)), z: mean(us.map((u) => u.z)) }; assert.ok(dist(mid, from) > 55, 'forming costs little time'); assert.ok(us.every((u) => dist(u, mid) < 16), 'nobody is left behind');
  run(s, 40); assert.ok(us.every((u) => u.mode === 'idle' && dist(u, to) < 14), 'they stand together at the end');
});
test('another order is obeyed at once, by everybody or by a part', () => {
  const s = new Siege(3), us = crowd(s, 20), ids = us.map((u) => u.id); s.order(0, { t: 'move', ids, x: 60, z: 30 }); run(s, 12); const at = us.map((u) => ({ x: u.x, z: u.z })), half = ids.slice(0, 10);
  s.order(0, { t: 'stop', ids: half }); s.order(0, { t: 'move', ids: ids.slice(10), ...HOMES[0] }); run(s, 3); us.forEach((u, i) => (i < 10 ? assert.ok(dist(u, at[i]) < 4, 'he stopped') : assert.ok(dist(u, at[i]) > 6 && dist(u, HOMES[0]) < dist(at[i], HOMES[0]), 'he turned back')));
});
test('the ranks close up to pass a gate', () => {
  const s = new Siege(3), c = CASTLES[0]; s.stock[0].wood = 2000; const x = c.x + 40; s.order(0, { t: 'wall', ids: [], ax: x, az: c.z - 40, bx: x, bz: c.z + 48 }); s.order(0, { t: 'build', ids: [], what: 'gate', x, z: c.z + 6 }); run(s, 1); for (const w of s.works(0)) w.built = 1; run(s, 1);
  assert.ok(s.works(0).some((w) => w.role === 'gate')); const us = Array.from({ length: 30 }, (_, i) => s.add(0, 'knight', { x: c.x + 24 - (i % 6) * 2, z: c.z + 14 + Math.floor(i / 6) * 2 })); s.order(0, { t: 'move', ids: us.map((u) => u.id), x: c.x + 95, z: c.z + 20 }); run(s, 45); const n = us.filter((u) => u.x > x + 5).length; assert.equal(n, 30, `${n} of 30 are outside`);
});
