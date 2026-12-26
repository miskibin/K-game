import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { rotation } from './rotations.ts';
import { Bot } from '../shared/bot.ts';
import { CFG } from '../shared/config.ts';
import type { MapId } from '../shared/map.ts';
import { Sim } from '../shared/sim.ts';
import { Siege } from '../shared/siege.ts';
import { Warlord } from '../shared/warlord.ts';
import type { Level, Lord, Side, Skill, Summary } from '../shared/types.ts';

/**
 * Bot against bot, many times, on all processors.
 * Usage: npm run balance -- 200 [first seed] [blue level] [red level] [siege], where a level is light, even or heavy.
 * With `siege` at the end the bots play the stronghold mode; a match longer than forty minutes counts as a draw.
 * One more argument gives the team of every side and adds kingdoms: `0011` is two against two, `012` everyone for himself.
 * Last of all, after the lords and the levels, the land: `pass` or `balk`.
 * Then the lords, such as `gromislaw,baron`, and how well each bot plays, such as `hard,normal`.
 */
// Keep the default tournament compatible with old benchmark results. With --room the
// bot seats know one another, as in Room, and cannot trade or make pacts with other bots.
// Rotate rulers around an unchanged map. --cross additionally rotates castle plans.
const cross = process.argv.includes('--cross');
const rotate = cross || process.argv.includes('--rotate');
const until = Number(process.argv.find(q => q.startsWith('--until='))?.split('=')[1] ?? 2400);
const room = rotate || process.argv.includes('--room');
const args = process.argv.filter(q => !q.startsWith('--'));
const N = Number(args[2] ?? 200), FROM = Number(args[3] ?? 0), LEVELS = [args[4] ?? 'even', args[5] ?? 'even'] as Level[], SIEGE = args[6] === 'siege', TEAMS = (args[7] ?? '01').split('').map(Number); while (LEVELS.length < TEAMS.length) LEVELS.push('even');
const LORDS = (args[8] ?? '').split(',') as Lord[], SKILLS = (args[9] ?? '').split(',') as Skill[], LAND = args[10] as MapId | undefined;

if (!Number.isInteger(N) || N < 1 || !(until > 0 && until <= 2400)) throw Error('Invalid sample count or duration');
if (rotate && (!SIEGE || !LEVELS.every(l => l === 'even') || !Number.isSafeInteger(FROM)))
  throw Error('Use npm run balance -- 2 1200 even even siege 0123 --rotate');
const schedule = rotate ? rotation(TEAMS,LAND,cross,LORDS,SKILLS) : null;
const games = N * (schedule?.block ?? 1);
type Short = { invitations: number; marches: number; demands: number; concessions: number } & Pick<Summary, 'winner' | 'reason' | 'time' | 'kills'> & { crowns: number; captures: number; quick: number; lineup: Lord[]; styles: number[]; missing: number[]; villages: number[]; leader: number | null; lost: number[] };
function play(index: number, levels: Level[]): Short {
  const trial = schedule?.trial(index,FROM);
  const g = trial?.g ?? FROM + index, styles = trial?.styles ?? [], missing: number[] = [];
  const lineup = trial?.lineup ?? TEAMS.map((_,s) => LORDS[s] || 'baron');
  const skill = (s:number) => trial?.levels[s] ?? (SKILLS[s] || 'normal');
  let leader: number | null = null, villages: number[] = [];
  const lost: number[] = [];
  let a = g * 7919 + 13;
  const rnd = () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; };
  const sim = SIEGE ? new Siege(g + 1, CFG.siege.start, levels, TEAMS, LAND) : new Sim(g + 1, CFG.start, levels, TEAMS), bots = TEAMS.map((_, s) => SIEGE ? new Warlord(s as Side, skill(s), rnd, TEAMS, lineup[s], LAND, trial?.planSeed ?? g + 1) : new Bot(s as Side, skill(s), rnd, TEAMS, lineup[s]));
  if (room) for (const b of bots) if (b instanceof Warlord) b.kin = sim.sides.slice();
  let invitations = 0, marches = 0, demands = 0, concessions = 0;
  while (!sim.over) {
    sim.step();
    if (rotate) {
      for (const s of sim.sides) if (sim.out[s] && !lost.includes(s)) lost.push(s);
      if (sim instanceof Siege && sim.time === 180) {
        for (const q of sim.sides) if (!sim.out[q] && !sim.works(q).some(t=>t.role==='barracks' && t.built===1)) missing.push(q);
      }
      if (!villages.length && (sim.time >= Math.min(480,until) || sim.over)) {
        villages = sim.sides.map(side => sim.owners.filter(o => o === side).length);
        const first = villages.indexOf(Math.max(...villages));
        if (sim.time >= 480 && !sim.over && villages.lastIndexOf(villages[first]) === first) leader = first;
      }
    }
    if (!sim.over && sim.time > until) sim.finish(null, 'draw'); if (sim.over) break;
    const order = sim.sides.slice(); if (sim.n % 4 >= 2) order.reverse();
    // They look when a bot at a real table looks: a view is the dearest part of a step.
    for (const s of order) if (!sim.out[s] && bots[s].due(sim.time)) {
      const view = sim.view(s);
      for (const e of view.events) {
        if (e.e === 'offer' && e.kind === 'joint') invitations++;
        if (e.e === 'offer' && e.kind === 'demand') demands++;
        // Each side receives an agreement event. Count it once at the lower seat.
        if (e.e === 'agreed' && s < e.with) {
          if (e.result === 'joint') marches++; else concessions++;
        }
      }
      for (const o of bots[s].think(view)) sim.order(s, o);
    }
  }
  const r = sim.over!, last = new Map<number, number>();
  let quick = 0;
  for (const c of r.captures) {
    if (c.time - (last.get(c.hamlet) ?? -Infinity) < 60) quick++;
    last.set(c.hamlet,c.time);
  }
  return { invitations, marches, demands, concessions, lineup, styles, missing, villages, leader, lost, quick, winner: r.winner, reason: r.reason, time: r.time, kills: r.kills, crowns: r.crowns.length, captures: r.captures.length };
}

if (!isMainThread) parentPort!.on('message', (g: number) => parentPort!.postMessage(play(g, workerData)));
else {
  const done: Short[] = []; let next = 0;
  await Promise.all(Array.from({ length: Math.min(games, Math.max(1, availableParallelism() - 1)) }, () => new Promise<void>((ok, fail) => {
    const w = new Worker(new URL(import.meta.url), { argv: process.argv.slice(2), workerData: LEVELS }), more = () => { if (next < games) w.postMessage(next++); else { void w.terminate(); ok(); } };
    w.on('message', (r: Short) => { done.push(r); more(); }); w.on('error', fail); more();
  })));
  if (schedule) {
    const seats = TEAMS.map((_,s) => {
      const leading = done.filter(r => r.leader === s);
      return { seat: s, withoutBarracksAt180: until<180 ? null : done.filter(r=>r.missing.includes(s)).length, firstOut: done.filter(r => r.lost[0] === s).length,
        villages: done.reduce((n,r) => n + r.villages[s],0)/games, leads: leading.length,
        leadWins: leading.filter(r => r.winner === s).length, wins: done.filter(r => r.winner === s).length };
    });
    // Count starts even for repeated lords. Keep results by position so that
    // favourable terrain is not mistaken for a stronger ruler or a better plan.
    function breakdown<T extends Lord | number>(values: (r:Short)=>T[]) {
      return [...new Set(done.flatMap(values))].sort().map(key => {
        const bySeat = TEAMS.map(seat => {
          const played = done.filter(r=>values(r)[seat]===key);
          return { seat, starts:played.length, wins:played.filter(r=>r.winner===seat).length };
        });
        return { ...(typeof key==='number' ? {plan:key} : {lord:key}),
          starts:bySeat.reduce((n,r)=>n+r.starts,0), wins:bySeat.reduce((n,r)=>n+r.wins,0), bySeat };
      });
    }
    const lords = breakdown(r=>r.lineup), plans = breakdown(r=>r.styles);
    console.log(JSON.stringify({map:schedule.map, seeds:N, cross, games, until, seats, lords, plans, unresolved: done.filter(r => r.winner===null).length,
      meanSeconds: Math.round(done.reduce((n,r) => n+r.time,0)/games), quick: done.reduce((n,r)=>n+r.quick,0)}));
  } else {
    const wins = TEAMS.map(() => 0), reasons: Record<string, number> = {}, sum = (f: (r: Short) => number) => done.reduce((n, r) => n + f(r), 0) / N, times = done.map((r) => r.time).sort((x, y) => x - y);
    for (const r of done) { if (r.winner !== null) wins[r.winner]++; reasons[r.reason] = (reasons[r.reason] ?? 0) + 1; }
    const mmss = (t: number) => `${Math.floor(Math.round(t) / 60)}:${String(Math.round(t) % 60).padStart(2, '0')}`, pct = (n: number) => `${((n / N) * 100).toFixed(1)}%`;
    if (SIEGE) console.log(`mapa: ${LAND ?? (TEAMS.length > 2 ? 'crown' : 'realm')}, kontakty botów: ${room ? 'jak w pokoju' : 'turniej'}, odbicia poniżej minuty na mecz: ${sum(r => r.quick).toFixed(1)}`);
    console.log(`mecze: ${N}, poziomy: ${LEVELS.join(' / ')}, boty: ${TEAMS.map((_, s) => `${SKILLS[s] || 'normal'} ${LORDS[s] || 'baron'}`).join(' / ')}`);
    console.log(`wygrane: ${wins.map((n, i) => `drużyna ${i + 1}: ${pct(n)}`).join(', ')}, remisy ${pct(N - wins.reduce((a, b) => a + b, 0))}`);
    console.log(`czas: średnio ${mmss(sum((r) => r.time))}, 10% ${mmss(times[Math.floor(N * 0.1)])}, mediana ${mmss(times[N >> 1])}, 90% ${mmss(times[Math.floor(N * 0.9)])}`);
    if (SIEGE) console.log('Dyplomacja', { invitations: done.reduce((n,r)=>n+r.invitations,0), marches: done.reduce((n,r)=>n+r.marches,0), demands: done.reduce((n,r)=>n+r.demands,0), concessions: done.reduce((n,r)=>n+r.concessions,0) });
    console.log('zakończenia:', reasons); console.log(`fałszywe korony na mecz: ${sum((r) => r.crowns).toFixed(1)}`);
    console.log(`przejęcia na mecz: ${sum((r) => r.captures).toFixed(1)}, straty na mecz: ${sum((r) => r.kills.reduce((a, b) => a + b, 0)).toFixed(1)}, przed 16:00: ${pct(times.filter((t) => t < 960).length)}`);
  }
}
