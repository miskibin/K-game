import { CFG } from '../shared/config.ts';
import * as M from '../shared/map.ts';
import { Siege } from '../shared/siege.ts';
import { maxHp } from '../shared/sim.ts';
import type { Role, Side } from '../shared/types.ts';
import { Packer } from '../shared/wire.ts';

/**
 * How dear a crowd is: `npm run bench -- 400` puts so many soldiers of four kingdoms and 240 pieces of wall on the map, once in one big
 * fight and once marching across it. Times are for one step of the rules, of which there are `CFG.tick` in a second.
 */
const sizes = process.argv.slice(2).map(Number).filter(Boolean);
const line = (name: string, a: number[]) => {
  const s = a.slice().sort((x, y) => x - y);
  const at = (p: number) => s[Math.ceil(s.length * p) - 1].toFixed(2);
  console.log(`  ${name.padEnd(28)} średnio ${(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2)} ms, p50 ${at(.5)}, p95 ${at(.95)}, p99 ${at(.99)}, max ${at(1)}`);
};
function run(n: number, scene: 'bitwa' | 'marsz', quiet = false) {
  const s = new Siege(7, ['king'], ['even', 'even', 'even', 'even'], [0, 1, 2, 3]), ids: number[][] = [[], [], [], []], roles: Role[] = ['knight', 'archer', 'knight', 'bomber'], packs = ids.map(() => new Packer()), steps: number[] = [], sent: number[] = [], orders: number[] = []; let bytes = 0;
  for (let i = 0; i < n; i++) { const q = i % 4, k = i >> 2, h = M.HOMES[q], m = scene === 'bitwa' ? 0.09 : 0.8; ids[q].push(s.add(q as Side, roles[k % 4], { x: h.x * m + (k % 10) * 2 - 10, z: h.z * m + Math.floor(k / 10) * 2 - 10 }).id); }
  for (let q = 0; q < 4; q++) for (let k = 0; k < 60; k++) { const h = M.HOMES[q], u = s.add(q as Side, 'wall', { x: 0, z: 0 }); u.x = h.x * 0.72 + ((k % 15) - 7) * 4; u.z = h.z * 0.72 + (Math.floor(k / 15) - 2) * 9; u.rot = Math.PI / 2; u.built = 1; u.hp = maxHp(u); }
  (s as unknown as { refence(): void }).refence();
  for (let i = 0; i < 500; i++) {
    for (const u of s.units) if (u.alive && u.role !== 'wall') u.hp = maxHp(u);
    if (scene === 'marsz' && i % 50 === 0) for (let q = 0; q < 4; q++) { const g = M.HOMES[(q + 1 + ((i / 50) % 3)) % 4], t = performance.now(); s.order(q as Side, { t: 'move', ids: ids[q], x: g.x * 0.5, z: g.z * 0.5 }); orders.push(performance.now() - t); }
    let t = performance.now(); s.step(); const a = performance.now() - t; t = performance.now();
    for (let q = 0; q < 4; q++) { const size = JSON.stringify(packs[q].pack({ m: 'snap', s: s.view(q as Side) })).length; if (i >= 100) bytes += size; }
    if (i >= 100) { steps.push(a); sent.push(performance.now() - t); }
  }
  if (quiet) return;
  console.log(`${scene}, ${n} żołnierzy (krok trwa ${1000 / CFG.tick} ms)`); line('zasady', steps); line('widoki czterech graczy', sent);
  // Sum matching steps before taking percentiles. The slowest view and step need not coincide.
  line('zasady i widoki łącznie', steps.map((ms, i) => ms + sent[i]));
  if (orders.length) line('rozkaz marszu', orders); console.log(`  wiadomość: ${(bytes / 1600 / 1024).toFixed(1)} KB przed kompresją`);
}
run(100, 'bitwa', true); run(100, 'marsz', true); for (const n of sizes.length ? sizes : [200, 400, 800]) for (const scene of ['bitwa', 'marsz'] as const) run(n, scene);
