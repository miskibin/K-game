import { rank, roadCost } from '../../shared/frontier.ts';
import { idleWorkshop } from './recruitment.ts';
import { Marks } from './marks.ts';
import { Portrait } from './portrait.ts';
import { tr } from './lang.ts';
import { CFG } from '../../shared/config.ts';
import { VillagePanel, upgrades } from './development.ts';
import { extensionCost, isShop, populationCap, roomFor, wallScale } from '../../shared/siege.ts';
import { CASTLES, FIELDS, FORESTS, ROCKS, ORES, dist, H, HAMLETS, SHRINES, W } from '../../shared/map.ts';
import { YARD_SECTIONS, EQUIPMENT, shortfall, type Bag } from '../../shared/types.ts';
import type { Goods, P, Road, Role, SitePlan, Snapshot, Stock } from '../../shared/types.ts';
import { btn, el } from './dom.ts';
import { CouncilPanel, income } from './council.ts';
import { CASTLE, FIGHTERS, type Game } from './game.ts';
import { ICON } from './icons.ts';
import { roadKey } from './roads.ts';
import { Forge, roadIcon, deficitRow, showDeficit, missingLabel, TIPS, nameOf, price, recipe, type Place } from './forge.ts';
import { Parley } from './parley.ts';
import { TrialPanel, waiting } from './trial.ts';
import { sailing, shipAt } from '../../shared/ship.ts';
import { drawHut, drawKeep, drawValley } from './minimap.ts';
import * as T from './text.ts';
import { CORNER, uiOf } from './world/geo.ts';

const ROLES: Role[] = ['king', 'knight', 'templar', 'rider', 'spear', 'thief', 'witch', 'bomber', 'archer', 'medic', 'peasant', 'ram', 'catapult'], S = CFG.siege, WARES: Goods[] = ['food', 'flour', 'bread', 'iron', 'arms', 'wood', 'stone'];
const QUICK = [['food', 'food', tr('Koś zboże'), 'Z'], ['wood', 'wood', tr('Ścinaj drzewa'), 'C'], ['guard', 'shield', tr('Strzeż króla'), 'G'], ['fury', 'fight', tr('Szał: atakuj wrogów i budynki'), 'Z'], ['hold', 'flag', tr('Pilnuj pozycji'), 'Z'], ['defend','tower',tr('Broń obszaru. PPM na własnej jednostce ustawia eskortę'), 'Shift+G'], ['tower', 'tower', tr('Strażnica'), 'B'], ['wall', 'wall', tr('Mur: przeciągnij linię'), 'N'], ['trap', 'trap', tr('Wilczy dół'), 'M'], ['crown', 'crown', tr('Udawaj króla: złote ślady'), 'V']] as const;

/** The same orders in a word, under their pictures. */
const ORDER: Partial<Record<string, string>> = { guard: tr('Przy królu'), fury: tr('Szał'), hold: tr('Pilnuj'), defend: tr('Broń terenu') };
/** Everything drawn over the valley during a match: pictures first, words only where a picture cannot do. */
function production(g: Game, id: number, paused: boolean, count: number, stopped: number) {
  function control(all: boolean, pause: boolean) {
    const label = all
      ? pause ? tr('Wstrzymaj produkcję we wszystkich budynkach tego typu') : tr('Wznów produkcję we wszystkich budynkach tego typu')
      : pause ? tr('Wstrzymaj produkcję') : tr('Wznów produkcję');
    return el('button', { type:'button', class:'btn', 'aria-label':label,
      'data-tip': !all && pause ? tr('Załoga dokończy opłaconą partię i odda towar.') : label,
      disabled: all && (pause ? stopped === count : stopped === 0),
      onclick:()=>g.send({ t:'production', id, paused:pause, all }) },
      el('i', {html:pause ? ICON.pause : ICON.play}), all ? null : label);
  }
  return el('div', {class:'production'}, control(false,!paused), count > 1 &&
    el('div', {}, el('span',{},tr('Wszystkie ({n})',{n:count})), control(true,true), control(true,false)));
}

export class Hud {
  private council = new CouncilPanel();
  govern(market = false, grow = false) { this.tipBox.classList.remove('on'); this.villages.close(); if (market) this.council.trade(true); else this.council.open(); if (grow) this.council.point(); }
  closeCouncil() { return this.council.charter.close() || this.council.close(); }

  root = el('div', { class: 'hud' });
  private clock = el('div', { class: 'clock' }); private sky = el('i', { class: 'sky' }); private boon = el('div', { class: 'boon', hidden: '' }, el('i'), el('b'));
  private armistice = el('div', { class: 'armistice panel', role: 'status', hidden: '' }); private atPeace = false;
  /** One purse for each kind of goods: how much there is, and how much comes or goes in a minute. */
  private purses = new Map<string, { root: HTMLElement; n: HTMLElement; d: HTMLElement }>();
  private purse(k: string, icon: string, title: string, text: string) {
    const n = el('b'), d = el('small'), root = el('div', { class: `purse ${k}`, 'data-tip': '' }, el('i', { html: icon }), el('div', {}, n, d)); this.purses.set(k, { root, n, d });
    TIPS.set(root, () => [el('b', {}, title), this.game?.siege || !text ? text : null, this.game?.siege && d.textContent ? el('em', {}, tr('Na minutę: {n}', { n: d.textContent })) : null]);
    root.addEventListener('pointerenter', () => { if (this.game?.siege) this.forge.glow(k); }); root.addEventListener('pointerleave', () => this.forge.glow(null)); return root;
  }
  private fill(k: string, text: string, flow?: number) { const p = this.purses.get(k)!, d = flow ? (flow > 0 ? `+${flow}` : `−${-flow}`) : ''; if (p.n.textContent !== text) p.n.textContent = text; if (p.d.textContent !== d) p.d.textContent = d; p.d.classList.toggle('down', (flow ?? 0) < 0); p.root.classList.toggle('falls', (flow ?? 0) < 0); }
  /** What a ruler looks at most often, so it comes first. Gold opens manual trade. The mood button opens the council. */
  private treasury() {
    const p = this.purse('gold', ICON.gold, ...T.GOODS.gold); p.addEventListener('click', () => this.showTrade());
    p.setAttribute('role','button'); p.tabIndex = 0;
    p.setAttribute('aria-label', tr('Handel'));
    p.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); this.showTrade(); } };
    TIPS.set(p, () => [el('b', {}, T.GOODS.gold[0] + ' · ' + tr('Handel')), T.GOODS.gold[1], this.game?.snap ? el('em', {}, tr('Z podatków na minutę: +{n}', { n: income(this.game.snap) })) : null]); return p;
  }
  private flags = el('div', { class: 'purse flags', 'data-tip': tr('Twoje wioski') }, el('i', { html: ICON.village }), el('div', {}, el('b')));
  villages = new VillagePanel();
  private hamlets: HTMLElement[] = []; private hams = el('div', { class: 'hams' }); private forge = new Forge();
  private suggestedShop: number | null = null;
  private goalText = el('span'); private goalWhy = el('small'); private goalIcon = el('i'); private goal!: HTMLButtonElement;
  private quick: HTMLButtonElement[] = [];
  /** Only the people selected right now, one chip for each kind. */
  private pick = el('div', { class: 'pick', hidden: '' }); private chips = new Map<Role, HTMLButtonElement>(); private orders = el('div', { class: 'panel orders' }); private keep = el('div', { class: 'panel keep' }); private keepKey = '';
  private idle = el('button', { type: 'button', class: 'panel idlers', hidden: '', 'data-tip': tr('Chłopi bez zajęcia (F)'), onclick: () => this.game?.idlers() }, el('i', { html: ICON.peasant }), el('b'));
  private missing = el('div', { class: 'shortage', role: 'status' });
  private missingTimer = 0;
  private toasts = el('div', { class: 'toasts', 'aria-live': 'polite' }); private banner = el('div', { class: 'banner', 'aria-live': 'assertive' }); private bannerT = 0; readonly portrait = new Portrait();
  private tipBox = el('div', { class: 'tip', role: 'tooltip' }); private uiTip = false; private boxEl = el('div', { class: 'selbox' }); private labelBox = el('div', { class: 'labels' }); private marks = new Marks();
  private metal = el('div', { class: 'chain' }, ...WARES.slice(3, 5).map((k) => this.purse(k, ICON[k], ...T.GOODS[k])));
  private kits = el('div', { class: 'chain kits' }, ...EQUIPMENT.map((k) => this.purse(k, ICON[k], ...T.GOODS[k])));
  private fight!: HTMLElement; private corner!: HTMLElement;
  private map = el('canvas'); private mapBox = el('div', { class: 'panel map', 'data-tip': '' }, this.map); private mapBg = document.createElement('canvas'); private mapT; private pings: { p: P; c: string; t: number }[] = [];
  parley = new Parley();
  private trial = new TrialPanel();
  tutorial = el('div', { class: 'panel lesson' });
  modal: () => boolean = () => false;
  private game: Game | null = null;

  private plan = btn('', () => this.game?.togglePlans(), 'icon plan', {
    hidden: '', 'aria-label': tr('Planowanie'), 'aria-pressed': 'false',
    'data-tip': tr('Planowanie (Shift+B) · Buduj automatycznie, gdy wystarczy drewna'), html: ICON.plan,
  });
  /** Pause, 1× and 2× side by side. In a pause one can still build and give orders. */
  onSpeed: (rate: number) => void = () => {};
  private rates = ([[0, tr('Pauza: możesz budować i wydawać rozkazy (Pause)')], [1, tr('Zwykła prędkość')], [2, tr('Podwójna prędkość')]] as const).map(([rate, name]) => ({ rate, b: el('button',
    { type: 'button', class: 'btn icon', 'aria-label': name, 'data-tip': name, 'aria-pressed': 'false', onclick: () => this.onSpeed(rate) }, rate ? `${rate}×` : el('i', { html: ICON.pause })) }));
  readonly speedBar = el('div', { class: 'pace', role: 'group', 'aria-label': tr('Prędkość gry'), hidden: '' }, ...this.rates.map((q) => q.b));
  setSpeed(rate: number) {
    for (const q of this.rates) q.b.setAttribute('aria-pressed', String(q.rate === rate));
    this.speedBar.classList.toggle('halted', rate === 0);
  }
  private top!: HTMLElement; private realmLine!: HTMLElement; private realm = el('div', { class: 'panel top realm' });
  constructor(parent: HTMLElement, openMenu: () => void) {
    this.mapT = this.survey();
    for (const [k, icon, name, key] of QUICK) this.quick.push(el('button', { type: 'button', class: 'trick', 'aria-label': name, 'data-tip': `${name} (${key})`, onclick: () => this.game?.quick(k) }, el('i', { html: ICON[icon] }), k in ORDER ? el('span', { class: 'do' }, ORDER[k]!) : null, ...(k === 'tower' ? [price({ wood: CFG.tower.cost[0].wood })] : k === 'wall' ? [price({ wood: CFG.wall.cost })] : k === 'trap' ? [price({ wood: CFG.trap.cost })] : k === 'crown' ? [price({ wood: CFG.crownCost })] : [])));
    this.orders.append(...this.quick);
    this.goal = el('button', { type: 'button', class: 'panel goal', onclick: () => { const g = this.game;
      if (!g?.snap) return;
      if (this.suggestedShop === null) return g.follow(g.advice());
      const shop = this.forge.recruiting && idleWorkshop(g.snap);
      if (shop && shop.id === this.suggestedShop) g.inspectWorkshop(shop); } }, this.goalIcon, el('div', {}, this.goalText, this.goalWhy));
    TIPS.set(this.mapBox, () => {
      if (!this.game?.siege) return [tr('Kliknij, aby przenieść widok.')];
      const row = (paint: (x: CanvasRenderingContext2D) => void, text: string) => { const c = el('canvas', { width: 36, height: 36 }); paint(c.getContext('2d')!); return el('span', {}, c, text); }, mine = uiOf(this.game.me), rival = [0, 1, 2, 3].find((k) => k !== this.game!.me && this.game!.snap?.out[k] === false) ?? -1;
      const fill = (c: string, path: (x: CanvasRenderingContext2D) => void) => (x: CanvasRenderingContext2D) => { x.fillStyle = c; x.beginPath(); path(x); x.fill(); };
      return [el('div', { class: 'legend' }, row((x) => drawKeep(x, 18, 18, 12, mine, '#ffd15c'), tr('Twój zamek')), row((x) => drawKeep(x, 18, 18, 12, uiOf(rival)), tr('Zamek innego królestwa')), row((x) => drawHut(x, 18, 19, 11, null), tr('Wolna wioska')), row((x) => drawHut(x, 18, 19, 11, mine), tr('Wioska w barwie właściciela')),
        row(fill(mine, (x) => x.arc(18, 18, 9, 0, 7)), tr('Wojsko, większa kropka to większy oddział')), row(fill('#ffd15c', (x) => x.arc(18, 18, 9, 0, 7)), tr('Król')), row(fill('#e4e5ea', (x) => { x.moveTo(6, 27); x.lineTo(18, 9); x.lineTo(30, 27); }), tr('Kamień')), row(fill('#b4553a', (x) => { x.moveTo(18, 6); x.lineTo(30, 18); x.lineTo(18, 30); x.lineTo(6, 18); }), tr('Żelazo')), row((x) => { x.strokeStyle = '#fff'; x.lineWidth = 3; x.strokeRect(5, 9, 26, 18); }, tr('To widzisz teraz na ekranie'))), el('em', {}, tr('Kliknij, aby przenieść widok.'))];
    });
    this.map.addEventListener('contextmenu', e => e.preventDefault());
    this.map.addEventListener('pointerdown', (e) => {
      if (this.game?.siege && e.button === 2) {
        const r = this.map.getBoundingClientRect();
        this.game.groundOrder({ x: ((e.clientX-r.left)/r.width-0.5)*W, z: ((e.clientY-r.top)/r.height-0.5)*H }, e);
        return;
      }
      const go = (q: PointerEvent) => { const r = this.map.getBoundingClientRect(); this.game?.lookAt(((q.clientX - r.left) / r.width) * W - W / 2, ((q.clientY - r.top) / r.height) * H - H / 2); }; go(e); this.map.setPointerCapture(e.pointerId); this.map.onpointermove = go; this.map.onpointerup = () => { this.map.onpointermove = null; }; });
    this.trial.onPick = () => { const g = this.game; if (!g?.snap) return; if (g.snap.deed?.t === 'fair') this.showTrade(); else g.follow(g.advice()); };
    this.council.onOpen = () => this.govern();
    this.parley.onOpen = () => { this.villages.close(); this.council.close(); };
    this.flags.onclick = () => { if (this.game) { this.council.close(); this.villages.cycle(this.game); } };
    this.realmLine = el('div', { class: 'realm-line' }, this.treasury(), this.council.toggle, this.purse('people', ICON.unknown, tr('Twoi ludzie'), tr('Ilu masz i ilu się zmieści. Miejsca dają chaty.')), this.purse('free', ICON.peasant, tr('Wolni ludzie'), tr('Sami idą do pracy. W koszarach zostają żołnierzami.')), this.flags, this.boon, this.clock, this.sky, this.hams);
    this.root.append(this.villages.root,this.marks.el, this.labelBox, this.boxEl,
      this.corner = el('div', { class: 'corner' }, el('div', { class: 'boards' }, this.realm, this.top = el('div', { class: 'panel top' },
        el('div', { class: 'wares' }, ...WARES.slice(0, 3).map((k) => this.purse(k, ICON[k], ...T.GOODS[k])), this.metal, this.kits, ...WARES.slice(5).map((k) => this.purse(k, ICON[k], ...T.GOODS[k]))),
        this.realmLine)), this.trial.root, this.armistice, this.goal, this.tutorial, this.parley.cards, this.toasts),
      this.council.root, this.council.exchange, this.council.charter.dialog, this.parley.sheet, this.parley.fate, el('div', { class: 'menus' }, this.parley.button, this.speedBar, document.fullscreenEnabled ? btn('', () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen().catch(() => {}); }, 'icon', { 'aria-label': tr('Pełny ekran'), 'data-tip': tr('Pełny ekran'), html: ICON.full }) : null, btn('', openMenu, 'icon', { 'aria-label': tr('Menu'), html: ICON.menu })),
      this.fight = el('div', { class: 'fightbox', hidden: '' }, this.bat, el('button', { type: 'button', class: 'panel flee', 'aria-label': tr('Odwrót'), 'data-tip': tr('Odwrót pod zamek (R)'), html: ICON.flee, onclick: () => this.game?.retreat() })),
      el('div', { class: 'base' }, el('div', { class: 'dock' }, this.idle, this.resources, this.mapBox), el('div', { class: 'mid' }, el('div', { class: 'chosen' }, this.pick, this.keep), this.forge.root), this.plan), this.banner, this.missing, this.tipBox);
    TIPS.set(this.council.toggle, () => [el('b', {}, tr('Zadowolenie')), tr('Od 0 do 100. Zadowoleni ludzie szybciej przybywają. Kliknij (H), by zmienić podatki i racje.')]);
    TIPS.set(this.purses.get('people')!.root, () => [el('b', {}, tr('Twoi ludzie')), this.game?.siege && this.game.snap ? tr('Zajęte i wszystkie miejsca. Osada pomieści najwyżej {n} ludzi.', { n: populationCap(this.game.snap.out) }) : null]);
    this.pick.append(el('div', { class: 'chips' }), this.service, this.orders); this.keep.hidden = true;
    parent.append(this.root); this.show(false);
    // Hints on buttons stay for as long as the pointer rests on them.
    this.root.addEventListener('pointerover', (e) => { const t = (e.target as HTMLElement).closest?.<HTMLElement>('[data-tip]'); if (!t) return; this.uiTip = true; const r = t.getBoundingClientRect(); const more = TIPS.get(t); if (more) this.tipBox.replaceChildren(...more().filter((q) => q !== null)); else this.tipBox.textContent = t.dataset.tip!; this.tipBox.classList.add('on'); const b = this.tipBox.getBoundingClientRect(), up = r.top > innerHeight / 2; this.put(r.left + r.width / 2 - b.width / 2, up ? r.top - b.height - 10 : r.bottom + 10); });
    this.root.addEventListener('pointerout', (e) => { const t = (e.target as HTMLElement).closest?.('[data-tip]'), to = e.relatedTarget as Element | null; if (t && !t.contains(to)) { this.uiTip = false; this.tipBox.classList.remove('on'); } });
  }
  show(on: boolean) {
    this.root.hidden = !on;
    // Final remarks may play after the match HUD has been replaced by the results.
    if (on) this.toasts.after(this.portrait.root);
    else this.root.after(this.portrait.root);
  }
  showTrade() { this.tipBox.classList.remove('on'); this.villages.close(); this.council.trade(); }
  showArmy() { this.forge.show('barracks'); }
  /** Opens the page of the build menu that holds this building. */
  showCard(k: Place) { this.forge.show(k); }
  private service=el('div',{class:'service'});
  bind(g: Game | null) {
    this.resources.hidden = !g?.siege;
    this.resources.replaceChildren();
    if (g?.siege) {
      this.resourceButton(g, 'wood', FORESTS, tr('Lasy'));
      this.resourceButton(g, 'stone', ROCKS, tr('Złoża kamienia'));
      this.resourceButton(g, 'iron', ORES, tr('Złoża żelaza'));
    }
    this.plan.hidden = !g?.siege;
    this.plan.ariaPressed = String(!!g?.planning);
    this.villages.close(); this.game = g; this.keepKey = ''; this.atPeace = false; this.armistice.hidden = true; this.trial.root.hidden = true; this.root.classList.remove('campaign'); this.root.classList.toggle('stronghold', !!g?.siege); this.council.bind(g?.siege ? (o, cost) => { if (!cost || !g.short(cost)) g.send(o); } : null); this.parley.bind(g); this.portrait.hide(); if (g) { this.mapT = this.survey(); (g.siege ? this.realm : this.top).append(this.realmLine); this.realm.hidden = !g.siege; this.purses.get('people')!.root.firstElementChild!.innerHTML = g.siege ? ICON.people : ICON.unknown; if (g.siege) { this.top.append(this.boon); this.clock.remove(); this.sky.remove(); } else this.realmLine.append(this.boon, this.clock, this.sky, this.hams); this.hamlets = HAMLETS.map(() => el('i', { class: 'ham', html: ICON.pennant })); this.hams.replaceChildren(...this.hamlets); this.forge.bind(g); for (const k of ['flour', 'bread', 'stone', 'free', 'gold']) this.purses.get(k)!.root.hidden = !g.siege; this.metal.hidden = this.kits.hidden = !g.siege; if (g.siege) this.goal.before(this.fight); else this.corner.after(this.fight); this.flags.hidden = !g.siege || !HAMLETS.length; this.hams.hidden = g.siege; const key = this.chips.get('king'); if (key) { key.setAttribute('aria-label', T.MANY.king); key.dataset.tip = tr('Tylko {who} (Shift: bez nich)', { who: T.MANY.king.toLowerCase() }); } { const i = QUICK.findIndex(([k]) => k === 'guard'); this.quick[i].dataset.tip = `${g.realms[g.me].look.queen ? tr('Strzeż królowej') : tr('Strzeż króla')} (G)`; } } this.marks.dress(); this.marks.draw([], []); this.placeMap.forEach((c) => c.remove()); this.placeMap.clear(); this.toasts.replaceChildren(); this.missing.replaceChildren(); this.banner.className = 'banner'; this.tutorial.hidden = true; this.uiTip = false; this.tip(null); this.pings = []; this.keepKey = ''; this.pick.hidden = this.keep.hidden = true; this.root.classList.toggle('left-side', g !== null); }

  update(s: Snapshot, g: Game) {
    if (g.siege && this.plan.ariaPressed !== String(g.planning)) this.plan.ariaPressed = String(g.planning);
    for (const k of WARES) if (g.siege || k === 'food' || k === 'wood') this.fill(k, String(s.stock[k] ?? 0), s.flow?.[k]); this.clock.textContent = T.time(s.time);
    if (g.siege) { this.clock.dataset.tip = tr('Czas oblężenia'); this.clock.classList.remove('late'); } else { this.clock.dataset.tip = s.zone !== null ? tr('Dolina się zamyka') : tr('Mgła za {time}', { time: T.time(Math.max(0, CFG.zoneStart - s.time)) }); this.clock.classList.toggle('late', s.time > CFG.zoneWarn); }
    if (this.sky.dataset.k !== s.weather) { this.sky.dataset.k = s.weather; this.sky.innerHTML = ICON[s.weather]; this.sky.dataset.tip = T.SKY[s.weather]; }
    this.fill('people', `${g.siege ? s.people : s.units.length}/${s.limit}`); if (g.siege) { this.fill('free', String(s.free)); this.fill('gold', String(s.stock.gold ?? 0)); this.purses.get('iron')!.root.hidden = !s.stock.iron && !s.towers.some((t) => t.side === s.side && (t.kind === 'shaft' || t.kind === 'smithy')); this.purses.get('flour')!.root.hidden = !s.stock.flour && !s.towers.some((t) => t.side === s.side && t.kind === 'mill'); this.purses.get('food')!.root.classList.toggle('low', s.time > 30 && s.stock.food < 15); this.purses.get('people')!.root.classList.toggle('low', s.people >= s.limit && !g.crowded()); this.flags.querySelector('b')!.textContent = `${s.hamlets.filter((h) => h.owner === s.side).length}/${s.hamlets.length}`; this.flags.firstElementChild!.className = `ham ${CORNER[s.side]}`; }
    if (g.siege) { const big = !!g.storehouse('armory'); for (const k of EQUIPMENT) { const n = s.stock[k] ?? 0, all = roomFor(k, big), root = this.purses.get(k)!.root; this.fill(k, `${n}/${all}`); root.hidden = !n && !s.towers.some((t) => t.side === s.side && isShop(t.kind) && S.jobs[t.kind].makes === k); root.classList.toggle('brim', n >= all); } }
    this.trial.update(s); this.root.classList.toggle('campaign', s.deed?.t === 'march');
    this.armistice.hidden = !s.armistice;
    if (s.armistice) this.armistice.textContent = tr('Czas pokoju: {time}', { time: T.time(s.armistice) });
    else if (this.atPeace) this.toast(tr('Czas pokoju minął. Do broni!'), 'bad');
    this.atPeace = !!s.armistice;
    this.boon.hidden = !s.boon; if (s.boon) { const k = s.boon.kind; if (this.boon.dataset.k !== k) { this.boon.dataset.k = k; this.boon.firstElementChild!.innerHTML = ICON[k]; this.boon.dataset.tip = `${T.BOON[k][0]}. ${T.BOON[k][1]}`; } this.boon.lastElementChild!.textContent = String(s.boon.left); }
    const a = g.advice();
    const shop = g.siege && this.forge.recruiting && !a.urgent ? idleWorkshop(s) : undefined;
    this.suggestedShop = shop?.id ?? null;
    const text = shop ? tr('Brak wolnych ludzi · Pokaż zakład') : a.text;
    const why = shop ? tr('{name} · {reason} · Możesz wstrzymać produkcję', {
      name: nameOf(shop.kind), reason: shop.full ? tr('Zapas broni pełny') :
        shop.kind === 'hut' ? tr('Brak drzew') : tr('Brakuje surowców'),
    }) : g.siege && !(a.urgent && a.icon !== 'food') ? a.why ?? T.WHY[a.icon] ?? '' : '';
    if (this.goalText.dataset.t !== text || this.goalWhy.textContent !== why) {
      this.goalText.dataset.t = text;
      this.goalText.textContent = g.siege ? text.replace(/ \([^ ]\)/, '') : text;
      this.goalWhy.textContent = why;
      this.goalIcon.innerHTML = ICON[shop?.kind ?? a.icon];
      this.goal.classList.remove('new'); void this.goal.offsetWidth; this.goal.classList.add('new');
    }
    this.goal.classList.toggle('urgent', !!a.urgent); this.goal.hidden = !this.tutorial.hidden;
    s.hamlets.forEach((h, i) => { const e = this.hamlets[i]; e.className = `ham ${h.owner === null ? '' : CORNER[h.owner]} ${h.flag ? 'busy' : ''}`; e.dataset.tip = `${T.hamlet(i)}: ${h.owner === null ? tr('niczyja') : h.owner === s.side ? tr('Twoja') : g.nameOf(h.owner)}`; });
    this.villages.update(s); this.council.update(s); this.forge.update(s, g);
    const free = s.zone === null ? s.units.filter((v) => v.role === 'peasant' && v.site === null && v.mode === 'idle').length : 0; this.idle.hidden = !free; if (free) this.idle.lastElementChild!.textContent = String(free);
    this.parley.update(s, g); this.selection(s, g); this.battle(g); this.drawMap(s, g);
  }

  private siteActions(site: SitePlan, sites: SitePlan[], g: Game) {
    const ruins = site.ruin ? sites.filter(q => q.ruin) : [];
    const total = ruins.reduce((sum, q) => sum + q.wood, 0);
    const key = `site/${site.id}/${site.wood}/${ruins.length}/${total}`;
    if (key === this.keepKey) return;
    this.keepKey = key;
    const action = (label: string, onclick: () => void, wood?: number) =>
      el('button', { type: 'button', class: 'better', onclick }, el('span', { class: 'do' }, label), wood == null ? null : price({ wood }));
    this.keep.replaceChildren(el('i', { class: 'big', html: ICON[site.kind] }), el('strong', {}, nameOf(site.kind)));
    if (site.ruin) {
      this.keep.append(action(tr('Odbuduj'), () => g.send({ t: 'rebuild', id: site.id }), site.wood));
      if (ruins.length > 1) this.keep.append(action(tr('Odbuduj wszystko · {n} drewna', { n: total }), () => g.send({ t: 'rebuild' })));
    } else this.keep.append(price({ wood: site.wood }));
    this.keep.append(action(site.ruin ? tr('Usuń ślad zniszczenia') : tr('Anuluj plan'), () => g.send({ t: 'dismiss', id: site.id })));
  }

  private roadActions(r: Road, s: Snapshot, g: Game) {
    const stone = r.paved ? 0 : roadCost({ ...r, paved: true }, s.roads);
    const missing = shortfall(s.stock, { stone });
    const key = `${roadKey(r)}/${stone}/${missing?.stone ?? 0}/${g.confirmRoadRemoval}`;
    if (key === this.keepKey) return;
    this.keepKey = key;
    const action = (label: string, icon: string, onclick: () => void, tip = label) =>
      el('button', { type: 'button', class: 'better', 'aria-label': label, 'data-tip': tip, onclick },
        el('i', { html: icon }), el('span', { class: 'do' }, label));
    this.keep.replaceChildren(el('i', { class: 'big', html: roadIcon(r.paved) }),
      el('div', { class: 'lvl' }, el('strong', {}, r.paved ? tr('Droga kamienna') : tr('Droga gruntowa')),
        el('span', { class: 'state good' }, r.paved ? tr('Transport +38%') : tr('Transport +18%'))),
      action(tr('Kopiuj'), roadIcon(r.paved), () => g.layRoad(r.paved, true), tr('Kopiuj drogę (Shift+C lub dwuklik)')));
    if (!r.paved) {
      const pave = action(tr('Ulepsz'), ICON.up, () => { if (!g.short({ stone })) g.changeRoad('pave'); },
        tr('Ulepsz na kamienną · {n} kamienia', { n: stone }));
      const deficit = deficitRow();
      pave.append(price({ stone }), deficit);
      pave.classList.toggle('poor', !!missing);
      showDeficit(deficit, missing);
      this.keep.append(pave);
    }
    this.keep.append(action(g.confirmRoadRemoval ? tr('Potwierdź') : tr('Usuń'), ICON.raze,
      () => g.raze(), g.confirmRoadRemoval ? tr('Potwierdź usunięcie') : tr('Usuń drogę (Delete)')));
  }
  private selection(s: Snapshot, g: Game) {
    const us = s.units.filter((q) => g.selected.has(q.id)), t = us.length ? undefined : s.towers.find((q) => q.id !== null && q.id === g.tower), home = !us.length && g.tower === CASTLE && !g.siege; this.pick.hidden = !us.length;
    const men=us.filter(u=>u.victories!==undefined);
    this.service.hidden=!men.length;
    if(men.length){
      const n=men[0].victories!, i=rank(n);
      const label=[tr('Rekrut'),tr('Doświadczony'),tr('Weteran'),tr('Elita')][i];
      const next=[S.logistics.seasoned,CFG.vetKills,S.logistics.elite][i];
      const line=men.length===1 ? tr('{rank} · Pokonani {kills} · +{pct}% obrażeń',{rank:label,kills:next?n+'/'+next:String(n),pct:Math.round((S.logistics.skill[i]-1)*100)}) :
        tr('Weterani i elita · {n}/{all}',{n:men.filter(u=>rank(u.victories!)>=2).length,all:men.length});
      if(this.service.textContent!==line)this.service.textContent=line;
    }
    const site = g.siteId !== null && s.sites?.find(q => q.id === g.siteId);
    this.keep.hidden = !t && !home && !site && !g.road;
    if (g.road) return this.roadActions(g.road, s, g);
    if (site) return this.siteActions(site, s.sites!, g);
    for (const role of ROLES) {
      const n = us.filter((v) => v.role === role); let c = this.chips.get(role);
      if (!c) { c = el('button', { type: 'button', class: 'chip', 'aria-label': T.MANY[role], 'data-tip': tr('Tylko {who} (Shift: bez nich)', { who: T.MANY[role].toLowerCase() }), onclick: (e: MouseEvent) => this.game?.sift(role, e.shiftKey) }, el('i', { html: ICON[role] }), el('b'), el('s', {}, el('b'))) as HTMLButtonElement; this.chips.set(role, c); this.pick.firstElementChild!.append(c); }
      c.hidden = !n.length; if (!n.length) continue; c.children[1].textContent = n.length > 1 ? String(n.length) : ''; const hp = n.reduce((k, v) => k + v.hp, 0) / n.length; (c.querySelector('s b') as HTMLElement).style.width = `${hp * 100}%`; c.classList.toggle('low', hp < 0.35);
    }
    if (us.length) {
      const men = us.filter((q) => FIGHTERS.includes(q.role)), only = us.every((q) => q.role === 'king'), on = { defend: g.defending || (men.length > 0 && men.every(q => !!q.duty)), food: us.every((q) => q.site !== null && q.site < FIELDS.length), wood: us.every((q) => q.site !== null && q.site >= FIELDS.length), guard: !only && us.every((q) => q.guard || q.role === 'king'), fury: men.length > 0 && men.every((q) => q.stance === 'fury'), hold: men.length > 0 && men.every((q) => q.stance === 'hold'), crown: us.some((q) => q.crown > 0), tower: g.placing === 'tower', wall: g.placing === 'wall', trap: g.placing === 'trap' };
      QUICK.forEach(([k], i) => { const b = this.quick[i]; b.hidden = (only && (k === 'guard' || k === 'crown')) || ((k === 'fury' || k === 'hold' || k === 'defend') && (!g.siege || !men.length)) || (g.siege && (k === 'food' || k === 'wood' || k === 'crown' || k === 'tower' || k === 'wall' || k === 'trap')); b.disabled = (k === 'crown' && s.stock.wood < CFG.crownCost) || (k === 'tower' && s.stock.wood < CFG.tower.cost[0].wood) || (k === 'wall' && s.stock.wood < CFG.wall.cost) || (k === 'trap' && s.stock.wood < CFG.trap.cost); b.classList.toggle('on', on[k]); });
    }
    if (!t && !home) { this.keepKey = ''; return; }
    const sections = g.siege && t?.kind === 'playground' && t.built === 1
      ? YARD_SECTIONS.filter(kind => !s.towers.some(q => q.side === g.me && q.kind === kind) && !s.sites?.some(q => !q.ruin && q.kind === kind)) : [];
    const extension = g.siege && t ? extensionCost(t.kind) : undefined;
    const level = home ? s.castle : t!.level, stone = !home && (t!.kind === 'wall' || t!.kind === 'gate'), max = home ? 3 : t!.kind === 'tower' ? 3 : stone || extension ? 1 : 0, next: Partial<Stock> | undefined = g.siege ? (t!.kind === 'tower' ? S.towerUp[level] : stone && !level ? { stone: S.wallStone } : !level ? extension : undefined) : home ? CFG.fort.cost[level] : t!.kind === 'tower' ? CFG.tower.cost[level + 1] : stone && !level ? { wood: CFG.wall.stone } : undefined;
    const peers = t?.crew && t.built === 1 ? s.towers.filter(q => q.side === g.me && q.kind === t.kind && q.built === 1) : [];
    const stopped = peers.filter(q => q.paused).length;
    const recruits = g.siege && t?.kind === 'barracks' ? s.queue.filter(q => q.id != null) : [];
    const icon = home ? 'fort' : t!.kind, crew = t?.crew, state = !crew || t!.built < 1 ? '' : t!.paused ? 'paused' : t!.full ? 'full' : t!.lack ?? (!crew[0] ? 'people' : 'busy'), key = `${sections.join()}${icon}${home ? 0 : t!.id}${level}${t?.kind === 'cottage' && g.crowded() ? 'full' : ''}${crew?.join() ?? ''}${state}/${s.castle}/${peers.length}/${stopped}${g.rally() ? 'r' : ''}/${recruits.map(q => q.id).join()}`, why = extension ? (t!.kind === 'cottage' && !level && g.crowded() ? T.DENIED.full : s.castle ? upgrades[t!.kind] : T.DENIED.keep) : g.siege && t?.kind==='tower' && level===2 && s.castle<S.civic.finalTower ? T.DENIED.citadel : home ? tr('Rozbuduj zamek: więcej łuczników, ludzi i dochodu') : stone ? tr('Zmień cały mur w kamienny. Cena za jeden odcinek') : level === 2 ? tr('Ulepsz: ogniste kule') : tr('Ulepsz: dalszy zasięg i mocniejsze strzały');
    if (key !== this.keepKey) { this.keepKey = key; this.keep.replaceChildren(el('i', { class: 'big', html: ICON[icon] }), el('div', { class: 'lvl' }, home ? null : el('strong', {}, g.siege ? nameOf(t!.kind as Place) : T.ROLE[t!.kind]), max ? el('div', { class: 'stars' }, '★'.repeat(level + 1), el('span', {}, '★'.repeat(max - level))) : null, el('s', {}, el('b')), state ? el('span', { class: `state ${state === 'busy' ? 'good' : state === 'paused' ? 'paused' : 'bad'}` }, state === 'paused' ? (crew?.[0] ? tr('Kończy partię') : tr('Wstrzymano')) : state === 'busy' ? tr('Pracuje') : state === 'people' ? tr('Brakuje ludzi') : state === 'full' ? tr('Zapas pełny') : t!.kind === 'hut' ? tr('Brakuje drzew') : tr('Czeka: {what}', { what: T.GOODS[state as Goods][0].toLowerCase() })) : null), ...(!home && crew && isShop(t!.kind) ? [el('div', { class: 'shopfloor' }, recipe(t!.kind,level), el('div', { class: 'crew' }, ...Array.from({ length: crew[1] }, (_, i) => el('i', { class: i < crew[0] ? '' : 'none', html: ICON.peasant }))))] : []), ...(peers.length && t && t.id !== null ? [production(g,t.id,!!t.paused,peers.length,stopped)] : []), ...(next ? [el('button', { type: 'button', class: 'better up', 'aria-label': tr('Ulepsz'), 'data-tip': why, onclick: (e: MouseEvent) => { const low = (e.currentTarget as HTMLElement).dataset.fort; if (low) g.toFort(low); else if (!g.short(next)) g.upgrade(); } }, el('i', { html: ICON.up }), el('span', { class: 'do' }, tr('Ulepsz')), price(next), deficitRow())] : []), ...sections.map(kind => el('button', { type:'button', class:'better', 'data-tip':T.SKILL[kind], onclick:() => g.quick(kind) },
      el('i', {html:ICON[kind]}), el('span', {class:'do'}, T.ROLE[kind]), price(S.cost[kind]))), ...(g.rally() ? [el('button', { type: 'button', class: 'better', 'aria-label': tr('Pokaż flagę zbiórki'), 'data-tip': tr('Pokaż flagę zbiórki'), onclick: () => { const p = g.rally(); if (p) g.lookAt(p.x, p.z); } }, el('i', { html: ICON.pennant }), el('span', { class: 'do' }, tr('Zbiórka'))), el('button', { type: 'button', class: 'better', 'aria-label': tr('Usuń zbiórkę (X)'), 'data-tip': tr('Usuń zbiórkę (X)'), onclick: () => g.dropRally() }, el('i', { class: 'cross' }, '×'), el('span', { class: 'do' }, tr('Bez zbiórki')))] : []), ...(g.siege ? [el('button', { type: 'button', class: 'better', 'aria-label': tr('Rozbierz'), 'data-tip': tr('Rozbierz (Delete). Odzysk drewna zależy od stanu budynku'), onclick: () => g.raze() }, el('i', { html: ICON.raze }), el('span', { class: 'do' }, tr('Rozbierz')))] : []));
      if (recruits.length) this.keep.append(el('div', { class: 'recruits' }, ...recruits.map(q => {
        const label = tr('Anuluj szkolenie · {name}', { name: T.ROLE[q.role] });
        return el('button', { type: 'button', class: 'better', 'aria-label': label, 'data-tip': label,
          onclick: () => g.send({ t: 'unqueue', id: q.id! }) }, el('i', { html: ICON[q.role] }), el('span', {}, '×'));
      })));
    }
    let report = this.keep.querySelector<HTMLElement>('.shift');
    if (t?.shift && t.crew && !t.paused && isShop(t.kind)) {
      if (!report) {
        report = el('div',{class:'shift'},el('div'),el('div',{class:'split'},el('i'),el('i')),el('small'));
        this.keep.querySelector('.shopfloor')?.after(report);
      }
      const {work,travel,seconds,output} = t.shift;
      const label = t.kind === 'inn' ? tr('Obsługa') : T.GOODS[S.jobs[t.kind].makes][0];
      report.children[0].textContent = label+'  '+output+' / '+seconds+' s';
      const bar = report.children[1];
      (bar.children[0] as HTMLElement).style.width = work+'%';
      (bar.children[1] as HTMLElement).style.width = travel+'%';
      report.children[2].textContent = tr('Praca')+' '+work+'% · '+tr('Droga')+' '+travel+'%';
      const tip = t.lack ? (t.kind === 'hut' ? tr('Brakuje drzew') : tr('Czeka: {what}',{what:T.GOODS[t.lack][0].toLowerCase()})) :
        t.full ? tr('Zapas pełny') : t.crew[0]<t.crew[1] ? tr('Brakuje ludzi') :
        seconds>=30 && travel>55 ? tr('Sprawdź odległość do magazynu') : '';
      report.dataset.tip = tr('Przestój')+' '+(100-work-travel)+'% · '+tr('Shift pokazuje pracę zakładów na mapie');
      report.setAttribute('aria-label',report.dataset.tip);
      let note = report.querySelector('em');
      if (tip && travel>55 && !t.lack && !t.full && t.crew[0]===t.crew[1]) {
        if (!note) { note = el('em'); report.append(note); }
        note.textContent = tip;
      } else note?.remove();
    } else report?.remove();
    (this.keep.querySelector('s b') as HTMLElement).style.width = `${(home ? 1 : t!.hp) * 100}%`;
    const b = this.keep.querySelector<HTMLButtonElement>('.up');
    if (b && next) {
      const low = !!extension && !s.castle ? T.DENIED.keep : g.siege && t?.kind === 'tower' && level === 2 && s.castle < S.civic.finalTower ? T.DENIED.citadel : '';
      b.dataset.fort = low;
      b.disabled = !low && !home && (t!.built < 1 || t!.up !== null);
      const missing = low || b.disabled ? null : shortfall(s.stock, next);
      b.classList.toggle('poor', !!missing);
      showDeficit(b.lastElementChild as HTMLElement, g.siege ? missing : null);
    }
  }

  private resources = el('div', { class:'panel map-resources' });
  /** Locations on the public map, independent of who works them or what is in sight. */
  private resourceButton(g: Game, kind: 'wood' | 'stone' | 'iron', sites: readonly P[], name: string) {
    if (!sites.length) return;
    const home = CASTLES[g.me];
    const points = [...sites].sort((a,b) => dist(a, home) - dist(b, home));
    const label = name + ' · ' + points.length + ' · ' + tr('Kliknij, by przejść do kolejnego miejsca');
    let next = 0;
    this.resources.append(el('button', { type:'button', 'aria-label':label, 'data-tip':label, onclick:() => {
      const p = points[next];
      next = (next + 1) % points.length;
      g.lookAt(p.x, p.z);
      this.ping(p, '#ffdc77');
    } }, el('i', { html:ICON[kind] }), el('b', {}, String(points.length))));
  }
  /** Lands differ in shape, so the canvas is cut anew for each of them. Otherwise it loses the south of a square land and clicks miss. */
  private survey() { const t = drawValley(this.mapBg, 440); this.map.width = this.mapBg.width; this.map.height = this.mapBg.height; return t; }
  private drawMap(s: Snapshot, g: Game) {
    const x = this.map.getContext('2d')!, { X, Z, k } = this.mapT, now = performance.now(); x.drawImage(this.mapBg, 0, 0);
    if (s.zone !== null) { x.fillStyle = 'rgba(70,25,115,.68)'; x.beginPath(); x.rect(0, 0, this.map.width, this.map.height); x.moveTo(X(0) + s.zone * k, Z(0)); x.arc(X(0), Z(0), s.zone * k, 0, 7, true); x.fill('evenodd'); }
    if (g.siege) this.mapSiege(s, g); else {
    HAMLETS.forEach((h, i) => { const o = s.hamlets[i].owner; x.fillStyle = o === null ? '#e8dfd0' : uiOf(o); x.strokeStyle = '#17142a'; x.lineWidth = 3; x.beginPath(); x.arc(X(h.x), Z(h.z), 9, 0, 7); x.fill(); x.stroke(); });
    SHRINES.forEach((q, i) => { x.fillStyle = s.shrines[i].rest ? '#8d86a0' : '#ffe27a'; x.strokeStyle = '#17142a'; x.lineWidth = 2; x.beginPath(); for (let k = 0; k < 8; k++) { const a = k * 0.785, d = k % 2 ? 4 : 10; x.lineTo(X(q.x) + Math.sin(a) * d, Z(q.z) - Math.cos(a) * d); } x.closePath(); x.fill(); x.stroke(); });
    for (const c of s.spoils ? [...s.chests,...s.spoils] : s.chests) { x.fillStyle = '#ffc93c'; x.strokeStyle = '#4a2a12'; x.lineWidth = 2.5; x.fillRect(X(c.x) - 6, Z(c.z) - 4.500, 12, 9); x.strokeRect(X(c.x) - 6, Z(c.z) - 4.500, 12, 9); }
    for (const t of s.towers) if (t.kind === 'wall' || t.kind === 'gate') { x.strokeStyle = uiOf(t.side); x.lineWidth = t.kind === 'gate' ? 8 : 4; x.beginPath(); x.moveTo(X(t.x - Math.sin(t.rot) * 2), Z(t.z - Math.cos(t.rot) * 2)); x.lineTo(X(t.x + Math.sin(t.rot) * 2), Z(t.z + Math.cos(t.rot) * 2)); x.stroke(); }
    for (const t of s.towers) if (t.kind !== 'wall' && t.kind !== 'gate') { x.fillStyle = uiOf(t.side); if (t.kind === 'trap') { x.beginPath(); x.arc(X(t.x), Z(t.z), 3, 0, 7); x.fill(); continue; } x.strokeStyle = '#17142a'; x.lineWidth = 2; x.fillRect(X(t.x) - 5, Z(t.z) - 5, 10, 10); x.strokeRect(X(t.x) - 5, Z(t.z) - 5, 10, 10); }
    }
    for(const r of s.roads??[]){if(r.yard){x.fillStyle='#fff1c4';x.fillRect(X(r.x-2),Z(r.z-2),X(r.bx+2)-X(r.x-2),Z(r.bz+2)-Z(r.z-2));continue;}x.strokeStyle=r.paved?'#fff1c4':'#96592b';x.lineWidth=3;x.lineCap='square';x.beginPath();x.moveTo(X(r.x),Z(r.z));x.lineTo(X(r.bx),Z(r.bz));x.stroke();x.lineCap='butt';}
    for(const c of s.camps??[]) if(!c.taken){
      const a=X(c.x),b=Z(c.z); x.beginPath();x.moveTo(a,b-8);x.lineTo(a+8,b+6);x.lineTo(a-8,b+6);x.closePath();x.fillStyle=c.kind==='wood'?'#86d2a4':c.kind==='trade'?'#ffcb61':'#ff8870';x.fill();x.strokeStyle='#4a2a12';x.lineWidth=2;x.stroke();
    }
    const dot = (p: P, c: string, r: number, line = '#17142a') => { x.fillStyle = c; x.strokeStyle = line; x.lineWidth = 2; x.beginPath(); x.arc(X(p.x), Z(p.z), r, 0, 7); x.fill(); x.stroke(); };
    if (!g.siege) {
    for (const w of s.folk) { x.fillStyle = '#fff'; x.beginPath(); x.arc(X(w.x), Z(w.z), 3, 0, 7); x.fill(); }
    for (const f of s.foes) if (f.role === 'wolf' || f.role === 'troll') dot(f, '#d9c8a4', f.role === 'troll' ? 7 : 4); else if (f.role === 'dog') dot(f, uiOf(f.side), 3, '#fff'); else dot(f, uiOf(f.side), 6, '#fff');
    for (const f of s.dogs ?? []) dot(f, uiOf(f.side), 3);
    for (const f of s.mates) dot(f, f.role === 'king' ? '#ffd15c' : uiOf(f.side), f.role === 'king' ? 6.5 : 5);
    for (const u of s.units) dot(u, u.role === 'king' ? '#ffd15c' : uiOf(s.side), u.role === 'king' ? 7 : 5.5, g.selected.has(u.id) ? '#fff' : '#17142a');
    }
    const lead = s.units.find(u => g.selected.has(u.id) && u.route);
    if (lead?.route) {
      x.save(); x.setLineDash([6,4]); x.lineWidth = 3; x.strokeStyle = '#72efff'; x.beginPath(); x.moveTo(X(lead.x),Z(lead.z));
      if (lead.aim && !lead.aim.foe) x.lineTo(X(lead.aim.x),Z(lead.aim.z));
      for (const p of lead.route) x.lineTo(X(p.x), Z(p.z));
      x.stroke(); x.restore();
      for (const p of lead.route) dot(p,'#72efff',4);
    }
    const flag = g.rally(); if (flag) { const a = X(flag.x), b = Z(flag.z); x.beginPath(); x.moveTo(a, b); x.lineTo(a, b - 24); x.lineTo(a + 17, b - 17); x.lineTo(a, b - 10); x.closePath(); x.lineWidth = 6; x.strokeStyle = '#17142a'; x.stroke(); x.lineWidth = 2.5; x.strokeStyle = '#fff'; x.stroke(); x.fillStyle = uiOf(s.side); x.fill(); }
    this.pings = this.pings.filter((q) => now - q.t < 2600); for (const q of this.pings) { const a = ((now - q.t) % 870) / 870; x.strokeStyle = q.c; x.globalAlpha = 1 - a; x.lineWidth = 3; x.beginPath(); x.arc(X(q.p.x), Z(q.p.z), 5 + a * 26, 0, 7); x.stroke(); x.globalAlpha = 1; }
    if (g.kingSeen && s.time - g.kingSeen.time < 60) { const q = g.kingSeen.at; x.strokeStyle = '#ffd15c'; x.lineWidth = 4; x.beginPath(); x.arc(X(q.x), Z(q.z), 15 + Math.sin(now / 200) * 3, 0, 7); x.stroke(); }
    if (g.siege) {
      for (const q of g.bells) if (s.time - q.time < CFG.siege.ship.mark) { x.strokeStyle = uiOf(q.side); x.lineWidth = 4; x.beginPath(); x.arc(X(q.x), Z(q.z), 15 + Math.sin(now / 200) * 3, 0, 7); x.stroke(); x.fillStyle = '#ffd15c'; x.beginPath(); x.arc(X(q.x), Z(q.z), 6, 0, 7); x.fill(); }
      // The ship sails beyond the edge of the map, so it is drawn along the rim. At anchor it matters to nobody.
      if (sailing(s.time)) {
      const q = shipAt(s.time), a = Math.max(24, Math.min(this.map.width - 24, X(q.x))), b = Math.max(26, Math.min(this.map.height - 20, Z(q.z)));
      x.strokeStyle = '#17142a'; x.lineWidth = 3; x.fillStyle = '#f3ead6'; x.beginPath(); x.moveTo(a - 2, b - 23); x.lineTo(a + 16, b + 1); x.lineTo(a - 2, b + 1); x.closePath(); x.fill(); x.stroke();
      x.fillStyle = '#d2584e'; x.beginPath(); x.moveTo(a - 5, b - 16); x.lineTo(a - 5, b + 1); x.lineTo(a - 16, b + 1); x.closePath(); x.fill(); x.stroke();
      x.fillStyle = '#8a5a38'; x.beginPath(); x.moveTo(a - 21, b + 4); x.lineTo(a + 21, b + 4); x.lineTo(a + 13, b + 17); x.lineTo(a - 13, b + 17); x.closePath(); x.fill(); x.stroke();
      }
    }
    const v = g.viewBox(); const frame = () => { x.beginPath(); v.forEach((p, i) => (i ? x.lineTo(X(p.x), Z(p.z)) : x.moveTo(X(p.x), Z(p.z)))); x.closePath(); x.stroke(); };
    if (g.siege) { x.strokeStyle = 'rgba(29,23,40,.6)'; x.lineWidth = 7; frame(); x.strokeStyle = '#fff'; x.lineWidth = 3; frame(); } else { x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 2; frame(); }
  }
  /** The stronghold map answers three questions: where the castles are, whose the villages are and where the armies stand. Villagers, beasts and traps are left to the picture. */
  private mapSiege(s: Snapshot, g: Game) {
    const x = this.map.getContext('2d')!, { X, Z } = this.mapT;
    for (const t of s.towers) {
      if (t.kind === 'trap') continue;
      if (t.kind !== 'wall' && t.kind !== 'gate') {
        x.fillStyle = uiOf(t.side); x.fillRect(X(t.x) - 3.5, Z(t.z) - 3.5, 7, 7); continue;
      }
      const r = S.cell / 2 * wallScale(t.rot), dx = Math.sin(t.rot) * r, dz = Math.cos(t.rot) * r;
      x.strokeStyle = uiOf(t.side); x.lineWidth = t.kind === 'gate' ? 6 : 4;
      x.beginPath(); x.moveTo(X(t.x - dx), Z(t.z - dz)); x.lineTo(X(t.x + dx), Z(t.z + dz)); x.stroke();
    }
    for (const p of waiting(s.deed)) { x.strokeStyle = '#ffd15c'; x.lineWidth = 3; x.beginPath(); x.arc(X(p.x), Z(p.z), 15, 0, 7); x.stroke(); }
    HAMLETS.forEach((h, i) => { const o = s.hamlets[i].owner; if (o !== null) drawHut(x, X(h.x), Z(h.z), 11, uiOf(o)); });
    const keeps = () => CASTLES.forEach((c, i) => drawKeep(x, X(c.x), Z(c.z), 13, s.out[i] ? '#77717f' : uiOf(i), i === s.side ? '#ffd15c' : undefined));
    // People of one kingdom who stand together share a dot.
    const troops: { x: number; z: number; side: number; n: number; sel: boolean }[] = [], kings: (P & { side: number })[] = [];
    const add = (u: P & { role?: Role }, side: number, sel: boolean) => {
      if (u.role === 'king') { kings.push({ x: u.x, z: u.z, side }); return; } if (u.role === 'peasant' || u.role === 'wolf' || u.role === 'troll') return;
      const t = troops.find((q) => q.side === side && q.sel === sel && Math.hypot(q.x - u.x, q.z - u.z) < 14); if (t) { t.x += (u.x - t.x) / ++t.n; t.z += (u.z - t.z) / t.n; } else troops.push({ x: u.x, z: u.z, side, n: 1, sel });
    };
    for (const f of s.foes) add(f, f.side, false); for (const f of s.mates) add(f, f.side, false); for (const u of s.units) add(u, s.side, g.selected.has(u.id));
    const disc = (p: P, c: string, r: number, line: string) => { x.fillStyle = c; x.strokeStyle = line; x.lineWidth = 2.5; x.beginPath(); x.arc(X(p.x), Z(p.z), r, 0, 7); x.fill(); x.stroke(); };
    // Those at home stand behind their castle, so that it stays readable. Anybody else is drawn over it: that is an attack.
    const home = (p: P & { side: number }) => { const c = CASTLES[p.side]; return !!c && Math.hypot(c.x - p.x, c.z - p.z) < 18; };
    const people = (at: boolean) => { for (const t of troops) if (home(t) === at) disc(t, uiOf(t.side), Math.min(12, 4.5 + Math.sqrt(t.n) * 1.3), t.sel ? '#fff' : '#17142a'); for (const k of kings) if (home(k) === at) disc(k, '#ffd15c', 7, uiOf(k.side)); };
    people(true); keeps(); people(false);
  }
  ping(p: P, c: string) { this.pings.push({ p, c, t: performance.now() }); }

  labels(g: Game) { this.marks.draw(g.labels(), g.losses()); }
  /** Progress over villages and building sites, damage and gains, the rival king's last trace. */
  private placeMap = new Map<string, HTMLElement>();
  places(g: Game) {
    const seen = new Set<string>();
    for (const l of g.places()) {
      seen.add(l.key); let e = this.placeMap.get(l.key); if (!e) { e = el('div', {}, l.icon ? el('i', { html: ICON[l.icon] }) : null, el('span')); this.placeMap.set(l.key, e); this.labelBox.prepend(e); }
      if (e.className !== l.cls) e.className = l.cls; if (e.lastElementChild!.textContent !== l.text) e.lastElementChild!.textContent = l.text; e.style.transform = `translate(${l.x.toFixed(1)}px,${l.y.toFixed(1)}px) translate(-50%,-50%)`;
    }
    for (const [k, e] of this.placeMap) if (!seen.has(k)) { e.remove(); this.placeMap.delete(k); }
  }
  shortage(missing: Bag) {
    this.missing.replaceChildren(missingLabel(missing));
    window.clearTimeout(this.missingTimer);
    this.missingTimer = window.setTimeout(() => this.missing.replaceChildren(), 2400);
  }
  toast(text: string, kind = '') { if ([...this.toasts.children].some((q) => q.textContent === text)) return; const t = el('div', { class: `toast ${kind}` }, text); this.toasts.append(t); while (this.toasts.children.length > 2) this.toasts.firstElementChild!.remove(); setTimeout(() => t.classList.add('out'), 3200); setTimeout(() => t.remove(), 3700); }
  big(title: string, sub: string) { this.banner.replaceChildren(el('strong', {}, title), el('span', {}, sub)); this.banner.className = 'banner on'; clearTimeout(this.bannerT); this.bannerT = window.setTimeout(() => { this.banner.className = 'banner'; }, 2600); }
  box(x0: number, y0: number, x1: number, y1: number) { const s = this.boxEl.style; this.boxEl.hidden = x0 === x1 && y0 === y1; s.left = `${Math.min(x0, x1)}px`; s.top = `${Math.min(y0, y1)}px`; s.width = `${Math.abs(x1 - x0)}px`; s.height = `${Math.abs(y1 - y0)}px`; }

  private bat = el('button', { type: 'button', class: 'panel battle', 'aria-label': tr('Pokaż walkę') }); private batKey = '';
  /** Two armies and a bar between them: longer means stronger. */
  private battle(g: Game) {
    const b = g.battle(); this.bat.parentElement!.hidden = !b; if (!b) return; const cls = b.share > 0.6 ? 'good' : b.share > 0.42 ? '' : 'bad', key = `${b.ours}${b.theirs}${cls}${b.beast}`;
    if (key !== this.batKey) { this.batKey = key; this.bat.className = `panel battle ${cls}`; this.bat.replaceChildren(el('span', { class: 'ours' }, el('i', { html: ICON.knight }), String(b.ours)), el('div', { class: 'tug' }, el('b')), el('span', { class: 'foe' }, String(b.theirs), el('i', { html: ICON[b.beast ?? 'unknown'] }))); }
    const bar = this.bat.querySelector('.tug') as HTMLElement, t = bar.firstElementChild as HTMLElement; t.style.width = `${b.share * 100}%`; bar.style.background = uiOf(b.rival ?? g.rivals()[0]); t.style.background = uiOf(g.snap!.side); this.bat.onclick = () => g.lookAt(b.at.x, b.at.z);
  }
  private tipOff = 0; private tipOn = 0;
  /** Hint about the valley itself, after a short rest of the pointer. `html` holds only our own fixed sentences. */
  tip(html: string | null, m?: { x: number; y: number }) {
    if (this.uiTip) { clearTimeout(this.tipOn); this.tipOn = 0; return; }
    if (!html || !m) { clearTimeout(this.tipOn); this.tipOn = 0; if (!this.tipOff) this.tipOff = window.setTimeout(() => { this.tipOff = 0; if (!this.uiTip) this.tipBox.classList.remove('on'); }, 120); return; }
    clearTimeout(this.tipOff); this.tipOff = 0; if (this.tipBox.dataset.h !== html || !this.tipBox.firstElementChild) { this.tipBox.dataset.h = html; this.tipBox.innerHTML = html; }
    if (!this.tipBox.classList.contains('on') && !this.tipOn) this.tipOn = window.setTimeout(() => { this.tipOn = 0; if (!this.uiTip) this.tipBox.classList.add('on'); }, 260);
    const r = this.tipBox.getBoundingClientRect(); this.put(m.x + 20 + r.width > innerWidth ? m.x - r.width - 14 : m.x + 20, m.y + 22 + r.height > innerHeight ? m.y - r.height - 12 : m.y + 22);
  }
  private put(x: number, y: number) { const r = this.tipBox.getBoundingClientRect(); this.tipBox.style.left = `${Math.max(8, Math.min(innerWidth - r.width - 8, x))}px`; this.tipBox.style.top = `${Math.max(8, Math.min(innerHeight - r.height - 8, y))}px`; }
}
