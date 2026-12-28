/** What an animal sounds like: how heavily it treads, whether it has hooves, and whose recording is its voice. */
interface Feet { weight: number; hoofed?: true }
export const FEET: Record<string, Feet> = {
  camel: { weight: 1 }, packcamel: { weight: 1 }, cow: { weight: 0.95, hoofed: true }, cowred: { weight: 0.95, hoofed: true }, donkey: { weight: 0.8, hoofed: true },
  deer: { weight: 0.62, hoofed: true }, ibex: { weight: 0.62, hoofed: true }, boar: { weight: 0.6, hoofed: true }, sheep: { weight: 0.5, hoofed: true },
  penguin: { weight: 0.36 }, fox: { weight: 0.3 }, goose: { weight: 0.26 }, stork: { weight: 0.2 }, heron: { weight: 0.2 }, hare: { weight: 0.24 }, rabbit: { weight: 0.22 }, turtle: { weight: 0.22 },
  duck: { weight: 0.14 }, frog: { weight: 0.14 }, meerkat: { weight: 0.13 }, hedgehog: { weight: 0.13 }, crow: { weight: 0.1 }, hen: { weight: 0.12 },
};
/** Nobody has recorded these. They keep still, and cows have a bell instead. */
export const MUTE = new Set(['cow', 'cowred', 'meerkat', 'eagle', 'fish']);
export const belled = (kind: string) => kind === 'cow' || kind === 'cowred';
export const voiceOf = (kind: string) => `beast-${kind === 'hare' ? 'rabbit' : kind === 'packcamel' ? 'camel' : kind}`;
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
