import { recorded } from '../levels.ts';

/**
 * Places for sounds. A file `client/public/audio/sfx/animal-<name>-<1, 2, 3…>.ogg` is played as soon as it is there and
 * `scripts/levels.py` has run; nothing has to be changed in the code. Until then the place is silent or borrows another sound.
 * What each should sound like is in reference/dubbing.md. `gap` is the least time between two of them, in seconds, `vol` their loudness.
 */
export const SLOTS = {
  graze: { gap: 0.45, vol: 0.05 }, chew: { gap: 0.8, vol: 0.05 }, lick: { gap: 0.6, vol: 0.045 }, shake: { gap: 0.7, vol: 0.07 }, snort: { gap: 0.8, vol: 0.09 }, stamp: { gap: 0.3, vol: 0.09 }, root: { gap: 0.8, vol: 0.07 }, scratch: { gap: 0.8, vol: 0.05 }, dig: { gap: 0.6, vol: 0.06 }, thump: { gap: 0.4, vol: 0.07 }, sniff: { gap: 0.7, vol: 0.05 },
  flap: { gap: 0.4, vol: 0.08 }, preen: { gap: 0.7, vol: 0.04 }, peck: { gap: 0.16, vol: 0.05 }, dabble: { gap: 0.6, vol: 0.07 }, takeoff: { gap: 0.8, vol: 0.09 }, bell: { gap: 1.2, vol: 0.035 },
  'hoof-soft': { gap: 0, vol: 0.052 }, 'hoof-hard': { gap: 0, vol: 0.045 }, paw: { gap: 0, vol: 0.05 }, pad: { gap: 0, vol: 0.055 }, web: { gap: 0, vol: 0.05 }, hop: { gap: 0, vol: 0.05 },
} as const;
export type Slot = keyof typeof SLOTS;
/** Files recorded for a place. */
export const takesOf = (s: Slot) => { const all: string[] = []; while (recorded(`sfx/animal-${s}-${all.length + 1}`)) all.push(`animal-${s}-${all.length + 1}`); return all; };

/** What an animal sounds like: how heavily it treads, whether it has hooves, and whose recording is its voice. */
interface Feet { weight: number; hoofed?: true }
export const FEET: Record<string, Feet> = {
  camel: { weight: 1 }, packcamel: { weight: 1 }, cow: { weight: 0.95, hoofed: true }, cowred: { weight: 0.95, hoofed: true }, donkey: { weight: 0.8, hoofed: true },
  deer: { weight: 0.62, hoofed: true }, ibex: { weight: 0.62, hoofed: true }, boar: { weight: 0.6, hoofed: true }, sheep: { weight: 0.5, hoofed: true },
  penguin: { weight: 0.36 }, fox: { weight: 0.3 }, goose: { weight: 0.26 }, stork: { weight: 0.2 }, heron: { weight: 0.2 }, hare: { weight: 0.24 }, rabbit: { weight: 0.22 }, turtle: { weight: 0.22 },
  duck: { weight: 0.14 }, frog: { weight: 0.14 }, meerkat: { weight: 0.13 }, hedgehog: { weight: 0.13 }, crow: { weight: 0.1 }, hen: { weight: 0.12 },
};
/** Those without a recording keep still. Cows have a bell as well. */
export const mute = (kind: string) => !recorded(`voice/${voiceOf(kind)}-1`);
export const belled = (kind: string) => kind === 'cow' || kind === 'cowred';
/** The young have a voice of their own once somebody records it. */
export const voiceOf = (kind: string, young = false) => {
  const own = kind === 'hare' ? 'rabbit' : kind === 'packcamel' ? 'camel' : kind === 'cowred' ? 'cow' : kind, small = young ? `beast-${own === 'cow' ? 'calf' : own === 'sheep' ? 'lamb' : `young-${own}`}` : ''; return small && recorded(`voice/${small}-1`) ? small : `beast-${own}`;
};
const WEBBED = new Set(['goose', 'duck', 'penguin']), HOPS = new Set(['rabbit', 'hare', 'frog', 'crow']);
export const treadOf = (kind: string, hard: boolean): Slot => (FEET[kind].hoofed ? (hard ? 'hoof-hard' : 'hoof-soft') : WEBBED.has(kind) ? 'web' : HOPS.has(kind) ? 'hop' : FEET[kind].weight >= 0.9 ? 'pad' : 'paw');
/** How many feet came down while a gait went from one phase to another. `feet` is how many are heard in one stride. */
export const footfalls = (from: number, to: number, feet: number) => Math.max(0, Math.floor((to / (Math.PI * 2)) * feet + 1e-9) - Math.floor((from / (Math.PI * 2)) * feet + 1e-9));
/** One of those in earshot, sooner a close one than a distant one, and seldom the same kind twice in a row. */
export function singer<T extends { kind: string }>(all: readonly { who: T; d: number }[], last: string, roll = Math.random()): T | null {
  const w = all.map((q) => (q.who.kind === last ? 0.25 : 1) / (6 + q.d)); let left = roll * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < all.length; i++) if ((left -= w[i]) <= 0) return all[i].who; return all.length ? all[all.length - 1].who : null;
}
/** Seconds until the next call. From high above the land is quieter. */
export const pause = (zoom: number, roll = Math.random()) => (3.5 + roll * 6) * (1 + zoom / 110);
/** Heights of the camera above which neither calls nor feet of animals are heard. */
export const CALLS = 140, STEPS = 95;
