import { footprint, half, isWall, localOffset, onPlot, type Thing } from '../../../shared/siege.ts';
import type { P } from '../../../shared/types.ts';

/** What nobody walks through. Fields, gardens and pits are open ground, a gate lets its own people in, and a yard is played in. */
const OPEN_GROUND = new Set<string>(['farm', 'orchard', 'hopyard', 'trap', 'gate', 'playground', 'dogrun', 'dogpond', 'lair']);
/** Points along a body, in metres ahead of its middle, and how much room each needs to the side. */
export type Shape = readonly (readonly [ahead: number, wide: number])[];
export const PERSON: Shape = [[0, 0.4]];
export const HORSE: Shape = [[0, 0.5], [1.5, 0.3], [-1.3, 0.35]];
export const CART: Shape = [[0, 0.5], [1.3, 0.3], [-1.6, 0.95], [-2.9, 0.95]];
/** Walls of a house stand a little inside its plot. */
const EAVES = 0.3, TILE = 16, MOST = 1.8;

/**
 * Keeps bodies out of walls in the picture. The rules move a point, so a horse that rounds a corner or a man jostled in a crowd
 * would reach into the house beside him. Like `Spacing`, it never feeds anything back into movement, orders or combat.
 */
export class Clearance {
  private tiles = new Map<number, Thing[]>(); private pushed = new WeakMap<object, P>();
  private key(x: number, z: number) { return Math.floor(x / TILE) * 4096 + Math.floor(z / TILE); }
  set(things: readonly Thing[]) {
    this.tiles.clear();
    for (const t of things) {
      if (OPEN_GROUND.has(t.kind)) continue; const [w, d] = half(t), r = 4;
      for (let x = Math.floor((t.x - w - r) / TILE); x <= Math.floor((t.x + w + r) / TILE); x++) for (let z = Math.floor((t.z - d - r) / TILE); z <= Math.floor((t.z + d + r) / TILE); z++) {
        const k = x * 4096 + z, list = this.tiles.get(k); if (list) list.push(t); else this.tiles.set(k, [t]);
      }
    }
  }
  /** Where a body at `p` that looks towards `heading` would have to move to touch no wall. Nothing for one who is inside: he works or was trained there. */
  need(p: P, heading: number, shape: Shape): P {
    const out = { x: 0, z: 0 }, near = this.tiles.get(this.key(p.x, p.z)); if (!near) return out; const s = Math.sin(heading), c = Math.cos(heading);
    for (const t of near) {
      const [fw, fd] = footprint(t), inset = isWall(t.kind) ? 0 : EAVES, w = fw - inset, d = fd - inset, m = localOffset(t, p.x - t.x, p.z - t.z), ox = Math.abs(m.x) - w, oz = Math.abs(m.z) - d;
      if (ox < -0.6 && oz < -0.6) continue; let x = 0, z = 0;
      for (const [ahead, wide] of shape) {
        const q = localOffset(t, p.x + s * ahead - t.x, p.z + c * ahead - t.z), ex = w + wide - Math.abs(q.x), ez = d + wide - Math.abs(q.z); if (ex <= 0 || ez <= 0) continue;
        // Out over the side the middle of the body is on.
        if (ox > 0 && (oz <= 0 || ex <= ez) || ox <= 0 && oz <= 0 && ox > oz) x = Math.max(x, ex); else z = Math.max(z, ez);
      }
      if (!x && !z) continue; const v = onPlot(t, Math.sign(m.x) * x, Math.sign(m.z) * z); out.x += v.x - t.x; out.z += v.z - t.z;
    }
    const l = Math.hypot(out.x, out.z); if (l > MOST) { out.x *= MOST / l; out.z *= MOST / l; } return out;
  }
  /** The same bit by bit, so that nobody jumps when he turns. */
  ease(who: object, p: P, heading: number, shape: Shape, dt: number): P | null {
    const to = this.need(p, heading, shape); let at = this.pushed.get(who); if (!at) { if (!to.x && !to.z) return null; this.pushed.set(who, (at = { x: 0, z: 0 })); }
    const k = Math.min(1, dt * 10); at.x += (to.x - at.x) * k; at.z += (to.z - at.z) * k;
    if (!to.x && !to.z && Math.hypot(at.x, at.z) < 0.01) { this.pushed.delete(who); return null; } return at;
  }
}
