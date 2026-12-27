import * as THREE from 'three';
import { biomeAt } from '../../../shared/map.ts';
import { U, duskify } from './geo.ts';
import { height } from './terrain.ts';

/*
 * Gusts of wind. A gust is a front that crosses the picture: grass, grain and treetops bow in it, banners stretch, and a few
 * leaves run after it. The same shape is known to the shaders (`uGust`: direction, place of the front, strength) and to `gustAt`.
 */
const SPEED = 17, near = (a: number, b: number, x: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
/** How hard it blows here now, from 0 to 1. */
export function gustAt(x: number, z: number): number { const g = U.uGust.value; if (g.w <= 0) return 0; const s = x * g.x + z * g.y - g.z; return g.w * (1 - near(-5, 5, s)) * near(-38, -9, s); }
/** Leaves by season: what a gust can pick up in each land. */
const LOOSE: Record<string, string[]> = { meadow: ['#8fa05c', '#c9b04a', '#b98a3f'], autumn: ['#d98a3a', '#c8602e', '#e0b04a'], blossom: ['#f3b6d2', '#ffd9e8', '#8fa966'], snow: ['#ffffff', '#e6f0fa', '#ffffff'], desert: ['#e6cd92', '#d8b36a', '#c9a662'], swamp: ['#7f9450', '#5f7a44', '#a08a4a'], heath: ['#b58aa8', '#c58ad0', '#8d8a5e'] };
const N = 60;
interface Leaf { p: THREE.Vector3; v: number; t: number; life: number; k: number; s: number }
export class Breeze {
  mesh: THREE.InstancedMesh; private leaves: Leaf[] = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: 0, t: 9, life: 1, k: Math.random() * 9, s: 1 })); private wait = 6; private run = 0; private end = 0; private o = new THREE.Object3D(); private c = new THREE.Color(); private due = 0; private awake = false;
  /** Told when a gust sets off. */ onGust: (() => void) | null = null;
  constructor() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.16, -0.075, 0.02, 0, 0, -0.02, -0.15, 0, 0, 0.16, 0, -0.02, -0.15, 0.075, 0.02, 0], 3)); g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, duskify(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })), N); this.mesh.frustumCulled = false; for (let i = 0; i < N; i++) this.mesh.setColorAt(i, this.c.set('#c9b04a')); this.mesh.visible = false; U.uGust.value.set(1, 0, 0, 0);
  }
  /** Starts one at once, for the gallery and for scenes that need it. */
  blow() { this.wait = 0; }
  /** `calm` holds new gusts back while people fight. */
  update(dt: number, view: { x: number; z: number; d: number }, calm: boolean, rich: boolean) {
    const g = U.uGust.value; if (g.w <= 0) { if (!calm) this.wait -= dt; if (this.wait <= 0) { const a = (Math.random() - 0.5) * 1.1, half = 46 + view.d * 0.72, at = view.x * Math.cos(a) + view.z * Math.sin(a); g.set(Math.cos(a), Math.sin(a), at - half, 0.001); this.end = at + half + 40; this.run = 0; this.due = 0; this.onGust?.(); } }
    else { this.run += dt; g.z += SPEED * dt; g.w = Math.min(1, this.run * 1.6) * Math.min(1, Math.max(0, (this.end - g.z) / 26)) || 0; if (g.z >= this.end) { g.w = 0; this.wait = 12 + Math.random() * 8; } }
    const show = rich && view.d < 120; if (g.w > 0.3 && show && (this.due -= dt) < 0) { this.due = 0.035; const q = this.leaves.find((l) => l.t >= l.life); if (q) { const side = (Math.random() - 0.5) * (24 + view.d * 1.1), back = g.z - Math.random() * 14, x = back * g.x - (side - view.x * g.y + view.z * g.x) * g.y, z = back * g.y + (side - view.x * g.y + view.z * g.x) * g.x; if (Math.hypot(x - view.x, z - view.z) < 20 + view.d) { q.p.set(x, height(x, z) + 0.2 + Math.random() * 1.6, z); q.t = 0; q.life = 2.2 + Math.random() * 1.8; q.v = 6 + Math.random() * 5; q.s = 0.9 + Math.random() * 0.8; const all = LOOSE[biomeAt({ x, z })]; this.mesh.setColorAt(this.leaves.indexOf(q), this.c.set(all[Math.floor(Math.random() * all.length)])); this.mesh.instanceColor!.needsUpdate = true; this.awake = true; } } }
    this.mesh.visible = this.awake && show; if (!this.awake) return; this.awake = false;
    this.leaves.forEach((q, i) => { q.t += dt; const o = this.o; if (q.t >= q.life) o.scale.setScalar(0); else { this.awake = true; const f = q.t / q.life, w = q.t * 5 + q.k, v = q.v * (1 - f * 0.75); q.p.x += (g.x * v - g.y * Math.sin(w) * 2.2) * dt; q.p.z += (g.y * v + g.x * Math.sin(w) * 2.2) * dt; const low = height(q.p.x, q.p.z) + 0.12; q.p.y = Math.max(low, q.p.y + (Math.cos(w * 0.8) * 2.1 + 1.1 - f * 3.4) * dt); o.position.copy(q.p); o.rotation.set(w * 1.3, w * 0.7, Math.sin(w) * 1.2); o.scale.setScalar(q.s * 1.9 * Math.min(1, q.t * 6, (1 - f) * 5)); } o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); }); this.mesh.instanceMatrix.needsUpdate = true;
  }
}
