import { CFG } from '../../shared/config.ts';
import type { Biome } from '../../shared/map.ts';
import type { Weather } from '../../shared/types.ts';

const smooth = (t: number) => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};

// Match time keeps all clients in phase, including spectators joining mid-match.
export function daylight(seconds: number) {
  const { cycle, transition, night } = CFG.siege.daylight;
  const t = seconds % cycle, sunrise = cycle - transition, sunset = sunrise - night - transition;
  return {
    dusk: smooth((t - sunset) / transition) * smooth((cycle - t) / transition),
    dawn: smooth(2 * (t - sunrise) / transition) * smooth(2 * (cycle - t) / transition),
  };
}

export function natureMix(biome: Biome, near: number, woods: number, weather: Weather, dusk: number, dawn: number) {
  const wet = weather === 'rain' || weather === 'storm';
  const desert = biome === 'desert', green = biome === 'meadow' || biome === 'blossom' || biome === 'heath';
  const wildlife = near * (wet ? 0.18 : 1) * (desert || biome === 'snow' ? 0 : 1);
  const day = wildlife * (1 - dusk) * (1 - dawn);
  return {
    wind: (0.13 - 0.08 * near) * (desert || wet ? 0.4 : 1),
    forest: day * woods * 0.19,
    meadow: green ? day * (1 - woods) * 0.12 : 0,
    desert: desert ? near * (wet ? 0.05 : 0.15) : 0,
    swamp: biome === 'swamp' ? near * (wet ? 0.05 : 0.15) * (1 - dusk * 0.4) : 0,
    snow: biome === 'snow' ? near * (wet ? 0.06 : 0.13) : 0,
    rain: wet ? (weather === 'storm' ? 0.21 : 0.16) * (0.65 + near * 0.35) : 0,
    night: wildlife * dusk * 0.14,
    dawn: wildlife * dawn * 0.16,
  };
}
