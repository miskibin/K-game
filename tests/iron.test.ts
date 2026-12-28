import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CFG } from '../shared/config.ts';
import { CASTLES, ORES, ROCKS, dist, useMap } from '../shared/map.ts';
import { findPath } from '../shared/path.ts';
import { parse } from '../shared/validate.ts';
import { Siege, fits, snap } from '../shared/siege.ts';
import { maxHp } from '../shared/sim.ts';
import type { GameEvent, Role } from '../shared/types.ts';

const S = CFG.siege, run = (s: Siege, sec: number, each?: () => void) => { for (let i = 0; i < sec * CFG.tick && !s.over; i++) { s.step(); each?.(); } };
const world = (who: Role[] = ['king']) => { const s = new Siege(5, who); s.stock[0] = { food: 500, wood: 2000, bread: 200, iron: 0, arms: 0 }; return s; };
const near = (side: number, rich: boolean) => ORES.filter((q) => q.rich === rich).sort((a, b) => dist(a, CASTLES[side]) - dist(b, CASTLES[side]))[0];
/** Open ground in the realm, far from beasts and houses. */
const F = { x: -60, z: -20 };

test('every land has iron: a poor deposit by each castle and richer ones that both sides can reach', () => {
  for (const id of ['realm', 'pass', 'balk', 'crown', 'mire', 'market', 'wells', 'gorge', 'eagles', 'fen'] as const) {
    useMap(id); assert.ok(ORES.some((q) => q.rich), id); const poor = CASTLES.map((c, i) => dist(c, near(i, false))); assert.ok(id === 'gorge' || Math.max(...poor) - Math.min(...poor) < 1, `${id}: ${poor}`); assert.ok(Math.max(...poor) < 80, `${id}: ${poor}`);
    for (const q of ORES) { assert.ok(fits(snap('shaft', q)), `${id}: ${q.x},${q.z}`); assert.ok(findPath(CASTLES[0], q).length, id); assert.ok(ROCKS.every((r) => dist(r, q) > 14), `${id}: ore on a pale rock`); }
  }
});

test('two small lands each lack one thing from the ground', () => {
  useMap('cherry'); assert.equal(ORES.length, 0); assert.ok(ROCKS.length >= 4); useMap('fen'); assert.equal(ROCKS.length, 0); assert.ok(ORES.length >= 6); useMap('realm');
});

test('a mine stands only on ore, and a rich deposit gives more', () => {
  useMap('realm'); const s = world(); s.order(0, { t: 'build', what: 'shaft', ids: [], x: -140, z: -100 }); assert.equal(s.works(0).length, 0); assert.ok(s.view(0).events.some((e) => e.e === 'denied' && e.why === 'ore'));
  // The pit alone, without the walk to the castle: how long two men dig for one load.
  const dig = (rich: boolean) => { const w = world(['king', 'peasant', 'peasant']), q = near(0, rich), m = w.add(0, 'shaft', q); m.x = q.x; m.z = q.z; m.built = 1; m.hp = maxHp(m); let from = 0, took = 0; run(w, 150, () => { const v = w.view(0); if (!from && w.units.some((u) => u.role === 'peasant' && u.side === 0 && u.mode === 'work')) from = w.time; if (from && !took && v.folk.some((f) => f.load === 'iron')) took = w.time - from; }); assert.ok(took > 0, `rich ${rich}`); return took; };
  const rich = dig(true), poor = dig(false); assert.ok(Math.abs(rich - S.jobs.shaft.sec * S.slow * S.toil) < 1, `${rich}`); assert.ok(Math.abs(poor / rich - S.lean) < 0.3, `${poor} against ${rich}`);
});

test('the smith turns iron and wood into arms, waits for what is missing and rests when there is plenty', () => {
  useMap('realm'); const s = world(['king', 'peasant']), c = CASTLES[0]; s.order(0, { t: 'build', what: 'smithy', ids: [], x: c.x, z: c.z + 28 }); const m = s.works(0)[0]; assert.ok(m); m.built = 1; m.hp = maxHp(m); const mine = () => s.view(0).towers.find((t) => t.kind === 'smithy')!;
  run(s, 15); assert.equal(mine().lack, 'iron'); assert.equal(mine().full, undefined);
  s.stock[0] = { food: 500, wood: 0, bread: 0, iron: 20, arms: 0 }; let lack: string | undefined; run(s, 3, () => { lack ??= mine().lack === 'wood' ? 'wood' : undefined; s.stock[0].wood = 0; }); assert.equal(lack, 'wood');
  s.stock[0].wood = 100; const loads = new Set<string>(); run(s, 60, () => { for (const f of s.view(0).folk) if (f.load) loads.add(f.load); }); assert.ok(s.stock[0].arms! >= 2); assert.ok(s.stock[0].iron! <= 20 - 2 * S.jobs.smithy.take); assert.ok(loads.has('iron') && loads.has('arms'));
  s.stock[0].arms = S.plenty; s.stock[0].iron = 30; run(s, 40); assert.ok(s.stock[0].arms! <= S.plenty + 1); assert.equal(mine().full, true); assert.equal(mine().lack, undefined);
});

test('knights and riders need arms, a spearman does not', () => {
  useMap('realm'); const s = world(['king', 'peasant', 'peasant', 'peasant']), c = CASTLES[0]; s.order(0, { t: 'build', what: 'barracks', ids: [], x: c.x + 30, z: c.z + 20 }); const b = s.works(0)[0]; assert.ok(b); b.built = 1; b.hp = maxHp(b); run(s, 1);
  s.forts[0] = 1; s.stock[0].gold = S.hire.rider.gold!;
  for (const role of ['knight', 'rider'] as const) { s.order(0, { t: 'buy', role }); assert.equal(s.queue[0].length, 0, role); assert.ok(s.view(0).events.some((e) => e.e === 'denied' && e.why === 'arms')); s.step(); }
  s.order(0, { t: 'buy', role: 'spear' }); assert.equal(s.queue[0].length, 1); s.stock[0].arms = 1; s.order(0, { t: 'buy', role: 'rider' }); assert.equal(s.queue[0].length, 2); assert.equal(s.stock[0].arms, 0); assert.ok(s.stock[0].gold! < 1);
  assert.deepEqual(parse('{"m":"order","o":{"t":"buy","role":"rider"}}'), { m: 'order', o: { t: 'buy', role: 'rider' } });
});

/** One duel on open ground; the first one has to come from `far` metres. */
const duel = (a: Role, b: Role, far: number) => { const s = new Siege(3), u = s.add(0, a, { x: F.x - far, z: F.z }), v = s.add(1, b, F), seen: GameEvent[] = []; run(s, 0.2); s.order(0, { t: 'attack', ids: [u.id], target: s.view(0).foes.find((f) => f.role === b)!.id }); run(s, 40, () => { seen.push(...s.view(0).events); if (!u.alive || !v.alive) return; }); return { u, v, blows: seen.filter((e) => e.e === 'hit').map((e) => (e as { kind: string }).kind) }; };

test('spears stop horses, horses ride down archers', () => {
  useMap('realm'); assert.equal(duel('rider', 'spear', 14).v.alive, true); assert.equal(duel('rider', 'archer', 14).v.alive, false);
  assert.ok(duel('spear', 'rider', 5).blows.includes('thrust'));
});

test('a blow at full gallop hits harder and pushes back, but not from a standstill', () => {
  useMap('realm'); const first = (far: number) => { const s = new Siege(3), u = s.add(0, 'rider', { x: F.x - far, z: F.z }), v = s.add(1, 'knight', F); v.tough = 40; v.hp *= 40; v.swing = 99; run(s, 0.2); const at = v.hp, x = v.x; s.order(0, { t: 'attack', ids: [u.id], target: s.view(0).foes[0].id }); let kind = ''; run(s, 12, () => { if (!kind) for (const e of s.view(0).events) if (e.e === 'hit') { kind = e.kind; lost = at - v.hp; } if (!moved && Math.abs(v.x - x) > 1.5) moved = true; v.swing = 99; }); return kind; };
  let lost = 0, moved = false; assert.equal(first(16), 'charge'); const hard = lost; assert.ok(moved); lost = 0; assert.equal(first(2.5), 'blade'); assert.ok(hard > lost * 1.5, `${hard} at a gallop, ${lost} from a standstill`);
});

test('a rider is faster than anybody and does not climb', () => {
  useMap('realm'); const s = new Siege(3), go = (r: Role, z: number) => { const u = s.add(0, r, { x: F.x, z }); s.order(0, { t: 'move', ids: [u.id], x: F.x + 60, z }); return { u, x: u.x }; }, a = go('rider', F.z), b = go('thief', F.z + 6); run(s, 5); assert.ok(a.u.x - a.x > (b.u.x - b.x) * 1.15);
});

test('horses in a group keep room for one another, on the move and at rest', () => {
  useMap('realm'); const s = new Siege(3), us = Array.from({ length: 6 }, (_, i) => s.add(0, 'rider', { x: F.x + (i % 3) * 2, z: F.z + (i > 2 ? 2 : 0) })), least = () => Math.min(...us.flatMap((a, i) => us.slice(i + 1).map((b) => dist(a, b))));
  run(s, 2); assert.ok(least() > 3, `${least()} at rest`); s.order(0, { t: 'move', ids: us.map((u) => u.id), x: F.x + 50, z: F.z }); run(s, 8); assert.ok(least() > 2.6, `${least()} after the ride`);
});
