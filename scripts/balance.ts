import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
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
const room = process.argv.includes('--room');
const args = process.argv.filter(q => q !== '--room');
const N = Number(args[2] ?? 200), FROM = Number(args[3] ?? 0), LEVELS = [args[4] ?? 'even', args[5] ?? 'even'] as Level[], SIEGE = args[6] === 'siege', TEAMS = (args[7] ?? '01').split('').map(Number); while (LEVELS.length < TEAMS.length) LEVELS.push('even');
const LORDS = (args[8] ?? '').split(',') as Lord[], SKILLS = (args[9] ?? '').split(',') as Skill[], LAND = args[10] as MapId | undefined;

type Short = Pick<Summary, 'winner' | 'reason' | 'time' | 'kills'> & { crowns: number; captures: number; quick: number };
function play(g: number, levels: Level[]): Short {
  let a = g * 7919 + 13;
  const rnd = () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; };
  const sim = SIEGE ? new Siege(g + 1, CFG.siege.start, levels, TEAMS, LAND) : new Sim(g + 1, CFG.start, levels, TEAMS), bots = TEAMS.map((_, s) => SIEGE ? new Warlord(s as Side, SKILLS[s] || 'normal', rnd, TEAMS, LORDS[s] || 'baron', LAND) : new Bot(s as Side, SKILLS[s] || 'normal', rnd, TEAMS, LORDS[s] || 'baron'));
  if (room) for (const b of bots) if (b instanceof Warlord) b.kin = sim.sides.slice();
  while (!sim.over) {
    sim.step(); if (sim.time > 2400) sim.finish(null, 'draw'); if (sim.over) break;
    const order = sim.sides.slice(); if (sim.n % 4 >= 2) order.reverse();
    // They look when a bot at a real table looks: a view is the dearest part of a step.
    for (const s of order) if (!sim.out[s] && bots[s].due(sim.time)) for (const o of bots[s].think(sim.view(s))) sim.order(s, o);
  }
  const r = sim.over!, last = new Map<number, number>();
  let quick = 0;
  for (const c of r.captures) {
    if (c.time - (last.get(c.hamlet) ?? -Infinity) < 60) quick++;
    last.set(c.hamlet,c.time);
  }
  return { quick, winner: r.winner, reason: r.reason, time: r.time, kills: r.kills, crowns: r.crowns.length, captures: r.captures.length };
}

if (!isMainThread) parentPort!.on('message', (g: number) => parentPort!.postMessage(play(g, workerData)));
else {
  const done: Short[] = []; let next = 0;
  await Promise.all(Array.from({ length: Math.min(N, Math.max(1, availableParallelism() - 1)) }, () => new Promise<void>((ok, fail) => {
    const w = new Worker(new URL(import.meta.url), { argv: process.argv.slice(2), workerData: LEVELS }), more = () => { if (next < N) w.postMessage(FROM + next++); else { void w.terminate(); ok(); } };
    w.on('message', (r: Short) => { done.push(r); more(); }); w.on('error', fail); more();
  })));
  const wins = TEAMS.map(() => 0), reasons: Record<string, number> = {}, sum = (f: (r: Short) => number) => done.reduce((n, r) => n + f(r), 0) / N, times = done.map((r) => r.time).sort((x, y) => x - y);
  for (const r of done) { if (r.winner !== null) wins[r.winner]++; reasons[r.reason] = (reasons[r.reason] ?? 0) + 1; }
  const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`, pct = (n: number) => `${((n / N) * 100).toFixed(1)}%`;
  if (SIEGE) console.log(`mapa: ${LAND ?? (TEAMS.length > 2 ? 'crown' : 'realm')}, kontakty botów: ${room ? 'jak w pokoju' : 'turniej'}, odbicia poniżej minuty na mecz: ${sum(r => r.quick).toFixed(1)}`);
  console.log(`mecze: ${N}, poziomy: ${LEVELS.join(' / ')}, boty: ${TEAMS.map((_, s) => `${SKILLS[s] || 'normal'} ${LORDS[s] || 'baron'}`).join(' / ')}`);
  console.log(`wygrane: ${wins.map((n, i) => `drużyna ${i + 1}: ${pct(n)}`).join(', ')}, remisy ${pct(N - wins.reduce((a, b) => a + b, 0))}`);
  console.log(`czas: średnio ${mmss(sum((r) => r.time))}, 10% ${mmss(times[Math.floor(N * 0.1)])}, mediana ${mmss(times[N >> 1])}, 90% ${mmss(times[Math.floor(N * 0.9)])}`);
  console.log('zakończenia:', reasons); console.log(`fałszywe korony na mecz: ${sum((r) => r.crowns).toFixed(1)}`);
  console.log(`przejęcia na mecz: ${sum((r) => r.captures).toFixed(1)}, straty na mecz: ${sum((r) => r.kills.reduce((a, b) => a + b, 0)).toFixed(1)}, przed 16:00: ${pct(times.filter((t) => t < 960).length)}`);
}
