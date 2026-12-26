/** node scripts/compare-bots.ts <trusted git revision> [pairs per map and lord] [seed] [normal|hard] [map,...]
 * Both brains play in today's engine. Run twice per seed, swapping seats but
 * keeping each seat's random stream. The baseline uses its own rules imports. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { CFG } from '../shared/config.ts';
import { choice, dist, type MapId } from '../shared/map.ts';
import { Siege } from '../shared/siege.ts';
import { isFighter } from '../shared/sim.ts';
import type { GameEvent, Lord, P, Side, Skill } from '../shared/types.ts';
import { Warlord } from '../shared/warlord.ts';

type Match = { map:MapId; lord:Lord; seed:number; skill:Skill; seat:0|1 };
type Score = { wins:number; losses:number; draws:number };
type Result = Match & { result: keyof Score; seconds:number; clashes:Score; casualties:number[]; scouts:number; raids:number };
function score(): Score { return {wins:0,losses:0,draws:0}; }

function play(old:typeof Warlord, m:Match):Result {
  const {map,lord,seed,skill,seat}=m, teams=[0,1];
  // The recorder is outside both brains. Record combat time, not the later
  // (and difficulty-dependent) instant at which a bot reads its next view.
  const losses:(P & {at:number;side:Side})[]=[];
  class RecordedSiege extends Siege {
    protected override emit(q:Side|'both',e:GameEvent) {
      if(e.e==='slain' && e.mine && isFighter(e.role)) losses.push({x:e.x,z:e.z,side:e.side,at:this.time});
      super.emit(q,e);
    }
  }
  const sim=new RecordedSiege(seed,CFG.siege.start,['even','even'],teams,map);
  const bots=teams.map((_,q)=>{
    let a=(seed*7919+13+q)>>>0;
    const random=()=>((a=(Math.imul(a,1664525)+1013904223)>>>0)/4294967296);
    const brain=q===seat ? Warlord : old;
    const bot=new brain(q as Side,skill,random,teams,lord,map,seed);
    bot.kin=sim.sides.slice();
    return bot;
  });
  let scouts=0,raids=0;
  let scout:unknown,raid:unknown;
  while(!sim.over && sim.time<2400) {
    sim.step();
    if(sim.over) break;
    for(const q of sim.n%4>=2 ? [1,0] as const : [0,1] as const) {
      if(!bots[q].due(sim.time)) continue;
      for(const order of bots[q].think(sim.view(q))) sim.order(q,order);
      if(q===seat) {
        const state=bots[q].checkpoint();
        if(state.scout && scout!==state.scout) scouts++;
        if(state.raid && raid!==state.raid) raids++;
        scout=state.scout;raid=state.raid;
      }
    }
  }
  // A local engagement needs at least three losses within a 40 m radius,
  // with no gap over 20 s between deaths. This is a proxy, not a match outcome.
  const groups:(P & {last:number;lost:number[]})[]=[];
  for(const e of losses){
    let g=groups.findLast(b=>e.at-b.last<=20 && dist(e,b)<=40);
    if(!g){g={x:e.x,z:e.z,last:e.at,lost:[0,0]};groups.push(g);}
    g.last=e.at; g.lost[e.side===seat?0:1]++;
  }
  const clashes=score();
  for(const {lost:[a,b]} of groups) if(a+b>=3) clashes[a===b?'draws':a<b?'wins':'losses']++;
  const winner=sim.over?.winner;
  return {...m,scouts,raids,seconds:Math.round(sim.time),result:winner==null?'draws':winner===seat?'wins':'losses',clashes,
    casualties:[losses.filter(l=>l.side===seat).length,losses.filter(l=>l.side!==seat).length]};
}

function totals(rows:Result[]) {
  const games=score(),clashes=score(),casualties=[0,0];
  for(const r of rows){
    games[r.result]++;
    for(const k of ['wins','losses','draws'] as const) clashes[k]+=r.clashes[k];
    r.casualties.forEach((v,i)=>casualties[i]+=v);
  }
  return {games,clashes,casualties,scouts:rows.reduce((n,r)=>n+r.scouts,0),raids:rows.reduce((n,r)=>n+r.raids,0)};
}

function pairs(rows:Result[]) {
  const games=score(), clashes=score();
  for(const a of rows) if(a.seat===0){
    const b=rows.find(r=>r.seat===1 && r.seed===a.seed && r.map===a.map && r.lord===a.lord)!;
    const pair=totals([a,b]);
    for(const [part,sum] of [[pair.games,games],[pair.clashes,clashes]] as const)
      sum[part.wins===part.losses?'draws':part.wins>part.losses?'wins':'losses']++;
  }
  return {games,clashes};
}

if(!isMainThread) {
  const old=(await import(workerData)).Warlord;
  parentPort!.on('message',(m:Match)=>parentPort!.postMessage(play(old,m)));
} else {
  const [, ,ref,n='1',start='811',difficulty='normal',lands='realm,pass,balk']=process.argv;
  const count=Number(n),from=Number(start),skill=difficulty as Skill,maps=lands.split(',') as MapId[];
  if(!ref || new Set(maps).size!==maps.length || !Number.isSafeInteger(count)||count<1||!Number.isSafeInteger(from) || from<0 || from+count>2**32||!['easy','normal','hard'].includes(skill)||
      maps.some(m=>!choice(2).includes(m))) throw Error('Expected a local commit, pair count, seed, skill and duel maps');
  const git=(...args:string[])=>execFileSync('git',args,{encoding:'utf8'});
  const baseline=git('rev-parse','--verify','--end-of-options',ref+'^{commit}').trim();
  const jobs:Match[]=[];
  for(let i=0;i<count;i++) for(const lord of ['baron','gromislaw','hrabina'] as const) for(const map of maps)
    for(const seat of [0,1] as const) jobs.push({map,lord,seed:from+i,skill,seat});
  const dir=mkdtempSync(join(tmpdir(),'kaptury-')),pool:Worker[]=[],results:Result[]=[];
  try {
    for(const file of git('ls-tree','--name-only',baseline+':shared').trim().split('\n'))
      if(file.endsWith('.ts')) writeFileSync(join(dir,file),git('show',baseline+':shared/'+file));
    const workerData=pathToFileURL(join(dir,'warlord.ts')).href;
    let index=0;
    await Promise.all(Array.from({length:Math.min(jobs.length,Math.max(1,availableParallelism()-1))},()=>new Promise<void>((ok,fail)=>{
      const w=new Worker(new URL(import.meta.url),{workerData});pool.push(w);
      const next=()=>index<jobs.length?w.postMessage(jobs[index++]):ok();
      w.on('error',fail);w.on('message',(r:Result)=>{results.push(r);console.log(JSON.stringify(r));next();});next();
    })));
    const by=(f:'map'|'lord'|'seat')=>Object.fromEntries([...new Set(results.map(r=>r[f]))].sort().map(k=>[k,totals(results.filter(r=>r[f]===k))]));
    console.log(JSON.stringify({baseline,from,count,skill,...totals(results),pairs:pairs(results),byMap:by('map'),byLord:by('lord'),bySeat:by('seat')}));
  } finally {await Promise.all(pool.map(w=>w.terminate()));rmSync(dir,{recursive:true,force:true});}
}
