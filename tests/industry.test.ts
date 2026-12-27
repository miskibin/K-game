import { stores } from './houses.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../shared/config.ts';
import { CASTLES, GRANARIES } from '../shared/map.ts';
import { Siege, enlist } from '../shared/siege.ts';
import { maxHp, type Hit } from '../shared/sim.ts';
import { ARSENAL, type Build, type Equipment, type Lord } from '../shared/types.ts';
import { Warlord } from '../shared/warlord.ts';

const S=CFG.siege, A=S.arsenal;
class Realm extends Siege {
  damage(h:Hit){return this.scale(h)}
  pass(seconds:number){for(let i=0;i<seconds*CFG.tick;i++)this.step()}
  site(role:Build,x:number,z:number){
    const t=this.add(0,role,{x,z});
    t.built=1;t.hp=maxHp(t);
    return t;
  }
}

for(const kind of ARSENAL) test(kind+' delivers real loads and releases the worker while full',()=>{
  const s=new Realm(7), g=GRANARIES[0];stores(s);
  const shop=s.site(kind,g.x,g.z-12), kit=S.jobs[kind].makes as Equipment;
  Object.assign(s.stock[0],{food:300,wood:300,iron:80});
  let carried=false;
  for(let i=0;i<160;i++){
    s.pass(1);
    const v=s.view(0);
    if(v.folk.some(f=>f.load===kit))carried=true;
    if(v.towers.find(t=>t.id===shop.id)?.full)break;
  }
  assert.ok(carried);
  const v=s.view(0), t=v.towers.find(t=>t.id===shop.id)!;
  assert.equal(v.stock[kit],A.storage[kit]);
  assert.ok(t.full);
  assert.deepEqual(t.crew,[0,1]);
  s.stock[0][kit]!-=S.jobs[kind].load;
  s.pass(2);
  assert.equal(s.view(0).towers.find(t=>t.id===shop.id)?.crew?.[0],1);
});

test('missing iron does not tie up a worker and pausing preserves an already paid batch',()=>{
  const s=new Realm(7), g=GRANARIES[0], st=s.stock[0];stores(s);
  const shop=s.site('armorer',g.x,g.z-12);
  st.iron=0;
  s.pass(3);
  const t=s.view(0).towers.find(t=>t.id===shop.id)!;
  assert.equal(t.lack,'iron');
  assert.equal(t.crew?.[0],0);
  st.iron=S.jobs.armorer.take;
  for(let i=0;i<30 && st.iron;i++)s.pass(1);
  assert.equal(st.iron,0);
  s.order(0,{t:'production',id:shop.id,paused:true,all:false});
  s.pass(45);
  assert.equal(st.armor,1);
  assert.equal(s.view(0).towers.find(t=>t.id===shop.id)?.crew?.[0],0);
});

test('only successful orders reserve kits and the second lane can finish first',()=>{
  const s=new Realm(7), st=s.stock[0], c=CASTLES[0];
  s.site('barracks',c.x+15,c.z).level=1;
  Object.assign(st,{bows:1,bread:0,wood:30});
  s.order(0,{t:'buy',role:'archer'});
  assert.equal(st.bows,1);
  assert.equal(s.queue[0].length,0);
  st.bread=50;
  s.order(0,{t:'buy',role:'spear'});
  const wood=st.wood;
  s.order(0,{t:'buy',role:'archer'});
  assert.equal(st.wood,wood);
  assert.equal(st.bows,0);
  assert.equal(s.queue[0][1].left,CFG.spawnTime*A.training);
  s.order(0,{t:'buy',role:'archer'});
  assert.equal(st.wood,wood-S.hire.archer.wood!);
  s.pass(CFG.spawnTime*A.training*S.slow);
  assert.ok(s.view(0).units.some(u=>u.role==='archer' && u.kit==='bows'));
  assert.deepEqual(s.queue[0].map(q=>q.role),['spear','archer']);
  assert.equal(s.queue[0][1].left,CFG.spawnTime);
  assert.equal(s.queue[0][1].kit,undefined);
});

test('gear savings, missile protection, plate and siege damage only apply to their own targets',()=>{
  const s=new Realm(7), c=CASTLES[0];
  const bow=s.add(0,'archer',c), target=s.add(1,'spear',c), ram=s.add(0,'ram',c);
  const shot:Hit={to:target,by:bow,from:bow,kind:'arrow',dmg:10};
  const base=s.damage(shot);
  bow.kit='bows';target.kit='shields';
  assert.ok(Math.abs(s.damage(shot)-base*A.arrow*A.block)<1e-8);
  const hit:Hit={...shot,kind:'blade'};
  const melee=s.damage(hit);
  delete target.kit;
  assert.equal(s.damage(hit),melee);
  target.kit='armor';
  assert.ok(Math.abs(s.damage(hit)-melee*A.protection)<1e-8);
  const gate=s.site('gate',c.x+15,c.z);
  const siege:Hit={...hit,by:ram,from:ram,to:gate};
  const normal=s.damage(siege), vsMan=s.damage({...siege,to:target});
  ram.kit='gears';
  assert.equal(s.damage(siege),normal*A.siege);
  assert.equal(s.damage({...siege,to:target}),vsMan);
  for(const role of ['ram','catapult'] as const){
    const order=enlist(role,{...s.stock[0],gears:1});
    assert.equal(order.cost.wood,S.hire[role].wood!-A.partsSaving);
    assert.equal(order.cost.gears,1);
  }
});

test('lords specialise after feeding the settlement and respect the keep requirement',()=>{
  const s=new Realm(7),c=CASTLES[0];
  for(const [i,k] of (['hut','bakery','barracks','orchard','smithy'] as const).entries())s.site(k,c.x+20,c.z-24+i*12);
  const choice=(lord:Lord,castle:number,time:number)=>{
    const v=s.view(0);
    v.castle=castle;v.time=time;
    Object.assign(v.stock,{food:110,wood:82,iron:12,arms:3,bread:25,gold:0});
    const bot=new Warlord(0,'normal',()=>.5,[0,1],lord,s.map,7);
    return bot.think(v).find(o=>o.t==='build')?.what;
  };
  assert.equal(choice('baron',0,230),'bowyer');
  assert.equal(choice('gromislaw',0,440),'shieldmaker');
  assert.equal(choice('baron',1,230),'armorer');
  assert.equal(choice('gromislaw',1,440),'engineer');
});

test('a lord can recruit without timber and does not spend the last bow twice',()=>{
  const s=new Realm(7),c=CASTLES[0];
  s.site('barracks',c.x+18,c.z).level=1;
  Object.assign(s.stock[0],{food:100,bread:100,wood:0,bows:1});
  const bot=new Warlord(0,'normal',()=>.5,[0,1],'baron',s.map,7);
  const orders=bot.think(s.view(0)).filter(o=>o.t==='buy');
  assert.deepEqual(orders,[{t:'buy',role:'archer'}]);
  s.order(0,orders[0]);
  assert.equal(s.queue[0][0].kit,'bows');
  assert.equal(s.stock[0].bows,0);
});

test('one smith can fill an empty armor rack ahead of surplus production but food comes first',()=>{
  for(const hungry of [false,true]){
    const s=new Realm(7,['king','peasant']),g=GRANARIES[0];
    Object.assign(s.stock[0],{food:hungry?1:300,bread:100,wood:300,iron:40});
    s.site('farm',g.x-12,g.z);
    const smith=s.site('armorer',g.x,g.z-12);
    s.pass(1);
    const t=s.view(0).towers.find(t=>t.id===smith.id)!;
    assert.equal(t.crew?.[0],hungry?0:1);
  }
});
