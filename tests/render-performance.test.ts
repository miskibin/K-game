import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { MAP, useMap } from '../shared/map.ts';
import { boundScenery } from '../client/src/world/bounds.ts';
import { crowd } from '../client/src/world/crowd.ts';
import { Drill } from '../client/src/world/drill.ts';
import { Figure } from '../client/src/world/figure.ts';
import { Rider } from '../client/src/world/rider.ts';
import type { Piece } from '../client/src/world/fort.ts';
import { coarse } from '../client/src/world/coarse.ts';

test('recruits stay in the yard at every zoom, except during danger', () => {
  const pos = { x: 0, z: 0, kind: 'barracks' as const, rot: 0 };
  const home = { root: new THREE.Group(), stroke() {} } as unknown as Piece;
  const drill = new Drill(home, 0, pos, () => {});
  try {
    const visible = (d: number, danger = false) => {
      drill.update(1 / 30, { ...pos, d }, danger, true);
      return [...crowd.people].filter((p) => p.recruit && p.root.visible).length;
    };
    for (let i = 0; i < 100; i++) visible(80);
    for (const d of [20, 135, 210, 380]) assert.equal(visible(d), 3);
    for (let i = 0; i < 100; i++) visible(80, true);
    assert.equal(visible(80, true), 0);
  } finally { drill.dispose(); }
  assert.equal(crowd.people.size, 0);
});

test('academy recruits clear the door and strike both pads on a rotated plot', () => {
  const pos = { x: 0, z: 0, kind: 'barracks' as const, rot: 1, level: 1 };
  const root = new THREE.Group();
  root.position.y = 10; // Keep terrain below the yard.
  for (const hz of [30, 60, 120]) {
    const swings = new Set<string>(), hits: number[] = [];
    const home = { root, stroke(_: string, mark: number) { if (mark === 1 || mark === 2) hits.push(mark); } } as unknown as Piece;
    const drill = new Drill(home, 0, pos, () => {});
    try {
      const men = [...crowd.people].filter((f): f is Figure => f instanceof Figure && !!f.recruit);
      const tip = new THREE.Vector3();
      for (let frame = 0; frame < hz * 19; frame++) {
        const alarm = frame >= hz * 12 && frame < hz * 15;
        drill.update(1 / hz, { ...pos, d: 40 }, alarm, true);
        const visible = men.filter(f => f.root.visible);
        if (frame === hz * 14) assert.equal(visible.length, 0);
        if (frame === hz * 18) assert.equal(visible.length, 5);
        for (const [i, a] of visible.entries()) for (const b of visible.slice(i + 1)) {
          assert.ok(a.root.position.distanceTo(b.root.position) > 1, 'recruits overlap');
        }
        // Check the pose after update. The beat callback runs before the joints are applied.
        for (const mark of hits) {
          const pad = new THREE.Vector3(mark === 1 ? 1.7 : 5.5, root.position.y + 1.45, 3.63);
          const fighter = visible.find(f => f.tip(1.3, tip, 0).distanceTo(pad) < .3);
          assert.ok(fighter, 'dummy recoiled without a sword touching its pad');
          swings.add(fighter.task!);
        }
        hits.length = 0;
      }
      assert.deepEqual(swings, new Set(['drill', 'slash']));
    } finally { drill.dispose(); }
  }
});

test('cached moving figures receive scene shadows only in Siege', () => {
  const saved = MAP;
  const camera = new THREE.PerspectiveCamera(45, 1, .1, 100);
  camera.position.z = 15; camera.updateMatrixWorld();
  const figure = new Figure(0);
  figure.role = 'peasant'; figure.own = true; figure.show();
  try {
    figure.update(.1);
    for (const map of ['realm', 'valley', 'realm'] as const) {
      useMap(map);
      crowd.draw(camera);
      const parts = crowd['parts'].filter(q => q.n && q.ghost);
      assert.ok(parts.length > 0);
      assert.ok(parts.every(q => q.m.receiveShadow === (map === 'realm')));
      assert.ok(parts.every(q => q.ghost?.castShadow));
    }
  } finally { figure.hide(); crowd.clear(); useMap(saved); }
});

test('a cached pose follows movement and is invalidated even if the actor animated off screen', () => {
  const actor = new Figure(0); actor.role = 'knight'; actor.own = true; actor.show();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.z = 20; camera.updateMatrixWorld();
  try {
    actor.update(0.1); crowd.draw(camera);
    const leg = actor.root.children[0], before = leg.matrixWorld.clone();
    actor.root.position.x += 2; crowd.draw(camera);
    assert.equal(leg.matrixWorld.elements[12], before.elements[12] + 2);
    actor.root.position.x = 100; actor.moving = 3; actor.update(0.2); crowd.draw(camera);
    actor.root.position.x = 0; crowd.draw(camera);
    const after = leg.matrixWorld.clone();
    assert.ok(!before.equals(after));
    actor.root.updateMatrixWorld(true);
    assert.ok(after.equals(leg.matrixWorld));
  } finally { actor.hide(); crowd.clear(); }
});

test('a hussar falling out of the saddle gets both legs back in the same frame', () => {
  const rider = new Rider(0);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.z = 20; camera.updateMatrixWorld();
  rider.show();
  try {
    rider.moving = 7; rider.update(0.1); crowd.draw(camera, 160);
    const legs = rider.man.root.children.filter((o) => o.userData.geo);
    assert.equal(legs.length, 2);
    assert.ok(legs.every((o) => !o.visible));
    rider.fall = 0; rider.update(0.1); crowd.draw(camera, 160);
    assert.equal(rider.man.root.parent, rider.root);
    assert.ok(legs.every((o) => o.visible));
    const drawn = legs.map((o) => o.matrixWorld.clone());
    rider.root.updateMatrixWorld(true);
    legs.forEach((o, i) => assert.ok(drawn[i].equals(o.matrixWorld)));
  } finally { rider.hide(); crowd.clear(); }
});

test('both tree shapes and the tip of a falling tree stay inside the world bounds', () => {
  const tree = new THREE.BoxGeometry(1, 4, 1).translate(0, 2, 0);
  const far = new THREE.BoxGeometry(1, 6, 1).translate(0, 3, 0);
  const mesh = new THREE.InstancedMesh(tree, new THREE.MeshBasicMaterial(), 1);
  mesh.setMatrixAt(0, new THREE.Matrix4().makeScale(1, 1.5, 1).setPosition(10, 0, 0));
  boundScenery(mesh, far);
  const sees = (x: number, y: number) => {
    const cam = new THREE.OrthographicCamera(-0.2, 0.2, 0.2, -0.2, 1, 100);
    cam.position.set(x, y, 10); cam.updateMatrixWorld();
    return mesh.intersectsFrustum(new THREE.Frustum().setFromProjectionMatrix(
      cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse)));
  };
  assert.ok(sees(10, 9));
  assert.ok(sees(1, 0));
  assert.ok(!sees(-10, 0));
});

test('simplification preserves winding and distinct cells beyond packed coordinate limits', () => {
  const g = new THREE.BufferGeometry();
  const a = [0, 0, 0], b = [0, 0, 131072], c = [0, 1, 0];
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...c, ...a, ...b, ...a, ...c, ...b], 3));
  assert.deepEqual([...coarse(g, 1).attributes.position.array], [...a, ...b, ...c, ...a, ...c, ...b]);
});

test('a Siege tree keeps its own silhouette across distance and shadow passes', async () => {
  const { treeModels, Woods } = await import('../client/src/world/nature.ts');
  const sim = treeModels(false), near = treeModels(true), distant = treeModels(true, true);
  // Switch back after loading both versions, as in the gallery.
  assert.equal(treeModels(false), sim);
  assert.notEqual(near[3], sim[3]);
  const woods = new Woods();
  const mesh = new THREE.InstancedMesh(near[3], new THREE.MeshBasicMaterial(), 1);
  mesh.computeBoundingSphere();
  woods.two(mesh, distant[3]);
  for (const [distance, shape] of [[30,near[3]],[300,distant[3]],[30,near[3]]] as const) {
    woods.thin(new THREE.Vector3(0, 20, distance));
    assert.equal(mesh.geometry, shape);
    woods.cast(true);
    assert.ok(mesh.geometry.index);
    assert.ok(mesh.geometry.attributes.position.count < shape.attributes.position.count);
    woods.cast(false);
    assert.equal(mesh.geometry, shape);
  }
  mesh.material.dispose();
  mesh.dispose();
});

test('overlapping buildings clear adjacent patches and restore displaced props once on reset', async () => {
  const { Woods } = await import('../client/src/world/nature.ts');
  const woods = new Woods();
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 4);
  mesh.castShadow = true;
  const props = [[-16.1, -0.5, 0], [-12, 0, 4], [-17, 0, 0], [30, 0, 0]];
  props.forEach(([x, z, r], i) => {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 1, z));
    woods.scatter({ x, z, m: mesh, i, r });
  });
  const full = mesh.instanceMatrix.array.slice();
  assert.ok(woods.occupied(-15.5, 0));
  assert.ok(!woods.occupied(-12, 0));
  woods.tidy(-16, 0, 1, 1);
  woods.tidy(-16, 0, 1, 1);
  assert.deepEqual(props.map((_, i) => woods.has(mesh, i)), [false, false, true, true]);
  woods.reset();
  assert.deepEqual(mesh.instanceMatrix.array, full);
});

test('near and packed shadows share vertices without changing a silhouette triangle', () => {
  const mesh = new THREE.SphereGeometry(1, 24, 16).toNonIndexed();
  const original = coarse(mesh, 0.2);
  const indexed = coarse(mesh, 0.2, true);
  const outline = new THREE.BufferGeometry();
  const coloured = coarse(mesh, .2, false, outline);
  assert.deepEqual(coloured.attributes.position.array, original.attributes.position.array);
  assert.deepEqual(outline.index!.array, indexed.index!.array);
  assert.deepEqual(outline.attributes.position.array, indexed.attributes.position.array);
  assert.ok(indexed.index);
  assert.ok(indexed.attributes.position.count < original.attributes.position.count);
  assert.deepEqual(indexed.toNonIndexed().attributes.position.array, original.attributes.position.array);
});

test('reused box corners match Three box positions, winding and seeded paint under transforms', async () => {
  const { Geo } = await import('../client/src/world/geo.ts');
  const actual = new Geo(18), expected = new Geo(18);
  const rot: [number, number, number] = [.42, -.62, 1.2];
  for (const g of [actual, expected]) g.at(.6, -1.3, .4, .9, () => {
    if (g === actual) g.box(.113, 1.921, .07, '#9d6242', .2, 1, -3, rot);
    else g.add(new THREE.BoxGeometry(.113, 1.921, .07), '#9d6242', .2, 1, -3, rot);
    g.ball(.2, '#c38745');
  }, .84);
  assert.deepEqual(actual.pos, expected.pos);
  assert.deepEqual(actual.col, expected.col);
});

test('selection rings upload only active slots and refresh slot zero after deselection', () => {
  const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
  cam.position.z = 20; cam.updateMatrixWorld();
  const rings = crowd['rings'];
  const pair = [0xff0000, 0x00ff00].map((color, x) => {
    const root = new THREE.Group(); root.position.x = x;
    return { root, side: 0 as const, tint: 0, ring: { on: true, size: 1, color: new THREE.Color(color) } };
  });
  try {
    for (const p of pair) crowd.people.add(p);
    crowd.draw(cam);
    assert.equal(rings.count, 2);
    const matrix = rings.instanceMatrix, color = rings.instanceColor!;
    assert.deepEqual(matrix.updateRanges, [{ start: 0, count: 32 }]);
    assert.deepEqual(color.updateRanges, [{ start: 0, count: 6 }]);
    const versions = [matrix.version, color.version];
    for (const p of pair) p.ring.on = false;
    crowd.draw(cam);
    assert.equal(rings.count, 0);
    assert.deepEqual([matrix.version, color.version], versions);
    pair[1].ring.on = true;
    crowd.draw(cam);
    assert.equal(rings.count, 1);
    assert.deepEqual(matrix.updateRanges, [{ start: 0, count: 16 }]);
    assert.deepEqual(color.updateRanges, [{ start: 0, count: 3 }]);
    const transform = new THREE.Matrix4(); rings.getMatrixAt(0, transform);
    assert.equal(transform.elements[12], 1);
    assert.equal(color.getY(0), 1);
  } finally {
    for (const p of pair) crowd.people.delete(p);
    crowd.clear();
  }
});

test('crowd growth and compaction preserve nested poses, colours and shadow slots', () => {
  const cam = new THREE.PerspectiveCamera(60, 1, .1, 200);
  cam.position.z = 20; cam.updateMatrixWorld();
  const geo = new THREE.BoxGeometry(), other = new THREE.ConeGeometry();
  const people = Array.from({ length: 19 }, (_, i) => {
    const root = new THREE.Group(), part = new THREE.Object3D();
    root.position.set(i * .3, -.5, -2);
    root.rotation.set(.17, .4, i * .2);
    root.scale.set(1, .8, 1.5);
    part.position.set(-1, .5, 1);
    part.rotation.set(-.3, i * .04, .2);
    part.userData.geo = i === 1 ? other : geo;
    root.add(part);
    return { root, side: 0 as const, tint: i / 20, ring: null };
  });
  const expected = new THREE.Matrix4();
  try {
    for (const p of people) crowd.people.add(p);
    for (const frame of [0, 1, 2]) {
      if (frame === 2) people[0].root.visible = false;
      crowd.draw(cam);
      const offsets = new Map<THREE.BufferGeometry, number>();
      for (const p of people) {
        if (!p.root.visible) continue;
        const part = p.root.children[0], shape = part.userData.geo;
        const batch = crowd['sets'].get(shape)!.parts[0];
        assert.equal(batch.m.instanceMatrix, batch.ghost!.instanceMatrix);
        const i = offsets.get(shape) ?? 0;
        offsets.set(shape, i + 1);
        const at = batch.at + i;
        expected.multiplyMatrices(p.root.matrix, part.matrix);
        assert.deepEqual(crowd['places'].array.slice(at * 16, at * 16 + 16), new Float32Array(expected.elements));
        assert.equal(crowd['tones'].array[at * 3], Math.fround(1 + p.tint * .5));
      }
      if (frame === 0) assert.ok(crowd['gaps'] > 0);
      else assert.equal(crowd['gaps'], 0);
    }
  } finally {
    for (const p of people) crowd.people.delete(p);
    crowd.clear(); geo.dispose(); other.dispose();
  }
});

test('indexed ground keeps both triangles of every cell and shares corners only within a chunk', async () => {
  const { buildTerrain } = await import('../client/src/world/terrain.ts');
  const { GROUND } = await import('../client/src/world/geo.ts');
  const { useMap, MAP } = await import('../shared/map.ts');
  const previous = MAP;
  useMap('crown');
  try {
    const scene = buildTerrain();
    let corners = 0, vertices = 0, banks = 0;
    scene.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const g = o.geometry;
      if (g.attributes.aBank && g.index) banks++;
      if (g.attributes.aRock) {
        assert.ok(g.index);
        corners += g.index.count;
        vertices += g.attributes.position.count;
        assert.equal(g.attributes.normal.count, g.attributes.position.count);
        assert.equal(g.attributes.color.count, g.attributes.position.count);
        assert.equal(g.attributes.aRock.count, g.attributes.position.count);
      }
      if (g.index && (g.attributes.aRock || g.attributes.aBank)) {
        const n = g.attributes.position.count;
        assert.ok(g.index.array.every((i: number) => i < n));
      }
    });
    assert.equal(corners, 6 * Math.round(2 * GROUND.x / 1.5) * Math.round((GROUND.n + GROUND.s) / 1.5));
    assert.ok(vertices < corners / 3);
    assert.ok(banks > 0);
  } finally { useMap(previous); }
});
