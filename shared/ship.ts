import { CFG } from './config.ts';
import { H, W } from './map.ts';
import type { P } from './types.ts';

/**
 * The merchant ship of the stronghold mode. Its place depends on the time alone, so the page works it out by itself
 * and nothing about it has to be sent. It lies at anchor in the north until it sets sail.
 */
export function shipAt(time: number): P {
  const S = CFG.siege.ship, a = -Math.PI / 2 + (Math.max(0, time - S.start) / S.lap) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
  // A rounded rectangle: the ship keeps its distance along the straight coasts and turns wide at the corners.
  const k = 1 / (c ** 6 + s ** 6) ** (1 / 6);
  return { x: c * k * (W / 2 + S.off), z: s * k * (H / 2 + S.off) };
}
/** Does the crew see somebody who stands here? Only the strip along the coast counts. */
export function spotted(ship: P, p: P) {
  const S = CFG.siege.ship;
  return Math.min(W / 2 - Math.abs(p.x), H / 2 - Math.abs(p.z)) < S.shore && Math.hypot(ship.x - p.x, ship.z - p.z) < S.sight;
}
