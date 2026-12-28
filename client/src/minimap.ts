import { MAP, mound, crag, OPEN, ISLE, ORES, ROCKS, CASTLES, FORESTS, H, HAMLETS, HOUSES, ROADS, FIELDS, VILLAGE_R, W, bank, biomeAt, onBridge } from '../../shared/map.ts';

import { WORN } from './world/geo.ts';
import { LAND } from './world/theme.ts';
type Pen = CanvasRenderingContext2D;
const INK = '#1d1728';
/** The small map is read at a glance, so each kind of thing has a shape of its own. Sizes are in pixels of the canvas, which is shown at about half of them. */
const outlined = (x: Pen, fill: string, line: string, width: number, path: () => void) => { x.lineJoin = 'round'; x.beginPath(); path(); x.closePath(); x.strokeStyle = line; x.lineWidth = width; x.stroke(); x.fillStyle = fill; x.fill(); };
/** A keep with three teeth, the largest thing on the map. */
export function drawKeep(x: Pen, px: number, py: number, r: number, fill: string, line = INK) {
  outlined(x, fill, line, r * 0.5, () => { for (const [a, b] of [[-1, 0.9], [-1, -1], [-0.55, -1], [-0.55, -0.5], [-0.22, -0.5], [-0.22, -1], [0.22, -1], [0.22, -0.5], [0.55, -0.5], [0.55, -1], [1, -1], [1, 0.9]]) x.lineTo(px + a * r, py + b * r); });
  x.fillStyle = line; x.fillRect(px - r * 0.24, py + r * 0.2, r * 0.48, r * 0.7);
}
/** A village: a hut, dull while nobody holds it and in the colour of its owner afterwards. */
export function drawHut(x: Pen, px: number, py: number, r: number, fill: string | null) {
  outlined(x, fill ?? '#b3a68c', fill ? INK : '#5b5145', fill ? 5 : 3, () => { for (const [a, b] of [[0, -1.05], [1.1, -0.05], [0.75, -0.05], [0.75, 0.9], [-0.75, 0.9], [-0.75, -0.05], [-1.1, -0.05]]) x.lineTo(px + a * r, py + b * r); });
}
/** The land under a stronghold match: calm colours, water, woods and what can be dug. Everything that belongs to somebody is drawn over it. */
function drawOpen(x: Pen, X: (v: number) => number, Z: (v: number) => number, k: number) {
  const c = x.canvas, S = 4, tone = new Map<string, string>();
  const calm = (hex: string) => { let t = tone.get(hex); if (!t) { const n = parseInt(hex.slice(1), 16), mix = [n >> 16, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v * 0.5 + [158, 158, 122][i] * 0.5)); tone.set(hex, (t = `rgb(${mix})`)); } return t; };
  for (let j = 0; j < H / S; j++) for (let i = 0; i < W / S; i++) { x.fillStyle = calm(LAND[biomeAt({ x: (i + 0.5) * S - W / 2, z: (j + 0.5) * S - H / 2 })].ground); x.fillRect(i * S * k, j * S * k, S * k + 1, S * k + 1); }
  if (MAP === 'eagles' || MAP === 'bells') {
    for(let z=-H/2;z<H/2;z+=2)for(let a=-W/2;a<W/2;a+=2){
      const p={x:a+1,z:z+1},h=mound(p);
      if(h<.2)continue;
      x.fillStyle=crag(p)?'#544d45':'rgba(248,225,164,'+Math.min(.4,h/65)+')';
      x.fillRect(X(a),Z(z),2*k+1,2*k+1);
    }
    x.strokeStyle='#e3cb96'; x.lineWidth=Math.max(1,3*k);
    for(const road of ROADS){x.beginPath();for(const p of road)x.lineTo(X(p.x),Z(p.z));x.stroke();}
  }
  x.fillStyle = '#4e6f48'; for (const f of FORESTS) for (const [a, b, r] of [[0, -0.35, 0.62], [-0.5, 0.3, 0.58], [0.5, 0.3, 0.58]]) { x.beginPath(); x.arc(X(f.x + a * f.r), Z(f.z + b * f.r), r * f.r * k, 0, 7); x.fill(); }
  x.fillStyle = '#d9bd62'; for (const q of FIELDS) { x.save(); x.translate(X(q.x), Z(q.z)); x.rotate(-q.rot); x.fillRect((-q.w / 2) * k, (-q.d / 2) * k, q.w * k, q.d * k); x.restore(); }
  water(x, k);
  if (MAP === 'bells') {
    // The gilded compass rose from the four bridge decks marks the drowned clock.
    x.save(); x.translate(X(0), Z(0)); x.scale(12*k, 12*k);
    outlined(x, '#fada8b', '#16495d', .38, () => {
      for (let i=0; i<16; i++) {
        const a = i * Math.PI / 8, r = i%2 ? .4 : i%4 ? .8 : 1.24;
        x.lineTo(r * Math.cos(a), r * Math.sin(a));
      }
    });
    x.restore();
  }
  const s = Math.max(2.5, c.width / 75);
  for (const q of ROCKS) outlined(x, '#e4e5ea', '#5d6068', s * 0.35, () => { x.moveTo(X(q.x) - s, Z(q.z) + s * 0.7); x.lineTo(X(q.x), Z(q.z) - s * 0.8); x.lineTo(X(q.x) + s, Z(q.z) + s * 0.7); });
  // Iron is a rusty diamond, larger where there is much of it.
  for (const q of ORES) { const d = s * (q.rich ? 1.1 : 0.8); outlined(x, '#b4553a', '#4a2820', s * 0.35, () => { x.moveTo(X(q.x), Z(q.z) - d); x.lineTo(X(q.x) + d, Z(q.z)); x.lineTo(X(q.x), Z(q.z) + d); x.lineTo(X(q.x) - d, Z(q.z)); }); }
}
/** Pixel by pixel, so that banks and bridges are exactly where the rules have them. */
function water(x: Pen, k: number) {
  const c = x.canvas, img = x.getImageData(0, 0, c.width, c.height); for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) { const p = { x: i / k - W / 2, z: j / k - H / 2 }; if (bank(p) < 0) { const n = (j * c.width + i) * 4, b = onBridge(p); img.data.set(b ? [122, 88, 64, 255] : [66, 134, 172, 255], n); } } x.putImageData(img, 0, 0);
}
/** Paints the land without anybody on it, for the small map, the table and the end screen. */
export function drawValley(c: HTMLCanvasElement, w: number) {
  c.width = w; c.height = Math.round((w * H) / W); const x = c.getContext('2d')!, k = w / W, X = (v: number) => (v + W / 2) * k, Z = (v: number) => (v + H / 2) * k;
  if (OPEN) { drawOpen(x, X, Z, k); const s = w / 440; for (const h of HAMLETS) drawHut(x, X(h.x), Z(h.z), Math.max(3.5, 9 * s), null); CASTLES.forEach((q, i) => drawKeep(x, X(q.x), Z(q.z), Math.max(6, 13 * s), WORN[i].ui)); return { X, Z, k }; }
  x.fillStyle = '#6d8a50'; x.fillRect(0, 0, c.width, c.height);
  for (let j = 0; j < H / 3; j++) for (let i = 0; i < W / 3; i++) { x.fillStyle = LAND[biomeAt({ x: i * 3 + 1.5 - W / 2, z: j * 3 + 1.5 - H / 2 })].ground; x.fillRect(i * 3 * k, j * 3 * k, 3 * k + 1, 3 * k + 1); }
  const tone = { oak: '#4f7a3c', autumn: '#c08040', birch: '#b09a3c', blossom: '#dca0b8', snow: '#5f8a86', palm: '#7f9a48', dead: '#48583c', pine: '#3f6650' }; for (const f of FORESTS) { x.fillStyle = tone[f.grove]; x.beginPath(); x.arc(X(f.x), Z(f.z), f.r * k, 0, 7); x.fill(); }
  water(x, k);
  HAMLETS.forEach((h, i) => { x.fillStyle = '#a8986a'; x.beginPath(); x.arc(X(h.x), Z(h.z), (VILLAGE_R[i] - (i === ISLE ? 3 : 0)) * k, 0, 7); x.fill(); });
  x.strokeStyle = '#cfa877'; x.lineWidth = 3 * k; x.lineJoin = 'round'; for (const r of ROADS) { x.beginPath(); r.forEach((p, i) => { const over = bank(p) < 1.5; if (i && !over) x.lineTo(X(p.x), Z(p.z)); else x.moveTo(X(p.x), Z(p.z)); }); x.stroke(); }
  for (const q of FIELDS) { x.save(); x.translate(X(q.x), Z(q.z)); x.rotate(-q.rot); x.fillStyle = '#eec552'; x.strokeStyle = '#7d5a34'; x.lineWidth = 1.5; x.fillRect((-q.w / 2) * k, (-q.d / 2) * k, q.w * k, q.d * k); x.strokeRect((-q.w / 2) * k, (-q.d / 2) * k, q.w * k, q.d * k); x.restore(); }
  x.fillStyle = '#7d5a44'; for (const h of HOUSES) { x.save(); x.translate(X(h.x), Z(h.z)); x.rotate(-h.rot); x.fillRect((-h.w / 2) * k, (-h.d / 2) * k, h.w * k, h.d * k); x.restore(); }
  CASTLES.forEach((q, i) => { x.save(); x.translate(X(q.x), Z(q.z)); x.rotate(-q.rot); x.fillStyle = '#8b8ba0'; x.fillRect(-10 * k, -10 * k, 20 * k, 20 * k); x.fillStyle = WORN[i].main; x.fillRect(-5 * k, -8.500 * k, 10 * k, 7 * k); x.restore(); });
  for (const q of ROCKS) { x.fillStyle = '#d3d6e0'; x.strokeStyle = '#3a3e4c'; x.lineWidth = 1.5; x.beginPath(); x.arc(X(q.x), Z(q.z), 5 * k, 0, 7); x.fill(); x.stroke(); }
  return { X, Z, k };
}
export const HAMLET_AT = HAMLETS;
