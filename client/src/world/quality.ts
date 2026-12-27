import type { Tier } from './post.ts';

export type Quality = 'low' | 'medium' | 'high' | 'ultra';

/** Ultra stays at full resolution with all effects until the player changes the preset. */
export function qualityAt(quality: Quality, step: number): { ratio: number; tier: Tier; lush: boolean } {
  if (quality === 'ultra') return { ratio: 1, tier: 'ultra', lush: true };
  return {
    ratio: [1, 0.85, 0.72, 0.62, 0.55][step],
    tier: step > 2 ? 'plain' : quality === 'high' && step < 2 ? 'fine' : 'basic',
    lush: false,
  };
}

/** Measure consecutive 1.5 s windows. Only the lower presets adapt automatically. */
export class QualityPace {
  private frames = 0;
  private spent = 0;
  private slow = 0;
  private calmFor = 0;
  private floor = 0;
  step = 0;

  get suggestHigh() { return this.slow >= 4; }

  sample(dt: number, quality: Quality, clock: number, playing: boolean) {
    if (quality === 'ultra' && !playing) {
      this.frames = this.spent = this.slow = 0;
      return;
    }
    if (dt > 0.09 && clock < 4) return;
    this.frames++;
    this.spent += dt;
    if (this.spent < 1.5) return;
    const ms = this.spent / this.frames * 1000;
    this.frames = this.spent = 0;
    this.slow = ms > 23 ? this.slow + 1 : 0;
    if (quality === 'ultra') return;
    this.calmFor = ms < 17.6 ? this.calmFor + 1 : 0;
    if (this.slow >= 2 && this.step < 4 && clock > 5) {
      this.step++;
      this.slow = this.calmFor = 0;
    } else if (this.calmFor >= 10 && this.step > this.floor) {
      this.step--;
      this.floor = this.step + 1;
      this.calmFor = 0;
    }
  }
}
