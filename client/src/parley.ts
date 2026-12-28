import { CFG } from '../../shared/config.ts';
import { HAMLETS, dist } from '../../shared/map.ts';
import { isFighter } from '../../shared/sim.ts';
import { allies } from '../../shared/siege.ts';
import { shortfall, type Bag, type Card, type Goods, type Offer, type Side, type Snapshot, type Terms } from '../../shared/types.ts';
import { btn, el } from './dom.ts';
import { deficitRow, showDeficit } from './forge.ts';
import type { Game } from './game.ts';
import { ICON } from './icons.ts';
import { tr } from './lang.ts';
import * as T from './text.ts';
import { CORNER } from './world/geo.ts';

const D = CFG.siege.diplomacy;
const GOODS: [Goods, string][] = [['food', tr('Zboże')], ['wood', tr('Drewno')], ['stone', tr('Kamień')], ['iron', tr('Żelazo')], ['arms', tr('Broń')], ['flour', tr('Mąka')], ['bread', tr('Chleb')]], STEP = 10;
export const bag = (b: Bag) => GOODS.filter(([k]) => b[k]).map(([k]) => el('span', { class: 'good' }, el('i', { html: ICON[k] }), el('b', {}, String(b[k]))));

/** Diplomacy of the stronghold mode: a scroll with the other kingdoms, a pair of scales for goods, and cards with what others propose. */
export class Parley {
  readonly button = btn('', () => this.toggle(), 'icon scroll', { hidden: '', 'aria-label': tr('Dyplomacja'), 'data-tip': tr('Dyplomacja (V)'), html: ICON.scroll });
  readonly sheet = el('div', { class: 'panel parley', hidden: '' }); readonly cards = el('div', { class: 'offers' });
  /** The question of the advisor. */
  readonly fate = el('div', { class: 'panel fate', hidden: '' }); private fateId = 0;
  private plan: Side | null = null;
  private accords = el('div', { class: 'treaties' });
  private game: Game | null = null; private give: Bag = {}; private want: Bag = {}; private with: Side | null = null; private key = ''; private sure = 0; private sureT = 0; private known = new Map<number, HTMLElement>();
  bind(g: Game | null) { this.fate.hidden = true; this.fateId = 0; this.game = g; this.button.hidden = !g?.siege; this.sheet.hidden = true; this.with = null; this.key = ''; this.known.clear(); this.plan = null; this.accords.replaceChildren(); this.cards.replaceChildren(this.accords); }
  /** Told before the sheet opens, so that whatever stands in its place can close. */
  onOpen = () => {};
  toggle() { if (this.sheet.hidden) this.onOpen(); this.sheet.hidden = !this.sheet.hidden; this.key = ''; this.with = null; this.plan = null; this.sure = 0; if (this.game?.snap) this.update(this.game.snap, this.game); }

  update(s: Snapshot, g: Game) {
    if (!g.siege) return;
    const c = s.card;
    this.fate.hidden = !c;
    if (c) {
      if (c.id !== this.fateId) { this.fateId = c.id; this.fate.replaceChildren(...this.question(c, g)); }
      (this.fate.lastElementChild as HTMLElement).style.width = `${(c.left / CFG.siege.fate.stand) * 100}%`;
      this.fate.querySelectorAll<HTMLElement>('.way').forEach((b, i) => {
        const missing = shortfall(s.stock, CFG.siege.fate.cards[c.kind][i].cost);
        b.classList.toggle('off', !!missing);
        showDeficit(b.querySelector<HTMLElement>('.deficit')!, missing);
      });
    }
    const now = s.offers ?? [];
    for (const [id, e] of this.known) if (!now.some((o) => o.id === id)) { e.remove(); this.known.delete(id); }
    for (const o of now) {
      let e = this.known.get(o.id);
      if (!e) { e = this.card(o, g); this.known.set(o.id, e); this.cards.append(e); }
      const row = e.querySelector<HTMLElement>('.deficit');
      if (row) showDeficit(row, shortfall(s.stock, o.terms ? { wood: D.tribute } : o.want));
      (e.lastElementChild as HTMLElement).style.width = `${(o.left / (o.terms ? D.answer : CFG.siege.offer)) * 100}%`;
    }
    const lines = (s.accords ?? []).map(a => {
      const who = g.nameOf(a.from === s.side ? a.to : a.from);
      if (a.terms.kind === 'joint') {
        const name = g.nameOf(a.terms.target);
        return a.marchIn ? tr('{who} · Wymarsz na {name} za {n} s', { who, name, n:a.marchIn })
          : tr('{who} · Atak na {name} · {n} s', { who, name, n:a.left });
      }
      return tr('{who} · Ochrona wsi · {n} s', { who, n:a.left });
    });
    if (this.accords.textContent !== lines.join('')) this.accords.replaceChildren(...lines.map(line => el('div', {class:'panel'}, line)));
    if (this.sheet.hidden) return;
    const choices = this.plan === null ? [] : this.options(s,g,this.plan);
    const talks = now.filter(o => o.terms).map(o => o.id);
    const signed = s.accords?.map(a => [a.from, a.to, a.terms.kind]);
    const key = JSON.stringify([talks, signed, this.plan, choices, this.plan === null ? null : s.proposalWait, s.teams, s.out, s.traitors, this.with, this.give, this.want, this.sure, now.filter((o) => o.from === s.side).map((o) => o.to + o.kind)]); if (key !== this.key) { this.key = key; this.draw(s, g, choices); }
    const row = this.sheet.querySelector<HTMLElement>('.scales .deficit');
    if (row) showDeficit(row, shortfall(s.stock, this.give));
  }

  private question(c: Card, g: Game) {
    const [text, ...ways] = T.FATE[c.kind], notes = T.FATE_NOTE[c.kind], sum = (b: Bag, sign: string) => GOODS.filter(([k]) => b[k]).map(([k]) => el('span', { class: `good ${sign === '+' ? 'plus' : 'minus'}` }, el('i', { html: ICON[k] }), el('b', {}, `${sign}${b[k]}`)));
    return [el('header', {}, el('strong', {}, tr('Doradca')), c.kind === 'merchant' || c.kind === 'loggers' || c.kind === 'cake' ? null : el('small', { class: CORNER[c.who] }, tr('Dotyczy: {name}', { name: g.nameOf(c.who) }))), el('p', {}, text),
      el('div', { class: 'ways' }, ...ways.map((w, i) => { const { cost, gain } = CFG.siege.fate.cards[c.kind][i], b = el('button', { type: 'button', class: 'way', onclick: () => { if (!g.short(cost)) g.send({ t: 'choose', id: c.id, pick: i as 0 | 1 }); } }, el('b', {}, w), el('u', {}, ...sum(cost, '−'), ...sum(gain, '+')), deficitRow(), notes?.[i] ? el('small', {}, notes[i]) : null); return b; })), el('s')];
  }
  private card(o: Offer, g: Game) {
    const own = o.from === g.me, pact = o.kind === 'pact', answer = (yes: boolean) => { if (!yes || !g.short(o.want)) g.send({ t: 'answer', id: o.id, yes }); };
    if (o.terms) {
      const t = o.terms, joint = t.kind === 'joint';
      const title = joint ? tr('Wspólny atak na {name}', {name:g.nameOf(t.target)}) : tr('Żądanie wsi · {name}', {name:T.hamlet(t.hamlet)});
      return el('div', {class:`panel offer terms ${CORNER[own ? o.to : o.from]}`},
        el('strong', {}, g.nameOf(own ? o.to : o.from)), el('b', {}, title),
        el('small', {}, this.explain(joint,own)),
        own ? el('small', {}, tr('czekamy')) : el('div', {},
          btn(joint ? tr('Zgoda') : tr('Oddaj wieś'), () => answer(true), joint ? 'yes' : ''),
          joint ? null : btn(tr('Zapłać {n} drewna', {n:D.tribute}), () => { if (!g.short({wood:D.tribute})) g.send({t:'answer',id:o.id,yes:true,tribute:true}); }, 'tribute'),
          btn(tr('Odmów'), () => answer(false), 'no')), own || joint ? null : deficitRow(), el('s'));
    }
    // Goods are shown from the reader's side: first what he gets.
    return el('div', { class: `panel offer ${CORNER[own ? o.to : o.from]}` }, el('strong', {}, g.nameOf(own ? o.to : o.from)), pact ? el('span', { class: 'good' }, el('i', { html: ICON.scroll }), el('b', {}, tr('Sojusz'))) : null,
      ...(pact ? [] : [el('u', { class: 'gets' }, ...bag(own ? o.want : o.give)), el('em', {}, tr('za')), el('div', {}, el('u', {}, ...bag(own ? o.give : o.want)), own ? null : deficitRow())]),
      ...(own ? [el('small', {}, tr('czekamy'))] : [btn('✓', () => answer(true), 'yes', { 'aria-label': tr('Zgoda'), 'data-tip': tr('Zgoda') }), btn('✕', () => answer(false), 'no', { 'aria-label': tr('Odmów'), 'data-tip': tr('Odmów') })]), el('s'));
  }

  private explain(joint: boolean, own: boolean) {
    if (joint) return tr('Wymarsz {n} s po zawarciu umowy.', {n:D.march});
    return own ? tr('Rywal może oddać wieś lub zapłacić {wood} drewna. Przez {n} s nie zajmiesz jego obecnych wsi. Walki trwają.', {wood:D.tribute,n:D.protection})
      : tr('Po zapłacie lub oddaniu wsi rywal przez {n} s nie zajmie twoich obecnych wsi. Przez ten czas nie odbijesz oddanej wsi. Walki trwają.', {n:D.protection});
  }

  private options(s: Snapshot, g: Game, to: Side): Terms[] {
    if (g.friend(to)) {
      if (s.units.filter(u => isFighter(u.role)).length < CFG.bots.negotiation.force) return [];
      return s.out.flatMap((dead,q) => dead || q === s.side || g.friend(q as Side) ? [] : [{kind:'joint',target:q as Side}]);
    }
    return s.hamlets.flatMap((h,i) => {
      if (h.owner !== to) return [];
      const near = s.units.filter(u => isFighter(u.role) && !u.high && dist(u,HAMLETS[i]) < D.vicinity);
      return near.length >= D.pressure && near.some(u => dist(u,HAMLETS[i]) < CFG.captureRadius) ? [{kind:'demand',hamlet:i}] : [];
    });
  }

  private proposal(s: Snapshot, g: Game, to: Side, choices: Terms[]) {
    const ally = g.friend(to);
    const busy = s.offers?.some(o => o.terms && (o.from === s.side || o.from === to)) ||
      s.accords?.some(a => (ally && a.terms.kind === 'joint') || a.from === to || a.to === to);
    const hint = s.proposalWait ? tr('Kolejna propozycja za {n} s', {n:s.proposalWait}) : busy ? tr('Negocjacje lub umowa w toku')
      : choices.length ? '' : ally ? tr('Potrzeba {n} żołnierzy i wspólnego wroga.', {n:CFG.bots.negotiation.force})
      : tr('Podeślij {n} żołnierzy na {r} m od wrogiej wsi. Jeden musi stać przy fladze.', {n:D.pressure,r:D.vicinity});
    return el('div', {class:'proposal'}, el('strong',{},g.nameOf(to)), el('small',{},this.explain(ally,true)),
      hint ? el('small',{},hint) : el('div',{},...choices.map(terms =>
        btn(terms.kind === 'joint' ? tr('Wspólny atak na {name}', {name:g.nameOf(terms.target)}) : tr('Żądaj wsi · {name}', {name:T.hamlet(terms.hamlet)}),
          () => g.send({t:'propose',to,terms})))));
  }

  private draw(s: Snapshot, g: Game, choices: Terms[]) {
    const others = s.out.map((_, q) => q as Side).filter((q) => q !== s.side && !s.out[q]), redo = () => { this.key = ''; if (g.snap) this.update(g.snap, g); }, asked = (q: Side, k: string) => (s.offers ?? []).some((o) => o.from === s.side && o.to === q && o.kind === k), pals = others.some((q) => g.friend(q));
    this.sheet.replaceChildren(...[el('h3', {}, tr('Dyplomacja')), ...others.map((q) => {
      const ally = g.friend(q), can = allies(s.side, q, s.teams ?? [], s.out);
      return el('div', { class: `realm ${CORNER[q]}` }, el('strong', {}, g.nameOf(q)), el('span', { class: ally ? 'ally' : '' }, ally ? tr('Sojusznik') : s.traitors?.includes(q) ? tr('Zdrajca') : tr('Rywal')),
        btn(ally ? tr('Atak') : tr('Żądaj'), () => { this.with = null; this.plan = this.plan === q ? null : q; redo(); }, this.plan === q ? 'on' : ''),
        btn(tr('Handel'), () => { this.plan = null; this.with = this.with === q ? null : q; this.give = {}; this.want = {}; redo(); }, this.with === q ? 'on' : ''), can ? btn(tr('Sojusz'), () => g.send({ t: 'pact', to: q }), '', asked(q, 'pact') ? { disabled: '' } : {}) : null);
     }),
    this.plan !== null && others.includes(this.plan) ? this.proposal(s,g,this.plan,choices) : null,
    this.with !== null && others.includes(this.with) ? this.scales(s, g, this.with, redo) : null,
    // The price of this stays a secret until it is paid.
    pals ? btn(this.sure ? tr('Na pewno?') : others.every((q) => g.friend(q)) ? tr('Zerwij sojusz') : tr('Zdradź sojuszników'), () => { if (!this.sure) { this.sure = 1; clearTimeout(this.sureT); this.sureT = window.setTimeout(() => { this.sure = 0; redo(); }, 4000); redo(); return; } this.sure = 0; g.send({ t: 'betray' }); this.sheet.hidden = true; }, `betray ${this.sure ? 'sure' : ''}`) : null].filter((e) => e !== null));
  }

  private scales(s: Snapshot, g: Game, to: Side, redo: () => void) {
    const side = (b: Bag, title: string, top: (k: Goods) => number) => el('div', { class: 'pan' }, el('span', {}, title), ...GOODS.map(([k, name]) => { const add = (n: number) => { const v = Math.max(0, Math.min(top(k), (b[k] ?? 0) + n)); if (v) b[k] = v; else delete b[k]; redo(); }; return el('div', { class: b[k] ? 'some' : '' }, el('i', { html: ICON[k], 'data-tip': name }), btn('−', () => add(-STEP), 'step', { 'aria-label': tr('Mniej: {what}', { what: name }) }), el('b', {}, String(b[k] ?? 0)), btn('+', () => add(STEP), 'step', { 'aria-label': tr('Więcej: {what}', { what: name }) })); }));
    const gives = Object.keys(this.give).length > 0, wants = Object.keys(this.want).length > 0;
    return el('div', { class: 'scales' }, side(this.give, tr('Dajesz'), (k) => Math.floor((s.stock[k] ?? 0) / STEP) * STEP), side(this.want, tr('Chcesz'), () => 990),
      deficitRow(), btn(wants || !gives ? tr('Zaproponuj') : tr('Podaruj'), () => { if (g.short(this.give)) return; g.send({ t: 'offer', to, give: { ...this.give }, want: { ...this.want } }); this.with = null; redo(); }, 'main', gives || wants ? {} : { disabled: '' }));
  }
}
