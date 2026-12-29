import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceDrag } from '../client/src/drag.ts';

test('a fast pan travels equally far with zero, one or many intermediate events', () => {
  for (const moves of [[], [177], [89, 177], [1, 5, 7, 9, 91, 165]]) {
    const d = { x: 600, y: 380, moved: false };
    let travel = 0;
    for (const dx of [...moves, 177]) { // Last sample is pointerup.
      const prev = d.x;
      if (advanceDrag(d, 600 + dx, 380, 7)) travel += d.x - prev;
    }
    assert.equal(d.moved, true);
    assert.equal(travel, 177);
  }
});

test('click jitter stays relative to the press and a drag back to the press stays a drag', () => {
  for (const threshold of [6, 7]) {
    const d = { x: 30, y: 30, moved: false };
    assert.equal(advanceDrag(d, 30, 30 - threshold, threshold), false);
    assert.deepEqual(d, { x: 30, y: 30, moved: false });
    assert.equal(advanceDrag(d, 31, 30 - threshold, threshold), true);
    assert.equal(advanceDrag(d, 30, 30, threshold), true);
    assert.equal(advanceDrag(d, 30, 30, threshold), false);
    assert.equal(d.moved, true);
  }
});
