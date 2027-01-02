import { CFG } from '../shared/config.ts';
import { Warlord } from '../shared/warlord.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CASTLES, HAMLETS, HOMES, ROADS, choice, dist, mound, useMap } from '../shared/map.ts';
import { blocked, findPath } from '../shared/path.ts';
import { campsites } from '../shared/frontier.ts';
import { Siege } from '../shared/siege.ts';
import type { P } from '../shared/types.ts';

test('Eagle Nests has a complete saddle and two continuous flank approaches on each plateau',()=>{
  useMap('eagles');
  assert.ok(choice(2).includes('eagles') && !choice(3).includes('eagles'));
  assert.equal(ROADS.length,9);
  for(const c of CASTLES)assert.equal(mound(c),22);
  assert.equal(mound({x:0,z:0}),0);
  for(const k of [-1,1]){
    const road=mound({x:-50*k,z:0});
    for(const z of [-21,24])assert.ok(mound({x:-50*k,z:z*k})>road+7,'high walls flanking the saddle');
    assert.ok(blocked({x:-96*k,z:40*k}),'spring');
    assert.ok(blocked({x:-79*k,z:57*k}),'plunge pool');
    assert.ok(blocked({x:-208*k,z:0}),'cliff');
  }
  for(const road of ROADS)for(let i=1;i<road.length;i++){
    const a=road[i-1],b=road[i],steps=Math.ceil(dist(a,b)*2);
    for(let n=0;n<=steps;n++){
      const p={x:a.x+(b.x-a.x)*n/steps,z:a.z+(b.z-a.z)*n/steps};
      assert.ok(!blocked(p),JSON.stringify(p));
    }
  }
  // A column of siege engines needs more than a walkable centre line.
  for(let x=-100;x<=100;x+=.5)for(const z of [-7,7])assert.ok(!blocked({x,z}), JSON.stringify({x,z}));
  const camps=campsites();
  assert.equal(camps.length,2);
  for(const home of HOMES)for(const p of [...HAMLETS,...camps]){
    const end=findPath(home,p).at(-1);
    assert.ok(end && dist(end,p)<1);
  }
});

class March extends Siege {
  travel(role:'archer'|'catapult'|'knight'|'templar'|'ram',from:P,to:P) {
    const u=this.add(0,role,from);
    u.path=[to];
    return this.walk(u,1);
  }
}
test('heavy troops lose speed climbing, light troops can flank at normal speed',()=>{
  const s=new March(1,['king'],['even','even'],[0,1],'eagles');
  const p={x:-38,z:0},down={x:-26,z:0},up={x:-50,z:0};
  for(const role of ['knight','templar','ram','catapult'] as const){
    const climb=s.travel(role,p,up),descend=s.travel(role,p,down);
    assert.ok(climb>0 && climb<descend,role);
  }
  assert.equal(s.travel('archer',p,up),s.travel('archer',p,down));
});

test('both Eagle Nests bots open toward their own mirrored forest and approach', () => {
  const s = new Siege(4, CFG.siege.start, ['even','even'], [0,1], 'eagles');
  const sides = [0,1] as const;
  const bots = sides.map(i => new Warlord(i, 'hard', () => .5, [0,1], 'baron', 'eagles'));
  assert.ok(dist(HOMES[0], { x: -HOMES[1].x, z: -HOMES[1].z }) < .01);
  while (s.time < 100) {
    s.step();
    for (const i of sides) if (bots[i].due(s.time))
      for (const order of bots[i].think(s.view(i))) s.order(i, order);
  }
  for (const role of ['hut','barracks']) {
    const [a,b] = sides.map(i => s.works(i).find(u => u.role === role));
    assert.ok(a && b && dist(a, { x: -b.x, z: -b.z }) < .01, role);
  }
});

test('workers are redirected away from visible ledges on both sides of the saddle', () => {
  useMap('eagles');
  for (const k of [1, -1]) {
    const home = HOMES[k === 1 ? 0 : 1];
    for (const [x, z] of [[-73.5, -40.5], [-65.5, 40.5], [-33.5, 34.5]]) {
      const rock = { x: x * k, z: z * k };
      assert.ok(blocked(rock));
      const end = findPath(home, rock).at(-1);
      assert.ok(end && !blocked(end) && dist(end, rock) < 5);
    }
  }
});
