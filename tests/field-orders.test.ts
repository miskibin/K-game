import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../shared/config.ts';
import { CASTLES, dist } from '../shared/map.ts';
import { ranks } from '../shared/march.ts';
import { Siege } from '../shared/siege.ts';
import { Warlord } from '../shared/warlord.ts';
import { parse } from '../shared/validate.ts';

function run(s:Siege, seconds:number) {
  for (let i=0;i<CFG.tick*seconds;i++) s.step();
}

test('the middle rank protects the medic, with spears ahead and archers behind',()=>{
  const units = (['archer','spear','medic','spear','archer','spear','archer','knight','knight'] as const)
    .map((role,id)=>({role,id,x:id,z:0}));
  const q = ranks(units,0,3);
  assert.deepEqual(q[2],[0,0]);
  assert.ok(q[1][0]>0 && q[0][0]<0);
});

test('area defence intercepts an intruder, returns to its post and releases on stop',()=>{
  const s=new Siege(7,['king']), center={x:-60,z:-60};
  const u=s.add(0,'knight',{x:-80,z:-60}), ids=[u.id];
  s.order(0,{t:'defend',ids,...center});
  run(s,6);
  assert.ok(dist(u,center)<3);
  s.order(0,{t:'attack',ids,target:'stale'});
  s.order(0,{t:'patrol',ids,...center});
  assert.ok(s.view(0).units.find(q=>q.id===u.id)?.duty);
  const foe=s.add(1,'spear',{x:-50,z:-60});
  foe.hp=1;
  s.order(1,{t:'stance',ids:[foe.id],stance:'hold'});
  run(s,2);
  assert.ok(u.target===foe || !foe.alive);
  run(s,8);
  assert.ok(!foe.alive && dist(u,center)<3);
  s.order(0,{t:'stop',ids});
  assert.equal(s.view(0).units.find(q=>q.id===u.id)?.duty,undefined);
});

test('moving escort follows its own machine, rejects foreign leaders and obeys manual movement',()=>{
  const s=new Siege(7,['king']), p={x:-80,z:-60};
  const gun=s.add(0,'catapult',p), u=s.add(0,'spear',{x:-84,z:-60}), ids=[u.id];
  const wire=(o:object)=>parse(JSON.stringify({m:'order',o}));
  assert.ok(wire({t:'escort',id:gun.id,ids}));
  assert.equal(wire({t:'escort',id:-1,ids}),null);
  assert.equal(wire({t:'defend',x:2000,z:0,ids}),null);
  s.order(0,{t:'escort',id:s.units.find(q=>q.side===1)!.id,ids});
  const duty=()=>s.view(0).units.find(q=>q.id===u.id)?.duty;
  assert.equal(duty(),undefined);
  s.order(0,{t:'escort',id:gun.id,ids});
  s.order(0,{t:'move',ids:[gun.id],x:-50,z:-60});
  run(s,12);
  assert.ok(dist(gun,p)>15 && dist(u,gun)<5);
  assert.equal(duty()?.escort,gun.id);
  s.order(0,{t:'move',ids,...p});
  assert.equal(duty(),undefined);
});

test('a Warlord sends an escort and its catapult actually strikes the fortification',()=>{
  const s=new Siege(17,['king']), bot=new Warlord(0,'normal',()=>0.5);
  const at=(d:number)=>({x:CASTLES[1].x-d,z:CASTLES[1].z});
  const gun=s.add(0,'catapult',at(41));
  s.add(0,'ram',at(45));
  s.add(0,'spear',at(40));
  for(let i=0;i<14;i++) s.add(0,'knight',at(53));
  const wall=s.add(1,'tower',at(22));
  wall.built=1;
  run(s,0.5);
  bot.restore({...bot.checkpoint(),foe:1,war:{since:940,on:970,walls:2,force:15}});
  const orders=bot.think({...s.view(0),time:1000});
  assert.ok(orders.some(o=>o.t==='escort' && o.id===gun.id));
  for (const o of orders) s.order(0,o);
  assert.ok(s.view(0).units.some(u=>u.duty?.escort===gun.id));
  run(s,5);
  assert.ok(s.view(1).events.some(e=>e.e==='hit' && e.kind==='stone'));
});

test('a breach draws idle reserves without recalling the soldiers ordered to hold',()=>{
  const s=new Siege(17,['king'],['even','even','even'],[0,1,2],'crown');
  const gun=s.add(0,'catapult',{x:-44,z:-60}), wall=s.add(1,'wall',{x:-24,z:-60});
  const idle=s.add(1,'knight',{x:-6,z:-60}), fixed=s.add(1,'spear',{x:-6,z:-64});
  s.order(1,{t:'stance',ids:[fixed.id],stance:'hold'});
  wall.built=1; wall.hp=50; wall.hurt=0;
  run(s,0.5);
  const target=s.view(0).towers.find(t=>t.side===1)!.key;
  s.order(0,{t:'attack',ids:[gun.id],target});
  run(s,4);
  assert.ok(!wall.alive);
  assert.ok(dist(idle,wall)<16);
  assert.equal(fixed.mode,'idle');
});
