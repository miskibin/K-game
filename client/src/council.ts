import { Charter } from './kingdoms.ts';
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
const unlocks = [tr('Husaria, płatnerz, machinownia, chmielnik, browar, karczma i targ'), tr('Templariusze, katapulty i najwyższe baszty')];
const labels = {
  tax: [tr('Brak'), tr('Zwykłe'), tr('Wysokie')],
  ration: [tr('Głodowe'), tr('Zwykłe'), tr('Obfite')],
};
/** So many lots fit on a slider, for every good. */
const steps = (k: Commodity) => Math.min(20, Math.floor(c.standing / c.prices[k][0]));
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
  readonly charter=new Charter(kind=>this.gameSend?.({t:'charter',kind}));
  private orders = el('div', { class: 'decrees' });
  private ledger = el('div', { class: 'ledger' });
  private stores = el('div', { class: 'civic-stock' });
  private upgrade = el('button', { class: 'fort-up', type: 'button', onclick: () => this.latest && this.gameSend?.({ t: 'fort' }, c.upgrades[this.latest.castle]) });
  private hint = el('small');
  private buttons: [HTMLButtonElement, 'tax' | 'ration', Rate][] = [];
  private stock = new Map<Commodity, HTMLElement>();
  private lots = new Map<Commodity, [HTMLButtonElement, HTMLButtonElement]>();
  private market = el('div', { class: 'civic-lots' });
  /** Why the market does not trade by itself yet. */
  private lock = el('small');
  /** By hand, or what the market is to do by itself. */
  private modes = [false, true].map((auto) => el('button', { type: 'button', onclick: () => this.automatic(auto) }, auto ? tr('Automatycznie') : tr('Ręcznie'), auto ? this.lock : ''));
  private auto = false;
  private sliders = new Map<Commodity, { root: HTMLElement; buy: HTMLInputElement; sell: HTMLInputElement; low: HTMLElement; high: HTMLElement }>();
  /** The slider under the finger: its order goes out once, when it is let go. */
  private held?: Commodity;
  /** Clicks the server has not answered yet, so that quick ones add up. */
  private wish = new Map<Commodity, { buy: number; sell: number | null; at: number }>();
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
        el('div', { class: 'by-itself' }, el('span', {}, tr('Kupuj poniżej')), el('span', {}, tr('Sprzedawaj powyżej')))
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
      const handle = (which: 'buy' | 'sell', label: string) => {
        const i = el('input', { type: 'range', class: which, min: 0, max: steps(good) + 1, step: 1, title: label, 'aria-label': `${GOODS[good][0]}: ${label}` });
        i.addEventListener('input', () => this.drag(good, which, Number(i.value)));
        i.addEventListener('change', () => this.drop());
        // A focused field keeps the keys of the game to itself, so the pointer leaves none behind.
        for (const end of ['pointerup', 'pointercancel']) i.addEventListener(end, () => setTimeout(() => { this.drop(); i.blur(); }));
        return i;
      };
      const low = handle('buy', tr('Kupuj poniżej')), high = handle('sell', tr('Sprzedawaj powyżej')), lowest = el('b', { class: 'buy' }), highest = el('b', { class: 'sell' });
      const slider = el('div', { class: 'by-itself span' }, el('s'), el('u'), low, high, lowest, highest);
      this.sliders.set(good, { root: slider, buy: low, sell: high, low: lowest, high: highest });
      this.market.append(el('div', {}, el('span', {}, image(good), GOODS[good][0], el('em', { class: 'by-hand' }, '×' + n)), count, buy, sell, slider));
    }
    const stat = (icon: keyof typeof ICON, label: string, value: HTMLElement) => el('span', {}, image(icon), label, value);
    this.stores.append(...(['apples', 'hops', 'ale'] as const).map((k) => stat(k, GOODS[k][0], el('b'))));
    this.orders.append(this.charter.root,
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
    this.ledger.append(el('div', { class: 'treasury' }, stat('gold', GOODS.gold[0], this.purse)), el('div', { class: 'trade-mode' }, ...this.modes), this.market); this.automatic(false);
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
  /** The left end buys nothing, the right end sells nothing. A market never sells what it would have to buy back, so one handle pushes the other. */
  private drag(good: Commodity, which: 'buy' | 'sell', at: number) {
    const [n] = c.prices[good], most = steps(good); let { buy, sell } = this.limit(good);
    if (which === 'buy') { buy = Math.min(most, at) * n; if (sell !== null && sell < buy) sell = buy; }
    else { sell = at > most ? null : Math.max(1, at) * n; if (sell !== null && buy > sell) buy = sell; }
    this.held = good; this.wish.set(good, { buy, sell, at: Infinity }); this.slide(good);
  }
  private drop() {
    const good = this.held; if (!good) return;
    const { buy, sell } = this.limit(good); this.held = undefined;
    this.wish.set(good, { buy, sell, at: performance.now() }); this.gameSend?.({ t: 'standing', good, buy, sell });
  }
  private slide(good: Commodity) {
    const [n] = c.prices[good], most = steps(good), { buy, sell } = this.limit(good), v = this.sliders.get(good)!;
    const low = Math.min(most, Math.round(buy / n)), high = sell === null ? most + 1 : Math.min(most, Math.round(sell / n));
    const put = (i: HTMLInputElement, at: number, text: string) => { if (i.value !== String(at)) i.value = String(at); if (i.getAttribute('aria-valuetext') !== text) i.setAttribute('aria-valuetext', text); };
    const set = (name: string, at: number) => { const x = (at / (most + 1)).toFixed(4); if (v.root.style.getPropertyValue(name) !== x) v.root.style.setProperty(name, x); };
    put(v.buy, low, buy ? String(buy) : '–'); put(v.sell, high, sell === null ? '–' : String(sell));
    write(v.low, buy ? String(buy) : '–'); write(v.high, sell === null ? '–' : String(sell));
    v.low.classList.toggle('off', !buy); v.high.classList.toggle('off', sell === null);
    set('--low', low); set('--high', high); set('--have', Math.min(most + 1, (this.latest?.stock[good] ?? 0) / n));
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
    this.latest = undefined; this.held = undefined; this.wish.clear();
    this.charter.reset(); this.gameSend = send;
    this.toggle.hidden = !send;
    this.open(false);
  }
  open(on = true, trading = false) {
    if (on) this.page(trading); else this.drop(); if (trading) this.automatic(true);
    this.root.hidden = !on;
    this.toggle.setAttribute('aria-expanded', String(on));
    if (on && this.latest) this.update(this.latest);
  }
  /** Draws the eye to the button that enlarges the castle. */
  point() { const b = this.upgrade; b.classList.remove('look'); void b.offsetWidth; b.classList.add('look'); b.scrollIntoView({ block: 'nearest' }); }
  update(s: Snapshot) {
    const m = s.council;
    if (!m) return;
    this.latest = s; this.charter.update(s.kingdom, s.castle, s.out[s.side]);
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
    if (this.modes[1].disabled === ready) this.modes[1].disabled = !ready;
    write(this.lock, ready ? '' : s.castle ? tr('Zbuduj targowisko') : tr('Wymaga Warowni i targowiska'));
    if (this.auto && !ready) { this.drop(); this.automatic(false); return; }
    for (const [k, [buy, sell]] of this.lots) {
      const amount = s.stock[k] ?? 0;
      write(this.stock.get(k)!, String(amount));
      const [lot, gold] = c.prices[k];
      const pay = shortfall(s.stock, { gold }), deliver = shortfall(s.stock, { [k]: lot });
      buy.classList.toggle('poor', !!pay);
      sell.classList.toggle('poor', !!deliver);
      showDeficit(buy.lastElementChild as HTMLElement, pay);
      showDeficit(sell.lastElementChild as HTMLElement, deliver);
      this.slide(k);
    }
  }
}
