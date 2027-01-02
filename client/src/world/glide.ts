import { MOUNDS } from '../../../shared/map.ts';

function smooth(t: number) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

type Ground = (x: number, z: number) => number;
/** How the usual camera leans for a distance, from close by to high above. */
export const lean = (d: number) => 0.6 + 0.3 * Math.min(1, (d - 20) / 110);
const RING = Array.from({ length: 8 }, (_, i) => [Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)]);

/** On Eagles, move the eye and target together so only zoom changes the pitch. */
export class Glide {
  /** Height of the point the camera looks at. */ floor = 1;
  private lift = 1; private fresh = true;
  reset() { this.fresh = true; }
  pitch(d: number) { return lean(d); }
  update(dt: number, x: number, z: number, d: number, yaw: number, ground: Ground) {
    // Fade out local terrain detail at overview distances.
    let height = 0;
    if (d < 100) {
      const r = Math.max(9, d * 0.22);
      let sum = Math.max(0, ground(x, z));
      for (const [s, c] of RING) {
        sum += Math.max(0, ground(x + s * r, z + c * r));
        sum += Math.max(0, ground(x + s * r * 0.5, z + c * r * 0.5));
      }
      height = (sum / 17) * (1 - smooth((d - 45) / 55));
    }
    // Both castle plateaus are single-point mounds. Hold their height
    // across the settlement and blend back to the terrain on the ramps.
    for (const mound of MOUNDS) {
      if (mound.path.length !== 1 || mound.peak) continue;
      const centre = mound.path[0];
      const weight = smooth(1 - (Math.hypot(x - centre.x, z - centre.z) - centre.r) / 45);
      height += (mound.h - height) * weight;
    }
    // At street level the smoothing delay can carry the eye into a cliff.
    // Reserve clearance around the eye before the camera reaches the wall.
    const base = lean(d);
    if (d < 65) {
      const run = Math.cos(base) * d;
      const ex = x + Math.sin(yaw) * run, ez = z + Math.cos(yaw) * run;
      let ridge = ground(ex, ez);
      for (const [s, c] of RING) ridge = Math.max(ridge, ground(ex + s * 10, ez + c * 10));
      height = Math.max(height, ridge - Math.sin(base) * d + 6);
    }
    const floor = 1 + height * Math.min(1, 120 / d);
    if (this.fresh) { this.fresh = false; this.floor = this.lift = floor; return; }
    // Smoothed twice, so that a rise begins gently as well.
    this.lift += (floor - this.lift) * (1 - Math.exp(-dt * 6)); this.floor += (this.lift - this.floor) * (1 - Math.exp(-dt * 6));
  }
}

/** Find the first hillside below the centre ray instead of focusing through it
 * on sea level. Bound the work for shallow angles that lead out to open sky. */
export function photoDistance(p: { x:number; y:number; z:number; yaw:number; pitch:number }, limit: number, ground: Ground) {
  const down = -Math.sin(p.pitch), run = Math.cos(p.pitch);
  const dx = -Math.sin(p.yaw) * run, dz = -Math.cos(p.yaw) * run;
  const above = (d: number) => p.y - down * d - Math.max(0, ground(p.x + dx*d, p.z + dz*d));
  let prev = above(0);
  // From street level the centre ray often misses the ground entirely. Keep
  // nearby faces, shadows and the focus plane together as the camera tilts up.
  const rise = Math.max(0, Math.min(1, (prev - 2.5) / 9));
  limit = Math.min(limit, 15 + (limit - 15) * rise * rise * (3 - 2 * rise));
  for (let d = 4; d <= limit; d += 4) {
    const next = above(d);
    if (next <= 0 && prev > 0) return Math.min(limit, Math.max(15, d - 4 + 4 * prev / (prev - next)));
    prev = next;
  }
  return limit;
}
