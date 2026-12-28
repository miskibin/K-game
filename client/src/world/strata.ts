import * as THREE from 'three';
import { rng } from '../../../shared/relief.ts';

/** Red is a weathered rock face, green a continuous field for erosion and
 * patches of ground. BA store the soil gradient, avoiding six noise evaluations
 * per fragment. Baked once, shared between maps and mipmapped together. */
export const strata = { value: null as THREE.DataTexture | null };

export function makeStrata() {
  const size = 512, random = rng(863), pixels = new Uint8ClampedArray(size * size * 4);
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
    const k = (j * size + i) * 4;
    pixels[k] = 128 + tint * 68 + field * 84 + grit * 84 + vein * 10 - cut * cut * 110 + cut * (1 - cut) * lip * 196;
    pixels[k + 1] = 128 + field * 266;
    // The tile spans about eight metres. Sample a 16 cm step as in the
    // regular ground shader and wrap at the same seam as the rock texture.
    const soil = (a: number, b: number) => noise(a, b, 21) * .05 + noise(a, b, 56) * .012;
    const h = soil(x, y), step = 10 / size;
    pixels[k + 2] = 128 + (h - soil((x + step) % 1, y)) * 2048;
    pixels[k + 3] = 128 + (h - soil(x, (y + step) % 1)) * 2048;
  }
  const tile = new THREE.DataTexture(new Uint8Array(pixels.buffer), size, size, THREE.RGBAFormat);
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.magFilter = THREE.LinearFilter;
  tile.minFilter = THREE.LinearMipmapLinearFilter;
  tile.generateMipmaps = tile.needsUpdate = true;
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
`;
