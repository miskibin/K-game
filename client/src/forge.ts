import { CFG } from '../../shared/config.ts';
import { ARSENAL, type Equipment } from '../../shared/types.ts';
import { enlist, isArsenal, isShop, priceOf } from '../../shared/siege.ts';
import type { Build, Buyable, Goods, Snapshot, Stock } from '../../shared/types.ts';
import { el } from './dom.ts';
import type { Game } from './game.ts';
import { ICON } from './icons.ts';
import { tr } from './lang.ts';
import * as T from './text.ts';

const S = CFG.siege; export type Place = Build | 'wall'; type Tab = 'arsenal' | 'town' | 'work' | 'guard' | 'army';
const KEY: Record<Place, string> = { bowyer:"",shieldmaker:"",armorer:"",engineer:"", orchard:'', hopyard:'', brewery:'', inn:'', market:'', hut: 'L', quarry: 'P', farm: 'O', mill: 'T', bakery: 'C', shaft: ',', smithy: '.', cottage: 'I', wall: 'N', gate: 'J', tower: 'B', trap: 'M', barracks: 'U', playground: '/' };
/** What stands on each page of the bar. A kind of goods between two buildings shows how the first one feeds the second. */
const PAGES: Record<'work' | 'town' | 'guard', (Place | Goods | '|')[]> = { work: ['hut', 'quarry', '|', 'farm', 'food', 'mill', 'flour', 'bakery', '|', 'shaft', 'iron', 'smithy', '|', 'cottage'], town:['orchard','|','hopyard','hops','brewery','ale','inn','|','market'], guard: ['wall', 'gate', 'tower', 'trap', '|', 'playground'] };
const BUY: Buyable[] = ['peasant', 'spear', 'archer', 'knight', 'templar', 'rider', 'thief', 'witch', 'bomber', 'ram', 'catapult'], TABS: [Tab, string][] = [['work', tr('Gospodarka')], ['town',tr('Osada')], ['guard', tr('Obrona')], ['arsenal', tr('Zbrojownia')], ['army', tr('Wojsko')]];
const TAB_ICON: Record<Tab, string> = { arsenal: ICON.arms, town: ICON.inn, work: ICON.farm, guard: ICON.wall, army: ICON.fight };
export const nameOf = (k: Place) => (k === 'tower' ? tr('Baszta') : T.ROLE[k]);
/** Everything that something may cost, in the order of the price. */
const COINS = ['gold','bread', 'arms', 'food', 'wood', 'stone'] as const;
export const good = (k: Goods, n: number | string) => el('span', { class: 'good' }, el('i', { html: ICON[k] }), el('b', {}, String(n)));
export const price = (c: Partial<Stock>) => el('em', {}, ...COINS.flatMap((k) => (c[k] ? [el('u', { html: ICON[k] }), String(c[k])] : [])));
const wage = (r: Buyable, siege: boolean): Partial<Stock> => (r === 'catapult' || r === 'bomber' || r === 'templar' || r === 'spear' || r === 'rider' || (siege && r !== 'peasant' && r !== 'witch' && r !== 'thief') ? S.hire[r] : CFG.cost[r]);
/** Twelve wheat in, six flour out, in pictures. */
export function recipe(k: string, level = 0) { if (k==='inn') return el('div',{class:'recipe'},good('ale',S.jobs.inn.take),'→',tr('Zadowolenie')); if (!isShop(k)) return null; const j = S.jobs[k]; return el('div', { class: 'recipe' }, ...(j.from ? [good(j.from, j.take), ...Object.entries(j.also ?? {}).map(([q, n]) => good(q as Goods, n)), el('span', {}, '→')] : []), good(j.makes, j.load + (k === 'mill' && level ? S.extraFlour : 0))); }
type Tip = () => (Node | string | null)[];
/** Hints with more than one line in them. */
export const TIPS = new WeakMap<Element, Tip>();
interface Card { kit?: Equipment; b: HTMLButtonElement; em: HTMLElement; n: HTMLElement; bar: HTMLElement; why: string | null }

/** The bar at the bottom: houses and walls to build, and people to hire. One page at a time, each thing with its name, key and price. */
export class Forge {
  readonly root = el('div', { class: 'panel forge' }); private tabs = new Map<Tab, HTMLButtonElement>(); private pages = new Map<Tab, HTMLElement>(); private head = el('div', { class: 'tabs' });
  private cards = new Map<string, Card>(); private game: Game | null = null; private hint = '';
  private supply = new Map<Equipment,HTMLElement>();
  private training = tr('Sprzęt pobierany przy rekrutacji. Szkolenie krótsze o {n}%.',{n:Math.round(100*(1-S.arsenal.training))});
  private arsenal() {
    const page=el('div',{class:'page arsenal'});
    for(const shop of ARSENAL){
      const kit=S.jobs[shop].makes as Equipment;
      const count=el('b');
      this.supply.set(kit,count);
      const stock=el('div',{class:'ready-kit','data-tip':'','aria-label':tr('Na składzie')},
        el('i',{html:ICON[kit]}),el('span',{},T.GOODS[kit][0]),count);
      TIPS.set(stock,()=>[el('b',{},T.GOODS[kit][0]),T.equipmentTip(kit),this.training]);
      page.append(el('div',{class:'artisan'},this.house(shop),stock));
    }
    return page;
  }
  constructor() {
    for (const [k, name] of TABS) { const b = el('button', { type: 'button', class: 'tab', onclick: () => this.open(k) }, el('i', { html: TAB_ICON[k] }), name); this.tabs.set(k, b); this.head.append(b); }
    for (const k of ['work', 'town', 'guard'] as const) this.pages.set(k, el('div', { class: 'page' }, ...PAGES[k].map((q) => (q === '|' ? el('hr') : q in S.cost ? this.house(q as Place) : el('div', { class: 'link', 'data-good': q }, el('i', { html: ICON[q as Goods] }))))));
    this.pages.set('arsenal',this.arsenal());
    this.pages.set('army', el('div', { class: 'page' }, this.house('barracks'), el('hr'), ...BUY.map((r) => this.card(r, T.ROLE[r], '', price(wage(r, false)), () => this.game?.buy(r))))); this.root.append(this.head, ...this.pages.values()); this.open('work');
  }
  private house(k: Place) { const b = this.card(k, nameOf(k), KEY[k], price(S.cost[k]), () => this.game?.quick(k)); TIPS.set(b, () => [el('b', {}, `${nameOf(k)}${KEY[k]?' ('+KEY[k]+')':''}`), T.SIEGE_SKILL[k] ?? T.SKILL[k], recipe(k), ...(isArsenal(k)?[T.equipmentTip(S.jobs[k].makes as Equipment),this.training]:[]), this.reason(k)]); return b; }
  private card(k: string, name: string, key: string, em: HTMLElement, on: () => void) {
    const n = el('b', { class: 'n' }), bar = el('s'), b = el('button', { type: 'button', class: 'card', 'data-k': k, 'data-tip': '', onclick: () => { const c = this.cards.get(k)!; if (c.why) this.game?.refuse(c.why); else on(); } }, key ? el('kbd', {}, key) : null, n, el('i', { html: ICON[k as 'hut'] }), el('span', {}, name), em, bar);
    this.cards.set(k, { b, em, n, bar, why: null }); if (!key) TIPS.set(b, () => [el('b', {}, T.ROLE[k as Buyable]), (this.game?.siege && T.SIEGE_SKILL[k as Buyable]) || T.SKILL[k as Buyable], ...this.kitTip(k), this.reason(k)]); return b;
  }
  private kitTip(k:string) {
    const kit=this.cards.get(k)?.kit;
    return kit?[good(kit,T.GOODS[kit][0]),T.equipmentTip(kit),this.training]:[];
  }
  private reason(k: string) { const w = this.cards.get(k)!.why; return w ? el('em', { class: 'why' }, w) : null; }
  open(t: Tab) { for (const [k, b] of this.tabs) b.classList.toggle('on', k === t); for (const [k, p] of this.pages) p.hidden = k !== t; }
  /** The page that holds this building. */
  show(k: string) { this.open(isArsenal(k)?'arsenal':(PAGES.town as string[]).includes(k) ? 'town' : k === 'barracks' ? 'army' : (PAGES.guard as string[]).includes(k) ? 'guard' : 'work'); }
  bind(g: Game | null) {
    this.game = g; if (!g) return; this.head.hidden = !g.siege; this.open(g.siege ? 'work' : 'army'); this.hint = ''; const army = this.pages.get('army')!; (army.children[0] as HTMLElement).hidden = (army.children[1] as HTMLElement).hidden = !g.siege;
    for (const r of BUY) { const c = this.cards.get(r)!, em = price(wage(r, g.siege)); c.kit=undefined; c.b.classList.remove("fitted"); c.em.replaceWith(em); c.em = em; c.b.hidden = g.siege ? r === 'peasant' || r === 'witch' || r === 'thief' : r === 'catapult' || r === 'bomber' || r === 'templar' || r === 'spear' || r === 'rider' || r === 'archer' || r === 'ram'; }
  }
  /** Goods under the pointer light up everything that makes or needs them. */
  glow(k: string | null) { for (const [q, c] of this.cards) { const j = isShop(q) ? S.jobs[q] : null; c.b.classList.toggle('glow', !!k && (!!j && (j.makes === k || j.from === k || k in (j.also ?? {})) || (k === 'people' && q === 'cottage'))); } }

  update(s: Snapshot, g: Game) {
    const own = s.towers.filter((t) => t.side === s.side), count = (k: string) => own.filter((t) => t.kind === k).length, set = (c: Card, why: string | null) => { c.why = why; c.b.classList.toggle('off', !!why); };
    const locked = (k:string) => {
      const need = S.civic.requires[k as Buyable] ?? 0;
      return g.siege && need>s.castle ? (need===1 ? T.DENIED.keep : T.DENIED.citadel) : null;
    };
    const lack = (c: Partial<Stock>) => { for (const k of COINS) { const d = (c[k] ?? 0) - (s.stock[k] ?? 0); if (d > 0) return tr('Brakuje: {what} {n}', { what: T.GOODS[k][0].toLowerCase(), n: d }); } return null; };
    if (g.siege) for (const k of Object.keys(KEY) as Place[]) {
      const c = this.cards.get(k)!, n = count(k), p = priceOf(k, n), text = String(p.wood); if (c.em.lastChild!.textContent !== text) c.em.lastChild!.textContent = text; const num = n && k !== 'wall' ? `×${n}` : ''; if (c.n.textContent !== num) c.n.textContent = num;
      if(isArsenal(k)) {
        c.b.classList.toggle('owned',n>0);
        if(n){ set(c,null); c.b.classList.remove('on'); continue; }
      }
      set(c, locked(k) ?? (n >= S.max[k] ? (k === 'barracks' ? tr('Możesz mieć tylko jedne koszary.') : T.DENIED.many) : lack(p))); c.b.classList.toggle('on', g.placing === k);
    }
    if(g.siege)for(const [kit,label] of this.supply){
      const text=(s.stock[kit]??0)+' / '+S.arsenal.storage[kit];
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
        if(c.kit)em.append(el('u',{html:ICON[c.kit]}),'1');
        c.em.replaceWith(em);c.em=em;c.b.classList.toggle('fitted',!!c.kit);
      }
      set(c, locked(r) ?? (r === 'catapult' && s.units.filter(u => u.role === r).length + q.length >= S.catapult.limit ? T.DENIED.many : !ready ? T.DENIED.barracks : lack(cost) ?? (full ? (g.siege ? T.DENIED.hands : T.DENIED.limit) : null))); const num = q.length ? `+${q.length}` : ''; if (c.n.textContent !== num) c.n.textContent = num; c.bar.style.width = q.length ? `${(1 - Math.max(0, q[0].left) / (q[0].kit?CFG.spawnTime*S.arsenal.training:CFG.spawnTime - (g.siege?0:s.castle))) * 100}%` : '0'; }
    // The advisor's next step is marked here too, on its card and on the page that holds it.
    const next: string = g.siege ? g.advice().icon : ''; if (next !== this.hint) { this.cards.get(this.hint)?.b.classList.remove('next'); this.cards.get(next)?.b.classList.add('next'); this.hint = next; const at = next === 'barracks' || BUY.includes(next as Buyable) ? 'army' : (PAGES.guard as string[]).includes(next) ? 'guard' : next in S.cost ? 'work' : ''; for (const [k, b] of this.tabs) b.classList.toggle('next', k === at); }
  }
}
