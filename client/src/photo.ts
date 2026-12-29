import { H, W } from '../../shared/map.ts';
import { FlightAxis, LookAxis } from './flight.ts';
import { el } from './dom.ts';
import { tr } from './lang.ts';
import type { Local } from './net.ts';
import { shine } from './world/figure.ts';
import type { Stage } from './world/stage.ts';
import { standY } from './world/terrain.ts';

/** What the free camera needs from the page. */
export interface Studio { stage: () => Stage | null; link: () => { readonly solo: boolean } | null; ready: () => boolean; refuse: (text: string) => void }

/** The key under Escape: a camera that flies anywhere over a match with bots, without the interface, and with the whole land in sight when wanted. */
export class Photo {
  on = false;
  private pane: HTMLElement; private hint: HTMLElement; private keys = new Set<string>(); private all = true; private still = false; private pace = 1; private speed = 1; private hold = 0; private was = { x: 0, z: 0, d: 0, yaw: 0 };
  private cinematic = false;
  private mode = el('span', {});
  private x = new FlightAxis(); private y = new FlightAxis(); private z = new FlightAxis();
  private yaw = new LookAxis(0); private pitch = new LookAxis(0);
  private resetMotion() {
    this.hold = this.x.velocity = this.y.velocity = this.z.velocity = 0;
    const p = this.q.stage()?.photo;
    this.yaw = new LookAxis(p?.yaw ?? 0); this.pitch = new LookAxis(p?.pitch ?? 0);
    this.mode.textContent = this.cinematic ? tr(' · C: filmowa ✓') : tr(' · C: filmowa');
  }
  private root: HTMLElement; private q: Studio;
  constructor(root: HTMLElement, q: Studio) {
    this.root = root; this.q = q; this.hint = el('p', {}, tr('WASD: lot · Q E: niżej, wyżej · mysz: rozglądanie · kółko: prędkość · Shift: szybciej · R: cała mapa lub mgła · P: pauza · O: ukryj podpowiedź · ` lub Esc: wyjście'));
    this.hint.append(this.mode);
    this.pane = el('div', { class: 'photo' }, this.hint); this.pane.hidden = true; root.append(this.pane);
    this.pane.addEventListener('pointerdown', (e) => this.pane.setPointerCapture(e.pointerId)); this.pane.addEventListener('contextmenu', (e) => e.preventDefault());
    this.pane.addEventListener('pointermove', (e) => { const p = this.q.stage()?.photo; if (!p || !e.buttons) return;
      if (this.cinematic) {
        this.yaw.target -= e.movementX * 0.003;
        this.pitch.target = Math.max(-1.5, Math.min(1.2, this.pitch.target - e.movementY * 0.003));
        return;
      }
      p.yaw -= e.movementX * 0.003; p.pitch = Math.max(-1.5, Math.min(1.2, p.pitch - e.movementY * 0.003)); });
    this.pane.addEventListener('wheel', (e) => { e.preventDefault(); this.speed = Math.max(0.1, Math.min(8, this.speed * Math.exp(-e.deltaY * 0.0012))); }, { passive: false });
    // Heard before the match, which would give orders with the same keys.
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.code === 'Backquote' && e.shiftKey) return; // The debug window.
      if (e.code === 'Backquote' && !e.repeat) { e.preventDefault(); if (this.on) this.close(); else this.open(); return; }
      if (!this.on || e.code === 'F3' || e.ctrlKey || e.metaKey) return; e.preventDefault(); e.stopImmediatePropagation(); this.keys.add(e.code); if (e.repeat) return;
      if (e.code === 'KeyC') { this.cinematic = !this.cinematic; this.resetMotion(); return; }
      if (e.code === 'Escape') this.close(); else if (e.code === 'KeyR') this.reveal(!this.all); else if (e.code === 'KeyO') this.hint.hidden = !this.hint.hidden; else if (e.code === 'KeyP') { this.still = !this.still; this.local().speed = this.still ? 0 : this.pace; }
    }, true);
    addEventListener('keyup', (e) => { this.keys.delete(e.code); }, true); addEventListener('blur', () => { this.keys.clear(); if (this.on) this.resetMotion(); });
  }
  private local() { return this.q.link() as Local; }
  private reveal(all: boolean) { this.all = all; this.local().photo(all); const s = this.q.stage(); if (s?.photo) s.photo.all = all; }
  private open() {
    const s = this.q.stage(); if (!s || !this.q.ready()) return; if (!this.q.link()?.solo) return this.q.refuse(tr('Tryb fotograficzny działa tylko w grze z samymi botami'));
    this.on = true; this.still = false; this.speed = 1; this.pace = this.local().speed || 1; this.was = { ...s.goal }; const at = s.camera.position, far = Math.min(1, (s.cam.d - 20) / 110);
    s.photo = { x: at.x, y: at.y, z: at.z, yaw: s.cam.yaw, pitch: -(0.6 + 0.3 * far), all: true }; this.resetMotion(); this.reveal(true); this.pane.hidden = false; this.hint.hidden = false; this.root.classList.add('shooting'); shine(false);
  }
  close() {
    if (!this.on) return; this.on = false; this.keys.clear(); this.pane.hidden = true; this.root.classList.remove('shooting'); shine(true); const s = this.q.stage(), link = this.q.link(); if (s) { s.photo = null; Object.assign(s.goal, this.was); Object.assign(s.cam, this.was); }
    if (link?.solo) { this.local().photo(false); if (this.still) this.local().speed = this.pace; }
  }
  /** Flies on. Called once a frame. */
  frame(dt: number) {
    if (!this.on) return; const p = this.q.stage()?.photo; if (!p || !this.q.ready() || !this.q.link()?.solo) return this.close();
    const k = this.keys, by = (a: string, b: string, c = '', d = '') => Number(k.has(a) || k.has(b)) - Number(k.has(c) || k.has(d)), ahead = by('KeyW', 'ArrowUp', 'KeyS', 'ArrowDown'), side = by('KeyD', 'ArrowRight', 'KeyA', 'ArrowLeft'), up = by('KeyE', 'Space', 'KeyQ');
    if (this.cinematic) {
      p.yaw = this.yaw.step(p.yaw, dt);
      p.pitch = this.pitch.step(p.pitch, dt);
    } else {
      this.hold += ((ahead || side || up ? 1 : 0) - this.hold) * Math.min(1, dt * 6);
    }
    const speed = 34 * this.speed * (k.has('ShiftLeft') || k.has('ShiftRight') ? 3 : 1);
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw), flat = Math.cos(p.pitch);
    const vx = (side * c - ahead * s * flat) * speed, vz = (-side * s - ahead * c * flat) * speed;
    const vy = (up + ahead * Math.sin(p.pitch)) * speed;
    p.x += this.cinematic ? this.x.step(vx, dt) : vx * dt * this.hold;
    p.y += this.cinematic ? this.y.step(vy, dt) : vy * dt * this.hold;
    p.z += this.cinematic ? this.z.step(vz, dt) : vz * dt * this.hold;
    const { x, y, z } = p;
    const X = W / 2 + 60, Z = H / 2 + 60; p.x = Math.max(-X, Math.min(X, p.x)); p.z = Math.max(-Z, Math.min(Z, p.z)); p.y = Math.max(Math.max(0, standY(p.x, p.z)) + 2.2, Math.min(320, p.y));
    if (p.x !== x) this.x.velocity = 0;
    if (p.y !== y) this.y.velocity = 0;
    if (p.z !== z) this.z.velocity = 0;
  }
}
