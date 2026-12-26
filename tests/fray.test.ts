import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CFG } from '../shared/config.ts';
import { dist } from '../shared/map.ts';
import type { Unit } from '../shared/sim.ts';
import { Siege } from '../shared/siege.ts';
import type { Role } from '../shared/types.ts';

const S = CFG.siege, run = (s: Siege, sec: number, each?: () => void) => { for (let i = 0; i < sec * CFG.tick; i++) { s.step(); each?.(); } };
/** Open ground in the middle of the land, far from both castles. */
const F = { x: -60, z: -20 };
const still = (u: Unit) => { u.tough = 40; u.hp *= 40; u.swing = 1e6; return u; };

test('whoever has cut down one rival goes straight to the next one', () => {
  const s = new Siege(3), u = s.add(0, 'knight', F); u.tough = 9; u.hp *= 9;
  const a = s.add(1, 'thief', { x: F.x + 7, z: F.z }), b = s.add(1, 'thief', { x: F.x + 15, z: F.z }); for (const f of [a, b]) { f.swing = 1e6; s.order(1, { t: 'stance', ids: [f.id], stance: 'hold' }); } a.hp = 1;
  let fell = 0, back = 0; run(s, 14, () => { if (!a.alive) { fell ||= u.x; if (b.alive) back = Math.max(back, fell - u.x); } });
  assert.ok(fell && !b.alive, 'both have fallen'); assert.ok(back < 1.5, `he went ${back} m back in between`);
});
test('soldiers beside a fight join it, and those far away do not', () => {
  const s = new Siege(3), foe = still(s.add(1, 'knight', F)), one = s.add(0, 'archer', { x: F.x - 11, z: F.z }), beside = s.add(0, 'knight', { x: F.x - 14, z: F.z + 4 }), away = s.add(0, 'knight', { x: F.x - 40, z: F.z });
  s.order(1, { t: 'stance', ids: [foe.id], stance: 'hold' }); s.step(); assert.ok(dist(beside, foe) > S.stance.calm.aggro); run(s, 8);
  assert.equal(one.target, foe); assert.equal(beside.target, foe, 'the one beside came to help'); assert.equal(away.target, null);
});
test('blades spread around a rival, and no more of them than there is room for', () => {
  const s = new Siege(3), foe = still(s.add(1, 'knight', F)), spare = still(s.add(1, 'knight', { x: F.x + 5, z: F.z + 5 })), men = Array.from({ length: 9 }, (_, i) => s.add(0, 'knight', { x: F.x - 9 - (i % 3) * 2, z: F.z - 2 + Math.floor(i / 3) * 2 }));
  s.order(1, { t: 'stance', ids: [foe.id, spare.id], stance: 'hold' }); run(s, 9);
  const on = men.filter((u) => u.target === foe && u.mode === 'fight'), at = on.map((u) => Math.atan2(u.z - foe.z, u.x - foe.x)).sort((a, b) => a - b), gap = Math.max(...at.map((a, i) => (i ? a - at[i - 1] : a + 2 * Math.PI - at[at.length - 1])));
  assert.ok(on.length >= 4 && on.length <= S.fray.ring, `${on.length} around him`); assert.ok(gap < Math.PI, `all stand on one side, ${gap}`); assert.ok(men.some((u) => u.target === spare), 'the others look for another rival');
});
test('archers shoot from as far as they can and step back from blades', () => {
  const s = new Siege(3), foe = still(s.add(1, 'knight', F)), bow = s.add(0, 'archer', { x: F.x - 25, z: F.z }), reach = CFG.reach.archer; s.order(1, { t: 'stance', ids: [foe.id], stance: 'hold' }); s.step();
  s.order(0, { t: 'stance', ids: [bow.id], stance: 'fury' }); run(s, 8); assert.equal(bow.mode, 'fight'); assert.ok(dist(bow, foe) > reach - 1.5, `${dist(bow, foe)}`);
  // With swords in front of him and a rival too close he makes room, but never so much that he cannot shoot any more.
  const t = new Siege(3), men = [0, 1, 2].map((i) => t.add(0, 'knight', { x: F.x - 3, z: F.z + (i - 1) * 2 })), foes = [0, 1, 2].map((i) => still(t.add(1, 'knight', { x: F.x, z: F.z + (i - 1) * 2 }))), bows = [0, 1].map((i) => t.add(0, 'archer', { x: F.x - 6, z: F.z + i * 2 })); for (const u of men) { u.tough = 9; u.hp *= 9; }
  run(t, 10); for (const b of bows) { const d = Math.min(...foes.map((f) => dist(b, f))); assert.equal(b.mode, 'fight'); assert.ok(d > S.line.safe - 1 && d <= reach + 1, `${d}`); }
});
test('in a big fight people hold on to their rivals instead of running to and fro', () => {
  const ROLES: Role[] = ['knight', 'spear', 'archer', 'knight', 'rider'], s = new Siege(5, ['king']), mob = (side: 0 | 1) => Array.from({ length: 25 }, (_, i) => s.add(side, ROLES[i % 5], { x: F.x + (side ? 1 : -1) * (9 + Math.floor(i / 5) * 2), z: F.z + ((i % 5) - 2) * 2.4 }));
  const all = [...mob(0), ...mob(1)], last = new Map<Unit, Unit | null>(); let swaps = 0, work = 0, near = 0;
  run(s, 20, () => { for (const u of all) if (u.alive) { const was = last.get(u); if (was && was.alive && u.target && u.target !== was) swaps++; last.set(u, u.target); near++; if (u.mode === 'fight') work++; } });
  assert.ok(work / near > 0.5, `only ${work / near} of the time spent in a fight`); assert.ok(swaps / (near / (60 * CFG.tick)) < 5, `${swaps} changes of rival`);
});
