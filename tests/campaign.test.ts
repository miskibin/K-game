import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CFG } from '../shared/config.ts';
import { CASTLES, HAMLETS, W, H, dist } from '../shared/map.ts';
import { blocked } from '../shared/path.ts';
import { Siege } from '../shared/siege.ts';
import { Warlord } from '../shared/warlord.ts';

function front() {
  const s = new Siege(17), bot = new Warlord(0, 'normal', () => 0.5);
  for (let i = 0; i < 23; i++) s.add(0, 'knight', CASTLES[0]);
  const v = s.view(0);
  v.time = 700;
  const near = HAMLETS.map((h, i) => ({ i, d: dist(h, CASTLES[0]) })).sort((a,b) => a.d - b.d)[0].i;
  v.hamlets.forEach((h,i) => h.owner = i === near ? 1 : null);
  return { s, v, bot, near };
}

test('a lost village gets a respite even across a reload, then a small party returns', () => {
  const { v, bot, near } = front();
  v.events = [{ e: 'captured', side: 1, hamlet: near }];
  const raid = (b: Warlord) => b.think(v).flatMap(o => o.t === 'move' && dist(o, HAMLETS[near]) < 1 ? o.ids : []);
  assert.equal(raid(bot).length, 0);
  const loaded = new Warlord(0, 'normal', () => 0.5);
  loaded.restore(structuredClone(bot.checkpoint()));
  v.events = []; v.time += 15;
  assert.equal(raid(loaded).length, 0);
  v.time += CFG.bots.campaign.relief;
  const party = raid(loaded);
  assert.ok(party.length > 0 && party.length <= CFG.bots.campaign.raid);
});

test('one visible scout outside the keep cannot repeatedly cancel a ready assault', () => {
  const { s, v, bot } = front();
  s.add(0, 'ram', CASTLES[0]); v.units = s.view(0).units;
  v.foes = [{ x: CASTLES[0].x + 48, z: CASTLES[0].z, role: 'thief', side: 1, id: 'scout', hp: 1, mode: 'walk', masked: false, load: null }];
  for (const t of [700, 710, 720]) {
    v.time = t;
    const orders = bot.think(v);
    assert.ok(orders.some(o => o.t === 'move' && dist(o, CASTLES[1]) < 100));
    assert.ok(orders.every(o => o.t !== 'attack' || o.ids.length <= 2));
  }
});

test('artillery in fog draws scouts to the struck wall, a visible gun can be targeted directly', () => {
  const {v,bot}=front(), yard=CASTLES[0], x=yard.x+24, z=yard.z;
  v.events=[{e:'hit',x,z,fx:x,fz:z,kind:'stone',side:0,n:86,king:false}];
  const orders=bot.think(v);
  assert.ok(!orders.some(o=>o.t==='attack'));
  assert.ok(orders.some(o=>o.t==='move' && o.x>x && o.ids.length===CFG.bots.campaign.bait));
  v.events=[]; v.time+=15;
  v.foes=[{x:x+41,z,role:'catapult',side:1,id:'gun',hp:1,mode:'fight',masked:false,load:null}];
  const strike=bot.think(v).filter(o=>o.t==='attack');
  assert.ok(strike.some(o=>o.target==='gun' && o.ids.length===CFG.bots.campaign.sortie));
});

test('the catapult marches to the same assembly point as the first wave', () => {
  const {s,v,bot}=front();
  const ids = (['ram','catapult'] as const).map(role=>s.add(0,role,CASTLES[0]).id);
  v.units=s.view(0).units;
  const moves=bot.think(v).filter(o=>o.t==='move');
  const meeting=moves.find(o=>o.ids.includes(ids[0]));
  assert.ok(meeting && dist(meeting,CASTLES[1])<100);
  for (const id of ids.slice(1)) assert.ok(moves.some(o=>o.ids.includes(id) && dist(o,meeting)<1));
});

test('a failed assault can fund a catapult but must not stop recruiting during a raid or timber shortage', () => {
  function hire(wood:number, flow:number, raid=false) {
    const {s,v,bot}=front();
    s.add(0,'ram',CASTLES[0]);
    s.add(0,'barracks',CASTLES[0]).built=1;
    const state=s.view(0);
    bot.restore({...bot.checkpoint(),failed:1});
    state.castle=2; state.time=v.time; state.stock.wood=wood; state.stock.stone=CFG.siege.hire.catapult.stone!; state.flow!.wood=flow;
    if (raid) state.foes=[{...CASTLES[0],role:'knight',side:1,id:'soldier',hp:1,mode:'walk',masked:false,load:null}];
    return bot.think(state).find(o=>o.t==='buy')?.role;
  }
  assert.equal(hire(65,70),undefined);
  assert.equal(hire(85,0),'catapult');
  assert.equal(hire(65,0),'ram');
  assert.equal(hire(65,70,true),'ram');
});

test('only troops that reached the visible enemy king stay behind during a retreat', () => {
  const {v,bot}=front();
  const [first,second,third,fourth]=v.units.filter(u=>u.role==='knight');
  const king=CASTLES[1];
  v.units=v.units.filter(u=>u.role==='king'||[first,second,third,fourth].includes(u));
  first.x=second.x=king.x-6; first.z=second.z=king.z;
  first.mode=second.mode='fight';
  first.aim={x:king.x-3,z:king.z,foe:true};
  second.aim={...king,foe:true};
  v.foes=[{...king,role:'king',side:1,id:'ruler',hp:0.6,mode:'fight',masked:false,load:null}];
  const state={...bot.checkpoint(),foe:1,war:{since:600,force:30,on:650,walls:0}};
  bot.restore(structuredClone(state));
  const orders=bot.think(v);
  assert.deepEqual(orders.filter(o=>o.t==='attack'),[{t:'attack',ids:[first.id],target:'ruler'}]);
  assert.deepEqual(orders.flatMap(o=>o.t==='move'?o.ids:[]),[third.id,fourth.id]);
  bot.restore(structuredClone(state));
  const unseen=bot.think({...v,foes:[]});
  assert.ok(!unseen.some(o=>o.t==='attack'));
  assert.deepEqual(unseen.flatMap(o=>o.t==='move'?o.ids:[]),[first.id,second.id,third.id,fourth.id]);
});

test('losses seen during defence can trigger a counterattack only while they are recent', () => {
  function response(delay:number, ownLoss:boolean) {
    const {v,s,bot}=front();
    const ram=s.add(0,'ram',CASTLES[0]);
    const units=s.view(0).units;
    v.units=[...units.filter(u=>u.role==='king'||u.role==='ram'),...units.filter(u=>u.role==='knight').slice(0,16)];
    const near={x:CASTLES[0].x+15,z:CASTLES[0].z};
    v.foes=[{...near,role:'knight',side:1,id:'last',hp:0.1,mode:'walk',masked:false,load:null}];
    v.events=Array.from({length:CFG.bots.counter.fell},()=>({...near,e:'slain',role:'knight',side:1,mine:false}));
    if (ownLoss) v.events.push({...near,e:'slain',role:'knight',side:0,mine:true});
    bot.think(v);
    v.events=[]; v.foes=[]; v.time+=delay;
    return bot.think(v).some(o=>o.t==='move' && o.ids.includes(ram.id) && dist(o,CASTLES[1])<100);
  }
  assert.ok(response(5,false));
  assert.ok(!response(5,true));
  assert.ok(!response(CFG.bots.counter.over+5,false));
});

test('a repelled column alternates walkable approaches on both sides of the large duel maps', () => {
  for (const map of ['realm','pass'] as const) for (const side of [0,1] as const) {
    const s = new Siege(17,undefined,['even','even'],[0,1],map);
    const ram = s.add(side,'ram',CASTLES[side]);
    for (let i=0; i<36; i++) s.add(side,'knight',CASTLES[side]);
    const v=s.view(side);
    v.time=1000;
    const points=[0,1,2].map(failed=>{
      const bot=new Warlord(side,'normal',()=>0.5,[0,1],'baron',map);
      bot.restore({...bot.checkpoint(),failed});
      const move=bot.think(v).filter(o=>o.t==='move').find(o=>o.ids.includes(ram.id));
      assert.ok(move && !blocked(move) && Math.abs(move.x)<W/2 && Math.abs(move.z)<H/2, JSON.stringify({map,side,failed,move}));
      return move;
    });
    assert.ok(dist(points[0],points[1])>40 && dist(points[1],points[2])>40);
  }
});

test('a queued engine counts against the number the field army can escort', () => {
  const {s}=front();
  s.add(0,'barracks',CASTLES[0]).built=1;
  s.add(0,'ram',CASTLES[0]);
  const v=s.view(0);
  v.time=700;
  v.stock.wood=120;
  const fighters=v.units.filter(u=>u.role==='knight').slice(0,2*CFG.bots.campaign.escort);
  v.units=v.units.filter(u=>u.role==='king'||u.role==='ram'||fighters.includes(u));
  const hire=()=>new Warlord(0,'normal',()=>0.5).think(v).find(o=>o.t==='buy')?.role;
  assert.equal(hire(),'ram');
  v.queue=[{role:'catapult',left:3}];
  const next=hire();
  assert.ok(next && !['ram','catapult'].includes(next));
});

test('after a failed push only the raiding party can cut supplies beyond a fair share of villages', () => {
  function party(failed:number) {
    const {v,bot,near}=front();
    v.stock.food=v.stock.wood=300;
    const held=new Set(v.hamlets.map((_,i)=>i).filter(i=>i!==near).slice(0,Math.ceil(v.hamlets.length/2)));
    v.hamlets.forEach((h,i)=>h.owner=held.has(i)?0:1);
    bot.restore({...bot.checkpoint(),mineAt:v.time+60,failed});
    return bot.think(v).flatMap(o=>o.t==='move' && dist(o,HAMLETS[near])<1?o.ids:[]);
  }
  assert.equal(party(0).length,0);
  assert.equal(party(1).length,CFG.bots.campaign.raid);
});
