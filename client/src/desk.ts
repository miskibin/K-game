import { CFG } from '../../shared/config.ts';
import { Engine, type Ask, type Say } from '../../shared/engine.ts';
import { Room, type RoomKind } from '../../shared/room.ts';
import type { Trek } from '../../shared/trail.ts';
import type { ClientMsg, GameMode, Look, Lord, Order, Plan } from '../../shared/types.ts';
import { Packer, type WireMsg } from '../../shared/wire.ts';

/*
 * Where matches run on this computer: solo play, and a table whose host has offered his computer. It lives in a worker (`worker.ts`), so that
 * the rules never hold up the picture. The page and the desk only exchange messages, packed as over the network.
 */
export type Told =
  | { t: 'solo'; kind: Exclude<RoomKind, 'table'>; name: string; game: GameMode; lord: Lord } | { t: 'load'; data: ReturnType<Room['checkpoint']> }
  | { t: 'trek'; name: string; look: Look; trek: Trek } | { t: 'say'; m: ClientMsg } | { t: 'pace'; paused: boolean; speed: number } | { t: 'got' } | { t: 'save' } | { t: 'cheat'; what: 'stock' | 'sky' } | { t: 'photo'; on: boolean }
  | { t: 'host'; plan: Plan; code: string; key: string; url: string } | { t: 'order'; o: Order } | { t: 'whole' };
export type Tells = { t: 'msg'; m: WireMsg } | { t: 'save'; data: ReturnType<Room['checkpoint']> | null };

/** A page this many snapshots behind is busy, and a solo match waits for it. */
const BEHIND = 3;

export function desk(tell: (m: Tells) => void): { hear(m: Told): void; stop(): void } {
  let stopped = false, timer: ReturnType<typeof setInterval> | undefined, room: Room | null = null, paused = false, speed = 1, ahead = 0, last = performance.now(), engine: Engine | null = null, ws: WebSocket | null = null;
  const wire = new Packer();
  function solo(r: Room, sit: (send: Parameters<Room['join']>[1]) => void) {
    room = r; sit((m) => { if (m.m === 'snap') ahead++; tell({ t: 'msg', m: wire.pack(m) }); }); last = performance.now();
    timer = setInterval(() => {
      const now = performance.now(), step = 1000 / CFG.tick / (speed || 1); if (paused || !speed || ahead >= BEHIND) { last = now; return; }
      last = Math.max(last, now - 500); // slow machine: slow down instead of stopping
      // After a stall, yield between pairs of fast steps so that orders and pause can get through.
      const fast = speed === 2 && r.game === 'siege';
      for (let i = 0; now - last >= step && ahead < BEHIND && (!fast || i < 2); i++) { last += step; r.tick(fast ? 2 : 1); }
    }, 15);
  }
  function host(m: Extract<Told, { t: 'host' }>) {
    const say = (q: Say) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(q)); }, e = (engine = new Engine(m.plan, say, (w) => tell({ t: 'msg', m: w })));
    const open = () => {
      const s = (ws = new WebSocket(m.url)); s.onopen = () => { s.send(JSON.stringify({ code: m.code, key: m.key })); e.fresh(); };
      s.onmessage = (q) => { const a = JSON.parse(String(q.data)) as Ask; if (a.t === 'stop') stop(); else e.hear(a); };
      // The table has given the match up when it does not know the key any more.
      s.onclose = (q) => { e.held = true; if (!stopped && q.code !== 4004) setTimeout(() => { if (!stopped) open(); }, 700); };
    };
    open(); last = performance.now();
    timer = setInterval(() => { const now = performance.now(), step = 1000 / CFG.tick; if (now - last > 1000) last = now - step; while (now - last >= step) { last += step; e.tick(); } }, 15);
  }
  function stop() { stopped = true; clearInterval(timer); ws?.close(); }
  return { stop, hear(m) {
    if (m.t === 'solo') { const r = new Room('solo', m.kind); r.game = m.game; r.seats[1].lord = m.lord; solo(r, (send) => r.join(m.name, send, 'me')); }
    else if (m.t === 'trek') { const r = new Room('solo', 'solo'); r.march(m.trek); solo(r, (send) => { r.join(m.name, send, 'me'); r.handle(0, { m: 'look', look: m.look }); r.handle(0, { m: 'ready', on: true }); }); }
    else if (m.t === 'load') { const r = Room.restore(m.data); solo(r, (send) => r.reconnectSolo(send)); }
    else if (m.t === 'host') host(m);
    else if (m.t === 'say') {
      if (paused && m.m.m === 'order') return;
      room?.handle(0, m.m);
      // Time stands still, but the player goes on giving orders and wants to see them.
      if (!speed && m.m.m === 'order') room?.peek();
    }
    else if (m.t === 'pace') { ({ paused, speed } = m); last = performance.now(); }
    else if (m.t === 'got') ahead = Math.max(0, ahead - 1);
    else if (m.t === 'order') engine?.order(m.o); else if (m.t === 'whole') engine?.whole();
    else if (m.t === 'save') { let data = null; try { data = room!.checkpoint(); } catch { /* the match has just ended */ } tell({ t: 'save', data }); }
    else if (m.t === 'photo') room?.photo(m.on);
    else if (m.t === 'cheat') { const s = room?.sim; if (!s) return; if (m.what === 'sky') s.skyAt = s.time; else { s.stock[0].food += 200; s.stock[0].wood += 200; } }
  } };
}
