import assert from 'node:assert/strict';
import test from 'node:test';
import { useMap } from '../shared/map.ts';
import { U } from '../client/src/world/geo.ts';
import { strata } from '../client/src/world/strata.ts';
import { landscape, setLandscape, turf } from '../client/src/world/turf.ts';
import { QualityPace, qualityAt } from '../client/src/world/quality.ts';

function frames(pace: QualityPace, n: number, dt = .025, playing = true) {
  for (let i = 0; i < n; i++) pace.sample(dt, 10, playing);
}

test('only consecutive slow windows during play can trigger a suggestion', () => {
  const pace = new QualityPace();
  frames(pace, 500, .025, false);
  assert.equal(pace.suggestion('high'), null);
  frames(pace, 200);
  assert.equal(pace.suggestion('high'), null);
  frames(pace, 300, .01);
  frames(pace, 200);
  assert.equal(pace.suggestion('high'), null);
  frames(pace, 100);
  assert.equal(pace.suggestion('high'), 'medium');
  frames(pace, 1, .025, false);
  assert.equal(pace.suggestion('high'), null);
});

test('each step needs a new offer and a declined level is not offered again', () => {
  const pace = new QualityPace();
  for (const [current, next] of [['ultra', 'high'], ['high', 'medium'], ['medium', 'low']] as const) {
    frames(pace, 300);
    assert.equal(pace.suggestion(current), next);
    pace.markOffered(current);
    assert.equal(pace.suggestion(next), null);
    frames(pace, 300);
    assert.equal(pace.suggestion(current), null);
    pace.reset();
    assert.equal(pace.suggestion(next), null);
  }
  frames(pace, 1000);
  assert.equal(pace.suggestion('low'), null);
  assert.equal(pace.suggestion('ultra'), null);
});

test('render resolution and effects are fixed by the selected preset', () => {
  assert.deepEqual(qualityAt('ultra'), { maxRatio: 2, tier: 'ultra', lush: true });
  assert.deepEqual(qualityAt('high'), { maxRatio: 2, tier: 'fine', lush: false });
  assert.deepEqual(qualityAt('medium'), { maxRatio: 1, tier: 'basic', lush: false });
  assert.deepEqual(qualityAt('low'), { maxRatio: .8, tier: 'basic', lush: false });
});

test('only full Ultra on open maps uses the terrain textures and reuses their mipmaps after a manual switch to High', () => {
  const full = qualityAt('ultra').tier;
  setLandscape(false, full);
  setLandscape(true, qualityAt('high').tier);
  assert.equal(landscape.value, false);
  assert.equal(Boolean(turf.value), false);
  assert.ok(strata.value, 'rock looks the same at every quality');
  setLandscape(true, full);
  assert.equal(landscape.value, true);
  const texture = turf.value, rock = strata.value;
  assert.ok(texture && texture.generateMipmaps);
  assert.ok(rock && rock.generateMipmaps);
  setLandscape(true, qualityAt('high').tier);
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
