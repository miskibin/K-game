import assert from 'node:assert/strict';
import test from 'node:test';
import { CFG } from '../shared/config.ts';
import { CRAZES, trailhead } from '../shared/deeds.ts';
import { CASTLES, HAMLETS, HOMES, dist, useMap } from '../shared/map.ts';
import { findPath } from '../shared/path.ts';
import { Room } from '../shared/room.ts';
import type { Siege } from '../shared/siege.ts';
import { WILD, isFighter } from '../shared/sim.ts';
import { GRADES, TRAIL, type Grade } from '../shared/trail.ts';
import type { GameEvent, Order, Snapshot } from '../shared/types.ts';
import { lightOf } from '../client/src/daylight.ts';

const enter = (id: string, grade: Grade = 'normal') => { const r = new Room('solo', 'solo'), heard: GameEvent[] = []; r.march({ stage: TRAIL.findIndex((q) => q.id === id), grade }); r.join('Ty', (m) => { if (m.m === 'snap') heard.push(...m.s.events); }, 'me'); r.handle(0, { m: 'ready', on: true }); return { r, sim: r.sim as Siege, heard }; };
const play = (r: Room, until: () => boolean, seconds: number) => { for (let i = 0; i < seconds * CFG.tick && !until() && r.phase === 'play'; i++) r.tick(); };

test('the second chapter asks for something else in each skirmish', () => {
  const second = TRAIL.filter((q) => q.chapter === 1); assert.equal(second.length, 4);
  assert.equal(new Set(second.map((q) => q.deed?.normal.t)).size, 4); assert.equal(new Set(second.map((q) => q.map)).size, 4);
  for (const q of second) for (const g of GRADES) assert.equal(q.deed![g].t, q.deed!.normal.t);
});

test('beasts of the night howl first, come by a new road each time and go for the castle; dawn wins', () => {
  const { r, sim, heard } = enter('night'); const horde = () => heard.filter((e) => e.e === 'horde');
  for (const way of ['east', 'north', 'south'] as const) assert.ok(findPath(trailhead(way), HOMES[0]).length, way);
  const waves = TRAIL.find((q) => q.id === 'night')!.deed!.normal; assert.ok(waves.t === 'night');
  play(r, () => horde().length > 0, waves.waves[0][0] + 3); assert.equal(horde()[0].come, false);
  play(r, () => horde().length > 1, CFG.siege.horde.howl + 3); assert.equal(horde()[1].come, true); assert.equal(horde()[1].road, horde()[0].road);
  const beasts = sim.units.filter((u) => u.alive && u.side === WILD && dist(u, trailhead(horde()[0].road)) < 20); assert.equal(beasts.length, waves.waves[0][1]);
  const far = Math.min(...beasts.map((u) => dist(u, CASTLES[0]))); for (let i = 0; i < 12 * CFG.tick; i++) r.tick();
  assert.ok(Math.min(...beasts.filter((u) => u.alive).map((u) => dist(u, HOMES[0])), far - 21) < far - 20);
  const king = sim.king(0); while (!sim.over && sim.time < 1000) { king.hp = 1e6; r.tick(); }
  assert.deepEqual([sim.over?.reason, sim.over?.winner], ['dawn', 0]);
  const roads = horde().filter((e) => e.come).map((e) => e.road); assert.equal(roads.length, waves.waves.length); roads.slice(1).forEach((q, i) => assert.notEqual(q, roads[i])); useMap('realm');
});

test('a saved night goes on with the same beasts', () => {
  const { r, sim } = enter('night'); play(r, () => sim.time > 205, 230); const was = sim.view(0).deed, back = Room.restore(structuredClone(r.checkpoint())), again = back.sim as Siege;
  assert.ok(was?.t === 'night' && was.beasts > 0); assert.deepEqual(again.view(0).deed, was); back.reconnectSolo(() => {}); for (let i = 0; i < 30; i++) back.tick(); assert.ok(again.time > sim.time); useMap('realm');
});

test('an army on the march builds and buys nothing, and a freed village joins it once', () => {
  const { r, sim, heard } = enter('march'); assert.equal(sim.view(0).free, 0);
  for (const o of [{ t: 'build', ids: [], x: HOMES[0].x + 20, z: HOMES[0].z, what: 'hut' }, { t: 'buy', role: 'knight' }, { t: 'trade', good: 'wood', buy: true }] as Order[]) { sim.order(0, o); assert.ok(sim.view(0).events.some((e) => e.e === 'denied' && e.why === 'march'), o.t); }
  assert.ok(sim.works(1).length > 20, 'the castle stands'); const free = sim.owners.findIndex((o) => o === null), h = HAMLETS[free], army = () => sim.units.filter((u) => u.alive && u.side === 0 && isFighter(u.role)).length, was = army();
  const scout = sim.units.find((u) => u.side === 0 && u.role === 'knight')!; scout.x = h.x; scout.z = h.z; play(r, () => heard.some((e) => e.e === 'band'), 30);
  assert.ok(army() > was); const now = sim.view(0).deed; assert.ok(now?.t === 'march' && !now.bands[free] && now.bands.filter((b) => b).length === HAMLETS.length - 1);
  const wood = sim.stock[0].wood; for (let i = 0; i < 30 * CFG.tick; i++) r.tick(); assert.equal(sim.stock[0].wood, wood, 'no goods come in'); assert.equal(sim.view(0).free, 0, 'and nobody settles'); useMap('realm');
});

test('a march without soldiers is lost at once, and dusk ends it too', () => {
  const a = enter('march'); for (const u of a.sim.units) if (u.side === 0 && isFighter(u.role)) { u.hp = 0; u.alive = false; } for (let i = 0; i < 12; i++) a.r.tick(); assert.deepEqual([a.sim.over?.reason, a.sim.over?.winner], ['rout', 1]);
  const b = enter('march'); play(b.r, () => !!b.sim.over, 1000); assert.deepEqual([b.sim.over?.reason, b.sim.over?.winner], ['dusk', 1]); useMap('realm');
});

test('the fair pays three times for the good of the hour, and the fullest treasuries win', () => {
  const { r, sim } = enter('fair'), d = sim.view(0).deed!; assert.ok(d.t === 'fair' && CRAZES.includes(d.craze)); assert.equal(sim.view(0).armistice, undefined);
  const [lot, , price] = CFG.siege.civic.prices[d.craze], other = CRAZES.find((k) => k !== d.craze)!; sim.stock[0][d.craze] = lot; sim.stock[0][other] = CFG.siege.civic.prices[other][0]; sim.stock[0].gold = 0;
  sim.order(0, { t: 'trade', good: d.craze, buy: false }); assert.equal(sim.stock[0].gold, price * d.times); sim.order(0, { t: 'trade', good: other, buy: false }); assert.equal(sim.stock[0].gold, price * d.times + CFG.siege.civic.prices[other][2]);
  play(r, () => { const q = sim.view(0).deed; return q?.t === 'fair' && q.craze !== d.craze; }, 80); const q = sim.view(0).deed; assert.ok(q?.t === 'fair' && q.craze !== d.craze);
  sim.stock[1].gold = d.goal; for (let i = 0; i < 12; i++) r.tick(); assert.deepEqual([sim.over?.reason, sim.over?.winner], ['purse', 0]); useMap('realm');
});

test('lords at the fair sell for gold and reach the goal by themselves', () => {
  const { r, sim } = enter('fair'); play(r, () => !!sim.over, 1800); assert.equal(sim.over?.reason, 'purse'); assert.equal(sim.over?.winner, 1); useMap('realm');
});

test('each stroke of the bell counts the villages a team holds', () => {
  const { r, sim, heard } = enter('bells'); sim.owners[0] = 0; sim.owners[1] = 1; sim.owners[2] = 2; play(r, () => heard.some((e) => e.e === 'toll'), 62);
  const toll = heard.find((e) => e.e === 'toll')!, d = sim.view(0).deed!; assert.ok(d.t === 'bells' && toll.gain[0] >= 2 && toll.gain[1] >= 1); assert.deepEqual(d.song, toll.gain);
  play(r, () => !!sim.over, 1800); assert.ok(sim.over && ['toll', 'king'].includes(sim.over.reason)); useMap('realm');
});

test('each trial has a sky of its own', () => {
  const night = (left: number) => lightOf({ t: 'night', left, of: 900, wave: 0, waves: 6, next: null, beasts: 0 }, 900 - left), march = (left: number) => lightOf({ t: 'march', left, of: 900, bands: [] }, 900 - left);
  assert.ok(night(450).dusk > 0.9 && night(0).dusk < 0.2 && night(5).dawn > 0.5); assert.equal(march(500).dusk, 0); assert.equal(march(0).dusk, 1);
  const s = {} as Partial<Snapshot>; assert.deepEqual(lightOf(s.deed, 348), { dawn: 1, dusk: 0.5 });
});
