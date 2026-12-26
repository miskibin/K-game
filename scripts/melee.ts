import { CFG } from '../shared/config.ts';
import { dist } from '../shared/map.ts';
import { Siege } from '../shared/siege.ts';
import type { Unit } from '../shared/sim.ts';
import type { Role, Side } from '../shared/types.ts';

/**
 * How orderly a big fight is: `node scripts/melee.ts 40 6` lets two mixed armies of 40 meet on open ground, six seeds for each way of
 * starting it. All numbers are for soldiers with a rival within 25 m:
 *   work    part of the time spent in a fight, and `idle` standing with nothing to do
 *   turns   how many times a minute somebody walks back the way he has just come
 *   swaps   changes of target a minute while the old one still stands
 *   roam    metres walked for every metre he really got somewhere in two seconds, during the fight
 *   bows    how far archers stand from the closest rival, and the part of their time spent within 6 m of one
 */
const n = Number(process.argv[2] ?? 40), seeds = Number(process.argv[3] ?? 6);
const ROLES: Role[] = ['knight', 'spear', 'archer', 'knight', 'archer', 'rider', 'spear', 'archer', 'knight', 'bomber'];
const SHOOT = new Set<Role>(['archer', 'bomber']);
type Trace = { x: number; z: number; dx: number; dz: number; t: Unit | null; past: { x: number; z: number }[] };
type Way = 'attack' | 'march' | 'fury';
function fight(way: Way, seed: number) {
  const s = new Siege(seed, ['king']), at = { x: -60, z: -20 }, sum = { near: 0, work: 0, idle: 0, turns: 0, swaps: 0, path: 0, net: 0, bow: 0, bows: 0, close: 0 };
  const army = (side: Side, dir: number) => Array.from({ length: n }, (_, i) => s.add(side, ROLES[(i + seed) % ROLES.length], { x: at.x + dir * (20 + Math.floor(i / 8) * 2), z: at.z + ((i % 8) - 3.5) * 2.2 }));
  const a = army(0, -1), b = army(1, 1), all = [...a, ...b], seen = new Map<Unit, Trace>();
  const ids = (us: Unit[]) => us.map((u) => u.id), live = (us: Unit[]) => us.filter((u) => u.alive);
  if (way === 'fury') for (const [q, us] of [[0, a], [1, b]] as const) s.order(q, { t: 'stance', ids: ids(us), stance: 'fury' });
  s.step();
  let t = 0;
  for (; t < 90 * CFG.tick && live(a).length && live(b).length; t++) {
    // One player clicks a rival, now and then another one when the first has fallen; the other side stands and defends.
    if (way === 'attack' && t % 30 === 0) { const free = live(a).filter((u) => !u.target), f = s.view(0).foes.filter((q) => q.role !== 'king')[0]; if (free.length && f) s.order(0, { t: 'attack', ids: ids(t ? free : live(a)), target: f.id }); }
    if (way === 'march' && t === 0) s.order(0, { t: 'move', ids: ids(a), x: at.x + 14, z: at.z });
    s.step();
    for (const u of all) {
      if (!u.alive) continue; const foes = u.side ? a : b; let d = Infinity; for (const f of foes) if (f.alive) d = Math.min(d, dist(f, u));
      const p = seen.get(u) ?? { x: u.x, z: u.z, dx: 0, dz: 0, t: null, past: [] }, x = u.x - p.x, z = u.z - p.z, m = Math.hypot(x, z);
      p.past.push({ x: u.x, z: u.z });
      if (d < 25) {
        sum.near++; if (u.mode === 'fight') sum.work++; else if (m < 0.05) sum.idle++;
        if (m > 0.08 && p.dx * x + p.dz * z < -0.3 * m) sum.turns++;
        if (u.target && p.t && p.t !== u.target && p.t.alive) sum.swaps++;
        if (p.past.length > 20) { sum.net += dist(p.past[0], u); let w = 0; for (let i = 1; i < p.past.length; i++) w += dist(p.past[i], p.past[i - 1]); sum.path += w; p.past = []; }
        if (SHOOT.has(u.role)) { sum.bows++; sum.bow += d; if (d < 6) sum.close++; }
      } else p.past = [];
      if (m > 0.08) { p.dx = x / m; p.dz = z / m; } p.x = u.x; p.z = u.z; p.t = u.target; seen.set(u, p);
    }
  }
  return { ...sum, time: t / CFG.tick, left: live(a).length - live(b).length };
}
const min = 60 * CFG.tick, f1 = (v: number) => v.toFixed(1), pc = (v: number) => `${Math.round(v * 100)}%`;
for (const way of ['attack', 'march', 'fury'] as Way[]) {
  const all = Array.from({ length: seeds }, (_, i) => fight(way, 11 + i)), to = (k: keyof (typeof all)[0]) => all.reduce((v, q) => v + q[k], 0), near = to('near');
  console.log(way.padEnd(7), { time: f1(to('time') / seeds), work: pc(to('work') / near), idle: pc(to('idle') / near), turns: f1((to('turns') / near) * min), swaps: f1((to('swaps') / near) * min), roam: f1(to('path') / (to('net') || 1)), bows: f1(to('bow') / to('bows')), close: pc(to('close') / to('bows')), left: f1(to('left') / seeds) });
}
