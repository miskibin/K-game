import assert from 'node:assert/strict';
import test from 'node:test';
import type * as THREE from 'three';
import { Fauna } from '../client/src/world/beasts.ts';
import { useMap } from '../shared/map.ts';

interface Seen { kind: string; root: THREE.Object3D; k: { gait: string }; v: number; scare: number; fly?: boolean; swims?: boolean; lead?: unknown; route?: unknown; perch?: number; act?: number; rival?: unknown; pond?: unknown }

/** Follows every walking animal for a few minutes and sums up how far it went, forwards and otherwise. */
function follow(map: 'cherry' | 'glen' | 'balk') {
  useMap(map); const f = new Fauna(), all = (f as unknown as { all: Seen[] }).all;
  const herd = all.filter((a) => a.k.gait !== 'hop' && !a.swims && !a.lead && !a.route && a.perch === undefined && a.kind !== 'ibex');
  let fore = 0, slid = 0, close = 0, n = 0;
  try {
    for (let i = 0; i < 30 * 150; i++) {
      const was = herd.map((a) => ({ x: a.root.position.x, z: a.root.position.z, h: a.root.rotation.y, still: a.fly || a.act !== undefined }));
      f.update(1 / 30, [], { x: 0, z: 0, d: 145 }, i / 30);
      herd.forEach((a, k) => {
        const p = a.root.position, q = was[k]; if (!a.root.visible || q.still || a.fly) return;
        const x = p.x - q.x, z = p.z - q.z, h = a.root.rotation.y, on = x * Math.sin(h) + z * Math.cos(h), off = Math.abs(x * Math.cos(h) - z * Math.sin(h));
        fore += Math.max(0, on); slid += Math.max(0, -on) + off;
      });
      if (i > 1800 && i % 30 === 0) for (let a = 0; a < herd.length; a++) for (let b = a + 1; b < herd.length; b++) {
        const A = herd[a], B = herd[b]; if (A.kind !== 'deer' || B.kind !== 'deer' || !A.root.visible || !B.root.visible) continue;
        n++; if (Math.hypot(A.root.position.x - B.root.position.x, A.root.position.z - B.root.position.z) < 1.3) close++;
      }
    }
  } finally { f.dispose(); }
  return { fore, slid, close, n };
}

test('animals walk the way they look and do not slide over the ground', () => {
  for (const map of ['cherry', 'glen', 'balk'] as const) {
    const { fore, slid, close } = follow(map);
    assert.ok(fore > 50, `${map}: they still move, ${fore.toFixed(0)} m`);
    assert.ok(slid < fore * 0.05, `${map}: ${slid.toFixed(1)} m sideways or backwards against ${fore.toFixed(1)} m`);
    assert.ok(close < 60, `${map}: deer stood inside each other for ${close} s`);
  }
});

test('a startled bird flies somewhere and lands, and never beats its wings on the spot', () => {
  useMap('cherry'); const f = new Fauna(), all = (f as unknown as { all: Seen[] }).all; let flights = 0;
  try {
    for (const kind of ['crow', 'heron']) for (const a of all.filter((q) => q.kind === kind).slice(0, 12)) {
      const p = a.root.position, view = { x: p.x, z: p.z, d: 60 }; f.update(1 / 30, [{ x: p.x + 0.5, z: p.z }], view, 0); if (!a.fly) continue; flights++; let still = 0, t = 0;
      while (a.fly && t < 20) { const x = p.x, z = p.z; f.update(1 / 30, [], view, (t += 1 / 30)); if (Math.hypot(p.x - x, p.z - z) * 30 < 0.5) still += 1 / 30; }
      assert.ok(!a.fly, `${kind} is still in the air`); assert.ok(still < 0.8, `${kind} hung in one place for ${still.toFixed(1)} s`);
    }
  } finally { f.dispose(); }
  assert.ok(flights > 5);
});
