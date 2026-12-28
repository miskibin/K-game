import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CFG } from '../shared/config.ts';
import { CASTLES, H, W, choice, dist, useMap, type MapId } from '../shared/map.ts';
import { sailing, shipAt, spotted } from '../shared/ship.ts';
import { Siege } from '../shared/siege.ts';
import type { Side } from '../shared/types.ts';
import { Warlord } from '../shared/warlord.ts';

const C = CFG.siege.ship;
/** A match without wolves or bots, with the clock set to `time`. */
const at = (time: number, teams = [0, 1], map?: MapId) => { const s = new Siege(7, ['king'], teams.map(() => 'even' as const), teams, map); s.n = time * CFG.tick; return s; };
const put = (s: Siege, side: Side, x: number, z: number) => { const k = s.king(side); k.x = x; k.z = z; k.path = []; return k; };
const run = (s: Siege, seconds: number, each: () => void) => { for (let i = 0; i < seconds * CFG.tick; i++) { s.step(); each(); } };
const bells = (s: Siege, side: Side) => s.view(side).events.filter((e) => e.e === 'bell');
/** A place by the sea far from every castle. */
const cove = () => { const all = []; for (let x = -W / 2 + 20; x < W / 2; x += 10) all.push({ x, z: -H / 2 + 20 }, { x, z: H / 2 - 20 }); return all.sort((a, b) => Math.min(...CASTLES.map((c) => dist(b, c))) - Math.min(...CASTLES.map((c) => dist(a, c))))[0]; };

test('the ship keeps off every land and passes every stretch of its coast once a lap', () => {
  for (const n of [2, 3, 4]) for (const id of choice(n)) {
    useMap(id); const way = Array.from({ length: C.lap }, (_, i) => shipAt(C.start + i));
    for (const p of way) assert.ok(Math.max(Math.abs(p.x) - W / 2, Math.abs(p.z) - H / 2) > 35, id);
    for (let x = -W / 2 + 5; x < W / 2; x += 10) for (const z of [-H / 2 + 5, H / 2 - 5, -H / 2 + 40, H / 2 - 40]) assert.ok(way.some((p) => spotted(p, { x, z })), `${id} ${x} ${z}`);
    for (let z = -H / 2 + 5; z < H / 2; z += 10) for (const x of [-W / 2 + 5, W / 2 - 5, -W / 2 + 40, W / 2 - 40]) assert.ok(way.some((p) => spotted(p, { x, z })), `${id} ${x} ${z}`);
    assert.ok(!way.some((p) => spotted(p, { x: 0, z: 0 })), id);
  }
});

test('a king hiding by the sea is rung for once a lap, and everybody hears it', () => {
  const s = at(C.start), p = cove(), k = put(s, 1, p.x, p.z); assert.ok(dist(k, CASTLES[1]) > CFG.siege.land);
  const heard: number[][] = [[], []]; run(s, C.lap, () => { for (const q of s.sides) for (const e of bells(s, q)) if (e.e === 'bell') { assert.equal(e.side, 1); assert.ok(dist(e, k) < 1); heard[q].push(s.time); } });
  assert.equal(heard[0].length, 1); assert.deepEqual(heard[0], heard[1]);
});

test('the ship says nothing about a king inland, on his own land, or before it sails', () => {
  for (const [time, place] of [[C.start, () => ({ x: 0, z: 0 })], [C.start, () => CASTLES[1]], [C.start - C.lap - 5, cove]] as const) {
    const s = at(time), p = place(); put(s, 1, p.x, p.z); let n = 0; run(s, C.lap, () => { n += bells(s, 0).length; }); assert.equal(n, 0);
  }
});

test('a lord sends a small troop where the bell rang, but not into a crowd', () => {
  for (const crowd of [false, true]) {
    const s = at(400), p = cove(), bot = new Warlord(0, 'normal', () => 0.5); for (let i = 0; i < 8; i++) s.add(0, 'knight', { x: CASTLES[0].x + 12 + i * 2, z: CASTLES[0].z + 14 }); s.step();
    const v = s.view(0); v.events.push({ e: 'bell', side: 1, ...p });
    if (crowd) for (let i = 0; i < 4; i++) v.foes.push({ id: `c${i}`, side: 1, x: p.x + i, z: p.z, mode: 'idle', masked: false, load: null, role: 'knight', hp: 1 });
    const sent = bot.think(v).filter((o) => o.t === 'move' && dist(o, p) < 1); assert.equal(sent.length, crowd ? 0 : 1);
    if (!crowd) assert.ok(sent[0].t === 'move' && sent[0].ids.length >= CFG.bots.hunt.least && sent[0].ids.length <= CFG.bots.hunt.most);
  }
});

test('a king with an army around him is not rung for, a king with a few guards is', () => {
  for (const [men, times] of [[C.escort, 0], [C.escort - 1, 1]]) {
    const s = at(C.start), p = cove(), k = put(s, 1, p.x, p.z); for (let i = 0; i < men; i++) s.add(1, i % 2 ? 'knight' : 'archer', { x: k.x + i - 2, z: k.z + Math.sign(-k.z) * 3 });
    let n = 0; run(s, C.lap, () => { n += bells(s, 0).length; }); assert.equal(n, times, `${men} soldiers`);
  }
});

test('the ship rests between its rounds and rings for nobody meanwhile', () => {
  const end = C.start + C.lap; assert.ok(sailing(C.start) && sailing(end - 1) && !sailing(end) && !sailing(end + C.pause - 1) && sailing(end + C.pause));
  assert.deepEqual(shipAt(end + 5), shipAt(C.start)); useMap('realm'); const q = shipAt(C.start), s = at(end + 2), k = put(s, 1, 0, -H / 2 + 20); assert.ok(spotted(q, k)); let n = 0; run(s, 30, () => { n += bells(s, 0).length; }); assert.equal(n, 0);
});
