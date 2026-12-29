import { stores } from './houses.ts';
import { Warlord } from '../shared/warlord.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../shared/config.ts';
import { CASTLES, HOUSE_OF } from '../shared/map.ts';
import { Siege, TOWN } from '../shared/siege.ts';
import { distanceToRoad, roadCells, roadCost, roadLine, straight, strip, yardAt, yardCost } from '../shared/frontier.ts';
import { dist } from '../shared/map.ts';
import type { Unit } from '../shared/sim.ts';
import { parse } from '../shared/validate.ts';
import { Packer, Unpacker } from '../shared/wire.ts';

class Town extends Siege {
  pace(u:Unit){u.path=[{x:u.x+2,z:u.z}];return this.walk(u,.25)}
  walkTo(u:Unit,p:{x:number,z:number}){this.go(u,p)}
  stepOne(u:Unit){this.walk(u,CFG.speed*this.stride(u)/CFG.tick)}
  pass(seconds:number){for(let i=0;i<seconds*CFG.tick;i++)this.step()}
  skill(u:Unit){return this.experience(u)}
  damage(by:Unit,to:Unit){return this.scale({by,to,from:by,kind:"blade",dmg:10})}
  credit(u:Unit,v:Unit){return this.worthy(u,v)}
}
const L=CFG.siege.logistics;
test('road orders reject malformed coordinates, unknown charters and stale segments',()=>{
  const read=(o:unknown)=>parse(JSON.stringify({m:'order',o}));
  const s=new Town(12),{x,z}=CASTLES[0], {paved,...segment}=straight({x,z},{x:x+8,z});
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
  const u=s.add(0,'peasant',{x:segment.x+1,z:segment.z});
  u.folk=TOWN;
  const pace=s.pace(u);
  u.load='iron';
  assert.ok(s.view(0).folk.some(f=>f.id===u.id && f.wagon));
  assert.ok(Math.abs(s.pace(u)-pace*L.wagon)<1e-5);
  for(let i=0;i<2;i++)s.order(0,{t:'road',...segment});
  check();
  assert.equal(s.stock[0].wood,wood-3*L.wood);
  assert.ok(Math.abs(s.pace(u)-pace*L.wagon*L.dirt)<1e-5);
  for(let i=0;i<2;i++)s.order(0,{t:'pave',index:0,...segment});
  check();
  assert.equal(s.stock[0].stone,stone-3*L.stone);
  assert.ok(Math.abs(s.pace(u)-pace*L.wagon*L.paved)<1e-5);
  s.order(0,{t:'unroad',index:0,...segment,bx:segment.bx+1});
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
  s.order(0,{t:'road',x,z,bx:x+8,bz:z});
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

test('a road fills whole squares, runs straight along the grid and turns once',()=>{
  const G=CFG.siege.cell;
  for(const b of [{x:31,z:3},{x:-9,z:44},{x:17,z:-18},{x:1,z:1}]) {
    const legs=roadLine({x:1,z:1},b),cells=legs.flatMap(roadCells);
    assert.ok(legs.length<=2 && legs.every(r=>r.x===r.bx || r.z===r.bz));
    for(const q of cells) assert.ok((q.x/G)%1!==0 && (q.x/G*2)%1===0 && (q.z/G*2)%1===0);
    for(let i=1;i<cells.length;i++) assert.equal(Math.abs(cells[i].x-cells[i-1].x)+Math.abs(cells[i].z-cells[i-1].z),G);
    assert.ok(dist(cells[cells.length-1],b)<G*.71);
  }
  const a=straight({x:1,z:1},{x:21,z:1}),b=straight({x:9,z:-7},{x:9,z:9});
  assert.equal(roadCost(b,[a]),(roadCells(b).length-1)*L.wood,'a crossing is paid for once');
});

test('workers leave the straight way for a road that is quicker, and only then',()=>{
  const s=new Town(12),{x,z}=CASTLES[0],o={x:Math.floor(x/4)*4+2,z:Math.floor(z/4)*4+2+12};
  s.stock[0].wood=s.stock[0].stone=500;
  const arrive=(from:{x:number,z:number},to:{x:number,z:number})=>{
    const u=s.add(0,'peasant',from); u.folk=TOWN; s.walkTo(u,to); let n=0,on=0;
    while(dist(u,to)>1 && n++<2000) { s.stepOne(u); if(s.view(0).roads!.some(r=>distanceToRoad(u,r)<1.3)) on++; }
    u.alive=false; return {n,on:on/n};
  };
  const from={x:o.x,z:o.z+3},to={x:o.x+44,z:o.z+3},wide={x:o.x+4,z:o.z+40},bare=arrive(from,to),slow=arrive(from,wide);
  s.order(0,{t:'road',...o,bx:o.x+44,bz:o.z}); assert.equal(s.view(0).roads!.length,1);
  s.order(0,{t:'pave',index:0,...s.view(0).roads![0]});
  const now=arrive(from,to); assert.ok(now.n<bare.n*.85 && now.on>.7,`${now.n}/${bare.n} ${now.on}`);
  assert.ok(arrive(from,wide).n<=slow.n+1,'nobody makes a detour that costs time');
});

test('a paved yard is laid at once, pays only for what is missing, lies under houses and takes new ones',()=>{
  const s=new Town(12),{x,z}=CASTLES[0],a={x:x+18,z:z-6},b={x:x+30,z:z+6};
  s.stock[0].wood=s.stock[0].stone=200; s.order(0,{t:'road',...a,bx:a.x+8,bz:a.z}); const wood=s.stock[0].wood;
  const house=s.add(0,'cottage',{x:x+24,z}); house.built=1;
  s.order(0,{t:'road',...b,bx:a.x,bz:a.z,yard:true}); const [,yard]=s.view(0).roads!;
  assert.ok(yard?.yard && yard.paved); assert.equal(roadCells(yard).length,16);
  assert.equal(s.stock[0].wood,wood-13*L.wood); assert.equal(s.stock[0].stone,200-16*L.stone);
  const on=strip(s.view(0).roads!).filter(v=>v===2).length; assert.ok(on>=14*14,`${on}: the inside has no gaps`);
  s.order(0,{t:'road',...a,bx:b.x,bz:b.z,yard:true}); assert.equal(s.view(0).roads!.length,2,'nothing to lay any more');
  s.order(0,{t:'road',x:-1e6,z:-1e6,bx:1e6,bz:1e6,yard:true}); assert.equal(s.view(0).roads!.length,2,'a yard has its limit');
  assert.deepEqual(yardCost(yardAt(a,b),[]),{wood:16*L.wood,stone:16*L.stone});
  const u=s.add(0,'peasant',{x:x+30,z:z+4}); s.order(0,{t:'build',ids:[u.id],x:x+32,z:z+6,what:'cottage'});
  assert.ok(s.view(0).sites?.length || s.view(0).towers.some(t=>t.id!==house.id && t.kind==='cottage'),'a house may stand on it');
});

test('both road surfaces fill rectangles and upgrades only pay for missing paving',()=>{
  const s=new Town(12),{x,z}=CASTLES[0];
  const dirt={t:'road',yard:true,paved:false,x:x+18,z:z-6,bx:x+26,bz:z-2} as const;
  const read=(o:object)=>parse(JSON.stringify({m:'order',o}));
  assert.deepEqual(read(dirt),{m:'order',o:dirt});
  assert.equal(read({...dirt,paved:'false'}),null);
  s.stock[0].wood=100; s.stock[0].stone=0;
  s.order(0,dirt);
  const road=s.view(0).roads![0];
  assert.ok(road.yard && !road.paved);
  assert.equal(roadCells(road).length,6);
  assert.equal(s.stock[0].wood,100-6*L.wood);
  const cross={...dirt,paved:true,bx:dirt.x,bz:dirt.bz+4};
  s.order(0,cross);
  assert.equal(s.view(0).roads!.length,1);
  s.stock[0].stone=100;
  s.order(0,cross);
  assert.equal(s.stock[0].wood,100-7*L.wood);
  assert.equal(s.stock[0].stone,100-3*L.stone);
  s.order(0,{t:'pave',index:0,...road});
  assert.equal(s.stock[0].stone,100-7*L.stone);
  assert.ok(s.view(0).roads!.every(q=>q.paved));
});

test('workers favour nearby dirt even when the direct grass line is clear',()=>{
  const s=new Town(12),c=CASTLES[0],x=c.x+2,z=c.z+14;
  s.order(0,{t:'road',x,z,bx:x+44,bz:z,yard:true,paved:false});
  const road=s.view(0).roads![0];
  const u=s.add(0,'peasant',{x,z:z+5}); u.folk=TOWN;
  const to={x:x+44,z:z+5};
  s.walkTo(u,to);
  let on=0,n=0;
  while(dist(u,to)>1 && n++<200) { s.stepOne(u); if(distanceToRoad(u,road)<1.5) on++; }
  assert.ok(n<200 && on/n>.55,`walked on dirt for ${on}/${n} ticks`);
});
