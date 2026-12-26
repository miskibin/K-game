import { Siege } from '../shared/siege.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { daylight, natureMix } from '../client/src/daylight.ts';

test('a stronghold day has 288 seconds of daylight, two transitions and a short night', () => {
  const values = Array.from({ length: 360 }, (_, t) => daylight(t + 0.5).dusk);
  assert.equal(values.filter(v => v === 0).length, 288);
  assert.equal(values.filter(v => v === 1).length, 24);
  assert.deepEqual(daylight(360), daylight(0));
  assert.deepEqual(daylight(348), { dawn: 1, dusk: 0.5 });
  assert.equal(daylight(300).dawn, 0);
  assert.deepEqual(daylight(320), daylight(680));
});

test('quiet nature layers follow place, time and precipitation', () => {
  const day = natureMix('meadow', 1, 0, 'sun', 0, 0);
  const night = natureMix('meadow', 1, 0, 'sun', 1, 0);
  assert.ok(day.meadow > 0 && !day.night && !day.rain);
  assert.ok(night.night > 0 && !night.meadow);
  const sand = natureMix('desert', 1, 1, 'sun', 0, 0);
  assert.ok(sand.desert > 0 && !sand.forest && !sand.meadow);
  const rain = natureMix('meadow', 1, 1, 'rain', 0, 0);
  assert.ok(rain.rain > 0 && rain.forest < natureMix('meadow', 1, 1, 'sun', 0, 0).forest);
  for (const w of ['sun', 'rain', 'storm', 'fog'] as const) {
    for (let t = 0; t < 360; t++) {
      const { dusk, dawn } = daylight(t);
      const mix = natureMix('meadow', 1, 1, w, dusk, dawn);
      assert.ok(Math.hypot(...Object.values(mix)) <= 0.23);
    }
  }
});

test('stronghold weather alternates at random intervals independent of the light cycle', () => {
  class Clock extends Siege {
    advanceWeather() { this.time = this.skyAt; this.sky(); }
  }
  const sim = new Clock(42), seen = new Set<string>(), starts = new Set<number>();
  for (let i = 0; i < 30; i++) {
    assert.equal(sim.weather, 'sun');
    const clear = sim.skyAt - sim.time;
    assert.ok(clear >= 190 && clear <= 290);
    sim.advanceWeather();
    seen.add(sim.weather);
    starts.add(Math.floor(sim.time % 360));
    const duration = sim.skyAt - sim.time;
    assert.ok(duration >= 25 && duration <= 40);
    sim.advanceWeather();
  }
  assert.ok(starts.size > 1);
  assert.deepEqual(seen, new Set(['rain', 'fog', 'storm']));
});
