import type { Lord, P, Snapshot, Side } from '../../shared/types.ts';
import { CASTLES, dist } from '../../shared/map.ts';
import { LORDS } from './text.ts';
import type { Line, Speech, Voices } from './voices.ts';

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
  paused = false;
  private many: boolean;
  private spoke = -999; private calm = 0; private met = false; private last = new Map<Cue, number>(); private wait = 0; private over = false;
  private side: Side; private voices: Voices; private show: (text: string, speech: Speech | null) => void; private time = 0; readonly lord: Lord; private herald: () => number; private foe: Side;
  /** Own pits and people in the last two snapshots, and the largest own troop seen under his walls. */
  private pits: P[][] = [[], []]; private men: P[][] = [[], []]; private raid = { most: 0, all: 0 };
  /** `herald` sounds before he speaks and returns how long it takes. */
  constructor(lord: Lord, side: Side, foe: Side, voices: Voices, show: (text: string, speech: Speech | null) => void, herald: () => number, many = false) { this.many = many; this.lord = lord; this.foe = foe; this.herald = herald; this.side = side; this.voices = voices; this.show = show; }

  resumeAt(time: number) {
    if (time >= 3) { this.met = true; this.spoke = this.calm = time; }
  }

  receive(s: Snapshot) {
    this.time = s.time;
    if (this.many && (s.out[this.foe] || (s.teams && s.teams[this.foe] === s.teams[this.side]))) { this.dispose(); return; }
    if (!this.met) {
      if (s.time >= 3) {
        this.met = true; this.calm = s.time;
        if (s.time < 12) this.say('start'); else this.spoke = s.time;
      }
      return;
    }
    if (s.time - this.calm > BORED && s.time - this.spoke > BORED) this.say('bored');
    if (this.many) return; // Cannot attribute pits and casualties to a particular opponent.
    this.pits = [this.pits[1], s.towers.filter((t) => t.kind === 'trap' && t.side === this.side)]; this.men = [this.men[1], s.units];
    const army = s.units.filter((u) => u.role !== 'peasant' && u.role !== 'king'), there = army.filter((u) => dist(u, CASTLES[this.foe]) < 70).length, r = this.raid;
    if (there >= r.most) this.raid = { most: there, all: army.length }; else if (there <= r.most * 0.3) { if (r.most >= 5 && r.all - army.length >= 3) this.say('routed'); this.raid = { most: there, all: army.length }; }
  }
  /** A lord only comments on a village exchanged directly with this player. */
  village(previous: Side | null | undefined, owner: Side, narrator: boolean) {
    this.calm = this.time;
    const cue = owner === this.side && previous === this.foe ? 'lost' : owner === this.foe && previous === this.side ? 'took' : null;
    if (!cue || !this.met || !this.voices.has(`${this.lord}-${cue}`) || (narrator && Math.random() < 0.5)) return false;
    return this.say(cue);
  }
  /** Somebody fell into a pit. Only his own pits and the player's people amuse him. */
  pit(at: P) { if (!this.pits.flat().some((p) => dist(p, at) < 1.5) && this.men.flat().some((p) => dist(p, at) < 5)) this.say('pit'); }
  /** Blood on a king: the player's own or the lord's. */
  blood(own: boolean) { this.calm = this.time; if (!this.many) this.say(own ? 'hurt' : 'bleed'); }
  fight() { this.calm = this.time; }
  end(won: boolean) { this.over = false; this.say(won ? 'lose' : 'win', true); this.over = true; }
  dispose() { this.over = true; clearTimeout(this.wait); }

  private say(cue: Cue, now = false) {
    const who = LORDS[this.lord], all = (who.lines as Partial<Record<Cue, readonly string[]>>)[cue]; if (!all || this.over || (!now && this.time - this.spoke < (cue === 'pit' || cue === 'routed' ? SOON : GAP))) return false; this.spoke = this.time;
    const prev = this.last.get(cue), pick = all.map((_, i) => i).filter((i) => all.length < 2 || i !== prev), n = pick[Math.floor(Math.random() * pick.length)]; this.last.set(cue, n);
    // The advisor has the first word. The lord waits for silence, and a remark that is late is worth nothing.
    clearTimeout(this.wait);
    const line = `${this.lord}-${cue}` as Line;
    let heralded = false, attempts = cue === 'start' ? 100 : 45;
    const go = () => {
      if (this.paused) { this.wait = window.setTimeout(go, 200); return; }
      if (this.voices.talking || (cue === 'start' && !this.voices.ready(line, n + 1) && attempts > 0)) {
        if (attempts-- > 0) this.wait = window.setTimeout(go, 200);
        return;
      }
      if (!heralded) { heralded = true; this.wait = window.setTimeout(go, this.herald() * 1000); return; }
      this.show(all[n], this.voices.exact(line, n + 1));
    };
    this.wait = window.setTimeout(go, now ? 2200 : 700);
    return true;
  }
}
