import type { TowerView, P, Side, Snapshot } from '../../shared/types.ts';
import { isShop } from '../../shared/siege.ts';
import { level } from './levels.ts';

type Shop = keyof typeof import('../../shared/config.ts').CFG.siege.jobs;
type Layer = Shop | 'town-square' | 'town-street' | 'town-build';
type Camera = P & { d: number; yaw?: number };
type Mix = { gain: number; pan: number };

/** What is on the screen is heard: from higher up a listener catches places farther from the middle, by so many metres. */
export const earshot = (zoom: number) => Math.max(0, zoom - 45) * 0.35;
/** Use only the current snapshot, never remembered buildings under fog. */
export function workshopMix(towers: readonly TowerView[], cam: Camera, friendly: (side: Side) => boolean = () => true) {
  const mix = new Map<Shop, Mix & { weight: number }>();
  const zoom = Math.min(1, Math.max(0.77, 1 - (cam.d - 24) / 760)), reach = 22 + earshot(cam.d), turn = cam.yaw ?? 0;
  for (const t of towers) {
    if (!isShop(t.kind) || !friendly(t.side) || t.built < 1 || t.hp <= 0 || t.lack || t.full || t.crew?.[0] === 0) continue;
    const x = t.x - cam.x, z = t.z - cam.z, dx = x * Math.cos(turn) - z * Math.sin(turn), distance = Math.hypot(x, z);
    if (distance >= reach) continue;
    // From above, keep the middle of the visible town in focus.
    const edge = Math.max(0, distance - 4) / (reach - 4);
    const gain = zoom * (1 - edge ** 2) ** 2;
    if (gain < 0.02) continue;
    // One loop per trade. Blend directions and keep the loudest copy.
    const pan = Math.max(-0.8, Math.min(0.8, dx / (reach - 8)));
    const layer = t.kind === 'armorer' ? 'smithy' :
      t.kind === 'engineer' || t.kind === 'bowyer' || t.kind === 'shieldmaker' ? 'hut' :
      t.kind === 'orchard' || t.kind === 'hopyard' ? 'farm' : t.kind === 'brewery' ? 'bakery' : t.kind;
    if (layer === 'inn') continue; // Covered by the town square loop.
    const old = mix.get(layer);
    if (!old) mix.set(layer, { gain, pan: pan * gain, weight: gain });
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

type Town = Pick<Snapshot, 'side' | 'time' | 'towers' | 'folk'>;

/** Follow real construction progress. A stake, abandoned scaffold or enemy site
 * cannot make a sound. Keep a short tail across rounded or repeated snapshots. */
export class TownMix {
  private sites = new Map<number, { built: number; until: number }>();

  read(s: Town, cam: Camera, friendly: (side: Side) => boolean, dusk: number, speaking: boolean) {
    const mix: Map<Layer, Mix> = workshopMix(s.towers, cam, friendly);
    const reach = 26 + earshot(cam.d) * 1.15;
    const cos = Math.cos(cam.yaw ?? 0), sin = Math.sin(cam.yaw ?? 0);
    const weight = (p: P) => Math.max(0, 1 - ((p.x - cam.x) ** 2 + (p.z - cam.z) ** 2) / reach ** 2) ** 2;
    const pan = (p: P) => Math.max(-0.75, Math.min(0.75, ((p.x - cam.x) * cos - (p.z - cam.z) * sin) / (reach * 0.75)));
    let people = 0, feet = 0, direction = 0, closest = 0;
    for (const person of s.folk) {
      const w = weight(person);
      if (!w) continue;
      people += w;
      feet += w * (person.mode === 'walk' ? 1 : 0.35);
      direction += w * pan(person);
      closest = Math.max(closest, w);
    }
    // Broad layers replace individual footsteps as the camera pulls back.
    const wide = Math.min(1, Math.max(0, (cam.d - 35) / 100));
    const presence = Math.sqrt(closest) * (0.66 + 0.34 * wide) * (1 - 0.53 * dusk);
    if (people > 0) {
      const at = direction / people;
      const street = presence * Math.min(0.55, 0.12 + feet * 0.13);
      const voices = presence * Math.min(0.78, Math.max(0, people - 1) * 0.19) * (speaking ? 0.48 : 1);
      if (street > 0.025) mix.set('town-street', { gain: street * 0.85, pan: at });
      if (voices > 0.025) mix.set('town-square', { gain: voices * 0.85, pan: at });
    }

    let work = 0, towards = 0, nearest = 0;
    const next = new Map<number, { built: number; until: number }>();
    for (const t of s.towers) {
      if (t.side !== s.side || t.id === null || t.built <= 0 || t.built >= 1 || t.hp <= 0) continue;
      const old = this.sites.get(t.id);
      const until = old && t.built > old.built ? s.time + 0.35 : (old?.until ?? 0);
      next.set(t.id, { built: t.built, until });
      if (s.time >= until) continue;
      const w = weight(t);
      work += w;
      towards += w * pan(t);
      nearest = Math.max(nearest, w);
    }
    this.sites = next;
    if (work > 0.025) mix.set('town-build', { gain: (0.24 + 0.27 * wide) * Math.sqrt(nearest), pan: towards / work });
    return mix;
  }
}

export class Workshops {
  private buffers = new Map<Layer, AudioBuffer | null>();
  private playing = new Map<Layer, { source: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode }>();
  private ctx: AudioContext;
  private out: AudioNode;
  private base: string;

  constructor(ctx: AudioContext, out: AudioNode, base: string) {
    this.ctx = ctx; this.out = out; this.base = base;
  }

  private async load(kind: Layer) {
    this.buffers.set(kind, null);
    try {
      const r = await fetch(this.base + 'ambient/' + kind + '.ogg');
      if (r.ok) this.buffers.set(kind, await this.ctx.decodeAudioData(await r.arrayBuffer()));
    } catch { /* Missing ambience must not interrupt the game. */ }
  }

  sawPlaying() { return this.playing.has('hut'); }

  update(mix: Map<Layer, Mix>) {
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
