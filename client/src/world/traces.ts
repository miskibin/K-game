import * as THREE from 'three';
import { bank } from '../../../shared/map.ts';
import type { P } from '../../../shared/types.ts';
import { Bird } from './birds.ts';
import { C, Geo, duskify } from './geo.ts';
import { height } from './terrain.ts';

/*
 * What a fight leaves behind for two or three minutes: arrows in the ground, a shield or two, trampled grass, and at times a raven.
 * Everything comes from blows that the player was told about, so nothing shows a fight that nobody saw.
 */
const LIFE = 150, SPAN = 40;
interface Trace { p: P; t: number; life: number; m: THREE.Matrix4 }
class Heap {
  mesh: THREE.InstancedMesh; all: (Trace | null)[]; private next = 0; private dirty = true;
  constructor(g: THREE.BufferGeometry, m: THREE.Material, n: number) { this.mesh = new THREE.InstancedMesh(g, m, n); this.mesh.frustumCulled = false; this.all = Array(n).fill(null); }
  /** The oldest one makes room when there are too many. */
  add(p: P, m: THREE.Matrix4) { this.all[this.next] = { p: { x: p.x, z: p.z }, t: 0, life: LIFE + Math.random() * SPAN, m }; this.next = (this.next + 1) % this.all.length; this.dirty = true; }
  drop(i: number) { this.all[i] = null; this.dirty = true; }
  clear() { this.all.fill(null); this.dirty = true; }
  update(dt: number, lay: (q: Trace, k: number, o: THREE.Matrix4) => void) {
    let some = false; const o = new THREE.Matrix4(); this.all.forEach((q, i) => { if (q) { q.t += dt; if (q.t > q.life) { this.all[i] = null; this.dirty = true; } else { const near = q.t < 0.4 || q.t > q.life - 12; if (near) this.dirty = true; some = true; } } });
    this.mesh.visible = some; if (!this.dirty) return; this.dirty = false; this.all.forEach((q, i) => { if (!q) o.makeScale(0, 0, 0); else lay(q, Math.min(1, q.t / 0.15) * Math.min(1, (q.life - q.t) / 12), o); this.mesh.setMatrixAt(i, o); }); this.mesh.instanceMatrix.needsUpdate = true;
  }
}
const arrow = () => { const g = new Geo(61); g.cyl(0.03, 0.03, 1.3, 5, '#b08a5c', 0, 0.55, 0); for (let k = 0; k < 3; k++) g.at(0, 0, 0, k * 2.094, () => g.box(0.015, 0.3, 0.13, '#efe6d2', 0, 1.06, 0.07)); return g.build(); };
/** Bare wood and iron: a shield without the colour of a kingdom. */
const shield = () => { const g = new Geo(62); g.cyl(0.52, 0.52, 0.09, 12, '#8a6a4a', 0, 0, 0); for (const x of [-0.3, 0, 0.3]) g.box(0.03, 0.02, 0.9, '#5f4433', x, 0.05, 0); g.add(new THREE.TorusGeometry(0.51, 0.05, 5, 14).rotateX(Math.PI / 2), '#8b90a0', 0, 0, 0); g.ball(0.15, '#a9b0c0', 0, 0.06, 0, 1); g.box(0.1, 0.03, 0.42, C.timberDark, 0.18, 0.06, 0.1, [0, 0.7, 0]); return g.build(); };
/** Flat blades around bare earth. */
const trodden = () => { const g = new Geo(63), r = (i: number) => { const v = Math.sin(i * 127.1) * 43758.5; return v - Math.floor(v); }; for (let i = 0; i < 58; i++) { const a = r(i) * 6.283, d = Math.sqrt(r(i + 90)) * 1.35, b = a + 1.2 + r(i + 7) * 1.2, l = 0.34 + r(i + 40) * 0.34, x = Math.cos(a) * d, z = Math.sin(a) * d, w = 0.07, y = 0.05 + r(i + 3) * 0.05; g.tri([x - Math.sin(b) * w, y, z + Math.cos(b) * w], [x + Math.sin(b) * w, y, z - Math.cos(b) * w], [x + Math.cos(b) * l, y + 0.05, z + Math.sin(b) * l], i % 5 === 0 ? '#8f8650' : i % 3 ? '#61733a' : '#747d42'); } return g.build(); };
let soil: THREE.Texture | null = null;
/** A soft worn patch with a ragged edge. */
function mud() { if (soil) return soil; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!; for (let i = 0; i < 90; i++) { const a = i * 2.4, d = Math.sqrt(i / 90) * 40, px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d, r = 9 + (i * 7) % 11, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(255,255,255,0.2)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } soil = new THREE.CanvasTexture(c); return soil; }

export class Traces {
  group = new THREE.Group(); private arrows: Heap; private shields: Heap; private worn: Heap; private blades: Heap;
  private raven = new Bird(3, 2.5); private mood: { k: 'gone' | 'in' | 'on' | 'out'; t: number; at: P; from: THREE.Vector3; to: THREE.Vector3; hop: P } = { k: 'gone', t: 25, at: { x: 0, z: 0 }, from: new THREE.Vector3(), to: new THREE.Vector3(), hop: { x: 0, z: 0 } }; private t = 0; onCaw: ((at: P) => void) | null = null;
  /** Is a building standing there? Then its floor is clean. */ built: (p: P) => boolean = () => false; private sweep = 0;
  constructor() {
    const mat = duskify(new THREE.MeshLambertMaterial({ vertexColors: true })), flat = duskify(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    this.arrows = new Heap(arrow(), mat, 40); this.shields = new Heap(shield(), mat, 10); this.blades = new Heap(trodden(), flat, 16);
    this.worn = new Heap(new THREE.PlaneGeometry(3.6, 3.6).rotateX(-Math.PI / 2), duskify(new THREE.MeshLambertMaterial({ color: '#6b5a3a', map: mud(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })), 16); this.worn.mesh.renderOrder = 1;
    this.arrows.mesh.castShadow = this.shields.mesh.castShadow = true; this.group.add(this.arrows.mesh, this.shields.mesh, this.worn.mesh, this.blades.mesh); this.raven.root.visible = false; this.raven.show();
  }
  dispose() { this.raven.hide(); }
  clear() { for (const h of [this.arrows, this.shields, this.worn, this.blades]) h.clear(); this.mood.k = 'gone'; this.mood.t = 25; this.raven.root.visible = false; }
  private ok(p: P) { return bank(p) > 0.6 && !this.built(p); }
  private slope(p: P) { const e = 0.7, n = new THREE.Vector3(height(p.x - e, p.z) - height(p.x + e, p.z), e * 2, height(p.x, p.z - e) - height(p.x, p.z + e)).normalize(); return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); }
  /** An arrow flew from one place to another; some of them stay in the ground next to the target. */
  shot(from: P, to: P) {
    if (Math.random() > 0.4) return; const a = Math.atan2(to.x - from.x, to.z - from.z), s = (Math.random() - 0.5) * 2.4, f = 0.3 + Math.random() * 1.5, p = { x: to.x + Math.sin(a) * f + Math.cos(a) * s, z: to.z + Math.cos(a) * f - Math.sin(a) * s }; if (!this.ok(p)) return;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.62 - Math.random() * 0.35, a + (Math.random() - 0.5) * 0.3, 0, 'YXZ')); this.arrows.add(p, new THREE.Matrix4().compose(new THREE.Vector3(p.x, height(p.x, p.z) - 0.12, p.z), q, new THREE.Vector3(1.15, 1.15, 1.15)));
  }
  /** Feet wear the grass out where people struggle. */
  tread(p: P) { if (!this.ok(p) || this.worn.all.some((q) => q && Math.hypot(q.p.x - p.x, q.p.z - p.z) < 2.6)) return; const m = new THREE.Matrix4().compose(new THREE.Vector3(p.x, height(p.x, p.z) + 0.07, p.z), this.slope(p).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.283)), new THREE.Vector3(1, 1, 1).multiplyScalar(0.85 + Math.random() * 0.4)); this.worn.add(p, m); this.blades.add(p, m.clone()); }
  /** Somebody fell here. */
  fell(at: P, knight: boolean) { this.tread(at); if (!knight || Math.random() > 0.55) return; const p = { x: at.x + (Math.random() - 0.5) * 2.4, z: at.z + (Math.random() - 0.5) * 2.4 }; if (!this.ok(p)) return; const lean = new THREE.Quaternion().setFromEuler(new THREE.Euler((Math.random() - 0.5) * 0.5, Math.random() * 6.283, (Math.random() - 0.5) * 0.5)); this.shields.add(p, new THREE.Matrix4().compose(new THREE.Vector3(p.x, height(p.x, p.z) + 0.12, p.z), this.slope(p).multiply(lean), new THREE.Vector3(1.25, 1.25, 1.25))); }
  /** How many of them lie around a place. */
  around(p: P, r = 9) { let n = 0; for (const h of [this.arrows, this.shields, this.worn]) for (const q of h.all) if (q && Math.hypot(q.p.x - p.x, q.p.z - p.z) < r) n++; return n; }
  private leave() { const m = this.mood, p = this.raven.root.position, a = Math.random() * 6.283; m.k = 'out'; m.t = 0; m.from.copy(p); m.to.set(p.x + Math.cos(a) * 46, p.y + 26, p.z + Math.sin(a) * 30 - 16); this.onCaw?.({ x: p.x, z: p.z }); }
  update(dt: number, folk: Iterable<P>, view: { x: number; z: number; d: number }, calm: boolean, on: boolean) {
    this.t += dt; const sink = (y: number) => (q: Trace, k: number, o: THREE.Matrix4) => { o.copy(q.m); o.elements[13] -= (1 - k) * y; }, shrink = (q: Trace, k: number, o: THREE.Matrix4) => { o.copy(q.m).scale(new THREE.Vector3(k, k, k)); };
    this.group.visible = view.d < 190; if ((this.sweep -= dt) < 0) { this.sweep = 1; for (const h of [this.arrows, this.shields, this.worn, this.blades]) h.all.forEach((q, i) => { if (q && this.built(q.p)) h.drop(i); }); }
    this.arrows.update(dt, sink(1.2)); this.shields.update(dt, sink(0.6)); this.worn.update(dt, shrink); this.blades.update(dt, shrink);
    const m = this.mood, r = this.raven.root; m.t += m.k === 'gone' ? -dt : dt; const near = (d: number) => { for (const f of folk) if (Math.hypot(f.x - r.position.x, f.z - r.position.z) < d) return true; return false; };
    if (m.k === 'gone') {
      r.visible = false; if (m.t > 0) return; m.t = 6; if (calm || !on || view.d > 110) return; const list = this.worn.all.filter((q): q is Trace => !!q && q.t > 6 && Math.hypot(q.p.x - view.x, q.p.z - view.z) < 12 + view.d * 0.4 && this.around(q.p) >= 3); if (!list.length || Math.random() < 0.4) return;
      const q = list[Math.floor(Math.random() * list.length)]; m.at = q.p; r.position.set(q.p.x, 0, q.p.z); if (near(9)) return; const a = Math.random() * 6.283; m.to.set(q.p.x, height(q.p.x, q.p.z), q.p.z); m.from.set(q.p.x + Math.cos(a) * 40, m.to.y + 24, q.p.z + Math.sin(a) * 26 - 14); m.k = 'in'; m.t = 0; r.position.copy(m.from); return;
    }
    r.visible = on; if ((calm || !on || near(5.5)) && m.k !== 'out') this.leave();
    if (m.k === 'in' || m.k === 'out') { const long = m.k === 'in' ? 3.6 : 3.2, k = Math.min(1, m.t / long), e = m.k === 'in' ? 1 - (1 - k) ** 2 : k * k * 0.75 + k * 0.25, y0 = r.position.y; r.position.lerpVectors(m.from, m.to, e); if (m.k === 'in') r.position.y += Math.sin(k * Math.PI) * 1.6; r.rotation.y = Math.atan2(m.to.x - m.from.x, m.to.z - m.from.z); r.rotation.z = 0; this.raven.fly(dt, (r.position.y - y0) / Math.max(0.001, dt)); if (k >= 1) { if (m.k === 'in') { m.k = 'on'; m.t = 0; m.hop = { ...m.at }; this.onCaw?.(m.at); } else { m.k = 'gone'; m.t = 40 + Math.random() * 40; } } return; }
    // On the ground: hops from one thing to the next and pecks at it.
    const n = Math.floor(m.t / 2.6), h = m.hop; if (n !== Math.floor((m.t - dt) / 2.6)) { const a = Math.random() * 6.283; m.hop = { x: m.at.x + Math.cos(a) * 1.5, z: m.at.z + Math.sin(a) * 1.5 }; r.rotation.y = Math.atan2(m.hop.x - r.position.x, m.hop.z - r.position.z); } const dx = h.x - r.position.x, dz = h.z - r.position.z, d = Math.hypot(dx, dz), s = Math.min(d, dt * 2); if (d > 0.02) { r.position.x += (dx / d) * s; r.position.z += (dz / d) * s; } r.position.y = height(r.position.x, r.position.z) + 0.1 + (d > 0.05 ? Math.abs(Math.sin(m.t * 11)) * 0.3 : 0); this.raven.sit(dt, this.t * 2.4); if (m.t > 32) this.leave();
  }
}
