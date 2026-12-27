import test from 'node:test';
import * as THREE from 'three';
import { crowd } from '../client/src/world/crowd.ts';
import { Piece } from '../client/src/world/fort.ts';
import '../client/src/world/figure.ts';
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
  assert.ok(cell(w,0,-1,1)>0);
  assert.equal(cell(w,0,1,3),0);
  w.remove(a,false);
  w.finish(a,{...wall(),kind:'cottage'});
  assert.ok(cell(w,0,1,3)>cell(w,0,4,3));
  w.remove(a,false);
  assert.equal(cell(w,0,1,3),0);
  w.dispose();
});

test('damage stages apply only to finished buildings and reset on repair', () => {
  assert.deepEqual([1,0.75,0.50,0.25,0.1,0.9].map(hp=>damageStage(hp,1)),[0,1,2,3,3,0]);
  assert.equal(damageStage(0.1,0.9),0);
});

test('two walls share one batch and retain independent damage through repairs and camera changes', () => {
  useMap('crown');
  const camera = new THREE.PerspectiveCamera(54, 1, 0.1, 200);
  camera.position.set(0,20,20);
  camera.lookAt(0,0,0);
  camera.updateMatrixWorld();
  const a = new Piece(0,'wall',0,0,0,0), b = new Piece(0,'wall',0,0,4,0);
  try {
    a.set(0,1,false,3);
    b.set(0,1,false,1);
    crowd.draw(camera,30,30);
    const batches = crowd.group.children.filter(m => m instanceof THREE.InstancedMesh && m.count > 0);
    assert.equal(batches.length,1);
    const batch = batches[0] as THREE.InstancedMesh;
    const levels = () => [batch.instanceColor!.getX(0), batch.instanceColor!.getX(1)];
    assert.equal(batch.count,2);
    assert.deepEqual(levels(),[3,1]);
    a.set(0,1,false,0);
    crowd.draw(camera,205,5);
    assert.deepEqual(levels(),[0,1]);
    a.root.visible = false;
    crowd.draw(camera,30,30);
    assert.equal(batch.count,1);
    assert.equal(batch.instanceColor!.getX(0),1);
  } finally {
    a.dispose(); b.dispose(); crowd.clear();
  }
});

test('palisade variants share one shape and reset to the wall axis after upgrading', () => {
  useMap('crown');
  const walls = Array.from({ length: 10 }, (_, i) => new Piece(0, 'wall', i * 4, 0, 0, Math.PI / 2));
  try {
    for (const w of walls) w.set(0, 1, false);
    const timber = walls.map(w => w.root.children[0]);
    assert.equal(new Set(timber.map(m => m.userData.geo)).size, 1);
    assert.deepEqual(new Set(timber.map(m => m.rotation.y)), new Set([0, Math.PI]));
    for (const w of walls) {
      w.set(1, 1, false);
      assert.equal(w.root.rotation.y, Math.PI / 2);
      assert.equal(w.root.children[0].rotation.y, 0);
    }
  } finally { walls.forEach(w => w.dispose()); }
});

test('orchards wear at the entrance, hop beds keep their rows and civic yards fade back into grass', () => {
  useMap('crown');
  const w = new Wear(), key = {};
  try {
    for (const kind of ['orchard','hopyard','market','inn','brewery'] as const) {
      w.finish(key,{...wall(),kind});
      if (kind === 'orchard' || kind === 'hopyard') {
        assert.ok(cell(w,0,4,1) > cell(w,4,4,1));
        assert.equal(cell(w,3,-4,1) > 0, kind === 'hopyard');
      } else {
        assert.ok(cell(w,0,0,1) > cell(w,3,3,1));
      }
      w.remove(key,false);
      assert.equal(cell(w,0,4,1),0);
      assert.equal(cell(w,0,1,3),0);
    }
  } finally { w.dispose(); }
});

test('rounded diagonal snapshots keep scaffolds, timber, stone and gates on the same span', () => {
  useMap('realm');
  for (const kind of ['wall', 'gate'] as const) for (const sign of [-1, 1]) {
    const piece = new Piece(0, kind, 2, 0, 2, sign * 0.79);
    try {
      for (const [level, built] of [[0, 0.5], [0, 1], [1, 1]]) {
        piece.set(level, built, false);
        assert.equal(piece.root.rotation.y, sign * Math.PI / 4);
        const child = piece.root.children.find(q => q.visible)!;
        const geo: THREE.BufferGeometry = child.userData.geo;
        geo.computeBoundingBox();
        const scale = piece.root.scale.z * child.scale.z;
        assert.ok(geo.boundingBox!.max.z * scale >= Math.sqrt(8));
        assert.ok(geo.boundingBox!.min.z * scale <= -Math.sqrt(8));
        if (kind === 'wall' && built === 1) assert.equal(scale, 1);
      }
    } finally { piece.dispose(); }
  }
});
