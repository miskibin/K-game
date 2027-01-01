import { works } from './houses.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../shared/config.ts';
import { findPath, HARD } from '../shared/path.ts';
import { CASTLES, dist } from '../shared/map.ts';
import { Siege, clash, course, fits, snap, steep, within } from '../shared/siege.ts';
import { Warlord, buildingPlan } from '../shared/warlord.ts';
import { rotation } from '../scripts/rotations.ts';

const hillside = {kind:'barracks', x:-58, z:-32};
function builder(side: 0|1, site=hillside) {
  const b = new Warlord(side,'normal',()=>0.5,[0,1],'baron','pass');
  b.restore({...b.checkpoint(),plan:[site]});
  return b;
}
const duel = () => new Siege(77, CFG.siege.start, ['even','even'], [0,1], 'pass');

test('both keeps can actually finish displaced barracks on Pass, without queuing a duplicate',()=>{
  for (const side of [0,1] as const) {
    const s=duel(), v=s.view(side), yard=CASTLES[side], sign=side===0?1:-1;
    const plot=snap('barracks',{x:yard.x+sign*hillside.x,z:yard.z+sign*hillside.z});
    assert.ok(steep(plot) && within(plot,side));
    const o=builder(side).think(v).find(works);
    assert.ok(o && o.what==='barracks');
    assert.ok(fits(snap(o.what,o)) && dist(o,plot)>0);
    s.order(side,o);
    const sites=s.works(side).filter(t=>t.role==='barracks');
    assert.equal(sites.length,1);
    assert.equal(s.view(side).stock.wood,v.stock.wood-CFG.siege.cost.barracks.wood);
    for(let i=0;i<120*CFG.tick && sites[0].built<1;i++) s.step();
    assert.equal(sites[0].built,1);
    assert.ok(!builder(side).think(s.view(side)).some(o=>o.t==='build' && o.what==='barracks'));
  }
});

test('a visible soldier blocks an alternative but cannot move the planned site on good ground',()=>{
  const s=duel(), v=s.view(0), alt=builder(0).think(v).find(works);
  assert.ok(alt);
  const foe={id:'foe',side:1,role:'knight',mode:'walk',masked:false,load:null,hp:1} as const;
  v.foes=[{...foe,x:alt.x,z:alt.z}];
  const next=builder(0).think(v).find(works);
  assert.ok(next && dist(next,alt)>=CFG.siege.foeGap);
  const site={kind:'barracks',x:18,z:20};
  const plot=snap('barracks',{x:CASTLES[0].x+site.x,z:CASTLES[0].z+site.z});
  assert.ok(fits(plot));
  v.foes=[{...foe,x:plot.x,z:plot.z}];
  const regular=builder(0,site).think(v).find(works);
  assert.ok(regular && dist(regular,plot)===0);
});

test('the fallback leaves room for future walls and refuses a completely besieged yard',()=>{
  const s=duel(), v=s.view(0), yard=CASTLES[0];
  const alt=builder(0).think(v).find(works);
  assert.ok(alt);
  const a={x:alt.x-8,z:alt.z}, b={x:alt.x+8,z:alt.z}, wall=course(a,b);
  assert.ok(wall.some(w=>clash(snap('barracks',alt),w)));
  const bot=builder(0);
  bot.restore({...bot.checkpoint(),plan:[hillside,{kind:'wall',a:[a.x-yard.x,a.z-yard.z],b:[b.x-yard.x,b.z-yard.z]}]});
  const next=bot.think(v).find(works);
  assert.ok(next && !wall.some(w=>clash(snap('barracks',next),w)));
  const {land,foeGap}=CFG.siege;
  for(let x=-land;x<=land;x+=foeGap) for(let z=-land;z<=land;z+=foeGap)
    v.foes.push({id:'f'+v.foes.length,side:1,x:yard.x+x,z:yard.z+z,role:'knight',mode:'walk',masked:false,load:null,hp:1});
  assert.ok(!builder(0).think(v).some(works));
});

test('crossed games put each commander and skill on every plan in every seat for the same seed',()=>{
  const teams=[0,1,2,3], r=rotation(teams,'crown',true,['baron','hrabina','gromislaw','baron'],['easy','normal','hard','hard']);
  assert.equal(r.block,16);
  const games=Array.from({length:r.block},(_,i)=>r.trial(i,111));
  for (const game of games) {
    assert.equal(game.g,111);
    assert.deepEqual([...game.styles].sort(),teams);
    for(const seat of [0,1,2,3] as const) {
      const bot=new Warlord(seat,game.levels[seat],()=>0.5,teams,game.lineup[seat],r.map,game.planSeed);
      assert.deepEqual(bot.checkpoint().plan,buildingPlan(game.styles[seat],game.lineup[seat],4,game.levels[seat]));
    }
    assert.deepEqual(game.lineup.map((l,i)=>l+'-'+game.levels[i]).sort(),['baron-easy','baron-hard','gromislaw-hard','hrabina-normal']);
  }
  for(const s of teams) assert.equal(new Set(games.map(t=>[t.styles[s],t.lineup[s],t.levels[s]].join())).size,16);
  assert.equal(r.trial(16,111).g,112);
});

test('duel rotation exchanges lords at fixed terrain seed and rejects incompatible setups',()=>{
  const r=rotation([0,1],'pass',false,['gromislaw','hrabina'],[]);
  assert.equal(r.block,2);
  assert.equal(r.trial(0,42).g,r.trial(1,42).g);
  assert.deepEqual(r.trial(1,42).lineup,['hrabina','gromislaw']);
  assert.throws(()=>rotation([0,1],'pass',true,[],[]));
  assert.throws(()=>rotation([0,1,2],'pass',false,[],[]));
  assert.throws(()=>rotation([0,0,1,1],'crown',false,[],[]));
});

test('hard rulers finish a gated perimeter and strengthen it using their own quarry stone', () => {
  const teams = [0,1,2,3], sim = new Siege(4, CFG.siege.start, teams.map(() => 'even'), teams, 'crown');
  let seed = 23;
  const bots = sim.sides.map(side => new Warlord(side, 'hard', () => (seed = seed * 16807 % 2147483647) / 2147483647,
    teams, 'baron', 'crown', 4));
  for (const bot of bots) bot.kin = sim.sides.slice();
  while (!sim.over && sim.time < 360) {
    sim.step();
    for (const side of sim.sides) if (!sim.out[side] && bots[side].due(sim.time)) {
      for (const o of bots[side].think(sim.view(side))) sim.order(side, o);
    }
  }
  for (const side of sim.sides) {
    const works = sim.works(side), label = 'castle ' + side;
    assert.ok(works.some(t => t.role === 'quarry' && t.built === 1), label);
    assert.ok(works.some(t => t.role === 'gate' && t.level === 1), label);
    assert.ok(works.some(t => t.role === 'wall' && t.level === 1), label);
    const keep = CASTLES[side], yard = { x: keep.x, z: keep.z + 8 };
    // Mark enemy walls as impassable to ask whether a route exists without a breach.
    const fence = sim['fence'].map(bits => bits & (1 << side) ? HARD : bits);
    const outside = {x: keep.x, z: keep.z + (keep.z > 0 ? -48 : 48)};
    assert.notDeepEqual(findPath(outside, yard, fence, HARD).at(-1), yard, label);
    assert.deepEqual(findPath(outside, yard, sim['fence'], 16 << side).at(-1), yard, label);
  }
});

test('older hard saves retain the rotated layout but gain its missing walls', () => {
  for (const style of [0,1,2,3] as const) {
    const bot = new Warlord(0, 'hard', () => .5, [0,1,2,3], 'baron', 'crown');
    const saved = bot.checkpoint();
    delete saved.kingdoms;
    saved.plan = buildingPlan(style, 'baron', 4);
    saved.tries = new Map([[12,4]]);
    bot.restore(saved);
    assert.deepEqual(bot.checkpoint().plan, buildingPlan(style, 'baron', 4, 'hard'));
    assert.deepEqual(bot.checkpoint().tries, new Map());
  }
});
