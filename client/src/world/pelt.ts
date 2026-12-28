import * as THREE from 'three';
import { Geo, type Rot } from './geo.ts';

/*
 * Bodies of animals. The same calls as in `Geo`, but rings are joined by a curve instead of straight planks, ends are round, and
 * light flows over the edges. Muscles are pushed out of the skin and spots are painted on it, so nothing sticks out as a lump of its own.
 * Paint never fades into its neighbour: the skin is cut along the edge of a patch. Together with a rest of the facets in the light
 * this keeps animals as crisp as the rocks and trees around them.
 */
type V3 = [number, number, number];
/** Slow waves between -1 and 1: uneven wool and hair without a pattern. */
const wave = (x: number, y: number, z: number, s: number) => (Math.sin(x * 7.1 + s + Math.sin(z * 5.3 + s * 2)) + Math.sin(y * 8.3 - s * 1.7 + Math.sin(x * 6.1)) + Math.sin(z * 6.7 + s * 0.6 + Math.sin(y * 5.9))) / 3;
/** A curve through the rings, which never swings past them: thin places stay thin. */
function curve(p: number[][], steps: number[]): number[][] {
  const n = p.length, out: number[][] = [p[0]], slope = p.map((q, i) => q.map((_, k) => { if (!i || i === n - 1) return 0; const a = q[k] - p[i - 1][k], b = p[i + 1][k] - q[k]; if (k > 2) return a * b <= 0 ? 0 : (2 * a * b) / (a + b); return (a + b) / 2; }));
  for (const k of [0, 1, 2]) { slope[0][k] = p[1][k] - p[0][k]; slope[n - 1][k] = p[n - 1][k] - p[n - 2][k]; } for (const k of [3, 4]) { slope[0][k] = (p[1][k] - p[0][k]) * 0.8; slope[n - 1][k] = (p[n - 1][k] - p[n - 2][k]) * 0.8; }
  for (let i = 1; i < n; i++) for (let s = 1; s <= steps[i - 1]; s++) { const t = s / steps[i - 1], t2 = t * t, t3 = t2 * t; out.push(p[i].map((_, k) => (2 * t3 - 3 * t2 + 1) * p[i - 1][k] + (t3 - 2 * t2 + t) * slope[i - 1][k] + (3 * t2 - 2 * t3) * p[i][k] + (t3 - t2) * slope[i][k])); }
  return out;
}

/** How much of its own facet a face shows, and how much darker it is from below. */
const FACET = 0.42, SHADE = 0.2;

export class Pelt extends Geo {
  /** Stretches of corners [from, to) that share light, each with its own welded corners. */
  private skins: { from: number; ids: number[]; n: number }[] = [];
  private skin(from: number) {
    const ids: number[] = [], had = new Map<string, number>(); for (let i = from; i < this.pos.length; i += 3) { const k = `${Math.round(this.pos[i] * 5e3)},${Math.round(this.pos[i + 1] * 5e3)},${Math.round(this.pos[i + 2] * 5e3)}`; let id = had.get(k); if (id === undefined) had.set(k, (id = had.size)); ids.push(id); }
    this.skins.push({ from, ids, n: had.size }); return this;
  }
  private light(q: { from: number; ids: number[]; n: number }, p: ArrayLike<number>) {
    const s = new Float32Array(q.n * 3); for (let i = 0; i < q.ids.length; i += 3) { const a = q.from + i * 3, x1 = p[a + 3] - p[a], y1 = p[a + 4] - p[a + 1], z1 = p[a + 5] - p[a + 2], x2 = p[a + 6] - p[a], y2 = p[a + 7] - p[a + 1], z2 = p[a + 8] - p[a + 2], x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2; for (let k = 0; k < 3; k++) { const j = q.ids[i + k] * 3; s[j] += x; s[j + 1] += y; s[j + 2] += z; } }
    for (let i = 0; i < s.length; i += 3) { const l = Math.hypot(s[i], s[i + 1], s[i + 2]) || 1; s[i] /= l; s[i + 1] /= l; s[i + 2] /= l; } return s;
  }
  /** Rings [x, y, z, half width, half height]. `belly` fades in on the side that faces down. A short piece, such as a collar, keeps its flat ends. */
  override loft(path: number[][], n: number, color: string, belly?: string, vary = 0.05) {
    const raw = path.map(([x, y, z, a, b = a]) => [x, y, z, a, b]), wide = Math.max(...raw.flatMap((q) => [q[3], q[4]])), gaps = raw.slice(1).map((q, i) => Math.hypot(q[0] - raw[i][0], q[1] - raw[i][1], q[2] - raw[i][2])), long = gaps.reduce((a, b) => a + b, 0), flat = long < wide * 0.7;
    const round = wide < 0.05 ? Math.min(n, 6) : Math.min(20, Math.round(6 + wide * 32)), pace = Math.max(0.055, Math.min(0.12, wide * 0.75)), rings = flat ? raw : curve(raw, gaps.map((d) => Math.max(1, Math.min(7, Math.round(d / pace)))));
    // Round ends: up to three rings more, on a quarter of an ellipse.
    if (!flat) for (const end of [0, 1]) {
      const at = end ? rings.length - 1 : 0, q = rings[at], o = rings[end ? at - 1 : 1], l = Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]) || 1, r = Math.min(q[3], q[4]) * 0.62; if (r < 0.012) continue;
      const extra = (r < 0.05 ? [0.7] : r < 0.12 ? [0.5, 0.88] : [0.42, 0.76, 0.96]).map((t) => { const w = Math.sqrt(1 - t * t); return [q[0] + ((q[0] - o[0]) / l) * r * t, q[1] + ((q[1] - o[1]) / l) * r * t, q[2] + ((q[2] - o[2]) / l) * r * t, q[3] * w, q[4] * w]; }); if (end) rings.push(...extra); else rings.unshift(...extra.reverse());
    }
    const from = this.pos.length, top = new THREE.Color(color), low = new THREE.Color(belly ?? color), seed = this.r() * 9, c = new THREE.Color();
    const t = new THREE.Vector3(), s = new THREE.Vector3(), u = new THREE.Vector3(); const net = rings.map((q, i) => {
      const a = rings[Math.max(0, i - 1)], b = rings[Math.min(rings.length - 1, i + 1)]; t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); s.set(1, 0, 0); if (Math.abs(t.x) > 0.8) s.set(0, 0, 1); s.addScaledVector(t, -s.dot(t)).normalize(); u.crossVectors(t, s);
      return Array.from({ length: round }, (_, k) => { const g = ((k + 0.5) / round) * Math.PI * 2, x = Math.cos(g) * q[3], y = Math.sin(g) * q[4], p: V3 = [q[0] + s.x * x + u.x * y, q[1] + s.y * x + u.y * y, q[2] + s.z * x + u.z * y], side = Math.sin(g) + 0.48 + wave(p[0] * 1.6, p[1] * 1.6, p[2] * 1.6, seed + 3) * 0.12; c.copy(top).multiplyScalar(1 + wave(p[0], p[1], p[2], seed) * vary); return { p, c: c.clone(), side }; });
    });
    const sides: number[] = [], put = (...v: { p: V3; c: THREE.Color; side: number }[]) => { this.face(v); sides.push(...v.map((q) => q.side)); }, cap = (i: number, flip: boolean) => { const q = rings[i], mid = { p: q.slice(0, 3) as V3, c: net[i].reduce((a, b) => a.add(b.c), new THREE.Color(0, 0, 0)).multiplyScalar(1 / round), side: net[i].reduce((a, b) => a + b.side, 0) / round }; for (let k = 0; k < round; k++) { const j = (k + 1) % round; if (flip) put(mid, net[i][j], net[i][k]); else put(mid, net[i][k], net[i][j]); } };
    for (let i = 1; i < net.length; i++) for (let k = 0; k < round; k++) { const j = (k + 1) % round; put(net[i - 1][k], net[i - 1][j], net[i][j]); put(net[i - 1][k], net[i][j], net[i][k]); }
    if (flat) { this.skin(from); if (belly) this.cut(sides, low, 1); sides.length = 0; } const ends = this.pos.length; cap(0, true); cap(net.length - 1, false); this.skin(flat ? ends : from); return belly ? this.cut(sides, low, 1) : this;
  }
  /** Paints the last piece where `f`, one number for every corner, is below zero, and cuts the faces that the edge runs through. */
  private cut(f: ArrayLike<number>, c: THREE.Color, strength: number) {
    const { from } = this.skins.pop()!, pos = this.pos.splice(from), col = this.col.splice(from), ink = [c.r, c.g, c.b];
    const at = (i: number) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], col[i * 3], col[i * 3 + 1], col[i * 3 + 2]], put = (on: boolean, ...v: number[][]) => { for (const q of v) { this.pos.push(q[0], q[1], q[2]); for (let k = 0; k < 3; k++) this.col.push(on ? q[k + 3] + (ink[k] - q[k + 3]) * strength : q[k + 3]); } };
    for (let i = 0; i < f.length; i += 3) {
      const on = [f[i] < 0, f[i + 1] < 0, f[i + 2] < 0]; if (on[0] === on[1] && on[1] === on[2]) { put(on[0], at(i), at(i + 1), at(i + 2)); continue; }
      const k = on[0] === on[1] ? 2 : on[0] === on[2] ? 1 : 0, a = i + k, b = i + (k + 1) % 3, d = i + (k + 2) % 3, A = at(a), B = at(b), D = at(d), mid = (P: number[], Q: number[], p: number, q: number) => P.map((v, n) => v + (Q[n] - v) * (p / (p - q))), x = mid(A, B, f[a], f[b]), y = mid(A, D, f[a], f[d]);
      put(on[k], A, x, y); put(!on[k], x, B, D); put(!on[k], x, D, y);
    }
    return this.skin(from);
  }
  private face(v: { p: V3; c: THREE.Color }[]) { const at = this.col.length; this.tri(v[0].p, v[1].p, v[2].p, '#ffffff'); v.forEach((q, i) => q.c.toArray(this.col, at + i * 3)); }
  /** A round piece of any proportions. `square` above 1 makes it bulge towards the corners of its box. */
  private blob(w: number, h: number, d: number, detail: number, color: string, x: number, y: number, z: number, rot: Rot | undefined, square: number, rough: number, vary: number) {
    const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, seed = this.r() * 9, from = this.pos.length, bend = (v: number) => Math.sign(v) * Math.abs(v) ** (1 / square);
    for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), k = 1 + wave(a * 0.8, b * 0.8, c * 0.8, seed) * rough; p.setXYZ(i, bend(a) * w * k, bend(b) * h * k, bend(c) * d * k); }
    this.add(g, color, x, y, z, rot, 0); const c = new THREE.Color(color), n = (this.pos.length - from) / 3; for (let i = 0; i < n; i++) { const k = 1 + wave(this.pos[from + i * 3], this.pos[from + i * 3 + 1], this.pos[from + i * 3 + 2], seed) * vary; this.col[from + i * 3] = c.r * k; this.col[from + i * 3 + 1] = c.g * k; this.col[from + i * 3 + 2] = c.b * k; }
    return this.skin(from);
  }
  override ball(r: number, color: string, x = 0, y = 0, z = 0, _detail = 0, squash = 1, vary = 0.02) { return this.blob(r, r * squash, r, r < 0.02 ? 0 : r < 0.08 ? 1 : 2, color, x, y, z, undefined, 1, 0, vary); }
  override lump(r: number, color: string, x: number, y: number, z: number, rough = 0.1, _detail = 1, squash = 0.9, vary = 0.05) { return this.blob(r, r * squash, r, r < 0.1 ? 1 : r < 0.25 ? 3 : 4, color, x, y, z, undefined, 1, rough, vary); }
  /** Pads, toes, stripes and noses: a box with everything sharp rubbed off. For things made by people there is `crate`. */
  override box(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, rot?: Rot, vary = 0.02) { return this.blob(w / 2, h / 2, d / 2, Math.max(w, h, d) < 0.12 ? 1 : 2, color, x, y, z, rot, 1.55, 0, vary); }
  crate(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, rot?: Rot, vary = 0.05) { return super.box(w, h, d, color, x, y, z, rot, vary); }
  /** Ears, thorns and tufts: bellied sides that run into a blunt tip. */
  override cone(r: number, h: number, n: number, color: string, x = 0, y = 0, z = 0, rot?: Rot, vary = 0.04) {
    const from = this.pos.length; if (n < 4) { this.add(new THREE.ConeGeometry(r, h, 4), color, x, y, z, rot, vary); return this.skin(from); }
    const side = ([[0, 0], [0.9, 0], [1, 0.1], [0.84, 0.38], [0.52, 0.68], [0.2, 0.92], [0, 1]] as const).map(([a, b]) => new THREE.Vector2(a * r, (b - 0.5) * h)); this.add(new THREE.LatheGeometry(side, Math.max(7, n)), color, x, y, z, rot, vary); return this.skin(from);
  }
  /** A cloth over the back: an arch `reach` radians to each side, around a middle at height `y`, in stripes [from, to, colour] along z. */
  drape(y: number, w: number, h: number, reach: number, stripes: [number, number, string][]) {
    const at = (a: number, z: number) => { const out = 1 + 0.05 * Math.abs(a / reach) ** 3; return [Math.sin(a) * w * out, y + Math.cos(a) * h, z]; }; for (const [z0, z1, c] of stripes) { const from = this.pos.length; for (let i = 0; i < 18; i++) { const a = reach * (i / 9 - 1), b = reach * ((i + 1) / 9 - 1); this.quad(at(a, z1), at(b, z1), at(b, z0), at(a, z0), c); } this.skin(from); } return this;
  }
  /** Pushes the last piece out by `by` around a place, on both sides of the body when `x` is not zero: haunches, shoulders, cheeks. Less than zero makes a hollow. */
  swell(x: number, y: number, z: number, r: number, by: number) {
    const q = this.skins[this.skins.length - 1], n = this.light(q, this.pos), old = this.pos.slice(q.from); for (let i = 0; i < q.ids.length; i++) { const a = i * 3, k = q.ids[i] * 3; let f = 0; for (const s of x ? [-1, 1] : [1]) f += Math.exp(-2.2 * ((old[a] - s * x) ** 2 + (old[a + 1] - y) ** 2 + (old[a + 2] - z) ** 2) / (r * r)); f *= by; this.pos[q.from + a] += n[k] * f; this.pos[q.from + a + 1] += n[k + 1] * f; this.pos[q.from + a + 2] += n[k + 2] * f; } return this;
  }
  /** Paints the last piece around a place. The edge is sharp and a little uneven, like that of a patch in a coat. */
  dab(color: string, x: number, y: number, z: number, r: number, strength = 1) {
    const q = this.skins[this.skins.length - 1], seed = this.r() * 9, f = new Float32Array(q.ids.length); for (let i = 0; i < f.length; i++) { const a = q.from + i * 3, X = this.pos[a], Y = this.pos[a + 1], Z = this.pos[a + 2]; f[i] = Math.hypot(X - x, Y - y, Z - z) / r - 1 + wave(X * 1.4, Y * 1.4, Z * 1.4, seed) * 0.16; } return f.some((v) => v < 0) ? this.cut(f, new THREE.Color(color), strength) : this;
  }
  /** Curls and folds on the last piece. */
  curl(size: number, by: number) {
    const q = this.skins[this.skins.length - 1], n = this.light(q, this.pos); for (let i = 0; i < q.ids.length; i++) { const a = q.from + i * 3, k = q.ids[i] * 3, x = this.pos[a] / size, y = this.pos[a + 1] / size, z = this.pos[a + 2] / size, f = Math.abs(Math.sin(x * 3.1 + Math.sin(z * 2.3)) * Math.sin(y * 3.1 + Math.sin(x * 2.1)) + Math.sin(z * 3.1 + Math.sin(y * 1.9)) * 0.5), g = 0.8 + f * 0.24; this.col[a] *= g; this.col[a + 1] *= g; this.col[a + 2] *= g; this.pos[a] += n[k] * f * by; this.pos[a + 1] += n[k + 1] * f * by; this.pos[a + 2] += n[k + 2] * f * by; } return this;
  }
  override build() {
    const g = super.build(), n = g.attributes.normal.array, p = g.attributes.position.array, c = g.attributes.color.array; for (const q of this.skins) { const s = this.light(q, p); for (let i = 0; i < q.ids.length; i++) { const a = q.from + i * 3, k = q.ids[i] * 3; const x = s[k] + n[a] * FACET, y = s[k + 1] + n[a + 1] * FACET, z = s[k + 2] + n[a + 2] * FACET, l = Math.hypot(x, y, z) || 1; n[a] = x / l; n[a + 1] = y / l; n[a + 2] = z / l; const dim = 1 - SHADE * Math.max(0, 0.25 - s[k + 1]) / 1.25; c[a] *= dim; c[a + 1] *= dim; c[a + 2] *= dim; } } return g;
  }
}
