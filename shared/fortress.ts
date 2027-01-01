import { CASTLES, useMap } from './map.ts';
import { course, snap, type Siege } from './siege.ts';
import type { Lord, Side } from './types.ts';
import { buildingPlan } from './warlord.ts';

/** Puts up the first `steps` steps of the castle a lord would build in time, so that he goes on from there. With `stone` its walls and towers are of stone. */
export function fortify(sim: Siege, side: Side, lord: Lord, steps: number, stone: boolean) {
  useMap(sim.map); const c = CASTLES[side], a = c.x > 0 ? -1 : 1, b = sim.map === 'eagles' ? a : c.z > 0 ? -1 : 1, to = (x: number, z: number) => ({ x: c.x + x * a, z: c.z + z * b });
  for (const [kind, x, z] of [['barn', 16, -4], ['depot', 4, -16]] as const) sim.erect(side, snap(kind, to(x, z)));
  for (const p of buildingPlan(side, lord, sim.sides.length).slice(0, steps)) {
    if (p.kind === 'wall') for (const t of course(to(...p.a), to(...p.b), true)) sim.erect(side, t, stone ? 1 : 0);
    // Quarries and mines are left to him, for they stand far from the keep.
    else if (p.kind !== 'stone' && p.kind !== 'rock' && p.kind !== 'ore') sim.erect(side, snap(p.kind, to(p.x, p.z), sim.works(side).map((u) => ({ x: u.x, z: u.z, kind: u.role as 'wall', rot: u.rot }))), stone && (p.kind === 'tower' || p.kind === 'gate') ? 1 : 0);
  }
}
