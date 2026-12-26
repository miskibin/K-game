import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { CFG } from '../shared/config.ts';
import { Room } from '../shared/room.ts';
import type { ServerMsg } from '../shared/types.ts';
import { parse } from '../shared/validate.ts';
import { Packer } from '../shared/wire.ts';

const PORT = Number(process.env.PORT ?? 3000);
const DIST = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist');
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.ogg': 'audio/ogg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json',
};
const MAX_ROOMS = 200;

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

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 2048, perMessageDeflate: { threshold: 1024, zlibDeflateOptions: { level: 3 } } });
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

http.listen(PORT, () => console.log(`Kaptury: http://localhost:${PORT}`));
