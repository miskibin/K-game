import * as THREE from 'three';
import { CASTLES, FIELDS, HAMLETS, HOMES, HOUSES, HOUSE_OF, OPEN, CASTLE_SCALE, bank, biomeAt, roadDist } from '../../../shared/map.ts';
import { blocked, findPath, nearestFree } from '../../../shared/path.ts';
import type { P } from '../../../shared/types.ts';
import { wildGeo as geo } from './beasts.ts';
import { Bird } from './birds.ts';
import { gustAt, type Breeze } from './breeze.ts';
import type { Dogs, Lodger } from './dachshund.ts';
import { WATER } from './details.ts';
import type { Effects } from './effects.ts';
import { Extra, G, Hen, Links, Prop, Sheep, Washing, angle, roomy, type Walker } from './extras.ts';
import type { Task } from './figure.ts';
import { U } from './geo.ts';
import type { Mood } from './life.ts';
import type { Woods } from './nature.ts';
import { height } from './terrain.ts';

/*
 * Small scenes to be spotted by those who look: at most one at a time, rarely, never during a fight, and only as a picture.
 * Nothing here is known to the rules, and nothing asks for more than what the player sees anyway.
 */

/** Seconds before the first joke, and between two of them. */
const FIRST = [45, 80], REST = [150, 250], CLOSE = 105;
type Beat = Generator<void, void, number>;
export type Noise = 'bark' | 'bonk' | 'splash' | 'flap' | 'thud' | 'rustle' | 'sheep';
/** A knight who has nothing to do, lent for a run. `shift` moves his picture, never him. */
export interface Loan { at: P; free: () => boolean; shift: (d: P | null) => void }
/** What the scenes need to know about the match. All of it is on the screen already. */
export interface World { dogs: Dogs; woods: Woods; fx: Effects; breeze: Breeze; fires: P[]; clutter: { x: number; z: number; r: number }[]; standing: (house: number) => boolean; built: (p: P, r?: number) => boolean; folk: () => Iterable<P>; cursor: () => P | null; knight: () => Loan | null; noise: (n: Noise, at: P) => void }

const TAU = Math.PI * 2, gap = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z), rnd = (a: number, b: number) => a + Math.random() * (b - a), go = (p: P, a: number, d: number): P => ({ x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d }), mix = (a: P, b: P, k: number): P => ({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });
const v3 = new THREE.Vector3();
/** In front of the door of a house. */
const doorOf = (i: number): P => { const h = HOUSES[i], x = -h.w * 0.31, z = h.d / 2 + 1.5, c = Math.cos(h.rot), s = Math.sin(h.rot); return nearestFree({ x: h.x + c * x + s * z, z: h.z - s * x + c * z }); };
/** A place `d` metres in front of the gate: the arch of a castle, or the door of a keep. */
const gateOf = (s: number, d: number): P => { const c = CASTLES[s]; let f = 9.7 * CASTLE_SCALE + 1.5; if (OPEN) { f = 12; while (f > 2 && !blocked(go(c, c.rot, f - 0.5))) f -= 0.5; } return go(c, c.rot, f + d); };

/** One scene that runs: who plays in it, and what has to be put back afterwards. */
class Act {
  crew: { w: Walker; door: P | null }[] = []; props: Prop[] = []; dogs: { a: Lodger; y: number }[] = []; frame: ((dt: number) => void)[] = []; undo: (() => void)[] = []; spot: P; private beat!: Beat; w: World; mood: Mood = null;
  constructor(w: World, spot: P) { this.w = w; this.spot = spot; }
  start(b: Beat) { this.beat = b; this.beat.next(0); return this; }
  person(at: P, kind = Math.floor(Math.random() * 4)) { const e = new Extra(at, kind); this.crew.push({ w: e, door: { ...at } }); return e; }
  hen(at: P, kind = 1, big = 1.5) { const e = new Hen(at, kind, big); this.crew.push({ w: e, door: { ...at } }); return e; }
  prop(at: P | null, y = 0) { const p = new Prop(at, y); this.props.push(p); return p; }
  links(n: number, at: P) { const l = new Links(n, at); this.props.push(l.prop); return l; }
  /** Borrows a dachshund from its usual life. */
  dog(a: Lodger) { a.busy = true; const q = { a, y: 0 }; a.pet.stay(); a.pet.trick = 'stand'; a.pet.look = null; this.dogs.push(q); return q; }
  /** Moves everybody and plays on. False once the scene is over. */
  step(dt: number) { for (const { w } of this.crew) w.step(dt); for (const d of this.dogs) d.a.pet.step(dt, d.y); for (const f of this.frame) f(dt); for (const p of this.props) p.step(dt); return !this.beat.next(dt).done; }
  /** Dogs go back to their own ways, the others are handed over to walk off. */
  end() { for (const { a } of this.dogs) { a.busy = false; a.pet.mouth.clear(); a.pet.stay(); a.pet.look = null; a.pet.trick = 'stand'; a.wait = 2; } for (const f of this.undo) f(); this.dogs = []; }
}
function* wait(sec: number, each?: (t: number, dt: number) => void): Beat { let t = 0; while (t < sec) { const dt = yield; t += dt; each?.(t, dt); } }
function* until(f: () => boolean, most = 14): Beat { let t = 0; while (t < most && !f()) t += yield; }
function* walk(w: Walker, p: P, speed: number, most = 16): Beat { w.go(p, speed); yield* until(() => w.far < 0.2, most); }
function* home(...all: { e: Extra; door: P; speed?: number }[]): Beat { for (const q of all) { q.e.do(null); q.e.go(q.door, q.speed ?? 2.2); } let t = 0; while (t < 22 && all.some((q) => q.e.here)) { t += yield; for (const q of all) if (q.e.far < 0.3) q.e.here = 0; } yield* wait(0.5); }

type Find = (d: Scenes) => { spot: P; play: (a: Act) => Beat } | null;
/** Every joke looks for its own stage in the picture, and gives up when there is none. */
const JOKES: Record<string, Find> = {
  // A dachshund steals a string of sausages longer than itself.
  sausage: (d) => {
    const a = d.lodger(); if (!a) return null; const fire = d.w.fires.filter((f) => gap(f, a.pet.at) < 26 && d.inView(f)).sort((p, q) => gap(p, a.pet.at) - gap(q, a.pet.at))[0]; if (!fire) return null; const door = d.door(fire, 46); if (!door) return null;
    const far = 3.1, side = [0.3, -0.3, 0.9, -0.9, 1.6, -1.6, 2.3, -2.3].find((k) => [[k, far], [k + 0.42, far + 0.6], [k + 0.42, far + 2]].every(([a, r]) => { const p = go(fire, a, r); return !blocked(p) && !d.w.built(p, 0) && d.lonely(p, 1.5); })); if (side === undefined) return null; const seat = go(fire, side, far), lay = go(fire, side + 0.42, far + 0.6);
    const flee = Array.from({ length: 16 }, (_, k) => go(fire, k * 0.3927, 15)).filter((p) => bank(p) > 1.5 && d.open(lay, p)).sort((p, q) => gap(q, door) - gap(p, door))[0]; if (!flee || !d.open(a.pet.at, lay, 0)) return null;
    return { spot: fire, play: function* (s) {
      const e = s.person(door), dog = s.dog(a), p = a.pet; e.go(seat, 2.4); yield* walk(p, go(lay, side + 0.8, 5.5), 1.9); p.trick = 'sit'; p.look = angle(p.at, seat); yield* until(() => e.far < 0.2); e.do('pickup', angle(seat, lay)); yield* wait(0.7); const chain = s.links(9, lay); let head: THREE.Vector3 | null = null; s.frame.push((dt) => { chain.step(dt, head); }); yield* wait(0.9); e.do('sit', angle(seat, fire));
      // It cannot take its eyes off them, and comes closer whenever the peasant looks away.
      p.look = angle(p.at, lay); yield* wait(1.6); p.look = null; yield* walk(p, go(lay, side + 0.8, 3.4), 0.9); p.trick = 'stand'; p.look = angle(p.at, seat); yield* wait(1.1); p.look = null; const bite = go(lay, side + 0.8, 1.25); yield* walk(p, bite, 0.8); p.heading = angle(p.at, lay); p.trick = 'sniff'; yield* wait(0.9);
      p.trick = 'tug'; head = new THREE.Vector3(); const hold = () => { p.mouth.updateWorldMatrix(true, false); head!.setFromMatrixPosition(p.mouth.matrixWorld); }; hold(); s.frame.unshift(hold); yield* wait(0.8); s.w.noise('bark', p.at); p.trick = 'stand'; p.go(flee, 5.6); yield* wait(0.45); e.do(null); e.hop = 1; e.fig.heading = angle(e.at, p.at); yield* wait(0.4);
      e.go(mix(e.at, flee, 0.5), 4.3); yield* until(() => e.far < 0.4, 1.9); e.stay(); e.do('shake', angle(e.at, flee)); yield* wait(2.4); e.do('shrug'); yield* wait(1.7); e.do(null); e.go(door, 1.7); yield* until(() => p.far < 0.3, 6);
      // Far enough. One after another.
      p.trick = 'lie'; for (let i = chain.at.length - 1; i > 0; i--) { yield* wait(0.55); chain.prop.root.children[i].visible = false; } p.trick = 'sit'; yield* wait(0.5); chain.prop.root.children[0].visible = false; p.trick = 'belly'; yield* wait(3.4); p.trick = 'shake'; yield* wait(0.8); void dog; yield* until(() => e.far < 0.3, 12); e.here = 0; yield* wait(0.4);
    } };
  },
  // The stick is wider than the gate. Twice.
  stick: (d) => {
    const a = d.lodger(); if (!a) return null; const c = CASTLES[a.side], gate = gateOf(a.side, 0); if (!d.inView(gate)) return null; const from = gateOf(a.side, 6), stop = gateOf(a.side, 1.4); if (d.w.built(from, 2) || d.w.built(stop, 2) || !d.open(from, stop, 0)) return null; const off = go(from, c.rot + 1.2, 6);
    return { spot: gate, play: function* (s) {
      const dog = s.dog(a), p = a.pet; yield* walk(p, from, 2.6); p.heading = c.rot + Math.PI; p.trick = 'sniff'; yield* wait(0.8); const stick = new THREE.Object3D(); stick.userData.geo = geo('stick', G.stick); s.undo.push(() => { stick.removeFromParent(); }); stick.scale.setScalar(1.25); p.mouth.add(stick); p.trick = 'stand'; yield* wait(0.7);
      const bump = function* (speed: number): Beat { yield* walk(p, stop, speed, 6); s.w.noise('bonk', p.at); for (const k of [-1, 1]) { const q = go(gateOf(a.side, 0.3), c.rot + Math.PI / 2, k * 2.7); s.w.fx.puff(q.x, q.z, 0.3, 0.3, 2, 0.5, 0.5); } p.stay(); const b = { ...p.at }; yield* wait(0.32, (t) => { const k = Math.sin((t / 0.32) * Math.PI * 0.5) * 0.55; p.at = go(b, c.rot, k); p.to = { ...p.at }; dog.y = Math.sin((t / 0.32) * Math.PI) * 0.12; }); dog.y = 0; };
      const back = function* (m: number): Beat { const b = { ...p.at }; yield* wait(m / 1.1, (t) => { p.at = go(b, c.rot, Math.min(m, t * 1.1)); p.to = { ...p.at }; dog.y = Math.abs(Math.sin(t * 9)) * 0.05; }); dog.y = 0; };
      yield* bump(1.8); p.trick = 'stand'; yield* wait(1.1); yield* back(2); p.look = c.rot + Math.PI + 1; yield* wait(0.8); p.look = c.rot + Math.PI - 1; yield* wait(0.8); p.look = null; yield* bump(4.4); p.trick = 'sit'; yield* wait(1.6);
      // Enough. The stick stays where it fell.
      stick.updateWorldMatrix(true, false); stick.getWorldPosition(v3); const lie = s.prop(null); lie.root.position.set(v3.x, height(v3.x, v3.z) + 0.1, v3.z); lie.root.rotation.y = p.root.rotation.y; lie.full = 1.25 * p.size; lie.add('stick', G.stick); for (let i = 0; i < 9; i++) lie.step(0.2); stick.removeFromParent(); s.w.noise('thud', p.at); p.trick = 'stand'; p.look = c.rot + Math.PI; yield* wait(1.2); p.look = null; yield* walk(p, off, 1.7, 7); p.trick = 'sulk'; yield* wait(3); yield* wait(5);
    } };
  },
  // Digs up a bone, has a good look at it, and buries it in the very same hole.
  dig: (d) => {
    const a = d.lodger(); if (!a) return null; const at = Array.from({ length: 12 }, () => go(a.pet.at, Math.random() * TAU, rnd(2.5, 6))).find((p) => roomy(p, 1.4) && roadDist(p) > 2.5 && !d.w.built(p, 1) && d.open(a.pet.at, p, 0) && d.inView(p)); if (!at) return null;
    return { spot: at, play: function* (s) {
      const dog = s.dog(a), p = a.pet, way = angle(p.at, at), hole = go(at, way, 1.05); yield* walk(p, at, 1.9); p.heading = way; p.trick = 'sniff'; yield* wait(1.4); const heap = s.prop(hole, -0.05); heap.add('mound', G.mound); heap.full = 0.1; const throwUp = (n: number) => { let k = 0; return (t: number) => { if (t > k) { k = t + 0.16; const q = go(p.at, way + Math.PI, 0.7); s.w.fx.burst(q.x, q.z, '#7a5c40', n, 3.4); if (Math.random() < 0.3) s.w.noise('rustle', q); } }; };
      let fly = throwUp(3); p.trick = 'dig'; yield* wait(4.2, (t) => { fly(t); heap.full = Math.min(1.1, 0.1 + t * 0.32); const k = Math.min(1, t / 2.4); dog.y = -0.3 * k; p.root.rotation.x = 0; const b = go(at, way, 0.42 * k); p.at = b; p.to = { ...b }; });
      const bone = new THREE.Object3D(); bone.userData.geo = geo('bone', G.bone); bone.scale.setScalar(1.15); s.undo.push(() => bone.removeFromParent()); p.mouth.add(bone); yield* wait(0.35, (t) => { dog.y = -0.3 * (1 - t / 0.35); p.at = go(at, way, 0.42 * (1 - t / 0.35)); p.to = { ...p.at }; }); dog.y = 0; p.trick = 'sit'; s.w.noise('bark', p.at); yield* wait(0.9); p.look = way + 0.8; yield* wait(1); p.look = way - 0.8; yield* wait(1); p.look = null; yield* wait(0.5);
      fly = throwUp(2); p.trick = 'dig'; yield* wait(0.8, fly); bone.removeFromParent(); yield* wait(1.3, (t) => { fly(t); heap.full = 1.1 - t * 0.35; }); p.trick = 'sniff'; yield* wait(0.9); p.trick = 'shake'; yield* wait(0.9); p.trick = 'stand'; yield* walk(p, go(at, way + 2.4, 4), 1.9, 5); p.trick = 'sit'; p.look = angle(p.at, hole); yield* wait(7);
    } };
  },
  // The castle is defended with great courage, up to the moment when the hen takes a step forward.
  guard: (d) => {
    const a = d.lodger(); if (!a) return null; const door = d.door(a.pet.at, 40); if (!door || gap(door, a.pet.at) < 5) return null; const at = { ...a.pet.at }, way = angle(at, door), front = go(at, way, 4.2), off = Array.from({ length: 8 }, (_, k) => go(at, way + Math.PI + (k - 3.5) * 0.35, 13)).find((p) => d.open(at, p) && bank(p) > 1.5); if (!off || !d.open(door, front)) return null;
    return { spot: at, play: function* (s) {
      s.dog(a); const p = a.pet, h = s.hen(door, 1, 1.6), say = () => s.w.noise('bark', p.at); p.look = way; yield* walk(h, front, 2.6, 18); p.look = null; p.heading = way; yield* wait(0.5); p.trick = 'bark'; say(); for (let i = 0; i < 3; i++) { yield* wait(0.65); p.go(go(p.at, way, 0.28), 3); if (i === 1) say(); } yield* wait(0.9); say(); yield* wait(0.8);
      h.heading = way + Math.PI; h.rage = 1; yield* wait(0.7); p.trick = 'stand'; h.go(go(h.at, way + Math.PI, 0.75), 2.4); yield* wait(0.9); p.go(go(p.at, way + Math.PI, 0.05), 1); p.heading = way; p.trick = 'cower'; h.go(go(h.at, way + Math.PI, 0.6), 2.4); h.peck = 1; yield* wait(0.9);
      // It has just remembered something very important on the other side.
      p.trick = 'stand'; p.look = way + 1.1; yield* wait(0.8); p.look = way - 1.1; yield* wait(0.7); p.look = null; p.go(off, 5.6); yield* wait(1.2); h.peck = 1; yield* wait(0.6); h.rage = 0; yield* wait(1.4); h.go(door, 1.6); yield* until(() => p.far < 0.3, 5); p.trick = 'sit'; yield* until(() => h.far < 0.3, 24); h.here = 0; yield* wait(0.4);
    } };
  },
  // He, she with her nose at his tail, and two hens who did not want to be left out.
  train: (d) => {
    const a = d.lodger(), b = a && d.w.dogs.all.find((q) => q.side === a.side && q !== a); if (!a || !b || b.busy || b.belly > 0 || b.wants > 0) return null; const lead = a.kind === 'jamnik' ? a : b, next = lead === a ? b : a, c = { ...lead.home }, door = d.door(c, 46); if (!door) return null; const r = [6.5, 5.2, 8].find((r) => Array.from({ length: 16 }, (_, k) => go(c, k * 0.3927, r)).every((p) => !blocked(p) && bank(p) > 1 && !d.w.built(p, 0.5))); if (!r || !d.inView(c)) return null;
    return { spot: c, play: function* (s) {
      s.dog(lead); s.dog(next); const p = lead.pet, q = next.pet; let at = angle(c, p.at); const hens = [s.hen(door, 0, 1.35), s.hen(go(door, 1, 0.6), 1, 1.35)], trail: P[] = [], behind = (m: number) => { let left = m; for (let i = trail.length - 1; i > 0; i--) { const l = gap(trail[i], trail[i - 1]); if (l >= left) return mix(trail[i], trail[i - 1], left / l); left -= l; } return null; };
      yield* walk(p, go(c, at, r), 1.9, 5); let end = at + TAU * 1.6, sum = 0; const long = 1.95 * p.size;
      while (at < end) { const dt = yield; sum += dt; at += (dt * 1.75) / r; p.go(go(c, at + 0.12, r), 2.1); const l = trail[trail.length - 1]; if (!l || gap(l, p.at) > 0.12) trail.push({ ...p.at }); if (trail.length > 200) trail.shift(); [q, ...hens].forEach((w, i) => { const g = behind(long + (i ? 0.75 + i * 1.05 : 0)); if (g) w.go(g, gap(w.at, g) > 1.5 ? 4.6 : 2.6); }); if (sum > 40) end = at; }
      p.stay(); p.trick = 'sit'; yield* wait(0.5); q.stay(); q.trick = 'sit'; for (const h of hens) h.stay(); yield* wait(1.6); hens.forEach((h) => h.go(door, 2.2)); yield* until(() => hens.every((h) => h.far < 0.3), 24); hens.forEach((h) => { h.here = 0; }); yield* wait(0.4);
    } };
  },
  // A king who stands still for long becomes furniture.
  throne: (d) => {
    if (!OPEN) return null; const a = d.lodger((q) => d.still[q.side] > 14); if (!a) return null; const king = d.w.dogs.master(a.side) as (P & { fig?: { root: THREE.Group } }) | null; if (!king?.fig || !d.inView(king)) return null; const rot = king.fig.root.rotation.y, seat = go(king, rot + Math.PI, 1.02), wait0 = { x: king.x, z: king.z }; if (blocked(seat) || !d.open(a.pet.at, seat, 0)) return null;
    return { spot: seat, play: function* (s) {
      const dog = s.dog(a), p = a.pet, moved = () => { const k = s.w.dogs.master(a.side); return !k || gap(k, wait0) > 0.5; }; yield* walk(p, go(seat, rot + Math.PI, 1.6), 1.9); p.trick = 'sniff'; yield* wait(0.9); if (moved()) return; yield* walk(p, go(seat, rot + Math.PI + 0.9, 0.5), 0.9, 4); const from = { ...p.at }; p.heading = rot + Math.PI / 2; yield* wait(0.5);
      // Round once, then down on the hem.
      yield* wait(1.1, (t) => { p.heading = rot + Math.PI / 2 + (t / 1.1) * TAU; }); p.heading = rot + Math.PI / 2; yield* wait(0.35, (t) => { const k = Math.min(1, t / 0.35); p.at = mix(from, seat, k); p.to = { ...p.at }; dog.y = Math.sin(k * Math.PI) * 0.22 + 0.1 * k; }); dog.y = 0.1; p.trick = 'lie'; yield* wait(2.6); let t = 0; p.trick = 'sleep'; while (t < 55 && !moved()) t += yield;
      if (t >= 55) { p.trick = 'stand'; yield* wait(0.4, (k) => { dog.y = 0.1 * (1 - k / 0.4); }); dog.y = 0; p.trick = 'shake'; yield* wait(0.8); return; }
      // The cloak leaves without it.
      p.trick = 'belly'; const k0 = s.w.dogs.master(a.side), drag = k0 ? angle(p.at, k0) : rot, b = { ...p.at }; yield* wait(0.5, (k) => { p.at = go(b, drag, Math.sin(Math.min(1, k / 0.5) * 1.57) * 0.8); p.to = { ...p.at }; dog.y = 0.1 * (1 - k / 0.5); }); dog.y = 0; p.trick = 'sit'; yield* wait(3.2, () => { const k = s.w.dogs.master(a.side); if (k) { p.look = angle(p.at, k); } }); p.trick = 'sulk'; yield* wait(1.6);
    } };
  },
  // The knight takes a beating from a hen. His orders stand, and so does he, as far as the rules go.
  hen: (d) => {
    const l = d.w.knight(); if (!l || !d.inView(l.at)) return null; const at = { ...l.at }, r = 3.6, turn = Array.from({ length: 8 }, (_, k) => k * 0.785).find((k) => { const c = go(at, k, r); return Array.from({ length: 14 }, (_, i) => go(c, i * 0.449, r)).every((p) => !blocked(p) && bank(p) > 1 && !d.w.built(p, 0.6)); }), door = d.door(at, 60); if (turn === undefined || !door || !d.open(door, at, 0)) return null;
    return { spot: at, play: function* (s) {
      const c = go(at, turn, r), h = s.hen(door, 1, 1.6); s.undo.push(() => l.shift(null)); yield* walk(h, go(at, angle(at, door), 1.5), 3, 26); if (!l.free()) return; h.heading = angle(h.at, at); yield* wait(0.8); h.rage = 1; yield* wait(0.6); h.go(go(at, angle(at, h.at), 0.75), 3); yield* wait(0.3); h.peck = 1; s.w.noise('thud', at); yield* wait(0.3); let a = turn + Math.PI, t = 0, v = 0, bite = 0.6;
      while (t < 9.5 && l.free()) { const dt = yield; t += dt; v += ((t > 8.6 ? 0 : 3.9) - v) * Math.min(1, dt * 5); a += (dt * v) / r; const k = go(c, a, r); l.shift({ x: k.x - at.x, z: k.z - at.z }); h.go(go(c, a - 0.36, r), 5); if ((bite -= dt) < 0) { bite = 0.75; h.peck = 1; } }
      // He gets back to his place, and hopes that nobody has seen it.
      l.shift(null); h.stay(); yield* wait(0.9); h.rage = 0; yield* wait(1); h.go(door, 1.8); yield* until(() => h.far < 0.3, 26); h.here = 0; yield* wait(0.4);
    } };
  },
  // Up on the roof. It stares. It is gone.
  sheep: (d) => {
    const i = d.houses().filter((k) => !HOUSES[k].mill && biomeAt(HOUSES[k]) !== 'swamp')[0]; if (i === undefined) return null; const h = HOUSES[i], thatch = h.kind === 3, y = height(h.x, h.z) - 0.1 + 3.9 + h.d * (thatch ? 0.7 : 0.64) + 0.12, x = -h.w * 0.2, back = Math.cos(h.rot) > 0 ? -1 : 1;
    return { spot: h, play: function* (s) {
      const q = new Sheep(); s.undo.push(() => q.hide()); const c = Math.cos(h.rot), n = Math.sin(h.rot); let up = 0, stare = 0, goal = 0; const side = back > 0 ? h.rot + Math.PI / 2 : h.rot - Math.PI / 2, rot = Math.cos(side) > Math.cos(side + Math.PI) ? side : side + Math.PI; s.frame.push((dt) => { up += (goal - up) * Math.min(1, dt * (goal ? 5 : 11)); const z = back * (1 - up) * 1.5; q.pose(dt, h.x + c * x + n * z, y + Math.sin(Math.min(1, up) * Math.PI) * 0.35, h.z - n * x + c * z, rot, up, stare); }); goal = 1; yield* wait(1.2); s.w.noise('sheep', h);
      yield* wait(2.4); const cam = -Math.atan2(Math.sin(rot), Math.cos(rot)), want = Math.max(-1.1, Math.min(1.1, cam)); yield* wait(0.7, (t) => { stare = (want / 0.9) * Math.min(1, t / 0.7); }); yield* wait(4.5); goal = 0; yield* wait(0.8); yield* wait(1.5);
    } };
  },
  // Three people know the way.
  council: (d) => {
    const k = d.hamlet(); if (k < 0) return null; const doors = d.doors(k); if (doors.length < 3) return null; const h = HAMLETS[k], c = [[-4.4, 0.2], [4.4, 0.2], [0.4, 4.4], [-3, 4], [3, 4], [0.4, -4.2]].map(([x, z]) => ({ x: h.x + x, z: h.z + z })).find((p) => roomy(p, 1.9) && d.bare(p, 1.2) && d.shown(p)); if (!c) return null;
    return { spot: c, play: function* (s) {
      const all = [0, 1, 2].map((i) => ({ e: s.person(doors[i % doors.length], i + k), door: doors[i % doors.length] })), at = [0, 1, 2].map((i) => go(c, i * 2.094 + 0.5, 1.45)); all.forEach((q, i) => q.e.go(at[i], 2.1)); yield* until(() => all.every((q) => q.e.far < 0.2), 22); const [A, B, C] = all.map((q) => q.e), face = () => all.forEach((q) => { q.e.fig.heading = angle(q.e.at, c); }); face();
      for (let i = 0; i < 3; i++) { [A, B, C].forEach((e, j) => e.do(j === i ? 'talk' : null)); yield* wait(1.9); } A.do('point', -1.75); yield* wait(1.3); B.do('point', 1.75); yield* wait(1.4); A.do('talk', angle(A.at, B.at)); B.do('shrug', angle(B.at, A.at)); yield* wait(1.6); A.do('point', -1.75); B.do('point', 1.75); yield* wait(1.7);
      // And there is always a third one.
      C.do('point', 3.05); yield* wait(1.1); A.do(null, angle(A.at, C.at)); B.do(null, angle(B.at, C.at)); yield* wait(1.4); A.do('shrug'); yield* wait(0.4); B.do('shrug'); yield* wait(1.5); C.do('shrug', angle(C.at, c)); yield* wait(1.5); face(); all.forEach((q) => q.e.do('talk')); yield* wait(2.4); yield* home(...all);
    } };
  },
  // A raven finds the best seat on the field.
  scarecrow: (d) => { const q = d.crows.find((c) => !c.sat && c.prop.here && d.inView(c.at)); if (!q) return null; return { spot: q.at, play: function* (s) {
    const b = q.bird, r = b.root, to = q.top, a = Math.random() * TAU, from = new THREE.Vector3(to.x + Math.cos(a) * 34, to.y + 17, to.z - 24); q.sat = true; r.visible = true; let last = from.y; s.frame.push(() => { r.visible = true; }); yield* wait(4.4, (t, dt) => { const k = Math.min(1, t / 4.4), e = 1 - (1 - k) ** 2; r.position.lerpVectors(from, to, e); r.position.y += Math.sin(k * Math.PI) * 2.4; r.rotation.y = Math.atan2(to.x - from.x, to.z - from.z); b.fly(dt, (r.position.y - last) / Math.max(dt, 0.001)); last = r.position.y; }); r.position.copy(to); s.w.noise('flap', q.at); r.rotation.y = 0.3; yield* wait(4, (_, dt) => b.sit(dt, d.now));
  } }; },
  // A gust takes a shirt from the line, and the housewife has to run.
  laundry: (d) => { const q = d.lines.find((l) => l.whole && l.prop.here && d.inView(l.at) && gustAt(l.at.x, l.at.z) > 0.45); if (!q) return null; const door = d.door(q.at, 26); if (!door) return null; const g = U.uGust.value, a = Math.atan2(g.x, g.y); const hops = [9, 13.5, 17].map((m, i) => go(q.at, a + (i - 1) * 0.12, m)); if (hops.some((p) => blocked(p) || bank(p) < 1.5 || d.w.built(p, 1)) || !d.open(door, hops[2], 0)) return null;
    return { spot: hops[0], play: function* (s) {
      const shirt = s.prop(null), body = shirt.add('wshirt', G.shirt, 0, 0.5, 0), e = s.person(door, 1), pos = shirt.root.position; q.whole = false; s.undo.push(() => { q.whole = true; }); q.cloth[1].getWorldPosition(pos); for (let i = 0; i < 9; i++) shirt.step(0.2); s.w.noise('flap', q.at); let spin = 0;
      const fly = function* (to: P, sec: number, up: number): Beat { const f = pos.clone(), y = height(to.x, to.z) + 0.3; yield* wait(sec, (t) => { const k = Math.min(1, t / sec); pos.set(f.x + (to.x - f.x) * k + Math.sin(k * 9) * 0.35, f.y + (y - f.y) * k * k + Math.sin(k * Math.PI) * up, f.z + (to.z - f.z) * k); spin += 0.07 * (1 - k * 0.6); body.rotation.set(Math.sin(spin * 1.4) * 1.2 * (1 - k) - 1.5 * k, 0, Math.sin(spin) * 0.8 * (1 - k)); shirt.root.rotation.y = a + Math.sin(spin * 0.7) * 1.1 * (1 - k * 0.5); body.position.y = 0.5 * (1 - k); }); };
      e.go(go(hops[0], a + Math.PI, 0.9), 4.7); yield* fly(hops[0], 2.3, 1.4); yield* until(() => e.far < 0.7, 9); e.do('reach', a); yield* wait(0.25); e.go(go(hops[1], a + Math.PI, 0.8), 4.2); yield* fly(hops[1], 0.95, 1.5); yield* until(() => e.far < 0.5, 5); e.do('reach', a); yield* wait(0.3); e.go(go(hops[2], a + Math.PI, 0.7), 4.2); yield* fly(hops[2], 0.8, 1); yield* until(() => e.far < 0.2, 5); e.hop = 0.7;
      // Got it. Now all the way back to the line.
      e.do('pickup', a); yield* wait(0.85); e.do(null); const held = new THREE.Object3D(); held.userData.geo = geo('wshirt', G.shirt); held.scale.set(0.8, 0.75, 1.4); e.fig.hold(held); shirt.here = 0; yield* wait(0.8); yield* walk(e, go(q.at, q.rot, 0.9), 2.3, 16); e.do('reach', q.rot + Math.PI); yield* wait(1.5); e.fig.hold(null); q.whole = true; yield* wait(0.8); e.do('tut'); yield* wait(1.6); yield* home({ e, door });
    } }; },
};

/** Within `pad` of the walls of a house: `blocked` lets people come closer to them than a sheet in the wind may. */
const indoors = (p: P, pad: number) => HOUSES.some((h) => { const x = p.x - h.x, z = p.z - h.z, c = Math.cos(h.rot), s = Math.sin(h.rot); return Math.abs(x * c - z * s) < h.w / 2 + pad && Math.abs(x * s + z * c) < h.d / 2 + pad; });

interface Napper { e: Extra; tree: number; at: P; rot: number; state: 'nap' | 'work' | 'yawn'; t: number; zeds: Prop[] }
interface Angler { e: Extra; at: P; rot: number; t: number; state: 'wait' | 'bite' | 'pull' | 'look' | 'throw'; line: Prop; float: Prop; stool: Prop; bucket: Prop; catch: Prop; what: THREE.Object3D[]; pole: P; n: number; boot: boolean }
interface Crow { at: P; prop: Prop; bird: Bird; top: THREE.Vector3; sat: boolean }
export class Scenes {
  w: World; view = { x: 0, z: 0, d: 120 }; still: number[] = []; private at: P[] = []; private act: { a: Act; id: string } | null = null; private off: { w: Walker; door: P | null; t: number }[] = []; private fading: { p: Prop; t: number }[] = []; private due = rnd(FIRST[0], FIRST[1]); private seek = 0; private seen = new Map<string, number>(); private t = 0;
  private nappers: Napper[] = []; private anglers: Angler[] = []; crows: Crow[] = []; lines: Washing[] = []; private village: { owner: number; turns: number; hot: number; hits: number; joy: number; care: number }[] = [];
  constructor(w: World) { this.w = w; this.settle(); this.clear(); }

  // ---------- what a scene may ask ----------
  inView(p: P) { return Math.hypot((p.x - this.view.x) * 0.72, p.z - this.view.z) < 7 + this.view.d * 0.3; }
  /** A dachshund with nothing better to do, close to the middle of the picture. */
  lodger(ok: (a: Lodger) => boolean = () => true) { return this.w.dogs.all.filter((a) => !a.busy && a.belly <= 0 && a.wants <= 0 && !this.w.dogs.alarm(a.side) && this.inView(a.pet.at) && ok(a)).sort((a, b) => gap(a.pet.at, this.view) - gap(b.pet.at, this.view))[0] ?? null; }
  houses() { return HOUSES.map((_, i) => i).filter((i) => this.w.standing(i) && this.inView(HOUSES[i])).sort((a, b) => gap(HOUSES[a], this.view) - gap(HOUSES[b], this.view)); }
  hamlet() { return HAMLETS.map((_, i) => i).filter((i) => this.inView(HAMLETS[i]) && !this.danger(i)).sort((a, b) => gap(HAMLETS[a], this.view) - gap(HAMLETS[b], this.view))[0] ?? -1; }
  doors(k: number) { return HOUSES.map((_, i) => i).filter((i) => HOUSE_OF[i] === k && this.w.standing(i)).map(doorOf).filter((p) => gap(p, HAMLETS[k]) < 24); }
  /** The closest door that somebody can come out of: a house or the gate of a castle. */
  door(p: P, far: number) { const all = [...HOUSES.map((_, i) => i).filter((i) => this.w.standing(i) && gap(HOUSES[i], p) < far).map(doorOf), ...CASTLES.map((_, s) => nearestFree(gateOf(s, 0.3)))]; return all.filter((q) => gap(q, p) < far && gap(q, p) > 2 && this.open(q, p, 0)).sort((a, b) => gap(a, p) - gap(b, p))[0] ?? null; }
  /** Can somebody walk there without passing through what the players have built? */
  open(a: P, b: P, r = 0.6) { if (blocked(b)) return false; const w = [a, ...findPath(a, b)]; for (let i = 1; i < w.length; i++) { const n = Math.ceil(gap(w[i - 1], w[i]) / 1.6); for (let k = 0; k <= n; k++) if (this.w.built(mix(w[i - 1], w[i], k / Math.max(1, n)), r)) return false; } return w.length < 14; }
  /** Neither a tree nor a house between it and the camera in the south. `but` is a tree that may stand there. */
  private clearView(p: P, but = -1) { const own = this.w.woods.at(but); for (const q of this.w.woods.all) { if ((!own || gap(q, own) > 0.1) && (gap(q, p) < 3.4 || (q.z > p.z && q.z - p.z < 13 && Math.abs(q.x - p.x) < 4.6))) return false; } return HOUSES.every((h) => h.z < p.z - 1 || h.z - p.z > 14 || Math.abs(h.x - p.x) > 7.5); }
  /** Nobody stands there. */
  lonely(p: P, r: number) { for (const f of this.w.folk()) if (gap(f, p) < r) return false; return true; }
  /** Is it clear of wells, carts and all the rest that stands about? */
  bare(p: P, r = 1) { return !this.w.clutter.some((q) => gap(q, p) < q.r + r); }
  /** Does the camera, which looks from the south, see the ground there? */
  shown(p: P) { for (let k = 1.5; k < 8.5; k += 1) { const q = { x: p.x, z: p.z + k }; if ((k < 6 && blocked(q)) || !this.bare(q, 0.4)) return false; } return true; }
  danger: (hamlet: number) => boolean = () => false; /** The name of a scene to be played at once, for tests and the gallery. */ force: string | null = null;
  get now() { return this.t; } get playing() { return this.act?.id ?? null; } get names() { return Object.keys(JOKES); }

  // ---------- those who are always there ----------
  private settle() {
    const homes = HOMES.map((h, s) => ({ h, s }));
    for (const { h, s } of homes) { let best = -1, bd = 1e9; for (let i = 0; i < this.w.woods.count; i++) { const q = this.w.woods.at(i)!, d = Math.abs(gap(q, h) - 24); if (d < bd && gap(q, CASTLES[s]) > 17 && roadDist(q) > 3) { const p = { x: q.x, z: q.z + 1.15 }; if (!blocked({ x: q.x, z: q.z + 2.6 }) && bank(p) > 1.5 && this.clearView(p, i)) { bd = d; best = i; } } } if (best >= 0 && bd < 34) this.nap(best); }
    HAMLETS.forEach((h, k) => { if (k % 2) return; let best = -1, bd = 40; for (let i = 0; i < this.w.woods.count; i++) { const q = this.w.woods.at(i)!, d = gap(q, h); if (d < bd && d > 13 && roadDist(q) > 3 && !blocked({ x: q.x, z: q.z + 2.6 }) && this.clearView({ x: q.x, z: q.z + 1.35 }, i)) { bd = d; best = i; } } if (best >= 0) this.nap(best); });
    // Fishermen: dry feet, water in front of them, and nobody on a road.
    const spots: P[] = []; for (const h of [...HOMES, ...HAMLETS]) { let best: P | null = null, bd = 52; for (let r = 8; r < bd; r += 2.5) for (let k = 0; k < 20; k++) { const p = go(h, k * 0.314, r), b = bank(p); if (b > 0.9 && b < 1.9 && !blocked(p) && roadDist(p) > 6 && this.bare(p, 1) && !spots.some((q) => gap(p, q) < 60) && !this.w.built(p, 1)) { const rot = this.water(p); if (bank(go(p, rot, 4.2)) < -1.1 && Math.cos(rot) > -0.5) { best = p; bd = r; } } } if (best && spots.length < 4) spots.push(best); }
    for (const p of spots) { const rot = this.water(p), e = new Extra(p, 2 + this.anglers.length), side = go(p, rot + 1.57, 0.95), pole = go(p, rot, 4.4), line = new Prop(null), float = new Prop(null), stool = new Prop(p), bucket = new Prop(side), got = new Prop(null); line.add('fline', G.line); float.add('ffloat', G.float); stool.add('fstool', G.stool); bucket.add('fbucket', G.bucket); const what = [got.add('ffish', G.fish), got.add('fboot', G.boot)]; got.here = 0; this.anglers.push({ e, at: p, rot, t: rnd(9, 16), state: 'wait', line, float, stool, bucket, catch: got, what, pole, n: 0, boot: false }); }
    FIELDS.forEach((f, i) => { if (this.crows.length > 5) return; const at = [{ x: f.x, z: f.z }, { x: f.x + 2, z: f.z }][i % 2], prop = new Prop(at, -0.1); prop.add('scare', G.scare); prop.full = 1.4; prop.root.rotation.y = 0.35 - (i % 3) * 0.3; const bird = new Bird(3, 2.4); bird.root.visible = false; bird.show(); this.crows.push({ at, prop, bird, top: new THREE.Vector3(at.x, height(at.x, at.z) - 0.1 + 3.04 * 1.4, at.z), sat: false }); });
    // Washing hangs behind the houses, where there is wind and nobody drives.
    HAMLETS.forEach((h, k) => { for (let i = 0; i < 240; i++) { const a = i * 2.4 + k, p = go(h, a, 11.5 + i * 0.05), rot = [0.25, -0.35, 0.8, -0.9][i % 4], ends = [-2.7, -1.35, 0, 1.35, 2.7].map((m) => ({ x: p.x + Math.cos(rot) * m, z: p.z - Math.sin(rot) * m })); if (ends.every((q) => roomy(q, 0.9) && !indoors(q, 1.3) && roadDist(q) > 2.4 && this.bare(q, 0.7)) && this.clearView(p)) { this.lines.push(new Washing(p, rot)); return; } } });
  }
  private water(p: P) { let a = 0, b = 1e9; for (let k = 0; k < 24; k++) { const v = bank(go(p, k * 0.2618, 2.5)); if (v < b) { b = v; a = k * 0.2618; } } return a; }
  private nap(i: number) { const q = this.w.woods.at(i)!; const at = { x: q.x, z: q.z + 1.35 }; if (this.nappers.some((n) => n.tree === i)) return; const zeds = [0, 1, 2].map(() => { const z = new Prop(null); z.add('zed', G.zed); return z; }); this.nappers.push({ e: new Extra(at, i), tree: i, at, rot: 0.25, state: 'nap', t: 0, zeds }); }
  dispose() { this.clear(); for (const n of this.nappers) { n.e.hide(); n.zeds.forEach((z) => z.hide()); } for (const a of this.anglers) { a.e.hide(); for (const p of [a.line, a.float, a.stool, a.bucket, a.catch]) p.hide(); } for (const c of this.crows) { c.prop.hide(); c.bird.hide(); } for (const l of this.lines) l.prop.hide(); }
  /** A new match: nothing goes on and nobody remembers anything. */
  clear() { this.stop(); for (const q of this.off) q.w.hide(); for (const f of this.fading) f.p.hide(); this.off = []; this.fading = []; this.due = rnd(FIRST[0], FIRST[1]); this.seen.clear(); this.village = HAMLETS.map(() => ({ owner: -1, turns: 0, hot: -99, hits: 0, joy: 0, care: 0 })); this.still = CASTLES.map(() => 0); for (const c of this.crows) { c.sat = false; c.bird.root.visible = false; } for (const a of this.anglers) { a.n = 0; a.boot = false; a.state = 'wait'; a.t = rnd(9, 16); } }

  // ---------- what happened ----------
  /** A village has a new owner. The third time in a row the joy is measured. */
  captured(k: number, side: number) { const v = this.village[k]; if (!v || v.owner === side) return; v.owner = side; v.turns++; v.joy = this.t; }
  /** A blow fell somewhere the player could see. */
  blow(p: P) { HAMLETS.forEach((h, k) => { if (gap(p, h) < 20) { const v = this.village[k]; if (this.t - v.hot > 40) v.hits = 0; v.hot = this.t; v.hits++; if (v.hits >= 8) v.care = this.t; } }); }
  /** Joy and care of villages, once it is quiet there. */
  private feel() {
    for (let k = 0; k < HAMLETS.length; k++) { const v = this.village[k], h = HAMLETS[k]; if (v.joy && this.t - v.joy > 45) v.joy = 0; if (v.care && this.t - v.care > 60) v.care = 0; if ((!v.joy && !v.care) || !this.inView(h) || this.danger(k) || this.t - v.hot < 2.5 || (v.joy && this.t - v.joy < 1)) continue; const doors = this.doors(k); if (!doors.length) continue;
      if (v.joy) { v.joy = 0; const glad = v.turns < 3; this.begin(glad ? 'cheer' : 'clap', h, (s) => this.greet(s, k, doors, glad)); return; }
      v.care = 0; v.hits = 0; this.begin('sweep', h, (s) => this.sweep(s, k, doors)); return; }
  }
  private *greet(s: Act, k: number, doors: P[], glad: boolean): Beat {
    const h = HAMLETS[k], all = Array.from({ length: glad ? 5 : 4 }, (_, i) => ({ e: s.person(doors[i % doors.length], i + k), door: doors[i % doors.length], speed: glad ? 2.6 : 1.5 })), seats = this.ring(h, all.length, 4.6); all.forEach((q, i) => q.e.go(seats[i], glad ? 4 + (i % 3) * 0.4 : 1.7)); let t = 0; s.mood = { hamlet: k, task: glad ? 'cheer' : 'clap' };
    const act = (task: Task) => all.forEach((q) => { if (q.e.far < 0.2 && q.e.fig.task === null) q.e.do(task, angle(q.e.at, h)); });
    if (glad) { while (t < 9) { const dt = yield; t += dt; act('cheer'); all.forEach((q) => { if (q.e.fig.task === 'cheer' && q.e.hop <= 0 && Math.random() < dt * 0.9) q.e.hop = 1; }); } }
    else { while (t < 10) { t += yield; act('clap'); } const a = all[0], b = all[1]; a.e.do('shrug', angle(a.e.at, b.e.at)); if (all[2]) all[2].e.do('yawn'); yield* wait(0.7); b.e.do('shrug', angle(b.e.at, a.e.at)); yield* wait(1.9); }
    s.mood = null; yield* home(...all);
  }
  private *sweep(s: Act, k: number, doors: P[]): Beat {
    const h = HAMLETS[k], all = Array.from({ length: 3 }, (_, i) => ({ e: s.person(doors[(i * 2 + 1) % doors.length], i + k + 1), door: doors[(i * 2 + 1) % doors.length] })), seats = this.ring(h, 3, 5.6); all.forEach((q, i) => { q.e.fig.trade = 'broom'; q.e.go(seats[i], 2); }); s.mood = { hamlet: k, task: 'sweep' }; let t = 0;
    while (t < 19) { t += yield; all.forEach((q, i) => { if (q.e.far > 0.2) return; const tut = (t + i * 2.7) % 8 > 5; q.e.do(tut ? 'tut' : 'sweep', angle(q.e.at, h) + (i - 1) * 0.6); }); } s.mood = null; yield* home(...all);
  }
  /** Free places round a flag, the near side first, so that faces are seen. */
  private ring(h: P, n: number, r: number) { const all = Array.from({ length: 14 }, (_, i) => go(h, (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.42, r + (i % 3) * 0.5)).filter((p) => !blocked(p)); return Array.from({ length: n }, (_, i) => all[i] ?? h); }

  // ---------- the show ----------
  private begin(id: string, spot: P, play: (a: Act) => Beat) { const a = new Act(this.w, spot); this.act = { a, id }; this.seen.set(id, this.t); a.start(play(a)); }
  /** Ends the scene: whoever is on foot runs to the door, things fade. */
  private stop() { const s = this.act; if (!s) return; this.act = null; s.a.end(); for (const c of s.a.crew) this.off.push({ ...c, t: 0 }); for (const p of s.a.props) this.fading.push({ p, t: 0 }); }
  get mood(): Mood { return this.act?.a.mood ?? null; }
  update(dt: number, view: { x: number; z: number; d: number }, brawl: boolean, rich: boolean) {
    this.t += dt; this.view = view; const on = rich && view.d < CLOSE + 25; this.w.dogs.all.forEach((a, i) => { if (i % 2) return; const m = this.w.dogs.master(a.side), q = this.at[a.side]; if (m && q && gap(m, q) < 0.4) this.still[a.side] += dt; else { this.still[a.side] = 0; this.at[a.side] = m ? { x: m.x, z: m.z } : { x: 0, z: 0 }; } });
    this.residents(dt, brawl, on);
    for (const q of this.off) { q.t += dt; if (q.t - dt <= 0 && q.door) q.w.go(q.door, 5); if (!q.door || q.w.far < 0.3 || q.t > 3.2 || !on) (q.w as Extra | Hen).here = 0; if (q.w instanceof Extra) q.w.do(null); q.w.step(dt); if (q.t > 3.9) q.w.hide(); } this.off = this.off.filter((q) => q.t <= 3.9);
    for (const f of this.fading) { f.t += dt; f.p.here = 0; f.p.step(dt); if (f.t > 0.8) f.p.hide(); } this.fading = this.fading.filter((f) => f.t <= 0.8);
    if (this.act) { if (brawl || !on || gap(this.act.a.spot, view) > 45 + view.d * 0.6 || !this.act.a.step(dt)) this.stop(); return; }
    if (brawl || !on) { this.due = Math.max(this.due, 12); return; } this.due -= dt; if ((this.seek -= dt) > 0) return; this.seek = 0.4; this.feel(); if (this.act || (this.due > 0 && !this.force) || (view.d > CLOSE && !this.force)) return; const order = this.force ? [this.force] : Object.keys(JOKES).map((id, i) => ({ id, k: (this.seen.get(id) ?? -900 + i * 6) + Math.random() * 260 })).sort((a, b) => a.k - b.k).map((q) => q.id);
    for (const id of order) { const s = JOKES[id](this); if (!s) continue; this.force = null; this.due = rnd(REST[0], REST[1]); this.begin(id, s.spot, s.play); return; } this.seek = 1;
  }

  private residents(dt: number, brawl: boolean, on: boolean) {
    const near = (p: P) => on && gap(p, this.view) < 34 + this.view.d * 0.75, mouse = this.w.cursor(); 
    for (const n of this.nappers) {
      const show = near(n.at) && this.w.woods.stands(n.tree) && !this.w.built(n.at, 2); n.e.here = show ? 1 : 0; if (!show && !n.e.fig.root.visible) { n.zeds.forEach((z) => { z.root.visible = false; }); continue; } n.t += dt; const over = mouse && !brawl && gap(mouse, n.at) < 2;
      if (n.state === 'nap') { n.e.do('nap', n.rot); if (over && show) { n.state = 'work'; n.t = 0; n.e.hop = 1; n.e.do(null, 0.9); n.e.go(go(n.at, 0.45, 2.3), 5); this.w.noise('rustle', n.at); } }
      else if (n.state === 'work') { if (n.e.far < 0.15) { n.e.do('sweep', mouse && over ? angle(n.e.at, mouse) + 0.8 : 0.9); n.e.fig.look = over && mouse ? angle(n.e.at, mouse) : null; } if (over) n.t = Math.min(n.t, 1.2); if (n.t > 5.5) { n.state = 'yawn'; n.t = 0; n.e.fig.look = null; n.e.do('yawn', 0.2); } }
      else if (n.t > 2.4 && n.e.fig.task === 'yawn') { n.e.do(null); n.e.go(n.at, 1.2); } else if (n.t > 2.6 && n.e.far < 0.15) { n.state = 'nap'; n.t = 0; }
      n.e.step(dt); n.zeds.forEach((z, i) => { const k = ((this.t * 0.32 + i / 3) % 1), y = height(n.at.x, n.at.z); z.here = show && n.state === 'nap' && n.t > 1.5 ? 1 : 0; z.full = Math.sin(k * Math.PI) * (0.6 + k * 0.75); z.root.position.set(n.at.x + 0.35 + k * 0.9 + Math.sin(k * 7) * 0.15, y + 1.9 + k * 2.3, n.at.z); z.root.rotation.z = Math.sin(k * 6 + i) * 0.25; z.root.rotation.x = -0.5; z.step(dt); });
    }
    for (const a of this.anglers) this.angle(a, dt, near(a.at) && !this.w.built(a.at, 2));
    for (const c of this.crows) { c.prop.here = near(c.at) && !this.w.built(c.at, 1) ? 1 : 0; c.prop.step(dt); if (!c.sat || this.act?.id === 'scarecrow') continue; const r = c.bird.root; r.visible = c.prop.root.visible; if (!r.visible) continue; r.position.copy(c.top); c.bird.sit(dt, this.t); c.prop.root.rotation.z = Math.sin(this.t * 1.1) * 0.012 + gustAt(c.at.x, c.at.z) * 0.06; }
    for (const l of this.lines) { l.prop.here = near(l.at) && !this.w.built(l.at, 3) ? 1 : 0; if (l.prop.here || l.prop.root.visible) l.step(dt); } 
  }
  private angle(a: Angler, dt: number, show: boolean) {
    const all = [a.line, a.float, a.stool, a.bucket]; for (const p of all) p.here = show ? 1 : 0; a.e.here = show ? 1 : 0; if (!show && !a.e.fig.root.visible) { for (const p of [...all, a.catch]) p.root.visible = false; return; }
    const e = a.e, y0 = WATER + 0.08, f = a.float.root.position, tip = v3, m = a.catch.root; a.t -= dt; let bob = Math.sin(this.t * 1.6) * 0.04, taut = false;
    if (a.state === 'wait') { e.do('fish', a.rot); if (a.t < 0) { a.state = 'bite'; a.t = 1.7; } } else if (a.state === 'bite') { bob = -0.12 - Math.abs(Math.sin(this.t * 11)) * 0.16; if (a.t < 0) { a.state = 'pull'; a.t = 1.5; a.n++; const boot = !a.boot && a.n === 1; a.boot ||= boot; a.what[0].visible = !boot; a.what[1].visible = boot; e.do('reel', a.rot); } } else if (a.state === 'pull') taut = true;
    e.step(dt); e.fig.tip(3.1, tip);
    if (a.state === 'pull') { const k = 1 - Math.max(0, a.t) / 1.5, up = Math.max(0, (k - 0.45) / 0.55); if (k > 0.45 && k - dt / 1.5 <= 0.45) this.splash(a.pole, 9); f.set(a.pole.x + (tip.x - a.pole.x) * up, y0 - 0.2 + (tip.y - 1.1 - y0) * up, a.pole.z + (tip.z - a.pole.z) * up); a.catch.here = up > 0 ? 1 : 0; m.position.copy(f); m.position.y -= 0.35; m.rotation.set(0, this.t * 2, Math.sin(this.t * 17) * 0.4); if (a.what[0].visible) m.rotation.x = -1.4; if (a.t < 0) { a.state = 'look'; a.t = a.what[1].visible ? 3.6 : 1.6; e.do(a.what[1].visible ? null : 'cheer', a.rot); } }
    else if (a.state === 'look') { const q = go(a.at, a.rot, 0.95), y = height(a.at.x, a.at.z); m.position.lerp(tip.set(q.x, y + 1.65, q.z), Math.min(1, dt * 7)); m.rotation.set(a.what[0].visible ? -1.2 : 0, a.rot + 1.2 + Math.sin(this.t * 1.5) * 0.7, Math.sin(this.t * 14) * (a.what[0].visible ? 0.3 : 0.03)); if (a.what[1].visible) e.do(a.t < 1.8 ? 'shrug' : null, a.rot); f.set(a.pole.x, y0 - 3, a.pole.z); if (a.t < 0) { a.state = 'throw'; a.t = 0.8; e.do('point', a.what[1].visible ? a.rot : a.rot + 1.57); } }
    else if (a.state === 'throw') { const k = 1 - Math.max(0, a.t) / 0.8, boot = a.what[1].visible, from = go(a.at, a.rot, 0.95), to = boot ? go(a.at, a.rot + 0.35, 5) : { x: a.bucket.root.position.x, z: a.bucket.root.position.z }, y = height(a.at.x, a.at.z); m.position.set(from.x + (to.x - from.x) * k, y + 1.65 + ((boot ? y0 - y : 0.3) - 1.65) * k * k + Math.sin(k * Math.PI) * (boot ? 1.4 : 0.6), from.z + (to.z - from.z) * k); m.rotation.x += dt * 9; if (a.t < 0) { a.catch.here = 0; this.splash(to, boot ? 12 : 3); a.state = 'wait'; a.t = rnd(26, 60); } f.set(a.pole.x, y0 - 3, a.pole.z); }
    else f.set(a.pole.x, y0 + bob, a.pole.z);
    a.catch.step(dt); a.float.step(dt); a.stool.step(dt); a.bucket.step(dt); a.line.step(dt); const l = a.line.root; e.fig.tip(3.1, tip); const rod = a.state === 'wait' || a.state === 'bite' || a.state === 'pull'; l.visible &&= rod; a.float.root.visible &&= rod && !taut; if (!rod) return; l.position.copy(f); const d = tip.clone().sub(f), n = d.length(); l.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(Math.max(0.01, n))); l.scale.set(l.scale.x, n * l.scale.x, l.scale.x);
  }
  private splash(p: P, n: number) { this.w.fx.burst(p.x, p.z, '#cfe8f2', n, 4); if (this.view.d < 70) this.w.noise('splash', p); }
}

