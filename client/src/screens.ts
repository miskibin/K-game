import { houses } from './kingdoms.ts';
import { CFG } from '../../shared/config.ts';
import { Dressing } from './world/dressing.ts';
import type { Chair, ClientMsg, GameMode, Land, Level, Look, Lord, Realm, Reckon, ServerMsg, Side, Summary } from '../../shared/types.ts';
import { readSaves, type Save } from './saves.ts';
import { choice, HAMLETS, MAP, useMap, type MapId } from '../../shared/map.ts';
import { btn, el } from './dom.ts';
import { APP, site } from './home.ts';
import { LANG, tr, type Lang } from './lang.ts';
import { ledger } from './ledger.ts';
import { ICON } from './icons.ts';
import { face, journey, placeOf, reached } from './journey.ts';
import { TRAIL, type Grade, type Trek } from '../../shared/trail.ts';
import { drawValley } from './minimap.ts';
import { EXTRAS, HAIRS, SKINS, TRIMS } from './skins.ts';
import { look } from '../../shared/validate.ts';
import * as T from './text.ts';
import type { Quality } from './world/quality.ts';
import { CORNER, uiOf } from './world/geo.ts';

/** The preview without a server offers solo play only. */
const SOLO = import.meta.env.VITE_SOLO === '1';

const qualityNames: Record<Quality, string> = { low: tr('Niska'), medium: tr('Średnia'), high: tr('Wysoka'), ultra: tr('Ultra') };

export interface Prefs { name: string; music: number; sfx: number; mute: boolean; quality: Quality; edge: boolean; confine: boolean; voices: number; world: number; look: Look; game: GameMode; land: Land; lord: Lord; lang: Lang; reckon: Reckon; /** Offers the hooded mode, which is an experiment. */ hoods: boolean; grade: Grade; /** How the table for play against bots looked last time. */ chairs: { kind: Chair['kind']; lord: Lord; team: number }[] }
export const loadPrefs = (): Prefs => {
  const d: Prefs = { name: '', music: 0.6, sfx: 0.7, mute: false, quality: 'medium', edge: true, confine: true, world: 0.85, voices: 0.7, look: { skin: 0, trim: 0, hair: 0, extra: 0, queen: false }, game: 'siege', land: 'realm', lord: 'baron', lang: 'pl', reckon: APP ? 'host' : 'server', hoods: false, grade: 'normal', chairs: [] };
  try {
    const saved = JSON.parse(localStorage.getItem('kaptury') ?? '{}');
    const p = { ...d, ...saved };
    // These used to share the effects slider. Preserve custom levels and explicit silence.
    const volume = (v: unknown, fallback: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
    p.music = volume(p.music, d.music);
    p.sfx = volume(p.sfx, d.sfx);
    p.world = volume(saved.world, p.sfx === d.sfx ? d.world : p.sfx);
    p.voices = volume(saved.voices, saved.voices === false ? 0 : p.sfx);
    p.look = look(p.look) ?? { ...d.look, skin: p.skin >= 0 && p.skin < 8 ? p.skin : 0 };
    if (!p.hoods) p.game = 'siege'; if (!Array.isArray(p.chairs) || p.chairs.length !== 4) p.chairs = [];
    return p;
  } catch { return d; }
};
export const savePrefs = (p: Prefs) => { try { localStorage.setItem('kaptury', JSON.stringify(p)); } catch { /* private mode */ } };

/** Names the server gives to people who have not typed one. */
const called = (n: string) => (/^(Bot|Gość|Gospodarz|Mistrz kaptura|Ty|Rywal)\b|^Gość$/.test(n) ? tr(n) : n);
export { called };

/** From the easiest to the hardest. */
const LORD_LIST = ['gromislaw', 'baron', 'hrabina'] as const;
export interface Actions { save(): Promise<void>; load(save: Save): void; solo(k: 'solo' | 'tutorial'): void; trek(t: Trek): void; /** Small pictures of people and goods, painted only for the screens that show them. */ icons(): void; tell(m: ClientMsg): void; host(): void; join(code: string): void; quit(): void; ready(on: boolean): void; surrender(): void; resume(): void; table(): void; prefs(p: Prefs): void; look(l: Look): void; }

/** Full screen views: menu, room, settings, end of match. */
export class Screens {
  root = el('div', { class: 'screens' }); open = ''; private replay = 0;
  private p: Prefs; private a: Actions;
  constructor(parent: HTMLElement, p: Prefs, a: Actions) { this.p = p; this.a = a; parent.append(this.root); }
  close() { if (this.open === 'skins') this.preview?.close(); this.open = ''; cancelAnimationFrame(this.replay); this.root.replaceChildren(); this.root.className = 'screens'; }
  private show(name: string, cls: string, ...kids: (Node | null)[]) { this.close(); this.open = name; this.root.className = `screens on ${cls}`; this.root.append(...kids.filter((k): k is Node => !!k)); }
  /** Polish or English. The whole page starts again, so it is offered only outside a match. */
  private tongue() { const to: Lang = LANG === 'pl' ? 'en' : 'pl'; return el('button', { type: 'button', class: 'tongue', lang: to, onclick: () => { this.p.lang = to; this.a.prefs(this.p); location.reload(); } }, to === 'en' ? 'English' : 'Polski'); }
  private nameField() { const i = el('input', { id: 'name', maxlength: 16, placeholder: tr('np. Michał'), autocomplete: 'nickname', spellcheck: 'false' }); i.value = this.p.name; i.addEventListener('input', () => { this.p.name = i.value.trim(); this.a.prefs(this.p); }); return el('label', { class: 'field', for: 'name' }, el('span', {}, tr('Twoje imię')), i); }

  private preview?: Dressing;
  drawPreview() { this.preview?.draw(); }
  private wardrobe() {
    const l = this.p.look, set = (monarch=false) => { this.a.prefs(this.p); this.a.look({ ...l }); this.preview?.change(l,monarch); draw(); }, box = el('div', { class: 'wardrobe' });
    const line = (name: string, ...kids: Node[]) => el('div', { class: 'wear' }, el('span', {}, name), el('div', { class: 'swatches', role: 'radiogroup', 'aria-label': name }, ...kids)), pill = (text: string, on: boolean, go: () => void) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(on), class: `pill ${on ? 'on' : ''}`, onclick: go }, text);
    const dot = (name: string, css: string, on: boolean, go: () => void, cls = '') => el('button', { type: 'button', role: 'radio', 'aria-checked': String(on), 'aria-label': name, title: name, class: `${cls} ${on ? 'on' : ''}`, style: css, onclick: go });
    const draw = () => box.replaceChildren(
      line(tr('Rządzi'), pill(tr('Król'), !l.queen, () => { l.queen = false; set(true); }), pill(tr('Królowa'), l.queen, () => { l.queen = true; set(true); })),
      line(tr('Kolor'), ...SKINS.map((q, i) => dot(q.name, `--a:${q.main};--b:${q.trim};--c:${q.cloak}`, i === l.skin, () => { l.skin = i; set(); }))),
      line(tr('Wykończenie'), ...TRIMS.map((c, i) => dot(c ? `${tr('Wykończenie')} ${i}` : tr('Jak w stroju'), `background:${c || SKINS[l.skin].trim}`, i === l.trim, () => { l.trim = i; set(); }, c ? '' : 'auto'))),
      line(tr('Włosy'), ...HAIRS.map((c, i) => dot([tr('Naturalne'), tr('Blond'), tr('Rude'), tr('Czarne'), tr('Brązowe'), tr('Różowe'), tr('Niebieskie')][i], `background:${c || '#8d7a68'}`, i === l.hair, () => { l.hair = i; set(); }, c ? '' : 'auto'))),
      line(tr('Dodatek'), ...EXTRAS.map((n, i) => pill(n, i === l.extra, () => { l.extra = i; set(); }))));
    draw(); return box;
  }
  /** Two games under one roof. Without `pick` the choice is only shown. */
  private modes(now: GameMode, pick?: (g: GameMode) => void) {
    const row = el('div', { class: 'modes', role: 'radiogroup', 'aria-label': tr('Tryb gry') }); let at = now;
    const draw = () => row.replaceChildren(...(['siege', 'hoods'] as const).map((g) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(g === at), class: g === at ? 'on' : '', ...(pick ? { onclick: () => { if (g !== at) { at = g; draw(); pick(g); } } } : { disabled: '' }) }, el('i', { html: ICON[g === 'siege' ? 'gate' : 'unknown'] }), el('b', {}, T.MODE[g][0]), el('span', {}, T.MODE[g][1])))); draw(); return row;
  }
  /** Small pictures of the lands, drawn one by one after the page has shown, since each land has to be laid out first. */
  private views = new Map<MapId, HTMLCanvasElement>();
  private view(id: MapId): HTMLCanvasElement {
    let c = this.views.get(id); if (c) return c; this.views.set(id, (c = el('canvas'))); const v = c;
    setTimeout(() => { const was = MAP; useMap(id); drawValley(v, 176); useMap(was); }, 60 * this.views.size); return c;
  }
  /** Lands for this many kingdoms. The row is always there and always as high, so that nothing below it moves. */
  private lands(m: Extract<ServerMsg, { m: 'room' }>, n: number, pick?: (l: Land) => void) {
    const all: Land[] = m.game === 'hoods' ? [n > 2 ? 'glen' : 'valley'] : [...choice(n)]; if (all.length > 1) all.push('any'); const now = all.includes(m.land) ? m.land : all[0];
    return el('div', {}, el('div', { class: 'lands', style: `--n: ${all.length}`, role: 'radiogroup', 'aria-label': tr('Mapa') }, ...all.map((l) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(l === now), class: l === now ? 'on' : '', title: T.LANDS[l][1], ...(pick && all.length > 1 ? { onclick: () => pick(l) } : { disabled: '' }) }, l === 'any' ? el('em', {}, '?') : this.view(l), el('b', {}, T.LANDS[l][0])))), el('p', { class: 'fine about' }, T.LANDS[now][1]));
  }

  skins(back: () => void, mode = this.p.game, named = false) {
    const preview = this.preview ??= new Dressing();
    this.show('skins', 'atelier', el('div', { class: 'hero dressing' }, el('h2', {}, tr('Wygląd postaci')), named ? this.nameField() : null, this.wardrobe(), el('p', { class: 'fine' }, tr('To tylko wygląd. Gdy dwie osoby wybiorą ten sam kolor, jedna dostanie inny.')), el('nav', {}, btn(tr('Gotowe'), () => { this.close(); back(); }, 'main'))),preview.root);
    preview.open(this.p.look,mode === 'siege');
  }
  /** The installed game has no address bar, so a link from a friend is pasted here. */
  private door() {
    const i = el('input', { id: 'door', placeholder: tr('Wklej link'), autocomplete: 'off', spellcheck: 'false' }), go = () => { const c = /(?:[?&]r=|^)([a-z0-9]{4,16})(?:[&#]|$)/.exec(i.value.trim())?.[1]; if (c) this.a.join(c); else i.focus(); };
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); }); return el('label', { class: 'field door', for: 'door' }, el('span', {}, tr('Zaproszenie od znajomego')), el('div', {}, i, btn(tr('Dołącz'), go)));
  }
  /** The newest save, read ahead, so that the menu does not have to wait for it. */
  private latest: Save | null | undefined;
  private async peek() { try { this.latest = (await readSaves()).sort((a, b) => b.date - a.date)[0] ?? null; } catch { this.latest = null; } }
  menu(invite: string | null, note = '') {
    const again = () => this.menu(invite), big = (label: string, about: string, on: () => void, cls = '') => el('button', { type: 'button', class: `btn big ${cls}`, onclick: on }, el('b', {}, label), el('span', {}, about)), small = (label: string, on: () => void) => el('button', { type: 'button', class: 'plainly', onclick: on }, label);
    const save = this.latest, n = reached(this.p.grade), done = n >= TRAIL.length, trek = save?.data.trek, main = SOLO || !invite;
    this.show('menu', 'left', el('div', { class: 'hero' }, el('h1', {}, 'One Crown Left'), el('p', { class: 'lead' }, tr('Zbuduj twierdzę, wykarm ludzi i strąć sąsiadów z ich zamków.')), note ? el('p', { class: 'warnline', role: 'alert' }, note) : null,
      main ? null : el('div', { class: 'guest' }, this.nameField(), btn(tr('Dołącz do gry'), () => this.a.join(invite!), 'main')),
      el('nav', {}, big(tr('Szlak potyczek'), done ? tr('Szlak ukończony') : tr('Rozdział {c}, potyczka {i} z {n}', { c: ['I', 'II'][placeOf(n).chapter], i: placeOf(n).at + 1, n: placeOf(n).of }), () => this.trail(again), main ? 'main' : ''),
        save ? big(tr('Kontynuuj'), `${trek ? T.TRAIL_TEXT[TRAIL[trek.stage].id as keyof typeof T.TRAIL_TEXT][0] : T.LANDS[save.data.sim.map as MapId]?.[0] ?? ''} · ${T.time(save.data.sim.time)}`, () => this.a.load(save)) : null,
        big(tr('Szybka potyczka'), tr('Ty, boty i mapa do wyboru'), () => this.a.solo('solo')), SOLO || invite ? null : big(tr('Zagraj ze znajomymi'), tr('Od dwóch do czterech osób, z botami albo bez'), () => this.friends(again)),
        big(tr('Otwórz mapę demo'), tr('Koronne Wzgórze · swobodne zwiedzanie'), () => location.assign('?demo'))),
      el('div', { class: 'minor' }, small(tr('Ustawienia'), () => this.settings(again)), small(tr('Pomoc'), () => this.rules(again)), small(tr('Postać'), () => this.skins(again, 'siege', true)), save ? small(tr('Zapisy'), () => void this.saves(invite)) : null, this.tongue())),
      APP ? btn(tr('Wyjdź z gry'), () => window.close(), 'main quit-game') : null);
    const known = this.latest === undefined ? null : JSON.stringify(this.latest?.date); void this.peek().then(() => { if (this.open === 'menu' && known !== JSON.stringify(this.latest?.date)) this.menu(invite, note); });
  }
  /** The road of skirmishes, at the first place that is still to be won. */
  trail(back: () => void, at?: Trek) {
    this.a.icons();
    this.show('trail', 'mid', journey(at ?? { grade: this.p.grade, stage: reached(this.p.grade) }, (m) => this.view(m), (t) => { this.p.grade = t.grade; this.a.prefs(this.p); this.a.trek(t); }, back));
  }
  /** A table for people: a name first, then the link. */
  private friends(back: () => void) {
    this.show('friends', 'mid', el('div', { class: 'panel sheet small' }, el('h2', {}, tr('Zagraj ze znajomymi')), this.nameField(), btn(tr('Utwórz stół'), () => this.a.host(), 'main wide'), el('p', { class: 'fine' }, tr('Dostaniesz link, który wyślesz znajomym.')), APP ? this.door() : null, el('div', { class: 'row' }, btn(tr('Wróć'), back)))); document.getElementById('name')?.focus();
  }
  wait(text: string) { this.show('wait', 'mid', el('div', { class: 'panel sheet small' }, el('h2', {}, text), btn(tr('Wróć do menu'), () => this.a.quit()))); }

  private last = ''; private more = false;
  /** The table with four chairs. The host decides who sits where; everybody may change his own row. */
  room(m: Extract<ServerMsg, { m: 'room' }>, solo: boolean, note = '') {
    if (solo) this.more = false;
    const key = JSON.stringify([m.chairs, m.game, m.land, m.reckon, note, m.seat, m.phase, this.more]); if (this.open === 'room' && key === this.last) return; this.last = key;
    const me = m.seat, host = m.chairs.findIndex((c) => c.kind === 'human') === me, url = `${site()}?r=${m.code}`, used = m.chairs.filter((c) => c.kind !== 'closed'), open = used.some((c) => c.kind === 'open'), teams = new Set(used.map((c) => c.team)).size, tell = (msg: ClientMsg) => this.a.tell(msg);
    const link = el('input', { readonly: '', 'aria-label': tr('Link do pokoju') }); link.value = url; link.addEventListener('focus', () => link.select());
    const copy = btn(tr('Skopiuj link'), async () => { try { await navigator.clipboard.writeText(url); } catch { link.focus(); document.execCommand('copy'); } copy.textContent = tr('Skopiowano'); setTimeout(() => { copy.textContent = tr('Skopiuj link'); }, 1800); }, 'main');
    const pick = (label: string, now: string, all: [string, string][], go: (v: string) => void, on: boolean) => { const s = el('select', { 'aria-label': label, title: label, ...(on ? {} : { disabled: '' }) }); for (const [v, t] of all) s.append(el('option', { value: v }, t)); s.value = now; s.addEventListener('change', () => go(s.value)); return s; };
    const SEATS: [string, string][] = [...(solo ? [] : [['open', tr('Wolne dla gracza')] as [string, string]]), ['easy', tr('Łatwy bot')], ['normal', tr('Normalny bot')], ['hard', tr('Trudny bot')], ['closed', tr('Zamknięte')]];
    // Every chair keeps all its lists, unseen when they do not apply, so that nothing on the table moves while one chooses.
    const unseen = (s: HTMLSelectElement, hide: boolean) => { s.classList.toggle('unseen', hide); return s; };
    const row = (c: Chair, i: number) => {
      const q = SKINS[c.look.skin], own = i === me, off = c.kind === 'closed', state = c.kind === 'open' ? tr('czekamy na gracza') : c.kind === 'human' ? (!c.online ? tr('rozłączony') : solo ? '' : c.ready ? tr('gotowy') : tr('jeszcze się przygotowuje')) : '';
      return el('div', { class: `chair ${off || c.kind === 'open' ? 'empty' : ''} ${own ? 'own' : ''}` }, el('i', { class: 'dab', style: `--a:${q.main};--b:${q.trim};--c:${q.cloak}` }),
        c.kind === 'human' ? el('div', { class: 'who' }, el('b', {}, called(c.name), c.look.queen ? el('u', {}, tr('królowa')) : null), state ? el('span', { class: c.ready ? 'yes' : '' }, state) : null) : el('div', { class: 'botpick' }, pick(tr('Miejsce {n}', { n: i + 1 }), c.kind, SEATS, (v) => tell({ m: 'chair', seat: i, kind: v as 'open' }), host),
          unseen(pick(tr('Władca'), c.lord, LORD_LIST.map((l) => [l, T.LORDS[l].name.split(' ')[0]]), (v) => { if (i === 1) { this.p.lord = v as Lord; this.a.prefs(this.p); } tell({ m: 'lord', seat: i, lord: v as Lord }); }, host), off || c.kind === 'open')),
        unseen(pick(tr('Drużyna'), String(c.team), [0, 1, 2, 3].map((t) => [String(t), tr('Drużyna {n}', { n: t + 1 })]), (v) => tell({ m: 'team', seat: i, team: Number(v) }), host || own), off),
        !this.more ? null : unseen(pick(tr('Trudność'), c.level, (['light', 'even', 'heavy'] as const).map((l) => [l, T.LEVEL[l]]), (v) => tell({ m: 'level', seat: i, level: v as Level }), host || own), off || (c.kind !== 'human' && c.kind !== 'open')));
    };
    /** Common ways to sit down, in one click. */
    const plan = (kinds: (string | null)[], sides: number[]) => () => { kinds.forEach((k, i) => { if (k && i !== me && m.chairs[i].kind !== 'human') tell({ m: 'chair', seat: i, kind: k as 'open' }); }); sides.forEach((t, i) => tell({ m: 'team', seat: i, team: t })); }, free = solo ? 'easy' : 'open';
    const plans = host ? el('div', { class: 'plans' }, btn(tr('1 na 1'), plan([null, free, 'closed', 'closed'], [0, 1, 2, 3])), btn(solo ? tr('Z botem na 2 boty') : tr('Razem na 2 boty'), plan([null, solo ? 'normal' : 'open', 'normal', 'normal'], [0, 0, 1, 1])), btn(tr('Każdy na każdego'), plan([null, free, 'normal', 'normal'], [0, 1, 2, 3]))) : null;
    const why = open ? tr('Na wolne miejsce musi ktoś wejść. Możesz je też zamknąć albo dać botowi.') : used.length < 2 ? tr('Potrzeba co najmniej dwóch graczy.') : teams < 2 && !(solo && m.game === 'siege') ? tr('Wszyscy są w jednej drużynie. Potrzebne są co najmniej dwie.') : '', pals = !why && teams < 2;
    // The hooded mode is always run by the server, and a server from before this choice says nothing about it.
    const mine = m.reckon === 'host', reckon = solo || !m.reckon || !this.more ? null : el('div', { class: `reckon ${m.game === 'siege' ? '' : 'unseen'}` }, el('span', {}, tr('Partię liczy')), pick(tr('Partię liczy'), m.reckon, [['server', tr('serwer')], ['host', tr('komputer gospodarza')]], (v) => { this.p.reckon = v as Reckon; this.a.prefs(this.p); tell({ m: 'reckon', by: v as Reckon }); }, host),
      el('p', { class: 'fine' }, mine ? tr('Odciąża serwer, ale ten komputer zna wszystkie tajemnice partii. Gdy gospodarz wyjdzie, partia przepada.') : tr('Nikt nie może podejrzeć tajemnic rywala.')));
    this.show('room', 'mid', el('div', { class: 'panel sheet table' }, el('h2', {}, tr('Kto gra?')), note ? el('p', { class: 'warnline', role: 'alert' }, note) : null, solo ? null : el('div', { class: 'copy' }, link, copy), this.p.hoods || m.game === 'hoods' ? this.modes(m.game, host ? (g) => { this.p.game = g; this.a.prefs(this.p); tell({ m: 'game', game: g }); } : undefined) : null, plans, el('div', { class: `chairs ${this.more ? 'more' : ''}` }, ...m.chairs.map(row)),
      this.lands(m, used.length, host ? (l) => { this.p.land = l; this.a.prefs(this.p); tell({ m: 'land', land: l }); } : undefined), reckon, el('p', { class: 'fine odds' }, why || (pals ? tr('Wszyscy są w jednej drużynie. To nie ma większego sensu: nie ma z kim walczyć i nikt nie wygra. Ale budować można.') : '') || (this.more && !solo ? tr('Jeśli ktoś gra lepiej, ustawcie mu „Trudniej”.') : used.length > 2 ? tr('Drużyna widzi to samo i wygrywa razem. Kto straci władcę, ogląda dalej.') : '')),
      el('div', { class: 'row lobby-actions' }, btn(tr('Wróć do menu'), () => this.a.quit()), solo ? null : btn(this.more ? tr('Mniej opcji') : tr('Więcej opcji'), () => { this.more = !this.more; this.a.table(); }), solo ? null : btn(tr('Wygląd postaci'), () => this.skins(() => this.a.table(),m.game)), btn(solo ? tr('Graj') : m.chairs[me].ready ? tr('Czekam na innych') : tr('Gotowe, grajmy'), () => this.a.ready(!m.chairs[me].ready), 'main', why ? { disabled: '' } : {}))));
  }

  suggestQuality(next: Quality, back: () => void) {
    const dialog = el('dialog', { class: 'panel sheet', 'aria-labelledby': 'quality-title', oncancel: back },
      el('h2', { id: 'quality-title' }, tr('Płynność gry')),
      el('p', {}, tr('Gra traci płynność. Zmiana jakości obrazu z „{from}” na „{to}” może pomóc.', { from: qualityNames[this.p.quality], to: qualityNames[next] })),
      el('div', { class: 'row' },
        btn(tr('Zostaw bez zmian'), back, 'main', { autofocus: true }),
        btn(tr('Zmień na „{quality}”', { quality: qualityNames[next] }), () => { this.p.quality = next; this.a.prefs(this.p); back(); })));
    this.show('quality', 'mid', dialog);
    dialog.showModal();
  }

  settings(back: () => void) {
    const slide = (label: string, key: 'music' | 'sfx' | 'world' | 'voices') => { const i = el('input', { type: 'range', min: 0, max: 1, step: 0.05 }); i.value = String(this.p[key]); i.addEventListener('input', () => { this.p[key] = Number(i.value); this.a.prefs(this.p); }); return el('label', { class: 'line' }, el('span', {}, label), i); };
    const check = (label: string, key: 'mute' | 'edge' | 'confine' | 'hoods') => { const i = el('input', { type: 'checkbox' }); i.checked = this.p[key]; i.addEventListener('change', () => { this.p[key] = i.checked; if (!this.p.hoods) this.p.game = 'siege'; this.a.prefs(this.p); }); return el('label', { class: 'line' }, el('span', {}, label), i); };
    const q = el('select'); for (const [v, t] of Object.entries(qualityNames)) q.append(el('option', { value: v }, t)); q.value = this.p.quality; q.addEventListener('change', () => { this.p.quality = q.value as Prefs['quality']; this.a.prefs(this.p); });
    this.show('settings', 'mid', el('div', { class: 'panel sheet' }, el('h2', {}, tr('Ustawienia')), slide(tr('Muzyka'), 'music'), slide(tr('Efekty dźwiękowe'), 'sfx'), slide(tr('Dźwięki otoczenia'), 'world'), slide(tr('Głosy postaci i zwierząt'), 'voices'), check(tr('Wycisz wszystko'), 'mute'), el('label', { class: 'line' }, el('span', {}, tr('Jakość obrazu')), q), check(tr('Przesuwanie widoku krawędzią ekranu'), 'edge'),
      window.kaptury?.confineCursor ? check(tr('Zatrzymaj kursor w oknie podczas gry'), 'confine') : null,
      check(tr('Tryb Kaptury (eksperymentalny)'), 'hoods'), el('div', { class: 'row' }, btn(tr('Gotowe'), back, 'main'))));
  }
  private async saves(invite: string | null) {
    const list = el('nav', {}, tr('Wczytywanie…'));
    this.show('saves', 'mid', el('div', { class: 'panel sheet small' }, el('h2', {}, tr('Wczytaj grę')), list, btn(tr('Wróć do menu'), () => this.menu(invite))));
    try {
      const saves = await readSaves();
      list.replaceChildren(...saves.sort((a, b) => b.date - a.date).map(s => {
        const label = s.slot === 'manual' ? tr('Zapis ręczny') : tr('Autozapis');
        const date = new Date(s.date).toLocaleString(LANG, { dateStyle: 'short', timeStyle: 'short' });
        return btn(`${label} · ${T.time(s.data.sim.time)} · ${date}`, () => this.a.load(s));
      }));
      if (!saves.length) list.textContent = tr('Brak zapisów w tej przeglądarce.');
    } catch { list.textContent = tr('Nie udało się odczytać zapisu.'); }
  }
  pause(solo: boolean, out = false, canSave = false, hosting = false) {
    const save = btn(tr('Zapisz grę'), async () => {
      save.disabled = true;
      try { await this.a.save(); save.textContent = tr('Zapisano grę'); }
      catch { save.textContent = tr('Błąd zapisu. Spróbuj ponownie'); save.disabled = false; }
    });
    this.show('pause', 'mid', el('div', { class: 'panel sheet small' }, el('h2', {}, solo ? tr('Pauza') : tr('Menu')), solo || out ? null : el('p', {}, tr('Inni grają dalej, więc nie zwlekaj.')), hosting ? el('p', {}, tr('Twój komputer liczy tę partię. Jeśli wyjdziesz do menu, skończy się dla wszystkich.')) : null, el('nav', {}, btn(tr('Wróć do gry'), () => this.a.resume(), 'main'), canSave ? save : null, btn(tr('Jak grać'), () => this.rules(() => this.pause(solo, out, canSave, hosting))), btn(tr('Ustawienia'), () => this.settings(() => this.pause(solo, out, canSave, hosting))), btn(solo || out ? tr('Zakończ i wróć do menu') : tr('Poddaj partię'), () => (solo || out ? this.a.quit() : this.a.surrender()))))); }

  rules(back: () => void, game: GameMode = this.p.game) {
    const siege = game === 'siege'; this.a.icons();
    const r = (k: 'king' | 'knight' | 'templar' | 'medic' | 'thief' | 'witch' | 'peasant' | 'ram' | 'catapult' | 'archer' | 'bomber' | 'spear' | 'rider') => el('li', {}, el('i', { html: ICON[k] }), el('b', {}, T.ROLE[k]), el('span', {}, (siege && T.SIEGE_SKILL[k]) || T.SKILL[k]));
    this.show('rules', 'mid', el('div', { class: 'panel sheet wide' }, el('h2', {}, tr('Jak grać')), this.p.hoods || game === 'hoods' ? this.modes(game, (g) => this.rules(back, g)) : null,
      el('p', {}, tr('Wygrywa drużyna, której władca zostanie ostatni.')), el('ul', { class: 'roles' }, r('king'), r('knight'), siege ? r('templar') : null, siege ? r('rider') : null, siege ? r('spear') : null, siege ? r('medic') : null, siege ? null : r('thief'), r(siege ? 'bomber' : 'witch'), siege ? r('archer') : null, r('peasant'), siege ? r('ram') : null, siege ? r('catapult') : null),
      el('div', { class: 'cols' }, el('div', {}, el('h3', {}, tr('Zasady')), el('ul', {}, ...(siege ? T.SIEGE_RULES : T.RULES).map((t) => el('li', {}, t)))),
        el('div', {}, el('h3', {}, tr('Sterowanie')), el('ul', { class: 'keys' }, ...([[tr('Lewy'), tr('zaznacz, przeciągnij, by objąć kilka postaci')], [tr('Prawy'), siege ? tr('idź lub atakuj. Po wybraniu koszar wyznacz punkt zbiórki') : tr('idź, zbieraj albo zaatakuj')], ...(siege ? [[LANG === 'pl' ? 'Shift + PPM' : 'Shift + RMB', tr('dodaj punkt trasy')], [LANG === 'pl' ? 'Alt + PPM' : 'Alt + RMB', tr('patroluj odcinek')], ['Shift + G',tr('wyznacz obszar obrony')], [LANG === 'pl' ? 'PPM' : 'RMB',tr('na własnej jednostce: eskorta')], ['Shift',tr('pokaż czas pracy na mapie')], [LANG === 'pl' ? 'Ctrl + PPM' : 'Ctrl + RMB', tr('wskaż miejsce sojusznikom')]] : []), [tr('Prawy na króla'), tr('strzeż króla')], [tr('Dwuklik'), tr('zaznacz jednostki tego rodzaju widoczne na ekranie')], ...(siege ? [[tr('Dwuklik na budynek'), tr('postaw kolejny taki sam')]] : []), ['Shift 1–9', tr('zapamiętaj grupę, sama cyfra ją przywołuje')], ['Q', siege ? tr('zaznacz żołnierzy i medyków') : tr('zaznacz wojowników')], ['R', tr('odwrót z walki pod zamek')], ...(siege ? ([[tr('Prawy na swój mur'), tr('wejdź na górę')], ['G', tr('strzeż króla')], ['Z', tr('szał, pilnowanie pozycji albo zwykłe zachowanie')], ['L O P', tr('chata drwala, farma, kamieniołom')], ['T C', tr('młyn, piekarnia')], [', .', tr('kopalnia, kuźnia (poza trybem obracania)')], ['I U', tr('chata dla ludzi, koszary')], ['Shift+Q',tr('zaznacz wolne wojsko')], ['Shift+C',tr('skopiuj budynek pod kursorem')], ['Shift+B',tr('włącz lub wyłącz planowanie budowy')], ['Ctrl+Z',tr('cofnij ostatnią nieukończoną budowę')], [tr('Środkowy'),tr('kliknij, by skopiować budynek, przeciągnij, by obrócić widok')], ['N J B M', tr('mur, brama, baszta, wilczy dół')], ['/', tr('plac zabaw dla jamników')], [tr('Prawy albo Esc'), tr('przestań budować')], ['Delete', tr('rozbierz zaznaczony budynek')], ['V', tr('dyplomacja')], ['H', tr('pokaż zamek i otwórz radę')]] as const) : ([['F', tr('znajdź bezczynnego chłopa')], ['Z C G V', tr('zboże, drzewa, straż, złote ślady')], ['B N M', tr('strażnica, mur, wilczy dół')], ['H', tr('zamek i jego rozbudowa')]] as const)), ['F3, Shift+`', tr('okno debugowania')], ['`', tr('tryb fotograficzny, tylko z botami')], [tr('Prawy, przeciągnij'), tr('przesuń mapę')], ...(siege ? [[tr('Ctrl i prawy, przeciągnij'), tr('ustaw szyk zaznaczonego wojska')], [tr('Alt i kółko albo , .'), tr('obróć stawiany budynek')]] as const : []), [tr('Krawędź ekranu'), tr('przesuń mapę, tak samo WSAD')], [tr('Alt albo wciśnięte kółko, przeciągnij'), tr('obróć widok')], ['Home', tr('ustaw widok jak na początku')], [tr('Kółko'), tr('przybliż')], ['Tab', tr('następna postać')], ['K', tr('pokaż króla')], ['Y', tr('włącz albo wyłącz jazdę widoku za kursorem')], ['E', tr('zaznacz wszystkich')], ['X', siege ? tr('zatrzymaj oddział lub usuń zbiórkę w koszarach') : tr('stój')], [tr('Spacja'), tr('pokaż ostatnie zdarzenie')]] as const).map(([k, t]) => el('li', {}, el('kbd', {}, k), el('span', {}, t)))))), el('div', { class: 'row' }, btn(tr('Rozumiem'), back, 'main'))));
  }

  lessonDone() { this.show('done', 'mid', el('div', { class: 'panel sheet small' }, el('h2', {}, tr('Król pokonany')), el('p', {}, tr('Znasz już wszystko, czego potrzeba. Reszta wyjdzie w grze.')), el('nav', {}, btn(tr('Zagraj z botem'), () => this.a.solo('solo'), 'main'), btn(tr('Wróć do menu'), () => this.a.quit())))); }

  end(s: Summary, side: Side, realms: Realm[], bot: boolean, trek: Trek | null = null) {
    const won = s.winner === s.teams[side], all = realms.map((_, q) => q as Side), list = [side, ...all.filter((q) => q !== side).sort((a, b) => Number(s.teams[b] === s.teams[side]) - Number(s.teams[a] === s.teams[side]))], name = (q: Side) => `${realms[q].name || (q === side ? tr('Ty') : tr('Rywal'))}`;
    const c = el('canvas'), bg = document.createElement('canvas'), { X, Z } = drawValley(bg, 720); c.width = bg.width; c.height = bg.height;
    const count = (q: Side) => s.captures.filter((t) => t.side === q).length, stat = (label: string, n: number, best: number) => el('div', { class: `stat ${n > 0 && n === best ? 'best' : ''}` }, el('b', {}, n.toLocaleString(LANG)), el('span', {}, label)), top = (f: (q: Side) => number) => Math.max(...all.map(f));
    // People of one kind share a chip: how many are still there, out of all that ever served.
    const team = (q: Side) => {
      const mine = s.units.filter((u) => u.side === q), king = mine.find((u) => u.role === 'king'), fell = king?.lostAt ?? null, first = s.winner === s.teams[q], kinds = [...new Set(mine.map((u) => u.role))].filter((k) => k !== 'king').sort((a, b) => mine.filter((u) => u.role === b).length - mine.filter((u) => u.role === a).length);
      return el('div', { class: `team ${CORNER[q]} ${first ? 'first' : ''} ${fell === null ? '' : 'fell'}` }, el('i', { class: 'ruler', html: ICON.king }),
        el('div', { class: 'who' }, el('b', {}, name(q)), el('span', {}, first ? tr('Zwycięzca') : fell === null ? '' : tr('Upadek w {time}', { time: T.time(fell) }))),
        el('div', { class: 'stats' }, stat(tr('dobra'), s.earned[q], top((k) => s.earned[k])), stat(tr('pokonani'), s.kills[q], top((k) => s.kills[k])), stat(tr('wioski'), count(q), top(count))),
        el('div', { class: 'ulist' }, ...kinds.map((k) => { const of = mine.filter((u) => u.role === k), n = of.filter((u) => u.lostAt === null).length; return el('span', { class: n ? '' : 'none', title: tr('{role}: zostało {n} z {all}', { role: T.ROLE[k], n, all: of.length }) }, el('i', { html: ICON[k] }), el('b', {}, String(n)), `/${of.length}`); })));
    };
    const colour=(q:Side)=>'--realm:'+uiOf(q);
    const metric=(label:string, value:(q:Side)=>number)=>{
      const values=list.map(value), max=Math.max(1,...values);
      return el('tr',{},el('th',{scope:'row'},label),...list.map((q,i)=>el('td',{style:colour(q)},
        values[i].toLocaleString(LANG),el('div',{},el('span',{style:'width:'+values[i]*100/max+'%'})))));
    };
    const report=el('div',{class:'score'},el('table',{},
      el('thead',{},el('tr',{},el('th',{},tr('Królestwa')),...list.map(q=>{
        const k=s.kingdoms?.[q];
        return el('th',{scope:'col',style:colour(q)},el('strong',{},s.teams[q]===s.winner?'♛ ':'',name(q)),
          el('small',{},[q===side?tr('Ty'):'',k?houses[k].name:''].filter(Boolean).join(' · ')));
      }))),
      el('tbody',{},metric(tr('Pokonani'),q=>s.kills[q]),metric(tr('Straty'),q=>s.units.filter(u=>u.side===q && u.lostAt!==null).length),
        s.kingdoms && metric(tr('Weterani i elita'),q=>s.units.filter(u=>u.side===q && (u.victories??0)>=CFG.vetKills).length),
        metric(tr('Zdobyte wioski'),count),s.spoils && metric(tr('Przejęte obozy'),q=>s.spoils![q]),
        s.paved && metric(tr('Bruk (m)'),q=>s.paved![q]),metric(tr('Zebrane dobra'),q=>s.earned[q]))));
    const goods = ledger(s, all.map(name), list); goods.hidden = true; let front: HTMLElement;
    const page = (n: number) => { report.hidden=n!==0; front.hidden = n !== 1; goods.hidden = n !== 2; [...tabs.children].forEach((b, i) => b.classList.toggle('on', i === n)); }, tabs = el('div', { class: 'pages' }, el('button', { type: 'button', class: 'on', onclick: () => page(0) }, tr('Wyniki')), el('button', { type: 'button', onclick: () => page(1) }, tr('Przebieg bitwy')), el('button', { type: 'button', onclick: () => page(2) }, tr('Surowce')));
    this.show('end', 'mid', el('div', { class: `panel sheet wide end ${s.winner === null ? '' : won ? 'won' : 'lost'}` }, el('h2', {}, s.winner === null ? tr('Remis') : won ? tr('Zwycięstwo') : tr('Porażka')), el('p', { class: 'lead' }, `${T.REASON[s.reason][won || s.winner === null ? 0 : 1]} ${tr('Partia trwała {time}.', { time: T.time(s.time) })}`),
      tabs, report, front = el('div', { class: 'cols' }, el('div', {}, el('h3', {}, tr('Trasy władców')), c), el('div', { class: 'side' }, el('h3', {}, tr('Królestwa')), ...list.map(team))), goods,
      trek ? this.verdict(trek, won) : el('div', { class: 'row' }, btn(tr('Wróć do menu'), () => this.a.quit()), btn(tr('Zmień graczy'), () => { this.open = ''; this.a.table(); }), btn(tr('Rewanż'), () => { this.a.ready(true); }, 'main', { id: 'again' }), bot ? null : el('span', { class: 'hint', id: 'again-hint' }, tr('Po rewanżu zmieniają się miejsca na mapie.')))));
    page(0);
    const x = c.getContext('2d')!, n = Math.max(...s.paths.map((p) => p.length)), col = [0, 1, 2, 3].map(uiOf), t0 = performance.now(), len = Math.min(14000, 5000 + n * 14);
    const draw = () => {
      if(front.hidden){ this.replay=requestAnimationFrame(draw); return; }
      const k = Math.min(1, ((performance.now() - t0) % (len + 3500)) / len), at = k * (n - 1), time = at * 2; x.drawImage(bg, 0, 0);
      HAMLETS.forEach((h, i) => { const o = s.captures.filter((q) => q.hamlet === i && q.time <= time).pop(); x.fillStyle = o ? col[o.side] : '#e8dfd0'; x.strokeStyle = '#17142a'; x.lineWidth = 3; x.beginPath(); x.arc(X(h.x), Z(h.z), 10, 0, 7); x.fill(); x.stroke(); });
      s.paths.forEach((p, q) => { const m = Math.min(p.length - 1, Math.floor(at)); if (m < 0) return; x.strokeStyle = col[q]; x.lineWidth = 3.5; x.globalAlpha = 0.85; x.lineJoin = 'round'; x.beginPath(); for (let i = 0; i <= m; i++) x.lineTo(X(p[i].x), Z(p[i].z)); x.stroke(); x.globalAlpha = 1; x.fillStyle = '#ffd15c'; x.strokeStyle = col[q]; x.lineWidth = 4; x.beginPath(); x.arc(X(p[m].x), Z(p[m].z), 9, 0, 7); x.fill(); x.stroke(); });
      for (const t of s.crowns) if (t.time <= time && time - t.time < 25) { x.strokeStyle = col[t.side]; x.setLineDash([5, 5]); x.lineWidth = 2.5; x.beginPath(); x.arc(X(t.x), Z(t.z), 16, 0, 7); x.stroke(); x.setLineDash([]); }
      x.fillStyle = 'rgba(20,16,38,.8)'; x.fillRect(12, 12, 74, 32); x.fillStyle = '#fff'; x.font = '600 18px "Plus Jakarta Sans Variable", sans-serif'; x.fillText(T.time(time), 24, 34);
      this.replay = requestAnimationFrame(draw);
    };
    draw();
  }
  /** After a skirmish of the trail: the last word of the lord, and the way on. */
  private verdict(trek: Trek, won: boolean) {
    const q = TRAIL[trek.stage], lord = q.foes[q.foes.length - 1].lord, last = trek.stage === TRAIL.length - 1, trail = (stage: number) => { const t = { ...trek, stage }; this.a.quit(); this.trail(() => this.menu(null), t); };
    return el('div', { class: 'verdict' }, face(lord), el('blockquote', {}, `„${won ? T.TRAIL_TEXT[q.id as keyof typeof T.TRAIL_TEXT][3] : T.LORDS[lord].lines.win[0]}”`, el('cite', {}, won && last ? tr('Wszystkie dwory w okolicy są twoje. Możesz spróbować na wyższym poziomie.') : T.LORDS[lord].name)),
      el('div', { class: 'row' }, btn(tr('Wróć na szlak'), () => trail(won && !last ? trek.stage + 1 : trek.stage)), won && !last ? btn(tr('Następna potyczka'), () => this.a.trek({ ...trek, stage: trek.stage + 1 }), 'main') : btn(won ? tr('Zagraj jeszcze raz') : tr('Spróbuj ponownie'), () => this.a.trek(trek), won ? '' : 'main')));
  }
  /** Updates the end screen when someone asks for a rematch. */
  rematch(m: Extract<ServerMsg, { m: 'room' }>) {
    const b = document.getElementById('again') as HTMLButtonElement | null, h = document.getElementById('again-hint'); if (!b) return; const me = m.chairs[m.seat];
    if (m.chairs.some((c) => c.kind === 'open' || (c.kind === 'human' && !c.online))) { b.disabled = true; if (h) h.textContent = tr('Ktoś wyszedł. Kliknij „Zmień graczy”, żeby usiąść od nowa.'); return; }
    b.disabled = me.ready; b.textContent = me.ready ? tr('Czekam na innych') : tr('Rewanż'); const eager = m.chairs.filter((c, i) => i !== m.seat && c.kind === 'human' && c.ready).map((c) => c.name); if (h && eager.length) h.textContent = tr('Gotowi na rewanż: {names}.', { names: eager.join(', ') });
  }
}
