import { CFG } from '../../shared/config.ts';
import { crowded, isShop } from '../../shared/siege.ts';
import type { Goods, Snapshot } from '../../shared/types.ts';
import { tr } from './lang.ts';
import { GOODS } from './text.ts';
import { lackLine, type Line } from './voices.ts';

/** How much a remark matters: 0 holds the town back, 1 is worth knowing, 2 is small talk. */
type Rank = 0 | 1 | 2;
export interface Remark { line: Line; text: string; bad: boolean; rank: Rank }
/** From this much on the goods only lie there. */
const PLENTY = { wood: 500, food: 500, stone: 400, gold: 400 } as const;
/**
 * Seconds for each rank: `gap` since the previous remark (or the start), `quiet` since the advisor or a lord last said anything at all, and
 * `again` until the same remark returns. When there is much talk, small talk waits, and it is dropped once its reason is gone.
 */
const PACE = [{ gap: 90, quiet: 20, again: 300 }, { gap: 150, quiet: 60, again: 540 }, { gap: 300, quiet: 120, again: 1200 }] as const;
/** How many seconds the reason for a remark has to last. */
const HOLD = 12;

/** Everything worth telling the owner about his town right now, the most urgent first. It reads only his own snapshot. */
export function remarks(s: Snapshot): Remark[] {
  const out: Remark[] = [], S = CFG.siege, own = s.towers.filter((t) => t.side === s.side), has = (k: string) => own.some((t) => t.kind === k);
  const say = (rank: Rank, line: Line, text: string, bad = true) => { out.push({ line, text, bad, rank }); };
  const shops = own.filter((t) => t.id !== null && t.built >= 1 && !t.paused && isShop(t.kind)), full = s.people >= s.limit && !s.free;
  if (shops.some((t) => t.kind === 'hut' && t.lack)) say(0, 'news-forest', tr('Las wycięty. Drzewa odrosną z czasem'));
  for (const good of new Set(shops.filter((t) => t.kind !== 'hut' && t.lack).map((t) => t.lack as Goods))) {
    const line = lackLine(good); if (line) say(0, line, tr('Warsztaty czekają. Brakuje: {what}', { what: GOODS[good][0].toLowerCase() }));
  }
  // Another cottage helps only while the kingdom may still grow, and none is on its way.
  if (full && !crowded(s.side, s.out, own.filter((t) => t.kind === 'cottage')) && !own.some((t) => t.kind === 'cottage' && (t.built < 1 || t.up)))
    if (shops.some((t) => t.crew && t.crew[0] < t.crew[1] && !t.lack && !t.full)) say(0, 'news-hands', tr('Brakuje rąk do pracy. Postaw chatę')); else say(0, 'news-homes', tr('Brakuje miejsc dla ludzi. Postaw chatę'));
  const c = s.council;
  if (c && c.mood < S.civic.base && c.target < S.civic.base) {
    if (S.civic.taxMood[c.tax] < 0) say(1, 'news-taxes', tr('Ludzie narzekają na podatki'));
    if (S.civic.foodMood[c.ration] < 0) say(1, 'news-rations', tr('Ludzie chcą większych racji'));
    if (c.mood < S.civic.base - 15) say(1, 'news-sad', tr('Ludzie są niezadowoleni'));
  }
  if (c && s.time > 240 && !c.varied && !has('orchard') && (s.stock.apples ?? 0) < 1) say(1, 'news-wantfruit', tr('Ludzie chcą owoców i warzyw. Postaw ogród'), false);
  if (c && s.castle >= S.civic.requires.inn! && !c.served && !has('inn')) say(1, 'news-wantale', tr('Ludzie chcą piwa. Postaw browar i karczmę'), false);
  if (s.free >= 6) say(1, 'news-idle', tr('Wolni ludzie czekają na zajęcie'), false);
  for (const good of Object.keys(PLENTY) as (keyof typeof PLENTY)[]) if ((s.stock[good] ?? 0) >= PLENTY[good]) say(2, `news-much${good}`, tr('Duży zapas: {what}', { what: GOODS[good][0].toLowerCase() }), false);
  if (c && c.mood >= 80) say(2, 'news-happy', tr('Ludzie są zadowoleni'), false);
  return out.sort((a, b) => a.rank - b.rank);
}

/** Decides when the advisor speaks up: one remark at a time, the important ones first, and the rest only after a longer silence. */
export class Steward {
  private since = new Map<Line, number>(); private said = new Map<Line, number>(); private last = -1;
  /** `free` is false while something more important is going on. `quiet` is how long ago anybody was last heard, in seconds. */
  hear(s: Snapshot, free: boolean, quiet = Infinity): Remark | null {
    if (this.last < 0) this.last = s.time;
    const all = remarks(s), now = new Set(all.map((r) => r.line));
    for (const line of this.since.keys()) if (!now.has(line)) this.since.delete(line);
    for (const line of now) if (!this.since.has(line)) this.since.set(line, s.time);
    if (!free) return null;
    const r = all.find(({ line, rank }) => {
      const p = PACE[rank];
      return s.time - this.last >= p.gap && quiet >= p.quiet && s.time - this.since.get(line)! >= HOLD && s.time - (this.said.get(line) ?? -Infinity) >= p.again;
    });
    if (!r) return null;
    this.said.set(r.line, s.time); this.last = s.time; return r;
  }
}
