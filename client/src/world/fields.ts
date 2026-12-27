import { CFG } from '../../../shared/config.ts';
import { SIZE, localOffset, quarter } from '../../../shared/siege.ts';
import type { GardenCrop, P, Side } from '../../../shared/types.ts';
import { Geo, C } from './geo.ts';

// The original bed models live in farmGeo. Apple trees use the taller civic garden.
export const bedModel: Record<GardenCrop, number> = { apples: 0, vegetables: 1, pears: 2, pumpkins: 3 };
export const joinedWidth = 1.07;
export type FieldKind = 'farm' | 'orchard' | 'hopyard';
export const isField = (kind: string): kind is FieldKind => kind === 'farm' || kind === 'orchard' || kind === 'hopyard';
export type FieldStyle = 'single' | 'yard' | 'rows';
export interface Plot extends P {
  side: Side;
  kind: FieldKind;
  crop?: GardenCrop;
  rot?: number;
}
export interface Layout {
  style: FieldStyle;
  fence: number;
}
export const single: Layout = { style: 'single', fence: 0 };

const cell = CFG.siege.cell,
  radius = SIZE.farm[0] / 2;
// A bit per four-metre section. Only matching edge centres count, even for staggered plots.
export const sections: { x: number; z: number; turn: number }[] = [];
for (const end of [-radius, radius]) {
  for (let d = cell / 2 - radius; d < radius; d += cell) {
    sections.push({ x: d, z: end, turn: 0 }, { x: end, z: d, turn: Math.PI / 2 });
  }
}
const entrance = sections.findIndex((s) => s.z === radius && s.x === 0);

/** Keep the simulation's plots independent. Compute the perimeter of each visible group when membership changes. */
export function layouts<T extends Plot>(all: T[]): Map<T, Layout> {
  // Only fields that face the same way join. Each group is planned as if its front faced south.
  const facing: { from: T; plot: Plot }[][] = [[], [], [], []];
  for (const p of all) {
    const t = { x: p.x, z: p.z, kind: p.kind, rot: p.rot ?? 0 }, q = quarter(t);
    facing[q].push({ from: p, plot: q ? { ...p, ...localOffset(t, p.x, p.z) } : p });
  }
  const result = new Map<T, Layout>();
  for (const group of facing) {
    const plans = arrange(group.map((g) => g.plot));
    for (const { from, plot } of group) result.set(from, plans.get(plot)!);
  }
  return result;
}
function arrange<T extends Plot>(plots: T[]): Map<T, Layout> {
  const edges = new Map<string, { index: number; bit: number }>();
  const links = plots.map(() => new Set<number>());
  const masks = plots.map(() => (1 << sections.length) - 1);
  plots.forEach((p, index) => {
    sections.forEach(({ x, z }, i) => {
      const key = `${p.side}/${p.kind}/${p.crop ?? ''}/${p.x + x}/${p.z + z}`,
        bit = 1 << i;
      const other = edges.get(key);
      if (!other) {
        edges.set(key, { index, bit });
        return;
      }
      masks[index] &= ~bit;
      masks[other.index] &= ~other.bit;
      links[index].add(other.index);
      links[other.index].add(index);
    });
  });
  const result = new Map<T, Layout>();
  for (let i = 0; i < plots.length; i++) {
    if (result.has(plots[i])) continue;
    if (!links[i].size) {
      result.set(plots[i], single);
      continue;
    }
    const group = new Set([i]);
    let front = i,
      back = i;
    for (const k of group) {
      for (const neighbor of links[k]) group.add(neighbor);
      const p = plots[k],
        f = plots[front],
        b = plots[back];
      if (p.z > f.z || (p.z === f.z && p.x < f.x)) front = k;
      if (p.z < b.z || (p.z === b.z && p.x < b.x)) back = k;
    }
    // A barn sits behind the crop. Picking crates and the drying rack belong at the front gate.
    const p = plots[i];
    const yard = p.kind === 'farm' || (p.crop && p.crop !== 'apples') ? back : front;
    masks[front] &= ~(1 << entrance);
    for (const k of group) result.set(plots[k], { style: k === yard ? 'yard' : 'rows', fence: masks[k] });
  }
  return result;
}

/** One instanced rail for every exposed section instead of caching whole fields per outline. */
export function rail() {
  const g = new Geo(111);
  for (const x of [-cell / 2 + 0.12, cell / 2 - 0.12]) {
    g.box(0.17, 1.27, 0.17, C.timberDark, x, 0.53, 0);
    g.box(0.19, 0.08, 0.19, '#b78551', x, 1.18, 0);
  }
  for (const h of [0.46, 0.91]) g.box(cell - 0.12, 0.14, 0.12, C.timber, 0, h, 0);
  return g.ground();
}
