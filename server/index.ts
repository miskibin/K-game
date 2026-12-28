import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { CFG } from '../shared/config.ts';
import type { Ask } from '../shared/engine.ts';
import { Room } from '../shared/room.ts';
import type { ServerMsg } from '../shared/types.ts';
import { parse, parseSay } from '../shared/validate.ts';
import { Packer } from '../shared/wire.ts';
import { rules } from './rules.ts';

const PORT = Number(process.env.PORT ?? 3000);
const DIST = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist');
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.ogg': 'audio/ogg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json',
};
const MAX_ROOMS = 200, RULES = rules(join(fileURLToPath(new URL('.', import.meta.url)), '..', 'shared'));

const http = createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
  let path: string;
  try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (path === '/health') { res.writeHead(200).end('ok'); return; }
  let file = normalize(join(DIST, path));
  const isAsset = extname(path) !== '';
  if (!file.startsWith(DIST)) { res.writeHead(403).end(); return; }
  if (!isAsset || !existsSync(file) || !statSync(file).isFile()) {
    if (isAsset) { res.writeHead(404).end(); return; }
    file = join(DIST, 'index.html');
    if (!existsSync(file)) { res.writeHead(503).end('Najpierw uruchom: npm run build'); return; }
  }
  res.writeHead(200, {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-length': statSync(file).size,
    'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
  });
  if (req.method === 'HEAD') res.end(); else createReadStream(file).pipe(res);
});

const rooms = new Map<string, Room>();
const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
const newCode = () => Array.from(randomBytes(8), (b) => alphabet[b % alphabet.length]).join('');

const wss = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: { threshold: 1024, zlibDeflateOptions: { level: 3 } } });
wss.on('connection', (ws: WebSocket) => {
  let room: Room | null = null, seat = -1, budget = 40, silent = 0;
  const wire = new Packer(), send = (m: ServerMsg) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(wire.pack(m))); };
  const refill = setInterval(() => { budget = Math.min(40, budget + 20); }, 1000);
  // A computer that is busy drawing may answer late, so only a long silence ends the connection.
  const ping = setInterval(() => { if (silent >= 3) { ws.terminate(); return; } silent++; ws.ping(); }, 8000);
  ws.on('pong', () => { silent = 0; });
  ws.on('error', () => ws.terminate());
  ws.on('message', (data) => {
    silent = 0;
    if (--budget < 0) { if (budget < -200) ws.close(1008); return; }
    const msg = parse(String(data));
    if (!msg) return send({ m: 'error', code: 'bad' });
    if (msg.m === 'create' || msg.m === 'join') {
      if (room) return;
      if (msg.v && msg.v !== RULES) return send({ m: 'error', code: 'old' });
      let r: Room | undefined;
      if (msg.m === 'create') {
        if (rooms.size >= MAX_ROOMS) return send({ m: 'error', code: 'full' });
        r = new Room(newCode()); rooms.set(r.code, r);
      } else r = rooms.get(msg.code);
      if (!r) return send({ m: 'error', code: 'noroom' });
      const i = r.join(msg.name, send, randomBytes(16).toString('hex'), msg.m === 'join' ? msg.token : undefined);
      if (i === null) return send({ m: 'error', code: 'full' });
      room = r; seat = i;
      return;
    }
    if (!room) return;
    if (msg.m === 'leave') { room.leave(seat); room = null; return; }
    room.handle(seat, msg);
  });
  ws.on('close', () => { clearInterval(refill); clearInterval(ping); room?.drop(seat, send); });
});

// The computer of a player who runs a match for his table. It shows the key that only he was given, and then sends what each player sees.
const engines = new WebSocketServer({ noServer: true, maxPayload: 4 << 20, perMessageDeflate: { threshold: 1024, zlibDeflateOptions: { level: 3 } } });
engines.on('connection', (ws: WebSocket) => {
  // Four players of a great battle need some 500 KB a second; the end of a long match comes in one piece.
  let room: Room | null = null, key = '', bytes = 8 << 20, silent = 0;
  const send = (a: Ask) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(a)); if (a.t === 'stop') ws.close(1000); };
  const refill = setInterval(() => { bytes = Math.min(8 << 20, bytes + (1 << 20)); }, 1000), late = setTimeout(() => { if (!room) ws.close(4004); }, 5000);
  const ping = setInterval(() => { if (silent >= 3) { ws.terminate(); return; } silent++; ws.ping(); }, 5000);
  ws.on('pong', () => { silent = 0; }); ws.on('error', () => ws.terminate());
  ws.on('message', (data) => {
    silent = 0; const text = String(data); if ((bytes -= text.length + 200) < 0) { ws.close(1008); return; }
    if (room) { const say = parseSay(text); if (say) room.hear(key, say); return; }
    let hello: { code?: unknown; key?: unknown } | null = null; try { hello = JSON.parse(text); } catch { /* not one of ours */ }
    const r = rooms.get(String(hello?.code)); key = String(hello?.key); if (r?.attach(key, send)) room = r; else ws.close(4004);
  });
  ws.on('close', () => { clearInterval(refill); clearInterval(ping); clearTimeout(late); room?.detach(send); });
});
http.on('upgrade', (req, socket, head) => {
  const path = (req.url ?? '').split('?')[0], to = path === '/ws' ? wss : path === '/engine' ? engines : null;
  if (!to) { socket.destroy(); return; } to.handleUpgrade(req, socket, head, (ws) => to.emit('connection', ws, req));
});

// Fixed step with catch-up, so that a busy moment does not slow the match down.
let last = performance.now();
setInterval(() => {
  const now = performance.now(), step = 1000 / CFG.tick;
  if (now - last > 1000) last = now - step;
  while (now - last >= step) { last += step; for (const r of rooms.values()) r.tick(); }
}, 15);
setInterval(() => {
  const now = Date.now() / 1000;
  for (const [code, r] of rooms) if (!r.used && now - r.emptySince > 180) rooms.delete(code);
}, 20000);

http.listen(PORT, () => console.log(`One Crown Left: http://localhost:${PORT}`));
