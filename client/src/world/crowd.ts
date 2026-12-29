import { U } from './geo.ts';
import { fireBatch } from './fire.ts';
import { uploadPrefix } from './upload.ts';
import { buildingMaterial } from './fractures.ts';
import * as THREE from 'three';
import type { Side } from '../../../shared/types.ts';
import { coarse } from './coarse.ts';

/** Beasts, scenery and villagers belong to nobody. The number leaves room for every side. */
export const WILD = 4 as unknown as Side;
/** Room for so many of one shape at first; it doubles when it runs out. And the room for all shapes together. */
const CAP = 4, ROOM = 4096;
/** Every shape in its grades: as built, finer, coarser, and two bare outlines that only soldiers need. */
const GRADES = 5;
/** How coarse shadows and silhouettes are, and people so far away that this is about one pixel. In metres. */
const ROUGH = 0.13, FINE = 0.065;
/** With more than `MANY` people in the picture, seen from farther than `NEAR` metres, outlines get rougher still (`STUB`), and whatever is smaller than `BIT` metres across has none. */
const MANY = 55, NEAR = 45, STUB = 0.2, BIT = 0.84;
/** Which of the three shapes fits when a metre takes `dots` pixels: `was` keeps it from flickering between two. */
const fit = (dots: number, was: number, slack = 1) => { const px = (cell: number, k: number) => dots * cell < (was >= k ? 1.4 : 1.25) * slack; return px(ROUGH, 2) ? 2 : px(FINE, 1) ? 1 : 0; };
interface Part { fire?: ReturnType<typeof fireBatch>; m: THREE.InstancedMesh; ghost: THREE.InstancedMesh | null; n: number; /** Its place among all that move, and the room it has there. */ at: number; room: number; tints: Float32Array; batch: Batch; /** Too small to miss in a crowd. */ bit: boolean }
interface Batch { shapes: (THREE.BufferGeometry | undefined)[]; parts: Part[] }
/** Simpler shapes are worked out when they are first needed, or a few at a time in quiet moments: a new kind of house must not stop the picture. */
const grade = (b: Batch, k: number) => (b.shapes[k] ??= k === 1 ? coarse(b.shapes[0]!, FINE) : k === 2 ? coarse(b.shapes[0]!, ROUGH) : coarse(b.shapes[0]!, k === 3 ? ROUGH : STUB, true));

/** Local poses are affine. Keep the same product order as Matrix4, skipping
 * the constant bottom row and the fourth term of the three basis vectors. */
function place(world: THREE.Matrix4, parent: THREE.Matrix4, local: THREE.Matrix4) {
  const a = parent.elements, b = local.elements, m = world.elements;
  for (let i = 0; i < 12; i += 4) {
    const x = b[i], y = b[i + 1], z = b[i + 2];
    m[i] = a[0]*x + a[4]*y + a[8]*z;
    m[i + 1] = a[1]*x + a[5]*y + a[9]*z;
    m[i + 2] = a[2]*x + a[6]*y + a[10]*z;
  }
  const x = b[12], y = b[13], z = b[14];
  m[12] = a[0]*x + a[4]*y + a[8]*z + a[12];
  m[13] = a[1]*x + a[5]*y + a[9]*z + a[13];
  m[14] = a[2]*x + a[6]*y + a[10]*z + a[14];
  m[3] = m[7] = m[11] = 0; m[15] = 1;
}

/** Takes a mesh and the lists it reads off the graphics card. Its own `dispose` expects lists that belong to nobody else. */
const drop = (m: THREE.InstancedMesh) => m.dispatchEvent({ type: 'dispose' });
/** Only the order of drawing asks how far away a batch lies, and here people of one batch stand everywhere. */
const EVERYWHERE = new THREE.Sphere(new THREE.Vector3(), 1e4);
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
  setup(mats: THREE.Material[], ghosts: THREE.Material[]) {
    this.mats = mats; this.ghosts = ghosts;
    this.group.matrixAutoUpdate = this.rings.matrixAutoUpdate = false;
    this.rings.frustumCulled = false; this.rings.renderOrder = 2; this.rings.count = 0; this.group.add(this.rings);
  }
  /** Each source shape owns its simplified meshes, shared by every side and pass. */
  clear() {
    for (const q of this.parts) {
      this.group.remove(q.m); drop(q.m);
      if (q.fire) { q.fire.geometry.dispose(); q.fire.material.dispose(); drop(q.fire); }
      if (q.ghost) { this.group.remove(q.ghost); drop(q.ghost); }
    }
    for (const { shapes } of this.sets.values()) for (const g of shapes.slice(1)) g?.dispose(); this.idle = []; this.room(ROOM); this.used = 0;
    for (const g of this.outlines.values()) g.dispose(); this.outlines.clear();
    this.sets.clear(); this.parts = [];
  }
  private create(geo: THREE.BufferGeometry): Part {
    let batch = this.sets.get(geo);
    if (!batch) {
      batch = { shapes: [geo], parts: [] }; geo.computeBoundingSphere(); this.idle.push(batch);
      this.sets.set(geo, batch);
    }
    const side = this.side, plain = this.plain;
    const m = new THREE.InstancedMesh(grade(batch, this.level), geo.userData.structure ? buildingMaterial() : this.mats[side], 1);
    m.frustumCulled = m.matrixAutoUpdate = false;
    m.renderOrder = plain ? 0 : 3;
    // The silhouette stands in for the shadow as well: both need the outline only.
    const ghost = plain ? null : new THREE.InstancedMesh(grade(batch, this.packed ? 4 : 3), this.ghosts[side], 1);
    if (ghost) { ghost.frustumCulled = ghost.matrixAutoUpdate = false; ghost.castShadow = true; ghost.renderOrder = 1; ghost.boundingSphere = EVERYWHERE; }
    m.boundingSphere = EVERYWHERE; this.group.add(m); if (ghost) this.group.add(ghost);
    const q: Part = { m, ghost, n: 0, at: this.seat(CAP), room: CAP, tints: new Float32Array(CAP).fill(-1), batch, bit: geo.boundingSphere!.radius * 2 < BIT };
    // The oven and forge each have a single socket. Reuse the visible
    // workplace instances, including their bellows animation and culling.
    const socket = geo.userData.hearths?.[0];
    if (socket) {
      q.fire = fireBatch(1, U.uTime, socket);
      q.fire.frustumCulled = false;
      q.fire.boundingSphere = EVERYWHERE;
      m.add(q.fire);
    }
    this.attach(q); batch.parts[this.slot] = q; this.parts.push(q); return q;
  }
  /** Lends whatever has no silhouette its own shape with shared corners while shadows are drawn: the same outline for a third of the work. */
  cast(on: boolean) { for (const q of this.parts) if (!q.ghost && q.n && q.m.castShadow) q.m.geometry = on ? this.outline(grade(q.batch, this.level)) : grade(q.batch, this.level); }
  private outlines = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  private outline(g: THREE.BufferGeometry) { let o = this.outlines.get(g); if (!o) this.outlines.set(g, (o = coarse(g, 0.004, true))); return o; }
  /*
   * The places and tints of all parts lie in two long lists, one stretch for each part, and each list goes to the graphics card in one piece.
   * Lists of their own meant two hundred small parcels in every frame, in a quiet town as well as in a battle.
   */
  private places!: THREE.InstancedInterleavedBuffer; private tones!: THREE.InstancedInterleavedBuffer; private used = 0; private toned = true; private gaps = 0;
  /** Shapes whose simpler grades are still to be worked out. */ private idle: Batch[] = [];
  constructor() { this.room(ROOM); }
  private room(n: number) {
    // The first mesh to go takes the old lists off the card; it comes back by itself.
    if (this.parts.length) drop(this.parts[0].m); const list = (size: number) => { const b = new THREE.InstancedInterleavedBuffer(new Float32Array(n * size), size); b.setUsage(THREE.DynamicDrawUsage); return b; };
    this.gaps = 0; this.places = list(16); this.tones = list(3); this.toned = true;
  }
  private attach(q: Part) {
    const at = new THREE.InterleavedBufferAttribute(this.places, 16, q.at * 16) as unknown as THREE.InstancedBufferAttribute;
    if (q.fire) q.fire.instanceMatrix = at;
    q.m.instanceMatrix = at; if (q.ghost) q.ghost.instanceMatrix = at; q.m.instanceColor = new THREE.InterleavedBufferAttribute(this.tones, 3, q.at * 3) as unknown as THREE.InstancedBufferAttribute;
  }
  /** Finds room for so many more. When there is none left, all move together, and into longer lists if need be. */
  private seat(n: number) {
    if ((this.used + n) * 16 > this.places.array.length) {
      const places = this.places.array, tones = this.tones.array; let all = n, at = 0; for (const q of this.parts) all += q.room;
      let size = places.length / 16; while (all * 1.5 > size) size *= 2; this.room(size);
      for (const q of this.parts) { this.places.array.set(places.subarray(q.at * 16, (q.at + q.room) * 16), at * 16); this.tones.array.set(tones.subarray(q.at * 3, (q.at + q.room) * 3), at * 3); q.at = at; at += q.room; this.attach(q); }
      this.used = at;
    }
    const at = this.used; this.used += n; return at;
  }
  private grow(q: Part) {
    const n = q.room * 2, at = this.seat(n), p = this.places.array, t = this.tones.array, tints = new Float32Array(n).fill(-1);
    p.copyWithin(at * 16, q.at * 16, (q.at + q.room) * 16); t.copyWithin(at * 3, q.at * 3, (q.at + q.room) * 3); tints.set(q.tints);
    this.gaps += q.room;
    q.at = at; q.room = n; q.tints = tints; this.attach(q);
  }
  /** Growth leaves old slots in the shared GPU upload. Reclaim them before
   * rebuilding a frame, when no live transforms have to be moved. */
  private compact() {
    this.used = this.gaps = 0;
    for (const q of this.parts) {
      if (q.at !== this.used) {
        q.at = this.used;
        this.attach(q);
        q.tints.fill(-1);
      }
      this.used += q.room;
    }
  }
  private tiny = false; private side: Side = WILD; private plain = false; private slot = 0; private tint = 0;
  /** Puts one part and all that hangs on it into place. What is hidden costs nothing. */
  /** Read only visible, completed hulls. Window anchors live on the original shape at every LOD. */
  lights(emit: (points: THREE.Vector3[], matrix: THREE.Matrix4, lantern: boolean) => void, windowsOnly = false) {
    for (const q of this.parts) {
      if (!q.n) continue;
      const data = q.batch.shapes[0]!.userData;
      if (!data.structure || !(data.windows || data.lanterns)) continue;
      for (let i = 0; i < q.n; i++) {
        const matrix = this.m.fromArray(this.places.array, (q.at + i) * 16);
        if (data.windows) emit(data.windows, matrix, false);
        if (!windowsOnly && data.lanterns) emit(data.lanterns, matrix, true);
      }
    }
  }
  private visit(o: THREE.Object3D, up: THREE.Matrix4 | null, poseChanged: boolean) {
    if (!o.visible || (this.tiny && o.userData.small)) return;
    if (poseChanged) {
      o.matrix.compose(o.position, o.quaternion, o.scale);
      if (up) place(o.matrixWorld, up, o.matrix); else o.matrixWorld.copy(o.matrix);
    }
    const g = o.userData.geo as THREE.BufferGeometry | undefined;
    if (g) {
      const q = this.sets.get(g)?.parts[this.slot] ?? this.create(g);
      if (q.n === q.room) this.grow(q);
      const i = q.n++, t = this.tint;
      o.matrixWorld.toArray(this.places.array, (q.at + i) * 16);
      if (q.tints[i] !== t) {
        const tone = this.tones.array, k = (q.at + i) * 3;
        q.tints[i] = t; tone[k] = g.userData.structure ? t : this.c.r; tone[k + 1] = this.c.g; tone[k + 2] = this.c.b; this.toned = true;
      }
    }
    for (let i = 0; i < o.children.length; i++) this.visit(o.children[i], o.matrixWorld, poseChanged);
  }
  /** People in the last picture, and whether they are so many that details no longer count. */
  private seen = 0; packed = false;
  private frustum = new THREE.Frustum(); private ball = new THREE.Sphere();
  /** People far outside the picture cost nothing; the margin leaves room for their shadows. `dots` is how many pixels a metre takes. */
  draw(cam: THREE.Camera, d = 0, dots = 99) {
    if (this.gaps > this.used / 5) this.compact();
    const packed = d > NEAR && this.seen > (this.packed ? MANY - 10 : MANY); if (packed !== this.packed) { this.packed = packed; for (const q of this.parts) if (q.ghost) q.ghost.geometry = grade(q.batch, packed ? 4 : 3); } this.seen = 0;
    const tiny = (this.tiny = d > 210), level = fit(dots, this.level, packed ? 1.5 : 1); if (level !== this.level) { this.level = level; for (const q of this.parts) q.m.geometry = grade(q.batch, level); }
    const b = this.idle[0]; if (b) { const all = b.parts.some((q) => q?.ghost) ? GRADES : 3; let k = 1; while (k < all && b.shapes[k]) k++; if (k < all) grade(b, k); else this.idle.shift(); }
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const q of this.parts) q.n = 0; let rings = 0;
    for (const p of this.people) {
      if (!p.root.visible) continue; this.ball.center.copy(p.root.position); this.ball.radius = 11; if (!this.frustum.intersectsSphere(this.ball)) continue; this.seen++;
      // Only building hulls read damage. Their animated parts retain the ordinary tint.
      const t = p.tint;
      this.tint = p.damage ?? t;
      this.c.setRGB(1 + t * 0.5, 1 - t * 0.35, 1 - t * 0.4); this.side = p.side; this.plain = !!p.plain;
      this.slot = p.side * 2 + (this.plain ? 1 : 0);
      // A distant actor can still move between poses. Reuse world matrices only while stationary.
      const pos = p.root.position, last = p.root.matrixWorld.elements;
      this.visit(p.root, null, p.poseDirty !== false || last[12] !== pos.x || last[13] !== pos.y || last[14] !== pos.z);
      // Tiny figures skip some children, so their cached pose is incomplete.
      if (p.poseDirty !== undefined) p.poseDirty = tiny;
      if (p.ring?.on && rings < 600) { const e = p.root.position; this.m.makeScale(p.ring.size, 1, p.ring.size).setPosition(e.x, e.y + 0.14, e.z); this.rings.setMatrixAt(rings, this.m); this.rings.setColorAt(rings, p.ring.color); rings++; }
    }
    let end = 0;
    for (const q of this.parts) {
      if (q.n) end = Math.max(end, q.at + q.n);
      // Batches survive map changes. Keep hooded figures readable in Sim.
      q.m.receiveShadow = !q.ghost || U.uSiege.value;
      if (q.fire) q.fire.count = q.n;
      q.m.visible = q.n > 0; q.m.count = q.n; q.m.castShadow = !q.ghost || tiny; if (q.ghost) { q.ghost.visible = q.n > 0 && !tiny && !(packed && q.bit); q.ghost.count = q.n; } }
    if (end) { this.places.clearUpdateRanges(); this.places.addUpdateRange(0, end * 16); this.places.needsUpdate = true; }
    if (this.toned) { this.tones.clearUpdateRanges(); this.tones.addUpdateRange(0, this.used * 3); this.tones.needsUpdate = true; this.toned = false; }
    this.rings.count = rings;
    // The selection is rebuilt from slot zero. Upload just the visible prefix.
    uploadPrefix(this.rings.instanceMatrix, rings);
    if (rings) uploadPrefix(this.rings.instanceColor!, rings);
  }
}
export const crowd = new Crowd();
