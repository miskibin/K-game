import type { Sim } from '../../shared/sim.ts';
import { CFG } from '../../shared/config.ts';
import { Room, type RoomKind } from '../../shared/room.ts';
import { Unpacker, type WireMsg } from '../../shared/wire.ts';
import type { ClientMsg, GameMode, Lord, ServerMsg } from '../../shared/types.ts';

export interface Link { send(m: ClientMsg): void; close(): void; paused: boolean; readonly solo: boolean }
type Get = (m: ServerMsg) => void;

/** Solo play: the same room, run inside the page. */
export class Local implements Link {
  readonly solo = true;
  private stopped = false;
  get paused() { return this.stopped; }
  set paused(value: boolean) { this.stopped = value; this.last = performance.now(); }
  checkpoint() { return structuredClone(this.room.checkpoint()); }
  /** Speed of training, and a way into its rules, for the debug window. */
  speed = 1; tweak(f: (s: Sim) => void) { if (this.room.sim) f(this.room.sim); }
  private room: Room; private timer: number; private last = performance.now();
  constructor(kind: Exclude<RoomKind, 'table'>, name: string, get: Get, game: GameMode = 'hoods', lord: Lord = 'baron', saved?: Room) {
    this.room = saved ?? new Room('solo', kind);
    const deliver = (m: ServerMsg) => get(structuredClone(m));
    if (saved) queueMicrotask(() => saved.reconnectSolo(deliver));
    else {
      this.room.game = game; this.room.seats[1].lord = lord;
      queueMicrotask(() => this.room.join(name, deliver, 'me'));
    }
    this.timer = window.setInterval(() => {
      const now = performance.now(), step = 1000 / CFG.tick / (this.speed || 1);
      if (this.paused || !this.speed || document.hidden) { this.last = now; return; }
      this.last = Math.max(this.last, now - 500); // slow machine: slow down instead of stopping
      while (!this.paused && now - this.last >= step) { this.last += step; this.room.tick(); }
    }, 25);
  }
  send(m: ClientMsg) { if (!this.paused || m.m !== 'order') this.room.handle(0, m); }
  close() { clearInterval(this.timer); }
}

/** Online play, with automatic return to the same seat. */
export class Online implements Link {
  paused = false; readonly solo = false;
  private ws: WebSocket | null = null; private closed = false; private seat: { code: string; token: string } | null = null; private tries = 0;
  private first: ClientMsg; private get: Get; private state: (s: 'open' | 'lost' | 'failed') => void; private name: string;
  constructor(name: string, code: string | null, get: Get, state: (s: 'open' | 'lost' | 'failed') => void) {
    this.get = get; this.state = state; this.name = name;
    const saved = code ? sessionStorage.getItem(`seat:${code}`) : null;
    this.first = code ? { m: 'join', code, name, ...(saved ? { token: saved } : {}) } : { m: 'create', name };
    this.open();
  }
  private open() {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${new URL('ws', location.href.split('?')[0]).pathname}`); this.ws = ws; const wire = new Unpacker();
    ws.onopen = () => { this.tries = 0; this.state('open'); ws.send(JSON.stringify(this.seat ? { m: 'join', name: this.name, ...this.seat } : this.first)); };
    ws.onmessage = (e) => { const m = wire.open(JSON.parse(e.data) as WireMsg); if (!m) return; if (m.m === 'room') { this.seat = { code: m.code, token: m.token }; try { sessionStorage.setItem(`seat:${m.code}`, m.token); } catch { /* private mode */ } } if (m.m === 'error' && m.code !== 'bad') this.closed = true; this.get(m); };
    ws.onclose = () => { if (this.closed || this.ws !== ws) return; if (!this.seat && this.tries >= 1) { this.closed = true; this.state('failed'); return; } this.state('lost'); this.tries++; if (this.tries > 40) { this.state('failed'); return; } setTimeout(() => { if (!this.closed) this.open(); }, Math.min(3000, 400 * this.tries)); };
  }
  send(m: ClientMsg) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  close() { this.closed = true; this.send({ m: 'leave' }); if (this.seat) try { sessionStorage.removeItem(`seat:${this.seat.code}`); } catch { /* private mode */ } this.ws?.close(); }
}
