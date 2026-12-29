import assert from 'node:assert/strict';
import test from 'node:test';
import { useMap } from '../shared/map.ts';
import { U } from '../client/src/world/geo.ts';
import { strata } from '../client/src/world/strata.ts';
import { landscape, setLandscape, turf } from '../client/src/world/turf.ts';
import { QualityPace, qualityAt, type Quality } from '../client/src/world/quality.ts';

test('sustained slow frames suggest High without ever reducing Ultra', () => {
  const pace = new QualityPace();
  const frames = (n: number, dt = .025, playing = true) => {
    for (let i = 0; i < n; i++) pace.sample(dt, 'ultra', 10, playing);
    assert.equal(pace.step, 0);
    assert.deepEqual(qualityAt('ultra', pace.step), { ratio: 1, tier: 'ultra', lush: true });
  };
  frames(500, .025, false);
  assert.equal(pace.suggestHigh, false);
  frames(200);
  assert.equal(pace.suggestHigh, false);
  frames(300, .01);
  frames(200);
  assert.equal(pace.suggestHigh, false);
  frames(1000);
  assert.equal(pace.suggestHigh, true);
  frames(1, .025, false);
  assert.equal(pace.suggestHigh, false);
  assert.deepEqual(qualityAt('ultra', 4), qualityAt('ultra', 0));
});

test('High still adapts and recovers after a sustained change in frame time', () => {
  const pace = new QualityPace();
  for (let i = 0; i < 130; i++) pace.sample(.025, 'high', 10, true);
  assert.equal(pace.step, 1);
  for (let i = 0; i < 1800; i++) pace.sample(.01, 'high', 10, true);
  assert.equal(pace.step, 0);
});

test('each adaptive step can only reduce or maintain cost settings', () => {
  const ranks = ['plain', 'basic', 'fine', 'ultra'];
  for (const q of ['low', 'medium', 'high'] as Quality[]) {
    for (let step = 1; step <= 4; step++) {
      const current = qualityAt(q, step), previous = qualityAt(q, step - 1);
      assert.ok(current.ratio <= previous.ratio);
      assert.ok(ranks.indexOf(current.tier) <= ranks.indexOf(previous.tier));
      assert.ok(!current.lush);
    }
    assert.equal(qualityAt(q, 4).tier, 'plain');
  }
});

test('only full Ultra on open maps uses the terrain textures and reuses their mipmaps after a manual switch to High', () => {
  const full = qualityAt('ultra', 0).tier;
  setLandscape(false, full);
  setLandscape(true, qualityAt('high', 0).tier);
  assert.equal(landscape.value, false);
  assert.equal(Boolean(turf.value), false);
  assert.ok(strata.value, 'rock looks the same at every quality');
  setLandscape(true, full);
  assert.equal(landscape.value, true);
  const texture = turf.value, rock = strata.value;
  assert.ok(texture && texture.generateMipmaps);
  assert.ok(rock && rock.generateMipmaps);
  setLandscape(true, qualityAt('high', 0).tier);
  assert.equal(landscape.value, false);
  setLandscape(true, full);
  assert.equal(turf.value, texture);
  assert.equal(strata.value, rock);
  setLandscape(false, full);
  assert.equal(landscape.value, false);
});

test('cached materials switch the Siege colour correction off when returning to the valley', () => {
  const siege = U.uSiege;
  for (const map of ['realm', 'valley', 'pass', 'glen', 'realm', 'valley'] as const) {
    useMap(map);
    assert.equal(siege.value, map !== 'valley' && map !== 'glen', map);
  }
});
