import assert from 'node:assert/strict';
import test from 'node:test';
import { landscape, setLandscape, turf } from '../client/src/world/turf.ts';
import { qualityAt, type Quality } from '../client/src/world/quality.ts';

test('Ultra drops expensive effects and lush detail before lowering resolution', () => {
  assert.deepEqual(qualityAt('ultra', 0), { ratio: 1, tier: 'ultra', lush: true });
  assert.deepEqual(qualityAt('ultra', 1), qualityAt('high', 0));
  assert.equal(qualityAt('ultra', 2).ratio, 0.85);
  assert.equal(qualityAt('ultra', 2).tier, 'fine');
});

test('each adaptive step can only reduce or maintain cost settings', () => {
  const ranks = ['plain', 'basic', 'fine', 'ultra'];
  for (const q of ['low', 'medium', 'high', 'ultra'] as Quality[]) {
    for (let step = 1; step <= 4; step++) {
      const current = qualityAt(q, step), previous = qualityAt(q, step - 1);
      assert.ok(current.ratio <= previous.ratio);
      assert.ok(ranks.indexOf(current.tier) <= ranks.indexOf(previous.tier));
      assert.ok(!current.lush);
    }
    assert.equal(qualityAt(q, 4).tier, 'plain');
  }
});

test('only full Ultra on open maps uses the meadow and reuses its mipmaps after fallback', () => {
  const full = qualityAt('ultra', 0).tier;
  setLandscape(false, full);
  setLandscape(true, qualityAt('high', 0).tier);
  assert.equal(landscape.value, false);
  assert.equal(Boolean(turf.value), false);
  setLandscape(true, full);
  assert.equal(landscape.value, true);
  const texture = turf.value;
  assert.ok(texture && texture.generateMipmaps);
  setLandscape(true, qualityAt('ultra', 1).tier);
  assert.equal(landscape.value, false);
  setLandscape(true, full);
  assert.equal(turf.value, texture);
  setLandscape(false, full);
  assert.equal(landscape.value, false);
});
