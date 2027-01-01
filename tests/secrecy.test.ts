import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../shared/bot.ts';
import { CFG } from '../shared/config.ts';
import { CASTLES, HAMLETS, FIELDS, H, HOMES, SITES, W, dist } from '../shared/map.ts';
import { Siege } from '../shared/siege.ts';
import { Sim, WILD, maxHp } from '../shared/sim.ts';
import type { Deed } from '../shared/deeds.ts';
import { TRAIL } from '../shared/trail.ts';
import type { Side, Snapshot } from '../shared/types.ts';

const TOP = ['time', 'side', 'folk', 'standing', 'people', 'free', 'stock', 'queue', 'towers', 'weather', 'units', 'mates', 'out', 'foes', 'hamlets', 'forests', 'prints', 'events', 'zone', 'chests', 'shrines', 'boon', 'castle', 'castles', 'limit'].sort();
const PUBLIC: Record<string, string[]> = {
  blast: ['x', 'z'], wind: ['x', 'z', 'fx', 'fz', 'kind', 't', 'side'], hit: ['x', 'z', 'fx', 'fz', 'kind', 'n', 'side', 'king'], built: ['x', 'z', 'level', 'kind'], fort: ['level'], trap: ['x', 'z'], chest: ['x', 'z', 'gift', 'n'], boon: ['kind', 'mine', 'side'], fallen: ['side'], vet: ['x', 'z', 'role'], weather: ['kind'], slain: ['x', 'z', 'mine', 'role', 'side'], found: ['x', 'z'], alarm: ['x', 'z', 'king'], gain: ['x', 'z', 'n', 'kind', 'loot'], tree: ['x', 'z', 'forest'],
  raid: ['hamlet'], captured: ['hamlet', 'side'], spawn: ['role'], zone: ['stage'], zoneLoss: ['role'], denied: ['why'],
};

/** Checks one message against the full truth. */
function check(sim: Sim, side: Side, s: Snapshot) {
  assert.deepEqual(Object.keys(s).sort(), TOP);
  const truth = sim.units.filter((u) => u.alive && !sim.friend(u.side, side) && !['tower', 'wall', 'trap'].includes(u.role));
  assert.equal(s.stock.food, Math.floor(sim.stock[side].food));
  for (const u of s.units) assert.ok(sim.units.some((v) => v.id === u.id && v.side === side), 'own list holds own units only');
  for (const f of s.foes) {
    assert.ok(Object.keys(f).every((k) => ['id', 'side', 'x', 'z', 'mode', 'masked', 'load', 'role', 'hp', 'vet'].includes(k)), `foe fields: ${Object.keys(f)}`);
    const same = truth.filter((v) => dist(v, f) < 0.02), u = same.find((v) => sim.knows(side, v) === ('role' in f)) ?? same[0];
    assert.ok(u, 'a visible foe exists'); assert.ok(sim.sees(side, u) || sim.blessed(side, 'sight'), 'and stands in sight');
    assert.equal('role' in f, sim.knows(side, u), 'role is present only without a hood'); assert.equal('hp' in f, 'role' in f); assert.equal(f.masked, !('role' in f));
    assert.notEqual(f.id, String(u.id));
  }
  for (const f of s.mates) assert.ok(f.side !== side && sim.friend(f.side, side), 'only allies are shown openly');
  for (const t of s.towers) if (t.side !== side) { assert.equal(t.id, null); assert.ok(sim.sees(side, t)); if (t.kind === 'trap') assert.ok(sim.units.some((u) => u.alive && sim.friend(u.side, side) && u.role === 'thief' && dist(u, t) < 9.1 || sim.friend(t.side, side)), 'pits stay secret'); }
  for (const c of s.chests) assert.ok(sim.sees(side, c));
  s.castles.forEach((c, q) => { if (c !== null) assert.ok(sim.sees(side, HOMES[q])); });
  for (const p of s.prints) assert.deepEqual(Object.keys(p).sort(), ['a', 'age', 'king', 'x', 'z']);
  for (const h of s.hamlets) { assert.deepEqual(Object.keys(h).sort(), ['flag', 'owner', 'visible']); if (h.flag) { assert.ok(h.visible); assert.deepEqual(Object.keys(h.flag).sort(), ['k', 'paused', 'side']); } }
  for (const e of s.events) assert.deepEqual(Object.keys(e).filter((k) => k !== 'e').sort(), [...PUBLIC[e.e]].sort(), e.e);
}

test('no message of a full match leaks a secret', () => {
  for (const seed of [1, 2, 3]) {
    let a = seed; const rnd = () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; };
    const sim = new Sim(seed), bots = [new Bot(0, 'normal', rnd), new Bot(1, 'normal', rnd)];
    assert.deepEqual(sim.levels, ['even', 'even']); let checked = 0;
    while (!sim.over) {
      sim.step(); if (sim.over) break;
      const views = ([0, 1] as Side[]).map((s) => { const v = sim.view(s); check(sim, s, v); assert.equal(v.folk.length + v.standing.length + v.people + v.free, 0); checked++; return v; });
      ([0, 1] as Side[]).forEach((s) => { for (const o of bots[s].think(views[s])) sim.order(s, o); });
    }
    assert.ok(checked > 500);
  }
});

test('four players, two teams: allies share their eyes, rivals learn nothing they should not', () => {
  let a = 5; const rnd = () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; }, teams = [0, 0, 1, 1], sim = new Sim(5, undefined, ['even', 'even', 'even', 'even'], teams), bots = teams.map((_, s) => new Bot(s as Side, 'normal', rnd, teams)); let fell = 0, both = 0;
  assert.equal(sim.map, 'glen');
  while (!sim.over) {
    sim.step(); if (sim.over) break;
    for (const s of sim.sides) { const v = sim.view(s); if (!sim.out[s]) check(sim, s, v); if (v.mates.length) both++; fell += v.events.filter((e) => e.e === 'fallen').length; if (!sim.out[s]) for (const o of bots[s].think(v)) sim.order(s, o); }
  }
  assert.ok(both > 500); assert.ok(sim.over.winner === null || [0, 1].includes(sim.over.winner)); assert.equal(sim.over.paths.length, 4); void fell;
});

test('a rival gets a new name after leaving sight', () => {
  const s = new Sim(9, ['king']), eye = s.add(0, 'peasant', { x: 0, z: -44 }), foe = s.add(1, 'thief', { x: 8, z: -44 });
  s.step(); const first = s.view(0).foes[0].id;
  foe.x = 60; foe.z = 5; s.step(); assert.equal(s.view(0).foes.length, 0);
  foe.x = 8; foe.z = -30; s.step(); const second = s.view(0).foes[0].id;
  assert.notEqual(first, second); assert.ok(eye.alive);
});

test('a king at work looks exactly like a peasant at work', () => {
  for (const site of [1, FIELDS.length + 2]) {
    const see = (role: 'king' | 'peasant') => {
      const q = SITES[site], s = new Sim(4, ['king']), u = role === 'king' ? s.king(0) : s.add(0, role, q); u.x = q.x + 2; u.z = q.z; u.id = 50; s.add(1, 'peasant', { x: q.x + 12, z: q.z + 6 });
      s.order(0, { t: 'gather', ids: [50], site }); const out = []; for (let i = 0; i < 90; i++) { s.step(); const v = s.view(1); out.push(v.foes.map(({ id: _, ...f }) => f), v.events, v.prints); } return out;
    };
    assert.ok(/"load":"(food|wood)"/.test(JSON.stringify(see('king')))); assert.deepEqual(see('king'), see('peasant'));
  }
});

test('a handicap is the same for a king and a peasant under the hood', () => {
  const q = SITES[1], see = (role: 'king' | 'peasant') => { const s = new Sim(4, ['king'], ['light', 'heavy']), u = role === 'king' ? s.king(0) : s.add(0, role, q); u.x = q.x + 2; u.z = q.z; u.id = 50; s.add(1, 'peasant', { x: q.x + 12, z: q.z + 6 }); s.order(0, { t: 'gather', ids: [50], site: 1 }); const out = []; for (let i = 0; i < 90; i++) { s.step(); const v = s.view(1); out.push(v.foes.map(({ id: _, ...f }) => f), v.events, v.prints); } return out; };
  assert.deepEqual(see('king'), see('peasant'));
});

test('golden tracks never show who is walking in plain sight', () => {
  const s = new Sim(4, ['king']), k = s.king(0); k.x = -8; k.z = -44; s.add(1, 'peasant', { x: 0, z: -40 }); s.step(); s.order(0, { t: 'move', ids: [k.id], x: 8, z: -44 });
  for (let i = 0; i < 40; i++) { s.step(); assert.equal(s.view(1).prints.length, 0); }
});

test('a false crown is identical to a real one on the wire', () => {
  const see = (role: 'king' | 'peasant') => {
    const s = new Sim(4, ['king']), u = role === 'king' ? s.king(0) : s.add(0, role, { x: -10, z: -44 }); u.x = -10; u.z = -44; s.stock[0].wood = 50; if (role === 'peasant') s.order(0, { t: 'crown', id: u.id });
    s.order(0, { t: 'move', ids: [u.id], x: 30, z: -44 }); for (let i = 0; i < 90; i++) s.step(); u.x = 60; u.z = -20; const eye = s.add(1, 'peasant', { x: 0, z: -40 }); s.step(); assert.ok(eye); return s.view(1).prints;
  };
  assert.ok(see('king').length > 2); assert.deepEqual(see('king'), see('peasant'));
});

test('falling fire is told only to those who see the spot, and only as a place', () => {
  const s = new Sim(4, ['king']), w = s.add(0, 'witch', { x: -8, z: -44 }), t = s.add(1, 'knight', { x: 0, z: -44 }); s.order(0, { t: 'attack', ids: [w.id], target: s.view(0).foes[0]?.id ?? t.id }); let seen = 0;
  for (let i = 0; i < 120; i++) { s.step(); for (const side of [0, 1] as const) for (const e of s.view(side).events) if (e.e === 'blast') { seen++; assert.deepEqual(Object.keys(e).sort(), ['e', 'x', 'z']); assert.ok(s.sees(side, e)); } }
  assert.ok(seen > 0);
});

test('the hooded mode has no dachshunds on the wire, and the stronghold shows a rival only what is in sight', () => {
  const s = new Sim(4, ['king']); s.step(); for (const side of [0, 1] as const) assert.ok(!/"dogs"|"pups"|"pack"/.test(JSON.stringify(s.view(side))));
  const q = new Siege(5, ['king']), h = HOMES[0]; q.stock[0] = { food: 500, wood: 500, bread: 50, stone: 50 }; q.order(0, { t: 'build', what: 'playground', ids: [], x: h.x + 14, z: h.z + 14 }); for (const u of q.works(0)) { u.built = 1; u.hp = maxHp(u); }
  const far = q.king(0); for (let i = 0; i < 200; i++) q.step(); assert.ok(!/playground|"dog"|"pups"/.test(JSON.stringify(q.view(1))), 'nobody of the red side is near');
  const foe = q.add(1, 'knight', { x: far.x + 3, z: far.z }); q.order(1, { t: 'attack', ids: [foe.id], target: 'x' }); let out = 0, seen = 0, late = 0;
  for (let i = 0; i < 400; i++) { q.step(); const mine = q.view(0).dogs ?? [], theirs = q.view(1); out = Math.max(out, mine.length); assert.equal(theirs.dogs?.length ?? 0, 0, 'a rival gets no list of its own'); for (const f of theirs.foes) if (f.role === 'dog') { seen++; if (q.sees(1, f)) late = 0; else assert.ok(++late <= 4, 'people are looked up every other step, so sight lags by one at most'); } for (const e of theirs.events) if (e.e === 'pack') assert.deepEqual(Object.keys(e).sort(), ['e', 'now', 'side']); }
  assert.ok(out > 0, 'the dachshunds came out'); assert.ok(seen > 0, 'and whoever fights them sees them');
});

test('how soldiers were told to behave is known to their own player only, and nobody can change it for others', () => {
  const s = new Siege(3), u = s.add(0, 'knight', { x: -60, z: -20 }), r = s.add(0, 'ram', { x: -60, z: -15 }), e = s.add(1, 'knight', { x: -50, z: -20 }); s.order(1, { t: 'stance', ids: [u.id], stance: 'hold' }); s.order(0, { t: 'stance', ids: [u.id, r.id, e.id], stance: 'fury' }); s.step();
  const mine = s.view(0).units; assert.equal(mine.find((q) => q.id === u.id)!.stance, 'fury'); assert.equal(mine.find((q) => q.id === r.id)!.stance, undefined); assert.equal(s.view(1).units.find((q) => q.id === e.id)!.stance, undefined); assert.ok(s.view(1).foes.length); assert.ok(!JSON.stringify(s.view(1)).includes('stance'));
});

test('routes and rally points are private, pings reach only current allies at a limited rate', () => {
  const s = new Siege(17,['king','knight'],['even','even','even'],[0,0,1]);
  const ids = s.view(0).units.map(q => q.id);
  s.order(0,{t:'patrol',ids,x:0,z:0});
  const b = s.add(0,'barracks',HOMES[0]); b.built = 1;
  s.order(0,{t:'rally',point:{x:3,z:4}});
  for(let i=0;i<10;i++) s.order(0,{t:'ping',x:12,z:47});
  const [own,friend,foe] = s.sides.map(side=>s.view(side));
  assert.ok(own.rally && own.units.some(q=>q.route && q.patrol));
  assert.equal(friend.events.filter(e=>e.e==='ping').length,1);
  assert.ok(!foe.events.some(e=>e.e==='ping'));
  for (const v of [friend,foe]) {
    assert.ok(!v.rally && !v.units.some(q=>q.route));
    assert.ok([...v.foes,...v.mates].every(q=>!('route' in q) && !('patrol' in q)));
  }
});

test('a siege hit cannot locate an unseen engine, nor does fire disclose a hidden farm', () => {
  const s = new Siege(17,['king'],['even','even','even'],[0,1,2]);
  const gun=s.add(0,'catapult',{x:-24,z:-82}), farm=s.add(1,'farm',{x:-24,z:-60});
  farm.built=1; farm.hp=150; farm.hurt=0;
  // A scout can see the target. Its owner is not close enough to see the gun.
  s.add(0,'knight',{x:-26,z:-64});
  for(let i=0;i<5;i++) s.step();
  const t=s.view(0).towers.find(t=>t.side===1)!;
  s.order(0,{t:'attack',ids:[gun.id],target:t.key});
  for(let i=0;i<24;i++) s.step();
  const defender=s.view(1), other=s.view(2);
  assert.ok(defender.towers.some(q=>q.burning));
  assert.ok(!other.towers.some(q=>q.burning));
  assert.ok(!defender.foes.some(u=>u.role==='catapult'));
  assert.ok(!defender.events.some(e=>e.e==='wind' && e.kind==='stone'));
  assert.ok(defender.events.some(e=>e.e==='hit' && e.kind==='stone'));
  assert.ok(defender.events.every(e=>e.e!=='hit' || e.kind!=='stone' || (e.x===e.fx && e.z===e.fz)));
  assert.ok(!other.events.some(e=>e.e==='hit' && e.kind==='stone'));
});

test('a catapult crew sees the wall it hit collapse, a third kingdom does not', () => {
  const s = new Siege(17,['king'],['even','even','even'],[0,1,2],'crown');
  const gun=s.add(0,'catapult',{x:-44,z:-60}), wall=s.add(1,'wall',{x:-24,z:-60});
  wall.built=1; wall.hp=50; wall.hurt=0;
  for(let i=0;i<5;i++) s.step();
  const target=s.view(0).towers.find(t=>t.side===1)!.key;
  s.order(0,{t:'attack',ids:[gun.id],target});
  for(let i=0;i<25;i++) s.step();
  for (const side of s.sides)
    assert.equal(s.view(side).events.some(e=>e.e==='slain' && e.role==='wall'),side!==2);
});

test('iron, arms and the state of a smithy stay with their owner', () => {
  const s = new Siege(3), c = CASTLES[0]; s.stock[0] = { food: 300, wood: 300, bread: 50, iron: 77, arms: CFG.siege.plenty + 3 }; s.stock[1] = { food: 300, wood: 300, bread: 50, iron: 0, arms: 0 };
  s.order(0, { t: 'build', what: 'smithy', ids: [], x: c.x, z: c.z + 28 }); const m = s.works(0)[0]; m.built = 1; const spy = s.add(1, 'knight', { x: m.x + 10, z: m.z }); spy.tough = 100; spy.hp *= 100; for (let i = 0; i < 25 * CFG.tick; i++) s.step();
  const own = s.view(0).towers.find((t) => t.kind === 'smithy')!, foe = s.view(1).towers.find((t) => t.kind === 'smithy'); assert.equal(own.full, true); assert.ok(foe, 'the rival sees the building'); assert.equal(foe.full, undefined); assert.equal(foe.lack, undefined); assert.equal(foe.crew, undefined); assert.equal(foe.shift,undefined); assert.ok(own.shift && own.shift.work===0);
  s.stock[0].arms = 0; s.stock[0].iron = 0; for (let i = 0; i < 25 * CFG.tick; i++) s.step(); assert.equal(s.view(0).towers.find((t) => t.kind === 'smithy')!.lack, 'iron'); const seen = s.view(1).towers.find((t) => t.kind === 'smithy')!; assert.equal(seen.lack, undefined);
  assert.equal(s.view(1).stock.iron, Math.floor(s.stock[1].iron!)); assert.equal(s.view(1).stock.arms, Math.floor(s.stock[1].arms!)); assert.ok(!('flow' in s.view(1)) || s.view(1).flow!.arms === 0);
});

test('ultimatums and tribute stay between the two rulers, even with an ally watching',()=>{
  const s=new Siege(2,['king'],['even','even','even','even'],[0,1,1,2]);
  s.owners[0]=1;s.stock[1].wood=100;
  for(let i=0;i<CFG.siege.diplomacy.pressure;i++) s.add(0,'knight',HAMLETS[0]);
  const before=s.view(0).foes;
  s.order(0,{t:'propose',to:1,terms:{kind:'demand',hamlet:0}});
  for(const q of [2,3] as const) {
    const v=s.view(q);
    assert.deepEqual(v.offers,[]);assert.equal(v.proposalWait,undefined);
    assert.ok(!v.events.some(e=>e.e==='offer'));
  }
  const offer=s.view(1).offers![0];
  if(offer.terms?.kind==='demand') offer.terms.hamlet=7;
  s.order(1,{t:'answer',id:offer.id,yes:true,tribute:true});
  assert.equal(s.view(0).accords?.length,1);
  assert.deepEqual(s.view(0).foes,before);
  for(const q of [2,3] as const) {
    const v=s.view(q);
    assert.equal(v.accords,undefined);assert.ok(!v.events.some(e=>e.e==='agreed'));
  }
});

test('the target of a joint attack never receives its invitation or countdown',()=>{
  const s=new Siege(2,['king'],['even','even','even'],[0,0,1]);
  for(let i=0;i<CFG.bots.negotiation.force;i++)s.add(0,'spear',CASTLES[0]);
  s.order(0,{t:'propose',to:1,terms:{kind:'joint',target:2}});
  assert.deepEqual(s.view(2).offers,[]);
  s.order(1,{t:'answer',id:s.view(1).offers![0].id,yes:true});
  assert.equal(s.view(1).accords![0].marchIn,CFG.siege.diplomacy.march);
  const target=s.view(2);
  assert.equal(target.accords,undefined);
  assert.ok(!target.events.some(e=>e.e==='offer'||e.e==='agreed'));
});

test('only the owner can see or change the pause state, even in an alliance',()=>{
  const s=new Siege(3,['king'],['even','even','even'],[0,0,2]);
  const b=s.add(0,'mill',CASTLES[0]);
  s.add(2,'knight',{x:b.x+6,z:b.z});
  for(let i=0;i<6;i++) s.step();
  const order={t:'production',id:b.id,all:true,paused:true} as const;
  s.order(0,order);
  for(const side of [1,2] as const) {
    const seen=s.view(side).towers.find(t=>t.kind==='mill');
    assert.ok(seen && seen.id===null);
    assert.ok(!('paused' in seen) && !('crew' in seen));
    s.order(side,{...order,paused:false});
  }
  assert.equal(s.view(0).towers.find(t=>t.id===b.id)?.paused,true);
});

test('taxes, rations, market limits and treasury belong to the viewer, even for allies',()=>{
  const s=new Siege(7,CFG.siege.start,['even','even','even'],[0,0,1],'crown');
  const b=s.add(0,'market',CASTLES[0]); b.built=1;
  s.stock[0].gold=777;
  s.order(0,{t:'policy',key:'tax',value:4});
  s.order(0,{t:'trade',good:'wood',buy:true});
  s.order(0,{t:'standing',good:'stone',buy:60,sell:null});
  const own=s.view(0);
  assert.deepEqual(own.deals,{stone:{buy:60,sell:null}});
  assert.equal(own.council!.tax,4);
  own.council!.tax=0;assert.equal(s.view(0).council!.tax,4);
  for(const side of [1,2] as const){
    const v=s.view(side);
    assert.equal(v.council!.tax,2);assert.deepEqual(v.deals,{});
    assert.equal(v.stock.gold,CFG.siege.civic.gold);
  }
  assert.equal(new Sim(1).view(0).council,undefined);
});

test('garden crops follow building visibility, each player previews only their own next planting', () => {
  const s = new Siege(294, ['king'], ['even','even','even'], [0,1,2], 'crown');
  const next = s.view(2).nextCrop;
  const a = s.add(0, 'orchard', {x:-26,z:-62});
  s.add(1, 'knight', {x:-26,z:-64});
  for (let i=0; i<5; i++) s.step();
  const scout = s.view(1).towers.find(t => t.kind === 'orchard');
  assert.ok(a.crop && scout);
  assert.equal(scout.crop, a.crop);
  assert.equal(scout.id, null);
  const far = s.view(2);
  assert.ok(!far.towers.some(t=>t.crop));
  assert.equal(far.nextCrop,next);
  assert.ok(!('gardenSeeds' in far));
});

test('equipment on a visible soldier, reserves and queued kits stay private',()=>{
  const s=new Siege(7);
  const u=s.add(0,'archer',HOMES[1]);
  u.kit='bows';
  for(let i=0;i<5;i++)s.step();
  s.stock[0].bows=3;
  s.queue[0].push({role:'archer',kit:'bows',left:3});
  const owner=s.view(0), rival=s.view(1);
  assert.equal(owner.units.find(a=>a.id===u.id)?.kit,'bows');
  assert.equal(owner.queue[0].kit,'bows');
  assert.equal(owner.stock.bows,3);
  const visible=rival.foes.find(a=>a.role==='archer');
  assert.ok(visible);
  assert.equal('kit' in visible,false);
  assert.equal(rival.stock.bows,0);
  assert.equal(rival.queue.length,0);
});

test('the bell of the ship tells one place at one moment and nothing else about a hidden king',()=>{
  const s=new Siege(7,['king'],['even','even','even'],[0,1,2]), k=s.king(1); s.n=CFG.siege.ship.start*CFG.tick;
  // The far rim, out of sight of everybody.
  const rim=[]; for(let x=-W/2+20;x<W/2;x+=10) rim.push({x,z:-H/2+20},{x,z:H/2-20});
  const p=rim.sort((a,b)=>Math.min(...CASTLES.map(c=>dist(b,c)))-Math.min(...CASTLES.map(c=>dist(a,c))))[0]; Object.assign(k,p,{path:[]});
  let rung=0;
  for(let i=0;i<CFG.siege.ship.lap*CFG.tick;i++) {
    s.step();
    for(const q of [0,2] as Side[]) {
      const v=s.view(q);
      assert.ok(!v.foes.some(f=>f.role==='king' && f.side===1),'he stays out of sight');
      for(const e of v.events) if(e.e==='bell') { rung++; assert.deepEqual(Object.keys(e).sort(),['e','side','x','z']); assert.equal(e.side,1); }
    }
  }
  assert.equal(rung,2,'once for each rival');
});

test('plans, rubble, queue ids and deployment direction belong only to the issuing side',()=>{
  class Loss extends Siege { destroy() { this.kill(this.works(0)[0]); } }
  const s=new Loss(5);
  const fallen=s.add(0,'tower',{x:-104,z:-84});
  fallen.hp=0; s.destroy();
  assert.ok(s.view(0).sites?.[0].ruin);
  assert.equal(s.view(1).sites,undefined);
  s.stock[0].wood=0;
  s.order(0,{t:'build',ids:[],what:'barracks',x:-122,z:-84,plan:true});
  const u=s.view(0).units.find(q=>q.role==='knight')!;
  s.order(0,{t:'move',ids:[u.id],x:-108,z:-84,formation:{angle:1,files:1}});
  s.queue[0].push({id:1234,role:'spear',left:5,paid:{wood:6}});
  const a=s.view(0),b=s.view(1);
  assert.equal(a.sites?.length,2);
  assert.equal(a.units.find(q=>q.id===u.id)?.facing,1);
  assert.deepEqual(a.queue[0],{role:'spear',id:1234,left:5});
  assert.equal(b.sites,undefined);
  assert.equal(b.queue.length,0);
  assert.ok(b.foes.every(q=>!('facing' in q)));
});

test('only the buyer receives the amounts still needed for a purchase', () => {
  const s = new Siege(1, ['king']);
  const cost = CFG.siege.civic.upgrades[0];
  Object.assign(s.stock[0], { wood: cost.wood! - 9.5, stone: cost.stone! - 4, gold: cost.gold! });
  const before = { ...s.stock[0] };
  s.order(0, { t: 'fort' });
  const denial = s.view(0).events.find(e => e.e === 'denied');
  assert.deepEqual(denial?.missing, { wood: 10, stone: 4 });
  assert.deepEqual(s.stock[0], before);
  assert.ok(!s.view(1).events.some(e => e.e === 'denied'));
});

test('the last opponent met on a march stays private to the simulation', () => {
  const s = new Siege(2, ['king']);
  const a = s.add(0, 'knight', { x: -4, z: -90 }), b = s.add(1, 'knight', { x: 4, z: -90 });
  for (const u of [a, b]) s.order(u.side, { t: 'move', ids: [u.id], x: -u.x, z: u.z });
  for (let i = 0; i < 2 * CFG.tick && !a.passed; i++) s.step();
  assert.equal(a.passed, b.id);
  for (const side of [0, 1] as const) {
    const view = s.view(side);
    assert.ok(view.foes.some(u => u.role === 'knight'));
    for (const u of [...view.units, ...view.foes]) assert.ok(!('passed' in u));
  }
});

test('a visible sentry never reveals an escort id or a defence point',()=>{
  const s=new Siege(3,['king']), p={x:-60,z:-20};
  const u=s.add(0,'spear',p), gun=s.add(0,'catapult',p);
  s.add(1,'archer',{x:-50,z:-20});
  s.order(0,{t:'escort',ids:[u.id],id:gun.id});
  for(let i=0;i<5;i++) s.step();
  assert.ok(s.view(0).units.some(q=>q.duty?.escort===gun.id));
  const foes=s.view(1).foes;
  assert.ok(foes.length);
  assert.ok(foes.every(q=>!('duty' in q)));
});

test('enemy charters, roads, exact victories and wagon loads stay private',()=>{
  const s=new Siege(12,['king']), {x,z}=CASTLES[0];
  s.stock[0].wood=100;
  s.order(0,{t:'road',x,z,bx:x+8,bz:z});
  s.forts[0]=1;
  s.order(0,{t:'charter',kind:'forge'});
  const u=s.add(0,'knight',{x,z});u.kills=6;
  s.add(1,'archer',{x:x+4,z});
  s.step();
  const a=s.view(0),b=s.view(1);
  assert.equal(a.roads?.length,1);
  assert.equal(a.units.find(q=>q.id===u.id)?.victories,6);
  assert.equal(b.kingdom,undefined);
  assert.deepEqual(b.roads,[]);
  assert.ok(b.foes.length);
  assert.ok(b.foes.every(q=>!('victories' in q || 'wagon' in q)));
});

test('camp type is public but an unseen expedition and its progress are private',()=>{
  const s=new Siege(3,['king']), p=s.view(0).camps![0];
  for(let i=0;i<CFG.siege.logistics.party;i++)s.add(0,'spear',p);
  for(let i=0;i<3*CFG.tick;i++)s.step();
  assert.ok(s.view(0).camps![0].progress);
  assert.deepEqual(s.view(1).camps![0],{x:p.x,z:p.z,kind:p.kind});
});

test('loot and a bucket run reveal no remote building, casualty or inventory',()=>{
  class Raid extends Siege {
    strikeAtHome() {
      const p=CASTLES[1];
      const by=this.add(0,'archer',CASTLES[0]);
      const shop=this.add(0,'bowyer',CASTLES[0]);
      shop.level=shop.built=1;
      const q=this.add(1,'peasant',{x:p.x,z:p.z+24});
      q.load='iron'; q.amount=5;
      const house=this.add(1,'hut',{x:p.x+10,z:p.z+24});
      const well=this.add(1,'well',{x:p.x-16,z:p.z+24});
      well.built=house.built=1; house.hp=maxHp(house)*.5;
      this.step();
      this.hits.push({by,from:by,to:q,kind:'arrow',dmg:100},{by,from:by,to:house,kind:'arrow',dmg:1});
      this.resolve();
    }
  }
  const s=new Raid(5,['king'],['even','even','even'],[0,1,2],'crown');
  s.strikeAtHome();
  const shot=s.view(1).events.find(e=>e.e==='hit' && e.flaming);
  assert.ok(shot?.e==='hit' && shot.fx===shot.x && shot.fz===shot.z);
  assert.ok(!s.view(2).events.some(e=>e.e==='hit' && e.flaming));
  for(let i=0;i<6;i++)s.step();
  assert.ok(s.view(1).spoils?.length);
  assert.ok(s.view(1).buckets?.length);
  assert.equal(s.view(2).spoils,undefined);
  assert.equal(s.view(2).buckets,undefined);
  assert.equal(s.view(2).events.some(e=>e.e==='hit' && e.flaming),false);
});

test('only an observer of a loaded cart sees the horse, never the quantity',()=>{
  const s=new Siege(7,['king','peasant'],['even','even','even'],[0,1,2],'crown');
  const cart=s.units.find(u=>u.side===1 && u.role==='peasant')!;
  s.add(0,'archer',{x:cart.x+8,z:cart.z});
  s.step(); s.step();
  Object.assign(cart,{load:'iron',amount:7});
  const visible=s.view(0).foes.find(f=>f.wagon);
  assert.ok(visible && visible.role==='peasant' && !('amount' in visible));
  assert.ok(!s.view(2).foes.some(f=>f.wagon));
  cart.load=null;
  assert.ok(!s.view(0).foes.some(f=>f.wagon));
});

test('the goal of a skirmish tells everybody the same few numbers, and beasts of the night still have to be seen', () => {
  const FIELDS_OF = { night: ['beasts', 'left', 'next', 'of', 't', 'wave', 'waves'], march: ['bands', 'left', 'of', 't'], fair: ['craze', 'goal', 'gold', 'left', 't', 'times'], bells: ['goal', 'held', 'left', 'song', 't'] }, EVENT: Record<string, string[]> = { horde: ['come', 'e', 'road', 'wave', 'x', 'z'], band: ['e', 'n', 'x', 'z'], craze: ['e', 'good'], toll: ['e', 'gain'] };
  assert.ok(!('deed' in new Siege(5, ['king'], ['even', 'even'], [0, 1], 'realm').view(0)), 'an ordinary match has no goal of its own');
  for (const q of TRAIL.filter((v) => v.deed)) {
    const teams = [0, ...(q.allies ?? []).map(() => 0), ...q.foes.map(() => 1)], deed = structuredClone(q.deed!.normal) as Deed, s = new Siege(5, ['king'], teams.map(() => 'even' as const), teams, q.map); if (deed.t === 'night') (deed.waves as unknown as number[][])[0][0] = 5;
    s.pledge(deed); let heard = 0, hidden = 0;
    for (let i = 0; i < 1000 && !s.over; i++) {
      s.step(); const views = s.sides.map((side) => s.view(side)); for (const v of views) { assert.deepEqual(v.deed, views[0].deed); assert.deepEqual(Object.keys(v.deed!).sort(), FIELDS_OF[deed.t]); assert.ok(Number.isFinite(v.armistice ?? 0)); }
      for (const [side, v] of views.entries()) for (const e of v.events) if (e.e in EVENT) { heard++; assert.deepEqual(Object.keys(e).sort(), EVENT[e.e]); if (e.e === 'horde' || e.e === 'band') assert.equal(side, 0); }
      for (const u of s.units) if (u.alive && u.side === WILD && u.role === 'wolf' && !s.sees(0, u)) { hidden++; assert.ok(!views[0].foes.some((f) => f.role === 'wolf' && dist(f, u) < 0.02)); }
    }
    if (deed.t !== 'march') assert.ok(heard > 0, deed.t); if (deed.t === 'night') assert.ok(hidden > 0);
  }
});
