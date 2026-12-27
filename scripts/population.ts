/** Synthetic full towns. Run with node scripts/population.ts, optionally under --cpu-prof.
 * Bypass siting and construction. Keep production, routing, combat and fog of war live. */
import { CFG } from '../shared/config.ts';
import { fromCastle, HOMES } from '../shared/map.ts';
import { Siege, TOWN } from '../shared/siege.ts';
import { maxHp } from '../shared/sim.ts';
import type { Role } from '../shared/types.ts';

class Towns extends Siege {
  populate(cap: number, battle: boolean) {
    const shops: Role[] = [
      'farm',
      'farm',
      'mill',
      'bakery',
      'hut',
      'quarry',
      'shaft',
      'smithy',
      'orchard',
      'hopyard',
      'brewery',
      'inn',
      'bowyer',
      'engineer',
      'armorer',
      'shieldmaker',
      'farm',
      'farm',
      'hut',
      'quarry',
      'mill',
      'bakery',
      'shaft',
      'smithy',
      'farm',
      'farm',
      'hut',
      'hut',
    ];
    const buildings: Role[] = [...shops, 'barracks', ...Array(14).fill('cottage')];
    for (const side of this.sides) {
      Object.assign(this.stock[side], { food: 2000, wood: 2000, iron: 200 });
      buildings.forEach((role, i) => {
        const pos = fromCastle(side, { x: ((i % 8) - 3.5) * 10, z: (Math.floor(i / 8) - 2) * 12 + 6 });
        const u = this.add(side, role, pos);
        Object.assign(u, pos, { built: 1, hp: maxHp(u) });
      });
      for (let i = 0; i < 40; i++) this.add(side, 'peasant', fromCastle(side, { x: (i % 10) - 5, z: Math.floor(i / 10) })).folk = TOWN;
      const home = HOMES[side],
        m = battle ? 0.06 : 0.55;
      const roles: Role[] = ['spear', 'archer', 'knight', 'knight'];
      for (let i = 0; i < cap - 41; i++)
        this.add(side, roles[i % 4], { x: m * home.x + 2 * (i % 8) - 7, z: m * home.z + 2 * Math.floor(i / 8) - 7 });
      if (this.people(side) !== cap || this.limit(side) !== cap) throw Error('Invalid town');
    }
    this.refence();
  }
}
function run(players: number, cap: number, battle: boolean) {
  Object.assign(CFG.siege, { roomMax: cap, roomDuel: cap, roomCrowd: cap });
  const teams = Array.from({ length: players }, (_, i) => i);
  const sim = new Towns(
    7,
    ['king'],
    teams.map(() => 'even'),
    teams,
    'crown'
  );
  sim.populate(cap, battle);
  const times: number[] = [];
  for (let i = 0; i < 400; i++) {
    for (const u of sim.units) if (u.alive) u.hp = maxHp(u);
    const start = performance.now();
    sim.step();
    for (const s of sim.sides) sim.view(s);
    if (i >= 100) times.push(performance.now() - start);
    if (sim.over) throw Error('Match ended early');
  }
  times.sort((a, b) => a - b);
  console.log(
    players,
    cap,
    battle ? 'battle' : 'town',
    ...[times.reduce((a, b) => a + b) / times.length, times[284], times[296], times[299]].map((t) => t.toFixed(2)),
    sim.sides.map((s) => sim.people(s))
  );
}
console.log('players cap scene mean p95 p99 max (ms) final populations');
for (const players of [3, 4]) for (const cap of [88, 100]) for (const battle of [false, true]) run(players, cap, battle);
