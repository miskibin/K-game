import test from 'node:test';
import assert from 'node:assert/strict';
import { useMap, W, H } from '../shared/map.ts';
import { Wear, wearMap } from '../client/src/world/wear.ts';
import { damageStage } from '../client/src/world/fractures.ts';
import type { Folk, TowerView } from '../shared/types.ts';

const worker = (x: number, id = 1): Folk => ({ id, x, z: 0.5, hp: 1, mode: 'walk', load: null });
const wall = (z = 0): TowerView => ({ side: 0, id: 1, key: 't1', level: 0, x: 0, z, rot: 0, built: 1, hp: 1, kind: 'wall', up: null });
const cell = (w: Wear, x = 0, z = 0, channel = 0) => w.texture.image.data![((H/2+z)*W + W/2+x)*4+channel];

test('trails follow movement, not time at rest, and disappear without traffic', () => {
  useMap('crown');
  const w = new Wear();
  let time = 0;
  function walk(...folk: Folk[]) { w.walk({ time: time += 0.4, units: [], folk }); }
  for (let i=0; i<10; i++) walk(worker(-2));
  assert.equal(cell(w,-2),0);
  walk(worker(2));
  const first = cell(w);
  assert.ok(first>0);
  for (let i=0; i<16; i++) walk(worker(i%2 ? 2 : -2));
  assert.ok(cell(w)>first);
  for (let i=0; i<650; i++) walk();
  assert.equal(cell(w),0);
  assert.equal(w.texture.image.width,W);
  w.dispose();
  assert.equal(wearMap.value,null);
});

test('no track across a teleport, a missing sample or a change of identity', () => {
  useMap('realm');
  const w = new Wear();
  for (const [i,folk] of [[worker(-12)], [worker(12)], [], [worker(-2)], [worker(2,2)]].entries()) {
    w.walk({ time: i*0.4, units: [], folk });
  }
  assert.equal(cell(w),0);
  assert.equal(w.texture.version,1);
  w.dispose();
});

test('footprints respect construction, removal, adjacent walls, hidden traps and rotated gates', () => {
  useMap('market');
  const w = new Wear(), a = {}, b = {};
  w.finish(a,{...wall(),kind:'trap'});
  w.finish(a,{...wall(),built:0.99});
  assert.equal(cell(w,0,0,1),0);
  w.finish(a,wall()); w.finish(b,wall(4));
  const beside = cell(w,0,4,1);
  assert.ok(beside>0);
  const version = w.texture.version;
  w.finish(a,wall()); assert.equal(w.texture.version, version);
  w.remove(a,true);
  assert.equal(cell(w,0,-1,1),0);
  assert.ok(cell(w)>0);
  assert.equal(cell(w,0,4,1),beside);
  w.finish(a,{...wall(),kind:'gate',rot:Math.PI/2});
  assert.ok(cell(w,0,1,3)>0);
  w.remove(a,false); assert.equal(cell(w,0,1,3),0);
  w.dispose();
});

test('damage stages apply only to finished buildings and reset on repair', () => {
  assert.deepEqual([1,0.75,0.50,0.25,0.1,0.9].map(hp=>damageStage(hp,1)),[0,1,2,3,3,0]);
  assert.equal(damageStage(0.1,0.9),0);
});
