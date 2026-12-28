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

const guards=(s:Siege,n:number,at={x:-60,z:-60})=>Array.from({length:n},(_,i)=>s.add(0,i%3===2?'archer':'knight',{x:at.x-10+i%6*2,z:at.z+6+Math.floor(i/6)*2}));

test('bodyguards stand still around a standing king, each in a place of his own, and keep walking while he walks',()=>{
  const s=new Siege(7,['king']), k=s.king(0); Object.assign(k,{x:-60,z:-60,path:[]});
  const us=guards(s,10), ids=us.map(u=>u.id);
  s.order(0,{t:'guard',ids}); run(s,8);
  const at=us.map(u=>({x:u.x,z:u.z})); run(s,4);
  us.forEach((u,i)=>{ assert.ok(dist(u,at[i])<0.5); for(const q of us) assert.ok(q===u || dist(q,u)>1); assert.ok(dist(u,k)<6.5); });
  s.order(0,{t:'move',ids:[k.id],x:40,z:-60});
  let stops=0; run(s,1); const was=us.map(u=>u.mode);
  for(let i=0;i<8*CFG.tick;i++) { s.step(); us.forEach((u,j)=>{ if(u.mode!==was[j]) { if(u.mode==='idle') stops++; was[j]=u.mode; } }); }
  assert.ok(k.path.length>0 && stops<=2, `${stops} stops`);
  assert.ok(us.every(u=>dist(u,k)<9));
});

test('the last order to guard, hold or defend counts, and a march with the king keeps his guards',()=>{
  const s=new Siege(7,['king']), k=s.king(0), [u]=guards(s,1), ids=[u.id];
  const state=()=>{ const q=s.view(0).units.find(v=>v.id===u.id)!; return [q.guard,q.stance,!!q.duty]; };
  s.order(0,{t:'stance',ids,stance:'hold'}); s.order(0,{t:'guard',ids}); assert.deepEqual(state(),[true,undefined,false]);
  s.order(0,{t:'stance',ids,stance:'hold'}); assert.deepEqual(state(),[false,'hold',false]);
  s.order(0,{t:'guard',ids}); s.order(0,{t:'defend',ids,x:-60,z:-60}); assert.deepEqual(state(),[false,undefined,true]);
  s.order(0,{t:'guard',ids}); s.order(0,{t:'move',ids:[k.id,u.id],x:-40,z:-60}); assert.deepEqual(state(),[true,undefined,false]); assert.ok(k.path.length);
  s.order(0,{t:'move',ids,x:-40,z:-60}); assert.deepEqual(state(),[false,undefined,false]);
});

test('whoever holds his position comes back exactly there after every rival',()=>{
  const s=new Siege(7,['king']), at={x:-60,z:-60}, u=s.add(0,'knight',at);
  s.order(0,{t:'stance',ids:[u.id],stance:'hold'});
  for(let i=0;i<4;i++) { const f=s.add(1,'peasant',{x:u.x+4,z:u.z+1}); f.hp=1; run(s,4); assert.ok(!f.alive && dist(u,at)<1, `${dist(u,at)}`); }
});

test('an area is defended beside a house without treading on the spot, and from a wall people come down for it',()=>{
  const s=new Siege(7,['king']), c={x:CASTLES[0].x+22,z:CASTLES[0].z+22}, b=s.add(0,'barracks',c); b.built=1;
  const us=guards(s,12,{x:c.x,z:c.z+12}); s.order(0,{t:'defend',ids:us.map(u=>u.id),x:c.x,z:c.z-5}); run(s,14);
  const at=us.map(u=>({x:u.x,z:u.z})); run(s,5); us.forEach((u,i)=>assert.ok(dist(u,at[i])<0.8,`${dist(u,at[i])}`));
  const wall=s.add(0,'wall',{x:-60,z:-60}); wall.built=1; const a=s.add(0,'archer',{x:-60,z:-57});
  s.order(0,{t:'man',ids:[a.id],id:wall.id}); run(s,6); assert.ok(s.view(0).units.find(q=>q.id===a.id)!.high);
  s.order(0,{t:'defend',ids:[a.id],x:-50,z:-50}); run(s,8);
  const q=s.view(0).units.find(v=>v.id===a.id)!; assert.ok(!q.high && q.duty && dist(a,{x:-50,z:-50})<3);
});

test('an order to man a wall only cancels the patrols of soldiers who get a place', () => {
  const s = new Siege(7, ['king']), point = {x:-60,z:-60};
  const wall = s.add(0, 'wall', point);
  const men = (['rider','archer','archer','knight'] as const).map((role,i) =>
    s.add(0,role,{x:-62+i*2,z:-54}));
  const ids = men.map(u=>u.id);
  const patrols = () => s.view(0).units.filter(u=>u.patrol).map(u=>u.id);
  s.order(0,{t:'patrol',ids,x:-60,z:-30});
  s.order(0,{t:'man',ids,id:wall.id+100});
  assert.deepEqual(patrols(),ids);
  s.order(0,{t:'man',ids,id:wall.id});
  run(s,5);
  assert.deepEqual(patrols(),[ids[0],ids[3]]);
  assert.deepEqual(s.view(0).units.filter(u=>u.high).map(u=>u.id),ids.slice(1,3));
});

test('a stale escort or an invalid post cannot pull an archer off a wall', () => {
  const s = new Siege(7, ['king']), wall = s.add(0,'wall',{x:-60,z:-60});
  const u = s.add(0,'archer',{x:-60,z:-57}), ids = [u.id];
  const high = () => s.view(0).units.find(q=>q.id===u.id)?.high;
  s.order(0,{t:'man',ids,id:wall.id});
  run(s,5);
  assert.ok(high());
  s.order(0,{t:'escort',id:s.king(1).id,ids});
  run(s,3);
  assert.ok(high());
  s.order(0,{t:'defend',ids,x:480,z:480});
  run(s,3);
  assert.ok(high());
  s.order(0,{t:'escort',id:u.id,ids});
  run(s,3);
  assert.ok(high());
});

test('a new escort follows at once even if pursuit was waiting for a path', () => {
  const s = new Siege(7, ['king']), u = s.add(0,'spear',{x:-60,z:-60});
  const gun = s.add(0,'catapult',{x:-80,z:-60});
  u.repath = 1.5;
  s.order(0,{t:'escort',id:gun.id,ids:[u.id]});
  s.step();
  assert.ok(u.x < -60);
});

test('a valid escort can leave the wall and follow a moving leader', () => {
  const s = new Siege(7, ['king']), wall = s.add(0,'wall',{x:-60,z:-60});
  const u = s.add(0,'archer',{x:-60,z:-57}), ids = [u.id];
  const gun = s.add(0,'catapult',{x:-72,z:-54});
  const shown = () => s.view(0).units.find(q=>q.id===u.id)!;
  s.order(0,{t:'man',ids,id:wall.id});
  run(s,5);
  assert.ok(shown().high);
  s.order(0,{t:'escort',id:gun.id,ids});
  s.order(0,{t:'move',ids:[gun.id],x:-94,z:-54});
  run(s,12);
  assert.equal(shown().duty?.escort,gun.id);
  assert.ok(!shown().high && dist(u,gun)<5);
});
