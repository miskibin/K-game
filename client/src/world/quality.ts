import type { Tier } from './post.ts';

export type Quality = 'low' | 'medium' | 'high' | 'ultra';

/** Frame times never change the selected preset's resolution or effects. */
export function qualityAt(quality: Quality): { maxRatio: number; tier: Tier; lush: boolean } {
  return {
    maxRatio: { low: 0.8, medium: 1, high: 2, ultra: 2 }[quality],
    tier: quality === 'ultra' ? 'ultra' : quality === 'high' ? 'fine' : 'basic',
    lush: quality === 'ultra',
  };
}

const lower = { ultra: 'high', high: 'medium', medium: 'low', low: null } as const;

/** Offer one step after four consecutive slow 1.5 s windows, once per preset per session. */
export class QualityPace {
  private frames = 0;
  private spent = 0;
  private slow = 0;
  private offered = new Set<Quality>();

  reset() { this.frames = this.spent = this.slow = 0; }

  suggestion(quality: Quality) {
    return this.slow >= 4 && !this.offered.has(quality) ? lower[quality] : null;
  }

  markOffered(quality: Quality) {
    this.offered.add(quality);
    this.reset();
  }

  sample(dt: number, clock: number, playing: boolean) {
    if (!playing) return this.reset();
    if (dt > 0.09 && clock < 4) return;
    this.frames++;
    this.spent += dt;
    if (this.spent < 1.5) return;
    const ms = this.spent / this.frames * 1000;
    this.frames = this.spent = 0;
    this.slow = ms > 23 ? this.slow + 1 : 0;
  }
}
