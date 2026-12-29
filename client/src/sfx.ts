import type { Front } from './tension.ts';
import type { Lord, MyUnit } from '../../shared/types.ts';
import { level } from './levels.ts';
import { armyMix, type Listener } from './armyAudio.ts';
import { Voices } from './voices.ts';
import { SLOTS, takesOf, treadOf, type Slot } from './world/noises.ts';
/** One-shot sounds. A name with several takes never plays the same one twice in a row. */
const TAKES = {
  denied: ['denied'],
  horse: ['horse-blow', 'horse-tack'],
  click: ['menu-select'], pactOffer: ['pact-offer'], coin: ['coins-1', 'coins-2'], chest: ['chest-lid'], armour: ['armour-1', 'armour-2'], no: ['knock-1', 'knock-2'], hood: ['hood-1', 'hood-2'],
  swing: ['sword-swing'], parry: ['parry-1', 'parry-2', 'parry-3'], shield: ['shield-1', 'shield-2', 'shield-3'],
  timber: ['timber-1', 'timber-2'], masonry: ['masonry-1', 'masonry-2'],
  tower: ['tower-1', 'tower-2', 'tower-3'],
  ram: ['ram-1', 'ram-2', 'ram-3'], flight: ['flight-1', 'flight-2'], charge: ['charge'], stab: ['stab-1', 'stab-2', 'stab-3'], bow: ['bow-1', 'bow-2', 'bow-3', 'bow-4'], fire: ['fire-1', 'fire-2'], boom: ['boom-1', 'boom-2'], heavy: ['body-thud-heavy-1', 'body-thud-heavy-2'],
  axe: ['axe-1', 'axe-2', 'axe-3', 'axe-4'], pick: ['pick-1', 'pick-2', 'pick-3'], nail: ['nail-1', 'nail-2', 'nail-3'], saw: ['saw-1', 'saw-2', 'saw-3'], mow: ['mow-1', 'mow-2'], pluck: ['pluck-1', 'pluck-2', 'pluck-3'],
  anvil: ['anvil-1', 'anvil-2', 'anvil-3', 'anvil-4'], bellows: ['bellows-1', 'bellows-2'], quench: ['quench-1', 'quench-2'], hoof: ['hoof-1', 'hoof-2', 'hoof-3', 'hoof-4'],
  crane: ['crane-1'], grain: ['grain-1'], dough: ['dough-1'], clack: ['clack-1', 'clack-2'],
  beam: ['beam-1', 'beam-2', 'beam-3'], treefall: ['tree-fall-1', 'tree-fall-2'], collapse: ['collapse-1', 'collapse-2', 'collapse-3'],
  crit: ['crit-hit'], bell: ['war-bell'], cowbell: ['war-bell'], hum: ['bell-hum'], horn: ['war-horn'], flourish: ['fanfare-1', 'fanfare-2'], fanfare: ['level-up-orchestra'], herald: ['herald-1', 'herald-2'], spoon: ['spoon-1', 'spoon-2'], crows: ['crows-1', 'crows-2'], roll: ['thunder-roll'],
  grass: ['step-grass-1', 'step-grass-2', 'step-grass-3', 'step-grass-4'], dirt: ['step-dirt-1', 'step-dirt-2', 'step-dirt-3', 'step-dirt-4'], mud: ['step-mud-1', 'step-mud-2', 'step-mud-3', 'step-mud-4'],
  wood: ['step-wood-1', 'step-wood-2', 'step-wood-3', 'step-wood-4'], stone: ['step-stone-1', 'step-stone-2', 'step-stone-3', 'step-stone-4'],
} as const;
/** The least time between two sounds of a kind, in seconds. A crowd sounds like a few people, not like a hailstorm. */
const GAP: Partial<Record<keyof typeof TAKES, number>> = { denied: 0.24, tower: 0.16, anvil: 0.16, bellows: 0.5, quench: 0.8, hoof: 0.105, ram: 0.44, flight: 0.65, bow: 0.18, heavy: 0.25, swing: 0.36, boom: 0.22, stab: 0.22, axe: 0.14, pick: 0.16, nail: 0.14, saw: 0.3, mow: 0.25, pluck: 0.4, crane: 5, grain: 1, dough: 0.3, clack: 0.18, collapse: 0.5, treefall: 0.6, beam: 0.2, coin: 0.25, armour: 0.5, hood: 0.4, crows: 6, cowbell: 1.2 };
const STEP_GAP = 0.17;
const SLOT_NAMES = Object.keys(SLOTS) as Slot[];
const FIELD = ['battle-line', 'battle-crowd', 'army-gear', 'army-march', 'army-talk'] as const;
type Name = keyof typeof TAKES;
export type Surface = 'grass' | 'dirt' | 'mud' | 'wood' | 'stone';

export class Sfx {
  private ctx = new AudioContext(); private out = this.ctx.createGain(); private bank = new Map<string, AudioBuffer>(); private last = new Map<Name | Slot, number>(); private at = new Map<string, number>(); private base: string; private loading = false; readonly voices: Voices;
  private world = this.ctx.createGain();
  private speech = this.ctx.createGain();
  constructor(base = '/audio/') {
    this.base = base;
    const limit = this.ctx.createDynamicsCompressor();
    limit.threshold.value = -8; limit.ratio.value = 8;
    for (const bus of [this.out, this.world, this.speech]) bus.connect(limit);
    limit.connect(this.ctx.destination);
    this.voices = new Voices(this.ctx, this.speech, base);
  }
  async unlock() {
    if (this.ctx.state !== 'running') void this.ctx.resume(); if (this.loading) return; this.loading = true;
    const voices = this.voices.load();
    const beds = Promise.all(FIELD.map(async name => {
      try {
        const r = await fetch(this.base + 'ambient/' + name + '.ogg');
        if (r.ok) this.bank.set(name, await this.ctx.decodeAudioData(await r.arrayBuffer()));
      } catch { /* Individual impacts still play. */ }
    }));
    await Promise.all([...new Set([...Object.values(TAKES).flat(), ...SLOT_NAMES.flatMap(takesOf)])].map(async (f) => { try { const r = await fetch(`${this.base}sfx/${f}.ogg`); if (r.ok) this.bank.set(f, await this.ctx.decodeAudioData(await r.arrayBuffer())); } catch { /* one missing sound is no reason to stop */ } })); await Promise.all([voices, beds]);
  }
  volume(effects: number, world: number, voices: number) {
    const now = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(effects, now, 0.015);
    this.world.gain.setTargetAtTime(world, now, 0.015);
    this.speech.gain.setTargetAtTime(voices, now, 0.015);
    this.voices.on = voices > 0;
  }
  /** True when a sound of this kind may start now. */
  private free(kind: string, gap: number) { const t = this.ctx.currentTime; if (t - (this.at.get(kind) ?? -Infinity) < gap) return false; this.at.set(kind, t); return true; }
  private take(name: Name | Slot, files: readonly string[]) {
    const prev = this.last.get(name);
    let i = Math.floor(Math.random() * files.length);
    if (i === prev && files.length > 1) i = (i + 1) % files.length;
    this.last.set(name, i);
    return files[i];
  }
  private play(name: Name, vol: number, rate = 1, jitter = 0.05, delay = 0, pan = 0, out = this.out) {
    if (vol < 0.01 || !this.free(name, GAP[name] ?? 0.04)) return;
    const file = this.take(name, TAKES[name]), b = this.bank.get(file); if (!b) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.playbackRate.value = rate * (1 + (Math.random() - 0.5) * 2 * jitter); g.gain.value = vol * (name === 'click' ? 1 : 1.4) * level(`sfx/${file}`); s.connect(g);
    if (pan) {
      const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(out);
    } else g.connect(out);
    s.start(this.ctx.currentTime + delay);
  }

  private ambient(name: Name, vol: number, rate = 1, jitter = 0.05, delay = 0) {
    this.play(name, vol, rate, jitter, delay, 0, this.world);
  }

  // Every file is levelled first, so these numbers alone decide what is louder: steps and work 0.04 to 0.1, buttons 0.1 to 0.2,
  // fights 0.2 to 0.3, great moments up to 0.45. `vol` is how near something is, from 0 to 1: what is out of earshot is silent.
  click() { this.play('click', 0.16); }
  order() { this.play('click', 0.1, 1.35); }
  no() { this.play('no', 0.24); }
  denied() {
    if (!this.bank.has('denied')) return this.no();
    this.play('denied', 0.32, 1, 0.02);
  }
  pactOffer() { this.play('pactOffer', 0.18, 1, 0); }
  coin() { this.play('coin', 0.22); }
  buy() { this.play('coin', 0.22, 1.08); }
  spawn() { this.play('armour', 0.2); }
  chest() { this.play('chest', 0.4, 1, 0.02); this.play('coin', 0.26, 1, 0.05, 1.15); }
  trick() { this.play('hood', 0.24); }
  /** Every role steps alike: only the ground makes a difference. */
  step(vol: number, on: Surface) { if (vol > 0.15 && this.free('step', STEP_GAP)) this.ambient(on, vol * 0.045, 1, 0.08); }
  /** A small noise of an animal. False when nobody has recorded it yet. Small ones sound higher. */
  critter(name: Slot, vol: number, weight = 0.5, pan = 0) {
    const all = takesOf(name); if (!all.length) return false; const q = SLOTS[name], v = vol * q.vol * (0.5 + 0.5 * weight); if (v < 0.008 || (q.gap && !this.free(`animal-${name}`, q.gap))) return true;
    const f = this.take(name, all), b = this.bank.get(f); if (!b) return true; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner();
    s.buffer = b; s.playbackRate.value = (1.12 - weight * 0.2) * (0.93 + Math.random() * 0.14); g.gain.value = v * 1.4 * level(`sfx/${f}`); p.pan.value = pan; s.connect(g).connect(p).connect(this.world); s.start(); return true;
  }
  /** An animal puts a foot down: heavy ones low, small ones high and hardly heard. Hooves ring only on hard ground, elsewhere the grass rustles. */
  paw(kind: string, vol: number, weight: number, hoofed: boolean, pan: number, on: () => Surface) {
    const v = vol * 0.052 * (0.35 + 0.65 * weight); if (v < 0.01 || !this.free('paw', 0.17)) return;
    const ground = on(), hard = ground === 'stone' || ground === 'wood' || ground === 'dirt'; if (this.critter(treadOf(kind, hard), vol, weight, pan)) return;
    if (hoofed && hard) this.play('hoof', v * 0.8, 1.3 - weight * 0.3, 0.1, 0, pan, this.world); else this.play(ground, v, 1.42 - weight * 0.55, 0.1, 0, pan, this.world);
  }
  /** Until somebody records a small one, it is the great bell played fast. */
  cowbell(vol: number, pan = 0) { if (!this.critter('bell', vol, 1, pan)) this.play('cowbell', vol * 0.035, 2.6, 0.05, 0, pan, this.world); }
  /** What animals do is borrowed from people where that fits, and silent where it does not. */
  fidget(name: Slot, vol: number, weight: number, pan: number, on: () => Surface) {
    if (this.critter(name, vol, weight, pan)) return;
    if (name === 'stamp') { const g = on(); this.play(g === 'grass' || g === 'mud' ? g : 'hoof', vol * 0.05, 0.85, 0.08, 0, pan, this.world); } else if (name === 'dig' || name === 'root') this.play('dirt', vol * 0.04, 0.9, 0.12, 0, pan, this.world); else if (name === 'dabble') this.play('pluck', vol * 0.045, 1, 0.1, 0, pan, this.world);
  }
  hood(vol: number) { this.play('hood', vol * 0.2); }
  private combat(name: Name, volume: number, rate = 1, jitter = 0.05, delay = 0, pan = 0) {
    this.play(name, volume * 1.5, rate, jitter, delay, pan);
  }
  /** Share the impact budget between metal and wood. A volley or a sweep can hit many targets on one tick. */
  hit(vol: number, pan = 0, sweep = false) {
    if (vol < 0.05 || !this.free('impact', 0.105)) return;
    if (sweep) this.combat('swing', vol * 0.085, 0.89, 0.08, 0, pan);
    const metal = sweep || Math.random() < 0.54;
    this.combat(metal ? 'parry' : 'shield', vol * (metal ? 0.16 : 0.19), sweep ? 0.84 : 1, 0.13, Math.random() * 0.035, pan);
  }
  launch(vol:number, pan:number, seconds:number) {
    if (vol<0.05 || !this.free('launch',0.22)) return;
    this.combat('beam',vol*0.16,0.78,0.06,0,pan);
    this.combat('ram',vol*0.18,1.08,0.04,0.055,pan);
    this.combat('flight',vol*0.13,0.72,0.05,Math.min(seconds*0.3,0.24),pan);
  }
  boulder(vol:number, pan:number, stone:boolean) {
    if (vol<0.04 || !this.free('boulder',0.14)) return;
    this.combat('boom',vol*0.17,0.82,0.05,0,pan);
    this.combat(stone?'masonry':'timber',vol*0.28,stone?0.86:0.73,0.07,0.012,pan);
    this.combat(stone?'pick':'beam',vol*0.12,stone?1.22:0.86,0.1,0.13,pan);
    this.combat(stone?'stone':'wood',vol*0.09,0.79,0.08,0.29,pan);
  }
  invasion() {
    this.play('bell',0.26,0.9,0);
    this.play('hum',0.15,0.9,0,0.16);
  }
  ram(vol: number, pan: number) { this.combat('ram', vol * 0.28, 1, 0.07, 0, pan); }
  stab(vol: number) { this.combat('stab', vol * 0.16); }
  blast(vol: number) { this.combat('boom', vol * 0.27); }
  shot(vol: number, magic: boolean, pan = 0) {
    if (magic) this.combat('fire', vol * 0.21);
    else {
      this.combat('bow', vol * 0.095, 1, 0.08, 0, pan);
      this.combat('flight', vol * 0.085, 1.24, 0.12, 0, pan);
    }
  }
  /** One audible release per volley, independent of the archers' cooldown. */
  /** Birds leave a tree. */
  flutter(vol: number) { this.combat('crows', vol * 0.05, 1.25); }
  tower(vol: number, pan: number, fire = false) {
    if (vol < 0.08) return;
    this.combat('tower', vol * (fire ? 0.19 : 0.22), fire ? 0.78 : 1, 0.06, 0, pan);
    if (fire) this.combat('fire', vol * 0.22, 0.92, 0.04, 0.04, pan);
  }
  structure(vol: number, pan: number, stone: boolean) {
    if (vol < 0.06 || !this.free('structure', 0.14)) return;
    this.combat(stone ? 'masonry' : 'timber', vol * 0.19, 1, 0.1, 0, pan);
  }
  fall(vol: number) { this.combat('heavy', vol * 0.14); }

  private field = new Map<typeof FIELD[number], { src: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode }>();
  private engaged = false;
  private nextHorse = 0;
  /** Called at 10 Hz in strongholds. Omitting the units also clears the ranks on pause and exit. */
  battle(front: Front | null, cam: Listener, units: readonly MyUnit[] = []) {
    const now = this.ctx.currentTime;
    const talk = this.voices.on && this.voices.talking;
    const army = armyMix(units, cam);
    this.layer('army-gear', army.gear, army.idlePan, this.world);
    this.layer('army-march', army.march, army.marchPan, this.world);
    this.layer('army-talk', this.voices.on && !talk ? army.talk : 0, army.idlePan, this.speech);
    if (army.horse < 0.25) this.nextHorse = 0;
    else if (!this.nextHorse) this.nextHorse = now + 2 + Math.random() * 4;
    else if (now >= this.nextHorse && !talk) {
      this.play('horse', army.horse * 0.058, 1, 0.065, 0, army.horsePan, this.world);
      this.nextHorse = now + 13 + Math.random() * 16;
    }
    if (!front && !this.engaged && !this.field.has('battle-line') && !this.field.has('battle-crowd')) return;
    const dx = front ? front.x - cam.x : 0;
    const distance = front ? Math.hypot(dx, front.z - cam.z) : Infinity;
    const near = Math.max(0, 1 - distance / (44 + cam.d * 0.6)) * Math.max(0.18, 1 - cam.d / 250);
    const pan = Math.max(-0.75, Math.min(0.75, (dx * Math.cos(cam.yaw ?? 0) - (front ? front.z - cam.z : 0) * Math.sin(cam.yaw ?? 0)) / (20 + cam.d * 0.42)));
    const size = front ? Math.min(1, front.size / 18) : 0;
    if (front && !this.engaged && front.size >= 10 && near > 0.3 && this.voices.on && this.bank.has('charge') && this.free('battleCry', 40)) {
      this.play('charge', 0.115 * near, 0.92, 0.04, 0, pan, this.speech);
      this.engaged = true;
    }
    if (!front) this.engaged = false;
    const gain = near * (talk ? 0.52 : 1);
    this.layer('battle-line', gain * (0.56 + 0.74 * size), pan, this.out);
    this.layer('battle-crowd', this.voices.on ? gain * 0.62 * size : 0, pan, this.speech);
  }

  /** At most one active loop per layer, regardless of the number of people. */
  private layer(name: typeof FIELD[number], volume: number, pan: number, out: AudioNode) {
    const now = this.ctx.currentTime;
    let track = this.field.get(name);
    if (volume < 0.025) {
      if (track) {
        track.gain.gain.setTargetAtTime(0, now, 0.18);
        track.src.stop(now + 1); this.field.delete(name);
      }
      return;
    }
    if (!track) {
      const b = this.bank.get(name); if (!b) return;
      const src = this.ctx.createBufferSource(), gain = this.ctx.createGain(), p = this.ctx.createStereoPanner();
      src.buffer = b; src.loop = true; gain.gain.value = 0;
      src.connect(gain).connect(p).connect(out); src.start(now, Math.random() * b.duration);
      track = { src, gain, pan: p }; this.field.set(name, track);
    }
    track.gain.gain.setTargetAtTime(volume * level('ambient/' + name), now, 0.32);
    track.pan.pan.setTargetAtTime(pan, now, 0.12);
  }
  chop(vol: number) { this.ambient('axe', vol * 0.085); }
  tree(vol: number) { this.ambient('treefall', vol * 0.22); this.ambient('crows', vol * 0.07); }
  /** Buildings, walls and siege works coming down. */
  crash(vol: number) { this.play('collapse', vol * 0.32); }
  // The low resonance of the drowned bell, distinct from the ship's warning.
  toll(vol: number) { this.ambient('hum', vol * .09, .72, 0); this.ambient('hum', vol * .049, .72, 0, 2); }
  thunder() { this.ambient('roll', 0.3, 0.9 + Math.random() * 0.2, 0.05, 0.35); }
  saw(vol: number) { this.ambient('saw', vol * 0.055); }
  mow(vol: number) { this.ambient('mow', vol * 0.06); }
  mine(vol: number) { this.ambient('pick', vol * 0.075); }
  anvil(vol: number) { this.ambient('anvil', vol * 0.075, 1, 0.03); }
  bellows(vol: number) { this.ambient('bellows', vol * 0.05, 1, 0.08); }
  quench(vol: number) { this.ambient('quench', vol * 0.06); }
  hoof(vol: number, pan = 0) { this.play('hoof', vol * 0.052, 1, 0.12, 0, pan, this.world); }
  /** The point goes in, and now and then the shaft knocks on a shield. */
  thrust(vol: number, pan = 0) { if (vol < 0.05 || !this.free('impact', 0.105)) return; this.play('stab', vol * 0.12, 1.06, 0.1, 0, pan); if (Math.random() < 0.4) this.play('shield', vol * 0.12, 1.15, 0.1, 0.02, pan); }
  /** A lance strikes home: wood that breaks over the weight of a horse. */
  lance(vol: number, pan = 0) { this.play('shield', vol * 0.26, 0.82, 0.05, 0, pan); this.play('heavy', vol * 0.2, 1.1, 0.05, 0.02, pan); this.play('beam', vol * 0.12, 1.5, 0.08, 0.01, pan); }
  nail(vol: number) { this.ambient('nail', vol * 0.075); }
  pluck(vol: number) { this.ambient('pluck', vol * 0.05); }
  crane(vol: number) { this.ambient('crane', vol * 0.05); }
  grain(vol: number) { this.ambient('grain', vol * 0.09); }
  scoop(vol: number) { this.ambient('grain', vol * 0.05, 1.45); }
  dough(vol: number) { this.ambient('dough', vol * 0.08, 1, 0.12); }
  clack(vol: number) { this.ambient('clack', vol * 0.07, 1, 0.1); }
  /** A blunt arrow: the string, and a moment later the straw. */
  practise(vol: number) { this.ambient('bow', vol * 0.06, 1.05); this.ambient('stab', vol * 0.05, 0.8, 0.05, 0.24); }
  build(vol: number) { this.ambient('beam', vol * 0.28); }
  found() { this.play('bell', 0.4, 1, 0); }
  flag(mine: boolean) { if (mine) this.play('flourish', 0.28, 1, 0.01); else this.play('horn', 0.3, 1.1, 0); }
  /** Announce the rival and leave a beat for the portrait before the line starts. */
  herald(who: Lord) { if (who === 'gromislaw') { this.play('herald', 0.24, 1, 0); return 3; } if (who === 'hrabina') { this.play('spoon', 0.2, 1, 0.01); return 1.45; } return .95; }
  horn() { this.play('horn', 0.36, 0.85, 0); this.play('roll', 0.28, 1, 0, 0.7); }
  unhood() { this.play('hood', 0.4, 0.85, 0); this.play('roll', 0.34, 1, 0, 0.3); }
  end(won: boolean, king: boolean) { if (king) this.play('crit', 0.36, 1, 0); if (won) this.play('fanfare', 0.45, 1, 0, 0.45); else { this.play('hum', 0.4, 0.8, 0, 0.35); this.play('roll', 0.3, 0.9, 0, 0.5); } }
}
