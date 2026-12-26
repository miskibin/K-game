import type { Lord, P, Snapshot, Side } from '../../shared/types.ts';
import { CASTLES, dist } from '../../shared/map.ts';
import { LORDS } from './text.ts';
import type { Voices } from './voices.ts';

export type Cue = keyof typeof LORDS.hrabina.lines;
/** Seconds of the match between two remarks, and how long the land must be calm before a lord gets bored. */
const GAP = 75, BORED = 170;
/** What only some lords say comes sooner after another remark: it is a joke about this very moment. */
const SOON = 25;

/**
 * The lord behind the bot in the stronghold mode: Baron Lichwa, Gromisław or Countess Żałoba. He is told nothing: he remarks only on what the player's own
 * snapshot and events already show, so his words can never give anything away.
 */
export class Rival {
  private spoke = -999; private calm = 0; private met = false; private owners: (Side | null)[] = []; private last = new Map<Cue, number>(); private wait = 0; private over = false;
  private side: Side; private voices: Voices; private show: (name: string, text: string, sec: number) => void; private time = 0; readonly lord: Lord; private herald: () => number; private foe: Side;
  /** Own pits and people in the last two snapshots, and the largest own troop seen under his walls. */
  private pits: P[][] = [[], []]; private men: P[][] = [[], []]; private raid = { most: 0, all: 0 };
  /** `herald` sounds before he speaks and returns how long it takes. */
  constructor(lord: Lord, side: Side, foe: Side, voices: Voices, show: (name: string, text: string, sec: number) => void, herald: () => number) { this.lord = lord; this.foe = foe; this.herald = herald; this.side = side; this.voices = voices; this.show = show; }

  receive(s: Snapshot) {
    this.time = s.time; const now = s.hamlets.map((h) => h.owner), was = this.owners; this.owners = now;
    if (!this.met) { if (s.time > 5) { this.met = true; this.calm = s.time; this.say('start'); } return; }
    now.forEach((o, i) => { if (was[i] === undefined || was[i] === null || was[i] === o || o === null) return; this.calm = s.time; this.say(o === this.side ? 'lost' : 'took'); });
    this.pits = [this.pits[1], s.towers.filter((t) => t.kind === 'trap' && t.side === this.side)]; this.men = [this.men[1], s.units];
    const army = s.units.filter((u) => u.role !== 'peasant' && u.role !== 'king'), there = army.filter((u) => dist(u, CASTLES[this.foe]) < 70).length, r = this.raid;
    if (there >= r.most) this.raid = { most: there, all: army.length }; else if (there <= r.most * 0.3) { if (r.most >= 5 && r.all - army.length >= 3) this.say('routed'); this.raid = { most: there, all: army.length }; }
    if (s.time - this.calm > BORED && s.time - this.spoke > BORED) this.say('bored');
  }
  /** Somebody fell into a pit. Only his own pits and the player's people amuse him. */
  pit(at: P) { if (!this.pits.flat().some((p) => dist(p, at) < 1.5) && this.men.flat().some((p) => dist(p, at) < 5)) this.say('pit'); }
  /** Blood on a king: the player's own or the lord's. */
  blood(own: boolean) { this.calm = this.time; this.say(own ? 'hurt' : 'bleed'); }
  fight() { this.calm = this.time; }
  end(won: boolean) { this.over = false; this.say(won ? 'lose' : 'win', true); this.over = true; }
  dispose() { this.over = true; clearTimeout(this.wait); }

  private say(cue: Cue, now = false) {
    const who = LORDS[this.lord], all = (who.lines as Partial<Record<Cue, readonly string[]>>)[cue]; if (!all || this.over || (!now && this.time - this.spoke < (cue === 'pit' || cue === 'routed' ? SOON : GAP))) return; this.spoke = this.time;
    const prev = this.last.get(cue), pick = all.map((_, i) => i).filter((i) => all.length < 2 || i !== prev), n = pick[Math.floor(Math.random() * pick.length)]; this.last.set(cue, n);
    // The advisor has the first word. The lord waits for silence, and a remark that is late is worth nothing.
    clearTimeout(this.wait); const until = performance.now() + 9000; let heralded = false;
    const go = () => { if (this.voices.talking) { if (performance.now() < until) this.wait = window.setTimeout(go, 200); return; } if (heralded) { const sec = this.voices.exact(`${this.lord}-${cue}` as 'hrabina-start', n + 1); this.show(who.name, all[n], Math.max(3.5, sec + 0.8)); } else { heralded = true; this.wait = window.setTimeout(go, this.herald() * 1000); } };
    this.wait = window.setTimeout(go, now ? 2200 : 700);
  }
}
