import { villagePlots } from '../../../shared/plots.ts';
import { keepHip, keepSpire } from './roofs.ts';
import * as THREE from 'three';
import { themeOf, type Build } from './villages.ts';
import { MAP, OPEN, ISLE, CASTLES, CASTLE_SCALE, HOMES, HOME_R, HOUSE_OF, HOUSES, LAMPS, RUINS, GATES, FIELDS, HAMLETS, VILLAGE_R, bank, biomeAt, dist, type Biome, type House } from '../../../shared/map.ts';
import { C, Geo, ROOF, duskify, lights, rng, facadeMat, solidMat } from './geo.ts';
import { cloth, door, gable, hip, ivy, masonry, pane, slit, spire } from './parts.ts';
import { regionalKeep } from './architecture.ts';
import { height } from './terrain.ts';

export interface Glow { x: number; y: number; z: number; r: number; color: string; k: number; lamp?: number; fire?: boolean; fungus?: boolean; /** Shines only in the evening. */ dusk?: boolean }
export interface Built { group: THREE.Group; flames: THREE.Vector3[]; chimneys: THREE.Vector3[]; glows: Glow[]; wheels: THREE.Object3D[]; banners: THREE.Mesh[]; lampHeads: THREE.Mesh[]; /** Flames that are lit only in the evening. */ torches: Set<THREE.Vector3>; /** Campfires. */ fires: { x: number; z: number }[] }

function tower(g: Geo, r: () => number, x: number, z: number, h: number, w: number) {
  g.at(x, 0, z, 0, () => {
    const W = w + 0.8; for (let k = 0; k < 4; k++) g.at(0, 0, 0, k * 1.5708, () => {
      const a = w / 2 + 0.55, b = w / 2 + 0.12; g.quad([-a, 0, a], [a, 0, a], [b, 1.9, b], [-b, 1.9, b], C.stoneDark); g.box(w + 0.4, 0.2, 0.2, C.stoneLight, 0, 1.95, w / 2 + 0.06); slit(g, null, 0, h * 0.62, w / 2 + 0.02, 0.26, 1.1);
      for (const o of [-1.35, -0.45, 0.45, 1.35]) g.loft([[o, h - 0.55, w / 2 - 0.05, 0.13, 0.1], [o, h - 0.1, w / 2 + 0.26, 0.16, 0.22]], 4, C.stoneDark); g.box(W, 0.9, 0.32, C.stone, 0, h + 0.45, W / 2 - 0.16); g.box(W + 0.08, 0.14, 0.42, '#8d90a0', 0, h + 0.06, W / 2 - 0.16); for (const o of [-1, 0, 1]) { g.box(0.86, 0.8, 0.4, C.stoneLight, o * (W / 2 - 0.42), h + 1.3, W / 2 - 0.16, undefined, 0.07); g.box(0.96, 0.12, 0.5, '#b3b5c0', o * (W / 2 - 0.42), h + 1.74, W / 2 - 0.16); }
    });
    g.box(w, h, w, C.stone, 0, h / 2, 0); masonry(g, r, w + 0.06, w + 0.06, 2.05, h - 0.5, 18); g.box(W - 0.3, 0.2, W - 0.3, '#8d8a88', 0, h + 0.1, 0);
  });
}

export function castle(out: Built, side: number) {
  const { x, z, rot } = CASTLES[side], g = new Geo(20 + side), l = new Geo(1), r = rng(5), team = ROOF[side], root = new THREE.Group();
  root.position.set(x, OPEN ? height(x,z) : 0, z); root.rotation.y = rot; root.scale.setScalar(CASTLE_SCALE); root.updateMatrixWorld();
  const T = 9.7, corners: [number, number][] = [[-T, -T], [T, -T], [-T, T], [T, T]];
  // In the realm only the keep stands ready. The rest is for the players to build.
  const bare = OPEN; if (!bare) for (const [a, b] of corners) tower(g, r, a, b, b < 0 ? 8.6 : 7.4, 4);
  const wall = (cx: number, cz: number, len: number, along: 'x' | 'z') => {
    const sx = along === 'x' ? len : 1.5, sz = along === 'x' ? 1.5 : len;
    g.box(sx, 5, sz, C.stone, cx, 2.5, cz); g.box(sx + 0.3, 1.0, sz + 0.3, C.stoneDark, cx, 0.5, cz); g.box(sx, 0.18, sz + 0.12, C.stoneLight, cx, 1.06, cz); g.box(sx, 0.3, sz + 0.25, C.stoneLight, cx, 5.05, cz);
    g.at(cx, 0, cz, along === 'x' ? 0 : Math.PI / 2, () => {
      for (let o = -len / 2 + 0.7; o < len / 2 - 0.2; o += 1.45) for (const s of [-1, 1]) { g.box(0.86, 0.72, 0.36, C.stoneLight, o, 5.5, s * 0.56, undefined, 0.07); g.box(0.94, 0.1, 0.44, '#b3b5c0', o, 5.9, s * 0.56); }
      for (const s of [-1, 1]) { for (let i = 0; i < len * 3.2; i++) { const o = (r() - 0.5) * (len - 1.2), y = 1.45 + Math.floor(r() * 7) * 0.46; g.box(0.62 + r() * 0.3, 0.36, 0.1, r() > 0.5 ? C.stoneLight : r() > 0.4 ? C.stoneDark : '#8d90a0', o, y, s * 0.76, undefined, 0.08); } for (let o = -len / 2 + 2.6; o < len / 2 - 2; o += 3.6) g.loft([[o, 0, s * 1.15, 0.42, 0.32], [o, 2.6, s * 0.95, 0.36, 0.22], [o, 3.9, s * 0.76, 0.28, 0.06]], 4, '#767a8a'); if (len > 9) g.at(0, 0, 0, s > 0 ? 0 : Math.PI, () => ivy(g, r, (r() - 0.5) * 6, 0.6, 0.78, 2.6, 3.4)); }
    });
  };
  if (!bare) {
  wall(0, -T, 15.6, 'x'); wall(-T, 0, 15.6, 'z'); wall(T, 0, 15.6, 'z'); wall(-5.2, T, 5.4, 'x'); wall(5.2, T, 5.4, 'x');
  // Gatehouse with an arch and a raised portcullis.
  for (const s of [-1, 1]) { g.box(1.35, 7, 2.6, C.stone, s * 2.65, 3.5, T); g.box(1.7, 1, 2.95, C.stoneDark, s * 2.65, 0.5, T); g.at(s * 2.65, 0, T, 0, () => { for (let y = 1.1, i = 0; y < 6.4; y += 0.52, i++) for (const f of [-1, 1]) { g.box(i % 2 ? 0.95 : 0.6, 0.48, 0.12, r() > 0.5 ? C.stoneLight : '#8d90a0', s * (i % 2 ? -0.2 : -0.38), y + 0.25, f * 1.32, undefined, 0.08); g.box(i % 2 ? 0.5 : 0.8, 0.48, 0.12, r() > 0.5 ? C.stoneLight : C.stoneDark, s * (i % 2 ? 0.46 : 0.3), y + 0.25, f * 1.31, undefined, 0.08); } }); }
  g.box(6.6, 1.5, 2.4, C.stone, 0, 6.2, T); g.box(7.1, 0.3, 2.9, C.stoneLight, 0, 7.05, T); g.box(6.8, 0.24, 2.6, C.stoneDark, 0, 5.62, T);
  for (const f of [-1, 1]) for (let i = 0; i < 11; i++) { const a = ((i + 0.5) / 11) * Math.PI; g.box(0.62, 0.55, i === 5 ? 0.42 : 0.26, i % 2 ? C.stoneLight : '#b3b5c0', Math.cos(a) * 2.22, 3.55 + Math.sin(a) * 2.05, T + f * 1.24, [0, 0, a - Math.PI / 2], 0.06); if (i < 10) { const b = ((i + 1.5) / 11) * Math.PI, p = (q: number, R: number, y: number) => [Math.cos(q) * R, 3.55 + Math.sin(q) * y, T + f * 1.18]; const u = [p(a, 2.1, 1.95), p(b, 2.1, 1.95), [Math.cos(b) * 2.1, 5.7, T + f * 1.18], [Math.cos(a) * 2.1, 5.7, T + f * 1.18]]; if (f < 0) u.reverse(); g.quad(u[0], u[1], u[2], u[3], C.stone, 0.96); } }
  for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) { g.box(0.8, 0.72, 0.4, C.stoneLight, i * 1.45, 7.55, T + s * 1.15, undefined, 0.07); g.box(0.9, 0.1, 0.5, '#b3b5c0', i * 1.45, 7.94, T + s * 1.15); }
  for (let i = -3; i <= 3; i++) { g.box(0.11, 1.5, 0.11, '#3a3036', i * 0.52, 4.9, T); g.cone(0.1, 0.26, 4, '#8a90a0', i * 0.52, 4.05, T, [Math.PI, 0, 0]); } for (const y of [4.35, 4.85]) g.box(3.7, 0.11, 0.14, '#3a3036', 0, y, T);
  for (let i = 0; i < 26; i++) g.box(0.7 + r() * 0.4, 0.1, 0.55 + r() * 0.3, r() > 0.5 ? '#9a9088' : '#857c78', (r() - 0.5) * 3.2, 0.08, T - 1.8 + r() * 4.4, [0, r() * 0.3, 0], 0.1); g.at(0, 6.9, T + 1.36, 0, () => cloth(g, { main: team, trim: C.gold }, 1.3, 1.6));
  }
  // The valley has upgrade meshes fitted to its original keep.
  const regional = OPEN && side !== 0;
  if (regional) {
    g.at(0, 0, -5.2, 0, () => l.at(0, 0, -5.2, 0, () => regionalKeep(g, l, side, team)));
  } else g.at(0, 0, -5.2, 0, () => {
    g.box(9, 7.4, 6.8, OPEN ? '#66616e' : C.stone, 0, 3.7, 0); g.box(9.5, 1.1, 7.3, C.stoneDark, 0, 0.55, 0); g.box(9.2, 0.2, 7, C.stoneLight, 0, 1.15, 0); g.box(9.3, 0.22, 7.1, C.stoneLight, 0, 4.0, 0); masonry(g, r, 9.06, 6.86, 1.3, 7.1, 40);
    for (let k = 0; k < 4; k++) g.at(0, 0, 0, k * 1.5708, () => { const w = k % 2 ? 6.8 : 9, f = (k % 2 ? 9 : 6.8) / 2; g.box(w + 0.5, 0.3, 0.4, C.stoneLight, 0, 7.45, f + 0.08); for (let i = 0; i < w / 0.8 - 1; i++) g.box(0.3, 0.42, 0.34, C.stoneDark, -w / 2 + 0.7 + i * 0.8, 7.12, f + 0.1); });
    if (OPEN) {
      // A recessed string course separates the floors. Set the bevel above
      // the plinth behind the entry arch, clear of the door planks.
      for (let k=0; k<4; k++) g.at(0,0,0,k*Math.PI/2,() => {
        const half = k%2 ? 3.4 : 4.5, z = k%2 ? 4.5 : 3.4;
        g.box(2*half+.19,.084,.18,C.stoneDark,0,3.853,z+.036);
        g.box(2*half+.14,.12,.19,C.stoneDark,0,6.967,z+.032);
        for (const sign of [-1,1]) {
          const left = k===0 ? 1.32 : 0;
          const a = sign*left, b = sign*(half+.18);
          g.quad([a,.95,z+.25],[b,.95,z+.25],[b,1.055,z+.107],[a,1.055,z+.107],C.stone);
        }
      });
      l.at(0, 0, -5.2, 0, () => keepHip(g, l, team));
    }
    else hip(g, 0, 7.7, 0, 10.2, 8, 4.4, team);
    g.at(-3.8, 0, -2, 0, () => { g.loft([[0, 0, 0, 2.1], [0, 1.4, 0, 1.75], [0, 12.4, 0, 1.6], [0, 13, 0, 2.05], [0, 13.5, 0, 2.05]], 10, C.stone, undefined, 0.05); g.cyl(2.16, 2.16, 0.2, 10, C.stoneLight, 0, 13.5, 0); g.cyl(1.75, 1.78, 0.2, 10, C.stoneLight, 0, 9, 0); for (let i = 0; i < 5; i++) g.at(0, 0, 0, 0.3 + i * 1.257, () => l.at(-3.8, 0, -7.2, 0.3 + i * 1.257, () => slit(g, l, 0, 11.2, 1.62, 0.3, 0.9))); for (let i = 0; i < 34; i++) { const y = 2 + r() * 9.6; g.at(0, 0, 0, r() * 6.28, () => g.box(0.55, 0.32, 0.1, r() > 0.5 ? C.stoneLight : C.stoneDark, 0, y, 1.7 - y * 0.007)); } if (OPEN) keepSpire(g, 13.6, 2.25, 3.9, team); else spire(g, 0, 13.6, 0, 2.25, 3.9, 10, team); });
    for (const s of [-1, 1]) { g.at(0, 0, 0, 0, () => l.at(0, 0, -5.2, 0, () => { slit(g, l, s * 2.8, 5.5, 3.44, 0.8, 1.4); slit(g, l, s * 2.8, 2.6, 3.44, 0.5, 1); })); g.at(s * 1.45, 6.6, 3.5, 0, () => cloth(g, { main: team, trim: C.gold }, 0.9, 2)); }
    g.at(0, 0, 0, Math.PI / 2, () => l.at(0, 0, -5.2, Math.PI / 2, () => slit(g, l, 0, 5.3, 4.54, 0.7, 1.2)));
  });
  for (let i = 0; i < 3; i++) g.box(3.4 + i * 0.5, 0.2, 0.6, i % 2 ? C.stoneLight : '#b3b5c0', 0, 0.46 - i * 0.18, -1.15 + i * 0.5);
  if (!regional) {
    g.at(0, 0.55, -1.68, 0, () => door(g, 1.9, 2.75, '#6a4234'));
    l.cyl(0.42, 0.42, 0.1, 9, C.glow, 0, 5.6, -1.74, [Math.PI / 2, 0, 0], 0); g.add(new THREE.TorusGeometry(0.48, 0.1, 5, 12), C.stoneLight, 0, 5.6, -1.72); for (const q of [0, 0.785, 1.57, 2.356]) g.box(0.05, 0.9, 0.06, C.stoneLight, 0, 5.6, -1.68, [0, 0, q]);
  }
  if (!bare) {
  // Yard: crates, barrels, a rack of spears and a straw target.
  for (const [a, b, s] of [[-6.8, 5, 1.1], [-6.2, 6.4, 1], [-7.1, 5.1, 0.7], [6.9, -1, 1.1]]) g.at(a, a === -7.1 ? 1.12 : 0, b, r(), () => { g.box(s, s, s, '#8a6248', 0, s / 2, 0); for (const x of [-1, 1]) for (const y of [0.08, s - 0.08]) { g.box(s + 0.08, 0.14, 0.14, C.timberDark, 0, y, x * s * 0.47); g.box(0.14, 0.14, s + 0.08, C.timberDark, x * s * 0.47, y, 0); } for (const f of [-1, 1]) g.box(0.12, s * 1.2, 0.08, C.timberDark, 0, s / 2, f * s * 0.5, [0, 0, 0.75]); });
  for (const [a, b] of [[6.9, 6.3], [5.9, 6.9], [6.95, 5.2]]) keg(g, a, 0, b);
  g.at(-6.9, 0, 1.4, Math.PI / 2, () => { for (const x of [-0.9, 0.9]) g.box(0.14, 1.3, 0.14, C.timberDark, x, 0.65, 0); g.box(2, 0.12, 0.12, C.timber, 0, 1.15, 0); for (let i = 0; i < 4; i++) { g.cyl(0.035, 0.035, 2.3, 5, '#8a6b4c', -0.66 + i * 0.44, 1.1, 0.14, [-0.13, 0, 0]); g.cone(0.08, 0.32, 4, '#c3c9d8', -0.66 + i * 0.44, 2.35, -0.02, [-0.13, 0, 0]); } });
  g.at(6.6, 0, 2.4, -0.9, () => { g.cyl(0.75, 0.75, 0.26, 12, '#d2b06a', 0, 1.25, 0, [Math.PI / 2 - 0.15, 0, 0]); for (const [q, c] of [[0.6, '#efe6d2'], [0.4, team], [0.18, C.gold]] as const) g.cyl(q, q, 0.02, 12, c, 0, 1.25 - 0.02, 0.14 + (0.62 - q) * 0.05, [Math.PI / 2 - 0.15, 0, 0]); for (const x of [-0.5, 0.5]) g.box(0.1, 1.9, 0.1, C.timberDark, x, 0.9, -0.2, [-0.15, 0, x * -0.3]); g.box(0.03, 0.03, 0.5, '#8a6b4c', 0.12, 1.36, 0.4); });
  }
  // Banners and flags.
  const bg = new Geo(3);
  const banner = (px: number, pz: number, ry: number, y: number) => g.at(px, y, pz, ry, () => cloth(g, { main: team, trim: C.gold }, 1.35, 2.8));
  for (const [a, b] of bare ? [] : corners) {
    const h = b < 0 ? 8.6 : 7.4;
    banner(a, b + 2.42, 0, h + 0.7); banner(a + 2.42, b, Math.PI / 2, h + 0.7); banner(a - 2.42, b, -Math.PI / 2, h + 0.7); banner(a, b - 2.42, Math.PI, h + 0.7);
    g.cyl(0.09, 0.11, 4.4, 5, C.timberDark, a, h + 3.2, b); g.ball(0.2, C.gold, a, h + 5.5, b);
    bg.at(a, h + 4.6, b, 0, () => { const n = 5; for (let i = 0; i < n; i++) { const x0 = (i / n) * 2.8, x1 = ((i + 1) / n) * 2.8, y0 = 0.7 - i * 0.05, y1 = 0.65 - i * 0.05; if (i < n - 1) for (const f of [0, 1]) { const p = [[x0, y0, 0], [x0, -y0 + 0.1, 0], [x1, -y1 + 0.1, 0], [x1, y1, 0]]; if (f) p.reverse(); bg.quad(p[0], p[1], p[2], p[3], team, 1 - i * 0.03); } else for (const f of [0, 1]) { const m = [x0, 0.05, 0]; const up = [[x0, y0, 0], m, [x1, y1, 0]], dn = [m, [x0, -y0 + 0.1, 0], [x1, -y1 + 0.1, 0]]; if (f) { up.reverse(); dn.reverse(); } bg.tri(up[0], up[1], up[2], team); bg.tri(dn[0], dn[1], dn[2], team, 0.95); } } });
  }
  const torch = (px: number, py: number, pz: number, ground = true) => {
    g.cyl(0.32, 0.16, 0.42, 7, '#2a2733', px, py, pz); g.cyl(0.36, 0.36, 0.07, 7, '#4a4654', px, py + 0.2, pz); g.cyl(0.06, 0.05, 0.9, 6, C.timberDark, px, py - 0.55, pz); g.box(0.09, 0.09, 0.5, '#2a2733', px, py - 0.45, pz - 0.22);
    const p = new THREE.Vector3(px, py + 0.25, pz).applyMatrix4(root.matrixWorld); out.flames.push(p); out.torches.add(p);
    if (ground) out.glows.push({ x: p.x, y: root.position.y, z: p.z, r: 4.6, color: '#ff9a4a', k: 0.55, dusk: true });
  };
  torch(-1.9, 3, -1.4); torch(1.9, 3, -1.4); if (!bare) { torch(-3.6, 3.4, T + 1.5); torch(3.6, 3.4, T + 1.5); torch(-T, 9.9, T, false); torch(T, 9.9, -T, false); }
  const mesh = new THREE.Mesh(g.ground(0.6, 4.5).build(), facadeMat()); mesh.castShadow = mesh.receiveShadow = true;
  const flags = new THREE.Mesh(bg.build(), solidMat()); flags.castShadow = true; out.banners.push(flags);
  root.add(mesh, flags, lights(l)); out.group.add(root);
}

export function keg(g: Geo, x: number, y: number, z: number, s = 1) { g.at(x, y, z, x, () => { g.loft([[0, 0, 0, 0.36], [0, 0.35, 0, 0.45], [0, 0.72, 0, 0.45], [0, 1.08, 0, 0.36]], 9, C.timber, undefined, 0.12); g.cyl(0.34, 0.34, 0.04, 9, '#8a6a50', 0, 1.09, 0); for (const q of [0.22, 0.86]) g.cyl(0.445, 0.445, 0.08, 9, '#3f4250', 0, q, 0); }, s); }
/** A tapering windmill tower with a gallery. */
function windmill(g: Geo, l: Geo, h: House) {
  const y = height(h.x, h.z) - 0.1, r = rng(31);
  g.at(h.x, y, h.z, h.rot, () => l.at(h.x, y, h.z, h.rot, () => {
    g.loft([[0, -0.2, 0, 3.25], [0, 2.1, 0, 2.85]], 10, C.stone, undefined, 0.05); for (let i = 0; i < 46; i++) { const q = 0.2 + Math.floor(r() * 4) * 0.46; g.at(0, 0, 0, r() * 6.283, () => g.box(0.7, 0.38, 0.14, r() > 0.5 ? C.stoneLight : C.stoneDark, 0, q + 0.2, 3.14 - q * 0.17, undefined, 0.08)); }
    g.loft([[0, 2.1, 0, 2.66], [0, 5, 0, 2.22], [0, 8, 0, 1.86]], 10, C.plaster, undefined, 0.04); for (const k of [2.25, 5.1, 7.8]) g.cyl(2.78 - k * 0.115, 2.82 - k * 0.115, 0.2, 10, C.timber, 0, k, 0); for (let i = 0; i < 10; i++) { const a = (i + 0.5) * 0.6283; g.loft([[Math.sin(a) * 2.6, 2.2, Math.cos(a) * 2.6, 0.09], [Math.sin(a) * 1.82, 7.9, Math.cos(a) * 1.82, 0.07]], 4, C.timber); }
    // Gallery on brackets.
    g.cyl(3.6, 3.6, 0.14, 14, '#7d5a45', 0, 2.5, 0); for (let i = 0; i < 14; i++) { const a = i * 0.4488, b = a + 0.4488; if (i === 0 || i === 13) { g.at(0, 0, 0, a, () => g.box(0.1, 0.9, 0.1, C.timberDark, 0, 2.95, 3.5)); continue; } g.at(0, 0, 0, a, () => { g.box(0.1, 0.9, 0.1, C.timberDark, 0, 2.95, 3.5); g.box(0.12, 1.2, 0.12, C.timberDark, 0, 2.05, 3.1, [0.75, 0, 0]); }); g.at(0, 0, 0, (a + b) / 2, () => { for (const q of [3.0, 3.36]) g.box(1.6, 0.08, 0.08, C.timber, 0, q, 3.42); }); }
    spire(g, 0, 8, 0, 2.35, 2.5, 10, C.tile); g.box(0.36, 0.36, 2.4, C.timberDark, 0, 8.6, 1.6); g.at(0, 0, 2.95, 0, () => door(g, 1.15, 2, '#6f4437')); g.at(0, 5.9, 2.08, 0, () => l.at(0, 5.9, 2.08, 0, () => pane(g, l, r, '#5b7a8c', false))); for (const x of [-1.9, 1.8]) g.at(x, 0, 3.4, x, () => { g.lump(0.42, '#d8c9a4', 0, 0.3, 0, 0.1, 1, 0.85); g.lump(0.38, '#cdbc94', 0.55, 0.26, 0.2, 0.1, 1, 0.85); g.cyl(0.09, 0.13, 0.16, 6, '#b29a6a', 0, 0.68, 0); });
  }));
}

export function house(out: Built, g: Geo, l: Geo, h: House, i: number) {
  if (h.mill === 'wind') windmill(g, l, h); else if (MAP === 'wells') adobe(out, g, l, h, i); else cottage(out, g, l, h, i);
  mill(out, h);
}
/** Walls, roofs and shutters follow the land. */
const STYLE: Record<Biome, { plaster: string; tile: string[]; thatch: string[]; shutter: string[] }> = {
  meadow: { plaster: '#cbc2b4', tile: ['#84594a', '#926453', '#774f43'], thatch: ['#b0905e', '#a88858', '#9c7e50'], shutter: ['#5b7a5e', '#5b7a8c'] }, autumn: { plaster: '#cdbda2', tile: ['#96563c', '#a56446', '#864a34'], thatch: ['#a9854f', '#9b7746', '#b5925a'], shutter: ['#8c4f3c', '#6b6a42'] },
  blossom: { plaster: '#d2c6bc', tile: ['#7f5964', '#8d6570', '#714e59'], thatch: ['#b0905e', '#a88858', '#9c7e50'], shutter: ['#a0667c', '#6f86a0'] }, snow: { plaster: '#bcbcc2', tile: ['#5b6478', '#667086', '#50586b'], thatch: ['#8d7a62', '#806e58', '#98856c'], shutter: ['#4f6e8e', '#8a4a4a'] },
  desert: { plaster: '#d9bd8e', tile: ['#b56a42', '#c27850', '#a55d39'], thatch: ['#c5a262', '#b89556', '#cfae70'], shutter: ['#3f7f86', '#a45a3a'] }, swamp: { plaster: '#a9a78f', tile: ['#56604e', '#616c57', '#4a5344'], thatch: ['#7f7a50', '#747048', '#8b875a'], shutter: ['#5e5676', '#5a6e4c'] }, heath: { plaster: '#c2bcb8', tile: ['#655a68', '#716575', '#594f5c'], thatch: ['#96825c', '#8a7752', '#a28e66'], shutter: ['#7a5a86', '#5b6e7a'] },
};
/** A house of clay: uneven plaster over bricks, a terrace instead of a roof, beams that stick out. Each village has a clay and a paint of its own. */
const CLAY = [['#c9a47c', '#3b7480'], ['#b98a66', '#b98a3e'], ['#d2b892', '#93493a'], ['#c0926c', '#46688a'], ['#d8c4a0', '#5a7a56'], ['#b07a5a', '#cfc0a0']];
const shade = (c: string, k: number, to = '#000000', m = 0) => `#${new THREE.Color(c).multiplyScalar(k).lerp(new THREE.Color(to), m).getHexString()}`;
/** One face of a clay wall, `off` metres in front of the middle. The plaster is patted on by hand, bleached above, stained below and streaked under the beams; in places it has come off. */
function plaster(g: Geo, r: () => number, len: number, y0: number, h: number, off: number, clay: string, holes: number, base: boolean) {
  const nx = Math.max(4, Math.round(len / 0.55)), ny = Math.max(4, Math.round(h / 0.42)), seed = r() * 60, lean = (y: number) => 1 - (y / h) * 0.045;
  const at = (i: number, k: number): number[] => { const x = (i / nx - 0.5) * len, y = (k / ny) * h, edge = i === 0 || i === nx || k === 0 || k === ny, w = edge ? 0 : Math.sin(x * 2.3 + seed) * Math.cos(y * 2.9 + seed * 2) * 0.05 + Math.sin(x * 6.1 + y * 4.7 + seed) * 0.022; return [x * lean(y), y0 + y, off * lean(y) + w]; };
  const tone = (p: number[]) => { const x = p[0], y = (p[1] - y0) / h, blot = Math.sin(x * 1.3 + seed) * Math.sin(p[1] * 1.7 + seed * 3) * 0.1 + Math.sin(x * 3.7 + p[1] * 2.1 + seed) * 0.055, run = Math.max(0, Math.sin(x * 6.6 + seed)) ** 5 * Math.max(0, y - 0.45) * 0.34; return 0.8 + y * 0.26 + blot - run - (base ? Math.max(0, 0.24 - y) * 1.15 : Math.max(0, 0.14 - y)); };
  for (let i = 0; i < nx; i++) for (let k = 0; k < ny; k++) { const a = at(i, k), b = at(i + 1, k), c = at(i + 1, k + 1), d = at(i, k + 1); for (const t of (i + k) % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) { const from = g.col.length; g.tri(t[0], t[1], t[2], clay); t.forEach((p, q) => { const m = tone(p); g.col[from + q * 3] *= m * 1.02; g.col[from + q * 3 + 1] *= m; g.col[from + q * 3 + 2] *= m * (1.06 - (1 - m) * 0.5); }); } }
  // Bricks where the plaster is gone, with a broken rim.
  for (let n = 0; n < holes; n++) { const cx = (n / holes - 0.5 + 0.5 / holes) * len * 0.86 + (r() - 0.5) * 0.6, cy = n % 2 ? h * (0.62 + r() * 0.12) : 0.55 + r() * 0.5, R = 0.55 + r() * 0.5; for (let row = -3; row <= 3; row++) { const half = R * Math.sqrt(Math.max(0, 1 - (row * 0.2 / R) ** 2)); if (half < 0.12) continue; for (let x = -half - 0.1 + (row & 1) * 0.2; x < half; x += 0.43) { const u = cx + x + 0.2, y = cy + row * 0.2; if (Math.abs(u) > len / 2 - 0.3 || y < 0.1 || y > h - 0.25 || r() < 0.08) continue; g.box(0.39, 0.165, 0.09, shade(clay, 0.62 + r() * 0.22, '#8a4a30', 0.3), u * lean(y), y0 + y, off * lean(y) + 0.045, [0, 0, (r() - 0.5) * 0.05], 0.06); } } }
  // Fine cracks.
  for (let n = 0; n < 3; n++) { let x = (r() - 0.5) * len * 0.8, y = h * (0.4 + r() * 0.5); for (let k = 0; k < 4; k++) { const a = (r() - 0.5) * 1.3, l = 0.26 + r() * 0.16; g.box(0.028, l, 0.03, shade(clay, 0.5), (x + Math.sin(a) * l / 2) * lean(y), y0 + y - l / 2, off * lean(y) + 0.055, [0, 0, a]); x += Math.sin(a) * l; y -= l * 0.94; } }
}
function adobe(out: Built, g: Geo, l: Geo, h: House, i: number) {
  const v = HOUSE_OF[HOUSES.indexOf(h)] ?? 0, [clay, paint] = CLAY[v % CLAY.length], r = rng(90 + (i % 14)), y0 = height(h.x, h.z) - 0.1, w = h.w / 2, d = h.d / 2, H = 3.7, beam = ['#6b4a34', '#7a573d', '#5d402e'], stone = ['#a89478', '#b8a486', '#94826a', '#c2ae8e'], pick = (c: string[]) => c[Math.floor(r() * c.length)], paints = [paint, shade(paint, 0.86), shade(paint, 1.12)];
  g.at(h.x, y0, h.z, h.rot, () => l.at(h.x, y0, h.z, h.rot, () => {
    const block = (x: number, z: number, a: number, b: number, y: number, t: number, base: boolean) => g.at(x, 0, z, 0, () => {
      for (let k = 0; k < 4; k++) g.at(0, 0, 0, k * Math.PI / 2, () => { const len = k % 2 ? b * 2 : a * 2, off = k % 2 ? a : b; plaster(g, r, len, y, t, off, clay, base ? (k ? 3 : 1) : 1, base);
        // Ends of the ceiling beams, each with its shadow, and a rim of loose bricks around the terrace.
        for (let u = -len / 2 + 0.6; u < len / 2 - 0.4; u += 0.92) { const c = pick(beam), o = u + (r() - 0.5) * 0.1; g.cyl(0.095, 0.11, 0.62 + r() * 0.16, 7, c, o, y + t - 0.36, off * 0.96 + 0.2, [Math.PI / 2, 0, 0], 0.08); g.box(0.26, 0.3, 0.02, shade(clay, 0.55), o, y + t - 0.52, off * 0.965 + 0.035); }
        g.box(len * 0.97, 0.34, 0.3, shade(clay, 0.9), 0, y + t + 0.12, off * 0.96 - 0.13, undefined, 0.05); for (let u = -len * 0.48; u < len * 0.48 - 0.2; u += 0.5) g.box(0.46, 0.17 + r() * 0.07, 0.4, shade(clay, 0.84 + r() * 0.3), u + 0.24, y + t + 0.36, off * 0.96 - 0.13, [0, (r() - 0.5) * 0.08, (r() - 0.5) * 0.05], 0.06);
      });
      // A floor of worn tiles.
      const nx = Math.round(a * 1.8), nz = Math.round(b * 1.8), sx = (a * 1.84) / nx, sz = (b * 1.84) / nz; for (let p = 0; p < nx; p++) for (let q = 0; q < nz; q++) g.box(sx - 0.05, 0.08, sz - 0.05, shade('#b58c64', 0.82 + r() * 0.32), -a * 0.92 + (p + 0.5) * sx, y + t + r() * 0.025, -b * 0.92 + (q + 0.5) * sz, undefined, 0.05); g.box(a * 1.88, 0.04, b * 1.88, '#7c5a40', 0, y + t - 0.03, 0);
      // Corners of dressed stone, long and short in turn.
      for (const p of [-1, 1]) for (const q of [-1, 1]) for (let k = 0, u = y; u < y + t * 0.96 - 0.2; k++, u += 0.46) { if (r() < 0.12 && k > 1) continue; const e = 1 - ((u - y) / t) * 0.045, o = (k + (p * q > 0 ? 1 : 0)) % 2; g.box(o ? 0.78 : 0.44, 0.42, o ? 0.44 : 0.78, pick(stone), p * (a * e - (o ? 0.34 : 0.17)), u + 0.22, q * (b * e - (o ? 0.17 : 0.34)), undefined, 0.09); }
    });
    // Field stones under the walls.
    for (let k = 0; k < 4; k++) g.at(0, 0, 0, k * Math.PI / 2, () => { const len = k % 2 ? h.d : h.w, f = k % 2 ? w : d; for (let row = 0; row < 2; row++) for (let u = -len / 2 - 0.1; u < len / 2;) { const q = 0.5 + r() * 0.45; g.box(Math.min(q, len / 2 + 0.15 - u) - 0.04, 0.36, 0.34, pick(stone), u + q / 2, 0.12 + row * 0.35, f + 0.04 - row * 0.03, [(r() - 0.5) * 0.06, 0, (r() - 0.5) * 0.05], 0.1); u += q; } }); g.box(h.w, 0.7, h.d, '#85705a', 0, 0.2, 0);
    block(0, 0, w, d, 0.4, H, true); const hi = i % 3 !== 1, ux = (i % 2 ? 1 : -1) * w * 0.42; if (hi) block(ux, -d * 0.22, w * 0.54, d * 0.7, 0.4 + H, 2.5, false);
    const dx = -w * 0.4; g.at(dx, 0.4, d + 0.05, 0, () => door(g, 1.15, 2.1, '#6d4a34', '#b8a486')); for (let k = 0; k < 3; k++) g.box(0.62, 0.22, 0.9, pick(stone), dx - 0.64 + k * 0.64, 0.2, d + 0.55, [0, (r() - 0.5) * 0.08, 0], 0.08);
    // A window in a deep frame: a lintel of one rough beam, a sill of stone, shutters of faded boards.
    const win = (x: number, y: number, z: number, ry: number) => g.at(x, y, z, ry, () => l.at(x, y, z, ry, () => {
      if (OPEN) l.window(0, 0, .08);
      g.box(0.86, 1.1, 0.1, '#3a2b24', 0, 0, 0.04); l.box(0.62, 0.86, 0.06, C.glow, 0, 0, 0.08, undefined, 0); for (const u of [-0.16, 0.16]) g.box(0.05, 0.9, 0.06, beam[2], u, 0, 0.13); for (const k of [-0.2, 0.2]) g.box(0.66, 0.05, 0.06, beam[2], 0, k, 0.13); g.box(1.5, 0.2, 0.24, pick(beam), 0, 0.64, 0.1, [0, 0, (r() - 0.5) * 0.05], 0.08); g.box(1.12, 0.15, 0.3, pick(stone), 0, -0.6, 0.12, undefined, 0.08); for (const e of [-1, 1]) g.box(0.1, 1.12, 0.16, beam[0], e * 0.4, 0, 0.1, undefined, 0.08);
      for (const e of [-1, 1]) { for (let k = 0; k < 3; k++) g.box(0.14, 1.02 - (k === 1 ? 0 : 0.04), 0.05, paints[(k + (e > 0 ? 1 : 0)) % 3], e * (0.56 + k * 0.15), r() * 0.03, 0.1 + k * 0.012, [0, e * -0.1, 0], 0.1); for (const k of [-0.32, 0.32]) g.box(0.44, 0.07, 0.04, shade(paint, 0.66), e * 0.71, k, 0.15); }
    }));
    win(w * 0.45, 2.3, d * 0.985, 0); win(w * 0.985, 2.3, d * 0.3, Math.PI / 2); win(-w * 0.985, 2.3, -d * 0.2, -Math.PI / 2); win(w * 0.3, 2.3, -d * 0.985, Math.PI); if (hi) win(ux, 5.5, d * 0.47, 0);
    // An awning of patched cloth that sags between its poles.
    if (i % 2 === 0) { const c = [shade(paint, 0.95), '#cdbb98', shade(paint, 0.8), '#bfab88']; for (const k of [-1, 1]) g.cyl(0.055, 0.075, 2.6, 6, beam[1], dx + k * 1.35, 1.2, d + 1.75, [0, 0, k * 0.03], 0.08); g.cyl(0.05, 0.05, 3, 6, beam[0], dx, 2.46, d + 1.78, [0, 0, Math.PI / 2]); const P = (u: number, t: number) => [dx - 1.4 + u * 2.8, 3.12 - t * 0.64 - Math.sin(u * Math.PI) * Math.sin(t * Math.PI) * 0.2, d + 0.06 + t * 1.8]; for (let k = 0; k < 8; k++) { for (let q = 0; q < 4; q++) { const a = P(k / 8, q / 4), b = P((k + 1) / 8, q / 4), e = P((k + 1) / 8, (q + 1) / 4), f = P(k / 8, (q + 1) / 4), m = 0.88 + r() * 0.2; g.quad(a, f, e, b, c[k % 4], m); g.quad(b, e, f, a, c[k % 4], 0.66); } const a = P(k / 8, 1), b = P((k + 1) / 8, 1), y = 2.2 + r() * 0.07; g.quad([a[0], y, a[2] + 0.04], [b[0], y, b[2] + 0.04], b, a, c[k % 4], 0.9); g.quad([b[0], y, b[2] + 0.04], [a[0], y, a[2] + 0.04], a, b, c[k % 4], 0.6); } }
    // Life on the terrace: a woven carpet over the rim, jars, a ladder, dried reeds.
    const cx = -ux, top = 0.4 + H, wool = [['#8c4236', '#c9a868', '#5f2f2c'], ['#3f6670', '#c9b48a', '#2c4850'], ['#74465c', '#c4a072', '#4c2c3e']][i % 3]; for (let k = 0; k < 9; k++) for (let q = 0; q < 6; q++) g.box(0.175, 0.145, 0.05, wool[k % 4 === 0 ? 1 : (q + k) % 3 === 0 ? 1 : k % 4 === 2 ? 2 : 0], cx * 1.1 - 0.44 + q * 0.175, top + 0.4 - k * 0.145, d * 0.98 + 0.16 - (k < 2 ? 0.02 : 0), undefined, 0.08);
    for (const [x, z, s] of [[cx * 0.7, d * 0.35, 1], [cx * 1.15, d * 0.1, 0.75]]) { g.loft([[x, top + 0.05, z, 0.16 * s], [x, top + 0.4 * s, z, 0.32 * s], [x, top + 0.78 * s, z, 0.14 * s], [x, top + 0.92 * s, z, 0.19 * s]], 9, '#a2623e'); g.cyl(0.3 * s, 0.32 * s, 0.06, 9, '#d3b083', x, top + 0.46 * s, z); }
    for (const k of [-0.25, 0.25]) g.cyl(0.045, 0.055, 5.1, 6, beam[1], w + 0.42, 2.4, -d * 0.5 + k, [0, 0, 0.13], 0.08); for (let k = 0; k < 9; k++) { g.cyl(0.035, 0.035, 0.62, 5, beam[k % 3], w + 0.7 - k * 0.07, 0.4 + k * 0.52, -d * 0.5, [Math.PI / 2, 0, 0]); for (const q of [-0.25, 0.25]) g.box(0.13, 0.09, 0.13, '#cbb78c', w + 0.7 - k * 0.07, 0.4 + k * 0.52, -d * 0.5 + q); }
    const kx = ux * 1.05, ky = hi ? top + 2.5 : top; for (let k = 0; k < 4; k++) for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2 + (k % 2) * 0.12; g.box(0.4, 0.2, 0.2, shade(clay, 0.66 + r() * 0.24, '#8a4a30', 0.25), kx + Math.sin(a) * 0.2, ky + 0.14 + k * 0.21, -d * 0.5 + Math.cos(a) * 0.2, [0, a, 0], 0.08); } out.chimneys.push(local(h, kx, y0 + ky + 1.1, -d * 0.5));
    for (let k = 0; k < 9; k++) g.lump(0.1 + r() * 0.14, pick(stone), (r() - 0.5) * h.w, 0.1, (r() > 0.5 ? 1 : -1) * (d + 0.35), 0.24, 0, 0.7);
  }));
  const front = local(h, h.w * 0.15, 0, h.d / 2 + 2.2); out.glows.push({ x: front.x, y: 0, z: front.z, r: 4, color: '#ff9c50', k: 0.42 });
}
function cottage(out: Built, g: Geo, l: Geo, h: House, i: number) {
  const village = HOUSE_OF[HOUSES.indexOf(h)] ?? 0;
  // On open land every village has a way of building of its own; in the valley four ways go round.
  const own = OPEN ? themeOf(village) : null, style = own ? ({ braced: 1, thatched: 2, porch: 3 } as Partial<Record<Build, number>>)[own.build] ?? 0 : (village + Math.floor(village / 4)) % 4;
  const r = rng(90 + (i % 14)), y0 = height(h.x, h.z) - 0.1, wall = [3.1, 3.55, 3.25, 3.7][style], land = biomeAt(h), st = own ? { ...STYLE[land], plaster: own.plaster, tile: own.roof, thatch: own.roof } : STYLE[land];
  const thatch = own ? own.build === 'thatched' || own.build === 'turf' : style === 2 || (style !== 1 && h.kind === 3);
  const rise = h.d * (land === 'snow' ? 0.82 : [0.64, 0.76, 0.59, 0.7][style]);
  const paint = own ? own.paint : st.shutter[(village + Math.floor(village / 4)) % 2];
  g.at(h.x, y0, h.z, h.rot, () => l.at(h.x, y0, h.z, h.rot, () => {
    const w = h.w / 2, d = h.d / 2, top = 0.8 + wall, beam = (x: number, y: number, z: number, a: number, len: number) => g.box(0.18, len, 0.14, C.timber, x, y, z, [0, 0, a]);
    g.box(h.w + 0.3, 1.0, h.d + 0.3, C.stoneDark, 0, 0.25, 0); for (let k = 0; k < 4; k++) g.at(0, 0, 0, k * 1.5708, () => { const len = k % 2 ? h.d : h.w, f = (k % 2 ? w : d) + 0.15; for (let y = 0; y < 2; y++) for (let x = -len / 2 + 0.1 + y * 0.35; x < len / 2; x += 0.78) g.box(0.7, 0.36, 0.16, [C.stone, C.stoneLight, '#8d90a0'][Math.floor(r() * 3)], x + 0.2, 0.22 + y * 0.38, f, undefined, 0.09); });
    g.box(h.w, wall, h.d, st.plaster, 0, 0.8 + wall / 2, 0, undefined, 0.02);
    for (const sx of [-1, 1]) g.at(0, 0, 0, sx * Math.PI / 2, () => { g.tri([-d, top, w], [d, top, w], [0, top + rise, w], st.plaster); for (const s of [-1, 0, 1]) beam(s * (d - 0.08), 0.8 + wall / 2, w + 0.03, 0, wall); g.box(h.d + 0.1, 0.22, 0.2, C.timber, 0, top, w + 0.03); g.box(h.d, 0.18, 0.16, C.timber, 0, 0.95, w + 0.03); beam(0, top + rise * 0.45, w + 0.03, 0, rise * 0.9); for (const s of [-1, 1]) { beam(s * d * 0.42, top + rise * 0.26, w + 0.04, s * -0.75, rise * 0.62); beam(s * (d - 0.45), top - 0.5, w + 0.04, s * 0.72, 1.15); } });
    for (const s of [-1, 1]) g.at(0, 0, 0, s > 0 ? 0 : Math.PI, () => { g.box(h.w + 0.1, 0.24, 0.2, C.timber, 0, top - 0.08, d + 0.03); g.box(h.w, 0.18, 0.16, C.timber, 0, 0.95, d + 0.03); for (const x of [-1, -0.2, 1]) beam(x * (w - 0.08), 0.8 + wall / 2, d + 0.03, 0, wall); for (const x of [-1, 1]) beam(x * w * 0.84, top - 0.62, d + 0.04, x * 0.72, 1.15); for (let x = -w + 0.5; x < w; x += 0.9) g.box(0.14, 0.14, 0.5, C.timberDark, x, top - 0.24, d + 0.24); });
    // Door with a step, a lantern and a small canopy; then the windows.
    const dx = -w * 0.62; g.at(dx, 0.62, d + 0.03, 0, () => door(g, 1.15, 2.15, paint, land === 'desert' ? '#d8b88a' : C.stoneLight)); g.box(1.9, 0.26, 0.8, C.stoneLight, dx, 0.42, d + 0.55); g.box(2.2, 0.2, 1.2, C.stone, dx, 0.18, d + 0.75); g.box(0.07, 0.07, 0.4, '#2a2733', dx + 1.1, 2.55, d + 0.25); g.box(0.24, 0.06, 0.24, '#2a2733', dx + 1.1, 2.48, d + 0.42); if (OPEN) l.window(dx + 1.1, 2.3, d + .42); l.box(0.17, 0.26, 0.17, '#ffcf7d', dx + 1.1, 2.3, d + 0.42, undefined, 0);
    const win = (x: number, y: number, z: number, ry: number, box = true) => g.at(x, y, z, ry, () => l.at(x, y, z, ry, () => pane(g, l, r, paint, box && land !== 'snow' && land !== 'desert')));
    win(w * 0.42, 2.45, d + 0.02, 0); win(w * 0.35, 2.45, -d - 0.02, Math.PI); win(-w * 0.55, 2.45, -d - 0.02, Math.PI, false); win(w + 0.02, 2.45, d * 0.45, Math.PI / 2); win(-w - 0.02, 2.45, -d * 0.45, -Math.PI / 2); g.at(w + 0.04, top + rise * 0.42, 0, Math.PI / 2, () => l.at(w + 0.04, top + rise * 0.42, 0, Math.PI / 2, () => { l.cyl(0.26, 0.26, 0.06, 8, C.glow, 0, 0, 0.08, [Math.PI / 2, 0, 0], 0); g.add(new THREE.TorusGeometry(0.31, 0.07, 4, 9), C.timberDark, 0, 0, 0.1); }));
    gable(g, r, w, d, top, rise, thatch ? st.thatch : st.tile, thatch, land === 'snow' ? 0.72 : 0); if (land === 'swamp') for (let k = 0; k < 7; k++) { const t = 0.2 + r() * 0.7, s = r() > 0.4 ? 1 : -1; g.lump(0.3 + r() * 0.3, '#7f9a56', (r() - 0.5) * h.w, top + rise + 0.24 - t * (rise + 0.45), s * t * (d + 0.75), 0.25, 1, 0.45); }
    if (own?.build === 'log') {
      // Round logs with crossed ends.
      for (let y = 1.05, k = 0; y < top - 0.1; y += 0.36, k++) for (const s of [-1, 1]) { g.cyl(0.17, 0.17, h.w + 0.7, 6, k % 2 ? '#9a7450' : '#845f40', 0, y, s * (d - 0.02), [0, 0, Math.PI / 2]); g.cyl(0.17, 0.17, h.d + 0.7, 6, k % 2 ? '#8d6846' : '#7a573b', s * (w - 0.02), y + 0.18, 0, [Math.PI / 2, 0, 0]); }
    } else if (own?.build === 'stone') masonry(g, r, h.w + 0.12, h.d + 0.12, 0.85, top - 0.1, 34);
    else if (own?.build === 'turf') for (let k = 0; k < 26; k++) { const t = 0.08 + r() * 0.85, s = k % 2 ? 1 : -1; g.lump(0.2 + r() * 0.28, land === 'snow' ? '#eef3fa' : ['#7f9a56', '#6d8a4a', '#94a862'][k % 3], (r() - 0.5) * h.w * 1.1, top + rise + 0.3 - t * (rise + 0.45), s * t * (d + 0.75), 0.3, 0, 0.4); if (k % 5 === 0 && land !== 'snow') g.ball(0.09, '#f3ead8', (r() - 0.5) * h.w, top + rise + 0.45 - t * (rise + 0.45), s * t * (d + 0.75)); }
    else if (own?.build === 'turret' && i % 2 === 0) {
      // A round stair at the back corner.
      g.cyl(1.05, 1.15, top + 1.5, 10, st.plaster, -w + 0.1, (top + 1.5) / 2, -d + 0.1); g.cyl(1.22, 1.22, 0.9, 10, C.stoneDark, -w + 0.1, 0.4, -d + 0.1); g.cyl(1.16, 1.16, 0.16, 10, C.timber, -w + 0.1, top, -d + 0.1); for (const a of [2.4, 3.6, 4.6]) l.box(0.26, 0.6, 0.26, C.glow, -w + 0.1 + Math.sin(a) * 0.98, top + 0.85, -d + 0.1 + Math.cos(a) * 0.98, [0, a, 0], 0); spire(g, -w + 0.1, top + 1.5, -d + 0.1, 1.35, 2.3, 10, st.tile[0]); if (land === 'snow') g.cone(0.75, 1.4, 10, '#f4f8fd', -w + 0.1, top + 3.2, -d + 0.1);
    }
    if (style === 1) {
      // Cross braces in the high gables.
      for (const sign of [-1, 1]) for (const k of [-1, 1])
        g.box(0.16, rise * 0.65, 0.16, C.timberDark, sign * (w + 0.05), top + rise * 0.32, k * d * 0.29, [k * 0.66, 0, 0]);
    } else if (style === 3) {
      // A covered porch with two uprights outside the door frame.
      for (const k of [-1, 1]) g.box(0.14, 3.28, 0.14, C.timberDark, dx + k * 0.97, 1.54, d + 1.23);
      g.box(2.35, 0.17, 1.56, land === 'snow' ? '#e5eef7' : st.tile[0], dx, 3.36, d + 0.72, [0.24, 0, 0]);
    }
    // Dormer on tiled roofs.
    if (!thatch) { const y = top + rise * 0.3, z = d * 0.72; g.at(w * 0.05, y, z, 0, () => l.at(w * 0.05, y, z, 0, () => { g.box(1.25, 1.1, 1.3, st.plaster, 0, 0.3, 0); g.tri([-0.62, 0.85, 0.65], [0.62, 0.85, 0.65], [0, 1.5, 0.65], st.plaster); for (const s of [-1, 1]) { g.box(1.05, 0.13, 1.9, st.tile[s > 0 ? 0 : 1], s * 0.4, 1.18, 0, [0, 0, -s * 0.8]); g.box(0.12, 1.05, 0.12, C.timber, s * 0.58, 0.32, 0.64); } if (OPEN) l.window(0, .42, .64); l.box(0.6, 0.65, 0.08, C.glow, 0, 0.42, 0.64, undefined, 0); g.box(0.07, 0.65, 0.12, C.timberDark, 0, 0.42, 0.67); g.box(0.6, 0.07, 0.12, C.timberDark, 0, 0.42, 0.67); for (const q of [0.05, 0.79]) g.box(0.8, 0.1, 0.14, C.timberDark, 0, q, 0.68); })); }
    // Chimney of rough stones.
    const cx = w * 0.6, ch = top + rise + 0.7; g.box(0.85, 3, 0.85, C.stone, cx, ch - 1.1, -d * 0.3); for (let k = 0; k < 14; k++) g.at(cx, 0, -d * 0.3, k * 1.5708, () => g.box(0.42, 0.24, 0.1, r() > 0.5 ? C.stoneLight : C.stoneDark, (r() - 0.5) * 0.36, ch - 1.5 + (k / 14) * 1.7, 0.42)); g.box(1.12, 0.2, 1.12, C.stoneLight, cx, ch + 0.42, -d * 0.3); g.box(1, 0.14, 1, C.stoneDark, cx, ch + 0.24, -d * 0.3); g.cyl(0.2, 0.24, 0.4, 7, '#9a5a44', cx, ch + 0.7, -d * 0.3); if (land === 'snow') g.box(1.16, 0.1, 1.16, '#f4f8fd', cx, ch + 0.56, -d * 0.3);
    // Something by the wall: firewood, a bench or a barrel.
    if (i % 3 === 0) for (let k = 0; k < 12; k++) g.cyl(0.15, 0.15, 0.9, 6, k % 2 ? '#a07a58' : '#8a6448', -w - 0.62, 0.2 + Math.floor(k / 4) * 0.28, d * 0.1 + (k % 4) * 0.31, [0, 0, Math.PI / 2]); else if (i % 3 === 1) { g.box(1.7, 0.1, 0.42, '#8a6550', w * 0.42, 0.62, d + 0.75); for (const s of [-0.65, 0.65]) g.box(0.12, 0.6, 0.36, C.timberDark, w * 0.42 + s, 0.3, d + 0.75); } else { keg(g, w * 0.95, 0, d + 0.7); keg(g, w * 0.95 - 0.8, 0, d + 0.62, 0.8); }
    if (i % 2 && land !== 'snow' && land !== 'desert') g.at(0, 0, 0, Math.PI / 2, () => ivy(g, r, -d * 0.2, 0.5, w, 2.2, 3.2, land === 'autumn' ? '#a0523c' : '#5f7f45'));
    out.chimneys.push(local(h, cx, y0 + ch + 0.9, -d * 0.3));
  }));
  const front = local(h, h.w * 0.15, 0, h.d / 2 + 2.2); out.glows.push({ x: front.x, y: 0, z: front.z, r: 4, color: '#ff9c50', k: 0.42, dusk: true });
}
function mill(out: Built, h: House) {
  const y0 = height(h.x, h.z) - 0.1;
  if (h.mill === 'wind') {
    const sails = new Geo(5); for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); sails.box(0.2, 5.4, 0.16, C.timberDark, s * 2.7, c * 2.7, 0, [0, 0, -a]); for (let j = 0; j < 5; j++) { const d = 1.5 + j * 0.85; sails.box(1.25, 0.8, 0.05, j % 2 ? '#e6dcc6' : '#d8ccb2', s * d + c * 0.68, c * d - s * 0.68, 0, [0, 0, -a]); sails.box(1.35, 0.07, 0.1, C.timber, s * (d + 0.42) + c * 0.68, c * (d + 0.42) - s * 0.68, 0.03, [0, 0, -a]); } } sails.cyl(0.35, 0.35, 0.7, 7, C.timberDark, 0, 0, -0.1, [Math.PI / 2, 0, 0]);
    const m = new THREE.Mesh(sails.build(), solidMat()), p = local(h, 0, y0 + 8.6, h.d / 2 + 0.75); m.castShadow = true; m.userData.wind = true; const hub = new THREE.Group(); hub.position.copy(p); hub.rotation.y = h.rot; hub.add(m); out.group.add(hub); out.wheels.push(m);
  }
  if (h.mill === 'water') {
    const wheel = new Geo(4), R = 2.7;
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; wheel.box(0.95, 0.85, 0.12, C.timber, 0, Math.sin(a) * R, Math.cos(a) * R, [-a, 0, 0]); for (const s of [-1, 1]) { wheel.box(0.14, 0.24, 1.75, C.timberDark, s * 0.45, Math.sin(a) * (R - 0.35), Math.cos(a) * (R - 0.35), [-a + Math.PI / 2, 0, 0]); if (k < 5) wheel.box(0.1, 0.16, R * 1.9, C.timberDark, s * 0.45, 0, 0, [-a, 0, 0]); } }
    wheel.cyl(0.25, 0.25, 2, 6, C.timberDark, 0, 0, 0, [0, 0, Math.PI / 2]);
    const m = new THREE.Mesh(wheel.build(), solidMat()), p = local(h, 0, 0, -h.d / 2 - 1.0); m.castShadow = true;
    const hub = new THREE.Group(); hub.position.set(p.x, y0 + 1.7, p.z); hub.rotation.y = h.rot + Math.PI / 2; hub.add(m); out.group.add(hub); out.wheels.push(m);
  }
}
function local(h: House, x: number, y: number, z: number) { const s = Math.sin(h.rot), k = Math.cos(h.rot); return new THREE.Vector3(h.x + x * k + z * s, y, h.z - x * s + z * k); }

/** Fences, a cart, barrels and a lean-to, mirrored for both sides. */
function props(out: Built, g: Geo, part: number) {
  const s = part ? -1 : 1, turn = part ? Math.PI : 0, put = (x: number, z: number, ry: number, fn: () => void) => g.at(x * s, height(x * s, z * s), z * s, ry + turn, fn);
  const fence = (pts: [number, number][]) => { for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.7)), a = Math.atan2(bx - ax, bz - az); for (let k = 0; k <= n; k++) put(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, a, () => { g.box(0.2, 1.25, 0.2, C.timberDark, 0, 0.55, 0); if (k < n) for (const y of [0.45, 0.88]) g.box(0.1, 0.14, L / n + 0.1, C.timber, 0, y, L / n / 2, [(k % 2 ? 1 : -1) * 0.03, 0, 0]); }); } };
  for (const q of [FIELDS[0], FIELDS[1], FIELDS[4]]) { const e = (u: number, v: number): [number, number] => { const s = Math.sin(q.rot), k = Math.cos(q.rot), a = u * (q.w / 2 + 1.3), b = v * (q.d / 2 + 1.3); return [q.x + a * k + b * s, q.z - a * s + b * k]; }; fence([e(0.3, -1), e(-1, -1), e(-1, 1), e(0.3, 1)]); }
  const barrel = (x: number, z: number) => put(x, z, x, () => keg(g, 0, 0, 0));
  barrel(-34.8, -67.6); barrel(-34, -68.6); barrel(-57.6, -66.8); barrel(24.4, -72); barrel(9.6, -5.6); barrel(-81, -78); barrel(-80.2, -77);
  // Woodshed.
  put(-33.6, -57.2, 1.1, () => { for (const x of [-1.3, 1.3]) for (const z of [-0.9, 0.9]) g.box(0.18, 1.9, 0.18, C.timberDark, x, 0.9, z); for (let i = 0; i < 6; i++) g.box(0.58, 0.14, 2.6, C.timber, -1.5 + i * 0.6, 2.05 - i * 0.05, 0, [0, 0, -0.08], 0.12); for (let i = 0; i < 7; i++) g.cyl(0.2, 0.2, 1.5, 6, i % 2 ? '#a07a58' : C.timber, -0.9 + (i % 4) * 0.45, 0.25 + Math.floor(i / 4) * 0.36, 0, [Math.PI / 2, 0, 0]); });
  const cart = (cx: number, cz: number, a: number, sack: string) => put(cx, cz, a, () => { g.box(1.8, 0.14, 3, C.timber, 0, 0.95, 0); for (const x of [-0.9, 0.9]) { g.box(0.12, 0.6, 3, C.timber, x, 1.3, 0); for (const z of [-0.85, 0.85]) { g.cyl(0.62, 0.62, 0.14, 10, C.timberDark, x * 1.2, 0.6, z, [0, 0, Math.PI / 2]); g.cyl(0.42, 0.42, 0.16, 10, C.timber, x * 1.2, 0.6, z, [0, 0, Math.PI / 2]); } g.box(0.12, 0.12, 2.2, C.timberDark, x * 0.55, 0.85, 2.4, [0.12, 0, 0]); } g.box(1.8, 0.6, 0.12, C.timber, 0, 1.3, -1.45); for (const [x, y, z] of [[-0.4, 1.35, -0.8], [0.4, 1.4, -0.6], [-0.3, 1.38, 0.2], [0.42, 1.36, 0.4], [0, 1.85, -0.3]]) g.lump(0.46, sack, x, y, z, 0.1, 1, 0.75); });
  cart(-107.6, -42.6, 0.3, '#d9b45c'); cart(16.2, -60, 1.1, '#e0b13e');
  // Haystacks beside the field.
  for (const [hx, hz, k] of [[-131, -20, 1], [-128.2, -18.6, 0.8], [-115, -20.5, 0.9], [-9.4, -62, 0.8]]) put(hx, hz, hx, () => { g.cyl(1.0 * k, 1.35 * k, 1.5 * k, 9, '#d9b45c', 0, 0.7 * k, 0); g.cone(1.15 * k, 1.1 * k, 9, '#e6c878', 0, 1.95 * k, 0); });
  // The village well.
  put(-38.6, -58.6, 0.4, () => {
    const q = rng(3); g.cyl(1.05, 1.22, 1.5, 12, C.stoneDark, 0, 0.25, 0); for (let y = 0; y < 3; y++) for (let i = 0; i < 11; i++) g.at(0, 0, 0, (i + (y % 2) / 2) * 0.5712, () => g.box(0.62, 0.36, 0.24, [C.stone, C.stoneLight, '#8b8e9b'][Math.floor(q() * 3)], 0, 0.2 + y * 0.35, 1.14, undefined, 0.09)); for (let i = 0; i < 12; i++) g.at(0, 0, 0, i * 0.5236, () => g.box(0.64, 0.18, 0.5, C.stoneLight, 0, 1.12, 1.08, undefined, 0.07)); g.cyl(0.88, 0.88, 0.04, 12, '#27415c', 0, 1.05, 0);
    for (const x of [-1.1, 1.1]) { g.box(0.18, 2.3, 0.18, C.timberDark, x, 2.2, 0); g.box(0.12, 0.8, 0.12, C.timber, x * 0.78, 3, 0, [0, 0, x * 0.7]); } g.cyl(0.13, 0.13, 2.4, 7, C.timber, 0, 2.5, 0, [0, 0, Math.PI / 2]); g.box(0.06, 0.5, 0.06, '#3f4250', 1.35, 2.36, 0); g.cyl(0.16, 0.16, 0.5, 7, '#c0a67c', 0, 2.5, 0, [0, 0, Math.PI / 2]); g.box(0.04, 0.9, 0.04, '#c0a67c', 0.1, 2.05, 0.12); g.cyl(0.24, 0.18, 0.34, 8, '#8a6448', 0.1, 1.5, 0.12); gable(g, q, 1.05, 0.25, 3.25, 0.62, STYLE.meadow.tile, false);
  });
  // Standing stones.
  const u = RUINS[part]; for (let i = 0; i < 8; i++) { const a = ((i + 0.22) / 8) * Math.PI * 2, x = u.x + Math.cos(a) * 6, z = u.z + Math.sin(a) * 6, tall = [3.6, 2.2, 4, 3.2, 1.3, 3.8, 2.8, 4.2][i]; g.at(x, height(x, z) - 0.2, z, -a, () => { g.box(1, tall, 1.6, i % 2 ? C.stoneLight : C.stone, 0, tall / 2, 0, [0, 0, (i % 3 - 1) * 0.07], 0.08); if (i === 2 || i === 7) g.box(1.1, 0.6, 5.2, C.stoneLight, 0, tall + 0.2, 1.6, [0.05, 0, 0], 0.08); }); }
  g.lump(1.1, C.stoneLight, u.x, height(u.x, u.z) + 0.35, u.z, 0.12, 1, 0.6);
}
/** Pennants around the safe green. */
function pennants(g: Geo, part: number) {
  const h = HOMES[part]; for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + 0.3, x = h.x + Math.cos(a) * HOME_R, z = h.z + Math.sin(a) * HOME_R; g.at(x, height(x, z), z, 0.3, () => { g.cyl(0.07, 0.09, 2.5, 5, C.timberDark, 0, 1.2, 0); g.ball(0.13, C.gold, 0, 2.5, 0); g.tri([0.05, 2.35, 0], [0.05, 1.65, 0], [1.05, 2, 0], ROOF[part]); g.tri([0.05, 1.65, 0], [0.05, 2.35, 0], [1.05, 2, 0], ROOF[part]); }); }
}

/** Low wall, gate arches and bunting: one village, one whole. Cloth wears the colour of the owner. */
export function buildVillages(): { group: THREE.Group; cloth: THREE.MeshLambertMaterial[] } {
  const group = new THREE.Group(), cloth: THREE.MeshLambertMaterial[] = [];
  HAMLETS.forEach((h, k) => {
    const g = new Geo(70 + k), c = new Geo(1), r = rng(12 + k), R = VILLAGE_R[k], W = '#ffffff', land = biomeAt(h), st = STYLE[land];
    const both = (a: number[], b: number[], d: number[], f = 1) => { c.tri(a, b, d, W, f); c.tri(a, d, b, W, f * 0.92); };
    const n = Math.round((R * 6.283) / 1.5);
    if (!OPEN && k !== ISLE) for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, x = h.x + Math.cos(a) * R, z = h.z + Math.sin(a) * R; if (GATES.some((q) => Math.hypot(q.x - x, q.z - z) < 3.3)) continue;
      g.at(x, height(x, z), z, Math.PI / 2 - a, () => { g.box(1.62, 1.1, 0.62, C.stoneDark, 0, 0.42, 0); for (const f of [-1, 1]) for (let y = 0; y < 3; y++) for (let u = 0; u < 2; u++) g.box(0.68 + r() * 0.12, 0.3, 0.16, [C.stone, '#8b8e9b', C.stoneLight][Math.floor(r() * 3)], -0.4 + u * 0.8 + (y % 2 ? 0.12 : -0.1), 0.12 + y * 0.34, f * 0.32, [0, 0, (r() - 0.5) * 0.08], 0.09); g.box(0.84, 0.2, 0.92, C.stoneLight, -0.4, 1.06, 0, [0, 0, (r() - 0.5) * 0.1], 0.1); g.box(0.8, 0.22, 0.88, '#93959f', 0.42, 1.05, 0, [0, 0, (r() - 0.5) * 0.1], 0.1); if (land !== 'snow' && land !== 'desert' && r() > 0.8) g.lump(0.26, '#6f8f52', (r() - 0.5), 1.14, 0.1, 0.25, 1, 0.4); if (land === 'snow') g.box(1.64, 0.14, 0.84, '#f2f6fb', 0, 1.2, 0, [0, 0, (r() - 0.5) * 0.04]); if (i % 4 === 0) { g.box(0.16, 2.6, 0.16, C.timberDark, 0, 2.1, 0); g.ball(0.17, C.gold, 0, 3.5, 0); c.at(x, height(x, z), z, Math.PI / 2 - a, () => both([0.08, 3.3, 0], [0.08, 2.4, 0], [1.25, 2.85, 0])); } });
    }
    if (k !== ISLE) for (const q of GATES.filter((v) => v.hamlet === k)) g.at(q.x, height(q.x, q.z), q.z, q.rot, () => c.at(q.x, height(q.x, q.z), q.z, q.rot, () => {
      for (const s of [-1, 1]) { g.box(1.05, 1.5, 1.05, C.stoneDark, s * 3.1, 0.6, 0); for (let y = 0; y < 3; y++) for (let k = 0; k < 4; k++) g.at(s * 3.1, 0, 0, k * 1.5708, () => g.box(y % 2 ? 0.86 : 0.98, 0.42, 0.18, [C.stone, C.stoneLight, '#8b8e9b'][(y + k) % 3], (y % 2 ? 0.1 : -0.1), 0.22 + y * 0.46, 0.54, undefined, 0.09)); g.box(1.4, 0.18, 1.4, C.stoneLight, s * 3.1, 1.44, 0); g.box(0.42, 4.2, 0.42, C.timber, s * 3.1, 3.4, 0); g.cyl(0.34, 0.34, 0.12, 6, '#3f4250', s * 3.1, 1.9, 0); g.box(0.24, 1.7, 0.24, C.timberDark, s * 2.5, 4.5, 0, [0, 0, s * 0.75]); }
      g.box(7.3, 0.36, 0.44, C.timber, 0, 5.3, 0); for (const x of [-3.1, 0, 3.1]) g.box(0.2, 0.2, 1.5, C.timberDark, x, 5.52, 0); gable(g, r, 3.35, 0.12, 5.75, 0.55, st.tile, false, land === 'snow' ? 0.8 : 0); g.add(new THREE.CylinderGeometry(0.62, 0.62, 0.12, 8).rotateX(Math.PI / 2), C.timberDark, 0, 5.1, 0); for (const f of [-1, 1]) g.box(0.46, 0.46, 0.06, C.gold, 0, 5.1, f * 0.08, [0, 0, 0.785]);
      for (const s of [-1, 1]) for (const f of [0.32, -0.32]) { const x = s * 1.7; both([x - 0.75, 5.1, f], [x - 0.75, 3.5, f], [x + 0.75, 5.1, f]); both([x + 0.75, 5.1, f], [x - 0.75, 3.5, f], [x + 0.75, 3.5, f], 0.96); both([x - 0.75, 3.5, f], [x, 2.9, f], [x + 0.75, 3.5, f], 0.94); }
    }));
    // Strings of pennants from the flagpole to short posts around the square.
    const y0 = height(h.x, h.z); for (let i = 0; i < 4 + k % 4; i++) {
      const a = (i / (4 + k % 4)) * Math.PI * 2 + 0.52 + k * 0.27, x = h.x + Math.cos(a) * 8.4, z = h.z + Math.sin(a) * 8.4; if ((OPEN && villagePlots(k).some(p=>dist(p,{x,z})<3.65)) || bank({ x, z }) < 1.5 || HOUSES.some((house) => dist(house, { x, z }) < 5.3) || GATES.some((q) => q.hamlet === k && Math.abs(Math.atan2(Math.sin(a - Math.atan2(q.z - h.z, q.x - h.x)), Math.cos(a - Math.atan2(q.z - h.z, q.x - h.x)))) < 0.32)) continue; const y1 = height(x, z);
      g.at(x, y1, z, 0, () => { g.box(0.2, 3.9, 0.2, C.timberDark, 0, 1.9, 0); g.ball(0.18, C.gold, 0, 3.95, 0); });
      const m = 9, at = (t: number) => [h.x + (x - h.x) * t, y0 + 5.6 + (y1 + 3.7 - y0 - 5.6) * t - Math.sin(t * Math.PI) * 0.9, h.z + (z - h.z) * t];
      for (let j = 0; j < m; j++) { const p = at((j + 0.1) / m), q = at((j + 0.72) / m), o = at((j + 0.41) / m); both(p, [o[0], o[1] - 0.62, o[2]], q, j % 2 ? 0.8 : 1.05); }
    }
    const wall = new THREE.Mesh(g.ground(0.66, 1.6).build(), solidMat()); wall.castShadow = wall.receiveShadow = true;
    const mat = duskify(new THREE.MeshLambertMaterial({ vertexColors: true, color: '#e6dcc8', side: THREE.DoubleSide })); cloth.push(mat); const m = new THREE.Mesh(c.build(), mat); m.castShadow = true; group.add(wall, m);
  });
  return { group, cloth };
}

export function buildBuildings(): Built {
  const out: Built = { group: new THREE.Group(), flames: [], chimneys: [], glows: [], wheels: [], banners: [], lampHeads: [], torches: new Set(), fires: [] };
  CASTLES.forEach((_, i) => castle(out, i));
  // Houses of the realm can fall one by one, so `Stands` keeps each as a model of its own.
  const parts = CASTLES.length; if (!OPEN) for (let part = 0; part < parts; part++) {
    const g = new Geo(40 + part), l = new Geo(2);
    HOUSES.slice(Math.floor((part * HOUSES.length) / parts), Math.floor(((part + 1) * HOUSES.length) / parts)).forEach((h, i) => house(out, g, l, h, i));
    if (parts === 2) props(out, g, part); pennants(g, part);
    const m = new THREE.Mesh(g.ground(0.62, 2.6).build(), solidMat()); m.castShadow = m.receiveShadow = true; out.group.add(m, lights(l));
  }
  // Lamps: post and lantern. Heads are separate so that they can go out.
  const post = new Geo(6);
  LAMPS.forEach((p, i) => {
    if (HAMLETS.some((h) => dist(h, p) < 11)) return;
    const y = height(p.x, p.z);
    post.at(p.x, y, p.z, i * 1.3, () => { post.box(0.24, 3.5, 0.24, C.timberDark, 0, 1.75, 0); post.box(1.2, 0.18, 0.18, C.timberDark, 0.45, 3.35, 0); post.box(0.7, 0.14, 0.14, C.timberDark, 0.3, 2.95, 0, [0, 0, 0.8]); post.box(0.62, 0.12, 0.62, '#2a2733', 0.95, 3.05, 0); post.box(0.5, 0.1, 0.5, '#2a2733', 0.95, 2.35, 0); });
    const h = new THREE.Mesh(new Geo(i).box(0.42, 0.6, 0.42, '#ffcf7d', 0, 0, 0, undefined, 0).build(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }));
    h.position.set(p.x + Math.cos(i * 1.3) * 0.95, y + 2.7, p.z - Math.sin(i * 1.3) * 0.95); out.group.add(h); out.lampHeads.push(h);
    out.glows.push({ x: h.position.x, y: 0, z: h.position.z, r: 4.2, color: '#ffae58', k: 0.6, lamp: out.lampHeads.length - 1, dusk: true });
  });
  const pm = new THREE.Mesh(post.build(), solidMat()); pm.castShadow = true; out.group.add(pm);
  return out;
}

/** A ring of stones, burning logs and three trunks to sit on. */
export function campfire(out: Built, p: { x: number; z: number }) {
  const g = new Geo(58), y = height(p.x, p.z); g.at(p.x, y, p.z, 0, () => { for (let k = 0; k < 9; k++) g.lump(0.3, k % 2 ? C.stone : C.stoneLight, Math.cos(k * 0.698) * 1.05, 0.12, Math.sin(k * 0.698) * 1.05, 0.2, 1, 0.75); g.cyl(0.95, 0.95, 0.06, 10, '#2f2724', 0, 0.05, 0); for (let k = 0; k < 5; k++) g.at(0, 0.3, 0, k * 1.257, () => g.cyl(0.13, 0.13, 1.5, 6, '#5f4433', 0, 0.1, 0.25, [Math.PI / 2 - 0.5, 0, 0])); for (const a of [0.5, 2.6, 4.4]) g.at(Math.cos(a) * 2.6, 0.26, Math.sin(a) * 2.6, -a, () => g.cyl(0.26, 0.26, 1.7, 7, '#7a553c', 0, 0, 0, [Math.PI / 2, 0, 0])); });
  const m = new THREE.Mesh(g.build(), solidMat()); m.castShadow = m.receiveShadow = true; out.fires.push({ x: p.x, z: p.z }); out.flames.push(new THREE.Vector3(p.x, y + 0.35, p.z)); out.glows.push({ x: p.x, y: 0, z: p.z, r: 5.5, color: '#ff9a4a', k: 0.6, fire: true }); return m;
}
