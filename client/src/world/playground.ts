import * as THREE from 'three';
import type { Biome } from '../../../shared/map.ts';
import { LAND } from './theme.ts';
import type { Side, YardSection } from '../../../shared/types.ts';
import { COATS, Pet } from './dachshund.ts';
import { C, Geo, WORN, rng } from './geo.ts';
import { gable, masonry } from './parts.ts';
import { WILD, wildGeo, wildPart } from './beasts.ts';
import { height } from './terrain.ts';
import { crowd } from './crowd.ts';

/*
 * A yard for small dachshunds, 8 by 8 metres, open towards +z: a kennel as long as they are, a barrel to run through, a seesaw,
 * a sand pit full of bones, and four cushions for those that came back hurt.
 */
const BARREL = { x: -2.75, z: 0.35, len: 2.3, r: 0.74 }, PLANK = { x: 1.95, z: 0.7, half: 1.65, y: 0.46 }, PIT = { x: 2.35, z: 2.6 }, BEDS = [0.75, 1.55, 2.35, 3.15].map((x) => ({ x, z: -2.35 }));
const bone = (g: Geo, x: number, y: number, z: number, a: number, k = 1) => g.at(x, y, z, a, () => { g.cyl(0.055, 0.055, 0.4, 6, '#f3ead6', 0, 0, 0, [0, 0, Math.PI / 2]); for (const s of [-1, 1]) for (const q of [-1, 1]) g.ball(0.085, '#fbf4e4', s * 0.2, 0, q * 0.06, 1); }, k);
/** A dachshund cut out of a board, looking along +x. */
const sign = (g: Geo, c: string, k = 1) => { g.box(1.5 * k, 0.3 * k, 0.09, c, 0, 0, 0); g.box(0.34 * k, 0.3 * k, 0.09, c, 0.8 * k, 0.2 * k, 0); g.box(0.3 * k, 0.13 * k, 0.09, c, 1.05 * k, 0.14 * k, 0); g.box(0.13 * k, 0.3 * k, 0.11, '#4b352e', 0.68 * k, 0.14 * k, 0.01); for (const x of [-0.6, -0.42, 0.42, 0.6]) g.box(0.1 * k, 0.24 * k, 0.09, c, x * k, -0.24 * k, 0); g.box(0.42 * k, 0.07 * k, 0.09, c, -0.9 * k, 0.2 * k, 0, [0, 0, -0.6]); };
// The whole yard is one level surface. Sample only once, when placing the building.
// The stone footing covers the downhill edge, even on the steepest buildable plot.
export function yardHeight(x: number, z: number) {
  let top = -Infinity;
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++)
    top = Math.max(top, height(x + i, z + j));
  return top + 0.1;
}

const FLOOR = 0.09;
const rise = (z: number) => 0.42 * (1 + Math.cos(Math.min(Math.PI, Math.abs(z - BARREL.z) * Math.PI / 1.65)));
// Short, painted treads follow the same arch as the runners.
function bridge(g: Geo, side: Side) {
  const s = WORN[side], x = BARREL.x, n = 16, step = 3.3 / n;
  for (let i = 0; i < n; i++) {
    const z = BARREL.z + (i - n / 2) * step, a = rise(z), b = rise(z + step);
    const pitch = -Math.atan2(b - a, step), depth = Math.hypot(step, b - a);
    const y = FLOOR + (a + b) / 2 - 0.055;
    g.box(1.34, 0.11, depth, i % 2 ? '#cf9150' : '#e5ad67', x, y, z + step / 2, [pitch, 0, 0]);
    for (const k of [-1, 1]) {
      g.box(0.13, 0.16, depth, i % 4 < 2 ? s.main : s.trim, x + k * 0.61, y, z + step / 2, [pitch, 0, 0]);
      if (i >= 3 && i < n - 3) g.box(0.12, y, step, C.timber, x + k * 0.51, y / 2, z + step / 2);
    }
  }
}

// A flat surface for the paws. Cut the dirt track out of the turf with crisp,
// irregular edges instead of blending a grid of vertex colours across it.
function turf(g: Geo, land: Biome, openings: number, section?: YardSection) {
  const r = rng(section === 'dogpond' ? 43 : section ? 31 : 17);
  const grass = LAND[land].ground;
  const shade = () => 0.94 + 0.14 * r();
  const tile = (a: number[], b: number[], c: number[]) => g.tri(a,b,c,grass,shade());
  const n = 9, side = 7.7 / n;
  // The ground meets the next section exactly at the open edge.
  const coord = (i: number, neg: number, pos: number) => {
    if (i === 0) return openings & neg ? -4 : -3.85;
    if (i === n) return openings & pos ? 4 : 3.85;
    return (i + (r()-0.5)*0.55)*side - 3.85;
  };
  const rows = Array.from({length:n+1}, (_,i) => Array.from({length:n+1}, (_,j) =>
    [coord(i,8,2), FLOOR-0.013, coord(j,4,1)]));
  for (let i=0; i<n; i++) for (let j=0; j<n; j++) {
    const a=rows[i][j], b=rows[i][j+1], c=rows[i+1][j+1], d=rows[i+1][j];
    tile(a,b,c); tile(a,c,d);
  }
  const count = 34, clay = land === 'snow' ? '#c2aa8b' : '#cda369';
  const rim = Array.from({length:count}, (_,i) => {
    const a = i * Math.PI * 2 / count;
    const point = (w: number) => [
      section ? (TRACK+w)*Math.cos(a) : -1.6+(1.23+w)*Math.cos(a), FLOOR,
      section ? (TRACK+w)*Math.sin(a) : 0.86+(1.97+w)*Math.sin(a)
    ];
    return [point(-0.49-r()*0.22),point(0.52+r()*0.26)];
  });
  for (let i=0; i<count; i++) {
    const [a,b]=rim[i], [c,d]=rim[(i+1)%count];
    g.quad(a,c,d,b,clay,shade());
    for (let j=0; j<3; j++) {
      const t=r(), x=a[0]+(b[0]-a[0])*t+r()*0.22, z=a[2]+(b[2]-a[2])*t+r()*0.22;
      g.tri([x,0.102,z],[x-0.05,0.102,z+0.07],[x+0.095,0.102,z],j ? '#e5c28a' : '#ae8553');
    }
  }
  // Keep the joins clear and put small patches of flowers in the corners.
  for (const x of [-3.28,3.28]) for (const z of [-3.28,3.28]) {
    if (!section && (z < 0 || x > 0)) continue;
    for (let i=0; i<10; i++) {
      const u=x+r()*0.66-0.33, v=z+r()*0.66-0.33;
      for (const k of [-1,0,1]) g.tri([u-0.07,0.08,v],[u+0.07,0.08,v],[u+k*0.16,0.23+r()*0.2,v-0.1],k ? LAND[land].tuft : grass);
      if (i%3 === 0) g.ball(0.085,i%2 ? '#f9ce52' : '#fff3ce',u,0.33,v-0.08,0,0.79);
    }
  }
}

function yardBase(side: Side, openings: number, land: Biome, section?: YardSection) {
  const g = new Geo(77), r = rng(31), s = WORN[side];
  const left = openings & 8 ? 4 : 3.85, right = openings & 2 ? 4 : 3.85;
  const front = openings & 1 ? 4 : 3.85, back = openings & 4 ? 4 : 3.85;
  g.box(left+right,1.5,front+back,'#83766a',(right-left)/2,-0.69,(front-back)/2);
  for (let i = 0; i < 4; i++) g.at(0, 0, 0, i * Math.PI / 2, () => {
    if (openings & (1 << i)) return;
    for (let j = 0; j < 8; j++) g.box(0.946, 0.31, 0.12, j % 2 ? '#aa9884' : '#948474', (j - 3.5) * 0.96, -0.1, 3.81);
  });
  turf(g,land,openings,section);
  // A low picket fence, with a gap in front under a painted sign.
  const picket = (x: number, z: number, a: number, i: number) => g.at(x, 0, z, a, () => { g.box(0.24, 0.78 + (i % 2) * 0.1, 0.08, i % 5 ? '#d9b98a' : s.main, 0, 0.42, 0); g.cone(0.16, 0.16, 4, i % 5 ? '#e6cba0' : s.trim, 0, 0.85 + (i % 2) * 0.05, 0, [0, 0.785, 0]); });
  for (let edge = 0; edge < 4; edge++) g.at(0, 0, 0, edge * Math.PI / 2, () => {
    if (openings & (1 << edge)) return;
    for (let i = 0; i < 19; i++) {
      const t = -3.8 + i * 0.4222;
      if (edge || Math.abs(t) > 1.35) picket(t, 3.8, 0, i);
    }
    for (const y of [0.28, 0.62]) {
      if (edge) g.box(7.6, 0.09, 0.07, '#b08a5c', 0, y, 3.74);
      else for (const k of [-1,1]) g.box(2.45,0.09,0.07,'#b08a5c',k*2.55,y,3.74);
    }
    if (edge) return;
    for (const k of [-1,1]) {
      g.box(0.23,1.14,0.23,C.timber,k*1.3,0.57,3.8);
      g.ball(0.16,C.gold,k*1.3,1.22,3.8,1);
    }
    g.box(1.86,0.73,0.11,s.cloak,-2.54,0.57,3.86);
    g.at(-2.57,0.57,3.94,0,() => sign(g,'#ffda82',0.67));
  });
  return { g, r, s };
}

export function playgroundGeo(side: Side, level = 0, openings = 0, land: Biome = 'meadow') {
  const { g, r, s } = yardBase(side, openings, land);
  // The kennel is one long dachshund of a house.
  g.at(-1.95, 0, -2.75, 0, () => {
    g.box(3.5, 0.34, 1.7, C.stoneDark, 0, 0.17, 0); masonry(g, r, 3.5, 1.7, 0.04, 0.36, 8); g.box(3.3, 1.05, 1.5, '#ecd9b4', 0, 0.8, 0, undefined, 0.02); for (const x of [-1.62, -0.55, 0.55, 1.62]) g.box(0.12, 1.1, 0.1, C.timber, x, 0.8, 0.76); g.box(3.4, 0.12, 0.12, C.timber, 0, 1.33, 0.76);
    for (const x of [-1.08, 0, 1.08]) { g.cyl(0.33, 0.33, 0.06, 12, '#2b1f1b', x, 0.72, 0.755, [Math.PI / 2, 0, 0]); g.box(0.66, 0.42, 0.06, '#2b1f1b', x, 0.5, 0.755); g.cyl(0.4, 0.4, 0.04, 12, s.trim, x, 0.72, 0.745, [Math.PI / 2, 0, 0]); } for (const k of [-1, 1]) g.tri([k * 1.65, 1.33, -k * 0.75], [k * 1.65, 1.33, k * 0.75], [k * 1.65, 2, 0], '#ecd9b4'); gable(g, r, 1.65, 0.75, 1.32, 0.72, [s.roof, '#a55a40', '#b5673f'], false);
    if (level) {
      for (const k of [-1, 1]) {
        g.box(0.13, 1.52, 0.13, C.timber, k * 1.23, 2.46, 0);
        g.ball(0.14, C.gold, k * 1.23, 3.28, 0, 1);
        g.box(2.94, 0.1, 0.33, s.trim, 0, 2.73 + k * 0.5, 0);
      }
      g.box(2.48, 0.96, 0.14, s.cloak, 0, 2.73, 0);
      for (const a of [0, Math.PI]) g.at(0, 2.73, 0, a, () => g.at(-0.06, 0, 0.1, 0, () => sign(g, '#ffda82', 0.95)));
    } else {
      g.cyl(0.035, 0.035, 0.7, 5, '#3a3644', 1.1, 2.55, 0);
      g.at(1.02, 2.98, 0, 0.5, () => sign(g, '#d2a03c', 0.42));
    }
  });
  // Cushions for the hurt, under a strip of cloth with a sign of a bandaged paw.
  g.box(3.5, 0.14, 1.75, '#c79f6c', 1.95, 0.11, -2.55); for (const [i, b] of BEDS.entries()) { g.lump(0.36, i % 2 ? s.main : s.trim, b.x, 0.24, b.z - 0.32, 0.03, 1, 0.34, 0.03); g.lump(0.36, i % 2 ? s.main : s.trim, b.x, 0.24, b.z + 0.28, 0.03, 1, 0.34, 0.03); g.box(0.6, 0.06, 0.1, '#f6f1e6', b.x, 0.36, b.z - 0.02); }
  for (const x of [0.32, 3.55]) g.box(0.12, 1.9, 0.12, C.timberDark, x, 0.95, -3.5); for (let i = 0; i < 9; i++) g.box(0.37, 0.05, 0.95, i % 2 ? '#f3ead6' : s.main, 0.46 + i * 0.37, 1.86, -3.3, [0.42, 0, 0]);
  g.at(1.95, 1.42, -2.98, 0, () => { g.cyl(0.33, 0.33, 0.06, 14, '#f8f2e4', 0, 0, 0, [Math.PI / 2, 0, 0]); g.ball(0.13, '#5f9a6a', 0, -0.06, 0.04, 0, 0.9); for (const [x, y] of [[-0.16, 0.06], [-0.05, 0.16], [0.07, 0.16], [0.17, 0.06]]) g.ball(0.055, '#5f9a6a', x, y, 0.04, 1); });
  for (const x of [0.32, 3.55]) g.box(0.12, 1.73, 0.12, C.timberDark, x, 0.87, -2.91);
  g.box(3.55, 0.09, 0.09, C.timber, 1.95, 1.64, -2.91);
  for (let i = 0; i < 9; i++) {
    const x = 0.46 + i * 0.37;
    g.box(0.364, 0.19, 0.06, i % 2 ? '#f3ead6' : s.main, x, 1.58, -2.86);
  }
  // The open bridge replaces the barrel on the same stretch of the lap.
  if (level) bridge(g, side);
  else g.at(BARREL.x, 0, BARREL.z, 0, () => { const n = 12, R = BARREL.r; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; if (Math.sin(a) < -0.8) continue; g.box(0.4, 0.09, BARREL.len, i % 2 ? '#a5744a' : '#94643e', Math.cos(a) * R, 0.55 + Math.sin(a) * R * 0.92, 0, [0, 0, a + Math.PI / 2]); } for (const z of [-0.85, 0.85]) for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; if (Math.sin(a) < -0.7) continue; g.box(0.38, 0.05, 0.14, '#5f6678', Math.cos(a) * (R + 0.06), 0.55 + Math.sin(a) * (R + 0.06) * 0.93, z, [0, 0, a + Math.PI / 2]); } });
  // Sand with treasures in it, a stump for the seesaw, bowls and a ball.
  g.cyl(1.05, 1.12, 0.14, 14, '#e6cd92', PIT.x, 0.1, PIT.z, undefined, 0.02); for (let i = 0; i < 12; i++) g.lump(0.17, i % 2 ? '#a8abb8' : '#c6c9d4', PIT.x + Math.cos(i * 0.5236) * 1.1, 0.12, PIT.z + Math.sin(i * 0.5236) * 1.1, 0.15, 0, 0.75); g.lump(0.42, '#d9bd7e', PIT.x + 0.5, 0.18, PIT.z - 0.42, 0.12, 1, 0.55); bone(g, PIT.x + 0.62, 0.42, PIT.z - 0.35, 0.6); bone(g, PIT.x - 0.55, 0.22, PIT.z + 0.55, 1.9, 0.9);
  g.cyl(0.24, 0.3, PLANK.y - 0.04, 9, '#8a6343', PLANK.x, PLANK.y / 2 - 0.02, PLANK.z); g.cyl(0.24, 0.24, 0.04, 9, '#d8b283', PLANK.x, PLANK.y - 0.03, PLANK.z);
  for (const [x, c] of [[-0.35, s.main], [0.12, s.trim]] as const) { g.cyl(0.2, 0.25, 0.14, 10, c, x + 1.2, 0.13, -1.06); g.cyl(0.16, 0.16, 0.02, 10, '#8a4a2c', x + 1.2, 0.205, -1.06); }
  return g.ground(0.72, 1.4);
}
/** The plank of the seesaw is a part of its own. */
export const plankGeo = (side: Side) => { const g = new Geo(78), s = WORN[side]; for (const k of [-1, 0, 1]) g.box(PLANK.half * 2, 0.09, 0.205, k ? '#bf864d' : '#daa465', 0, 0, k * 0.22);
  for (const x of [-1, 1]) for (const k of [-1, 1]) g.cyl(0.044, 0.044, 0.022, 6, '#51463c', x * 1.38, 0.05, k * 0.21); for (const k of [-1, 1]) { g.box(0.16, 0.1, 0.64, s.main, k * (PLANK.half - 0.1), 0.005, 0); g.box(0.1, 0.1, 0.64, s.trim, k * (PLANK.half - 0.4), 0.005, 0); } return g; };
export const PLANK_AT: [number, number, number] = [PLANK.x, PLANK.y, PLANK.z];
function ballGeo() {
  const g = new Geo(79);
  // Alternating stitched leather panels make the spin visible.
  for (let i=0; i<6; i++) {
    const panel = new THREE.SphereGeometry(0.15, 3, 8, i*Math.PI/3, Math.PI/3);
    g.add(panel, i%2 ? '#f8dfaf' : '#cb3524', 0,0,0);
    panel.dispose();
  }
  for (const k of [-1,1]) g.cyl(0.048,0.048,0.012,8,'#87512e',0,k*0.145,0);
  return g;
}

function duckGeo() {
  const g = new Geo(80);
  g.ball(0.42,'#efa62b',0,0.09,0,1,0.63);
  g.ball(0.29,'#ffd05b',0,0.45,0.23,1);
  g.box(0.29,0.095,0.24,'#df6127',0,0.4,0.55,[0.09,0,0]);
  g.box(0.21,0.12,0.27,'#f8c346',0,0.22,-0.36,[0.52,0,0]);
  for (const k of [-1,1]) {
    g.ball(0.05,'#392622',0.17*k,0.51,0.44,1);
    g.ball(0.2,'#ffdb75',0.27*k,0.15,-0.06,1,0.63);
  }
  return g;
}

/** The way round the yard, through the barrel. */
const LAP: [number, number][] = [[-2.75, 1.9], [-2.75, 0.4], [-2.7, -0.92], [-1.6, -1.07], [-0.63, -0.72], [-0.44, 0.9], [-0.52, 2.22], [-1.45, 2.87], [-2.46, 2.58]];
const lap = (() => { const c = new THREE.CatmullRomCurve3(LAP.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal'), L = c.getLength(); return { L, at: (d: number, v: THREE.Vector3) => c.getPointAt((((d / L) % 1) + 1) % 1, v) }; })();
const SIZE = 0.82;
/** The small dachshunds of one yard. Those that are out defending their ruler are missing here. */
export class Litter {
  private pups: Pet[]; private ball: Toy; private t = Math.random() * 40; private run = 0; private v = 0; private ride = { x: 0, dir: 1, rest: 1, tilt: 0.18, fall: 0 }; private p = new THREE.Vector3(); private q = new THREE.Vector3(); private counts: [number, number] = [0, 0];
  private at: THREE.Vector3; private turn: number; private plank: THREE.Object3D; private raised: boolean;
  /** `turn` is the angle of the yard; everything below is in its own frame. */
  constructor(side: Side, at: THREE.Vector3, plank: THREE.Object3D, turn = 0, raised = false) {
    this.at = at; this.turn = turn; this.plank = plank; this.raised = raised;
    this.pups = COATS.map((c, i) => { const q = new Pet(c, SIZE, WORN[side][i % 2 ? 'trim' : 'main'], { x: at.x, z: at.z }, raised ? WORN[side] : undefined); q.root.visible = false; q.onEarth = null; q.show(); return q; });
    this.ball = toy('pupball',ballGeo);
  }
  set(pups: [number, number]) { this.counts = pups; }
  dispose() { for (const q of this.pups) q.hide(); crowd.people.delete(this.ball); }
  /** From the frame of the yard to the land. */
  private spot(x: number, z: number) { const c = Math.cos(this.turn), s = Math.sin(this.turn); return { x: this.at.x + x * c + z * s, z: this.at.z + z * c - x * s }; }
  private put(q: Pet, x: number, z: number, dt: number, y = FLOOR, moving = 0) {
    const p = this.spot(x, z);
    q.at.x = p.x; q.at.z = p.z; q.moving = moving;
    q.root.rotation.x = q.root.rotation.z = 0;
    q.root.position.set(p.x, this.at.y + y, p.z);
    q.heading += this.turn;
    q.update(dt);
    q.heading -= this.turn;
  }
  private chase(q: Pet, x: number, z: number, dt: number) {
    if (q.moving === 0 && this.v > 0) q.root.rotation.y = q.heading + this.turn;
    this.put(q, x, z, dt, FLOOR, this.v);
    if (!this.raised || Math.abs(x - BARREL.x) > 1.35) return;
    // Support both ends of a long dog as it goes over the crest.
    const along = Math.cos(q.root.rotation.y - this.turn), half = SIZE * 0.62;
    const front = rise(z + along * half), rear = rise(z - along * half);
    const center = Math.abs(x - BARREL.x) <= 0.67 ? (front + rear) / 2 : 0;
    q.root.position.y += center;
    if (center) q.root.rotation.x = Math.atan2(rear - front, 2 * half);
    const c = Math.cos(this.turn), s = Math.sin(this.turn);
    q.clearSurface((dx, dz) => {
      const onBridge = Math.abs(x + dx * c - dz * s - BARREL.x) < 0.74;
      return (onBridge ? rise(z + dx * s + dz * c) + 0.02 : 0) - center;
    });
  }
  update(dt: number, on: boolean) {
    const [up, bed] = this.counts; this.t += dt; const t = this.t; this.pups.forEach((q, i) => { q.root.visible = on && i < up + bed; }); this.ball.root.visible = on; if (!on) return;
    const r = this.ride, rider = up > 2;
    for (let i = up; i < up + bed && i < 4; i++) { const b = BEDS[i - up], q = this.pups[i]; q.nurse(true); q.trick = 'sleep'; q.face(this.turn); q.heading = 0; this.put(q, b.x, b.z + 0.1, dt, 0.34); }
    for (let i = 0; i < Math.min(up, 4); i++) this.pups[i].nurse(false);
    // The first two chase each other, stopping now and then to tug on the ball.
    if (up > 0) {
      const beat = t % 17, a = this.pups[0], b = up > 1 ? this.pups[1] : null;
      // Only turn to tug when both have cleared the obstacle.
      const spot = lap.at(this.run, this.p);
      const clear = spot.x >= -0.75 && spot.z >= 0.65;
      const want = beat < 12 ? 3.4 : clear ? 0 : 2;
      this.v += (want - this.v) * Math.min(1, dt * 3.5);
      this.run += this.v * dt;
      const quiet = this.v < 0.15;
      const first = lap.at(this.run, this.p), ahead = lap.at(this.run + 0.4, this.q); a.heading = Math.atan2(ahead.x - first.x, ahead.z - first.z); const ax = first.x, az = first.z; let bx = 0, bz = 0;
      if (b) { const gap = 2.28, w = lap.at(this.run - gap, this.q); bx = w.x; bz = w.z; const n = lap.at(this.run - gap + 0.4, this.q); b.heading = quiet ? Math.atan2(ax - bx, az - bz) : Math.atan2(n.x - bx, n.z - bz); if (quiet) a.heading = Math.atan2(bx - ax, bz - az); }
      a.trick = quiet && !b ? (beat > 14 ? 'sit' : 'sniff') : beat > 14.6 ? 'tug' : 'bow'; this.chase(a, ax, az, dt); if (b) { b.trick = beat > 14.6 ? 'tug' : beat > 13.2 ? 'bark' : 'bow'; this.chase(b, bx, bz, dt); }
      a.mouth.updateWorldMatrix(true, false); this.ball.root.position.setFromMatrixPosition(a.mouth.matrixWorld); this.ball.root.scale.setScalar(SIZE * 1.3);
    } else { const p = this.spot(-1.2, 1.6); this.ball.root.position.set(p.x, this.at.y + 0.2, p.z); this.ball.root.scale.setScalar(SIZE * 1.3); }
    // The third walks up the plank until it tips, slides a little, looks surprised, and turns round.
    if (rider) {
      const q = this.pups[2], stop = PLANK.half - 1.08; let speed = 0; if (r.rest > 0) { r.rest -= dt; if (r.rest <= 0) r.dir = -r.dir; } else { speed = 0.85; r.x += r.dir * speed * dt; if (Math.abs(r.x) > stop) { r.x = Math.sign(r.x) * stop; r.rest = 1.7; } }
      const goal = Math.max(-0.18, Math.min(0.18, r.x * 1.4)), fast = Math.sign(goal) !== Math.sign(r.tilt); r.fall += (goal - r.tilt) * dt * (fast ? 26 : 60); r.fall *= Math.exp(-dt * 5); r.tilt += r.fall * dt; if (Math.abs(r.tilt) > 0.19) { r.tilt = Math.sign(r.tilt) * 0.19; r.fall *= -0.35; }
      const way = q.root.rotation.y - this.turn, left = r.dir * Math.PI / 2 - way;
      q.face(q.root.rotation.y + Math.atan2(Math.sin(left), Math.cos(left)) * Math.min(1, dt * 6));
      q.heading -= this.turn;
      q.trick = r.rest > 0.9 ? 'bow' : 'stand';
      this.put(q, PLANK.x + Math.cos(r.tilt) * r.x, PLANK.z, dt, PLANK.y + 0.06 - Math.sin(r.tilt) * r.x, speed);
      // Rotate around the plank axis even while turning across it.
      const sin = Math.sin(r.tilt);
      q.root.rotation.x = Math.atan2(sin * Math.sin(q.heading), Math.cos(r.tilt));
      q.root.rotation.z = -Math.asin(sin * Math.cos(q.heading));
    } else r.tilt += (0.18 - r.tilt) * Math.min(1, dt * 3);
    this.plank.rotation.z = -r.tilt;
    // The fourth looks for bones in the sand, finds one now and then, and cannot believe its luck.
    if (up > 3) { const q = this.pups[3], beat = t % 15; q.trick = beat < 8 ? 'dig' : beat < 9 ? 'shake' : beat < 11.5 ? 'beg' : beat < 13 ? 'bow' : 'sniff'; q.heading = beat < 8.5 ? 0.9 : -0.5 + Math.sin(beat) * 0.3; this.put(q, PIT.x - 0.18, PIT.z - 0.05, dt, 0.19); }
  }
}

const TRACK = 2.48, HOOP = 0.69;
function obstacles(g: Geo, side: Side) {
  const s = WORN[side];
  // Front hoop and rear hurdle lie across opposite tangents of the same lap.
  g.at(0,0,0,-HOOP,() => {
    for (const k of [-1,1]) {
      const x = TRACK + k*1.03;
      g.box(0.27,0.16,0.79,C.timber,x,0.17,0);
      g.box(0.15,1.14,0.15,C.timber,x,0.78,0);
      g.box(0.2,0.18,0.21,s.trim,x,0.38,0);
      const post = -TRACK + k*0.95;
      g.box(0.27,0.15,0.66,C.timber,post,0.17,0);
      g.box(0.18,1.03,0.18,s.main,post,0.62,0);
      g.ball(0.14,C.gold,post,1.19,0,1);
    }
    for (let i=-3; i<=3; i++) g.box(0.25,0.16,0.12,i%2 ? '#f9e6bb' : '#c24329',-TRACK+i*0.25,0.5,0);
    const n=20, radius=1.01, length=2*radius*Math.tan(Math.PI/n);
    for (let i=0; i<n; i++) {
      const a=i*Math.PI*2/n;
      g.box(0.20,length+0.018,0.23,i%2 ? '#fff0c8' : '#c53821',TRACK+radius*Math.cos(a),1.31+radius*Math.sin(a),0,[0,0,a]);
    }
  });
}
export function sectionGeo(side: Side, section: YardSection, openings = 0, land: Biome = 'meadow') {
  const { g, r, s } = yardBase(side, openings, land, section);
  if (section === 'dogrun') {
    obstacles(g,side);
    for (const k of [-1,1]) {
      g.at(k * 3.35, 0, -3.27, 0, () => {
        g.cyl(0.065,0.11,2.52,7,C.timber,0,1.26,0);
        g.ball(0.16,C.gold,0,2.58,0,1);
        for (let i = 0; i < 6; i++) {
          const y = 2.42 - i * 0.14;
          g.box(1.13 - i * 0.17, 0.15, 0.06, i === 1 || i === 4 ? s.trim : s.main, -k * (0.57 - i * 0.085), y, Math.sin(i) * 0.025);
        }
      });
    }
    // A giant painted paw in the grass at the centre.
    g.cyl(1.36, 1.42, 0.08, 16, s.trim, 0, 0.14, 0);
    g.cyl(1.23, 1.23, 0.06, 16, s.cloak, 0, 0.2, 0);
    for (const [x,z,radius] of [[0,0.35,0.53],[-0.74,-0.15,0.22],[-0.29,-0.63,0.24],[0.29,-0.63,0.24],[0.74,-0.15,0.22]])
      g.cyl(radius, radius, 0.06, 10, '#ffe2a1', x, 0.25, z);
  } else {
    // Shallow water with a stone rim, reeds and lily pads below the running path.
    g.cyl(1.68,1.73,0.11,20,'#72d5c7',0,0.15,0);
    g.cyl(1.41,1.41,0.03,20,'#36acae',0,0.21,0);
    g.cyl(1.08,1.08,0.02,16,'#318fa4',0,0.23,0);
    for (let i = 0; i < 26; i++) {
      const a = i * Math.PI / 13;
      g.lump(0.22 + 0.06 * r(), i % 3 ? '#c1b6a1' : '#98968b', 1.67 * Math.cos(a), 0.18, 1.67 * Math.sin(a), 0.12, 0, 0.7);
    }
    for (const k of [-1,1]) {
      for (let i = 0; i < 6; i++) {
        const x = k * (0.58 + 0.13*i), z = -Math.sqrt(2.18 - x*x), y = 0.55 + r()*0.54;
        g.cyl(0.026,0.05,y,5,'#67802d',x,y/2+0.19,z);
        g.cyl(0.07,0.07,0.29,6,'#94592d',x,y+0.19,z);
      }
      for (let i = 0; i < 3; i++) {
        const x = k * (0.57 + 0.25*i), z = k * 0.42 + Math.sin(i*3.8)*0.4;
        g.cyl(0.23,0.23,0.04,9,'#94bf45',x,0.26,z);
        if (!i) g.ball(0.135,'#ffb3bb',x,0.33,z,1,0.73);
      }
      for (let i = 0; i < 3; i++) g.box(0.43-i*0.1,0.014,0.04,'#b7eeea',0.15*k+0.15*i,0.25,k*(0.78+0.1*i));
    }
  }
  return g.ground(0.72, 1.4);
}

type Toy = ReturnType<typeof toy>;
function toy(key: string, model: () => Geo) {
  const root = new THREE.Object3D();
  wildPart(wildGeo(key,model), root);
  const prop = { root, side: WILD, tint: 0, ring: null, plain: true } as const;
  root.visible = false;
  crowd.people.add(prop);
  return prop;
}

/** Local puppies only. The four defenders and their health always belong to the kennel. */
export class Playmates {
  private pups: Pet[];
  private pond: {ball: Toy; duck: Toy} | null;
  private at: THREE.Vector3;
  private turn: number;
  private angle = Math.random() * Math.PI * 2;
  constructor(side: Side, section: YardSection, at: THREE.Vector3, turn: number) {
    this.at = at;
    this.turn = turn;
    this.pond = section === 'dogpond' ? {ball: toy('pupball',ballGeo), duck: toy('pupduck',duckGeo)} : null;
    if (this.pond) this.pond.ball.root.scale.setScalar(1.6);
    this.pups = (this.pond ? [1,3] : [0,2]).map(i => {
      const q = new Pet(COATS[i], 0.78, WORN[side].trim, { x:at.x, z:at.z });
      q.onEarth = null;
      q.root.visible = false;
      q.show();
      return q;
    });
  }
  update(dt: number, on: boolean) {
    for (const q of this.pups) q.root.visible = on;
    if (this.pond) this.pond.ball.root.visible = this.pond.duck.root.visible = on;
    if (!on) return;
    const speed = this.pond ? 3.1 : 3.65;
    this.angle += dt * speed / TRACK;
    for (const [i,q] of this.pups.entries()) {
      const a = this.pond ? this.angle - i*1.15 : this.angle + HOOP - Math.PI/2 - i*2.33;
      const angle = a - this.turn;
      const x = this.at.x + TRACK * Math.cos(angle), z = this.at.z + TRACK * Math.sin(angle);
      const lift = this.pond ? 0 : 0.76 * Math.max(0, 1 - (TRACK * Math.sin(a-HOOP) / 1.67) ** 2);
      q.at.x = x; q.at.z = z;
      q.root.position.set(x, this.at.y + FLOOR + lift, z);
      q.face(-angle - (this.pond ? 0.25 : 0));
      q.moving = speed;
      q.update(dt);
    }
    if (this.pond) {
      const {ball,duck} = this.pond;
      this.nudge(ball.root);
      duck.root.position.set(this.at.x, this.at.y + 0.24 + 0.025*Math.sin(3*this.angle), this.at.z);
      duck.root.rotation.set(0.09*Math.sin(3*this.angle), this.turn + 0.85 + 0.38*Math.sin(this.angle), 0.07*Math.cos(4*this.angle), 'YXZ');
    }
  }
  private nudge(ball: THREE.Object3D) {
    // Each tap sends the ball ahead. A short second bounce loses height,
    // then the ball rolls until the leader's muzzle catches up.
    const t = (this.angle / 2) % 1;
    const lead = 0.5 + 0.44 * 4*t*(1-t), a = this.angle + lead - this.turn;
    const flight = (u: number) => 4*u*(1-u);
    const bounce = t < 0.44 ? 0.48*flight(t/0.44) : t < 0.7 ? 0.16*flight((t-0.44)/0.26) : 0;
    const touch = 1 - THREE.MathUtils.smoothstep(Math.min(t,1-t),0,0.16);
    const y = this.at.y + FLOOR + 0.24;
    if (touch) {
      const dog = this.pups[0];
      dog.mouth.getWorldPosition(ball.position);
      ball.position.x += 0.26*Math.sin(dog.heading);
      ball.position.z += 0.26*Math.cos(dog.heading);
    }
    ball.position.set(
      THREE.MathUtils.lerp(this.at.x + TRACK*Math.cos(a), ball.position.x, touch),
      THREE.MathUtils.lerp(y + bounce, Math.max(y,ball.position.y), touch),
      THREE.MathUtils.lerp(this.at.z + TRACK*Math.sin(a), ball.position.z, touch)
    );
    ball.rotation.set((this.angle+lead)*TRACK/0.24, -a, 0.8, 'YXZ');
  }
  dispose() {
    for (const q of this.pups) q.hide();
    if (this.pond) {
      crowd.people.delete(this.pond.ball);
      crowd.people.delete(this.pond.duck);
    }
  }
}
