import type { Room, RoomKind } from '../../shared/room.ts';
import { Unpacker, type WireMsg } from '../../shared/wire.ts';
import type { ClientMsg, GameMode, Lord, ServerMsg } from '../../shared/types.ts';
import { desk, type Tells, type Told } from './desk.ts';
import { APP, site, socket } from './home.ts';

declare const __RULES__: string;
/** `hosting`: the match of the whole table runs on this computer. */
export interface Link { send(m: ClientMsg): void; close(): void; paused: boolean; readonly solo: boolean; readonly hosting: boolean }
type Get = (m: ServerMsg) => void;
type Data = ReturnType<Room['checkpoint']>;

/** A desk in a worker of its own. Where a page may not start one, the same desk stands in the page. */
class Desk {
  private worker: Worker | null = null; private here: ReturnType<typeof desk> | null = null; private said: Told[] | null = []; private get: (m: Tells) => void; private closed = false;
  constructor(get: (m: Tells) => void) {
    this.get = get;
    try {
      const w = (this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }));
      w.onmessage = (e: MessageEvent<Tells>) => { this.said = null; if (!this.closed) get(e.data); };
      w.onerror = (e) => { console.error('worker', e.message); if (this.said) this.move(); };
    } catch { this.move(); }
  }
  private move() { this.worker?.terminate(); this.worker = null; const said = this.said ?? []; this.said = null; if (this.closed) return; this.here = desk((m) => { const q = structuredClone(m); queueMicrotask(() => { if (!this.closed) this.get(q); }); }); for (const m of said) this.here.hear(structuredClone(m)); }
  tell(m: Told) { if (this.here) this.here.hear(structuredClone(m)); else { this.said?.push(m); this.worker?.postMessage(m); } }
  close() { this.closed = true; this.worker?.terminate(); this.here?.stop(); }
}

/** Solo play: the same room, run on this computer. */
export class Local implements Link {
  readonly solo = true; readonly hosting = false;
  private desk: Desk; private wire = new Unpacker(); private stopped = false; private pace = 1; private saving: ((d: Data | null) => void)[] = [];
  private hidden = () => this.tempo();
  constructor(kind: Exclude<RoomKind, 'table'>, name: string, get: Get, game: GameMode = 'hoods', lord: Lord = 'baron', saved?: Data) {
    this.desk = new Desk((m) => {
      if (m.t === 'save') { this.saving.shift()?.(m.data); return; }
      if (m.m.m === 'snap' || m.m.m === 'next') this.desk.tell({ t: 'got' }); const q = this.wire.open(m.m); if (q) get(q);
    });
    this.desk.tell(saved ? { t: 'load', data: saved } : { t: 'solo', kind, name, game, lord }); document.addEventListener('visibilitychange', this.hidden); this.tempo();
  }
  private tempo() { this.desk.tell({ t: 'pace', paused: this.stopped || document.hidden, speed: this.pace }); }
  get paused() { return this.stopped; }
  set paused(value: boolean) { this.stopped = value; this.tempo(); }
  /** Speed of training, and gifts, for the debug window. */
  get speed() { return this.pace; }
  set speed(v: number) { this.pace = v; this.tempo(); }
  cheat(what: 'stock' | 'sky') { this.desk.tell({ t: 'cheat', what }); }
  async checkpoint(): Promise<Data> { const data = await new Promise<Data | null>((ok) => { this.saving.push(ok); this.desk.tell({ t: 'save' }); }); if (!data) throw new Error('No active solo match'); return data; }
  send(m: ClientMsg) { this.desk.tell({ t: 'say', m }); }
  close() { document.removeEventListener('visibilitychange', this.hidden); this.desk.close(); for (const f of this.saving.splice(0)) f(null); }
}

/** Online play, with automatic return to the same seat. */
export class Online implements Link {
  paused = false; readonly solo = false;
  private ws: WebSocket | null = null; private closed = false; private seat: { code: string; token: string } | null = null; private tries = 0;
  private first: ClientMsg; private get: Get; private state: (s: 'open' | 'lost' | 'failed') => void; private name: string;
  /** Runs the match here when the table asks for it. */
  private desk: Desk | null = null; private key = ''; private version = __RULES__ ? { v: __RULES__ } : {};
  get hosting() { return !!this.desk; }
  constructor(name: string, code: string | null, get: Get, state: (s: 'open' | 'lost' | 'failed') => void) {
    this.get = get; this.state = state; this.name = name;
    const saved = code ? sessionStorage.getItem(`seat:${code}`) : null;
    this.first = code ? { m: 'join', code, name, ...(saved ? { token: saved } : {}), ...this.version } : { m: 'create', name, ...this.version };
    // A server that has had no guests sleeps. A page that came from it has woken it up; the installed game has to do that itself.
    if (APP) void fetch(new URL('health', site()), { mode: 'no-cors', signal: AbortSignal.timeout(90000) }).catch(() => undefined).then(() => { if (!this.closed) this.open(); }); else this.open();
  }
  private open() {
    const ws = new WebSocket(socket('ws')); this.ws = ws; const wire = new Unpacker();
    ws.onopen = () => { this.tries = 0; this.state('open'); ws.send(JSON.stringify(this.seat ? { m: 'join', name: this.name, ...this.seat, ...this.version } : this.first)); };
    ws.onmessage = (e) => {
      const m = wire.open(JSON.parse(e.data) as WireMsg); if (!m) return; if (m.m === 'engine') { this.engine(m); return; } if (m.m === 'end' || m.m === 'off') this.rest();
      if (m.m === 'room') { this.seat = { code: m.code, token: m.token }; try { sessionStorage.setItem(`seat:${m.code}`, m.token); } catch { /* private mode */ } } if (m.m === 'error' && m.code !== 'bad') this.closed = true; this.get(m);
    };
    ws.onclose = () => { if (this.closed || this.ws !== ws) return; if (!this.seat && this.tries >= (APP ? 6 : 1)) { this.closed = true; this.state('failed'); return; } this.state('lost'); this.tries++; if (this.tries > 40) { this.state('failed'); return; } setTimeout(() => { if (!this.closed) this.open(); }, Math.min(3000, 400 * this.tries)); };
  }
  private engine(m: Extract<ServerMsg, { m: 'engine' }>) {
    if (!m.plan) { if (this.desk && this.key === m.key) this.desk.tell({ t: 'whole' }); else this.send({ m: 'lost' }); return; }
    this.rest(); this.key = m.key; const wire = new Unpacker(), d = (this.desk = new Desk((q) => { if (this.desk !== d || q.t !== 'msg') return; const s = wire.open(q.m); if (s) this.get(s); }));
    d.tell({ t: 'host', plan: m.plan, code: this.seat!.code, key: m.key, url: socket('engine') });
  }
  private rest() { this.desk?.close(); this.desk = null; }
  send(m: ClientMsg) { if (m.m === 'order' && this.desk) this.desk.tell({ t: 'order', o: m.o }); else if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  close() { this.closed = true; this.send({ m: 'leave' }); this.rest(); if (this.seat) try { sessionStorage.removeItem(`seat:${this.seat.code}`); } catch { /* private mode */ } this.ws?.close(); }
}
