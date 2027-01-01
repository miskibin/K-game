import assert from 'node:assert/strict';
import test from 'node:test';
import { currentRoad, roadAt, roadKey } from '../client/src/roads.ts';
import { straight, yardAt } from '../shared/frontier.ts';

const a = {x: 2, z: 2}, b = {x: 14, z: 2}, crossing = {x: 6, z: 2};
const stone = yardAt(crossing, {x: 6, z: 14}, true);

test('copying a road picks the visible surface at a crossing in either order', () => {
  for (const dirt of [straight(b,a), yardAt(a,b,false)]) {
    assert.equal(roadAt(null, [dirt]), undefined);
    assert.equal(roadAt(a, [stone,dirt]), dirt);
    assert.equal(roadAt(crossing, [stone,dirt]), stone);
    assert.equal(roadAt(crossing, [dirt,stone]), stone);
    assert.equal(roadAt({x: 10, z: 10}, [stone,dirt]), undefined);
  }
});

test('selection follows the same road across snapshots and never a reused index', () => {
  const dirt = yardAt(a,b,false), next = {...dirt};
  assert.equal(roadKey(next), roadKey(dirt));
  assert.equal(currentRoad(dirt, [stone, next]), next);
  assert.equal(currentRoad(dirt, [stone]), null);
  const paved = {...next, paved: true};
  assert.notEqual(roadKey(paved), roadKey(dirt));
  assert.equal(currentRoad(dirt, [paved]), null);
  assert.equal(currentRoad(dirt, undefined), null);
});
