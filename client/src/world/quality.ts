import type { Tier } from './post.ts';

export type Quality = 'low' | 'medium' | 'high' | 'ultra';

/** Prefer dropping expensive extras to losing resolution and legibility. */
export function qualityAt(quality: Quality, step: number): { ratio: number; tier: Tier; lush: boolean } {
  if (quality === 'ultra') {
    const tiers: Tier[] = ['ultra', 'fine', 'fine', 'basic', 'plain'];
    return { ratio: [1, 1, 0.85, 0.72, 0.55][step], tier: tiers[step], lush: step === 0 };
  }
  return {
    ratio: [1, 0.85, 0.72, 0.62, 0.55][step],
    tier: step > 2 ? 'plain' : quality === 'high' && step < 2 ? 'fine' : 'basic',
    lush: false,
  };
}
