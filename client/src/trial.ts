import { HAMLETS, HOMES, dist } from '../../shared/map.ts';
import type { DeedView } from '../../shared/deeds.ts';
import type { P, Side, Snapshot } from '../../shared/types.ts';
import { CFG } from '../../shared/config.ts';
import { el } from './dom.ts';
import type { Advice } from './game.ts';
import { ICON } from './icons.ts';
import { tr } from './lang.ts';
import { GOODS, time } from './text.ts';

/* What the page says about a skirmish with a goal of its own: the panel under the treasury, and what the advisor thinks of it. */

const write = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; };
const MARK = { night: 'eye', march: 'fight', fair: 'gold', bells: 'flag' } as const;

/** The goal of the skirmish and how close everybody is to it. A click leads to what matters now. */
export class TrialPanel {
  private icon = el('i'); private title = el('b'); private line = el('small');
  private ours = el('s'); private theirs = el('s'); private bars = el('div', { class: 'bars' }, this.ours, this.theirs);
  onPick: () => void = () => {};
  readonly root = el('button', { type: 'button', class: 'panel trial', hidden: '', onclick: () => this.onPick() }, this.icon, el('div', {}, this.title, this.bars, this.line));
  private kind = '';
  update(s: Snapshot) {
    const d = s.deed; this.root.hidden = !d; if (!d) return;
    if (this.kind !== d.t) { this.kind = d.t; this.icon.innerHTML = ICON[MARK[d.t]]; this.root.dataset.t = d.t; }
    const fill = (a: number, b: number | null) => { this.ours.style.setProperty('--k', a.toFixed(3)); this.theirs.hidden = b === null; if (b !== null) this.theirs.style.setProperty('--k', b.toFixed(3)); };
    const mine = s.teams?.[s.side] ?? 0, other = (s.teams ?? []).find((t) => t !== mine) ?? mine;
    if (d.t === 'night') {
      write(this.title, tr('Do świtu: {time}', { time: time(d.left) })); fill(1 - d.left / d.of, null);
      write(this.line, d.beasts ? tr('Fala {n} z {all} · bestie: {k}', { n: d.wave, all: d.waves, k: d.beasts }) : d.next ? tr('Fala {n} z {all} za {time}', { n: d.wave + 1, all: d.waves, time: time(d.next) }) : d.wave < d.waves ? tr('Słychać wycie') : tr('To była ostatnia fala'));
    } else if (d.t === 'march') {
      write(this.title, tr('Do zmroku: {time}', { time: time(d.left) })); fill(1 - d.left / d.of, null);
      write(this.line, tr('Wioski, w których czekają ochotnicy: {n}', { n: d.bands.filter((b) => b).length }));
    } else if (d.t === 'fair') {
      write(this.title, tr('Złoto: {a} do {b} · cel {n}', { a: d.gold[mine], b: d.gold[other], n: d.goal })); fill(Math.min(1, d.gold[mine] / d.goal), Math.min(1, d.gold[other] / d.goal));
      write(this.line, tr('Kupcy szaleją: {good} ×{n}, jeszcze {time}', { good: GOODS[d.craze][0].toLowerCase(), n: d.times, time: time(d.left) }));
    } else {
      write(this.title, tr('Uderzenia: {a} do {b} · cel {n}', { a: d.song[mine], b: d.song[other], n: d.goal })); fill(Math.min(1, d.song[mine] / d.goal), Math.min(1, d.song[other] / d.goal));
      write(this.line, tr('Dzwon za {time} · wioski {a} do {b}', { time: time(d.left), a: d.held[mine], b: d.held[other] }));
    }
  }
}

/** The advisor in such a skirmish, or null when his ordinary advice is good enough. `next` is that advice, and `men` are soldiers free to go. */
export function trialAdvice(s: Snapshot, d: DeedView, next: Advice, men: number[], friend: (q: Side) => boolean, foe: Side): Advice | null {
  const home = HOMES[s.side], storm = next.at === HOMES[foe];
  const near = (ok: (i: number) => boolean) => HAMLETS.map((h, i) => ({ h, i, d: dist(h, home) })).filter((q) => ok(q.i)).sort((a, b) => a.d - b.d)[0]?.h;
  if (d.t === 'night') {
    const beast = s.foes.filter((f) => (f.role === 'wolf' || f.role === 'troll') && dist(f, home) < 62).sort((a, b) => dist(a, home) - dist(b, home))[0];
    if (beast) return { icon: 'fight', text: tr('Bestie pod zamkiem!'), at: beast, pick: men, urgent: true };
    return storm ? { icon: 'wall', text: tr('Wzmocnij mury przed następną falą'), at: home } : null;
  }
  if (d.t === 'march') {
    const late = d.left < d.of * 0.4, lead = s.units.find((u) => men.includes(u.id)) ?? home;
    const village = HAMLETS.map((h, i) => ({ h, i, d: dist(h, lead) })).filter((q) => d.bands[q.i] && dist(q.h, HOMES[foe]) > CFG.siege.defence.town).sort((a, b) => a.d - b.d)[0]?.h;
    if (village && !late) return { icon: 'flag', text: tr('Odbij wioskę. Czekają tam ochotnicy'), at: village, pick: men, why: tr('W odbitych wioskach goją się rany') };
    return { icon: 'king', text: tr('Zdobądź zamek przed zmrokiem'), at: HOMES[foe], pick: men, urgent: late };
  }
  if (d.t === 'fair') {
    const lot = CFG.siege.civic.prices[d.craze][0];
    if ((s.stock[d.craze] ?? 0) >= lot) return { icon: 'chest', text: tr('Sprzedaj, póki kupcy szaleją: {good}', { good: GOODS[d.craze][0].toLowerCase() }), at: null, why: tr('Płacą ×{n}', { n: d.times }) };
    return storm || next.icon === 'knight' || next.icon === 'archer' || next.icon === 'ram' ? { icon: 'chest', text: tr('Sprzedawaj nadwyżki'), at: null, why: tr('Na jarmarku liczy się złoto, nie wojsko') } : null;
  }
  const village = near((i) => { const o = s.hamlets[i].owner; return (o === null || !friend(o)) && s.hamlets[i].flag?.side !== s.side; });
  return storm && village ? { icon: 'flag', text: tr('Zajmij wioskę, zanim uderzy dzwon'), at: village, pick: men } : null;
}
/** Names of the three roads the beasts take. */
export const wayName = (w: 'east' | 'north' | 'south') => (w === 'east' ? tr('od wschodu') : w === 'north' ? tr('od północy') : tr('od południa'));
/** Villages where a band still waits. */
export const waiting = (d: DeedView | undefined): P[] => (d?.t === 'march' ? HAMLETS.filter((_, i) => d.bands[i]) : []);
