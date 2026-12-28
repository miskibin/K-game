import { arrivalRate } from '../../shared/siege.ts';
import { CFG } from '../../shared/config.ts';
import { shortfall, type Bag, type Commodity, type Order, type Rate, type Snapshot } from '../../shared/types.ts';
import { el } from './dom.ts';
import { ICON } from './icons.ts';
import { tr } from './lang.ts';
import { GOODS } from './text.ts';
import { deficitRow, price, showDeficit } from './forge.ts';

const c = CFG.siege.civic;
const names = [tr('Gród'), tr('Warownia'), tr('Cytadela')];
const unlocks = [tr('Chmiel, browar, karczma, targ i husaria'), tr('Templariusze, katapulty i najwyższe baszty')];
const labels = {
  tax: [tr('Brak'), tr('Zwykłe'), tr('Wysokie')],
  ration: [tr('Głodowe'), tr('Zwykłe'), tr('Obfite')],
};
const image = (k: keyof typeof ICON) => el('i', { html: ICON[k] });
const crest = () => el('i',{html:`<svg viewBox="0 0 36 36" aria-hidden="true">
  <path d="M3 11l9 7 6-12 6 12 9-7-4 16H7z" fill="#edaa30" stroke="#632610" stroke-width="2" stroke-linejoin="round"/>
  <path d="M3 11l9 7 6-12 6 12 9-7-6 10H9z" fill="#ffe698"/>
  <path d="M6 25h24v4H6z" fill="#efb444" stroke="#78391a"/><path d="M7 25h22M8 16l2 5m18-5-2 5" stroke="#fff1a5" stroke-width="1.7"/>
  <path d="M18 14l3 5-3 4-3-4z" fill="#ae3630" stroke="#fff29d"/>
  <g fill="#fff1a3" stroke="#a35719"><circle cx="3" cy="10" r="2.1"/><circle cx="18" cy="6" r="2.3"/><circle cx="33" cy="10" r="2.1"/></g>
</svg>`});
const write = (node: HTMLElement, value: string) => {
  if (node.textContent !== value) node.textContent = value;
};

/** Gold from taxes in a minute. */
export const income = (s: Snapshot) =>
  !s.council || (s.council.target === 0 && !s.stock.food && !s.stock.apples) ? 0 : Math.round((s.people ?? 0) * c.tax[s.council.tax]);
/** How the people feel, as a face: the number alone does not say whether it is good. */
const smile = (cheer: string) => {
  const [skin, mouth] = { good: ['#8fd05a', 'M7 14q5 6 10 0'], fair: ['#ffd15c', 'M7.500 15.500h9'], bad: ['#ff7a66', 'M7 17.500q5-6 10 0'] }[cheer]!;
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="${skin}" stroke="#2e1d15" stroke-width="1.500"/><path d="${mouth}" fill="none" stroke="#2e1d15" stroke-width="2" stroke-linecap="round"/><circle cx="8.500" cy="9.500" r="1.500" fill="#2e1d15"/><circle cx="15.500" cy="9.500" r="1.500" fill="#2e1d15"/></svg>`;
};

/** A single panel for the keep and market. Never rebuild a button while the pointer is down. */
export class CouncilPanel {
  private gameSend: ((o: Order, cost?: Bag) => void) | null = null;
  private status = el('b');
  private face = el('i');
  private cheer = '';
  /** The page closes the village ledger first, since both stand in the same place. */
  onOpen = () => this.open();
  private title = el('strong');
  private tier = el('small');
  private mood = el('b');
  private target = el('span');
  private bar = el('div', { class: 'civic-meter' }, el('s'), el('i'));
  private arrivals = el('b');
  private diet = el('b');
  private ale = el('b');
  private tax = el('b');
  private ration = el('b');
  private purse = el('b');
  private tabs = [
    el('button', { type: 'button', onclick: () => this.page(false) }, crest(), tr('Rada')),
    el('button', { type: 'button', onclick: () => this.page(true) }, image('market'), tr('Handel')),
  ];
  private orders = el('div', { class: 'decrees' });
  private ledger = el('div', { class: 'ledger' });
  private stores = el('div', { class: 'civic-stock' });
  private upgrade = el('button', { class: 'fort-up', type: 'button', onclick: () => this.latest && this.gameSend?.({ t: 'fort' }, c.upgrades[this.latest.castle]) });
  private hint = el('small');
  private buttons: [HTMLButtonElement, 'tax' | 'ration', Rate][] = [];
  private stock = new Map<Commodity, HTMLElement>();
  private lots = new Map<Commodity, [HTMLButtonElement, HTMLButtonElement]>();
  private market = el('div', { class: 'civic-lots' });
  /** By hand, or what the market is to do by itself. */
  private modes = [false, true].map((auto) => el('button', { type: 'button', onclick: () => this.automatic(auto) }, auto ? tr('Automatycznie') : tr('Ręcznie')));
  private auto = false;
  private limits = new Map<Commodity, [HTMLElement, HTMLElement]>();
  /** Clicks the server has not answered yet, so that quick ones add up. */
  private wish = new Map<Commodity, { buy: number; sell: number | null; at: number }>();
  private wait = el('small');
  private level = -1;
  private latest?: Snapshot;
  readonly toggle = el(
    'button',
    { type: 'button', class: 'purse civic-toggle', onclick: () => (this.root.hidden ? this.onOpen() : this.open(false)), 'aria-label': tr('Zarządzaj osadą'), 'data-tip': '' },
    this.face,
    el('div', {}, this.status)
  );
  readonly root = el('section', { class: 'council panel', hidden: true });

  constructor() {
    const row = (key: 'tax' | 'ration', name: string) =>
      el(
        'div',
        { class: 'rates' },
        el('div', {}, image(key === 'tax' ? 'gold' : 'bread'), el('strong', {}, name), key === 'tax' ? this.tax : this.ration),
        ...labels[key].map((label, i) => {
          const value = i as Rate;
          const b = el('button', { type: 'button', onclick: () => this.gameSend?.({ t: 'policy', key, value }) }, label);
          this.buttons.push([b, key, value]);
          return b;
        })
      );
    this.market.append(
      el(
        'div',
        { class: 'lot-head' },
        el('span', {}, tr('Towar')),
        el('span', {}, tr('Zapas')),
        el('span', { class: 'by-hand' }, tr('Kup')),
        el('span', { class: 'by-hand' }, tr('Sprzedaj')),
        el('span', { class: 'by-itself' }, tr('Kupuj poniżej')),
        el('span', { class: 'by-itself' }, tr('Sprzedawaj powyżej'))
      )
    );
    for (const good of Object.keys(c.prices) as Commodity[]) {
      const [n, bid, ask] = c.prices[good];
      const name = GOODS[good][0] + ' ×' + n;
      const button = (buy: boolean) => {
        const amount = buy ? bid : ask;
        const label = (buy ? tr('Kup') : tr('Sprzedaj')) + ' · ' + name + ' · ' + amount + ' ' + GOODS.gold[0];
        return el(
          'button',
          { type: 'button', class: 'by-hand', 'aria-label': label, title: label, onclick: () => this.gameSend?.({ t: 'trade', good, buy }, buy ? { gold: bid } : { [good]: n }) },
          image('gold'),
          String(amount), deficitRow()
        );
      };
      const buy = button(true),
        sell = button(false),
        count = el('b');
      this.lots.set(good, [buy, sell]);
      this.stock.set(good, count);
      const stepper = (which: 'buy' | 'sell', label: string) => {
        const value = el('b'), step = (way: 1 | -1) => el('button', { type: 'button', 'aria-label': `${GOODS[good][0]}: ${label} ${way > 0 ? '+' : '−'}${n}`, onclick: () => this.step(good, which, way) }, way > 0 ? '+' : '−');
        return [el('div', { class: 'by-itself stepper' }, step(-1), value, step(1)), value] as const;
      };
      const [low, lowest] = stepper('buy', tr('Kupuj poniżej')), [high, highest] = stepper('sell', tr('Sprzedawaj powyżej'));
      this.limits.set(good, [lowest, highest]);
      this.market.append(el('div', {}, el('span', {}, image(good), name), count, buy, sell, low, high));
    }
    const stat = (icon: keyof typeof ICON, label: string, value: HTMLElement) => el('span', {}, image(icon), label, value);
    this.stores.append(...(['apples', 'hops', 'ale'] as const).map((k) => stat(k, GOODS[k][0], el('b'))));
    this.orders.append(
      el('div', { class: 'mood-line' }, el('strong', {}, tr('Zadowolenie')), this.mood, this.target),
      this.bar,
      el(
        'div',
        { class: 'perks' },
        stat('peasant', tr('Napływ ludzi'), this.arrivals),
        stat('apples', tr('Dieta'), this.diet),
        stat('ale', tr('Piwo'), this.ale)
      ),
      row('tax', tr('Podatki')),
      row('ration', tr('Racje')),
      this.stores,
      this.upgrade,
      this.hint
    );
    this.ledger.append(el('div', { class: 'treasury' }, stat('gold', GOODS.gold[0], this.purse), this.wait), el('div', { class: 'trade-mode' }, ...this.modes), this.market); this.automatic(false);
    this.root.append(
      el(
        'header',
        {},
        el('div', { class: 'standard' }, crest()),
        el('div', {}, this.tier, this.title),
        el('button', { type: 'button', 'aria-label': tr('Zamknij'), onclick: () => this.close() }, '×')
      ),
      el('div', { class: 'council-tabs' }, ...this.tabs),
      this.orders,
      this.ledger
    );
    this.open(false);
  }

  private automatic(on: boolean) { this.auto = on; this.market.classList.toggle('auto', on); this.modes.forEach((b, i) => b.setAttribute('aria-pressed', String(on === (i === 1)))); if (this.latest) this.update(this.latest); }
  private limit(k: Commodity) { const w = this.wish.get(k); return w && performance.now() - w.at < 1500 ? w : this.latest?.deals?.[k] ?? { buy: 0, sell: null }; }
  /** One lot more or less. Below the least a market sells nothing at all, and it never sells what it would have to buy back. */
  private step(good: Commodity, which: 'buy' | 'sell', way: 1 | -1) {
    const [n] = c.prices[good], top = Math.floor(c.standing / n) * n; let { buy, sell } = this.limit(good);
    if (which === 'buy') { buy = Math.max(0, Math.min(top, buy + way * n)); if (sell !== null && sell < buy) sell = buy; }
    else if (sell === null) { if (way < 0) return; sell = Math.max(n, buy); }
    else sell = sell + way * n < Math.max(n, buy) ? null : Math.min(top, sell + way * n);
    this.wish.set(good, { buy, sell, at: performance.now() }); this.gameSend?.({ t: 'standing', good, buy, sell }); if (this.latest) this.update(this.latest);
  }
  private page(trading: boolean) {
    this.orders.hidden = trading;
    this.ledger.hidden = !trading;
    this.tabs.forEach((b, i) => b.setAttribute('aria-pressed', String(trading === (i === 1))));
    (trading ? this.ledger : this.orders).scrollTop = 0;
  }
  close() {
    if (this.root.hidden) return false;
    this.open(false);
    return true;
  }
  bind(send: ((o: Order, cost?: Bag) => void) | null) {
    this.latest = undefined; this.wish.clear();
    this.gameSend = send;
    this.toggle.hidden = !send;
    this.open(false);
  }
  open(on = true, trading = false) {
    if (on) this.page(trading); if (trading) this.automatic(true);
    this.root.hidden = !on;
    this.toggle.setAttribute('aria-expanded', String(on));
    if (on && this.latest) this.update(this.latest);
  }
  /** Draws the eye to the button that enlarges the castle. */
  point() { const b = this.upgrade; b.classList.remove('look'); void b.offsetWidth; b.classList.add('look'); b.scrollIntoView({ block: 'nearest' }); }
  update(s: Snapshot) {
    const m = s.council;
    if (!m) return;
    this.latest = s;
    write(this.status, String(m.mood));
    const cheer = m.mood < c.base ? 'bad' : m.mood < c.base + 15 ? 'fair' : 'good';
    if (cheer !== this.cheer) {
      this.cheer = this.toggle.dataset.cheer = cheer;
      this.face.innerHTML = smile(cheer);
    }
    if (this.root.hidden) return;
    write(this.title, names[s.castle]);
    write(this.mood, String(m.mood));
    write(this.target, m.target === m.mood ? '/ 100' : '→ ' + m.target);
    if (this.bar.style.getPropertyValue('--mood') !== m.mood + '%') this.bar.style.setProperty('--mood', m.mood + '%');
    if (this.bar.style.getPropertyValue('--target') !== m.target + '%') this.bar.style.setProperty('--target', m.target + '%');
    this.bar.classList.toggle('low', m.mood < c.base);
    write(this.arrivals, Math.round(100 * arrivalRate(m)) + '%');
    write(this.diet, m.varied ? '+' + c.variety : '–');
    write(this.ale, m.served ? '+' + c.tavern : '–');
    write(this.tax, '+' + income(s) + '/min');
    write(this.ration, Math.round(100 * c.rations[m.ration]) + '%');
    write(this.purse, String(s.stock.gold ?? 0));
    for (const [b, key, i] of this.buttons)
      if (b.getAttribute('aria-pressed') !== String(m[key] === i)) b.setAttribute('aria-pressed', String(m[key] === i));
    if (this.level !== s.castle) {
      this.level = s.castle;
      const cost = c.upgrades[s.castle];
      this.upgrade.hidden = !cost;
      write(this.tier, tr('Poziom {n}', { n: ['I', 'II', 'III'][s.castle] }));
      if (cost) {
        this.upgrade.replaceChildren(image('fort'), names[s.castle + 1], price(cost), deficitRow());
        this.upgrade.setAttribute('aria-label', tr('Rozbuduj do poziomu {name}', { name: names[s.castle + 1] }));
      }
      this.hint.hidden = !cost;
      write(this.hint, unlocks[s.castle] ?? '');
    }
    const cost = c.upgrades[s.castle];
    if (cost) {
      const missing = shortfall(s.stock, cost);
      this.upgrade.classList.toggle('poor', !!missing);
      showDeficit(this.upgrade.lastElementChild as HTMLElement, missing);
    }
    (['apples', 'hops', 'ale'] as const).forEach((k, i) => write(this.stores.children[i].lastChild as HTMLElement, String(s.stock[k] ?? 0)));
    const ready = s.towers.some((t) => t.side === s.side && t.kind === 'market' && t.built === 1);
    write(
      this.wait,
      this.auto ? (ready ? '' : s.castle ? tr('Zbuduj targowisko') : tr('Wymaga Warowni i targowiska')) : ''
    );
    for (const [k, [buy, sell]] of this.lots) {
      const amount = s.stock[k] ?? 0;
      write(this.stock.get(k)!, String(amount));
      const [lot, gold] = c.prices[k];
      const pay = shortfall(s.stock, { gold }), deliver = shortfall(s.stock, { [k]: lot });
      buy.classList.toggle('poor', !!pay);
      sell.classList.toggle('poor', !!deliver);
      showDeficit(buy.lastElementChild as HTMLElement, pay);
      showDeficit(sell.lastElementChild as HTMLElement, deliver);
      const { buy: low, sell: high } = this.limit(k), [a, b] = this.limits.get(k)!; write(a, low ? String(low) : '–'); write(b, high === null ? '–' : String(high));
    }
    this.market.classList.toggle('idle', !ready);
  }
}
