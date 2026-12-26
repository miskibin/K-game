import { Workshops, workshopMix } from './workshops.ts';
import type { TowerView, P, Side } from '../../shared/types.ts';
import { level } from './levels.ts';
/** Music and ambience: long loops that fade in and out. Audio elements keep them compressed in memory. */
type Level = 0 | 1 | 2; // 0 calm, 1 someone is near, 2 fight
type Scene = 'menu' | 'match' | 'none';

/** Every file is levelled by `level`, so the mix below is all that decides what is louder. */
const TRACKS = {
  menu: 'music/menu-theme', bed: 'music/music-bed', hymn: 'music/day-hymn-2', council: 'music/quiet-council', drums: 'music/war-drums', combat: 'music/music-combat', dread: 'music/soot-banner-dread',
  forest: 'ambient/forest-ambient', water: 'ambient/water', castle: 'ambient/castle-ambient', wind: 'ambient/wind',
  rain: 'ambient/rain', desert: 'ambient/desert', meadow: 'ambient/meadow', night: 'ambient/night', dawn: 'ambient/dawn',
} as const;
type Id = keyof typeof TRACKS;
const CALM: Id[] = ['bed', 'council', 'hymn'];
const AMBIENT = ['forest', 'water', 'castle', 'wind', 'rain', 'desert', 'meadow', 'night', 'dawn'] as const;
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
  /** Preload without starting a muted audio element. */
  prepare() { if (!this.el && !this.busy) void this.start(); }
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
  private stronghold = false;
  private cueTimer?: ReturnType<typeof setTimeout>;
  private loops = {} as Record<Id, Loop>;
  private scene: Scene = 'none'; /** Music comes and goes: a piece, then a while of birds and wind only. */ private resting = false; private turn = 0; private level: Level = 0; private closing = false; private calm = 0;

  constructor(base = '/audio/') {
    this.shops = new Workshops(this.ctx, this.nature, base);
    this.master.connect(this.ctx.destination); this.nature.connect(this.ctx.destination);
    for (const id of Object.keys(TRACKS) as Id[]) this.loops[id] = new Loop(this.ctx, isAmbient(id) ? this.nature : this.master, `${base}${TRACKS[id]}.ogg`, level(TRACKS[id]), CALM.includes(id) ? () => this.nextCalm(id) : null);
  }
  async unlock() { if (this.ctx.state !== 'running') { await this.ctx.resume(); for (const l of Object.values(this.loops)) l.play(); } }
  setVolume(music: number, effects: number) { this.master.gain.setTargetAtTime(music * 0.7, this.ctx.currentTime, 0.1); this.nature.gain.setTargetAtTime(effects * 0.8, this.ctx.currentTime, 0.1); }

  menu() { this.scene = 'menu'; this.mix(2.5); }
  match(stronghold: boolean) {
    this.stronghold = stronghold;
    clearTimeout(this.cueTimer);
    this.scene = 'match'; this.level = 0; this.closing = false;
    // Prepare the combat track before the first volley. The first notes can play on approach.
    this.loops.combat.prepare();
    // Leave the opening to the town and the lord's greeting.
    this.resting = true; this.turn = this.ctx.currentTime + 12 + Math.random() * 10;
    this.calm = Math.floor(Math.random() * CALM.length); this.mix(3);
  }
  /** Silence under the final moment. */
  hush() { this.scene = 'none'; this.mix(1.2); }
  /** Call only with what this player can perceive: music must never betray a hidden rival. */
  setTension(level: Level, closing: boolean) {
    if (this.scene !== 'match') return;
    if (level === this.level && closing === this.closing) { this.breathe(); return; }
    this.level = level; this.closing = closing;
    if (this.stronghold) {
      clearTimeout(this.cueTimer);
      if (level === 1) {
        this.loops.combat.rewind();
        // Also bound the cue in real time if snapshots stop during a pause.
        this.cueTimer = setTimeout(() => this.loops.combat.set(0, 0.6), 4400);
      }
      if (level !== 0) {
        this.resting = true;
        this.turn = Math.max(this.turn, this.ctx.currentTime + 18);
      }
      this.mix(level === 2 ? 0.4 : 1.2);
    } else this.mix(level === 2 ? 0.9 : 3.5);
  }
  private nextCalm(id: Id) {
    // An old track can end while fading out or after leaving the match.
    if (this.scene !== 'match' || this.resting || id !== CALM[this.calm]) return;
    this.resting = true;
    this.turn = this.ctx.currentTime + 95 + Math.random() * 55;
    this.mix(9);
  }
  private breathe() {
    const t = this.ctx.currentTime;
    if (this.scene !== 'match' || this.closing || (this.stronghold ? this.level !== 0 : this.level === 2) || t < this.turn) return;
    if (!this.resting) return this.nextCalm(CALM[this.calm]);
    this.resting = false;
    this.calm = (this.calm + 1) % CALM.length;
    this.loops[CALM[this.calm]].rewind();
    this.turn = t + 65 + Math.random() * 35;
    this.mix(8);
  }
  sawPlaying() { return this.shops.sawPlaying(); }
  workplaces(towers: readonly TowerView[], cam: P & { d: number }, friendly: (side: Side) => boolean = () => true) {
    if (this.scene === 'match') this.shops.update(workshopMix(towers, cam, friendly));
  }
  private mix(sec: number) {
    if (this.scene !== 'match') this.shops.update(new Map());
    const on: Partial<Record<Id, number>> = {};
    if (this.scene === 'menu') on.menu = 1;
    if (this.scene === 'match') {
      const base: Id = this.closing ? 'dread' : CALM[this.calm];
      if (this.stronghold && this.level !== 0) {
        if (this.level === 1) on.combat = 0.48;
      } else if (this.level === 2) on.combat = 1;
      else if (!this.resting || this.closing) {
        on[base] = this.level === 1 ? 0.7 : 0.85;
        if (this.level === 1) on.drums = 0.4;
      }
    }
    for (const id of Object.keys(TRACKS) as Id[]) if (!isAmbient(id)) this.loops[id].set(on[id] ?? 0, sec);
  }
  /** Sounds of the place the camera looks at, each from 0 to 1. */
  ambience(a: Record<typeof AMBIENT[number], number>) {
    for (const id of AMBIENT) this.loops[id].set(Math.round(a[id] * 100) / 100, 1.8);
  }
}
