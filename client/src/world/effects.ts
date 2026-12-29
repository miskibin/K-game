import { uploadPrefix } from './upload.ts';
import { landscape, nightfall } from './turf.ts';
import * as THREE from 'three';
import { FORESTS, H, HOMES, W, bank, biomeAt, forestAt } from '../../../shared/map.ts';
import { blocked } from '../../../shared/path.ts';
import { WATER } from './details.ts';
import type { P, Print, Side } from '../../../shared/types.ts';
import type { Built, Glow } from './buildings.ts';
import { gustAt } from './breeze.ts';
import { Geo, TEAM, U, duskify, litAt, radialTexture, rng } from './geo.ts';
import { height, standY } from './terrain.ts';

type Shot = { target?: P & { lift: number } | null; land?: () => void };
const MAXP = 1400;
/** So many flashes of blades at once are enough: more of them only hide the fight. */
const BLADES = 10, ARROWS = 160;
/** A burning head with a tail of fire behind it, looking along +z. */
function fireball() {
  const rows = [[-1.9, 0.02], [-1, 0.2], [-0.3, 0.38], [0.1, 0.34], [0.36, 0.05]], cols = [[1.2, 0.18, 0.04], [1.7, 0.42, 0.08], [2.4, 1.0, 0.3], [2.8, 1.7, 0.8], [2.8, 2.2, 1.3]], pos: number[] = [], col: number[] = [];
  const at = (r: number, k: number) => { const a = (k / 7) * 6.2832 + r * 0.45; pos.push(Math.cos(a) * rows[r][1], Math.sin(a) * rows[r][1], rows[r][0]); col.push(...cols[r]); };
  for (let r = 0; r < 4; r++) for (let k = 0; k < 7; k++) { at(r, k); at(r, k + 1); at(r + 1, k); at(r, k + 1); at(r + 1, k + 1); at(r + 1, k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
/** A round black bomb with a burning fuse. */
function bombGeo() { const g = new Geo(21); g.ball(0.24, '#2b2a35', 0, 0, 0, 2); g.cyl(0.08, 0.09, 0.09, 7, '#4a4a58', 0, 0.24, 0); g.cyl(0.02, 0.02, 0.16, 4, '#cdb387', 0.03, 0.34, 0, [0, 0, -0.3]); g.ball(0.08, '#ffb03a', 0.06, 0.44, 0, 1); return g.build(); }
export class Effects {
  group = new THREE.Group();
  private dye = 3; private flames: THREE.InstancedMesh; private flameAt: THREE.Vector3[];
  private smoke: THREE.InstancedMesh; private chimneys: THREE.Vector3[]; private readonly spare = 40;
  /** Smoking chimneys of what the players have built. */
  hearths: THREE.Vector3[] = [];
  private glow: THREE.InstancedMesh; private glows: Glow[];
  private prints: THREE.InstancedMesh; private pInfo: THREE.InstancedBufferAttribute; private list: { p: Print; born: number }[] = [];
  /** Finished effects are kept and used again: making and dropping materials in a fight stalls the picture. */
  private pool = new Map<string, THREE.Mesh[]>();
  private take(kind: string, make: () => THREE.Mesh) { const m = this.pool.get(kind)?.pop() ?? make(); if (!m.parent) this.group.add(m); m.visible = true; m.userData.kind = kind; return m; }
  private put(m: THREE.Mesh) { m.visible = false; const k = m.userData.kind as string; if (!this.pool.has(k)) this.pool.set(k, []); this.pool.get(k)!.push(m); return false; }
  private chips = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.19), new THREE.MeshBasicMaterial({ toneMapped: false }), 220);
  private bits: { p: THREE.Vector3; c: THREE.Color; v: THREE.Vector3; t: number; life: number; spin: number }[] = [];
  private rings: { m: THREE.Mesh; t: number; life: number; from: number; to: number }[] = [];
  private built: Built;
  /** All arrows in the air are drawn at once. Each of them only keeps its place, in a mesh that no camera sees. */
  private arrows = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.09, 1.3), new THREE.MeshBasicMaterial({ color: '#3a2a20', toneMapped: false }), ARROWS); private quiver = new THREE.Mesh();
  private d = new THREE.Object3D(); private c = new THREE.Color();
  mists: THREE.Sprite[] = [];
  private foe = { value: new THREE.Color('#d8323c') }; private shots: (Shot & { m: THREE.Mesh; a: THREE.Vector3; b: THREE.Vector3; t: number; life: number; arc: number })[] = [];
  /** Footprints wear the rival's colour; those of a king are golden. */
  setFoe(side: Side) { this.foe.value.set(TEAM[side]); }

  constructor(built: Built, glows: Glow[], time: () => number) {
    this.built = built; this.glows = glows; this.time = time;
    const r = rng(11);
    // Flames: three nested shapes each.
    this.flameAt = built.flames;
    this.flames = new THREE.InstancedMesh(new THREE.ConeGeometry(0.34, 1.15, 5).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.8, 1.8) }), built.flames.length * 3);
    this.flames.frustumCulled = false; this.group.add(this.flames);
    this.chimneys = built.chimneys;
    this.smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.42, 0), duskify(new THREE.MeshLambertMaterial({ color: '#8d86a8', transparent: true, opacity: 0.34, depthWrite: false })), (this.chimneys.length + this.spare) * 6);
    this.smoke.frustumCulled = false; this.smoke.renderOrder = 6; this.group.add(this.smoke);
    // Light pools on the ground.
    this.glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: radialTexture(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), glows.length);
    glows.forEach((g, i) => { this.d.position.set(g.x, height(g.x, g.z) + 0.22, g.z); this.d.scale.setScalar(g.r); this.d.rotation.set(0, 0, 0); this.d.updateMatrix(); this.glow.setMatrixAt(i, this.d.matrix); this.glow.setColorAt(i, this.c.set(g.color)); });
    this.glow.frustumCulled = false; this.glow.renderOrder = 2; this.group.add(this.glow);
    // Footprints.
    const pg = new Geo(1); for (const s of [-1, 1]) { pg.quad([s * 0.24 - 0.13, 0, s * 0.28 - 0.3], [s * 0.24 - 0.11, 0, s * 0.28 + 0.24], [s * 0.24 + 0.11, 0, s * 0.28 + 0.24], [s * 0.24 + 0.13, 0, s * 0.28 - 0.3], '#ffffff'); pg.tri([s * 0.24 - 0.11, 0, s * 0.28 + 0.24], [s * 0.24, 0, s * 0.28 + 0.38], [s * 0.24 + 0.11, 0, s * 0.28 + 0.24], '#ffffff'); }
    const geo = pg.build(); this.pInfo = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 2), 2); geo.setAttribute('aInfo', this.pInfo);
    this.prints = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      uniforms: { ...U, uFoe: this.foe }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec2 aInfo; varying vec2 vI; varying vec3 vW; void main() { vI = aInfo; vec4 w = instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `varying vec2 vI; varying vec3 vW; uniform vec3 uFoe; void main() { vec3 c = mix(uFoe, vec3(1.0, 0.72, 0.16), vI.y); gl_FragColor = vec4(c, vI.x);
        #include <colorspace_fragment>
      }`,
    }), MAXP);
    this.prints.count = 0; this.prints.frustumCulled = false; this.prints.renderOrder = 2; this.group.add(this.prints);
    this.chips.frustumCulled = false; this.chips.renderOrder = 8; this.chips.setColorAt(0, this.c.set('#ffffff')); this.chips.count = 0; this.group.add(this.chips);
    this.arrows.frustumCulled = false; this.arrows.renderOrder = 8; this.arrows.count = 0; this.group.add(this.arrows);
    // Fireflies: small swarms over the meadows and along the water, at night only.
    const n = 720, fp = new Float32Array(n * 3), fs = new Float32Array(n);
    const wet: { x: number; z: number }[] = [], dry: typeof wet = []; for (let i = 0; i < 9000 && (wet.length < 26 || dry.length < 34); i++) { const p = { x: (r() - 0.5) * (W - 30), z: (r() - 0.5) * (H - 30) }, b = bank(p), land = biomeAt(p); if (land === 'snow' || land === 'desert') continue; if (b < 1 && b > -4.5) { if (wet.length < 26) wet.push(p); } else if (b > 4 && forestAt(p) < 0 && !blocked(p) && dry.length < 34) dry.push(p); }
    const pools = [...wet, ...dry]; for (let i = 0; i < n; i++) { const f = pools[i % pools.length] ?? HOMES[0], a = r() * 6.28, q = 7 * Math.sqrt(r()), x = f.x + Math.cos(a) * q, z = f.z + Math.sin(a) * q; fp.set([x, Math.max(WATER, height(x, z)) + 0.6 + r() * 2.2, z], i * 3); fs[i] = r() * 50; }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fg.setAttribute('aS', new THREE.BufferAttribute(fs, 1));
    const flies = new THREE.Points(fg, new THREE.ShaderMaterial({
      uniforms: { ...U, uPx: { value: 900 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `attribute float aS; uniform float uTime, uPx, uDusk; varying float vA; void main() { vec3 p = position + vec3(sin(uTime * 0.5 + aS) * 1.3, sin(uTime * 0.8 + aS * 2.0) * 0.5, cos(uTime * 0.4 + aS) * 1.3); vA = pow(max(0.0, sin(uTime * 1.2 + aS * 3.0)), 2.0) * smoothstep(0.5, 0.78, uDusk + fract(aS) * 0.1); vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp(uPx * 0.6 / -v.z, 2.0, 12.0); }`,
      fragmentShader: /* glsl */ `varying float vA; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.92, 1.0, 0.42) * vA, smoothstep(0.5, 0.0, d) * vA); }`,
    }));
    flies.frustumCulled = false; flies.renderOrder = 7; this.group.add(flies);
    // Low mist between the trees and over the water.
    const at: [number, number, number][] = []; for (const f of FORESTS) for (let i = 0; i < 3; i++) at.push([f.x + (r() - 0.5) * f.r * 1.5, f.z + (r() - 0.5) * f.r * 1.5, f.r * 1.05]);
    for (const [x, z, s] of at) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture(), color: '#fff2dc', opacity: 0.07, transparent: true, depthWrite: false })); m.position.set(x, 1.6, z); m.scale.set(s * 1.7, s * 0.5, 1); m.renderOrder = 5; m.userData.x = x; this.mists.push(m); this.group.add(m); }
  }
  private time: () => number;

  addPrints(ps: Print[]) { for (const p of ps) this.list.push({ p, born: this.time() - p.age }); if (this.list.length > MAXP) this.list.splice(0, this.list.length - MAXP); }
  clear() { this.list = []; }
  /** Newest rival footprints near a point, for the hover hint. */
  printNear(x: number, z: number) { let best: { p: Print; age: number } | null = null, d = 2.8; for (const q of this.list) { const k = Math.hypot(q.p.x - x, q.p.z - z); if (k < d) { d = k; best = { p: q.p, age: this.time() - q.born }; } } return best; }

  private nth = 0; private scorch: { m: THREE.Mesh; t: number }[] = []; private slashes: { m: THREE.Mesh; t: number; life: number; turn: number; grow: number; size?: number }[] = []; private marks: { m: THREE.Mesh; t: number; life: number }[] = []; private blasts: { m: THREE.Mesh; t: number }[] = []; private souls: { m: THREE.Mesh; t: number }[] = [];
  /** Makes one of each effect up front, so that the first fight does not wait for shaders. */
  warm() { this.pierce(0, 0, 1, 0, '#ffffff'); this.slash(0, 0, 1, 0, '#ffffff'); this.slash(0, 0, 1, 0, '#ffffff', true); this.target(0, 0, 1, 0.01, '#ffffff'); this.blast(0, 0, 1); this.soul(0, 0, '#ffffff'); this.shot(0, 0, 1, 1, true, false); this.shot(0, 0, 1, 1, false, true); }
  /** A crescent of light along the path of a blade. */
  slash(fx: number, fz: number, x: number, z: number, color: string, full = false) {
    if (this.slashes.length >= (full ? BLADES * 1.5 : BLADES)) return;
    const m = this.take(full ? 'sweep' : 'slash', () => {
      const g = new THREE.RingGeometry(full ? 2.5 : 1.35, full ? 4.4 : 2.95, 36, 4, 0, full ? 5.6 : 2.5).rotateX(-Math.PI / 2), n = g.attributes.position.count, a = new Float32Array(n * 2), arc = 37; for (let i = 0; i < n; i++) { a[i * 2] = (i % arc) / (arc - 1); a[i * 2 + 1] = Math.floor(i / arc) / 4; } g.setAttribute('aK', new THREE.BufferAttribute(a, 2));
      return new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color() }, uK: { value: 1 } }, vertexShader: 'attribute vec2 aK; varying vec2 k; void main() { k = aK; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        // Thin at the tail, wide behind the blade, with a bright line where the edge passed; the tail burns away first.
        fragmentShader: 'varying vec2 k; uniform vec3 uC; uniform float uK; void main() { float along = smoothstep(uK * 0.75, uK * 0.75 + 0.35, k.x), inner = 1.0 - pow(k.x, 0.7) * 0.95, body = smoothstep(inner, 1.0, k.y), rim = smoothstep(0.72, 0.9, k.y) * (1.0 - smoothstep(0.93, 1.0, k.y)); float a = along * (body * body * 0.42 + rim * 0.75) * (1.0 - uK * uK); if (a < 0.004) discard; gl_FragColor = vec4(mix(uC, vec3(1.5, 1.42, 1.25), rim * 0.7), a); }' }));
    }), ang = Math.atan2(z - fz, x - fx); (m.material as THREE.ShaderMaterial).uniforms.uC.value.set(color).multiplyScalar(0.85); m.scale.setScalar(1);
    m.position.set(fx, standY(fx, fz) + 1.45 + this.lift(fx, fz), fz); const lean = full ? 0 : ((this.nth++ % 3) - 1) * 0.42; m.rotation.set(full ? 0.06 : 0.22, -ang - (full ? 0 : 1.25), lean, 'YXZ'); (m.material as THREE.ShaderMaterial).uniforms.uK.value = 0; m.renderOrder = 8; this.slashes.push({ m, t: 0, life: full ? 0.42 : 0.24, turn: full ? 7 : 5, grow: full ? 0.25 : 0.12 });
  }
  /** A streak of light that runs along a spear or a lance into its target. */
  pierce(fx: number, fz: number, x: number, z: number, color: string, big = false) {
    if (this.slashes.length >= (big ? BLADES * 1.5 : BLADES)) return;
    const m = this.take('pierce', () => {
      const p: number[] = [], k: number[] = [], n = 10, at = (i: number, s: number) => { const t = i / n; p.push(t * 3.4, 0, s * 0.3 * Math.sin(Math.PI * t ** 1.6) ** 0.8); k.push(t, s ? 0.25 : 0.9); };
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) { at(i, 0); at(i + 1, 0); at(i + 1, s); at(i, 0); at(i + 1, s); at(i, s); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 2));
      return new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color() }, uK: { value: 0 } }, vertexShader: 'attribute vec2 aK; varying vec2 k; void main() { k = aK; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec2 k; uniform vec3 uC; uniform float uK; void main() { float along = smoothstep(uK * 0.9, uK * 0.9 + 0.4, k.x), core = smoothstep(0.6, 0.9, k.y), a = along * (smoothstep(0.25, 0.9, k.y) * 0.4 + core * 0.6) * (1.0 - uK * uK); if (a < 0.004) discard; gl_FragColor = vec4(mix(uC, vec3(1.5, 1.42, 1.25), core * 0.75), a); }' }));
    }), d = Math.hypot(x - fx, z - fz) || 1, s = big ? 1.45 : 1; (m.material as THREE.ShaderMaterial).uniforms.uC.value.set(color).multiplyScalar(0.9); (m.material as THREE.ShaderMaterial).uniforms.uK.value = 0; m.scale.setScalar(s);
    const back = 2.4 * s; m.position.set(x - ((x - fx) / d) * back, standY(x, z) + (big ? 2 : 1.7) + this.lift(x, z), z - ((z - fz) / d) * back); m.rotation.set(0.5, -Math.atan2(z - fz, x - fx), big ? -0.1 : 0, 'YXZ'); m.renderOrder = 8; this.slashes.push({ m, t: 0, life: big ? 0.34 : 0.22, turn: 0, grow: 0.2, size: s });
  }
  /** Warns where fire is about to fall. */
  target(x: number, z: number, r: number, life: number, color: string) {
    const m = this.take('target', () => new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, uniforms: { uC: { value: new THREE.Color() }, uK: { value: 0 } }, vertexShader: 'varying vec2 v; void main() { v = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 v; uniform vec3 uC; uniform float uK; void main() { float d = length(v); gl_FragColor = vec4(uC, smoothstep(0.88, 0.94, d) * 0.7 + step(d, uK) * 0.16 + 0.03); }' })));
    const u = (m.material as THREE.ShaderMaterial).uniforms; u.uC.value.set(color).multiplyScalar(0.7); u.uK.value = 0;
    m.position.set(x, standY(x, z) + 0.3, z); m.scale.setScalar(r); m.renderOrder = 7; this.marks.push({ m, t: 0, life });
  }
  /** Fire falls. */
  blast(x: number, z: number, r: number) {
    const m = this.take('blast', () => new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#c8561c', transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }))); m.position.set(x, standY(x, z) + 0.3, z); m.userData.r = r; m.renderOrder = 8; this.blasts.push({ m, t: 0 });
    this.burst(x, z, '#ff9a4a', 9, 7); this.burst(x, z, '#4a3e3c', 6, 5);
    // Burnt grass stays for a while.
    const s = this.scorch.length > 14 ? this.scorch.shift()!.m : this.take('scorch', () => new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: radialTexture(), color: '#17100f', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))); s.position.set(x, standY(x, z) + 0.12, z); s.rotation.y = this.nth++; s.scale.setScalar(r * 0.95); s.renderOrder = 1; this.scorch.push({ m: s, t: 0 });
  }
  /** What is left of someone rises in their colour. */
  soul(x: number, z: number, color: string) { const m = this.take('soul', () => new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }))); (m.material as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(0.8); m.position.set(x, standY(x, z) + 1, z); m.renderOrder = 8; this.souls.push({ m, t: 0 }); }
  /** A bolt of magic or an arrow on its way. */
  /** Turns flat puffs towards the camera. */
  readonly face = new THREE.Quaternion();
  private dust: THREE.InstancedMesh | null = null; private clouds: { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s: number }[] = [];
  /** Soft puffs of dust that swell and settle, `n` of them over an area. */
  puff(x: number, z: number, w: number, d: number, n: number, out = 1, size = 1) { for (let i = 0; i < n && this.clouds.length < 110; i++) { const a = Math.random() * 6.283, px = x + Math.cos(a) * w * (0.5 + Math.random() * 0.6), pz = z + Math.sin(a) * d * (0.5 + Math.random() * 0.6); this.clouds.push({ x: px, y: standY(px, pz) + 0.3, z: pz, vx: Math.cos(a) * out * (0.6 + Math.random()), vy: 0.5 + Math.random() * 0.9, vz: Math.sin(a) * out * (0.6 + Math.random()), t: 0, life: 0.9 + Math.random() * 0.8, s: (0.6 + Math.random() * 0.7) * size }); } }
  private settle(dt: number) {
    if (!this.dust) { if (!this.clouds.length) return; this.dust = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: radialTexture(), color: '#d6bd92', transparent: true, opacity: 0.85, depthWrite: false }), 110); this.dust.frustumCulled = false; this.dust.renderOrder = 6; this.group.add(this.dust); }
    this.clouds = this.clouds.filter((c) => (c.t += dt) < c.life); this.clouds.forEach((c, i) => { const k = c.t / c.life, slow = 1 - k; c.x += c.vx * dt * slow; c.y += c.vy * dt * slow; c.z += c.vz * dt * slow; this.d.position.set(c.x, c.y, c.z); this.d.quaternion.copy(this.face); this.d.scale.setScalar(Math.max(0.001, c.s * 1.35 * Math.sin(Math.min(1, k * 1.05) * Math.PI) ** 0.6)); this.d.updateMatrix(); this.dust!.setMatrixAt(i, this.d.matrix); }); this.dust.count = this.clouds.length; this.dust.visible = this.clouds.length > 0; uploadPrefix(this.dust.instanceMatrix, this.dust.count);
  }
  /** How high somebody stands above the ground here; the match knows. */
  lift: (x: number, z: number) => number = () => 0;
  stone(fx: number, fz: number, x: number, z: number, sec: number) {
    const m = this.take('stone', () => new THREE.Mesh(new THREE.DodecahedronGeometry(0.51,0), new THREE.MeshStandardMaterial({ color: '#77716b', flatShading:true })));
    const a = new THREE.Vector3(fx, standY(fx,fz)+3.9, fz), b = new THREE.Vector3(x,standY(x,z)+2.4,z);
    m.position.copy(a); m.visible = false;
    this.shots.push({m,a,b,t:-0.46,life:sec-0.46,arc:Math.max(4,a.distanceTo(b)*0.26)});
  }
  shot(fx: number, fz: number, x: number, z: number, magic: boolean, high: boolean, sec = 0, shot?: Shot) {
    const m = this.take(magic ? 'fire' : 'arrow', () => { if (magic) return new THREE.Mesh(fireball(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide })); const a = new THREE.Mesh(this.quiver.geometry, this.quiver.material); a.layers.disableAll(); return a; }), a = new THREE.Vector3(fx, standY(fx, fz) + (high ? 8.5 : 2.4 + this.lift(fx, fz)), fz), b = new THREE.Vector3(x, standY(x, z) + 1.4 + this.lift(x, z), z);
    m.position.copy(a); m.renderOrder = 8; this.shots.push({ m, a, b, t: 0, life: sec || 0.12 + a.distanceTo(b) / 42, arc: magic ? 4.5 : 2, target: shot?.target, land: shot?.land });
  }
  /** A bomb flies high and tumbles; it lands when the blow does. */
  bomb(fx: number, fz: number, x: number, z: number, sec: number) {
    const m = this.take('bomb', () => new THREE.Mesh(bombGeo(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))), wait = sec * 0.4, a = new THREE.Vector3(fx, standY(fx, fz) + 2.6 + this.lift(fx, fz), fz), b = new THREE.Vector3(x, standY(x, z) + 0.4 + this.lift(x, z), z);
    m.position.copy(a); m.visible = false; m.renderOrder = 8; this.shots.push({ m, a, b, t: -wait, life: sec - wait, arc: 3.4 });
  }
  private ember = new THREE.Color('#ff9a3c').multiplyScalar(1.5);
  /** Sparks fly on from the blow, away from whoever struck it. */
  sparks(fx: number, fz: number, x: number, z: number, color: string, n: number) {
    const y = standY(x, z) + 1.9 + this.lift(x, z), c = new THREE.Color(color).multiplyScalar(1.5), a0 = Math.atan2(z - fz, x - fx);
    for (let i = 0; i < n && this.bits.length < 220; i++) { const a = a0 + (Math.random() - 0.5) * 1.9, s = 3 + Math.random() * 6; this.bits.push({ p: new THREE.Vector3(x - Math.cos(a0) * 0.5, y, z - Math.sin(a0) * 0.5), c, v: new THREE.Vector3(Math.cos(a) * s, 1 + Math.random() * 4, Math.sin(a) * s), t: 0.1, life: 0.32 + Math.random() * 0.25, spin: Math.random() * 14 }); }
  }
  burst(x: number, z: number, color: string, n = 16, up = 5) {
    const y = standY(x, z) + 1.4, c = new THREE.Color(color).multiplyScalar(0.9);
    for (let i = 0; i < n && this.bits.length < 220; i++) { const a = Math.random() * 6.28, s = 2 + Math.random() * 4; this.bits.push({ p: new THREE.Vector3(x, y, z), c, v: new THREE.Vector3(Math.cos(a) * s, up * (0.4 + Math.random()), Math.sin(a) * s), t: 0, life: 0.5 + Math.random() * 0.4, spin: Math.random() * 9 }); }
  }
  pulse(x: number, z: number, from: number, to: number, life: number, color: string) {
    const m = this.take('pulse', () => new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, toneMapped: false }))); (m.material as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(0.85);
    m.position.set(x, standY(x, z) + 0.25, z); m.renderOrder = 9; this.rings.push({ m, t: 0, life, from, to });
  }

  update(dt: number, zoom: number) {
    this.settle(dt);
    const t = U.uTime.value, d = this.d, cols = ['#ff6a2a', '#ffab3d', '#ffe9a0'];
    (this.flames.material as THREE.MeshBasicMaterial).color.setScalar(landscape.value ? 3.7 : 1.8);
    this.flameAt.forEach((p, i) => { const lit = this.built.torches.has(p) ? litAt(p.x, p.z) : 1, blow = gustAt(p.x, p.z); for (let k = 0; k < 3; k++) { const s = [1, 0.7, 0.4][k] * lit, f = 0.85 + Math.sin(t * (9 + k * 3) + i * 2.1 + k) * 0.16; d.position.set(p.x + Math.sin(t * 7 + i) * 0.04, p.y, p.z + (k ? 0.05 * k : 0)); d.scale.set(s, s * f * 1.15, s); d.rotation.set(Math.sin(t * 5 + i + k) * 0.1, blow ? 0 : t * 0.7 + k, Math.cos(t * 6 + i) * 0.1 - blow * (0.6 + Math.sin(t * 23 + i) * 0.15)); d.updateMatrix(); this.flames.setMatrixAt(i * 3 + k, d.matrix); if (this.dye > 0) this.flames.setColorAt(i * 3 + k, this.c.set(cols[k])); } });
    this.flames.instanceMatrix.needsUpdate = true;
    if (this.dye-- > 0 && this.flames.instanceColor) this.flames.instanceColor.needsUpdate = true;
    const fires = this.hearths.length ? [...this.chimneys, ...this.hearths.slice(0, this.spare)] : this.chimneys; this.smoke.count = fires.length * 6;
    fires.forEach((p, i) => { for (let k = 0; k < 6; k++) { const a = (t * 0.13 + k / 6 + i * 0.17) % 1, s = Math.sin(Math.PI * Math.min(1, a * 1.15)) * (0.55 + a * 1.5); d.position.set(p.x + a * a * 2.4 + Math.sin(t * 0.6 + k * 2 + i) * 0.25 * a, p.y + a * 5.2, p.z + Math.cos(k * 3 + i) * 0.3 * a); d.rotation.set(k, t * 0.2 + k, 0); d.scale.setScalar(Math.max(0.001, s)); d.updateMatrix(); this.smoke.setMatrixAt(i * 6 + k, d.matrix); } });
    uploadPrefix(this.smoke.instanceMatrix, this.smoke.count);
    const night = nightfall(U.uDusk.value);
    this.glows.forEach((g, i) => { this.glow.setColorAt(i, this.c.set(g.color).multiplyScalar(g.k * (g.fire || g.dusk || g.fungus ? 1 - .93 * night : 1) * (g.dusk ? litAt(g.x, g.z) * (g.lamp === undefined ? 1 : 1.25) : 1) * (0.62 + 0.5 * U.uDusk.value) * (0.94 + Math.sin(t * 5 + i * 1.7) * 0.06))); });
    this.glow.instanceColor!.needsUpdate = true;
    for (const h of this.built.lampHeads) { const k = litAt(h.position.x, h.position.z); (h.material as THREE.MeshBasicMaterial).color.setRGB(0.22 + (1.48 + 1.9 * night) * k, 0.26 + 1.44 * k, 0.34 + (1.36 - night) * k); }
    this.built.wheels.forEach((w) => { if (w.userData.wind) w.rotation.z -= dt * 0.7; else w.rotation.x += dt * 0.5; });
    this.built.banners.forEach((b, i) => { b.position.y = 0; const c = b.parent!.position, g = gustAt(c.x, c.z); b.rotation.z = Math.sin(t * 1.4 + i) * 0.006 * (1 - g) + Math.sin(t * 17 + i) * 0.003 * g; });
    this.mists.forEach((m, i) => { m.position.x = m.userData.x + Math.sin(t * 0.09 + i * 1.7) * 3; });

    const now = this.time(); this.list = this.list.filter((q) => now - q.born < 60);
    const big = 1 + Math.max(0, zoom - 60) / 130;
    this.list.forEach((q, i) => { d.position.set(q.p.x, height(q.p.x, q.p.z) + 0.1, q.p.z); d.rotation.set(0, q.p.a, 0); const s = (q.p.king ? 1.75 : 1.45) * big; d.scale.set(s, 1, s); d.updateMatrix(); this.prints.setMatrixAt(i, d.matrix); const f = 1 - (now - q.born) / 60; this.pInfo.setXY(i, (q.p.king ? 0.95 : 0.62) * Math.min(1, f * 1.5 + 0.1), q.p.king ? 1 : 0); });
    this.prints.count = this.list.length; uploadPrefix(this.prints.instanceMatrix, this.prints.count); uploadPrefix(this.pInfo, this.prints.count);

    this.shots = this.shots.filter((q) => {
      // The hit was already resolved. End the arrow on the rendered soldier
      // instead of the old snapshot position left behind by a running target.
      if (q.target) {
        const { x, z, lift } = q.target;
        q.b.set(x, standY(x, z) + 1.4 + lift, z);
      }
      q.t += dt; if (q.t < 0) return true; q.m.visible = true; const k = Math.min(1, q.t / q.life), y = q.m.position.y; q.m.position.lerpVectors(q.a, q.b, k); q.m.position.y += Math.sin(k * Math.PI) * q.arc; if (q.m.userData.kind === 'bomb') { q.m.rotation.set(q.t * 9, 0, q.t * 5); if (this.bits.length < 200 && Math.random() < dt * 30) this.bits.push({ p: q.m.position.clone(), c: this.ember, v: new THREE.Vector3((Math.random() - 0.5) * 2, 1.5, (Math.random() - 0.5) * 2), t: 0.2, life: 0.4, spin: 5 }); } else if (k < 0.98) q.m.lookAt(q.b.x, q.b.y + (q.m.position.y - y) * 2, q.b.z); if (q.m.userData.kind === 'fire') { q.m.scale.setScalar(0.85 + Math.sin(q.t * 40) * 0.15); if (this.bits.length < 200 && Math.random() < dt * 45) this.bits.push({ p: q.m.position.clone(), c: this.ember, v: new THREE.Vector3((Math.random() - 0.5) * 2, 1.5, (Math.random() - 0.5) * 2), t: 0, life: 0.4 + Math.random() * 0.25, spin: 6 }); } if (k >= 1) { q.land?.(); return this.put(q.m); } return true; });
    { let n = 0; for (const q of this.shots) if (q.t >= 0 && n < ARROWS && q.m.userData.kind === 'arrow') { q.m.updateMatrix(); this.arrows.setMatrixAt(n++, q.m.matrix); } this.arrows.count = n; this.arrows.visible = n > 0; uploadPrefix(this.arrows.instanceMatrix, n); }
    const gone = (m: THREE.Mesh) => this.put(m);
    this.slashes = this.slashes.filter((q) => { q.t += dt; const k = q.t / q.life; if (k >= 1) return gone(q.m); q.m.rotation.y -= q.turn * dt; q.m.scale.setScalar((q.size ?? 1) * (1 + k * q.grow)); (q.m.material as THREE.ShaderMaterial).uniforms.uK.value = k; return true; });
    this.marks = this.marks.filter((q) => { q.t += dt; if (q.t >= q.life) return gone(q.m); (q.m.material as THREE.ShaderMaterial).uniforms.uK.value = q.t / q.life; return true; });
    this.blasts = this.blasts.filter((q) => { q.t += dt; const k = q.t / 0.4; if (k >= 1) return gone(q.m); q.m.scale.setScalar(q.m.userData.r * (0.35 + 0.65 * (1 - (1 - k) ** 3))); (q.m.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - k) ** 1.5; return true; });
    this.scorch = this.scorch.filter((q) => { q.t += dt; (q.m.material as THREE.MeshBasicMaterial).opacity = 0.6 * Math.min(1, (9 - q.t) / 4); return q.t < 9 || gone(q.m); });
    this.souls = this.souls.filter((q) => { q.t += dt; if (q.t > 1.7) return gone(q.m); q.m.position.y += dt * 2.6; q.m.rotation.y += dt * 4; q.m.scale.setScalar(1 - q.t * 0.35); (q.m.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - q.t / 1.7); return true; });
    this.bits = this.bits.filter((b) => { b.t += dt; b.v.y -= 12 * dt; b.p.addScaledVector(b.v, dt); return b.t < b.life; }); this.bits.forEach((b, i) => { d.position.copy(b.p); d.rotation.set(b.t * b.spin, b.spin, 0); d.scale.setScalar(Math.max(0.01, 1 - b.t / b.life) * 1.3); d.updateMatrix(); this.chips.setMatrixAt(i, d.matrix); this.chips.setColorAt(i, b.c); }); this.chips.count = this.bits.length;
    uploadPrefix(this.chips.instanceMatrix, this.chips.count); uploadPrefix(this.chips.instanceColor!, this.chips.count);
    this.rings = this.rings.filter((b) => { b.t += dt; const k = Math.min(1, b.t / b.life), s = b.from + (b.to - b.from) * (1 - (1 - k) ** 2); b.m.scale.set(s, 1, s); (b.m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.85; return k < 1 || this.put(b.m); });
  }
}
