import { OPEN, ISLE, ORES, ROCKS, GRANARIES, PACKS, CASTLES, FORESTS, H, HAMLETS, HOUSES, ROADS, FIELDS, VILLAGE_R, W, bank, biomeAt, onBridge } from '../../shared/map.ts';

import { lift } from '../../shared/relief.ts';
/** Paints the static valley, for the small map and the end screen. */
import { WORN } from './world/geo.ts';
import { LAND } from './world/theme.ts';
export function drawValley(c: HTMLCanvasElement, w: number) {
  c.width = w; c.height = Math.round((w * H) / W); const x = c.getContext('2d')!, k = w / W, X = (v: number) => (v + W / 2) * k, Z = (v: number) => (v + H / 2) * k;
  x.fillStyle = '#6d8a50'; x.fillRect(0, 0, c.width, c.height);
  for (let j = 0; j < H / 3; j++) for (let i = 0; i < W / 3; i++) { x.fillStyle = LAND[biomeAt({ x: i * 3 + 1.5 - W / 2, z: j * 3 + 1.5 - H / 2 })].ground; x.fillRect(i * 3 * k, j * 3 * k, 3 * k + 1, 3 * k + 1); if (OPEN) { const y = lift(i * 3 + 1.5 - W / 2, j * 3 + 1.5 - H / 2), d = lift(i * 3 + 4.5 - W / 2, j * 3 + 4.5 - H / 2) - y; x.fillStyle = d > 0 ? `rgba(255,252,230,${Math.min(0.4, y * 0.04 + d * 0.16)})` : `rgba(38,30,52,${Math.max(0, Math.min(0.34, -d * 0.16 - y * 0.02))})`; x.fillRect(i * 3 * k, j * 3 * k, 3 * k + 1, 3 * k + 1); } }
  const tone = { oak: '#4f7a3c', autumn: '#c08040', birch: '#b09a3c', blossom: '#dca0b8', snow: '#5f8a86', palm: '#7f9a48', dead: '#48583c', pine: '#3f6650' }; for (const f of FORESTS) { x.fillStyle = tone[f.grove]; x.beginPath(); x.arc(X(f.x), Z(f.z), f.r * k, 0, 7); x.fill(); }
  const img = x.getImageData(0, 0, c.width, c.height); for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) { const p = { x: i / k - W / 2, z: j / k - H / 2 }; if (bank(p) < 0) { const n = (j * c.width + i) * 4, b = onBridge(p); img.data.set(b ? [122, 88, 64, 255] : [66, 134, 172, 255], n); } } x.putImageData(img, 0, 0);
  HAMLETS.forEach((h, i) => { x.fillStyle = '#a8986a'; x.beginPath(); x.arc(X(h.x), Z(h.z), (VILLAGE_R[i] - (i === ISLE ? 3 : 0)) * k, 0, 7); x.fill(); });
  x.strokeStyle = OPEN ? 'rgba(122,98,66,.35)' : '#cfa877'; x.lineWidth = 3 * k; x.lineJoin = 'round'; for (const r of ROADS) { x.beginPath(); r.forEach((p, i) => { const over = bank(p) < 1.5; if (i && !over) x.lineTo(X(p.x), Z(p.z)); else x.moveTo(X(p.x), Z(p.z)); }); x.stroke(); }
  for (const q of FIELDS) { x.save(); x.translate(X(q.x), Z(q.z)); x.rotate(-q.rot); x.fillStyle = '#eec552'; x.strokeStyle = '#7d5a34'; x.lineWidth = 1.5; x.fillRect((-q.w / 2) * k, (-q.d / 2) * k, q.w * k, q.d * k); x.strokeRect((-q.w / 2) * k, (-q.d / 2) * k, q.w * k, q.d * k); x.restore(); }
  x.fillStyle = '#7d5a44'; for (const h of HOUSES) { x.save(); x.translate(X(h.x), Z(h.z)); x.rotate(-h.rot); x.fillRect((-h.w / 2) * k, (-h.d / 2) * k, h.w * k, h.d * k); x.restore(); }
  CASTLES.forEach((q, i) => { x.save(); x.translate(X(q.x), Z(q.z)); x.rotate(-q.rot); if (!OPEN) { x.fillStyle = '#8b8ba0'; x.fillRect(-10 * k, -10 * k, 20 * k, 20 * k); } x.fillStyle = WORN[i].main; x.fillRect(-5 * k, -8.500 * k, 10 * k, 7 * k); x.restore(); });
  for (const q of ROCKS) { x.fillStyle = '#d3d6e0'; x.strokeStyle = '#3a3e4c'; x.lineWidth = 1.5; x.beginPath(); x.arc(X(q.x), Z(q.z), 5 * k, 0, 7); x.fill(); x.stroke(); }
  // Iron is a rusty diamond, larger where there is much of it.
  for (const q of ORES) { const d = (q.rich ? 7.5 : 5.5) * k; x.fillStyle = '#c4583a'; x.strokeStyle = '#2e2430'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(X(q.x), Z(q.z) - d); x.lineTo(X(q.x) + d, Z(q.z)); x.lineTo(X(q.x), Z(q.z) + d); x.lineTo(X(q.x) - d, Z(q.z)); x.closePath(); x.fill(); x.stroke(); }
  for (const g of GRANARIES) { x.fillStyle = '#e8b84a'; x.strokeStyle = '#4a2f1a'; x.lineWidth = 2; x.fillRect(X(g.x) - 5 * k, Z(g.z) - 4 * k, 10 * k, 8 * k); x.strokeRect(X(g.x) - 5 * k, Z(g.z) - 4 * k, 10 * k, 8 * k); }
  if (OPEN) for (const p of PACKS) { x.fillStyle = '#5c5058'; x.beginPath(); x.arc(X(p.x), Z(p.z), 5 * k, 0, 7); x.fill(); }
  return { X, Z, k };
}
export const HAMLET_AT = HAMLETS;
