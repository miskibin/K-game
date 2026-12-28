import type { Weather } from '../../shared/types.ts';
import { tr } from './lang.ts';
import { DEFAULTS, type Stage, type Tune } from './world/stage.ts';
import type { Local } from './net.ts';

const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const SLIDERS: [keyof Tune, string, number, number, number][] = [
  ['sun', tr('Moc słońca'), 0, 2, 0.05], ['sky', tr('Światło nieba'), 0, 2, 0.05], ['turn', tr('Kierunek słońca'), 0, 360, 5], ['height', tr('Wysokość słońca'), 15, 80, 1], ['shadow', tr('Siła cieni'), 0, 1, 0.05], ['clouds', tr('Cienie chmur'), 0, 2, 0.05],
  ['haze', tr('Zamglenie'), 0, 3, 0.05], ['blur', tr('Rozmycie tła'), 0, 3, 0.05], ['light', tr('Jasność'), 0.5, 1.6, 0.02], ['colour', tr('Nasycenie'), 0, 1.8, 0.02],
];
const SKIES: [Weather | '', string][] = [['', tr('jak w meczu')], ['sun', tr('słońce')], ['fog', tr('mgła')], ['rain', tr('deszcz')], ['storm', tr('burza')]];

/** Which graphics card the browser really uses. A name with "SwiftShader" or "Basic Render" means none: hardware acceleration is off. */
function card(r: Stage['renderer']): string { const gl = r.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); }

/** F3 or Shift with the key under Escape: light, weather and speed under one's fingers. What changes the match itself works only in training. */
export class Debug {
  private box = el('div', 'debug'); private stat = el('pre'); private cheats = el('div', 'row'); private n = 0; private sum = 0; private worst = 0; private card?: string; private stage: Stage; private link: () => unknown; private fill: (() => void)[] = [];
  constructor(root: HTMLElement, stage: Stage, link: () => unknown) {
    this.stage = stage; this.link = link; this.box.hidden = true; root.append(this.box); const head = el('div', 'row'), close = el('button', '', '×') as HTMLButtonElement; close.ariaLabel = tr('Zamknij'); close.onclick = () => this.toggle(); head.append(el('b', '', 'Debug'), close); this.box.append(head, this.stat);
    const t = stage.tune, day = this.slider(tr('Pora dnia'), 0, 1, 0.01, () => t.day ?? stage.time, (v) => { t.day = v; stage.setTime(v); }); this.box.append(day);
    const sky = el('select') as HTMLSelectElement; for (const [v, n] of SKIES) sky.add(new Option(n, v)); sky.onchange = () => { t.weather = (sky.value || null) as Weather | null; sky.blur(); }; this.fill.push(() => { sky.value = t.weather ?? ''; }); const l = el('label'); l.append(el('span', '', tr('Pogoda')), sky); this.box.append(l);
    for (const [k, n, a, b, s] of SLIDERS) this.box.append(this.slider(n, a, b, s, () => t[k] as number, (v) => { (t[k] as number) = v; stage.applyTune(); }));
    const say = el('input') as HTMLInputElement; say.readOnly = true; say.hidden = true;
    this.box.append(this.row([[tr('Domyślne'), () => { Object.assign(t, DEFAULTS); stage.applyTune(); this.refresh(); }], [tr('Kopiuj ustawienia'), () => { const s = JSON.stringify(t); say.value = s; say.hidden = false; say.select(); navigator.clipboard?.writeText(s).catch(() => undefined); }], [tr('Ukryj interfejs'), () => root.classList.toggle('bare')]]), say);
    const gift = (what: 'stock' | 'sky') => () => { const q = this.link() as Local | null; if (q?.solo) q.cheat(what); }, speed = (v: number) => () => { const q = this.link() as Local | null; if (q?.solo) q.speed = v; };
    this.cheats.append(el('span', '', tr('Trening:')), ...this.row([[tr('Pauza'), speed(0)], ['1×', speed(1)], ['3×', speed(3)], [tr('+200 zapasów'), gift('stock')], [tr('Zmień pogodę'), gift('sky')], [tr('Odsłoń krajobraz'), () => { stage.bare = !stage.bare; }]]).children); this.box.append(this.cheats);
    addEventListener('keydown', (e) => { if (e.code === 'F3' || (e.code === 'Backquote' && e.shiftKey && !(e.target instanceof HTMLInputElement && e.target.type === 'text'))) { e.preventDefault(); this.toggle(); } });
  }
  toggle() { this.box.hidden = !this.box.hidden; this.refresh(); }
  private refresh() { for (const f of this.fill) f(); }
  private row(list: [string, () => void][]) { const r = el('div', 'row'); for (const [n, f] of list) { const b = el('button', '', n) as HTMLButtonElement; b.type = 'button'; b.onclick = () => { f(); b.blur(); }; r.append(b); } return r; }
  private slider(name: string, a: number, b: number, step: number, get: () => number, set: (v: number) => void) {
    const l = el('label'), i = el('input') as HTMLInputElement, v = el('em'); i.type = 'range'; i.min = String(a); i.max = String(b); i.step = String(step); const show = () => { i.value = String(get()); v.textContent = String(+get().toFixed(2)); };
    i.oninput = () => { set(Number(i.value)); v.textContent = i.value; }; i.onchange = () => i.blur(); this.fill.push(show); l.append(el('span', '', name), i, v); return l;
  }
  /** Called once a frame with the time since the last one. */
  frame(ms: number) {
    this.n++; this.sum += ms; this.worst = Math.max(this.worst, ms); if (this.sum < 500) return;
    if (!this.box.hidden) { const r = this.stage.renderer, s = r.getDrawingBufferSize(this.stage.size2); this.cheats.hidden = !(this.link() as Local | null)?.solo; this.stat.textContent = tr('{fps} kl./s   najdłuższa {ms} ms\nobraz {size}   pora {time}', { fps: Math.round((1000 * this.n) / this.sum), ms: Math.round(this.worst), size: `${s.x}×${s.y}`, time: this.stage.time.toFixed(2) }) + `\n${this.card ??= card(r)}`; }
    this.n = this.sum = this.worst = 0;
  }
}
