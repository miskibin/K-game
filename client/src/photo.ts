import { H, W } from '../../shared/map.ts';
import { Flight } from './flight.ts';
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
  private pane: HTMLElement; private hint: HTMLElement; private keys = new Set<string>(); private all = true; private still = false; private pace = 1; private speed = 1; private was = { x: 0, z: 0, d: 0, yaw: 0 };
  private flight = new Flight();
  private mode = el('span', {});
  private drag: { id: number; x: number; y: number } | null = null;
  private locked = false;
  private requesting = false;
  get capturing() { return this.locked || this.requesting; }
  private lockMouse() {
    if (!this.on || this.capturing || !this.pane.requestPointerLock) return;
    this.requesting = true;
    // Some browsers only allow this on a click. Keep ordinary dragging as a fallback.
    try {
      this.pane.requestPointerLock()?.catch(() => { this.requesting = false; });
    } catch { this.requesting = false; }
  }
  private unlockMouse() {
    this.locked = false;
    this.requesting = false;
    if (document.pointerLockElement === this.pane) document.exitPointerLock();
  }
  private showMode() {
    this.mode.textContent = this.flight.cinematic ? tr(' · C: filmowa ✓') : tr(' · C: filmowa');
  }
  private resetMotion() {
    this.drag = null;
    this.keys.clear();
    const p = this.q.stage()?.photo;
    if (p) this.flight.reset(p);
  }
  private root: HTMLElement; private q: Studio;
  constructor(root: HTMLElement, q: Studio) {
    this.root = root; this.q = q; this.hint = el('p', {}, tr('WASD: lot · Q E: niżej, wyżej · przeciągnij myszą: rozglądanie · kółko: prędkość · Shift: szybciej · R: cała mapa lub mgła · P: pauza · O: ukryj podpowiedź · ` lub Esc: wyjście'));
    this.hint.append(this.mode);
    this.pane = el('div', { class: 'photo' }, this.hint); this.pane.hidden = true; root.append(this.pane);
    this.pane.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockerror', () => { this.requesting = false; });
    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.locked;
      this.requesting = false;
      this.locked = document.pointerLockElement === this.pane;
      if (this.locked && (!this.on || !document.hasFocus())) this.unlockMouse();
      // Escape may be consumed by the browser to release the pointer.
      else if (wasLocked && !this.locked && document.hasFocus()) this.close();
    });
    this.pane.addEventListener('mousemove', (e) => {
      if (this.locked && e.buttons) this.flight.turn(e.movementX, e.movementY);
    });
    this.pane.addEventListener('pointerdown', (e) => {
      if (this.locked || this.drag) return;
      if (e.pointerType === 'mouse') this.lockMouse();
      this.pane.setPointerCapture(e.pointerId);
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    this.pane.addEventListener('lostpointercapture', (e) => {
      if (this.drag?.id === e.pointerId) this.drag = null;
    });
    this.pane.addEventListener('pointermove', (e) => {
      e.stopPropagation();
      if (this.locked) return;
      const d = this.drag;
      if (!d || d.id !== e.pointerId || !e.buttons) return;
      this.flight.turn(e.clientX - d.x, e.clientY - d.y);
      d.x = e.clientX; d.y = e.clientY;
    });
    this.pane.addEventListener('wheel', (e) => { e.preventDefault(); this.speed = Math.max(0.1, Math.min(8, this.speed * Math.exp(-e.deltaY * 0.0012))); }, { passive: false });
    // Heard before the match, which would give orders with the same keys.
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.code === 'Backquote' && e.shiftKey) return; // The debug window.
      if (e.code === 'Backquote' && !e.repeat) { e.preventDefault(); if (this.on) this.close(); else this.open(); return; }
      if (!this.on || e.code === 'F3' || e.ctrlKey || e.metaKey) return; e.preventDefault(); e.stopImmediatePropagation(); this.keys.add(e.code); if (e.repeat) return;
      if (e.code === 'KeyC') { this.flight.cinematic = !this.flight.cinematic; this.showMode(); return; }
      if (e.code === 'Escape') this.close(); else if (e.code === 'KeyR') this.reveal(!this.all); else if (e.code === 'KeyO') this.hint.hidden = !this.hint.hidden; else if (e.code === 'KeyP') { this.still = !this.still; this.local().speed = this.still ? 0 : this.pace; }
    }, true);
    addEventListener('keyup', (e) => { this.keys.delete(e.code); }, true); addEventListener('blur', () => { this.unlockMouse(); this.resetMotion(); });
  }
  private local() { return this.q.link() as Local; }
  private reveal(all: boolean) { this.all = all; this.local().photo(all); const s = this.q.stage(); if (s?.photo) s.photo.all = all; }
  private open() {
    const s = this.q.stage(); if (!s || !this.q.ready()) return; if (!this.q.link()?.solo) return this.q.refuse(tr('Tryb fotograficzny działa tylko w grze z samymi botami'));
    this.on = true; this.still = false; this.speed = 1; this.pace = this.local().speed || 1; this.was = { ...s.goal }; const at = s.camera.position, direction = s.camera.getWorldDirection(at.clone());
    s.photo = { x: at.x, y: at.y, z: at.z, yaw: Math.atan2(-direction.x, -direction.z), pitch: Math.asin(direction.y), all: true }; this.resetMotion(); this.showMode(); this.reveal(true); this.pane.hidden = false; this.hint.hidden = false; this.root.classList.add('shooting'); shine(false); this.lockMouse();
  }
  close() {
    if (!this.on) return; this.on = false; this.unlockMouse(); this.resetMotion(); this.pane.hidden = true; this.root.classList.remove('shooting'); shine(true); const s = this.q.stage(), link = this.q.link(); if (s) { s.photo = null; Object.assign(s.goal, this.was); Object.assign(s.cam, this.was); }
    if (link?.solo) { this.local().photo(false); if (this.still) this.local().speed = this.pace; }
  }
  /** Flies on. Called once a frame. */
  frame(dt: number) {
    if (!this.on) return; const p = this.q.stage()?.photo; if (!p || !this.q.ready() || !this.q.link()?.solo) return this.close();
    const k = this.keys, by = (a: string, b: string, c = '', d = '') => Number(k.has(a) || k.has(b)) - Number(k.has(c) || k.has(d)), ahead = by('KeyW', 'ArrowUp', 'KeyS', 'ArrowDown'), side = by('KeyD', 'ArrowRight', 'KeyA', 'ArrowLeft'), up = by('KeyE', 'Space', 'KeyQ');
    const speed = 34 * this.speed * (k.has('ShiftLeft') || k.has('ShiftRight') ? 3 : 1);
    this.flight.move(p, dt, ahead, side, up, speed, W / 2 + 60, H / 2 + 60, standY);
  }
}
