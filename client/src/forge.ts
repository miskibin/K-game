import { charters } from '../../shared/frontier.ts';
import { houses, keys } from './kingdoms.ts';
import { CFG, smallPurchase } from '../../shared/config.ts';
import { isYardSection, ARSENAL, shortfall, type Bag, type Commodity, type Order, type Equipment } from '../../shared/types.ts';
import { enlist, isArsenal, isShop, priceOf, roomFor } from '../../shared/siege.ts';
import type { Build, Buyable, Goods, Snapshot, Stock } from '../../shared/types.ts';
import { el } from './dom.ts';
import type { Game } from './game.ts';
import { ICON } from './icons.ts';
import { tr } from './lang.ts';
import * as T from './text.ts';

const S = CFG.siege; export type Place = Build | 'wall'; type Tab = 'arsenal' | 'town' | 'work' | 'guard' | 'army' | 'trade';
const KEY: Record<Place, string> = { well:'', barn:'', depot:'', armory:'', bowyer:'', shieldmaker:'', armorer:'', engineer:'', orchard:'', hopyard:'', brewery:'', inn:'', market:'', hut: 'L', quarry: 'P', farm: 'O', mill: 'T', bakery: 'C', shaft: ',', smithy: '.', cottage: 'I', wall: 'N', gate: 'J', tower: 'B', trap: 'M', barracks: 'U', dogrun:'', dogpond:'', playground: '/' };
/** What a chain of buildings gives in the end, and the way to it. Goods between two buildings go from the first one to the second. */
type Chain = [out: keyof typeof ICON, name: string, way: (Place | Goods)[]];
const PAGES: Record<'work' | 'town' | 'guard', Chain[]> = {
  work: [['food', tr('Magazyny'), ['barn', 'depot']], ['wood', T.GOODS.wood[0], ['hut']], ['stone', T.GOODS.stone[0], ['quarry']], ['bread', T.GOODS.bread[0], ['farm', 'food', 'mill', 'flour', 'bakery']], ['iron', T.GOODS.iron[0], ['shaft']]],
  town: [['people', tr('Ludzie'), ['cottage','well']], ['apples', tr('Owoce'), ['orchard']], ['ale', T.GOODS.ale[0], ['hopyard', 'hops', 'brewery', 'ale', 'inn']], ['gold', tr('Handel'), ['market']]],
  guard: [['shield', tr('Umocnienia'), ['wall', 'gate', 'tower', 'trap']], ['dog', tr('Jamniki'), ['playground','dogrun','dogpond']]],
};
const BUY: Buyable[] = ['peasant', 'spear', 'archer', 'knight', 'templar', 'rider', 'medic', 'thief', 'witch', 'bomber', 'ram', 'catapult'], TABS: [Tab, string][] = [['work', tr('Gospodarka')], ['town',tr('Osada')], ['guard', tr('Obrona')], ['arsenal', tr('Broń')], ['army', tr('Wojsko')], ['trade', tr('Handel')]];
const TAB_ICON: Record<Tab, string> = { trade: ICON.market, arsenal: ICON.arms, town: ICON.cottage, work: ICON.farm, guard: ICON.wall, army: ICON.fight };
export const nameOf = (k: Place) => (k === 'tower' ? tr('Baszta') : T.ROLE[k]);
/** Everything that something may cost, in the order of the price. */
const COINS = ['gold','bread', 'arms', 'food', 'wood', 'stone'] as const;
export const good = (k: Goods, n: number | string) => el('span', { class: 'good' }, el('i', { html: ICON[k] }), el('b', {}, String(n)));
export function missingLabel(missing: Bag) {
  return el('span', { class: 'shortfall' }, tr('Brakuje'), ...(Object.keys(missing) as Goods[]).map(k =>
    el('bdi', {}, String(missing[k]), el('i', { role: 'img', 'aria-label': T.GOODS[k][0], title: T.GOODS[k][0], html: ICON[k] }))));
}
// Reserve a row even when the player can afford the item. Most snapshots
// have identical deficits, so keep the icons already painted on the button.
export const deficitRow = () => el('small', { class: 'deficit' });
export function showDeficit(row: HTMLElement, missing: Bag | null) {
  if (!missing) {
    if (row.firstChild) { row.replaceChildren(); delete row.dataset.lack; row.removeAttribute('aria-label'); }
    return;
  }
  const keys = Object.keys(missing) as Goods[];
  const key = keys.map(k => k + missing[k]).join();
  if (row.dataset.lack === key) return;
  row.dataset.lack = key;
  row.setAttribute('aria-label', tr('Brakuje') + ' ' + keys.map(k => missing[k] + ' ' + T.GOODS[k][0]).join(', '));
  row.replaceChildren(el('strong', {}, tr('Brakuje')), ...keys.map(k =>
    el('bdi', {}, el('i', { 'aria-label': T.GOODS[k][0], role: 'img', html: ICON[k] }), String(missing[k]))));
}
export const price = (c: Partial<Stock>) => el('em', {}, ...COINS.flatMap((k) => (c[k] ? [el('bdi', {}, el('u', { html: ICON[k] }), String(c[k]))] : [])));
const wage = (r: Buyable, siege: boolean): Partial<Stock> => (r === 'catapult' || r === 'bomber' || r === 'templar' || r === 'medic' || r === 'spear' || r === 'rider' || (siege && r !== 'peasant' && r !== 'witch' && r !== 'thief') ? S.hire[r] : CFG.cost[r]);
/** Twelve wheat in, six flour out, in pictures. */
export function recipe(k: string, level = 0) { if (k==='inn') return el('div',{class:'recipe'},good('ale',S.jobs.inn.take),'→',tr('Zadowolenie')); if (!isShop(k)) return null; const j = S.jobs[k]; return el('div', { class: 'recipe' }, ...(j.from ? [good(j.from, j.take), ...Object.entries(j.also ?? {}).map(([q, n]) => good(q as Goods, n)), el('span', {}, '→')] : []), good(j.makes, j.load + (k === 'mill' && level ? S.extraFlour : 0))); }
type Tip = () => (Node | string | null)[];
/** Hints with more than one line in them. */
export const TIPS = new WeakMap<Element, Tip>();
interface Card { deficit: HTMLElement; kit?: Equipment; b: HTMLButtonElement; em: HTMLElement; n: HTMLElement; bar: HTMLElement; why: string | Bag | null }

// The council and the storehouse quote and submit the same three deals.
export function tradeButtons(item: Commodity, send: (order: Order, cost: Bag) => void) {
  const [lot, bid, ask] = S.civic.prices[item], part = smallPurchase(item);
  const offer = (buy: boolean, n: number, gold: number, small = false) => {
    const verb = buy ? tr('Kup') : tr('Sprzedaj');
    const label = verb + ' · ' + T.GOODS[item][0] + ' ×' + n + ' · ' + gold + ' ' + T.GOODS.gold[0];
    const cost: Bag = buy ? { gold } : { [item]: n };
    const deficit = deficitRow();
    const button = el('button', { type:'button', class:'by-hand', 'aria-label':label, title:label,
      onclick:() => send({ t:'trade', good:item, buy, ...(small ? { small:true as const } : {}) }, cost) },
      el('b', {}, el('span', {}, verb), '×' + n), el('bdi', {}, el('i', { html:ICON.gold }), String(gold)), deficit);
    return { button, update(stock: Stock) {
      const missing = shortfall(stock, cost);
      button.classList.toggle('poor', !!missing);
      showDeficit(deficit, missing);
    } };
  };
  return [offer(true, part.amount, part.gold, true), offer(true, lot, bid), offer(false, lot, ask)];
}

/** The bar at the bottom: houses and walls to build, and people to hire. One page at a time, each thing with its name, key and price. */
export class Forge {
  readonly root = el('div', { class: 'panel forge' }); private tabs = new Map<Tab, HTMLButtonElement>(); private pages = new Map<Tab, HTMLElement>(); private head = el('div', { class: 'tabs' });
  private cards = new Map<string, Card>(); private game: Game | null = null; private hint = '';
  private supply = new Map<Equipment,HTMLElement>();
  private wares = new Map<Commodity, HTMLButtonElement>();
  private deals = el('div', { class:'depot-deals' });
  private offers: ReturnType<typeof tradeButtons> = [];
  private beforeTrade: Tab = 'work';
  private selectGood(item: Commodity) {
    for (const [k,b] of this.wares) b.setAttribute('aria-pressed', String(k === item));
    this.offers = tradeButtons(item, (o, cost) => {
      if (this.game && !this.game.short(cost)) this.game.send(o);
    });
    this.deals.replaceChildren(...this.offers.map(o => o.button));
    if (this.game?.snap) this.updateTrade(this.game.snap.stock);
  }
  private tradePage() {
    const list = el('div', { class:'depot-goods' });
    for (const item of ['wood','stone','iron','arms','ale','food','flour','bread','apples','hops'] as const) {
      const name = T.GOODS[item][0];
      const b = el('button', { type:'button', 'data-tip':name, 'aria-label':name, onclick:() => this.selectGood(item) },
        el('i', { html:ICON[item] }), el('span', {}, name), el('b'));
      this.wares.set(item, b);
      list.append(b);
    }
    return el('div', { class:'page depot-trade' }, list, this.deals);
  }
  private updateTrade(stock: Stock) {
    for (const [k,b] of this.wares) {
      const text = String(stock[k] ?? 0);
      if (b.lastElementChild!.textContent !== text) b.lastElementChild!.textContent = text;
    }
    for (const o of this.offers) o.update(stock);
  }
  showTrade() {
    if (this.pages.get('trade')!.hidden) {
      this.beforeTrade = [...this.pages].find(([,p]) => !p.hidden)?.[0] ?? 'work';
      this.selectGood('wood');
    }
    this.open('trade');
  }
  private training = tr('Sprzęt pobierany przy rekrutacji. Szkolenie krótsze o {n}%.',{n:Math.round(100*(1-S.arsenal.training))});
  /** One workshop for each kind of equipment, under its name and how much of it is in store. */
  private arsenal() {
    return el('div', { class: 'page' }, this.chain(['arms', T.GOODS.arms[0], ['smithy']]), this.chain(['arms', tr('Magazyn broni'), ['armory']]), ...ARSENAL.map((shop) => {
      const kit = S.jobs[shop].makes as Equipment, line = this.chain([kit, T.GOODS[kit][0], [shop]]), count = el('b'); this.supply.set(kit, count); line.firstElementChild!.append(count); return line;
    }));
  }
  constructor() {
    for (const [k, name] of TABS) { const b = el('button', { type: 'button', class: 'tab', onclick: () => { if (k === 'trade') this.showTrade(); else this.open(k); this.game?.refresh(); } }, el('i', { html: TAB_ICON[k] }), name); this.tabs.set(k, b); this.head.append(b); }
    for (const k of ['work', 'town', 'guard'] as const) this.pages.set(k, el('div', { class: 'page' }, ...PAGES[k].map((q) => this.chain(q))));
    const roads = [false,true].map(paved => {
      const label = paved ? tr('Kamienna') : tr('Gruntowa');
      const tip = paved ? tr('Droga kamienna · Transport +38%') : tr('Droga gruntowa · Transport +18%');
      const surface = paved ? '<path fill="#bcbcc2" d="M4 35L16 5H25L36 35Z"/><path d="M12 14H28M9 23H32M20 5V14M16 14V23M24 14V23M20 23V35" stroke="#60606b" stroke-width="2"/>' :
        '<path fill="#ddaf69" d="M7 34L16 5H25L33 34Z"/><path d="M19 6L14 34M22 6L26 34" stroke="#996333" stroke-width="2"/>';
      return el('button',{type:'button',class:'card','data-tip':tip,onclick:()=>this.game?.layRoad(paved)},
        el('i',{html:'<svg viewBox="0 0 40 40"><path fill="#81502e" d="M3 36L15 4H26L37 36Z"/>'+surface+'</svg>'}),
        el('span',{},label), price({wood:S.logistics.wood,stone:paved?S.logistics.stone:0}));
    });
    this.pages.get('town')!.append(el('div',{class:'prod-line',style:'--n:2'},el('div',{class:'prod-name'},tr('Drogi')),el('div',{class:'prod-houses'},...roads)));
    this.pages.set('arsenal', this.arsenal());
    this.pages.set('trade', this.tradePage());
    this.pages.set('army', el('div', { class: 'page' }, this.house('barracks'), el('hr'), ...BUY.map((r) => this.card(r, T.ROLE[r], '', price(wage(r, false)), () => this.game?.buy(r))))); this.root.append(this.head, ...this.pages.values()); this.open('work');
  }
  private chain([out, name, way]: Chain) {
    return el('div', { class: 'prod-line', style: `--n:${way.filter((q) => q in S.cost).length}` }, el('div', { class: 'prod-name' }, el('i', { html: ICON[out] }), name),
      el('div', { class: 'prod-houses' }, ...way.map((q) => (q in S.cost ? this.house(q as Place) : el('div', { class: 'link', 'data-good': q }, el('i', { html: ICON[q as Goods] }))))));
  }
  /** Only the first two houses, then everything but them. If one falls, it comes back. */
  private found(g: Game) {
    const { left, only } = g.founding(), page = this.pages.get('work')!; if (only && this.pages.get('trade')!.hidden) this.open('work');
    this.head.hidden = only && this.tabs.get('trade')!.hidden;
    for (const [k, tab] of this.tabs) if (k !== 'trade') tab.hidden = only && k !== 'work';
    [...page.children].forEach((row, i) => { (row as HTMLElement).hidden = i ? only : !left.length; });
    (page.children[0] as HTMLElement).style.setProperty('--n', String(left.length || 1));
    for (const k of ['barn', 'depot'] as const) this.cards.get(k)!.b.hidden = !left.includes(k);
  }
  private house(k: Place) { const b = this.card(k, nameOf(k), KEY[k], Object.values(S.cost[k]).some(Boolean) ? price(S.cost[k]) : el('em', {}, tr('za darmo')), () => this.game?.quick(k)); TIPS.set(b, () => this.about(k, nameOf(k), KEY[k], T.SIEGE_SKILL[k] ?? T.SKILL[k], recipe(k), isArsenal(k) ? [T.equipmentTip(S.jobs[k].makes as Equipment), this.training] : [])); return b; }
  private card(k: string, name: string, key: string, em: HTMLElement, on: () => void) {
    const n = el('b', { class: 'n' }), bar = el('s'), deficit = deficitRow(), b = el('button', { type: 'button', class: 'card', 'data-k': k, 'data-tip': '', onclick: (e: MouseEvent) => { if (k in S.max && e.detail > 1) return; const c = this.cards.get(k)!; if (typeof c.why === 'string' && b.classList.contains('locked')) this.game?.toFort(c.why); else if (c.why) this.game?.refuse(c.why); else on(); } }, key ? el('kbd', {}, key) : null, n, el('i', { html: ICON[k as 'hut'] }), el('span', {}, name), em, deficit, bar);
    if (!key) {
      const cancel = (e:Event) => {
        const g=this.game;
        const q=g?.snap?.queue.findLast(q=>q.role===k);
        if (!g?.siege || !q?.id) return;
        e.preventDefault(); e.stopPropagation();
        g.send({t:'unqueue',id:q.id});
      };
      n.addEventListener('click',cancel);
      b.addEventListener('contextmenu',cancel);
    }
    this.cards.set(k, { b, em, n, bar, deficit, why: null }); if (!key) TIPS.set(b, () => this.about(k, T.ROLE[k as Buyable], '', (this.game?.siege && T.SIEGE_SKILL[k as Buyable]) || T.SKILL[k as Buyable], null, this.kitTip(k))); return b;
  }
  /** A hint in a fixed order: name and key, what it is for, what it makes, and what stands in the way. */
  private about(k: string, name: string, key: string, text: string, makes: HTMLElement | null = null, more: (Node | string)[] = []) {
    return [el('b', { class: 'title' }, name, key ? el('kbd', {}, key) : null), el('p', {}, text), makes, ...more.map((q) => typeof q === 'string' ? el('p', {}, q) : q), this.reason(k)];
  }
  private kitTip(k:string) {
    const kit=this.cards.get(k)?.kit;
    return kit?[good(kit,T.GOODS[kit][0]),T.equipmentTip(kit),this.training]:[];
  }
  private reason(k: string) {
    const { why: w, b } = this.cards.get(k)!;
    if (!w) return b.classList.contains('owned') ? el('em', { class: 'why' }, tr('Może być tylko jeden i już go masz. Kliknij, aby go pokazać.')) : null;
    return el('em', { class: 'why' }, typeof w === 'string' ? w : missingLabel(w));
  }
  get recruiting() { return !this.pages.get('army')!.hidden; }
  open(t: Tab) { for (const [k, b] of this.tabs) b.classList.toggle('on', k === t); for (const [k, p] of this.pages) p.hidden = k !== t; }
  /** The page that holds this building. */
  show(k: string) { this.open(this.pageOf(k)); }
  private pageOf(k: string): Tab {
    const card = this.cards.get(k);
    if (card) for (const [tab, page] of this.pages) if (page.contains(card.b)) return tab;
    return 'work';
  }
  bind(g: Game | null) {
    this.game = g; if (!g) return; this.head.hidden = !g.siege; this.open(g.siege ? 'work' : 'army'); this.hint = ''; const army = this.pages.get('army')!; (army.children[0] as HTMLElement).hidden = (army.children[1] as HTMLElement).hidden = !g.siege;
    for (const r of BUY) { const c = this.cards.get(r)!, em = price(wage(r, g.siege)); c.kit=undefined; c.b.classList.remove("fitted"); c.em.replaceWith(em); c.em = em; c.b.hidden = g.siege ? r === 'peasant' || r === 'witch' || r === 'thief' : r === 'catapult' || r === 'bomber' || r === 'templar' || r === 'medic' || r === 'spear' || r === 'rider' || r === 'archer' || r === 'ram'; }
  }
  /** Goods under the pointer light up everything that makes or needs them. */
  glow(k: string | null) { for (const [q, c] of this.cards) { const j = isShop(q) ? S.jobs[q] : null; c.b.classList.toggle('glow', !!k && (!!j && (j.makes === k || j.from === k || k in (j.also ?? {})) || (k === 'people' && q === 'cottage'))); } }

  update(s: Snapshot, g: Game) {
    for(const k of keys) for(const key of ['shop','soldier'] as const){
      const b=this.cards.get(charters[k][key])?.b;
      if(!b || b.classList.contains('special')===(s.kingdom===k))continue;
      const label=b.querySelector(':scope > span')!;
      b.dataset.standard ??= label.textContent ?? '';
      label.textContent=s.kingdom===k ? houses[k][key] : b.dataset.standard;
      b.classList.toggle('special',s.kingdom===k);
    }
    const own = s.towers.filter((t) => t.side === s.side), count = (k: string) => own.filter((t) => t.kind === k).length;
    const set = (c: Card, why: string | Bag | null) => {
      c.why = why;
      c.b.classList.toggle('off', !!why);
      showDeficit(c.deficit, g.siege && typeof why === 'object' ? why : null);
    };
    const locked = (k:string) => {
      const need = S.civic.requires[k as Buyable] ?? 0;
      return g.siege && need>s.castle ? (need===1 ? T.DENIED.keep : T.DENIED.citadel) : null;
    };
    const lack = (c: Bag) => shortfall(s.stock, c);
    if (g.siege) {
      const depot = g.tower !== null && !g.selected.size && own.some(t => t.id === g.tower && t.kind === 'depot' && t.built === 1);
      this.tabs.get('trade')!.hidden = !depot;
      if (!this.pages.get('trade')!.hidden) {
        if (depot) this.updateTrade(s.stock);
        else this.open(this.beforeTrade);
      }
      this.found(g);
    }
    if (g.siege) for (const k of Object.keys(KEY) as Place[]) {
      const c = this.cards.get(k)!, n = count(k), p = priceOf(k, n), text = String(p.wood), gift = S.gift.includes(k) && !p.wood; if (gift !== !!c.em.dataset.gift && S.gift.includes(k)) { const em = gift ? el('em', { 'data-gift': '1' }, tr('za darmo')) : price(p); c.em.replaceWith(em); c.em = em; } if (p.wood && c.em.lastChild!.textContent !== text) c.em.lastChild!.lastChild!.textContent = text; const num = n && k !== 'wall' ? `×${n}` : ''; if (c.n.textContent !== num) c.n.textContent = num;
      if (isYardSection(k)) {
        c.b.hidden = !own.some(t => t.kind === 'playground' && t.built === 1);
      }
      // The only one of its kind stands already: a grey card, and a click leads to the building.
      const only = S.max[k] === 1 && n > 0;
      c.b.classList.toggle('owned', only);
      if (only && k !== 'barracks') { set(c, null); c.b.classList.remove('on', 'locked'); continue; }
      set(c, locked(k) ?? (n >= S.max[k] ? (k === 'barracks' ? tr('Możesz mieć tylko jedne koszary.') : T.DENIED.many) : k === 'cottage' && g.crowded() ? T.DENIED.full : g.planning ? null : lack(p))); c.b.classList.toggle('on', g.placing === k); c.b.classList.toggle('locked', !!locked(k));
    }
    if(g.siege)for(const [kit,label] of this.supply){
      const text=(s.stock[kit]??0)+' / '+roomFor(kit, own.some((t) => t.kind === 'armory' && t.built === 1));
      if(label.textContent!==text)label.textContent=text;
    }
    const ready = !g.siege || own.some((t) => t.kind === 'barracks' && t.built === 1), full = g.siege ? !s.free : s.units.length + s.queue.length >= s.limit;
    for (const r of BUY) { const c = this.cards.get(r)!, q = s.queue.filter((v) => v.role === r);
      if(c.b.hidden) continue;
      const order=g.siege?enlist(r,s.stock):undefined;
      const cost=order?.cost??wage(r,g.siege);
      if(c.kit!==order?.kit){
        c.kit=order?.kit;
        const em=price(cost);
        if(c.kit)em.append(el('bdi',{},el('u',{html:ICON[c.kit]}),'1'));
        c.em.replaceWith(em);c.em=em;c.b.classList.toggle('fitted',!!c.kit);
      }
      set(c, locked(r) ?? (r === 'catapult' && s.units.filter(u => u.role === r).length + q.length >= S.catapult.limit ? T.DENIED.many : !ready ? T.DENIED.barracks : lack(cost) ?? (full ? (g.siege ? g.handless() : T.DENIED.limit) : null))); c.b.classList.toggle('locked', !!locked(r)); const num = q.length ? '+'+q.length+(g.siege?' ×':'') : '';
      c.n.classList.toggle('cancel-hire',g.siege && !!q.length);
      c.n.title=g.siege && q.length ? tr('Anuluj ostatnie szkolenie tego typu') : ''; if (c.n.textContent !== num) c.n.textContent = num; c.bar.style.width = q.length ? `${(1 - Math.max(0, q[0].left) / (q[0].kit?CFG.spawnTime*S.arsenal.training:CFG.spawnTime - (g.siege?0:s.castle))) * 100}%` : '0'; }
    // The advisor's next step is marked here too, on its card and on the page that holds it.
    const next: string = g.siege ? g.advice().icon : ''; if (next !== this.hint) { this.cards.get(this.hint)?.b.classList.remove('next'); this.cards.get(next)?.b.classList.add('next'); this.hint = next; const at = next === 'barracks' || BUY.includes(next as Buyable) ? 'army' : next in S.cost ? this.pageOf(next) : ''; for (const [k, b] of this.tabs) b.classList.toggle('next', k === at); }
  }
}
