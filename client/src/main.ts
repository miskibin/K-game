import { Debug } from './debug.ts';
import type { Level, Realm, ServerMsg, Side } from '../../shared/types.ts';
import { HAMLETS, LANDS, NEAR_WOOD, SITES, dist, useMap, type MapId } from '../../shared/map.ts';
import { el } from './dom.ts';
import { Game, soundscape } from './game.ts';
import { APP } from './home.ts';
import { Hud } from './hud.ts';
import { LANG, tr } from './lang.ts';
import { Music } from './music.ts';
import { Local, Online, type Link } from './net.ts';
import { Room } from '../../shared/room.ts';
import { writeSave, type Save } from './saves.ts';
import { victory } from './journey.ts';
import { Photo } from './photo.ts';
import { Rival } from './rival.ts';
import { Screens, called, loadPrefs, savePrefs, type Prefs } from './screens.ts';
import { Sfx } from './sfx.ts';
import { SKINS, dress as tailor, type Skin } from './skins.ts';
import { LEVEL, LORDS, STEPS, beaten, crown, fell } from './text.ts';
import { CORNER, wear } from './world/geo.ts';
import { drawIcons } from './world/portraits.ts';
import { QualityPace } from './world/quality.ts';
import { Stage } from './world/stage.ts';
import { WebGLRenderer } from 'three';

document.documentElement.lang = LANG;
const ui = document.getElementById('ui')!, prefs = loadPrefs();
let game: Game | null = null, link: Link | null = null, room: Extract<ServerMsg, { m: 'room' }> | null = null, kind = 'table', realms: Realm[] = [], step = -1, music = '';
/** The land in three dimensions. It is built for the first match: the menu is only a picture, so the page opens at once and leaves the graphics card alone. */
let stage: Stage | null = null, worn: [Skin[], Side] = [[], 0];
const view = document.getElementById('view') as HTMLCanvasElement;
const sound = new Music(`${import.meta.env.BASE_URL}audio/`), sfx = new Sfx(`${import.meta.env.BASE_URL}audio/`);
const hud = new Hud(ui, () => menu());
/** The speed to go back to after a pause. */
let gait = 1;
function pace(rate: number) {
  if (!(link instanceof Local) || !game?.siege || room?.phase !== 'play' || screens.open || photo.on) return;
  if (rate) gait = rate;
  else if (link.speed) { hud.toast(tr('Pauza: możesz budować i wydawać rozkazy')); sfx.battle(null, stage!.cam); sound.dialogue(false); sound.quietTown(); }
  link.speed = rate;
}
hud.onSpeed = pace;
const veil = el('div', { class: 'veil' }); ui.append(veil);
const photo = new Photo(ui, { stage: () => stage, link: () => link, ready: () => !!game?.snap && room?.phase === 'play' && !screens.open && !veil.classList.contains('on'), refuse: (t) => hud.toast(t, 'bad') });
const invite = () => { const c = new URLSearchParams(location.search).get('r'); return c && /^[a-z0-9]{4,16}$/.test(c) ? c : null; };
const setUrl = (c: string | null) => { try { history.replaceState(null, '', c ? `?r=${c}` : location.pathname); } catch { /* embedded page */ } };

const qualityPace = new QualityPace();
function apply(p: Prefs) {
  savePrefs(p);
  const gain = p.mute ? 0 : 1;
  const world = gain * p.world * 1.15;
  sound.setVolume(gain * p.music, world);
  sfx.volume(gain * p.sfx, world, gain * p.voices * 0.9);
  if (p.quality !== quality) { quality = p.quality; qualityPace.reset(); stage?.setQuality(quality); } if (game) game.edgePan = p.edge;
}
let quality: Prefs['quality'] = 'medium';
const play = (what: 'menu' | 'match') => { if (music === what) return; music = what; if (what === 'menu') sound.menu(); else sound.match(!!game?.siege, LANDS.some(land => land.b === 'autumn')); };

let restoring: Save | null = null, nextSave = 60;
async function save(slot: Save['slot']) {
  if (!(link instanceof Local)) throw new Error('No local match');
  const camera = { ...stage!.cam }; await writeSave({ slot, date: Date.now(), camera, data: await link.checkpoint() });
}
function resume() {
  screens.close();
  if (link) link.paused = false;
  if (game?.rival) game.rival.paused = !game.speed;
}
const screens = new Screens(ui, prefs, {
  solo(k) { leave(); kind = k; link = new Local({ t: 'solo', kind: k, name: prefs.name || tr('Ty'), game: k === 'tutorial' ? 'hoods' : prefs.game, lord: prefs.lord }, receive); },
  trek(t) { leave(); kind = 'solo'; screens.close(); link = new Local({ t: 'trek', name: prefs.name || tr('Ty'), look: prefs.look, trek: t }, receive); }, tell(msg) { link?.send(msg); },
  host() { connect(null); }, join(code) { connect(code); }, quit() { home(); },
  ready(on) { if (kind === 'solo' && room && !room.trek && on) { prefs.chairs = room.chairs.map(({ kind: k, lord, team }) => ({ kind: k, lord, team })); savePrefs(prefs); } link?.send({ m: 'ready', on }); }, surrender() { link?.send({ m: 'surrender' }); screens.close(); },
  look(l) { crown(l.queen); link?.send({ m: 'look', look: l }); }, table() { if (room) screens.room(room, kind === 'solo', note); else home(); },
  resume, prefs: apply, save: () => save('manual'), icons,
  load(record) {
    try {
      // Tried out on a copy here, so that a broken save never gets further. The match itself starts from the record.
      Room.restore(structuredClone(record.data));
      leave(); kind = 'solo'; screens.close(); restoring = record;
      link = new Local({ t: 'load', data: record.data }, receive);
    } catch { useMap(stage?.map ?? 'realm'); home(tr('Nie udało się odczytać zapisu.')); }
  },
});
/** Colours of the interface follow the skins on the field. */
function paint(skins: Skin[], mine: Side = 0) { worn = [skins, mine]; wear(skins); stage?.wear(skins, mine); const st = document.documentElement.style; skins.forEach((s, i) => { st.setProperty(`--${CORNER[i]}`, s.ui); st.setProperty(`--${CORNER[i]}-bg`, `color-mix(in srgb, ${s.cloak} 58%, #14102a)`); }); }
/** Before a match: our colours, and three others for the rest. */
const wardrobe = () => [tailor(prefs.look), ...[1, 2, 3].map((k) => SKINS[(prefs.look.skin + k) % SKINS.length])];
hud.modal = () => screens.open !== '';

/** The picture behind the menu, in place of a living land. */
function backdrop(on: boolean) { document.body.classList.toggle('home', on); if (on) sound.indoors(); }
let painted = false;
/** Icons before the first match, when nothing else has drawn them yet. */
function icons() {
  if (stage || painted) return; painted = true;
  setTimeout(() => { if (stage) return; const r = new WebGLRenderer({ antialias: true }); drawIcons(r, worn[1]); r.dispose(); r.forceContextLoss(); }, 40);
}
/** Builds the land that `useMap` has chosen, and starts drawing it. */
function raise() {
  const s = (stage = new Stage(view, () => game?.snap?.time ?? 0, quality)); s.setTime(0.3); s.wear(...worn);
  const debug = new Debug(ui, s, () => link); let last = performance.now(), heard = 0;
  let lastFrame = last, confined = false;
  const confineCursor = window.kaptury?.confineCursor;
  s.renderer.setAnimationLoop((frameTime) => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); debug.frame(now - last); last = now;
    // Use the display timestamp so callback scheduling jitter cannot steer the camera.
    photo.frame(Math.max(0, Math.min(0.1, (frameTime - lastFrame) / 1000)));
    lastFrame = frameTime;
    // Before the paused-frame return so opening the menu always releases the mouse.
    if (confineCursor) {
      const active = prefs.confine && !!game && room?.phase === 'play' && !screens.open && !veil.classList.contains('on') && !photo.capturing;
      if (active !== confined) { confined = active; confineCursor(active); }
    }
    if (!game || (link?.solo && link.paused) || screens.open === 'skins') return;
    const speed = game.siege && link instanceof Local ? link.speed : 1;
    if (game.speed !== speed) { game.speed = speed; stage!.frozen = !speed; if (game.rival) game.rival.paused = !speed; hud.setSpeed(speed); }
    game.update(dt);
    const playing = !!game.siege && !!game.snap && room?.phase === 'play' && !screens.open && !veil.classList.contains('on');
    s.update(dt, playing);
    game.separate(dt);
    qualityPace.sample(dt, s.clock, playing && !document.hidden && !photo.on && !s.frozen);
    if (playing && link?.solo && qualityPace.suggestion(quality) && !document.querySelector(':active')) menu();
    hud.labels(game); hud.places(game); s.render(speed === 2 && playing && !photo.on);
    if (now - heard > 400) { heard = now; sound.ambience(soundscape(s.cam, s.cam.d, s.tune.weather ?? s.weather, s.time, game.dawn ?? 0)); }
  });
}

/** Something to say above the table. */
let note = '';
function connect(code: string | null) {
  leave(); kind = 'table'; screens.wait(APP ? tr('Łączę z doliną. Jeśli serwer spał, potrwa to około minuty…') : tr('Łączę z doliną…'));
  link = new Online(prefs.name, code, receive, (s) => {
    veil.textContent = s === 'lost' && room ? tr('Utracono połączenie. Próbuję wrócić…') : ''; veil.classList.toggle('on', s === 'lost' && !!room);
    if (s === 'failed') home(tr('Nie udało się połączyć z serwerem gry. Gra z botami działa bez niego.'));
  });
}
function leave() { qualityPace.reset(); photo.close(); note = ''; restoring = null; held = null; link?.close(); link = null; room = null; step = -1; backdrop(true); veil.classList.remove('on'); game?.dispose(); game = null; hud.bind(null); hud.show(false); }
function home(note = '') { leave(); setUrl(null); play('menu'); screens.menu(null, note); }
function menu() {
  if (!game || !link || room?.phase !== 'play') return;
  if (screens.open) return resume();
  if (link.solo) {
    link.paused = true;
    sfx.battle(null, stage!.cam);
    sound.dialogue(false);
    sound.quietTown();
    if (game.rival) game.rival.paused = true;
  }
  // Never interrupt a live online match. Offer the change when the player opens the menu.
  const next = qualityPace.suggestion(quality);
  if (next && game.siege && !veil.classList.contains('on')) {
    qualityPace.markOffered(quality);
    screens.suggestQuality(next, link.solo ? resume : () => { screens.close(); menu(); });
    return;
  }
  screens.pause(link.solo, !!game.snap?.out[game.me], kind === 'solo', link.hosting);
}

const odds = (all: Realm[], me: Side) => {
  const mates = all.filter((r, s) => s !== me && r.team === all[me].team).map((r) => r.name), low = (l: Level) => LEVEL[l].toLowerCase(); if (mates.length) return all.every((r) => r.team === all[me].team) ? tr('Sami sojusznicy: nikt tu nie wygra') : tr('Grasz razem z: {names}', { names: mates.join(', ') });
  if (all.length > 2) return tr('Każdy gra na siebie'); const foe = all[1 - me]; return foe.level === all[me].level ? tr('Macie równe szanse') : tr('Tobie: {me}, rywalowi: {foe}', { me: low(all[me].level), foe: low(foe.level) });
};
/** Messages wait while another land is being drawn. */
let held: ServerMsg[] | null = null;
function land(id: MapId): boolean {
  if (stage?.map === id) return false;
  held = []; veil.textContent = tr('Rysuję krainę…'); veil.classList.add('on'); screens.close();
  setTimeout(() => { if (stage) stage.setMap(id); else { useMap(id); raise(); } veil.classList.remove('on'); const q = held!; held = null; q.forEach(receive); }, 60); return true;
}
function receive(m: ServerMsg) {
  if (held) { if (m.m !== 'snap') held.push(m); return; } if (m.m === 'start' && land(m.map)) { held!.push(m); return; }
  switch (m.m) {
    case 'room': {
      const first = !room; room = m; if (first && kind !== 'tutorial') { link?.send({ m: 'look', look: prefs.look }); if (kind === 'table' && m.chairs.findIndex((c) => c.kind === 'human') === m.seat && m.phase === 'lobby') link?.send({ m: 'game', game: prefs.game }); if (m.phase === 'lobby') link?.send({ m: 'land', land: prefs.land }); if (kind === 'table' && m.phase === 'lobby' && m.reckon && m.reckon !== prefs.reckon && m.chairs.findIndex((c) => c.kind === 'human') === m.seat) link?.send({ m: 'reckon', by: prefs.reckon }); /* What was just sent has already changed the table, so the newest one is shown. */ }
      // The table looks as it did last time.
      if (first && kind === 'solo' && m.phase === 'lobby' && !m.trek) prefs.chairs.forEach((c, seat) => { if (seat && c.kind !== 'human' && c.kind !== 'open') { link?.send({ m: 'chair', seat, kind: c.kind }); if (c.kind !== 'closed') link?.send({ m: 'lord', seat, lord: c.lord }); } link?.send({ m: 'team', seat, team: c.team }); });
      if (kind === 'table') setUrl(m.code); if (kind === 'tutorial' || m.trek) break;
      if (screens.open !== 'skins' && (m.phase === 'lobby' || (m.phase === 'end' && screens.open === 'room'))) screens.room(room, kind === 'solo', note); if (m.phase === 'end') screens.rematch(m); break;
    }
    case 'start':
      note = ''; screens.close(); useMap(m.map); backdrop(false); stage!.orbit = null; stage!.goal.yaw = stage!.cam.yaw = 0; game?.dispose(); realms = m.realms.map((r) => ({ ...r, name: called(r.name) })); { const foe = realms.length === 2 ? realms[1 - m.side] : null; if (foe?.bot && m.game === 'siege') foe.name = LORDS[foe.lord].name; } crown(realms[m.side].look.queen); paint(realms.map((r) => tailor(r.look)), m.side); hud.show(true);
      game = new Game(m.game, m.side, realms, stage!, hud, sfx, sound, (o) => link?.send({ m: 'order', o })); game.edgePan = prefs.edge; game.onEdge = (on) => { prefs.edge = on; savePrefs(prefs); };
      hud.speedBar.hidden = !(link instanceof Local && game.siege); stage!.frozen = false; gait = 1;
      if (link instanceof Local && game.siege) {
        if (link.speed !== 1) link.speed = 1;
        hud.setSpeed(1);
      }
      nextSave = (restoring?.data.sim.time ?? 0) + 60;
      if (m.game === 'siege') {
        const bots = game.rivals().filter(i => realms[i].bot);
        const voiced = bots.filter(i => sfx.voices.has(`${realms[i].lord}-start`));
        const pool = voiced.length ? voiced : bots;
        if (pool.length) {
          const foe = pool[Math.floor(Math.random() * pool.length)], lord = realms[foe].lord;
          hud.portrait.prepare(lord);
          game.rival = new Rival(lord, m.side, foe, sfx.voices,
            (text, speech) => hud.portrait.show(lord, 0, text, prefs.mute || !prefs.voices ? null : speech),
            () => {
              const lead = sfx.herald(lord);
              hud.portrait.show(lord, lead + .45);
              return lead;
            }, realms.length > 2, () => hud.portrait.ready(lord));
        }
      }
      hud.bind(game); music = ''; play('match');
      if (restoring) {
        game.rival?.resumeAt(restoring.data.sim.time);
        const { x, z, d } = restoring.camera;
        stage!.look(x, z, d, true); restoring = null;
      } else if (kind === 'tutorial') lesson(0); else hud.big(m.game === 'siege' ? tr('Zbuduj twierdzę') : realms.length > 2 ? tr('Znajdź wrogich władców') : realms[1 - m.side].look.queen ? tr('Znajdź wrogą królową') : tr('Znajdź wrogiego króla'), odds(realms, m.side)); break;
    case 'snap':
      game?.receive(m.s);
      if (kind === 'tutorial') teach();
      if (kind === 'solo' && m.s.time >= nextSave && !m.s.out[m.s.side]) {
        nextSave = m.s.time + 60;
        const current = link;
        void save('auto').catch(() => { if (current === link && room?.phase === 'play') hud.toast(tr('Błąd autozapisu'), 'bad'); });
      }
      break;
    case 'off':
      note = tr('Komputer, który liczył partię, rozłączył się i partia przepadła. Następną policzy serwer, chyba że wybierzecie inaczej.'); veil.classList.remove('on'); sound.hush(); game?.dispose(); game = null; hud.bind(null); hud.show(false); backdrop(true); music = ''; play('menu'); screens.open = ''; break;
    case 'pause': veil.textContent = m.left === null ? '' : tr('Ktoś stracił połączenie. Czekamy jeszcze {n} s.', { n: m.left }); veil.classList.toggle('on', m.left !== null); break;
    case 'end': {
      photo.close(); hud.speedBar.hidden = true; stage!.frozen = false;
      const g = game, s = m.summary, won = s.winner === s.teams[m.side], foe = realms.find((_, i) => s.teams[i] !== s.teams[m.side]); screens.close(); veil.classList.remove('on'); hud.tutorial.hidden = true; g?.finish(s); music = ''; sound.hush(); sfx.end(won, s.reason === 'king' || s.reason === 'zone'); setTimeout(() => sfx.voices.news(won ? 'news-won' : 'news-lost'), 1500); if (s.winner !== null && realms.length === 2) g?.rival?.end(won); else g?.rival?.dispose();
      hud.big(s.winner === null ? tr('Remis') : won ? beaten(!!foe?.look.queen) : fell(!!realms[m.side]?.look.queen), ''); if ((s.reason !== 'king' || realms.length > 2) && s.winner !== null) hud.big(won ? tr('Zwycięstwo') : tr('Koniec partii'), '');
      const trek = room?.trek ?? null; if (trek && won) victory(trek, s.time);
      setTimeout(() => { if (game !== g) return; hud.show(false); if (kind === 'tutorial' && won) screens.lessonDone(); else { screens.end(s, m.side, realms, kind !== 'table', trek); if (room) screens.rematch(room); } play('menu'); }, s.reason === 'king' || s.reason === 'zone' ? 3400 : 900);
      break;
    }
    case 'error': if (m.code === 'bad') break; home(m.code === 'old' ? (APP ? tr('Serwer ma inną wersję gry. Uruchom aplikację ponownie, żeby pobrała nową.') : tr('Serwer ma inną wersję gry. Odśwież stronę.')) : m.code === 'noroom' ? tr('Ten pokój już nie istnieje. Poproś o nowy link albo utwórz własny.') : tr('W tym pokoju nie ma już wolnych miejsc.')); break;
  }
}

// ---------- tutorial ----------
const GOAL = { x: -70, z: -60 }; let sawPrint = false;
function lesson(i: number) {
  step = i; sawPrint = false; const s = STEPS[i]; hud.tutorial.hidden = false; hud.tutorial.replaceChildren(el('span', { class: 'who' }, tr('Lekcja {i} z {n}', { i: i + 1, n: STEPS.length })), el('h3', {}, s.title), el('p', {}, s.body));
  if (!game) return; game.onHoverPrint = (king) => { if (king) sawPrint = true; };
  const at = [GOAL, SITES[0], SITES[NEAR_WOOD[0]], null, HAMLETS[0], { x: -60, z: -44 }, { x: -35, z: -45 }, { x: 4, z: -5 }][i]; game.mark(at); if (i > 0) sfx.flag(true);
  if (at && i > 0) stage!.look(i === 1 ? -108 : i === 2 ? -84 : at.x, i === 1 ? -44 : i === 2 ? -28 : at.z, i > 5 ? 66 : i === 1 || i === 2 ? 100 : 80);
}
function teach() {
  const s = game?.snap; if (!s || step < 0) return; const near = (r: string, p: { x: number; z: number }, d: number) => s.units.some((q) => q.role === r && dist(q, p) < d);
  if (step === 0 && near('knight', GOAL, 4)) lesson(1);
  else if (step === 1 && s.units.some((q) => q.load === 'food')) lesson(2);
  else if (step === 2 && s.units.some((q) => q.load === 'wood')) lesson(3);
  else if (step === 3 && (s.queue.length || s.units.filter((q) => q.role === 'knight').length > 1)) lesson(4);
  else if (step === 4 && s.hamlets[0].owner === 0) lesson(5);
  else if (step === 5 && s.towers.some((t) => t.side === 0 && t.kind === 'tower')) lesson(6);
  else if (step === 6 && sawPrint) lesson(7);
}

// ---------- wiring ----------
// The installed game closes at once; a page asks first, because the others would lose the match.
if (!APP) addEventListener('beforeunload', (e) => { if (link?.hosting && game) e.preventDefault(); });
const wake = () => { void sound.unlock(); void sfx.unlock(); };
addEventListener('pointerdown', wake); addEventListener('keydown', wake); addEventListener('resize', () => stage?.resize());
addEventListener('keydown', (e) => { if (!game || e.repeat) return; if (e.code === 'Pause' && game.siege && link instanceof Local && !screens.open) { e.preventDefault(); pace(link.speed ? 0 : gait); return; } if (e.code === 'Pause' && link?.solo && (!screens.open || screens.open === 'pause')) { e.preventDefault(); menu(); return; } if (e.code !== 'Escape') return; if (!screens.open && game.cancel()) return; if (['', 'pause', 'settings', 'rules'].includes(screens.open)) menu(); });
ui.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('.btn')) sfx.click(); });
crown(prefs.look.queen); paint(wardrobe()); apply(prefs); quality = prefs.quality; backdrop(true); play('menu'); screens.menu(invite());
// A refresh during a match goes straight back to the same seat.
{ const c = invite(); let seat: string | null = null; try { seat = c && sessionStorage.getItem(`seat:${c}`); } catch { /* private mode */ } if (c && seat) connect(c); }
// Only the wardrobe is drawn outside a match.
const dressing = () => { if (screens.open === 'skins') screens.drawPreview(); requestAnimationFrame(dressing); }; requestAnimationFrame(dressing);
if (import.meta.env.DEV) Object.assign(window, { dbg: { get stage() { return stage; }, hud, screens, sound, sfx, get game() { return game; }, get link() { return link; } } });
