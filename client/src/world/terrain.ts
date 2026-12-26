import * as THREE from 'three';
import { OPEN, WONDERS, GRANARIES, ROCKS, BRIDGES, CASTLES, FIELDS, H, HAMLETS, HOMES, HOUSES, ROADS, VILLAGE_R, W, bank, biomeAt, onBridge } from '../../../shared/map.ts';
import { C, GROUND, Geo, U, VIS_GLSL, duskify, rng, solidMat } from './geo.ts';
import { groundTexture, ponds } from './ground.ts';
import { shore, steepness } from './coast.ts';
import { LAND } from './theme.ts';

const hash = (i: number, j: number) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
function noise(x: number, z: number) {
  const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
}
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How far roads and buildings are, on a coarse grid: the land is level around them. */
const LV = 2; let LW = 0, LH = 0, LEVEL = new Float32Array(0);
function settle() {
  LW = Math.ceil((2 * GROUND.x) / LV) + 1; LH = Math.ceil((GROUND.n + GROUND.s) / LV) + 1; LEVEL = new Float32Array(LW * LH).fill(1);
  const press = (x: number, z: number, r0: number, r1: number) => { for (let j = Math.max(0, Math.floor((z - r1 + GROUND.n) / LV)); j <= Math.min(LH - 1, (z + r1 + GROUND.n) / LV); j++) for (let i = Math.max(0, Math.floor((x - r1 + GROUND.x) / LV)); i <= Math.min(LW - 1, (x + r1 + GROUND.x) / LV); i++) { const v = smooth(r0, r1, Math.hypot(i * LV - GROUND.x - x, j * LV - GROUND.n - z)); if (v < LEVEL[j * LW + i]) LEVEL[j * LW + i] = v; } };
  // Include the terrain mesh jitter and interpolation margin around doorsteps.
  for (const p of WONDERS) press(p.x, p.z, 10, 18);
  for (const p of ROADS.flat()) press(p.x, p.z, 3, 17); for (const c of CASTLES) press(c.x, c.z, OPEN ? 64 : 17, OPEN ? 84 : 30); for (const c of GRANARIES) press(c.x, c.z, 8, 16); for (const c of ROCKS) press(c.x, c.z, 8, 15); for (const h of HOMES) press(h.x, h.z, 15, 25); HAMLETS.forEach((h, i) => press(h.x, h.z, VILLAGE_R[i] + 4, VILLAGE_R[i] + 13)); for (const q of FIELDS) press(q.x, q.z, q.r, q.r + 9); for (const h of HOUSES) press(h.x, h.z, 5, 12); for (const q of ponds()) press(q.x, q.z, q.r + 2, q.r + 10);
}
function level(x: number, z: number) {
  const u = Math.max(0, Math.min(LW - 1.001, (x + GROUND.x) / LV)), v = Math.max(0, Math.min(LH - 1.001, (z + GROUND.n) / LV)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = j * LW + i;
  return (LEVEL[a] * (1 - f) + LEVEL[a + 1] * f) * (1 - g) + (LEVEL[a + LW] * (1 - f) + LEVEL[a + LW + 1] * f) * g;
}
/** Hills are higher in the snow and flat in the swamp; the change is gradual. */
function rough(x: number, z: number) { let s = 0; for (const [a, b] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]]) s += LAND[biomeAt({ x: x + a, z: z + b })].hill; return s / 5; }
/** Ground height: rolling land with level roads and yards, rock walls outside the valley. */
export function height(x: number, z: number): number {
  const p = { x, z }, k = level(x, z); let y = 0;
  if (k > 0.01) { const n = noise(x * 0.042 + 5, z * 0.042), m = noise(x * 0.11, z * 0.11 + 9); y = k * rough(x, z) * (Math.max(0, n - 0.32) * 6.4 + (m - 0.5) * 1.3); }
  // The land ends in beaches, and here and there in cliffs that fall straight into the sea.
  const s = shore(x, z); if (s < 13) {
    const cut = steepness(x, z), up = y + cut * (0.8 + noise(x * 0.09, z * 0.09) * 2.2) * smooth(13, 7, s), beach = s > 0 ? THREE.MathUtils.lerp(-1.32, y + 0.15, smooth(0, 11, s)) : -1.32 - Math.min(3.4, -s * 0.3), edge = s > 1.6 + noise(x * 0.3, z * 0.3) * 2.4 ? up : -4.2;
    y = cut > 0.5 ? edge : beach + (cut > 0 && s > 5 ? (up - beach) * cut * smooth(5, 9, s) : 0);
  }
  const d = bank(p);
  return THREE.MathUtils.lerp(Math.min(-2.6, y), y, smooth(-0.6, 0.75, d + (hash(Math.floor(x * 0.7), Math.floor(z * 0.7)) - 0.5) * 0.5));
}
/** Height a unit stands at, bridges included. */
export function standY(x: number, z: number): number {
  const b = onBridge({ x, z }, 0.4);
  return b ? Math.max(height(x, z), 0.35 + 1.15 * (1 - (b.l / (b.b.len / 2 + 0.4)) ** 2)) : height(x, z);
}

/** In the open lands the painting is read once per small facet, so the ground is cut like everything that stands on it and stays sharp from close by. */
function facets(mat: THREE.MeshLambertMaterial) {
  const base = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (s, r) => {
    base.call(mat, s, r); s.fragmentShader = s.fragmentShader.replace('vec3 paint = texture2D(uGround, gu).rgb;', `
        // Bent rows of triangles; each takes one colour. From afar they melt into the painting.
        vec2 fw = vW.xz + vec2(gn(vW.xz * 0.55), gn(vW.xz * 0.55 + 31.0)) * 1.5, fs = vec2(fw.x - fw.y * 0.577, fw.y * 1.155) * 1.25, fi = floor(fs), ff = fs - fi; float up3 = step(1.0, ff.x + ff.y);
        vec2 fc = fi + mix(vec2(0.333), vec2(0.667), up3), mid = vec2(fc.x + fc.y * 0.5, fc.y * 0.866) / 1.25 - (fw - vW.xz);
        float close3 = 1.0 - smoothstep(0.10, 0.24, length(fwidth(vW.xz))), tone3 = gh(fi + up3 * 17.3) - 0.5;
        vec2 gx3 = dFdx(gu), gy3 = dFdy(gu); vec3 paint = mix(texture2D(uGround, gu).rgb, textureGrad(uGround, (mid + uPaint.zw) / gs, gx3, gy3).rgb * (1.0 + tone3 * 0.09), close3);
        // Grass is no sheet of paper: its facets are soft, with a mottle of dry and lush blades that fades with the distance.
        float green3 = smoothstep(0.0, 0.05, paint.g - max(paint.r, paint.b)), fine3 = 1.0 - smoothstep(0.05, 0.16, length(fwidth(vW.xz))), mot = gn(vW.xz * 1.3 + 9.0) * 0.5 + gn(vW.xz * vec2(4.2, 3.1)) * 0.3 * close3 + gn(vW.xz * vec2(11.0, 7.0)) * 0.2 * fine3 - 0.25 - 0.15 * close3 - 0.1 * fine3;
        paint = mix(paint, mix(paint, texture2D(uGround, gu).rgb, 0.55) * (1.0 + mot * vec3(0.62, 0.46, 0.30)), green3);`);
  };
  mat.customProgramCacheKey = () => `${key}f`; return mat;
}
export function buildTerrain(): THREE.Object3D {
  settle(); const group = new THREE.Group(), r = rng(3), step = OPEN ? 1.5 : 1.25;
  const X = GROUND.x, N = GROUND.n, S = GROUND.s;
  const nx = Math.round((2 * X) / step), nz = Math.round((N + S) / step);
  const px = new Float32Array((nx + 1) * (nz + 1)), py = new Float32Array(px.length), pz = new Float32Array(px.length);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const k = j * (nx + 1) + i, x = -X + i * step + (r() - 0.5) * 0.55, z = -N + j * step + (r() - 0.5) * 0.55;
    px[k] = x; pz[k] = z; py[k] = height(x, z);
  }
  const col = (h: string) => new THREE.Color(h), rock = ['#a08c86', '#8d7b7c', '#786a72', '#b39d90'].map(col), soil = ['#a07a58', '#8c6a4e', '#785a46', '#b38c66'].map(col);
  // Chunks, so that whatever is off screen costs nothing.
  const chunk = 34, chunks = new Map<string, { p: number[]; c: number[]; k: number[]; n: number[] }>(), out = new THREE.Color();
  const tints = new Map(Object.entries(LAND).map(([n, l]) => [n, new THREE.Color(l.cliff)])), tint = (x: number, z: number) => tints.get(biomeAt({ x, z }))!;
  // One steep facet among gentle ones is a dark splinter, so open ground is lit smoothly. Banks and rocks keep their edges.
  const slopeAt = (n: number) => { const i = n % (nx + 1), l = i ? n - 1 : n, e = i < nx ? n + 1 : n, u = n > nx ? n - nx - 1 : n, d = n + nx + 1 < py.length ? n + nx + 1 : n, a = (py[l] - py[e]) / (px[e] - px[l]), b = (py[u] - py[d]) / (pz[d] - pz[u]), L = Math.hypot(a, b, 1); return [a / L, 1 / L, b / L]; };
  const face = (a: number, b: number, c: number) => {
    const x = (px[a] + px[b] + px[c]) / 3, z = (pz[a] + pz[b] + pz[c]) / 3, slope = Math.max(py[a], py[b], py[c]) - Math.min(py[a], py[b], py[c]), d = bank({ x, z });
    const river = d < 1.5 && d > -4, k = slope > (river ? 0.42 : Math.abs(x) < W / 2 - 4 && Math.abs(z) < H / 2 - 4 ? 9 : 1.25) || d < -0.3 ? 1 : 0;
    out.copy((river && Math.abs(x) < W / 2 ? soil : rock)[Math.floor(r() * 4)]).multiply(tint(x, z)).multiplyScalar(0.94 + r() * 0.12);
    const key = `${Math.floor((x + 500) / chunk)},${Math.floor((z + 500) / chunk)}`;
    let q = chunks.get(key); if (!q) chunks.set(key, (q = { p: [], c: [], k: [], n: [] }));
    for (const n of [a, b, c]) { q.p.push(px[n], py[n], pz[n]); q.c.push(out.r, out.g, out.b); q.k.push(k); if (OPEN) { if (k) q.n.push(NaN, 0, 0); else q.n.push(...slopeAt(n)); } }
  };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    if ((i + j) % 2) { face(a, c, b); face(b, c, d); } else { face(a, c, d); face(a, d, b); }
  }
  const base = duskify(new THREE.MeshLambertMaterial({ vertexColors: true }), { ground: groundTexture }), mat = OPEN ? facets(base) : base;
  for (const q of chunks.values()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(q.c, 3)); g.setAttribute('aRock', new THREE.Float32BufferAttribute(q.k, 1)); g.computeVertexNormals();
    if (OPEN) { const v = g.attributes.normal.array; for (let i = 0; i < v.length; i += 3) if (!Number.isNaN(q.n[i])) { v[i] = q.n[i]; v[i + 1] = q.n[i + 1]; v[i + 2] = q.n[i + 2]; } }
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
  }
  group.add(water(), bridges());
  return group;
}

function water() {
  const g0 = new THREE.PlaneGeometry(2 * GROUND.x, GROUND.n + GROUND.s, GROUND.x, (GROUND.n + GROUND.s) / 2).rotateX(-Math.PI / 2).toNonIndexed(), p = g0.attributes.position;
  // Keep only triangles near the river.
  const pos: number[] = [], bk: number[] = [], sea: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    const t = [0, 1, 2].map((k) => ({ x: p.getX(i + k), z: p.getZ(i + k) + (GROUND.s - GROUND.n) / 2 })), e = t.map((q) => shore(q.x, q.z)), d = t.map((q, k) => Math.min(bank(q), e[k]));
    if (Math.min(...d) > 2.6) continue;
    t.forEach((q, k) => { pos.push(q.x, 0, q.z); bk.push(d[k]); sea.push(smooth(9, -3, e[k])); });
  }
  // The open sea in large squares, as far as the eye reaches.
  { const X = GROUND.x, N = GROUND.n, S = GROUND.s, F = 1500, tile = (x0: number, x1: number, z0: number, z1: number) => { const nx = Math.ceil((x1 - x0) / 70), nz = Math.ceil((z1 - z0) / 70); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = x0 + ((x1 - x0) * i) / nx, b = x0 + ((x1 - x0) * (i + 1)) / nx, c = z0 + ((z1 - z0) * j) / nz, e = z0 + ((z1 - z0) * (j + 1)) / nz; for (const [x, z] of [[a, c], [a, e], [b, e], [a, c], [b, e], [b, c]]) { pos.push(x, 0, z); bk.push(-30); sea.push(1); } } }; tile(-F, F, -F, -N); tile(-F, F, S, F); tile(-F, -X, -N, S); tile(X, F, -N, S); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aBank', new THREE.Float32BufferAttribute(bk, 1)); g.setAttribute('aSea', new THREE.Float32BufferAttribute(sea, 1));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: U, blending: THREE.NoBlending,
    vertexShader: /* glsl */ `attribute float aBank, aSea; varying float vB, vS; varying vec3 vW; uniform float uTime;
      void main() { vec3 q = position; float u = 0.8 * q.x - 0.6 * q.z, v = 0.6 * q.x + 0.8 * q.z;
        q.y = -1.25 + sin(u * 0.35 + uTime * 0.9) * 0.05; vB = aBank; vS = aSea; vW = q; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0); }`,
    fragmentShader: /* glsl */ `varying float vB, vS; varying vec3 vW; ${VIS_GLSL}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() { float u = 0.8 * vW.x - 0.6 * vW.z, v = 0.6 * vW.x + 0.8 * vW.z, t = uTime * 0.55;
        // Teal near the shallows, violet where the sky is reflected.
        vec3 teal = mix(vec3(0.05, 0.27, 0.27), vec3(0.035, 0.125, 0.16), uDusk), blue = mix(vec3(0.045, 0.185, 0.30), vec3(0.045, 0.085, 0.165), uDusk), viol = mix(vec3(0.11, 0.22, 0.33), vec3(0.12, 0.085, 0.195), uDusk);
        float w = noise(vec2(u * 0.07 - t * 0.1, v * 0.16));
        vec3 c = mix(blue, viol, smoothstep(-30.0, 75.0, u + (w - 0.5) * 60.0)); c = mix(c, teal, smoothstep(0.45, 0.8, noise(vec2(u * 0.11 - t * 0.15, v * 0.2 + 7.0))) * 0.7);
        float n = noise(vec2(u * 0.16 - t * 0.5, v * 0.75 + noise(vec2(u * 0.12 - t * 0.3, v * 0.3)) * 2.6));
        c *= 0.86 + 0.32 * n; c = mix(c, mix(vec3(0.40, 0.54, 0.55), vec3(0.17, 0.27, 0.35), uDusk), smoothstep(0.70, 0.78, n) * 0.24);
        // Long flowing lines.
        float l = abs(fract(v * 0.42 + noise(vec2(u * 0.1 - t * 0.35, v * 0.25)) * 1.5) - 0.5); c += vec3(0.16, 0.24, 0.31) * smoothstep(0.035, 0.0, l) * smoothstep(0.45, 0.8, noise(vec2(u * 0.2 - t * 0.9, v * 0.6 + 3.0)));
        float shore = -0.22 + sin(u * 0.9 + uTime * 0.8) * 0.1 + noise(vec2(u, v) * 0.8) * 0.25;
        c = mix(c, c * 0.72, smoothstep(-1.6, -0.5, vB)); c += vec3(0.15, 0.23, 0.28) * smoothstep(shore - 0.12, shore, vB) * 0.6;
        if (vS > 0.001) {
          // The sea: turquoise over the sand, deep blue farther out, swell, breakers that roll in, a few white caps.
          vec2 p = vW.xz; float swell = noise(p * 0.035 + vec2(t * 0.12, t * 0.07)), chop = noise(p * vec2(0.22, 0.5) + vec2(t * 0.5, -t * 0.35)), fine = noise(p * vec2(0.7, 1.3) - vec2(t * 0.7, t * 0.4));
          vec3 deep = mix(vec3(0.018, 0.115, 0.215), vec3(0.03, 0.06, 0.14), uDusk), mid = mix(vec3(0.03, 0.215, 0.31), vec3(0.05, 0.10, 0.19), uDusk), low = mix(vec3(0.085, 0.42, 0.42), vec3(0.09, 0.19, 0.26), uDusk);
          vec3 s = mix(deep, mid, smoothstep(-34.0, -13.0, vB + (swell - 0.5) * 16.0)); s = mix(s, low, smoothstep(-13.0, -1.0, vB + (swell - 0.5) * 5.0)); s *= 0.82 + swell * 0.26 + (chop - 0.5) * 0.3; s += vec3(0.10, 0.17, 0.19) * smoothstep(0.66, 0.82, chop * 0.65 + fine * 0.35) * 0.55;
          float near = 1.0 - smoothstep(130.0, 420.0, distance(cameraPosition, vW)); chop = mix(0.5, chop, 0.25 + near * 0.75); fine *= near; float roll = fract(vB * 0.085 + uTime * 0.05 + noise(p * 0.05) * 1.1), torn = noise(p * 0.42 + t * 0.15), br = smoothstep(0.86, 0.97, roll) * (1.0 - smoothstep(0.97, 1.0, roll)) * smoothstep(-20.0, -6.0, vB) * smoothstep(0.34, 0.6, torn);
          float caps = smoothstep(0.80, 0.87, noise(p * vec2(0.16, 0.34) + vec2(t * 0.4, t * 0.2))) * smoothstep(0.5, 0.75, fine) * smoothstep(-8.0, -20.0, vB), wash = smoothstep(-1.9, -0.2, vB + sin(uTime * 0.7 + noise(p * 0.08) * 9.0) * 0.8) * smoothstep(0.3, 0.62, noise(p * 0.9 + t * 0.3) + 0.12);
          s = mix(s, mix(vec3(0.62, 0.70, 0.70), vec3(0.34, 0.36, 0.46), uDusk), clamp(br * 0.75 + caps * 0.4 * near + wash * 0.8, 0.0, 0.9)); c = mix(c, s, vS);
        }
        // Zero alpha tells the last pass where to draw reflections.
        gl_FragColor = vec4(dusk(c, vW), uPlain);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false;
  return m;
}

function bridges() {
  const g = new Geo(8);
  for (const b of BRIDGES) g.at(b.x, 0, b.z, b.rot, () => {
    const n = 15, L = b.len + 0.8, y = (l: number) => 0.28 + 1.15 * (1 - (l / (L / 2)) ** 2);
    for (let i = 0; i < n; i++) {
      const l = -L / 2 + (L * (i + 0.5)) / n, tilt = Math.atan((-2 * 1.15 * l) / (L / 2) ** 2);
      g.box(b.w, 0.2, L / n - 0.07, C.timber, 0, y(l), l, [-tilt, 0, 0], 0.12);
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i <= 6; i++) { const l = -L / 2 + 0.3 + ((L - 0.6) * i) / 6; g.box(0.26, 1.35, 0.26, C.timberDark, s * (b.w / 2 - 0.1), y(l) + 0.6, l); }
      for (let i = 0; i < 6; i++) {
        const a = -L / 2 + 0.3 + ((L - 0.6) * i) / 6, c = a + (L - 0.6) / 6, t = Math.atan2(y(c) - y(a), c - a);
        for (const h of [1.12, 0.62]) g.box(0.16, 0.17, (c - a) * 1.06, C.timber, s * (b.w / 2 - 0.1), (y(a) + y(c)) / 2 + h, (a + c) / 2, [-t, 0, 0]);
      }
      for (const l of [-3.2, 3.2]) g.box(0.42, 3.4, 0.42, C.timberDark, s * (b.w / 2 - 0.4), -0.9, l);
    }
  });
  const m = new THREE.Mesh(g.build(), solidMat()); m.castShadow = m.receiveShadow = true;
  return m;
}
