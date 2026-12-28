import { CFG } from './config.ts';
import { H, W } from './map.ts';
import type { P } from './types.ts';

/**
 * The merchant ship of the stronghold mode. Its place depends on the time alone, so the page works it out by itself
 * and nothing about it has to be sent. It lies at anchor in the north before its first round and between the others.
 */
export function shipAt(time: number): P {
  const S = CFG.siege.ship, a = -Math.PI / 2 + (sailing(time) ? ((time - S.start) % (S.lap + S.pause)) / S.lap : 0) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
  // A rounded rectangle: the ship keeps its distance along the straight coasts and turns wide at the corners.
  const k = 1 / (c ** 6 + s ** 6) ** (1 / 6);
  return { x: c * k * (W / 2 + S.off), z: s * k * (H / 2 + S.off) };
}
/** Is it on its round? At anchor it neither moves nor rings. */
export const sailing = (time: number) => { const S = CFG.siege.ship; return time >= S.start && (time - S.start) % (S.lap + S.pause) < S.lap; };
/** Does the crew see somebody who stands here? Only the strip along the coast counts. */
export function spotted(ship: P, p: P) {
  const S = CFG.siege.ship;
  return Math.min(W / 2 - Math.abs(p.x), H / 2 - Math.abs(p.z)) < S.shore && Math.hypot(ship.x - p.x, ship.z - p.z) < S.sight;
}
