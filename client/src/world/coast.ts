import { H, W } from '../../../shared/map.ts';

const hash = (i: number, j: number) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
export function noise2(x: number, z: number) { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; }
/** Metres from the sea: positive on land, negative on the water. Everything where people can walk lies well inland. */
export function shore(x: number, z: number): number {
  const R = 30, a = Math.abs(x) - W / 2 + R, b = Math.abs(z) - H / 2 + R, out = Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - R;
  return out < -14 ? 14 - out : 17 + noise2(x * 0.014 + 5, z * 0.014 + 2) * 32 + noise2(x * 0.045 + 9, z * 0.045 + 4) * 9 + noise2(x * 0.17, z * 0.17 + 7) * 3 - out;
}
/** Some stretches of the coast are cliffs, the rest are beaches; from 0 to 1. */
export const steepness = (x: number, z: number) => { const n = noise2(x * 0.013 + 31, z * 0.013 + 17); return Math.max(0, Math.min(1, (n - 0.5) * 9)); };
/** Colour of the beach in each kind of land. */
export const SAND = { meadow: '#dcc893', autumn: '#d8bd84', blossom: '#e4cfa4', snow: '#e3e6ea', desert: '#e8cd92', swamp: '#b5a67c', heath: '#d2bf98', ash: '#4d474e' } as const;
