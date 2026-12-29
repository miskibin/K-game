import { stores } from './houses.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CFG } from '../shared/config.ts';
import { choice, BRIDGES, CASTLES, FORESTS, bank, FIELDS, GRANARIES, ORES, ROCKS, HAMLETS, HOMES, HOUSES, MAP, PACKS, SITES, VILLAGE_R, HOUSE_OF, roadDist, H, W, biomeAt, borderAt, crag, dist, useMap, type Biome } from '../shared/map.ts';
import { blocked, findPath } from '../shared/path.ts';
import { parse } from '../shared/validate.ts';
import { Room } from '../shared/room.ts';
import { lift } from '../shared/relief.ts';
import { Siege, TOWN, beds, crowded, clash, course, diagonal, fits, onRock, siteOf, snap, standing, steep, uphill, worth } from '../shared/siege.ts';
import { Sim, maxHp, type Unit } from '../shared/sim.ts';
import { Warlord } from '../shared/warlord.ts';
import type { Land } from '../shared/types.ts';
import { Tension } from '../client/src/tension.ts';
import { KINDS_OF_GOODS } from '../shared/types.ts';
import type { Lord, Role, ServerMsg, Snapshot } from '../shared/types.ts';

const S = CFG.siege, world = (who: Role[] = ['king']) => { const s = new Siege(5, who); s.stock[0] = { food: 500, wood: 2000, gold: 30, bread: 200, arms: 20 }; return s; };
const run = (s: Sim, sec: number) => { for (let i = 0; i < sec * CFG.tick && !s.over; i++) s.step(); };
/** A yard around the blue keep, from (-164, -124) to (-104, -68). */
const ring = (s: Siege, ids: number[]) => { for (const [ax, az, bx, bz] of [[-164, -68, -104, -124], [-164, -68, -164, -124], [-164, -124, -104, -124]]) s.order(0, { t: 'wall', ids, ax, az, bx, bz }); };
const finish = (s: Siege) => { for (const u of s.works(0)) { u.built = 1; u.hp = maxHp(u); } };

test('the realm is fair, open and shows every kind of land', () => {
  useMap('realm'); const all = new Set<Biome>(); for (let x = -230; x < 230; x += 6) for (let z = -170; z < 170; z += 6) all.add(biomeAt({ x, z })); assert.equal(all.size, 7);
  for (const h of HAMLETS) assert.ok(findPath(HOMES[0], h).length, `no way to ${h.x},${h.z}`); for (const p of [...PACKS, ...GRANARIES]) assert.ok(dist(p, HOMES[0]) > 15); assert.ok(findPath(HOMES[0], HOMES[1]).length);
  for (let i = 0; i < 4; i++) { assert.ok(Math.abs(dist(HAMLETS[i], CASTLES[0]) - dist(HAMLETS[i + 4], CASTLES[1])) < 0.01); assert.ok(dist(SITES[siteOf(i)], HAMLETS[i]) < 50); assert.equal(SITES[siteOf(i)].kind, SITES[siteOf(i + 4)].kind); }
  let free = 0, n = 0; for (let x = -180; x <= -100; x += 4) for (let z = -136; z <= -56; z += 4) { n++; if (fits({ x, z, kind: 'tower', rot: 0 })) free++; } assert.ok(free / n > 0.75, `only ${free} of ${n} squares are free`);
});

test('matches on different lands run side by side', () => {
  const a = new Sim(3), b = new Siege(3); for (let i = 0; i < 80; i++) { a.step(); assert.equal(MAP, 'valley'); assert.equal(W, 384); b.step(); assert.equal(MAP, 'realm'); assert.equal(W, 480); }
  assert.equal(a.view(0).hamlets.length, 7); assert.equal(b.view(0).hamlets.length, 8); const alone = new Sim(3); run(alone, 8); assert.deepEqual(a.view(0).units, alone.view(0).units);
});

test('peasants put up walls on the grid, walls stop their owner and gates let him through', () => {
  const s = world(); ring(s, []); assert.equal(s.works(0).length, 58); assert.equal(s.stock[0].wood, 2000 - 58 * S.cost.wall.wood); for (let i = 0; i < 6; i++) s.add(0, 'peasant', { x: -122, z: -78 }).folk = TOWN; run(s, 75); assert.ok(s.works(0).every((w) => w.built === 1), `${s.works(0).filter((w) => w.built < 1).length} pieces left`); assert.ok(s.units.every((u) => u.folk !== TOWN || u.side || (u.x < -104 && u.z < -68 && u.z > -120)), 'nobody shuts himself out');
  const k = s.add(0, 'knight', { x: -120, z: -80 }), out = { x: -84, z: -80 }; s.order(0, { t: 'move', ids: [k.id], ...out }); run(s, 15); assert.ok(k.x < -104, 'walked through a wall');
  s.order(0, { t: 'build', what: 'gate', ids: [], x: -104, z: -82 }); finish(s); assert.equal(s.works(0).length, 58); s.order(0, { t: 'move', ids: [k.id], ...out }); run(s, 15); assert.ok(dist(k, out) < 2, `stopped at ${k.x},${k.z}`);
});

test('a site waits for its builder, stays a secret until then, and waits while rivals are close', () => {
  const s = world(), at = ROCKS.find((q) => q.x === 60)!; s.order(0, { t: 'build', what: 'quarry', ids: [], ...at }); const t = s.works(0)[0], wood = s.stock[0].wood; assert.ok(t, 'one may build beyond what one sees');
  // The rival stands where the test wants him.
  const foe = s.add(1, 'knight', at), stay = (x: number, n: number, until = () => false) => { for (let i = 0; i < n && !until(); i++) { foe.x = x; foe.z = at.z; foe.path = []; s.step(); } };
  stay(at.x + 34, 50); assert.equal(t.built, 0, 'nothing goes up by itself'); assert.ok(!s.view(1).towers.some((q) => q.side === 0), 'the rival learns nothing of a plan'); assert.ok(!s.sees(0, { x: at.x, z: at.z + 10 }), 'a plan has no eyes');
  const p = s.add(0, 'peasant', { x: at.x + 8, z: at.z }); p.folk = TOWN; p.hp = 9999; stay(at.x + 34, 120, () => t.built > 0.2); assert.ok(t.built > 0.2 && t.built < 1); stay(at.x + 34, 5); assert.ok(s.view(1).towers.some((q) => q.side === 0 && q.built < 1), 'the scaffold shows');
  stay(at.x + 15, 10); const k = t.built; stay(at.x + 15, 20); assert.equal(t.built, k, 'rivals close by stop the work');
  const rock = ROCKS.find((q) => q.x === -148)!; s.add(1, 'knight', { x: rock.x + 12, z: rock.z }); s.add(0, 'peasant', { x: rock.x + 18, z: rock.z }); s.step(); s.view(0); s.order(0, { t: 'build', what: 'quarry', ids: [], ...rock }); assert.ok(s.view(0).events.some((e) => e.e === 'denied' && e.why === 'close'));
  s.order(1, { t: 'attack', ids: [foe.id], target: s.view(1).towers.find((q) => q.side === 0)!.key }); run(s, 20); assert.equal(t.alive, false, 'a scaffold can be smashed'); assert.ok(s.stock[0].wood < wood + 10);
  s.order(0, { t: 'build', what: 'tower', ids: [], x: -140, z: -40 }); const n = s.stock[0].wood; s.order(0, { t: 'raze', id: s.works(0)[0].id }); assert.equal(s.stock[0].wood, n + S.cost.tower.wood, 'a mere plan costs nothing to give up');
});

test('refusals to build say why, and never betray what cannot be seen', () => {
  const s = world(), why = (what: 'tower' | 'cottage' | 'quarry', x: number, z: number) => { s.order(0, { t: 'build', what, ids: [], x, z }); const e = s.view(0).events.find((q) => q.e === 'denied'); return e?.e === 'denied' ? e.why : null; };
  assert.equal(why('tower', HOMES[1].x + 8, HOMES[1].z), 'castle'); assert.equal(why('tower', -140, -40), null); assert.equal(why('tower', -140, -40), 'taken');
  const far = ROCKS.find((q) => q.x === -60)!; s.stock[1].wood = 500; s.order(1, { t: 'build', what: 'quarry', ids: [], ...far }); s.works(1)[0].built = 1; s.add(1, 'knight', { x: far.x + 6, z: far.z }); run(s, 1); assert.equal(why('tower', far.x, far.z), 'far', 'a kingdom has its borders'); assert.equal(why('quarry', far.x, far.z), null, 'an unseen building stays unseen'); assert.equal(s.works(0).length, 2);
  const w = s.stock[0].wood, p = s.add(0, 'peasant', { x: far.x - 6, z: far.z }); s.units.filter((u) => u.side === 1 && u.role === 'knight').forEach((u) => { u.alive = false; }); p.folk = TOWN; p.hp = 9999; s.works(0)[0].built = 1; run(s, 8); assert.equal(s.works(0).length, 1, 'the builder finds it'); assert.ok(Math.abs(s.stock[0].wood - w - S.cost.quarry.wood) < 3);
});

test('gates never move, whoever crowds around them', () => {
  const s = world(); s.order(0, { t: 'build', what: 'gate', ids: [], x: -120, z: -68 }); finish(s); const g = s.works(0)[0], at = { x: g.x, z: g.z };
  for (let i = 0; i < 9; i++) s.add(0, 'knight', { x: -121 + (i % 3), z: -68 + Math.floor(i / 3) }); run(s, 5); assert.deepEqual({ x: g.x, z: g.z }, at);
});

test('buildings keep off fields, villages, water and each other', () => {
  const s = world(), ids: number[] = [], n = () => s.works(0).length, build = (what: 'barracks' | 'cottage' | 'tower', x: number, z: number) => s.order(0, { t: 'build', what, ids, x, z });
  build('cottage', FIELDS[0].x, FIELDS[0].z); build('cottage', ROCKS[0].x, ROCKS[0].z); build('tower', HOMES[1].x + 8, HOMES[1].z); assert.equal(n(), 0); build('barracks', -122, -80); assert.equal(n(), 1); build('cottage', -124, -78); assert.equal(n(), 1); build('cottage', -108, -80); assert.equal(n(), 2); s.order(0, { t: 'build', what: 'quarry', ids, x: ROCKS[0].x + 5, z: ROCKS[0].z }); assert.equal(n(), 3); s.add(1, 'knight', { x: -150, z: -130 }); build('tower', -156, -132); assert.equal(n(), 3);
  assert.equal(clash(snap('tower', { x: -104, z: -68 }), course({ x: -104, z: -68 }, { x: -100, z: -68 })[0]), false);
});

test('soldiers are free people from the barracks, cottages make room, taking down gives wood back', () => {
  const s = world(['king', 'peasant', 'peasant']), buy = (role: 'knight' | 'ram') => s.order(0, { t: 'buy', role }), build = (what: 'barracks' | 'cottage', x: number, z: number) => s.order(0, { t: 'build', what, ids: [], x, z }); buy('knight'); assert.equal(s.queue[0].length, 0); assert.ok(s.view(0).events.some((e) => e.e === 'denied' && e.why === 'barracks'));
  build('barracks', -122, -80); s.stock[0].food = 0; run(s, 1); finish(s); run(s, 1); s.stock[0].food = 200; assert.equal(s.view(0).free, 2); buy('ram'); buy('knight'); buy('knight'); assert.equal(s.queue[0].length, 2); { const v = s.view(0); assert.equal(v.free, 0); assert.ok(v.events.some((e) => e.e === 'denied' && e.why === 'hands')); } run(s, 10 * S.slow + 1); assert.deepEqual(s.view(0).units.map((u) => u.role), ['king', 'ram', 'knight']);
  assert.equal(s.limit(0), S.room); build('cottage', -152, -76); s.add(0, 'peasant', { x: -146, z: -70 }).folk = TOWN; run(s, 10); assert.equal(s.limit(0), S.room + 8); const c = s.works(0).find((u) => u.role === 'cottage')!, w = s.stock[0].wood; s.order(0, { t: 'raze', id: c.id }); assert.ok(s.stock[0].wood > w + 5); assert.equal(s.limit(0), S.room); s.order(1, { t: 'raze', id: s.works(0)[0].id }); assert.equal(s.works(0).length, 1);
});

test('people come while there is room and wheat, find work alone, and leave when they starve', () => {
  const s = world(); s.stock[0] = { food: 400, wood: 200, stone: 0 }; const go = (what: 'hut' | 'farm' | 'quarry', x: number, z: number) => s.order(0, { t: 'build', what, ids: [], x, z }); go('hut', -140, -136); go('farm', -174, -106); go('quarry', ROCKS[0].x, ROCKS[0].z); run(s, S.arrive * 7);
  const v = s.view(0); assert.equal(v.units.length, 1); assert.ok(v.people >= 6); assert.ok(v.towers.every((t) => t.crew && t.crew[0] === t.crew[1]), JSON.stringify(v.towers.map((t) => t.crew))); assert.equal(v.free, v.people - 1 - 5); const was = { ...s.stock[0] }; s.stock[0].food = 400; run(s, 60); assert.ok(s.stock[0].wood > was.wood + 60 / CFG.castleEvery + 8); assert.ok(s.stock[0].stone! >= 5);
  const n = s.view(0).people; s.works(0).filter((u) => u.role === 'farm').forEach((u) => s.order(0, { t: 'raze', id: u.id })); s.stock[0].food = 0; run(s, S.starve * 4); assert.ok(s.view(0).people < n); run(s, 400); s.stock[0].food = 9000; run(s, S.arrive * 30); assert.equal(s.view(0).people, 1 + 3 + S.waiting);
});

test('no more than ten people wait for work at once', () => {
  const s = world(); for (let i = 0; i < 4; i++) s.order(0, { t: 'build', what: 'cottage', ids: [], x: -176 + i * 12, z: -60 }); run(s, 240); const v = s.view(0); assert.ok(v.limit > 30); assert.equal(v.free, 10);
});

test('a fallen worker is replaced, and a fallen building sets its people free', () => {
  const s = world(['king', 'peasant', 'peasant', 'peasant']); s.order(0, { t: 'build', what: 'hut', ids: [], x: -140, z: -136 }); run(s, 14); for (let i = 0; i < 300 && !s.units.some((u) => u.folk >= 0 && u.path.length && u.side === 0 && s.view(0).towers[0].crew![0]); i++) s.step(); const w = s.units.find((u) => u.folk >= 0 && u.path.length && u.side === 0)!; assert.ok(w); w.alive = false; run(s, 3); const t = s.view(0).towers[0]; assert.deepEqual(t.crew, [1, 1]); s.order(0, { t: 'raze', id: t.id! }); run(s, 1); assert.equal(s.view(0).free, s.view(0).people - 1);
});

test('wheat becomes flour, flour becomes bread, and soldiers cost bread', () => {
  const s = world(['king', 'peasant', 'peasant', 'peasant']), g = GRANARIES[0]; stores(s); s.stock[0] = { food: 100, wood: 400, stone: 0, flour: 0, bread: 0 }; const go = (what: 'mill' | 'bakery' | 'barracks', x: number, z: number) => s.order(0, { t: 'build', what, ids: [], x, z });
  go('mill', g.x, g.z - 12); go('bakery', g.x, g.z + 16); go('barracks', g.x + 30, g.z + 20); s.stock[0].arms = 3; assert.equal(s.works(0).length, 5); run(s, 20); s.order(0, { t: 'buy', role: 'knight' }); assert.equal(s.queue[0].length, 0, 'no bread, no knight');
  const loads = new Set<string>(); let bread = 0; for (let i = 0; i < 1500; i++) { s.step(); for (const f of s.view(0).folk) if (f.load) loads.add(f.load); bread = Math.max(bread, s.stock[0].bread!); assert.ok(s.stock[0].flour! >= 0 && s.stock[0].food >= 0); }
  assert.deepEqual([...loads].sort(), ['bread', 'flour', 'food']); assert.ok(bread >= S.jobs.bakery.load * 2, `only ${bread}`); s.order(0, { t: 'buy', role: 'knight' }); assert.equal(s.queue[0].length, 1); assert.ok(s.stock[0].bread! <= bread - S.hire.knight.bread!);
});

test('the owner sees his income and what a workplace waits for', () => {
  const s = world(['king', 'peasant', 'peasant']), g = GRANARIES[0]; stores(s); s.stock[0] = { food: 20, wood: 400, stone: 0, flour: 0, bread: 0 }; s.order(0, { t: 'build', what: 'mill', ids: [], x: g.x, z: g.z - 12 }); run(s, 25); const mill = (k: 0 | 1) => s.view(k).towers.find((t) => t.kind === 'mill'); assert.equal(mill(0)!.lack, 'food'); assert.equal(s.view(0).flow!.flour, 0);
  s.stock[0].food = 300; run(s, 60); assert.equal(mill(0)!.lack, undefined); assert.ok(s.view(0).flow!.flour > 5); assert.ok(s.view(0).flow!.food < -10); assert.equal(s.view(1).flow!.flour, 0); assert.equal(mill(1), undefined);
});

test('every further hut costs more', () => {
  const s = world(), spent = () => 2000 - s.stock[0].wood; s.order(0, { t: 'build', what: 'hut', ids: [], x: -140, z: -136 }); const a = spent(); s.order(0, { t: 'build', what: 'hut', ids: [], x: -128, z: -136 }); assert.equal(a, 0); assert.equal(spent() - a, S.cost.hut.wood + S.dearer.hut!);
});

test('stone comes from the quarry and pays for strong walls; buildings mend themselves', () => {
  const s = world(); s.order(0, { t: 'wall', ids: [], ax: -104, az: -92, bx: -104, bz: -84 }); finish(s); const w = s.works(0)[0]; s.stock[0].stone = 0; s.order(0, { t: 'upgrade', id: w.id }); assert.equal(w.up, 0); s.stock[0].stone = 30; const timber = maxHp(w); s.order(0, { t: 'upgrade', id: w.id }); assert.equal(s.stock[0].stone, 30 - 2 * S.wallStone); run(s, 5); assert.equal(w.level, 1); assert.ok(maxHp(w) > timber * 4); w.hp = maxHp(w) * 0.5; w.hurt = s.time; run(s, S.mendAfter - 2); assert.equal(w.hp, maxHp(w) * 0.5); run(s, 30); assert.ok(w.hp > maxHp(w) * 0.7);
});

test('soldiers hack at walls, and stone holds out longer than timber', () => {
  const blow = (level: number, what: 'wall' | 'tower') => {
    const s = world(), w = s.add(0, what, { x: -104, z: -92 }); w.built = 1; w.tough = what === 'wall' ? level ? S.stoneTough : S.wallTough : 1; w.level = level; w.hp = maxHp(w);
    const u = s.add(1, 'knight', { x: -101, z: -92 }), full = w.hp; u.tough = 100; u.hp *= 100; s.step(); const t = s.view(1).towers.find((q) => q.kind === what)!; s.order(1, { t: 'attack', ids: [u.id], target: t.key });
    // The page tells a blow at a wall from any other by its place, and shows a pickaxe.
    let seen = false; for (let i = 0; i < 30 * CFG.tick; i++) { s.step(); for (const e of s.view(1).events) if (e.e === 'wind' && e.x === t.x && e.z === t.z) seen = true; } assert.ok(seen); return { lost: full - w.hp, full };
  };
  const wood = blow(0, 'wall'), stone = blow(1, 'wall'), tower = blow(0, 'tower'); assert.ok(wood.lost > 0); assert.ok(Math.abs(wood.lost - stone.lost) < 1); assert.ok(stone.full > wood.full * 4); assert.ok(tower.lost < wood.lost * 0.7);
});

test('walls and towers pay for their repair, houses do not, and an empty store stops the work', () => {
  const s = world(); s.order(0, { t: 'wall', ids: [], ax: -104, az: -92, bx: -104, bz: -88 }); finish(s); const w = s.works(0)[0]; w.level = 1;
  const heal = (u: Unit, stone: number) => { s.stock[0].wood = 100; s.stock[0].stone = stone; u.hp = maxHp(u) * 0.5; u.hurt = -99; run(s, 60); return u.hp / maxHp(u); };
  // The castle itself brings a little timber every ten seconds.
  const gift = (heal(w, 50), w.hurt = s.time, s.stock[0].wood = 100, run(s, 60), s.stock[0].wood - 100);
  assert.ok(heal(w, 50) > 0.99); assert.ok(Math.abs(50 - s.stock[0].stone! - S.wallStone / 2) < 0.05); assert.ok(Math.abs(100 + gift - s.stock[0].wood - S.cost.wall.wood / 2) < 0.05);
  assert.equal(heal(w, 0), 0.5); assert.equal(s.view(0).towers.find((t) => t.id === w.id)!.lack, 'stone'); assert.ok(s.view(1).towers.every((t) => !t.lack));
  const t = s.add(0, 'tower', { x: -120, z: -100 }); t.built = 1; t.level = 3; assert.deepEqual(worth(t), { wood: 80, stone: 100 });
  const c = s.add(0, 'cottage', { x: -120, z: -112 }); c.built = 1; w.hp = maxHp(w); t.hp = maxHp(t); assert.ok(heal(c, 0) > 0.99); assert.equal(s.stock[0].wood, 100 + gift);
});

test('an archer on the ground reaches farther at people on a wall, who still reach a little farther', () => {
  const m = new Siege(5, ['king']), a = m.add(0, 'archer', { x: -60, z: -20 }), b = m.add(1, 'archer', { x: -50, z: -20 }), of = m as unknown as { climbs: Map<Unit, object>; reach(u: Unit, t: Unit): number };
  assert.equal(of.reach(a, b), CFG.reach.archer); of.climbs.set(b, { stage: 'on' });
  assert.equal(of.reach(a, b), CFG.reach.archer + S.upReach); assert.equal(of.reach(b, a), CFG.reach.archer + S.highReach); assert.ok(S.upReach < S.highReach);
  const bomber = m.add(0, 'bomber', { x: -60, z: -24 }); assert.equal(of.reach(bomber, b), CFG.reach.bomber);
});

test('a taken village works on its own, changes its master, and loses a worker with every house', () => {
  const s = world(['king']), v = HAMLETS[0], k = s.add(0, 'knight', v), folk = (side: 0 | 1) => s.units.filter((u) => u.alive && u.side === side && u.folk >= 0 && u.folk < 1000); assert.equal(folk(0).length, 0); run(s, 10); assert.equal(s.owners[0], 0); assert.equal(folk(0).length, 4);
  const view = s.view(0); assert.ok(view.folk.length >= 4); assert.ok(!view.units.some((u) => u.role === 'peasant')); { const u = folk(0)[0]; s.order(0, { t: 'move', ids: [u.id], x: 0, z: 0 }); assert.notEqual(u.site, null); }
  const food = s.stock[0].food; run(s, 75); assert.ok(s.stock[0].food > food + 12, `only ${s.stock[0].food - food}`);
  const h = s.stands[1], foe = [0, 1, 2].map((i) => s.add(1, 'knight', { x: h.x + 7, z: h.z + i * 2 })); s.order(1, { t: 'attack', ids: foe.map((u) => u.id), target: 's1' }); run(s, 40); assert.equal(h.alive, false); assert.ok(folk(0).length <= 3); assert.ok(s.view(0).standing.some(([i, hp]) => i === 1 && hp === 0));
  k.alive = false; for (const u of foe) { u.x = v.x; u.z = v.z; u.path = []; } run(s, 12); assert.equal(s.owners[0], 1); assert.equal(folk(0).length, 0); assert.equal(folk(1).length, 3);
});

test('hills are the same for everybody, and nothing stands on their slopes', () => {
  for (const id of ['realm', 'crown'] as const) {
    useMap(id); let top = 0, slopes = 0; for (let x = -W / 2 + 10; x < W / 2 - 10; x += 7) for (let z = -H / 2 + 10; z < H / 2 - 10; z += 7) { const y = lift(x, z); top = Math.max(top, y); assert.ok(Math.abs(y - lift(-x, -z)) < 1e-4); if (id === 'crown') assert.ok(Math.abs(y - lift(-x, z)) < 1e-4); const t = { x, z, kind: 'cottage' as const, rot: 0 }; if (steep(t)) { slopes++; assert.equal(fits(t), false); } }
    assert.ok(top > 3 && slopes > 50); for (const c of CASTLES) for (let x = -48; x <= 48; x += 8) for (let z = -40; z <= 40; z += 8) assert.equal(steep({ x: c.x + x, z: c.z + z, kind: 'barracks', rot: 0 }), false, 'a yard is level');
  }
});

/** The highest place of the realm away from everything, and a lower one a few steps from it. */
const brow = () => { let best = [{ x: 0, z: 0 }, { x: 0, z: 0 }], most = 0; for (let x = -220; x < 220; x += 3) for (let z = -160; z < 160; z += 3) for (const [a, b] of [[2, 0], [0, 2]]) { const p = { x, z }, q = { x: x + a, z: z + b }, d = lift(p.x, p.z) - lift(q.x, q.z); if (d > most && [...CASTLES, ...PACKS, ...HAMLETS].every((c) => dist(c, p) > 50)) { most = d; best = [p, q]; } } return best; };
test('whoever stands higher strikes harder and shoots farther', () => {
  useMap('realm'); const [up, low] = brow(); assert.ok(uphill(up, low) > 0); assert.equal(uphill(low, up), -uphill(up, low));
  const lost = (a: typeof up, b: typeof up) => { const s = world(), me = s.add(0, 'knight', a), foe = s.add(1, 'knight', b); Object.assign(me, a); Object.assign(foe, b); foe.hp = 1e5; me.hp = 1e5; for (let i = 0; i < 40 && foe.hp === 1e5; i++) s.step(); return 1e5 - foe.hp; };
  const down = lost(up, low), against = lost(low, up); assert.ok(against > 0 && down > against, `${down} from above, ${against} from below`);
});

test('a quarry stands only on an outcrop', () => {
  const s = world(['king', 'peasant', 'peasant']), go = (at: { x: number; z: number }) => s.order(0, { t: 'build', what: 'quarry', ids: [], ...at }); s.stock[0].stone = 0;
  go({ x: -188, z: -108 }); assert.equal(s.works(0).length, 0); assert.ok(s.view(0).events.some((e) => e.e === 'denied' && e.why === 'rock')); go(ORES[0]); assert.equal(s.works(0).length, 0, 'ore is no stone');
  go({ x: ROCKS[0].x + 6, z: ROCKS[0].z }); assert.equal(s.works(0).length, 1); assert.ok(onRock(s.works(0)[0])); s.step(); run(s, 240); assert.ok(s.stock[0].stone! > 0);
});

test('spies are not for hire in the stronghold mode', () => {
  const s = world(), n = s.queue[0].length; s.stock[0] = { food: 400, wood: 400, stone: 400, bread: 400, arms: 40 }; s.order(0, { t: 'buy', role: 'thief' }); assert.equal(s.queue[0].length, n);
});

test('the pass, the balk and the eagle nests are fair, open and fit for a castle', () => {
  for (const id of ['pass', 'balk', 'eagles'] as const) {
    useMap(id); const n = Math.floor(HAMLETS.length / 2), far = (a: { x: number; z: number }, b: { x: number; z: number }) => { let at = a, d = 0; for (const p of findPath(a, b)) { d += dist(at, p); at = p; } return d; };
    assert.ok(findPath(HOMES[0], HOMES[1]).length); for (const h of HAMLETS) assert.ok(findPath(HOMES[0], h).length); for (const q of ROCKS) assert.ok(fits(snap('quarry', q)), `${id}: ${q.x},${q.z}`);
    for (let i = 0; i < n; i++) { assert.deepEqual([HAMLETS[i].x, HAMLETS[i].z], [-HAMLETS[i + n].x, -HAMLETS[i + n].z]); assert.equal(SITES[siteOf(i)].kind, SITES[siteOf(i + n)].kind); const [a, b] = [far(CASTLES[0], HAMLETS[i]), far(CASTLES[1], HAMLETS[i + n])]; assert.ok(Math.abs(a - b) < 25, `${id}: ${a} and ${b}`); }
    for (let x = -W / 2 + 5; x < W / 2 - 5; x += 5) for (let z = -H / 2 + 5; z < H / 2 - 5; z += 5) assert.ok(Math.abs(lift(x, z) - lift(-x, -z)) < 1e-4);
    const s = new Siege(4, S.start, ['even', 'even'], undefined, id), b = new Warlord(0, 'normal', () => 0.5, [0, 1], 'baron', id); while (s.time < 240) { s.step(); if (b.due(s.time)) for (const o of b.think(s.view(0))) s.order(0, o); } assert.ok(s.works(0).filter((u) => u.role !== 'wall').length >= 8, id);
  }
  useMap('pass'); assert.ok(lift(0, 0) > 6); assert.equal(uphill({ x: 0, z: 0 }, { x: 0, z: 50 }), 1); const edge = Array.from({ length: 40 }, (_, i) => ({ x: 0, z: 20 + i * 0.5 })).filter(crag); assert.ok(edge.length > 2, 'the side is a crag'); assert.ok(edge.filter((p) => blocked(p)).length > edge.length / 2, 'and nobody climbs it'); assert.ok(!blocked({ x: 0, z: 10 }) && findPath(HOMES[0], { x: 0, z: 10 }).length, 'a ramp leads up');
});

test('on the mire everything is an island, and every island can be walked to', () => {
  useMap('mire'); assert.equal(CASTLES.length, 3); assert.equal(HAMLETS.length, 1); assert.equal(BRIDGES.length, 9); assert.ok(BRIDGES.every((b) => b.len > 12 && bank(b) < 0));
  const far = (a: { x: number; z: number }, b: { x: number; z: number }) => { let at = a, d = 0; for (const p of findPath(a, b)) { d += dist(at, p); at = p; } assert.ok(dist(at, b) < 4, 'cut off'); return d; };
  for (const goals of [HAMLETS, ROCKS]) { const near = HOMES.map((h) => Math.min(...goals.map((q) => far(h, q)))); assert.ok(Math.max(...near) / Math.min(...near) < 1.1, near.join(' ')); }
  let dry = 0, all = 0; for (let x = -W / 2 + 6; x < W / 2; x += 6) for (let z = -H / 2 + 6; z < H / 2; z += 6) { all++; if (bank({ x, z }) > 0) dry++; } assert.ok(dry / all < 0.5, `${dry / all}`);
  useMap('realm');
});

test('at the market no kingdom has everything: two have the stone, two have more timber', () => {
  useMap('market'); assert.equal(CASTLES.length, 4); const near = (list: readonly { x: number; z: number }[]) => CASTLES.map((c) => list.filter((q) => dist(q, c) < 95).length), stone = near(ROCKS), wood = near(FORESTS);
  assert.deepEqual(stone.map((n) => n > 0), [true, false, true, false]); assert.ok(Math.min(wood[1], wood[3]) > Math.max(wood[0], wood[2]), wood.join(' ')); assert.equal(HAMLETS.filter((h) => Math.hypot(h.x, h.z) < 45).length, 4);
  useMap('realm');
});

test('at the three wells every kingdom has the same way to stone, villages and the great oasis', () => {
  useMap('wells'); assert.equal(CASTLES.length, 3); assert.equal(HAMLETS.length, 6); assert.equal(BRIDGES.length, 0); assert.ok(bank({ x: 0, z: 40 }) < 0, 'the lake lies in the middle');
  const far = (a: { x: number; z: number }, b: { x: number; z: number }) => { let at = a, d = 0; for (const p of findPath(a, b)) { d += dist(at, p); at = p; } assert.ok(dist(at, b) < 4, `cut off ${b.x},${b.z}`); return d; };
  // From the castles, not from the gates: those all face the same way.
  for (const goals of [HAMLETS, ROCKS]) { const near = CASTLES.map((h) => Math.min(...goals.map((q) => far(h, q)))); assert.ok(Math.max(...near) / Math.min(...near) < 1.1, near.join(' ')); }
  for (const q of ROCKS) assert.ok(fits(snap('quarry', q)), `${q.x},${q.z}`); useMap('realm');
});

test('the gorge gives one lord stone and the other room and timber', () => {
  useMap('gorge'); assert.equal(CASTLES.length, 2); assert.equal(HAMLETS.length, 0); assert.ok(findPath(HOMES[0], HOMES[1]).length); for (const q of ROCKS) { assert.ok(findPath(HOMES[0], q).length); assert.ok(findPath(HOMES[1], q).length); assert.ok(fits(snap('quarry', q)), `${q.x},${q.z}`); }
  const near = (list: readonly { x: number; z: number }[], r: number) => CASTLES.map((c) => list.filter((q) => dist(q, c) < r).length), stone = near(ROCKS, 80), wood = near(FORESTS, 95); assert.ok(stone[0] > 0 && stone[1] === 0, `stone ${stone}`); assert.ok(wood[1] > wood[0], `wood ${wood}`);
  const room = CASTLES.map((c) => { let n = 0; for (let x = -60; x <= 60; x += 6) for (let z = -60; z <= 60; z += 6) if (Math.hypot(x, z) < 60 && fits(snap('cottage', { x: c.x + x, z: c.z + z }))) n++; return n; }); assert.ok(room[1] > room[0], `room ${room}`); assert.ok(lift(CASTLES[1].x, CASTLES[1].z) > lift(CASTLES[0].x, CASTLES[0].z) + 4);
  const s = new Siege(4, S.start, ['even', 'even'], undefined, 'gorge'), b = [0, 1].map((i) => new Warlord(i as 0 | 1, 'normal', () => 0.5, [0, 1], 'baron', 'gorge')); while (s.time < 240) { s.step(); b.forEach((q, i) => { if (q.due(s.time)) for (const o of q.think(s.view(i as 0 | 1))) s.order(i as 0 | 1, o); }); } for (const i of [0, 1]) assert.ok(s.works(i as 0 | 1).filter((u) => u.role !== 'wall').length >= 7, `side ${i}`);
  useMap('realm');
});

test('the host picks the land, and one that does not fit gives way', () => {
  const play = (land: Land, bots: number) => { const r = new Room('l', 'solo'), got: ServerMsg[] = []; r.join('A', (m) => got.push(m), 'a'); r.handle(0, { m: 'game', game: 'siege' }); r.handle(0, { m: 'land', land }); for (let i = 1; i <= bots; i++) r.handle(0, { m: 'chair', seat: i, kind: 'normal' }); r.handle(0, { m: 'ready', on: true }); const m = got.findLast((q) => q.m === 'start'); assert.equal(r.sim!.map, m!.m === 'start' && m!.map); return r.sim!.map; };
  assert.equal(play('pass', 1), 'pass'); assert.equal(play('crown', 1), 'realm'); assert.equal(play('pass', 2), 'mire'); assert.equal(play('mire', 3), 'crown'); assert.equal(play('market', 3), 'market'); assert.equal(play('market', 2), 'mire'); assert.ok(choice(2).includes(play('any', 1))); assert.equal(play('wells', 2), 'wells'); assert.equal(play('gorge', 1), 'gorge'); assert.equal(play('gorge', 2), 'mire');
  assert.deepEqual(parse('{"m":"land","land":"balk"}'), { m: 'land', land: 'balk' }); assert.equal(parse('{"m":"land","land":"valley"}'), null); assert.equal(parse('{"m":"land"}'), null);
});

test('a den torn down stays empty and leaves goods', () => {
  const s = new Siege(4); run(s, 2); const n = HOUSES.length, den = s.stands[n]; assert.equal(den.role, 'lair'); assert.equal(standing().length, n + PACKS.length); const beasts = () => s.units.filter((u) => u.alive && u.role === 'wolf' && dist(u, den) < 25).length; assert.equal(beasts(), 3);
  const men = Array.from({ length: 6 }, (_, i) => s.add(0, 'knight', { x: den.x - 8, z: den.z + i * 2 })); run(s, 15); const wood = s.stock[0].wood; s.order(0, { t: 'attack', ids: men.map((u) => u.id), target: `s${n}` }); run(s, 25); assert.equal(den.alive, false); assert.ok(s.stock[0].wood >= wood + S.lairGift - 5); run(s, 130); assert.equal(beasts(), 0);
});

test('a ram opens a wall many times faster than a knight, and never hurts people', () => {
  const left = (role: Role) => { const s = world(); s.order(0, { t: 'wall', ids: [], ax: -104, az: -92, bx: -104, bz: -84 }); finish(s); const w = s.works(0)[0], u = s.add(1, role, { x: -98, z: -90 }); s.king(0).x = -160; s.king(0).z = -60; run(s, 0.3); const key = s.view(1).towers.find((t) => dist(t, w) < 0.1)!.key; s.order(1, { t: 'attack', ids: [u.id], target: key }); u.hp = 1e6; run(s, 6); return maxHp(w) - w.hp; };
  const ram = left('ram'), knight = left('knight'); assert.ok(ram > knight * 6, `${ram} against ${knight}`);
  const s = world(), r = s.add(1, 'ram', { x: 0, z: -40 }), p = s.add(0, 'knight', { x: 3, z: -40 }); run(s, 0.3); s.order(1, { t: 'attack', ids: [r.id], target: s.view(1).foes.find((f) => dist(f, p) < 0.5)!.id }); run(s, 5); assert.ok(p.hp > CFG.hp.knight * CFG.siege.soldierTough * 0.99);
});

test('archers leap onto a wall, shoot from there out of reach, and come down again', () => {
  const s = world(); s.order(0, { t: 'wall', ids: [], ax: -164, az: -60, bx: -104, bz: -60 }); s.order(0, { t: 'build', what: 'tower', ids: [], x: -140, z: -60 }); run(s, 12); finish(s);
  const a = [0, 1, 2].map((i) => s.add(0, 'archer', { x: -150 + i * 3, z: -70 })), w = s.works(0).find((u) => u.role === 'wall' && u.x === -122)!; s.order(0, { t: 'man', ids: a.map((u) => u.id), id: w.id }); run(s, 18);
  const up = () => s.view(0).units.filter((u) => u.role === 'archer' && u.high).length; assert.equal(up(), 3);
  const foe = s.add(1, 'knight', { x: -122, z: -46 }); run(s, 6); assert.ok(foe.hp < maxHp(foe)); assert.ok(a.every((u) => u.hp === maxHp(u)), 'a sword does not reach the top of a wall');
  foe.alive = false; s.order(0, { t: 'move', ids: a.map((u) => u.id), x: -140, z: -80 }); run(s, 20); assert.equal(up(), 0); assert.ok(a.every((u) => u.alive && dist(u, { x: -140, z: -80 }) < 6));
});

test('a wall needs no stairs: people leap onto it and off again', () => {
  const s = world(); s.order(0, { t: 'wall', ids: [], ax: -164, az: -60, bx: -104, bz: -60 }); run(s, 2); finish(s); const u = s.add(0, 'archer', { x: -140, z: -70 }), w = s.works(0).find((q) => q.role === 'wall')!;
  s.order(0, { t: 'man', ids: [u.id], id: w.id }); run(s, 8); assert.ok(s.view(0).units.some((q) => q.high)); s.order(0, { t: 'move', ids: [u.id], x: -140, z: -50 }); run(s, 6); assert.ok(!s.view(0).units.some((q) => q.high)); assert.ok(u.z > -58, `landed at ${u.z}`);
});

test('everybody is in plain sight: no hoods, no footprints, no closing fog', () => {
  const s = world(), u = s.add(1, 'thief', { x: -110, z: -60 }); run(s, 1); const f = s.view(0).foes.find((q) => dist(q, u) < 0.5)!; assert.equal(f.role, 'thief'); assert.equal(f.masked, false); s.order(1, { t: 'move', ids: [u.id], x: -60, z: -40 }); run(s, 12); assert.equal(s.traces.length, 0); s.n = 12000; run(s, 1); assert.equal(s.view(0).zone, null);
});

test('two bots besiege each other to the end', { timeout: 240000 }, () => {
  // Quite a few even matches are still undecided after forty minutes, so the seed is one that has a winner.
  let a = 9; const rnd = () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; }, s = new Siege(2), bots = [new Warlord(0, 'normal', rnd), new Warlord(1, 'normal', rnd)]; for (const b of bots) b.kin = [0, 1]; let stone = 0, rams = 0;
  while (!s.over && s.time < 3300) { s.step(); if (s.n % 2 === 0) for (const k of s.n % 4 ? [0, 1] as const : [1, 0] as const) for (const o of bots[k].think(s.view(k))) s.order(k, o); if (s.n % 100 === 0) { rams = Math.max(rams, s.units.filter((u: Unit) => u.role === 'ram').length); stone = Math.max(stone, s.units.filter((u) => u.role === 'wall').length); } }
  assert.ok(stone > 20); assert.ok(rams > 0); assert.equal(s.over?.reason, 'king');
});

test('the host picks the mode, and both players start in the same land', () => {
  const r = new Room('x'), got: ServerMsg[][] = [[], []]; r.join('A', (m) => got[0].push(m), 'a'); r.join('B', (m) => got[1].push(m), 'b'); r.handle(1, { m: 'game', game: 'siege' }); assert.equal(r.game, 'hoods'); r.handle(0, { m: 'game', game: 'siege' }); assert.equal(r.game, 'siege'); r.handle(0, { m: 'ready', on: true }); r.handle(1, { m: 'ready', on: true });
  for (const q of got) { const m = q.find((v) => v.m === 'start'); assert.ok(m && m.m === 'start' && m.game === 'siege'); } assert.ok(r.sim instanceof Siege); r.tick(); assert.ok(got[1].some((m) => m.m === 'snap'));
});

const four = (teams: number[], who: Role[] = ['king']) => new Siege(5, who, teams.map(() => 'even' as const), teams);
test('the crown is fair for four and has room to build in every corner', () => {
  const s = four([0, 1, 2, 3]); assert.equal(s.map, 'crown'); assert.equal(HAMLETS.length, 8); const way = (a: { x: number; z: number }, b: { x: number; z: number }) => { let d = 0, p = a; for (const q of findPath(a, b)) { d += dist(p, q); p = q; } return d; };
  for (let k = 0; k < 4; k++) { assert.ok(dist(HAMLETS[k], CASTLES[k]) < 90); assert.ok(way(HOMES[k], HAMLETS[k]) < 100); for (const h of HAMLETS) assert.ok(findPath(HOMES[k], h).length); let free = 0, n = 0; for (let x = -40; x <= 40; x += 4) for (let z = -40; z <= 40; z += 4) { n++; if (fits({ x: CASTLES[k].x + x, z: CASTLES[k].z + z, kind: 'tower', rot: 0 })) free++; } assert.ok(free / n > 0.7, `corner ${k}: ${free} of ${n}`); }
});
test('allies pass each other\'s gates, see together and never fight; rivals do none of it', () => {
  const s = four([0, 0, 1, 1]), c = CASTLES[0], k = s.add(0, 'knight', { x: c.x + 30, z: c.z + 10 }), m = s.add(1, 'knight', { x: c.x + 32, z: c.z + 10 }), foe = s.add(2, 'knight', { x: 60, z: 190 }); run(s, 8); assert.equal(k.hp, CFG.hp.knight * CFG.siege.soldierTough); assert.equal(m.hp, CFG.hp.knight * CFG.siege.soldierTough); assert.equal(s.view(0).foes.length, 0); assert.ok(s.view(0).mates.some((f) => f.side === 1 && f.role === 'king'));
  assert.equal(s.view(1).foes.length, 0); m.x = 60; m.z = 170; run(s, 0.4); assert.ok(s.view(0).foes.some((f) => dist(f, foe) < 1), 'the ally sees him for us');
  s.stock[0].wood = 900; s.order(0, { t: 'wall', ids: [], ax: c.x + 36, az: c.z - 24, bx: c.x + 36, bz: c.z + 28 }); s.order(0, { t: 'build', ids: [], what: 'gate', x: c.x + 36, z: c.z + 6 }); finish(s); s.order(0, { t: 'stop', ids: [k.id] }); m.x = c.x + 30; m.z = c.z + 6; m.path = []; m.target = null; s.order(1, { t: 'move', ids: [m.id], x: c.x + 44, z: c.z + 6 }); run(s, 5); assert.ok(m.x > c.x + 40, `the ally stopped at ${m.x - c.x}`); assert.ok(s.works(0).every((w) => w.hp === maxHp(w)));
});
test('a fallen kingdom crumbles, the others play on, and the last team wins', () => {
  const s = four([0, 0, 1, 1]); s.stock[2].wood = 500; s.order(2, { t: 'build', ids: [], what: 'cottage', x: CASTLES[2].x + 12, z: CASTLES[2].z + 20 }); run(s, 1); assert.equal(s.works(2).length, 1); s.defeat([2], 'king'); assert.equal(s.over, null); assert.deepEqual(s.view(0).out, [false, false, true, false]); run(s, 1); assert.equal(s.units.filter((u) => u.alive && u.side === 2).length, 0); assert.equal(s.view(2).units.length, 0); s.order(2, { t: 'build', ids: [], what: 'cottage', x: CASTLES[2].x + 12, z: CASTLES[2].z + 20 }); assert.equal(s.works(2).length, 0);
  s.defeat([0], 'king'); assert.equal(s.over, null); s.defeat([3], 'surrender'); assert.equal(s.over!.winner, 0); assert.equal(s.over!.reason, 'surrender'); assert.deepEqual(s.over!.teams, [0, 0, 1, 1]);
});
test('the table: chairs, bots, teams, consent, and leaving without ending the match for the rest', () => {
  const r = new Room('x'), got: ServerMsg[][] = [[], [], []], sit = (i: number, n: string) => r.join(n, (m) => got[i].push(m), n), start = (i: number) => got[i].findLast((m) => m.m === 'start') as Extract<ServerMsg, { m: 'start' }> | undefined, ready = (...who: number[]) => who.forEach((i) => r.handle(i, { m: 'ready', on: true }));
  sit(0, 'A'); assert.equal(sit(1, 'B'), 1); assert.equal(sit(2, 'C'), null, 'two chairs to begin with'); r.handle(1, { m: 'chair', seat: 2, kind: 'open' }); assert.equal(r.seats[2].kind, 'closed', 'only the host moves chairs'); r.handle(0, { m: 'chair', seat: 2, kind: 'open' }); assert.equal(sit(2, 'C'), 2); r.handle(0, { m: 'chair', seat: 3, kind: 'normal' });
  r.handle(0, { m: 'team', seat: 1, team: 0 }); r.handle(2, { m: 'team', seat: 2, team: 3 }); r.handle(2, { m: 'team', seat: 0, team: 1 }); assert.deepEqual(r.seats.map((s) => s.team), [0, 0, 3, 3]); r.handle(1, { m: 'look', look: { skin: 0, trim: 1, hair: 2, extra: 3, queen: true } }); ready(0, 1); assert.equal(r.phase, 'lobby'); ready(2); assert.equal(r.phase, 'play');
  const m = start(1)!; assert.equal(m.realms.length, 4); assert.equal(new Set(m.realms.map((q) => q.look.skin)).size, 4, 'nobody looks alike'); assert.equal(m.realms[m.side].look.queen, true); assert.deepEqual(m.realms.map((q) => q.team), [0, 0, 3, 3], 'allies are neighbours'); r.tick(); assert.ok(got[2].some((q) => q.m === 'snap'));
  r.leave(2); assert.equal(r.phase, 'play'); r.tick(); r.handle(0, { m: 'surrender' }); assert.equal(r.phase, 'play', 'the ally fights on'); r.handle(1, { m: 'surrender' }); assert.equal(r.phase, 'end'); assert.equal(r.sim!.over!.winner, 3); r.handle(0, { m: 'chair', seat: 2, kind: 'closed' }); ready(0, 1); assert.equal(r.phase, 'play'); assert.equal(start(0)!.realms.length, 3);
});
test('battle music needs a battle, not wolves or somebody passing by', () => {
  const home = { x: 0, z: 0 }, play = (ours: number, foes: { role: Role; mode?: string }[], sec: number, king = -99) => { const t = new Tension(); let out = 0; for (let i = 0; i < sec * 10; i++) out = t.read({ time: i / 10, units: [{ role: 'king', x: 100, z: 0, mode: 'idle' }, ...Array.from({ length: ours }, (_, k) => ({ role: 'knight', x: 100 + k, z: 5, mode: 'fight' }))], foes: foes.map((f, k) => ({ x: 100 + k, z: 7, mode: 'fight', ...f })) } as unknown as Snapshot, home, king); return out; };
  const w = (role: Role, n: number, mode = 'fight') => Array.from({ length: n }, () => ({ role, mode })); assert.equal(play(4, w('wolf', 3), 20), 0); assert.equal(play(0, w('knight', 1, 'walk'), 20), 0); assert.equal(play(1, w('knight', 1), 20), 0); assert.equal(play(3, w('knight', 3), 1), 0); assert.equal(play(4, w('knight', 4), 6), 2); assert.equal(play(0, w('knight', 1), 4, 1), 2);
});

test('Gromisław marches long before the baron does', () => {
  const first = (lord: Lord) => { let a = 5; const rnd = () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; }, s = new Siege(4), bot = new Warlord(1, 'normal', rnd, [0, 1], lord), keep = HOMES[0]; while (!s.over && s.time < 900) { s.step(); if (s.n % 2 === 0) for (const o of bot.think(s.view(1))) s.order(1, o); if (s.n % 20 === 0 && s.units.filter((u) => u.side === 1 && u.role === 'knight' && dist(u, keep) < 75).length > 1) return s.time; } return 900; };
  const bold = first('gromislaw'), calm = first('baron'); assert.ok(bold < 600, `he set out at ${bold}`); assert.ok(bold < calm - 60, `${bold} against ${calm}`);
});
test('the border of a land agrees with the land itself', () => {
  useMap('realm'); for (let x = -230; x <= 230; x += 11) for (let z = -170; z <= 170; z += 11) { const e = borderAt({ x, z }); assert.equal(e.b, biomeAt({ x, z })); assert.notEqual(e.next, e.b); assert.ok(e.m >= 0); }
});
test('Countess Żałoba digs pits, mans her walls with archers and waits for guests', () => {
  let a = 5; const rnd = () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; }, s = new Siege(5), bot = new Warlord(1, 'normal', rnd, [0, 1], 'hrabina'), run = (till: number, each?: () => void) => { while (!s.over && s.time < till) { s.step(); if (s.n % 2 === 0) for (const o of bot.think(s.view(1))) s.order(1, o); each?.(); } }, mine = (r: Role) => s.units.filter((u) => u.alive && u.side === 1 && u.role === r);
  run(660); assert.ok(mine('trap').filter((u) => u.built === 1).length >= 4, `${mine('trap').length} pits`); assert.ok(mine('archer').length >= 5, `${mine('archer').length} archers`); assert.equal(s.view(0).towers.filter((t) => t.kind === 'trap').length, 0, 'nobody is warned about them');
  assert.ok(mine('wall').some(w => w.built === 1 && diagonal(w.rot)));
  assert.ok(mine('gate').some(w => w.built === 1 && diagonal(w.rot)));
  assert.equal(mine('knight').filter((u) => dist(u, HOMES[0]) < 110).length, 0, 'she waits for guests');
});
test('the countess remarks on pits and failed assaults, from the snapshot alone', async () => {
  Object.assign(globalThis, { window: globalThis }); const { Rival } = await import('../client/src/rival.ts'), at = CASTLES[1], said: string[] = [];
  const voices = { talking: false, ready: () => true, exact: (line: string) => { said.push(line); return 0; } } as unknown as ConstructorParameters<typeof Rival>[3], troop = (n: number, p: { x: number; z: number } = at) => [{ role: 'king', x: 0, z: 0 }, ...Array.from({ length: n }, () => ({ role: 'knight', x: p.x, z: p.z }))], snap = (time: number, units: object[], towers: object[] = []) => ({ time, units, towers, hamlets: [] }) as unknown as Snapshot;
  const heard = async (lord: Lord, act: (r: InstanceType<typeof Rival>) => void) => { said.length = 0; const r = new Rival(lord, 0, 1, voices, () => {}, () => 0); r.receive(snap(10, troop(8))); act(r); await new Promise((ok) => setTimeout(ok, 900)); r.dispose(); return said.join(); };
  assert.equal(await heard('hrabina', (r) => { r.receive(snap(60, troop(8))); r.pit(at); }), 'hrabina-pit'); assert.equal(await heard('baron', (r) => { r.receive(snap(60, troop(8))); r.pit(at); }), 'baron-start', 'he keeps none');
  assert.equal(await heard('hrabina', (r) => { r.receive(snap(60, troop(8), [{ kind: 'trap', side: 0, x: at.x, z: at.z }])); r.pit(at); }), 'hrabina-start', 'the pit was mine');
  assert.equal(await heard('hrabina', (r) => { r.receive(snap(60, troop(8))); r.receive(snap(80, troop(2))); }), 'hrabina-routed'); assert.equal(await heard('hrabina', (r) => { r.receive(snap(60, troop(8))); r.receive(snap(80, troop(8, HOMES[0]))); }), 'hrabina-start', 'nobody was lost');
});

test('every village has a plan of its own and is worth as much as the others', () => {
  for (const id of ['realm', 'crown'] as const) {
    useMap(id); const plans = HAMLETS.map((h, k) => {
      const own = HOUSES.filter((_, i) => HOUSE_OF[i] === k); assert.equal(own.length, 4, `${id} ${k}`);
      for (const q of own) { const d = dist(q, h); assert.ok(d > CFG.captureRadius + 1.5 && d < VILLAGE_R[k], `${id} ${k}: ${d}`); assert.ok(roadDist(q) > 4, `${id} ${k}: a house on the road`); for (const o of own) assert.ok(o === q || dist(o, q) > 8, `${id} ${k}: houses run into each other`); }
      return own.flatMap((a, i) => own.slice(i + 1).map((b) => dist(a, b))).sort((a, b) => a - b);
    });
    // Distances between the houses do not change when a village is turned or mirrored.
    plans.forEach((a, i) => plans.forEach((b, j) => assert.ok(j <= i || a.some((d, k) => Math.abs(d - b[k]) > 0.5), `${id}: villages ${i} and ${j} are alike`)));
  }
  useMap('realm');
});

test('the books of the last screen add up to what was gathered', () => {
  const s = new Siege(4); run(s, CFG.tally * 3 + 1); s.finish(null, 'draw'); const o = s.over!; assert.equal(o.goods.length, 2); assert.equal(o.goods[0].length, 4);
  for (const q of s.sides) { const last = o.goods[q][3]; assert.equal(last.length, KINDS_OF_GOODS.length); assert.ok(Math.abs(last.reduce((a, b) => a + b, 0) - o.earned[q]) <= 3); o.goods[q].forEach((row, i) => row.forEach((n, k) => assert.ok(!i || n >= o.goods[q][i - 1][k]))); }
});

test('no more beds than a kingdom may fill, sites and storeys under way included', () => {
  const s = world(), { x, z } = CASTLES[0], why = (o: Parameters<typeof s.order>[1]) => { s.order(0, o); const e = s.view(0).events.find((q) => q.e === 'denied'); return e?.e === 'denied' ? e.why : null; };
  s.stock[0].wood = 500; (s as unknown as { forts: number[] }).forts[0] = 1; const first = s.add(0, 'cottage', { x: x + 16, z }); first.built = 1; const need = Math.ceil((S.roomDuel - S.room) / 10); for (let i = 1; i < need - 1; i++) s.add(0, 'cottage', { x: x + 16, z: z + i }).built = i < need - 2 ? 1 : 0;
  assert.equal(s.limit(0), S.room + (need - 2) * 10);
  const wood = s.stock[0].wood; assert.ok(s.limit(0) < S.roomDuel);
  assert.equal(why({ t: 'build', what: 'cottage', ids: [], x: x - 20, z }), null); assert.equal(s.stock[0].wood < wood, true); const left = s.stock[0].wood;
  assert.equal(why({ t: 'build', what: 'cottage', ids: [], x: x - 20, z: z + 16 }), 'full'); assert.equal(why({ t: 'upgrade', id: first.id }), 'full'); assert.equal(s.stock[0].wood, left);
});

test('cottages house more people by their own keep and respect the population cap', () => {
  const s = world();
  for (const side of s.sides) {
    const { x, z } = CASTLES[side];
    for (const [d, count] of [[22, 10], [23, 8], [40, 8], [41, 6]]) assert.equal(beds(side, { x: x + d, z }), count);
    const add = (d: number) => s.add(side, 'cottage', { x: x + d, z });
    add(16).built = 1; add(28).built = 1; add(44).built = 0.9;
    assert.equal(s.limit(side), S.room + 18);
    for (let i = 0; i * 6 < S.roomDuel; i++) add(45 + i * 8).built = 1;
    assert.equal(s.limit(side), S.roomDuel);
  }
});

test('three kingdoms can fill 100 beds while four retain the smaller limit', () => {
  for (const n of [3, 4]) {
    const teams = Array.from({ length: n }, (_, i) => i);
    const s = new Siege(7, ['king'], teams.map(() => 'even'), teams, 'crown');
    const { x, z } = CASTLES[0];
    for (let i = 0; i < 9; i++) s.add(0, 'cottage', { x: x + i, z }).built = 1;
    assert.equal(s.limit(0), n === 3 ? 100 : 88);
  }
});

test('losing a kingdom unlocks new beds, including after loading a four-seat save', () => {
  const match = () => new Siege(7, ['king'], ['even','even','even','even'], [0,0,1,1], 'crown');
  const s = match(), { x, z } = CASTLES[0];
  const full = (game: Siege) => {
    const v = game.view(0);
    return crowded(0, v.out, v.towers.filter(t => t.side === 0 && t.kind === 'cottage'));
  };
  for (let i = 0; i < 8; i++) s.add(0, 'cottage', { x: x + i, z }).built = 1;
  assert.equal(s.limit(0), 88);
  assert.ok(full(s));
  s.defeat([1], 'king');
  assert.equal(s.view(0).limit, 96);
  assert.equal(s.limit(2), S.room);
  assert.ok(!full(s));
  const loaded = match();
  loaded.restore(structuredClone(s.checkpoint()));
  assert.equal(loaded.limit(0), 96);
  assert.ok(!full(loaded));
  loaded.add(0, 'cottage', { x: x + 12, z }).built = 1;
  assert.equal(loaded.limit(0), 100);
  assert.ok(full(loaded));
});

test('a kingdom without a hut always gets one for nothing, and it is worth nothing when taken down', () => {
  const s = world(), hut = (x: number) => s.order(0, { t: 'build', what: 'hut', ids: [], x, z: -136 }), mine = () => s.units.filter((u) => u.alive && u.side === 0 && u.role === 'hut');
  s.stock[0].wood = 0; hut(-140); assert.equal(mine().length, 1); hut(-128); assert.equal(mine().length, 1);
  s.order(0, { t: 'raze', id: mine()[0].id }); assert.equal(mine().length, 0); assert.equal(s.stock[0].wood, 0);
  hut(-140); s.order(0, { t: 'undo' }); assert.equal(mine().length, 0); assert.equal(s.stock[0].wood, 0);
  hut(-140); mine()[0].built = 1; s.order(0, { t: 'raze', id: mine()[0].id }); assert.equal(s.stock[0].wood, 0);
  hut(-140); s.stock[0].wood = 100; hut(-128); const paid = 100 - s.stock[0].wood; assert.ok(paid > 0);
  s.order(0, { t: 'raze', id: mine()[1].id }); assert.ok(s.stock[0].wood <= 100);
});

test('bakery statistics count delivered batches across a rolling minute, including transport',()=>{
  const s=world(['king','peasant','peasant']), g=GRANARIES[0];
  stores(s);
  s.stock[0]={food:300,wood:400,flour:180,bread:0};
  s.order(0,{t:'build',what:'bakery',ids:[],x:g.x,z:g.z+16});
  run(s,40);
  const initial=s.stock[0].bread!;
  run(s,60);
  const report=s.view(0).towers.find(t=>t.kind==='bakery')!.shift!;
  assert.equal(report.seconds,60);
  assert.ok(report.output>0);
  assert.equal(report.output,s.stock[0].bread!-initial);
  assert.ok(report.work>0 && report.travel>0 && report.work+report.travel<=100);
});

test('a raid interrupts a baker without losing the batch, then production resumes',()=>{
  const s=world(['king','peasant']), g=GRANARIES[0];
  stores(s);
  s.stock[0]={food:300,wood:400,flour:8,bread:0};
  s.order(0,{t:'build',what:'bakery',ids:[],x:g.x,z:g.z+16});
  const baker=()=>s.units.find(u=>u.side===0 && u.folk===TOWN && u.mode==='work' && s.stock[0].flour===0);
  for(let i=0;i<500 && !baker();i++) s.step();
  const u=baker()!;
  assert.ok(u);
  const start={x:u.x,z:u.z};
  const raiders=[-1,1].map(d=>s.add(1,'knight',{x:u.x+d,z:u.z+6}));
  for(const q of raiders) s.order(1,{t:'stance',ids:[q.id],stance:'hold'});
  run(s,1);
  assert.ok(dist(u,start)>1 && u.mode==='walk');
  for(const q of raiders) q.alive=false;
  run(s,40);
  assert.equal(s.stock[0].bread,Math.floor(S.jobs.bakery.load*S.toil));
});

test('snapshot counts town residents and recruits separately from village workers and visitors', () => {
  const s = world(['king', 'knight']);
  const before = s.view(0);
  const local = s.add(0, 'peasant', HOMES[0]); local.folk = TOWN;
  const visitor = s.add(1, 'peasant', HOMES[0]); visitor.folk = TOWN;
  const villager = s.add(0, 'peasant', HAMLETS[0]); villager.folk = 0;
  s.queue[0].push({ role: 'archer', left: 3 });
  const now = s.view(0);
  assert.equal(now.people, before.people + 2);
  assert.equal(now.people, s.people(0));
  assert.equal(now.free, before.free + 1);
  assert.equal(now.folk.length, before.folk.length + 2);
  assert.ok(!now.folk.some(u => u.id === visitor.id));
  local.target = visitor;
  assert.equal(s.view(0).free, before.free);
  local.alive = false;
  assert.equal(s.view(0).people, s.people(0));
});
