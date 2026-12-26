import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../shared/config.ts';
import { CASTLES, HAMLETS, dist } from '../shared/map.ts';
import { Siege, TOWN } from '../shared/siege.ts';
import { Warlord } from '../shared/warlord.ts';
import { parse } from '../shared/validate.ts';
import type { Order, P, Side } from '../shared/types.ts';

const d=CFG.siege.diplomacy;
const run=(s:Siege,sec:number)=>{for(let i=0;i<sec*CFG.tick;i++)s.step();};
const demand={t:'propose',to:1,terms:{kind:'demand',hamlet:0}} as const;
const joint={t:'propose',to:1,terms:{kind:'joint',target:2}} as const;
const id=(s:Siege)=>s.view(1).offers![0].id;
const army=(s:Siege,side:Side,n:number,p:P=CASTLES[side])=>Array.from({length:n},(_,i)=>
  s.add(side,'knight',{x:p.x+(i%3)*1.5,z:p.z+Math.floor(i/3)*1.5}));
function siege(n=d.pressure as number) {
  const s=new Siege(5,['king'],['even','even','even'],[0,1,2],'crown');
  s.owners[0]=s.owners[1]=1;
  const us=army(s,0,n,HAMLETS[0]);
  return {s,us};
}
function pair() {
  const s=new Siege(7,['king'],['even','even','even','even'],[0,0,1,2]);
  for(const q of [0,1] as const) {army(s,q,14);s.add(q,'ram',CASTLES[q]);}
  return s;
}
test('demands require soldiers on the flag and nearby, a real opponent and a valid village',()=>{
  const {s}=siege(d.pressure-1);
  s.add(0,'ram',{x:HAMLETS[0].x+12,z:HAMLETS[0].z});s.order(0,demand);
  const u=s.add(0,'templar',CASTLES[0]);s.order(0,demand);
  assert.equal(s.view(1).offers!.length,0);
  Object.assign(u,{x:HAMLETS[0].x+4,z:HAMLETS[0].z});
  s.order(0,{...demand,to:2}); s.order(0,{...demand,terms:{kind:'demand',hamlet:99}});
  assert.equal(s.view(0).offers!.length,0);
  for(let i=0;i<50;i++)s.order(0,demand);
  assert.equal(s.view(1).offers!.length,1);
  assert.equal(s.view(0).proposalWait,d.cooldown);
  s.order(1,{t:'answer',id:id(s),yes:false});
  s.order(0,demand);assert.equal(s.view(1).offers!.length,0);
  run(s,CFG.captureTime+1);assert.equal(s.owners[0],0);
});
test('a siege pauses only its own flag and a refusal or a timeout resumes the previous progress',()=>{
  const {s}=siege();
  run(s,3); const k=s.captures[0]!.k;
  s.order(0,demand);
  run(s,d.answer-1);
  assert.equal(s.captures[0]?.k,k);
  assert.equal(s.captures[0]?.paused,true);
  const old=id(s);
  run(s,2);
  s.order(1,{t:'answer',id:old,yes:true,tribute:true});
  assert.equal(s.view(1).accords,undefined);
  assert.ok(s.captures[0]!.k>k);
  run(s,CFG.captureTime);assert.equal(s.owners[0],0);
});
test('tribute is atomic, cannot be replayed and protects flags even across a reload',()=>{
  const {s}=siege();
  s.order(0,demand);
  const reply={t:'answer',id:id(s),yes:true,tribute:true} as const;
  const before=s.stock[0].wood;
  s.stock[1].wood=d.tribute-1;
  s.order(2,reply);s.order(1,reply);
  assert.equal(s.stock[0].wood,before);
  s.stock[1].wood=d.tribute;
  for(let i=0;i<50;i++)s.order(1,reply);
  assert.equal(s.stock[0].wood,before+d.tribute);assert.equal(s.stock[1].wood,0);
  assert.deepEqual(s.view(1).accords![0].protected,[0,1]);
  const loaded=new Siege(5,['king'],['even','even','even'],[0,1,2],'crown');
  loaded.restore(structuredClone(s.checkpoint()));
  run(loaded,d.protection-1);
  assert.equal(loaded.owners[0],1);assert.ok(!loaded.friend(0,1));
  assert.equal(loaded.view(0).proposalWait,d.cooldown-d.protection+1);
  run(loaded,CFG.captureTime+2);assert.equal(loaded.owners[0],0);
});
test('giving up a village cannot settle twice and does not protect it from a third kingdom',()=>{
  const {s}=siege();s.order(0,demand);
  const reply={t:'answer',id:id(s),yes:true} as const;
  s.order(1,reply);s.order(1,reply);
  assert.deepEqual(s.owners.slice(0,2),[0,1]);assert.equal(s.log.captures.length,1);
  army(s,2,2,HAMLETS[1]);run(s,CFG.captureTime+1);
  assert.equal(s.owners[1],2);
  assert.deepEqual(s.view(1).accords![0].protected,[0]);
});
test('pulling back or losing a target cancels a stale offer even before the next tick',()=>{
  const {s,us}=siege();s.order(0,demand);
  const reply={t:'answer',id:id(s),yes:true} as const;
  us[0].x=CASTLES[0].x;s.order(1,reply);
  assert.equal(s.owners[0],1);assert.equal(s.view(1).offers!.length,0);
  const w=pair();w.order(0,joint);const old=id(w);
  w.defeat([2],'king');w.order(1,{...reply,id:old});
  assert.ok(!w.view(0).accords);
});
test('a joint march requires an ally and a live common enemy, and ends on betrayal',()=>{
  const s=pair();
  s.order(0,{...joint,to:2});s.order(0,{...joint,terms:{kind:'joint',target:0}});
  assert.equal(s.view(0).offers!.length,0);
  s.order(0,joint); const reply={t:'answer',id:id(s),yes:true} as const;
  s.order(1,{...reply,tribute:true});assert.equal(s.view(1).accords,undefined);
  s.order(1,reply);
  assert.equal(s.view(0).accords![0].marchIn,d.march);
  s.order(1,{t:'betray'});assert.equal(s.view(0).accords,undefined);
});
test('bot refuses a bluff, pays only out of surplus and will not fund repeated demands',()=>{
  for(const response of ['pay','reserve','relief','traitor'] as const) {
    const {s}=siege();s.order(0,demand);run(s,4);
    if(response==='relief')army(s,1,4,{x:HAMLETS[0].x+40,z:HAMLETS[0].z});
    const v=s.view(1);
    v.stock.wood=response==='reserve'?45:200;
    if(response==='traitor')v.traitors=[0];
    const b=new Warlord(1,'normal',()=>0.5,[0,1,2],'baron','crown');
    const answer=b.think(v).find(o=>o.t==='answer');
    assert.equal(answer?.yes,response==='pay',response);
    if (response==='pay') {
      assert.ok(answer?.tribute);
      v.time+=d.cooldown+1; v.offers![0].id++;
      v.events=[{e:'agreed',with:0,result:'tribute'}];
      assert.equal(b.think(v).find(o=>o.t==='answer')?.yes,false);
    }
  }
});
test('a bot facing two losses can cede one, and can send its own demand without moving off the flag',()=>{
  const {s}=siege(); run(s,1);
  const a=new Warlord(0,'normal',()=>0.5,[0,1,2],'baron','crown');
  const v=s.view(0);v.time=300;v.stock.wood=30;
  const proposal=a.think(v).find(o=>o.t==='propose');
  assert.deepEqual(proposal,demand);s.order(0,proposal!);
  run(s,4);
  const b=new Warlord(1,'normal',()=>0.5,[0,1,2],'baron','crown'), w=s.view(1);
  w.stock.wood=15; w.hamlets[1].flag={side:0,k:0.6,paused:false};
  const reply=b.think(w).find(o=>o.t==='answer');
  assert.ok(reply?.yes && !reply.tribute);
});
test('allied bots coordinate their march from their own snapshots and refuse while under attack',()=>{
  const s=pair(), minds=([0,1] as const).map(q=>new Warlord(q,'normal',()=>0.5,s.teams,'baron',s.map));
  const think=(q:0|1)=>{const v=s.view(q);v.time+=400;return minds[q].think(v);};
  const proposed=think(0).find(o=>o.t==='propose');
  assert.deepEqual(proposed,joint);s.order(0,proposed!);run(s,4);
  const reply=think(1).find(o=>o.t==='answer');assert.ok(reply?.yes);s.order(1,reply!);
  const isMarch=(o:Order)=>o.t==='move' && dist(o,CASTLES[2])<100;
  run(s,4);for(const q of [0,1] as const)assert.ok(!think(q).some(isMarch));
  run(s,d.march);
  for(const q of [0,1] as const)assert.ok(think(q).some(isMarch));
  const w=pair();w.order(0,joint);run(w,4);
  army(w,2,5,{x:CASTLES[1].x+15,z:CASTLES[1].z});run(w,0.5);
  const b=new Warlord(1,'normal',()=>0.5,w.teams);
  assert.equal(b.think(w.view(1)).find(o=>o.t==='answer')?.yes,false);
});
test('invalid answers and forged terms fail at the protocol boundary',()=>{
  const parseOrder=(o:unknown)=>parse(JSON.stringify({m:'order',o}));
  assert.ok(parseOrder(joint));assert.ok(parseOrder(demand));
  for (const terms of [{kind:'joint',target:1},{kind:'joint',target:8},{kind:'demand',hamlet:1.2},{kind:'demand',hamlet:-1},{kind:'gift'}])
    assert.equal(parseOrder({...demand,terms}),null);
  for(const yes of [1,'true',null])assert.equal(parseOrder({t:'answer',id:1,yes}),null);
  assert.equal(parseOrder({t:'answer',id:1,yes:false,tribute:true}),null);
});

test('a cession replaces the workforce once and the old owner cannot recapture immediately',()=>{
  const {s,us}=siege();run(s,1);
  const workers=()=>s.units.filter(u=>u.alive && u.folk>=0 && u.folk<TOWN);
  const old=workers().length;
  assert.ok(old>0);s.order(0,demand);
  s.order(1,{t:'answer',id:id(s),yes:true});
  for (const u of us) Object.assign(u,CASTLES[0]);
  army(s,1,2,HAMLETS[0]);run(s,CFG.captureTime+1);
  assert.equal(s.owners[0],0);
  assert.ok(workers().some(u=>u.side===0));
  assert.equal(workers().length,old);
  assert.equal(new Set(workers().map(u=>u.folk)).size,old);
});
test('a bot will not launch a ram with only archers, or coordinate two incompatible campaigns',()=>{
  const s=pair();
  for(const u of s.units)if(u.side===1 && u.role==='knight')u.role='archer';
  s.order(0,joint);run(s,4);
  const bot=new Warlord(1,'normal',()=>0.5,s.teams,'baron',s.map);
  assert.equal(bot.think(s.view(1)).find(o=>o.t==='answer')?.yes,false);
  const w=new Siege(11,['king'],['even','even','even','even'],[0,0,1,0]);
  army(w,0,10); army(w,1,10);
  w.order(0,joint);w.order(1,{...joint,to:3});
  const first=w.view(0).offers![0].id,second=w.view(3).offers![0].id;
  w.order(1,{t:'answer',id:first,yes:true});
  w.order(3,{t:'answer',id:second,yes:true});
  assert.equal(w.view(1).accords!.length,1);assert.equal(w.view(3).accords,undefined);
});

test('one defender holding the flag prevents a payout even if three knights are nearby',()=>{
  const {s}=siege();s.order(0,demand);run(s,4);
  s.add(1,'spear',HAMLETS[0]);s.stock[1].wood=400;
  const b=new Warlord(1,'normal',()=>0.5,s.teams,'baron',s.map);
  assert.equal(b.think(s.view(1)).find(o=>o.t==='answer')?.yes,false);
});

test('a blocked request does not keep an allied field army waiting or reveal private talks',()=>{
  const s=pair(), bot=new Warlord(0,'normal',()=>0.5,s.teams,'baron',s.map);
  bot.kin=s.sides.slice();
  const v=s.view(0);v.time=450;
  assert.ok(bot.think(v).some(o=>o.t==='propose'));
  for(let i=1;i<d.answer;i++) {
    v.time=450+i;
    assert.ok(!bot.think(v).some(o=>o.t==='propose'));
  }
});

test('room bots cannot form an extortion circle against one another',()=>{
  const {s}=siege();run(s,1);
  const a=new Warlord(0,'hard',()=>0.5,s.teams,'baron',s.map);a.kin=s.sides.slice();
  const v=s.view(0);v.time=300;v.stock.wood=30;
  assert.ok(!a.think(v).some(o=>o.t==='propose'));
});

test('two cooperating players cannot use a cession to collect a conquest wager',()=>{
  const {s}=siege();
  s.restore({...s.checkpoint(),wager:{sides:[0,1],held:[...s.owners]}});
  s.order(0,demand);s.order(1,{t:'answer',id:id(s),yes:true});
  run(s,2);
  assert.equal(s.owners[0],0);
  assert.ok(s.checkpoint().wager);
  assert.ok(!s.view(0).events.some(e=>e.e==='fate' && e.news==='betWon'));
  army(s,0,2,HAMLETS[2]);run(s,CFG.captureTime+2);
  assert.equal(s.owners[2],0);
  assert.equal(s.checkpoint().wager,null);
  assert.ok(s.view(0).events.some(e=>e.e==='fate' && e.news==='betWon'));
});

test('a concurrent trade cannot spend the same timber as a tribute',()=>{
  const {s}=siege();
  s.stock[2].arms=100;
  s.order(2,{t:'offer',to:1,give:{arms:100},want:{wood:80}});
  s.order(0,demand);run(s,4);
  const v=s.view(1);v.stock.wood=100;
  const answers=new Warlord(1,'normal',()=>0.5,s.teams,'baron',s.map).think(v).filter(o=>o.t==='answer');
  assert.equal(answers.length,2);
  assert.ok(answers.some(o=>o.tribute && o.yes));
  assert.ok(answers.some(o=>!o.tribute && !o.yes));
});
