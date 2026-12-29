import test from 'node:test';
import assert from 'node:assert/strict';
import { Flight } from '../client/src/flight.ts';

const pose = () => ({ x: 0, y: 30, z: 0, yaw: 0, pitch: 0 });
const flat = () => 0;

for (const cinematic of [false, true]) {
  const name = cinematic ? 'cinematic' : 'free';
  test(name + ' flight coasts on release and turns consistently with uneven frames', () => {
    function fly(frames: number[]) {
      const f = new Flight(), p = pose();
      f.cinematic = cinematic;
      p.yaw = 3; f.reset(p); f.turn(-300, -100);
      let elapsed = 0, i = 0;
      for (const end of [0.5, 1]) {
        while (elapsed < end) {
          const dt = Math.min(end - elapsed, frames[i++ % frames.length]);
          const last = p.yaw;
          f.move(p, dt, end === 0.5 ? 1 : 0, 0, 0, 34, 400, 400, flat);
          assert.ok(p.yaw >= last - 1e-12 && p.yaw <= 3.9 + 1e-12);
          elapsed += dt;
        }
        if (end === 0.5) {
          const start = p.z;
          f.move(p, 0.016, 0, 0, 0, 34, 400, 400, flat);
          assert.ok(p.z > start);
          elapsed += 0.016;
        }
      }
      assert.ok(Math.abs(p.yaw - 3.9) < 0.001);
      return p;
    }
    const ref = fly([1 / 60]);
    for (const frames of [[1 / 30], [1 / 144], [0.009, 0.05, 0.012, 0.025]]) {
      const p = fly(frames);
      assert.ok(Math.hypot(p.x - ref.x, p.y - ref.y, p.z - ref.z) < 0.01);
      assert.ok(Math.abs(p.yaw - ref.yaw) < 1e-9);
    }
  });

  test(name + ' flight climbs before a ledge without clipping or snapping upwards', () => {
    const f = new Flight(), p = pose(); f.cinematic = cinematic;
    p.y = 2.2;
    const ground = (x: number) => x >= 30 ? 10 : 0;
    for (let i = 0; i < 120; i++) {
      const y = p.y;
      f.move(p, 1 / 60, 0, 1, 0, 34, 400, 400, ground);
      assert.ok(p.y >= 2.2 + ground(p.x));
      assert.ok(p.y - y < 1);
    }
    assert.ok(p.x > 30);
  });
}

test('switching modes preserves speed, reversal brakes and reset clears pending inputs', () => {
  const f = new Flight(), p = pose();
  const tick = (side: number) => f.move(p, 1 / 60, 0, side, 0, 34, 400, 400, flat);
  for (let i = 0; i < 60; i++) tick(1);
  const x = p.x;
  f.cinematic = true; tick(1);
  assert.ok(Math.abs(p.x - x - 34 / 60) < 1e-5);
  const before = p.x;
  tick(-1); assert.ok(p.x > before);
  f.turn(200, 200); f.reset(p);
  const still = { ...p };
  tick(0); assert.deepEqual(p, still);
});

test('entering flight at maximum zoom does not snap back to the map edge', () => {
  const f = new Flight(), p = { ...pose(), x: -250, z: 260 };
  const still = { ...p };
  f.move(p, 1 / 60, 0, 0, 0, 34, 200, 200, flat);
  assert.deepEqual(p, still);
  f.move(p, 1 / 60, 1, 1, 0, 34, 200, 200, flat);
  assert.ok(p.x > -250 && p.x < -249 && p.z < 260 && p.z > 259);
});
