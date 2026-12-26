import assert from 'node:assert/strict';
import test from 'node:test';
import { TownMix, workshopMix } from '../client/src/workshops.ts';
import type { Folk, Side, TowerView } from '../shared/types.ts';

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

test('a high camera still hears production across town without hearing the whole map', () => {
  const high = { ...cam, d: 210 };
  const gain = (x: number) => workshopMix([{ ...mill, x }], high).get('mill')?.gain ?? 0;
  assert.ok(gain(40) > gain(0) * 0.55);
  assert.ok(gain(40) < gain(20));
  assert.equal(gain(90), 0);
});

const own = (side: number) => side === 0;
const resident: Folk = { id: 2, x: 25, z: 0, mode: 'idle', load: null, hp: 1 };
const high = { ...cam, d: 175 };
const village = { side: 0 as const, time: 12, towers: [], folk: Array.from({ length: 8 }, (_, id) => ({ ...resident, id })) };

test('town life follows people, camera rotation, night and dialogue', () => {
  const town = new TownMix();
  const day = town.read(village, high, own, 0, false);
  const crowd = day.get('town-square')!;
  assert.ok(crowd.pan > 0 && crowd.gain > 0.45);
  assert.ok(town.read(village, { ...high, yaw: Math.PI }, own, 0, false).get('town-square')!.pan < 0);
  assert.ok(town.read(village, high, own, 1, false).get('town-square')!.gain < crowd.gain);
  const speech = town.read(village, high, own, 0, true);
  assert.ok(speech.get('town-square')!.gain < crowd.gain);
  assert.deepEqual(speech.get('town-street'), day.get('town-street'));
  const walking = village.folk.map(p => ({ ...p, mode: 'walk' as const }));
  assert.ok(town.read({ ...village, folk: walking }, high, own, 0, false).get('town-street')!.gain > day.get('town-street')!.gain);
  assert.ok(!town.read({ ...village, folk: [resident] }, high, own, 0, false).has('town-square'));
  assert.equal(town.read(village, { ...high, x: 130 }, own, 0, false).size, 0);
  assert.equal(town.read({ ...village, folk: [] }, high, own, 0, false).size, 0);
});

test('builders are audible only during recent progress on own sites', () => {
  const town = new TownMix();
  const site = (time: number, built: number, side: Side = 0) => town.read({ ...village, time, towers: [{ ...mill, side, built }] }, high, own, 0, false).has('town-build');
  assert.equal(site(0, 0), false);
  assert.equal(site(1, .2), false);
  assert.equal(site(1.1, .21), true);
  assert.equal(site(1.2, .21), true);
  assert.equal(site(1.6, .21), false);
  assert.equal(site(2, .25), true);
  assert.equal(site(2.1, 1), false);
  assert.equal(site(3, .11, 1), false);
  assert.equal(site(3.1, .15, 1), false);
  assert.equal(site(3.2, .16), false);
  assert.equal(site(3.3, .17), true);
  assert.ok(!town.read(village, high, own, 0, false).has('town-build'));
});

test('a paused shop falls silent once its last paid batch is delivered',()=>{
  const finishing={...mill,paused:true};
  assert.ok(workshopMix([finishing],cam).has('mill'));
  assert.equal(workshopMix([{...finishing,crew:[0,1]}],cam).size,0);
});
