import type { Lord } from '../../shared/types.ts';
import { level } from './levels.ts';
import { Voices } from './voices.ts';
/** One-shot sounds. A name with several takes never plays the same one twice in a row. */
const TAKES = {
  click: ['menu-select'], pactOffer: ['pact-offer'], coin: ['coins-1', 'coins-2'], chest: ['chest-lid'], armour: ['armour-1', 'armour-2'], no: ['knock-1', 'knock-2'], hood: ['hood-1', 'hood-2'],
  swing: ['sword-swing'], hit: ['sword-hit-1', 'sword-hit-2', 'sword-hit-3'], stab: ['stab-1', 'stab-2', 'stab-3'], bow: ['bow-1', 'bow-2', 'bow-3', 'bow-4'], fire: ['fire-1', 'fire-2'], boom: ['boom-1', 'boom-2'], heavy: ['body-thud-heavy-1', 'body-thud-heavy-2'],
  axe: ['axe-1', 'axe-2', 'axe-3', 'axe-4'], pick: ['pick-1', 'pick-2', 'pick-3'], nail: ['nail-1', 'nail-2', 'nail-3'], saw: ['saw-1', 'saw-2', 'saw-3'], mow: ['mow-1', 'mow-2'], pluck: ['pluck-1', 'pluck-2', 'pluck-3'],
  crane: ['crane-1'], grain: ['grain-1'], dough: ['dough-1'], clack: ['clack-1', 'clack-2'],
  beam: ['beam-1', 'beam-2', 'beam-3'], treefall: ['tree-fall-1', 'tree-fall-2'], collapse: ['collapse-1', 'collapse-2', 'collapse-3'],
  crit: ['crit-hit'], bell: ['war-bell'], hum: ['bell-hum'], horn: ['war-horn'], flourish: ['fanfare-1', 'fanfare-2'], fanfare: ['level-up-orchestra'], herald: ['herald-1', 'herald-2'], spoon: ['spoon-1', 'spoon-2'], crows: ['crows-1', 'crows-2'], roll: ['thunder-roll'],
  grass: ['step-grass-1', 'step-grass-2', 'step-grass-3', 'step-grass-4'], dirt: ['step-dirt-1', 'step-dirt-2', 'step-dirt-3', 'step-dirt-4'], mud: ['step-mud-1', 'step-mud-2', 'step-mud-3', 'step-mud-4'],
  wood: ['step-wood-1', 'step-wood-2', 'step-wood-3', 'step-wood-4'], stone: ['step-stone-1', 'step-stone-2', 'step-stone-3', 'step-stone-4'],
} as const;
/** The least time between two sounds of a kind, in seconds. A crowd sounds like a few people, not like a hailstorm. */
const GAP: Partial<Record<keyof typeof TAKES, number>> = { hit: 0.11, bow: 0.1, axe: 0.14, pick: 0.16, nail: 0.14, saw: 0.3, mow: 0.25, pluck: 0.4, crane: 5, grain: 1, dough: 0.3, clack: 0.18, heavy: 0.15, collapse: 0.5, treefall: 0.6, beam: 0.2, coin: 0.25, armour: 0.5, hood: 0.4, crows: 6 };
const STEP_GAP = 0.17;
type Name = keyof typeof TAKES;
export type Surface = 'grass' | 'dirt' | 'mud' | 'wood' | 'stone';

export class Sfx {
  private ctx = new AudioContext(); private out = this.ctx.createGain(); private bank = new Map<string, AudioBuffer>(); private last = new Map<Name, number>(); private at = new Map<string, number>(); private base: string; private loading = false; readonly voices: Voices;
  constructor(base = '/audio/') { this.base = base; const limit = this.ctx.createDynamicsCompressor(); limit.threshold.value = -8; limit.ratio.value = 8; this.out.connect(limit).connect(this.ctx.destination); this.voices = new Voices(this.ctx, this.out, base); }
  async unlock() {
    if (this.ctx.state !== 'running') void this.ctx.resume(); if (this.loading) return; this.loading = true;
    const voices = this.voices.load();
    await Promise.all([...new Set(Object.values(TAKES).flat())].map(async (f) => { try { const r = await fetch(`${this.base}sfx/${f}.ogg`); if (r.ok) this.bank.set(f, await this.ctx.decodeAudioData(await r.arrayBuffer())); } catch { /* one missing sound is no reason to stop */ } })); await voices;
  }
  volume(v: number) { this.out.gain.value = v; }
  /** True when a sound of this kind may start now. */
  private free(kind: string, gap: number) { const t = this.ctx.currentTime; if (t - (this.at.get(kind) ?? -9) < gap) return false; this.at.set(kind, t); return true; }
  private play(name: Name, vol: number, rate = 1, jitter = 0.05, delay = 0) {
    if (vol < 0.01 || !this.free(name, GAP[name] ?? 0.04)) return;
    const t = TAKES[name], prev = this.last.get(name) ?? -1; let i = Math.floor(Math.random() * t.length); if (i === prev && t.length > 1) i = (i + 1) % t.length; this.last.set(name, i);
    const b = this.bank.get(t[i]); if (!b) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.playbackRate.value = rate * (1 + (Math.random() - 0.5) * 2 * jitter); g.gain.value = vol * (name === 'click' ? 1 : 1.4) * level(`sfx/${t[i]}`); s.connect(g).connect(this.out); s.start(this.ctx.currentTime + delay);
  }

  // Every file is levelled first, so these numbers alone decide what is louder: steps and work 0.04 to 0.1, buttons 0.1 to 0.2,
  // fights 0.2 to 0.3, great moments up to 0.45. `vol` is how near something is, from 0 to 1: what is out of earshot is silent.
  click() { this.play('click', 0.16); }
  order() { this.play('click', 0.1, 1.35); }
  no() { this.play('no', 0.24); }
  pactOffer() { this.play('pactOffer', 0.18, 1, 0); }
  coin() { this.play('coin', 0.22); }
  buy() { this.play('coin', 0.22, 1.08); }
  spawn() { this.play('armour', 0.2); }
  chest() { this.play('chest', 0.4, 1, 0.02); this.play('coin', 0.26, 1, 0.05, 1.15); }
  trick() { this.play('hood', 0.24); }
  /** Every role steps alike: only the ground makes a difference. */
  step(vol: number, on: Surface) { if (vol > 0.15 && this.free('step', STEP_GAP)) this.play(on, vol * 0.045, 1, 0.08); }
  hood(vol: number) { this.play('hood', vol * 0.2); }
  hit(vol: number) { this.play('hit', vol * 0.26); }
  sweep(vol: number) { this.play('swing', vol * 0.24, 0.8); this.play('hit', vol * 0.26, 0.9); }
  stab(vol: number) { this.play('stab', vol * 0.3); }
  blast(vol: number) { this.play('boom', vol * 0.36); }
  shot(vol: number, magic: boolean) { if (magic) this.play('fire', vol * 0.24); else this.play('bow', vol * 0.17); }
  fall(vol: number) { this.play('heavy', vol * 0.26); }
  chop(vol: number) { this.play('axe', vol * 0.085); }
  tree(vol: number) { this.play('treefall', vol * 0.22); this.play('crows', vol * 0.07); }
  /** Buildings, walls and siege works coming down. */
  crash(vol: number) { this.play('collapse', vol * 0.32); }
  thunder() { this.play('roll', 0.3, 0.9 + Math.random() * 0.2, 0.05, 0.35); }
  saw(vol: number) { this.play('saw', vol * 0.055); }
  mow(vol: number) { this.play('mow', vol * 0.06); }
  mine(vol: number) { this.play('pick', vol * 0.075); }
  nail(vol: number) { this.play('nail', vol * 0.075); }
  pluck(vol: number) { this.play('pluck', vol * 0.05); }
  crane(vol: number) { this.play('crane', vol * 0.05); }
  grain(vol: number) { this.play('grain', vol * 0.09); }
  scoop(vol: number) { this.play('grain', vol * 0.05, 1.45); }
  dough(vol: number) { this.play('dough', vol * 0.08, 1, 0.12); }
  clack(vol: number) { this.play('clack', vol * 0.07, 1, 0.1); }
  /** A blunt arrow: the string, and a moment later the straw. */
  practise(vol: number) { this.play('bow', vol * 0.06, 1.05); this.play('stab', vol * 0.05, 0.8, 0.05, 0.24); }
  build(vol: number) { this.play('beam', vol * 0.28); }
  found() { this.play('bell', 0.4, 1, 0); }
  flag(mine: boolean) { if (mine) this.play('flourish', 0.28, 1, 0.01); else this.play('horn', 0.3, 1.1, 0); }
  /** What sounds before a lord speaks, and how long it takes: a trumpeter with more pride than practice, or a spoon against a cup. */
  herald(who: Lord) { if (who === 'gromislaw') { this.play('herald', 0.24, 1, 0); return 1.9; } if (who === 'hrabina') { this.play('spoon', 0.2, 1, 0.01); return 1; } return 0; }
  horn() { this.play('horn', 0.36, 0.85, 0); this.play('roll', 0.28, 1, 0, 0.7); }
  unhood() { this.play('hood', 0.4, 0.85, 0); this.play('roll', 0.34, 1, 0, 0.3); }
  end(won: boolean, king: boolean) { if (king) this.play('crit', 0.36, 1, 0); if (won) this.play('fanfare', 0.45, 1, 0, 0.45); else { this.play('hum', 0.4, 0.8, 0, 0.35); this.play('roll', 0.3, 0.9, 0, 0.5); } }
}
