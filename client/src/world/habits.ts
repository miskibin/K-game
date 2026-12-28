import type { Object3D } from 'three';
import type { Slot } from './noises.ts';

/** What animals do while they stand about. Every habit is laid over the usual pose, eases in and out, and says when it is heard. */
export interface Limbs { hull: Object3D; body: Object3D; head: Object3D; legs: Object3D[]; shins: Object3D[]; ears: Object3D[]; wings: Object3D[]; tail: Object3D | null; seed: number; k: { neck: [number, number, number]; gait: string; graze: number } }
interface Habit { /** Seconds from start to end. */ long: number; /** Seconds after the start, and what is heard then. */ cues: readonly (readonly [number, Slot])[]; /** `k` goes from 0 to 1 and back, `t` counts seconds. */ pose: (a: Limbs, k: number, t: number) => void }
const mix = (from: number, k: number, to: number) => from + (to - from) * k, sideOf = (a: Limbs) => (Math.sin(a.seed * 7.7) > 0 ? 1 : -1);
/** Set while a habit ends. The usual pose turns the head bit by bit, so the way back has to be led here. */
let ending = false;
const nod = (a: Limbs, k: number, x: number, y = 0, z = 0) => { const r = a.head.rotation; r.x = mix(r.x, k, x); r.y = ending ? y * k : mix(r.y, k, y); r.z = mix(r.z, k, z); };
/** A bump between two moments. */
const beat = (t: number, from: number, to: number) => (t <= from || t >= to ? 0 : Math.sin(((t - from) / (to - from)) * Math.PI));
const spread = (a: Limbs, on: number, up: number) => a.wings.forEach((w, i) => { const e = i ? -1 : 1; w.rotation.set(0, e * on * -1.35, e * on * up); w.scale.set(1 + on * 0.4, 1, 1 + on * 0.7); });

export const HABITS = {
  /** Jaws go from side to side with the head held level. */
  chew: { long: 3.4, cues: [[0.4, 'chew'], [1.9, 'chew']], pose: (a, k, t) => nod(a, k, 0.02 + Math.sin(t * 4.5) * 0.03, sideOf(a) * 0.25, Math.sin(t * 9) * 0.07) },
  /** The head goes round to the flank and licks it. */
  lick: { long: 2.8, cues: [[0.65, 'lick'], [1.5, 'lick']], pose: (a, k, t) => { const s = sideOf(a); nod(a, k, 0.42 + Math.sin(t * 7.4) * 0.14, s * 1.45); a.hull.rotation.y = s * -0.06 * k; a.hull.rotation.z += s * 0.03 * k; } },
  /** From the nose to the tail everything flies. */
  shake: { long: 1.3, cues: [[0.12, 'shake']], pose: (a, k, t) => { const w = Math.sin(t * 34) * k; nod(a, k * 0.7, 0.25); a.head.rotation.z = w * 0.4; a.body.rotation.z = Math.sin(t * 34 - 0.9) * 0.085 * k; a.ears.forEach((e) => { e.rotation.z += w * 0.8; }); if (a.tail) a.tail.rotation.z += Math.sin(t * 34 - 2) * 0.5 * k; } },
  /** Stiff and tall, and a front hoof comes down twice: somebody is there. */
  stamp: { long: 2.4, cues: [[1.2, 'stamp'], [1.82, 'stamp']], pose: (a, k, t) => { nod(a, k, -0.22, Math.sin(Math.min(t, 1) * 3) * 0.4); a.ears.forEach((e) => { e.rotation.set(0, 0, 0); }); const l = beat(t, 0.75, 1.2) + beat(t, 1.4, 1.82), i = sideOf(a) > 0 ? 1 : 0; a.legs[i].rotation.x -= 0.62 * l; if (a.shins[i]) a.shins[i].rotation.x += 1.2 * l; } },
  /** The snout ploughs through the ground. */
  root: { long: 3.2, cues: [[0.35, 'root'], [1.7, 'root']], pose: (a, k, t) => { nod(a, k, a.k.graze * 1.25 - Math.max(0, Math.sin(t * 5.2)) * 0.28, Math.sin(t * 2.6) * 0.35); a.hull.rotation.x += 0.05 * k; a.hull.position.z = Math.sin(t * 5.2) * 0.03 * k; } },
  snort: { long: 1, cues: [[0.28, 'snort']], pose: (a, k, t) => { nod(a, k, -0.18 + beat(t, 0.25, 0.6) * 0.42, 0, Math.sin(t * 22) * 0.06); a.body.scale.x += beat(t, 0, 0.35) * 0.05; } },
  /** A hind foot goes for the ear. */
  scratch: { long: 1.9, cues: [[0.35, 'scratch']], pose: (a, k, t) => { const s = sideOf(a), l = a.legs[s > 0 ? 3 : 2]; nod(a, k, 0.35, s * 0.55, s * -0.5); a.body.rotation.z = s * 0.1 * k; if (l) { l.rotation.x = mix(l.rotation.x, k, -1.35 + Math.sin(t * 36) * 0.2); const n = a.shins[s > 0 ? 3 : 2]; if (n) n.rotation.x = mix(n.rotation.x, k, 0.5); } } },
  /** Front paws throw earth. */
  dig: { long: 2.2, cues: [[0.2, 'dig'], [1.15, 'dig']], pose: (a, k, t) => { nod(a, k, 0.55); a.hull.rotation.x += 0.13 * k; for (const i of [0, 1]) if (a.legs[i]) a.legs[i].rotation.x = mix(a.legs[i].rotation.x, k, -0.35 + Math.sin(t * 24 + i * Math.PI) * 0.65); } },
  /** Up on the haunches for a look around, and a thump before it comes down. */
  sentry: { long: 3.4, cues: [[2.7, 'thump']], pose: (a, k, t) => { a.hull.rotation.x = -0.6 * k; a.hull.position.y += 0.05 * k; nod(a, k, 0.45, Math.sin(t * 2.3) * 0.8); for (const l of a.legs) l.rotation.x = mix(l.rotation.x, k, 0.6); a.ears.forEach((e, i) => { e.rotation.y += Math.sin(t * 5 + i * 2) * 0.25 * k; }); } },
  /** Up tall, and the wings beat the dust out. */
  flap: { long: 1.7, cues: [[0.18, 'flap'], [0.95, 'flap']], pose: (a, k, t) => { a.hull.rotation.x = -0.32 * k; a.hull.position.y += (0.05 + Math.sin(t * 17) * 0.02) * k; nod(a, k, 0.12); spread(a, k, 0.25 + Math.sin(t * 17) * 0.75); } },
  /** The beak runs through the feathers of a half open wing. */
  preen: { long: 2.8, cues: [[0.55, 'preen'], [1.6, 'preen']], pose: (a, k, t) => { const s = sideOf(a); nod(a, k, Math.min(0.95, a.k.graze * 0.75 + 0.35) + Math.sin(t * 15) * 0.08, s * 2.35); const w = a.wings[s > 0 ? 0 : 1]; if (w) { w.rotation.y = -s * 0.35 * k; w.rotation.z = s * (0.18 + Math.sin(t * 15) * 0.04) * k; } } },
  peck: { long: 1.7, cues: [[0.4, 'peck'], [0.85, 'peck'], [1.3, 'peck']], pose: (a, k, t) => { const down = beat(t, 0.2, 0.6) + beat(t, 0.65, 1.05) + beat(t, 1.1, 1.5); nod(a, k, down * a.k.graze * 1.1); a.hull.rotation.x = down * 0.2 * k; } },
  /** Tail up, head under water. */
  dabble: { long: 3, cues: [[0.3, 'dabble'], [1.7, 'dabble']], pose: (a, k, t) => { a.hull.rotation.x = 1.3 * k; a.hull.position.y += 0.04 * k; a.hull.rotation.z = Math.sin(t * 11) * 0.13 * k; nod(a, k, 0.3); } },
  /** The neck comes out as far as it goes. */
  crane: { long: 3, cues: [], pose: (a, k, t) => { a.head.position.z = a.k.neck[2] + 0.1 * k; a.head.position.y = a.k.neck[1] + 0.05 * k; nod(a, k, -0.38, Math.sin(t * 1.9) * 0.5); } },
  sniff: { long: 2.2, cues: [[0.3, 'sniff'], [1.2, 'sniff']], pose: (a, k, t) => nod(a, k, a.k.graze * 0.5 - 0.1 + Math.sin(t * 19) * 0.05, Math.sin(t * 2.8) * 0.5) },
} satisfies Record<string, Habit>;
export type HabitName = keyof typeof HABITS;

/** Who does what. Names may repeat: those come more often. */
export const WAYS: Record<string, readonly HabitName[]> = {
  cow: ['chew', 'chew', 'lick', 'snort'], cowred: ['chew', 'chew', 'lick', 'snort'], sheep: ['shake', 'chew', 'stamp'], donkey: ['shake', 'stamp', 'snort'], deer: ['stamp', 'lick', 'shake'], ibex: ['stamp', 'shake', 'chew'],
  boar: ['root', 'root', 'snort', 'shake'], camel: ['chew', 'chew', 'snort'], packcamel: ['chew', 'snort'], fox: ['sniff', 'scratch', 'dig', 'shake'], rabbit: ['sentry', 'scratch', 'sniff'], hare: ['sentry', 'sentry', 'scratch'], meerkat: ['dig', 'sniff', 'scratch'], hedgehog: ['sniff', 'sniff', 'root'],
  goose: ['flap', 'preen', 'peck'], duck: ['dabble', 'dabble', 'flap', 'preen'], crow: ['peck', 'peck', 'preen', 'flap'], stork: ['preen', 'peck'], heron: ['preen'], penguin: ['preen', 'shake'], turtle: ['crane'],
};
/** Puts back what the usual pose does not touch by itself. */
export function settle(a: Limbs) {
  a.hull.rotation.y = 0; a.hull.position.z = 0; a.body.rotation.set(0, 0, 0); a.head.rotation.z = 0; a.head.position.set(...a.k.neck); if (a.k.gait === 'waddle') { a.hull.rotation.x = 0; for (const l of a.legs) l.rotation.x = 0; }
}
/** Lays a habit over the pose. False once it is over. */
export function habit(a: Limbs, name: HabitName, t: number): boolean {
  const h: Habit = HABITS[name]; if (t >= h.long) { settle(a); return false; } const q = Math.min(1, t / 0.35, (h.long - t) / 0.4), k = q * q * (3 - 2 * q); ending = h.long - t < 0.4; h.pose(a, k, t); return true;
}
/** Sounds that fall between two moments of a habit. */
export const cues = (name: HabitName, from: number, to: number): Slot[] => (HABITS[name] as Habit).cues.filter(([at]) => at > from && at <= to).map(([, s]) => s);

/** Those that tear at the grass, and the jerk of the head that goes with it. */
export const GRAZERS = new Set(['cow', 'cowred', 'sheep', 'donkey', 'deer', 'ibex', 'goose', 'rabbit', 'hare']);
const BITE = 3.7;
export const tug = (t: number) => Math.max(0, Math.sin(t * BITE)) ** 8;
export const bites = (from: number, to: number) => { const n = (t: number) => Math.floor((t * BITE - Math.PI / 2) / (Math.PI * 2)); return Math.max(0, n(to) - n(from)); };
