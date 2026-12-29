import { well } from './scenes.ts';
import { isYardSection } from '../../../shared/types.ts';
import { bedModel, isField, joinedWidth, layouts, rail, sections, single, type Layout, type Plot } from './fields.ts';
import { EAVES, isStore, storeGeo, storeRoof } from './stores.ts';
import { militaryModels } from './military.ts';
import { garden, civicModels } from './civic.ts';
import * as THREE from 'three';
import { CASTLES, CASTLE_SCALE, MAP, OPEN, biomeAt, type Biome } from '../../../shared/map.ts';
import type { Side, TowerView } from '../../../shared/types.ts';
import { besideYard, SIZE, extensionCost, cottageTier, isWall, diagonal, wallScale, localOffset, type Thing } from '../../../shared/siege.ts';
import { WILD, wildGeo, wildPart } from './beasts.ts';
import { crowd } from './crowd.ts';
import { KINDS, extendedMotion, type Moving, MOVING, shaftGeo, smithyGeo, PATCHES, patchAt, bakeryGeo, barracksGeo, cottageGeo, farmGeo, gateGeo, hutGeo, leafGeo, millGeo, quarryGeo, rampartGeo } from './strong.ts';
import { gustAt } from './breeze.ts';
import { Litter, Playmates, sectionGeo, playgroundGeo } from './playground.ts';
import { brazier, cloth, flag, masonry, slit, soil, spire } from './parts.ts';
import { LAND } from './theme.ts';
import { C, Geo, ROOF, U, WORN, glowMat, rng, facadeMat } from './geo.ts';

/** One piece of wall lies along local z, `CFG.wall.len` long. Posts overlap, so that corners close. */
export function wallGeo(side: Side, level: number) {
  const g = new Geo(31 + level), r = rng(8 + level), s = WORN[side];
  if (level === 0) {
    // Sharpened logs lashed together over an earth bank.
    for (let i = 0; i < 10; i++) { const z = -1.98 + i * 0.44, h = 2.55 + (i % 2) * 0.24 + r() * 0.14, c = ['#8a6343', '#7a553c', '#96704c'][i % 3], e = (r() - 0.5) * 0.07; g.loft([[0, -0.1, z, 0.25], [e * 0.5, h * 0.5, z, 0.235], [e, h, z, 0.22]], 7, c, undefined, 0.1); g.cone(0.22, 0.5, 7, '#cda470', e, h + 0.24, z); if (i % 3 === 1) g.box(0.06, 0.3, 0.1, '#5f4433', 0.22, 1 + r(), z); }
    for (const y of [0.8, 1.95]) for (const k of [-1, 1]) { g.cyl(0.08, 0.08, 4.3, 6, C.timberDark, k * 0.29, y, 0, [Math.PI / 2, 0, 0]); for (let i = 0; i < 5; i++) g.box(0.2, 0.3, 0.09, '#c9b07c', k * 0.28, y, -1.76 + i * 0.88, undefined, 0.08); } for (const z of [-1.4, 1.4]) g.box(0.13, 2.3, 0.15, C.timber, -0.85, 0.95, z, [0, 0, -0.6]);
    for (let i = 0; i < 7; i++) for (const k of [-1, 1]) g.lump(0.42, i % 2 ? '#7d6a4c' : '#8a7755', k * 0.32, 0.02, -1.9 + i * 0.63, 0.2, 1, 0.55);
    g.at(0.32, 1.4, 0, Math.PI / 2, () => { g.cyl(0.46, 0.46, 0.09, 12, s.trim, 0, 0, 0.02, [Math.PI / 2, 0, 0]); g.cyl(0.38, 0.38, 0.12, 12, s.main, 0, 0, 0.03, [Math.PI / 2, 0, 0]); g.box(0.7, 0.1, 0.03, s.trim, 0, 0, 0.09, [0, 0, 0.785]); g.ball(0.1, C.gold, 0, 0, 0.1, 1); });
  } else {
    g.box(1.1, 3, 4.15, C.stone, 0, 1.6, 0); for (const k of [-1, 1]) g.at(0, 0, 0, (k * Math.PI) / 2, () => { g.quad([-2.15, 0, 0.92], [2.15, 0, 0.92], [2.1, 0.85, 0.6], [-2.1, 0.85, 0.6], C.stoneDark); g.box(4.2, 0.14, 0.2, C.stoneLight, 0, 0.88, 0.55); for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if (r() > 0.22) g.box(0.76 - r() * 0.08, 0.36, 0.1, [C.stone, C.stoneLight, '#8a8ea0', C.stoneDark][Math.floor(r() * 3.4)], -1.66 + x * 0.82 + (y % 2 ? 0.14 : -0.14), 1.16 + y * 0.41, 0.55, undefined, 0.09); for (let i = 0; i < 6; i++) g.box(0.24, 0.3, 0.26, C.stoneDark, -1.8 + i * 0.72, 2.95, 0.66); });
    for (const z of [-1.95, 1.95]) g.box(1.36, 3.1, 0.34, '#767a8a', 0, 1.55, z); g.box(1.66, 0.22, 4.3, C.stoneLight, 0, 3.18, 0);
    for (const x of [-0.66, 0.66]) { g.box(0.26, 0.3, 4.3, C.stone, x, 3.42, 0); for (let i = 0; i < 4; i++) { g.box(0.32, 0.6, 0.66, C.stoneLight, x, 3.72, -1.6 + i * 1.07, undefined, 0.07); g.box(0.42, 0.1, 0.76, '#b3b5c0', x, 4.05, -1.6 + i * 1.07); } }
    for (const k of [-1, 1]) g.at(k * 0.62, 2.88, 0, (k * Math.PI) / 2, () => cloth(g, s, 0.95, 1.75));
  }
  return g.ground(0.62, 2);
}
export function trapGeo(side: Side) {
  const g = new Geo(41), s = WORN[side], r = rng(6);
  // A dark hole with sharp stakes, loose earth around it and branches that were meant to hide it.
  g.cyl(1.7, 1.55, 0.08, 12, '#2b1f1b', 0, 0.05, 0); g.cyl(1.05, 1.05, 0.05, 11, '#191214', 0, 0.09, 0); for (let i = 0; i < 11; i++) { const a = i * 2.4, d = 0.25 + Math.sqrt(i / 11) * 1.15, h = 0.75 + r() * 0.35, x = Math.cos(a) * d, z = Math.sin(a) * d; g.cyl(0.06, 0.1, h, 6, '#8a6343', x, h / 2, z, [(r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3]); g.cone(0.075, 0.3, 5, '#e0bd88', x, h + 0.1, z, [(r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3]); }
  for (let i = 0; i < 18; i++) { const a = i * 0.349, d = 1.68 + r() * 0.2; g.lump(0.2 + r() * 0.17, ['#8a7352', '#a08a62', '#75603f'][i % 3], Math.cos(a) * d, 0.05, Math.sin(a) * d, 0.2, 1, 0.6); } for (let i = 0; i < 7; i++) { const a = r() * 6.28; g.at(Math.cos(a) * 1.35, 0.34, Math.sin(a) * 1.35, r() * 6, () => { g.cyl(0.035, 0.05, 1.7, 5, '#7a5a3c', 0, 0, 0, [Math.PI / 2, 0, 0]); for (let k = 0; k < 4; k++) g.tri([0, 0.02, -0.5 + k * 0.3], [k % 2 ? 0.32 : -0.32, 0.1, -0.3 + k * 0.3], [0, 0.02, -0.32 + k * 0.3], '#7f9a56', 0.8 + r() * 0.4); }); }
  g.at(1.55, 0, 1.15, 0, () => flag(g, 1.5, s.main, s.trim, 0.8)); return g;
}

type Kind = Exclude<TowerView['kind'], 'tower'>;
/** What stands before a building is finished: a plot, poles and planks, in three storeys that go up one after another. */
export function scaffoldGeo(kind: Kind, storey: number, land: Biome = 'meadow') {
  const g = new Geo(400 + storey), r = rng(12 + storey), wall = kind === 'wall' || kind === 'gate', [W, D] = wall ? [2.6, 4.1] : kind === 'trap' ? [3.4, 3.4] : kind === 'barracks' ? [11.4, 7.4] : SIZE[kind as keyof typeof SIZE], w = W / 2 - 0.35, d = D / 2 - 0.35, low = kind === 'orchard' || kind === 'hopyard' || kind === 'farm' || kind === 'trap', H = low ? 0 : 1.75, y0 = storey * H;
  if (storey === 0) {
    soil(g, r, W * 0.92, D * 0.92, ['#9a7a54', '#91714c', '#a4845e'], LAND[land].ground, 0.15); for (let i = 0; i < 10; i++) g.lump(0.2 + r() * 0.22, r() > 0.5 ? '#a88a62' : '#87694a', (r() - 0.5) * W * 0.8, 0.08, (r() - 0.5) * D * 0.8, 0.25, 0, 0.6);
    for (const x of [-1, 1]) for (const z of [-1, 1]) g.box(0.14, 0.75, 0.14, '#b08a5c', x * w, 0.35, z * d); for (const z of [-1, 1]) g.box(W * 0.86, 0.03, 0.03, '#efe6d2', 0, 0.62, z * d); for (const x of [-1, 1]) g.box(0.03, 0.03, D * 0.86, '#efe6d2', x * w, 0.62, 0);
    if (!wall) { for (let i = 0; i < 5; i++) g.box(0.28, 0.1, 2, ['#d8b283', '#c99f6c'][i % 2], w * 0.55 + (i % 3) * 0.3, 0.16 + Math.floor(i / 3) * 0.11, d * 0.62, [0, 0.35, 0]); for (let i = 0; i < 6; i++) g.box(0.5, 0.32, 0.4, i % 2 ? '#a8abb8' : '#8f93a2', -w * 0.6 + (i % 3) * 0.55, 0.22 + Math.floor(i / 3) * 0.33, d * 0.68, [0, i * 0.2, 0]); }
    if (low) return g;
  }
  const nx = Math.max(1, Math.round(W / 2.6)), nz = Math.max(1, Math.round(D / 2.6)); for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) { if (i > 0 && i < nx && k > 0 && k < nz) continue; const x = -w + (2 * w * i) / nx, z = -d + (2 * d * k) / nz; g.box(0.15, H + 0.35, 0.15, (i + k) % 2 ? '#b08a5c' : '#a07a50', x, y0 + H / 2 + 0.1, z, [(r() - 0.5) * 0.03, 0, (r() - 0.5) * 0.03]); }
  for (const z of [-1, 1]) { g.box(2 * w + 0.4, 0.11, 0.11, '#9a744c', 0, y0 + H, z * d); for (let i = 0; i < nx; i++) g.box(0.09, Math.hypot(H, (2 * w) / nx), 0.09, '#a88458', -w + (2 * w * (i + 0.5)) / nx, y0 + H / 2, z * d, [0, 0, (i + storey) % 2 ? Math.atan((2 * w) / nx / H) : -Math.atan((2 * w) / nx / H)]); } for (const x of [-1, 1]) g.box(0.11, 0.11, 2 * d + 0.4, '#9a744c', x * w, y0 + H, 0);
  // Walkways of planks on every storey, and a ladder up.
  for (const z of [-1, 1]) for (let i = 0; i < nx * 2; i++) g.box((2 * w) / (nx * 2) - 0.05, 0.07, 0.6, i % 2 ? '#d0a878' : '#c0986a', -w + (2 * w * (i + 0.5)) / (nx * 2), y0 + H + 0.09, z * (d - 0.32)); for (const k of [-0.22, 0.22]) g.box(0.07, H + 0.6, 0.07, '#8a6343', w * 0.4 + k, y0 + H / 2 + 0.2, d + 0.22, [-0.12, 0, 0]); for (let i = 0; i < 5; i++) g.box(0.44, 0.06, 0.06, '#b08a5c', w * 0.4, y0 + 0.25 + i * 0.36, d + 0.36 - i * 0.045);
  // The house itself is only posts and beams so far.
  if (!wall) { const a = w * 0.68, b = d * 0.68; for (const x of [-1, 0, 1]) for (const z of [-1, 1]) g.box(0.24, H, 0.24, '#7d5a40', x * a, y0 + H / 2, z * b); for (const z of [-1, 1]) g.box(2 * a, 0.2, 0.2, '#6a4c3a', 0, y0 + H, z * b); for (const x of [-1, 1]) g.box(0.2, 0.2, 2 * b, '#6a4c3a', x * a, y0 + H, 0); }
  return g;
}
/** Which of the looks a building at this place has. The same for both players. */
const cottages = [[0, 3], [2, 4], [1, 5]];
export const look = (kind: Kind, x: number, z: number, owner: Side = 0) => {
  const n = (KINDS as Partial<Record<Kind, number>>)[kind];
  if (!n) return 0;
  const seed = (((Math.sin(Math.round(x) * 12.99 + Math.round(z) * 78.23) * 43758.55) % 1) + 1) % 1;
  if (kind === 'cottage') return cottages[cottageTier(owner, { x, z })][Math.floor(seed * 2)];
  return Math.floor(seed * n);
};
export const MODEL: Record<Kind, (s: Side, level: number, land?: Biome) => Geo> = { ...militaryModels, ...civicModels,
  well: () => {
    const g = new Geo(411);
    g.at(0,0,0,0,()=>well(g,g),.72);
    return g;
  }, barn: (s) => storeGeo(s, 'barn'), depot: (s) => storeGeo(s, 'depot'), armory: (s) => storeGeo(s, 'armory'), wall: (s, l) => (OPEN ? rampartGeo(s, l) : wallGeo(s, l)), trap: trapGeo, gate: gateGeo, barracks: (s, _, land) => barracksGeo(s, true, land), cottage: (s,v) => cottageGeo(s,v), hut: hutGeo, farm: (s, _, land) => farmGeo(s, 0, 'all', land), quarry: (s, _, land) => quarryGeo(s, land), mill: s => millGeo(s), bakery: s => bakeryGeo(s), shaft: (s, _, land) => shaftGeo(s, land), smithy: s => smithyGeo(s), playground: (s,v,land) => playgroundGeo(s,v,0,land),
  dogrun: (s,_,land) => sectionGeo(s,'dogrun',0,land), dogpond: (s,_,land) => sectionGeo(s,'dogpond',0,land) };
/** Everything that is built except towers. A wall or a pit in the valley. Walls sink like a gate when their own people pass. */
export class Piece {
  damage = 0;
  root = new THREE.Group(); top = 3; tint = 0; ring = null; plain = true; private hull: THREE.Object3D | null = null; private fall = -1; private gate = 0; open = false; private built = 1; readonly crowdSide = WILD;
  readonly owner: Side; readonly kind: Kind; private leaf: THREE.Object3D | null = null; private parts: THREE.Object3D[] = []; private t = Math.random() * 9; private pop = 0; private frame: THREE.Object3D[] = []; /** Called once when the last plank is in place. */ onDone: (() => void) | null = null; private crops: THREE.Object3D[] = []; private grown = Array(PATCHES).fill(1) as number[];
  /** The scythe or a hand reached (x, z): the patch right there falls, and grows again later. */
  reap(x: number, z: number, all: boolean) { const at = localOffset(this.plot, x - this.plot.x, z - this.plot.z), i = patchAt(at.x / (this.field.style === 'single' ? 1 : joinedWidth), at.z); this.grown[i] = all ? 0.12 : Math.max(0.12, this.grown[i] - 0.45); }
  private playmates: Playmates | null = null;
  private openings = 0;
  /** Bits in local coordinates, ordered +z, +x, -z, -x. */
  joinYard(plots: readonly Thing[]) {
    this.openings = 0;
    for (const q of plots) {
      if (!(this.kind === 'playground' ? isYardSection(q.kind) : q.kind === 'playground') || !besideYard(this.plot, q)) continue;
      const {x,z} = localOffset(this.plot, q.x - this.plot.x, q.z - this.plot.z);
      this.openings |= z > 0 ? 1 : x > 0 ? 2 : z < 0 ? 4 : 8;
    }
  }
  private clearDogs() {
    this.playmates?.dispose();
    this.playmates = null;
    this.litter?.dispose();
    this.litter = null;
  }
  /** The dachshunds of a playground. */ litter: Litter | null = null; near = true; private kick = 0; private given = 2; /** Blows to the marks in the yard, one for each moving part. */ private marks = [0, 0, 0, 0];
  /** The worker's hands or tool have met what he works on. */
  stroke(task: string, mark = 0) { if (task === 'quench') this.given = this.given >= 5 ? 1 : this.given + 1; if (mark) { this.marks[mark] = 1; if (task === 'blow') this.kick = 1; return; } this.kick = 1; if (task === 'lay') this.given = this.given >= 5 ? 1 : this.given + 1; else if (task === 'pour') this.given = Math.min(5, this.given + 2); else if (task === 'scoop') this.given = Math.max(0, this.given - 0.5); }
  /** The roof of a house for goods. It comes off while `bare`, so that its owner sees what he has. */
  private roof: THREE.Object3D | null = null; private lid = 1; private bare = false;
  unroof(bare: boolean) { this.bare = bare; }
  /** How high it stands now: a house without its roof ends at the walls. */
  get tall() { return this.bare ? 3 : this.top; }
  /** Somebody touched the building: it gives a little jump. */
  nudge() { this.pop = Math.max(this.pop, 0.8); }
  private motions: Moving[] = []; private readonly plot: Thing;
  private readonly longWall: boolean;
  private readonly land: Biome; readonly kindOf: number; busy = false; get side() { return WILD; } private shown = '';
  constructor(owner: Side, kind: Kind, x: number, y: number, z: number, rot: number, crop?: TowerView['crop']) { this.land = biomeAt({ x, z }); this.plot = { x, z, kind, rot }; this.owner = owner; this.kind = kind; this.kindOf = kind === 'orchard' && crop ? bedModel[crop] : look(kind, x, z, owner); this.root.position.set(x, y - 0.08, z); this.root.rotation.y = rot;
    this.longWall = OPEN && kind === 'wall' && !!diagonal(rot);
    if (OPEN && isWall(kind) && diagonal(rot)) {
      this.root.rotation.y = diagonal(rot) * Math.PI / 4;
      if (kind === 'gate') this.root.scale.z = wallScale(rot);
    }
    if (OPEN && kind === 'hut') {
      const r = rng(x * 7919 + z * 101);
      this.root.rotation.y += (r() - 0.5) * 0.14;
      this.root.scale.y = 0.93 + r() * 0.14;
    }
    this.top = { well:4.7, bowyer:6.5, armorer:8, shieldmaker:6, engineer:8.5, barn: 6, depot: 6, armory: 5.5, wall: 3, trap: 0.5, gate: 6, barracks: 6.5, cottage: kind === 'cottage' ? 5.5 + cottageTier(owner, { x, z }) * 1.4 : 5.5, hut: 4, farm: 3.5, quarry: 4.5, mill: 8, bakery: 5.5, shaft: 6.4, smithy: 7, orchard:5, hopyard:5, brewery:8.5, inn:9.5, market:6.5, playground:2.6, dogrun:2.5, dogpond:1.6 }[kind]; crowd.people.add(this); }
  private field = single;
  setField(plan: Layout) {
    if (this.field.style === plan.style && this.field.fence === plan.fence) return;
    this.field = plan;
    this.set(0, this.built, this.busy, this.damage);
  }
  set(level: number, built: number, busy: boolean, damage = 0) {
    if (built < 1) this.field = single;
    if (this.kind === 'playground' && this.openings) level = 1;
    const extended = level > 0 && !!extensionCost(this.kind);
    const v = isField(this.kind) || this.kind === 'cottage' ? this.kindOf : this.kindOf || level, { style, fence } = this.field;
    const beds = this.kind === 'farm' || (this.kind === 'orchard' && v !== 0);
    const model = `${this.kind}${this.longWall ? '/long/' : ''}${MAP}/${this.land}/${WORN[this.owner].name}${v}/${style}/${extended}/${this.openings}`, key = model + '/' + fence;
    if (this.built < 1 && built === 1) { this.pop = 1; this.onDone?.(); }
    if (key !== this.shown) {
      this.clearDogs();
      this.shown = key;
      this.root.clear();
      this.frame = [];
      const body = wildGeo(model, () => {
        if (this.kind === 'playground') return playgroundGeo(this.owner, level, this.openings, this.land);
        if (isYardSection(this.kind)) return sectionGeo(this.owner, this.kind, this.openings, this.land);
        if (this.longWall) return rampartGeo(this.owner, level, true);
        if (beds) return farmGeo(this.owner, v, 'yard', this.land, style);
        if (this.kind === 'orchard' || this.kind === 'hopyard') return garden(this.owner, this.kind === 'hopyard', style);
        if (extended) {
          if (this.kind === 'bowyer') {
            const g = militaryModels.bowyer(this.owner);
            brazier(g,g,2.95,0,0.64,.85);
            return g;
          }
          if (this.kind === 'barracks') return barracksGeo(this.owner,true,this.land,true);
          if (this.kind === 'cottage') return cottageGeo(this.owner,v,true);
          if (this.kind === 'smithy') return smithyGeo(this.owner,true);
          if (this.kind === 'mill') return millGeo(this.owner,true);
          if (this.kind === 'bakery') return bakeryGeo(this.owner,true);
        }
        return MODEL[this.kind](this.owner, v, this.land);
      });
      this.hull = wildPart(body, this.root);
      // Recess the rails slightly so adjacent plots of different types never overlap.
      if (fence) sections.forEach(({ x, z, turn }, i) => {
        if (!(fence & (1 << i))) return;
        const section = wildPart(wildGeo('fieldRail', rail), this.hull!, x * (turn ? 0.975 : 1), 0, z * (turn ? 1 : 0.975));
        section.rotation.y = turn;
      });
      if (OPEN && this.kind === 'wall' && level === 0) {
        const { x, z } = this.root.position;
        // Flip just the timber model. The walkway, wall axis and stone upgrade stay aligned.
        if (rng(x * 7919 + z * 101)() < 0.5) this.hull.rotation.y = Math.PI;
      }
      if (isStore(this.kind)) { const kind = this.kind; this.roof = wildPart(wildGeo(`${model}roof`, () => storeRoof(this.owner, kind)), this.hull); this.roof.userData.geo.userData.structure = true; }
      this.motions = extended ? extendedMotion(this.kind,v) : MOVING[this.kind] ?? [];
      this.parts = this.motions.map((mv, i) => { const o = wildPart(wildGeo(`mv${this.kind}/${extended}/${i}${WORN[this.owner].name}`, () => mv.geo(this.owner)), this.hull!, ...mv.at); o.rotation.y = mv.turn; return o; }); this.crops = beds ? Array.from({ length: PATCHES }, (_, i) => wildPart(wildGeo(`crop${v}/${i}/${style}`, () => farmGeo(this.owner, v, i, this.land, style)), this.hull!)) : []; this.leaf = this.kind === 'gate' ? wildPart(wildGeo(`leaf${level}`, () => leafGeo(level)), this.hull) : null; } this.built = built; if (this.kind === 'playground' && built >= 1 && !this.litter) this.litter = new Litter(this.owner, this.root.position, this.parts[0], this.root.rotation.y, level > 0);
    if (isYardSection(this.kind) && this.openings && built >= 1 && !this.playmates)
      this.playmates = new Playmates(this.owner, this.kind, this.root.position, this.root.rotation.y);
    if (OPEN && this.hull && this.kind !== 'trap') {
      this.hull.userData.geo.userData.structure = true;
      this.damage = damage;
    }
    // First the scaffolding, storey by storey; the whole building appears when the work is done.
    if (built < 1 && !this.frame.length) this.frame = (this.kind === 'orchard' || this.kind === 'hopyard' || this.kind === 'farm' || this.kind === 'trap' ? [0] : this.kind === 'wall' ? [0, 1] : [0, 1, 2]).map((i) => wildPart(wildGeo(`sc${this.kind}${i}${this.land}`, () => scaffoldGeo(this.kind, i, this.land)), this.root, 0, 0, this.kind === 'barracks' ? -4.2 : 0)); if (built >= 1 && this.frame.length) { for (const f of this.frame) this.root.remove(f); this.frame = []; } this.frame.forEach((f, i) => { if (this.longWall) f.scale.z = Math.SQRT2; f.visible = built >= (i / this.frame.length) * 0.85; }); if (this.hull) this.hull.visible = built >= 1; void busy;
  }
  collapse() { this.fall = 0; this.clearDogs(); }
  update(dt: number) {
    if (this.fall >= 0) { this.fall += dt; this.root.position.y -= dt * 2.6; this.root.rotation.z = this.fall * 0.5; return this.fall < 1.3; }
    this.gate += ((this.open ? 1 : 0) - this.gate) * Math.min(1, dt * 7); this.t += dt; this.pop = Math.max(0, this.pop - dt * 2.2); if (this.roof) { this.lid += Math.sign((this.bare ? 0 : 1) - this.lid) * Math.min(dt * 2.5, Math.abs((this.bare ? 0 : 1) - this.lid)); this.roof.visible = this.lid > 0.03; this.roof.scale.y = Math.max(0.03, this.lid); this.roof.position.y = EAVES * (1 - this.lid); } this.crops.forEach((c, i) => { this.grown[i] = Math.min(1, this.grown[i] + dt / 34); const now = c.userData.h ?? 1, h = now + (this.grown[i] - now) * Math.min(1, dt * 9); c.userData.h = h; if (this.kindOf === 2) c.visible = h > 0.5; else { const p = this.root.position, g = gustAt(p.x + (i % 4) * 2 - 3, p.z + Math.floor(i / 4) * 2 - 3), s = g * (1 + Math.sin(this.t * 13 + i) * 0.3); c.scale.y = h * (1 - s * 0.16); c.position.x = s * 0.2 * U.uGust.value.x; c.position.z = s * 0.2 * U.uGust.value.y; } });
    this.parts.forEach((o, i) => {
      const motion = this.motions[i];
      const mark = motion.mark ?? ((this.kind === 'barracks' || this.kind === 'smithy') && i < 4 ? i : 0);
      motion.move(o, this.t, this.busy, mark ? this.marks[mark] : this.kick, this.given);
    });
    for (let i = 1; i < 4; i++) this.marks[i] = Math.max(0, this.marks[i] - dt * 3); this.kick = Math.max(0, this.kick - dt * 3); if (this.hull) { const p = this.litter || this.playmates ? 0 : this.pop, b = Math.sin(p * Math.PI * 2) * p * 0.09; this.hull.scale.set(1 - b * 0.6, 1 + b, 1 - b * 0.6); if (this.leaf) this.leaf.position.y = this.gate * 3.1; else this.hull.position.y = -this.gate * 2.75; } this.litter?.update(dt, this.near);
    this.playmates?.update(dt, this.near);
    return true;
  }
  dispose() { crowd.people.delete(this); this.clearDogs(); }
}

/** Use remembered buildings, just like the normal render pass. Never infer a neighbour in the fog. */
export function arrangeFields(keeps: Iterable<{ t: object; v: TowerView }>) {
  const plots: (Plot & { piece: Piece })[] = [];
  for (const { t, v } of keeps) if (isField(v.kind) && v.built === 1 && t instanceof Piece)
    plots.push({ x: v.x, z: v.z, side: v.side, kind: v.kind, crop: v.crop, rot: v.rot, piece: t });
  for (const [plot, plan] of layouts(plots)) plot.piece.setField(plan);
}

/** What every level adds to a castle: roofs and hoardings, then an outer ring, then the golden spire. */
export function buildForts(): { group: THREE.Group; tiers: THREE.Group[][] } {
  const group = new THREE.Group(), mat = facadeMat(), glow = glowMat(), T = 9.7;
  const tiers = CASTLES.map((_, side) => {
    const q = CASTLES[side], root = new THREE.Group(), team = ROOF[side]; root.position.set(q.x, 0, q.z); root.rotation.y = q.rot; root.scale.setScalar(CASTLE_SCALE); group.add(root); const corners: [number, number, number][] = [[-T, -T, 8.6], [T, -T, 8.6], [-T, T, 7.4], [T, T, 7.4]];
    return [0, 1, 2].map((lv) => {
      const g = new Geo(70 + lv), l = new Geo(1);
      if (lv === 0) {
        for (const [x, z, h] of corners) { for (const a of [-1, 1]) for (const b of [-1, 1]) { g.box(0.24, 2.1, 0.24, C.timber, x + a * 1.95, h + 2.3, z + b * 1.95); g.box(0.12, 1, 0.12, C.timberDark, x + a * 1.6, h + 2.95, z + b * 1.95, [0, 0, a * -0.75]); } g.box(4.9, 0.2, 4.9, C.timberDark, x, h + 3.3, z); spire(g, x, h + 3.35, z, 3.7, 3.4, 4, team, 0.785); }
        for (const s of [-1, 1]) { const x = s * (T + 0.55); g.box(1.9, 0.16, 14.6, '#7d5a45', x, 5.5, 0); g.box(0.12, 1.1, 14.6, C.timber, s * (T + 1.45), 6.05, 0); for (let i = -9; i <= 9; i++) g.box(0.16, 1.16, 0.62, i % 2 ? '#7a553c' : '#8a6343', s * (T + 1.5), 6.05, i * 0.78, undefined, 0.1); for (const e of [-1, 1]) g.box(1.5, 0.12, 14.9, e > 0 ? '#74564a' : '#6a4d42', x + e * 0.62, 7.75 - Math.abs(e) * 0.1, 0, [0, 0, e * -0.45]); for (let i = -3; i <= 3; i++) { g.box(0.16, 1.7, 0.16, C.timberDark, s * (T + 1.4), 6.7, i * 2.35); g.box(0.16, 1.7, 0.16, C.timberDark, s * (T + 1.15), 4.8, i * 2.35, [0, 0, s * 0.62]); } }
      } else if (lv === 1) {
        // Round towers beside the gate and between the corners, with fire on top.
        for (const [x, z] of [[-6, T + 2.6], [6, T + 2.6], [-T - 2.4, 0], [T + 2.4, 0], [0, -T - 2.2]]) g.at(x, 0, z, 0, () => l.at(x, 0, z, 0, () => {
          const r = rng(4); g.loft([[0, 0, 0, 2.85], [0, 1.5, 0, 2.35], [0, 6.9, 0, 2.15], [0, 7.6, 0, 2.6], [0, 8.4, 0, 2.6]], 12, C.stone, undefined, 0.05); g.cyl(2.42, 2.46, 0.2, 12, C.stoneLight, 0, 1.55, 0); g.cyl(2.34, 2.36, 0.18, 12, C.stoneLight, 0, 4.6, 0); g.cyl(2.7, 2.7, 0.16, 12, C.stoneLight, 0, 7.7, 0); for (let i = 0; i < 44; i++) { const y = 1.9 + Math.floor(r() * 11) * 0.45; g.at(0, 0, 0, r() * 6.283, () => g.box(0.66, 0.34, 0.12, r() > 0.5 ? C.stoneLight : C.stoneDark, 0, y, 2.36 - y * 0.035, undefined, 0.08)); }
          for (let i = 0; i < 9; i++) g.at(0, 0, 0, i * 0.698, () => { g.box(0.86, 0.78, 0.4, C.stoneLight, 0, 8.8, 2.4, undefined, 0.07); g.box(0.96, 0.12, 0.5, '#b3b5c0', 0, 9.24, 2.4); }); for (let i = 0; i < 4; i++) g.at(0, 0, 0, i * 1.571, () => l.at(0, 0, 0, i * 1.571, () => { slit(g, null, 0, 3.2, 2.26, 0.22, 0.9); slit(g, l, 0, 6, 2.14, 0.26, 0.9); })); g.cyl(0.2, 0.3, 1.3, 7, C.stoneDark, 0, 8.9, 0); brazier(g, l, 0, 9.5, 0, 1.5); g.at(0, 7.55, 2.68, 0, () => cloth(g, { main: team, trim: C.gold }, 1.2, 2.2));
        }));
        for (let i = 0; i < 12; i++) { const k = i % 4, o = (Math.floor(i / 4) - 1) * 4.4; if (Math.abs(o) < 1) continue; g.at(0, 0, 0, k * 1.5708, () => g.loft([[o, 0, T + 2.1, 0.75, 0.7], [o, 2.4, T + 1.35, 0.6, 0.4], [o, 4.3, T + 0.8, 0.5, 0.1]], 4, C.stoneDark)); }
      } else {
        // The spire over the keep, seen from everywhere.
        const r = rng(9); g.at(1.3, 0, -5.2, 0, () => l.at(1.3, 0, -5.2, 0, () => {
          g.box(5.2, 7.5, 5.2, C.stone, 0, 11.4, 0); masonry(g, r, 5.26, 5.26, 8.4, 14.9, 26); g.box(5.7, 0.2, 5.7, C.stoneLight, 0, 11.3, 0); g.box(5.5, 0.16, 5.5, '#8d90a0', 0, 11.12, 0); for (let k = 0; k < 4; k++) g.at(0, 0, 0, k * 1.5708, () => l.at(0, 0, 0, k * 1.5708, () => { slit(g, l, 0, 13, 2.62, 0.8, 1.7); slit(g, l, -1.5, 9.7, 2.62, 0.4, 1); slit(g, l, 1.5, 9.7, 2.62, 0.4, 1); for (const o of [-1.9, -0.95, 0, 0.95, 1.9]) g.loft([[o, 14.3, 2.55, 0.14, 0.1], [o, 14.85, 2.9, 0.18, 0.26]], 4, C.stoneDark); g.box(6, 0.8, 0.34, C.stone, 0, 15.3, 2.84); for (const o of [-1, 0, 1]) { g.box(0.95, 0.75, 0.42, C.stoneLight, o * 2.35, 16, 2.84, undefined, 0.07); g.box(1.05, 0.12, 0.52, '#b3b5c0', o * 2.35, 16.42, 2.84); } g.at(0, 12, 2.74, 0, () => cloth(g, { main: team, trim: C.gold }, 1.3, 2.7)); }));
          for (let k = 0; k < 4; k++) g.at(0, 0, 0, k * 1.5708 + 0.785, () => { g.loft([[0, 13.4, 3.3, 0.1], [0, 14.6, 3.9, 0.7], [0, 17.2, 3.9, 0.62]], 9, C.stone); spire(g, 0, 17.2, 3.9, 0.95, 2.2, 9, team); }); g.cyl(2.1, 2.1, 1.7, 8, C.stone, 0, 16, 0, [0, 0.39, 0]); g.cyl(2.75, 2.75, 0.24, 8, C.gold, 0, 16.85, 0, [0, 0.39, 0]); spire(g, 0, 16.95, 0, 2.9, 5.8, 8, team, 0.39, false); g.ball(0.55, '#ffd766', 0, 22.95, 0, 1); g.cone(0.2, 1.8, 6, '#ffe48c', 0, 24.1, 0); for (let i = 0; i < 8; i++) { const a = i * 0.785; g.cone(0.16, 0.75, 4, '#ffdf7a', Math.sin(a) * 0.72, 23.3, Math.cos(a) * 0.72, [Math.cos(a) * 0.5, 0, Math.sin(a) * -0.5]); }
        }));
      }
      const t = new THREE.Group(), m = new THREE.Mesh(g.build(), mat); m.castShadow = m.receiveShadow = true; t.add(m, new THREE.Mesh(l.build(), glow)); t.visible = false; root.add(t); return t;
    });
  });
  return { group, tiers };
}
