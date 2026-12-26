import * as THREE from 'three';
import { H, W, onMap } from '../../../shared/map.ts';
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

export function rng(seed: number) {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s1 = new THREE.Vector3(1, 1, 1);
export type Rot = [number, number, number];

/** Collects flat shaded, vertex coloured primitives into a single geometry. */
export class Geo {
  pos: number[] = []; col: number[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  private r: () => number; private marks: [number, number, number][] = [];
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
  box(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, rot?: Rot, vary?: number) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rot, vary); }
  cone(r: number, h: number, n: number, color: string, x = 0, y = 0, z = 0, rot?: Rot, vary?: number) { return this.add(new THREE.ConeGeometry(r, h, n), color, x, y, z, rot, vary); }
  cyl(a: number, b: number, h: number, n: number, color: string, x = 0, y = 0, z = 0, rot?: Rot, vary?: number) { return this.add(new THREE.CylinderGeometry(a, b, h, n), color, x, y, z, rot, vary); }
  ball(r: number, color: string, x = 0, y = 0, z = 0, detail = 0, squash = 1, vary?: number) { const g = new THREE.IcosahedronGeometry(r, detail); g.scale(1, squash, 1); return this.add(g, color, x, y, z, [0, this.r() * 6, 0], vary); }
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
  /** Darkens parts close to the ground: cheap ambient occlusion. */
  ground(low = 0.62, h = 3.2, y0 = 0) { for (let i = 0; i < this.pos.length; i += 3) { const t = Math.max(0, Math.min(1, (this.pos[i + 1] - y0) / h)), k = low + (1 - low) * t * (2 - t); this.col[i] *= k; this.col[i + 1] *= k + (1 - k) * 0.05; this.col[i + 2] *= k + (1 - k) * 0.18; } return this; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.marks.length) { PAINTED.push({ col: g.attributes.color as THREE.BufferAttribute, base: Float32Array.from(this.col), marks: this.marks }); const c = WORN.map((k) => new THREE.Color(k.roof)); for (const [f, t, k] of this.marks) for (let i = f; i < t; i += 3) { const a = g.attributes.color.array; a[i] *= c[k].r; a[i + 1] *= c[k].g; a[i + 2] *= c[k].b; } }
    g.computeVertexNormals(); g.computeBoundingSphere();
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
  uCells: { value: buildCells }, uGrid: { value: new THREE.Vector3() },
  uVis: { value: null as THREE.Texture | null }, uZone: { value: 999 }, uTime: { value: 0 }, uFull: { value: 0 }, uDusk: { value: 0 }, uWet: { value: 0 }, uGloom: { value: 0 }, uPlain: { value: 0 }, uCloud: { value: 1 },
  /** Size of the land, and of its painted ground: width, depth, and the metres west and north of the middle. */
  uLand: { value: new THREE.Vector2() }, uPaint: { value: new THREE.Vector4() },
};
onMap(() => { GROUND.x = W / 2 + 66; GROUND.n = H / 2 + 66; GROUND.s = H / 2 + 62; U.uLand.value.set(W, H); U.uPaint.value.set(2 * GROUND.x, GROUND.n + GROUND.s, GROUND.x, GROUND.n); });
export const VIS_GLSL = /* glsl */ `
uniform sampler2D uVis; uniform float uZone; uniform float uTime; uniform float uFull; uniform float uDusk; uniform float uGloom; uniform float uPlain; uniform float uCloud; uniform vec2 uLand;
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
  vec3 far = mix(c * 0.8, mix(vec3(0.70, 0.82, 0.98), vec3(0.70, 0.62, 0.94), uDusk) * (0.02 + l * 0.74), 0.24);
  c = mix(far, c, vis);
  float d = length(w.xz) + sin(w.x * 0.35 + uTime * 0.7) * 1.2 + cos(w.z * 0.31 - uTime * 0.5) * 1.2;
  float z = smoothstep(uZone - 0.5, uZone + 7.0, d);
  float edge = smoothstep(uZone - 3.0, uZone, d) * (1.0 - smoothstep(uZone, uZone + 3.0, d));
  c = mix(c, vec3(0.20, 0.07, 0.34) * (0.45 + l * 1.4), z * 0.88) + vec3(0.42, 0.16, 0.7) * edge * 0.5;
  // Without the final colour pass, colours are toned down here.
  return mix(c, mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, 0.76) * 0.92, uPlain);
}`;

/** Adds dusk fog of war (and optional sway or rim light) to a built-in material. */
export function duskify<T extends THREE.Material>(mat: T, opt: { sway?: number; grass?: boolean; alive?: boolean; rooted?: { ground: { value: THREE.Texture | null }; top: number; keep: number }; rim?: THREE.Color; ground?: { value: THREE.Texture | null } } = {}): T {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    if (opt.rim) s.uniforms.uRim = { value: opt.rim };
    if (opt.ground) s.uniforms.uGround = opt.ground; if (opt.rooted) s.uniforms.uGround = opt.rooted.ground;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform float uTime; ${opt.rooted ? 'varying vec2 vRoot; varying float vUp;' : ''} ${opt.ground ? 'attribute float aRock; varying float vRock;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 root = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        #else
          vec3 root = vec3(0.0);
        #endif
        ${opt.ground ? 'vRock = aRock;' : ''}${opt.rooted ? 'vRoot = root.xz; vUp = position.y;' : ''}
        ${opt.grass ? 'float away = distance(cameraPosition, root); transformed.y *= 1.0 - smoothstep(95.0, 170.0, away);' : ''}
        ${opt.sway ? `float sw = max(0.0, position.y - 0.6) * ${opt.sway.toFixed(3)}; transformed.x += sin(uTime * 1.1 + root.x * 0.35 + root.z * 0.21) * sw; transformed.z += cos(uTime * 0.9 + root.z * 0.3) * sw * 0.6;` : ''}
        #ifdef USE_INSTANCING
          vW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`);
    // Blades take the light of the ground they grow from. Lit one by one they are thin dark lines that flicker when the view moves.
    if (opt.grass) { s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);'); }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${VIS_GLSL}\n${opt.rooted ? 'uniform sampler2D uGround; uniform vec4 uPaint; varying vec2 vRoot; varying float vUp;' : ''}${opt.rim ? 'uniform vec3 uRim;' : ''}${opt.ground ? 'uniform sampler2D uGround, uCells; uniform vec4 uPaint; uniform vec3 uGrid; varying float vRock; uniform float uWet; const vec3 LUM = vec3(0.3, 0.6, 0.1); float gh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }' : ''}`)
      .replace('#include <color_fragment>', opt.ground ? `vec2 gs = uPaint.xy, gu = (vW.xz + uPaint.zw) / gs; vec3 paint = texture2D(uGround, gu).rgb;
        // Painted light and dark become real bumps, with a finer grain of soil on top.
        // Only clear edges of the painting count: tiny steps between its 256 shades would show as stripes.
        const float E = 0.3; float g0 = gn(vW.xz * 2.6) * 0.05 + gn(vW.xz * 7.0) * 0.012, gx = gn((vW.xz + vec2(0.16, 0.0)) * 2.6) * 0.05 + gn((vW.xz + vec2(0.16, 0.0)) * 7.0) * 0.012, gz = gn((vW.xz + vec2(0.0, 0.16)) * 2.6) * 0.05 + gn((vW.xz + vec2(0.0, 0.16)) * 7.0) * 0.012;
        vec2 edge2 = vec2(dot(texture2D(uGround, gu - vec2(E, 0.0) / gs).rgb - texture2D(uGround, gu + vec2(E, 0.0) / gs).rgb, LUM), dot(texture2D(uGround, gu - vec2(0.0, E) / gs).rgb - texture2D(uGround, gu + vec2(0.0, E) / gs).rgb, LUM)); edge2 = sign(edge2) * max(abs(edge2) - 0.014, 0.0) * 0.5;
        paint *= (0.9 + gn(vW.xz * 0.9) * 0.2) * mix(1.0, 0.84, uWet); diffuseColor.rgb = mix(paint, vColor.rgb * (0.88 + gn(vW.xz * 1.4 + vW.y) * 0.24), vRock);
        if (uGrid.z > 0.0) {
          vec2 cell = (vW.xz - uGrid.xy) / uGrid.z;
          vec2 edge = abs(fract(cell) - 0.5) * uGrid.z;
          float d = uGrid.z * 0.5 - max(edge.x, edge.y);
          float aa = max(fwidth(d) * 0.6, 0.015);
          ivec2 at = ivec2(floor(cell));
          if (all(greaterThanEqual(at, ivec2(0))) && all(lessThan(at, textureSize(uCells, 0)))) {
            float state = texelFetch(uCells, at, 0).r;
            float line = smoothstep(0.09 - aa, 0.09 + aa, d) - smoothstep(0.30 - aa, 0.30 + aa, d);
            vec3 tint = state > 0.75 ? vec3(1.,0.92,0.68) : vec3(1.,0.10,0.08);
            diffuseColor.rgb = mix(diffuseColor.rgb, tint, step(0.1, state) * 0.50 * line);
          }
        }` : opt.rooted ? `#include <color_fragment>
        // At the foot it is the colour of the ground, and only towards the top its own.
        vec3 soil = texture2D(uGround, (mix(vRoot, vW.xz, 0.6) + uPaint.zw) / uPaint.xy).rgb; diffuseColor.rgb = mix(soil, mix(soil * 1.22, diffuseColor.rgb, ${opt.rooted.keep.toFixed(2)}), smoothstep(0.02, ${opt.rooted.top.toFixed(2)}, vUp));` : '#include <color_fragment>')
      .replace('#include <normal_fragment_maps>', opt.ground ? '#include <normal_fragment_maps>\n normal = normalize(normal + (viewMatrix * vec4(g0 - gx + edge2.x, 0.0, g0 - gz + edge2.y, 0.0)).xyz * 3.2 * (1.0 - vRock));' : '#include <normal_fragment_maps>')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        ${opt.rim ? 'float rim = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.2); gl_FragColor.rgb += uRim * rim * 0.55;' : ''}
        ${opt.alive ? '// Tells the last pass that this moves on its own.\n gl_FragColor.a = 2.0;' : ''}
        gl_FragColor.rgb = dusk(gl_FragColor.rgb, vW);`);
  };
  mat.customProgramCacheKey = () => `dusk${opt.sway ?? 0}${opt.grass ? 'b' : ''}${opt.alive ? 'a' : ''}${opt.rooted ? `s${opt.rooted.top}` : ''}${opt.rim ? 'r' : ''}${opt.ground ? 'g' : ''}`;
  return mat;
}
export const solidMat = () => duskify(new THREE.MeshLambertMaterial({ vertexColors: true }));
/** Self-lit parts: windows, embers, mushrooms. */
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
