import { ORES, ROCKS, ROCK_R, dist } from '../../shared/map.ts';
import type { P } from '../../shared/types.ts';

export interface Deposit { kind: 'quarry' | 'shaft'; at: P; rich: boolean }
/** The free deposit at this place, and what is built on it. One with a building on it is no longer for the taking. */
export function depositAt(p: P, works: readonly P[]): Deposit | null {
  for (const [kind, list] of [['quarry', ROCKS], ['shaft', ORES]] as const) {
    const at = (list as readonly (P & { rich?: boolean })[]).find((q) => dist(q, p) < ROCK_R);
    if (at && !works.some((t) => dist(t, at) < ROCK_R)) return { kind, at, rich: !!at.rich };
  }
  return null;
}
