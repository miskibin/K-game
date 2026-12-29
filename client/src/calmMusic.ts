import type { Weather } from '../../shared/types.ts';

/** Calm cues are finite pieces, not loops. Mist is never part of regular rotation. */
const ORIGINAL = ['bed', 'council', 'hymn'] as const;
export type CalmId = typeof ORIGINAL[number] | 'autumn' | 'mist' | 'river';
export const CALM: readonly CalmId[] = [...ORIGINAL, 'autumn', 'mist', 'river'];

/** The weather is sampled from the player's snapshots, not the renderer or hidden state. */
export class CalmRotation {
  private pool: CalmId[] = [...ORIGINAL];
  private index = 0;
  private weather: Weather | null = null;
  private siege = false;
  private since = 0;
  private hasPlayed = false;

  reset(siege: boolean, autumn: boolean, now: number, random = Math.random) {
    this.siege = siege;
    this.pool = [...ORIGINAL];
    if (siege) {
      this.pool.push('river');
      if (autumn) this.pool.push('autumn');
    }
    this.index = Math.floor(random() * this.pool.length);
    this.weather = null; this.since = now; this.hasPlayed = false;
    return this.pool[this.index];
  }

  rest(now: number) { this.since = now; this.hasPlayed = true; }

  next(): CalmId {
    this.index = (this.index + 1) % this.pool.length;
    return this.pool[this.index];
  }

  /** Roll once per fog onset, only in a substantial already-silent interval.
   * Never interrupt a piece, the greeting, a battle, or the end of a match. */
  fog(weather: Weather, now: number, available: boolean, random = Math.random): boolean {
    const onset = this.weather !== null && this.weather !== 'fog' && weather === 'fog';
    this.weather = weather;
    return this.siege && onset && available && this.hasPlayed && now - this.since >= 60 && random() < 0.5;
  }
}
