import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightAxis, LookAxis } from '../client/src/flight.ts';

test('cinematic flight coasts on release and tracks turns consistently across frame rates', () => {
  function fly(fps: number) {
    const axis = new FlightAxis(), look = new LookAxis(3);
    look.target = 4;
    let distance = 0, angle = 3;
    for (let i = 0; i < fps; i++) {
      const previous = angle;
      angle = look.step(angle, 1 / fps);
      assert.ok(angle > previous && angle < 4);
      distance += axis.step(i < fps / 2 ? 34 : 0, 1 / fps);
      if (i === 0) assert.ok(axis.velocity > 0 && axis.velocity < 5);
      if (i === fps / 2) assert.ok(axis.velocity > 20);
    }
    assert.ok(axis.velocity < 5 && angle > 3.99);
    return { distance, angle };
  }
  const ref = fly(30);
  for (const fps of [60, 144]) {
    const shot = fly(fps);
    assert.ok(Math.abs(shot.distance - ref.distance) < 1e-9);
    assert.ok(Math.abs(shot.angle - ref.angle) < 1e-9);
  }
});
