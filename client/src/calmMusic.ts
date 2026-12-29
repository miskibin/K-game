import type { Weather } from '../../shared/types.ts';

/** Calm cues are finite pieces, not loops. Mist is never part of regular rotation, but it also suits the night. */
const ORIGINAL = ['bed', 'council', 'hymn'] as const;
/** The night track of Warbell and the lanterns. The first also accompanies the end of a match, where it has to loop, so it is not in `CALM`. */
const NIGHT = ['dread', 'mist'] as const;
export type CalmId = typeof ORIGINAL[number] | typeof NIGHT[number] | 'autumn' | 'river';
export const CALM: readonly CalmId[] = [...ORIGINAL, 'autumn', 'mist', 'river'];
/** From this much dusk on it is night for the music. A night cue that could not start within so many seconds is dropped. */
const DARK = 0.3, LATE = 25;
/** Not every night has music: it is likelier after a silent night than after one with music. */
const AFTER_SILENCE = 0.8, AFTER_MUSIC = 0.4;

/** The weather is sampled from the player's snapshots, not the renderer or hidden state. */
export class CalmRotation {
  private pool: CalmId[] = [...ORIGINAL];
  private index = 0;
  private weather: Weather | null = null;
  private siege = false;
  private since = 0;
  private hasPlayed = false;
  private dark: boolean | null = null;
  private wanted = -1;
  private played = false;
  private turn = 0;
  private nocturne = false;

  reset(siege: boolean, autumn: boolean, now: number, random = Math.random) {
    this.siege = siege;
    this.pool = [...ORIGINAL];
    if (siege) {
      this.pool.push('river');
      if (autumn) this.pool.push('autumn');
    }
    this.index = Math.floor(random() * this.pool.length);
    this.weather = null; this.since = now; this.hasPlayed = false;
    this.dark = null; this.wanted = -1; this.played = false; this.nocturne = false; this.turn = Math.floor(random() * NIGHT.length);
    return this.pool[this.index];
  }

  rest(now: number) { this.since = now; this.hasPlayed = true; }

  next(): CalmId {
    this.index = (this.index + 1) % this.pool.length;
    return this.pool[this.index];
  }

  /** Rolls once at nightfall and returns the piece as soon as it may start, or null. It may take over from a day piece. */
  night(dusk: number, now: number, available: boolean, random = Math.random): CalmId | null {
    const dark = dusk >= DARK, onset = this.dark === false && dark;
    this.dark = dark;
    if (!this.siege) return null;
    if (onset) { this.played = random() < (this.played ? AFTER_MUSIC : AFTER_SILENCE); this.wanted = this.played ? now + LATE : -1; }
    if (!dark || now > this.wanted || !available) return null;
    this.wanted = -1; this.nocturne = true; this.turn = (this.turn + 1) % NIGHT.length;
    return NIGHT[this.turn];
  }
  /** True once at daybreak after a night with music: its piece should fade. */
  daybreak() { if (!this.nocturne || this.dark) return false; this.nocturne = false; return true; }
  /** Day pieces do not start in the dark. */
  get asleep() { return this.siege && this.dark === true; }

  /** Roll once per fog onset, only in a substantial already-silent interval.
   * Never interrupt a piece, the greeting, a battle, or the end of a match. */
  fog(weather: Weather, now: number, available: boolean, random = Math.random): boolean {
    const onset = this.weather !== null && this.weather !== 'fog' && weather === 'fog';
    this.weather = weather;
    return this.siege && onset && available && this.hasPlayed && now - this.since >= 60 && random() < 0.5;
  }
}
