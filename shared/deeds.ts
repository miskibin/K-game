import { CFG } from './config.ts';
import { CASTLES, HAMLETS, HOMES, bank, dist } from './map.ts';
import { nearestFree } from './path.ts';
import type { Commodity, P, Role } from './types.ts';

/*
 * What decides a skirmish of the trail when it is not the fall of a king alone. A king can still fall in every one of them.
 * The numbers of each skirmish are in `trail.ts`, and the rules themselves in `siege.ts`.
 */
/** One wave of the night: when its howl is heard, how many wolves and how many trolls come. */
export type Wave = readonly [at: number, wolves: number, trolls: number];
export type Deed =
  /** Beasts come at the first castle until dawn. Whoever sees the sun has won. */
  | { t: 'night'; until: number; waves: readonly Wave[] }
  /** The first kingdom has an army and nothing else: it builds nothing, and every village it frees for the first time gives a band. At dusk it is too late. */
  | { t: 'march'; until: number; bands: readonly (readonly Role[])[] }
  /** Peace for good. The team whose treasuries hold `purse` gold wins, and the fair pays `times` the price for the good it is after. */
  | { t: 'fair'; purse: number; every: number; times: number }
  /** A bell tolls every so many seconds and counts a point for each village a team holds. The first team with `song` of them wins. */
  | { t: 'bells'; song: number; every: number };
export type DeedKind = Deed['t'];

/** What everybody in the match may know about it. */
export type DeedView =
  | { t: 'night'; left: number; of: number; wave: number; waves: number; /** Seconds to the next howl, if there is one. */ next: number | null; /** Beasts of the waves still about. */ beasts: number }
  | { t: 'march'; left: number; of: number; /** By village: does a band still wait there? */ bands: boolean[] }
  | { t: 'fair'; goal: number; /** By team of the table: gold in all its treasuries. */ gold: number[]; craze: Commodity; times: number; left: number }
  | { t: 'bells'; goal: number; song: number[]; /** By team: villages held right now. */ held: number[]; left: number };

/** What the fair may be after. Each of them can be made or dug on the land of the market. */
export const CRAZES: readonly Commodity[] = ['bread', 'wood', 'flour', 'stone', 'food', 'arms', 'iron', 'apples'];

export type Way = 'east' | 'north' | 'south';
/** The three ways up to the first castle: the straight one towards the rival, and one along each flank. */
export function trailhead(road: Way): P {
  const c = CASTLES[0], to = Math.sign(CASTLES[1].x - c.x) || 1, a = road === 'east' ? 0 : road === 'north' ? -1 : 1, far = CFG.siege.horde.far;
  return nearestFree(a ? { x: c.x, z: c.z + a * far } : { x: c.x + to * far * 0.9, z: c.z });
}
/** Where a band waits: on the side of its village that looks at the castle of whoever frees it. */
export function mustering(hamlet: number, i: number): P {
  const h = HAMLETS[hamlet], home = HOMES[0], d = dist(h, home) || 1, x = (home.x - h.x) / d, z = (home.z - h.z) / d, off = (i % 4 - 1.5) * 2, back = 4 + Math.floor(i / 4) * 2.4;
  const p = { x: h.x + x * back - z * off, z: h.z + z * back + x * off }; return nearestFree(bank(p) < 1 ? h : p);
}
