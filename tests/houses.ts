import { GRANARIES } from '../shared/map.ts';
import type { Siege } from '../shared/siege.ts';
import { maxHp } from '../shared/sim.ts';
import type { Order, P, Side, Storehouse } from '../shared/types.ts';

/** A finished house for goods, free of charge. */
export function house(s: Siege, side: Side, kind: Storehouse, at: P) { const u = s.add(side, kind, { x: at.x, z: at.z }); u.built = 1; u.hp = maxHp(u); return u; }
/** The granary on the level ground by the keep and the storehouse east of it. */
export function stores(s: Siege, side: Side = 0) { const g = GRANARIES[side]; return { barn: house(s, side, 'barn', g), depot: house(s, side, 'depot', { x: g.x + 14, z: g.z }) }; }
/** An order to build anything but the two houses for goods, which every bot asks for first of all. */
export const works = (o: Order): o is Extract<Order, { t: 'build' }> => o.t === 'build' && o.what !== 'barn' && o.what !== 'depot';
