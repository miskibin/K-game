import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { Unpacker } from '../shared/wire.ts';
import type { ServerMsg } from '../shared/types.ts';

const PORT = 3917;
let proc: ReturnType<typeof spawn>;
before(async () => { proc = spawn(process.execPath, ['server/index.ts'], { env: { ...process.env, PORT: String(PORT) } }); await new Promise((r) => proc.stdout!.once('data', r)); });
after(() => { proc.kill(); });

class Client {
  log: ServerMsg[] = []; wire = new Unpacker(); ws = new WebSocket(`ws://localhost:${PORT}/ws`); open = new Promise((r) => this.ws.once('open', r));
  constructor() { this.ws.on('message', (d) => this.log.push(this.wire.open(JSON.parse(String(d)))!)); }
  send(m: unknown) { this.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); }
  async wait<K extends ServerMsg['m']>(m: K, ok: (x: Extract<ServerMsg, { m: K }>) => boolean = () => true) {
    for (let i = 0; i < 300; i++) { const f = this.log.findLast((x) => x.m === m && ok(x as never)); if (f) return f as Extract<ServerMsg, { m: K }>; await new Promise((r) => setTimeout(r, 10)); }
    throw new Error(`no ${m}`);
  }
}

test('two players: room, match, refresh, garbage, surrender, rematch', async () => {
  const a = new Client(); await a.open; a.send({ m: 'create', name: 'Michał' });
  const { code } = await a.wait('room');
  const b = new Client(); await b.open; b.send({ m: 'join', code, name: 'Karolina' });
  const { token } = await b.wait('room');
  const c = new Client(); await c.open; c.send({ m: 'join', code, name: 'Obcy' }); assert.equal((await c.wait('error')).code, 'full'); c.ws.close();
  a.send({ m: 'ready', on: true }); b.send({ m: 'ready', on: true });
  const sa = await a.wait('snap'), sb = await b.wait('snap');
  assert.equal(sa.s.side, 0); assert.equal(sb.s.side, 1); assert.equal(sa.s.units.length, 8); assert.equal(sa.s.foes.length, 0);

  a.send('{"m":"order","o":{"t":"move","ids":"all"}}'); a.send('nonsense'); assert.equal((await a.wait('error')).code, 'bad');
  a.send({ m: 'order', o: { t: 'move', ids: [sa.s.units[0].id], x: -28, z: -50 } });
  await a.wait('snap', (m) => m.s.units[0].mode === 'walk');

  b.ws.close(); await a.wait('pause', (m) => m.left !== null);
  const b2 = new Client(); await b2.open; b2.send({ m: 'join', code, name: 'Karolina', token });
  assert.equal((await b2.wait('start')).side, 1); await a.wait('pause', (m) => m.left === null); await b2.wait('snap');

  b2.send({ m: 'surrender' }); const end = await a.wait('end'); assert.equal(end.summary.winner, 0); assert.equal(end.summary.units.length, 16);
  a.log = []; a.send({ m: 'ready', on: true }); b2.send({ m: 'ready', on: true }); assert.equal((await a.wait('start')).side, 1, 'sides swap');
  a.ws.close(); b2.ws.close();
});

test('four connections receive team pings once and only the owner receives patrol updates', async () => {
  const clients = Array.from({length:4},()=>new Client());
  const [host,mate,...rivals] = clients;
  try {
    await Promise.all(clients.map(c=>c.open));
    host.send({m:'create',name:'A'});
    const {code}=await host.wait('room');
    host.send({m:'game',game:'siege'});
    for (const seat of [2,3]) host.send({m:'chair',seat,kind:'open'});
    host.send({m:'team',seat:1,team:0});
    host.send({m:'team',seat:3,team:2});
    await host.wait('room',r=>r.game==='siege' && r.chairs[3].team===2);
    for(const c of clients.slice(1)) {
      c.send({m:'join',code,name:'B'});
      await c.wait('room');
    }
    for (const c of clients) c.send({m:'ready',on:true});
    const {s}=await host.wait('snap');
    const ids=[s.units.find(u=>u.role==='knight')!.id];
    host.send({m:'order',o:{t:'patrol',ids,x:0,z:0}});
    for(let i=0;i<3;i++) host.send({m:'order',o:{t:'ping',x:32,z:40}});
    const marker=await mate.wait('snap',m=>m.s.events.some(e=>e.e==='ping'));
    const leg=await host.wait('snap',m=>m.s.units.some(u=>u.patrol && u.route?.length===2));
    host.send({m:'order',o:{t:'stop',ids}});
    await host.wait('snap',m=>m.s.time>leg.s.time && m.s.units.every(u=>!u.route));
    for (const c of clients) {
      await c.wait('snap',m=>m.s.time>marker.s.time);
      const frames=c.log.flatMap(m=>m.m==='snap'?[m.s]:[]);
      assert.equal(frames.flatMap(v=>v.events.filter(e=>e.e==='ping')).length,rivals.includes(c)?0:1);
      if(c!==host) assert.ok(frames.every(v=>[...v.units,...v.foes,...v.mates].every(u=>!('route' in u))));
    }
  } finally { for(const c of clients) c.ws.close(); }
});
