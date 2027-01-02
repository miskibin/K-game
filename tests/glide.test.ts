import assert from 'node:assert/strict';
import test from 'node:test';
import { Glide, lean, photoDistance } from '../client/src/world/glide.ts';
import { standY } from '../client/src/world/terrain.ts';
import { H, W, useMap } from '../shared/map.ts';

/** The camera as it was: it stood on the very rock under the middle of the view. */
function bare(x: number, z: number, d: number) {
  const floor = 1 + Math.max(0, standY(x, z)) * Math.min(1, 120 / d); let pitch = lean(d);
  for (let i = 1; i <= 12; i++) { const e = (d * i) / 12, run = Math.cos(pitch) * e; pitch = Math.max(pitch, Math.min(1.43, Math.atan2(standY(x, z + run) - floor + Math.min(4, e * 0.45), run))); }
  return floor + Math.sin(pitch) * d;
}
test('the camera glides over the cliffs of the eagles instead of being thrown up and down', () => {
  useMap('eagles'); const dt = 1 / 60;
  for (const d of [15, 25, 40, 60, 90, 200]) {
    // Jerks are measured against the distance, since that is how large they look.
    let old = 0, now = 0, buried = 0, frames = 0; const speed = d * 0.7;
    for (let row = -4; row <= 4; row++) {
      const g = new Glide(), z = (row / 10) * H, a: number[] = [], b: number[] = [];
      for (let x = -W / 2 + 10; x < W / 2 - 10; x += speed * dt) {
        g.update(dt, x, z, d, 0, standY); const p = g.pitch(d), y = g.floor + Math.sin(p) * d; assert.equal(p, lean(d)); a.push(y); b.push(bare(x, z, d)); frames++;
        if (y < standY(x, z + Math.cos(p) * d) + 1) buried++;
      }
      const worst = (q: number[]) => q.reduce((m, v, i) => (i < 2 ? m : Math.max(m, Math.abs(v - 2 * q[i - 1] + q[i - 2]))), 0) / d; now = Math.max(now, worst(a)); old = Math.max(old, worst(b));
    }
    if (process.env.SHOW) console.log(d, 'old', old.toFixed(4), 'new', now.toFixed(4), 'buried', buried, '/', frames);
    assert.ok(now < 0.006, `a jerk of ${now.toFixed(4)} of the distance from ${d} m`); assert.ok(old > now * 8, 'the bare ground is far rougher'); assert.equal(buried, 0, 'the camera stays out of the rock');
  }
});

test('photo focus finds the first plateau, with a near limit and a sky fallback', () => {
  const view = { x: 0, y: 34, z: 50, pitch: -Math.asin(.2), yaw: 0 };
  const hill = (_x: number, z: number) => z > -20 ? 22 : 0;
  assert.ok(Math.abs(photoDistance(view, 380, hill) - 60) < .001);
  assert.equal(photoDistance({ ...view, y: 24 }, 380, hill), 15);
  assert.equal(photoDistance({ ...view, pitch: .2 }, 380, hill), 380);
  assert.ok(Math.abs(photoDistance(view, 380, () => -2) - 170) < .001);
});

test('low photo angles retain foreground detail even when aimed at the sky', () => {
  const view = { x: 0, y: 9.2, z: 0, pitch: .13, yaw: 0 };
  const hill = () => 7;
  assert.equal(photoDistance(view, 380, hill), 15);
  assert.equal(photoDistance({ ...view, pitch: -.01 }, 380, hill), 15);
  const mid = photoDistance({ ...view, y: 13 }, 380, hill);
  assert.ok(mid > 15 && mid < 380);
  assert.equal(photoDistance({ ...view, y: 21 }, 380, hill), 380);
});

test('panning and turning across either eagles settlement keeps the same framing', () => {
  useMap('eagles');
  for (const d of [40, 90, 150, 200, 300, 380]) for (const side of [-1, 1]) {
    const g = new Glide();
    let min = Infinity, max = -Infinity, tilt = 0;
    for (let i = 0; i <= 600; i++) {
      const t = i * Math.PI / 300;
      g.update(1 / 60, side * 136 + 60 * Math.cos(t), 56 * Math.sin(t), d, t, standY);
      min = Math.min(min, g.floor);
      max = Math.max(max, g.floor);
      tilt = Math.max(tilt, g.pitch(d) - lean(d));
    }
    if (process.env.SHOW) console.log({ side, d, drift: max - min, tilt });
    assert.ok(max - min < .01 && tilt < .001, `side ${side}, distance ${d}, drift ${max - min}, tilt ${tilt}`);
  }
});
