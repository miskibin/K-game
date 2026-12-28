import { stores } from './houses.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../shared/config.ts';
import { CASTLES, HAMLETS, HOUSE_OF, GRANARIES, dist } from '../shared/map.ts';
import { Siege } from '../shared/siege.ts';
import { maxHp, type Unit, type Hit } from '../shared/sim.ts';
import type { Build, Lord, VillageWork } from '../shared/types.ts';
import { parse } from '../shared/validate.ts';
import { Warlord } from '../shared/warlord.ts';

const S=CFG.siege, V=S.village;
class Realm extends Siege {
  unload(u:Unit){this.deliver(u)}
  pace(u:Unit){u.path=[{x:u.x+2,z:u.z}];return this.walk(u,.25)}
  damage(h:Hit){return this.scale(h)}
  pass(seconds:number){for(let i=0;i<seconds*CFG.tick;i++)this.step()}
  site(role:Build,x:number,z=0){
    const t=this.add(0,role,{x:CASTLES[0].x+x,z:CASTLES[0].z+z});
    t.built=1;t.hp=maxHp(t);
    return t;
  }
}
function village() {
  const s=new Realm(7);
  Object.assign(s.stock[0],{wood:1000,stone:300,gold:200});
  s.owners[0]=0;
  s.pass(1);
  return s;
}

test('village orders are validated, paid once, limited to two distinct sites and private',()=>{
  const read=(hamlet:unknown,work:unknown)=>parse(JSON.stringify({m:'order',o:{t:'develop',hamlet,work}}));
  assert.ok(read(0,'watch'));
  for(const x of [-1,.3,null,'1'])assert.equal(read(x,'watch'),null);
  for(const x of ['__proto__','tower',{},null])assert.equal(read(0,x),null);
  const s=village(),order={t:'develop',work:'granary',hamlet:0} as const;
  const before={...s.stock[1]};
  s.order(1,order);
  assert.deepEqual(s.stock[1],before);
  s.order(0,order);
  s.order(0,{...order,work:'watch'});
  assert.equal(s.view(0).hamlets[0].works?.length,1);
  assert.equal(s.view(1).hamlets[0].works,undefined);
  s.pass(V.seconds*S.slow+1);
  s.order(0,order);
  s.order(0,{...order,work:'sawmill'});
  s.pass(V.seconds*S.slow+1);
  const wood=s.stock[0].wood;
  s.order(0,{...order,work:'post'});
  assert.equal(s.stock[0].wood,wood);
  assert.deepEqual(s.view(0).hamlets[0].works?.map(w=>w.kind),['granary','sawmill']);
  const g=GRANARIES[0],u=s.add(0,'peasant',{x:g.x+14,z:g.z+5});stores(s);
  u.folk=HOUSE_OF.indexOf(0);u.load='wood';u.amount=5;
  const food=s.stock[0].food;
  s.unload(u);s.unload(u);
  assert.equal(s.stock[0].wood,wood+5+V.timber);
  assert.equal(s.stock[0].food,food+V.grain);
});

test('a siege suspends construction and transfers both finished and unfinished works',()=>{
  const s=village();
  s.order(0,{t:'develop',hamlet:0,work:'post'});
  s.pass(V.seconds*S.slow+1);
  s.order(0,{t:'develop',hamlet:0,work:'fair'});
  const soldier=s.add(1,'knight',HAMLETS[0]);
  const hit:Hit={to:soldier,from:HAMLETS[0],by:null,kind:'arrow',dmg:10};
  const exposed=s.damage(hit);
  s.pass(1);
  assert.ok(s.captures[0]);
  const left=s.view(0).hamlets[0].works![1].left;
  s.pass(2);
  assert.equal(s.view(0).hamlets[0].works![1].left,left);
  s.pass(CFG.captureTime);
  assert.equal(s.owners[0],1);
  assert.equal(s.damage(hit),exposed*V.shelter);
  s.pass(V.seconds*S.slow+1);
  assert.deepEqual(s.view(1).hamlets[0].works,[{kind:'post',left:0},{kind:'fair',left:0}]);
});

test('extensions require a stronghold, finish once and support two simultaneous recruits',()=>{
  const s=village(),bakery=s.site('bakery',-21),house=s.site('cottage',22),yard=s.site('barracks',-23,20),forge=s.site('smithy',20,18);
  const old=s.limit(0),wood=s.stock[0].wood;
  s.order(0,{t:'upgrade',id:yard.id});
  assert.equal(s.stock[0].wood,wood);
  s.order(0,{t:'fort'});
  for(const t of [bakery,house,yard,forge]){
    s.order(0,{t:'upgrade',id:t.id});
    const paid=s.stock[0].wood;
    s.order(0,{t:'upgrade',id:t.id});
    assert.equal(s.stock[0].wood,paid);
    assert.ok(t.up>0);
  }
  s.pass(CFG.tower.upgradeTime+1);
  assert.equal(s.limit(0),old+S.extraBeds);
  assert.equal(s.view(0).towers.find(t=>t.id===bakery.id)?.crew?.[1],S.jobs.bakery.crew+S.extraBakers);
  s.order(0,{t:'upgrade',id:yard.id});
  assert.equal(yard.up,0);
  s.queue[0].push({role:'knight',left:.05},{role:'knight',left:.05},{role:'archer',left:1});
  s.step();
  assert.equal(s.queue[0].length,1);
  assert.equal(s.queue[0][0].left,1);
  const trained=s.units.filter(u=>u.tempered);
  assert.equal(trained.length,2);
  assert.ok(dist(trained[0],trained[1])>1);
});

test('lords choose village projects by shortages, their position and whether a garrison is present',()=>{
  const s=village();
  s.site('bakery',-22);
  const choose=(lord:Lord,food:number,gold:number,work:VillageWork,remote=false)=>{
    const v=s.view(0);
    v.time=S.investment.first+1;
    Object.assign(v.stock,{food,gold});
    const i=remote?HAMLETS.findIndex(h=>dist(h,CASTLES[0])>S.investment.distant):0;
    if(remote){v.hamlets[0].owner=null;v.hamlets[i]={owner:0,visible:true,flag:null}}
    const bot=new Warlord(0,'normal',()=>.5,[0,1],lord,s.map,7);
    assert.deepEqual(bot.think(v).find(o=>o.t==='develop'),{t:'develop',work,hamlet:i});
  };
  choose('gromislaw',20,90,'granary');
  choose('gromislaw',100,10,'fair');
  choose('gromislaw',100,90,'sawmill');
  choose('hrabina',100,90,'stable',true);
  choose('baron',100,90,'watch');
  s.add(0,'spear',HAMLETS[0]);
  choose('baron',100,90,'post');
});

test('upgraded mill actually brings the extra flour to the store',()=>{
  const s=new Realm(12);
  const g=GRANARIES[0];stores(s);
  const mill=s.add(0,'mill',{x:g.x,z:g.z-12});
  Object.assign(mill,{built:1,level:1});
  mill.hp=maxHp(mill);
  s.stock[0].food=200;
  for(let i=0;i<100 && !s.stock[0].flour;i++)s.pass(1);
  assert.equal(s.stock[0].flour,S.jobs.mill.load+S.extraFlour);
});

test('bots spend on a second training slot, tempered weapons, housing or the limiting food workshop',()=>{
  const s=village();
  const bakery=s.site('bakery',-21),mill=s.site('mill',21),house=s.site('cottage',22,21),yard=s.site('barracks',-23,20),forge=s.site('smithy',20,-18);
  s.site('orchard',-31,1);s.site('market',-18,-20);s.site('hopyard',-32,21);s.site('brewery',-31,-22);s.site('inn',0,-32);
  const expect=(target:Unit,bread:number,flour:number,arms=0)=>{
    const v=s.view(0);
    v.time=S.investment.first+1;
    v.castle=1;
    v.people=target===house?v.limit:1;
    Object.assign(v.stock,{food:100,bread,flour,arms,wood:112,stone:26});
    const bot=new Warlord(0,'normal',()=>.5,[0,1],'gromislaw',s.map,7);
    assert.deepEqual(bot.think(v).find(o=>o.t==='upgrade'),{t:'upgrade',id:target.id});
  };
  expect(yard,40,0);
  expect(forge,0,0,5);
  expect(house,0,0);
  expect(mill,0,0);
  expect(bakery,0,15);
});

test('the stable only speeds its loaded villagers and the fair pays on arrival',()=>{
  const s=village();
  for(const work of ['stable','fair'] as const){
    s.order(0,{t:'develop',hamlet:0,work});
    s.pass(V.seconds*S.slow+1);
  }
  const g=GRANARIES[0],u=s.add(0,'peasant',{x:g.x+14,z:g.z+5});stores(s);
  u.folk=HOUSE_OF.indexOf(0);
  const empty=s.pace(u);
  assert.ok(empty>0);
  u.amount=4;u.load='wood';
  assert.ok(Math.abs(s.pace(u)-empty*V.transport)<.00001);
  const before=s.stock[0].gold!;
  s.unload(u);
  assert.equal(s.stock[0].gold,before+V.gold);
  assert.equal(s.pace(u),empty);
  u.folk=HOUSE_OF.indexOf(1);u.load='wood';
  assert.equal(s.pace(u),empty);
});

test('a finished watchtower fires at a raider by the flag',()=>{
  const s=village();
  s.order(0,{t:'develop',hamlet:0,work:'watch'});
  s.pass(V.seconds*S.slow+1);
  const raider=s.add(1,'knight',HAMLETS[0]),hp=raider.hp;
  s.pass(2);
  assert.ok(raider.hp<hp);
});

test('a fed bot can pay for the obstacle course once its stronghold is standing', () => {
  const s = village();
  s.pass(S.investment.first + 1);
  const yard = s.site('playground', 16, 16);
  s.site('bakery', -20);
  s.order(0, { t: 'upgrade', id: yard.id });
  assert.equal(yard.up, 0);
  s.order(0, { t: 'fort' });
  assert.equal(s.view(0).castle, 1);
  Object.assign(s.stock[0], { wood: 90, stone: 30, bread: 80, food: 150 });
  const bot = new Warlord(0, 'normal', () => 0.5, [0, 1], 'gromislaw', s.map, 7);
  const order = bot.think(s.view(0)).find(o => o.t === 'upgrade');
  assert.deepEqual(order, { t: 'upgrade', id: yard.id });
  s.order(0, order!);
  s.order(0, order!);
  assert.equal(s.stock[0].wood, 90 - S.extensions.playground.wood);
  assert.equal(s.stock[0].stone, 30 - S.extensions.playground.stone);
  s.pass(CFG.tower.upgradeTime + 1);
  assert.equal(yard.level, 1);
  assert.deepEqual(s.view(0).towers.find(t => t.id === yard.id)?.pups, [S.pack.dogs, 0]);
  s.order(0, order!);
  assert.equal(yard.up, 0);
});
