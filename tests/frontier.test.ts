import { stores } from './houses.ts';
import { Warlord } from '../shared/warlord.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../shared/config.ts';
import { CASTLES, HOUSE_OF } from '../shared/map.ts';
import { Siege, TOWN } from '../shared/siege.ts';
import type { Unit } from '../shared/sim.ts';
import { parse } from '../shared/validate.ts';
import { Packer, Unpacker } from '../shared/wire.ts';

class Town extends Siege {
  pace(u:Unit){u.path=[{x:u.x+2,z:u.z}];return this.walk(u,.25)}
  pass(seconds:number){for(let i=0;i<seconds*CFG.tick;i++)this.step()}
  skill(u:Unit){return this.experience(u)}
  damage(by:Unit,to:Unit){return this.scale({by,to,from:by,kind:"blade",dmg:10})}
  credit(u:Unit,v:Unit){return this.worthy(u,v)}
}
const L=CFG.siege.logistics;
test('road orders reject malformed coordinates, unknown charters and stale segments',()=>{
  const read=(o:unknown)=>parse(JSON.stringify({m:'order',o}));
  const s=new Town(12),{x,z}=CASTLES[0], segment={x,z,bx:x+12,bz:z};
  assert.ok(read({t:'road',...segment}));
  for(const bad of [{t:'road',...segment,x:null},{t:'charter',kind:'constructor'},{t:'pave',...segment,index:-1}])assert.equal(read(bad),null);
  const wood=s.stock[0].wood=100, stone=s.stock[0].stone=100;
  const pack=new Packer(),unpack=new Unpacker();
  function check(){
    const m={m:'snap' as const,s:s.view(0)};
    assert.deepEqual(unpack.open(JSON.parse(JSON.stringify(pack.pack(m)))),JSON.parse(JSON.stringify(m)));
  }
  check();
  s.order(0,{t:'road',...segment,bx:x+100});
  assert.equal(s.stock[0].wood,wood);
  const u=s.add(0,'peasant',{x:x+4,z});
  u.folk=TOWN;
  const pace=s.pace(u);
  u.load='iron';
  assert.ok(s.view(0).folk.some(f=>f.id===u.id && f.wagon));
  assert.ok(Math.abs(s.pace(u)-pace*L.wagon)<1e-5);
  for(let i=0;i<2;i++)s.order(0,{t:'road',...segment});
  check();
  assert.equal(s.stock[0].wood,wood-2*L.wood);
  assert.ok(Math.abs(s.pace(u)-pace*L.wagon*L.dirt)<1e-5);
  for(let i=0;i<2;i++)s.order(0,{t:'pave',index:0,...segment});
  check();
  assert.equal(s.stock[0].stone,stone-2*L.stone);
  assert.ok(Math.abs(s.pace(u)-pace*L.wagon*L.paved)<1e-5);
  s.order(0,{t:'unroad',index:0,...segment,bx:x+10});
  assert.equal(s.view(0).roads?.length,1);
  s.order(0,{t:'unroad',index:0,...segment});
  assert.equal(s.view(0).roads?.length,0);
  u.load='wood';
  assert.equal(s.view(0).folk.find(f=>f.id===u.id)?.wagon,undefined);
  u.folk=HOUSE_OF.indexOf(0);s.owners[0]=0;
  assert.ok(s.view(0).folk.find(f=>f.id===u.id)?.wagon);
  check();
});

test('one charter per match, military victories unlock four ranks',()=>{
  const s=new Town(2),u=s.add(0,'spear',CASTLES[0]);
  const target=s.add(1,'archer',CASTLES[1]),base=s.damage(u,target);
  s.order(0,{t:'charter',kind:'forge'});
  assert.equal(s.view(0).kingdom,undefined,'the castle has to grow first');
  s.forts[0]=1;
  s.order(0,{t:'charter',kind:'march'});
  s.order(0,{t:'charter',kind:'grove'});
  assert.equal(s.view(0).kingdom,'march');
  assert.ok(base>0 && Math.abs(s.damage(u,target)-base*L.specialty)<1e-6);
  assert.equal(s.credit(u,s.add(1,'peasant',CASTLES[1])),false);
  assert.equal(s.credit(u,s.add(1,'archer',CASTLES[1])),true);
  assert.deepEqual([0,1,3,6].map(n=>{u.kills=n;return s.skill(u)}),L.skill);
  s.finish(0,'king');
  assert.equal(s.over?.units.find(x=>x.role==='spear')?.victories,6);
  assert.equal(s.over?.kingdoms?.[0],'march');
});

test('one soldier cannot take a camp, two receive just one reward',()=>{
  const s=new Town(3,['king']), p=s.view(0).camps![0];
  const gold=s.stock[0].gold??0,arms=s.stock[0].arms??0;
  s.add(0,'spear',p);
  s.pass(L.wait+1);
  assert.ok(!s.view(0).camps![0].taken);
  s.add(0,'spear',p);
  s.pass(2*L.wait+1);
  assert.ok(s.view(0).camps![0].taken);
  assert.equal(Math.floor(s.stock[0].gold!-gold),L.rewards.guard.gold); // fractional tax income
  assert.equal(s.stock[0].arms,arms+L.rewards.guard.arms);
  assert.ok(!s.view(1).camps![0].taken);
});

test('a hard bot invests surplus stone in an existing transport corridor',()=>{
  const s=new Town(12),{x,z}=CASTLES[0];
  stores(s); s.forts[0]=1;
  Object.assign(s.stock[0],{wood:150,food:200,stone:100});
  s.order(0,{t:'road',x,z,bx:x+12,bz:z});
  const bot=new Warlord(0,'hard',()=>.4,[0,1],'baron',s.map,12);
  for(const order of bot.think(s.view(0)))s.order(0,order);
  assert.equal(s.view(0).kingdom,'forge');
  assert.equal(s.view(0).roads?.[0].paved,true);
  s.finish(0,'king');
  assert.equal(s.over?.paved?.[0],12);
});

test('both sides see the same camp types, only the capturing side receives each stockpile',()=>{
  for(const seed of [1,2,3]){
    const s=new Town(seed,['king']), camps=s.view(0).camps!;
    assert.deepEqual(camps,s.view(1).camps);
    const p=camps[0];
    assert.notEqual(p.kind,camps[1].kind);
    const stock={...s.stock[0]};
    for(let i=0;i<L.party;i++)s.add(0,'spear',p);
    s.pass(L.wait+1);
    assert.ok(s.view(0).camps![0].taken);
    assert.ok(!s.view(1).camps![0].taken);
    for(const [k,n] of Object.entries(L.rewards[p.kind])){
      const good=k as keyof typeof stock;
      assert.equal(Math.floor((s.stock[0][good]??0)-(stock[good]??0)),n);
    }
  }
});
