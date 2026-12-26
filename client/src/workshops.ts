import type { TowerView, P, Side } from '../../shared/types.ts';
import { isShop } from '../../shared/siege.ts';
import { level } from './levels.ts';

type Shop = keyof typeof import('../../shared/config.ts').CFG.siege.jobs;
type Mix = { gain: number; pan: number };

/** What is on the screen is heard: from higher up a listener catches places farther from the middle, by so many metres. */
export const earshot = (zoom: number) => Math.max(0, zoom - 45) * 0.35;
/** Use only the current snapshot, never remembered buildings under fog. */
export function workshopMix(towers: readonly TowerView[], cam: P & { d: number; yaw?: number }, friendly: (side: Side) => boolean = () => true) {
  const mix = new Map<Shop, Mix & { weight: number }>();
  const zoom = Math.max(0.5, Math.min(1, 1 - (cam.d - 24) / 330)), reach = 22 + earshot(cam.d), turn = cam.yaw ?? 0;
  for (const t of towers) {
    if (!isShop(t.kind) || !friendly(t.side) || t.built < 1 || t.hp <= 0 || t.lack || t.full || t.crew?.[0] === 0) continue;
    const x = t.x - cam.x, z = t.z - cam.z, dx = x * Math.cos(turn) - z * Math.sin(turn), distance = Math.hypot(x, z);
    if (distance >= reach) continue;
    const gain = zoom * Math.min(1, (reach - distance) / (reach - 4)) ** 2;
    if (gain < 0.02) continue;
    // One loop per trade. Blend directions and keep the loudest copy.
    const pan = Math.max(-0.8, Math.min(0.8, dx / (reach - 8)));
    const old = mix.get(t.kind);
    if (!old) mix.set(t.kind, { gain, pan: pan * gain, weight: gain });
    else {
      old.gain = Math.max(old.gain, gain);
      old.pan += pan * gain;
      old.weight += gain;
    }
  }
  let power = 0;
  for (const v of mix.values()) power += v.gain ** 2;
  // Keep the combined workshop bed about 7 dB below a full ambient layer.
  const scale = 0.43 / Math.sqrt(Math.max(1, power));
  for (const v of mix.values()) {
    v.gain *= scale;
    v.pan /= v.weight;
  }
  return mix;
}

export class Workshops {
  private buffers = new Map<Shop, AudioBuffer | null>();
  private playing = new Map<Shop, { source: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode }>();
  private ctx: AudioContext;
  private out: AudioNode;
  private base: string;

  constructor(ctx: AudioContext, out: AudioNode, base: string) {
    this.ctx = ctx; this.out = out; this.base = base;
  }

  private async load(kind: Shop) {
    this.buffers.set(kind, null);
    try {
      const r = await fetch(this.base + 'ambient/' + kind + '.ogg');
      if (r.ok) this.buffers.set(kind, await this.ctx.decodeAudioData(await r.arrayBuffer()));
    } catch { /* Missing ambience must not interrupt the game. */ }
  }

  sawPlaying() { return this.playing.has('hut'); }

  update(mix: Map<Shop, Mix>) {
    const ctx = this.ctx, now = ctx.currentTime;
    for (const [kind, track] of this.playing) if (!mix.has(kind)) {
      track.gain.gain.setTargetAtTime(0, now, 0.09);
      track.source.stop(now + 0.55);
      this.playing.delete(kind);
    }
    for (const [kind, target] of mix) {
      if (!this.buffers.has(kind)) void this.load(kind);
      const buffer = this.buffers.get(kind);
      if (!buffer) continue;
      let track = this.playing.get(kind);
      if (!track) {
        const source = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner();
        source.buffer = buffer; source.loop = true; gain.gain.value = 0;
        source.connect(pan).connect(gain).connect(this.out);
        source.start(now, now % buffer.duration);
        track = { source, gain, pan };
        this.playing.set(kind, track);
      }
      track.gain.gain.setTargetAtTime(target.gain * level('ambient/' + kind), now, 0.13);
      track.pan.pan.setTargetAtTime(target.pan, now, 0.09);
    }
  }
}
