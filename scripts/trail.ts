/** Bots play every skirmish of the trail, one of them in the player's chair: `node scripts/trail.ts [first] [seeds] [grades] [last]`.
 * It shows that a skirmish runs to its end and roughly how it leans; a bot is no measure of how hard a person finds it. */
import { think, type Mind } from '../shared/engine.ts';
import { CASTLES, HAMLETS, HOMES, dist } from '../shared/map.ts';
import { Room } from '../shared/room.ts';
import { Siege } from '../shared/siege.ts';
import { BUILT, maxHp } from '../shared/sim.ts';
import { GRADES, TRAIL, type Grade } from '../shared/trail.ts';
import type { P, Role, Snapshot } from '../shared/types.ts';
import { Warlord } from '../shared/warlord.ts';

const first = Number(process.argv[2] ?? 0), seeds = Number(process.argv[3] ?? 1), grades = (process.argv[4]?.split(',') ?? GRADES) as Grade[], last = Number(process.argv[5] ?? TRAIL.length - 1), LIMIT = 45 * 60;
const ARMY = new Set<Role>(['knight', 'templar', 'rider', 'spear', 'bomber', 'archer']);
const storming = new WeakSet<Siege>();
/** A lord knows nothing about beasts at his gate or about an army without a home, so in those skirmishes this stands in for him. */
function captain(sim: Siege, s: Snapshot) {
  const men = s.units.filter((u) => ARMY.has(u.role)), free = men.filter((u) => u.mode !== 'fight'), ids = free.map((u) => u.id), go = (p: P, who = ids) => { if (who.length) sim.order(0, { t: 'move', ids: who, x: p.x, z: p.z }); };
  if (s.deed?.t === 'night') {
    const beast = s.foes.filter((f) => (f.role === 'wolf' || f.role === 'troll') && dist(f, CASTLES[0]) < 75).sort((a, b) => dist(a, HOMES[0]) - dist(b, HOMES[0]))[0];
    if (beast && ids.length) sim.order(0, { t: 'attack', ids, target: beast.id }); return;
  }
  if (s.deed?.t !== 'march' || !men.length) return;
  // Together from village to village, and to the castle when enough have joined or time runs short.
  const gear = s.units.filter((u) => u.role === 'ram' || u.role === 'catapult' || u.role === 'medic'), mid = { x: men.reduce((n, u) => n + u.x, 0) / men.length, z: men.reduce((n, u) => n + u.z, 0) / men.length }, { bands } = s.deed;
  const next = bands.map((b, i) => ({ b, i, d: dist(HAMLETS[i], mid) })).filter((q) => q.b && dist(HAMLETS[q.i], CASTLES[1]) > 90).sort((a, b) => a.d - b.d)[0];
  if (next && s.time < (s.deed.of) * 0.5) return go(HAMLETS[next.i], [...ids, ...gear.map((u) => u.id)]);
  const c = CASTLES[1], far = dist(HOMES[0], c), camp = { x: c.x + (HOMES[0].x - c.x) / far * 95, z: c.z + (HOMES[0].z - c.z) / far * 95 }, king = s.foes.find((f) => f.role === 'king' && f.side === 1), storm = storming.has(sim);
  const all = [...ids, ...gear.map((u) => u.id)], here = men.filter((u) => dist(u, camp) < 26).length;
  if (!storm && here < men.length * 0.85 && s.time < s.deed.of * 0.65) return go(camp, all);
  storming.add(sim); const wall = s.towers.filter((t) => t.side === 1 && (t.kind === 'gate' || t.kind === 'wall')).sort((a, b) => dist(a, mid) - dist(b, mid))[0];
  for (const g of gear) if (g.role === 'medic') go(mid, [g.id]); else if (g.mode === 'idle' && wall) sim.order(0, { t: 'attack', ids: [g.id], target: wall.key });
  const foe = s.foes.filter((f) => f.side === 1 && f.role && f.role !== 'peasant' && dist(f, mid) < 24).sort((a, b) => dist(a, mid) - dist(b, mid))[0], target = foe ?? king;
  if (target) sim.order(0, { t: 'attack', ids, target: target.id }); else go(HOMES[1]);
}
for (let stage = first; stage <= last; stage++) for (const grade of grades) for (let seed = 0; seed < seeds; seed++) {
  let a = seed * 7919 + 13; Math.random = () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
  const r = new Room('solo', 'solo'); r.march({ stage, grade }); r.join('Bot', () => {}, 'me'); r.handle(0, { m: 'ready', on: true });
  const sim = r.sim as Siege, teams = [0, ...(TRAIL[stage].allies ?? []).map(() => 0), ...TRAIL[stage].foes.map(() => 1)];
  const mind = new Warlord(0, 'hard', Math.random, teams, 'baron', sim.map, seed), me: Mind = { side: 0, mind }, goal = TRAIL[stage].deed?.[grade].t ?? null; mind.deed = goal; const alone = goal === 'night' || goal === 'march';
  let worst = 1, firstBlood = 0, offers = 0, deals = 0; const seen = sim.order.bind(sim); sim.order = (side, o) => { if (o.t === 'offer' && o.to === 0) offers++; if (side === 0 && o.t === 'answer' && o.yes) deals++; seen(side, o); };
  while (!sim.over && sim.time < LIMIT) { if (goal !== 'march') think([me], sim); if (alone && sim.n % 20 === 0) captain(sim, sim.view(0)); r.tick(); const king = sim.king(0); worst = Math.min(worst, king.hp / maxHp(king)); if (!firstBlood && sim.log.kills.some((k) => k)) firstBlood = sim.time; }
  const men = sim.sides.map((s) => sim.units.filter((u) => u.alive && u.side === s && ARMY.has(u.role)).length);
  console.log(TRAIL[stage].id, grade, seed, sim.over ? `${sim.over.winner === 0 ? 'player' : 'lords'} (${sim.over.reason})` : 'no end', `${Math.round(sim.time / 60)} min`, `first death ${Math.round(firstBlood / 60)} min`, 'kills', sim.log.kills.join('/'), 'alive', men.join('/'), `king at worst ${Math.round(worst * 100)}%`, `buildings lost ${sim.fallen.filter((u) => u.side === 0 && BUILT.has(u.role)).length}`, TRAIL[stage].split ? `ally offers ${offers}, accepted ${deals}` : '', ((d) => !d ? '' : d.t === 'fair' ? `gold ${d.gold.join(':')}` : d.t === 'bells' ? `song ${d.song.join(':')}` : d.t === 'night' ? `wave ${d.wave}/${d.waves}, beasts ${d.beasts}` : `bands left ${d.bands.filter((b) => b).length}`)(sim.view(0).deed));
}
