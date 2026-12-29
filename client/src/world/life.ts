import * as THREE from 'three';
import { HOUSE_OF, HAMLETS, HOMES, HOUSES, OPEN, bank, dist } from '../../../shared/map.ts';
import { blocked } from '../../../shared/path.ts';
import type { P, Side } from '../../../shared/types.ts';
import { WILD, wildGeo, wildPart } from './beasts.ts';
import { crowd } from './crowd.ts';
import { Figure, type Task } from './figure.ts';
import { HOMESPUN, henParts } from './extras.ts';
import { Pelt } from './pelt.ts';
import { STEPS, footfalls, pause, singer, type Slot } from './noises.ts';
import { height } from './terrain.ts';

interface Hen { root: THREE.Group; hull: THREE.Object3D; head: THREE.Object3D; legs: THREE.Object3D[]; home: P; to: P; wait: number; v: number; step: number; peck: number; fear: number; fly?: number; side: typeof WILD; tint: number; ring: null; plain: true }

/** The cat of the granary: it sleeps on the grass by the steps, and there is always one mouse that takes the risk. */
const FURS = [['#d98a3f', '#b5692a', '#f6e6cc'], ['#4a4650', '#2f2c36', '#e8e4ea'], ['#e9e2d6', '#c9a06a', '#ffffff'], ['#8b8792', '#67636f', '#e6e2ea']];
const catBody = (c: string[]) => { const g = new Pelt(31); g.loft([[0, 0.2, -0.42, 0.1, 0.12], [0, 0.24, -0.28, 0.19, 0.2], [0, 0.24, 0, 0.18, 0.19], [0, 0.26, 0.26, 0.15, 0.18], [0, 0.32, 0.38, 0.09, 0.1]], 9, c[0], c[2]); g.swell(0.13, 0.2, -0.24, 0.16, 0.03); for (let i = 0; i < 5; i++) for (const x of [-0.13, 0, 0.13]) g.dab(c[1], x, x ? 0.38 : 0.45, -0.34 + i * 0.13, 0.055); for (const k of [-1, 1]) { g.loft([[k * 0.14, 0.2, -0.26, 0.07, 0.12], [k * 0.16, 0.06, -0.2, 0.05, 0.09], [k * 0.16, 0.03, -0.08, 0.05, 0.035]], 6, c[0]); } return g; };
/** The front paws stay on the ground while the rest of it sits up. */
const catPaws = (c: string[]) => { const g = new Pelt(35); for (const k of [-1, 1]) { g.loft([[k * 0.08, 0.4, 0, 0.045, 0.05], [k * 0.09, 0.24, 0.03, 0.06, 0.065], [k * 0.09, 0.14, 0.05, 0.048, 0.052], [k * 0.09, 0.05, 0.07, 0.05, 0.05]], 6, c[0]); g.ball(0.055, c[2], k * 0.09, 0.035, 0.11, 0); } return g; };
const catHead = (c: string[]) => { const g = new Pelt(32); g.loft([[0, 0, -0.12, 0.1, 0.1], [0, 0.03, 0.02, 0.17, 0.15], [0, 0, 0.14, 0.11, 0.1]], 8, c[0]); g.ball(0.07, c[2], 0, -0.04, 0.14, 1); g.ball(0.022, '#d87a7a', 0, 0, 0.21, 0); for (const k of [-1, 1]) { g.cone(0.06, 0.15, 4, c[1], k * 0.1, 0.18, 0, [0, 0, -k * 0.16]); g.cone(0.032, 0.09, 4, '#e8a8a0', k * 0.1, 0.17, 0.03, [0, 0, -k * 0.16]); g.ball(0.033, '#8fd060', k * 0.082, 0.055, 0.128); g.box(0.014, 0.042, 0.012, '#17141c', k * 0.09, 0.056, 0.158); for (const y of [-0.05, -0.02]) g.box(0.16, 0.007, 0.007, '#f6f2ea', k * 0.14, y, 0.15, [0, 0, k * (y + 0.03) * 6]); } return g; };
const catTail = (c: string[]) => new Pelt(33).loft([[0, 0, 0, 0.05], [0, 0.03, -0.2, 0.05], [0, 0.1, -0.38, 0.045], [0, 0.2, -0.5, 0.02]], 6, c[1]);
/** A sleeping or sitting cat, one of four coats. */
export function catParts(i: number) {
  const c = FURS[i % FURS.length], root = new THREE.Group(), hull = new THREE.Object3D(); root.add(hull); wildPart(wildGeo(`cat${i}b`, () => catBody(c)), hull);
  return { root, hull, head: wildPart(wildGeo(`cat${i}h`, () => catHead(c)), hull, 0, 0.4, 0.44), tail: wildPart(wildGeo(`cat${i}t`, () => catTail(c)), hull, 0, 0.2, -0.4), paws: wildPart(wildGeo(`cat${i}p`, () => catPaws(c)), root, 0, 0, 0.24) };
}
const mouseBody = () => { const g = new Pelt(34); g.loft([[0, 0.08, -0.14, 0.03], [0, 0.1, -0.05, 0.085], [0, 0.09, 0.08, 0.06], [0, 0.07, 0.17, 0.01]], 7, '#8d8a94', '#d8d4da'); for (const k of [-1, 1]) g.ball(0.04, '#d8a8a4', k * 0.05, 0.16, 0.06, 0); g.loft([[0, 0.06, -0.13, 0.012], [0.04, 0.04, -0.28, 0.01], [-0.02, 0.05, -0.42, 0.004]], 4, '#d8a8a4'); return g; };
interface Cat { root: THREE.Group; hull: THREE.Object3D; head: THREE.Object3D; tail: THREE.Object3D; paws: THREE.Object3D; mouse: THREE.Group; home: P; up: number; awake: number; t: number; run: number; way: number; joy: number; seed: number }

interface Villager { fig: Figure; at: P; stops: { p: P; task: Task | null; face: number }[]; i: number; stay: number; hid: boolean; hamlet: number; pace: number }
/** What a village feels now, if anything. */ export type Mood = { hamlet: number; task: Task } | null;

/**
 * Hens in the yards, and two people in every village of the realm who sweep, fetch water, chat and go home when swords are drawn.
 * They take no part in the rules, nobody can order or hurt them.
 */
export class Life {
  obstacles(spacing: import('./spacing.ts').Spacing) {
    for(const h of this.hens) if(h.root.visible) spacing.obstacle(h.root.position,.39);
    for(const c of this.cats) if(c.root.visible) spacing.obstacle(c.root.position,.54);
    for(const v of this.folk) if(v.fig.root.visible) {
      const f=v.fig;
      spacing.obstacle(f.root.position,.83,Math.sin(f.heading)*f.moving,Math.cos(f.heading)*f.moving,true);
    }
  }
  private hens: Hen[] = []; private cats: Cat[] = []; private folk: Villager[] = [];
  constructor(yards: P[][]) {
    if (!OPEN) return;
    const flock = (c: P, n: number) => { for (let i = 0; i < n; i++) {
      const { root, hull, head, legs } = henParts(i), a = i * 2.1, p = { x: c.x + Math.cos(a) * 2, z: c.z + Math.sin(a) * 2 }; root.position.set(p.x, height(p.x, p.z), p.z); root.rotation.y = a * 3;
      const h: Hen = { root, hull, head, legs, home: { ...c }, to: { ...p }, wait: Math.random() * 4, v: 0, step: 0, peck: Math.random() * 6, fear: 0, side: WILD, tint: 0, ring: null, plain: true }; crowd.people.add(h); this.hens.push(h);
    } };
    HAMLETS.forEach((h, i) => { const a = 1.1 + i; flock({ x: h.x + Math.cos(a) * 5.5, z: h.z + Math.sin(a) * 5.5 }, 3); }); HOMES.forEach((h) => flock({ x: h.x + 12, z: h.z + 4 }, 4));
    HOMES.forEach((p, i) => {
      const { root, hull, head, tail, paws } = catParts(i), home = { x: p.x + 5.5, z: p.z + 2 }, mouse = new THREE.Group();
      root.scale.setScalar(1.5); root.position.set(home.x, height(home.x, home.z), home.z); root.rotation.y = 0.7; mouse.scale.setScalar(1.4); mouse.visible = false; wildPart(wildGeo('mouse', mouseBody), mouse); for (const o of [root, mouse]) crowd.people.add({ root: o, side: WILD, tint: 0, ring: null, plain: true });
      this.cats.push({ root, hull, head, tail, paws, mouse, home, up: 0, awake: 0, t: 0, run: 8 + i * 5 + Math.random() * 14, way: 1, joy: 0, seed: i * 2.4 });
    });
    HAMLETS.forEach((h, k) => { for (let i = 0; i < 2; i++) {
      const own = HOUSES.filter((_, q) => HOUSE_OF[q] === k), home = own[(i * 2) % own.length], door = { x: home.x + Math.sin(home.rot) * 4.2, z: home.z + Math.cos(home.rot) * 4.2 }, ring = (deg: number, r: number) => { const a = (deg * Math.PI) / 180 + (k % 2) * 0.1; return { x: h.x + Math.cos(a) * r, z: h.z + Math.sin(a) * r }; }, face = (p: P, q: P) => Math.atan2(q.x - p.x, q.z - p.z);
      const pickup = (target: P | undefined) => {
        if (!target) return [];
        const a = face(target, h);
        const p = { x: target.x + Math.sin(a) * 2.7, z: target.z + Math.cos(a) * 2.7 };
        return [{ p, task: 'pickup' as const, face: face(p, target) }];
      };
      const square = ring(i ? 200 : 20, 3.2), mate = ring(i ? 20 : 200, 1.1);
      const stops = [
        { p: door, task: null, face: home.rot },
        { p: square, task: 'sweep' as const, face: i ? 1 : 4 },
        ...pickup(yards[k][0]),
        { p: mate, task: 'talk' as const, face: face(mate, h) },
        ...pickup(yards[k][1 + i]),
      ].filter(s => !blocked(s.p) && bank(s.p) > 1);
      const fig = new Figure(WILD as unknown as Side, HOMESPUN); fig.role = 'peasant'; fig.own = true; fig.masked = false; fig.kind = (k + i * 2 + 1) % 4; fig.trade = 'none'; fig.plain = true; const v: Villager = { fig, at: { ...stops[0].p }, stops, i: Math.floor(Math.random() * stops.length), stay: 0, hid: false, hamlet: k, pace: 2 + i * 0.4 }; v.at = { ...stops[v.i].p }; fig.root.position.set(v.at.x, height(v.at.x, v.at.z), v.at.z); fig.show(); this.folk.push(v);
    } });
  }
  /** Told when a hen or a cat makes itself heard, and when a hen puts a foot down. */
  onCall: ((kind: string, at: P, young?: boolean) => void) | null = null; onStep: ((kind: string, at: P, run: boolean) => void) | null = null; /** A hen pecks or flutters up. */ onNoise: ((name: Slot, kind: string, at: P) => void) | null = null;
  private quiet = 5;
  private cluck(dt: number, view: { x: number; z: number; d: number }) {
    if ((this.quiet -= dt) > 0) return; this.quiet = 2 + pause(view.d) * 1.3; if (!this.onCall) return;
    const all = [...this.hens.map((h) => ({ kind: 'hen', root: h.root })), ...this.cats.filter((c) => c.awake > 0).map((c) => ({ kind: 'cat', root: c.root }))].filter((q) => q.root.visible).map((who) => ({ who, d: dist(who.root.position, view) })), a = singer(all, '');
    if (a) this.onCall(a.kind, { x: a.root.position.x, z: a.root.position.z });
  }
  /** A touch of the hand: hens flutter off, a cat wakes up and purrs. */
  poke(p: P): { kind: 'hen' | 'cat'; x: number; z: number } | null {
    for (const c of this.cats) if (c.root.visible && dist(c.home, p) < 1.5) { c.awake = 9; c.joy = 1.8; return { kind: 'cat', ...c.home }; }
    const near = this.hens.filter((h) => h.root.visible && dist({ x: h.root.position.x, z: h.root.position.z }, p) < 1.4); if (!near.length) return null;
    for (const h of this.hens) { const q = { x: h.root.position.x, z: h.root.position.z }, d = dist(q, p); if (d > 5) continue; const a = Math.atan2(q.x - p.x, q.z - p.z) + (Math.random() - 0.5), to = { x: q.x + Math.sin(a) * 4.5, z: q.z + Math.cos(a) * 4.5 }; if (!blocked(to)) h.to = to; h.fear = 1.5; h.fly = d < 1.4 ? 0.7 : 0; if (h.fly) this.onNoise?.('flap', 'hen', q); }
    return { kind: 'hen', x: near[0].root.position.x, z: near[0].root.position.z };
  }
  near(p: P): 'hen' | 'cat' | null { return this.cats.some((c) => c.root.visible && dist(c.home, p) < 1.5) ? 'cat' : this.hens.some((h) => h.root.visible && dist({ x: h.root.position.x, z: h.root.position.z }, p) < 1.2) ? 'hen' : null; }
  private purr(c: Cat, dt: number, seen: boolean) {
    c.root.visible = seen; c.t += dt; c.awake = Math.max(0, c.awake - dt); c.joy = Math.max(0, c.joy - dt);
    // Now and then a mouse dashes from the granary to the storehouse, and the cat follows it with its eyes.
    c.run -= dt; const k = 1 + c.run / 1.5; c.mouse.visible = seen && c.run < 0; let look = 0;
    if (c.run < 0) { const x = c.home.x + c.way * (3.4 - 6.8 * (1 - k)), z = c.home.z - 0.05 + Math.sin(k * 9) * 0.12 - 0.35 * Math.sin(k * 3.14) + 1.1; c.mouse.position.set(x, height(x, z) + Math.abs(Math.sin(c.t * 30)) * 0.05, z); c.mouse.rotation.y = (-c.way * Math.PI) / 2; c.awake = Math.max(c.awake, 3); look = Math.atan2(x - c.home.x, z - c.home.z) - c.root.rotation.y; if (k <= 0) { c.run = 20 + Math.random() * 40; c.way *= -1; } }
    if (!seen) return; const awake = c.awake > 0 ? 1 : 0; c.up += (awake - c.up) * Math.min(1, dt * 5); const u = c.up, purr = c.joy > 0 ? Math.sin(c.t * 40) * 0.012 : 0;
    // Asleep it lies curled with its chin on the paws; awake it sits up.
    c.hull.rotation.set(-0.62 * u, 0, (1 - u) * 0.12); c.hull.position.y = u * 0.12 - (1 - u) * 0.07; c.hull.scale.y = 1 + (1 - u) * Math.sin(c.t * 1.6) * 0.04 + purr; c.head.rotation.set(0.62 * u + (1 - u) * 0.5 - (c.joy > 0 ? 0.3 : 0), Math.max(-1.2, Math.min(1.2, look)) * u + (1 - u) * 0.7, (1 - u) * 0.3 + (c.joy > 0 ? Math.sin(c.t * 5) * 0.2 : 0)); c.head.position.set((1 - u) * 0.1, 0.4 - (1 - u) * 0.2, 0.44);
    c.paws.scale.y = 0.3 + 0.62 * u; c.paws.position.z = 0.36 - 0.12 * u;
    c.tail.rotation.set(0.5 * u, (1 - u) * 1.5 + Math.sin(c.t * (awake ? 3 : 0.7) + c.seed) * (awake ? 0.6 : 0.15), 0);
  }
  dispose() { for (const h of this.hens) crowd.people.delete(h); for (const c of this.cats) for (const q of crowd.people) if (q.root === c.root || q.root === c.mouse) crowd.people.delete(q); for (const v of this.folk) v.fig.hide(); }
  /** `danger` tells whether swords are drawn near a village. */
  update(dt: number, people: Iterable<P>, view: { x: number; z: number; d: number }, danger: (hamlet: number) => boolean, mood: Mood = null) {
    const range = 40 + view.d * 0.9, close = view.d < 170, seen = (p: P) => close && Math.hypot(p.x - view.x, p.z - view.z) < range; let near: P[] | null = null; this.cluck(dt, view);
    for (const h of this.hens) {
      const p = h.root.position; h.root.visible = view.d < 110 && seen(p); if (!h.root.visible) continue; near ??= [...people]; const f = near.find((q) => Math.abs(q.x - p.x) < 2.2 && Math.abs(q.z - p.z) < 2.2);
      if (f && h.fear <= 0) { const a = Math.atan2(p.x - f.x, p.z - f.z) + (Math.random() - 0.5) * 1.4, q = { x: p.x + Math.sin(a) * 4, z: p.z + Math.cos(a) * 4 }; if (!blocked(q) && dist(q, h.home) < 14) { h.to = q; h.fear = 1.3; } } h.fear = Math.max(0, h.fear - dt);
      const dx = h.to.x - p.x, dz = h.to.z - p.z, d = Math.hypot(dx, dz), want = d < 0.15 ? 0 : h.fear > 0 ? 4.6 : 0.9; h.v += (want - h.v) * Math.min(1, dt * 8);
      if (d > 0.15) { let e = Math.atan2(dx, dz) - h.root.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); h.root.rotation.y += e * Math.min(1, dt * 9); const m = Math.min(d, h.v * dt * Math.max(0.15, Math.cos(e))), g = h.root.rotation.y; p.x += Math.sin(g) * m; p.z += Math.cos(g) * m; const was = h.step; h.step += m * 9; if (view.d < STEPS && footfalls(was, h.step, 2)) this.onStep?.('hen', { x: p.x, z: p.z }, h.fear > 0); } else if ((h.wait -= dt) < 0) { const a = Math.random() * 6.28, r = Math.random() * 4.5, q = { x: h.home.x + Math.cos(a) * r, z: h.home.z + Math.sin(a) * r }; if (!blocked(q)) h.to = q; h.wait = 1.5 + Math.random() * 5; }
      p.y = height(p.x, p.z); const hit = Math.floor((h.peck * 7 - 1.57) / 6.283); h.peck += dt; const on = Math.min(1, h.v), eat = on < 0.2 && Math.sin(h.peck * 0.9) > 0 ? Math.max(0, Math.sin(h.peck * 7)) : 0; if (eat > 0.5 && view.d < STEPS && Math.floor((h.peck * 7 - 1.57) / 6.283) > hit) this.onNoise?.('peck', 'hen', { x: p.x, z: p.z }); h.hull.rotation.x = eat * 0.55; h.head.rotation.x = eat * 0.8; h.head.position.z = 0.27 + Math.sin(h.step * 2) * 0.05 * on; h.legs.forEach((l, i) => { l.rotation.x = Math.sin(h.step + i * Math.PI) * 0.7 * on - eat * 0.55; }); h.hull.position.y = h.fear > 0 ? Math.abs(Math.sin(h.step)) * 0.1 : 0; if (h.fly && h.fly > 0) { h.fly -= dt; h.hull.position.y += Math.sin((1 - Math.max(0, h.fly) / 0.7) * Math.PI) * 0.75; h.hull.rotation.z = Math.sin(h.fly * 45) * 0.25; } else h.hull.rotation.z = 0;
    }
    // Keep hens from stacking on the same spot.
    for (let i = 0; i < this.hens.length; i++) {
      const a = this.hens[i]; if (!a.root.visible) continue;
      for (let j = i + 1; j < this.hens.length; j++) {
        const b = this.hens[j]; if (!b.root.visible) continue;
        const dx = a.root.position.x - b.root.position.x, dz = a.root.position.z - b.root.position.z;
        if (Math.abs(dx) > 0.75 || Math.abs(dz) > 0.75) continue;
        const d = Math.hypot(dx, dz) || 0.01;
        if (d < 0.75) {
          const push = Math.min((0.75 - d) * 0.5, dt * 1.4), nx = dx / d, nz = dz / d;
          a.root.position.x += nx * push; a.root.position.z += nz * push; a.root.position.y = height(a.root.position.x, a.root.position.z);
          b.root.position.x -= nx * push; b.root.position.z -= nz * push; b.root.position.y = height(b.root.position.x, b.root.position.z);
        }
      }
    }
    for (const c of this.cats) this.purr(c, dt, view.d < 110 && seen(c.home));
    for (const v of this.folk) {
      const f = v.fig, risk = danger(v.hamlet), home = v.stops[0], s = risk ? home : v.stops[v.i], dx = s.p.x - v.at.x, dz = s.p.z - v.at.z, d = Math.hypot(dx, dz), sp = d > 0.1 ? Math.min(risk ? 5.5 : v.pace, d * 3 + 0.5) : 0;
      if (d > 0.1) { const m = Math.min(d, sp * dt); v.at.x += (dx / d) * m; v.at.z += (dz / d) * m; f.heading = Math.atan2(dx, dz); v.stay = 5 + Math.random() * 11; f.task = null; if (v.hid && !risk) v.hid = false; }
      else { f.heading = s.face; f.task = risk ? null : mood?.hamlet === v.hamlet && v.i ? mood.task : s.task; if (risk || (v.i === 0 && v.stay > 1)) v.hid = true; else v.hid = false; if (!risk && (v.stay -= dt) < 0) v.i = (v.i + 1 + Math.floor(Math.random() * (v.stops.length - 1))) % v.stops.length; }
      f.moving = sp; f.root.visible = seen(v.at) && !v.hid; if (!f.root.visible) continue; f.root.position.set(v.at.x, height(v.at.x, v.at.z), v.at.z); f.update(dt);
    }
  }
}
