import { works } from './houses.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CFG } from '../shared/config.ts';
import { CASTLES, HAMLETS, dist, onBridge, type MapId } from '../shared/map.ts';
import { blocked } from '../shared/path.ts';
import { Siege } from '../shared/siege.ts';
import { approach, bottleneck, crossing, observe, route } from '../shared/strategy.ts';
import type { Foe, Lord, P, TowerView } from '../shared/types.ts';
import { Warlord } from '../shared/warlord.ts';

const c=CFG.bots.strategy;
function setup(lord:Lord, map:MapId='realm', size=9) {
  const teams=map==='mire'?[0,1,2]:[0,1];
  const s=new Siege(1,['king'],teams.map(()=>'even'),teams,map);
  for(let i=0;i<size;i++) s.add(0,'knight',CASTLES[0]);
  const bot=new Warlord(0,'normal',()=>0.5,teams,lord,map);
  const v=s.view(0);
  v.time=200;
  return {s,v,bot};
}
const at=(p:P,d:number)=>({x:p.x+d,z:p.z});
const shop=(p:P,kind:TowerView['kind']='bakery'):TowerView=>({...p,kind,key:kind,id:null,level:0,up:null,side:1,rot:0,built:1,hp:1});
const rider=(p:P,id='rider'):Foe=>({...p,id,side:1,role:'rider',masked:false,mode:'walk',hp:1,load:null});

test('one casualty cannot redirect a column, repeated losses change the flank and later expire',()=>{
  const {v,bot}=setup('hrabina','pass');
  const next=()=>approach(0,1,0,observe([],v,[1]),v.time,'hrabina');
  const direct=next();
  const casualty={...direct,e:'slain',role:'spear',mine:true,side:0} as const;
  v.events=[casualty];
  assert.deepEqual(next(),direct);
  v.events=Array(c.losses).fill(casualty);
  bot.think(v);
  const loaded=new Warlord(0,'normal',()=>0.5);
  loaded.restore(structuredClone(bot.checkpoint()));
  const notes=observe([],v,[1]);
  assert.deepEqual(loaded.checkpoint().reports,notes);
  assert.ok(dist(next(),direct)>c.radius);
  assert.ok(route(CASTLES[0],CASTLES[1],notes,v.time,direct).danger>0);
  v.events=[]; v.time+=c.memory;
  loaded.think(v);
  assert.deepEqual(loaded.checkpoint().reports,[]);
});

test('reports forget patrols, discard allied assets and bound the history without retaining enemy keys',()=>{
  const {v}=setup('baron');
  v.foes=Array.from({length:c.guard},(_,i)=>rider(at(CASTLES[1],i),String(i)));
  v.towers=[shop(CASTLES[1])];
  const notes=observe([],v,[1]);
  assert.equal(notes.length,2);
  assert.ok(notes.every(r=>!('key' in r) && !('id' in r)));
  v.foes=[];v.towers=[];v.time+=c.patrolMemory;
  assert.deepEqual(observe(notes,v,[1]).map(r=>r.kind),['supply']);
  assert.deepEqual(observe(notes,v,[]),[]);
  v.towers=Array.from({length:c.reports*2},(_,i)=>shop({x:i*2,z:5}));
  assert.equal(observe(notes,v,[1]).length,c.reports);
});

test('island routes account for detours and defenders wait on the bank, off the bridge',()=>{
  const {v,bot}=setup('hrabina','mire');
  const [a,b]=CASTLES;
  assert.ok(route(a,b,[],0).distance>dist(a,b)+5);
  const orders=bot.think(v);
  const point=crossing(a,CASTLES[Number(bot.checkpoint().foe)],c.style.hrabina.blockade)!;
  assert.ok(point && !blocked(point) && !onBridge(point));
  assert.ok(orders.some(o=>o.t==='move' && dist(o,point)<1 && o.ids.length===c.guard));
});

test('a countess intercepts on her bank and refuses to chase the same horse across the bridge',()=>{
  const {v,bot}=setup('hrabina');
  const p=crossing(CASTLES[0],CASTLES[1],c.style.hrabina.blockade)!;
  v.foes=[rider(at(p,-4))];
  const group=bot.think(v).find(o=>o.t==='attack');
  assert.equal(group?.ids.length,c.guard);
  v.time+=c.hold+1;
  v.foes=[rider(at(p,12))];
  assert.ok(!bot.think(v).some(o=>o.t==='attack'));
});

test('a mounted scout gets one order, withdraws wounded and cannot be sent back immediately',()=>{
  const {v,s,bot}=setup('gromislaw');
  const id=s.add(0,'rider',CASTLES[0]).id;
  v.units=s.view(0).units;
  const march=()=>bot.think(v).filter(o=>o.t==='move').filter(o=>o.ids.includes(id));
  const first=march();
  assert.equal(first.length,1);
  assert.equal(first[0].ids.length,1);
  assert.ok(dist(first[0],CASTLES[1])<c.scoutRange+c.margin);
  v.time+=2;
  v.units.find(u=>u.id===id)!.hp=0.4;
  const back=march();
  assert.equal(back.length,1);
  assert.ok(dist(back[0],CASTLES[0])<c.radius);
  assert.equal(bot.checkpoint().scout,null);
  v.time+=10;
  v.units.find(u=>u.id===id)!.hp=1;
  march();
  assert.equal(bot.checkpoint().scout,null);
});

test('Gromislaw raids an exposed bakery early, not a decoy, worksite, tower or guarded bait',()=>{
  const raid=(lord:Lord,cover:string)=>{
    const {v,bot}=setup(lord);
    const p=at(CASTLES[1],-72);
    v.towers=[shop(p,cover==='decoy'?'wall':'bakery')];
    if(cover==='worksite') v.towers[0].built=0.2;
    if(cover==='tower') v.towers.push(shop(at(p,10),'tower'));
    if(cover==='patrol') v.foes=Array.from({length:c.guard},(_,i)=>rider(at(p,i),String(i)));
    return bot.think(v).find(o=>o.t==='attack');
  };
  const attack=raid('gromislaw','');
  assert.equal(attack?.target,'bakery');
  assert.equal(attack?.ids.length,c.detachment);
  for(const kind of ['tower','worksite','patrol','decoy']) assert.equal(raid('gromislaw',kind),undefined);
  assert.equal(raid('baron',''),undefined);
  assert.equal(raid('hrabina',''),undefined);
});

test('a raid follows a position through fog and only attacks a fresh visible target',()=>{
  const {v,bot}=setup('gromislaw');
  const p=at(CASTLES[1],-72);
  v.towers=[shop(p)];
  assert.ok(bot.think(v).some(o=>o.t==='attack'));
  v.time+=10;v.towers=[];
  const orders=bot.think(v);
  assert.ok(orders.some(o=>o.t==='move' && dist(o,p)<1));
  assert.ok(!orders.some(o=>o.t==='attack'));
  v.time+=10;v.towers=[{...shop(p),key:'fresh'}];
  assert.equal(bot.think(v).find(o=>o.t==='attack')?.target,'fresh');
  v.time+=10;v.towers=[shop(p,'gate')];
  v.units.filter(u=>u.role==='knight').forEach(u=>Object.assign(u,p));
  assert.ok(!bot.think(v).some(o=>o.t==='attack'));
  assert.equal(bot.checkpoint().raid,null);
});

test('the Baron builds for the missing link and keeps a builder at the population cap',()=>{
  const {v,bot}=setup('baron');
  const own=[{...shop(at(CASTLES[0],15),'barracks'),side:0 as const}];
  v.towers=own;v.stock.wood=c.reserve;v.stock.bread=0;v.stock.flour=16;v.stock.food=100;
  v.free=3;v.people=12;v.limit=24;
  assert.equal(bottleneck(v,own,'baron'),'bakery');
  assert.equal(bottleneck(v,own,'gromislaw'),undefined);
  assert.equal(bot.think(v).find(works)?.what,'bakery');
  v.stock.flour=0;
  assert.equal(bottleneck(v,own,'baron'),'mill');
  v.stock.food=0;
  assert.equal(bottleneck(v,own,'baron'),'farm');
  v.free=0;
  assert.equal(bottleneck(v,own,'baron'),undefined);
  v.people=v.limit;
  assert.equal(bottleneck(v,own,'baron'),'cottage');
});

test('a first battery needs evidence of fortification and an escort',()=>{
  const hire=(lord:Lord,wall:boolean,escort:boolean)=>{
    const {s,bot}=setup(lord);
    if(escort) s.add(0,'ram',CASTLES[0]);
    s.add(0,'barracks',CASTLES[0]).built=1;
    const v=s.view(0);
    v.castle=2;v.time=280;v.free=3;v.limit=45;v.stock.wood=140;v.stock.stone=CFG.siege.hire.catapult.stone!;
    if(wall) v.towers.push(shop(at(CASTLES[1],-30),'tower'));
    return bot.think(v).find(o=>o.t==='buy')?.role;
  };
  assert.equal(hire('baron',true,true),'catapult');
  assert.notEqual(hire('baron',false,true),'catapult');
  assert.notEqual(hire('baron',true,false),'catapult');
  assert.notEqual(hire('gromislaw',true,true),'catapult');
});

test('a column engages in reach and a distant decoy cannot divert it',()=>{
  for(const d of [2,20]){
    const {v,bot}=setup('baron');
    const p=at(HAMLETS[0],40);
    p.z+=85;
    for(const u of v.units) if(u.role==='knight') Object.assign(u,p);
    v.foes=[rider(at(p,d))];
    const orders=bot.think(v);
    assert.equal(orders.some(o=>o.t==='attack'),d===2);
    const ids=orders.flatMap(o=>o.t==='move'||o.t==='attack'?o.ids:[]);
    assert.equal(new Set(ids).size,ids.length);
  }
});

test('a change of allegiance cancels the raid and forgets the target even after loading',()=>{
  const {v,bot}=setup('gromislaw','mire');
  v.towers=[shop(at(CASTLES[1],-72))];
  v.teams=[0,1,0];
  assert.ok(bot.think(v).some(o=>o.t==='attack'));
  const restored=new Warlord(0,'normal',()=>0.5);
  restored.restore(structuredClone(bot.checkpoint()));
  v.teams=[0,0,2];
  v.time+=10;
  assert.ok(!restored.think(v).some(o=>o.t==='attack' && o.target==='bakery'));
  assert.equal(restored.checkpoint().raid,null);
  assert.deepEqual(restored.checkpoint().reports,[]);
});

test('the royal escort stays out of wall and field orders and really shields the king',()=>{
  for(const lord of ['baron','hrabina','gromislaw'] as const) {
    const {s,bot}=setup(lord,'realm',0);
    s.add(0,'gate',at(CASTLES[0],26)).built=1;
    for(let i=0;i<4;i++) s.add(0,'archer',at(CASTLES[0],15));
    const v=s.view(0);
    const orders=bot.think(v);
    const guard=orders.find(o=>o.t==='guard');
    assert.equal(guard?.ids.length,c.style[lord].bodyguards);
    assert.ok(!orders.some(o=>(o.t==='man'||o.t==='move'||o.t==='attack') && o.ids.some(id=>guard!.ids.includes(id))));
    s.order(0,guard!);
    for(let i=0;i<CFG.tick*12;i++) s.step();
    assert.ok(s.shielded(s.king(0)));
  }
});

test('only Gromislaw commits a nearby raiding group to an exposed king before a siege',()=>{
  for(const lord of ['baron','hrabina','gromislaw'] as const) {
    const {v,bot}=setup(lord);
    const knights=v.units.filter(u=>u.role==='knight').slice(0,c.guard);
    knights.forEach(u=>Object.assign(u,at(CASTLES[1],-12)));
    v.foes=[{...rider(CASTLES[1],'ruler'),role:'king'}];
    const orders=bot.think(v);
    const strike=orders.find(o=>o.t==='attack');
    if(lord==='gromislaw') {
      assert.equal(strike?.target,'ruler');
      assert.deepEqual(strike?.ids,knights.map(u=>u.id));
    } else assert.equal(strike,undefined);
  }
});

test('in a simultaneous assault the distant column pushes on while the reserve protects the keep',()=>{
  const {s,bot}=setup('hrabina','pass',0);
  const post=at(CASTLES[1],-90);
  const column=Array.from({length:12},()=>s.add(0,'knight',post).id);
  const reserve=s.add(0,'spear',at(CASTLES[0],14));
  s.add(0,'ram',post);
  const v=s.view(0);
  v.time=907;
  v.foes=Array.from({length:8},(_,i)=>rider(at(CASTLES[0],20+i),String(i)));
  bot.restore({...bot.checkpoint(),foe:1,war:{since:842,on:900,force:13,walls:0}});
  const orders=bot.think(v);
  assert.ok(orders.some(o=>o.t==='attack' && o.ids.includes(reserve.id) && o.target==='0'));
  assert.ok(orders.some(o=>o.t==='move' && dist(o,CASTLES[1])<10 && column.every(id=>o.ids.includes(id))));
  assert.ok(!orders.some(o=>o.t==='attack' && o.ids.some(id=>column.includes(id))));
});

test('a truce with the last rival also closes all pending operations',()=>{
  const {v,bot}=setup('gromislaw');
  v.towers=[shop(at(CASTLES[1],-72))];
  bot.think(v);
  assert.ok(bot.checkpoint().raid);
  v.teams=[0,0];v.time+=2;
  assert.ok(!bot.think(v).some(o=>o.t==='attack'));
  assert.equal(bot.checkpoint().raid,null);
  assert.deepEqual(bot.checkpoint().reports,[]);
});

test('a small raid cannot force the siege column to abandon its rams',()=>{
  const {s,bot}=setup('hrabina','pass',0);
  const post=at(CASTLES[1],-90);
  const column=Array.from({length:12},()=>s.add(0,'knight',post).id);
  s.add(0,'ram',post);
  const v=s.view(0);
  v.time=907;
  v.foes=Array.from({length:c.invasion-1},(_,i)=>rider(at(CASTLES[0],20+i),String(i)));
  bot.restore({...bot.checkpoint(),foe:1,war:{since:842,on:900,force:13,walls:0}});
  const orders=bot.think(v);
  assert.ok(!orders.some(o=>o.t==='move' && dist(o,CASTLES[1])<10 && o.ids.some(id=>column.includes(id))));
});

test('blades around a rival king first take those who shield him, and never all queue for him',()=>{
  const {s,bot}=setup('baron','realm',0);
  const spot=at(CASTLES[1],6), t=CFG.bots.storm;
  const men=Array.from({length:18},(_,i)=>s.add(0,'knight',{x:spot.x+8+i%6,z:spot.z+Math.floor(i/6)*2}).id);
  s.add(0,'ram',at(CASTLES[1],50));
  const v=s.view(0);
  v.time=907;
  const king:Foe={...rider(spot,'king'),role:'king'};
  const shield:Foe={...rider({x:spot.x+2,z:spot.z},'shield'),role:'archer'};
  const guard:Foe={...rider({x:spot.x+CFG.shieldRadius+6,z:spot.z},'guard'),role:'spear'};
  const sent=(foes:Foe[])=>{
    const brain=new Warlord(0,'normal',()=>0.5,[0,1],'baron','realm');
    brain.restore({...bot.checkpoint(),foe:1,war:{since:842,on:900,force:18,walls:0}});
    v.foes=foes;
    const orders=brain.think(v);
    return (id:string)=>new Set(orders.flatMap(o=>o.t==='attack' && o.target===id ? o.ids : []).filter(id=>men.includes(id))).size;
  };
  const busy=sent([king,shield,guard]);
  assert.equal(busy('king'),t.most);
  assert.ok(busy('shield')>=t.unguard);
  assert.ok(busy('guard')>0);
  assert.equal(busy('shield')+busy('guard'),men.length-t.most);
  assert.equal(sent([king])('king'),men.length);
});

test('recruits do not run one by one after a storm already under way',()=>{
  const near=HAMLETS.map((h,i)=>({i,d:dist(h,CASTLES[0])})).sort((a,b)=>a.d-b.d)[0].i;
  const march=(on:number,robbed=false)=>{
    const {s,bot}=setup('baron','realm',0);
    const post=at(CASTLES[1],-90);
    const column=Array.from({length:12},()=>s.add(0,'knight',post).id);
    // The usual reserve stays anyway, so there are more recruits than that.
    const recruits=Array.from({length:10},(_,i)=>s.add(0,'spear',at(CASTLES[0],12+i)).id);
    s.add(0,'ram',post);
    const v=s.view(0);
    v.time=1300;v.foes=[];
    bot.restore({...bot.checkpoint(),foe:1,war:{since:1200,on,force:13,walls:99},
      ...(robbed?{grudges:new Map([[near,{times:1,seen:2,at:1250}]])}:{})});
    if(robbed) {
      v.hamlets=v.hamlets.map((h,i)=>i===near?{...h,owner:1 as const}:h);
      const party=bot.think(v).flatMap(o=>o.t==='move' && dist(o,HAMLETS[near])<1 ? o.ids : []);
      return [column,recruits].map(ids=>ids.filter(id=>party.includes(id)).length);
    }
    const gone=new Set(bot.think(v).flatMap(o=>o.t==='move' && dist(o,CASTLES[1])<100 ? o.ids : []));
    return [column,recruits].map(ids=>ids.filter(id=>gone.has(id)).length);
  };
  const [early,helped]=march(1300-CFG.bots.campaign.recruits+5);
  const [late,alone]=march(1300-CFG.bots.campaign.recruits-5);
  assert.ok(helped>0);
  assert.equal(alone,0);
  assert.equal(early,12);
  assert.equal(late,12);
  // A village lost behind the army is their job.
  const [army,home]=march(1200,true);
  assert.equal(army,0);
  assert.ok(home>2);
});

test('gold buys what the recruits lack, with a market or without',()=>{
  const plan=CFG.siege.civic.bot;
  const court=(level:'easy'|'normal')=>{
    const {s}=setup('baron','realm',9), bot=new Warlord(0,level,()=>0.5,[0,1],'baron','realm');
    for(const [kind,d] of [['barracks',14],['bakery',22]] as ['barracks',number][]) s.add(0,kind,at(CASTLES[0],d)).built=1;
    const v=s.view(0);
    v.time=900;v.castle=1;v.free=6;v.people=30;v.limit=45;v.foes=[];
    Object.assign(v.stock,{food:150,wood:20,stone:150,bread:60,gold:400,arms:0,iron:20});
    return {v,bot};
  };
  const lots=(level:'easy'|'normal',stock:object)=>{
    const {v,bot}=court(level); Object.assign(v.stock,stock);
    return bot.think(v).filter(o=>o.t==='trade').map(o=>(o.buy?'+':'-')+o.good);
  };
  assert.deepEqual(lots('normal',{}),['+wood']);
  assert.deepEqual(lots('normal',{bread:0}),['+bread']);
  assert.deepEqual(lots('normal',{gold:0,stone:plan.rubble+1,wood:plan.timber}),['-stone']);
  // The easy one does not know that.
  assert.deepEqual(lots('easy',{}),[]);
});

test('flour that nobody bakes asks for another bakery before anything else',()=>{
  const {v}=setup('baron');
  const own=(['barracks','mill','bakery','farm'] as const).map((k,i)=>({...shop(at(CASTLES[0],14+i*8),k),side:0 as const}));
  Object.assign(v.stock,{food:200,bread:0,wood:20,flour:200});
  v.free=3;v.people=20;v.limit=40;
  assert.equal(bottleneck(v,own,'baron'),'bakery');
  v.stock.flour=0;
  assert.equal(bottleneck(v,own,'baron'),undefined);
});

test('a village taken again and again brings a bigger party back sooner, and it stays to watch',()=>{
  const {s,bot}=setup('baron','realm',24), i=HAMLETS.map((h,i)=>({i,d:dist(h,CASTLES[0])})).sort((a,b)=>a.d-b.d)[0].i, flag=HAMLETS[i];
  const v=s.view(0);
  const own=(side:0|1|null)=>{v.hamlets=v.hamlets.map((h,k)=>k===i?{...h,owner:side}:h);};
  const party=(foes=0)=>{
    v.foes=Array.from({length:foes},(_,k)=>rider({x:flag.x+k,z:flag.z},String(k)));
    // Everybody is free again: only the size of the answer counts here.
    bot.restore({...bot.checkpoint(),next:0,busy:new Map(),scoutAt:1e9,raidAt:1e9,scout:null,raid:null,war:null,rest:0,failed:0});
    return new Set(bot.think(v).flatMap(o=>o.t==='move' && dist(o,flag)<1 ? o.ids : [])).size;
  };
  const lose=(foes:number)=>{
    v.events=[];own(0);v.time+=1;party();
    v.events=[{e:'captured',hamlet:i,side:1}];own(1);v.time+=1;party(foes);v.events=[];
  };
  const back=()=>{ // seconds until somebody is sent
    for(let t=0;t<200;t+=5){v.time+=5;const n=party();if(n)return {after:t+5,n};}
    return {after:Infinity,n:0};
  };
  v.time=300;
  lose(0); const first=back();
  lose(0); const second=back();
  lose(10); const third=back();
  assert.ok(first.n>=CFG.bots.strategy.guard);
  assert.ok(second.n>first.n && second.after<first.after,JSON.stringify([first,second]));
  assert.ok(third.n>second.n && third.after<=second.after,JSON.stringify([second,third]));
  v.events=[{e:'captured',hamlet:i,side:0}];own(0);v.time+=1;party();v.events=[];v.time+=5;
  assert.equal(party(),third.n);
  v.time+=CFG.bots.grudge.stay;
  assert.equal(party(),0);
  // Against a crowd he cannot beat, he gathers instead of feeding it.
  lose(20);v.time+=100;
  assert.equal(party(20),0);
});

test('all lords recognize a scouted curtain and count the guns in training',()=>{
  for (const lord of ['baron','hrabina','gromislaw'] as const) {
    const hire=(pieces:number, training=0, home=false, food=200, age=0)=>{
      const {s,bot}=setup(lord);
      s.add(0,'barracks',CASTLES[0]).built=1;
      const v=s.view(0);
      v.castle=2; v.free=3; v.limit=45; v.time=540;
      v.stock={food,wood:150,stone:90,bread:70};
      for(let i=0;i<pieces;i++) v.towers.push({...shop(at(CASTLES[1],-20-i*4),'wall'),key:'w'+i});
      if (age) { bot.think(v); v.towers=v.towers.filter(t=>t.side===0); v.time+=age; }
      if (home) v.foes=[rider(CASTLES[0])];
      if (training) v.queue=[{role:'catapult',left:2}];
      return bot.think(v).some(o=>o.t==='buy' && o.role==='catapult');
    };
    assert.ok(hire(8),lord);
    assert.ok(hire(8,0,false,200,30));
    assert.ok(!hire(8,0,false,200,CFG.bots.artillery.memory+1));
    assert.ok(!hire(7));
    assert.ok(!hire(8,1));
    assert.ok(!hire(8,0,true));
    assert.ok(!hire(8,0,false,20));
  }
});
