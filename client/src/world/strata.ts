import * as THREE from 'three';
import { rng } from '../../../shared/relief.ts';

/** Red is a weathered rock face, green a continuous field for erosion and
 * patches of ground. BA store the soil gradient, avoiding six noise evaluations
 * per fragment. Baked once, shared between maps and mipmapped together. */
export const strata = { value: null as THREE.DataTexture | null };
/** The rock itself, twice as sharp. Red is its height, green and blue how it slopes, alpha broad patches. With the slope baked in, light falls smoothly on
 * every crack; taken from neighbouring pixels it came in blocks of four and looked like a picture blown up too far. */
export const rockFace = { value: null as THREE.DataTexture | null };
/** Slope of the height for one whole tile is this many times what green and blue hold. */
const SLOPE = 200;

export function makeStrata() { return bake(512, false); }
export function makeRock() { return bake(1024, true); }
function bake(size: number, rock: boolean) {
  const heights = new Float32Array(rock ? size * size : 0), random = rng(863), pixels = new Uint8ClampedArray(size * size * 4);
  const values = Float32Array.from({ length: 256 * 256 }, () => random() - .5);
  const at = (x: number, y: number) => values[(x & 255) + (y & 255) * 256];
  const ease = (x: number) => x * x * (3 - 2 * x);
  // All octaves, including the distortion of the cracks, wrap at the tile boundary.
  const noise = (x: number, y: number, period: number) => {
    x *= period; y *= period;
    const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j);
    const a = (i + 1) % period, b = (j + 1) % period;
    return (at(i, j) * (1 - u) + at(a, j) * u) * (1 - v) + (at(i, b) * (1 - u) + at(a, b) * u) * v;
  };
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = i / size, y = j / size, broad = noise(x, y, 4), chip = noise(y, x, 32);
    const grit = noise(x, y, 64) * .55 + noise(y, x, 128) * .3 + noise(x, y, 256) * .15;
    const field = broad * .5 + noise(y, x, 8) * .33 + noise(x, y, 16) * .24 + chip * .19 + grit * .24;
    // Squashed, offset cells. The distance between the closest two stone
    // faces gives a fractured joint, dark at the bottom with a chipped lip.
    const u = x * 7 + field * .61 + noise(y, x, 4) * .85;
    const v = y * 14 + broad * .86 + chip * .17 + grit * .16;
    let first = 5, second = 5, tint = 0, lip = 0;
    for (let b = Math.floor(v) - 1; b <= Math.floor(v) + 1; b++) for (let a = Math.floor(u) - 1; a <= Math.floor(u) + 1; a++) {
      const col = (a + 7) % 7, row = (b + 14) % 14;
      const dx = a + .5 + at(col, row) * .89 - u, dy = b + .5 + at(col + 8, row) * .72 - v;
      const d = dx * dx + dy * dy;
      if (d < first) {
        second = first; first = d; tint = at(col, row + 16); lip = -dy;
      } else if (d < second) second = d;
    }
    // End fissures inside a stratum instead of outlining every cell.
    const cut = Math.max(0, 1 - (second - first) * 4.2) * Math.min(1, Math.max(.12, .68 + noise(x, y, 8) * 1.65));
    const vein = Math.sin((v * 3 + field * .65) * Math.PI * 2);
    const k = (j * size + i) * 4, face = 128 + tint * 68 + field * 84 + grit * 84 + vein * 10 - cut * cut * 110 + cut * (1 - cut) * lip * 196;
    if (rock) { heights[j * size + i] = (face + noise(y, x, 256) * 16) / 255; pixels[k + 3] = 128 + field * 266; continue; }
    pixels[k] = face;
    pixels[k + 1] = 128 + field * 266;
    // The tile spans about eight metres. Sample a 16 cm step as in the
    // regular ground shader and wrap at the same seam as the rock texture.
    const soil = (a: number, b: number) => noise(a, b, 21) * .05 + noise(a, b, 56) * .012;
    const h = soil(x, y), step = 10 / size;
    pixels[k + 2] = 128 + (h - soil((x + step) % 1, y)) * 2048;
    pixels[k + 3] = 128 + (h - soil(x, (y + step) % 1)) * 2048;
  }
  if (rock) for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const h = (x: number, y: number) => heights[((y + size) % size) * size + ((x + size) % size)], k = (j * size + i) * 4, by = (size / 2 / SLOPE) * 255;
    pixels[k] = h(i, j) * 255; pixels[k + 1] = 128 + (h(i + 1, j) - h(i - 1, j)) * by; pixels[k + 2] = 128 + (h(i, j + 1) - h(i, j - 1)) * by;
  }
  const tile = new THREE.DataTexture(new Uint8Array(pixels.buffer), size, size, THREE.RGBAFormat);
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.magFilter = THREE.LinearFilter;
  tile.minFilter = THREE.LinearMipmapLinearFilter;
  tile.anisotropy = 4; tile.generateMipmaps = tile.needsUpdate = true;
  return tile;
}

/** Project seams along the cliff instead of stretching top-down paint down a
 * vertical wall. Explicit gradients keep mip selection valid at patch edges. */
export const STRATA_GLSL = /* glsl */ `
  uniform sampler2D uStrata;
  float bedrock(vec3 p, vec3 axis, vec3 dx, vec3 dy) {
    vec3 w = axis * axis;
    w *= w;
    vec3 layers = vec3(textureGrad(uStrata, p.zy, dx.zy, dy.zy).r,
                       textureGrad(uStrata, p.xz, dx.xz, dy.xz).r,
                       textureGrad(uStrata, p.xy, dx.xy, dy.xy).r);
    return dot(w, layers) / max(0.001, dot(w, vec3(1.0)));
  }
  uniform sampler2D uRock; vec3 rockSlope;
  /** Height of the rock in x, its slope along the axes of p in yzw. Sides that hardly face this way are not looked up. */
  vec4 carved(vec3 p, vec3 w, vec3 dx, vec3 dy) {
    vec4 sum = vec4(0.0); vec3 t;
    if (w.x > 0.02) { t = textureGrad(uRock, p.zy, dx.zy, dy.zy).rgb; sum += w.x * vec4(t.x, 0.0, t.z - 0.502, t.y - 0.502); }
    if (w.y > 0.02) { t = textureGrad(uRock, p.xz, dx.xz, dy.xz).rgb; sum += w.y * vec4(t.x, t.y - 0.502, 0.0, t.z - 0.502); }
    if (w.z > 0.02) { t = textureGrad(uRock, p.xy, dx.xy, dy.xy).rgb; sum += w.z * vec4(t.x, t.y - 0.502, t.z - 0.502, 0.0); }
    return sum;
  }
  /** The one rock of the open lands, the same at every quality: beds with fine cracks, large faces of different tone, rust in patches, grit from close by. x..z colour, w relief; rockSlope says how it slopes. */
  vec4 rockOf(vec3 at, vec3 n, vec3 base, float ice) {
    
    #ifdef GRANITE
      // Big broken blocks that lean, instead of level beds, which looked like the folds of a cloth on a tall face.
      vec3 size = vec3(0.036, 0.026, 0.036), p = at * size; p.y += dot(p.xz, vec2(0.42, -0.36));
    #else
      vec3 size = vec3(0.050, 0.066, 0.050), p = at * size; p.y += dot(p.xz, vec2(0.15, -0.23));
    #endif
    vec3 dx = dFdx(p), dy = dFdy(p);
    float fault = textureGrad(uRock, p.xz * 0.33, dx.xz * 0.33, dy.xz * 0.33).a - 0.5; p.y += fault * 0.07;
    vec3 w = n * n; w *= w; w /= max(0.001, w.x + w.y + w.z); w = max(w - 0.02, 0.0); w /= w.x + w.y + w.z;
    vec4 slab = carved(p, w, dx, dy), broad = carved(p * 0.23 + 0.37, w, dx * 0.23, dy * 0.23), grit = vec4(0.5, 0.0, 0.0, 0.0);
    float close = 1.0 - smoothstep(0.10, 0.30, length(fwidth(at))); if (close > 0.0) grit = mix(grit, carved(p.yzx * 3.7 + 0.21, w.yzx, dx.yzx * 3.7, dy.yzx * 3.7), close);
    vec3 c = mix(base, vec3(0.205, 0.218, 0.250), ice * 0.8);
    c = mix(c, c * vec3(1.42, 0.98, 0.66), smoothstep(0.54, 0.76, broad.x + fault * 0.5) * mix(0.5, 0.26, ice));
    #ifdef SANDSTONE
      // The beds dip under one another. Some crop out in long pale seams,
      // others break off where weathering has exposed the underlying rock.
      float layer = at.y + 3.8*fault + dot(at.xz,vec2(.052,-.026)) + .61*(slab.x-.5);
      float band = sin(layer*.93 + sin(.57*layer)) + .48*sin(layer*2.35+.85);
      float seam = smoothstep(.44,1.34,band+1.6*(broad.x-.5));
      c *= mix(vec3(.91,.83,.85),vec3(1.34,1.57,1.48),seam);
    #endif
    rockSlope = (slab.yzw * 0.55 + broad.yzw * 0.45 * 0.23 + grit.yzw * 0.10 * 3.7) * size * 200.0;
    return vec4(c * max(0.34, 1.06 + (slab.x - 0.5) * 0.85 + (broad.x - 0.5) * 0.6 + (grit.x - 0.5) * 0.5 + fault * 0.4), slab.x * 0.55 + broad.x * 0.45);
  }
  /** Tilts a normal of the picture by the slope that rockOf() found, less where a pixel covers a lot of it. */
  vec3 chipped(vec3 n, vec3 eye, float k) {
    vec3 g = (viewMatrix * vec4(rockSlope, 0.0)).xyz; k *= 1.0 - smoothstep(0.3, 1.2, length(fwidth(eye)));
    return normalize(n - k * (g - dot(g, n) * n));
  }
`;

/** Use the same rock face on the terrain and the individual projecting ledges. */
export function cliffShader(map: string) {
  return (map === 'gorge' || map === 'wells' ? '#define SANDSTONE\n' : map === 'pass' ? '#define GRANITE\n' : '') + STRATA_GLSL;
}
