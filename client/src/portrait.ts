import type { Lord } from '../../shared/types.ts';
import { el } from './dom.ts';
import { LIPS, LIP_FPS } from './lips.ts';
import { LORDS } from './text.ts';
import type { Speech } from './voices.ts';

/** 480 square bust, nine mouth/jaw patches (3 columns), then three eye patches (2 columns). */
export function paintFace(ctx: CanvasRenderingContext2D, image: CanvasImageSource, track: string, time: number, age: number, lord: Lord) {
  ctx.clearRect(0, 0, 480, 480);
  ctx.drawImage(image, 0, 0, 480, 480, 0, 0, 480, 480);
  const frame = Math.max(0, time * LIP_FPS), i = Math.floor(frame);
  const mouth = (index: number) => ctx.drawImage(image, (index % 3) * 160, Math.floor(index / 3) * 120 + 480, 160, 120, 176, 215, 160, 120);
  const current = Number(track[i] ?? 0), next = Number(track[i + 1] ?? 0);
  if (current) mouth(current);
  if (current !== next) {
    ctx.globalAlpha = frame - i;
    mouth(next);
    ctx.globalAlpha = 1;
  }
  const blink = Math.abs((age + 1.6) % (lord === 'hrabina' ? 3.7 : 3.1) - 2.6);
  const lift = Math.sin(age * 2.5 + (lord === 'baron' ? 1 : 0));
  const eye = blink < .055 ? 0 : blink < .10 ? 1 : 2;
  ctx.globalAlpha = eye === 2 ? Math.max(0, lift) : 1;
  ctx.drawImage(image, eye % 2 * 240, 840 + Math.floor(eye / 2) * 80, 240, 80, 144, 122, 240, 80);
  ctx.globalAlpha = 1;
}

/** One speaker at a time. The herald and the recording share the same portrait. */
export class Portrait {
  private canvas = el('canvas', { width: 480, height: 480, 'aria-hidden': 'true' });
  private ctx = this.canvas.getContext('2d');
  private name = el('b');
  private words = el('span');
  readonly root = el('div', { class: 'speech', role: 'status', 'aria-atomic': 'true' }, this.canvas, this.name, this.words);
  private image!: HTMLImageElement;
  /** Loaded with the page: at the start of a match they would queue behind all the recordings, and he would speak without a face. */
  private faces = new Map<Lord, HTMLImageElement>();
  private lord?: Lord;
  private since = 0;
  private frame = 0;
  private timeout = 0;

  constructor() { for (const lord of Object.keys(LORDS) as Lord[]) this.load(lord); }

  private load(lord: Lord) {
    const image = new Image();
    image.src = `${import.meta.env.BASE_URL}lords/${lord}.webp`;
    this.faces.set(lord, image);
    return image;
  }
  ready(lord: Lord) { return !!this.faces.get(lord)?.naturalWidth; }

  prepare(lord: Lord) {
    const face = this.faces.get(lord);
    // One lost connection must not hide him for the whole match.
    if (!face || (face.complete && !face.naturalWidth)) this.image = this.load(lord); else this.image = face;
    if (this.lord === lord) return;
    this.lord = lord;
    const [first, ...rest] = LORDS[lord].name.split(' ');
    this.name.replaceChildren(first, el('small', {}, rest.join(' ')));
    this.ctx?.clearRect(0, 0, 480, 480);
  }

  hide() {
    clearTimeout(this.timeout);
    cancelAnimationFrame(this.frame);
    this.root.classList.remove('on');
  }

  show(lord: Lord, lead: number, text = '', speech: Speech | null = null) {
    this.prepare(lord);
    clearTimeout(this.timeout);
    cancelAnimationFrame(this.frame);
    if (!this.root.classList.contains('on')) this.since = performance.now();
    this.root.classList.add('on');
    this.words.textContent = text;
    // Keep silent translations and muted lines readable. Voiced lines only need a nameplate.
    this.words.classList.toggle('spoken', !!speech);
    const track = speech ? LIPS[speech.take] ?? '' : '';
    let last = -Infinity;
    const animate = (now: number) => {
      const time = speech?.position() ?? 0;
      if (time < 0) {
        if (this.ctx && this.image.naturalWidth) paintFace(this.ctx, this.image, '', 0, (now - this.since) / 1000, lord);
        this.hide(); return;
      }
      if (this.ctx && this.image.naturalWidth && now - last >= 1000 / 30 - 1) {
        paintFace(this.ctx, this.image, track, time, (now - this.since) / 1000, lord);
        last = now;
      }
      this.frame = requestAnimationFrame(animate);
    };
    this.frame = requestAnimationFrame(animate);
    const seconds = lead || (speech ? speech.duration + .8 : Math.max(3.5, text.length / 14));
    this.timeout = window.setTimeout(() => this.hide(), seconds * 1000);
  }
}
