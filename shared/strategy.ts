import { populationCap } from './siege.ts';
import { CFG } from './config.ts';
import { BRIDGES, CASTLES, HAMLETS, dist } from './map.ts';
import { findPath, nearestFree } from './path.ts';
import { lift } from './relief.ts';
import { isFighter } from './sim.ts';
import type { Lord, P, Side, Snapshot, TowerView } from './types.ts';

const C = CFG.bots.strategy;
type Report = P & { kind: 'loss'|'tower'|'force'|'supply'; side: Side; at: number; weight: number };
export type Reports = Report[];
export const supplyValue = (t:TowerView) => t.kind==='bakery' || t.kind==='mill' ? 3 :
  t.kind==='smithy' || t.kind==='armorer' || t.kind==='bowyer' || t.kind==='engineer' || t.kind==='shieldmaker' || t.kind==='shaft' || t.kind==='farm' || t.kind==='barn' || t.kind==='armory' ? 2 : t.kind==='depot' || t.kind==='hut' || t.kind==='quarry' ? 1 : 0;

/** Only positions age in memory. An attack always needs a fresh target key. */
export function observe(old: Reports, s: Snapshot, enemies: Side[]) {
  const notes = old.filter(r => s.time-r.at < (r.kind==='force'?C.patrolMemory:C.memory) &&
    (r.kind==='loss' || (enemies.includes(r.side) && !s.out[r.side])));
  function mark(kind:Report['kind'], p:P, side:Side, weight:number) {
    const near=kind==='tower'||kind==='supply'?1:C.radius;
    const r=notes.find(q=>q.kind===kind && q.side===side && dist(q,p)<near);
    if (!r) notes.push({kind,x:p.x,z:p.z,at:s.time,side,weight});
    else {
      r.at=s.time;
      r.weight=kind==='loss'?Math.min(C.losses*2,r.weight+1):weight;
    }
  }
  for(const e of s.events) if(e.e==='slain'){
    if(e.mine && isFighter(e.role)) mark('loss',e,s.side,1);
    if(!e.mine && !isFighter(e.role)) for(let i=notes.length-1;i>=0;i--){
      const r=notes[i];
      if(r.side===e.side && (r.kind==='tower'||r.kind==='supply') && dist(e,r)<1) notes.splice(i,1);
    }
  }
  for(const t of s.towers) if(enemies.includes(t.side) && t.built===1){
    if(t.kind==='tower') mark('tower',t,t.side,CFG.siege.towerReach[t.level]);
    else if(supplyValue(t)) mark('supply',t,t.side,supplyValue(t));
  }
  const troops=s.foes.filter(u=>u.role && isFighter(u.role) && enemies.includes(u.side));
  if(troops.length>=C.guard) for(const u of troops) {
    if(notes.some(r=>r.kind==='force' && r.side===u.side && r.at===s.time && dist(r,u)<C.radius)) continue;
    let n=0;
    for(const v of troops) if(v.side===u.side && dist(v,u)<C.radius && ++n>=C.guard) {
      mark('force',u,u.side,1);
      break;
    }
  }
  return notes.length>C.reports ? notes.sort((a,b)=>b.at-a.at).slice(0,C.reports) : notes;
}

function separation(p:P, a:P, b:P) {
  const x=b.x-a.x,z=b.z-a.z;
  const t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z||1)));
  return Math.hypot(p.x-a.x-t*x,p.z-a.z-t*z);
}

/** Price the walk that the pathfinder can actually make, including the last
 * leg from a siege assembly ground. A line through water isn't a shortcut. */
export function route(start:P, end:P, notes:Reports, time:number, via?:P) {
  const path=findPath(start,via??end);
  if(!path.length) return {distance:Infinity,danger:Infinity};
  if(via) {
    const last=findPath(via,end);
    if(!last.length) return {distance:Infinity,danger:Infinity};
    path.push(...last);
  }
  let prev=start,distance=0,danger=0;
  const seen=new Set<Report>();
  for(const p of path) {
    distance+=dist(prev,p)+C.climb*Math.max(0,lift(p.x,p.z)-lift(prev.x,prev.z));
    for(const r of notes){
      if(seen.has(r)||r.kind==='supply'||(r.kind==='loss' && r.weight<C.losses)) continue;
      const radius=r.kind==='tower'?r.weight+C.margin:C.radius;
      if(separation(r,prev,p)>radius) continue;
      const stale=(time-r.at)/(r.kind==='force'?C.patrolMemory:C.memory);
      danger+=(r.kind==='tower'?C.tower:C.danger)*Math.max(0,1-stale);
      seen.add(r);
    }
    prev=p;
  }
  return {distance,danger};
}

export function approach(side:Side,foe:Side,turn:number,notes:Reports,time:number,lord:Lord) {
  const home=CASTLES[side],keep=CASTLES[foe],apart=Math.min(92,dist(home,keep)/2);
  const towards=Math.atan2(home.z-keep.z,home.x-keep.x);
  const point=(angle:number)=>nearestFree({x:keep.x+Math.cos(angle)*apart,z:keep.z+Math.sin(angle)*apart});
  const direct=point(towards+turn);
  if(!notes.some(r=>r.kind==='tower'||r.kind==='force'||(r.kind==='loss'&&r.weight>=C.losses))) return direct;
  const score=(via:P)=>{
    const walk=route(home,keep,notes,time,via);
    return walk.distance+walk.danger*C.style[lord].risk;
  };
  const flank=CFG.bots.campaign.flank;
  return [direct,point(towards+flank),point(towards-flank),point(towards)]
    .map((p,i)=>({p,cost:score(p)+(i?C.margin:0)})).sort((a,b)=>a.cost-b.cost)[0].p;
}

export function village(s:Snapshot,lord:Lord,notes:Reports,available:(i:number)=>boolean,reach:number) {
  const home=CASTLES[s.side], style=C.style[lord];
  return HAMLETS.map((h,i)=>({h,i})).filter(({h,i})=>available(i)&&dist(h,home)<reach).map(({h,i})=>{
    const walk=route(home,h,notes,s.time);
    const prize=s.hamlets[i].owner!==null?style.prize:0;
    const crossing=BRIDGES.some(b=>dist(b,h)<C.watch)?C.bridge:0;
    return {i,cost:walk.distance+style.risk*walk.danger-prize-crossing};
  }).filter(v=>Number.isFinite(v.cost)).sort((a,b)=>a.cost-b.cost)[0];
}

/** Stand on our bank, off the deck. Prefer the pass on the way to a real
 * opponent and an elevated bank for the defenders. */
export function crossing(home:P,enemy:P,range:number) {
  const choices=BRIDGES.filter(b=>dist(home,b)<range).map(b=>{
    const dx=Math.sin(b.rot), dz=Math.cos(b.rot);
    const k=(b.len/2+C.margin)*((home.x-b.x)*dx+(home.z-b.z)*dz<0?-1:1);
    const p=nearestFree({x:b.x+dx*k,z:b.z+dz*k});
    return {p,cost:dist(p,home)+dist(p,enemy)-C.climb*lift(p.x,p.z)};
  });
  return choices.sort((a,b)=>a.cost-b.cost)[0]?.p;
}

export function exposed(s:Snapshot,foe:Side,notes:Reports) {
  const home=CASTLES[s.side];
  return notes.filter(r=>r.kind==='supply' && r.side===foe && dist(r,CASTLES[foe])>CFG.siege.range+C.margin &&
    !notes.some(b=>((b.kind==='tower' && dist(b,r)<b.weight+C.margin) ||
      (b.kind==='force' && dist(b,r)<C.radius) || (b.kind==='loss'&&b.weight>=C.losses && dist(b,r)<C.radius))))
    .map(r=>({r,cost:dist(r,home)-r.weight*C.observe+(s.time-r.at)})).sort((a,b)=>a.cost-b.cost)[0]?.r;
}

export function approachPoint(home:P,keep:P,range:number,sign:number) {
  const bearing=Math.atan2(home.z-keep.z,home.x-keep.x)+sign*CFG.bots.campaign.flank;
  return nearestFree({x:keep.x+Math.cos(bearing)*range,z:keep.z+Math.sin(bearing)*range});
}

/** Replace the next item only if there are hands and resources to use it.
 * Leave original plan indices intact for retries and mining quotas. */
export function bottleneck(s:Snapshot,own:Snapshot['towers'],lord:Lord) {
  const rules=CFG.siege, st=s.stock;
  if(s.time<C.opening || !own.some(t=>t.kind==='barracks')) return;
  const n=(kind:TowerView['kind'])=>own.filter(t=>t.kind===kind).length;
  // Sacks of flour in the yard and nobody to bake them: an oven is the cheapest army there is.
  if((st.flour??0)>=rules.jobs.bakery.take*rules.reserveBatches*2 && (st.bread??0)<C.food && n('bakery')<=n('mill')) return 'bakery';
  if(st.wood<C.reserve) return;
  if(s.people>=s.limit-1 && s.limit<populationCap(s.out)) return 'cottage';
  if(!s.free || (st.bread??0)>=C.food || (lord!=='baron' && st.wood<C.surplus)) return;
  const mills=n('mill'),ovens=n('bakery');
  if((st.flour??0)>=rules.jobs.bakery.take && ovens<=mills && (!ovens || (st.flour??0)>=rules.jobs.bakery.take*rules.reserveBatches)) return 'bakery';
  if(st.food>=rules.spare+rules.jobs.mill.take && mills<=ovens && (st.flour??0)<rules.jobs.bakery.take) return 'mill';
  if(st.food<rules.spare+rules.jobs.mill.take && n('farm')<(mills+1)*rules.jobs.farm.crew) return 'farm';
}
