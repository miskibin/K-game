import { CFG } from '../../shared/config.ts';
import { crowded, isShop } from '../../shared/siege.ts';
import type { Goods, Snapshot } from '../../shared/types.ts';
import { tr } from './lang.ts';
import { GOODS } from './text.ts';
import { lackLine, type Line } from './voices.ts';

export interface Remark { line: Line; text: string; bad: boolean }
/** From this much on the goods only lie there. */
const PLENTY = { wood: 500, food: 500, stone: 400, gold: 400 } as const;
/** Seconds: before the first remark, between two of them, until the same one returns, and how long its reason has to last. */
const FIRST = 60, GAP = 75, AGAIN = 300, HOLD = 12;

/** Everything worth telling the owner about his town right now, the most urgent first. It reads only his own snapshot. */
export function remarks(s: Snapshot): Remark[] {
  const out: Remark[] = [], S = CFG.siege, own = s.towers.filter((t) => t.side === s.side), has = (k: string) => own.some((t) => t.kind === k);
  const say = (line: Line, text: string, bad = true) => { out.push({ line, text, bad }); };
  const shops = own.filter((t) => t.id !== null && t.built >= 1 && !t.paused && isShop(t.kind)), full = s.people >= s.limit && !s.free;
  if (shops.some((t) => t.kind === 'hut' && t.lack)) say('news-forest', tr('Las wycięty. Drzewa odrosną z czasem'));
  for (const good of new Set(shops.filter((t) => t.kind !== 'hut' && t.lack).map((t) => t.lack as Goods))) {
    const line = lackLine(good); if (line) say(line, tr('Warsztaty czekają. Brakuje: {what}', { what: GOODS[good][0].toLowerCase() }));
  }
  // Another cottage helps only while the kingdom may still grow, and none is on its way.
  if (full && !crowded(s.side, s.out, own.filter((t) => t.kind === 'cottage')) && !own.some((t) => t.kind === 'cottage' && (t.built < 1 || t.up)))
    if (shops.some((t) => t.crew && t.crew[0] < t.crew[1] && !t.lack && !t.full)) say('news-hands', tr('Brakuje rąk do pracy. Postaw chatę')); else say('news-homes', tr('Brakuje miejsc dla ludzi. Postaw chatę'));
  const c = s.council;
  if (c && c.mood < S.civic.base && c.target < S.civic.base) {
    if (S.civic.taxMood[c.tax] < 0) say('news-taxes', tr('Ludzie narzekają na podatki'));
    if (S.civic.foodMood[c.ration] < 0) say('news-rations', tr('Ludzie chcą większych racji'));
    if (c.mood < S.civic.base - 15) say('news-sad', tr('Ludzie są niezadowoleni'));
  }
  if (c && s.time > 240 && !c.varied && !has('orchard') && (s.stock.apples ?? 0) < 1) say('news-wantfruit', tr('Ludzie chcą owoców i warzyw. Postaw ogród'), false);
  if (c && s.castle >= S.civic.requires.inn! && !c.served && !has('inn')) say('news-wantale', tr('Ludzie chcą piwa. Postaw browar i karczmę'), false);
  if (s.free >= 6) say('news-idle', tr('Wolni ludzie czekają na zajęcie'), false);
  for (const good of Object.keys(PLENTY) as (keyof typeof PLENTY)[]) if ((s.stock[good] ?? 0) >= PLENTY[good]) say(`news-much${good}`, tr('Duży zapas: {what}', { what: GOODS[good][0].toLowerCase() }), false);
  if (c && c.mood >= 80) say('news-happy', tr('Ludzie są zadowoleni'), false);
  return out;
}

/** Decides when the advisor speaks up: one remark at a time, with long pauses, and no topic twice in a short while. */
export class Steward {
  private since = new Map<Line, number>(); private said = new Map<Line, number>(); private next = -1;
  /** `free` is false while something more important is going on. */
  hear(s: Snapshot, free: boolean): Remark | null {
    if (this.next < 0) this.next = s.time + FIRST;
    const all = remarks(s), now = new Set(all.map((r) => r.line));
    for (const line of this.since.keys()) if (!now.has(line)) this.since.delete(line);
    for (const line of now) if (!this.since.has(line)) this.since.set(line, s.time);
    if (!free || s.time < this.next) return null;
    const r = all.find((q) => s.time - this.since.get(q.line)! >= HOLD && s.time - (this.said.get(q.line) ?? -AGAIN) >= AGAIN); if (!r) return null;
    this.said.set(r.line, s.time); this.next = s.time + GAP; return r;
  }
}
