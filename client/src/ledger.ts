import { CFG } from '../../shared/config.ts';
import { KINDS_OF_GOODS, type Side, type Summary } from '../../shared/types.ts';
import { el } from './dom.ts';
import { ICON } from './icons.ts';
import { LANG, tr } from './lang.ts';
import * as T from './text.ts';
import { uiOf } from './world/geo.ts';

const NS = 'http://www.w3.org/2000/svg', W = 880, H = 250, L = 46, R = 130, TOP = 12, LOW = 24;
const svg = (tag: string, at: Record<string, string | number>, text = '') => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, String(at[k])); e.textContent = text; return e; };
/** A round number a little above `v`, and how far apart the lines of the grid lie. */
const scale = (v: number) => { const raw = Math.max(v, 10) / 4, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw)!; return { step, top: Math.ceil(Math.max(v, 10) / step) * step }; };

/** The books of the match: what every kingdom gathered, as lines over time and as a table. A click on a column shows that kind of goods. */
export function ledger(s: Summary, names: string[], order: Side[]) {
  const kinds = s.goods.some((q) => (q[q.length - 1] ?? []).slice(2).some((n) => n > 0)) ? KINDS_OF_GOODS : KINDS_OF_GOODS.slice(0, 2), sum = (row: number[]) => row.reduce((n, v) => n + v, 0), num = (n: number) => n.toLocaleString(LANG);
  // -1 stands for everything together.
  let at = -1; const n = Math.max(...s.goods.map((q) => q.length)), time = (i: number) => (i === n - 1 ? s.time : (i + 1) * CFG.tally), value = (q: Side, i: number) => { const row = s.goods[q][Math.min(i, s.goods[q].length - 1)] ?? []; return at < 0 ? sum(row) : row[at] ?? 0; };
  const pic = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' }), tip = el('div', { class: 'read' }), plot = el('div', { class: 'plot' }, tip), table = el('table'), title = el('h3'); plot.prepend(pic); tip.hidden = true; let hair: Element | null = null;
  const px = (t: number) => L + (t / (s.time || 1)) * (W - L - R), key = (q: Side) => el('i', { class: 'key', style: `background:${uiOf(q)}` });
  const draw = () => {
    const last = (q: Side) => value(q, n - 1), { step, top } = scale(Math.max(...order.map(last))), py = (v: number) => H - LOW - (v / top) * (H - TOP - LOW); title.textContent = `${tr('Zebrane w czasie partii')}: ${at < 0 ? tr('razem') : T.GOODS[KINDS_OF_GOODS[at]][0]}`; pic.setAttribute('aria-label', title.textContent);
    pic.replaceChildren(); for (let v = 0; v <= top + 0.01; v += step) pic.append(svg('line', { x1: L, x2: W - R, y1: py(v), y2: py(v), class: 'grid' }), svg('text', { x: L - 8, y: py(v) + 4, 'text-anchor': 'end' }, num(v)));
    const every = [60, 120, 300, 600, 900].find((k) => s.time / k <= 8) ?? 1200; for (let t = 0; t <= s.time; t += every) pic.append(svg('text', { x: px(t), y: H - 6, 'text-anchor': 'middle' }, T.time(t)));
    for (const q of order.slice().reverse()) pic.append(svg('polyline', { points: [`${px(0)},${py(0)}`, ...Array.from({ length: n }, (_, i) => `${px(time(i)).toFixed(1)},${py(value(q, i)).toFixed(1)}`)].join(' '), fill: 'none', stroke: uiOf(q), 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
    // Names at the ends of the lines, pushed apart where the lines meet.
    let free = -99; for (const q of order.slice().sort((a, b) => last(b) - last(a))) { const y = Math.max(py(last(q)), free + 16); free = y; pic.append(svg('circle', { cx: W - R, cy: py(last(q)), r: 4, fill: uiOf(q) }), svg('rect', { x: W - R + 10, y: y - 2, width: 10, height: 4, rx: 2, fill: uiOf(q) }), svg('text', { x: W - R + 25, y: y + 4 }, names[q].slice(0, 15))); }
    pic.append((hair = svg('line', { y1: TOP, y2: H - LOW, x1: 0, x2: 0, class: 'hair', visibility: 'hidden' })));
    const pick = (k: number, body: (Node | string)[]) => el('th', { class: k === at ? 'on' : '' }, el('button', { type: 'button', onclick: () => { at = k; draw(); } }, ...body)), cell = (q: Side, k: number) => { const of = (p: Side) => { const row = s.goods[p][s.goods[p].length - 1] ?? []; return k < 0 ? sum(row) : row[k] ?? 0; }, v = of(q); return el('td', { class: `${v > 0 && v === Math.max(...order.map(of)) ? 'most' : ''} ${k === at ? 'on' : ''}` }, num(v)); };
    table.replaceChildren(el('tr', {}, el('th', {}, tr('Królestwo')), ...kinds.map((k, i) => pick(i, [el('i', { html: ICON[k] }), T.GOODS[k][0]])), pick(-1, [tr('Razem')])), ...order.map((q) => el('tr', {}, el('td', {}, key(q), names[q]), ...kinds.map((_, i) => cell(q, i)), cell(q, -1))));
  };
  plot.addEventListener('pointerleave', () => { tip.hidden = true; hair?.setAttribute('visibility', 'hidden'); });
  plot.addEventListener('pointermove', (e) => {
    const box = pic.getBoundingClientRect(), t = ((((e.clientX - box.left) / box.width) * W - L) / (W - L - R)) * s.time; let i = 0; for (let k = 1; k < n; k++) if (Math.abs(time(k) - t) < Math.abs(time(i) - t)) i = k;
    const x = px(time(i)), near = order.slice().sort((a, b) => value(b, i) - value(a, i)); hair?.setAttribute('x1', String(x)); hair?.setAttribute('x2', String(x)); hair?.setAttribute('visibility', 'visible');
    tip.replaceChildren(el('div', {}, T.time(time(i))), ...near.map((q) => el('span', {}, key(q), names[q], el('b', {}, num(value(q, i)))))); tip.hidden = false; const right = x > W * 0.5; tip.style.left = right ? 'auto' : `${(x / W) * 100 + 1.5}%`; tip.style.right = right ? `${(1 - x / W) * 100 + 1.5}%` : 'auto';
  });
  draw(); return el('div', { class: 'goods' }, title, plot, table);
}
