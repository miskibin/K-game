import { Workshops, TownMix } from './workshops.ts';
import type { Snapshot, P, Side, Weather } from '../../shared/types.ts';
import { level } from './levels.ts';
import { CALM, CalmRotation, type CalmId } from './calmMusic.ts';
/** Music and ambience: long loops that fade in and out. Audio elements keep them compressed in memory. */
type Level = 0 | 1 | 2; // 0 calm, 1 someone is near, 2 fight
type Scene = 'menu' | 'match' | 'none';

/** Every file is levelled by `level`, so the mix below is all that decides what is louder. */
const TRACKS = {
  menu: 'music/menu-theme', bed: 'music/music-bed', hymn: 'music/day-hymn-2', council: 'music/quiet-council', autumn: 'music/autumn-road', mist: 'music/lanterns-in-the-mist', river: 'music/the-river-keeper', drums: 'music/war-drums', combat: 'music/music-combat', dread: 'music/soot-banner-dread',
  forest: 'ambient/forest-ambient', water: 'ambient/water', castle: 'ambient/castle-ambient', wind: 'ambient/wind',
  rain: 'ambient/rain', desert: 'ambient/desert', meadow: 'ambient/meadow', night: 'ambient/night', dawn: 'ambient/dawn',
  swamp: 'ambient/swamp', market: 'ambient/market', snow: 'ambient/snow', windmill: 'ambient/windmill',
} as const;
type Id = keyof typeof TRACKS;
const AMBIENT = ['forest', 'water', 'castle', 'wind', 'rain', 'desert', 'meadow', 'night', 'dawn', 'swamp', 'market', 'snow', 'windmill'] as const;
const isAmbient = (id: Id) => (AMBIENT as readonly Id[]).includes(id);

class Loop {
  gain: GainNode; private el: HTMLAudioElement | null = null; private want = 0; private busy = false;
  private ctx: AudioContext; private url: string; private onEnd: (() => void) | null; private trim: number;
  constructor(ctx: AudioContext, out: AudioNode, url: string, trim: number, onEnd: (() => void) | null = null) { this.ctx = ctx; this.url = url; this.trim = trim; this.onEnd = onEnd; this.gain = ctx.createGain(); this.gain.gain.value = 0; this.gain.connect(out); }
  /** Moves towards a volume. The file loads the first time it is needed and rests when silent. */
  set(v: number, sec: number) {
    if (v === this.want && (v === 0 || this.el || this.busy)) return;
    this.want = v; this.gain.gain.setTargetAtTime(v * this.trim, this.ctx.currentTime, sec / 3);
    if (v > 0) void this.start(); else setTimeout(() => { if (this.want === 0) this.el?.pause(); }, sec * 1400);
  }
  rewind() { if (this.el) this.el.currentTime = 0; }
  private async start() {
    if (!this.el) {
      if (this.busy) return; this.busy = true;
      try {
        const r = await fetch(this.url); if (!r.ok) throw new Error(this.url);
        const el = new Audio(URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'audio/ogg' }))); el.loop = !this.onEnd; if (this.onEnd) el.onended = this.onEnd;
        this.ctx.createMediaElementSource(el).connect(this.gain); this.el = el;
      } catch { /* the game goes on without this track */ } finally { this.busy = false; }
    }
    this.play();
  }
  /** Browsers refuse to play before the first click, so this is tried again after it. */
  play() { if (this.want > 0) this.el?.play().catch(() => {}); }
}

export class Music {
  private ctx = new AudioContext(); private master = this.ctx.createGain(); private nature = this.ctx.createGain();
  private shops: Workshops;
  private settlement = new TownMix();
  private score = this.ctx.createGain();
  private speaking = false;
  private stronghold = false;
  private loops = {} as Record<Id, Loop>;
  private scene: Scene = 'none'; /** Music comes and goes: a piece, then a shorter while of birds and wind only. */ private resting = false; private turn = 0; private level: Level = 0; private closing = false; private calm: CalmId = 'bed'; private rotation = new CalmRotation();

  constructor(base = '/audio/') {
    this.shops = new Workshops(this.ctx, this.nature, base);
    this.score.connect(this.master); this.master.connect(this.ctx.destination); this.nature.connect(this.ctx.destination);
    for (const id of Object.keys(TRACKS) as Id[]) this.loops[id] = new Loop(this.ctx, isAmbient(id) ? this.nature : this.score, `${base}${TRACKS[id]}.ogg`, level(TRACKS[id]), (CALM as readonly Id[]).includes(id) ? () => this.nextCalm(id) : null);
  }
  async unlock() { if (this.ctx.state !== 'running') { await this.ctx.resume(); for (const l of Object.values(this.loops)) l.play(); } }
  setVolume(music: number, world: number) { this.master.gain.setTargetAtTime(music * 0.7, this.ctx.currentTime, 0.1); this.nature.gain.setTargetAtTime(world * 0.8, this.ctx.currentTime, 0.1); }

  /** Short dips for speech are independent of track fades and the music slider. */
  dialogue(on: boolean) {
    if (on === this.speaking) return;
    this.speaking = on;
    this.score.gain.setTargetAtTime(on ? 0.58 : 1, this.ctx.currentTime, on ? 0.06 : 0.42);
  }
  menu() { this.scene = 'menu'; this.mix(2.5); }
  match(stronghold: boolean, autumn: boolean) {
    this.dialogue(false);
    this.settlement = new TownMix();
    this.stronghold = stronghold;
    this.scene = 'match'; this.level = 0; this.closing = false;
    // Leave the opening to the town and the lord's greeting.
    this.resting = true; this.turn = this.ctx.currentTime + 12 + Math.random() * 10;
    this.calm = this.rotation.reset(stronghold, autumn, this.ctx.currentTime); this.mix(3);
  }
  /** Silence under the final moment. */
  hush() { this.scene = 'none'; this.mix(1.2); }
  /** Call only with what this player can perceive: music must never betray a hidden rival. */
  setTension(level: Level, closing: boolean, weather: Weather, dusk = 0) {
    if (this.scene !== 'match') return;
    const changed = level !== this.level || closing !== this.closing;
    this.level = level; this.closing = closing;
    const night = this.rotation.night(dusk, this.ctx.currentTime, level < 2 && !closing); if (night) { this.startCalm(night); return; }
    if (this.rotation.daybreak() && !this.resting) this.nextCalm(this.calm);
    if (this.rotation.fog(weather, this.ctx.currentTime, this.resting && level === 0 && !closing)) { this.startCalm('mist'); return; }
    if (changed) this.mix(this.stronghold ? (level === 2 ? 3 : 5) : (level === 2 ? 0.9 : 3.5));
    else this.breathe();
  }
  private nextCalm(id: Id) {
    // An old track can end while fading out or after leaving the match.
    if (this.scene !== 'match' || this.resting || id !== this.calm) return;
    this.resting = true;
    this.rotation.rest(this.ctx.currentTime);
    this.turn = this.ctx.currentTime + 40 + Math.random() * 30;
    this.mix(9);
  }
  private breathe() {
    const t = this.ctx.currentTime;
    if (this.scene !== 'match' || this.closing || (this.level === 2 && (!this.stronghold || this.resting)) || t < this.turn) return;
    if (!this.resting) return this.nextCalm(this.calm);
    if (!this.rotation.asleep) this.startCalm(this.rotation.next());
  }
  private startCalm(id: CalmId) {
    this.resting = false;
    this.calm = id;
    this.loops[id].rewind();
    this.turn = this.ctx.currentTime + 90 + Math.random() * 40;
    this.mix(8);
  }
  sawPlaying() { return this.shops.sawPlaying(); }
  town(s: Snapshot, cam: P & { d: number; yaw?: number }, friendly: (side: Side) => boolean, dusk: number) {
    if (this.scene === 'match' && this.stronghold) this.shops.update(this.settlement.read(s, cam, friendly, dusk, this.speaking));
  }
  quietTown() { this.shops.update(new Map()); }
  private mix(sec: number) {
    if (this.scene !== 'match') { this.dialogue(false); this.quietTown(); }
    const on: Partial<Record<Id, number>> = {};
    if (this.scene === 'menu') on.menu = 1;
    if (this.scene === 'match') {
      const base: Id = this.closing ? 'dread' : this.calm;
      if (this.stronghold) {
        // Duck the current piece by 8 dB without pausing or restarting it.
        if (!this.resting || this.closing) on[base] = 0.6 * (this.level === 2 ? 0.4 : 1);
      } else if (this.level === 2) {
        on.combat = 1;
      } else if (!this.resting || this.closing) {
        on[base] = this.level === 1 ? 0.7 : 0.85;
        if (this.level === 1) on.drums = 0.4;
      }
    }
    for (const id of Object.keys(TRACKS) as Id[]) if (!isAmbient(id)) this.loops[id].set(on[id] ?? 0, sec);
  }
  /** Sounds of the place the camera looks at, each from 0 to 1. */
  /** No land around the listener: the menu is only a picture. */
  indoors() { for (const id of AMBIENT) this.loops[id].set(0, 1.8); }
  ambience(a: Record<typeof AMBIENT[number], number>) {
    if (this.scene === 'match' && this.stronghold) {
      // The castle and river can both be directly under the camera.
      a = { ...a, castle: a.castle * 0.18, water: a.water * 0.42, meadow: a.meadow * 1.65 };
    }
    for (const id of AMBIENT) this.loops[id].set(Math.round(a[id] * 100) / 100, 1.8);
  }
}
