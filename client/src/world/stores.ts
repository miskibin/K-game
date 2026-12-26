import * as THREE from 'three';
import { GRANARIES } from '../../../shared/map.ts';
import type { Goods, Side, Stock } from '../../../shared/types.ts';
import { C, Geo, WORN, rng, solidMat } from './geo.ts';
import { cloth, gable, masonry } from './parts.ts';
import { height } from './terrain.ts';

/* The store of a stronghold: a granary for grain, flour and bread, and next to it a storehouse for timber and stone. */

const FLOOR = 1.02, FRONT = 1.5, LEAF = 1.92, AT = { barn: -4.75, shed: 4.75 };
/** A yellow sheaf, tied in the middle: the sign of the granary. */
const sheaf = (g: Geo, x: number, y: number, z: number, k = 1) => { for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.13; g.box(0.07 * k, 1.05 * k, 0.07 * k, i % 2 ? '#e2b954' : '#f0cf72', x + a * 0.9 * k, y, z, [0, 0, -a * 1.5]); g.box(0.13 * k, 0.3 * k, 0.1 * k, '#f6dc8a', x + a * 1.75 * k, y + 0.6 * k, z, [0, 0, -a * 1.5]); } g.box(0.42 * k, 0.15 * k, 0.16 * k, '#a8452f', x, y - 0.06 * k, z); };
const base = (g: Geo, r: () => number, w: number) => {
  g.box(w * 2, 0.95, 6.9, C.stoneDark, 0, 0.42, -0.1); masonry(g, r, w * 2 + 0.05, 6.95, 0.1, 0.86, 18); for (let i = 0; i < 8; i++) g.box((w * 2) / 8 - 0.03, 0.1, 6.9, i % 2 ? '#9a7450' : '#87643f', -w + ((i + 0.5) * w) / 4, 0.97, -0.1);
  for (let i = 0; i < 3; i++) g.box(2.3, 0.3, 0.42, i % 2 ? C.stoneLight : C.stone, 0, 0.72 - i * 0.3, 3.5 + i * 0.36);
};
/** Walls with a wide opening in front, so that one can look inside. */
const walls = (g: Geo, w: number, top: number, wall: string, post: string) => {
  const h = top - FLOOR, y = FLOOR + h / 2; g.box(w * 2, h, 0.2, wall, 0, y, -3.1); for (const k of [-1, 1]) g.box(0.2, h, FRONT + 3.1, wall, k * w, y, (FRONT - 3.1) / 2); g.box(w * 2 - 0.3, h - 0.1, 0.06, '#3a2a24', 0, y, -1.3);
  for (const k of [-1, 1]) { g.box(w - LEAF, h, 0.2, wall, k * (w + LEAF) / 2, y, FRONT); for (const x of [w, LEAF + 0.1]) g.box(0.24, h, 0.28, post, k * x, y, FRONT); for (const z of [-3.1, -0.8]) g.box(0.28, h, 0.24, post, k * w, y, z); for (const o of [-1, 1]) g.box(0.12, 2.9, 0.14, post, k * (w + 0.06), y, -0.8 + o * 1.12, [o * 0.62, 0, 0]); }
  g.box(w * 2 + 0.2, 0.34, 0.34, post, 0, top - 0.1, FRONT + 0.02);
};
export function barnGeo(side: Side) {
  const g = new Geo(53), r = rng(16), s = WORN[side], w = 2.75, top = 4.5; base(g, r, w + 0.2); walls(g, w, top, '#eadbb8', C.timber);
  g.at(0, 0, -0.8, 0, () => { for (const k of [-1, 1]) g.at(0, 0, 0, (k * Math.PI) / 2, () => { g.tri([-2.3, top, w], [2.3, top, w], [0, top + 2.6, w], '#eadbb8'); g.box(0.2, 2.4, 0.14, C.timber, 0, top + 1.1, w + 0.05); g.box(2.4, 0.18, 0.14, C.timber, 0, top + 1.1, w + 0.05); }); gable(g, r, w, 2.3, top, 2.6, ['#d9b866', '#cda957', '#e3c678'], true); });
  // A dormer with a hatch and a sheaf above the door.
  g.at(0, top + 0.95, 1.05, 0, () => { g.box(1.5, 1.5, 1.4, '#eadbb8', 0, 0, -0.3); g.box(1.14, 1.05, 0.08, '#6a4a36', 0, -0.06, 0.42); g.at(0, 0, 0, Math.PI / 2, () => gable(g, r, 0.6, 0.62, 0.72, 0.62, ['#d9b866', '#cda957'], true)); sheaf(g, 0, -0.05, 0.56, 0.95); });
  for (const k of [-1, 1]) g.at(k * (w - 0.42), 3.5, FRONT + 0.16, 0, () => cloth(g, s, 0.6, 1.5)); return g.ground(0.66, 2.4);
}
export function shedGeo(side: Side) {
  const g = new Geo(54), r = rng(17), s = WORN[side], w = 3.05, top = 5.95; base(g, r, w + 0.2); walls(g, w, top, '#8a6446', C.timberDark);
  for (const k of [-1, 1]) g.at(0, 0, 0, (k * Math.PI) / 2, () => { for (let i = 0; i < 7; i++) g.box(0.6, top - FLOOR, 0.08, i % 2 ? '#94704f' : '#7e5b40', (i - 3) * 0.64 + k * 0.8, FLOOR + (top - FLOOR) / 2, w + 0.1, undefined, 0.08); });
  g.at(0, 0, -0.8, 0, () => { for (const k of [-1, 1]) g.at(0, 0, 0, (k * Math.PI) / 2, () => g.tri([-2.3, top, w], [2.3, top, w], [0, top + 1.8, w], '#7e5b40')); gable(g, r, w, 2.3, top, 1.8, ['#667086', '#5b6478', '#707a90'], false); });
  // A timber loft over the loading doors keeps the delivery lane clear.
  g.box(2 * w + 0.24, 0.3, 0.34, C.timberDark, 0, 3.86, FRONT + 0.04);
  g.box(2 * w, top - 4, 0.2, '#996e48', 0, (top + 4) / 2, FRONT);
  for (const k of [-1, 1]) {
    g.box(0.25, 0.28, 4.9, C.timberDark, k * w, 3.86, -0.8);
    g.box(0.23, 4.65, 0.18, C.timberDark, k * w, 2.42, -3.08);
    g.box(0.18, 2.25, 0.22, C.timberDark, k * 1.9, 4.91, FRONT + 0.16, [0, 0, k * 0.76]);
    g.box(0.8, 1.4, 0.16, '#553c30', k * 0.42, 4.82, FRONT + 0.19);
    for (const y of [4.35, 5.25]) g.box(0.78, 0.12, 0.1, '#b58654', k * 0.42, y, FRONT + 0.31);
  }
  // A crane over the door with a block of stone, and a log with its rings for a sign.
  g.box(0.24, 0.24, 2.6, C.timber, 0, top + 1.55, 1.5); g.box(0.2, 1.5, 0.2, C.timberDark, 0, top + 0.9, 1.1, [0.7, 0, 0]); g.box(0.05, 1, 0.05, '#d8c49a', 0, top + 0.95, 2.6); g.box(0.62, 0.5, 0.56, '#b9bcc8', 0, top + 0.25, 2.6, [0, 0.4, 0]);
  for (const k of [-1, 1]) g.at(k * (w - 0.42), 2.95, FRONT + 0.16, 0, () => cloth(g, s, 0.6, 1.4)); g.cyl(0.42, 0.42, 0.3, 11, '#7a553c', -1.35, top + 0.55, 1.95, [Math.PI / 2, 0, 0]); g.cyl(0.35, 0.35, 0.32, 11, '#e0bd8c', -1.35, top + 0.55, 1.97, [Math.PI / 2, 0, 0]); g.cyl(0.16, 0.16, 0.34, 9, '#c2966a', -1.35, top + 0.55, 1.98, [Math.PI / 2, 0, 0]); return g.ground(0.66, 2.4);
}
/** The alley between the two houses: barrels and an empty crate, and room for a cat. */
const nookGeo = () => { const g = new Geo(55), barrel = (x: number, z: number, h = 1) => { g.loft([[x, 0, z, 0.36], [x, 0.5 * h, z, 0.45], [x, h, z, 0.36]], 10, '#94704f'); for (const y of [0.2, 0.78]) g.cyl(0.42, 0.42, 0.07, 10, '#4a4d5a', x, y * h, z); g.cyl(0.33, 0.33, 0.04, 10, '#6d4f38', x, h, z); }; barrel(-0.75, -1.7); barrel(0.2, -1.95, 1.1); g.box(0.95, 0.6, 0.8, '#b98f5c', 0.85, 0.32, -0.9, [0, 0.3, 0]); g.box(0.75, 0.5, 0.62, '#a87c4a', 0.85, 0.42, -0.9, [0, 0.3, 0]); return g; };
/** One leaf of a door, hinged at x = 0. */
const leafGeo = (barn: boolean, high: number) => { const g = new Geo(barn ? 63 : 64), a = barn ? ['#a8553c', '#97492f'] : ['#7a5a42', '#6b4d38']; for (let i = 0; i < 4; i++) g.box(LEAF / 4 - 0.03, high, 0.12, a[i % 2], (i + 0.5) * (LEAF / 4), high / 2, 0, undefined, 0.07); for (const y of [0.3, high - 0.3]) g.box(LEAF, 0.18, 0.18, barn ? '#f0e2c4' : '#4a4d5a', LEAF / 2, y, 0); g.box(0.16, high * 1.02, 0.17, barn ? '#f0e2c4' : '#4a4d5a', LEAF / 2, high / 2, 0, [0, 0, -0.55]); return g; };

const oreHeap = (g: Geo, step: () => void) => { const x = AT.shed + 0.15; let n = 0; for (const [dx, y, z, r] of [[0, 0, 2.3, 0.3], [0.5, 0, 2.35, 0.27], [0.24, 0, 2.75, 0.28], [-0.2, 0, 2.85, 0.24], [0.62, 0, 2.85, 0.25], [0.22, 0.36, 2.5, 0.28], [0.5, 0.32, 2.65, 0.22]]) { g.lump(r, ['#a4553a', '#8a4632', '#b8694a', '#6f6a78'][n % 4], x + dx, FLOOR + r * 0.7 + y, z, 0.2, 1, 0.85); g.box(0.14, 0.07, 0.08, '#e3e6f0', x + dx, FLOOR + r * 1.4 + y, z + 0.08, [0.4, n, 0.3]); n++; step(); } };
/** Swords lean on a rail along the wall of the shed, and spears stand between them. */
const armsHeap = (g: Geo, step: () => void) => { const x = AT.shed + 1.6; for (let i = 0; i < 6; i++) { const z = 3.25 - i * 0.24, dx = i * 0.17; if (i === 0) { g.box(1.3, 0.09, 0.09, '#7a5a42', x, FLOOR + 0.95, 3.0); for (const k of [-0.58, 0.58]) g.box(0.09, 1, 0.09, '#6b4d38', x + k, FLOOR + 0.5, 3.0); } const a = x - 0.45 + dx; if (i % 3 === 2) { g.cyl(0.035, 0.035, 2, 6, '#8a6343', a, FLOOR + 1, 3.1, [-0.1, 0, 0]); g.loft([[a, FLOOR + 1.95, 3.0, 0.04], [a, FLOOR + 2.1, 2.99, 0.1, 0.04], [a, FLOOR + 2.45, 2.96, 0.01]], 6, '#c9cfdd'); } else { g.box(0.12, 1, 0.04, '#c9cfdd', a, FLOOR + 0.55, 3.12, [-0.08, 0, 0]); g.box(0.36, 0.08, 0.1, '#d2a03c', a, FLOOR + 1.08, 3.08); g.cyl(0.04, 0.04, 0.26, 6, '#5b3d2f', a, FLOOR + 1.25, 3.07); g.ball(0.07, '#d2a03c', a, FLOOR + 1.41, 3.06, 1); } void z; step(); } };
/** The goods, piece by piece: first what lies inside, then what no longer fits and waits outside. */
const HEAPS: Record<Exclude<Goods,import('../../../shared/types.ts').Equipment|'apples'|'hops'|'ale'|'gold'>, { full: number; make: (g: Geo, step: () => void) => void }> = {
  food: { full: 300, make: (g, step) => { const x = AT.barn - 1.15; for (const [dx, y, z, r] of [[0, 0, 0.9, 0.62], [-0.5, 0, 0.3, 0.7], [0.45, 0, 0.35, 0.72], [-0.1, 0.3, 0.2, 0.86], [-0.3, 0.5, -0.4, 1], [0.25, 0.75, -0.2, 0.95]]) { g.lump(r, ['#e6bd58', '#f0cb6c', '#dcb04c'][Math.floor(r * 10) % 3], x + dx, FLOOR + 0.12 + y, z, 0.1, 1, 0.72); step(); } for (const [dx, z] of [[-0.75, 2.2], [0.1, 2.5], [-0.35, 3]]) { sheaf(g, x + dx, FLOOR + 0.62, z, 1.05); step(); } } },
  flour: { full: 90, make: (g, step) => { const sack = (x: number, y: number, z: number, a: number) => { g.at(x, y, z, a, () => { g.loft([[0, 0, 0, 0.3], [0, 0.3, 0, 0.37], [0, 0.62, 0, 0.25], [0, 0.74, 0, 0.13], [0, 0.86, 0, 0.2]], 8, '#f6f1e6'); g.cyl(0.16, 0.16, 0.08, 7, '#a0713f', 0, 0.72, 0); }); step(); }, x = AT.barn + 0.28; sack(x, FLOOR, 1, 0); sack(x + 0.1, FLOOR, 0.3, 1); sack(x - 0.02, FLOOR, -0.4, 2); sack(x + 0.02, FLOOR + 0.7, 0.05, 0.5); sack(x + 0.1, FLOOR, 2.2, 1.4); sack(x - 0.35, FLOOR, 2.75, 0.3); } },
  bread: { full: 160, make: (g, step) => { const x = AT.barn + 1.45, crate = (z: number, y: number) => { g.box(1.12, 0.1, 0.72, '#b98f5c', x, y, z); for (const k of [-1, 1]) { g.box(1.12, 0.26, 0.07, '#a87c4a', x, y + 0.14, z + k * 0.35); g.box(0.07, 0.26, 0.72, '#a87c4a', x + k * 0.55, y + 0.14, z); } }, loaf = (dx: number, y: number, z: number, k: number) => g.lump(0.21, ['#d0893c', '#c47a30', '#e0a255'][k % 3], x + dx, y, z, 0.06, 1, 0.75); let k = 0; for (const [z, y] of [[0.95, 0.05], [0.1, 0.05], [0.15, 0.55], [0.95, 0.55], [2.35, 0.05], [2.4, 0.5]]) { crate(z, FLOOR + y); for (let i = 0; i < 6; i++) loaf((i % 3 - 1) * 0.35, FLOOR + y + 0.24, z + (i < 3 ? -0.15 : 0.16), k++); step(); } } },
  wood: { full: 360, make: (g, step) => { const x = AT.shed - 1.1, log = (dx: number, y: number, z: number, n: number) => { const c = n % 3 ? '#8a6343' : '#7a553c'; g.cyl(0.24, 0.24, 2.7, 8, c, x + dx, FLOOR + y, z, [Math.PI / 2, 0, 0]); g.cyl(0.19, 0.19, 0.04, 8, '#e0bd8c', x + dx, FLOOR + y, z + 1.36, [Math.PI / 2, 0, 0]); g.cyl(0.09, 0.09, 0.05, 7, '#c2966a', x + dx, FLOOR + y, z + 1.37, [Math.PI / 2, 0, 0]); }; let n = 0; for (let y = 0; y < 4; y++) for (let i = 0; i < 4 - (y % 2); i++) { log((i - 1.5 + (y % 2) * 0.5) * 0.5, 0.26 + y * 0.43, 0.1, n++); step(); } for (let i = 0; i < 4; i++) { g.box(1.9, 0.11, 0.36, i % 2 ? '#d2a878' : '#c2966a', x, FLOOR + 0.08 + Math.floor(i / 2) * 0.12, 2.3 + (i % 2) * 0.42); step(); } } },
  stone: { full: 180, make: (g, step) => { const x = AT.shed + 1.15, tone = ['#a8abb8', '#bcbec9', '#9195a4', '#b1b4c0']; let n = 0; for (const [y, z0, cols] of [[0, 1, 3], [0, 0.35, 3], [0, -0.3, 3], [1, 0.75, 2], [1, 0.1, 2], [2, 0.4, 1], [0, 2.35, 2]] as const) for (let i = 0; i < cols; i++) { g.box(0.6, 0.48, 0.56, tone[n % 4], x + (i - (cols - 1) / 2) * 0.64, FLOOR + 0.26 + y * 0.5, z0, [0, ((n * 7) % 5 - 2) * 0.03, 0], 0.07); n++; step(); } } },
  iron: { full: 60, make: oreHeap }, arms: { full: 40, make: armsHeap },
};

interface Heap { m: THREE.Mesh; marks: number[]; full: number; shown: number; want: number; t: number }
/** Only the own store shows what is in it. Everybody else keeps the doors shut, because stocks are a secret. */
export class Stores {
  readonly group = new THREE.Group(); private doors: { side: number; barn: boolean; o: THREE.Object3D; k: number; a: number; want: number }[] = []; private heaps = new Map<Goods, Heap>(); private at: THREE.Group[] = []; private own = -1;
  constructor() {
    const mat = solidMat(), put = (g: Geo, x: number, to: THREE.Object3D) => { const m = new THREE.Mesh(g.build(), mat); m.castShadow = m.receiveShadow = true; m.position.x = x; to.add(m); return m; };
    GRANARIES.forEach((p, i) => {
      const o = new THREE.Group(); o.position.set(p.x, height(p.x, p.z), p.z); this.group.add(o); this.at.push(o); put(barnGeo(i as Side), AT.barn, o); put(shedGeo(i as Side), AT.shed, o); put(nookGeo(), 0, o);
      for (const barn of [true, false]) for (const k of [-1, 1]) { const m = put(leafGeo(barn, barn ? 3.1 : 2.55), 0, o); m.position.set((barn ? AT.barn : AT.shed) + k * LEAF, FLOOR, FRONT + 0.2); m.scale.x = 1; this.doors.push({ side: i, barn, o: m, k, a: 0, want: 0 }); }
    });
    for (const k of Object.keys(HEAPS) as (keyof typeof HEAPS)[]) { const g = new Geo(70), marks: number[] = [0]; HEAPS[k].make(g, () => marks.push(g.pos.length / 3)); const m = put(g, 0, this.group); m.visible = false; m.geometry.setDrawRange(0, 0); this.heaps.set(k, { m, marks, full: HEAPS[k].full, shown: 0, want: 0, t: 0 }); }
    this.reset();
  }
  reset() { this.own = -1; for (const d of this.doors) { d.want = d.a = 0; } for (const h of this.heaps.values()) { h.want = h.shown = 0; h.m.visible = false; } this.turn(); }
  /** What the owner has right now. */
  set(side: Side, s: Stock) {
    if (this.own !== side) { this.own = side; for (const h of this.heaps.values()) this.at[side]?.add(h.m); }
    for (const [k, h] of this.heaps) { const n = s[k] ?? 0, all = h.marks.length - 1; h.want = n < 1 ? 0 : Math.max(1, Math.min(all, Math.round(all * Math.sqrt(n / h.full)))); }
    const barn = !!(s.food || s.flour || s.bread), shed = !!(s.wood || s.stone || s.iron || s.arms); for (const d of this.doors) d.want = d.side === side && (d.barn ? barn : shed) ? 1 : 0;
  }
  /** Somebody knocks: the doors of one half swing. Tells which half it was. */
  knock(side: Side, barn: boolean) { for (const d of this.doors) if (d.side === side && d.barn === barn) d.a = d.want ? 0.35 : 0.22; this.turn(); }
  private turn() { for (const d of this.doors) d.o.rotation.y = d.k < 0 ? -d.a * 2.2 : Math.PI + d.a * 2.2; }
  update(dt: number) {
    let moved = false; for (const d of this.doors) if (Math.abs(d.want - d.a) > 0.002) { d.a += (d.want - d.a) * Math.min(1, dt * 2.4); moved = true; } if (moved) this.turn();
    // Pieces come and go one after another.
    for (const h of this.heaps.values()) { if (h.shown === h.want || (h.t -= dt) > 0) continue; h.t = 0.09; h.shown += Math.sign(h.want - h.shown); h.m.visible = h.shown > 0; h.m.geometry.setDrawRange(0, h.marks[h.shown]); }
  }
}
