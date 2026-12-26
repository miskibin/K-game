import { CFG } from '../../shared/config.ts';
import { allies } from '../../shared/siege.ts';
import type { Bag, Card, Goods, Offer, Side, Snapshot } from '../../shared/types.ts';
import { btn, el } from './dom.ts';
import type { Game } from './game.ts';
import { ICON } from './icons.ts';
import { tr } from './lang.ts';
import * as T from './text.ts';
import { CORNER } from './world/geo.ts';

const GOODS: [Goods, string][] = [['food', tr('Zboże')], ['wood', tr('Drewno')], ['stone', tr('Kamień')], ['iron', tr('Żelazo')], ['arms', tr('Broń')], ['flour', tr('Mąka')], ['bread', tr('Chleb')]], STEP = 10;
export const bag = (b: Bag) => GOODS.filter(([k]) => b[k]).map(([k]) => el('span', { class: 'good' }, el('i', { html: ICON[k] }), el('b', {}, String(b[k]))));

/** Diplomacy of the stronghold mode: a scroll with the other kingdoms, a pair of scales for goods, and cards with what others propose. */
export class Parley {
  readonly button = btn('', () => this.toggle(), 'icon scroll', { hidden: '', 'aria-label': tr('Dyplomacja'), 'data-tip': tr('Dyplomacja (V)'), html: ICON.scroll });
  readonly sheet = el('div', { class: 'panel parley', hidden: '' }); readonly cards = el('div', { class: 'offers' });
  /** The question of the advisor. */
  readonly fate = el('div', { class: 'panel fate', hidden: '' }); private fateId = 0;
  private game: Game | null = null; private give: Bag = {}; private want: Bag = {}; private with: Side | null = null; private key = ''; private sure = 0; private sureT = 0; private known = new Map<number, HTMLElement>();
  bind(g: Game | null) { this.fate.hidden = true; this.fateId = 0; this.game = g; this.button.hidden = !g?.siege; this.sheet.hidden = true; this.with = null; this.key = ''; this.known.clear(); this.cards.replaceChildren(); }
  toggle() { this.sheet.hidden = !this.sheet.hidden; this.key = ''; this.with = null; this.sure = 0; if (this.game?.snap) this.update(this.game.snap, this.game); }

  update(s: Snapshot, g: Game) {
    if (!g.siege) return; const c = s.card ?? null; this.fate.hidden = !c; if (c) { if (c.id !== this.fateId) { this.fateId = c.id; this.fate.replaceChildren(...this.question(c, g)); } (this.fate.lastElementChild as HTMLElement).style.width = `${(c.left / CFG.siege.fate.stand) * 100}%`; [...this.fate.querySelectorAll('.way')].forEach((b, i) => { const { cost } = CFG.siege.fate.cards[c.kind][i]; b.classList.toggle('off', (Object.keys(cost) as Goods[]).some((k) => (s.stock[k] ?? 0) < cost[k]!)); }); }
    const now = s.offers ?? [];
    for (const [id, e] of this.known) if (!now.some((o) => o.id === id)) { e.remove(); this.known.delete(id); }
    for (const o of now) { let e = this.known.get(o.id); if (!e) { e = this.card(o, g); this.known.set(o.id, e); this.cards.append(e); } (e.lastElementChild as HTMLElement).style.width = `${(o.left / CFG.siege.offer) * 100}%`; }
    if (this.sheet.hidden) return; const key = JSON.stringify([s.teams, s.out, s.traitors, this.with, this.give, this.want, this.sure, now.filter((o) => o.from === s.side).map((o) => o.to + o.kind)]); if (key === this.key) return; this.key = key; this.draw(s, g);
  }

  private question(c: Card, g: Game) {
    const [text, ...ways] = T.FATE[c.kind], notes = T.FATE_NOTE[c.kind], sum = (b: Bag, sign: string) => GOODS.filter(([k]) => b[k]).map(([k]) => el('span', { class: `good ${sign === '+' ? 'plus' : 'minus'}` }, el('i', { html: ICON[k] }), el('b', {}, `${sign}${b[k]}`)));
    return [el('header', {}, el('strong', {}, tr('Doradca')), c.kind === 'merchant' || c.kind === 'loggers' || c.kind === 'cake' ? null : el('small', { class: CORNER[c.who] }, tr('Dotyczy: {name}', { name: g.nameOf(c.who) }))), el('p', {}, text),
      el('div', { class: 'ways' }, ...ways.map((w, i) => { const { cost, gain } = CFG.siege.fate.cards[c.kind][i], b = el('button', { type: 'button', class: 'way', onclick: () => g.send({ t: 'choose', id: c.id, pick: i as 0 | 1 }) }, el('b', {}, w), el('u', {}, ...sum(cost, '−'), ...sum(gain, '+')), notes?.[i] ? el('small', {}, notes[i]) : null); return b; })), el('s')];
  }
  private card(o: Offer, g: Game) {
    const own = o.from === g.me, pact = o.kind === 'pact', answer = (yes: boolean) => g.send({ t: 'answer', id: o.id, yes });
    // Goods are shown from the reader's side: first what he gets.
    return el('div', { class: `panel offer ${CORNER[own ? o.to : o.from]}` }, el('strong', {}, g.nameOf(own ? o.to : o.from)), pact ? el('span', { class: 'good' }, el('i', { html: ICON.scroll }), el('b', {}, tr('Sojusz'))) : null,
      ...(pact ? [] : [el('u', { class: 'gets' }, ...bag(own ? o.want : o.give)), el('em', {}, tr('za')), el('u', {}, ...bag(own ? o.give : o.want))]),
      ...(own ? [el('small', {}, tr('czekamy'))] : [btn('✓', () => answer(true), 'yes', { 'aria-label': tr('Zgoda'), 'data-tip': tr('Zgoda') }), btn('✕', () => answer(false), 'no', { 'aria-label': tr('Odmów'), 'data-tip': tr('Odmów') })]), el('s'));
  }

  private draw(s: Snapshot, g: Game) {
    const others = s.out.map((_, q) => q as Side).filter((q) => q !== s.side && !s.out[q]), redo = () => { this.key = ''; if (g.snap) this.update(g.snap, g); }, asked = (q: Side, k: string) => (s.offers ?? []).some((o) => o.from === s.side && o.to === q && o.kind === k), pals = others.some((q) => g.friend(q));
    this.sheet.replaceChildren(...[el('h3', {}, tr('Dyplomacja')), ...others.map((q) => {
      const ally = g.friend(q), can = allies(s.side, q, s.teams ?? [], s.out);
      return el('div', { class: `realm ${CORNER[q]}` }, el('strong', {}, g.nameOf(q)), el('span', { class: ally ? 'ally' : '' }, ally ? tr('Sojusznik') : s.traitors?.includes(q) ? tr('Zdrajca') : tr('Rywal')),
        btn(tr('Handel'), () => { this.with = this.with === q ? null : q; this.give = {}; this.want = {}; redo(); }, this.with === q ? 'on' : ''), can ? btn(tr('Sojusz'), () => g.send({ t: 'pact', to: q }), '', asked(q, 'pact') ? { disabled: '' } : {}) : null);
    }), this.with !== null && others.includes(this.with) ? this.scales(s, g, this.with, redo) : null,
    // The price of this stays a secret until it is paid.
    pals ? btn(this.sure ? tr('Na pewno?') : others.every((q) => g.friend(q)) ? tr('Zerwij sojusz') : tr('Zdradź sojuszników'), () => { if (!this.sure) { this.sure = 1; clearTimeout(this.sureT); this.sureT = window.setTimeout(() => { this.sure = 0; redo(); }, 4000); redo(); return; } this.sure = 0; g.send({ t: 'betray' }); this.sheet.hidden = true; }, `betray ${this.sure ? 'sure' : ''}`) : null].filter((e) => e !== null));
  }

  private scales(s: Snapshot, g: Game, to: Side, redo: () => void) {
    const side = (b: Bag, title: string, top: (k: Goods) => number) => el('div', { class: 'pan' }, el('span', {}, title), ...GOODS.map(([k, name]) => { const add = (n: number) => { const v = Math.max(0, Math.min(top(k), (b[k] ?? 0) + n)); if (v) b[k] = v; else delete b[k]; redo(); }; return el('div', { class: b[k] ? 'some' : '' }, el('i', { html: ICON[k], 'data-tip': name }), btn('−', () => add(-STEP), 'step', { 'aria-label': tr('Mniej: {what}', { what: name }) }), el('b', {}, String(b[k] ?? 0)), btn('+', () => add(STEP), 'step', { 'aria-label': tr('Więcej: {what}', { what: name }) })); }));
    const gives = Object.keys(this.give).length > 0, wants = Object.keys(this.want).length > 0;
    return el('div', { class: 'scales' }, side(this.give, tr('Dajesz'), (k) => Math.floor((s.stock[k] ?? 0) / STEP) * STEP), side(this.want, tr('Chcesz'), () => 990),
      btn(wants || !gives ? tr('Zaproponuj') : tr('Podaruj'), () => { g.send({ t: 'offer', to, give: { ...this.give }, want: { ...this.want } }); this.with = null; redo(); }, 'main', gives || wants ? {} : { disabled: '' }));
  }
}
