import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../shared/bot.ts';
import { Siege } from '../shared/siege.ts';
import { Sim } from '../shared/sim.ts';
import { Warlord } from '../shared/warlord.ts';
import { Packer, Unpacker, type WireMsg } from '../shared/wire.ts';
import type { Level, ServerMsg, Side, Snapshot } from '../shared/types.ts';

const chance = (a: number) => () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; };
const over = (m: WireMsg) => JSON.parse(JSON.stringify(m)) as WireMsg;

/** Plays bots against each other and compares what a player should see with what arrives. */
function follow(sim: Sim, minds: { think(s: Snapshot): Parameters<Sim['order']>[1][] }[], sec: number) {
  const ends = sim.sides.map(() => ({ out: new Packer(), in: new Unpacker() })); let whole = 0, sent = 0;
  while (!sim.over && sim.time < sec) {
    sim.step(); for (const s of sim.sides) {
      const v = sim.view(s), m: ServerMsg = { m: 'snap', s: v }, text = JSON.stringify(ends[s].out.pack(m)), got = ends[s].in.open(over(JSON.parse(text)));
      assert.deepEqual(got, JSON.parse(JSON.stringify(m)), `side ${s} at ${sim.time}`); whole += JSON.stringify(m).length; sent += text.length;
      if (sim.n % 3 === 0 && !sim.over && !sim.out[s]) for (const o of minds[s].think(v)) sim.order(s, o);
    }
  }
  return sent / whole;
}

test('what arrives is what the rules let out, and most of it is not sent twice', () => {
  const r = chance(9), even = (n: number): Level[] => Array.from({ length: n }, () => 'even'), teams = [0, 1, 2, 2];
  const hoods = follow(new Sim(4), [0, 1].map((s) => new Bot(s as Side, 'normal', r)), 130); assert.ok(hoods < 0.45, `hoods: ${hoods}`);
  const siege = follow(new Siege(4, undefined, even(4), teams), teams.map((_, s) => new Warlord(s as Side, 'normal', r, teams)), 170); assert.ok(siege < 0.3, `siege: ${siege}`);
});

test('a new match and a new connection begin with a whole snapshot', () => {
  const sim = new Sim(2), snap = (): ServerMsg => ({ m: 'snap', s: sim.view(0) }), out = new Packer(), first = out.pack(snap()); assert.equal(first.m, 'snap'); sim.step(); const next = out.pack(snap()); assert.equal(next.m, 'next');
  assert.equal(new Unpacker().open(over(next)), null, 'nothing to build on'); out.pack({ m: 'start', game: 'hoods', map: 'valley', side: 0, realms: [] }); assert.equal(out.pack(snap()).m, 'snap');
});

test('the last snapshot stays as it was when the next one arrives', () => {
  const sim = new Sim(2), out = new Packer(), end = new Unpacker(), read = () => (end.open(over(out.pack({ m: 'snap', s: sim.view(0) }))) as { s: Snapshot }).s; const a = read(), was = JSON.stringify(a);
  sim.order(0, { t: 'move', ids: a.units.map((u) => u.id), x: 0, z: 0 }); for (let i = 0; i < 5; i++) { sim.step(); read(); } assert.equal(JSON.stringify(a), was);
});

test('mixed removals, new rows and position changes preserve the order of the surviving troops', () => {
  const s = new Siege(7, ['king']), out = new Packer(), end = new Unpacker();
  const snap = s.view(0), king = snap.units[0];
  const send = (ids: number[], moved = false) => {
    const units = ids.map(id => ({
      ...king, id, x: id + (moved ? 0.25 : 0), z: -id,
      ...(moved ? {} : { route: [{ x: id, z: 7 }] }),
    }));
    const msg = { m: 'snap' as const, s: { ...snap, units, forests: [[1, moved ? 3 : 2]] as [number, number][] } };
    const wire = over(out.pack(msg));
    assert.deepEqual(end.open(wire), over(msg));
    return wire.m === 'next' ? wire.d : undefined;
  };
  send([1, 2, 3, 4, 5, 6, 7]);
  const delta = send([8, 2, 9, 5, 10], true)!;
  assert.deepEqual(delta.lists.units?.off, [0, 2, 3, 5, 6]);
  assert.deepEqual(delta.lists.units?.add?.map(([at]) => at), [0, 2, 4]);
  assert.deepEqual(delta.set.forests, [[1, 3]]);
  assert.equal(send([8, 2, 9, 5, 10], true)?.lists.units, undefined);
  assert.ok(send([2, 8, 5])?.lists.units?.all);
  assert.deepEqual(send([])?.lists.units?.off, [0, 1, 2]);
  send([11]);
});
