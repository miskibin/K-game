import type { Role } from '../../shared/types.ts';
import { CORNER } from './world/geo.ts';

/** A dot or a health bar above somebody's head. `side` is a kingdom, or -1 for beasts. */
export interface Mark { x: number; y: number; side: number; role: Role | 'unknown'; hp: number | null; /** No dot, only the bar. */ bare?: boolean; faint?: boolean; sel?: boolean; warn?: boolean; shield?: boolean; vet?: boolean; rank?:number; /** Sheltered by a templar, shown while the pointer asks for it. */ ward?: boolean }
/** What a blow has cost. `k` runs from 0 to 1 while it fades. */
export interface Loss { x: number; y: number; n: number; k: number; own: boolean; big: boolean }

const INK = 'rgba(20, 14, 36, .85)', KING = '#ffd15c', BEAST = '#f0dcb0', FONT = "'Plus Jakarta Sans Variable', sans-serif";
/** With so many marks in the picture they get smaller, and only those who have lost a good part of their health show how much is left. */
const MANY = 45, HURT = 0.7;

/**
 * Everything small that floats over people, painted on one canvas. As elements of the page, a hundred and fifty of them were laid out and
 * put together anew in every frame, which cost a big battle more than its rules did.
 */
export class Marks {
  readonly el = document.createElement('canvas'); private x = this.el.getContext('2d')!; private tones: string[] = []; private bare = true;
  constructor() { this.el.className = 'marks'; }
  /** The colours of the kingdoms change with the look of the players. */
  dress() { const st = getComputedStyle(document.documentElement); this.tones = CORNER.map((c) => st.getPropertyValue(`--${c}`).trim() || '#fff'); }
  draw(marks: readonly Mark[], losses: readonly Loss[]) {
    const c = this.x, dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
    if (!marks.length && !losses.length && this.bare) return; this.bare = !marks.length && !losses.length;
    if (this.el.width !== w || this.el.height !== h) { this.el.width = w; this.el.height = h; }
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const many = marks.length > MANY, blink = 0.35 + 0.65 * Math.abs(Math.sin(performance.now() / 320));
    for (const m of marks) {
      const king = m.role === 'king', calm = many && !m.sel && !king && !m.bare, hp = calm && (m.hp ?? 1) > HURT ? null : m.hp, tone = m.side < 0 ? BEAST : this.tones[m.side];
      if (!m.bare && (hp === null || king)) {
        const small = m.faint && !m.sel && !king && !m.warn, r = king ? 7 : small ? 3 : 5; c.globalAlpha = m.warn ? blink : small ? 0.5 : 1;
        c.beginPath(); c.arc(m.x, m.y - (king ? 10 : small ? 6 : 8), r, 0, 6.2832); c.fillStyle = king ? KING : tone; c.fill(); c.lineWidth = small ? 1 : 2; c.strokeStyle = m.sel ? '#fff' : INK; c.stroke(); c.globalAlpha = 1;
      }
      if (hp !== null) {
        const wide = calm ? 24 : 38, high = calm ? 4 : 6, x = Math.round(m.x - wide / 2), y = Math.round(m.y + 1);
        if (m.sel || m.shield) { c.fillStyle = m.shield ? KING : '#fff'; c.fillRect(x - 2, y - 2, wide + 4, high + 4); }
        c.fillStyle = 'rgb(15, 10, 28)'; c.globalAlpha = 0.72; c.fillRect(x - 1, y - 1, wide + 2, high + 2); c.globalAlpha = 1;
        c.fillStyle = hp < 0.35 && m.side >= 0 && m.faint ? '#ffb03a' : tone; c.fillRect(x, y, Math.max(1, wide * Math.min(1, hp)), high);
      }
      if (m.ward) this.crest(m.x, m.y - (m.vet ? 38 : 22));
      if (m.vet || (m.sel && m.rank)) this.text(m.rank===3?'★★★':m.rank===2?'★★':'★', m.x, m.y - 20, 13, KING, 1);
    }
    for (const q of losses) this.text(String(q.n), q.x, q.y, q.big ? 17 : 13, q.own ? '#ff9a94' : q.big ? '#ffd98a' : '#f4ecdc', q.k < 0.6 ? 0.92 : (0.92 * (1 - q.k)) / 0.4);
  }
  /** A small white shield with a red cross. */
  private crest(x: number, y: number) {
    const c = this.x; c.globalAlpha = 1; c.beginPath(); c.moveTo(x - 9, y - 10); c.lineTo(x + 9, y - 10); c.lineTo(x + 9, y); c.quadraticCurveTo(x + 8, y + 8, x, y + 12); c.quadraticCurveTo(x - 8, y + 8, x - 9, y); c.closePath();
    c.fillStyle = '#fff1cf'; c.fill(); c.lineWidth = 2; c.strokeStyle = INK; c.stroke(); c.fillStyle = '#ba2237'; c.fillRect(x - 1.5, y - 7, 3, 14); c.fillRect(x - 5.5, y - 3.5, 11, 3);
  }
  private text(s: string, x: number, y: number, size: number, tone: string, a: number) {
    const c = this.x; c.globalAlpha = Math.max(0, a); c.font = `800 ${size}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 3; c.strokeStyle = 'rgba(42, 16, 32, .8)'; c.strokeText(s, x, y); c.fillStyle = tone; c.fillText(s, x, y); c.globalAlpha = 1;
  }
}
