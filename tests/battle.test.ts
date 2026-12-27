import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CFG } from '../shared/config.ts';
import { HOMES, dist } from '../shared/map.ts';
import { Sim } from '../shared/sim.ts';
import { Siege } from '../shared/siege.ts';
import type { GameEvent, Role, Stance } from '../shared/types.ts';
import { parse } from '../shared/validate.ts';

const S = CFG.siege, run = (s: Siege, sec: number) => { for (let i = 0; i < sec * CFG.tick; i++) s.step(); };
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const mob = (s: Siege, n: number, role: Role, x: number, z: number, side: 0 | 1 = 0) => Array.from({ length: n }, (_, i) => s.add(side, role, { x: x + (i % 5) * 2, z: z + Math.floor(i / 5) * 2 }));
/** Open ground in the middle of the land, far from both castles. */
const F = { x: -60, z: -20 };

test('everybody has a pace of his own in the stronghold, and nobody has one among the hoods', () => {
  const s = new Siege(3), far = (role: Role) => { const u = s.add(0, role, { x: HOMES[0].x + 10, z: HOMES[0].z + 16 }), at = { x: u.x, z: u.z }; s.order(0, { t: 'move', ids: [u.id], x: 0, z: 0 }); run(s, 6); u.alive = false; return dist(u, at); };
  const spy = far('thief'), knight = far('knight'), ram = far('ram'); assert.ok(spy > knight * 1.1 && knight > ram * 1.2, `${spy} ${knight} ${ram}`);
  const h = new Sim(3, ['king']), gone = (['knight', 'thief', 'witch', 'peasant'] as Role[]).map((role) => { const u = h.add(0, role, { x: -40, z: -44 }), at = { x: u.x, z: u.z }; h.order(0, { t: 'move', ids: [u.id], x: 0, z: -44 }); for (let i = 0; i < 40; i++) h.step(); u.alive = false; return dist(u, at); }); assert.ok(Math.max(...gone) - Math.min(...gone) < 0.01, gone.join());
});
test('an army with rams goes at their pace and keeps them with it', () => {
  const s = new Siege(3), men = mob(s, 15, 'knight', HOMES[0].x + 6, HOMES[0].z + 18), rams = mob(s, 3, 'ram', HOMES[0].x + 2, HOMES[0].z + 26), all = [...men, ...rams]; s.order(0, { t: 'move', ids: all.map((u) => u.id), x: 40, z: 30 }); run(s, 25);
  const mid = { x: mean(men.map((u) => u.x)), z: mean(men.map((u) => u.z)) }; assert.ok(dist(mid, HOMES[0]) > 60, 'they are on their way'); for (const r of rams) assert.ok(dist(r, mid) < 20, `a ram is ${dist(r, mid)} m behind`);
  // Called home, people run and leave the rams to follow.
  s.order(0, { t: 'move', ids: all.map((u) => u.id), ...HOMES[0] }); run(s, 9); assert.ok(mean(rams.map((u) => dist(u, HOMES[0]))) > mean(men.map((u) => dist(u, HOMES[0]))) + 6, 'nobody waits on a retreat');
});
test('a stance decides how far people go after a rival', () => {
  const after = (stance: Stance | null, d: number) => { const s = new Siege(3), u = s.add(0, 'knight', F), at = { x: u.x, z: u.z }, f = s.add(1, 'thief', { x: F.x + d, z: F.z }); f.tough = 50; f.hp *= 50; s.order(0, { t: 'stance', ids: [u.id], stance }); s.order(1, { t: 'move', ids: [f.id], x: 60, z: 40 }); let far = 0; for (let i = 0; i < 9 * CFG.tick; i++) { s.step(); far = Math.max(far, dist(u, at)); } return far; };
  const hold = after('hold', 4), calm = after(null, 4), fury = after('fury', 4); assert.ok(hold < S.stance.hold.leash + 1.5, `held within ${hold}`); assert.ok(calm > hold && calm < S.stance.calm.leash + 1.5, `came back after ${calm}`); assert.ok(fury > S.stance.calm.leash + 5, `followed for ${fury}`);
  assert.equal(after('hold', 9), 0, 'he does not leave his place for somebody who passes by');
});
test('the furious fight on their way and then go on; others keep marching; nobody turns back on the way home', () => {
  const met = (stance: Stance | null, home = false) => { const s = new Siege(3), u = s.add(0, 'knight', F), f = s.add(1, 'peasant', { x: F.x + (home ? -14 : 14), z: F.z + 8 }), to = home ? HOMES[0] : { x: F.x + 45, z: F.z }; s.order(0, { t: 'stance', ids: [u.id], stance }); s.order(0, { t: 'move', ids: [u.id], ...to }); run(s, home ? 5 : 22); return { slain: !f.alive, there: dist(u, to) }; };
  const a = met('fury'), b = met(null); assert.ok(a.slain && a.there < 4, `${a.slain} ${a.there}`); assert.ok(!b.slain && b.there < 4); assert.ok(!met('fury', true).slain);
});
test('a stance is checked, and only fighters take it', () => {
  assert.deepEqual(parse('{"m":"order","o":{"t":"stance","ids":[3],"stance":"hold"}}'), { m: 'order', o: { t: 'stance', ids: [3], stance: 'hold' } }); assert.ok(!(parse('{"m":"order","o":{"t":"stance","ids":[3],"stance":"berserk"}}') as { o?: unknown } | null)?.o);
  const s = new Siege(3), r = s.add(0, 'ram', F); s.order(0, { t: 'stance', ids: [r.id], stance: 'fury' }); s.step(); assert.equal(s.view(0).units.find((q) => q.id === r.id)!.stance, undefined);
});
test('a bomb hurts a group and spares friends, and the last one goes off after its owner has fallen', () => {
  const s = new Siege(3), b = s.add(0, 'bomber', F), foes = Array.from({ length: 4 }, (_, i) => s.add(1, 'knight', { x: F.x + 8 + (i % 2), z: F.z + (i >> 1) })), own = s.add(0, 'peasant', { x: F.x + 8, z: F.z + 1.5 }), seen: GameEvent[] = []; for (const f of foes) f.swing = 99;
  s.step(); const mid = s.view(0).foes.reduce((p, q) => (q.x + q.z > p.x + p.z ? q : p)); s.order(0, { t: 'attack', ids: [b.id], target: mid.id }); for (let i = 0; i < 14; i++) { s.step(); seen.push(...s.view(0).events.filter((e) => e.e === 'blast')); }
  assert.equal(seen.length, 1); assert.ok(seen[0].e === 'blast' && seen[0].small); assert.ok(foes.filter((f) => f.hp < CFG.hp.knight * CFG.siege.soldierTough).length >= 3); assert.equal(own.hp, CFG.hp.peasant);
  // One rival cuts him down at last, and the bomb in his hand answers.
  const t = new Siege(3), c = t.add(0, 'bomber', F), k = t.add(1, 'knight', { x: F.x + 2, z: F.z }); c.hp = 1; c.swing = 99; let fell = 0, boom = 0; for (let i = 0; i < 4 * CFG.tick; i++) { t.step(); if (!c.alive) fell ||= t.time; if (t.view(1).events.some((e) => e.e === 'blast')) boom ||= t.time; }
  assert.ok(fell > 0 && boom > fell + S.bomb.fuse - 0.2, `${fell} ${boom}`); assert.ok(k.hp < CFG.hp.knight * CFG.siege.soldierTough);
});
test('bombers belong to the stronghold and witches to the hoods', () => {
  const s = new Siege(3), h = new Sim(3); s.order(0, { t: 'buy', role: 'witch' }); h.order(0, { t: 'buy', role: 'bomber' }); assert.equal(s.queue[0].length + h.queue[0].length, 0); assert.ok(!s.units.some((u) => u.role === 'witch') && s.units.some((u) => u.role === 'bomber')); assert.ok(!h.units.some((u) => u.role === 'bomber'));
});
test('swords arrive first, and those who shoot step back behind them', () => {
  const s = new Siege(3), bows = mob(s, 10, 'archer', F.x + 6, F.z), men = mob(s, 10, 'knight', F.x - 6, F.z), foe = s.add(1, 'knight', { x: F.x + 62, z: F.z }); foe.tough = 400; foe.hp *= 400; s.add(0, 'thief', { x: F.x + 45, z: F.z + 12 }); run(s, 0.3); s.order(0, { t: 'attack', ids: [...bows, ...men].map((u) => u.id), target: s.view(0).foes.find((f) => f.role === 'knight')!.id }); run(s, 11);
  const near = (us: typeof men) => mean(us.map((u) => dist(u, foe))); assert.ok(near(men) < near(bows) - 3, `${near(men)} against ${near(bows)}`);
  const t = new Siege(3), line = mob(t, 5, 'knight', F.x, F.z), a = t.add(0, 'archer', { x: F.x + 6, z: F.z }), e = t.add(1, 'knight', { x: F.x + 9, z: F.z }); for (const u of [a, e, ...line]) { u.tough = 60; u.hp *= 60; } const alone = new Siege(3), b = alone.add(0, 'archer', { x: F.x + 6, z: F.z }), g = alone.add(1, 'knight', { x: F.x + 9, z: F.z }); for (const u of [b, g]) { u.tough = 60; u.hp *= 60; }
  run(t, 5); run(alone, 5); assert.ok(dist(a, e) > mean(line.map((u) => dist(u, e))) + 1.5, 'he stands behind the swords'); assert.ok(dist(b, { x: F.x + 6, z: F.z }) < 5, 'without swords to hide behind he stands');
});
