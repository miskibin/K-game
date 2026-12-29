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

/** A rival castle behind a wall with an open breach, and a mixed army outside. */
function breach(idle = true) {
  const s = new Siege(11, ['king']), c = CASTLES[1], g = Math.sign(c.x) || 1, wx = Math.round((c.x - g * 26) / 4) * 4;
  for (let k = -10; k <= 10; k++) if (k !== 3 && k !== 4) { const w = s.add(1, 'wall', { x: wx, z: Math.round(c.z / 4) * 4 + k * 4 + 2 }); w.built = 1; w.hp = 1e6; }
  const kinds: Role[] = [...Array<Role>(16).fill('knight'), 'rider', 'rider', 'spear', 'spear', ...Array<Role>(6).fill('archer'), 'medic', 'medic', 'ram', 'ram', 'catapult'];
  const us = kinds.map((r, i) => s.add(0, r, { x: wx - g * (40 + Math.floor(i / 6) * 2.4), z: c.z + (i % 6) * 2.2 })), king = s.king(1);
  king.hp = 1e6; Object.assign(king, { x: c.x - g * 4, z: c.z + 9 }); if (idle) s.add(0, 'knight', { x: king.x - g * 3, z: king.z }).hp = 1e5; run(s, 1);
  return { s, us, king, ids: us.map((u) => u.id) };
}
test('an army sent at a king sets off as a whole, engines and medics too, and goes through the breach', () => {
  const { s, us, king, ids } = breach(), id = s.view(0).foes.find((f) => f.role === 'king')!.id, from = us.map((u) => ({ x: u.x, z: u.z }));
  s.order(0, { t: 'attack', ids, target: id }); for (let i = 0; i < 4 * CFG.tick; i++) s.step();
  us.forEach((u, i) => assert.ok(!u.alive || dist(u, from[i]) > 5, `${u.role} ${dist(u, from[i])}`));
  for (let i = 0; i < 31 * CFG.tick; i++) s.step();
  const men = us.filter((u) => u.alive), there = men.filter((u) => dist(u, king) < 18); assert.ok(there.length >= men.length - 2, `${there.length} of ${men.length}`);
  for (const u of men) if (u.role === 'ram' || u.role === 'catapult' || u.role === 'medic') assert.ok(dist(u, king) < 18, `${u.role} ${dist(u, king)}`);
});
test('a medic told to march goes on past the wounded and binds them on the way', () => {
  const s = new Siege(7, ['king']), m = s.add(0, 'medic', { x: -60, z: -60 }), hurt = s.add(0, 'knight', { x: -54, z: -61 }); hurt.hp = 60; s.step();
  s.order(0, { t: 'move', ids: [m.id], x: -20, z: -60 }); for (let i = 0; i < 9 * CFG.tick; i++) s.step(); assert.ok(m.x > -24, `${m.x}`); assert.ok(hurt.hp > 60);
});

test('a mixed pair marches together on open ground in either selection order',()=>{
  for(const role of ['ram','king'] as const) for(const reverse of [true,false]){
    const s=new Siege(7,['king']);
    const u=role==='king'?s.king(0):s.add(0,role,{x:-94,z:-80});
    Object.assign(u,{x:-94,z:-80});
    const v=s.add(0,'knight',{x:-94,z:-83}),ids=reverse?[v.id,u.id]:[u.id,v.id];
    const to={x:-66,z:-80};
    s.order(0,{t:'move',ids,...to});
    run(s,2);
    for(const q of [u,v]) assert.ok(q.x>-92,q.role+' must set off');
    run(s,14);
    for(const q of [u,v]) assert.ok(dist(q,to)<5,q.role+' must arrive');
  }
});
test('a ram striking an old building follows a new group attack on a moving target',()=>{
  const s=new Siege(7,['king']);
  const ram=s.add(0,'ram',{x:-94,z:-80}), knight=s.add(0,'knight',{x:-94,z:-83});
  const wall=s.add(1,'wall',{x:-97,z:-80}); wall.built=1; wall.hp=10000;
  const foe=s.add(1,'knight',{x:-80,z:-80});
  run(s,1);
  ram.target=wall; ram.mode='fight';
  const id=s.view(0).foes.find(f=>dist(f,foe)<1)!.id;
  s.order(0,{t:'attack',ids:[ram.id,knight.id],target:id});
  run(s,2);
  assert.ok(ram.x>-92 && knight.x>-92);
});
