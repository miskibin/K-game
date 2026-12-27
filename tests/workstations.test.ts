import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { useMap } from '../shared/map.ts';
import { localOffset, onPlot } from '../shared/siege.ts';
import type { TowerView } from '../shared/types.ts';
import { Figure } from '../client/src/world/figure.ts';
import { duty, assignDuty, approachStation, type Hand } from '../client/src/world/trades.ts';

useMap('crown');
function crew(level: number, turn = 0) {
  const v: TowerView = { x: 0, z: 0, key: 'a', id: 1, rot: turn * Math.PI / 2, kind: 'bakery', side: 0, level, up: null, hp: 1, built: 1 };
  const entry = onPlot(v, -0.15, 3.95);
  const hands: (Hand & { ox: number; oz: number })[] = Array.from({ length: level + 1 }, (_, id) => {
    const fig = new Figure(0);
    fig.role = 'peasant'; fig.kind = id + 1; fig.own = true; fig.mode = 'work';
    return { ...entry, fig, id, duty: null, px: entry.x, pz: entry.z, ox: 0, oz: 0 };
  });
  const think = (h: Hand, time: number) => assignDuty(h, duty(h, hands, [{ v }], null as never, true, time));
  return { v, hands, think };
}

test('bakers enter and leave without crossing either counter in every rotation', () => {
  for (const turn of [0,1,2,3]) for (const level of [0,1]) {
    const { v, hands, think } = crew(level, turn);
    for (let frame = 0; frame < 420; frame++) for (const h of hands) {
      if (frame === 344) h.fig.mode = 'walk';
      if (frame % 8 === 0) think(h, frame / 30);
      approachStation(h, 1 / 30);
      h.x = h.px + h.ox; h.z = h.pz + h.oz;
      const {x,z} = localOffset(v,h.x,h.z);
      if (z > 2.55 && z < 3.88) assert.ok((x > -0.28 && x < (level ? 0.41 : 1.91)) || x > 4.26, 'walked through a counter');
      if (frame === 102 || frame === 204 || frame === 336) {
        assert.equal(h.duty?.task, frame === 102 ? 'knead' : frame === 204 ? 'bake' : 'lay');
        assert.ok(Math.abs(z - 1.96) < 0.08 && (frame === 336 ? x < -1 : x > 1));
      }
      if (frame === 419) assert.ok(Math.hypot(h.ox, h.oz) < 0.01);
    }
  }
});

test('the second baker keeps his own dough while the first is delivering', () => {
  const { hands: [a,b], think } = crew(1);
  think(a, 0); think(b, 1);
  const at = b.duty!.at!;
  assert.notEqual(a.duty!.mark, b.duty!.mark);
  assert.ok(at.x - a.duty!.at!.x > 1.4);
  a.fig.mode = 'walk'; think(a, 2); think(b, 2);
  assert.deepEqual(b.duty!.at, at);
});

test('kneading reaches the dough without putting the torso across the front of the bench', () => {
  const { hands: [h], think } = crew(0);
  think(h, 0);
  const pos = new THREE.Vector3(), { at, task } = h.duty!;
  for (let kind = 0; kind < 4; kind++) {
    const worker = new Figure(0);
    worker.kind = kind; worker.role = 'peasant'; worker.own = true; worker.mode = 'work'; worker.task = task;
    worker.root.position.set(at!.x, 0, at!.z);
    let touch = false;
    for (let i = 0; i < 60; i++) {
      worker.update(1 / 30); worker.root.updateMatrixWorld(true);
      const torso = worker['hull'];
      pos.set(0, 1.1, 0.47).applyMatrix4(torso.matrixWorld);
      assert.ok(pos.z < 2.92, 'apron entered the trough');
      if (kind === 1) {
        const skirt = worker['skirt']!;
        pos.set(0, 1, 0).transformDirection(skirt.matrixWorld);
        assert.ok(pos.y > .99, 'the skirt tipped into the bench with the torso');
        for (const { shin } of worker['legs']) {
          skirt.worldToLocal(shin.getWorldPosition(pos));
          assert.ok(Math.hypot(pos.x, pos.z) < .47, 'knee pushed through the apron');
        }
      }
      worker['tool']!.getWorldPosition(pos);
      assert.ok(pos.y > 1.2, 'hand went through the worktop');
      if (pos.z > 3 && pos.y < 1.54) touch = true;
    }
    assert.ok(touch, 'hands stayed above the dough');
  }
});

test('the far baker goes around an occupied kneading station', () => {
  const { hands, think } = crew(1);
  const [a, b] = hands;
  b.fig.mode = 'walk';
  for (let frame = 0; frame < 120; frame++) {
    if (frame === 48) b.fig.mode = 'work';
    for (const h of hands) {
      if (frame % 8 === 0) think(h, frame / 30);
      approachStation(h, 1 / 30);
      h.x = h.px + h.ox; h.z = h.pz + h.oz;
    }
    if (frame >= 48) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.12);
  }
  assert.ok(Math.abs(b.x - 3.05) < 0.05);
});

test('the saw strokes the log across the two mirrored lumber yards', () => {
  const pos = new THREE.Vector3();
  const slots = new Set<number>();
  for (let i = 0; i < 8; i++) {
    const { v, hands: [h], think } = crew(0);
    v.kind = 'hut'; v.x = h.px = i; h.fig.kind = i % 4;
    think(h, 0);
    const f = h.fig, d = h.duty!;
    assert.equal(d.task, 'saw');
    slots.add(Math.round(d.at!.x - i));
    f.root.position.set(d.at!.x, 0, d.at!.z);
    f.task = d.task; f.heading = f.root.rotation.y = Math.PI;
    let min = Infinity, max = -Infinity;
    for (let frame = 0; frame < 60; frame++) {
      f.update(1 / 30); f.root.updateMatrixWorld(true);
      if (frame < 10) continue;
      const blade = f['tool']!.matrixWorld;
      pos.set(0, -.14, .18).applyMatrix4(blade);
      assert.ok(pos.z > 2.5 && pos.y > 1 && pos.y < 1.31);
      min = Math.min(min, pos.z); max = Math.max(max, pos.z);
      pos.set(0, -.14, 1.27).applyMatrix4(blade);
      assert.ok(pos.z < 2.5 && Math.abs(pos.x - d.at!.x) < .75);
    }
    assert.ok(max - min > .3);
  }
  assert.deepEqual([...slots].sort(), [-1, 1]);
});

test('the grain sack tips over the hopper at the pouring beat for all four builds', () => {
  for (let kind = 0; kind < 4; kind++) {
    const { v, hands: [h], think } = crew(0);
    v.kind = 'mill';
    const f = h.fig;
    f.kind = kind; think(h, 0);
    const d = h.duty!;
    assert.equal(d.task, 'pour');
    f.root.position.set(d.at!.x, 0, d.at!.z);
    f.heading = f.root.rotation.y = d.face!; f.task = d.task;
    let pouring = false;
    f.onBeat = () => { pouring = true; };
    for (let i = 0; i < 60 && !pouring; i++) f.update(1 / 30);
    assert.ok(pouring);
    f.root.updateMatrixWorld(true);
    const lip = new THREE.Vector3(0, .62, 0).applyMatrix4(f['sack']!.matrixWorld);
    assert.ok(Math.abs(lip.x - 1.95) < .25 && Math.abs(lip.z - 2.9) < .25);
    assert.ok(lip.y > 1.85 && lip.y < 2.2);
  }
});
