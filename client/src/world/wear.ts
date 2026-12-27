import * as THREE from 'three';
import { GRANARIES, H, W } from '../../../shared/map.ts';
import { footprint, half, isWall, localOffset } from '../../../shared/siege.ts';
import type { P, Snapshot, TowerView } from '../../../shared/types.ts';

/** One texel per metre. Foot traffic, exposed soil, ash and flour (neutral 128), lamplight.
 * Only visible snapshots feed this texture. It never feeds back into the rules. */
export const wearMap = { value: null as THREE.DataTexture | null };
type Walker = P & { id: number; high?: boolean };
const falloff = (x: number, z: number) => Math.max(0, 1 - x*x - z*z);

export class Wear {
  private pixels = new Uint8Array(W * H * 4);
  readonly texture = new THREE.DataTexture(this.pixels, W, H);
  private previous = new Map<number, Walker>();
  private next = new Map<number, Walker>();
  private sampled = -1;
  private uploaded = -1;
  private stripe = 0;
  private dirty = false;
  private yards = new Map<object, TowerView>();

  constructor() {
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
    for (let i = 2; i < this.pixels.length; i += 4) this.pixels[i] = 128;
    this.stores();
    this.texture.needsUpdate = true;
    wearMap.value = this.texture;
  }
  dispose() {
    if (wearMap.value === this.texture) wearMap.value = null;
    this.texture.dispose();
  }

  private pass(u: Walker, weight: number) {
    if (u.high) return;
    this.next.set(u.id, u);
    const p = this.previous.get(u.id);
    if (!p) return;
    const dx = u.x - p.x, dz = u.z - p.z, d2 = dx*dx + dz*dz;
    if (d2 < 0.01 || d2 > 81) return;
    // Integrate along the segment, so stops and the snapshot rate do not dig holes.
    const distance = Math.sqrt(d2), steps = Math.ceil(distance), strength = weight * distance / steps;
    for (let n = 0; n < steps; n++) {
      const t = (n + 0.5) / steps, x = p.x + t*dx + W/2, z = p.z + t*dz + H/2;
      for (let j = Math.floor(z)-1; j <= Math.floor(z)+1; j++) for (let i = Math.floor(x)-1; i <= Math.floor(x)+1; i++) {
        if (j < 0 || j >= H || i < 0 || i >= W) continue;
        const k = (j*W+i)*4, f = falloff((i+0.5-x)/1.45, (j+0.5-z)/1.45);
        this.pixels[k] = Math.min(255, this.pixels[k] + Math.round(strength*f*f));
      }
    }
    this.dirty = true;
  }
  walk(s: Pick<Snapshot, 'time' | 'units' | 'folk'>) {
    if (s.time < this.sampled + 0.39) return;
    if (s.time - this.sampled > 1) this.previous.clear();
    this.sampled = s.time;
    // A worker can change jobs or disappear. Never connect two nonconsecutive sightings.
    for (const u of s.units) this.pass(u, u.role === 'peasant' ? 23 : u.role === 'rider' ? 18 : 8);
    for (const u of s.folk) this.pass(u, 23);
    const old = this.previous; this.previous = this.next; this.next = old; old.clear();
    // Age just one stripe at a time. A busy road takes about four minutes to grow over.
    for (let i = this.stripe*4; i < this.pixels.length; i += 64) {
      if (this.pixels[i]) {
        this.pixels[i] = Math.max(0, this.pixels[i]-7);
        this.dirty = true;
      }
    }
    this.stripe = (this.stripe + 1) % 16;
    if (this.dirty && s.time >= this.uploaded + 0.79) {
      this.texture.needsUpdate = true;
      this.uploaded = s.time;
      this.dirty = false;
    }
  }

  /** Key by the rendered building, not a rival's temporary network ID. */
  finish(key: object, v: TowerView) {
    if (v.kind === 'trap' || v.built < 1 || this.yards.has(key)) return;
    this.yards.set(key, v);
    this.paint(v);
    this.texture.needsUpdate = true;
  }
  remove(key: object, destroyed: boolean) {
    const v = this.yards.get(key);
    if (!v) return;
    this.yards.delete(key);
    this.paint(v, true, destroyed);
    this.stores();
    // Restore adjacent overlapping aprons, including along walls.
    for (const q of this.yards.values()) if (Math.abs(q.x-v.x) < 24 && Math.abs(q.z-v.z) < 24) this.paint(q);
    this.texture.needsUpdate = true;
  }
  private stores() {
    // The two porches stand at either side of the granary (stores.ts).
    for (const p of GRANARIES) for (const side of [-1, 1]) {
      const x = p.x + W/2 + side*4.75, z = p.z + H/2 + 4.3;
      for (let j = Math.floor(z)-4; j <= z+4; j++) for (let i = Math.floor(x)-5; i <= x+5; i++) {
        const f = falloff((i+0.5-x)/4.5, (j+0.5-z)/3.7), k = (j*W+i)*4;
        this.pixels[k+1] = Math.max(this.pixels[k+1], Math.round(200*f));
        this.pixels[k+3] = Math.max(this.pixels[k+3], Math.round(155*f*f));
      }
    }
  }
  private paint(v: TowerView, clear = false, destroyed = false) {
    const [rw,rd] = half(v), [w,d] = footprint(v), wall = isWall(v.kind), a = this.pixels;
    const fire = v.kind === 'smithy' || v.kind === 'bakery', dusty = v.kind === 'mill' || v.kind === 'hut';
    const cottage = v.kind === 'cottage';
    // The cottage facade sits well inside the eight-metre plot. Keep the pool against its windows.
    const garden = v.kind === 'orchard' || v.kind === 'hopyard';
    const yard = v.kind === 'inn' || v.kind === 'brewery' || v.kind === 'market';
    const lamp = v.kind === 'inn' ? 164 : v.kind === 'brewery' ? 122 : fire ? 156 : cottage ? 112 : v.kind === 'mill' ? 75 : 0;
    const sideways = v.kind === 'gate' && d > w;
    for (let j = Math.max(0, Math.floor(v.z+H/2-rd-4)); j < Math.min(H,v.z+H/2+rd+4); j++) {
      for (let i = Math.max(0, Math.floor(v.x+W/2-rw-4)); i < Math.min(W,v.x+W/2+rw+4); i++) {
        const k = (j*W+i)*4, { x, z } = localOffset(v, i+0.5-W/2-v.x, j+0.5-H/2-v.z);
        const rim = falloff(Math.max(0,Math.abs(x)-w+0.6)/2.3, Math.max(0,Math.abs(z)-d+0.6)/2.3);
        if (clear) {
          a[k+1] = a[k+3] = 0; a[k+2] = 128;
          if (destroyed) a[k] = Math.max(a[k], Math.round(245*rim));
          continue;
        }
        const across = sideways ? z : x, front = sideways ? x-w : z-d;
        const step = falloff(across/3.6, front/3.6);
        const light = v.kind === 'inn' ? falloff((x+1.1)/4.3, (z-1.6)/3.2)
          : v.kind === 'brewery' ? falloff((x-1.8)/2.8, (z-1.6)/2.6) : cottage ? falloff((x+0.4)/3.8, (z-1.6)/3.2) : falloff(across/3.5, front/3.3);
        // Use the land's own mottled soil. Keep grass between rows and wear paths at the entrances.
        let worn = rim * (wall ? 155 : 207);
        if (garden) {
          worn = Math.max(146 * falloff(x / 4.95, (z - 2.55) / 1.65), 154 * falloff(x / 1.75, (z - 4.6) / 3.9));
          if (v.kind === 'hopyard') worn = Math.max(worn, 148 * falloff(x / 6.1, (Math.abs(z + 1.35) - 2) / 1.45));
        } else if (yard) {
          worn = 213 * falloff(x / (w + 1.9), z / (d + 2.2));
        }
        const entrance = garden ? 0 : v.kind === 'wall' ? 0 : yard ? 165 : 210;
        a[k+1] = Math.max(a[k+1], Math.round(Math.max(worn, step * entrance)));
        if (fire || dusty) {
          const dust = falloff((x-(fire ? 1.6 : -1.6))/3.4, (z-d+0.6)/3.2);
          const stain = Math.round(dust * (fire ? -120 : v.kind === 'mill' ? 115 : 64));
          if (Math.abs(stain) > Math.abs(a[k+2]-128)) a[k+2] = 128+stain;
        }
        if (lamp) a[k+3] = Math.max(a[k+3], Math.round(lamp*light*light));
      }
    }
  }
}
