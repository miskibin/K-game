import { H, W } from './map.ts';
import type { P } from './types.ts';

/** Broad phase only. A 42 m soldier sight circle spans at most 4 × 4
 * squares at this size. Partially covered squares still test the exact radius. */
const Q = 36;
/**
 * Circles of sight, sorted into squares, so that asking about a place only looks at the circles that reach it.
 * The answer is the same as from a walk over the whole list.
 */
export class Sight {
  private n = 0; private at = new Float64Array(192);
  private firstRadius = 0;
  private wide = 0; private high = 0;
  /** For each square: the first link of its circles, or `ALL` where one circle covers the whole square. */
  private head = new Int32Array(0); private next = new Int32Array(1024); private who = new Int32Array(1024); private links = 0;
  /** Is it up to date? */
  fresh = false;

  /** Forgets everything. The land may have changed since. */
  clear() {
    const w = Math.ceil(W / Q) + 2, h = Math.ceil(H / Q) + 2; if (w !== this.wide || h !== this.high) { this.wide = w; this.high = h; this.head = new Int32Array(w * h); }
    this.head.fill(NONE); this.links = this.n = 0; this.fresh = true;
  }
  /** Adds a circle of radius `r`. */
  add(x: number, z: number, r: number) {
    // Home is inserted first. Most town workers and buildings add no new sight.
    if (!this.n) this.firstRadius = r;
    else if (r >= 0 && r < this.firstRadius) {
      const gap = this.firstRadius - r, dx = x - this.at[0], dz = z - this.at[1];
      if (dx * dx + dz * dz < gap * gap) return;
    }
    if (this.at.length < this.n + 3) { const a = new Float64Array(this.at.length * 2); a.set(this.at); this.at = a; }
    const i = this.n, r2 = r ** 2; this.at[i] = x; this.at[i + 1] = z; this.at[i + 2] = r2; this.n += 3;
    const a = this.col(x - r), b = this.col(x + r), c = this.row(z - r), d = this.row(z + r);
    for (let v = c; v <= d; v++) {
      const dz = z - ((v - 1) * Q - H / 2), fz = dz >= Q / 2 ? dz : dz - Q;
      const row = v * this.wide, inner = v > 0 && v < this.high - 1;
      for (let u = a; u <= b; u++) {
        const s = row + u; if (this.head[s] === ALL) continue;
        // The outermost squares stand for everything beyond the edge as well.
        if (inner && u > 0 && u < this.wide - 1) {
          const dx = x - ((u - 1) * Q - W / 2), fx = dx >= Q / 2 ? dx : dx - Q;
          if (fx * fx + fz * fz < r2) { this.head[s] = ALL; continue; }
        }
        if (this.links === this.next.length) { const p = new Int32Array(this.links * 2), q = new Int32Array(this.links * 2); p.set(this.next); q.set(this.who); this.next = p; this.who = q; }
        this.next[this.links] = this.head[s]; this.who[this.links] = i; this.head[s] = this.links++;
      }
    }
  }
  has(p: P): boolean {
    let k = this.head[this.row(p.z) * this.wide + this.col(p.x)]; if (k === ALL) return true;
    for (; k !== NONE; k = this.next[k]) { const i = this.who[k], x = this.at[i] - p.x, z = this.at[i + 1] - p.z; if (x * x + z * z < this.at[i + 2]) return true; }
    return false;
  }
  private col(x: number) { return Math.max(0, Math.min(this.wide - 1, Math.floor((x + W / 2) / Q) + 1)); }
  private row(z: number) { return Math.max(0, Math.min(this.high - 1, Math.floor((z + H / 2) / Q) + 1)); }
}
const NONE = -1, ALL = -2;
