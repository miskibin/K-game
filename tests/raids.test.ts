import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../shared/config.ts';
import { Siege } from '../shared/siege.ts';
import { maxHp, type Unit, type Hit } from '../shared/sim.ts';
import { Warlord } from '../shared/warlord.ts';
import { CASTLES } from '../shared/map.ts';
import type { Build, Side } from '../shared/types.ts';

class Town extends Siege {
  site(kind:Build,x:number,z=-60,side:Side=1){
    const t=this.add(side,kind,{x,z});
    t.built=1; t.hp=maxHp(t);
    return t;
  }
  hit(by:Unit,to:Unit,kind:Hit['kind']='arrow',dmg=1){
    this.hits.push({by,to,kind,dmg,from:by});
    this.resolve();
  }
  ticks(n:number){for(let i=0;i<n;i++)this.step()}
}

test('cargo stays on the ground until a unit reaches it, once, including after reload',()=>{
  const s=new Town(7,['king','peasant']);
  const bow=s.add(0,'archer',{x:-38,z:-60});
  const porter=s.units.find(q=>q.role==='peasant' && q.side===1)!;
  Object.assign(porter,{x:-24,z:-60,load:'iron',amount:7});
  assert.ok(s.view(1).folk.some(f=>f.id===porter.id && f.wagon));
  const before=s.stock[0].iron??0;
  s.hit(bow,porter,'arrow',100);
  assert.equal(s.stock[0].iron??0,before);
  assert.equal(s.view(0).spoils?.[0].left,10);
  s.ticks(30);
  const loaded=new Town(9,['king']); loaded.restore(structuredClone(s.checkpoint()));
  for (const q of [s,loaded]){
    assert.equal(q.view(0).spoils?.[0].left,7);
    q.order(0,{t:'move',ids:[bow.id],x:-24,z:-60});
    q.ticks(50);
    assert.equal(q.view(0).spoils,undefined);
    assert.equal(q.stock[0].iron,before+7);
  }
});

test('a nearby idle soldier leaves a load alone until ordered to walk over it',()=>{
  const s=new Town(7,['king']);
  const soldier=s.add(0,'knight',{x:-25,z:-60}), porter=s.add(1,'peasant',{x:-24,z:-60});
  porter.load='iron'; porter.amount=4;
  const before=s.stock[0].iron??0;
  s.hit(soldier,porter,'blade',100);
  s.ticks(10);
  assert.equal(s.view(0).spoils?.length,1);
  s.order(0,{t:'move',ids:[soldier.id],x:-24,z:-60});
  s.step();
  assert.equal(s.stock[0].iron,before+4);
});

test('unclaimed cargo expires at ten seconds',()=>{
  const s=new Town(5,['king']);
  const bow=s.add(0,'archer',{x:-38,z:-60}), porter=s.add(1,'peasant',{x:-24,z:-60});
  porter.load='stone'; porter.amount=5;
  s.hit(bow,porter,'arrow',100);
  s.ticks(99);
  assert.equal(s.view(0).spoils?.length,1);
  s.step();
  assert.equal(s.view(0).spoils,undefined);
});

test('upgraded archers can ignite a roof, one neighbour catches, never a third',()=>{
  const s=new Town(7,['king']);
  const bow=s.add(0,'archer',{x:-38,z:-60}), shop=s.site('bowyer',-60,-60,0);
  const a=s.site('cottage',-24), b=s.site('hut',-16), c=s.site('bakery',-8);
  s.hit(bow,a);
  assert.ok(!s.view(1).towers.some(t=>t.burning));
  s.forts[0]=1; Object.assign(s.stock[0],{wood:150,stone:40});
  s.order(0,{t:'upgrade',id:shop.id});
  s.ticks(CFG.tower.upgradeTime*CFG.tick+1);
  assert.equal(shop.level,1);
  s.order(0,{t:'attack',ids:[bow.id],target:s.view(0).towers.find(t=>t.x===a.x)!.key});
  s.ticks(13);
  s.order(0,{t:'stop',ids:[bow.id]});
  assert.ok(s.view(1).towers.some(t=>t.burning));
  s.ticks(110);
  assert.equal(b.hp,maxHp(b)-CFG.siege.fire.damage*CFG.siege.fire.seconds);
  assert.equal(c.hp,maxHp(c));
  assert.ok(!s.view(1).towers.some(t=>t.burning));
});

test('a running bucket extinguishes on arrival, protects the roof, and returns',()=>{
  const s=new Town(7,['king']);
  const bow=s.add(0,'archer',{x:-38,z:-60}), shop=s.site('bowyer',-60,-60,0);
  shop.level=1;
  const a=s.site('cottage',-24);
  s.site('well',4);
  s.hit(bow,a);
  s.ticks(7);
  assert.ok(s.view(1).buckets?.[0].full);
  s.ticks(25);
  assert.ok(!s.view(1).towers.some(t=>t.burning));
  assert.equal(s.view(1).buckets?.[0].full,false);
  s.hit(bow,a);
  assert.ok(!s.view(1).towers.some(t=>t.burning));
  s.ticks(205);
  assert.equal(s.view(1).buckets,undefined);
  s.hit(bow,a);
  assert.ok(s.view(1).towers.some(t=>t.burning));
});

test('a fed bot builds a working well and buys fire arrows after the castle upgrade',()=>{
  const s=new Town(7,['king','peasant','peasant','peasant']);
  const bot=new Warlord(0,'normal',()=>.5,[0,1],'gromislaw',s.map,7);
  const {x,z}=CASTLES[0];
  for(const [i,k] of (['bakery','mill','orchard','hopyard','brewery','inn','barracks','smithy','bowyer'] as const).entries()){
    const b=s.site(k,x-24+i%5*12,z+(i<5?-25:25),0);
    if(k==='barracks'||k==='mill'||k==='smithy'||k==='bakery') b.level=1;
  }
  s.add(0,'archer',{x:x+12,z:z+10});
  s.forts[0]=1;
  Object.assign(s.stock[0],{wood:300,food:300,bread:100,stone:100});
  for(let i=0;i<6;i++){
    const v=s.view(0);v.time=CFG.siege.investment.first+1+i*40;
    for(const o of bot.think(v)) if(o.t==='upgrade'||o.t==='build') s.order(0,o);
    s.ticks(200);
    if(s.works(0).some(t=>t.role==='well' && t.built===1) && s.works(0).some(t=>t.role==='bowyer' && t.level))break;
  }
  const well=s.works(0).find(t=>t.role==='well' && t.built===1);
  assert.ok(well);
  assert.ok(s.works(0).some(t=>t.role==='bowyer' && t.level));
  const target=s.site('hut',well.x+20,well.z,0);
  target.hp=maxHp(target)*.5;
  const enemy=s.add(1,'catapult',{x:well.x+38,z:well.z});
  s.hit(enemy,target,'stone');
  s.ticks(6);
  assert.ok(s.view(0).buckets?.length);
  s.ticks(30);
  assert.ok(!s.view(0).towers.some(t=>t.burning));
});
