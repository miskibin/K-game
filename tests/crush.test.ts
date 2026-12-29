import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../shared/config.ts';
import { dist, useMap } from '../shared/map.ts';
import { Siege } from '../shared/siege.ts';
import type { Unit } from '../shared/sim.ts';
import type { Role, Side } from '../shared/types.ts';

const MIX: Role[] = ['rider', 'templar', 'knight', 'medic', 'rider', 'templar', 'archer', 'knight', 'rider', 'spear'];
/** Part of the soldiers near a rival who stand deep inside a friend: closer than two thirds of the room their bodies take. */
function crush(n: number, m: number, seed: number) {
  useMap('valley');
  const s = new Siege(seed, ['king']), army = (side: Side, dir: number, count: number) => Array.from({ length: count }, (_, i) =>
    s.add(side, MIX[(i + seed) % MIX.length], { x: -60 + dir * (20 + Math.floor(i / 8) * 2), z: -20 + ((i % 8) - 3.5) * 2 }));
  const a = army(0, -1, n), b = army(1, 1, m), live = (us: Unit[]) => us.filter((u) => u.alive); s.step();
  let near = 0, deep = 0;
  for (let t = 0; t < 40 * CFG.tick && live(a).length && live(b).length; t++) {
    if (t % 30 === 0) {
      const free = live(a).filter((u) => !u.target && u.role !== 'medic'), f = s.view(0).foes.find((q) => q.role !== 'king');
      if (free.length && f) s.order(0, { t: 'attack', ids: free.map((u) => u.id), target: f.id });
    }
    s.step(); if (t % 3) continue;
    for (const [own, foes] of [[live(a), live(b)], [live(b), live(a)]]) for (const u of own) {
      if (!foes.some((f) => dist(f, u) < 14)) continue; near++;
      if (own.some((q) => q !== u && dist(q, u) < 0.65 * [1.7, 2.3, 3][+(u.role === 'rider') + +(q.role === 'rider')])) deep++;
    }
  }
  return { near, deep };
}

test('a dense battle with horses and medics does not melt into one heap', () => {
  const all = [[40, 40, 11], [40, 40, 12], [60, 25, 13], [60, 25, 14]].map(([n, m, seed]) => crush(n, m, seed));
  const near = all.reduce((v, q) => v + q.near, 0), deep = all.reduce((v, q) => v + q.deep, 0);
  assert.ok(near > 1000); assert.ok(deep / near < 0.22, `${(100 * deep / near).toFixed(1)}% stand inside a friend`);
});
test('a medic at work gives way to those who stand in him', () => {
  useMap('valley');
  const s = new Siege(5, ['king']), at = { x: -60, z: -20 }, hurt = s.add(0, 'knight', at), m = s.add(0, 'medic', { x: at.x + 0.3, z: at.z });
  hurt.hp *= 0.3; for (let i = 0; i < 2 * CFG.tick; i++) s.step();
  assert.equal(m.mode, 'work'); assert.ok(dist(hurt, m) > 1.3 && dist(hurt, m) <= CFG.siege.medic.reach + 0.1, String(dist(hurt, m)));
});
