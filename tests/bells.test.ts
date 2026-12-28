import assert from 'node:assert/strict';
import { test } from 'node:test';
import { campsites } from '../shared/frontier.ts';
import { BRIDGES, CASTLES, HAMLETS, HOMES, HOUSES, ORES, ROADS, ROCKS, SITES, bank, choice, dist, useMap } from '../shared/map.ts';
import { HARD, blocked, cell, clear, findPath, nearestFree, newFence } from '../shared/path.ts';
import { fits, siteOf, snap } from '../shared/siege.ts';

test('the flooded bell tower stays offshore and both ends of every bridge land on dry ground', () => {
  useMap('bells');
  assert.ok(choice(4).includes('bells'));
  assert.ok(!choice(2).includes('bells') && !choice(3).includes('bells'));
  // A move order on the tower must still resolve to a walkable shore.
  const centre = { x: 0, z: 0 }, shore = nearestFree(centre);
  assert.ok(!blocked(shore) && dist(shore, centre) > 32);
  assert.equal(BRIDGES.length, 4);
  for (const b of BRIDGES) {
    assert.ok(bank(b) < 0);
    const s = Math.sin(b.rot), c = Math.cos(b.rot);
    for (let i = -b.w / 2; i <= b.w / 2; i++) {
      const end = (l: number) => ({ x: b.x + s * l + c * i, z: b.z + c * l - s * i });
      const a = end(-b.len / 2), z = end(b.len / 2);
      assert.ok(bank(a) > 1 && bank(z) > 1);
      if (Math.abs(i) < b.w / 2) assert.ok(clear(a, z));
    }
  }
  for (const road of ROADS) for (let i = 1; i < road.length; i++) assert.ok(clear(road[i - 1], road[i]));
});

test('each pair of neighbours has a direct bridge and a longer flank even with all bridges blocked', () => {
  useMap('bells');
  const shut = newFence();
  for (const b of BRIDGES) for (let i = -b.w / 2; i <= b.w / 2; i++) {
    shut[cell({ x: b.x + Math.cos(b.rot) * i, z: b.z - Math.sin(b.rot) * i })] = HARD;
  }
  for (let i = 0; i < 4; i++) {
    const from = HAMLETS[i], to = HAMLETS[(i + 1) % 4];
    assert.ok(clear(from, to) && !clear(from, to, shut, HARD));
    let at = from, length = 0;
    for (const p of findPath(from, to, shut, HARD)) {
      assert.ok(clear(at, p, shut, HARD));
      length += dist(at, p); at = p;
    }
    assert.ok(dist(at, to) < 1 && length > dist(from, to) * 1.4 && length < dist(from, to) * 2);
  }
});

test('the four headlands share equal access to grain and iron, the timber villages lie on the flanks', () => {
  useMap('bells');
  assert.equal(CASTLES.length, 4);
  assert.equal(campsites().length, 4);
  assert.deepEqual(HAMLETS.map((_, i) => SITES[siteOf(i)].kind), [
    'field', 'field', 'field', 'field', 'forest', 'forest', 'forest', 'forest',
  ]);
  assert.ok([...HOUSES, ...HAMLETS, ...SITES].every(p => !blocked(p)));
  for (const p of ROCKS) assert.ok(fits(snap('quarry', p)));
  for (const p of ORES) assert.ok(fits(snap('shaft', p)));
  for (const list of [ROCKS, ORES.filter(p => !p.rich), ORES.filter(p => p.rich), HAMLETS]) {
    const near = CASTLES.map(c => Math.min(...list.map(p => dist(c, p))));
    assert.ok(Math.max(...near) - Math.min(...near) < 1);
    for (const home of HOMES) for (const p of list) {
      const end = findPath(home, p).at(-1);
      assert.ok(end && dist(end, p) < 1);
    }
  }
});
