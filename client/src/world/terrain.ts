import { lakeBridge } from './lakeBridge.ts';
import { riverLantern, snag } from './landmarks.ts';
import { landscape, turf } from './turf.ts';
import { cliffShader, rockFace, strata } from './strata.ts';
import { wearMap } from './wear.ts';
import * as THREE from 'three';
import { MAP, OPEN, alp, BRIDGES, H, W, MOUNDS, bank, biomeAt, crag, mound, onBridge } from '../../../shared/map.ts';
import { C, GROUND, Geo, U, VIS_GLSL, duskify, rng, solidMat } from './geo.ts';
import { lift, noise, smooth } from '../../../shared/relief.ts';
import { groundTexture } from './ground.ts';
import { shore, steepness } from './coast.ts';
import { LAND } from './theme.ts';
import type { P } from '../../../shared/types.ts';

const hash = (i: number, j: number) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
const AROUND = Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 4 + (i > 7 ? 0.39 : 0), r = i > 7 ? 6.4 : 3.2; return { x: Math.sin(a) * r, z: Math.cos(a) * r }; });
/** A mountain as it is seen. The rules give it a horn every ten metres, which the net of the ground turned into thin splinters like folded paper.
 * Here they melt into broad summits and long ridges with shoulders. Nobody walks there, so the rules need not know. */
function summit(p: P, a: number): number {
  let sum = a; for (const q of AROUND) sum += alp({ x: p.x + q.x, z: p.z + q.z });
  const body = sum / 17, high = smooth(4, 17, body), x = p.x + 6 * noise(p.x * 0.05, p.z * 0.05 + 31), z = p.z + 6 * noise(p.x * 0.05 + 17, p.z * 0.05);
  const ribs = (k: number, at: number) => 1 - Math.min(1, Math.hypot(2 * noise(x * k + at, z * k + at * 3) - 1, 0.07) * 1.7), main = ribs(0.062, 3), small = ribs(0.13, 11);
  return body + high * ((main - 0.42) * 11 + (small - 0.4) * 3.6 * (0.4 + main));
}
/** Ground height: rolling land with level roads and yards, rock walls outside the valley. */
export function height(x: number, z: number): number {
  const p = { x, z }; let y = lift(x, z);
  // Only steepen the crests inside the impassable footprint. Ramps, quarries and yards stay level.
  if (OPEN && y > 3) {
    const rock = alp(p), crest = Math.max(0, rock - 3);
    if (MAP !== 'gorge') { if (rock > 3) { const seen = summit(p, rock); y += smooth(3, 8, rock) * (seen - rock); if (MAP === 'pass') y += Math.max(0, seen - 3) * .66 * (.78 + .5 * noise(x*.03,z*.03)) * smooth(3, 8, rock); } }
    else if (crest > 0) {
      // Broad sandstone shoulders interrupted by narrow washes. Vary the cap
      // along the ridge so adjacent spurs do not all end in the same point.
      const bend = noise(x*.051, z*.061) - .5;
      const seam = noise(x*.054 + z*.023 + bend*.45, z*.032 + 8);
      const wash = 1 - smooth(.01, .13, Math.abs(seam - .48));
      const cap = 9 + 17 * noise(x*.027 + 13, z*.031) + 3 * bend;
      const rise = crest * (1.65 + .5 * bend);
      const shoulder = Math.min(rise, cap) + .13 * Math.max(0, rise - cap);
      y += shoulder * (1 - .49 * wash) - crest;
    }
  }
  // The land ends in beaches, and here and there in cliffs that fall straight into the sea.
  const s = shore(x, z); if (s < 13) {
    const cut = steepness(x, z), up = y + cut * (0.8 + noise(x * 0.09, z * 0.09) * 2.2) * smooth(13, 7, s), beach = s > 0 ? THREE.MathUtils.lerp(-1.32, y + 0.15, smooth(0, 11, s)) : -1.32 - Math.min(3.4, -s * 0.3), edge = s > 1.6 + noise(x * 0.3, z * 0.3) * 2.4 ? up : -4.2;
    y = cut > 0.5 ? edge : beach + (cut > 0 && s > 5 ? (up - beach) * cut * smooth(5, 9, s) : 0);
  }
  const d = bank(p);
  // Pin the shallows to the water plane even where the surrounding meadow
  // rises. The sand fans out farther on sheltered sides of each spring.
  if (MAP === 'bells' && d < 4 && !onBridge(p, 3)) {
    // Smooth coves alternate with the rocky tips of the four headlands.
    const width = 1.4 + 2.5 * noise(x*.11, z*.09);
    const bed = -1.25 + .44 * (d + .45 * (noise(x*.42, z*.39) - .5));
    return THREE.MathUtils.lerp(Math.max(-2.6, bed), y, smooth(.12, width, d));
  }
  if (MAP === 'wells' && d < 6) {
    const width = 2.8 + 3.2 * noise(x*.09 + 18, z*.093);
    const edge = d + .2 + .75 * (noise(x*.34, z*.31) - .5);
    const bed = -1.25 + .37 * edge;
    return THREE.MathUtils.lerp(Math.max(-2.6, bed), y, smooth(.25, width, d));
  }
  return THREE.MathUtils.lerp(Math.min(-2.6, y), y, smooth(-0.6, 0.75, d + (hash(Math.floor(x * 0.7), Math.floor(z * 0.7)) - 0.5) * 0.5));
}
/** Height a unit stands at, bridges included. */
export function standY(x: number, z: number): number {
  const b = onBridge({ x, z }, 0.4);
  return b ? Math.max(height(x, z), 0.35 + 1.15 * (1 - (b.l / (b.b.len / 2 + 0.4)) ** 2)) : height(x, z);
}

/** Colour of the rock of a land. */
export const cliffTone = () => new THREE.Color(MAP === 'bells' ? '#716d7b' : MAP === 'eagles' ? '#647387' : MAP === 'wells' ? '#a96143' : MAP === 'gorge' ? '#90604b' : MAP === 'pass' ? '#566d89' : MAP === 'fen' ? '#705049' : MAP === 'cherry' ? '#777685' : '#887467');
/** Grass of the open lands is no sheet of paper: a mottle of dry and lush blades, which fades with the distance. */
function mottled(mat: THREE.MeshLambertMaterial, hasSnow: boolean) {
  const base = mat.onBeforeCompile, key = mat.customProgramCacheKey(), land = MAP;
  mat.onBeforeCompile = (s, r) => {
    base.call(mat, s, r);
    s.uniforms.uStrata = strata; s.uniforms.uRock = rockFace;
    s.uniforms.uHasSnow = { value: hasSnow };
    s.vertexShader = 'uniform bool uLandscape; varying vec4 vSlope; varying float vAlp;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', `
      #include <beginnormal_vertex>
      vSlope = vec4(normal, 1.0 - aRock.y); vAlp = aRock.z * 42.5;`);
    s.uniforms.uWear = wearMap;
    s.uniforms.uLandscape = landscape;
    s.uniforms.uTurf = turf;
    s.uniforms.uCliff = { value: cliffTone() };
    s.vertexShader = s.vertexShader.replace('vBaseRock = step(0.5, aRock.x);', 'vBaseRock = aRock.x;');
    s.fragmentShader = cliffShader(land) + 'varying vec4 vSlope; varying float vAlp; uniform vec3 uCliff; uniform sampler2D uWear, uTurf; uniform bool uLandscape, uHasSnow;\n' + s.fragmentShader
      .replace('#include <normal_fragment_maps>\n normal =', '#include <normal_fragment_maps>\n if (vRock > 0.05) normal = chipped(normal, -vViewPosition, 1.1 * vRock); normal =')
      .replace('vec3 paint = texture2D(uGround, gu).rgb;', `vec3 paint = texture2D(uGround, gu).rgb;
        float wide3 = length(fwidth(vW.xz)), close3 = 1.0 - smoothstep(0.10, 0.24, wide3), fine3 = 1.0 - smoothstep(0.05, 0.16, wide3), green3 = smoothstep(0.0, 0.05, paint.g - max(paint.r, paint.b));
        float patchNoise = gn(vW.xz * 1.3 + 9.0), grain = gn(vW.xz * vec2(4.2, 3.1));
        float mot, fleck = 0.0, scatter = 0.0, erosion = 0.0, ice = 0.0;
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
          erosion = surface.g - 0.5;
          scatter = erosion * 0.80 + mot * 0.83 + fleck * 0.46;
          vec2 offset = vec2(erosion + fleck * 0.38, mot - erosion * 0.44) * 2.4;
          vec3 loose = textureGrad(uGround, gu + offset / gs, dFdx(gu), dFdy(gu)).rgb;
          // Reuse the same neighbour for edge relief instead of sampling four
          // more anisotropically filtered texels from the full-size map.
          float ridge = clamp(dot(paint - loose, LUM), -0.17, 0.17);
          bump = (surface.ba * 255.0 - 128.0) / 2048.0 + offset * ridge * 0.69;
          baked = true;
          // Keep the broad brush strokes on grass without smearing stones and road edges.
          paint = mix(paint, loose, mix(0.12, 0.74, green3));
          // Break up the edge of a drift into snow, slush and exposed earth.
          ice = uHasSnow ? smoothstep(0.15, 0.65, paint.b) : 0.0;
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
          paint *= 1.0 + (mot * 0.29 + erosion * 0.14 + fleck * 0.13) * (1.0 - green3) * (1.0 - ice * 0.69);
        } else {
          mot = patchNoise * 0.5 + grain * 0.3 * close3 + gn(vW.xz * vec2(11.0, 7.0)) * 0.2 * fine3 - 0.25 - 0.15 * close3 - 0.1 * fine3;
          paint *= mix(vec3(1.0), 1.0 + mot * vec3(0.62, 0.46, 0.30), green3);
          erosion = texture2D(uStrata, vW.xz * 0.126).g - 0.5; scatter = erosion * 0.8 + mot * 0.6; ice = uHasSnow ? smoothstep(0.15, 0.65, paint.b) : 0.0;
        }
        ${land === 'wells' ? `
        float sand = smoothstep(.01,.14,paint.r-paint.g);
        paint *= 1. + sand * .24*(gn(vW.xz*.056)-.5);
        // The wind combs only some of the open sand. The marks bend, fork and die out, or they read as corduroy.
        float open3 = smoothstep(.16,.30,paint.r-paint.g) * smoothstep(.05,.13,paint.g-paint.b) * close3;
        float combed = smoothstep(.56,.76, .7*gn(vW.xz*.07+31.) + .3*gn(vW.xz*.31)) * smoothstep(.28,.66,gn(vW.xz*vec2(.33,.71)+17.));
        float ripples = sin(4.1*vW.x + 1.9*vW.z + 10.*gn(vW.xz*.11) + 5.*gn(vW.xz*.42+5.) + 3.*erosion);
        paint *= 1. + .075 * open3 * combed * ripples;` : ''}
        ${land === 'fen' ? `
        float rust = smoothstep(.59,.87,gn(vW.xz*.14)+.15*erosion);
        paint = mix(paint, vec3(.21,.115,.05)*(.84+mot), rust*.34*(1.-smoothstep(-.4,.62,vW.y)));` : ''}
        // Snow settles on ledges, earth climbs in sheltered pockets.
        vec3 hill = normalize(vSlope.xyz);
        float pitch = 1.0 - hill.y + scatter * 0.21, bank = (1.0 - smoothstep(-1.22, 0.01, vW.y)) * smoothstep(0.035, 0.16, 1.0 - hill.y);
        vRock = max(bank, smoothstep(0.09 + 0.09 * ice, 0.245 + 0.09 * ice, pitch));
        // High up snow lies on every shoulder and leaves only the steep ribs bare. Lower down it is turf that climbs between them.
        float cap = uHasSnow ? smoothstep(4.0, 10.0, vAlp + scatter * 7.0) : 0.0, hold = cap * smoothstep(0.585, 0.65, hill.y + scatter * 0.34 + (texture2D(uRock, vW.xz * 0.028 + vW.y * 0.011).a - 0.5) * 0.42 + smoothstep(14.0, 26.0, vW.y) * ${land === 'pass' ? '0.02 - 0.05' : '0.08'});
        vRock *= 1.0 - 0.92 * (1.0 - bank) * (1.0 - smoothstep(5.0, 14.0, vW.y + scatter * 9.0)) * smoothstep(0.70, 0.77, hill.y + scatter * 0.34);
        // Paint comes from above and would run down a wall in streaks, so what is truly steep is stone, whatever the smooth slope says.
        vec3 wall = cross(dFdx(vW), dFdy(vW)); vRock = max(vRock, 1.0 - smoothstep(0.50, 0.68, abs(wall.y) / max(length(wall), 1e-5) + scatter * 0.16));
        // One gentle corner among steep faces would wear a star of snow.
        hold *= smoothstep(0.44, 0.60, abs(wall.y) / max(length(wall), 1e-5) + scatter * 0.3);
        paint = mix(paint, vec3(0.69, 0.78, 0.89), hold); vRock *= 1.0 - hold; ice = max(ice, cap);
        ${land === 'wells' ? `
        float beach = smoothstep(.08,.72,vBaseRock + .18*erosion + .13*mot);
        vec3 dune = mix(vec3(.30,.206,.109),vec3(.69,.49,.245),smoothstep(-1.25,-.52,vW.y+.2*mot));
        paint = mix(paint,dune*(.95+.42*mot+.17*erosion),beach);
        vRock *= 1.-beach;` : ''}
        paint *= vSlope.w;
        if (vRock > 0.001) {
          vec4 rock = rockOf(vW, hill, uCliff, ice);
          ${land === 'pass' ? `
          float frost = smoothstep(5.,16.,vAlp)*(1.-smoothstep(.25,.68,hill.y));
          rock.rgb = mix(rock.rgb,vec3(.20,.25,.31)*(.36+rock.w),frost*.45);` : ''}
          vec3 silt = mix(vec3(0.155, 0.097, 0.049), vec3(0.064, 0.088, 0.069), bank) * (0.5 + rock.w);
          rockPaint = mix(rock.rgb, silt, bank) * vSlope.w * mix(1.0, 0.72, uWet);
          paint *= 1.0 - 0.26 * smoothstep(0.03, 0.18, pitch);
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
          + vec3(0.035, 0.042, 0.056) * puddle) * (1.0 - vRock);
        gl_FragColor.rgb = dusk(`);
  };
  mat.customProgramCacheKey = () => `${key}i-${land}`; return mat;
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
  const chunk = 68, chunks = new Map<string, {
    p: number[]; c: number[]; k: number[]; n: number[]; s: number[];
    slots: Map<number, number>; indices: number[];
  }>(), out = new THREE.Color();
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
    // The open-land shader computes rock from slope. On Three Wells use
    // the spare base mask for the damp sand around the inland pools.
    if (MAP === 'wells') k = smooth(5, .7, d);
    const v = noise(x * 0.05 + 40, z * 0.05) * 3, i = Math.min(2, Math.floor(v)); out.copy(rock[i]).lerp(rock[i + 1], v - i); blend.copy(soil[i]).lerp(soil[i + 1], v - i); out.lerp(blend, river).multiply(tint(x, z)); own.set([k, out.r, out.g, out.b], at); return at;
  };
  const face = (a: number, b: number, c: number) => {
    const x = (px[a] + px[b] + px[c]) / 3, z = (pz[a] + pz[b] + pz[c]) / 3;
    const key = `${Math.floor((x + 500) / chunk)},${Math.floor((z + 500) / chunk)}`;
    let q = chunks.get(key);
    if (!q) chunks.set(key, (q = { p: [], c: [], k: [], n: [], s: [], slots: new Map(), indices: [] }));
    // Stronghold terrain already has one colour and normal per grid point.
    // Share corners inside a chunk, retaining face order and boundary copies.
    if (OPEN) {
      for (const n of [a, b, c]) {
        let slot = q.slots.get(n);
        if (slot === undefined) {
          slot = q.k.length;
          q.slots.set(n, slot);
          const at = stone(n);
          q.p.push(px[n], py[n], pz[n]); q.c.push(own[at + 1], own[at + 2], own[at + 3]);
          q.k.push(own[at]); q.s.push(shade[n]); q.n.push(...slopeAt(n));
        }
        q.indices.push(slot);
      }
      return;
    }
    const slope = Math.max(py[a], py[b], py[c]) - Math.min(py[a], py[b], py[c]), d = bank({ x, z });
    const river = d < 1.5 && d > -4, k = slope > (river ? 0.42 : Math.abs(x) < W / 2 - 4 && Math.abs(z) < H / 2 - 4 ? 9 : 1.25) || d < -0.3 || crag({ x, z }) ? 1 : 0;
    out.copy((river && Math.abs(x) < W / 2 ? soil : rock)[Math.floor(r() * 4)]).multiply(tint(x, z)).multiplyScalar(0.94 + r() * 0.12);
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
      g.setIndex(q.indices);
      // How much rock there is, the shade of hollows and the height of a mountain, in the four bytes of one float.
      const packed = new Uint8Array(q.k.length * 4); q.k.forEach((k, i) => { packed[i * 4] = Math.round(k * 255); packed[i * 4 + 1] = q.s[i]; packed[i * 4 + 2] = Math.min(255, alp({ x: q.p[i * 3], z: q.p[i * 3 + 2] }) * 6); });
      g.setAttribute('aRock', new THREE.BufferAttribute(packed, 4, true)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q.n, 3));
    } else { g.setAttribute('aRock', new THREE.Float32BufferAttribute(q.k, 1)); g.computeVertexNormals(); }
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
  }
  group.add(water(), bridges());
  return group;
}

function water() {
  const g0 = new THREE.PlaneGeometry(2 * GROUND.x, GROUND.n + GROUND.s, GROUND.x, (GROUND.n + GROUND.s) / 2).rotateX(-Math.PI / 2);
  const p = g0.attributes.position, faces = g0.index!.array;
  // Keep only triangles near the river.
  const chunks = new Map<string, { pos: number[]; bk: number[]; sea: number[]; slots: Map<number, number>; indices: number[] }>();
  const chunk = (x: number, z: number, size: number) => {
    const key = `${size},${Math.floor(x / size)},${Math.floor(z / size)}`;
    let q = chunks.get(key);
    if (!q) chunks.set(key, (q = { pos: [], bk: [], sea: [], slots: new Map(), indices: [] }));
    return q;
  };
  // The shore and bank are shared by all triangles incident on a corner.
  // Keep the original precision until the triangle has passed the bank test.
  const bankAt = new Float64Array(p.count), seaAt = new Float64Array(p.count);
  const dz = (GROUND.s - GROUND.n) / 2;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i) + dz, e = shore(x, z);
    bankAt[i] = Math.min(bank({ x, z }), e);
    seaAt[i] = smooth(9, -3, e);
  }
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i];
    if (Math.min(bankAt[a], bankAt[faces[i + 1]], bankAt[faces[i + 2]]) > 2.6) continue;
    const q = chunk(p.getX(a), p.getZ(a) + dz, 110);
    for (let j = i; j < i + 3; j++) {
      const n = faces[j];
      let slot = q.slots.get(n);
      if (slot === undefined) {
        slot = q.bk.length;
        q.slots.set(n, slot);
        q.pos.push(p.getX(n), 0, p.getZ(n) + dz);
        q.bk.push(bankAt[n]); q.sea.push(seaAt[n]);
      }
      q.indices.push(slot);
    }
  }
  // The open sea in large squares, as far as the eye reaches.
  { const X = GROUND.x, N = GROUND.n, S = GROUND.s, F = 1500, tile = (x0: number, x1: number, z0: number, z1: number) => { const nx = Math.ceil((x1 - x0) / 70), nz = Math.ceil((z1 - z0) / 70); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = x0 + ((x1 - x0) * i) / nx, b = x0 + ((x1 - x0) * (i + 1)) / nx, c = z0 + ((z1 - z0) * j) / nz, e = z0 + ((z1 - z0) * (j + 1)) / nz; const { pos, bk, sea } = chunk(a, c, 420); for (const [x, z] of [[a, c], [a, e], [b, e], [a, c], [b, e], [b, c]]) { pos.push(x, 0, z); bk.push(-30); sea.push(1); } } }; tile(-F, F, -F, -N); tile(-F, F, S, F); tile(-F, -X, -N, S); tile(X, F, -N, S); }
  // Lakes and pools have no current: rounder ripples, slower, and few dabs of light.
  const still = MAP === 'bells' || MAP === 'mire' || MAP === 'fen' || MAP === 'wells';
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
        float foot = length(fwidth(vW.xz));
        ${OPEN ? `// Deep open sea needs neither river-bed detail nor breaking surf.
        if (vS > .999 && vB < -24.) {
          float swell = noise(vW.xz * .035 + vec2(t*.12,t*.07));
          float ripples = noise(vW.xz * vec2(.22,.5) + vec2(.5*t,-.35*t));
          vec3 sea = mix(vec3(.018,.115,.215),vec3(.03,.06,.14),uDusk);
          // Grazing views pick up the light over the distant shore.
          float horizon = smoothstep(280.,1350.,distance(vW,cameraPosition));
          vec3 sky = mix(vec3(.29,.335,.37),vec3(.09,.059,.17),uDusk);
          sea = mix(sea,sky,horizon*(.74+.18*swell));
          sea *= .76 + .39*swell + .24*(ripples-.5);
          gl_FragColor = vec4(dusk(sea,vW),uPlain);
          #include <colorspace_fragment>
          return;
        }` : ''}
        // A painted river: the bed shows through at the bank, the middle is deep and green, and a broken current runs along it.
        const float CALM = ${still ? '0.38' : split ? '0.66' : '1.0'}; vec2 way = vec2(u, v); float crisp = 1.0 - smoothstep(0.09, 0.42, foot), broad = noise(way * 0.13 + 4.0), mid2 = noise(way * vec2(0.5, 0.8) + vec2(-t * 0.12, 9.0));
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
        ${MAP === 'wells' ? '// The clear water of an oasis: sand at the rim, turquoise over it, deep in the middle.\n float sink = 1.0 - smoothstep(-8.0, -0.5, vB + (broad - 0.5) * 3.0); vec3 pool = mix(vec3(0.30, 0.255, 0.15) * (0.8 + 0.4 * pebble), mix(vec3(0.060, 0.335, 0.300), vec3(0.012, 0.150, 0.190), sink), (1.0 - smoothstep(-3.2, -0.15, vB + (mid2 - 0.5) * 1.3))); pool *= 1.0 + lit * 0.22; pool += vec3(0.10, 0.15, 0.13) * smoothstep(0.35, 0.95, lit); pool = mix(pool, vec3(0.50, 0.56, 0.47), clamp(hem * 0.5 + trail * 0.2, 0.0, 0.7)); pool = mix(pool, pool * vec3(0.26, 0.29, 0.44), uDusk); c = mix(pool, c, vS);' : ''}
        ${MAP === 'bells' ? `
        // Glacial flour in the shallows. Across the drowned square, fragments of a tiled pavement
        // show through shifting water. Keep the high frequencies out of the distant view.
        if (vS < 1.) {
          float radius = length(vW.xz);
          float shelf = smoothstep(-20., -1., vB + (broad - .5) * 4. + (mid2 - .5) * 2.);
          vec3 lake = mix(vec3(.009,.108,.174), vec3(.064,.41,.335), shelf);
          lake *= .82 + .28*broad + .21*lit;
          lake += vec3(.125,.142,.118) * smoothstep(.71,.91,dab) * (.15 + .85*gate) * (.28 + .72*crisp);
          if (radius < 32.) {
            vec2 tile = vW.xz + vec2(hu,hv)*1.24;
            vec2 seam = abs(fract(tile / 2.) - .5);
            float paving = smoothstep(.35,.47,max(seam.x,seam.y));
            float path = 1. - smoothstep(2.4,3.8,min(abs(tile.x),abs(tile.y)) + broad);
            float court = 1. - smoothstep(9.,16.,length(tile)+4.*(broad-.5));
            float stones = max(path,court) * (1.-smoothstep(20.,32.,radius)) * smoothstep(.24,.64,broad+.1*mid2);
            lake += vec3(.076,.097,.067) * stones * (1.-.53*paving*crisp);
            lake *= .64+.36*smoothstep(3.,7.,max(abs(tile.x),abs(tile.y)));
            // Two low wave fronts follow the bell. Both die away before reaching the bridges.
            float wave = length(tile) - (mod(uTime,30.)-3.)*3.7;
            float echo = min(abs(wave),abs(wave+7.4));
            lake += vec3(.16,.196,.146) * (1.-smoothstep(.0,.48,echo)) * (1.-smoothstep(6.,31.,radius)) * (.35+mid2);
          }
          lake = mix(lake, vec3(.45,.58,.47), .53*hem+.32*trail);
          lake *= mix(vec3(1.),vec3(.24,.31,.52),uDusk);
          c = mix(c,lake,(1.-vS)*smoothstep(.0,.48,depth));
        }` : ''}
        ${MAP === 'cherry' ? `
        // Pale petals travel with the river in loose rafts near its banks.
        vec2 drift = vec2(u*.88-t*.48,v*1.26+sin(.4*u-.23*t)*.32);
        float petal = length((fract(drift)-.5)*vec2(.73,1.32));
        float raft = noise(drift*.17)*.65 + hash(floor(drift))*.35;
        c *= mix(vec3(.59,1.15,.85),vec3(1.),vS);
        c = mix(c,vec3(.95,.49,.59)*(1.-.72*uDusk),(1.-smoothstep(.045,.126,petal))*smoothstep(.65,.81,raft)*(1.-vS)*crisp);` : ''}
        vec3 cool = dusk(c, vW);
        // Zero alpha tells the last pass where to draw reflections.
        gl_FragColor = vec4(cool, uPlain);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const group = new THREE.Group();
  group.matrixAutoUpdate = false;
  for (const { pos, bk, sea, indices } of chunks.values()) {
    const g = new THREE.BufferGeometry();
    if (indices.length) g.setIndex(indices);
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
  if (MAP === 'fen') {
    // Water-only scenery, kept back from the three dry crossings.
    const r = rng(405);
    for (let i=0;i<680;i++) {
      const x = (r()-.5)*68, z = (r()-.5)*148;
      const d = bank({x,z});
      if (d > -1.65 || d < -4.5) continue;
      if (r()<.32) g.at(x,-1.34,z,r()*6,()=>snag(g,450+i),.46+r()*.71);
      for(let j=0;j<12;j++){
        const a=r()*6.28, X=x+Math.sin(a)*r(), Z=z+Math.cos(a)*r(), h=.54+r()*1.14;
        g.cyl(.023,.055,h+.34,4,j%3?'#8f722f':'#a98c3f',X,-1.5+h*.5,Z);
        if(j%3===0)g.cyl(.062,.076,.31,6,'#653724',X,h-1.25,Z);
      }
    }
  }
  for (const b of BRIDGES) g.at(b.x, 0, b.z, b.rot, () => {
    if (MAP === 'bells') return lakeBridge(g, b);
    const lacquer = MAP === 'cherry';
    const L = b.len + 0.8, n = Math.round(L / 1.25), m = Math.max(6, Math.round(L / 3.1)), y = (l: number) => 0.28 + 1.15 * (1 - (l / (L / 2)) ** 2);
    for (let i = 0; i < n; i++) {
      const l = -L / 2 + (L * (i + 0.5)) / n, tilt = Math.atan((-2 * 1.15 * l) / (L / 2) ** 2);
      g.box(b.w, 0.2, L / n - 0.07, C.timber, 0, y(l), l, [-tilt, 0, 0], 0.12);
    }
    for (const s of [-1, 1]) {
      if(lacquer) for(const end of [-1,1]){
        const z=end*(L/2-.4);
        g.at(s*(b.w/2+.24),y(z),z,0,()=>riverLantern(g),.81);
      }
      for (let i = 0; i <= m; i++) { const l = -L / 2 + 0.3 + ((L - 0.6) * i) / m; g.box(0.26, 1.35, 0.26, lacquer ? '#99291c' : C.timberDark, s * (b.w / 2 - 0.1), y(l) + 0.6, l); }
      for (let i = 0; i < m; i++) {
        const a = -L / 2 + 0.3 + ((L - 0.6) * i) / m, c = a + (L - 0.6) / m, t = Math.atan2(y(c) - y(a), c - a);
        for (const h of [1.12, 0.62]) g.box(0.16, lacquer ? .25 : .17, (c - a) * 1.06, lacquer ? '#d33e22' : C.timber, s * (b.w / 2 - 0.1), (y(a) + y(c)) / 2 + h, (a + c) / 2, [-t, 0, 0]);
      }
      const legs = Math.max(2, Math.round(L / 7)); for (let i = 0; i < legs; i++) { const l = legs === 2 ? (i ? 3.2 : -3.2) : -L / 2 + (L * (i + 1)) / (legs + 1); g.box(0.42, 3.6, 0.42, C.timberDark, s * (b.w / 2 - 0.4), -0.9, l); if (s > 0 && legs > 2) g.box(b.w - 0.6, 0.3, 0.3, C.timberDark, 0, y(l) - 0.3, l); }
    }
  });
  const mat = MAP === 'bells' ? duskify(new THREE.MeshLambertMaterial({ vertexColors: true }), { alive: true }) : solidMat();
  const m = new THREE.Mesh(g.build(), mat); m.castShadow = m.receiveShadow = true;
  return m;
}
