import { GRADES, TRAIL, type Grade, type Trek } from '../../shared/trail.ts';
import type { Deed } from '../../shared/deeds.ts';
import type { MapId } from '../../shared/map.ts';
import type { Goods, Lord } from '../../shared/types.ts';
import { btn, el } from './dom.ts';
import { ICON } from './icons.ts';
import { tr } from './lang.ts';
import * as T from './text.ts';

/** What this player has already won: the best time of every skirmish in seconds, for each grade. Kept in this browser. */
type Won = Record<Grade, Record<string, number>>;
const read = (): Won => { const out: Won = { easy: {}, normal: {}, hard: {} }; try { const q = JSON.parse(localStorage.getItem('kaptury-trail') ?? '{}'); for (const g of GRADES) for (const s of TRAIL) { const t = q?.[g]?.[s.id]; if (typeof t === 'number' && t > 0) out[g][s.id] = t; } } catch { /* nothing has been won yet */ } return out; };
export function victory(t: Trek, time: number) { const all = read(), id = TRAIL[t.stage].id, was = all[t.grade][id]; all[t.grade][id] = was ? Math.min(was, time) : time; try { localStorage.setItem('kaptury-trail', JSON.stringify(all)); } catch { /* private mode */ } }
/** How many skirmishes in a row are behind us. The next one is open. */
export const reached = (g: Grade): number => { const all = read()[g], n = TRAIL.findIndex((s) => !all[s.id]); return n < 0 ? TRAIL.length : n; };

/** The face of a lord, without a frame of its own. */
export const face = (lord: Lord) => { const c = el('canvas', { width: 200, height: 200, class: 'face', role: 'img', 'aria-label': T.LORDS[lord].name }), i = new Image(); i.onload = () => c.getContext('2d')?.drawImage(i, 0, 0, 480, 480, 0, 0, 200, 200); i.src = `${import.meta.env.BASE_URL}lords/${lord}.webp`; return c; };
const goods = (label: string, all: Goods[], cls: string) => el('span', { class: `goodies ${cls}` }, el('small', {}, label), ...all.map((g) => el('u', {}, el('i', { html: ICON[g] }), T.GOODS[g][0])));

/** What wins the skirmish, in one sentence. */
const goalOf = (d: Deed) => (d.t === 'night' ? tr('Cel: wytrwaj {time}, do świtu.', { time: T.time(d.until) }) : d.t === 'march' ? tr('Cel: pokonaj władcę przed zmrokiem. Masz {time}.', { time: T.time(d.until) }) : d.t === 'fair' ? tr('Cel: {n} złota w skarbcach drużyny.', { n: d.purse }) : tr('Cel: {n} uderzeń dzwonu.', { n: d.song }));
/** Where the five places lie on the drawing, in hundredths. */
const SPOTS = [[[9, 66], [29.5, 32], [50, 64], [70.5, 30], [91, 60]], [[12, 34], [37, 66], [63, 32], [88, 62]]] as const;
export const CHAPTERS = [0, 1].map((c) => TRAIL.map((s, i) => ({ s, i })).filter((q) => (q.s.chapter ?? 0) === c));
/** The chapter a skirmish belongs to and its number there, both from 0. Past the end stands for the last one. */
export const placeOf = (stage: number) => { const i = Math.min(stage, TRAIL.length - 1), chapter = TRAIL[i].chapter ?? 0; return { chapter, at: CHAPTERS[chapter].findIndex((q) => q.i === i), of: CHAPTERS[chapter].length }; };
export const chapterName = (c: number) => (c ? tr('Rozdział II: Cztery próby') : tr('Rozdział I: Uciążliwi sąsiedzi'));
/** The road through a chapter. One place is picked, and below it stands who waits there. */
export function journey(at: Trek, view: (m: MapId) => HTMLCanvasElement, go: (t: Trek) => void, back: () => void): HTMLElement {
  const box = el('div', { class: 'panel sheet trail' }); let { grade, stage } = at;
  const draw = () => {
    const best = read()[grade], open = reached(grade); stage = Math.min(stage, TRAIL.length - 1); const q = TRAIL[stage], [name, tale, dare] = T.TRAIL_TEXT[q.id as keyof typeof T.TRAIL_TEXT];
    const { chapter } = placeOf(stage), places_ = CHAPTERS[chapter], SPOT = SPOTS[chapter], first = places_[0].i;
    const line = SPOT.map(([x, z], i) => { if (!i) return `M${x * 10} ${z * 2.6}`; const [a, b] = SPOT[i - 1], m = ((a + x) / 2) * 10; return `C${m} ${b * 2.6} ${m} ${z * 2.6} ${x * 10} ${z * 2.6}`; });
    const road = el('div', { class: 'road', html: `<svg viewBox="0 0 1000 260" preserveAspectRatio="none" aria-hidden="true"><path d="${line.join('')}"/><path class="done" d="${line.slice(0, Math.max(0, open - first + 1)).join('')}"/></svg>` });
    const places = el('div', { class: 'places', role: 'radiogroup', 'aria-label': tr('Potyczka') }, ...places_.map(({ s, i }, n) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(i === stage), class: `${i === stage ? 'on' : ''} ${best[s.id] ? 'won' : i > open ? 'shut' : 'next'}`, style: `left:${SPOT[n][0]}%;top:${SPOT[n][1]}%`, ...(i > open ? { disabled: '' } : { onclick: () => { stage = i; draw(); } }) },
      el('span', { class: 'disc' }, view(s.map), el('em', {}, best[s.id] ? '✓' : String(n + 1))), el('b', {}, T.TRAIL_TEXT[s.id as keyof typeof T.TRAIL_TEXT][0]))));
    box.replaceChildren(el('header', {}, el('div', {}, el('h2', {}, tr('Szlak potyczek')), el('div', { class: 'chapters', role: 'radiogroup', 'aria-label': tr('Rozdział') }, ...CHAPTERS.map((list, c) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(c === chapter), class: `pill ${c === chapter ? 'on' : ''}`, onclick: () => { stage = Math.max(list[0].i, Math.min(open, list[list.length - 1].i)); if (open < list[0].i) stage = list[0].i; draw(); } }, chapterName(c))))),
      el('div', { class: 'grades', role: 'radiogroup', 'aria-label': tr('Trudność') }, ...GRADES.map((g) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(g === grade), class: `pill ${g === grade ? 'on' : ''}`, onclick: () => { grade = g; stage = Math.min(reached(g), TRAIL.length - 1); draw(); } }, T.GRADE[g], el('small', {}, `${Object.keys(read()[g]).length}/${TRAIL.length}`))))),
    el('div', { class: 'chart' }, road, places),
    el('div', { class: 'brief' }, el('div', { class: 'faces' }, ...[...(q.allies ?? []), ...q.foes].map((f) => face(f.lord))),
      el('div', { class: 'tale' }, el('h3', {}, name), el('p', {}, tale),
        q.allies || q.armistice || q.deed ? el('p', { class: 'terms' }, ...[q.deed ? goalOf(q.deed[grade]) : '', q.allies ? tr('Po twojej stronie: {who}.', { who: q.allies.map((f) => T.LORDS[f.lord].name).join(', ') }) : '', q.armistice ? tr('Czas pokoju na początku: {time}.', { time: T.time(q.armistice[grade]) }) : ''].filter(Boolean).join(' ')) : null, el('blockquote', {}, `„${dare}”`, el('cite', {}, q.foes.map((f) => T.LORDS[f.lord].name).join(` ${tr('i')} `))), el('div', { class: 'land' }, q.rich.length ? goods(tr('Pod dostatkiem'), q.rich, 'rich') : null, goods(tr('Brakuje'), q.poor, 'poor')))),
    el('div', { class: 'row' }, best[q.id] ? el('span', { class: 'record' }, tr('Twój najlepszy czas: {time}', { time: T.time(best[q.id]) })) : null, btn(tr('Wróć'), back), btn(best[q.id] ? tr('Zagraj jeszcze raz') : tr('Do boju'), () => go({ stage, grade }), 'main', stage > open ? { disabled: '' } : {})));
  };
  draw(); return box;
}
