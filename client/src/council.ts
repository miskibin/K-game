import { Charter } from './kingdoms.ts';
import { arrivalRate } from '../../shared/siege.ts';
import { CFG, smallPurchase } from '../../shared/config.ts';
import { shortfall, type Bag, type Commodity, type Order, type Rate, type Stock, type Snapshot } from '../../shared/types.ts';
import { el } from './dom.ts';
import { ICON } from './icons.ts';
import { tr } from './lang.ts';
import { GOODS } from './text.ts';
import { deficitRow, price, showDeficit } from './forge.ts';

const c = CFG.siege.civic;
const names = [tr('Gród'), tr('Warownia'), tr('Cytadela')];
const unlocks = [tr('Husaria, płatnerz, machinownia, chmielnik, browar, karczma i targ'), tr('Templariusze, katapulty i najwyższe baszty')];
const labels = {
  tax: [tr('Brak'), tr('Niskie'), tr('Zwykłe'), tr('Podwyższone'), tr('Wysokie')],
  ration: [tr('Głodowe'), tr('Skromne'), tr('Zwykłe'), tr('Zwiększone'), tr('Obfite')],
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

function tradeButtons(item: Commodity, send: (order: Order, cost: Bag) => void) {
  const [lot, bid, ask] = c.prices[item], part = smallPurchase(item);
  const offer = (buy: boolean, n: number, base: number, small = false) => {
    const verb = buy ? tr('Kup') : tr('Sprzedaj'), sum = String(base); let gold = base;
    const named = () => verb + ' · ' + GOODS[item][0] + ' ×' + n + ' · ' + gold + ' ' + GOODS.gold[0]; let label = named();
    const worth = el('span', {}, sum);
    const cost: Bag = buy ? { gold } : { [item]: n };
    const button = el('button', { type:'button', class:'by-hand', 'aria-label':label, title:label,
      onclick:() => send({ t:'trade', good:item, buy, ...(small ? { small:true as const } : {}) }, cost) },
      el('b', {}, '×' + n), el('bdi', {}, el('i', { html:ICON.gold }), worth));
    /** At the fair the good of the hour sells for `times` as much. */
    return { button, update(stock: Stock, times = 1) {
      if (!buy && gold !== base * times) { gold = base * times; label = named(); worth.textContent = String(gold); button.setAttribute('aria-label', label); button.classList.toggle('craze', times > 1); }
      const lack = buy ? gold - (stock.gold ?? 0) : n - (stock[item] ?? 0);
      button.classList.toggle('poor', lack > 0);
      const tip = lack > 0 ? label + ' · ' + tr('Brakuje') + ' ' + lack + ' ' + GOODS[buy ? 'gold' : item][0] : label;
      if (button.title !== tip) button.title = tip;
    } };
  };
  return [offer(true, part.amount, part.gold, true), offer(true, lot, bid), offer(false, lot, ask)];
}

/** The council and trade windows share a snapshot. Keep buttons stable during purchases. */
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
    el('button', { type: 'button', onclick: () => this.open(), 'aria-pressed':true }, crest(), tr('Rada')),
    el('button', { type: 'button', onclick: () => this.trade() }, image('market'), tr('Handel')),
  ];
  readonly charter=new Charter(kind=>this.gameSend?.({t:'charter',kind}));
  private orders = el('div', { class: 'decrees' });
  private ledger = el('div', { class: 'ledger' });
  private stores = el('div', { class: 'civic-stock' });
  private upgrade = el('button', { class: 'fort-up', type: 'button', onclick: () => this.latest && this.gameSend?.({ t: 'fort' }, c.upgrades[this.latest.castle]) });
  private hint = el('small');
  private rates = new Map<'tax' | 'ration', { input: HTMLInputElement; paint: (value: Rate) => void }>();
  private stock = new Map<Commodity, HTMLElement>();
  private lots = new Map<Commodity, ReturnType<typeof tradeButtons>>();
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

  readonly exchange = el('section', { class:'panel council trade-window', role:'dialog', 'aria-label':tr('Handel'), hidden:true });

  constructor() {
    const row = (key: 'tax' | 'ration', name: string) => {
      const input = el('input', { type:'range', min:0, max:4, step:1, 'aria-label':name });
      const caption = el('strong'), mood = el('b');
      const paint = (value: Rate) => {
        const delta = (key === 'tax' ? c.taxMood : c.foodMood)[value];
        if (input.valueAsNumber !== value) input.valueAsNumber = value;
        const text = labels[key][value];
        write(caption, text);
        write(mood, (delta > 0 ? '+' : '') + delta + ' · ' + tr('Zadowolenie'));
        input.setAttribute('aria-valuetext', text + ' · ' + mood.textContent);
      };
      this.rates.set(key, { input, paint });
      input.oninput = () => {
        const value = input.valueAsNumber as Rate;
        paint(value);
        this.gameSend?.({ t:'policy', key, value });
      };
      input.onpointerup = () => input.blur();
      return el('div', { class:'rates' },
        el('div', {}, image(key === 'tax' ? 'gold' : 'bread'), el('strong', {}, name), key === 'tax' ? this.tax : this.ration),
        el('label', {}, el('span', {}, caption, mood), input,
          el('span', { class:'ticks', 'aria-hidden':true }, ...labels[key].map(() => el('i')))));
    };
    this.market.append(
      el(
        'div',
        { class: 'lot-head' },
        el('span', {}, tr('Towar')),
        el('span', {}, tr('Zapas')),
        el('span', { class: 'by-hand buy-heading' }, tr('Kup')),
        el('span', { class: 'by-hand' }, tr('Sprzedaj')),
        el('div', { class: 'by-itself' }, el('span', {}, tr('Kupuj poniżej')), el('span', {}, tr('Sprzedawaj powyżej')))
      )
    );
    for (const good of ['wood','stone','iron','arms','food','flour','bread','apples','hops','ale'] as const) {
      const offers = tradeButtons(good, (order, cost) => this.gameSend?.(order, cost)), count = el('b');
      this.lots.set(good, offers);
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
      this.market.append(el('div', {}, el('span', {}, image(good), GOODS[good][0]), count, ...offers.map(o => o.button), slider));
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
    this.ledger.append(el('div', { class: 'trade-mode' }, ...this.modes), this.market);
    this.exchange.append(
      el('header', {}, image('market'), el('strong', {}, tr('Handel')),
        el('span', { class:'treasury' }, image('gold'), this.purse),
        el('button', { type:'button', 'aria-label':tr('Zamknij'), onclick:() => this.close() }, '×')),
      this.ledger
    );
    this.root.append(
      el(
        'header',
        {},
        el('div', { class: 'standard' }, crest()),
        el('div', {}, this.tier, this.title),
        el('button', { type: 'button', 'aria-label': tr('Zamknij'), onclick: () => this.close() }, '×')
      ),
      el('div', { class: 'council-tabs' }, ...this.tabs),
      this.orders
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
  trade(auto = false) {
    this.open(false);
    this.exchange.hidden = false;
    this.ledger.scrollTop = 0;
    this.automatic(auto);
  }
  close() {
    if (this.root.hidden && this.exchange.hidden) return false;
    this.open(false);
    return true;
  }
  bind(send: ((o: Order, cost?: Bag) => void) | null) {
    this.latest = undefined; this.held = undefined; this.wish.clear();
    this.charter.reset(); this.gameSend = send;
    this.toggle.hidden = !send;
    this.open(false);
  }
  open(on = true) {
    this.drop();
    this.exchange.hidden = true;
    if (on) this.orders.scrollTop = 0;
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
    if (!this.exchange.hidden) return this.updateTrade(s);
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
    for (const [key, { input, paint }] of this.rates)
      if (!input.matches(':active') && (!input.hasAttribute('aria-valuetext') || input.valueAsNumber !== m[key])) paint(m[key]);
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
  }
  private updateTrade(s: Snapshot) {
    write(this.purse, String(s.stock.gold ?? 0));
    const ready = s.towers.some((t) => t.side === s.side && t.kind === 'market' && t.built === 1);
    if (this.modes[1].disabled === ready) this.modes[1].disabled = !ready;
    write(this.lock, ready ? '' : s.castle ? tr('Zbuduj targowisko') : tr('Wymaga Warowni i targowiska'));
    if (this.auto && !ready) { this.drop(); this.automatic(false); return; }
    for (const [k, offers] of this.lots) {
      const amount = s.stock[k] ?? 0;
      write(this.stock.get(k)!, String(amount));
      if (this.auto) this.slide(k);
      else for (const offer of offers) offer.update(s.stock, s.deed?.t === 'fair' && s.deed.craze === k ? s.deed.times : 1);
    }
  }
}
