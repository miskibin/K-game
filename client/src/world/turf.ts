import { makeRock, makeStrata, rockFace, strata } from './strata.ts';
import * as THREE from 'three';
import type { Tier } from './post.ts';
import { rng } from '../../../shared/relief.ts';

// Shared by the ground, contact shadows and lens. Switching off Ultra must
// immediately go back to the same picture as High, even without a map change.
export const landscape = { value: false };
export const nightfall = (dusk: number) => landscape.value ? THREE.MathUtils.smoothstep(dusk, .47, 1) : 0;
export const turf = { value: null as THREE.DataTexture | null };

export function setLandscape(open: boolean, tier: Tier) {
  const enabled = open && tier === 'ultra';
  landscape.value = enabled;
  if (enabled && !turf.value) turf.value = makeTurf();
  if (open && !strata.value) { strata.value = makeStrata(); rockFace.value = makeRock(); }
}

/** Two tileable brush patterns in a single texture. Red holds the grass,
 * green the leaf clusters and the flecks of soil. Both fade with distance. */
function makeTurf() {
  const size = 256, data = new Uint8Array(size * size * 2).fill(128), roll = rng(817);
  const index = (x: number, y: number) => 2 * ((y & (size - 1)) * size + (x & (size - 1)));
  // Overlap small groups of leaves. Each dab has a lighter upper edge.
  for (let i = 0; i < 720; i++) {
    const x = roll() * size, y = roll() * size, shade = 62 + roll() * 126;
    for (let j = 0; j < 5; j++) {
      const cx = Math.floor(x + roll() * 15), cy = Math.floor(y + roll() * 12);
      const lean = roll() - 0.5, value = shade + roll() * 42 - 21;
      for (let v = -2; v <= 2; v++) {
        const half = 4 - Math.abs(v);
        for (let u = -half; u <= half; u++) {
          data[index(cx + u + Math.round(lean * v), cy + v) + 1] = value + v * 20;
        }
      }
    }
  }
  // Draw fans of curved strokes from a shaded root towards a sunlit tip.
  for (let i = 0; i < 1810; i++) {
    const x = roll() * size, y = roll() * size, angle = roll() * 2 * Math.PI;
    const light = 0.45 + roll() * 0.55;
    for (let blade = -2; blade <= 2; blade++) {
      const a = angle + blade * 0.32, dx = Math.cos(a), dy = Math.sin(a);
      const length = 5 + Math.floor(roll() * 10);
      for (let j = 0; j < length; j++) {
        const t = j / length, bend = t * t * 2;
        data[index(Math.floor(x + dx * j - dy * bend), Math.floor(y + dy * j + dx * bend))] = 128 + (t * 224 - 96) * light;
      }
    }
  }
  const tile = new THREE.DataTexture(data, size, size, THREE.RGFormat);
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.magFilter = THREE.LinearFilter;
  tile.minFilter = THREE.LinearMipmapLinearFilter;
  tile.generateMipmaps = true;
  tile.needsUpdate = true;
  return tile;
}
