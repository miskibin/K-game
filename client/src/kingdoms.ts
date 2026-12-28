import { CFG } from '../../shared/config.ts';
import { charters } from '../../shared/frontier.ts';
import type { Kingdom } from '../../shared/types.ts';
import { el } from './dom.ts';
import { ICON } from './icons.ts';
import { tr } from './lang.ts';

export const houses = {
  march: {name:tr('Marchia'), shop:tr('Folwark'), soldier:tr('Pikinier')},
  forge: {name:tr('Żelazne Wzgórza'), shop:tr('Kuźnia rodowa'), soldier:tr('Gwardzista')},
  grove: {name:tr('Zielony Bór'), shop:tr('Leśniczówka'), soldier:tr('Łowca')},
};
export const keys = Object.keys(houses) as Kingdom[];
const L = CFG.siege.logistics, more = (k: number) => `+${Math.round((k - 1) * 100)}%`;
/** What each kingdom is about, and in plain words what it gives. */
const gifts: Record<Kingdom, { motto: string; shop: string; soldier: string }> = {
  march: { motto: tr('Chleb i włócznie'), shop: tr('Farmy pracują szybciej'), soldier: tr('Włócznicy biją mocniej') },
  forge: { motto: tr('Żelazo i miecze'), shop: tr('Kuźnie pracują szybciej'), soldier: tr('Rycerze biją mocniej') },
  grove: { motto: tr('Drewno i łuki'), shop: tr('Drwale pracują szybciej'), soldier: tr('Łucznicy biją mocniej') },
};
/** The choice of a kingdom: a window that opens by itself once, when the castle has grown for the first time. Put off, it waits behind a button in the council. */
export class Charter {
  /** In the council: the kingdom that was chosen, or the way back to the question. */
  readonly root = el('div', { class: 'charter', hidden: true });
  readonly dialog = el('section', { class: 'realm-ask', hidden: true, role: 'dialog', 'aria-label': tr('Wybierz swoje królestwo') });
  private shown = ''; private asked = false; private send: (k: Kingdom) => void;
  constructor(send: (k: Kingdom) => void) {
    this.send = send;
    this.dialog.append(
      el('header', {}, el('h2', {}, tr('Wybierz swoje królestwo')), el('p', {}, tr('Twój zamek urósł. Z czego ma słynąć? Wybierasz raz na całą partię.'))),
      el('div', { class: 'realm-cards' }, ...keys.map((k) => el('article', { class: 'of-' + k },
        el('i', { class: 'arms', html: ICON[charters[k].soldier] }), el('h3', {}, houses[k].name), el('p', {}, gifts[k].motto),
        this.gift(charters[k].shop, more(L.industry), gifts[k].shop), this.gift(charters[k].soldier, more(L.specialty), gifts[k].soldier),
        el('button', { type: 'button', class: 'seal', 'aria-label': tr('Wybieram: {name}', { name: houses[k].name }), onclick: () => { this.send(k); this.close(); } }, tr('Wybieram'))))),
      el('button', { type: 'button', class: 'later', onclick: () => this.close() }, tr('Zdecyduję później')));
  }
  private gift(icon: keyof typeof ICON, n: string, text: string) { return el('div', { class: 'gift' }, el('i', { html: ICON[icon] }), el('b', {}, n), el('span', {}, text)); }
  reset() { this.shown = ''; this.asked = false; this.root.hidden = this.dialog.hidden = true; this.root.replaceChildren(); }
  close() { if (this.dialog.hidden) return false; this.dialog.hidden = true; return true; }
  update(k: Kingdom | undefined, castle: number, out: boolean) {
    const now = k ?? (castle && !out ? 'ask' : ''); if (now === this.shown) return; this.shown = now;
    this.root.hidden = !now; if (now !== 'ask') this.dialog.hidden = true;
    if (k) this.root.replaceChildren(el('span', {}, el('i', { html: ICON[charters[k].soldier] }), el('span', {}, el('strong', {}, houses[k].name),
      el('small', {}, `${gifts[k].shop} ${more(L.industry)}`), el('small', {}, `${gifts[k].soldier} ${more(L.specialty)}`))));
    else if (now) {
      this.root.replaceChildren(el('button', { type: 'button', onclick: () => { this.dialog.hidden = false; } }, tr('Wybierz swoje królestwo'), ' ›'));
      if (!this.asked) { this.asked = true; this.dialog.hidden = false; }
    }
  }
}
