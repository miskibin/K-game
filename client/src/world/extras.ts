import * as THREE from 'three';
import { bank } from '../../../shared/map.ts';
import { blocked, findPath, nearestFree } from '../../../shared/path.ts';
import type { P, Side } from '../../../shared/types.ts';
import type { Skin } from '../skins.ts';
import { WILD, animal, wildGeo as geo, wildPart as part } from './beasts.ts';
import { gustAt } from './breeze.ts';
import { crowd } from './crowd.ts';
import { Figure, type Task } from './figure.ts';
import { Geo, U } from './geo.ts';
import { Pelt } from './pelt.ts';
import { height } from './terrain.ts';

/*
 * People, animals and things that only play small scenes. No rule knows them: nobody can order, hurt or bump into them.
 */

/** Plain clothes for people of a village that belongs to nobody. */
export const HOMESPUN: Skin = { name: 'Samodział', cloak: '#6f6a5c', main: '#8a7a58', dark: '#544a3a', trim: '#d8c8a0', roof: '#7a6a4a', ui: '#e8dcc0', band: 'hem' };
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const angle = (a: P, b: P) => Math.atan2(b.x - a.x, b.z - a.z), gap = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z), along = (p: P, a: number, d: number): P => ({ x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d });
/** Whoever can walk in a scene. */
export interface Walker { at: P; to: P; go(p: P, speed: number): void; stay(): void; readonly far: number; step(dt: number): void; hide(): void }

/** A villager who comes out of a door, plays a part and goes home. */
export class Extra implements Walker {
  fig: Figure; at: P; to: P; speed = 0; private way: P[] = []; private size = 0; /** 0 to 1: in the doorway they step out of the dark. */ here = 1; hop = 0;
  constructor(at: P, kind: number) { this.at = { ...at }; this.to = { ...at }; const f = this.fig = new Figure(WILD as unknown as Side, HOMESPUN); f.role = 'peasant'; f.own = true; f.masked = false; f.kind = kind % 4; f.trade = 'none'; f.plain = true; f.root.visible = false; f.show(); }
  get far() { return gap(this.at, this.to) + this.way.length * 2; }
  go(p: P, speed: number) { this.speed = speed; const w = findPath(this.at, p); this.way = w.length ? w.slice(0, -1) : []; this.to = this.way.shift() ?? { ...p }; this.last = { ...p }; }
  private last: P = { x: 0, z: 0 };
  stay() { this.way = []; this.to = { ...this.at }; }
  do(task: Task | null, face?: number) { this.fig.task = task; if (face !== undefined) this.fig.heading = face; }
  step(dt: number) {
    const f = this.fig, d = gap(this.at, this.to); let v = 0;
    if (d > 0.08) { v = Math.min(this.speed, this.way.length ? this.speed : d * 4 + 0.6); const m = Math.min(d, v * dt); this.at.x += ((this.to.x - this.at.x) / d) * m; this.at.z += ((this.to.z - this.at.z) / d) * m; f.heading = angle(this.at, this.to); } else if (this.way.length) { this.to = this.way.shift() ?? this.last; if (!this.way.length) this.to = { ...this.last }; v = this.speed; }
    this.size += (this.here - this.size) * Math.min(1, dt * 9); f.moving = v; f.root.visible = this.size > 0.04; this.hop = Math.max(0, this.hop - dt * 2.6);
    f.root.position.set(this.at.x, height(this.at.x, this.at.z) + Math.sin(this.hop * Math.PI) * 0.75, this.at.z); f.update(dt); f.root.scale.multiplyScalar(this.size);
  }
  hide() { this.fig.hide(); }
}

const henBody = (c: string, tail: string) => { const g = new Pelt(21); g.loft([[0, 0.34, -0.34, 0.05, 0.1], [0, 0.34, -0.2, 0.16, 0.18], [0, 0.33, 0.02, 0.2, 0.2], [0, 0.38, 0.18, 0.13, 0.17], [0, 0.5, 0.25, 0.08, 0.1]], 8, c, '#f6ecd8'); for (const k of [-1, 0, 1]) g.loft([[k * 0.03, 0.4, -0.28, 0.05, 0.05], [k * 0.08, 0.62, -0.42, 0.04, 0.07], [k * 0.1, 0.72, -0.5, 0.01]], 4, tail); for (const k of [-1, 1]) g.loft([[k * 0.17, 0.38, 0.1, 0.03, 0.08], [k * 0.2, 0.33, -0.08, 0.035, 0.11], [k * 0.16, 0.33, -0.25, 0.01, 0.03]], 5, tail); return g; };
const henHead = (c: string) => { const g = new Pelt(22); g.loft([[0, -0.06, -0.02, 0.07, 0.08], [0, 0.06, 0.01, 0.085, 0.09], [0, 0.14, 0.01, 0.05, 0.06]], 7, c); g.cone(0.03, 0.1, 4, '#e8a53a', 0, 0.05, 0.12, [Math.PI / 2, 0, 0]); for (let i = 0; i < 3; i++) g.ball(0.032, '#d8323c', 0, 0.17 - i * 0.012, 0.05 - i * 0.045, 0); g.ball(0.028, '#d8323c', 0, -0.03, 0.09, 0); for (const k of [-1, 1]) g.ball(0.014, '#17141c', k * 0.07, 0.08, 0.05); return g; };
const henLeg = () => { const g = new Pelt(23); g.cyl(0.014, 0.014, 0.18, 4, '#e0a040', 0, -0.09, 0); g.box(0.09, 0.015, 0.12, '#e0a040', 0, -0.18, 0.03); return g; };
/** The parts of a hen, one of three colours. */
export function henParts(i: number) {
  const white = i % 3 === 1, c1 = white ? '#efe6d4' : i % 3 ? '#b5733a' : '#8a5230', c2 = white ? '#d8ccb4' : '#5a3524', k = `hen${i % 3}`, root = new THREE.Group(), hull = new THREE.Object3D(); part(geo(`${k}b`, () => henBody(c1, c2)), hull);
  const head = part(geo(`${k}h`, () => henHead(c1)), hull, 0, 0.56, 0.27), legs = [-1, 1].map((s) => part(geo('henl', henLeg), hull, s * 0.08, 0.2, 0)); root.add(hull); root.scale.setScalar(1.35); return { root, hull, head, legs };
}
/** A hen with a mind of its own, for scenes. */
export class Hen implements Walker {
  q: ReturnType<typeof henParts>; at: P; to: P; speed = 0; here = 1; heading = 0; /** 0 calm, 1 puffed up and furious. */ rage = 0; peck = 0; private v = 0; private walk = 0; private t = Math.random() * 9; private size = 0; private puffed = 0; private entry: { root: THREE.Group; side: typeof WILD; tint: number; ring: null; plain: true };
  constructor(at: P, kind = 1, private readonly big = 1.5) { this.at = { ...at }; this.to = { ...at }; this.q = henParts(kind); this.entry = { root: this.q.root, side: WILD, tint: 0, ring: null, plain: true }; this.q.root.visible = false; crowd.people.add(this.entry); }
  get far() { return gap(this.at, this.to); }
  go(p: P, speed: number) { this.to = { ...p }; this.speed = speed; }
  stay() { this.to = { ...this.at }; }
  step(dt: number) {
    const { root, hull, head, legs } = this.q, d = this.far; this.t += dt; if (d > 0.06) { this.heading = angle(this.at, this.to); this.v += (Math.min(this.speed, d * 5 + 0.3) - this.v) * Math.min(1, dt * 12); const m = Math.min(d, this.v * dt); this.at.x += ((this.to.x - this.at.x) / d) * m; this.at.z += ((this.to.z - this.at.z) / d) * m; this.walk += m * 8; } else this.v = 0;
    root.rotation.y += turn(root.rotation.y, this.heading) * Math.min(1, dt * 12); this.size += (this.here - this.size) * Math.min(1, dt * 9); this.puffed += (this.rage - this.puffed) * Math.min(1, dt * 6); this.peck = Math.max(0, this.peck - dt * 3.4);
    const on = Math.min(1, this.v), bite = Math.sin(this.peck * Math.PI), idle = on < 0.2 && this.rage < 0.5 && Math.sin(this.t * 0.9) > 0.3 ? Math.max(0, Math.sin(this.t * 7)) : 0, up = this.puffed; root.visible = this.size > 0.04;
    root.position.set(this.at.x, height(this.at.x, this.at.z) + Math.abs(Math.sin(this.walk)) * 0.1 * on * up, this.at.z); root.scale.setScalar(1.35 * this.big * this.size); hull.scale.set(1 + up * 0.26, 1 + up * 0.12, 1 + up * 0.1); hull.rotation.x = idle * 0.55 + bite * 0.65 - up * 0.12; head.rotation.x = idle * 0.8 + bite * 0.4; head.position.z = 0.27 + Math.sin(this.walk * 2) * 0.05 * on + bite * 0.12; hull.rotation.z = Math.sin(this.t * 24) * 0.05 * up; legs.forEach((l, i) => { l.rotation.x = Math.sin(this.walk + i * Math.PI) * 0.8 * on - (idle * 0.55 + bite * 0.65 - up * 0.12); });
  }
  hide() { crowd.people.delete(this.entry); }
}

/** A thing without a will: `root` stands where it is put and `grow` brings it in and out. */
export class Prop {
  root = new THREE.Group(); private entry = { root: this.root, side: WILD, tint: 0, ring: null, plain: true as const }; here = 1; private size = 0; full = 1;
  constructor(at: P | null = null, y = 0) { if (at) this.root.position.set(at.x, height(at.x, at.z) + y, at.z); crowd.people.add(this.entry); }
  add(key: string, make: () => Geo, x = 0, y = 0, z = 0) { return part(geo(key, make), this.root, x, y, z); }
  step(dt: number) { this.size += (this.here - this.size) * Math.min(1, dt * 9); this.root.scale.setScalar(this.full * this.size); this.root.visible = this.size > 0.03; }
  hide() { crowd.people.delete(this.entry); }
}
export const G = {
  sausage: () => new Geo(31).loft([[0, 0, -0.19, 0.02], [0, 0, -0.15, 0.075], [0, 0.02, 0, 0.088], [0, 0, 0.15, 0.075], [0, 0, 0.19, 0.02]], 7, '#b0503a', '#d98a62').ball(0.025, '#e8c9a0', 0, 0, 0.2, 0).ball(0.025, '#e8c9a0', 0, 0, -0.2, 0),
  stick: () => new Geo(32).loft([[-1.85, 0, 0.05, 0.05], [-0.9, 0.03, 0, 0.075], [0, 0, 0, 0.082], [1, 0.04, 0.02, 0.07], [1.9, 0, 0.1, 0.035]], 6, '#7a5638', '#9c7650').loft([[0.8, 0.03, 0, 0.045], [1.05, 0.3, 0.1, 0.03], [1.15, 0.5, 0.12, 0.01]], 5, '#7a5638').ball(0.09, '#8fae5a', 1.16, 0.52, 0.12, 0),
  bone: () => { const g = new Geo(33); g.cyl(0.055, 0.055, 0.5, 6, '#f2e8d2', 0, 0, 0, [0, 0, Math.PI / 2]); for (const s of [-1, 1]) for (const k of [-1, 1]) g.ball(0.085, '#fbf4e4', s * 0.27, k * 0.065, 0, 1); return g; },
  zed: () => { const g = new Geo(34), c = '#ffffff'; g.box(0.5, 0.1, 0.1, c, 0, 0.25, 0); g.box(0.5, 0.1, 0.1, c, 0, -0.25, 0); g.box(0.64, 0.1, 0.1, c, 0, 0, 0, [0, 0, 0.78]); return g; },
  mound: () => { const g = new Geo(35); g.lump(0.55, '#6f5038', 0, 0.02, 0, 0.16, 1, 0.5); g.lump(0.3, '#7f5f44', 0.42, 0.02, 0.18, 0.2, 1, 0.5); g.lump(0.24, '#64462f', -0.4, 0.02, 0.24, 0.2, 1, 0.5); return g; },
  boot: () => new Geo(36).loft([[0, 0.5, -0.02, 0.15, 0.17], [0, 0.16, -0.02, 0.13, 0.15]], 7, '#5f4433', '#7a5a44').loft([[0, 0.09, -0.15, 0.12, 0.09], [0, 0.1, 0.1, 0.14, 0.11], [0, 0.07, 0.32, 0.11, 0.07]], 7, '#5f4433').box(0.27, 0.05, 0.56, '#2f2724', 0, 0, 0.08).cyl(0.17, 0.17, 0.08, 8, '#8a6a4e', 0, 0.5, -0.02),
  fish: () => new Geo(37).loft([[0, 0, 0.36, 0.03], [0, 0, 0.22, 0.09, 0.13], [0, 0, 0, 0.1, 0.16], [0, 0, -0.22, 0.05, 0.07], [0, 0, -0.38, 0.02, 0.19]], 7, '#7f9ab0', '#dfe8ee').ball(0.02, '#17141c', 0.085, 0.04, 0.24, 0).ball(0.02, '#17141c', -0.085, 0.04, 0.24, 0),
  line: () => new Geo(38).cyl(0.012, 0.012, 1, 4, '#f0ece2', 0, 0.5, 0), float: () => new Geo(39).ball(0.1, '#d8524a', 0, 0.05, 0, 1).cyl(0.1, 0.08, 0.06, 7, '#f6f0e4', 0, 0, 0).cyl(0.018, 0.018, 0.16, 4, '#f6f0e4', 0, 0.18, 0),
  stool: () => new Geo(40).cyl(0.36, 0.38, 0.44, 8, '#7a553c', 0, 0.22, 0).cyl(0.34, 0.34, 0.05, 8, '#b08a5c', 0, 0.46, 0), bucket: () => new Geo(41).cyl(0.3, 0.23, 0.46, 9, '#8a6343', 0, 0.23, 0).cyl(0.315, 0.3, 0.06, 9, '#4f5262', 0, 0.38, 0).cyl(0.26, 0.26, 0.03, 9, '#6fa3b8', 0, 0.43, 0),
  post: () => new Geo(42).cyl(0.07, 0.09, 2.7, 6, '#7a553c', 0, 1.3, 0).box(0.8, 0.09, 0.09, '#6a4a34', 0, 2.55, 0), shirt: () => { const g = new Geo(43), c = '#f4ede0'; g.box(0.72, 0.95, 0.07, c, 0, -0.5, 0); for (const s of [-1, 1]) { g.box(0.62, 0.26, 0.065, c, s * 0.56, -0.2, 0, [0, 0, s * -0.42]); g.box(0.07, 0.17, 0.09, '#b08a5c', s * 0.27, 0.02, 0); } g.box(0.2, 0.06, 0.08, '#c9bfae', 0, -0.05, 0); g.box(0.74, 0.07, 0.08, '#c9a24a', 0, -0.93, 0); return g; },
  sheet: () => { const g = new Geo(44); g.box(1.15, 1.2, 0.05, '#e9dcc4', 0, -0.62, 0); for (const k of [-1, 0, 1]) g.box(0.1, 1.2, 0.055, '#c98a5a', k * 0.36, -0.62, 0); for (const s of [-1, 1]) g.box(0.07, 0.17, 0.09, '#b08a5c', s * 0.48, 0.02, 0); return g; },
  scare: () => { const g = new Geo(45), straw = '#d9b45c'; g.cyl(0.075, 0.09, 2.7, 6, '#6a4a34', 0, 1.35, 0); g.cyl(0.055, 0.055, 2.3, 6, '#6a4a34', 0, 1.98, 0, [0, 0, Math.PI / 2]); g.loft([[0, 1.1, 0, 0.42, 0.3], [0, 1.6, 0, 0.34, 0.26], [0, 2.12, 0, 0.36, 0.22], [0, 2.25, 0, 0.12, 0.12]], 8, '#7d8a5c', '#94a06c'); g.box(0.24, 0.26, 0.05, '#b5733a', 0.14, 1.5, 0.27, [0, 0.3, 0.1]); for (const s of [-1, 1]) { g.loft([[s * 0.28, 2.02, 0, 0.16], [s * 0.72, 1.98, 0, 0.17], [s * 0.98, 1.92, 0, 0.2]], 7, '#7d8a5c'); for (let i = 0; i < 6; i++) { const a = i * 1.05; g.loft([[s * 0.95, 1.94, 0, 0.05], [s * 1.3, 1.9 + Math.sin(a) * 0.2, Math.cos(a) * 0.2, 0.015]], 4, straw); } } for (let i = 0; i < 9; i++) { const a = i * 0.7; g.loft([[Math.cos(a) * 0.3, 1.15, Math.sin(a) * 0.22, 0.06], [Math.cos(a) * 0.46, 0.72, Math.sin(a) * 0.36, 0.015]], 4, straw); }
    g.lump(0.27, '#e6cf98', 0, 2.46, 0, 0.05, 1, 1.08); for (const s of [-1, 1]) g.box(0.07, 0.07, 0.03, '#2f2724', s * 0.1, 2.52, 0.25, [0, 0, 0.785]); g.box(0.2, 0.025, 0.03, '#2f2724', 0.01, 2.37, 0.25, [0, 0, 0.12]); g.cyl(0.5, 0.54, 0.05, 10, '#b98f45', 0, 2.7, 0); g.loft([[0, 2.72, 0, 0.27], [0, 2.92, 0, 0.22], [0, 3.02, 0, 0.19]], 9, '#c9a050'); g.cyl(0.28, 0.28, 0.08, 9, '#8a4a3a', 0, 2.77, 0); return g; },
};

const AHEAD = new THREE.Vector3(0, 0, 1);
/** A string of sausages: the first one is held, the rest trail over the ground behind it. */
export class Links {
  prop = new Prop(); at: THREE.Vector3[] = []; private all: THREE.Object3D[] = []; private up = new THREE.Vector3();
  constructor(n: number, at: P) { for (let i = 0; i < n; i++) { const o = this.prop.add('sausage', G.sausage); o.scale.setScalar(1.25); this.all.push(o); const a = i * 1.15, r = 0.24 + i * 0.055; const x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r; this.at.push(new THREE.Vector3(x, height(x, z) + 0.12 + i * 0.012, z)); } }
  /** `head` pulls the first link along, `null` leaves all of them where they lie. */
  step(dt: number, head: THREE.Vector3 | null) {
    const L = 0.5, q = this.at; if (head) { q[0].copy(head); for (let i = 1; i < q.length; i++) { const p = q[i], b = q[i - 1]; p.y = Math.max(height(p.x, p.z) + 0.1, p.y - dt * 5); const d = p.distanceTo(b); if (d > L) p.lerp(b, 1 - L / d); p.y = Math.max(height(p.x, p.z) + 0.1, p.y); } }
    const r = this.prop.root; r.position.copy(q[0]); this.all.forEach((o, i) => { const a = q[i], b = q[i + 1] ?? q[i - 1]; o.quaternion.setFromUnitVectors(AHEAD, this.up.copy(b).sub(a).normalize()); o.position.copy(a).sub(r.position); }); this.prop.step(dt);
  }
}

/** A sheep that nobody asked how it got there. */
export class Sheep { q = animal('sheep'); private entry = { root: this.q.root, side: WILD, tint: 0, ring: null, plain: true as const }; private t = 0;
  constructor() { crowd.people.add(this.entry); this.q.root.scale.setScalar(1.05); }
  /** `up` from 0, out of sight, to 1; `stare` turns the head to the camera. */
  pose(dt: number, x: number, y: number, z: number, rot: number, up: number, stare: number) { this.t += dt; const { root, body, head, legs } = this.q; root.visible = up > 0.02; root.position.set(x, y - (1 - up) * 1.9, z); root.rotation.y = rot; head.rotation.set(Math.sin(this.t * 6.5) * 0.05 * stare - 0.05, stare * 0.9, Math.sin(this.t * 6.5) * 0.06 * stare); body.position.y = Math.sin(this.t * 1.7) * 0.02; legs.forEach((l) => { l.rotation.x = 0; }); }
  hide() { crowd.people.delete(this.entry); }
}

/** Washing between two posts, that swings in every gust. */
export class Washing {
  prop: Prop; cloth: THREE.Object3D[] = []; readonly at: P; readonly rot: number; private t = Math.random() * 9; /** Is the shirt still on the line? */ whole = true;
  constructor(at: P, rot: number) { this.at = at; this.rot = rot; this.prop = new Prop(at); const r = this.prop.root; r.rotation.y = rot; const y0 = r.position.y; for (const s of [-1, 1]) { const x = at.x + Math.cos(rot) * s * 2.4, z = at.z - Math.sin(rot) * s * 2.4; this.prop.add('wpost', G.post, s * 2.4, height(x, z) - y0, 0).rotation.y = Math.PI / 2; } const rope = this.prop.add('wline', G.line, -2.4, 2.56, 0); rope.rotation.z = -Math.PI / 2; rope.scale.set(1.6, 4.8, 1.6); this.cloth = [this.prop.add('wsheet', G.sheet, -1.45, 2.53, 0), this.prop.add('wshirt', G.shirt, 0.1, 2.53, 0), this.prop.add('wshirt', G.shirt, 1.55, 2.53, 0)]; }
  step(dt: number) { this.t += dt; const g = gustAt(this.at.x, this.at.z), side = Math.sin(Math.atan2(U.uGust.value.x, U.uGust.value.y) - this.rot + Math.PI / 2) >= 0 ? 1 : -1; this.cloth.forEach((c, i) => { c.rotation.x = Math.sin(this.t * 1.3 + i) * 0.07 * (1 - g) - side * g * (0.95 + Math.sin(this.t * 14 + i * 2) * 0.18); c.rotation.y = Math.sin(this.t * 0.9 + i * 2) * 0.05; }); this.cloth[1].visible = this.whole; this.prop.step(dt); }
}

/** Is this a place where a small scene can stand: dry, free, level? */
export const roomy = (p: P, r = 1.2) => { const y = height(p.x, p.z); for (let k = 0; k < 6; k++) { const q = along(p, k * 1.047, r); if (blocked(q) || bank(q) < 0.8 || Math.abs(height(q.x, q.z) - y) > 0.5 * r) return false; } return !blocked(p); };
export const free = nearestFree;
