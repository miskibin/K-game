import type { Goods, MyUnit, Role } from '../../shared/types.ts';
import { LANG } from './lang.ts';
import { level, recorded } from './levels.ts';

/**
 * Pick a soldier uniformly without searching the whole army for every selected id.
 * Only a stale id, a silent witch or the ruler needs a second draw. The ruler speaks
 * if nobody else can answer.
 */
export function speakerRole(ids: readonly number[], units: readonly Pick<MyUnit, 'id' | 'role'>[]): Role | undefined {
  if (!ids.length) return;
  const picked = ids[Math.floor(Math.random() * ids.length)], first = units.find(u => u.id === picked)?.role;
  if (first && first !== 'witch' && first !== 'king') return first;
  if (ids.length === 1) return first === 'king' ? first : undefined;
  const roles = ids.length > 3 ? new Map<number, Role>() : null;
  if (roles) for (const u of units) roles.set(u.id, u.role);
  const pool: Role[] = [];
  let ruler: Role | undefined;
  for (const id of ids) {
    const role = id === picked ? first : roles ? roles.get(id) : units.find(u => u.id === id)?.role;
    if (role === 'king') ruler = role;
    else if (role && role !== 'witch') pool.push(role);
  }
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : ruler;
}

/** What can be said. The takes are `public/audio/voice/<who>-<cue>-<n>.ogg`, in English under `voice/en/`; a line without a file stays silent. The words are in reference/dubbing.md. After adding a file run scripts/levels.py. */
const LINES = [
  'news-chest', 'news-boon', 'news-vet', 'news-tower', 'news-village', 'news-lostvillage', 'news-raid', 'news-danger', 'news-pack', 'news-packdown',
  'news-fog', 'news-hungry', 'news-nowood', 'news-nofood', 'news-nostone', 'news-nogold', 'news-nobread', 'news-noarms', 'news-noiron', 'news-noflour', 'news-noapples', 'news-nohops', 'news-noale', 'news-full',
  'news-homes', 'news-hands', 'news-forest', 'news-muchwood', 'news-muchfood', 'news-muchstone', 'news-muchgold', 'news-sad', 'news-taxes', 'news-rations', 'news-happy', 'news-wantale', 'news-wantfruit', 'news-idle',
  'news-won', 'news-lost', 'news-offer', 'news-deal', 'news-refused', 'news-pact', 'news-betrayed', 'news-traitor', 'knight-mutiny',
  'fate-merchant', 'fate-refugees', 'fate-loggers', 'fate-cake', 'fate-birthday', 'fate-granary', 'fate-bet', 'fate-auction', 'fate-cook', 'fate-loan', 'fate-goat', 'fate-letter', 'fate-debt', 'fate-bill',
  'peasant-pick', 'peasant-go', 'peasant-food', 'peasant-wood', 'peasant-build', 'peasant-annoyed', 'news-timber', 'life-village', 'folk-fire', 'folk-mill', 'folk-bakery', 'folk-quarry', 'folk-hungry', 'folk-raid',
  'baba-pick', 'baba-build', 'baba-wood', 'baba-food', 'baba-fire', 'baba-mill', 'baba-bakery', 'baba-quarry', 'baba-hungry', 'baba-raid', 'baba-annoyed',
  'knight-pick', 'knight-go', 'knight-attack', 'knight-guard', 'knight-annoyed',
  'medic-pick', 'medic-go', 'medic-annoyed', 'bomber-pick', 'bomber-go', 'bomber-attack', 'bomber-annoyed', 'rider-pick', 'rider-go', 'rider-attack', 'rider-annoyed',
  'templar-pick', 'templar-go', 'templar-attack', 'templar-annoyed', 'spear-pick', 'spear-go', 'spear-attack', 'spear-annoyed',
  'thief-pick', 'thief-go', 'thief-attack', 'archer-pick', 'archer-go', 'archer-attack', 'archer-annoyed', 'king-pick', 'king-go', 'queen-pick', 'queen-go', 'king-dogs', 'king-pet', 'king-pack', 'king-thanks', 'queen-dogs', 'queen-pet', 'queen-pack', 'queen-thanks', 'baron-start', 'baron-took', 'baron-lost',
  'baron-hurt', 'baron-bleed', 'baron-bored', 'baron-chat', 'baron-deal', 'baron-refused', 'baron-win', 'baron-lose',
  'gromislaw-start', 'gromislaw-took', 'gromislaw-lost', 'gromislaw-hurt', 'gromislaw-bleed', 'gromislaw-bored', 'gromislaw-chat', 'gromislaw-deal', 'gromislaw-refused', 'gromislaw-win', 'gromislaw-lose',
  'hrabina-start', 'hrabina-took', 'hrabina-lost', 'hrabina-hurt', 'hrabina-bleed', 'hrabina-pit', 'hrabina-routed', 'hrabina-bored', 'hrabina-chat', 'hrabina-deal', 'hrabina-refused', 'hrabina-win', 'hrabina-lose', 'troll-spot', 'troll-roar', 'troll-die',
  'cry-hurt', 'cry-die', 'beast-dog', 'dachshund', 'pack-bark', 'pack-yelp', 'beast-wolf', 'beast-sheep', 'beast-deer', 'beast-boar', 'beast-camel', 'beast-frog', 'beast-hen', 'beast-cat', 'beast-goose', 'beast-crow',
  'beast-rabbit', 'beast-stork', 'beast-heron', 'beast-turtle', 'beast-ibex', 'beast-horns', 'beast-donkey', 'beast-penguin', 'beast-fox', 'beast-duck', 'beast-hedgehog',
  'beast-cow', 'beast-calf', 'beast-lamb', 'beast-meerkat', 'beast-eagle', 'beast-purr',
] as const;
export interface Speech {
  take: string;
  duration: number;
  /** Audio clock in seconds, or -1 if a higher-priority announcement cut in. */
  position(): number;
}

export type Line = typeof LINES[number];
const known = (l: string): l is Line => (LINES as readonly string[]).includes(l);
/** What the advisor says when this is missing. Equipment is never a price, so it has no line. */
export const lackLine = (good: Goods): Line | null => { const l = `news-no${good}`; return known(l) ? l : null; };
/** Cries and beasts are the same in every language. */
const wordless = (l: string) => /^(cry|beast|pack)-|^dachshund|^troll-(roar|die)$/.test(l);
const file = (l: Line, n: number) => `voice/${LANG === 'en' && !wordless(l) ? 'en/' : ''}${l}-${n}`;
const takes = (l: Line) => { let n = 0; while (recorded(file(l, n + 1))) n++; return n; };

/**
 * People talk one at a time. An answer to the player is dropped when somebody is still talking or has just answered,
 * so that quick clicking never turns into a babble. Only own people speak, so a rival never gives a role away; the lords
 * of the stronghold mode remark on what the player sees anyway.
 */
export class Voices {
  on = true;
  private bank = new Map<string, AudioBuffer>(); private last = new Map<Line, number[]>(); private busy = 0; private rest = 0; private now: { s: AudioBufferSourceNode; g: GainNode } | null = null; private ctx: AudioContext; private out: AudioNode; private base: string;
  constructor(ctx: AudioContext, out: AudioNode, base: string) { this.ctx = ctx; this.out = out; this.base = base; }
  async load() {
    const all = [...LINES].sort((a, b) => Number(b.endsWith('-start')) - Number(a.endsWith('-start'))).flatMap((l) => Array.from({ length: takes(l) }, (_, i) => file(l, i + 1)));
    await Promise.all(all.map(async (f) => { try { const r = await fetch(`${this.base}${f}.ogg`); if (r.ok) this.bank.set(f, await this.ctx.decodeAudioData(await r.arrayBuffer())); } catch { /* silence is fine */ } }));
  }
  ready(l: Line, n: number) { return !this.on || !this.has(l) || this.bank.has(file(l, n)); }
  /** False where a language has no recording of a line. */
  has(l: Line) { return takes(l) > 0; }
  /** A loaded take that was not among the last few, so that a battle is many people and not one. Takes without a file are passed over. */
  private take(l: Line) {
    const all = Array.from({ length: takes(l) }, (_, i) => i).filter((i) => this.bank.has(file(l, i + 1))); if (!all.length) return null;
    const said = this.last.get(l) ?? [], past = said.slice(Math.max(0, said.length - Math.floor(all.length / 2))), pool = all.filter((i) => !past.includes(i)), i = pool[Math.floor(Math.random() * pool.length)]; this.last.set(l, [...past, i]); return file(l, i + 1);
  }
  private start(l: Line, vol: number, rate = 1, f = this.take(l), pan = 0) {
    const b = f && this.bank.get(f); if (!b || vol < 0.02) return null;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol * level(f); s.connect(g); if (pan) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(this.out); } else g.connect(this.out); s.start(); return { s, g, time: b.duration / rate };
  }
  /** One of the player's own people answers. */
  reply(line: string, chance = 1, rate = 1) {
    const t = this.ctx.currentTime; if (!this.on || !known(line) || t < this.busy || t < this.rest || Math.random() > chance) return false;
    const p = this.start(line, 0.8, rate); if (!p) return false; this.now = p; this.busy = t + p.time; this.rest = this.busy + 1.6; return true;
  }
  /** News cut in on small talk. */
  news(line: Line, vol = 0.85) {
    if (!this.on) return;
    // A missing translation or a take still loading must not cut off the current speaker.
    const t = this.ctx.currentTime, p = this.start(line, vol);
    if (!p) return;
    if (this.now && t < this.busy) { this.now.g.gain.setTargetAtTime(0, t, 0.05); this.now.s.stop(t + 0.3); }
    this.now = p; this.busy = this.solemn = t + p.time; this.rest = this.busy + 1;
  }
  get talking() { return this.ctx.currentTime < this.busy; }
  /** The advisor or a lord is speaking. Unlike small talk, they are not cut short by a further shortage. */
  private solemn = 0;
  get announcing() { return this.ctx.currentTime < this.solemn; }
  /** Seconds since the last announcement ended. */
  get silence() { return this.solemn ? Math.max(0, this.ctx.currentTime - this.solemn) : Infinity; }
  /** Play the selected rival take, keeping its animation on the same clock. */
  exact(line: Line, n: number, vol = 0.85): Speech | null {
    const path = file(line, n), t = this.ctx.currentTime;
    const p = this.on ? this.start(line, vol, 1, path) : null;
    if (!p) return null;
    this.now = p; this.busy = this.solemn = t + p.time; this.rest = this.busy + 1;
    return { take: path.slice('voice/'.length), duration: p.time, position: () => this.now === p ? this.ctx.currentTime - t : -1 };
  }
  /** Cries, beasts and talk in the villages: part of the world, heard from afar and never in the way. */
  private quiet = new Map<Line, number>();
  world(line: string, vol: number, gap = 0.5, rate = 1, pan = 0) { const t = this.ctx.currentTime; if (!this.on || vol < 0.02 || !known(line) || t < (this.quiet.get(line) ?? 0)) return; const p = this.start(line, vol, rate, undefined, pan); if (p) this.quiet.set(line, t + p.time + gap); }
}
