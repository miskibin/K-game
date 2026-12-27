import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../shared/config.ts';
import { Siege } from '../shared/siege.ts';
import { maxHp, type Unit } from '../shared/sim.ts';
import { parse } from '../shared/validate.ts';
import { dist, CASTLES } from '../shared/map.ts';
import { ranks } from '../shared/march.ts';
import type { Order } from '../shared/types.ts';

const line = {t:'wall', ids:[], ax:-112, az:-80, bx:-96, bz:-68, diagonal:true} as const;
class Yard extends Siege {
  constructor() {
    super(5,['king']);
    this.stock[0].wood=100;
  }
  complete(u:Unit) { u.built=1; u.hp=maxHp(u); this.refence(); }
  hit(u:Unit) {
    this.hits.push({by:null,side:1,from:CASTLES[1],to:u,dmg:10000,kind:'blade'});
    this.step();
    assert.ok(!u.alive);
  }
  run(seconds:number) { for (let i=0;i<CFG.tick*seconds;i++) this.step(); }
}

test('formation, queue and blueprint orders survive transport, rejecting malformed variations',()=>{
  const move={t:'move',ids:[1,2],x:20,z:50,formation:{angle:-Math.PI,files:2}};
  const wire=(o:object)=>parse(JSON.stringify({m:'order',o}));
  for (const o of [move,{...line,plan:true},{t:'build',ids:[],what:'hut',x:10,z:10,plan:true},{t:'undo'},{t:'rebuild'},{t:'rebuild',id:1},{t:'unqueue',id:1},{t:'dismiss',id:3}])
    assert.deepEqual(wire(o),{m:'order',o});
  for (const o of [{...move,append:true},{...move,formation:{angle:0,files:0}},{...move,formation:{angle:4,files:2}},{...move,formation:{files:3.5,angle:0}},{...line,plan:1},{t:'dismiss',id:-1},{t:'unqueue'},{t:'rebuild',id:'1'}])
    assert.equal(wire(o),null);
});

test('one undo covers the whole partly funded drag, keeps finished spans and cannot be replayed for wood',()=>{
  const s=new Yard();
  s.stock[0].wood=8;
  s.order(0,{...line,ids:[],plan:true});
  assert.equal(s.view(0).sites?.length,2);
  assert.equal(s.works(0).length,2);
  s.complete(s.works(0)[0]);
  s.order(1,{t:'undo'});
  assert.equal(s.works(0).length,2);
  s.order(0,{t:'undo'}); s.order(0,{t:'undo'});
  assert.equal(s.works(0).length,1);
  assert.equal(s.stock[0].wood,4);
  assert.equal(s.view(0).sites,undefined);
});

test('undoing a gate preserves the old wall and undoing a started site uses the normal salvage rate',()=>{
  const s=new Yard();
  s.order(0,{...line,ids:[]});
  const w=s.works(0)[2]; s.complete(w);
  s.order(0,{t:'build',ids:[],what:'gate',x:w.x,z:w.z});
  assert.equal(s.works(0).filter(u=>u.role==='gate').length,1);
  s.order(0,{t:'undo'});
  assert.equal(s.stock[0].wood,84);
  assert.ok(s.works(0).some(q=>q.built===1 && q.rot===w.rot && q.x===w.x && q.z===w.z));
  s.works(0)[0].built=.5;
  s.order(0,{t:'undo'});
  assert.equal(s.works(0).length,1);
  assert.equal(s.stock[0].wood,84+8+Math.floor(4*CFG.siege.back));
});

test('a destroyed diagonal gate and wall can be rebuilt after saving and a timber delivery',()=>{
  const s=new Yard();
  s.order(0,{...line,ids:[]});
  const p=s.works(0)[2];
  s.order(0,{t:'build',ids:[],what:'gate',x:p.x,z:p.z});
  const [wall,,,gate]=s.works(0);
  for(const u of s.works(0)) s.complete(u);
  s.hit(gate); s.hit(wall);
  const ruined=s.view(0).sites!;
  assert.equal(ruined.length,2);
  assert.ok(ruined.every(q=>q.ruin));
  assert.equal(ruined.reduce((n,q)=>n+q.wood,0),16);
  s.stock[0].wood=0;
  s.order(0,{t:'rebuild'});
  assert.ok(s.view(0).sites!.every(q=>!q.ruin));
  const saved=new Yard(); saved.restore(structuredClone(s.checkpoint()));
  saved.stock[0].wood=16; saved.run(1);
  assert.equal(saved.view(0).stock.wood,0);
  assert.equal(saved.view(0).sites,undefined);
  assert.ok(saved.works(0).some(u=>u.role==='gate' && u.rot===gate.rot && dist(u,gate)===0));
  assert.equal(saved.works(0).length,4);
  saved.order(0,{t:'undo'});
  assert.equal(saved.view(0).sites?.filter(q=>q.ruin).length,2);
  saved.order(0,{t:'raze',id:saved.works(0)[0].id});
  assert.equal(saved.view(0).sites?.length,2);
});

test('an unpaid plan neither blocks nor charges. Duplicates are ignored, dismissed plans never start',()=>{
  const s=new Yard();
  s.stock[0].wood=0;
  const o:Order={t:'build',ids:[],what:'barracks',x:-122,z:-84,plan:true};
  s.order(0,o);s.order(0,o);
  assert.equal(s.works(0).length,0);
  assert.equal(s.view(0).sites?.length,1);
  const id=s.view(0).sites![0].id;
  s.order(1,{t:'dismiss',id});
  assert.equal(s.view(0).sites?.length,1);
  s.order(0,{t:'dismiss',id});
  s.stock[0].wood=30; s.run(1);
  assert.equal(s.works(0).length,0);
  s.order(0,o);
  assert.equal(s.works(0).length,1);
  assert.equal(s.view(0).stock.wood,0);
});

test('cancel by recruit id refunds the actual kit and worker once, even after the queue moves',()=>{
  const s=new Siege(7);
  const b=s.add(0,'barracks',{x:-122,z:-84}); b.level=1;
  Object.assign(s.stock[0],{bread:100,wood:100,bows:1});
  const free=s.view(0).free;
  s.order(0,{t:'buy',role:'archer'}); s.order(0,{t:'buy',role:'archer'});
  const [first,second]=s.view(0).queue;
  assert.ok(first.id && second.id && first.id!==second.id);
  const wood=s.stock[0].wood;
  s.order(1,{t:'unqueue',id:first.id});
  assert.equal(s.queue[0].length,2);
  s.order(0,{t:'unqueue',id:first.id});
  s.order(0,{t:'unqueue',id:first.id});
  assert.equal(s.stock[0].wood,wood);
  assert.equal(s.stock[0].bows,1);
  assert.equal(s.view(0).free,free-1);
  assert.equal(s.queue[0][0].id,second.id);
  s.order(0,{t:'unqueue',id:second.id});
  assert.equal(s.stock[0].wood,100);
  assert.equal(s.stock[0].bread,100);
  assert.equal(s.view(0).free,free);
});

test('drag chooses rank width and facing independently of the direction of march',()=>{
  const s=new Yard(), angle=Math.PI/2;
  const us=Array.from({length:8},(_,i)=>s.add(0,i<4?'archer':'spear',{x:-108+i*2,z:-88}));
  const ids=us.map(u=>u.id), dest={x:-100,z:-72};
  const slots=ranks(us,angle,4);
  s.order(0,{t:'move',ids,...dest,formation:{angle,files:4}});
  s.run(14);
  for (const [i,u] of us.entries()) {
    const [f,r]=slots[i];
    assert.ok(dist(u,{x:dest.x+f,z:dest.z-r})<1.1,JSON.stringify([i,u.x,u.z,f,r]));
    assert.equal(u.facing,angle);
  }
  assert.ok(us[0].x<us[4].x);
  s.order(0,{t:'move',ids,...dest});
  assert.ok(us.every(u=>u.facing===undefined));
});

test('a gate planned on a future diagonal wall keeps the correct angle when wood arrives',()=>{
  const s=new Yard();
  s.stock[0].wood=0;
  s.order(0,{...line,ids:[],plan:true});
  const span=s.view(0).sites![2];
  s.order(0,{t:'build',ids:[],what:'gate',x:span.x,z:span.z,plan:true});
  assert.equal(s.view(0).sites?.length,5);
  s.stock[0].wood=28;
  s.run(1);
  assert.equal(s.works(0).length,4);
  assert.ok(s.works(0).some(w=>w.role==='gate' && w.rot===span.rot && dist(w,span)===0));
  assert.equal(s.view(0).sites,undefined);
});

test('formation orders support a full kingdom and keep their chosen front on a long march',()=>{
  const s=new Yard();
  const ids=Array.from({length:CFG.siege.roomDuel},(_,i)=>100000+i);
  const formation={angle:Math.PI,files:4};
  const move={t:'move' as const,ids,x:-86,z:-60,formation};
  assert.ok(parse(JSON.stringify({m:'order',o:move})));
  assert.equal(parse(JSON.stringify({m:'order',o:{...move,ids:[...ids,1]}})),null);
  const us=Array.from({length:8},(_,i)=>s.add(0,'knight',{x:-146+i*2,z:-60}));
  s.order(0,{...move,ids:us.map(u=>u.id)});
  const slots=ranks(us,formation.angle,formation.files);
  s.run(28);
  for (const [i,u] of us.entries()) {
    const [f,r]=slots[i];
    assert.ok(dist(u,{x:move.x-r,z:move.z-f})<1.2,JSON.stringify([i,u.x,u.z,f,r]));
    assert.equal(u.facing,formation.angle);
  }
});

test('a new destination takes the whole furious squad out of a fight, then fury resumes', () => {
  const s = new Yard(), men = Array.from({length: 8}, (_, i) =>
    s.add(0, i % 2 ? 'archer' : 'knight', { x: -60, z: -28 + i * 2 }));
  const ids = men.map(u => u.id);
  const foe = s.add(1, 'peasant', { x: -40, z: -21 });
  s.order(0, { t: 'stance', ids, stance: 'fury' });
  s.run(.6);
  assert.ok(men.every(u => u.target === foe));
  const dest = { x: -105, z: -21 };
  s.order(0, { t: 'move', ids, ...dest });
  for (let i = 0; i < CFG.tick * 16; i++) {
    s.step();
    assert.ok(men.every(u => !u.target));
  }
  assert.ok(men.every(u => dist(u, dest) < 10));
  const next = s.add(1, 'peasant', { ...dest, x: -120 });
  s.run(.6);
  assert.ok(men.every(u => u.target === next));
});

test('stop holds through automatic targeting and retaliation, but never delays an explicit attack', () => {
  for (const stance of [null, 'hold', 'fury'] as const) {
    const s = new Yard(), u = s.add(0, 'knight', { x: -60, z: -20 }), ids = [u.id];
    const foe = s.add(1, 'knight', { x: -58, z: -20 });
    s.order(0, { t: 'stance', ids, stance });
    s.run(.5);
    assert.ok(u.target === foe);
    const target = s.view(0).foes.find(f => f.role === 'knight')!.id;
    s.order(0, { t: 'stop', ids });
    s.run(1);
    assert.equal(u.target?.id, undefined);
    s.run(CFG.siege.commands.stopSeconds);
    assert.equal(u.target?.id, foe.id);
    s.order(0, { t: 'stop', ids });
    s.order(0, { t: 'attack', ids, target });
    assert.equal(u.target?.id, foe.id);
    assert.equal(u.auto, false);
  }
});

test('an invalid attack leaves the route intact and an explicit stop cancels it', () => {
  for (const stop of [false, true]) {
    const s = new Yard(), u = s.add(0, 'knight', { x: -100, z: -80 }), ids = [u.id];
    s.order(0, { t: 'move', ids, x: -80, z: -80 });
    s.order(0, { t: 'move', ids, x: -58, z: -80, append: true });
    s.order(0, { t: 'attack', ids, target: 'unknown' });
    if (stop) s.order(0, { t: 'stop', ids });
    s.run(16);
    assert.ok(Math.abs(u.x - (stop ? -100 : -58)) < 1);
  }
});

test('changing out of fury drops a distant auto-target but keeps a player attack', () => {
  const s = new Yard(), u = s.add(0, 'knight', { x: -60, z: -20 }), ids = [u.id];
  const foe = s.add(1, 'peasant', { x: -40, z: -20 });
  s.order(0, { t: 'stance', ids, stance: 'fury' });
  s.run(.5);
  assert.equal(u.target?.id, foe.id);
  s.order(0, { t: 'stance', ids, stance: 'hold' });
  assert.equal(u.target?.id, undefined);
  const target = s.view(0).foes.find(f => f.role === 'peasant')!.id;
  s.order(0, { t: 'stance', ids, stance: 'fury' });
  s.order(0, { t: 'attack', ids, target });
  s.order(0, { t: 'stance', ids, stance: null });
  assert.equal(u.target?.id, foe.id);
});

test('a wall archer cancels descent on stop and can disengage from a raid', () => {
  const s = new Yard();
  s.order(0, { t:'wall', ids:[], ax:-144, az:-60, bx:-136, bz:-60 });
  const w = s.works(0)[0];
  s.complete(w);
  const u = s.add(0, 'archer', { x: -140, z: -70 }), ids = [u.id];
  s.order(0, { t:'man', ids, id:w.id });
  s.run(8);
  const farm = s.add(1, 'farm', { x: u.x, z: u.z + 14 });
  s.order(0, { t:'stance', ids, stance:'fury' });
  s.run(.6);
  assert.equal(u.target?.id, farm.id);
  const move = { t:'move', ids, x:-90, z:-60 } as const;
  s.order(0, move);
  s.order(0, { t:'stop', ids });
  s.run(1);
  assert.ok(s.view(0).units.find(q => q.id === u.id)?.high);
  assert.equal(u.target?.id, undefined);
  s.run(1);
  assert.equal(u.target?.id, farm.id);
  s.order(0, move);
  s.run(16);
  assert.ok(dist(u, move) < 2);
});
