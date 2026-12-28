import { landscape, turf } from './turf.ts';
import { strata, STRATA_GLSL } from './strata.ts';
import { wearMap } from './wear.ts';
import * as THREE from 'three';
import { MAP, OPEN, BRIDGES, H, W, MOUNDS, bank, biomeAt, crag, mound, onBridge } from '../../../shared/map.ts';
import { C, GROUND, Geo, U, VIS_GLSL, duskify, rng, solidMat } from './geo.ts';
import { lift, noise, smooth } from '../../../shared/relief.ts';
import { groundTexture } from './ground.ts';
import { shore, steepness } from './coast.ts';
import { LAND } from './theme.ts';

const hash = (i: number, j: number) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
/** Ground height: rolling land with level roads and yards, rock walls outside the valley. */
export function height(x: number, z: number): number {
  const p = { x, z }; let y = lift(x, z);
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

/**
 * Slopes and crags of the open lands below Ultra, which has a richer rock of its own. Rock is not a matter of whole triangles: every pixel decides, with a ragged edge. It is hewn into blocks that lie in
 * layers, and whatever grows or falls on the land also settles on its ledges. Where a hill is only steep, the turf creeps down in steps and shows some earth.
 */
const CLIFF = /* glsl */ `
        vec3 wn = inverseTransformDirection(normalize(vNormal), viewMatrix), chip = vec3(0.0); float stony = vRock;
        if (uLandscape) diffuseColor.rgb = mix(paint, rockPaint * (0.88 + gn(vW.xz * 1.4 + vW.y) * 0.24), vRock); else { float ragged = gn(vW.xz * 0.55 + vW.y * 0.6); stony = smoothstep(0.42, 0.56, vRock + (ragged - 0.5) * 0.5);
        float lean = smoothstep(0.24, 0.62, length(wn.xz) / max(wn.y, 0.05)) * (1.0 - stony);
        if (lean > 0.0) {
          float steps = vW.y * 1.5 + ragged * 1.7, tread = abs(fract(steps) - 0.5) * 2.0, soft = fwidth(steps), bare = smoothstep(0.50, 0.74, gn(vW.xz * 0.33 + 5.0) * 0.6 + gn(vW.xz * 1.7) * 0.4);
          paint *= mix(vec3(1.0), vec3(0.93, 0.89, 0.84), lean); paint *= 1.0 + (smoothstep(0.45, 0.95, tread) - 0.42) * 0.08 * lean * (1.0 - smoothstep(0.25, 0.8, soft));
          paint = mix(paint, mix(paint, vColor.rgb, 0.45) * 0.86, lean * bare * 0.5);
        }
        diffuseColor.rgb = paint;
        if (stony > 0.0) {
          // Large broken faces, taller than wide, and smaller chips on them.
          vec3 bend = vec3(ragged, gn(vW.zy * 0.4), gn(vW.zx * 0.45 + 7.0)) - 0.5, big = hewn(vW * vec3(0.34, 0.21, 0.34) + bend * 0.9), small = hewn(vW * vec3(0.85, 0.62, 0.85) + bend * 0.8 + 31.0);
          float near4 = 1.0 - smoothstep(0.3, 0.9, length(fwidth(vW))), bed = vW.y * 0.42 + bend.x * 0.9 + bend.z * 0.7 + big.x * 0.35, layer = fract(bed), kind = gh(vec2(floor(bed), 4.0));
          vec3 stone = vColor.rgb * (0.86 + big.y * 0.22) * (0.94 + small.x * 0.12 * near4) * mix(0.86, 1.12, kind) * mix(0.80, 1.06, smoothstep(0.0, 0.22, layer));
          stone = mix(stone, stone * vec3(1.12, 0.99, 0.84), smoothstep(0.35, 0.8, gn(vW.xz * 0.12 + vW.y * 0.15)) * 0.8);
          // Ledges carry whatever covers the land: wide ones where the rock lies back, thin ones on top of a layer.
          float rest = wn.y + (gn(vW.xz * 0.9 + 3.0) - 0.5) * 0.34, ledge = max(smoothstep(0.60, 0.72, rest), smoothstep(0.80, 0.92, layer) * smoothstep(0.36, 0.56, rest + kind * 0.16 - 0.06) * 0.9) * smoothstep(0.0, 0.4, vW.y);
          chip = (big - 0.5) * vec3(1.25, 0.6, 1.25) + (small - 0.5) * vec3(0.55, 0.45, 0.55) * near4; chip.y += 0.15; stony *= 1.0 - ledge; diffuseColor.rgb = mix(paint, stone, stony);
        } }`;
const HEWN = /* glsl */ `vec3 hewn(vec3 q) {
  vec3 base = floor(q - 0.5), who = vec3(0.0); float first = 9.0;
  for (int i = 0; i < 8; i++) { vec3 c = base + vec3(float(i & 1), float((i >> 1) & 1), float(i >> 2)), h = fract(sin(vec3(dot(c, vec3(127.1, 311.7, 74.7)), dot(c, vec3(269.5, 183.3, 246.1)), dot(c, vec3(113.5, 271.9, 124.6)))) * 43758.5453), o = c + 0.22 + h * 0.56 - q; float l = dot(o, o); if (l < first) { first = l; who = h; } }
  return who; }
`;
/** Grass of the open lands is no sheet of paper: a mottle of dry and lush blades, which fades with the distance. */
function mottled(mat: THREE.MeshLambertMaterial, hasSnow: boolean) {
  const base = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (s, r) => {
    base.call(mat, s, r);
    s.uniforms.uStrata = strata;
    s.uniforms.uHasSnow = { value: hasSnow };
    s.vertexShader = 'uniform bool uLandscape; varying vec4 vSlope;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', `
      #include <beginnormal_vertex>
      vSlope = vec4(normal, 1.0 - aRock.y);`);
    s.uniforms.uWear = wearMap;
    s.uniforms.uLandscape = landscape;
    s.uniforms.uTurf = turf;
    s.uniforms.uCliff = { value: new THREE.Color(MAP === 'wells' ? '#b36743' : MAP === 'gorge' ? '#996c61' : MAP === 'pass' ? '#777781' : '#887467') };
    s.vertexShader = s.vertexShader.replace('vBaseRock = step(0.5, aRock.x);', 'vBaseRock = aRock.x;');
    s.fragmentShader = STRATA_GLSL + 'varying vec4 vSlope; uniform vec3 uCliff; uniform sampler2D uWear, uTurf; uniform bool uLandscape, uHasSnow;\n' + s.fragmentShader.replace('void main() {', `${HEWN}void main() {`).replace('diffuseColor.rgb = mix(paint, rockPaint * (0.88 + gn(vW.xz * 1.4 + vW.y) * 0.24), vRock);', CLIFF)
      .replace('* 3.2 * (1.0 - vRock));', '* 3.2 * (1.0 - stony) + (viewMatrix * vec4(chip, 0.0)).xyz * stony);').replace('smoothstep(0.0, 0.08, paint.g - paint.b) * (1.0 - vRock)', 'smoothstep(0.0, 0.08, paint.g - paint.b) * (1.0 - stony)')
      .replace('vec3 paint = texture2D(uGround, gu).rgb;', `vec3 paint = texture2D(uGround, gu).rgb;
        float wide3 = length(fwidth(vW.xz)), close3 = 1.0 - smoothstep(0.10, 0.24, wide3), fine3 = 1.0 - smoothstep(0.05, 0.16, wide3), green3 = smoothstep(0.0, 0.05, paint.g - max(paint.r, paint.b));
        float patchNoise = gn(vW.xz * 1.3 + 9.0), grain = gn(vW.xz * vec2(4.2, 3.1));
        float mot, fleck = 0.0;
        if (uLandscape) {
          // Keep the strokes anchored to the earth. Rotate the larger sampling
          // grid so tufts and patches don't form a repeating checkerboard.
          vec2 uv = vW.xz / 14.0;
          vec2 field = texture2D(uTurf, uv).rg - 0.5;
          float drift = texture2D(uTurf, mat2(0.8, 0.6, -0.6, 0.8) * uv / 3.7).r - 0.5;
          fleck = field.g * close3;
          mot = (patchNoise - 0.5) * 0.5 + (grain - 0.5) * 0.3 * close3 + fleck * 0.28;
          // Interleave neighbouring patches of paint, retaining paths and yards.
          vec4 surface = texture2D(uStrata, uv * 1.76);
          float erosion = surface.g - 0.5;
          float scatter = erosion * 0.80 + mot * 0.83 + fleck * 0.46;
          vec2 offset = vec2(erosion + fleck * 0.38, mot - erosion * 0.44) * 2.4;
          vec3 loose = textureGrad(uGround, gu + offset / gs, dFdx(gu), dFdy(gu)).rgb;
          // Reuse the same neighbour for edge relief instead of sampling four
          // more anisotropically filtered texels from the full-size map.
          float ridge = clamp(dot(paint - loose, LUM), -0.17, 0.17);
          bump = (surface.ba * 255.0 - 128.0) / 2048.0 + offset * ridge * 0.69;
          baked = true;
          paint = mix(paint, loose, 0.74);
          // Break up the edge of a drift into snow, slush and exposed earth.
          float ice = uHasSnow ? smoothstep(0.15, 0.65, paint.b) : 0.0;
          float driftEdge = ice * (1.0 - ice) * 4.0;
          float snow = smoothstep(0.38, 0.62, ice + scatter * 0.84);
          vec3 exposed = mix(vec3(0.19, 0.22, 0.104), paint * vec3(0.78, 0.83, 0.52), 0.45);
          paint = mix(paint, mix(exposed, vec3(0.69, 0.78, 0.89), snow), driftEdge * 0.84);
          green3 = smoothstep(0.0, 0.05, paint.g - max(paint.r, paint.b));
          float sun = (1.0 - 0.65 * uGloom) * (1.0 - 0.45 * uDusk);
          float warmth = smoothstep(0.34, 0.94, gn(vW.xz * 0.052 + 2.8) + mot * 0.32);
          float straw = (field.r * 1.32 + drift * 0.49) * close3;
          vec3 grass = mix(vec3(0.49, 0.64, 0.41), vec3(1.25, 1.19, 0.51), warmth);
          grass *= max(vec3(0.16), 1.0 + mot * 0.68 + straw * vec3(1.18, 0.90, 0.52));
          paint *= mix(vec3(1.0), grass, green3 * sun);
          paint *= 1.0 + (mot * 0.48 + erosion * 0.23 + fleck * 0.21) * (1.0 - green3) * (1.0 - ice * 0.69);
          // Snow settles on ledges, earth climbs in sheltered pockets. Blend
          // projections on steep slopes so the grain never stretches vertically.
          vec3 hill = vSlope.xyz;
          float pitch = 1.0 - vSlope.y + scatter * 0.21;
          float bank = (1.0 - smoothstep(-1.22, 0.01, vW.y)) * smoothstep(0.035, 0.16, 1.0 - hill.y);
          vRock = max(bank, smoothstep(0.09 + 0.09 * ice, 0.245 + 0.09 * ice, pitch));
          paint *= vSlope.w;
          vec3 p = vW * vec3(0.052, 0.082, 0.052);
          p.y += dot(p.xz, vec2(0.15, -0.23));
          vec3 dx = dFdx(p), dy = dFdy(p);
          if (vRock > 0.001) {
            float fault = textureGrad(uStrata, p.xz * 0.49, dx.xz * 0.49, dy.xz * 0.49).g - 0.5;
            p.y += fault * 0.135 + erosion * 0.018;
            float slab = bedrock(p, hill, dx, dy);
            vec3 stone = mix(uCliff, vec3(0.163, 0.183, 0.232), ice * 0.84);
            vec3 silt = mix(vec3(0.155, 0.097, 0.049), vec3(0.064, 0.088, 0.069), bank);
            rockPaint = mix(stone, silt, bank);
            rockPaint *= max(0.23, 1.04 + (slab - 0.5) * 1.61 + scatter * 0.29 + fault * 0.88);
            rockPaint *= vSlope.w * mix(1.0, 0.72, uWet);
            paint *= 1.0 - 0.26 * smoothstep(0.03, 0.18, pitch);
          }
        } else {
          mot = patchNoise * 0.5 + grain * 0.3 * close3 + gn(vW.xz * vec2(11.0, 7.0)) * 0.2 * fine3 - 0.25 - 0.15 * close3 - 0.1 * fine3;
          paint *= mix(vec3(1.0), 1.0 + mot * vec3(0.62, 0.46, 0.30), green3);
        }
        vec4 marks = texture2D(uWear, vW.xz / uLand + 0.5);
        float traffic = max(marks.r, marks.g);
        // Break up the edges with the existing grass grain. Keep stone and snow visible.
        float dirt = smoothstep(0.06, 0.88, traffic + mot * (uLandscape ? 0.55 : 0.76) - 0.035);
        float dust = marks.b * 2.0 - 1.004;
        vec3 soil = vec3(0.36, 0.211, 0.102) * (0.83 + mot * 0.54 + 0.18 * patchNoise);
        if (uLandscape) soil *= vec3(1.19, 1.04, 0.65) * (1.0 + fleck * 0.20);
        soil *= 1.0 - 0.38 * uWet;
        soil *= 1.0 + min(dust, 0.0) * 0.85;
        soil += vec3(0.43, 0.345, 0.21) * max(dust, 0.0) * (grain + 0.37);
        float path = dirt * smoothstep(0.0, 0.22, traffic);
        paint = mix(paint, soil, path * (0.52 + 0.39 * green3));
        // Rain collects in shallow, compacted patches and subsides with the existing wetness.
        float puddle = smoothstep(0.745, 0.88, patchNoise + mot * 0.12) * path * smoothstep(0.24, 0.83, uWet);
        paint = mix(paint, vec3(0.124, 0.143, 0.163) * (0.85 + grain * 0.3), puddle * 0.82);`)
      .replace('gl_FragColor.rgb = dusk(', `
        gl_FragColor.rgb += (vec3(0.63, 0.26, 0.058) * marks.a * uDusk * uDusk
          + vec3(0.035, 0.042, 0.056) * puddle) * (1.0 - stony);
        gl_FragColor.rgb = dusk(`);
  };
  mat.customProgramCacheKey = () => `${key}i`; return mat;
}
export function buildTerrain(): THREE.Object3D {
  const group = new THREE.Group(), r = rng(3), step = OPEN ? 1.5 : 1.25;
  const X = GROUND.x, N = GROUND.n, S = GROUND.s;
  const nx = Math.round((2 * X) / step), nz = Math.round((N + S) / step);
  const px = new Float32Array((nx + 1) * (nz + 1)), py = new Float32Array(px.length), pz = new Float32Array(px.length);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const k = j * (nx + 1) + i, x = -X + i * step + (r() - 0.5) * 0.55, z = -N + j * step + (r() - 0.5) * 0.55;
    px[k] = x; pz[k] = z; py[k] = height(x, z);
  }
  const col = (h: string) => new THREE.Color(h), rock = ['#a08c86', '#8d7b7c', '#786a72', '#b39d90'].map(col), soil = ['#a07a58', '#8c6a4e', '#785a46', '#b38c66'].map(col);
  // Chunks, so that whatever is off screen costs little. Each is one more thing to ask about and to draw, so they are not small.
  const chunk = 68, chunks = new Map<string, { p: number[]; c: number[]; k: number[]; n: number[]; s: number[] }>(), out = new THREE.Color();
  let hasSnow = false;
  const tints = new Map(Object.entries(LAND).map(([n, l]) => [n, new THREE.Color(l.cliff)])), tint = (x: number, z: number) => {
    const biome = biomeAt({ x, z });
    if (biome === 'snow') hasSnow = true;
    return tints.get(biome)!;
  };
  // One steep facet among gentle ones is a dark splinter, so open ground is lit smoothly. Banks and rocks keep their edges.
  const own = new Float32Array(OPEN ? px.length * 4 : 0), blend = new THREE.Color(); if (OPEN) for (let n = 0; n < px.length; n++) own[n * 4] = -1;
  const slopeAt = (n: number) => { const i = n % (nx + 1), l = i ? n - 1 : n, e = i < nx ? n + 1 : n, u = n > nx ? n - nx - 1 : n, d = n + nx + 1 < py.length ? n + nx + 1 : n, a = (py[l] - py[e]) / (px[e] - px[l]), b = (py[u] - py[d]) / (pz[d] - pz[u]), L = Math.hypot(a, b, 1); return [a / L, 1 / L, b / L]; };
  // One sample per grid point, shared by every incident face even across
  // chunk borders. Valleys and the feet of cliffs receive less skylight.
  const shade = new Uint8Array(OPEN ? py.length : 0);
  if (OPEN) for (let n = 0; n < py.length; n++) {
    const i = n % (nx + 1), stride = 3 * (nx + 1);
    if (i < 3 || i > nx - 3 || n < stride || n + stride >= py.length) continue;
    const bend = py[n - 3] + py[n + 3] + py[n - stride] + py[n + stride] - 4 * py[n];
    shade[n] = Math.min(112, Math.max(0, Math.round((bend - 0.9) * 9)));
  }
  /** How much of a crag a corner is, and the colour of its stone. */
  const stone = (n: number) => {
    const at = n * 4; if (own[at] >= 0) return at; const x = px[n], z = pz[n], d = bank({ x, z }), s = slopeAt(n), g = Math.hypot(s[0], s[2]) / s[1], river = smooth(3, 1.5, d) * (Math.abs(x) < W / 2 ? 1 : 0), inside = Math.abs(x) < W / 2 - 4 && Math.abs(z) < H / 2 - 4, e = 0.6; let k = 0;
    if (MOUNDS.length) k = smooth(0.35, 1.15, Math.hypot(mound({ x: x + e, z }) - mound({ x: x - e, z }), mound({ x, z: z + e }) - mound({ x, z: z - e })) / (2 * e)); if (!inside) k = Math.max(k, smooth(0.7, 1.3, g)); if (d < 2.5) k = Math.max(k, smooth(0.4, 0.9, g), smooth(0.1, -0.5, d));
    const v = noise(x * 0.05 + 40, z * 0.05) * 3, i = Math.min(2, Math.floor(v)); out.copy(rock[i]).lerp(rock[i + 1], v - i); blend.copy(soil[i]).lerp(soil[i + 1], v - i); out.lerp(blend, river).multiply(tint(x, z)); own.set([k, out.r, out.g, out.b], at); return at;
  };
  const face = (a: number, b: number, c: number) => {
    if (OPEN) { const key = `${Math.floor(((px[a] + px[b] + px[c]) / 3 + 500) / chunk)},${Math.floor(((pz[a] + pz[b] + pz[c]) / 3 + 500) / chunk)}`; let q = chunks.get(key); if (!q) chunks.set(key, (q = { p: [], c: [], k: [], n: [], s: [] })); for (const n of [a, b, c]) { const at = stone(n); q.p.push(px[n], py[n], pz[n]); q.c.push(own[at + 1], own[at + 2], own[at + 3]); q.k.push(own[at]); q.s.push(shade[n]); q.n.push(...slopeAt(n)); } return; }
    const x = (px[a] + px[b] + px[c]) / 3, z = (pz[a] + pz[b] + pz[c]) / 3, slope = Math.max(py[a], py[b], py[c]) - Math.min(py[a], py[b], py[c]), d = bank({ x, z });
    const river = d < 1.5 && d > -4, k = slope > (river ? 0.42 : Math.abs(x) < W / 2 - 4 && Math.abs(z) < H / 2 - 4 ? 9 : 1.25) || d < -0.3 || crag({ x, z }) ? 1 : 0;
    out.copy((river && Math.abs(x) < W / 2 ? soil : rock)[Math.floor(r() * 4)]).multiply(tint(x, z)).multiplyScalar(0.94 + r() * 0.12);
    const key = `${Math.floor((x + 500) / chunk)},${Math.floor((z + 500) / chunk)}`;
    let q = chunks.get(key); if (!q) chunks.set(key, (q = { p: [], c: [], k: [], n: [], s: [] }));
    for (const n of [a, b, c]) { q.p.push(px[n], py[n], pz[n]); q.c.push(out.r, out.g, out.b); q.k.push(k); }
  };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    if ((i + j) % 2) { face(a, c, b); face(b, c, d); } else { face(a, c, d); face(a, d, b); }
  }
  const base = duskify(new THREE.MeshLambertMaterial({ vertexColors: true }), { ground: groundTexture }), mat = OPEN ? mottled(base, hasSnow) : base;
  for (const q of chunks.values()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(q.c, 3)); if (OPEN) {
      // How much rock there is, and the shade of hollows, in the four bytes of one float.
      const packed = new Uint8Array(q.k.length * 4); q.k.forEach((k, i) => { packed[i * 4] = Math.round(k * 255); packed[i * 4 + 1] = q.s[i]; });
      g.setAttribute('aRock', new THREE.BufferAttribute(packed, 4, true)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q.n, 3));
    } else { g.setAttribute('aRock', new THREE.Float32BufferAttribute(q.k, 1)); g.computeVertexNormals(); }
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
  }
  group.add(water(), bridges());
  return group;
}

function water() {
  const g0 = new THREE.PlaneGeometry(2 * GROUND.x, GROUND.n + GROUND.s, GROUND.x, (GROUND.n + GROUND.s) / 2).rotateX(-Math.PI / 2).toNonIndexed(), p = g0.attributes.position;
  // Keep only triangles near the river.
  const chunks = new Map<string, { pos: number[]; bk: number[]; sea: number[] }>();
  const chunk = (x: number, z: number, size: number) => {
    const key = `${size},${Math.floor(x / size)},${Math.floor(z / size)}`;
    let q = chunks.get(key);
    if (!q) chunks.set(key, (q = { pos: [], bk: [], sea: [] }));
    return q;
  };
  for (let i = 0; i < p.count; i += 3) {
    const t = [0, 1, 2].map((k) => ({ x: p.getX(i + k), z: p.getZ(i + k) + (GROUND.s - GROUND.n) / 2 })), e = t.map((q) => shore(q.x, q.z)), d = t.map((q, k) => Math.min(bank(q), e[k]));
    if (Math.min(...d) > 2.6) continue;
    const { pos, bk, sea } = chunk(t[0].x, t[0].z, 110);
    t.forEach((q, k) => { pos.push(q.x, 0, q.z); bk.push(d[k]); sea.push(smooth(9, -3, e[k])); });
  }
  // The open sea in large squares, as far as the eye reaches.
  { const X = GROUND.x, N = GROUND.n, S = GROUND.s, F = 1500, tile = (x0: number, x1: number, z0: number, z1: number) => { const nx = Math.ceil((x1 - x0) / 70), nz = Math.ceil((z1 - z0) / 70); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = x0 + ((x1 - x0) * i) / nx, b = x0 + ((x1 - x0) * (i + 1)) / nx, c = z0 + ((z1 - z0) * j) / nz, e = z0 + ((z1 - z0) * (j + 1)) / nz; const { pos, bk, sea } = chunk(a, c, 420); for (const [x, z] of [[a, c], [a, e], [b, e], [a, c], [b, e], [b, c]]) { pos.push(x, 0, z); bk.push(-30); sea.push(1); } } }; tile(-F, F, -F, -N); tile(-F, F, S, F); tile(-F, -X, -N, S); tile(X, F, -N, S); }
  // Lakes and pools have no current: rounder ripples, slower, and few dabs of light.
  const still = MAP === 'mire' || MAP === 'fen' || MAP === 'wells';
  // Where the river splits around an island, a current drawn along one axis would cross the other arm.
  const split = MAP === 'cherry';
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uLandscape: landscape }, blending: THREE.NoBlending,
    vertexShader: /* glsl */ `attribute float aBank, aSea; varying float vB, vS; varying vec3 vW; uniform float uTime;
      void main() { vec3 q = position; float u = 0.8 * q.x - 0.6 * q.z, v = 0.6 * q.x + 0.8 * q.z;
        q.y = -1.25 + sin(u * 0.35 + uTime * 0.9) * 0.05; vB = aBank; vS = aSea; vW = q; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0); }`,
    fragmentShader: /* glsl */ `varying float vB, vS; varying vec3 vW; uniform bool uLandscape; ${VIS_GLSL}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float ripple(vec2 q, float crisp) { return noise(q) * 0.58 + noise(q * vec2(1.9, 2.4) + 3.7) * 0.30 + (uLandscape ? noise(q * vec2(4.1, 5.6) + 1.3) * 0.17 * crisp : 0.0); }
      void main() { float u = 0.8 * vW.x - 0.6 * vW.z, v = 0.6 * vW.x + 0.8 * vW.z, t = uTime * 0.55;
        // A painted river: the bed shows through at the bank, the middle is deep and green, and a broken current runs along it.
        const float CALM = ${still ? '0.38' : split ? '0.66' : '1.0'}; vec2 way = vec2(u, v); float foot = length(fwidth(vW.xz)), crisp = 1.0 - smoothstep(0.09, 0.42, foot), broad = noise(way * 0.13 + 4.0), mid2 = noise(way * vec2(0.5, 0.8) + vec2(-t * 0.12, 9.0));
        vec2 q0 = ${still ? 'vec2(u * 0.30 - t * 0.16, v * 0.46 + t * 0.07)' : split ? 'vec2(u * 0.40 - t * 0.34, v * 0.46 - t * 0.16)' : 'vec2(u * 0.24 - t * 0.62, v * 0.72)'} + (vec2(broad, noise(way.yx * 0.12)) - 0.5) * 2.6;
        float h0 = ripple(q0, crisp), hu = ripple(q0 + vec2(0.16, 0.0), crisp) - h0, hv = ripple(q0 + vec2(0.0, 0.16), crisp) - h0;
        float depth = smoothstep(-0.1, -3.7, vB + (broad - 0.5) * 2.0 + (mid2 - 0.5) * 0.9);
        float pebble = noise(way * 2.1) * 0.6 + noise(way * 4.7 + 8.0) * 0.4 * crisp;
        vec3 bed = mix(vec3(0.125, 0.125, 0.062), vec3(0.23, 0.205, 0.115), smoothstep(0.32, 0.72, pebble));
        vec3 c = mix(bed, vec3(0.052, 0.200, 0.178), smoothstep(0.0, 0.42, depth)); c = mix(c, vec3(0.020, 0.112, 0.140), smoothstep(0.34, 1.0, depth));
        c = mix(c, c * vec3(0.72, 0.98, 1.22), smoothstep(0.35, 0.75, broad) * 0.7);
        // Slopes of the ripples: one side takes the sky, the other shows the depth.
        float lit = clamp((hv * 0.85 - hu * 0.5) * 4.2, -1.0, 1.0);
        c *= 1.0 + lit * 0.34 * (0.35 + 0.65 * CALM); c += CALM * vec3(0.120, 0.168, 0.165) * smoothstep(0.12, 0.85, lit) * (0.45 + 0.55 * mid2);
        // Light dabs of the brush, drawn out by the current.
        float dab = noise(${split ? 'vec2(u * 1.15 - t * 0.6, v * 1.45 + h0 * 2.4)' : 'vec2(u * 0.55 - t * 1.05 * CALM, v * 2.7 + h0 * 1.6)'}), gate = smoothstep(0.46, 0.72, noise(vec2(u * 0.12 - t * 0.2, v * 0.34 + 2.0)));
        c += vec3(0.17, 0.215, 0.195) * smoothstep(0.70, 0.86, dab) * gate * 0.62 * CALM * CALM;
        if (uLandscape) {
          // Light broken up on the bed of the shallows, and sparks on the crests.
          float web = abs(noise(way * 1.15 + vec2(uTime * 0.11, h0 * 1.4)) - noise(way * 1.3 - vec2(uTime * 0.09, 5.0)));
          c += vec3(0.16, 0.17, 0.10) * smoothstep(0.075, 0.0, web) * (1.0 - smoothstep(0.1, 0.62, depth)) * crisp * 0.28;
          c += vec3(0.62, 0.56, 0.40) * smoothstep(0.60, 0.95, lit) * smoothstep(0.66, 0.84, noise(way * vec2(2.3, 5.2) + vec2(-t * 2.2, t * 0.5))) * crisp * (1.0 - uGloom) * 0.75;
        }
        // The shade under the bank and a torn hem of foam that comes and goes.
        c *= mix(1.0, 0.66, smoothstep(-1.5, -0.15, vB + (mid2 - 0.5) * 0.5));
        float lace = noise(way * 1.5 + vec2(-t * 0.35, 1.0)) * 0.62 + noise(way * vec2(3.4, 4.0) + vec2(-t * 0.5, t * 0.15)) * 0.38, beat = sin(uTime * 0.7 + noise(way * 0.2) * 9.0) * 0.09;
        float hem = smoothstep(-0.46, -0.10, vB + beat + (lace - 0.5) * 0.85) * smoothstep(0.30, 0.52, lace + 0.08), trail = smoothstep(0.075, 0.0, abs(vB + 0.98 - beat * 2.0 + (lace - 0.5) * 0.9)) * smoothstep(0.44, 0.64, noise(way * 0.7 + 11.0));
        c = mix(c, vec3(0.46, 0.53, 0.48), clamp(hem * 0.46 + trail * 0.22, 0.0, 0.7));
        c = mix(c, c * vec3(0.30, 0.33, 0.50), uDusk);
        if (vS > 0.001) {
          // The sea: turquoise over the sand, deep blue farther out, swell, breakers that roll in, a few white caps.
          vec2 p = vW.xz; float swell = noise(p * 0.035 + vec2(t * 0.12, t * 0.07)), chop = noise(p * vec2(0.22, 0.5) + vec2(t * 0.5, -t * 0.35)), fine = noise(p * vec2(0.7, 1.3) - vec2(t * 0.7, t * 0.4));
          vec3 deep = mix(vec3(0.018, 0.115, 0.215), vec3(0.03, 0.06, 0.14), uDusk), mid = mix(vec3(0.03, 0.215, 0.31), vec3(0.05, 0.10, 0.19), uDusk), low = mix(vec3(0.085, 0.42, 0.42), vec3(0.09, 0.19, 0.26), uDusk);
          vec3 s = mix(deep, mid, smoothstep(-34.0, -13.0, vB + (swell - 0.5) * 16.0)); s = mix(s, low, smoothstep(-13.0, -1.0, vB + (swell - 0.5) * 5.0)); s *= 0.82 + swell * 0.26 + (chop - 0.5) * 0.3; s += vec3(0.10, 0.17, 0.19) * smoothstep(0.66, 0.82, chop * 0.65 + fine * 0.35) * 0.55;
          float near = 1.0 - smoothstep(130.0, 420.0, distance(cameraPosition, vW)); chop = mix(0.5, chop, 0.25 + near * 0.75); fine *= near; float roll = fract(vB * 0.085 + uTime * 0.05 + noise(p * 0.05) * 1.1), torn = noise(p * 0.42 + t * 0.15), br = smoothstep(0.86, 0.97, roll) * (1.0 - smoothstep(0.97, 1.0, roll)) * smoothstep(-20.0, -6.0, vB) * smoothstep(0.34, 0.6, torn);
          float caps = smoothstep(0.80, 0.87, noise(p * vec2(0.16, 0.34) + vec2(t * 0.4, t * 0.2))) * smoothstep(0.5, 0.75, fine) * smoothstep(-8.0, -20.0, vB), wash = smoothstep(-1.9, -0.2, vB + sin(uTime * 0.7 + noise(p * 0.08) * 9.0) * 0.8) * smoothstep(0.3, 0.62, noise(p * 0.9 + t * 0.3) + 0.12);
          s = mix(s, mix(vec3(0.62, 0.70, 0.70), vec3(0.34, 0.36, 0.46), uDusk), clamp(br * 0.75 + caps * 0.4 * near + wash * 0.8, 0.0, 0.9)); c = mix(c, s, vS);
        }
        ${MAP === 'mire' ? '// Still water full of peat, with duckweed in the lee.\n float weed = smoothstep(0.56, 0.72, noise(vW.xz * 0.07 + 3.0) * 0.72 + noise(vW.xz * 0.5) * 0.28) * smoothstep(-26.0, -7.0, vB) * smoothstep(1.0, -0.6, vB); c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))) * vec3(0.72, 1.12, 0.74), 0.62); c = mix(c, mix(vec3(0.115, 0.215, 0.055), vec3(0.05, 0.085, 0.06), uDusk) * (0.8 + 0.5 * noise(vW.xz * 2.2)), weed * 0.72);' : ''}
        ${MAP === 'fen' ? '// Bog water, brown as tea, with a rusty skin near the rim.\n float skin = smoothstep(0.5, 0.75, noise(vW.xz * 0.12 + 5.0) * 0.7 + noise(vW.xz * 0.6 + uTime * 0.02) * 0.3) * smoothstep(-9.0, -1.0, vB); c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))) * vec3(0.50, 0.33, 0.13), 0.93 * (1.0 - vS)); c = mix(c, mix(vec3(0.30, 0.125, 0.035), vec3(0.11, 0.06, 0.035), uDusk), skin * 0.6 * (1.0 - vS));' : ''}
        ${MAP === 'wells' ? '// The clear water of an oasis: sand at the rim, turquoise over it, deep in the middle.\n float sink = smoothstep(-0.5, -8.0, vB + (broad - 0.5) * 3.0); vec3 pool = mix(vec3(0.30, 0.255, 0.15) * (0.8 + 0.4 * pebble), mix(vec3(0.060, 0.335, 0.300), vec3(0.012, 0.150, 0.190), sink), smoothstep(-0.2, -1.7, vB + (mid2 - 0.5) * 0.7)); pool *= 1.0 + lit * 0.22; pool += vec3(0.10, 0.15, 0.13) * smoothstep(0.35, 0.95, lit); pool = mix(pool, vec3(0.50, 0.56, 0.47), clamp(hem * 0.5 + trail * 0.2, 0.0, 0.7)); pool = mix(pool, pool * vec3(0.26, 0.29, 0.44), uDusk); c = mix(pool, c, vS);' : ''}
        vec3 cool = dusk(c, vW);
        // Zero alpha tells the last pass where to draw reflections.
        gl_FragColor = vec4(cool, uPlain);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const group = new THREE.Group();
  group.matrixAutoUpdate = false;
  for (const { pos, bk, sea } of chunks.values()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aBank', new THREE.Float32BufferAttribute(bk, 1));
    g.setAttribute('aSea', new THREE.Float32BufferAttribute(sea, 1));
    g.computeBoundingBox();
    // The vertex shader places waves below the mesh plane.
    const box = g.boundingBox!; box.min.y = -1.31; box.max.y = -1.19;
    const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false;
    m.intersectsFrustum = (frustum) => frustum.intersectsBox(box);
    group.add(m);
  }
  return group;
}

function bridges() {
  const g = new Geo(8);
  for (const b of BRIDGES) g.at(b.x, 0, b.z, b.rot, () => {
    const L = b.len + 0.8, n = Math.round(L / 1.25), m = Math.max(6, Math.round(L / 3.1)), y = (l: number) => 0.28 + 1.15 * (1 - (l / (L / 2)) ** 2);
    for (let i = 0; i < n; i++) {
      const l = -L / 2 + (L * (i + 0.5)) / n, tilt = Math.atan((-2 * 1.15 * l) / (L / 2) ** 2);
      g.box(b.w, 0.2, L / n - 0.07, C.timber, 0, y(l), l, [-tilt, 0, 0], 0.12);
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i <= m; i++) { const l = -L / 2 + 0.3 + ((L - 0.6) * i) / m; g.box(0.26, 1.35, 0.26, C.timberDark, s * (b.w / 2 - 0.1), y(l) + 0.6, l); }
      for (let i = 0; i < m; i++) {
        const a = -L / 2 + 0.3 + ((L - 0.6) * i) / m, c = a + (L - 0.6) / m, t = Math.atan2(y(c) - y(a), c - a);
        for (const h of [1.12, 0.62]) g.box(0.16, 0.17, (c - a) * 1.06, C.timber, s * (b.w / 2 - 0.1), (y(a) + y(c)) / 2 + h, (a + c) / 2, [-t, 0, 0]);
      }
      const legs = Math.max(2, Math.round(L / 7)); for (let i = 0; i < legs; i++) { const l = legs === 2 ? (i ? 3.2 : -3.2) : -L / 2 + (L * (i + 1)) / (legs + 1); g.box(0.42, 3.6, 0.42, C.timberDark, s * (b.w / 2 - 0.4), -0.9, l); if (s > 0 && legs > 2) g.box(b.w - 0.6, 0.3, 0.3, C.timberDark, 0, y(l) - 0.3, l); }
    }
  });
  const m = new THREE.Mesh(g.build(), solidMat()); m.castShadow = m.receiveShadow = true;
  return m;
}
