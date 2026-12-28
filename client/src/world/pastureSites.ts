import { MAP, twins } from '../../../shared/map.ts';
import type { P } from '../../../shared/types.ts';

/** Level grass between each keep and the two roads leading to the villages. */
export function pastureSites(): P[] {
  return MAP === 'bells' ? twins({ x: -85, z: -117 }) : [];
}

/** Non-harvestable gardens. Keep the two outer pairs on the broad sides of the inlets. */
export function gardens() {
  if (MAP !== 'bells') return [];
  const plots = (kind: 'orchard' | 'vineyard', x: number, z: number, angle: number, pair = false) =>
    twins({x,z}).flatMap((p,i) => pair && i%2 ? [] : [{ ...p, kind, hillside: pair, r: kind === 'orchard' ? 9 : 16, angle: i%2 ? -angle : angle }]);
  return [
    ...plots('orchard',-154,-111,.29),
    ...plots('vineyard',-117,-74,.48),
    ...plots('orchard',-28,-152,-.38,true),
    ...plots('vineyard',-136,-44,-.37,true),
  ];
}
