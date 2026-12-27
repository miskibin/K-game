import type { P } from '../../shared/types.ts';

/** A line from the eye through the pointer. */
export interface Ray { o: { x: number; y: number; z: number }; d: { x: number; y: number; z: number } }
/** A block on the ground: from `y0` to `y1`, `w` and `d` from its middle to the sides, turned by `rot`. `front` cuts the yard off. */
export interface Block extends P { y0: number; y1: number; w: number; d: number; rot: number; front?: number }

/** How far along the ray it enters the block, or null when it passes by. `pad` makes the block larger on every side. */
export function strike(ray: Ray, b: Block, pad = 0): number | null {
  const s = Math.sin(b.rot), c = Math.cos(b.rot), x = ray.o.x - b.x, z = ray.o.z - b.z;
  let near = 0, far = Infinity;
  for (const [o, d, lo, hi] of [
    [x * c - z * s, ray.d.x * c - ray.d.z * s, -b.w - pad, b.w + pad],
    [ray.o.y, ray.d.y, b.y0 - pad, b.y1 + pad],
    [x * s + z * c, ray.d.x * s + ray.d.z * c, -b.d - pad, (b.front ?? b.d) + pad],
  ]) {
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return null; continue; }
    const p = (lo - o) / d, q = (hi - o) / d; near = Math.max(near, Math.min(p, q)); far = Math.min(far, Math.max(p, q));
  }
  return near <= far ? near : null;
}
/** A house narrows towards the ridge, so the air beside its roof does not count. */
export function strikeHouse(ray: Ray, b: Block, pad = 0): number | null {
  const eaves = b.y0 + (b.y1 - b.y0) * 0.62, all = [strike(ray, { ...b, y1: eaves }, pad), strike(ray, { ...b, y0: eaves, w: b.w * 0.8, d: b.d * 0.55, front: b.front === undefined ? undefined : Math.min(b.front, b.d * 0.55) }, pad)].filter((q) => q !== null);
  return all.length ? Math.min(...all) : null;
}
