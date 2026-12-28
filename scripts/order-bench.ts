/** Run with node scripts/order-bench.ts. Wall times in ms for simulation only, excluding rendering, network and parsing. */
import { performance } from 'node:perf_hooks';
import { CFG } from '../shared/config.ts';
import { Siege } from '../shared/siege.ts';
import { dist } from '../shared/map.ts';
import type { Order, Side } from '../shared/types.ts';
import { parse } from '../shared/validate.ts';

function stats(values: number[]) {
  values.sort((a,b) => a-b);
  const at = (p: number) => +values[Math.ceil(p * values.length) - 1].toFixed(4);
  return { samples: values.length, median: at(.5), p95: at(.95), p99: at(.99) };
}

class Arena extends Siege {
  // Clear cancelled columns between samples without moving units or advancing combat.
  flush() { this.drill(0); }
}

function measure(teams: number[], count: number) {
  const s = new Arena(17, ['king'], teams.map(() => 'even'), teams);
  const army = teams.map((_, side) => Array.from({length: count}, (_, i) =>
    s.add(side as Side, i%3 ? 'knight' : 'archer', {
      x: -65 + (side%2 ? 18 : -18) + (i%10)*1.8, z: (side<2 ? -35 : 25) + Math.floor(i/10)*1.8,
    })));
  const ids = army[0].map(u=>u.id);
  s.step();
  const foe = s.view(0).foes.find(f=>f.side===1);
  if (!foe) throw Error('Expected a visible target');
  const orders: Order[] = [
    {t:'attack',ids,target:foe.id}, {t:'move',ids,x:-60,z:-50,formation:{angle:1,files:10}},
    {t:'stop',ids}, {t:'stance',ids,stance:'fury'},
  ];
  console.log(teams.length, 'kingdoms, soldiers per side', count);
  for (const o of orders) {
    const times: number[] = [];
    for(let i=0;i<550;i++) {
      const t=performance.now();
      s.order(0,o);
      const ms=performance.now()-t;
      if(i>=50)times.push(ms);
      if(o.t==='move') { s.order(0,orders[2]); s.flush(); }
    }
    console.log(o.t, parse(JSON.stringify({m:'order',o}))?'accepted':'rejected', stats(times));
  }
}

function redirect() {
  const times:number[]=[];
  let arrived=0, interrupted=0;
  for(let seed=1;seed<=12;seed++) {
    const s=new Siege(seed,['king']);
    const men=Array.from({length:40},(_,i)=>s.add(0,i%3?'knight':'archer',{x:-60+i%8*2,z:-25+Math.floor(i/8)*2}));
    const ids=men.map(u=>u.id), dest={x:-105,z:-21};
    const foe=s.add(1,'peasant',{x:-40,z:-21}); foe.hp=1e6;
    s.order(0,{t:'stance',ids,stance:'fury'});
    for(let i=0;i<6;i++)s.step();
    s.order(0,{t:'move',ids,...dest});
    const engaged=new Set<number>();
    for(let i=0;i<20*CFG.tick;i++) {
      const t=performance.now(); s.step(); const ms=performance.now()-t;
      if(seed>2) times.push(ms);
      for(const u of men)if(u.target===foe)engaged.add(u.id);
    }
    arrived+=men.filter(u=>dist(u,dest)<15).length;
    interrupted+=engaged.size;
  }
  console.log('Fury withdrawal, 480 soldiers', {arrived,interrupted, tickMs:stats(times)});
}
redirect();
measure([0,1,2,3],80);
measure([0,1],CFG.siege.roomDuel-1);

// Control: no redirection or halt, the same opening fight on both revisions.
function battle() {
  const ticks: number[] = [];
  let survivors = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const s = new Siege(seed, ['king'], ['even','even','even','even'], [0,1,2,3]);
    const armies = ([0,1,2,3] as const).map(side => {
      const men = Array.from({length:80}, (_,i) => s.add(side, i % 3 ? 'knight' : 'archer', {
        x: -65 + (side % 2 ? 1 : -1) * (10 + 1.8 * (i % 10)),
        z: (side < 2 ? -35 : 25) + Math.floor(i / 10) * 1.8,
      }));
      s.order(side, { t:'stance', ids:men.map(u => u.id), stance:'fury' });
      return men;
    });
    for (let i = 0; i < 20 * CFG.tick; i++) {
      const t = performance.now();
      s.step();
      if (seed > 1) ticks.push(performance.now() - t);
    }
    survivors += armies.flat().filter(u => u.alive).length;
  }
  console.log('Fury battle 4x80', survivors, 'survivors across 4 seeds. Tick ms', stats(ticks));
}
battle();

// An identical command should leave the two battles identical. Flip the
// attacker as well as varying the first rank, on clear ground in realm.
function crossing(repeat: boolean) {
  const count = CFG.siege.roomDuel - 1;
  const roles = ['knight','spear','archer','knight','archer','rider','spear','archer','knight','bomber'] as const;
  let fights = 0, first = 0, lost = 0, blows = 0;
  for (let seed = 11; seed <= 14; seed++) for (const attacker of [0, 1] as const) {
    const s = new Siege(seed, ['king']);
    const armies = ([0, 1] as const).map(side => Array.from({ length: count }, (_, i) =>
      s.add(side, roles[(i + seed) % roles.length], {
        x: (side ? 1 : -1) * (16 + Math.floor(i / 12) * 2.2),
        z: -90 + (i % 12 - 5.5) * 2.2,
      })));
    s.step(); s.step();
    const men = armies[attacker], ids = men.map(u => u.id), x = attacker ? -19 : 19;
    s.order(attacker, { t: 'stance', ids, stance: 'fury' });
    s.order(attacker, { t: 'move', ids, x, z: -90 });
    for (let i = 0; i < 40 * CFG.tick; i++) {
      if (repeat && i === 2) s.order(attacker, { t: 'move', ids, x, z: -89.5 });
      s.step();
      if (i + 1 === 10 * CFG.tick) first += men.filter(u => u.blows > 0).length;
    }
    fights++;
    lost += men.filter(u => !u.alive && !u.blows).length;
    blows += men.reduce((sum, u) => sum + u.blows, 0);
  }
  console.log('Fury crossing', { count, repeat, fights, attackedBy10s: first/fights, lostBeforeAttack: lost/fights, attacksBy40s: blows/fights });
}
if (process.argv.includes('--crossing')) { crossing(false); crossing(true); }
