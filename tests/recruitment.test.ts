import assert from 'node:assert/strict';
import test from 'node:test';
import { Siege } from '../shared/siege.ts';
import { availableSoldier, idleWorkshop } from '../client/src/recruitment.ts';
import type { TowerView } from '../shared/types.ts';

const barracks: TowerView = { kind: 'barracks', side: 0, id: 1, key: 't1', x: 0, z: 0, rot: 0, level: 0, hp: 1, built: 1, up: null };
const smith: TowerView = { ...barracks, kind: 'smithy', id: 2, key: 't2', crew: [1, 1], full: true };
const town = { side: 0 as const, people: 88, limit: 88, free: 0, out: [false, false, false, false], towers: [barracks, smith] };

test('only offer help at capacity with no spare hands and working barracks', () => {
  assert.equal(idleWorkshop(town), smith);
  assert.equal(idleWorkshop({ ...town, limit: 100 }), undefined);
  assert.equal(idleWorkshop({ ...town, free: 1 }), undefined);
  assert.equal(idleWorkshop({ ...town, out: [true, false] }), undefined);
  assert.equal(idleWorkshop({ ...town, towers: [smith, { ...barracks, built: 0.9 }] }), undefined);
});

test('prefer surplus arms to temporary shortages and never target a working or essential shop', () => {
  const dry: TowerView = { ...smith, full: false, lack: 'iron', id: 3, key: 't3' };
  const pick = (...shops: TowerView[]) => idleWorkshop({ ...town, towers: [barracks, ...shops] });
  assert.equal(pick(dry, smith), smith);
  assert.equal(pick(dry, { ...smith, paused: true }), dry);
  assert.equal(pick({ ...dry, kind: 'hut', lack: 'wood' })?.kind, 'hut');
  assert.equal(pick({ ...smith, full: false }, { ...smith, crew: [0, 1] }, { ...smith, side: 1 }, { ...smith, id: null },
    { ...dry, kind: 'mill' }, { ...dry, kind: 'bakery' }, { ...dry, kind: 'inn' }, { ...dry, kind: 'armorer' }), undefined);
});

test('select idle soldiers leaves guards, garrisons, patrols, reserves and marching units in place',()=>{
  const units=new Siege(7).view(0).units, soldier=units.find(u=>u.role==='knight')!;
  assert.ok(availableSoldier(soldier));
  assert.ok(!availableSoldier(units.find(u=>u.role==='king')!));
  const assignments: Partial<typeof soldier>[] = [
    {guard:true}, {duty:{x:1,z:2}}, {duty:{x:1,z:2,escort:3}}, {high:true}, {patrol:true}, {route:[{x:1,z:2}]}, {stance:'hold'}, {mode:'walk'}, {mode:'fight'},
  ];
  for (const assignment of assignments) assert.ok(!availableSoldier({...soldier,...assignment}));
});
