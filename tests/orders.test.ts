import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../shared/config.ts';
import { dist } from '../shared/map.ts';
import { Siege } from '../shared/siege.ts';
import { Sim } from '../shared/sim.ts';
import { parse } from '../shared/validate.ts';

function run(s: Siege, seconds: number) {
  for (let i=0; i<seconds*CFG.tick; i++) s.step();
}
const a = {x:-127,z:-60}, b = {x:-99,z:-60}, c = {x:-99,z:-87};

test('waypoints are bounded, ordered, survive save and stop cancels every remaining leg', () => {
  const s = new Siege(5,['king']), u = s.add(0,'knight',a), ids = [u.id];
  s.order(0,{t:'move',ids,...b});
  s.order(0,{t:'move',ids,...c,append:true});
  run(s,2);
  const loaded = new Siege(5,['king']); loaded.restore(structuredClone(s.checkpoint()));
  for (const w of [loaded,s]) {
    const unit = w.units.find(v => v.id === u.id)!;
    run(w,3.5); assert.ok(dist(unit,b)<6);
    run(w,8); assert.ok(dist(unit,c)<3);
    w.order(0,{t:'move',ids,...a});
    for (let i=0;i<80;i++) w.order(0,{t:'move',ids,...b,append:true});
    const route = () => w.view(0).units.find(q => q.id === u.id)?.route;
    assert.equal(route()?.length,CFG.siege.commands.waypoints);
    w.order(1,{t:'stop',ids}); assert.ok(route());
    w.order(0,{t:'stop',ids}); assert.equal(route(),undefined);
    run(w,5); assert.ok(dist(unit,c)<3);
  }
});

test('a patrol goes back and forth, ignores forged orders and never transfers to a new owner', () => {
  const s = new Siege(5,['king']), u = s.add(0,'knight',a), ids = [u.id,s.king(0).id];
  s.order(0,{t:'patrol',ids,...b});
  assert.equal(s.view(0).units.filter(q => q.patrol).length,1);
  run(s,5); assert.ok(dist(u,b)<4);
  s.order(1,{t:'move',ids,...c}); run(s,5); assert.ok(dist(u,a)<4);
  s.order(0,{t:'move',ids:[u.id],...c}); run(s,12); assert.ok(dist(u,c)<3);
  const m = new Siege(11,['king','knight'],['even','even','even'],[0,0,1]);
  m.order(0,{t:'patrol',ids:m.view(0).units.map(q=>q.id),...a});
  assert.ok(m.view(0).units.some(q=>q.route));
  m.order(0,{t:'betray'}); assert.ok(m.view(1).units.every(q=>!q.route));
});

test('a shared rally requires a finished barracks and clears on demolition', () => {
  const s = new Siege(5,['king','peasant']);
  s.order(0,{t:'build',ids:[],what:'barracks',x:-122,z:-80});
  s.order(0,{t:'rally',point:b}); assert.equal(s.view(0).rally,undefined);
  const site=s.works(0)[0];
  for (let i=0; i<30*CFG.tick && site.built<1; i++) s.step();
  assert.equal(site.built,1);
  s.order(0,{t:'rally',point:b});
  assert.deepEqual(s.view(0).rally,b);
  s.order(0,{t:'buy',role:'knight'}); run(s,18);
  assert.ok(dist(s.view(0).units.find(q=>q.role==='knight')!,b)<4);
  s.order(0,{t:'raze',id:s.works(0)[0].id}); assert.equal(s.view(0).rally,undefined);
});

test('invalid routes are rejected and siege-only commands do nothing among hoods', () => {
  for (const o of [{t:'rally',point:{x:1}},{t:'patrol',ids:[],...a},{t:'move',ids:[1],...b,append:1},{t:'ping',x:900,z:42}])
    assert.equal(parse(JSON.stringify({m:'order',o})),null);
  const s = new Sim(5), k = s.king(0), ids=[k.id];
  s.order(0,{t:'patrol',ids,...b}); s.order(0,{t:'move',ids,...a,append:true});
  assert.equal(k.goal,null);
});

test('after skirmishing a patrol resumes, and Shift turns a patrol into a finite route', () => {
  const s = new Siege(17,['king']), u = s.add(0,'knight',a);
  const foe = s.add(1,'knight',{x:b.x-8,z:b.z});
  foe.hp=1;foe.stance='hold';
  s.order(0,{t:'patrol',ids:[u.id],...b});run(s,10);
  assert.equal(foe.alive,false);assert.ok(s.view(0).units.find(q=>q.id===u.id)?.patrol);
  s.order(0,{t:'move',ids:[u.id],...c,append:true});
  run(s,22);assert.ok(dist(u,c)<3);
  assert.equal(s.view(0).units.find(q=>q.id===u.id)?.route,undefined);
});

test('out-of-map waypoints and pings have no effect on any stronghold map', () => {
  for (const map of ['realm','pass','balk'] as const) {
    const s = new Siege(5,['king'],['even','even'],[0,1],map);
    const k=s.king(0);
    s.order(0,{t:'move',ids:[k.id],x:480,z:480,append:true});
    s.order(0,{t:'ping',x:480,z:480});
    assert.equal(k.goal,null);assert.ok(!s.view(0).events.some(e=>e.e==='ping'));
  }
});

test('mixed patrols include new fighters, but Fury and patrol orders cannot turn siege gear into autonomous raiders', () => {
  const s = new Siege(17,['king']);
  const soldiers = (['rider','templar','spear'] as const).map(role => s.add(0,role,a));
  const engines = (['catapult','ram','ladder'] as const).map(role => s.add(0,role,a));
  const ids = [...soldiers,...engines].map(q => q.id);
  s.order(0,{t:'stance',ids,stance:'fury'});
  s.order(0,{t:'patrol',ids,...b});
  const v = s.view(0);
  for (const q of soldiers) {
    assert.equal(q.stance,'fury');
    assert.ok(v.units.find(u => u.id===q.id)?.patrol);
  }
  for (const q of engines) {
    assert.ok(!q.stance);
    assert.ok(!v.units.find(u => u.id===q.id)?.route);
  }
});
