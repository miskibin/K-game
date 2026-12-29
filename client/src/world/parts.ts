import { shingles } from './roofs.ts';
import * as THREE from 'three';
import { OPEN } from '../../../shared/map.ts';
import type { Skin } from '../skins.ts';
import { C, Geo } from './geo.ts';

/** Pieces shared by castles, towers, walls and houses. Everything faces local +z. */

const mix = (a: string, b: string, k: number) => { const n = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16); return `#${[0, 1, 2].map((i) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * k).toString(16).padStart(2, '0')).join('')}`; };
/**
 * Worked earth under a building, `w` by `d` around the origin: bumpy, never a plate. Its edge wanders, sinks into the grass and takes the colour `rim` of the land around it.
 */
export function soil(g: Geo, r: () => number, w: number, d: number, tones: string[], rim: string, top = 0.17) {
  const M = 1.5, nx = Math.ceil((w + 2 * M) / 0.72), nz = Math.ceil((d + 2 * M) / 0.72), t0 = r() * 6, t1 = r() * 6, t2 = r() * 6, R = Math.min(1.8, w / 3, d / 3);
  // Metres outside a rectangle with round corners, plus a wave.
  const out = (x: number, z: number) => { const a = Math.abs(x) - w / 2 + R, b = Math.abs(z) - d / 2 + R; return Math.hypot(Math.max(0, a), Math.max(0, b)) + Math.min(0, Math.max(a, b)) - R + Math.sin(x * 1.1 + t0 + z * 0.4) * 0.26 + Math.sin(z * 1.3 + t1 - x * 0.5) * 0.26 + Math.sin((x + z) * 2.3 + t2) * 0.24; };
  const at = Array.from({ length: nz + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => { const x = -w / 2 - M + ((i + (r() - 0.5) * 0.7) * (w + 2 * M)) / nx, z = -d / 2 - M + ((j + (r() - 0.5) * 0.7) * (d + 2 * M)) / nz, o = out(x, z), k = Math.max(0, Math.min(1, (0.75 - o) / 1.35)); return { p: [x, -0.32 + (top + 0.32) * k * (2 - k) + (r() - 0.5) * 0.07 * k, z], o }; }));
  // The colour belongs to the corners, not to the faces: one tone runs into the next, and the last one into the land.
  const edge = new THREE.Color(rim), own = tones.map((t) => new THREE.Color(t)), tint = at.map((row) => row.map(({ p, o }) => { const k = Math.max(0, Math.min(1, (o + 2.8) / 2.5)), q = (0.5 + 0.28 * Math.sin(p[0] * 0.9 + t1 + p[2] * 0.5) + 0.22 * Math.sin(p[2] * 1.2 + t2 - p[0] * 0.4)) * (own.length - 1), i = Math.max(0, Math.min(own.length - 2, Math.floor(q))); return own[i].clone().lerp(own[i + 1], Math.max(0, Math.min(1, q - i))).multiplyScalar(1 + (r() - 0.5) * (OPEN ? 0.24 : 0.06)).lerp(edge, k * k * (3 - 2 * k) * 0.88); }));
  const face = (...v: [number, number][]) => { const [a, b, c] = v.map(([j, i]) => at[j][i]), [ca, cb, cc] = v.map(([j, i]) => tint[j][i]); if (Math.min(a.o, b.o, c.o) <= 0.7) g.soft(a.p, b.p, c.p, ca, cb, cc); };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (r() > 0.5) { face([j, i], [j + 1, i], [j + 1, i + 1]); face([j, i], [j + 1, i + 1], [j, i + 1]); } else { face([j, i], [j + 1, i], [j, i + 1]); face([j, i + 1], [j + 1, i], [j + 1, i + 1]); }
  // Clods on both sides of the edge.
  for (let i = 0; i < (w + d) * 1.6; i++) { const a = r() * 6.283, x = Math.cos(a) * (w / 2 + 0.9) * (0.8 + r() * 0.3), z = Math.sin(a) * (d / 2 + 0.9) * (0.8 + r() * 0.3), o = out(x, z); if (o < -0.6 || o > 1) continue; g.lump(0.1 + r() * 0.16, mix(tones[i % tones.length], rim, r() * 0.7), x, 0.08, z, 0.3, 0, 0.45); }
}
/** A ridge of dug earth along x, uneven in height and width, with ends that run out. */
export function furrow(g: Geo, r: () => number, x0: number, x1: number, z: number, wide: number, col: string, y = 0.14) {
  const n = Math.round((x1 - x0) / 1.1), bend = r() * 6; g.loft(Array.from({ length: n + 1 }, (_, i) => { const e = i === 0 || i === n ? 0.45 : 1; return [x0 + ((x1 - x0) * i) / n + (r() - 0.5) * 0.3, y - (1 - e) * 0.08, z + Math.sin(i * 0.9 + bend) * 0.07, wide * e * (0.86 + r() * 0.28), 0.1 * e * (0.8 + r() * 0.5)]; }), 6, col, undefined, 0.12);
}

/** Plank door under a stone arch. The foot of the door is the origin. */
export function door(g: Geo, w: number, h: number, wood = '#6f4437', stone = C.stoneLight, dark = '#2a2733') {
  const start = g.pos.length;
  const n = Math.max(3, Math.round(w / 0.36)), R = w / 2, up = h - R; for (let i = 0; i < n; i++) { const x = (i + 0.5) / n * w - R, t = up + Math.sqrt(Math.max(0, R * R - x * x)) - 0.04; g.box(w / n - 0.03, t, 0.12, wood, x, t / 2, 0.05, undefined, 0.09); }
  if (OPEN) {
    g.underLedge(start, h - .14, h, .55);
    // Catch light on the iron straps and a brass handle plate.
    for (const y of [.24,.72]) {
      const t = up*y+.17;
      g.quad([-.46*w,t,.157],[.46*w,t,.157],[.46*w,t+.022,.157],[-.46*w,t+.022,.157],'#897465');
    }
    g.box(.139,.285,.025,'#9b682f',R*.6,up*.55-.05,.141);
  }
  for (const y of [0.24, 0.72]) g.box(w * 0.94, 0.1, 0.05, dark, 0, up * y + 0.12, 0.13); for (const x of [-1, 1]) for (const y of [0.24, 0.72]) g.ball(0.055, dark, x * w * 0.36, up * y + 0.12, 0.17); g.cyl(0.1, 0.1, 0.05, 8, C.gold, R * 0.6, up * 0.55, 0.15, [Math.PI / 2, 0, 0]);
  if (stone) { for (const s of [-1, 1]) for (let i = 0, y = 0; y < up - 0.05; i++) { const b = Math.min(0.46, up - y); g.box(i % 2 ? 0.26 : 0.36, b - 0.03, 0.26, stone, s * (R + (i % 2 ? 0.12 : 0.17)), y + b / 2, 0.06, undefined, 0.09); y += b; }
    if (OPEN) return voussoirs(g, R, up, stone);
    const m = 7; for (let i = 0; i < m; i++) { const a = ((i + 0.5) / m) * Math.PI, q = R + 0.15; g.box(((R + 0.3) * Math.PI) / m - 0.03, 0.32, i === 3 ? 0.36 : 0.26, stone, Math.cos(a) * q, up + Math.sin(a) * q, 0.06, [0, 0, a - Math.PI / 2], 0.09); } }
}
// Radial cuts meet the door at the spring line. Only the exposed faces
// need geometry. The keystone comes out a little further than its neighbours.
function voussoirs(g: Geo, radius: number, up: number, stone: string) {
  const count = radius > .8 ? 11 : 9;
  for (let i = 0; i < count; i++) {
    const key = i === (count - 1) / 2;
    const reach = radius + (key ? .406 : .303), depth = key ? .284 : .205;
    const point = (side: number, r: number, z: number) => {
      const t = Math.PI * (i + side) / count;
      return [r * Math.cos(t), up + r * Math.sin(t), z];
    };
    const face = (r: number, z: number) => [point(.008,r,z),point(.992,r,z)];
    const [a,b] = face(radius-.03,depth), [c,d] = face(reach,depth);
    const [e,f] = face(radius-.03,0), [h,j] = face(reach,0);
    g.quad(a,c,d,b,stone,key ? 1.36 : .94 + .13 * (i % 3));
    g.quad(e,a,b,f,stone,.55);
    g.quad(c,h,j,d,stone,.88);
    if (key) {
      g.quad(a,e,h,c,stone,.69);
      g.quad(b,d,j,f,stone,.69);
    }
  }
}

/** Narrow window with a sill and a lintel; `l` gets the light behind it, when there is one. */
export function slit(g: Geo, l: Geo | null, x: number, y: number, z: number, w = 0.26, h = 1.1) {
  if (l) {
    const start = l.pos.length;
    l.box(w, h, .06, C.glow, x, y, z+.02, undefined, 0);
    if (OPEN) {
      if (l === g) l.nightGlass(start, x, y, z);
      else l.window(x, y, z);
      l.underLedge(start,y+h/2,h,.42);
    }
  } else g.box(w, h, 0.06, '#1d1a26', x, y, z + 0.02); for (const s of [-1, 1]) g.box(0.14, h + 0.1, 0.16, C.stoneLight, x + s * (w / 2 + 0.07), y, z + 0.04); g.box(w + 0.5, 0.16, 0.24, C.stoneLight, x, y - h / 2 - 0.1, z + 0.07); g.box(w + 0.5, 0.2, 0.2, C.stoneLight, x, y + h / 2 + 0.12, z + 0.05); if (w > 0.4) { g.box(0.06, h, 0.1, '#3a2c2c', x, y, z + 0.06); g.box(w, 0.06, 0.1, '#3a2c2c', x, y + h * 0.1, z + 0.06); }
}
/** Dressed stones on the corners of a box and scattered ones on its faces. */
export function masonry(g: Geo, r: () => number, w: number, d: number, y0: number, y1: number, loose = 14) {
  for (let y = y0, i = 0; y < y1 - 0.2; y += 0.52, i++) for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const a = (i + (sx * sz > 0 ? 1 : 0)) % 2; g.box(a ? 0.86 : 0.5, 0.48, a ? 0.5 : 0.86, r() > 0.5 ? C.stoneLight : '#8d90a0', sx * (w / 2 - (a ? 0.39 : 0.21)), y + 0.25, sz * (d / 2 - (a ? 0.21 : 0.39)), undefined, 0.08); }
  if (OPEN && loose) {
    // Replace scattered, protruding boxes with bonded stone courses. The
    // mortar is the underlying wall. Leave the corner stones proud of it.
    const rows = Math.max(1, Math.round((y1-y0)/.52)), height = (y1-y0)/rows;
    const palette = ['#878391','#868494','#777987','#898694','#807f90','#93909a'];
    for (let k=0; k<4; k++) g.at(0,0,0,k*Math.PI/2,() => {
      const edge = (k%2 ? d : w)/2 - .055, z = (k%2 ? w : d)/2;
      for (let row=0; row<rows; row++) {
        const y = y0 + row*height, top = y + height - .021;
        let x = -edge;
        while (x < edge) {
          const width = x === -edge && row%2 ? .54 : .87 + r()*.5;
          const end = x+width > edge-.32 ? edge : x+width;
          const color = palette[Math.floor(r()*palette.length)];
          const from = g.pos.length;
          g.quad([x,y,z],[end-.02,y,z],[end-.02,top,z],[x,top,z],color);
          // Eaves cast cool shade and soil darkens the first course.
          if (rows >= 4) g.underLedge(from,y1,1.3,.46);
          x = end;
        }
      }
    });
    return;
  }
  for (let i = 0; i < loose; i++) { const k = i % 4, side = k % 2 ? d : w, face = k % 2 ? w : d, o = (r() - 0.5) * (side - 2.3), y = y0 + 0.4 + r() * (y1 - y0 - 0.8); if (side < 2.4) continue; g.at(0, 0, 0, k * 1.5708, () => { g.box(0.72, 0.34, 0.1, r() > 0.5 ? C.stoneLight : C.stoneDark, o, y, face / 2, undefined, 0.08); if (r() > 0.5) g.box(0.5, 0.3, 0.09, '#8d90a0', o + 0.45, y + 0.37, face / 2, undefined, 0.08); }); }
}
/** Roof with flared eaves and courses of tiles, ending in a golden finial. `y` is the height of the eaves. */
export function spire(g: Geo, x: number, y: number, z: number, r: number, h: number, n: number, col: string, turn = 0, tip = true) {
  const rows = n > 4 ? 6 : 7, ring = (t: number, grow = 0) => { const q = (r + grow) * (1 - t) * (1 + 0.16 * (1 - t) ** 3) + 0.03; return Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * Math.PI * 2; return [x + Math.sin(a) * q, y + h * t, z + Math.cos(a) * q]; }); };
  if (OPEN && n === 4 && r >= 3) {
    // Match the keep's staggered roof tiles on the broad watchtower canopy.
    shingles(g, col, Array.from({ length: rows + 1 }, (_, k) => ring(k / rows)), true, .74, .068);
    const rim = ring(0);
    for (let i = 0; i < n; i++) g.tri(rim[(i+1)%n], rim[i], [x, y-.05, z], C.timberDark, .8);
  } else for (let k = 0; k < rows; k++) { const a = ring(k / rows, 0.07), b = ring((k + 1) / rows, 0.015), low = a.map((p) => [p[0], p[1] - 0.09, p[2]]); for (let i = 0; i < n; i++) { const j = (i + 1) % n, s = (k % 2 ? 0.93 : 1.05) * (i % 2 ? 0.96 : 1.03); g.quad(low[i], low[j], a[j], a[i], col, 0.72); g.quad(a[i], a[j], b[j], b[i], col, OPEN ? s * (0.78 + 0.5 * k / (rows - 1)) : s); if (k === 0) g.tri(low[j], low[i], [x, y - 0.05, z], C.timberDark, 0.8); } }
  if (tip) { g.cyl(0.05, 0.08, 0.7, 6, C.gold, x, y + h + 0.2, z); g.ball(0.17, C.gold, x, y + h + 0.35, z, 1); g.cone(0.07, 0.45, 5, '#f0cb70', x, y + h + 0.72, z); }
}
/** Hanging cloth with a swallow tail and a device. The top edge is the origin. */
export function cloth(g: Geo, s: Pick<Skin, 'main' | 'trim'>, w: number, h: number) {
  g.cyl(0.05, 0.05, w + 0.36, 6, C.timberDark, 0, 0.04, 0.05, [0, 0, Math.PI / 2]); for (const k of [-1, 1]) g.ball(0.08, C.gold, k * (w / 2 + 0.2), 0.04, 0.05); const e = 0.08, panel = (a: number, z: number, col: string, cut: number) => { const q = a / 2, b = [[-q, 0, z], [-q, -h + cut, z], [0, -h + cut + 0.34, z + 0.05], [q, -h + cut, z], [q, 0, z], [0, 0, z + 0.04]]; g.quad(b[0], b[1], b[2], b[5], col); g.quad(b[5], b[2], b[3], b[4], col, 0.93); };
  panel(w, 0.03, s.trim, 0); panel(w - e * 2, 0.055, s.main, 0.12); g.box(w * 0.34, w * 0.34, 0.03, s.trim, 0, -h * 0.4, 0.11, [0, 0, 0.785]); g.box(w * 0.15, w * 0.15, 0.04, s.main, 0, -h * 0.4, 0.12, [0, 0, 0.785]);
}
/** Swallow-tailed flag on a pole; the foot of the pole is the origin. */
export function flag(g: Geo, h: number, col: string, trim: string, len = 1.7) {
  g.cyl(0.05, 0.075, h, 6, C.timberDark, 0, h / 2, 0); g.ball(0.11, C.gold, 0, h + 0.06, 0); const n = 4, at = (t: number, y: number) => [0.05 + t * len, h - 0.12 - y - t * 0.1, Math.sin(t * 5) * 0.13], both = (a: number[], b: number[], c: number[], d: number[], k: number, q = col) => { g.quad(a, b, c, d, q, k); g.quad(d, c, b, a, q, k * 0.94); };
  for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, w = 0.9; both(at(a, 0), at(a, w), at(b, w), at(b, 0), i % 2 ? 0.92 : 1.06); } both(at(1, 0), at(1, 0.45), at(1.28, 0.08), at(1.28, 0), 1); both(at(1, 0.45), at(1, 0.9), at(1.28, 0.9), at(1.28, 0.82), 0.94); both(at(0, 0.38), at(0, 0.52), at(1, 0.52), at(1, 0.38), 1.02, trim);
}
/** Someone on watch with a bow. Feet at the origin. */
export function archer(g: Geo, s: Skin, turn = 0) {
  g.at(0, 0, 0, turn, () => {
    g.loft([[0, 0.02, 0, 0.3, 0.27], [0, 0.5, 0, 0.22, 0.2], [0, 0.95, 0, 0.25, 0.19], [0, 1.18, 0, 0.1, 0.1]], 8, s.cloak); g.loft([[0, 0.82, 0, 0.3, 0.25], [0, 1.05, 0, 0.23, 0.2], [0, 1.2, 0, 0.12, 0.12]], 8, s.main); g.cyl(0.235, 0.245, 0.07, 8, '#5a3a2a', 0, 0.56, 0);
    g.lump(0.2, C.skin, 0, 1.38, 0.03, 0.02, 1); g.loft([[0, 1.24, -0.07, 0.2, 0.17], [0, 1.44, -0.07, 0.24, 0.2], [0, 1.62, -0.08, 0.13, 0.14], [0, 1.68, -0.2, 0.02]], 8, s.main); for (const k of [-1, 1]) g.box(0.04, 0.04, 0.03, '#2a2026', k * 0.075, 1.4, 0.21);
    g.loft([[-0.25, 1.08, 0, 0.07], [-0.32, 0.95, 0.24, 0.06], [-0.2, 1.05, 0.5, 0.045]], 6, s.cloak); g.loft([[0.25, 1.08, 0, 0.07], [0.36, 0.86, 0.06, 0.06], [0.2, 0.92, 0.26, 0.045]], 6, s.cloak); g.loft([[-0.2, 0.42, 0.36, 0.015], [-0.2, 0.7, 0.55, 0.03], [-0.2, 1.05, 0.6, 0.035], [-0.2, 1.4, 0.55, 0.03], [-0.2, 1.68, 0.36, 0.015]], 5, '#7a4f30'); g.box(0.012, 1.26, 0.012, '#e8dfc8', -0.2, 1.05, 0.36); g.cyl(0.07, 0.06, 0.5, 6, '#6b4632', 0.12, 1.02, -0.26, [0.2, 0, -0.35]); for (let i = 0; i < 3; i++) g.box(0.03, 0.12, 0.03, s.trim, 0.2 + i * 0.035, 1.3, -0.28);
  });
}
/** Iron basket for a fire: the fire itself goes to `l`. */
export function brazier(g: Geo, l: Geo, x: number, y: number, z: number, s = 1, col = ['#ff9a3a', '#ffd27a']) {
  g.at(x, y, z, 0, () => { g.cyl(0.5, 0.26, 0.36, 8, '#2a2733', 0, 0.12, 0); g.cyl(0.55, 0.55, 0.08, 8, '#3a3644', 0, 0.32, 0); for (let i = 0; i < 6; i++) { const a = i * 1.047; g.box(0.05, 0.3, 0.05, '#2a2733', Math.sin(a) * 0.5, 0.45, Math.cos(a) * 0.5, [Math.cos(a) * 0.2, 0, Math.sin(a) * -0.2]); } }, s);
  if (OPEN) {
    l.hearth(x, y + .42 * s, z, 1.22 * s, 1.36 * s);
    l.at(x, y, z, 0, () => {
      l.cyl(.42, .42, .055, 9, '#c0310b', 0, .38, 0);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, r = Math.sqrt(i) * .126;
        l.lump(.12, i % 3 ? '#ff6621' : '#80231a', Math.cos(a)*r, .42, Math.sin(a)*r, .2, 0, .66);
      }
    }, s);
    return;
  }
  l.at(x, y, z, 0, () => { l.lump(0.34, col[0], 0, 0.45, 0, 0.12, 1, 0.8); l.cone(0.26, 0.8, 5, col[0], -0.06, 0.8, 0.02, [0, 0, 0.1]); l.cone(0.16, 0.65, 5, col[1], 0.1, 0.78, 0.08, [0, 0.4, -0.14]); l.cone(0.12, 0.5, 5, col[1], -0.1, 0.65, 0.16, [0.12, 0, 0.18]); }, s);
}
/** Ivy that climbs a wall which faces +z. */
export function ivy(g: Geo, r: () => number, x: number, y: number, z: number, w: number, h: number, tone = '#5f7f45') { for (let i = 0; i < 26; i++) { const t = r() ** 1.5, u = (r() - 0.5) * w * (1 - t * 0.7), s = 0.13 + r() * 0.15; g.tri([x + u - s, y + t * h + s, z + 0.06], [x + u, y + t * h - s, z + 0.15 + r() * 0.08], [x + u + s, y + t * h + s, z + 0.06], tone, 0.72 + r() * 0.55); } }
/** Hipped roof over a rectangle, longer along x, in courses of tiles. */
export function hip(g: Geo, x: number, y: number, z: number, w: number, d: number, h: number, col: string) {
  const rows = 8, ridge = (w - d) / 2, at = (t: number, up: number) => { const a = (w / 2 - ridge) * (1 - t) + ridge + 0.06 * up, b = (d / 2) * (1 - t) + 0.06 * up, f = y + h * t - 0.5 * (1 - t) ** 3; return [[-a, f, b], [a, f, b], [a, f, -b], [-a, f, -b]].map(([px, py, pz]) => [x + px, py, z + pz]); };
  for (let k = 0; k < rows; k++) { const a = at(k / rows, 1), b = at((k + 1) / rows, 0); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, q = (k % 2 ? 0.93 : 1.05) * (i % 2 ? 0.95 : 1.02), lo = (p: number[]) => [p[0], p[1] - 0.12, p[2]]; g.quad(lo(a[i]), lo(a[j]), a[j], a[i], col, 0.7); g.quad(a[i], a[j], b[j], b[i], col, OPEN ? q * (0.79 + 0.48 * k / (rows - 1)) : q); } }
  const e = at(0, 1); g.quad(e[3], e[2], e[1], e[0], C.timberDark, 0.8); g.box(ridge * 2 + 0.3, 0.24, 0.3, C.gold, x, y + h + 0.06, z); for (const k of [-1, 1]) { g.ball(0.24, C.gold, x + k * ridge, y + h + 0.25, z, 1); g.cone(0.1, 0.7, 5, '#f0cb70', x + k * ridge, y + h + 0.7, z); }
}
/** Two slopes of single tiles or thick thatch, ridge along x. `wall` is the height of the walls, `w` and `d` are half sizes. */
export function gable(g: Geo, r: () => number, w: number, d: number, wall: number, rise: number, tones: string[], thatch: boolean, snow = 0, cols = thatch ? 9 : 13) {
  const weathered = OPEN && !snow && tones.some(t => t !== tones[0]);
  const over = 0.75, side = w + 0.62, rows = thatch ? 5 : 9, at = (t: number, s: number, up: number) => { const q = Math.min(t, 1.02), sag = Math.sin(q * Math.PI) * 0.07; return { y: wall + rise + 0.14 - q * (rise + over * 0.6) + up - sag, z: s * q * (d + over) + s * up * 0.5 }; };
  for (const s of [-1, 1]) {
    for (let k = 0; k < rows; k++) for (let c = 0; c < cols; c++) { const o = (k % 2) * 0.5, x0 = Math.max(-side, -side + ((c - o) / (cols - 0.5)) * side * 2), x1 = Math.min(side, -side + ((c + 1 - o) / (cols - 0.5)) * side * 2 - (thatch ? 0 : 0.025)), a = at(k / rows, s, 0.02), b = at((k + 1.12 + r() * (thatch ? 0.2 : 0.09)) / rows, s, thatch ? 0.24 : 0.12 + r() * 0.03), tone = tones[Math.floor(r() * tones.length)], f = 0.92 + r() * 0.16; if (x1 - x0 < 0.05) continue;
      const start = g.pos.length;
      const A = [x0, a.y, a.z], B = [x1, a.y, a.z], D = [x0, b.y, b.z], E = [x1, b.y, b.z], drop = thatch ? 0.24 : 0.11, D2 = [x0, b.y - drop, b.z - s * 0.03], E2 = [x1, b.y - drop, b.z - s * 0.03]; if (s > 0) { g.quad(D, E, B, A, tone, f); g.quad(D2, E2, E, D, tone, 0.66); } else { g.quad(E, D, A, B, tone, f); g.quad(E2, D2, D, E, tone, 0.66); }
      if (!OPEN) continue;
      // Fade from a sunlit ridge to a stained drip edge. The overlap shadows the top of each tile.
      const edge = k / (rows - 1), patch = Math.sin(x0 * 1.8 + s + wall * 3) + Math.cos(x0 * 3.2 + k * 0.72 + d * 6);
      const moss = weathered ? Math.max(0, edge * 1.85 + patch * 0.55 - 1.48) * 0.38 : 0;
      const light = (weathered ? 1.28 : 1.12) - .46 * edge + .08 * patch;
      for (let i = start; i < g.col.length; i += 3) {
        const overlap = g.pos[i + 1] > g.pos[start + 1] + 0.001;
        const shade = light * (overlap && k > 0 ? 0.67 : 1);
        g.col[i] = (g.col[i] * (1 - moss) + 0.108 * moss) * shade;
        g.col[i + 1] = (g.col[i + 1] * (1 - moss) + 0.183 * moss) * shade;
        g.col[i + 2] = (g.col[i + 2] * (1 - moss) + 0.044 * moss) * shade;
      }
      // Split reeds run down the bundles. Use the actual tile slope, including sag.
      if (thatch && !snow) for (let j = 0; j < 3; j++) {
        const x = x0 + (j + 0.5) * (x1 - x0) / 3, t = 0.18 + (j % 2) * 0.16;
        const tip = [x, a.y + (b.y - a.y) * t + 0.022, a.z + (b.z - a.z) * t];
        const left = [x - 0.026, b.y + 0.02, b.z], right = [x + 0.026, b.y + 0.02, b.z];
        g.tri(s > 0 ? left : right, s > 0 ? right : left, tip, tone, light * (j === 1 ? 0.58 : 1.22));
      }
    }
    const t = at(0, s, 0), e = at(1, s, 0); if (s > 0) g.quad([-side, t.y - 0.06, 0], [side, t.y - 0.06, 0], [side, e.y - 0.08, e.z], [-side, e.y - 0.08, e.z], '#4a3a34', 0.9); else g.quad([side, t.y - 0.06, 0], [-side, t.y - 0.06, 0], [-side, e.y - 0.08, e.z], [side, e.y - 0.08, e.z], '#4a3a34', 0.9);
    const len = Math.hypot(d + over, rise + over * 0.6), tilt = Math.atan2(rise + over * 0.6, d + over); for (const x of [-1, 1]) g.box(0.12, 0.3, len + 0.14, C.timber, x * (side + 0.03), (t.y + e.y) / 2 - 0.02, (s * (d + over)) / 2, [s * tilt, 0, 0]);
    if (snow) for (let i = 0; i < 9; i++) { const u = (i + 0.5) / 9, x = -side + u * side * 2, hw = side / 9 + 0.03, q = snow * (0.7 + r() * 0.3), a = at(0, s, 0.26), m = at(q * 0.6, s, 0.32), b = at(q, s, 0.16); const P = (p: { y: number; z: number }, k: number) => [x + k * hw, p.y, p.z]; if (s > 0) { g.quad(P(m, -1), P(m, 1), P(a, 1), P(a, -1), '#f4f8fd'); g.quad(P(b, -1), P(b, 1), P(m, 1), P(m, -1), '#e3ecf6'); } else { g.quad(P(m, 1), P(m, -1), P(a, -1), P(a, 1), '#f4f8fd'); g.quad(P(b, 1), P(b, -1), P(m, -1), P(m, 1), '#e3ecf6'); } if (i % 2) g.cone(0.05, 0.4 + r() * 0.3, 4, '#cfe8f8', x, at(1.03, s, 0).y - 0.2, at(1.03, s, 0).z, [Math.PI, 0, 0]); }
  }
  const n = 11; for (let i = 0; i < n; i++) g.cyl(0.19, 0.19, (side * 2) / n - 0.02, 6, snow ? '#f4f8fd' : tones[i % tones.length], -side + ((i + 0.5) / n) * side * 2, wall + rise + 0.2 + (i % 2) * 0.03, 0, [0, 0, Math.PI / 2]);
}
/** Window of a house with shutters, a cross and a box of flowers. */
export function pane(g: Geo, l: Geo, r: () => number, paint: string, box = true) {
  const start = l.pos.length;
  if (OPEN) l.window(0, 0, 0);
  const glass = () => l.box(0.95, 1.05, 0.08, r() > 0.5 ? '#ffc266' : '#ffd58a', 0, 0, 0.03, undefined, 0); if (l === g) g.shine(glass); else glass(); for (const s of [-1, 1]) { g.box(0.13, 1.25, 0.18, C.timberDark, s * 0.53, 0, 0.07); g.box(1.2, 0.13, 0.18, C.timberDark, 0, s * 0.58, 0.07); g.at(s * 0.86, 0, 0.08, s * 0.25, () => { g.box(0.52, 1.16, 0.07, paint, 0, 0, 0.02, undefined, 0.06); for (const y of [-0.36, 0.36]) g.box(0.46, 0.08, 0.05, C.timberDark, 0, y, 0.07); }); } g.box(0.07, 1.05, 0.12, C.timberDark, 0, 0, 0.07); g.box(0.95, 0.07, 0.12, C.timberDark, 0, 0.08, 0.07);
  if (OPEN && g === l) g.underLedge(start, 0.53, 1.12, 0.36);
  if (box) { g.box(1.2, 0.22, 0.32, C.timber, 0, -0.76, 0.22); for (let i = 0; i < 6; i++) { g.lump(0.14, '#5f8a4a', -0.48 + i * 0.19, -0.6, 0.24, 0.2, 0); g.ball(0.07, ['#d8586a', '#f0c04a', '#f3ead8'][Math.floor(r() * 3)], -0.45 + i * 0.18, -0.48, 0.28 + r() * 0.08); } }
}
