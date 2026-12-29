import { W, H } from '../../../shared/map.ts';
import { btn, el } from '../dom.ts';
import { tr } from '../lang.ts';
import { loadPrefs } from '../screens.ts';
import { Stage, type Quality } from '../world/stage.ts';
import { standY } from '../world/terrain.ts';
import { X, Z, valley } from './plan.ts';
import { town } from './town.ts';
import { life } from './life.ts';
import './tour.css';

// Camera, target, time of day, sun azimuth and altitude, vertical field of view.
const views = [
  [tr('Koronne Wzgórze'), -23, 55, 169, 1, 14.4, 39, 0.135, 216, 25, 42],
  [tr('Przy fontannie'), -6.1, 1.22, 89.3, -4.88, 1.17, 84.8, 0.22, 278, 27, 34],
  [tr('W drodze do młyna'), -76.45, 1.66, 72.3, -74.7, 1.77, 66, 0.21, 318, 27, 42],
  [tr('Na skraju sadu'), -82.6, 2.48, 125.9, -81.6, 1.9, 119.3, 0.28, 275, 19, 37],
  [tr('Wśród pól'), -79.5, 1.64, 50, -79.37, 1.69, 44, 0.16, 280, 29, 43],
  [tr('Na rozstaju'), -74.9, 1.65, 3.8, -75.5, 1.86, -3, 0.29, 281, 28, 42],
  [tr('Pod bramą'), 8.52, 8.28, 46.54, 5.86, 8.1, 42, 0.79, 315, 20, 33],
  [tr('Widok z góry'), -34, 245, 242, -6, 2, 55, 0.03, 311, 40, 47],
  [tr('Nad rzeką'), 29, 46, 221, 2, 8, 47, 0.65, 306, 25, 38],
] as const;

export async function tour(leave: () => void, canvas: HTMLCanvasElement, status: (message: string) => void) {
  const safe = new URLSearchParams(location.search).has('safe');
  const saved = loadPrefs().quality;
  const quality = safe ? 'low' : ['low','medium','high','ultra'].includes(saved) ? saved : 'medium';
  // Test the actual canvas before building the terrain. Drivers may refuse
  // MSAA or the high-performance adapter but accept the default context.
  const gl = canvas.getContext('webgl2', { powerPreference: 'high-performance', antialias: quality === 'low' && !safe })
    ?? canvas.getContext('webgl2');
  if (!gl) throw new Error('WebGL context unavailable');
  const progress = async (label: string) => {
    status(label);
    await new Promise(resolve => setTimeout(resolve, 20));
    if (gl.isContextLost()) throw new Error('WebGL context lost');
  };
  await progress(tr('Tworzenie terenu…'));
  valley();
  let elapsed = 0;
  const s = new Stage(canvas, () => elapsed, quality);
  await progress(tr('Budowanie osady…'));
  s.bare = true;
  s.setVision(null);
  s.setFort(0, 2);
  const { units, things } = town(s);
  const animate = life(things);
  await progress(tr('Przygotowywanie widoku…'));
  const keys = new Set<string>();
  const select = el('select', { 'aria-label': tr('Ujęcie') });
  views.forEach(([label], i) => select.add(new Option(`${i + 1} · ${label}`, String(i))));
  const graphics = el('select', { 'aria-label': tr('Jakość obrazu') });
  for (const [key, label] of Object.entries({ low: tr('Niska'), medium: tr('Średnia'), high: tr('Wysoka'), ultra: tr('Ultra') }))
    graphics.add(new Option(label, key));
  graphics.value = quality;
  graphics.onchange = () => {
    s.setQuality(graphics.value as Quality);
    canvas.focus();
  };
  function jump(index: number) {
    const i = (index + views.length) % views.length;
    const [, x, y, z, at, h, to, day, turn, height, fov] = views[i];
    select.selectedIndex = i;
    s.photo = { x: X + x, y, z: Z + z, yaw: Math.atan2(x - at, z - to), pitch: Math.atan2(h - y, Math.hypot(x - at, z - to)), all: true };
    s.camera.fov = fov;
    s.camera.updateProjectionMatrix();
    Object.assign(s.tune, { day, turn, height });
    s.applyTune();
    canvas.focus();
  }
  select.onchange = () => jump(select.selectedIndex);
  const panel = el(
    'div',
    { class: 'tour' },
    el(
      'div',
      {},
      btn('‹', () => jump(select.selectedIndex - 1), '', { 'aria-label': tr('Poprzednie ujęcie') }),
      select,
      btn('›', () => jump(select.selectedIndex + 1), '', { 'aria-label': tr('Następne ujęcie') }),
      graphics,
      btn(tr('Menu'), leave),
    ),
    el('small', {}, tr('WASD · Q/E wysokość · przeciągnij, by się rozejrzeć · O ukrywa panel')),
  );
  document.body.append(panel);
  canvas.tabIndex = 0;
  jump(0);
  addEventListener('resize', () => s.resize());
  addEventListener('blur', () => keys.clear());
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.target instanceof HTMLSelectElement) return;
    keys.add(e.code);
    if (e.repeat) return;
    if (e.code === 'KeyO') panel.hidden = !panel.hidden;
    if (/^Digit[1-9]$/.test(e.code)) jump(Number(e.code.slice(-1)) - 1);
    if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') jump(select.selectedIndex + (e.code === 'ArrowRight' ? 1 : -1));
  });
  canvas.onpointerdown = (e) => {
    canvas.focus();
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    const p = s.photo!;
    p.yaw -= e.movementX * 0.003;
    p.pitch = Math.max(-1.54, Math.min(1.48, p.pitch - e.movementY * 0.003));
  };
  canvas.onwheel = (e) => {
    s.camera.fov = Math.max(16, Math.min(76, s.camera.fov * Math.exp(0.001 * e.deltaY)));
    s.camera.updateProjectionMatrix();
  };
  function fly(dt: number) {
    const p = s.photo!;
    const axis = (a: string, b: string) => Number(keys.has(a)) - Number(keys.has(b));
    const ahead = axis('KeyW', 'KeyS'),
      side = axis('KeyD', 'KeyA'),
      up = axis('KeyE', 'KeyQ');
    if (!ahead && !side && !up) return;
    const v = dt * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 64 : Math.min(34, 7 + p.y * 0.6));
    const sin = Math.sin(p.yaw),
      cos = Math.cos(p.yaw),
      flat = Math.cos(p.pitch);
    const bound = (a: number, l: number) => Math.max(-l, Math.min(l, a));
    p.x = bound(p.x + v * (side * cos - ahead * sin * flat), W / 2 + 50);
    p.z = bound(p.z - v * (side * sin + ahead * cos * flat), H / 2 + 50);
    p.y = Math.max(Math.max(0, standY(p.x, p.z)) + 1.1, Math.min(320, p.y + v * (up + ahead * Math.sin(p.pitch))));
  }
  let then = performance.now();
  function frame(now: number) {
    if (gl!.isContextLost()) return;
    const dt = Math.max(0, Math.min(0.08, (now - then) / 1000));
    then = now;
    elapsed += dt;
    fly(dt);
    s.update(dt, true);
    for (const unit of units) unit.update(dt);
    animate(dt);
    s.render();
    requestAnimationFrame(frame);
  }
  frame(then);
}
