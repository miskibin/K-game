import assert from 'node:assert/strict';
import test from 'node:test';
import { workshopMix } from '../client/src/workshops.ts';
import type { TowerView } from '../shared/types.ts';

const cam = { x: 0, z: 0, d: 20 };
const mill: TowerView = { ...cam, kind: 'mill', side: 0, rot: 0, level: 0, hp: 300, built: 1, crew: [1, 1], up: null, id: 1, key: 'mill' };

test('only visible completed workplaces with no known production block make sound', () => {
  assert.equal(workshopMix([], cam).size, 0);
  assert.equal(workshopMix([mill], cam, () => false).size, 0);
  assert.equal(workshopMix([{ ...mill, built: 0.8 }, { ...mill, hp: 0 }, { ...mill, crew: [0, 1] },
    { ...mill, lack: 'food' }, { ...mill, kind: 'tower' }], cam).size, 0);
  assert.equal(workshopMix([{ ...mill, crew: undefined, id: null }], cam).size, 1);
});

test('moving out fades workshops, nearby copies share a voice and dense towns stay bounded', () => {
  const loud = workshopMix([mill], cam).get('mill')!.gain;
  assert.ok(loud > 0 && loud <= 0.43);
  const normal = workshopMix([mill], { ...cam, d: 96 }).get('mill')!.gain;
  assert.ok(normal > 0 && normal < loud);
  const high = workshopMix([mill], { ...cam, d: 210 }).get('mill')!.gain;
  assert.ok(high < normal && high > loud * 0.35, 'the town is still heard from the farthest view');
  assert.equal(workshopMix([mill], { ...cam, z: 40, d: 210 }).size, 1, 'and so is a place away from the middle of it');
  assert.equal(workshopMix([mill], { ...cam, z: 90, d: 210 }).size, 0);
  assert.ok(workshopMix([mill], { ...cam, x: 10, yaw: Math.PI }).get('mill')!.pan > 0, 'a turned view swaps the ears');
  assert.equal(workshopMix([mill], { ...cam, z: 25 }).size, 0);
  const left = workshopMix([mill], { ...cam, x: 10, d: 45 }).get('mill')!;
  assert.ok(left.pan < 0 && left.gain > 0 && left.gain < loud);
  const mix = workshopMix([mill, { ...mill, x: 6 }, { ...mill, x: -6 }, { ...mill, kind: 'farm' }], cam);
  assert.equal(mix.size, 2);
  assert.equal(mix.get('mill')!.pan, 0);
  assert.ok(Math.hypot(...[...mix.values()].map(v => v.gain)) <= loud + 1e-6);
});
