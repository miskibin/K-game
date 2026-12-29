type Ground = (x: number, z: number) => number;
/** How the usual camera leans for a distance, from close by to high above. */
export const lean = (d: number) => 0.6 + 0.3 * Math.min(1, (d - 20) / 110);
const RING = Array.from({ length: 8 }, (_, i) => [Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)]);

/**
 * Carries the camera over cliffs. It follows the lie of the land around the middle of the view and not the very rock under it, and it
 * takes its time: a camera that stood on each ledge was thrown up and down with every step across the map.
 */
export class Glide {
  /** Height of the point the camera looks at. */ floor = 1;
  /** How much steeper than usual it looks down, to see over a ridge. */ private tilt = 0; private rise = 0; private lift = 1; private fresh = true;
  reset() { this.fresh = true; }
  pitch(d: number) { return Math.min(1.43, lean(d) + this.tilt); }
  update(dt: number, x: number, z: number, d: number, yaw: number, ground: Ground) {
    const r = Math.max(9, Math.min(30, d * 0.22)); let sum = Math.max(0, ground(x, z)); for (const [s, c] of RING) sum += Math.max(0, ground(x + s * r, z + c * r)) + Math.max(0, ground(x + s * r * 0.5, z + c * r * 0.5));
    const floor = 1 + (sum / 17) * Math.min(1, 120 / d), base = lean(d); let pitch = base;
    // A ridge between the target and the camera must never swallow the near plane. Looking to its sides as well, the camera starts to rise before it gets there.
    for (let i = 1; i <= 12; i++) {
      const run = (Math.cos(base) * d * i) / 12, px = x + Math.sin(yaw) * run, pz = z + Math.cos(yaw) * run; let y = ground(px, pz); for (let k = 0; k < 8; k += 2) y = Math.max(y, ground(px + RING[k][0] * 8, pz + RING[k][1] * 8));
      pitch = Math.max(pitch, Math.min(1.43, Math.atan2(y - floor + Math.min(4, (d * i) / 12 * 0.45), Math.max(run, 6))));
    }
    const tilt = pitch - base; if (this.fresh) { this.fresh = false; this.floor = this.lift = floor; this.tilt = this.rise = tilt; return; }
    // Smoothed twice, so that a rise begins gently as well.
    this.lift += (floor - this.lift) * (1 - Math.exp(-dt * 6)); this.floor += (this.lift - this.floor) * (1 - Math.exp(-dt * 6));
    this.rise += (tilt - this.rise) * (1 - Math.exp(-dt * (tilt > this.rise ? 9 : 2.5))); this.tilt += (this.rise - this.tilt) * (1 - Math.exp(-dt * 9));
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
