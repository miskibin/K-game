import assert from 'node:assert/strict';
import test from 'node:test';
import { armyMix } from '../client/src/armyAudio.ts';
import { recorded } from '../client/src/levels.ts';
import { Siege } from '../shared/siege.ts';
import { HOMES } from '../shared/map.ts';

const cam = { x: 0, z: 0, d: 45 };
const guard = { x: 0, z: 0, mode: 'idle', role: 'knight' } as const;
const squad = Array.from({ length: 12 }, () => guard);

test('a garrison has no crowd until several soldiers gather, and cannot grow without bound', () => {
  const one = armyMix([guard], cam), few = armyMix(squad, cam);
  assert.ok(one.gear > 0 && one.gear < few.gear);
  assert.equal(one.talk, 0);
  assert.ok(few.talk > 0);
  assert.deepEqual(armyMix(Array(200).fill(guard), cam), few);
  const silence = armyMix([], cam);
  assert.deepEqual(armyMix(squad, { ...cam, d: 180 }), silence);
  assert.deepEqual(armyMix(squad, { ...cam, x: 70 }), silence);
  assert.ok(armyMix(squad, { ...cam, d: 96 }).talk > 0);
  assert.deepEqual(armyMix([{ ...guard, role: 'peasant' }, { ...guard, role: 'ram' }, { ...guard, role: 'king' }], cam), silence);
});

test('formation follows the camera and local fighting interrupts idle conversation', () => {
  const right = squad.map(() => ({ ...guard, x: 7 }));
  assert.ok(armyMix(right, cam).idlePan > 0);
  assert.ok(armyMix(right, { ...cam, yaw: Math.PI }).idlePan < 0);
  assert.equal(armyMix([...right, { ...guard, mode: 'fight' }], cam).talk, 0);
  assert.deepEqual(armyMix([...right, { ...guard, mode: 'fight', x: 85 }], cam), armyMix(right, cam));
  assert.equal(armyMix(right, cam).horse, 0);
  const horse = armyMix([...right, { ...guard, x: -3, role: 'rider' }], cam);
  assert.ok(horse.horse > 0 && horse.horsePan < 0 && horse.idlePan > 0);
  assert.equal(armyMix(Array(8).fill({ ...guard, mode: 'walk', role: 'rider' }), cam).march, 0);
});

test('only own infantry on the move produces massed footsteps in a live stronghold', () => {
  const sim = new Siege(2, ['king']), home = HOMES[0], eye = { ...home, d: 65 };
  const ids = Array.from({ length: 8 }, (_, i) => sim.add(0, 'spear', { x: home.x + 10, z: home.z + i * 2 }).id);
  assert.ok(armyMix(sim.view(0).units, eye).talk > 0);
  assert.deepEqual(armyMix(sim.view(1).units, eye), armyMix([], eye));
  sim.order(0, { t: 'move', ids, x: home.x + 36, z: home.z + 12 });
  for (let i = 0; i < 6; i++) sim.step();
  const moving = armyMix(sim.view(0).units, eye);
  assert.ok(moving.march > 0);
  assert.equal(moving.talk, 0);
});

test('the army recordings have measured trims', () => {
  for (const id of ['ambient/army-talk', 'ambient/army-gear', 'ambient/army-march', 'sfx/horse-blow', 'sfx/horse-tack']) assert.ok(recorded(id), id);
});
