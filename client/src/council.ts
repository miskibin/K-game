import { arrivalRate } from '../../shared/siege.ts';
import { CFG } from '../../shared/config.ts';
import type { Commodity, Order, Rate, Snapshot } from '../../shared/types.ts';
import { el } from './dom.ts';
import { ICON } from './icons.ts';
import { tr } from './lang.ts';
import { GOODS, ROLE } from './text.ts';
import { price } from './forge.ts';

const c = CFG.siege.civic;
const names = [tr('Gród'), tr('Warownia'), tr('Cytadela')];
const unlocks = [tr('Chmiel, browar, karczma, targ i husaria'), tr('Templariusze, katapulty i najwyższe baszty')];
const labels = {
  tax: [tr('Brak'), tr('Zwykłe'), tr('Wysokie')],
  ration: [tr('Głodowe'), tr('Zwykłe'), tr('Obfite')],
};
const image = (k: keyof typeof ICON) => el('i', { html: ICON[k] });
const write = (node: HTMLElement, value: string) => {
  if (node.textContent !== value) node.textContent = value;
};

/** A single panel for the keep and market. Never rebuild a button while the pointer is down. */
export class CouncilPanel {
  private gameSend: ((o: Order) => void) | null = null;
  private status = el('strong');
  private coins = el('strong');
  private title = el('strong');
  private summary = el('span');
  private effect = el('small');
  private stores = el('div', { class: 'civic-stock' });
  private upgrade = el('button', { type: 'button', onclick: () => this.gameSend?.({ t: 'fort' }) });
  private hint = el('small');
  private buttons: [HTMLButtonElement, 'tax' | 'ration', Rate][] = [];
  private stock = new Map<Commodity, HTMLElement>();
  private lots = new Map<Commodity, [HTMLButtonElement, HTMLButtonElement]>();
  private market = el('div', { class: 'civic-lots' });
  private wait = el('small');
  private level = -1;
  readonly toggle = el(
    'button',
    { type: 'button', class: 'civic-toggle panel', onclick: () => this.open(!!this.root.hidden), 'aria-label': tr('Zarządzaj osadą') },
    image('fort'),
    this.status,
    image('gold'),
    this.coins
  );
  readonly root = el('section', { class: 'council panel', hidden: true });

  constructor() {
    const row = (key: 'tax' | 'ration', name: string) =>
      el(
        'div',
        { class: 'rates' },
        el('b', {}, name),
        ...labels[key].map((label, i) => {
          const value = i as Rate;
          const b = el('button', { type: 'button', onclick: () => this.gameSend?.({ t: 'policy', key, value }) }, label);
          this.buttons.push([b, key, value]);
          return b;
        })
      );
    for (const good of Object.keys(c.prices) as Commodity[]) {
      const [n, bid, ask] = c.prices[good];
      const button = (buy: boolean) =>
        el(
          'button',
          { type: 'button', onclick: () => this.gameSend?.({ t: 'trade', good, buy }) },
          buy ? tr('Kup') : tr('Sprzedaj'),
          image('gold'),
          String(buy ? bid : ask)
        );
      const buy = button(true),
        sell = button(false),
        count = el('b');
      this.lots.set(good, [buy, sell]);
      this.stock.set(good, count);
      this.market.append(el('div', {}, image(good), el('span', {}, GOODS[good][0] + ' ×' + n), count, buy, sell));
    }
    this.root.append(
      el('header', {}, this.title, el('button', { type: 'button', 'aria-label': tr('Zamknij'), onclick: () => this.open(false) }, '×')),
      this.summary,
      this.effect,
      row('tax', tr('Podatki')),
      row('ration', tr('Racje')),
      this.stores,
      this.upgrade,
      this.hint,
      el('header', {}, ROLE.market, this.wait),
      this.market
    );
    this.open(false);
  }

  bind(send: ((o: Order) => void) | null) {
    this.gameSend = send;
    this.toggle.hidden = !send;
    this.open(false);
  }
  open(on = true) {
    this.root.hidden = !on;
    this.toggle.setAttribute('aria-expanded', String(on));
  }
  update(s: Snapshot) {
    const m = s.council;
    if (!m) return;
    write(this.status, names[s.castle] + ' · ' + m.mood + '/100');
    write(this.coins, String(s.stock.gold ?? 0));
    if (this.root.hidden) return;
    write(this.title, names[s.castle]);
    write(this.summary, tr('Zadowolenie {m} → {t}  ·  Napływ ludzi {rate}%', { m: m.mood, t: m.target, rate: Math.round(100 * arrivalRate(m)) }));
    write(
      this.effect,
      tr('Podatki {g}/min  ·  Racje {r}%  ·  Dieta +{a}  ·  Piwo +{b}', {
        g: m.target === 0 && !s.stock.food && !s.stock.apples ? 0 : Math.round((s.people ?? 0) * c.tax[m.tax]),
        r: Math.round(100 * c.rations[m.ration]),
        a: m.varied ? c.variety : 0,
        b: m.served ? c.tavern : 0,
      })
    );
    for (const [b, key, i] of this.buttons)
      if (b.getAttribute('aria-pressed') !== String(m[key] === i)) b.setAttribute('aria-pressed', String(m[key] === i));
    if (this.level !== s.castle) {
      this.level = s.castle;
      const cost = c.upgrades[s.castle];
      this.upgrade.hidden = !cost;
      if (cost) this.upgrade.replaceChildren(names[s.castle + 1], price(cost));
      write(this.hint, unlocks[s.castle] ?? '');
      this.stores.replaceChildren(...(['apples', 'hops', 'ale'] as const).map((k) => el('span', {}, image(k), GOODS[k][0], el('b'))));
    }
    const cost = c.upgrades[s.castle];
    if (cost) this.upgrade.disabled = Object.entries(cost).some(([k, n]) => (s.stock[k as keyof typeof s.stock] ?? 0) < n);
    (['apples', 'hops', 'ale'] as const).forEach((k, i) => write(this.stores.children[i].lastChild as HTMLElement, String(s.stock[k] ?? 0)));
    const ready = s.towers.some((t) => t.side === s.side && t.kind === 'market' && t.built === 1);
    this.market.hidden = !ready;
    write(this.wait, !ready ? tr('Zbuduj targowisko') : s.tradeWait ? tr('Za {n} s', { n: s.tradeWait }) : tr('W magazynie'));
    if (ready)
      for (const [k, [buy, sell]] of this.lots) {
        const amount = s.stock[k] ?? 0;
        write(this.stock.get(k)!, String(amount));
        buy.disabled = !!s.tradeWait || (s.stock.gold ?? 0) < c.prices[k][1];
        sell.disabled = !!s.tradeWait || amount < c.prices[k][0];
      }
  }
}
