import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../shared/config.ts';
import { Sim, maxHp } from '../shared/sim.ts';
import { Siege } from '../shared/siege.ts';
import { parse } from '../shared/validate.ts';

function run(s: Siege, ticks: number) { for (let i=0;i<ticks;i++) s.step(); }
function range(distance=20, kind: 'farm'|'wall'|'gate' = 'farm', teams=[0,1]) {
  const s = new Siege(17,['king'],teams.map(()=>'even'),teams);
  const x = -24, z = -60;
  const gun = s.add(0,'catapult',{x:x-distance,z});
  const t = s.add(1,kind,{x,z}); t.built=1; t.hp=maxHp(t); t.hurt=s.time;
  run(s,4);
  const key=s.view(0).towers.find(v=>v.side===1)!.key;
  const fire = () => s.order(0,{ t:'attack',ids:[gun.id],target:key });
  return {s,t,gun,fire};
}

test('buying checks the queue and live cap atomically, charges stone, and is forbidden among hoods', () => {
  const s=new Siege(5,['king','peasant','peasant','peasant']);
  s.order(0,{t:'build',ids:[],what:'barracks',x:-122,z:-80});
  const site=s.works(0)[0];
  for (let i=0; i<30*CFG.tick && site.built<1; i++) s.step();
  assert.equal(site.built,1);
  s.forts[0]=2;
  const buy=()=>s.order(0,{t:'buy',role:'catapult'});
  s.stock[0].wood=300; s.stock[0].stone=0;
  buy(); assert.equal(s.queue[0].length,0); assert.equal(s.stock[0].wood,300);
  s.stock[0].stone=150;buy();buy();buy();
  assert.equal(s.queue[0].length,2);assert.equal(s.stock[0].stone,150-2*CFG.siege.hire.catapult.stone!);assert.equal(s.stock[0].wood,130);
  run(s,120); buy();assert.equal(s.queue[0].length,0);
  assert.equal(s.view(0).units.filter(u=>u.role==='catapult').length,2);
  assert.ok(parse(JSON.stringify({m:'order',o:{t:'buy',role:'catapult'}})));
  const h=new Sim(5);h.stock[0].wood=500;h.order(0,{t:'buy',role:'catapult'});assert.equal(h.queue[0].length,0);
});

test('one shot has travel time, cannot be sped up by spam and cannot hurt troops or ignite masonry', () => {
  const {s,t,gun,fire}=range(20,'wall'), start=t.hp;
  fire(); run(s,12);assert.equal(t.hp,start);
  for (let i=0;i<34;i++) {fire();s.step();}
  assert.equal(t.hp,start-CFG.dmg.catapult);
  assert.ok(!s.view(0).towers[0].burning);
  const soldier=s.add(1,'knight',{x:gun.x+20,z:gun.z});run(s,5);
  const target=s.view(0).foes.find(f=>f.role==='knight')!;
  s.order(0,{t:'stop',ids:[gun.id]}); s.order(0,{t:'attack',ids:[gun.id],target:target.id});
  run(s,30);assert.equal(soldier.hp,maxHp(soldier));assert.equal(gun.target,null);
});

test('no point-blank fire, no shot after stop, no hit across a new alliance', () => {
  const near=range(8);near.fire();run(near.s,35);assert.equal(near.t.hp,maxHp(near.t));
  const stop=range();stop.fire();run(stop.s,8);stop.s.order(0,{t:'stop',ids:[stop.gun.id]});run(stop.s,20);
  assert.equal(stop.t.hp,maxHp(stop.t));
  const {s,t,fire}=range(20,'farm',[0,1,2]);fire();run(s,8);
  s.order(0,{t:'pact',to:1});s.order(1,{t:'answer',id:s.view(1).offers![0].id,yes:true});
  run(s,25);assert.equal(t.hp,maxHp(t));
});

test('fire is finite, uses normal destruction and survives a save without restarting', () => {
  const {s,t,gun,fire}=range();t.hp=150;fire();run(s,20);s.order(0,{t:'stop',ids:[gun.id]});
  assert.equal(t.hp,64); assert.equal(s.view(1).towers[0].burning,true);
  run(s,21);const loaded=new Siege(17,['king']);loaded.restore(structuredClone(s.checkpoint()));
  for (const w of [loaded,s]) {
    run(w,60);assert.equal(w.units.find(q=>q.id===t.id)!.hp,40);
    assert.ok(!w.view(1).towers[0].burning);
  }
  const dead=range();dead.t.hp=94;dead.fire();run(dead.s,45);assert.equal(dead.t.alive,false);
  assert.equal(dead.s.view(1).events.filter(e=>e.e==='slain' && e.role==='farm').length,1);
});

test('rain or peace extinguishes a fire before its next tick', () => {
  for (const rain of [true,false]) {
    const {s,t,gun,fire}=range(20,'farm',[0,1,2]);t.hp=150;fire();run(s,21);
    s.order(0,{t:'stop',ids:[gun.id]});assert.ok(s.view(1).towers[0].burning);
    if(rain) s.weather='rain';
    else {s.order(0,{t:'pact',to:1});s.order(1,{t:'answer',id:s.view(1).offers![0].id,yes:true});}
    run(s,32);assert.equal(t.hp,64);assert.ok(!s.view(1).towers[0].burning);
  }
});

test('a destroyed target is never replaced by a new building at the same spot during flight', () => {
  const {s,t,fire}=range();fire();run(s,8);
  s.order(1,{t:'raze',id:t.id});
  const next=s.add(1,'farm',t);next.built=1;next.hp=maxHp(next);
  run(s,35);assert.equal(next.hp,maxHp(next));assert.ok(!s.view(1).towers[0].burning);
});

test('a single bomb can start a fire, repeated damage never creates parallel fires', () => {
  const s = new Siege(5,['king']);
  const t=s.add(1,'farm',{x:-24,z:-60});t.hp=140;t.built=1;t.hurt=0;
  const ids = [-1,1].map(d=>s.add(0,'bomber',{x:t.x-7,z:t.z+d*2}).id);
  run(s,3);s.order(0,{t:'attack',ids,target:s.view(0).towers[0].key});
  run(s,12);s.order(0,{t:'stop',ids});assert.ok(s.view(0).towers[0].burning);
  const hp=t.hp;run(s,70);
  assert.equal(hp-t.hp,CFG.siege.fire.damage*CFG.siege.fire.seconds);
});

test('a survey stake is hidden until construction starts, then stone hits the fragile scaffold', () => {
  const {s,t,gun}=range(20,'wall');
  t.built=0;run(s,6);
  assert.ok(!s.view(0).towers.some(v=>v.side===1));
  t.built=0.4;t.hp=CFG.dmg.catapult+1;
  run(s,6);
  const target=s.view(0).towers.find(v=>v.side===1)!;
  s.order(0,{t:'attack',ids:[gun.id],target:target.key});
  run(s,24);assert.equal(t.alive,false);
});

test('a catapult goes on to the next building in reach by itself, towers first, and rests when there is none', () => {
  const {s,t,gun,fire}=range(20,'wall'), put=(kind:'farm'|'tower',x:number,z:number)=>{const b=s.add(1,kind,{x:gun.x+x,z:gun.z+z});b.built=1;b.hp=1;return b;};
  const farm=put('farm',16,14), tower=put('tower',14,-14), far=put('farm',44,0), at={x:gun.x,z:gun.z};
  t.hp=1; fire(); run(s,45); assert.equal(t.alive,false); assert.equal(gun.target,tower);
  run(s,45); assert.equal(tower.alive,false); assert.equal(gun.target,farm);
  run(s,60); assert.equal(farm.alive,false); assert.equal(gun.target,null); assert.ok(far.alive); assert.ok(Math.hypot(gun.x-at.x,gun.z-at.z)<0.5);
});

test('a catapult never outranges a tower of the third level or higher', () => {
  const s=new Siege(3,['king']), tower=s.add(1,'tower',{x:0,z:0}), bulk=(s as unknown as {bulk(t:unknown):number}).bulk(tower);
  for(const level of [2,3]) assert.ok(CFG.reach.catapult+bulk<=CFG.siege.towerReach[level]); assert.ok(CFG.reach.catapult+bulk>CFG.siege.towerReach[1]);
});

test('a tower of the stronghold shoots farther than a tower of the hoods, and as far as it says', () => {
  for(const level of [0,1,2,3]) {
    const reach=CFG.siege.towerReach[level], hurt=(at:number) => {
      const s=new Siege(3,['king']), t=s.add(1,'tower',{x:0,z:0}), foe=s.add(0,'spear',{x:at,z:0}); t.level=level; t.built=1; foe.built=1; foe.mode='idle';
      const hp=foe.hp; for(let i=0;i<CFG.tick*4;i++) { foe.x=at; foe.z=0; foe.path=[]; s.step(); } return foe.hp<hp||!foe.alive;
    };
    assert.ok(reach>CFG.tower.range[level]); assert.ok(hurt(reach-0.5),`level ${level}`); assert.ok(!hurt(reach+0.5),`level ${level}`);
  }
});
