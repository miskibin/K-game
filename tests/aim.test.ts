import assert from 'node:assert/strict';
import test from 'node:test';
import { strike, strikeHouse, type Ray } from '../client/src/aim.ts';

/** From an eye high up in the south, through a point. */
const to = (x: number, y: number, z: number): Ray => ({ o: { x: 0, y: 60, z: 50 }, d: { x, y: y - 60, z: z - 50 } });
const b = { x: 0, z: 0, y0: 0, y1: 6, w: 4, d: 4, rot: 0 };

test('the foot, the front wall and the roof of a house are the house, the air above and the ground beside are not', () => {
  for (const [x, y, z] of [[0, 0.2, 4], [3.8, 0.3, 4], [-3.8, 3, 4], [0, 5.8, 0]]) assert.notEqual(strikeHouse(to(x, y, z), b), null, `${x},${y},${z}`);
  for (const [x, y, z] of [[0, 8.5, 0], [0, 0, 6], [5.5, 0, 0], [0, 6, -4]]) assert.equal(strikeHouse(to(x, y, z), b), null, `${x},${y},${z}`);
  assert.notEqual(strikeHouse(to(0, 0, 4.5), b, 0.8), null, 'a little to spare');
});

test('the nearer of two houses is hit first, and a turned wall is where it is drawn', () => {
  const ray = to(0, 5.9, 0), back = { ...b, z: -9, y1: 20 }; assert.ok(strike(ray, b)! < strike(ray, back)!);
  const wall = { x: 0, z: 0, y0: 0, y1: 3, w: 1, d: 6, rot: Math.PI / 2 };
  assert.notEqual(strike(to(5.5, 1, 0), wall), null); assert.equal(strike(to(0, 0, 5), wall), null);
});
