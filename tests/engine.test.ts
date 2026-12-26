import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import test from 'node:test';
import { desk, type Tells } from '../client/src/desk.ts';
import { Engine, type Ask, type Say } from '../shared/engine.ts';
import { Room } from '../shared/room.ts';
import { HAMLETS } from '../shared/map.ts';
import { CFG } from '../shared/config.ts';
import type { ServerMsg, Snapshot } from '../shared/types.ts';
import { parse, parseSay } from '../shared/validate.ts';
import { Packer, Unpacker, type WireMsg } from '../shared/wire.ts';

/** A table of two people and two bots, whose host runs the match. Every line passes through JSON as over the network. */
function table(kinds = ['human', 'human', 'easy', 'normal']) {
  let now = 1000; const room = new Room('abcd', 'table', () => now), log: ServerMsg[][] = [[], []], lines = [0, 1].map(() => ({ pack: new Packer(), open: new Unpacker() }));
  const sends = [0, 1].map((i) => (m: ServerMsg) => { const q = lines[i].open.open(JSON.parse(JSON.stringify(lines[i].pack.pack(m))) as WireMsg); if (q) log[i].push(q); });
  room.join('A', sends[0], 'ta'); room.handle(0, { m: 'game', game: 'siege' }); room.handle(0, { m: 'reckon', by: 'host' }); room.join('B', sends[1], 'tb');
  kinds.forEach((k, i) => { if (i > 1) room.handle(0, { m: 'chair', seat: i, kind: k as 'easy' }); }); room.handle(0, { m: 'ready', on: true }); room.handle(1, { m: 'ready', on: true });
  const told = log[0].findLast((m) => m.m === 'engine')! as Extract<ServerMsg, { m: 'engine' }>, own: ServerMsg[] = [], wire = new Unpacker(), said: Say[] = [];
  const engine = new Engine(structuredClone(told.plan!), (m) => { said.push(m); const q = parseSay(JSON.stringify(m)); assert.ok(q, `refused: ${m.t}`); room.hear(told.key, q); }, (m) => { const q = wire.open(structuredClone(m)); if (q) own.push(q); }), line = (a: Ask) => engine.hear(structuredClone(a));
  const run = (n: number) => { for (let i = 0; i < n; i++) { now += 0.1; room.tick(); engine.tick(); } };
  return { room, log, sends, lines, engine, line, own, said, key: told.key, run, attach: () => { engine.fresh(); return room.attach(told.key, line); }, wait: (s: number) => { now += s; } };
}
const last = (l: ServerMsg[]): Snapshot => (l.findLast((m) => m.m === 'snap') as Extract<ServerMsg, { m: 'snap' }>).s;

test('the computer of the host runs the match and everybody sees his own view, no more', () => {
  const t = table(); assert.equal(t.room.sim, null); assert.ok(!t.log[1].some((m) => m.m === 'engine'), 'the plan and the key are for the host alone');
  assert.equal(t.room.attach('guess', t.line), false); t.run(5); assert.equal(t.own.length, 0, 'nothing runs before the table says so');
  assert.ok(t.attach()); const guest = t.engine.sim.sides.find((s) => s === (t.log[1].findLast((m) => m.m === 'start') as Extract<ServerMsg, { m: 'start' }>).side)!;
  for (let i = 0; i < 400; i++) {
    t.run(1); if (i % 40) continue; // The bots have not given orders at the moment of the view, so compare what does not depend on them.
    const got = last(t.log[1]); assert.equal(got.side, guest); assert.equal(got.time, t.engine.sim.view(guest).time);
  }
  assert.ok(t.said.every((m) => m.t !== 'view' || m.side === guest), 'no view of a bot or of the host is sent anywhere'); assert.ok(!t.log[0].some((m) => m.m === 'snap'), 'the host is not sent what he has');
  const id = last(t.log[1]).units.find((u) => u.role === 'knight')!.id, at = last(t.log[1]).units.find((u) => u.id === id)!; t.room.handle(1, { m: 'order', o: { t: 'move', ids: [id], x: at.x * 0.8, z: at.z * 0.8 } }); t.run(3);
  assert.equal(last(t.log[1]).units.find((u) => u.id === id)!.mode, 'walk');
});

test('views from the host are exactly those of `view()`', () => {
  const t = table(['human', 'human', 'closed', 'closed']); t.attach();
  for (let i = 0; i < 300; i++) { t.run(1); const s = last(t.log[1]); assert.deepEqual(s, JSON.parse(JSON.stringify(t.engine.sim.view(s.side)))); }
});

test('a guest comes back to a whole view, and his absence stops the match', () => {
  const t = table(); t.attach(); t.run(50); t.room.drop(1, t.sends[1]); t.run(1); assert.ok(t.engine.held); const time = t.engine.sim.time; t.run(20); assert.equal(t.engine.sim.time, time);
  t.lines[1].pack = new Packer(); t.lines[1].open = new Unpacker(); t.log[1].length = 0; assert.equal(t.room.join('B', t.sends[1], 'x', 'tb'), 1); t.run(3); assert.ok(t.engine.sim.time > time); assert.equal(last(t.log[1]).time, t.engine.sim.time);
});

test('a guest who leaves or gives up loses, and the end reaches everybody', () => {
  const t = table(['human', 'human', 'closed', 'closed']); t.attach(); t.run(20); t.room.handle(1, { m: 'surrender' }); const a = t.log[0].findLast((m) => m.m === 'end') as Extract<ServerMsg, { m: 'end' }>, b = t.log[1].findLast((m) => m.m === 'end') as typeof a;
  assert.ok(a && b); assert.equal(a.summary.reason, 'surrender'); assert.equal(a.summary.winner, a.summary.teams[a.side]); assert.equal(t.room.phase, 'end');
  t.room.handle(0, { m: 'ready', on: true }); t.room.handle(1, { m: 'ready', on: true }); assert.equal(t.room.phase, 'play'); const again = t.log[0].findLast((m) => m.m === 'engine') as Extract<ServerMsg, { m: 'engine' }>; assert.notEqual(again.key, t.key); assert.equal(t.room.attach(t.key, t.line), false, 'an old key opens nothing');
  const q = table(); q.attach(); q.run(20); q.room.leave(1); q.run(5); assert.ok(q.room.far!.out.filter(Boolean).length === 1); assert.equal(q.room.phase, 'play');
});

test('a short break of the line is mended, a long one ends the match at a table that stays', () => {
  const t = table(); t.attach(); t.run(20); t.room.detach(t.line); t.engine.held = true; t.run(30); assert.ok(t.log[1].some((m) => m.m === 'pause' && m.left !== null)); assert.ok(t.attach()); t.run(5); assert.equal(t.engine.held, false); assert.deepEqual(t.log[1].findLast((m) => m.m === 'pause'), { m: 'pause', left: null }); assert.equal(last(t.log[1]).time, t.engine.sim.time);
  t.room.detach(t.line); t.wait(40); t.run(1); assert.ok(t.log[1].some((m) => m.m === 'off')); assert.equal(t.room.phase, 'lobby'); assert.equal(t.room.reckon, 'server');
  for (const how of ['leave', 'lost'] as const) { const q = table(); q.attach(); q.run(10); if (how === 'leave') q.room.leave(0); else { q.room.handle(1, { m: 'lost' }); assert.equal(q.room.phase, 'play', 'a guest cannot call it off'); q.room.handle(0, { m: 'lost' }); } assert.equal(q.room.phase, 'lobby'); assert.ok(q.log[1].some((m) => m.m === 'off')); }
});

test('only the host chooses who runs the match, and the hooded mode stays on the server', () => {
  const room = new Room('abcd'); room.join('A', () => {}, 'a'); room.join('B', () => {}, 'b'); room.handle(1, { m: 'reckon', by: 'host' }); assert.equal(room.reckon, 'server'); room.handle(0, { m: 'reckon', by: 'host' }); assert.equal(room.reckon, 'host');
  room.handle(0, { m: 'ready', on: true }); room.handle(1, { m: 'ready', on: true }); assert.equal(room.phase, 'play'); assert.ok(room.sim && !room.far);
});

test('what a host says about the match is checked', () => {
  const bad = ['x', 'null', '{"t":"view","side":1,"w":{"m":"error","code":"full"}}', '{"t":"view","side":9,"w":{"m":"next","d":{}}}', '{"t":"view","side":1,"w":{"m":"next","d":{"set":{"a":"<img>"}}}}', '{"t":"view","side":1,"w":{"m":"next","d":{"set":{"a":"\\u003cimg>"}}}}', '{"t":"view","side":1,"w":{"m":"next","d":{"set":{"a":"\\" onclick="}}}}', '{"t":"over","summary":{}}', '{"t":"out","out":[1]}'];
  for (const q of bad) assert.equal(parseSay(q), null, q); assert.deepEqual(parseSay('{"t":"view","side":1,"w":{"m":"next","d":{"set":{}},"extra":1}}'), { t: 'view', side: 1, w: { m: 'next', d: { set: {} } } });
  assert.deepEqual(parse('{"m":"reckon","by":"host"}'), { m: 'reckon', by: 'host' }); assert.equal(parse('{"m":"reckon","by":"me"}'), null);
});

test('over a real network: the desk of the host serves a guest through the server', async () => {
  const PORT = 3923, proc = spawn(process.execPath, ['server/index.ts'], { env: { ...process.env, PORT: String(PORT) } }); await new Promise((r) => proc.stdout!.once('data', r));
  const until = async <T>(f: () => T | undefined) => { for (let i = 0; i < 800; i++) { const v = f(); if (v) return v; await new Promise((r) => setTimeout(r, 10)); } throw new Error('too long'); };
  const client = async (hello: object) => { const ws = new WebSocket(`ws://localhost:${PORT}/ws`), log: ServerMsg[] = [], wire = new Unpacker(); ws.onmessage = (e) => { const m = wire.open(JSON.parse(String(e.data))); if (m) log.push(m); }; await new Promise((r) => { ws.onopen = r; }); const send = (m: object) => ws.send(JSON.stringify(m)); send(hello); return { ws, log, send, find: <K extends ServerMsg['m']>(k: K) => until(() => log.findLast((m) => m.m === k) as Extract<ServerMsg, { m: K }> | undefined) }; };
  let d: ReturnType<typeof desk> | null = null; const socks: WebSocket[] = [];
  try {
    const old = await client({ m: 'create', name: 'Stary', v: 'inna' }); socks.push(old.ws); assert.equal((await old.find('error')).code, 'old');
    const a = await client({ m: 'create', name: 'A' }); socks.push(a.ws); const { code } = await a.find('room'); a.send({ m: 'game', game: 'siege' }); a.send({ m: 'reckon', by: 'host' });
    const b = await client({ m: 'join', code, name: 'B' }); socks.push(b.ws); await b.find('room'); a.send({ m: 'ready', on: true }); b.send({ m: 'ready', on: true });
    const { plan, key } = await a.find('engine'), own: Tells[] = []; d = desk((m) => own.push(m)); d.hear({ t: 'host', plan: plan!, key, code, url: `ws://localhost:${PORT}/engine` });
    const s = await b.find('snap'); assert.equal(s.s.side, 1); const id = s.s.units.find((u) => u.role === 'knight')!.id; b.send({ m: 'order', o: { t: 'move', ids: [id], x: 0, z: 0 } });
    await until(() => (b.log.findLast((m) => m.m === 'snap') as typeof s).s.units.find((u) => u.id === id)?.mode === 'walk'); assert.ok(own.length > 1); assert.ok(!a.log.some((m) => m.m === 'snap'));
    const thief = new WebSocket(`ws://localhost:${PORT}/engine`); socks.push(thief); const shut = new Promise<number>((r) => { thief.onclose = (e) => r(e.code); }); await new Promise((r) => { thief.onopen = r; }); thief.send(JSON.stringify({ code, key: 'guess' })); assert.equal(await shut, 4004);
    b.send({ m: 'surrender' }); assert.equal((await a.find('end')).summary.winner, 0); assert.equal((await b.find('end')).side, 1);
  } finally { d?.stop(); for (const w of socks) w.close(); proc.kill(); }
});

test('a guest pays tribute once through the host and a fresh snapshot keeps the signed terms',()=>{
  const t=table(['human','human','closed','closed']);
  assert.ok(t.attach());t.run(2);
  const sim=t.engine.sim, host=last(t.own).side, guest=last(t.log[1]).side;
  sim.owners[0]=guest;
  for (let i=0;i<CFG.siege.diplomacy.pressure;i++) sim.add(host,'knight',{x:HAMLETS[0].x+2*i,z:HAMLETS[0].z});
  t.engine.order({t:'propose',to:guest,terms:{kind:'demand',hamlet:0}});
  t.run(2);
  const offer=last(t.log[1]).offers![0];
  assert.deepEqual(offer.terms,{kind:'demand',hamlet:0});
  assert.equal(last(t.log[1]).proposalWait,undefined);
  const amount=sim.stock[guest].wood;
  const reply=parse(JSON.stringify({m:'order',o:{t:'answer',id:offer.id,yes:true,tribute:true}}));
  assert.ok(reply);
  t.room.handle(1,reply);t.room.handle(1,reply);
  assert.equal(sim.stock[guest].wood,amount-CFG.siege.diplomacy.tribute);
  t.run(2);t.engine.fresh();t.run(1);
  assert.deepEqual(last(t.log[1]).offers,[]);
  assert.deepEqual(last(t.log[1]).accords,last(t.own).accords);
  assert.deepEqual(last(t.log[1]).accords![0].protected,[0]);
});

test('a guest can pause their mills through the host and resume just one',()=>{
  const t=table();assert.ok(t.attach());t.run(5);
  const sim=t.engine.sim,owner=last(t.log[1]).side,other=last(t.own).side;
  const a=sim.add(owner,'mill',HAMLETS[0]),b=sim.add(owner,'mill',HAMLETS[1]);
  const foreign=sim.add(other,'mill',HAMLETS[2]);
  const set=(id:number,all:boolean,paused:boolean)=>{
    const msg=parse(JSON.stringify({m:'order',o:{t:'production',id,all,paused}}));
    assert.ok(msg);
    t.room.handle(1,msg);t.run(5);
    return last(t.log[1]).towers.filter(w=>w.paused).map(w=>w.id);
  };
  assert.deepEqual(set(foreign.id,true,true),[]);
  assert.deepEqual(set(a.id,true,true),[a.id,b.id]);
  assert.deepEqual(set(a.id,false,false),[b.id]);
  assert.ok(!foreign.paused);
});
