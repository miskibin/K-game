import * as THREE from 'three';
import type { P } from '../../../shared/types.ts';
import { WILD, wildGeo as geo, wildPart as part } from './beasts.ts';
import { crowd } from './crowd.ts';
import { Geo } from './geo.ts';
import { Pelt } from './pelt.ts';
import type { Woods } from './nature.ts';

/*
 * Small birds that sit in the trees. A group of people passing by, or a tree that falls, sends them up; they circle and settle
 * in another tree. They know only the people that the player sees as well.
 */
const TONES = [['#e4dfec', '#ffffff'], ['#d9b98c', '#f6ead2'], ['#a9b6cc', '#eef2f8'], ['#2b2735', '#4a4458']] as const, EACH = 6, REST = 60;
const trunk = (k: number) => new Pelt(41 + k).loft([[0, 0, -0.2, 0.05, 0.05], [0, 0, 0, 0.1, 0.11], [0, 0.05, 0.16, 0.085, 0.09], [0, 0.09, 0.25, 0.05, 0.05]], 7, TONES[k][0], TONES[k][1]).cone(0.03, 0.12, 4, k === 3 ? '#6a6676' : '#d8a03c', 0, 0.09, 0.32, [Math.PI / 2, 0, 0]).box(0.13, 0.02, 0.22, TONES[k][0], 0, 0.01, -0.3, [0.12, 0, 0]);
const wing = (k: number, s: number) => { const g = new Geo(44 + k), a = [0, 0, 0.12], b = [0, 0, -0.1], c = [s * 0.24, 0.01, -0.1], d = [s * 0.26, 0.01, 0.1], e = [s * 0.5, 0, -0.08]; for (const f of [0, 1]) { const q = f ? [b, a, d, c] : [a, b, c, d]; if ((s > 0) === !f) g.quad(q[0], q[1], q[2], q[3], TONES[k][f]); else g.quad(q[3], q[2], q[1], q[0], TONES[k][f]); if ((s > 0) === !f) g.tri(d, c, e, TONES[k][0], 0.8); else g.tri(d, e, c, TONES[k][0], 0.8); } return g; };
/** One bird: `fold` 1 with closed wings on a branch, 0 in the air. */
export class Bird {
  root = new THREE.Group(); readonly side = WILD; tint = 0; ring = null; plain = true as const; private wings: THREE.Object3D[]; private body: THREE.Object3D; private beat = Math.random() * 6; private fold = 1; private hop = Math.random() * 4;
  constructor(kind = 0, size = 1.9) { this.body = part(geo(`bird${kind}`, () => trunk(kind)), this.root, 0, 0.1, 0); this.wings = [-1, 1].map((s) => part(geo(`wing${kind}${s}`, () => wing(kind, s)), this.body, s * 0.06, 0.07, 0)); this.root.rotation.order = 'YXZ'; this.root.scale.setScalar(size); }
  show() { crowd.people.add(this); }
  hide() { crowd.people.delete(this); }
  /** `up` is the climb: birds flap hard on the way up and glide on the way down. */
  fly(dt: number, up: number) { this.fold += (0 - this.fold) * Math.min(1, dt * 10); this.beat += dt * (up > -0.8 ? 21 : 7); const a = Math.sin(this.beat) * (up > -0.8 ? 0.95 : 0.22) + 0.12; this.pose(a); this.body.rotation.x = -Math.max(-0.5, Math.min(0.7, up * 0.1)); this.body.position.y = 0.1 - Math.sin(this.beat) * 0.03; }
  /** Looks about, preens, and hops round now and then. */
  sit(dt: number, t: number) { this.fold += (1 - this.fold) * Math.min(1, dt * 8); if ((this.hop -= dt) < 0) { this.hop = 2 + Math.random() * 5; this.root.rotation.y += (Math.random() - 0.5) * 2.4; } this.pose(0.12); this.body.rotation.x = -0.35 + Math.max(0, Math.sin(t * 0.9 + this.beat)) ** 6 * 0.9; this.body.position.y = 0.12; }
  private pose(a: number) { this.wings.forEach((w, i) => { const s = i ? 1 : -1; w.rotation.z = s * (a * (1 - this.fold) - 1.25 * this.fold); w.rotation.y = s * 0.75 * this.fold; w.scale.setScalar(1 - 0.35 * this.fold); }); }
}
interface Flock { birds: { b: Bird; off: THREE.Vector3; late: number; a: number; from: THREE.Vector3 }[]; tree: number; top: THREE.Vector3; goal: THREE.Vector3; next: number; t: number; long: number; mid: THREE.Vector3; r: number; turn: number }
export class Birds {
  private flocks: Flock[] = []; private woods: Woods; private rest = new Map<number, number>(); private t = 0; private look = 0; /** Told when a flock takes off. */ onFlight: ((at: P) => void) | null = null;
  constructor(woods: Woods) { this.woods = woods; for (let k = 0; k < 5; k++) { const birds = Array.from({ length: EACH }, () => ({ b: new Bird(k % 3), off: new THREE.Vector3(), late: 0, a: 0, from: new THREE.Vector3() })); this.flocks.push({ birds, tree: -1, top: new THREE.Vector3(), goal: new THREE.Vector3(), next: -1, t: -1, long: 1, mid: new THREE.Vector3(), r: 9, turn: 1 }); } }
  dispose() { for (const f of this.flocks) for (const q of f.birds) q.b.hide(); }
  private settle(f: Flock, i: number) { f.tree = i; f.t = -1; const top = this.woods.top(i)!; f.top.copy(top); const w = Math.min(1.5, 0.5 + top.w * 0.35); f.birds.forEach((q, k) => { const a = (k / EACH) * 6.283 + i, d = k ? w * (0.45 + ((k * 7) % 5) * 0.12) : 0; q.off.set(Math.cos(a) * d, -d * 0.62, Math.sin(a) * d); q.b.root.position.copy(top).add(q.off); q.b.root.rotation.set(0, a * 3, 0); }); }
  /** A tree between two distances from a place, that no other flock sits in. */
  private find(p: P, from: number, to: number) { for (let n = 0; n < 60; n++) { const i = Math.floor(Math.random() * this.woods.count), q = this.woods.at(i); if (!q || !this.woods.stands(i) || this.flocks.some((f) => f.tree === i || f.next === i)) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d > from && d < to) return i; } return -1; }
  private rise(f: Flock, home = -1) {
    const next = home >= 0 ? home : this.find(f.top, 14, 60); if (next < 0) return false; this.rest.set(f.tree, this.t); f.next = next; f.goal.copy(this.woods.top(next)!); f.t = 0; f.long = 8 + Math.random() * 3; f.r = 7 + Math.random() * 4; f.turn = Math.random() < 0.5 ? 1 : -1; f.mid.lerpVectors(f.top, f.goal, 0.4);
    f.birds.forEach((q, k) => { q.from.copy(q.b.root.position); q.late = k * 0.07 + Math.random() * 0.12; q.a = (k / EACH) * 1.3 + Math.random() * 0.4; }); this.onFlight?.(f.top); return true;
  }
  /** A tree comes down: whoever sat close by leaves, and if nobody did, the nearest flock turns out to have been there. */
  startle(p: P) {
    const list = this.flocks.filter((f) => f.t < 0 && f.tree >= 0).sort((a, b) => Math.hypot(a.top.x - p.x, a.top.z - p.z) - Math.hypot(b.top.x - p.x, b.top.z - p.z)), f = list[0]; if (!f) return; if (Math.hypot(f.top.x - p.x, f.top.z - p.z) > 16) { if (f.birds[0].b.root.visible) return; const i = this.woods.near({ x: p.x, z: p.z }, new Set()); if (i < 0 || this.t - (this.rest.get(i) ?? -99) < REST) return; this.settle(f, i); } this.rise(f);
  }
  update(dt: number, folk: Iterable<P>, view: { x: number; z: number; d: number }, calm: boolean, on: boolean) {
    this.t += dt; const scan = (this.look -= dt) < 0; if (scan) this.look = 0.25; const people = scan ? [...folk].filter((p) => ((p as { fig?: { moving: number } }).fig?.moving ?? 0) > 0.5) : [], far = 60 + view.d;
    for (const f of this.flocks) {
      const d = f.tree < 0 ? Infinity : Math.hypot(f.top.x - view.x, f.top.z - view.z), show = on && view.d < 150 && d < far * 1.15 + 20;
      if (scan && f.t < 0) { if (f.tree < 0 || d > far + 45) { const i = this.find(view, Math.min(130, 30 + view.d * 0.75), far + 40); if (i >= 0) this.settle(f, i); } else if (!this.woods.stands(f.tree)) this.rise(f); else if (!calm && this.t - (this.rest.get(f.tree) ?? -99) > REST) { let n = 0; for (const p of people) if (Math.hypot(p.x - f.top.x, p.z - f.top.z) < 9 && ++n > 1) break; if (n > 1) this.rise(f); } }
      if (f.t >= 0) f.t += dt; let busy = false;
      for (const q of f.birds) {
        q.b.root.visible = show; if (f.t < 0) { if (show) q.b.sit(dt, this.t); continue; } const t = f.t - q.late, p = q.b.root.position; if (t < 0) { busy = true; continue; } const k = Math.min(1, t / f.long); if (k >= 1) { q.b.sit(dt, this.t); continue; } busy = true;
        // Up and out of the tree, one or two rounds above the wood, and down into the next one.
        const a = q.a + f.turn * k * (6.283 * 1.6) + Math.atan2(f.top.z - f.mid.z, f.top.x - f.mid.x), r = f.r * (0.8 + q.late * 0.8), out = Math.min(1, k / 0.22), home = Math.max(0, (k - 0.74) / 0.26), e1 = out * out * (3 - 2 * out), e2 = home * home * (3 - 2 * home), top = Math.max(f.top.y, f.goal.y) + 4.5;
        const x = f.mid.x + Math.cos(a) * r, z = f.mid.z + Math.sin(a) * r, y = top + Math.sin(t * 1.7 + q.a * 4) * 0.7 + q.late * 3, gx = f.goal.x + q.off.x, gy = f.goal.y + q.off.y, gz = f.goal.z + q.off.z, was = { x: p.x, y: p.y, z: p.z };
        p.set((q.from.x + (x - q.from.x) * e1) * (1 - e2) + gx * e2, (q.from.y + (y - q.from.y) * Math.min(1, out * 1.35)) * (1 - e2) + gy * e2, (q.from.z + (z - q.from.z) * e1) * (1 - e2) + gz * e2); const vx = p.x - was.x, vz = p.z - was.z, up = (p.y - was.y) / Math.max(dt, 0.001);
        if (Math.hypot(vx, vz) > 0.001) { const g = Math.atan2(vx, vz), e = Math.atan2(Math.sin(g - q.b.root.rotation.y), Math.cos(g - q.b.root.rotation.y)); q.b.root.rotation.y += e * Math.min(1, dt * 9); q.b.root.rotation.z = -Math.max(-0.7, Math.min(0.7, e * 2.2)); } q.b.fly(dt, up); if (k > 0.97) q.b.root.rotation.z *= 0.8;
      }
      if (f.t >= 0 && !busy) { f.tree = f.next; f.next = -1; f.top.copy(f.goal); f.t = -1; for (const q of f.birds) q.b.root.rotation.z = 0; if (!this.woods.stands(f.tree)) this.rise(f); }
    }
  }
  /** Birds are drawn with everybody else, so they are put on the list only once. */
  show() { for (const f of this.flocks) for (const q of f.birds) q.b.show(); }
}
