import { buildingMaterial } from './fractures.ts';
import * as THREE from 'three';
import type { Side } from '../../../shared/types.ts';
import { coarse } from './coarse.ts';

/** Beasts, scenery and villagers belong to nobody. The number leaves room for every side. */
export const WILD = 4 as unknown as Side;
/** Room for so many of one shape at first; it doubles when it runs out. */
const CAP = 128;
/** How coarse shadows and silhouettes are, and people so far away that this is about one pixel. In metres. */
const ROUGH = 0.13, FINE = 0.065;
/** With more than `MANY` people in the picture, seen from farther than `NEAR` metres, outlines get rougher still (`STUB`), and whatever is smaller than `BIT` metres across has none. */
const MANY = 55, NEAR = 45, STUB = 0.2, BIT = 0.84;
/** Which of the three shapes fits when a metre takes `dots` pixels: `was` keeps it from flickering between two. */
const fit = (dots: number, was: number, slack = 1) => { const px = (cell: number, k: number) => dots * cell < (was >= k ? 1.4 : 1.25) * slack; return px(ROUGH, 2) ? 2 : px(FINE, 1) ? 1 : 0; };
interface Part { m: THREE.InstancedMesh; ghost: THREE.InstancedMesh | null; n: number; tints: Float32Array; dirty: boolean; shapes: THREE.BufferGeometry[]; /** Too small to miss in a crowd. */ bit: boolean }
interface Batch { shapes: THREE.BufferGeometry[]; parts: Part[] }

/** Keep the depth buffer and the post-process alpha channel intact as the recruits fade. */
export const drillVisibility = (distance: number) => 1 - THREE.MathUtils.smoothstep(distance, 120, 195);
const visibility = { value: 1 };
function fading(mat: THREE.Material) {
  const base = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + '-drill';
  mat.onBeforeCompile = (shader, renderer) => {
    base.call(mat, shader, renderer);
    shader.uniforms.uDrill = visibility;
    // The same screen-door coverage for each layer of a figure, including its shadow.
    shader.fragmentShader = 'uniform float uDrill;\n' + shader.fragmentShader.replace('#include <clipping_planes_fragment>', `
      #include <clipping_planes_fragment>
      if (uDrill < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uDrill) discard;`);
  };
  return mat;
}
/**
 * Draws everybody at once. A figure is a skeleton of plain objects; each frame the visible parts are sorted into
 * instanced meshes by shape, so forty people cost about as many draw calls as three did before.
 */
class Crowd {
  group = new THREE.Group();
  readonly people = new Set<{ root: THREE.Object3D; side: Side; tint: number; damage?: number; ring: { size: number; color: THREE.Color; on?: boolean } | null; plain?: boolean; recruit?: boolean; poseDirty?: boolean }>();
  private sets = new Map<THREE.BufferGeometry, Batch>(); private parts: Part[] = []; private level = 0; private mats: THREE.Material[] = []; private ghosts: THREE.Material[] = [];
  private rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.98, 1.2, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }), 600);
  private c = new THREE.Color(); private m = new THREE.Matrix4();
  private trainees: THREE.Material[] = [];
  private depth = fading(new THREE.MeshDepthMaterial());
  setup(mats: THREE.Material[], ghosts: THREE.Material[]) {
    this.mats = mats; this.ghosts = ghosts;
    this.trainees = mats.map((m) => {
      const copy = m.clone();
      copy.onBeforeCompile = m.onBeforeCompile; copy.customProgramCacheKey = m.customProgramCacheKey;
      return fading(copy);
    });
    this.group.matrixAutoUpdate = this.rings.matrixAutoUpdate = false;
    this.rings.frustumCulled = false; this.rings.renderOrder = 2; this.rings.count = 0; this.group.add(this.rings);
  }
  /** Each source shape owns its simplified meshes, shared by every side and pass. */
  clear() {
    for (const q of this.parts) {
      this.group.remove(q.m); q.m.dispose();
      if (q.ghost) { this.group.remove(q.ghost); q.ghost.dispose(); }
    }
    for (const { shapes } of this.sets.values()) for (const g of shapes.slice(1)) g.dispose();
    this.sets.clear(); this.parts = [];
  }
  private create(geo: THREE.BufferGeometry): Part {
    let batch = this.sets.get(geo);
    const outline = !batch && !this.plain ? new THREE.BufferGeometry() : undefined;
    if (!batch) {
      batch = { shapes: [geo, coarse(geo, FINE), coarse(geo, ROUGH, false, outline)], parts: [] }; geo.computeBoundingSphere();
      this.sets.set(geo, batch);
    }
    const { shapes } = batch, side = this.side, plain = this.plain;
    // Buildings, indoor workers and trainees never request a silhouette.
    // A worker can introduce a shape before a soldier first needs its outline.
    if (!plain && !shapes[3]) shapes.push(outline ?? coarse(geo, ROUGH, true), coarse(geo, STUB, true));
    const m = new THREE.InstancedMesh(shapes[this.level], geo.userData.structure ? buildingMaterial() : this.recruit ? this.trainees[side] : this.mats[side], CAP);
    if (this.recruit) m.customDepthMaterial = this.depth;
    m.frustumCulled = m.matrixAutoUpdate = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.receiveShadow = plain; m.renderOrder = plain ? 0 : 3;
    // The silhouette stands in for the shadow as well: both need the outline only.
    const ghost = plain ? null : new THREE.InstancedMesh(shapes[this.packed ? 4 : 3], this.ghosts[side], CAP);
    if (ghost) { ghost.frustumCulled = ghost.matrixAutoUpdate = false; ghost.castShadow = true; ghost.renderOrder = 1; ghost.instanceMatrix = m.instanceMatrix; }
    m.setColorAt(0, this.c); this.group.add(m); if (ghost) this.group.add(ghost);
    const q = { m, ghost, n: 0, tints: new Float32Array(CAP).fill(-1), dirty: true, shapes, bit: geo.boundingSphere!.radius * 2 < BIT };
    batch.parts[this.slot] = q; this.parts.push(q); return q;
  }
  private grow(q: Part) {
    const n = q.tints.length * 2, at = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16), tone = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3), tints = new Float32Array(n).fill(-1); at.setUsage(THREE.DynamicDrawUsage);
    at.array.set(q.m.instanceMatrix.array); tone.array.set(q.m.instanceColor!.array); tints.set(q.tints); q.m.dispose(); q.ghost?.dispose(); q.m.instanceMatrix = at; q.m.instanceColor = tone; if (q.ghost) q.ghost.instanceMatrix = at; q.tints = tints; q.dirty = true;
  }
  private tiny = false; private side: Side = WILD; private plain = false; private recruit = false; private slot = 0; private tint = 0;
  /** Puts one part and all that hangs on it into place. What is hidden costs nothing. */
  private visit(o: THREE.Object3D, up: THREE.Matrix4 | null, poseChanged: boolean) {
    if (!o.visible || (this.tiny && o.userData.small)) return;
    if (poseChanged) {
      o.matrix.compose(o.position, o.quaternion, o.scale);
      if (up) o.matrixWorld.multiplyMatrices(up, o.matrix); else o.matrixWorld.copy(o.matrix);
    }
    const g = o.userData.geo as THREE.BufferGeometry | undefined;
    if (g) this.submit(g, o.matrixWorld);
    for (let i = 0; i < o.children.length; i++) this.visit(o.children[i], o.matrixWorld, poseChanged);
  }
  private submit(g: THREE.BufferGeometry, world: THREE.Matrix4) {
    const q = this.sets.get(g)?.parts[this.slot] ?? this.create(g);
    if (q.n === q.tints.length) this.grow(q);
    const i = q.n++, t = this.tint;
    world.toArray(q.m.instanceMatrix.array, i * 16);
    if (q.tints[i] !== t) {
      const tone = q.m.instanceColor!.array;
      q.tints[i] = t; tone[i * 3] = g.userData.structure ? t : this.c.r; tone[i * 3 + 1] = this.c.g; tone[i * 3 + 2] = this.c.b; q.dirty = true;
    }
  }
  /** People in the last picture, and whether they are so many that details no longer count. */
  private seen = 0; packed = false;
  private frustum = new THREE.Frustum(); private ball = new THREE.Sphere();
  /** People far outside the picture cost nothing; the margin leaves room for their shadows. `dots` is how many pixels a metre takes. */
  draw(cam: THREE.Camera, d = 0, dots = 99) {
    visibility.value = drillVisibility(d);
    const packed = d > NEAR && this.seen > (this.packed ? MANY - 10 : MANY); if (packed !== this.packed) { this.packed = packed; for (const q of this.parts) if (q.ghost) q.ghost.geometry = q.shapes[packed ? 4 : 3]; } this.seen = 0;
    const tiny = (this.tiny = d > 210), level = fit(dots, this.level, packed ? 1.5 : 1); if (level !== this.level) { this.level = level; for (const q of this.parts) q.m.geometry = q.shapes[level]; }
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const q of this.parts) { q.n = 0; q.dirty = false; } let rings = 0;
    for (const p of this.people) {
      if (!p.root.visible) continue; this.ball.center.copy(p.root.position); this.ball.radius = 11; if (!this.frustum.intersectsSphere(this.ball)) continue; this.seen++;
      // Only building hulls read damage. Their animated parts retain the ordinary tint.
      const t = p.tint;
      this.tint = p.damage ?? t;
      this.c.setRGB(1 + t * 0.5, 1 - t * 0.35, 1 - t * 0.4); this.side = p.side; this.recruit = !!p.recruit; this.plain = this.recruit || !!p.plain;
      this.slot = p.side * 3 + (this.recruit ? 2 : this.plain ? 1 : 0);
      // A distant actor can still move between poses. Reuse world matrices only while stationary.
      const pos = p.root.position, last = p.root.matrixWorld.elements;
      this.visit(p.root, null, p.poseDirty !== false || last[12] !== pos.x || last[13] !== pos.y || last[14] !== pos.z);
      // Tiny figures skip some children, so their cached pose is incomplete.
      if (p.poseDirty !== undefined) p.poseDirty = tiny;
      if (p.ring?.on && rings < 600) { const e = p.root.position; this.m.makeScale(p.ring.size, 1, p.ring.size).setPosition(e.x, e.y + 0.14, e.z); this.rings.setMatrixAt(rings, this.m); this.rings.setColorAt(rings, p.ring.color); rings++; }
    }
    for (const q of this.parts) { q.m.visible = q.n > 0; q.m.count = q.n; q.m.castShadow = !q.ghost || tiny; if (q.ghost) { q.ghost.visible = q.n > 0 && !tiny && !(packed && q.bit); q.ghost.count = q.n; } if (q.n) { const c = q.m.instanceColor!; q.m.instanceMatrix.clearUpdateRanges(); q.m.instanceMatrix.addUpdateRange(0, q.n * 16); q.m.instanceMatrix.needsUpdate = true; if (q.dirty) { c.clearUpdateRanges(); c.addUpdateRange(0, q.n * 3); c.needsUpdate = true; } } }
    this.rings.count = rings; this.rings.instanceMatrix.needsUpdate = true; if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
  }
}
export const crowd = new Crowd();
