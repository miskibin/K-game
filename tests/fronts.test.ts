import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../shared/config.ts';
import { CASTLES, HAMLETS, dist } from '../shared/map.ts';
import { Siege } from '../shared/siege.ts';
import { Warlord } from '../shared/warlord.ts';
import type { TowerView } from '../shared/types.ts';

test('a cheap ladder cannot claim or indefinitely contest a village, even in a mixed group',()=>{
  const s=new Siege(8,['king']);
  for (const role of ['ram','ladder','catapult'] as const) s.add(0,role,HAMLETS[0]);
  const wait=()=>{ for(let i=0;i<CFG.tick*(CFG.captureTime+1);i++) s.step(); };
  wait(); assert.equal(s.owners[0],null);
  s.add(1,'spear',HAMLETS[0]); wait();
  assert.equal(s.owners[0],1);
});

test('the public leader attracts the next expedition but a lone new flag does not turn a march around',()=>{
  const teams=[0,1,2,3], s=new Siege(17,undefined,['even','even','even','even'],teams);
  const bot=new Warlord(0,'normal',()=>0.5,teams);
  const v=s.view(0);
  v.hamlets.forEach((h,i)=>h.owner=i<6?2:1);
  bot.think(v);assert.equal(bot.checkpoint().foe,2);
  v.hamlets.forEach(h=>h.owner=1);
  v.time+=5;bot.think(v);assert.equal(bot.checkpoint().foe,2);
  v.time+=CFG.bots.fronts.review;bot.think(v);assert.equal(bot.checkpoint().foe,1);
  v.teams=[0,0,2,3];v.time+=5;bot.think(v);assert.notEqual(bot.checkpoint().foe,1);
});

test('rams pick a weakened gate while artillery silences the tower and spears screen it from cavalry',()=>{
  const s=new Siege(17,['king']), bot=new Warlord(0,'normal',()=>0.5);
  const keep=CASTLES[1], at=(d:number)=>({x:keep.x-d,z:keep.z});
  const gun=s.add(0,'catapult',at(63)), ram=s.add(0,'ram',at(45));
  const escorts=Array.from({length:2},()=>s.add(0,'spear',at(62)).id);
  for(let i=0;i<14;i++) s.add(0,'knight',at(53));
  const v=s.view(0);v.time=1000;
  const fort=(kind:TowerView['kind'],d:number,hp=1):TowerView=>({...at(d),kind,key:kind,id:null,level:0,up:null,side:1,rot:0,built:1,hp});
  v.towers=[fort('gate',27,0.2),fort('wall',33),fort('tower',22),fort('hut',40),fort('trap',37)];
  v.foes=[{...at(60),id:'charge',side:1,role:'rider',masked:false,mode:'walk',hp:1,load:null}];
  bot.restore({...bot.checkpoint(),foe:1,war:{since:940,on:970,walls:2,force:16}});
  const orders=bot.think(v).filter(o=>o.t==='attack');
  const target=(id:number)=>orders.find(o=>o.ids.includes(id))?.target;
  assert.equal(target(ram.id),'gate');
  assert.equal(target(gun.id),'tower');
  for(const id of escorts) assert.equal(target(id),'charge');
  const assault=orders.find(o=>o.target==='charge')!;
  assert.equal(assault.ids.length,CFG.bots.siegePlan.escort);
  assert.ok(dist(at(22),at(63))<=CFG.reach.catapult);
});

test('tower spam counts scaffolds and the four kingdoms have independent limits',()=>{
  const s=new Siege(18,undefined,['even','even','even','even'],[0,1,2,3],'crown');
  const yard=CASTLES[0];
  s.stock[0].wood=5000;
  for(let i=0;i<CFG.siege.max.tower;i++) s.add(0,'tower',{x:yard.x+6*i,z:yard.z}).built=0;
  for(let i=0;i<32;i++) s.order(0,{t:'build',ids:[],what:'tower',x:yard.x+15,z:yard.z+25});
  assert.equal(s.stock[0].wood,5000);
  assert.equal(s.works(0).filter(t=>t.role==='tower').length,CFG.siege.max.tower);
  assert.ok(s.view(0).events.some(e=>e.e==='denied' && e.why==='many'));
  assert.ok(!s.view(1).events.some(e=>e.e==='denied'));
});

test('visible economic targets outrank an expendable hut and no order can name a hidden bakery',()=>{
  const s=new Siege(9,['king']), keep=CASTLES[1];
  const gun=s.add(0,'catapult',{x:keep.x-57,z:keep.z});
  for(let i=0;i<12;i++) s.add(0,'knight',{x:keep.x-50,z:keep.z});
  const v=s.view(0);v.time=910;
  const target=(kind:TowerView['kind'],d:number):TowerView=>({x:gun.x+d,z:gun.z,kind,key:kind,id:null,level:0,up:null,side:1,rot:0,built:1,hp:1});
  const attack=(towers:TowerView[])=>{
    const bot=new Warlord(0,'normal',()=>0.5);
    bot.restore({...bot.checkpoint(),foe:1,war:{since:900,on:905,walls:0,force:12}});
    return bot.think({...v,towers}).filter(o=>o.t==='attack').find(o=>o.ids.includes(gun.id))?.target;
  };
  assert.equal(attack([target('hut',19),target('bakery',40)]),'bakery');
  assert.equal(attack([target('hut',19)]),'hut');
  assert.equal(attack([]),undefined);
});

test('seat zero has no incumbent bonus before the first choice of enemy',()=>{
  const teams=[0,1,2,3], s=new Siege(1,undefined,['even','even','even','even'],teams);
  // From the north east the south east is eight metres closer than the north west.
  const bot=new Warlord(1,'normal',()=>0.5,teams);
  bot.think(s.view(1));
  assert.equal(bot.checkpoint().foe,2);
});

test('all four plans rotate across seats, stay distinct and survive a reload',()=>{
  const teams=[0,1,2,3], seats=[0,1,2,3] as const;
  const plans=seats.map(seed=>seats.map(q=>{
    const bot=new Warlord(q,'normal',()=>0.5,teams,'baron','crown',seed);
    const saved=structuredClone(bot.checkpoint());
    const loaded=new Warlord(q,'normal',()=>0.5,teams);
    loaded.restore(saved);
    assert.deepEqual(loaded.checkpoint().plan,saved.plan);
    return JSON.stringify(saved.plan);
  }));
  for (const q of seats) {
    assert.equal(new Set(plans[q]).size,4);
    assert.equal(new Set(plans.map(row=>row[q])).size,4);
  }
});

test('a bot switches recruitment to spears when it actually sees a cavalry rush',()=>{
  const s=new Siege(1,['king']);
  s.add(0,'barracks',CASTLES[0]).built=1;
  const v=s.view(0);
  v.free=1; v.stock={food:100,wood:150,bread:60,arms:5};
  const buy=()=>new Warlord(0,'normal',()=>0.5).think(v).find(o=>o.t==='buy')?.role;
  assert.equal(buy(),'knight');
  v.foes=Array.from({length:6},(_,i)=>({...CASTLES[0],x:CASTLES[0].x+55,id:String(i),side:1,role:'rider',masked:false,mode:'walk',hp:1,load:null}));
  assert.equal(buy(),'spear');
});

test('control of the valley buys a firing window, not an endless wait or a blind shot',()=>{
  const s=new Siege(28,['king']), keep=CASTLES[1];
  const at=(d:number)=>({x:keep.x-d,z:keep.z});
  const gun=s.add(0,'catapult',at(66)), ram=s.add(0,'ram',at(63));
  for(let i=0;i<16;i++)s.add(0,'knight',at(65));
  const v=s.view(0);
  const target=(kind:TowerView['kind']):TowerView=>({...at(33),kind,key:kind,id:null,level:0,up:null,side:1,rot:0,built:1,hp:1});
  v.towers=[target('gate'),target('tower')];
  const orders=(elapsed:number)=>{
    const bot=new Warlord(0,'normal',()=>0.5);
    bot.restore({...bot.checkpoint(),foe:1,war:{since:940,on:970,walls:1,force:16}});
    return bot.think({...v,time:970+elapsed}).filter(o=>o.t==='attack');
  };
  assert.ok(orders(2).some(o=>o.ids.includes(ram.id)));
  for(const h of v.hamlets) h.owner=0;
  const opening=orders(2);
  assert.ok(opening.some(o=>o.ids.includes(gun.id) && o.target==='tower'));
  assert.ok(!opening.some(o=>o.ids.includes(ram.id)));
  assert.ok(orders(CFG.bots.siegePlan.barrage).some(o=>o.ids.includes(ram.id)));
  v.towers=[];
  assert.ok(!orders(2).some(o=>o.ids.includes(gun.id)));
});

test('Crown only delays the rush for artillery after two setbacks with just one rival left',()=>{
  const teams=[0,1,2,3],s=new Siege(7,['king'],['even','even','even','even'],teams);
  const at=(d:number)=>({x:CASTLES[1].x-d,z:CASTLES[1].z});
  const ram=s.add(0,'ram',at(64)),gun=s.add(0,'catapult',at(66));
  for(let i=0;i<16;i++)s.add(0,'knight',at(65));
  const v=s.view(0);v.time=1000;
  v.towers=[{...at(32),kind:'gate',key:'gate',id:null,level:0,up:null,side:1,rot:0,built:1,hp:1}];
  const attacks=(failed:number,left:number,elapsed=5)=>{
    const bot=new Warlord(0,'normal',()=>0.5,teams);
    bot.restore({...bot.checkpoint(),failed,foe:1,war:{since:900,on:v.time-elapsed,walls:1,force:16}});
    return bot.think({...v,out:teams.map(q=>q>=left)}).flatMap(o=>o.t==='attack'?o.ids:[]);
  };
  assert.ok(attacks(1,2).includes(ram.id));
  assert.ok(attacks(2,3).includes(ram.id));
  assert.ok(!attacks(2,2).includes(ram.id));
  assert.ok(attacks(2,2).includes(gun.id));
  assert.ok(attacks(2,2,CFG.bots.siegePlan.barrage).includes(ram.id));
});

test('two countesses whose armies passed each other can still breach the opposing gate',()=>{
  const teams=[0,1,2,3],s=new Siege(4503,['king'],['even','even','even','even'],teams);
  for (const [q,rival] of [[0,3],[3,0]] as const) {
    const sign=q===0?1:-1, home=CASTLES[q], keep=CASTLES[rival];
    const front=(d:number)=>({x:keep.x,z:keep.z-sign*d});
    const ram=s.add(q,'ram',front(60)), guard=s.add(q,'spear',{x:home.x+sign*25,z:home.z});
    for(let i=0;i<18;i++)s.add(q,'knight',front(57));
    const v=s.view(q);v.time=720;
    v.towers=[{...front(32),kind:'gate',side:rival,id:null,key:'gate',level:0,built:1,rot:0,up:null,hp:1}];
    const orders=(d:number)=>{
      const bot=new Warlord(q,'normal',()=>0.5,teams,'hrabina');
      bot.restore({...bot.checkpoint(),foe:rival,war:{since:601,on:650,walls:1,force:18}});
      v.foes=Array.from({length:8},(_,i)=>({x:home.x+i,z:home.z+sign*d,side:rival,id:String(i),role:'knight',mode:'walk',masked:false,load:null}));
      return bot.think(v);
    };
    const crossed=orders(55);
    assert.ok(crossed.some(o=>o.t==='attack' && o.target==='gate' && o.ids.includes(ram.id)));
    assert.ok(crossed.some(o=>o.t==='move' && o.ids.includes(guard.id) && dist(o,home)<30));
    const close=orders(20);
    assert.ok(close.some(o=>o.t==='attack' && o.ids.includes(guard.id) && o.target==='0'));
  }
});
