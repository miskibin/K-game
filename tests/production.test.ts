import { stores } from './houses.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../shared/config.ts';
import { CASTLES, GRANARIES, ORES, dist } from '../shared/map.ts';
import { Siege } from '../shared/siege.ts';
import { parse } from '../shared/validate.ts';
import { Packer, Unpacker } from '../shared/wire.ts';
import { Warlord } from '../shared/warlord.ts';
import type { Order, Role } from '../shared/types.ts';

const S=CFG.siege;
const production=(id:number,paused=true,all=false):Order=>({t:'production',id,paused,all});
function run(s:Siege, seconds:number) {
  for(let n=0;n<seconds*CFG.tick;n++) s.step();
}
function household(workers=1) {
  const others=Array<Role>(S.room-1-workers).fill('knight');
  const s=new Siege(7,['king',...Array<Role>(workers).fill('peasant'),...others]);
  s.stock[0]={food:160,wood:0,bread:0,flour:0,iron:0,arms:0};
  const g=GRANARIES[0];stores(s);
  const hut=s.add(0,'hut',{x:g.x-20,z:g.z-36});
  const farm=s.add(0,'farm',{x:g.x-36,z:g.z-8});
  const mill=s.add(0,'mill',{x:g.x,z:g.z-12});
  const bakery=s.add(0,'bakery',{x:g.x,z:g.z+16});
  const crew=(id:number)=>s.view(0).towers.find(t=>t.id===id)!.crew![0];
  return {s,hut,farm,mill,bakery,crew};
}

test('production orders reject malformed switches and derive scope from an owned completed shop',()=>{
  const s=new Siege(),g=GRANARIES[0],one=s.add(0,'farm',g),two=s.add(0,'farm',g),site=s.add(0,'farm',g);
  site.built=0.5;
  const foe=s.add(1,'farm',g),tower=s.add(0,'tower',g),mill=s.add(0,'mill',g);
  const order=production(one.id,true,true);
  const packet=(fields:object)=>parse(JSON.stringify({m:'order',o:{...order,...fields}}));
  assert.deepEqual(packet({side:1,kind:'mill'}),{m:'order',o:order});
  for(const bad of [{id:0},{id:1.5},{id:1e20},{all:1},{paused:'false'},{paused:null},{all:undefined}]) assert.equal(packet(bad),null);
  for(const b of [foe,site,tower]) s.order(0,production(b.id,true,true));
  assert.ok(!s.units.some(u=>u.paused));
  s.order(0,production(one.id));
  assert.ok(one.paused && !two.paused);
  for(let i=0;i<100;i++) s.order(0,order);
  assert.deepEqual(s.units.filter(u=>u.paused),[one,two]);
  site.built=1;
  s.order(0,production(two.id,false));
  assert.ok(one.paused && !two.paused && !site.paused && !mill.paused);
  s.order(0,{t:'raze',id:one.id});
  s.order(0,order);
  assert.ok(!two.paused && !site.paused);
});

test('one worker at the population cap changes from wood to wheat, milling and baking, then returns',()=>{
  const {s,hut,farm,mill,bakery,crew}=household();
  const st=s.stock[0]; st.bread=100;
  run(s,1); assert.equal(crew(hut.id),1);
  st.food=49; st.bread=0;
  run(s,1); assert.equal(crew(farm.id),1);
  const seen=new Set<string>();
  for(let t=0;t<240 && !st.bread;t++) {
    run(s,1);
    for(const shop of [farm,mill,bakery]) if(crew(shop.id)) seen.add(shop.role);
    assert.ok(st.food>=0 && st.flour!>=0);
  }
  assert.equal(st.bread,Math.floor(S.jobs.bakery.load*S.toil));
  assert.deepEqual([...seen],['farm','mill','bakery']);
  assert.equal(s.view(0).folk.length,1);
  st.bread=100;st.food=160;
  run(s,2);assert.equal(crew(hut.id),1);
});

test('no flour means no priority for a bakery, and manual pauses win even during a shortage',()=>{
  const {s,hut,farm,mill,bakery,crew}=household();
  s.order(0,production(mill.id));s.order(0,production(farm.id));
  s.stock[0].food=15;
  run(s,1);assert.equal(crew(hut.id),1);
  s.stock[0].flour=S.jobs.bakery.take;
  run(s,1);assert.equal(crew(bakery.id),1);
  run(s,45);assert.equal(s.stock[0].bread,Math.floor(S.jobs.bakery.load*S.toil));
  assert.equal(crew(farm.id),0);assert.equal(crew(mill.id),0);
});

test('a slower town slows a whole round of work alike, whether its workers walk a lot or hardly at all',()=>{
  const rules=S as {slow:number}, usual=rules.slow;
  const bread=(slow:number,far:number)=>{
    rules.slow=slow;
    const s=new Siege(7,['king','peasant']),g=GRANARIES[0];stores(s);
    s.add(0,'bakery',{x:g.x,z:g.z+far});
    let had=s.stock[0].bread ?? 0,last=0;const rounds:number[]=[];
    for(let n=0;n<400*CFG.tick;n++){
      s.stock[0].flour=100;s.stock[0].food=100;s.stock[0].wood=0;s.step();
      const now=s.stock[0].bread ?? 0;
      if(now>had){rounds.push(s.time-last);last=s.time;}
      had=now;
    }
    assert.ok(rounds.length>5,`${rounds.length} loads`);
    // Bread now and then comes from elsewhere as well, so the usual round counts.
    return rounds.sort((a,b)=>a-b)[rounds.length>>1];
  };
  try {
    for(const far of [16,60]) {
      const ratio=bread(1.1,far)/bread(1,far);
      assert.ok(Math.abs(ratio-1.1)<0.02,`${far} m: ${ratio}`);
    }
  } finally { rules.slow=usual; }
});

test('calmer work brings as much more as it takes longer, in whole goods and across a save',()=>{
  const rules=S as {toil:number}, usual=rules.toil;
  const dig=(toil:number,saved=false)=>{
    rules.toil=toil;
    let s=new Siege(7,['king','peasant','peasant']);const g=GRANARIES[0];stores(s);
    s.add(0,'quarry',{x:g.x,z:g.z+30});s.stock[0].stone=0;
    for(let n=0;n<1200*CFG.tick;n++){
      s.stock[0].food=100;s.stock[0].wood=0;s.step();
      if(saved && n===300*CFG.tick){const copy=new Siege(7);copy.restore(structuredClone(s.checkpoint()));s=copy;}
    }
    assert.ok(Number.isInteger(s.stock[0].stone));
    return s.stock[0].stone!;
  };
  try {
    const plain=dig(1),calm=dig(1.1);
    assert.ok(Math.abs(calm/plain-1)<0.04,`${calm} against ${plain}`);
    assert.equal(dig(1.1,true),calm);
  } finally { rules.toil=usual; }
});

test('a starving town reserves a farmer even when builders have been requested',()=>{
  const {s,farm,crew}=household(2);
  s.stock[0].food=15;
  const site=s.add(0,'tower',{x:CASTLES[0].x+34,z:CASTLES[0].z+28});
  site.built=0.1;
  run(s,2);assert.ok(crew(farm.id)>0);
  run(s,40*S.slow*S.toil);assert.ok(s.stock[0].food>15);assert.equal(site.built,1);
});

test('pausing after a smith has withdrawn both inputs finishes exactly one batch, even across a save and repeated orders',()=>{
  const s=new Siege(3,['king','peasant']),g=GRANARIES[0],smith=s.add(0,'smithy',{x:g.x,z:g.z+18});
  stores(s);const st=s.stock[0];st.iron=20;st.arms=0;
  for(let i=0;i<30*CFG.tick && st.iron===20;i++) s.step();
  assert.equal(st.iron,20-S.jobs.smithy.take);
  for(let n=0;n<80;n++) { s.order(0,production(smith.id,false));s.order(0,production(smith.id)); }
  const restored=new Siege(3);restored.restore(structuredClone(s.checkpoint()));
  for(const sim of [s,restored]) {
    run(sim,60);assert.equal(sim.stock[0].arms,1);
    assert.equal(sim.stock[0].iron,20-S.jobs.smithy.take);
    const t=sim.view(0).towers.find(q=>q.id===smith.id)!;
    assert.equal(t.paused,true);assert.equal(t.crew![0],0);
    sim.order(0,production(smith.id,false,true));run(sim,50);
    assert.ok(sim.stock[0].arms!>1);
  }
});

test('pause and resume survive delta packing and do not rewrite old views',()=>{
  const {s,farm}=household(),p=new Packer(),u=new Unpacker();
  const read=()=>{
    const msg=u.open(JSON.parse(JSON.stringify(p.pack({m:'snap',s:s.view(0)}))));
    assert.ok(msg?.m==='snap');
    return msg.s.towers.find(t=>t.id===farm.id)!;
  };
  const first=read();s.order(0,production(farm.id));const second=read();
  s.order(0,production(farm.id,false));const third=read();
  assert.deepEqual([first.paused,second.paused,third.paused],[undefined,true,undefined]);
});

test('the AI releases a blocked smith, waits for both inputs and reopens without a free worker',()=>{
  const s=new Siege(1,['king','peasant']);
  const smith=s.add(0,'smithy',GRANARIES[0]), bot=new Warlord(0,'normal',()=>0.5);
  s.stock[0].arms=0;
  run(s,8);
  const v=s.view(0), c=CFG.bots.workforce;
  assert.equal(v.free,0);
  assert.equal(v.towers.find(b=>b.id===smith.id)!.lack,'iron');
  const stop=bot.think(v).find(o=>o.t==='production');
  assert.deepEqual(stop,production(smith.id)); s.order(0,stop!);
  run(s,1);assert.equal(s.view(0).free,1);
  const view=s.view(0);view.free=0;view.stock.iron=S.jobs.smithy.take;view.stock.wood=0;
  view.time+=c.review;assert.ok(!bot.think(view).some(o=>o.t==='production'));
  view.stock.wood=S.jobs.smithy.also!.wood!;
  view.time+=3;assert.ok(!bot.think(view).some(o=>o.t==='production'));
  view.time+=c.review;
  assert.deepEqual(bot.think(view).find(o=>o.t==='production'),production(smith.id,false));
});

test('bots avoid drafting away the last builders at the cap, counting queued soldiers once',()=>{
  const s=new Siege(8,['king','peasant']);
  s.add(0,'barracks',CASTLES[0]);s.add(0,'farm',GRANARIES[0]);
  const v=s.view(0);
  v.stock={food:150,wood:150,bread:100,arms:10};
  v.limit=10;v.people=10;v.free=1;
  for(let i=0;i<5;i++) v.units.push({...v.units[0],id:100+i,role:'knight'});
  const buy=()=>new Warlord(0,'normal',()=>0.5).think(v).some(o=>o.t==='buy');
  assert.ok(buy());
  v.queue.push({role:'knight',left:1});
  assert.ok(!buy());
  v.limit+=8;assert.ok(buy());
});

test('a rich vein protected by a hostile tower is bypassed and the miners build on the escorted alternative',()=>{
  const s=new Siege(1,['king']), bot=new Warlord(0,'normal',()=>0.5);
  const [near,far]=ORES.filter(q=>q.rich).sort((a,b)=>dist(a,CASTLES[0])-dist(b,CASTLES[0]));
  for(let i=0;i<7;i++) s.add(0,'knight',CASTLES[0]);
  const v=s.view(0);v.time=350;
  v.towers.push({...near,side:1,kind:'tower',key:'watch',hp:1,rot:0,level:0,built:1,up:null,id:null});
  bot.restore({...bot.checkpoint(),plan:[{kind:'ore',rich:true}]});
  bot.think(v);
  const target=bot.checkpoint().mine as {x:number;z:number};
  assert.ok(target && dist(target,far)<1);
  v.time+=10;
  Object.assign(v.units[1],{x:far.x+10,z:far.z});
  const order=bot.think(v).find(o=>o.t==='build' && o.what==='shaft');
  assert.ok(order?.t==='build' && dist(order,far)<1);
  v.time+=10;
  v.foes=Array.from({length:CFG.bots.prospect.force},(_,i)=>({...far,id:String(i),role:'knight',side:1,masked:false,mode:'walk',load:null}));
  assert.ok(!bot.think(v).some(o=>o.t==='build' && o.what==='shaft'));
  assert.equal(bot.checkpoint().mine,null);
});

test('with abundant timber the second woodcutter can cover a second farm post',()=>{
  const {s,hut,farm,mill,crew}=household(3);
  const second=s.add(0,'hut',{x:CASTLES[0].x+12,z:CASTLES[0].z-40});
  s.order(0,production(mill.id));
  s.order(0,production(farm.id));
  run(s,1);assert.equal(crew(hut.id)+crew(second.id),2);
  s.stock[0].wood=S.timberSurplus+1;
  s.stock[0].food=S.spare+5;
  s.order(0,production(farm.id,false));
  run(s,2);
  assert.equal(crew(farm.id),2);
  assert.equal(crew(hut.id)+crew(second.id),1);
});

test('a mill with excess flour stays paused until the stock falls and there is enough spare wheat',()=>{
  const {s,mill}=household(),bot=new Warlord(0,'normal',()=>0.5);
  s.order(0,production(mill.id));
  const v=s.view(0),grain=S.spare+S.jobs.mill.take;
  v.stock.food=grain;v.stock.flour=S.jobs.bakery.take*S.reserveBatches;
  const check=()=>{ v.time+=CFG.bots.workforce.review;return bot.think(v).find(o=>o.t==='production'); };
  assert.equal(check(),undefined);
  v.stock.flour=0;v.stock.food=grain-1;
  assert.equal(check(),undefined);
  v.stock.food=grain;
  assert.deepEqual(check(),production(mill.id,false));
});
