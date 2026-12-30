/** Bots play every skirmish of the trail, one of them in the player's chair: `node scripts/trail.ts [first] [seeds] [grades]`.
 * It shows that a skirmish runs to its end and roughly how it leans; a bot is no measure of how hard a person finds it. */
import { think, type Mind } from '../shared/engine.ts';
import { Room } from '../shared/room.ts';
import { Siege } from '../shared/siege.ts';
import { GRADES, TRAIL, type Grade } from '../shared/trail.ts';
import { Warlord } from '../shared/warlord.ts';

const first = Number(process.argv[2] ?? 0), seeds = Number(process.argv[3] ?? 1), grades = (process.argv[4]?.split(',') ?? GRADES) as Grade[], LIMIT = 45 * 60;
for (let stage = first; stage < TRAIL.length; stage++) for (const grade of grades) for (let seed = 0; seed < seeds; seed++) {
  let a = seed * 7919 + 13; Math.random = () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
  const r = new Room('solo', 'solo'); r.march({ stage, grade }); r.join('Bot', () => {}, 'me'); r.handle(0, { m: 'ready', on: true });
  const sim = r.sim as Siege, teams = [0, ...(TRAIL[stage].allies ?? []).map(() => 0), ...TRAIL[stage].foes.map(() => 1)];
  const mind = new Warlord(0, 'hard', Math.random, teams, 'baron', sim.map, seed), me: Mind = { side: 0, mind };
  let firstBlood = 0, offers = 0, deals = 0; const seen = sim.order.bind(sim); sim.order = (side, o) => { if (o.t === 'offer' && o.to === 0) offers++; if (side === 0 && o.t === 'answer' && o.yes) deals++; seen(side, o); };
  while (!sim.over && sim.time < LIMIT) { think([me], sim); r.tick(); if (!firstBlood && sim.log.kills.some((k) => k)) firstBlood = sim.time; }
  const men = sim.sides.map((s) => sim.units.filter((u) => u.alive && u.side === s && u.folk < 0).length);
  console.log(TRAIL[stage].id, grade, seed, sim.over ? (sim.over.winner === 0 ? 'player' : 'lords') : 'no end', `${Math.round(sim.time / 60)} min`, `first death ${Math.round(firstBlood / 60)} min`, 'kills', sim.log.kills.join('/'), 'alive', men.join('/'), TRAIL[stage].split ? `ally offers ${offers}, accepted ${deals}` : '');
}
