import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { useMap } from '../shared/map.ts';
import { crowd } from '../client/src/world/crowd.ts';
import '../client/src/world/figure.ts';
import { NightSources } from '../client/src/world/night.ts';
import { Piece } from '../client/src/world/fort.ts';
import { nightfall, setLandscape } from '../client/src/world/turf.ts';

test('local lighting follows dusk only on full Siege Ultra, including adaptive changes', () => {
  setLandscape(true, 'ultra');
  assert.equal(nightfall(.4), 0);
  assert.ok(nightfall(.7) > 0 && nightfall(.7) < 1);
  assert.equal(nightfall(1), 1);
  setLandscape(true, 'fine');
  assert.equal(nightfall(1), 0);
  setLandscape(false, 'ultra');
  assert.equal(nightfall(1), 0);
});

test('barracks windows follow the rotated hull and disappear with it, even at low detail', () => {
  useMap('realm');
  const hall = new Piece(0, 'barracks', 2, 0, 3, Math.PI / 2);
  const camera = new THREE.PerspectiveCamera(45, 1, .1, 150);
  camera.position.z = 40;
  camera.updateMatrixWorld();
  const group = new THREE.Group();
  const sources = new NightSources({
    group, flames: [], chimneys: [], glows: [], wheels: [], banners: [], lampHeads: [], torches: new Set(), fires: [],
  }, new THREE.Group());
  const frame = (distance = 40, night = 1) => {
    crowd.draw(camera, distance, 800 / distance);
    sources.update(night);
    return [sources.paneCount, sources.lampCount];
  };
  try {
    hall.set(0, .6, false);
    assert.deepEqual(frame(), [0, 0]);
    hall.set(0, 1, false);
    assert.deepEqual(frame(), [4, 2]);
    const positions = sources.panes.map(p => p.clone());
    assert.ok(positions.every(p => Math.abs(Math.abs(p.z - hall.root.position.z) - 3.3) < .001));
    assert.deepEqual(frame(250), [4, 2]);
    assert.deepEqual(sources.panes, positions);
    const lamps = group.children[0] as THREE.InstancedMesh;
    assert.equal(lamps.count, 2);
    assert.deepEqual(frame(40, 0), [0, 0]);
    assert.equal(lamps.visible, false);
    assert.deepEqual(frame(), [4, 2]);
    assert.equal(group.children.length, 1);
    hall.root.visible = false;
    assert.deepEqual(frame(), [0, 0]);
    assert.equal(lamps.visible, false);
  } finally { hall.dispose(); }
});
