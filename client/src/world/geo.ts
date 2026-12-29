import { VILLAGE_COLOUR } from './colour.ts';
import { fireBatch } from './fire.ts';
import { strata, STRATA_GLSL } from './strata.ts';
import { landscape } from './turf.ts';
import * as THREE from 'three';
import { H, OPEN, W, onMap } from '../../../shared/map.ts';
import { rng } from '../../../shared/relief.ts';
import { PLAIN, SKINS, type Skin } from '../skins.ts';

export const C = {
  grass: '#6f8a52', pine: '#3f7458', leaf: '#6b9a4c', path: '#b08d64', stone: '#7f8393', stoneLight: '#a0a3b0', stoneDark: '#5d6172',
  cliff: '#8a7a80', timber: '#6a4c3e', timberDark: '#4b352e', thatch: '#a88858', tile: '#74564a', plaster: '#c3bcb4', water: '#5a7fa8', glow: '#ffc266', cyan: '#5ff0dc', violet: '#c77dff',
  gold: '#d2a03c', skin: '#d9a986', steel: '#a9b0c2',
};
/** Skin of each side, and the plain team colour taken from it. */
export const WORN: Skin[] = [SKINS[0], SKINS[1], SKINS[2], SKINS[3]];
export const TEAM = WORN.map((s) => s.main);
/** Class of each side in the style sheet. */
export const CORNER = ['blue', 'red', 'green', 'amber'];
/** Bright team colour for rings, dots and labels. */
export const uiOf = (side: number) => WORN[side]?.ui ?? '#f0dcb0';
/** Placeholders for scenery that is repainted whenever the skins change. */
export const ROOF = ['@0', '@1', '@2', '@3'];
/** Forgets roofs of scenery that is gone: everything painted after `from`. */
export const painted = () => PAINTED.length;
export const unpaint = (from: number, to: number) => { PAINTED.splice(from, to - from); };
const PAINTED: { col: THREE.BufferAttribute; base: Float32Array; marks: [number, number, number][] }[] = [];
export function wear(skins: Skin[]) {
  for (let i = 0; i < 4; i++) { WORN[i] = skins[i] ?? PLAIN; TEAM[i] = WORN[i].main; }
  const c = WORN.map((s) => new THREE.Color(s.roof));
  for (const q of PAINTED) { for (const [from, to, side] of q.marks) for (let i = from; i < to; i += 3) { q.col.array[i] = q.base[i] * c[side].r; q.col.array[i + 1] = q.base[i + 1] * c[side].g; q.col.array[i + 2] = q.base[i + 2] * c[side].b; } q.col.needsUpdate = true; }
}

export { rng };

// Share the corner order across beams and tiles. Round their dimensions before
// transforming, exactly as BoxGeometry does when writing its position buffer.
const boxCorners = new THREE.BoxGeometry().toNonIndexed().attributes.position.array;
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s1 = new THREE.Vector3(1, 1, 1);
export type Rot = [number, number, number];

/** Faces closer than this flicker: from far away the depth buffer cannot tell which one is in front. */
const CLOSE = 0.009, LIFT = 0.012;
/** Area that two flat triangles share. Both run counter-clockwise in the plane of the axes `u` and `w`. */
function shared(p: number[], a: number, b: number, u: number, w: number, turn: number) {
  let out: number[] = []; for (const k of turn > 0 ? [0, 3, 6] : [6, 3, 0]) out.push(p[a + k + u], p[a + k + w]);
  const edge = turn > 0 ? [0, 3, 6, 0] : [6, 3, 0, 6];
  for (let i = 0; i < 3 && out.length; i++) {
    const x0 = p[b + edge[i] + u], y0 = p[b + edge[i] + w], ex = p[b + edge[i + 1] + u] - x0, ey = p[b + edge[i + 1] + w] - y0, next: number[] = [];
    for (let k = 0; k < out.length; k += 2) { const m = (k + 2) % out.length, s = ex * (out[k + 1] - y0) - ey * (out[k] - x0), t = ex * (out[m + 1] - y0) - ey * (out[m] - x0); if (s >= 0) next.push(out[k], out[k + 1]); if (s * t < 0) { const q = s / (s - t); next.push(out[k] + (out[m] - out[k]) * q, out[k + 1] + (out[m + 1] - out[k + 1]) * q); } }
    out = next;
  }
  let sum = 0; for (let k = 0; k < out.length; k += 2) { const m = (k + 2) % out.length; sum += out[k] * out[m + 1] - out[m] * out[k + 1]; } return sum / 2;
}
type Face = { i: number; x: number; y: number; z: number; d: number; u0: number; u1: number; w0: number; w1: number; seen: number };
/** Where faces of a model lie in one plane and overlap, the later one is lifted a centimetre, so that they never flicker. */
export function unfight(p: number[]) {
  // Faces are kept by direction, place and distance from the middle of that place, so that each one meets only its own few neighbours.
  const cells = new Map<number, Face[]>(), S = 2, near: Face[] = [], lo = [0, 0, 0], hi = [0, 0, 0], a = [0, 0, 0], b = [0, 0, 0], way = [[0, 0], [0, 0], [0, 0]], many = [1, 1, 1], n = [0, 0, 0];
  const id = (q: number, x: number, y: number, z: number, s: number) => ((((q * 256 + (x & 255)) * 64 + (y & 63)) * 256 + (z & 255)) * 64) + s + 32;
  for (let i = 0; i < p.length; i += 9) {
    const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = Math.sqrt(x * x + y * y + z * z); if (l < 0.004) continue; x /= l; y /= l; z /= l;
    // The camera never sees a face from below.
    if (y < -0.5) continue;
    n[0] = x; n[1] = y; n[2] = z; for (let k = 0; k < 3; k++) { const s = p[i + k], t = p[i + 3 + k], v = p[i + 6 + k]; lo[k] = Math.min(s, t, v); hi[k] = Math.max(s, t, v); a[k] = Math.floor((lo[k] - 0.02) / S); b[k] = Math.floor((hi[k] + 0.02) / S); const q = n[k] * 15 + 0.37, r = Math.round(q), o = q - r; way[k][0] = r + 16; way[k][1] = r + 16 + (o > 0 ? 1 : -1); many[k] = Math.abs(o) > 0.42 ? 2 : 1; }
    const X = Math.abs(x), Y = Math.abs(y), Z = Math.abs(z), axis = X >= Y && X >= Z ? 0 : Y >= Z ? 1 : 2, u = axis === 0 ? 1 : axis === 1 ? 2 : 0, w = axis === 0 ? 2 : axis === 1 ? 0 : 1, big = Math.max(X, Y, Z), mx = (p[i] + p[i + 3] + p[i + 6]) / 3, my = (p[i + 1] + p[i + 4] + p[i + 7]) / 3, mz = (p[i + 2] + p[i + 5] + p[i + 8]) / 3, d = x * mx + y * my + z * mz, u0 = lo[u], u1 = hi[u], w0 = lo[w], w1 = hi[w]; near.length = 0;
    const slot = (cx: number, cy: number, cz: number, d: number) => Math.floor((d - (x * (cx + 0.5) + y * (cy + 0.5) + z * (cz + 0.5)) * S) * 4);
    for (let e = 0; e < many[0]; e++) for (let f = 0; f < many[1]; f++) for (let h = 0; h < many[2]; h++) { const q = (way[0][e] * 32 + way[1][f]) * 32 + way[2][h]; for (let cx = a[0]; cx <= b[0]; cx++) for (let cy = a[1]; cy <= b[1]; cy++) for (let cz = a[2]; cz <= b[2]; cz++) { const s1 = slot(cx, cy, cz, d + 0.06); for (let s = slot(cx, cy, cz, d - 0.06); s <= s1; s++) { const list = cells.get(id(q, cx, cy, cz, s)); if (list) for (const o of list) {
      if (o.seen === i || o.u0 >= u1 || o.u1 <= u0 || o.w0 >= w1 || o.w1 <= w0) continue; o.seen = i;
      if (Math.abs(o.x * mx + o.y * my + o.z * mz - o.d) < 0.05 && x * o.x + y * o.y + z * o.z > 0.9998 && shared(p, i, o.i, u, w, n[axis]) / big > 0.0015) near.push(o);
    } } } }
    let up = 0; for (let again = near.length > 0, k = 0; again && k < 6; k++) { again = false; for (const o of near) { const gap = o.x * mx + o.y * my + o.z * mz - o.d + up; if (Math.abs(gap) < CLOSE) { up += LIFT - gap; again = true; } } }
    if (up) for (let k = i; k < i + 9; k += 3) { p[k] += x * up; p[k + 1] += y * up; p[k + 2] += z * up; }
    const face: Face = { i, x, y, z, d: d + up, u0, u1, w0, w1, seen: -1 }, own = (way[0][0] * 32 + way[1][0]) * 32 + way[2][0]; for (let cx = a[0]; cx <= b[0]; cx++) for (let cy = a[1]; cy <= b[1]; cy++) for (let cz = a[2]; cz <= b[2]; cz++) { const k = id(own, cx, cy, cz, slot(cx, cy, cz, d + up)), list = cells.get(k); if (list) list.push(face); else cells.set(k, [face]); }
  }
}

/** Collects flat shaded, vertex coloured primitives into a single geometry. */
export class Geo {
  pos: number[] = []; col: number[] = []; private smooth: number[] = [];
  private hearths?: THREE.Matrix4[];
  hearth(x: number, y: number, z: number, width: number, height = width) {
    const m = new THREE.Matrix4().makeScale(width, height, width).setPosition(x, y, z);
    (this.hearths ??= []).push(m.premultiply(this.stack[this.stack.length - 1]));
  }
  private lanterns?: THREE.Vector3[];
  /** A horizontal socket for a portable lantern, relative to the building. */
  lantern(x: number, y: number, z: number) {
    (this.lanterns ??= []).push(new THREE.Vector3(x, y, z).applyMatrix4(this.stack[this.stack.length - 1]));
  }
  private windows?: THREE.Vector3[];
  private glass?: [number, number][];
  /** Mark just the panes in a solid wall, retaining their original daytime colour. */
  nightGlass(start: number, x: number, y: number, z: number) {
    (this.glass ??= []).push([start / 3, this.pos.length / 3]);
    this.window(x, y, z);
  }
  /** A source just outside the glass, in the same frame as the model. */
  window(x: number, y: number, z: number) {
    (this.windows ??= []).push(new THREE.Vector3(x, y, z + .55).applyMatrix4(this.stack[this.stack.length - 1]));
  }
  protected stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  protected r: () => number; private marks: [number, number, number][] = [];
  /** Real colour, or white plus a note for team paint. */
  private paint(c: string, n: number) { if (c[0] !== '@') return new THREE.Color(c); const f = this.col.length; this.marks.push([f, f + n, Number(c[1])]); return new THREE.Color('#ffffff'); }
  constructor(seed = 1) { this.r = rng(seed); }

  /** Everything added inside `fn` is placed at this transform. */
  at(x: number, y: number, z: number, ry: number, fn: () => void, scale = 1) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(scale, scale, scale));
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m)); fn(); this.stack.pop();
  }
  add(g: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, rot: Rot = [0, 0, 0], vary = 0.05) {
    const n = g.index ? g.toNonIndexed() : g, p = n.attributes.position;
    m4.compose(v.set(x, y, z), q.setFromEuler(e.set(...rot)), s1).premultiply(this.stack[this.stack.length - 1]);
    const c = this.paint(color, p.count * 3), k = 1 + (this.r() - 0.5) * 2 * vary;
    for (let i = 0; i < p.count; i += 3) {
      const f = k * (1 + (this.r() - 0.5) * vary);
      for (let j = i; j < i + 3; j++) { v.fromBufferAttribute(p, j).applyMatrix4(m4); this.pos.push(v.x, v.y, v.z); this.col.push(c.r * f, c.g * f, c.b * f); }
    }
    return this;
  }
  box(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, rot?: Rot, vary = 0.05) {
    m4.compose(v.set(x, y, z), q.setFromEuler(rot ? e.set(...rot) : e.set(0, 0, 0)), s1).premultiply(this.stack[this.stack.length - 1]);
    const c = this.paint(color, boxCorners.length), k = 1 + (this.r() - 0.5) * 2 * vary;
    w = Math.fround(w); h = Math.fround(h); d = Math.fround(d);
    for (let i = 0; i < boxCorners.length; i += 9) {
      const f = k * (1 + (this.r() - 0.5) * vary);
      for (let j = i; j < i + 9; j += 3) {
        v.set(boxCorners[j] * w, boxCorners[j + 1] * h, boxCorners[j + 2] * d).applyMatrix4(m4);
        this.pos.push(v.x, v.y, v.z); this.col.push(c.r * f, c.g * f, c.b * f);
      }
    }
    return this;
  }
  /** An open sleeve over a solid axle, cask or post. */
  band(r: number, h: number, n: number, color: string, x: number, y: number, z: number, rot?: Rot) {
    return this.add(new THREE.CylinderGeometry(r, r, h, n, 1, true), color, x, y, z, rot);
  }
  cone(r: number, h: number, n: number, color: string, x = 0, y = 0, z = 0, rot?: Rot, vary?: number) { return this.add(new THREE.ConeGeometry(r, h, n), color, x, y, z, rot, vary); }
  cyl(a: number, b: number, h: number, n: number, color: string, x = 0, y = 0, z = 0, rot?: Rot, vary?: number) { return this.add(new THREE.CylinderGeometry(a, b, h, n), color, x, y, z, rot, vary); }
  ball(r: number, color: string, x = 0, y = 0, z = 0, detail = 0, squash = 1, vary?: number) { const g = new THREE.IcosahedronGeometry(r, detail); g.scale(1, squash, 1); return this.add(g, color, x, y, z, [0, this.r() * 6, 0], vary); }
  /** What is added inside `fn` shines in the evening. Such a colour is five times too bright, and by that the shader knows it. */
  shine(fn: () => void) { const from = this.col.length; fn(); for (let i = from; i < this.col.length; i++) this.col[i] *= 5; return this; }
  /** A lumpy ball: bushes, rocks, tree crowns. */
  lump(r: number, color: string, x: number, y: number, z: number, rough = 0.22, detail = 1, squash = 0.9, vary = 0.1, shade = false) {
    const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position, seen = new Map<string, number>();
    for (let i = 0; i < p.count; i++) {
      const key = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
      if (!seen.has(key)) seen.set(key, 1 + (this.r() - 0.5) * 2 * rough);
      const k = seen.get(key)!; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * squash, p.getZ(i) * k);
    }
    const from = this.col.length; this.add(g, color, x, y, z, [0, this.r() * 6, 0], vary);
    if (shade) for (let i = 0; i < p.count; i++) { const t = p.getY(i) / (r * squash) * 0.5 + 0.5, k = 0.6 + 0.55 * t, n = from + i * 3; this.col[n] *= k; this.col[n + 1] *= k; this.col[n + 2] *= k + (1 - t) * 0.12; }
    return this;
  }
  /**
   * A smooth limb: rings [x, y, z, half width, half height] joined along a path, closed at both ends.
   * `belly` colours the side that faces down (or forward, on an upright limb).
   */
  loft(path: number[][], n: number, color: string, belly?: string, vary = 0.08) {
    const rings = path.map(([x, y, z, a, b = a], i) => {
      const p = path[Math.max(0, i - 1)], q = path[Math.min(path.length - 1, i + 1)], t = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
      const s = new THREE.Vector3(1, 0, 0); if (Math.abs(t.x) > 0.8) s.set(0, 0, 1); s.addScaledVector(t, -s.dot(t)).normalize(); const u = new THREE.Vector3().crossVectors(t, s);
      return Array.from({ length: n }, (_, k) => { const g = ((k + 0.5) / n) * Math.PI * 2, c = Math.cos(g) * a, d = Math.sin(g) * b; return [x + s.x * c + u.x * d, y + s.y * c + u.y * d, z + s.z * c + u.z * d]; });
    });
    const tone = () => 1 + (this.r() - 0.5) * 2 * vary, under = (k: number) => belly && Math.sin(((k + 1) / n) * Math.PI * 2) < -0.45 ? belly : color;
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < n; k++) { const j = (k + 1) % n; this.quad(rings[i - 1][k], rings[i - 1][j], rings[i][j], rings[i][k], under(k), tone()); }
    for (const [i, flip] of [[0, true], [rings.length - 1, false]] as const) { const c = path[i].slice(0, 3); for (let k = 0; k < n; k++) { const j = (k + 1) % n, a = rings[i][k], b = rings[i][j]; if (flip) this.tri(c, b, a, under(k), tone()); else this.tri(c, a, b, under(k), tone()); } }
    return this;
  }
  tri(a: number[], b: number[], c: number[], color: string, k = 1) {
    const col = this.paint(color, 9), m = this.stack[this.stack.length - 1];
    for (const p of [a, b, c]) { v.set(p[0], p[1], p[2]).applyMatrix4(m); this.pos.push(v.x, v.y, v.z); this.col.push(col.r * k, col.g * k, col.b * k); }
  }
  quad(a: number[], b: number[], c: number[], d: number[], color: string, k = 1) { this.tri(a, b, c, color, k); this.tri(a, c, d, color, k * 0.97); }
  /** One piece of a soft surface: a colour for every corner, and light that flows over the edges between the pieces. */
  soft(a: number[], b: number[], c: number[], ca: THREE.Color, cb: THREE.Color, cc: THREE.Color) {
    this.smooth.push(this.pos.length); this.tri(a, b, c, '#ffffff'); [ca, cb, cc].forEach((q, i) => q.toArray(this.col, this.col.length - 9 + i * 3));
  }
  /** Bake cool shade on the vertices below an overhang, before leaving its local transform. */
  underLedge(start: number, y: number, depth: number, strength: number) {
    const m = this.stack[this.stack.length - 1].elements, top = m[13] + m[5] * y;
    const span = m[5] * depth;
    for (let i = start; i < this.pos.length; i += 3) {
      const shade = strength * Math.max(0, Math.min(1, 1 + (this.pos[i + 1] - top) / span));
      this.col[i] *= 1 - shade;
      this.col[i + 1] *= 1 - shade * 0.94;
      this.col[i + 2] *= 1 - shade * 0.74;
    }
  }
  /** Darkens parts close to the ground: cheap ambient occlusion. */
  ground(low = 0.62, h = 3.2, y0 = 0) { for (let i = 0; i < this.pos.length; i += 3) { const t = Math.max(0, Math.min(1, (this.pos[i + 1] - y0) / h)), k = low + (1 - low) * t * (2 - t); this.col[i] *= k; this.col[i + 1] *= k + (1 - k) * 0.05; this.col[i + 2] *= k + (1 - k) * 0.18; } return this; }
  build() {
    unfight(this.pos); const g = new THREE.BufferGeometry();
    if (this.hearths) g.userData.hearths = this.hearths;
    if (this.lanterns) g.userData.lanterns = this.lanterns;
    if (this.windows) g.userData.windows = this.windows;
    if (this.glass) {
      const mask = new Uint8Array(this.pos.length / 3);
      for (const [from, to] of this.glass) mask.fill(1, from, to);
      g.setAttribute('aNightGlass', new THREE.BufferAttribute(mask, 1));
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.marks.length) { PAINTED.push({ col: g.attributes.color as THREE.BufferAttribute, base: Float32Array.from(this.col), marks: this.marks }); const c = WORN.map((k) => new THREE.Color(k.roof)); for (const [f, t, k] of this.marks) for (let i = f; i < t; i += 3) { const a = g.attributes.color.array; a[i] *= c[k].r; a[i + 1] *= c[k].g; a[i + 2] *= c[k].b; } }
    g.computeVertexNormals(); g.computeBoundingSphere();
    if (this.smooth.length) {
      const n = g.attributes.normal.array, sums = new Map<string, THREE.Vector3>(), each = (f: (i: number, key: string) => void) => { for (const at of this.smooth) for (let i = at; i < at + 9; i += 3) f(i, `${this.pos[i].toFixed(2)},${this.pos[i + 2].toFixed(2)}`); };
      each((i, key) => { let s = sums.get(key); if (!s) sums.set(key, (s = new THREE.Vector3())); s.x += n[i]; s.y += n[i + 1]; s.z += n[i + 2]; }); for (const s of sums.values()) s.normalize(); each((i, key) => sums.get(key)!.toArray(n, i));
    }
    return g;
  }
  get tris() { return this.pos.length / 9; }
}

/** Area covered by the ground painting, metres from the centre. */
export const GROUND = { x: 232, n: 194, s: 172 };
/** Shared uniforms: fog of war, closing fog, time. */
// Render placement directly on the terrain, including slopes. One byte per cell.
export const GRID_RADIUS = 11, GRID_WIDTH = GRID_RADIUS * 2 + 1;
export const buildCells = new THREE.DataTexture(new Uint8Array(GRID_WIDTH ** 2), GRID_WIDTH, GRID_WIDTH, THREE.RedFormat);
export const U = {
  uSiege: { value: OPEN }, uPaneGain: { value: 1 },
  uCells: { value: buildCells }, uGrid: { value: new THREE.Vector3() },
  uVis: { value: null as THREE.Texture | null }, uZone: { value: 999 }, uTime: { value: 0 }, uFull: { value: 0 }, uDusk: { value: 0 }, uWet: { value: 0 }, uGloom: { value: 0 }, uPlain: { value: 0 }, uCloud: { value: 1 },
  /** The gust that crosses the picture: direction x and z, place of its front along that direction, strength. See `breeze.ts`. */
  uGust: { value: new THREE.Vector4(1, 0, 0, 0) },
  /** Size of the land, and of its painted ground: width, depth, and the metres west and north of the middle. */
  uLand: { value: new THREE.Vector2() }, uPaint: { value: new THREE.Vector4() },
};
onMap(() => { U.uSiege.value = OPEN; GROUND.x = W / 2 + 66; GROUND.n = H / 2 + 66; GROUND.s = H / 2 + 62; U.uLand.value.set(W, H); U.uPaint.value.set(2 * GROUND.x, GROUND.n + GROUND.s, GROUND.x, GROUND.n); });
export const VIS_GLSL = /* glsl */ `
${VILLAGE_COLOUR}
uniform bool uSiege; uniform float uPaneGain; uniform sampler2D uVis; uniform float uZone; uniform float uTime; uniform float uFull; uniform float uDusk; uniform float uGloom; uniform float uPlain; uniform float uCloud; uniform vec2 uLand;
vec3 dusk(vec3 c, vec3 w) {
  // Slow cloud shadows make some places brighter than others.
  float cl = sin(w.x * 0.031 + uTime * 0.035 + sin(w.z * 0.043) * 1.7) + sin(w.z * 0.037 - uTime * 0.022 + sin(w.x * 0.027 + 2.0) * 1.9) + 0.5 * sin((w.x + w.z) * 0.071 + uTime * 0.05);
  float sunny = smoothstep(-0.9, 0.7, cl) * (1.0 - uGloom * 0.8); c *= mix(vec3(1.0), mix(vec3(0.84, 0.88, 0.96), vec3(1.07, 1.04, 0.98), sunny), uCloud);
  vec2 uv = w.xz / uLand + 0.5;
  // Coast and sea are always in plain sight; the fog of war fades out towards them.
  vec2 rim = (0.5 - abs(uv - 0.5)) * uLand; float inside = smoothstep(-4.0, 16.0, min(rim.x, rim.y));
  float vis = max(uFull, mix(1.0, texture2D(uVis, clamp(uv, 0.0, 1.0)).r, inside));
  float l = dot(c, vec3(0.3, 0.55, 0.15));
  // Out of sight: darker and a little cooler, but never pale.
  vec3 far = mix(c * 0.6, mix(vec3(0.70, 0.82, 0.98), vec3(0.70, 0.62, 0.94), uDusk) * (0.02 + l * 0.58), 0.35);
  c = mix(far, c, vis);
  // The disabled zone ends at 999 m, but the ocean extends to 1500 m.
  // Skip both the purple tint and its moving border when no zone is active.
  if (uZone < 999.) {
    float d = length(w.xz) + sin(w.x * 0.35 + uTime * 0.7) * 1.2 + cos(w.z * 0.31 - uTime * 0.5) * 1.2;
    float z = smoothstep(uZone - 0.5, uZone + 7.0, d);
    float edge = smoothstep(uZone - 3.0, uZone, d) * (1.0 - smoothstep(uZone, uZone + 3.0, d));
    c = mix(c, vec3(0.20, 0.07, 0.34) * (0.45 + l * 1.4), z * 0.88) + vec3(0.42, 0.16, 0.7) * edge * 0.5;
  }
  if (uPlain > .5 && uSiege) return villageColour(max(c, vec3(0.)), uDusk, uGloom);
  return mix(c, mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, 0.76) * 0.92, uPlain);
}`;

const GUST_GLSL = 'float gust(vec2 p) { float s = dot(p, uGust.xy) - uGust.z; return uGust.w * (1.0 - smoothstep(-5.0, 5.0, s)) * smoothstep(-38.0, -9.0, s); }';
const LIT_GLSL = 'float lit(vec2 p, float k) { float th = 0.14 + fract(sin(dot(floor(p * 0.5), vec2(12.9898, 78.233))) * 43758.5453) * 0.42; return smoothstep(th, th + 0.025, k); }';
// A broad highlight along sloping tiles and trim. Direct diffuse light
// already includes the shadow map, so sheltered surfaces cannot glint.
const ARCHITECTURE = /* glsl */ `
  #if NUM_DIR_LIGHTS > 0
    if (uLandscape) {
      vec3 viewDir = normalize(vViewPosition);
      vec3 halfDir = normalize(viewDir + directionalLights[0].direction);
      float up = transformDirectionByInverseViewMatrix(normal, viewMatrix).y;
      float slope = smoothstep(.18,.52,up) * (1.0-smoothstep(.86,1.0,up));
      float fresnel = 1.0-clamp(dot(normal,viewDir),0.0,1.0);
      float gloss = pow(max(dot(normal,halfDir),0.0),21.0);
      vec3 sunlit = reflectedLight.directDiffuse / max(diffuseColor.rgb,vec3(.055));
      outgoingLight += sunlit * (.01 + .059*slope) * (gloss + .42*fresnel*fresnel);
    }
  #endif`;
export const stoneMat = () => duskify(new THREE.MeshLambertMaterial({ vertexColors: true }), { stone: true, architecture: true });
export const facadeMat = () => duskify(new THREE.MeshLambertMaterial({vertexColors:true}), {architecture:true});

/** Adds dusk fog of war (and optional sway or rim light) to a built-in material. */
export function duskify<T extends THREE.Material>(mat: T, opt: { road?: boolean; stone?: boolean; architecture?: boolean; sway?: number; crop?: boolean; grass?: boolean; alive?: boolean; rooted?: { ground: { value: THREE.Texture | null }; top: number; keep: number }; rim?: THREE.Color; ground?: { value: THREE.Texture | null } } = {}): T {
  // A gust should move plants, not sweep a band of rippling light over the
  // entire playable terrain. Capture the land now, before lazy compilation.
  const fieldWind = OPEN && !!(opt.ground || opt.sway);
  const ripple = opt.ground && !fieldWind;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    if (opt.architecture || opt.rim || opt.stone || opt.alive) s.uniforms.uLandscape = landscape;
    if (opt.stone) {
      s.uniforms.uStrata = strata;
      s.fragmentShader = STRATA_GLSL + s.fragmentShader.replace('#include <lights_lambert_fragment>', `
        if (uLandscape) {
          vec3 slope = transformDirectionByInverseViewMatrix(normal, viewMatrix);
          vec3 pos = vW * 0.235;
          pos.y += dot(pos.xz, vec2(0.11, -0.07));
          float face = bedrock(pos, slope, dFdx(pos), dFdy(pos));
          diffuseColor.rgb *= max(0.24, 0.84 + (face - 0.46) * 1.55);
        }
        #include <lights_lambert_fragment>`);
    }
    if (opt.rim) s.uniforms.uRim = { value: opt.rim };
    if (opt.ground) s.uniforms.uGround = opt.ground; if (opt.rooted) s.uniforms.uGround = opt.rooted.ground;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform float uTime; ${opt.sway ? `uniform vec4 uGust; ${GUST_GLSL}` : ''} ${opt.grass || opt.crop ? 'varying float vGust;' : ''} ${opt.alive ? `uniform float uDusk; varying vec2 vLamp; ${LIT_GLSL}` : ''} ${opt.rooted ? 'varying vec2 vRoot; varying float vUp;' : ''} ${opt.ground ? 'attribute vec4 aRock; varying float vBaseRock;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 root = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        #else
          vec3 root = vec3(0.0);
        #endif
        ${opt.ground ? 'vBaseRock = step(0.5, aRock.x);' : ''}${opt.rooted ? 'vRoot = root.xz; vUp = position.y;' : ''}
        ${opt.grass ? 'float away = distance(cameraPosition, root); transformed.y *= 1.0 - smoothstep(95.0, 170.0, away);' : ''}
        ${opt.sway ? `float sw = max(0.0, position.y - 0.6) * ${opt.sway.toFixed(3)}; transformed.x += sin(uTime * 1.1 + root.x * 0.35 + root.z * 0.21) * sw; transformed.z += cos(uTime * 0.9 + root.z * 0.3) * sw * 0.6;
          // The gust bows everything one way, whatever way a plant is turned.
          float gu = gust(root.xz); if (gu > 0.0) {
            #ifdef USE_INSTANCING
              vec3 to = transpose(mat3(instanceMatrix)) * vec3(uGust.x, 0.0, uGust.y); to /= max(0.001, dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz));
            #else
              vec3 to = vec3(uGust.x, 0.0, uGust.y);
            #endif
            float flutter = sin(uTime * ${fieldWind ? '6.0' : '11.0'} + root.x * 1.7 + root.z * 1.1);
            float shiver = ${fieldWind ? '0.46 + 0.08' : '1.0 + 0.3'} * flutter;
            float bow = gu * shiver * ${opt.grass || opt.crop ? 'min(position.y, 1.5) * 0.62' : '(max(0.0, position.y - 0.8) * 0.11)'}; transformed += to * bow; transformed.y -= bow * bow * 0.35;
          }
          ${opt.grass || opt.crop ? 'vGust = gu * clamp(position.y * 1.6, 0.0, 1.0);' : ''}` : ''}
        ${opt.alive ? 'vLamp = vec2(step(1.7, max(color.r, color.g)), lit(root.xz + vec2(3.7, 1.3), uDusk));' : ''}
        ${opt.architecture && opt.alive ? 'vLamp.x -= aNightGlass;' : ''}
        #ifdef USE_INSTANCING
          vW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`);
    // The terrain and road surface receive shadows without casting their own.
    // Bring contact back to the boots without causing self-shadow on the figure.
    if ((fieldWind && opt.ground) || opt.road) {
      s.vertexShader = s.vertexShader.replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          float closeGround = 1. - smoothstep(12., 40., -mvPosition.z);
          vDirectionalShadowCoord[0].z -= directionalLightShadows[0].shadowBias * .9 * closeGround;
        #endif`);
    }
    // Blades take the light of the ground they grow from. Lit one by one they are thin dark lines that flicker when the view moves.
    if (opt.grass) { s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);'); }
    if (opt.architecture && opt.alive) s.vertexShader = 'attribute float aNightGlass;\n' + s.vertexShader;
    if (opt.architecture || opt.rim || opt.stone || opt.alive) s.fragmentShader = 'uniform bool uLandscape;\n' + s.fragmentShader;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${VIS_GLSL}\n${opt.grass || opt.crop ? 'varying float vGust;' : ''}${opt.alive ? 'varying vec2 vLamp;' : ''}${ripple ? `uniform vec4 uGust; ${GUST_GLSL}` : ''}${opt.rooted ? 'uniform sampler2D uGround; uniform vec4 uPaint; varying vec2 vRoot; varying float vUp;' : ''}${opt.rim ? 'uniform vec3 uRim;' : ''}${opt.ground ? 'uniform sampler2D uGround, uCells; uniform vec4 uPaint; uniform vec3 uGrid; varying float vBaseRock; uniform float uWet; const vec3 LUM = vec3(0.3, 0.6, 0.1); float gh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }' : ''}`)
      .replace('#include <color_fragment>', opt.ground ? `vec2 gs = uPaint.xy, gu = (vW.xz + uPaint.zw) / gs; float vRock = vBaseRock; vec3 rockPaint = vColor.rgb; vec2 bump; bool baked = false; vec3 paint = texture2D(uGround, gu).rgb;
        // Painted light and dark become real bumps, with a finer grain of soil on top.
        // Only clear edges of the painting count: tiny steps between its 256 shades would show as stripes.
        if (!baked) {
          const float E = 0.3; float g0 = gn(vW.xz * 2.6) * 0.05 + gn(vW.xz * 7.0) * 0.012, gx = gn((vW.xz + vec2(0.16, 0.0)) * 2.6) * 0.05 + gn((vW.xz + vec2(0.16, 0.0)) * 7.0) * 0.012, gz = gn((vW.xz + vec2(0.0, 0.16)) * 2.6) * 0.05 + gn((vW.xz + vec2(0.0, 0.16)) * 7.0) * 0.012;
          vec2 edge2 = vec2(dot(texture2D(uGround, gu - vec2(E, 0.0) / gs).rgb - texture2D(uGround, gu + vec2(E, 0.0) / gs).rgb, LUM), dot(texture2D(uGround, gu - vec2(0.0, E) / gs).rgb - texture2D(uGround, gu + vec2(0.0, E) / gs).rgb, LUM)); edge2 = sign(edge2) * max(abs(edge2) - 0.014, 0.0) * 0.5;
          bump = vec2(g0 - gx, g0 - gz) + edge2;
        }
        paint *= (0.9 + gn(vW.xz * 0.9) * 0.2) * mix(1.0, 0.84, uWet); diffuseColor.rgb = mix(paint, rockPaint * (0.88 + gn(vW.xz * 1.4 + vW.y) * 0.24), vRock);
        if (uGrid.z > 0.0) {
          vec2 cell = (vW.xz - uGrid.xy) / uGrid.z;
          vec2 edge = abs(fract(cell) - 0.5) * uGrid.z;
          float d = uGrid.z * 0.5 - max(edge.x, edge.y);
          float aa = max(fwidth(d) * 0.6, 0.015);
          ivec2 at = ivec2(floor(cell));
          if (all(greaterThanEqual(at, ivec2(0))) && all(lessThan(at, textureSize(uCells, 0)))) {
            float state = texelFetch(uCells, at, 0).r;
            float line = smoothstep(0.09 - aa, 0.09 + aa, d) - smoothstep(0.30 - aa, 0.30 + aa, d);
            vec3 tint = state > 0.9 ? vec3(1.,0.92,0.68) : state > 0.6 ? vec3(1.,0.66,0.05) : vec3(1.,0.10,0.08);
            diffuseColor.rgb = mix(diffuseColor.rgb, tint, step(0.1, state) * 0.50 * line);
          }
        }` : opt.rooted ? `#include <color_fragment>
        // At the foot it is the colour of the ground, and only towards the top its own.
        vec3 soil = texture2D(uGround, (mix(vRoot, vW.xz, 0.6) + uPaint.zw) / uPaint.xy).rgb; diffuseColor.rgb = mix(soil, mix(soil * 1.22, diffuseColor.rgb, ${opt.rooted.keep.toFixed(2)}), smoothstep(0.02, ${opt.rooted.top.toFixed(2)}, vUp));` : '#include <color_fragment>')
      .replace('#include <normal_fragment_maps>', opt.ground ? '#include <normal_fragment_maps>\n normal = normalize(normal + (viewMatrix * vec4(bump.x, 0.0, bump.y, 0.0)).xyz * 3.2 * (1.0 - vRock));' : '#include <normal_fragment_maps>')
      .replace('#include <opaque_fragment>', `${opt.architecture ? ARCHITECTURE : ''}
        ${opt.alive ? 'vec3 pane = diffuseColor.rgb * 0.2; if (vLamp.x > 0.5) outgoingLight = mix(outgoingLight * 0.2 * vec3(0.5, 0.62, 0.8), pane * 1.7 * (uSiege && !uLandscape ? vec3(1.52,1.04,.60) * uPaneGain : vec3(1.)), vLamp.y);' : ''}
        ${opt.architecture && opt.alive ? 'if (uLandscape && vLamp.x > 0.5) outgoingLight *= mix(vec3(1.0), mix(vec3(1.75,1.51,1.09),vec3(.89,.82,.71),smoothstep(.47,.94,uDusk)), vLamp.y); if (uLandscape && vLamp.x < -0.5) outgoingLight += vec3(1.35,.565,.11) * smoothstep(.47,.80,uDusk) * vLamp.y;' : ''}
        #include <opaque_fragment>
        ${opt.grass || opt.crop ? `gl_FragColor.rgb *= 1.0 + vGust * ${fieldWind ? '0.10' : '0.55'};` : ''}
        ${ripple ? 'gl_FragColor.rgb *= 1.0 + gust(vW.xz) * (0.16 + 0.1 * sin(dot(vW.xz, uGust.xy) * 0.9 - uTime * 5.0 + sin(dot(vW.xz, vec2(-uGust.y, uGust.x)) * 0.35))) * smoothstep(0.0, 0.08, paint.g - paint.b) * (1.0 - vRock);' : ''}
        ${opt.rim ? `
          // Keep the team cue at strategy distance. Up close, let the sun
          // and sky model cloth and skin without a coloured luminous edge.
          float farUnit = uSiege ? smoothstep(12., 64., vViewPosition.z) : 1.;
          if (uSiege) gl_FragColor.rgb *= mix(.78, 1., max(farUnit, smoothstep(.47, 1., uDusk)));
          if (farUnit > 0.) {
            float rim = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.2);
            float gain = uSiege ? farUnit * mix(.24, .085, smoothstep(.47, 1., uDusk)) : .55;
            gl_FragColor.rgb += uRim * rim * gain;
          }` : ''}
        ${opt.alive ? '// Tells the last pass that this moves on its own.\n gl_FragColor.a = 2.0;' : ''}
        gl_FragColor.rgb = dusk(gl_FragColor.rgb, vW);`);
  };
  mat.customProgramCacheKey = () => `dusk${opt.road ? 'road' : ''}${fieldWind ? 'field' : ''}${opt.stone ? 'rock' : ''}${opt.architecture ? 'house' : ''}${opt.sway ?? 0}${opt.crop ? 'c' : ''}${opt.grass ? 'b' : ''}${opt.alive ? 'a' : ''}${opt.rooted ? `s${opt.rooted.top}` : ''}${opt.rim ? 'r' : ''}${opt.ground ? 'g' : ''}`;
  return mat;
}
export const solidMat = () => duskify(new THREE.MeshLambertMaterial({ vertexColors: true }));
/** When a lamp or a window is lit in the evening: each has its own moment. The shaders use the same rule. */
export const litAt = (x: number, z: number) => { const h = Math.sin(Math.round(x * 2) * 12.9898 + Math.round(z * 2) * 78.233) * 43758.5453, th = 0.14 + (h - Math.floor(h)) * 0.42, k = Math.max(0, Math.min(1, (U.uDusk.value - th) / 0.025)); return k * k * (3 - 2 * k); };
export function litMesh(g: THREE.BufferGeometry, mat: THREE.Material, blue = false) {
  const mesh = new THREE.Mesh(g, mat);
  const hearths: THREE.Matrix4[] | undefined = g.userData.hearths;
  if (hearths) {
    const fire = fireBatch(hearths.length, U.uTime, undefined, blue);
    hearths.forEach((m, i) => fire.setMatrixAt(i, m));
    mesh.add(fire);
  }
  return mesh;
}

/** Windows and lanterns, dark by day. Parts that touch each other light up together. */
export function lights(l: Geo): THREE.Mesh {
  const g = l.build(), p = g.attributes.position, w = new Float32Array(p.count); let x = 1e9, y = 0, z = 0, seed = 0;
  for (let i = 0; i < p.count; i += 3) { const a = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, b = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, c = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3; if (Math.hypot(a - x, b - y, c - z) > 1.15) { x = a; y = b; z = c; const h = Math.sin(a * 12.9898 + b * 37.719 + c * 78.233) * 43758.5453; seed = h - Math.floor(h); } w[i] = w[i + 1] = w[i + 2] = seed; }
  g.setAttribute('aLit', new THREE.BufferAttribute(w, 1)); return litMesh(g, evening ??= lampMat());
}
let evening: THREE.Material | null = null;
function lampMat() {
  const m = glowMat(); m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uLandscape: landscape });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLit; uniform float uDusk; varying float vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\n float th = 0.14 + aLit * 0.42; vLit = smoothstep(th, th + 0.025, uDusk);');
    // By day the glass only mirrors the sky.
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform bool uLandscape, uSiege; uniform float uDusk, uPaneGain; varying float vLit;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 reflection = diffuseColor.rgb * vec3(0.12, 0.15, 0.2) + vec3(0.05, 0.075, 0.11);
        vec3 glass = diffuseColor.rgb;
        if (uSiege && !uLandscape) glass *= vec3(1.35, .97, .58) * uPaneGain;
        if (uLandscape) {
          vec3 warm = mix(vec3(1.09,1.0,.95), vec3(1.64,1.37,1.07), smoothstep(.22,.74,uDusk));
          glass *= mix(warm,vec3(.925,.78,.70),smoothstep(.47,.94,uDusk));
        }
        diffuseColor.rgb = mix(reflection, glass, vLit);`);
  }; m.customProgramCacheKey = () => 'evening'; return m;
}
/** Self-lit parts that never go out: embers, mushrooms, magic. */
export const glowMat = () => { const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }); m.color.setScalar(1.7); return m; };

let radial: THREE.Texture | null = null;
export function radialTexture() {
  if (radial) return radial;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.45)'); g.addColorStop(0.7, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return (radial = new THREE.CanvasTexture(c));
}
