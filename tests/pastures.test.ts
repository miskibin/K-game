import assert from 'node:assert/strict';
import test from 'node:test';
import type { Object3D } from 'three';
import { Fauna, grazingCow } from '../client/src/world/beasts.ts';
import { Woods } from '../client/src/world/nature.ts';
import { countryside } from '../client/src/world/countryside.ts';
import { gardens, pastureSites } from '../client/src/world/pastureSites.ts';
import { CASTLES, HAMLETS, OUTCROPS, SITES, bank, dist, roadDist, useMap } from '../shared/map.ts';
import { lift, rng } from '../shared/relief.ts';
import type { P } from '../shared/types.ts';

test('the four bell pastures lie on level grass clear of roads, villages and resources', () => {
  useMap('balk');
  assert.deepEqual(pastureSites(), []);
  useMap('bells');
  assert.equal(pastureSites().length, 4);
  for (const [i, p] of pastureSites().entries()) {
    assert.ok(dist(CASTLES[i], p) > 36 && dist(CASTLES[i], p) < 46);
    assert.ok(roadDist(p) > 16 && bank(p) > 13);
    assert.ok(HAMLETS.every(q => dist(p, q) > 28));
    assert.ok(OUTCROPS.every(q => dist(p, q) > 20));
    assert.ok(SITES.every(q => dist(p, q) > 13 + q.r));
    for (let x = -13; x <= 13; x++) for (let z = -13; z <= 13; z++) {
      if (x*x + z*z <= 169) assert.equal(lift(p.x + x, p.z + z), 0);
    }
  }
});

test('both coats and calves walk and graze clear of the fences, disappearing when built over', t => {
  useMap('bells');
  t.mock.method(Math, 'random', rng(517));
  let built = false;
  const fauna = new Fauna([], () => !built);
  type Cow = { kind: string; home: P; root: Object3D; down: number };
  const cows = (fauna as unknown as { all: Cow[] }).all.filter(a => a.kind === 'cow' || a.kind === 'cowred');
  try {
    for (const p of pastureSites()) {
      const herd = cows.filter(a => dist(a.home, p) < .1), view = { ...p, d: 36 };
      for (const coat of ['cow', 'cowred']) {
        assert.ok(herd.some(a => a.kind === coat && a.root.scale.x < .85));
        assert.ok(herd.some(a => a.kind === coat && a.root.scale.x > 1));
      }
      const start = herd.map(a => a.root.position.clone()), walked = new Set<Cow>(), grazed = new Set<Cow>();
      for (let tick = 0; tick < 600; tick++) {
        fauna.update(.1, tick < 20 ? [p] : [], view, tick / 10);
        herd.forEach((a, i) => {
          const at = a.root.position;
          assert.ok(a.root.visible && dist(p, at) < 6.7);
          for (let j = 0; j < i; j++) assert.ok(dist(at, herd[j].root.position) > 3.3);
          if (dist(at, start[i]) > .75) walked.add(a);
          if (a.down > .85) grazed.add(a);
        });
      }
      assert.equal(walked.size, herd.length);
      assert.equal(grazed.size, herd.length);
      built = true;
      fauna.update(.1, [], view, 60);
      assert.ok(herd.every(a => !a.root.visible));
      built = false;
    }
  } finally { fauna.dispose(); }
});

test('building or paving in one pasture clears just that herd and rematches restore it', () => {
  useMap('bells');
  const woods = new Woods(), farms = countryside(woods), sites = pastureSites();
  const grazing = () => sites.map((_, i) => farms.grazing(i));
  assert.deepEqual(grazing(), [true,true,true,true]);
  woods.tidy(sites[0].x,sites[0].z,4,4);
  woods.tidy(sites[2].x+11,sites[2].z,1.7,1.7,false);
  assert.deepEqual(grazing(), [false,true,false,true]);
  woods.reset();
  assert.deepEqual(grazing(), [true,true,true,true]);
  for (const p of gardens()) {
    assert.ok(bank(p) > p.r && roadDist(p) > p.r + 3);
    assert.ok(SITES.every(q => dist(p,q) > q.r + p.r));
    assert.ok(OUTCROPS.every(q => dist(p,q) > p.r + 5));
  }
});

test('both cattle coats take steps through a reversal at low and high frame rates', () => {
  for (const kind of ['cow','cowred'] as const) for (const fps of [10, 60]) {
    const cow = grazingCow(kind);
    const start = cow.root.rotation.y;
    let maxRate = 0, arc = 0;
    for (let i = 0; i < fps * 11; i++) {
      const previous = cow.root.rotation.y;
      cow.update(1 / fps);
      const turn = Math.abs(cow.root.rotation.y - previous);
      maxRate = Math.max(maxRate, turn * fps);
      arc = Math.max(arc, Math.abs(cow.root.position.x));
    }
    assert.ok(maxRate < 1.1, 'a reversal should take at least three seconds');
    assert.ok(arc > .2 && cow.root.position.z > 1, 'walk a curve and reach the next patch');
    assert.ok(Math.abs(cow.root.rotation.y - start) > 2.8);
  }
});
