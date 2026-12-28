import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CFG } from '../shared/config.ts';
import { CASTLES, HOMES, dist } from '../shared/map.ts';
import { Siege, allies } from '../shared/siege.ts';
import type { GameEvent, Side } from '../shared/types.ts';
import { parse } from '../shared/validate.ts';
import { Warlord } from '../shared/warlord.ts';

const S = CFG.siege, world = (teams: number[] = [0, 1, 2, 3]) => { const s = new Siege(7, ['king'], teams.map(() => 'even' as const), teams); for (const k of s.sides) s.stock[k] = { food: 200, wood: 200, stone: 50, flour: 0, bread: 100 }; return s; };
const run = (s: Siege, sec: number) => { for (let i = 0; i < sec * CFG.tick; i++) s.step(); }, heard = (s: Siege, side: Side) => s.view(side).events.map((e: GameEvent) => e.e), offer = (s: Siege, side: Side) => s.view(side).offers![0];

test('goods change hands only when both sides agree and both still have them', () => {
  const s = world(); s.order(0, { t: 'offer', to: 1, give: { wood: 60 }, want: { stone: 20 } }); assert.equal(s.stock[0].wood, 200); assert.ok(heard(s, 1).includes('offer'));
  assert.equal(s.view(2).offers!.length, 0, 'nobody else hears of it'); assert.ok(!heard(s, 2).includes('offer')); s.order(2, { t: 'answer', id: offer(s, 1).id, yes: true }); assert.equal(s.stock[0].wood, 200, 'only the one who was asked may answer');
  s.order(1, { t: 'answer', id: offer(s, 1).id, yes: true }); assert.deepEqual([s.stock[0].wood, s.stock[0].stone, s.stock[1].wood, s.stock[1].stone], [140, 70, 260, 30]); assert.equal(s.view(1).offers!.length, 0); assert.ok(heard(s, 0).includes('deal'));
  s.order(0, { t: 'offer', to: 1, give: { wood: 500 }, want: { stone: 1 } }); assert.equal(s.view(1).offers!.length, 0, 'nobody offers what he lacks');
  s.order(0, { t: 'offer', to: 1, give: { wood: 100 }, want: { stone: 10 } }); s.stock[0].wood = 5; s.order(1, { t: 'answer', id: offer(s, 1).id, yes: true }); assert.equal(s.stock[1].stone, 30); assert.equal(s.stock[0].wood, 5);
  s.order(1, { t: 'offer', to: 0, give: { food: 50 }, want: {} }); assert.equal(Math.round(s.stock[0].food), 250, 'a gift needs no answer'); s.order(0, { t: 'offer', to: 1, give: { food: 10 }, want: { wood: 1 } }); run(s, S.offer + 1); assert.equal(s.view(1).offers!.length, 0, 'an old offer is withdrawn');
});

test('alliances need a lone kingdom and somebody left to fight', () => {
  assert.equal(allies(0, 1, [0, 1], [false, false]), false); assert.equal(allies(0, 1, [0, 1, 2], [false, false, false]), true); assert.equal(allies(0, 1, [0, 1, 2], [false, false, true]), false); assert.equal(allies(0, 2, [0, 0, 1, 1], [false, false, false, false]), false);
  const s = world(), k = s.add(1, 'knight', { x: HOMES[0].x + 8, z: HOMES[0].z }), mine = s.add(0, 'knight', { x: HOMES[0].x + 10, z: HOMES[0].z }); run(s, 1); assert.ok(s.view(0).foes.some((f) => f.role === 'knight'));
  s.order(1, { t: 'pact', to: 0 }); s.order(0, { t: 'answer', id: offer(s, 0).id, yes: false }); assert.ok(!s.friend(0, 1)); assert.ok(heard(s, 1).includes('refused')); s.order(1, { t: 'pact', to: 0 }); s.order(0, { t: 'answer', id: offer(s, 0).id, yes: true });
  assert.ok(s.friend(0, 1)); assert.deepEqual(s.view(2).teams, s.teams); const v = s.view(0); assert.ok(!v.foes.some((f) => f.side === 1)); assert.ok(v.mates.some((f) => f.role === 'knight')); const hp = [k.hp, mine.hp]; run(s, 5); assert.ok(k.hp >= hp[0] && mine.hp >= hp[1], 'they stop fighting');
  s.order(2, { t: 'pact', to: 0 }); s.order(0, { t: 'answer', id: offer(s, 0).id, yes: true }); assert.ok(s.friend(1, 2)); s.order(3, { t: 'pact', to: 0 }); assert.equal(s.view(0).offers!.length, 0, 'no peace for everybody');
});

test('a pact made on the way is no shared victory: it ends once no rival is left', () => {
  const s = world(), join = (from: Side) => { s.order(from, { t: 'pact', to: 0 }); s.order(0, { t: 'answer', id: offer(s, 0).id, yes: true }); }, h = HOMES[1], k = s.add(1, 'knight', { x: h.x + 6, z: h.z + 6 }); join(1); join(2); assert.ok(!s.truce());
  s.defeat([3], 'king'); assert.equal(s.over, null, 'friends by pact play on'); assert.ok(heard(s, 0).includes('truce'));
  const bot = new Warlord(1, 'normal', () => 0.5, [0, 1, 2, 3]); let left = 0; for (let i = 0; i < (S.truce[1] + 5) * CFG.tick && !left; i++) { s.step(); if (bot.due(s.time)) for (const o of bot.think(s.view(1))) if (o.t === 'betray') { left = s.time; s.order(1, o); } }
  assert.ok(left >= S.truce[0]); assert.ok(!s.friend(0, 1)); assert.ok(s.friend(0, 2)); assert.equal(k.side, 1, 'his soldiers stay'); assert.deepEqual(s.view(0).traitors, []);
  s.defeat([1], 'king'); assert.equal(s.over, null); s.order(0, { t: 'betray' }); assert.ok(!s.friend(0, 2)); s.defeat([2], 'king'); assert.equal(s.over!.winner, s.over!.teams[0]); assert.equal(s.over!.teams.filter((t) => t === s.over!.winner).length, 1);
});

test('those who sat down as a team still win together, and stay together when a pact ends', () => {
  const s = world([0, 0, 1, 2]); s.order(2, { t: 'pact', to: 0 }); s.order(0, { t: 'answer', id: offer(s, 0).id, yes: true }); s.defeat([3], 'king'); assert.equal(s.over, null); s.order(0, { t: 'betray' }); assert.ok(s.friend(0, 1)); assert.ok(!s.friend(0, 2)); s.defeat([2], 'king'); assert.equal(s.over!.winner, s.over!.teams[1]);
});

test('whoever betrays his allies loses his soldiers to them', () => {
  const s = world([0, 0, 1, 1]), h = HOMES[0], men = [0, 1, 2, 3].map((i) => s.add(0, 'knight', { x: h.x + 6 + i * 2, z: h.z + 6 })), ram = s.add(0, 'ram', { x: h.x - 8, z: h.z + 8 }), lad = s.add(0, 'peasant', { x: h.x - 4, z: h.z + 6 }); lad.folk = 1000; const king = s.king(0); run(s, 1); s.view(0); s.view(1);
  s.order(0, { t: 'betray' }); assert.ok(!s.friend(0, 1)); assert.ok(!s.friend(0, 2)); assert.ok([...men, ram].every((u) => u.side === 1)); assert.equal(king.side, 0); assert.equal(lad.side, 0, 'farmers do not care');
  for (const k of s.sides) assert.ok(heard(s, k).includes('betrayed')); assert.deepEqual(s.view(3).traitors, [0]); const hp = king.hp; run(s, 3); assert.equal(king.hp, hp, 'they hesitate'); assert.ok(s.view(0).foes.length >= 4); assert.equal(s.view(0).units.length, 1); run(s, 12); assert.ok(king.hp < hp || !king.alive);
  const t = world(); t.order(0, { t: 'betray' }); assert.deepEqual(t.teams, [0, 1, 2, 3], 'nobody to betray'); assert.equal(heard(t, 0).includes('betrayed'), false);
});

test('walls between new friends open, and close again', () => {
  const s = world([0, 1, 2]), c = CASTLES[0]; s.order(0, { t: 'wall', ids: [], ax: c.x + 20, az: c.z + 20, bx: c.x + 20, bz: c.z + 32 }); s.order(0, { t: 'build', ids: [], what: 'gate', x: c.x + 20, z: c.z + 26 }); run(s, 6); s.order(1, { t: 'pact', to: 0 }); s.order(0, { t: 'answer', id: offer(s, 0).id, yes: true }); assert.ok(s.view(1).towers.some((t) => t.side === 0), 'allies see each other');
  s.order(1, { t: 'betray' }); run(s, 1); assert.ok(!s.view(1).towers.some((t) => t.side === 0));
});

test('a bot takes a good deal, refuses a bad one and never trusts a traitor', () => {
  const say = (give: object, want: object) => { const s = world([0, 1]), b = new Warlord(1, 'normal', () => 0.5); s.order(0, { t: 'offer', to: 1, give, want }); run(s, 4); return b.think(s.view(1)).find((o) => o.t === 'answer') as { yes: boolean }; }; assert.equal(say({ wood: 100 }, { stone: 20 }).yes, true); assert.equal(say({ wood: 10 }, { stone: 30 }).yes, false);
  const s = world([0, 0, 1, 2]); s.order(0, { t: 'betray' }); s.order(0, { t: 'pact', to: 2 }); run(s, 4); const o = new Warlord(2, 'normal', () => 0.1, [3, 0, 1, 2]).think(s.view(2)).find((q) => q.t === 'answer') as { yes: boolean }; assert.equal(o.yes, false); assert.ok(dist(HOMES[0], HOMES[1]) > 0);
});

test('diplomatic messages are checked', () => {
  const p = (o: object) => parse(JSON.stringify({ m: 'order', o })); assert.deepEqual(p({ t: 'offer', to: 1, give: { wood: 5, stone: 0 }, want: {} }), { m: 'order', o: { t: 'offer', to: 1, give: { wood: 5 }, want: {} } });
  for (const bad of [{ t: 'offer', to: 1, give: { wood: -5 }, want: {} }, { t: 'offer', to: 1, give: { wood: 1.5 }, want: {} }, { t: 'offer', to: 1, give: {}, want: {} }, { t: 'offer', to: 9, give: { wood: 5 }, want: {} }, { t: 'pact', to: -1 }, { t: 'answer', id: 'x', yes: true }]) assert.equal(p(bad), null, JSON.stringify(bad)); assert.deepEqual(p({ t: 'betray' }), { m: 'order', o: { t: 'betray' } });
});

test('a pact clears the chase path and a former enemy saved behind a temporary target', () => {
  const s = world(), at = {x:-60,z:-60};
  const u = s.add(0,'knight',at), ally = s.add(1,'knight',{x:-52,z:-60});
  const other = s.add(0,'spear',{x:-60,z:-64}), wall = s.add(2,'wall',{x:-56,z:-64});
  u.target = ally; u.mode = 'walk'; u.path = [{x:ally.x,z:ally.z}];
  other.target = wall; other.after = ally;
  s.order(1,{t:'pact',to:0});
  s.order(0,{t:'answer',id:offer(s,0).id,yes:true});
  assert.ok(s.friend(0,1));
  assert.equal(u.target,null);
  assert.equal(u.path.length,0);
  assert.equal(other.target,wall);
  assert.equal(other.after,null);
});
