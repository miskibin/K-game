import assert from 'node:assert/strict';
import test from 'node:test';
import { CFG } from '../shared/config.ts';
import { CASTLES, H, MOUNDS, W, crag, dist, useMap } from '../shared/map.ts';
import { clear } from '../shared/path.ts';
import { Siege, course, fits, isWall, seams, type Thing } from '../shared/siege.ts';
import type { P } from '../shared/types.ts';

const G = CFG.siege.cell;
/** Ends of walls by a cliff on the lands with mounds, each with the piece that leads there. */
function spots(): { wall: Thing; to: P }[] {
  const out: { wall: Thing; to: P }[] = [];
  for (let x = -W / 2 + 8; x < 0; x += G * 3) for (let z = -H / 2 + 8; z < H / 2 - 8; z += G * 3) for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const wall = course({ x: x - a * G, z: z - b * G }, { x, z })[0]; if (!fits(wall)) continue;
    const seam = seams([{ ...wall, side: 0, level: 0 }]).find((q) => q.from.x === x && q.from.z === z); if (seam && crag(seam.to)) out.push({ wall, to: seam.to });
  }
  return out;
}

test('a wall that ends by a rock is closed up to it, for its owner and for rivals, until it falls', () => {
  useMap('gorge'); assert.ok(MOUNDS.length); const all = spots(); assert.ok(all.length > 5, `${all.length}`);
  const s = new Siege(3, ['king'], ['even', 'even'], undefined, 'gorge'), inner = s as unknown as { fence: Uint8Array; refence(): void }; inner.refence(); const bare = inner.fence.slice();
  for (const { wall, to } of all) {
    const u = s.add(0, 'wall', { x: wall.x, z: wall.z }); u.rot = wall.rot; u.built = 1; inner.refence();
    const end = seams([{ ...wall, side: 0, level: 0 }]).find((q) => q.to.x === to.x && q.to.z === to.z)!.from, l = dist(end, to), nx = (to.z - end.z) / l, nz = -(to.x - end.x) / l;
    for (let k = 0; k < 1; k += 0.1) {
      const m = { x: end.x + (to.x - end.x) * k, z: end.z + (to.z - end.z) * k }, a = { x: m.x + nx * 2.2, z: m.z + nz * 2.2 }, b = { x: m.x - nx * 2.2, z: m.z - nz * 2.2 };
      for (const bit of [16, 1]) assert.ok(!clear(a, b, inner.fence, bit), 'straight through the seam');
    }
    s.units.splice(s.units.indexOf(u), 1); inner.refence(); assert.deepEqual(inner.fence, bare);
  }
});

test('a wall in the open, and one with room for another piece, stays open', () => {
  useMap('realm'); const c = CASTLES[0], wall = course({ x: c.x + 28, z: c.z + 20 }, { x: c.x + 28, z: c.z + 24 })[0];
  assert.ok(isWall(wall.kind)); assert.deepEqual(seams([{ ...wall, side: 0, level: 0 }]), []);
});
