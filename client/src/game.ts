import { uploadPrefix } from './world/upload.ts';
import { isYardSection } from '../../shared/types.ts';
import { yardHeight } from './world/playground.ts';
import { availableSoldier } from './recruitment.ts';
import { CALLS, FEET, STEPS, belled, voiceOf, type Slot } from './world/noises.ts';
import { deployment, OrderMarks } from './world/orders.ts';
import { damageStage } from './world/fractures.ts';
import { Wear } from './world/wear.ts';
import { Damage } from './world/damage.ts';
import { lightOf, natureMix } from './daylight.ts';
import { trialAdvice, waiting, wayName } from './trial.ts';
import { advanceDrag, type Drag } from './drag.ts';
import type { Loss, Mark } from './marks.ts';
import type { Rival } from './rival.ts';
import { Steward } from './remarks.ts';
import { lackLine, speakerRole, type Line } from './voices.ts';
import * as THREE from 'three';
import { plan, recruitmentHint } from './counsel.ts';
import { depositAt } from './deposit.ts';
import { tr } from './lang.ts';
import { earshot } from './workshops.ts';
import { CFG } from '../../shared/config.ts';
import { MAP, WONDERS, HOME_HAMLET, HOUSE_OF, biomeAt, ISLE, ORES, ROCKS, CASTLES, SHRINES, FORESTS, HAMLETS, HOMES, FIELDS, NEAR_WOOD, SITES, VILLAGE_R, inSite, bank, dist, anyCastle, onBridge, roadDist } from '../../shared/map.ts';
import { shortfall, type Bag } from '../../shared/types.ts';
import type { Build, Buyable, Foe, GameEvent, GameMode, MyUnit, Order, P, Realm, Road, Role, Side, Snapshot, Stance, Storehouse, Summary, TowerView, Weather } from '../../shared/types.ts';
import type { Music } from './music.ts';
import type { Sfx, Surface } from './sfx.ts';
import * as T from './text.ts';
import type { Hud } from './hud.ts';
import { Figure, type Task } from './world/figure.ts';
import { Dachshund, defender } from './world/dachshund.ts';
import { Beast } from './world/beasts.ts';
import { Drill } from './world/drill.ts';
import { bedModel, isField } from './world/fields.ts';
import { MODEL, Piece, look, arrangeFields } from './world/fort.ts';
import { Seams } from './world/seams.ts';
import { Rider } from './world/rider.ts';
import { CHIMNEY, FLUE, ORE, OVEN, OVENS, Ram, WALK, farmGeo, rampartGeo } from './world/strong.ts';
import { yardSlots, besideYard, gap, neighbouringCrop, SIZE, beds, crowded, populationCap, clash, corner, course, fits, barred, diagonal, footprint, localOffset, sameSpan, wallScale, isWall, priceOf, snap, standing, border, half, inland, onPlot, roams, turnable, type Thing } from '../../shared/siege.ts';
import { assignDuty, approachStation, duty, toolOf, type Duty } from './world/trades.ts';
import { Tension } from './tension.ts';
import type { Loan } from './world/skits.ts';
import { QUIET, type Stage } from './world/stage.ts';
import { BUILT, Sim } from '../../shared/sim.ts';
import { Tower, shape as towerShape } from './world/tower.ts';
import { CORNER, U, uiOf, buildCells, GRID_RADIUS, GRID_WIDTH } from './world/geo.ts';
import { WILD } from './world/crowd.ts';
import { Spacing } from './world/spacing.ts';
import { CART, Clearance, HORSE, PERSON } from './world/clearance.ts';
import { height, standY } from './world/terrain.ts';
import { isArsenal, isEquipment, isShop, kept, overbuilt, roomFor } from '../../shared/siege.ts';
import { isStore } from './world/stores.ts';
import { strike, strikeHouse } from './aim.ts';
import { villagePlots } from '../../shared/plots.ts';

type Place = Build | 'wall';
/** The building bar: what feeds the castle, then the castle itself. */
const S = CFG.siege, HARMLESS: Role[] = ['peasant', 'medic', 'ram', 'catapult', 'dog'];
/** A dashed line on the ground around the castle. */
function borderGeo(c: P, r: number) {
  // Dashes of three metres, one to a cell of the grid, cut into short pieces that follow the ground.
  const at: number[] = [], G = S.cell;
  for (let side = 0; side < 4; side++) for (let u = -r; u < r; u += G) for (let i = 0; i < 3; i++) {
    const q = [i, i + 1].flatMap((k) => [r - 0.4, r + 0.4].map((d) => {
      const a = u + 0.5 + k, x = c.x + [a, d, -a, -d][side], z = c.z + [-d, a, d, -a][side]; return [x, standY(x, z) + 0.35, z];
    }));
    at.push(...q[0], ...q[1], ...q[2], ...q[1], ...q[3], ...q[2]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); return g;
}
/** A chimney or a flue, given from the middle of the building. */
const above = (t: Snapshot['towers'][number], [x, y, z]: readonly number[], more = 0) => { const p = onPlot(t, x, z); return new THREE.Vector3(p.x, standY(t.x, t.z) + y + more, p.z); };
const isBeast = (r?: Role | null) => r === 'wolf' || r === 'troll';
/** Full sun for the first ten minutes, then the evening comes together with the fog that closes in. */
const dayAt = (t: number) => { const k = Math.max(0, Math.min(1, (t - 540) / 360)); return k * k * (3 - 2 * k) * 0.9; };
/** `tower` holds this value while the own castle is selected. */
export const CASTLE = -1;
/** Work behind a counter or in front of an oven: nobody shines through the furniture. */
const INDOORS = new Set<string | null>(['serve','stir','pour', 'scoop', 'knead', 'bake', 'lay', 'stroke', 'blow', 'forge', 'quench']);
/** What flies up when a building is touched. */
const PUFF: Partial<Record<string, [string, number]>> = { bowyer:['#ce955c',6], shieldmaker:['#c89252',6], armorer:['#fdb645',9], engineer:['#d4a467',6], orchard:['#b8d648',6], hopyard:['#cfdd68',6], brewery:['#ffce65',6], inn:['#ffc26b',6], market:['#ffca50',5], mill: ['#f6f1e6', 14], bakery: ['#e8b06a', 10], hut: ['#a87c4a', 8], quarry: ['#b4b7c3', 10], shaft: ['#a4553a', 10], smithy: ['#ffb45a', 12], farm: ['#e6bd58', 10], barracks: ['#c3c9d8', 6], cottage: ['#d8c49a', 6] };
interface Actor { fig: Figure | Beast | Ram | Dachshund | Rider; buf: { t: number; x: number; z: number }[]; gone: number; mine: MyUnit | null; foe: Foe | null; mate: Foe | null; step: number; chop: number; hold: number; wait: number; nap: number; ground: number; x: number; z: number; lift: number; shot: number; id: number; px: number; pz: number; ox: number; oz: number; duty: Duty | null; path?: P[]; /** Where a small scene draws him, away from his place. */ skit: P | null; think: number; leap: number; key: string; /** Smoothed speed, so that a shove does not turn anybody. */ wx: number; wz: number; /** Whom the last blow in this fight was meant for. */ aim: { x: number; z: number; who: Actor | null; key: string } | null }
/** Numbers over a fight: blows on one person within `gather` ms add up, each number stays for `stay` ms, and there are at most `most` of them, or `few` once more than `fray` people fight, `apart` metres from each other. */
const WOUND = { gather: 900, stay: 800, most: 8, few: 4, fray: 14, apart: 3.5 };
const DELAY = 0.14, s0 = (t: number) => t.toFixed(1);
/** What to do next, in one sentence, with a place to look at. */
export interface Advice { icon: 'king' | 'archer' | 'food' | 'wood' | 'flag' | 'eye' | 'knight' | 'peasant' | 'shield' | 'tower' | 'fight' | 'chest' | 'fort' | 'might' | 'barracks' | 'cottage' | 'wall' | 'gate' | 'ram' | 'hut' | 'playground' | 'farm' | 'quarry' | 'mill' | 'bakery' | 'shaft' | 'smithy' | 'stone' | 'barn' | 'depot'; text: string; /** What stands in the way right now, in place of the usual reason. */ why?: string; at: P | null; pick?: number[]; urgent?: boolean }
export const FIGHTERS: Role[] = ['knight', 'templar', 'rider', 'spear', 'thief', 'witch', 'bomber', 'archer'];

const surface = (p: P): Surface => (onBridge(p) ? 'wood' : anyCastle(p) ? 'stone' : roadDist(p) < 2 ? 'dirt' : bank(p) < 1.6 ? 'mud' : 'grass');
/** What a listener at this point would hear, from 0 to 1. */
export function soundscape(p: P, zoom: number, weather: Weather, dusk: number, dawn: number) {
  const near = Math.max(0.6, 1 - Math.max(0, zoom - 30) / 450), far = earshot(zoom), fall = (d: number, r: number) => Math.max(0, 1 - Math.max(0, d) / (r + far));
  const woods = Math.max(0, ...FORESTS.map((f) => fall(dist(f, p) - f.r, 14)));
  return { ...natureMix(biomeAt(p), near, woods, weather, dusk, dawn),
    market: MAP === 'market' ? near * fall(Math.hypot(p.x, p.z) - 26, 40) * (1 - dusk * 0.75) * 0.16 : 0, windmill: near * Math.max(0, ...WONDERS.map((q) => (q.kind === 'mill' ? fall(dist(q, p) - 6, 24) : 0))) * 0.2,
    water: near * fall(bank(p), 26), castle: near * Math.max(...CASTLES.map((c) => fall(dist(c, p) - 12, 18))) };
}

const RED = new THREE.Color(1, 0.28, 0.26), PALE = new THREE.Color(1, 0.94, 0.78);
/** One match on the client: draws snapshots and turns clicks into orders. */
import { Roads, currentRoad, roadAt, roadKey } from './roads.ts';
import { Caravans, Wagon } from './world/frontier.ts';
import { rank } from '../../shared/frontier.ts';
export class Game {
  private caravans=new Caravans();
  readonly roads=new Roads(o=>this.send(o));
  road: Road | null = null;
  confirmRoadRemoval = false;
  layRoad(paved: boolean, copy = false) {
    if (!this.siege) return;
    this.defending = false; this.road = null; this.tower = this.siteId = null;
    this.selected.clear(); this.hud.villages.close(); this.setPlacing(null);
    if (copy) this.sfx.click();
    this.roads.begin(paved, copy);
  }
  private pickedTwice(id: number | string) {
    const t = performance.now(), again = this.lastPick.id === id && t - this.lastPick.t < 380;
    this.lastPick = { id, t };
    return again;
  }
  private pickRoad(road: Road) {
    if (this.pickedTwice(roadKey(road))) return this.layRoad(road.paved, true);
    this.selected.clear(); this.tower = this.siteId = null;
    this.road = road; this.confirmRoadRemoval = false;
    this.sfx.click(); this.refresh();
  }
  changeRoad(t: 'pave' | 'unroad') {
    const r = this.road;
    if (!r || !this.snap?.roads) return;
    const index = this.snap.roads.indexOf(r);
    if (index < 0) return;
    if (t === 'unroad' && !this.confirmRoadRemoval) {
      this.confirmRoadRemoval = true; this.refresh(); return;
    }
    this.road = null;
    this.send({ t, index, x:r.x, z:r.z, bx:r.bx, bz:r.bz });
    this.refresh();
  }
  private damage?: Damage;
  private wear?: Wear;
  dawn = 0;
  snap: Snapshot | null = null;
  selected = new Set<number>();
  planning = false; private readonly seams = new Seams(standY);
  siteId: number | null = null;
  private orders?: OrderMarks;
  onHoverPrint: ((king: boolean) => void) | null = null;
  /** Placing a tower: follows the cursor until a click. */
  placing: Place | null = null; private anchor: P | null = null; private line: THREE.Mesh[] = []; private lineCost: { at: P; n: number; ok: boolean } | null = null; tower: number | null = null; private keeps = new Map<string, { t: Tower | Piece; v: TowerView; seen: boolean }>(); private ruins: (Tower | Piece)[] = []; private ghost: Tower | null = null; private reach: THREE.Mesh; /** How far the own kingdom goes, shown while building. */ private border: THREE.Mesh; private groups = new Map<number, number[]>(); private lastPick: { id: number | string; t: number } = { id: 0, t: 0 };
  private spacing = new Spacing();
  private clearance = new Clearance(); private surveyed: Thing[] = [];
  private actors = new Map<string, Actor>(); private dying: Actor[] = [];
  defending = false;
  private lostWalls: TowerView[] = [];
  private invaded = false;
  private lastBell = -Infinity;
  speed = 1;
  private clock = 0; private side: Side; private lastEvent: P | null = null; private keys = new Set<string>();
  private mouse = { x: innerWidth / 2, y: innerHeight / 2, in: false };
  private drag: (Drag & { x0: number; y0: number; turn: boolean }) | null = null;
  private pan: (Drag & { order: boolean; turn: boolean; from?: P; button: number }) | null = null;
  private leftAt = 0;
  private marker: THREE.Mesh; private ended: { t: number; at: P | null } | null = null; private off = new AbortController(); 
  private stage: Stage; private hud: Hud; private sfx: Sfx; private music: Music; send: (o: Order) => void;
  edgePan = true; /** Told when the player switches it with a key. */ onEdge: ((on: boolean) => void) | null = null;
  /** The lord behind the bot, if he has a tongue. */
  rival: Rival | null = null;

  readonly realms: Realm[]; readonly siege: boolean; private tension = new Tension(); private stand: Thing[] = [];
  constructor(mode: GameMode, side: Side, realms: Realm[], stage: Stage, hud: Hud, sfx: Sfx, music: Music, send: (o: Order) => void) {
    this.siege = mode === 'siege'; this.stand = this.siege ? standing() : []; stage.stands?.reset(); stage.stores?.reset(); this.side = side; this.realms = realms; this.stage = stage; this.hud = hud; this.sfx = sfx; this.music = music;
    this.send = (o) => { send(o); if (!('ids' in o) && o.t !== 'crown') return; const ids = 'ids' in o ? o.ids : [o.id]; this.told = { ids: new Set(ids), t: performance.now() }; this.answer(o, ids); };
    if (this.siege) { this.orders = new OrderMarks(stage.scene); this.wear = new Wear(); this.damage = new Damage(); stage.scene.add(this.damage.root); }
    if(this.siege)stage.scene.add(this.roads.root);
    stage.fx.clear(); stage.fx.lift = (x, z) => this.actorNear(x, z)?.lift ?? 0; stage.dogs.master = (k) => { if (!this.siege) return null; for (const a of this.actors.values()) if (a.fig.role === 'king' && a.fig.side === k && a.lift < 0.5) return a; return null; }; stage.dogs.alarm = (k) => { for (const a of this.actors.values()) if (a.fig.role === 'dog' && a.fig.side === k) return true; return false; }; stage.brawl = () => { const c = stage.cam, r = 26 + c.d * 0.7; for (const a of this.actors.values()) if (a.fig.mode === 'fight' && Math.abs(a.x - c.x) < r && Math.abs(a.z - c.z) < r) return true; return false; }; stage.birds.onFlight = (p) => this.sfx.flutter(this.near(p)); stage.traces.clear(); stage.scenes.clear();
    stage.hooks = { built: (p, r = 0) => this.snap !== null && this.snap.towers.some((t) => Math.abs(t.x - p.x) < 5.2 + r && Math.abs(t.z - p.z) < 5.2 + r && Math.hypot(t.x - p.x, t.z - p.z) < (isWall(t.kind) ? 1.6 : 4.2) + r), cursor: () => (this.placing || !this.mouse.in ? null : stage.pick(this.mouse.x, this.mouse.y)), knight: () => this.lend(),
      noise: (n, p) => { const v = this.near(p); if (v <= 0) return; if (n === 'bark') this.sfx.voices.world('beast-dog', 0.3 * v, 0.3, 1.25 + Math.random() * 0.2); else if (n === 'sheep') this.sfx.voices.world('beast-sheep', 0.4 * v, 1); else if (n === 'toll') this.sfx.toll(v); else if (n === 'flap') this.sfx.flutter(v); else if (n === 'bonk') this.sfx.nail(v * 2.4); else if (n === 'thud') this.sfx.chop(v * 0.8); else if (n === 'splash') this.sfx.pluck(v * 2); else this.sfx.mow(v); } };
    stage.danger = (i) => { const h = HAMLETS[i]; for (const a of this.actors.values()) if (a.fig.mode === 'fight' && Math.abs(a.x - h.x) < 22 && Math.abs(a.z - h.z) < 22) return true; return false; }; stage.woods.reset(); stage.wonders.clear(); realms.forEach((_, s) => stage.setFort(s as Side, 0)); stage.dogs.onBark = (p) => this.sfx.voices.world('dachshund', 0.2 * Math.max(0.3, this.near(p)), 5, 0.96 + Math.random() * 0.1); stage.fauna.onCall = stage.life.onCall = (kind, p, young) => this.called(kind, p, young); stage.fauna.onNoise = stage.life.onNoise = (name, kind, p) => this.fidgets(name, kind, p); stage.fauna.onStep = stage.life.onStep = (kind, p, run) => this.trod(kind, p, run); stage.folk = { [Symbol.iterator]: () => this.actors.values() }; stage.fx.setFoe(this.rivals()[0]); stage.orbit = null; stage.look(HOMES[side].x * 0.97, HOMES[side].z * 0.97, this.siege ? 96 : 74, false); stage.setTime(0);
    this.marker = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.1, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd58a', transparent: true, depthTest: false, toneMapped: false })); this.marker.visible = false; this.marker.renderOrder = 9; stage.scene.add(this.marker);
    this.reach = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 90).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0.85, depthTest: false, toneMapped: false })); this.reach.visible = false; this.reach.renderOrder = 9; stage.scene.add(this.seams.root, this.reach); { this.border = new THREE.Mesh(borderGeo(CASTLES[side], border(side)), new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); this.border.visible = false; this.border.renderOrder = 8; stage.scene.add(this.border); } stage.sky2.onThunder = () => sfx.thunder();
    this.listen();
  }
  /** Do we play together with this side? */
  friend(s: number) { return s === this.side || this.realms[s]?.team === this.realms[this.side].team; }
  /** Rivals still in the game, the closest first. */
  rivals(): Side[] { const h = HOMES[this.side], all = this.realms.map((_, s) => s as Side).filter((s) => !this.friend(s)), left = all.filter((s) => !this.snap?.out[s]); return (left.length ? left : all).sort((a, b) => dist(HOMES[a], h) - dist(HOMES[b], h)); }
  /** A name for a hint, which is written as markup. */
  private label(s: number) { return this.nameOf(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`); }
  /** Rulers the ship has rung for. */
  bells: (P & { side: Side; time: number })[] = [];
  nameOf(s: number) { return this.realms[s]?.name || tr('Rywal'); }
  get me() { return this.side; }
  private get duel() { return this.realms.length < 3; }
  dispose() { this.caravans.dispose(); this.roads.dispose(); this.stage.scene.remove(this.seams.root); this.orders?.dispose(); if (this.banner) { this.stage.scene.remove(this.banner); for (const m of this.banner.children as THREE.Mesh[]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } } this.wear?.dispose(); this.damage?.dispose(); this.sfx.battle(null, this.stage.cam); this.music.dialogue(false); this.music.quietTown(); this.off.abort(); for (const d of this.drills.values()) d.dispose(); this.rival?.dispose(); this.stage.dogs.onBark = null; this.stage.dogs.alarm = () => false; this.stage.dogs.master = () => null; this.stage.brawl = () => false; this.stage.birds.onFlight = null; this.stage.hooks = { ...QUIET }; this.stage.scenes.clear(); this.stage.fauna.onCall = this.stage.life.onCall = null; this.stage.fauna.onStep = this.stage.life.onStep = null; this.stage.fauna.onNoise = this.stage.life.onNoise = null; this.stage.wonders.clear(); this.stage.folk = []; for (const m of this.line) this.stage.scene.remove(m); this.stage.sky2.onThunder = null; this.stage.weather = 'sun'; for (const k of this.keeps.values()) { this.stage.scene.remove(k.t.root); k.t.dispose(); } for (const t of this.ruins) { this.stage.scene.remove(t.root); t.dispose(); } if (this.ghost) this.stage.scene.remove(this.ghost.root); this.stage.scene.remove(this.reach, this.border, this.threads); this.border.geometry.dispose(); if (this.edgeBox) this.stage.scene.remove(this.edgeBox); U.uGrid.value.z = 0; this.clearPreview(); document.body.classList.remove('aiming'); this.endPan(); for (const a of [...this.actors.values(), ...this.dying]) this.remove(a); this.stage.scene.remove(this.marker); U.uZone.value = 999; this.stage.setVision(null); this.stage.setHamlets(null); }
  private remove(a: Actor) { a.fig.hide(); }
  mark(p: P | null) { this.marker.visible = !!p; if (p) this.marker.position.set(p.x, standY(p.x, p.z) + 0.3, p.z); }

  // ---------- snapshots ----------
  /** Where the rival king was last known to be. */
  kingSeen: { at: P; time: number; name: string } | null = null; private pops: { x: number; z: number; t: number; el: string; kind: string }[] = []; private kingHurt = -99; private crownAt: { at: P; time: number } | null = null; private dayAt = -9;
  receive(s: Snapshot) {
    if(this.siege){
      if (this.road) this.road = currentRoad(this.road, s.roads);
      this.roads.sync(s.camps);
      // Paving goes on under a house up to its walls, earth does not. Fields and gardens keep their soil.
      const under=overbuilt(s.towers),field=overbuilt(s.towers.filter(t=>t.kind==='farm'||t.kind==='orchard'||t.kind==='hopyard'||t.kind==='barracks')),covered=(p:P & {paved:boolean})=>(p.paved?field:under)(p);
      // Grass and flowers give way to a road, the trees of the woodcutters do not.
      for(const p of this.roads.pave(s.roads??[],covered)) this.stage.woods.tidy(p.x,p.z,1.7,1.7,false);
    }
    if (this.siege) {
      const inside = s.foes.some(q => q.role && FIGHTERS.includes(q.role) && dist(q,HOMES[this.side]) < S.defence.town);
      if (inside && !this.invaded && s.time-this.lastBell > 35 && !this.ended) {
        this.lastBell = s.time;
        this.sfx.invasion();
        this.hud.toast(tr('Wróg w osadzie!'));
      }
      this.invaded = inside;
      this.wear?.walk(s);
      const light = lightOf(s.deed, s.time);
      this.dawn = light.dawn;
      if (light.dusk !== this.stage.time) this.stage.setTime(light.dusk);
    } else if (s.time - this.dayAt > 1) { this.dayAt = s.time; this.stage.setTime(dayAt(s.time)); }
    const first = !this.snap; if (first) { this.clock = s.time - DELAY * (this.speed === 2 ? 2 : 1); this.held = s.hamlets.map(h => h.owner); }
    this.orders?.sites(s.sites);
    if (this.siteId !== null && !s.sites?.some(q => q.id === this.siteId)) this.siteId = null;
    if (this.siege) this.showStores(s); s.teams?.forEach((t, i) => { if (this.realms[i]) this.realms[i].team = t; }); { const c = s.card; if (c && c.id !== this.cardId) { this.cardId = c.id; this.sfx.coin(); this.advisor(`fate-${c.kind}`); } } this.snap = s; this.rival?.receive(s); if (this.siege && s.deed?.t !== 'march' && s.time > 30 && s.stock.food < 1) this.advise('news-hungry', 50); this.report(s);
    const seen = new Set<string>();
    const put = (key: string, side: Side, u: { x: number; z: number; mode: MyUnit['mode']; masked: boolean }, role: Role | null) => {
      seen.add(key);
      let a = this.actors.get(key);
      if (!a) {
        a = { fig: role === 'wolf' || role === 'troll' ? new Beast(role, u) : role === 'ram' || role === 'catapult' ? new Ram(side,role) : role === 'rider' ? new Rider(side, Number(/\d+/.exec(key)?.[0] ?? 0)) : role === 'dog' ? defender(side, Number(/\d+/.exec(key)?.[0] ?? 0)) : new Figure(side), buf: [], gone: 0, mine: null, foe: null, mate: null, step: 0, chop: 0, hold: 0, wait: 0, nap: this.actors.size % 3, ground: standY(u.x, u.z), x: u.x, z: u.z, lift: 0, shot: 0, id: Number(/\d+/.exec(key)?.[0] ?? 0), px: u.x, pz: u.z, ox: 0, oz: 0, duty: null, skit: null, think: Math.random() * 0.3, leap: 0, wx: 0, wz: 0, aim: null, key }; a.fig.root.position.set(u.x, a.ground, u.z); a.fig.heading = Math.atan2(-u.x, -u.z); a.fig.root.rotation.y = a.fig.heading;
        a.fig.masked = u.masked; // whoever comes into view has not just dropped a hood, so nothing is heard
        this.actors.set(key, a); if (a.fig instanceof Figure) { const who = a, f = a.fig; f.kind = Math.floor(Math.abs(Math.sin(a.id * 12.9898 + 4.1) * 43758.5)) % 4; f.trade = this.siege && role === 'peasant' ? 'none' : null; f.onBeat = (t) => this.beat(who, t); } else if (a.fig instanceof Dachshund) a.fig.onEarth = (at, n) => this.earth(at, n); else if (a.fig instanceof Rider) { const who = a; a.fig.onHoof = (hard) => this.hoof(who, hard); } a.fig.ring = { size: role === 'troll' || role === 'ram' ? 1.9 : role === 'dog' ? 0.8 : role === 'rider' ? 1.65 : 1, color: new THREE.Color(isBeast(role) ? '#f0dcb0' : uiOf(side)) }; a.fig.show();
      }
      if (a.fig.masked && !u.masked) this.sfx.hood(this.near(u));
      // A dachshund that has dug its way elsewhere comes up there: it must not be seen sliding over the grass.
      { const last = a.buf[a.buf.length - 1]; if (a.fig instanceof Dachshund && last && Math.hypot(last.x - u.x, last.z - u.z) > 2.5) { a.buf = []; a.x = u.x; a.z = u.z; a.ground = standY(u.x, u.z); a.fig.surface(); } }
      a.buf.push({ t: s.time, x: u.x, z: u.z }); if (a.buf.length > 8) a.buf.shift();
      a.fig.mode = u.mode; a.fig.masked = u.masked; if (role) a.fig.role = role;
      return a;
    };
    // Everyone with sight of a cart sees the same silhouette. The amount
    // stays private until the cargo is on the ground.
    const transport = (a:Actor,side:Side,w:Pick<Foe,'wagon'|'load'>) => {
      if(!!w.wagon!==(a.fig instanceof Wagon) || (w.wagon && a.fig.load!==w.load)){
        const old=a.fig;
        old.hide();
        const next=w.wagon && w.load ? new Wagon(side,a.id,w.load) : new Figure(side);
        if(next instanceof Wagon) next.onHoof=hard=>this.hoof(a,hard);
        else { next.trade='none'; next.onBeat=t=>this.beat(a,t); }
        next.role='peasant'; next.masked=false; next.mode=old.mode; next.ring=old.ring;
        next.root.position.copy(old.root.position); next.root.rotation.y=old.root.rotation.y; next.heading=old.heading; next.moving=old.moving;
        a.fig=next; next.show();
      }
      a.fig.load=w.load;
    };
    for (const u of s.units) { const a = put(`m${u.id}`, s.side, u, u.role); a.mine = u; a.fig.own = true; a.fig.load = u.load; }
    for (const f of s.foes) { const a = put(`f${f.id}`, isBeast(f.role) ? WILD : f.side, f, f.role ?? null); a.foe = f; transport(a,f.side,f); }
    for (const f of s.mates) { const a = put(f.id, f.side, f, f.role!); a.mate = f; transport(a,f.side,f); a.fig.own = true; }
    for (const f of s.dogs ?? []) { const a = put(f.id, f.side, f, 'dog'); a.mate = f; a.fig.own = true; }
    for (const w of s.buckets ?? []) {
      const a = put(`bucket${w.id}`,s.side,{...w,mode:'walk',masked:false},'peasant');
      if (a.fig instanceof Figure) {
        if (a.fig.bucket && !w.full) this.stage.fx.burst(w.x,w.z,'#8bdfff',14,3);
        a.fig.bucket=w.full;
      }
    }
    for (const w of s.folk) {
      const a=put(`w${w.id}`,s.side,{...w,masked:false},'peasant');
      transport(a,s.side,w);
      a.fig.own=true;
    }
    for (const [i, hp] of s.standing) if (this.stage.stands?.set(i, hp)) { const q = this.stand[i]; this.stage.fx.burst(q.x, q.z, q.kind === 'lair' ? '#8f8580' : '#a5815a', 34, 9); this.sfx.crash(this.near(q)); this.stage.shake(0.35 * this.near(q)); }
    // People and houses that changed sides come back under another name. The old picture just goes, nobody falls.
    const turned = s.events.some((e) => e.e === 'pact' || e.e === 'betrayed');
    for (const [k, a] of this.actors) if (!seen.has(k)) {
      this.actors.delete(k); const id = a.mine?.id; if (id !== undefined) this.selected.delete(id); if (turned) { this.remove(a); continue; }
      const fell = a.fig.role === 'dog' ? s.events.some((e) => e.e === 'slain' && e.role === 'dog' && dist(e, a) < 3) : !!a.mine || s.events.some((e) => e.e === 'slain' && !e.mine && dist(e, a) < 3); if (fell) a.fig.fall = 0; this.dying.push(a);
    }
    const woods = this.stage.woods;
    let cutters: Actor[] | undefined;
    for (const [i, n] of s.forests) {
      const delta = n - woods.felled(i);
      if (!delta) continue;
      if (delta > 0) {
        cutters ??= [...this.actors.values()].filter((a) => a.fig instanceof Figure && (a.fig.mode === 'work' || a.fig.load === 'wood'));
        woods.set(i, n, cutters.filter((a) => dist(a, FORESTS[i]) < FORESTS[i].r + 4));
      } else woods.set(i, n, []);
    }
    for (const q of s.prints) if (q.king && q.age < 50 && (!this.crownAt || s.time - q.age > this.crownAt.time)) { if (!this.crownAt || s.time - this.crownAt.time > 45) { this.hud.toast(tr('Złote ślady!'), 'good'); this.hud.ping(q, '#ffd15c'); } this.crownAt = { at: { x: q.x, z: q.z }, time: s.time - q.age }; }
    this.stage.fx.addPrints(s.prints); this.stage.weather = s.weather; this.stage.sail(this.siege ? s.time : null);
    const w = this.stage.wonders, there = w.setChests(s.spoils ? [...s.chests,...s.spoils] : s.chests); for (const k of w.chestKeys()) if (!there.has(k)) { const [x, z] = k.split(',').map(Number), taken = s.events.some((e) => (e.e === 'chest' || (e.e === 'gain' && e.loot)) && Math.abs(e.x - x) + Math.abs(e.z - z) < 0.1); if (this.siege || taken || s.units.some((u) => dist(u, { x, z }) < 14)) w.drop(k, taken); }
    w.shine(s.shrines); this.stage.setFort(s.side, s.castle); s.castles.forEach((c, q) => { if (c !== null && q !== s.side) this.stage.setFort(q as Side, c); });
    // Towers stay on the map once seen, until somebody can see that they are gone.
    for (const k of this.keeps.values()) k.seen = false;
    this.stage.fx.hearths = this.siege ? s.towers.filter((t) => (t.kind === 'cottage' || ((t.kind === 'bakery' || t.kind === 'smithy' || t.kind==='armorer') && (!t.crew || (t.crew[0] > 0 && !t.lack && !t.full && !t.paused)))) && t.built === 1).flatMap((t) => {
      if(t.kind==='armorer')return above(t,[1.94,8.39,-1.64]);
      if(t.kind==='bakery' && t.level)return OVENS.map(x=>above(t,[x,OVEN[1],OVEN[2]]));
      if (t.kind === 'bakery' || t.kind === 'smithy') { const o = t.kind === 'bakery' ? OVEN : FLUE; return above(t, o, t.kind==='smithy' && t.level ? 2 : 0); } const c = CHIMNEY[look('cottage', t.x, t.z, t.side)]; return above(t, c, t.level ? 2.45 : 0); }) : [];
for (const t of s.towers) if (t.built > 0 && t.built < 1 && this.near(t) > 0.2 && Math.random() < 0.2) { const w = t.kind === 'wall' || t.kind === 'gate' ? [2, 2] : half(t); this.stage.fx.puff(t.x, t.z, w[0], w[1], 1, 0.4, 0.7); }
    // A building keeps its place but not its name, so it is found by where it stands.
    const place = (v: Snapshot['towers'][number]) => `${v.kind} ${v.side} ${v.x} ${v.z} ${v.rot} ${v.crop ?? ''}`, spots = new Map<string, string>(); for (const [k, o] of this.keeps) if (!spots.has(place(o.v))) spots.set(place(o.v), k);
    const yards = s.towers.filter(q => q.built === 1 && (q.kind === 'playground' || isYardSection(q.kind)));
    let fieldsChanged = false;
    for (const v of s.towers) {
      let key = spots.get(place(v));
      if (isField(v.kind)) {
        const wasBuilt = !!key && this.keeps.get(key)!.v.built === 1;
        if (wasBuilt !== (v.built === 1)) fieldsChanged = true;
      }
      if (!key) { key = v.key; const t = v.kind === 'tower' ? new Tower(v.side, v.x, standY(v.x, v.z), v.z) : new Piece(v.side, v.kind, v.x, v.kind === 'playground' || isYardSection(v.kind) ? yardHeight(v.x, v.z) : standY(v.x, v.z), v.z, v.rot, v.crop); this.keeps.set(key, { t, v, seen: true }); spots.set(place(v), key); if (v.built < 1) t.onDone = () => { const q = isWall(v.kind) ? [1.8, 1.8] : v.kind === 'trap' ? [1.5, 1.5] : half(v).map((k) => k + 0.4); if (this.near(v) > 0.05) this.stage.fx.puff(v.x, v.z, q[0], q[1], isWall(v.kind) ? 5 : 20, 1.8, isWall(v.kind) ? 0.8 : 1.25); }; if (t instanceof Tower) this.stage.scene.add(t.root); if (this.siege) { const w = isWall(v.kind) ? (diagonal(v.rot) ? [2.7, 2.7] : Math.abs(Math.sin(v.rot)) > 0.5 ? [2.2, 1] : [1, 2.2]) : half(v).map((q) => q + 0.3); this.stage.woods.tidy(v.x, v.z, w[0], w[1]); } }
      const k = this.keeps.get(key)!; k.v = v; k.seen = true; this.wear?.finish(k.t, v);
      if (k.t instanceof Piece && (v.kind === 'playground' || isYardSection(v.kind)))
        k.t.joinYard(v.built === 1 ? yards.filter(q => q.side === v.side) : []);
      k.t.set(v.level, v.built, v.up !== null, damageStage(v.hp, v.built));
      if (k.t instanceof Piece) { if (v.pups) k.t.litter?.set(v.pups); k.t.busy = v.built === 1 && (v.crew ? v.crew[0] > 0 && !v.full && !v.lack && !v.paused : true); }
    }
    if (turned) for (const [key, k] of this.keeps) if (!k.seen) { this.wear?.remove(k.t, false); if (isField(k.v.kind)) fieldsChanged = true; this.keeps.delete(key); this.stage.scene.remove(k.t.root); k.t.dispose(); }
    if (this.damage) {
      const burning = this.damage.sync(this.keeps.values());
      this.stage.fx.hearths.unshift(...burning);
      if (this.stage.lamps) this.stage.lamps.burning = burning;
    }
    this.lostWalls.length = 0;
    const losses = s.events.filter(e => e.e === 'slain');
    for (const [key, k] of this.keeps) {
      if (k.seen) continue;
      const destroyed = losses.some(e => e.side === k.v.side && e.role === k.v.kind && dist(e,k.v) < 0.2);
      if (destroyed && k.v.kind !== 'trap') { this.lostWalls.push(k.v); this.damage?.collapse(k.v); }
      if (destroyed || this.friend(k.v.side) || s.out[k.v.side] || (this.siege && s.towers.some((t) => t.kind === 'gate' && k.v.kind === 'wall' && dist(t, k.v) < 0.5)) || (k.v.kind !== 'trap' && s.units.some((u) => dist(u, k.v) < 16))) { this.wear?.remove(k.t, destroyed); if (isField(k.v.kind)) fieldsChanged = true; this.keeps.delete(key); k.t.collapse(); this.ruins.push(k.t); if (this.tower === k.v.id) this.tower = null; }
    }
    if (fieldsChanged) arrangeFields(this.keeps.values());
    if (this.siege) this.seams.sync([...this.keeps.values()].map((k) => k.v));
    this.stage.setHamlets(s.hamlets);
    U.uZone.value = s.zone ?? 999;
    this.stage.busy = true; if (first) this.look(s); else this.later = 2;
    this.fighters = 0; for (const list of [s.units, s.foes, s.mates]) for (const u of list) if (u.mode === 'fight') this.fighters++;
    for (const e of s.events) this.event(e);
    const kf = s.foes.find((f) => f.role === 'king'); if (kf) this.kingSeen = { at: { x: kf.x, z: kf.z }, time: s.time, name: 'w polu widzenia' };
    this.music.setTension(this.tension.read(s, HOMES[s.side], this.kingHurt), s.zone !== null, s.weather, this.siege ? lightOf(s.deed, s.time).dusk : 0);
    if (first) this.hud.update(s, this);
  }
  /**
   * A snapshot comes ten times a second. All that follows from it in one frame is a small hitch each time, so the panels are filled in
   * the next frame and the light over the land in the one after.
   */
  private later = 0;
  private settle() { if (this.later && this.snap && !this.stage.busy) { if (this.later-- === 2) this.hud.update(this.snap, this); else this.look(this.snap); } }
  /** Lights up what our people see. */
  private look(s: Snapshot) {
    const eye = this.siege ? S.eyes : { home: CFG.visionHome, unit: CFG.visionUnit, hamlet: CFG.visionHamlet, tower: CFG.tower.vision, house: 0 }, src: { x: number; z: number; r: number }[] = s.units.map((u) => ({ x: u.x, z: u.z, r: eye.unit })); for (const w of s.folk) src.push({ x: w.x, z: w.z, r: eye.unit }); if (s.weather === 'fog') for (const q of src) q.r *= CFG.fogSight; for (const f of s.mates) src.push({ x: f.x, z: f.z, r: eye.unit }); s.out.forEach((o, q) => { if (!o && this.friend(q)) src.push({ ...HOMES[q], r: eye.home }); }); for (const t of s.towers) if (this.friend(t.side) && t.built > 0 && (t.kind === 'tower' || (eye.house && !isWall(t.kind)))) src.push({ x: t.x, z: t.z, r: t.kind === 'tower' ? eye.tower : eye.house }); s.hamlets.forEach((h, i) => { if (h.owner !== null && this.friend(h.owner)) src.push({ ...HAMLETS[i], r: eye.hamlet }); }); this.stage.setVision(this.lost(s) ? null : src);
  }

  /** Our whole team is out, and we watch the rest from above. */
  private lost(s: Snapshot) { return s.out.every((o, q) => o || !this.friend(q)); }
  private cardId = 0; private held: (Side | null)[] = []; /** Is the own ruler a queen? */ private get queen() { return this.realms[this.side].look.queen; }
  private swept = ''; /** How many people fight in the newest snapshot. */ private fighters = 0; private told = { ids: new Set<number>(), t: -9999 };
  private panAt(p:P) {
    return Math.max(-0.8,Math.min(0.8,this.stage.aside(p)/(18+this.stage.cam.d*0.4)));
  }
  private near(p: P) { return Math.max(0, 1 - Math.hypot(p.x - this.stage.cam.x, p.z - this.stage.cam.z) / (40 + this.stage.cam.d * 0.7)) * Math.max(0.5, 1 - this.stage.cam.d / 380); }
  /** Left or right in the picture, for one ear or the other. */
  private ear(p: P) { return Math.max(-0.8, Math.min(0.8, this.stage.aside(p) / (18 + this.stage.cam.d * 0.4))); }
  /** An animal calls. It keeps quiet while swords are drawn or somebody speaks. */
  private called(kind: string, p: P, young = false) {
    const n = this.near(p), v = this.sfx.voices; if (n < 0.15 || this.stage.cam.d > CALLS || this.battle() || (this.siege && v.talking)) return;
    if (belled(kind)) this.sfx.cowbell(n * 1.5, this.ear(p)); const line = voiceOf(kind, young), high = young && line === voiceOf(kind) ? 1.28 : 1; v.world(line, (kind === 'horns' ? 0.34 : kind === 'hen' || kind === 'cat' ? 0.2 : /* Sharp clatter, and storks nest right by the houses. */ kind === 'stork' ? 0.04 : 0.26) * n, 2.5, (0.94 + Math.random() * 0.12) * high, this.ear(p));
  }
  /** Feet of animals rustle when one looks from close by. */
  private trod(kind: string, p: P, run: boolean) {
    const f = FEET[kind], n = this.near(p) ** 2 * Math.min(1, (STEPS - this.stage.cam.d) / 35) * (run ? 1.3 : 1); if (n < 0.3) return;
    this.sfx.paw(kind, n, f.weight, !!f.hoofed, this.ear(p), () => surface(p)); if (belled(kind) && Math.random() < 0.08) this.sfx.cowbell(n, this.ear(p));
  }
  /** An animal shakes itself, digs, tears grass: heard from as close as its feet. */
  private fidgets(name: Slot, kind: string, p: P) {
    const n = this.near(p) ** 2 * Math.min(1, (STEPS - this.stage.cam.d) / 35); if (n > 0.2) this.sfx.fidget(name, n, FEET[kind]?.weight ?? 0.3, this.ear(p), () => surface(p));
  }
  private towerShot(x: number, z: number, fire: boolean) {
    const cam = this.stage.cam;
    const pan = Math.max(-0.8, Math.min(0.8, this.stage.aside({ x, z }) / (18 + cam.d * 0.4)));
    this.sfx.tower(this.near({ x, z }), pan, fire);
  }
  /** Is this a blow at a wall, a gate or a tower of a rival? People take pickaxes to those. */
  private atWall(e: Extract<GameEvent, { e: 'wind' }>) { return this.siege && ['blade', 'sweep', 'stab', 'thrust'].includes(e.kind) && !!this.snap?.towers.some((t) => t.side !== e.side && (isWall(t.kind) || t.kind === 'tower') && Math.abs(t.x - e.x) < 0.2 && Math.abs(t.z - e.z) < 0.2); }
  /** Strike the near face, not the centre buried under a roof. Only match
   * structures in the current snapshot, never a remembered building in fog. */
  private structureHit(t: TowerView, e: Extract<GameEvent, { e: 'hit' }>, pan: number, ram: boolean, pick = false) {
    const [w, d] = footprint(t), dx = e.fx - t.x, dz = e.fz - t.z;
    const local = localOffset(t, dx, dz);
    const k = 1 / Math.max(1, Math.abs(local.x) / w, Math.abs(local.z) / d);
    const x = t.x + dx * k, z = t.z + dz * k, fx = this.stage.fx;
    const stone = t.kind === 'quarry' || (t.level > 0 && (isWall(t.kind) || t.kind === 'tower'));
    const arrow = e.kind === 'arrow';
    const impact = () => {
      const near = this.near({ x, z });
      if (near < 0.06) return;
      this.sfx.structure(near * (arrow ? 0.45 : ram ? 1.3 : 1), pan, stone);
      if (ram) this.sfx.ram(near, pan); else if (pick) this.sfx.mine(near);
      fx.burst(x, z, stone ? '#bcb1a5' : '#cc9153', arrow ? 3 : ram ? 12 : 6, ram ? 7 : 4);
      if (!arrow) fx.puff(x, z, 0.6, 0.6, ram ? 5 : 2, 0.8, ram ? 0.9 : 0.5);
    };
    if (arrow) {
      fx.shot(e.fx, e.fz, x, z, false, false, 0, { land: impact, flaming:e.flaming });
      this.sfx.shot(this.near(e), false, pan);
    } else {
      if (e.kind === 'thrust' || e.kind === 'charge') fx.pierce(e.fx, e.fz, x, z, '#ffe4ba', e.kind === 'charge');
      else if (e.kind !== 'bomb' && e.kind !== 'magic' && !ram && !pick) fx.slash(e.fx, e.fz, x, z, '#ffe4ba', e.kind === 'sweep');
      impact();
    }
  }
  private event(e: GameEvent) {
    const fx = this.stage.fx, h = this.hud;
    if ('x' in e) this.lastEvent = { x: e.x, z: e.z };
    switch (e.e) {
      case 'wind': { const a = this.actorNear(e.fx, e.fz); if (a && isBeast(a.fig.role)) this.sfx.voices.world(a.fig.role === 'wolf' ? 'beast-wolf' : Math.random() < 0.45 ? 'troll-spot' : 'troll-roar', (a.fig.role === 'wolf' ? 0.3 : 0.75) * this.near(e), a.fig.role === 'wolf' ? 1 : 2.5); if (a?.fig.role === 'dog') this.sfx.voices.world(this.sfx.voices.has('pack-bark') ? 'pack-bark' : 'beast-dog', 0.4 * this.near(e), 0.25, 1.35 + Math.random() * 0.2); if (a) { if (a.fig instanceof Figure) a.fig.strike(e.kind, e.t, this.atWall(e)); else a.fig.strike(e.kind, e.t); const who = this.actorNear(e.x, e.z), rival = who && who.fig.side !== a.fig.side ? who : null; a.aim = { x: e.x, z: e.z, who: rival, key: rival?.key ?? '' }; } if (e.kind === 'stone') { fx.stone(e.fx,e.fz,e.x,e.z,e.t); this.sfx.launch(this.near(a ?? e),this.panAt({x:e.fx,z:e.fz}),e.t); } else if (e.kind === 'magic') { fx.target(e.x, e.z, CFG.fireRadius, e.t, uiOf(e.side)); fx.shot(e.fx, e.fz, e.x, e.z, true, this.siege, e.t); if (this.siege) this.towerShot(e.fx, e.fz, true); else this.sfx.shot(this.near(e), true); } else if (e.kind === 'bomb') { fx.target(e.x, e.z, S.bomb.radius, e.t, uiOf(e.side)); fx.bomb(e.fx, e.fz, e.x, e.z, e.t); } break; }
      case 'blast': fx.blast(e.x, e.z, e.small ? S.bomb.radius : CFG.fireRadius); this.sfx.blast(this.near(e) * (e.small ? 0.6 : 1)); this.stage.shake((e.small ? 0.07 : 0.16) * this.near(e)); break;
      case 'hit': {
        if (e.kind === 'fire') break; this.stage.scenes.blow(e);
        if (e.kind === 'stone') {
          const same = (v:TowerView) => v.side===e.side && dist(v,e)<0.2;
          const t = this.snap!.towers.find(same) ?? this.lostWalls.find(same);
          const stone = !t || t.kind==='quarry' || t.kind==='tower' || (isWall(t.kind) && t.level>0);
          const vol = this.near(e);
          this.sfx.boulder(vol,this.panAt(e),stone);
          if (vol>0.04) {
            this.damage?.impact(e.x,e.z,stone);
            fx.puff(e.x,e.z,1.6,1.6,9,2,1.4);
            this.stage.shake(0.13*vol);
          }
          break;
        }
        if (e.kind === 'arrow') this.stage.traces.shot({ x: e.fx, z: e.fz }, e); else if (e.kind !== 'magic' && Math.random() < 0.4) this.stage.traces.tread(e);
        if (e.king && e.side !== this.side) this.rival?.blood(false); else this.rival?.fight();
        const cam = this.stage.cam, pan = Math.max(-0.8, Math.min(0.8, this.stage.aside(e) / (18 + cam.d * 0.4)));
        const building = this.siege && this.snap!.towers.find(t => t.x === e.x && t.z === e.z && t.side === e.side && t.kind !== 'trap');
        const own = e.side === this.side, hit = building ? null : this.actorNear(e.x, e.z), near = this.near(e), key = `${e.fx},${e.fz},${s0(this.snap!.time)}`; hit?.fig.flinch(e.fx, e.fz, e.kind === 'charge' ? 1.9 : e.kind === 'sweep' ? 1.1 : e.kind === 'arrow' ? 0.35 : 0.6);
        // Both figures freeze for a blink when steel meets its target, so a blow has weight.
        const melee = e.kind === 'blade' || e.kind === 'thrust' || e.kind === 'charge' || e.kind === 'stab' || e.kind === 'sweep';
        const by = melee ? this.actorNear(e.fx, e.fz) : null;
        if (melee) { const stop = e.kind === 'blade' || e.kind === 'thrust' ? 0.05 : 0.085; if (hit) hit.hold = stop; if (by) by.hold = stop; }
        // Every person cries out alike, hooded or not, so a cry tells nothing about the role.
        if (hit?.fig.role === 'dog') this.yelp(hit, 0.5); else if (hit && !isBeast(hit.fig.role) && hit.fig.role !== 'ram' && hit.fig.role !== 'catapult' && Math.random() < 0.15) this.sfx.voices.world('cry-hurt', (this.siege ? 0.115 : 0.078) * near, 1.7, 0.95 + Math.random() * 0.1);
        // One number for everybody a sweep has caught.
        this.wound(e, e.kind === 'sweep' ? `s${key}` : building ? building.key : hit ?? `${e.x},${e.z}`, own, e.kind === 'stab' || e.kind === 'sweep' || e.kind === 'charge');
        if (building) {
          this.structureHit(building, e, pan, by?.fig.role === 'ram', by?.fig instanceof Figure && by.fig.digs);
          break;
        }
        if (e.kind === 'arrow') {
          const high = this.actorNear(e.fx, e.fz)?.fig.role !== 'archer';
          fx.shot(e.fx, e.fz, e.x, e.z, false, high, 0, this.siege ? { target: hit } : undefined);
          if (this.siege && high) this.towerShot(e.fx, e.fz, false);
          else this.sfx.shot(near, false, pan);
          break;
        }
        if (e.kind === 'magic' || e.kind === 'bomb') break; fx.sparks(e.fx, e.fz, e.x, e.z, e.king ? '#ffc65a' : '#ffe0a8', (e.kind === 'blade' ? 4 : 8) >> (this.fighters > WOUND.fray ? 1 : 0));
        if (e.kind === 'sweep') { if (this.swept !== key) { this.swept = key; fx.slash(e.fx, e.fz, e.x, e.z, uiOf(by?.fig.side ?? this.side), true); this.sfx.hit(near, pan, true); this.stage.shake(0.2 * near); } }
        else if (e.kind === 'thrust') { fx.pierce(e.fx, e.fz, e.x, e.z, '#e8dcc0'); this.sfx.thrust(near, pan); }
        // A lance at full gallop: splinters, dust, and a jolt.
        else if (e.kind === 'charge') { fx.pierce(e.fx, e.fz, e.x, e.z, uiOf(by?.fig.side ?? this.side), true); fx.burst(e.x, e.z, '#d9b98a', 12, 6); fx.burst(e.x, e.z, '#c9b48a', 8, 3); this.sfx.lance(near, pan); this.stage.shake(0.22 * near); }
        else { fx.slash(e.fx, e.fz, e.x, e.z, e.kind === 'stab' ? '#b48ae0' : '#e8dcc0'); if (e.kind === 'stab') this.sfx.stab(near); else if (by?.fig.role === 'ram') this.sfx.ram(near, pan); else this.sfx.hit(near, pan); }
        break;
      }
      case 'built': if (e.kind !== 'wall' && e.kind !== 'trap') { this.sfx.build(Math.max(0.35, this.near(e))); if (e.level === 0 && e.kind === 'tower') this.comment('news-tower', 0.25); } else this.sfx.build(this.near(e) * 0.6); fx.pulse(e.x, e.z, 1, e.kind === 'tower' ? 7 : 3, 0.9, '#ffe2a8'); break;
      case 'fort': { const c = CASTLES[this.side]; this.sfx.flag(true); fx.pulse(c.x, c.z, 4, 24, 1.6, '#ffe2a8'); fx.burst(c.x, c.z, '#ffd15c', 40, 12); h.big(tr('Zamek: poziom {n}', { n: e.level + 1 }), ''); break; }
      case 'trap': this.rival?.pit(e); fx.burst(e.x, e.z, '#6a4c3e', 22, 7); this.sfx.stab(this.near(e)); this.sfx.build(this.near(e)); this.stage.shake(0.25 * this.near(e)); break;
      case 'chest': this.sfx.chest(); if (e.gift !== 'wolves') this.sfx.voices.news('news-chest'); fx.burst(e.x, e.z, '#ffd84a', 26, 8); if (e.gift === 'food' || e.gift === 'wood') this.pops.push({ x: e.x, z: e.z, t: performance.now(), el: `+${e.n}`, kind: e.gift }); else h.toast(e.gift === 'knight' ? tr('W skrzyni czekał rycerz!') : e.gift === 'wolves' ? tr('Zasadzka! Wilki!') : tr('Magiczna skrzynia!'), e.gift === 'wolves' ? 'bad' : 'good'); break;
      case 'boon': if (e.mine) { this.sfx.flag(true); this.comment('news-boon', 0.55); h.big(T.BOON[e.kind][0], T.BOON[e.kind][1]); for (const a of this.actors.values()) if (a.mine) fx.pulse(a.x, a.z, 0.5, 2.6, 0.9, T.BOON_COLOR[e.kind]); } else { h.toast(`${this.nameOf(e.side)}: ${T.BOON[e.kind][0].toLowerCase()}`, this.friend(e.side) ? 'good' : 'bad'); if (!this.friend(e.side)) this.sfx.horn(); } break;
      case 'fallen': { const own = e.side === this.side, name = this.nameOf(e.side); this.sfx.found(); this.stage.shake(0.4); if (own) this.selected.clear(); h.big(own ? T.fell(this.realms[e.side].look.queen) : tr('{name}: koniec panowania', { name }), own ? tr('Możesz oglądać dalej albo wyjść z menu') : this.friend(e.side) ? tr('Sojusznik odpadł') : tr('Jeden rywal mniej')); h.ping(HOMES[e.side], '#ffd15c'); break; }
      case 'cure': fx.burst(e.x, e.z, '#7be08a', 5, 3); fx.pulse(e.x, e.z, 0.4, 1.7, 0.7, '#7be08a'); break;
      case 'vet': this.sfx.coin(); this.praise(); fx.pulse(e.x, e.z, 0.5, 3, 0.9, '#ffd15c'); h.toast(tr('{role} zostaje weteranem', { role: T.ROLE[e.role] }), 'good'); break;
      case 'weather': if (e.kind === 'rain' || e.kind === 'storm') fx.clear(); break;
      case 'slain':
        if (!BUILT.has(e.role) && e.role !== 'dog') this.stage.traces.fell(e, e.role === 'knight');
        if (e.role === 'dog') { fx.burst(e.x, e.z, '#e8d8b0', 12, 5); this.sfx.fall(this.near(e) * 0.4); const a = this.dying.find((q) => q.fig.role === 'dog' && dist(q, e) < 3); if (a) this.yelp(a, 0.9); break; }
        if (e.role === 'house' || e.role === 'lair') { if (e.role === 'lair') h.toast(tr('Jaskinia zburzona'), 'good'); break; }
        if (e.role === 'trap') break;
        if (e.role === 'wall' || e.role === 'gate') { fx.burst(e.x, e.z, '#a5815a', 16, 6); this.sfx.crash(this.near(e) * 0.7); if (e.mine) h.ping(e, '#ff6a70'); break; }
        if (e.role === 'tower') { fx.burst(e.x, e.z, '#cdb79a', 30, 7); this.sfx.crash(Math.max(e.mine ? 0.35 : 0, this.near(e))); h.toast(e.mine ? tr('Strażnica stracona') : tr('Strażnica zburzona'), this.friend(e.side) ? 'bad' : 'good'); h.ping(e, '#ff6a70'); break; }
        if (e.role === 'catapult' || e.role === 'ram' || BUILT.has(e.role)) { fx.burst(e.x, e.z, '#a5815a', 34, 9); this.sfx.crash(Math.max(e.mine ? 0.35 : 0, this.near(e))); if (e.mine || (e.role !== 'ram' && e.role !== 'catapult')) h.toast(e.role === 'ram' ? tr('Taran stracony') : `${T.ROLE[e.role]}: ${e.mine ? tr('strata') : tr('zburzone')}`, this.friend(e.side) ? 'bad' : 'good'); h.ping(e, '#ff6a70'); break; }
        if (isBeast(e.role)) { fx.burst(e.x, e.z, '#c9b48a', e.role === 'troll' ? 34 : 10, e.role === 'troll' ? 10 : 5); this.sfx.fall(this.near(e) * (e.role === 'troll' ? 1 : 0.5)); if (e.role === 'troll') { this.sfx.voices.world('troll-die', 0.8 * Math.max(0.4, this.near(e)), 0); this.stage.shake(0.5 * this.near(e)); h.toast(tr('Troll pokonany!'), 'good'); } break; }
        fx.soul(e.x, e.z, uiOf(e.side)); if (e.mine || !this.friend(e.side)) this.tally[e.mine ? 1 : 0]++; fx.burst(e.x, e.z, '#c9b48a', 8); this.sfx.fall(this.near(e));
        this.sfx.voices.world('cry-die', (this.siege ? 0.205 : 0.095) * this.near(e), this.siege ? 0.55 : 1.55, 0.95 + Math.random() * 0.1); break;
      case 'found': this.sfx.found(); h.big(this.duel ? T.itIs(this.realms[this.rivals()[0]].look.queen) : tr('Tu jest wrogi władca!'), ''); h.ping(e, '#ffd15c'); break;
      case 'alarm': if (e.king) { this.rival?.blood(true); this.kingHurt = this.snap!.time; this.sfx.found(); this.sfx.voices.news('news-danger'); h.big((this.queen ? tr('Ratuj królową!') : tr('Ratuj króla!')), ''); } h.ping(e, '#ff6a70'); break;
      case 'gain': this.pops.push({ x: e.x, z: e.z, t: performance.now(), el: `+${e.n}`, kind: e.kind }); if (e.loot) { this.sfx.coin(); } break;
      case 'pack': {
        const own = e.side === this.side, queen = this.realms[e.side].look.queen, king = [...this.actors.values()].find((a) => a.fig.role === 'king' && a.fig.side === e.side), mate = !own && this.friend(e.side);
        if (e.now === 'home') { if (own) { h.toast(tr('Jamniki wracają na plac zabaw'), 'good'); this.due = { cue: 'thanks', from: this.clock + 0.6, by: this.clock + 9 }; this.fuss = { task: 'clap', at: null, until: this.clock + 4 }; } break; }
        if (king) h.ping(king, uiOf(e.side));
        if (e.now === 'out') { if (king) fx.pulse(king.x, king.z, 1.2, 6, 0.8, uiOf(e.side)); if (own) { h.toast(queen ? tr('Jamniki do boju! Dopóki walczą, królowej nic nie grozi') : tr('Jamniki do boju! Dopóki walczą, królowi nic nie grozi'), 'good'); this.sfx.voices.news('news-pack'); this.due = { cue: 'pack', from: this.clock + 2.7, by: this.clock + 10 }; } else if (!mate) { h.toast(queen ? tr('Jamniki bronią królowej! Najpierw pokonaj je') : tr('Jamniki bronią króla! Najpierw pokonaj je'), 'bad'); } }
        else if (own) { h.toast(queen ? tr('Jamniki pokonane. Królowa bez obrony!') : tr('Jamniki pokonane. Król bez obrony!'), 'bad'); this.sfx.voices.news('news-packdown'); } else if (!mate) { h.toast(queen ? tr('Jamniki pokonane. Teraz królowa!') : tr('Jamniki pokonane. Teraz król!'), 'good'); }
        break;
      }
      case 'tree': this.stage.birds.startle(e); this.sfx.tree(this.near(e)); if (Math.random() < 0.3 && this.actorNear(e.x, e.z)?.mine) this.sfx.voices.world('news-timber', 0.5 * this.near(e), 12); break;
      case 'ping':
        h.ping(e, '#72efff'); fx.pulse(e.x, e.z, 1, 7, 1.4, '#72efff'); this.lastEvent = e;
        if (e.side !== this.side) h.toast(tr('{name} wskazuje miejsce na mapie', { name:this.nameOf(e.side) }));
        break;
      case 'bell': {
        const own = e.side === this.side, friend = this.friend(e.side); this.bells = [...this.bells.filter((q) => q.side !== e.side), { x: e.x, z: e.z, side: e.side, time: this.snap!.time }];
        this.sfx.found(); this.lastEvent = e; h.ping(e, friend ? '#ff6a70' : '#ffd15c'); fx.pulse(e.x, e.z, 1, 14, 1.6, '#ffd15c');
        h.big(tr('Dzwon na statku'), own ? tr('Załoga wypatrzyła Twojego władcę. Wszyscy wiedzą, gdzie jest.') : tr('Załoga widzi władcę na brzegu: {name}', { name: this.nameOf(e.side) })); break;
      }
      case 'horde': {
        const from = wayName(e.road); this.lastEvent = e; h.ping(e, '#ff6a70');
        if (e.come) { this.sfx.invasion(); this.sfx.voices.world('troll-roar', 0.5); h.toast(tr('Bestie idą {from}!', { from }), 'bad'); }
        else { for (const wait of [0, 1400, 3100]) setTimeout(() => { if (!this.ended) this.sfx.voices.world('beast-wolf', 0.9, 0, 0.8 + wait / 12000); }, wait); this.sfx.unhood(); h.big(tr('Wycie {from}', { from }), tr('Fala {n}. Ustaw wojsko po tej stronie', { n: e.wave })); }
        break;
      }
      case 'band': this.sfx.flag(true); this.lastEvent = e; h.ping(e, '#ffd15c'); fx.pulse(e.x, e.z, 2, 16, 1.5, '#ffd15c'); fx.burst(e.x, e.z, '#ffd15c', 34, 9); h.big(tr('Wioska wolna'), tr('Dołącza {n} ochotników', { n: e.n })); break;
      case 'craze': this.sfx.coin(); h.toast(tr('Kupcy szaleją za nowym towarem: {good}', { good: T.GOODS[e.good][0].toLowerCase() }), 'good'); break;
      case 'toll': {
        const teams = this.snap!.teams ?? [], team = teams[this.side], ours = e.gain[team], theirs = e.gain[teams.find((t) => t !== team) ?? team]; this.sfx.found();
        HAMLETS.forEach((q, i) => { const o = this.snap!.hamlets[i].owner; if (o !== null) fx.pulse(q.x, q.z, 2, 18, 2, this.friend(o) ? '#ffd15c' : '#ff6a70'); });
        h.toast(tr('Dzwon bije: my +{a}, rywale +{b}', { a: ours, b: theirs }), ours > theirs ? 'good' : ours < theirs ? 'bad' : ''); break;
      }
      case 'raid': this.advise('news-raid', 45); h.toast(`${T.hamlet(e.hamlet)}: ${tr('atak!')}`, 'bad'); h.ping(HAMLETS[e.hamlet], '#ff6a70'); this.lastEvent = HAMLETS[e.hamlet]; break;
      case 'captured': {
        const was = this.held[e.hamlet], mine = e.side === this.side;
        this.held[e.hamlet] = e.side;
        this.sfx.flag(mine);
        if (mine || was === this.side) {
          const line = mine ? 'news-village' : 'news-lostvillage';
          if (this.siege) {
            if (!this.rival?.village(was, e.side, this.sfx.voices.has(line))) this.advise(line, mine ? 30 : 8); // several villages in a row are one piece of news
          } else if (mine) this.comment('news-village', 0.6);
          else this.advise('news-lostvillage', 8);
        }
        this.lastEvent = HAMLETS[e.hamlet]; fx.pulse(this.lastEvent.x, this.lastEvent.z, 2, 12, 1.4, uiOf(e.side)); h.ping(this.lastEvent, '#ffd15c');
        if (mine) h.toast(`${T.hamlet(e.hamlet)}: ${tr('Twoja')}`, 'good');
        else if (was === this.side) h.toast(`${T.hamlet(e.hamlet)}: ${tr('stracona')}`, 'bad');
        else if (this.duel) h.toast(`${T.hamlet(e.hamlet)}: ${tr('rywala')}`, 'bad');
        break;
      }
      case 'spawn': this.sfx.spawn(); break;
      case 'zone': if (e.stage === 'unmask') this.sfx.unhood(); else this.sfx.horn(); if (e.stage === 'warn') this.sfx.voices.news('news-fog'); if (e.stage === 'warn') h.big(tr('Nadciąga mgła'), tr('Za pół minuty dolina zacznie się zamykać')); if (e.stage === 'start') h.big(tr('Dolina się zamyka'), tr('Kieruj wszystkich ku wyspie')); if (e.stage === 'unmask') h.big(tr('Kaptury opadają'), tr('Od teraz nikt się nie ukryje')); break;
      case 'zoneLoss': h.toast(tr('{role} ginie we mgle.', { role: T.ROLE[e.role] }), 'bad'); break;
      case 'agreed': h.toast(e.result === 'tribute' ? tr('Trybut zapłacony · {name}', {name:this.nameOf(e.with)}) : tr('Umowa zawarta: {name}', {name:this.nameOf(e.with)}), 'good'); break;
      case 'offer':
        if (e.kind === 'pact') this.sfx.pactOffer(); else this.sfx.coin();
        this.comment('news-offer', 0.25); break;
      case 'deal': {
        this.caravans.depart(this.side,e.with,e.gave,this.clock);
        this.caravans.depart(e.with,this.side,e.got,this.clock);
        this.sfx.coin(); const name = this.nameOf(e.with), gift = !Object.keys(e.gave).length || !Object.keys(e.got).length; h.toast(gift ? (e.asked ? tr('Dar wysłany: {name}', { name }) : tr('Dar od: {name}', { name })) : tr('Umowa zawarta: {name}', { name }), 'good'); if (!gift && !(e.asked && this.rival?.answer(e.with, true))) this.advise('news-deal', 40); const c = this.storehouse('barn') ?? HOMES[this.side]; (Object.keys(e.got) as (keyof typeof e.got)[]).forEach((k, i) => this.pops.push({ x: c.x + i * 3, z: c.z, t: performance.now() + i, el: `+${e.got[k]}`, kind: k })); break; }
      case 'fate': this.sfx.coin(); h.toast(T.FATE_NEWS[e.news].replace('{name}', this.nameOf(e.who)), /^(gift|captives|guests|loot|thanks|betWon|bidWon|cook|lent|repaid|paid|letter)$/.test(e.news) ? 'good' : /^(alone|betOn)$/.test(e.news) ? '' : 'bad'); break;
      case 'refused': this.sfx.no(); h.toast(tr('Odmowa: {name}', { name: this.nameOf(e.by) }), 'bad'); if (!this.rival?.answer(e.by, false)) this.advise('news-refused', 40); break;
      case 'pact': { const own = e.a === this.side || e.b === this.side, names = { a: this.nameOf(e.a), b: this.nameOf(e.b) }; if (own) { this.sfx.flag(true); this.advisor('news-pact'); h.big(tr('Sojusz'), tr('{a} i {b}', names)); } else h.toast(`${tr('Sojusz')}: ${tr('{a} i {b}', names)}`); break; }
      case 'truce': this.sfx.horn(); h.big(tr('Został tylko sojusz'), tr('Wspólnych wrogów już nie ma. Wygra ten, kto zostanie ostatni.')); break;
      case 'betrayed': {
        if (e.fair) { this.sfx.horn(); this.stage.shake(0.3); h.big(tr('Koniec sojuszu'), e.by === this.side ? tr('Dawni sojusznicy są teraz rywalami') : tr('{name} zrywa sojusz', { name: this.nameOf(e.by) })); break; }
        this.sfx.found(); const name = this.nameOf(e.by); if (e.by === this.side) { this.selected.clear(); this.stage.shake(0.5); this.sfx.horn(); h.big(tr('Zdrada'), e.n ? tr('Twoi żołnierze nie chcą służyć zdrajcy') : ''); this.sfx.voices.news('news-traitor'); if (e.n) setTimeout(() => this.sfx.voices.world('knight-mutiny', 0.9), 5200); }
        else if (e.was.includes(this.side)) { this.stage.shake(0.3); this.sfx.horn(); h.big(tr('Zdrada'), e.heir === this.side && e.n ? tr('{name} zdradza, a jego wojsko przechodzi do nas', { name }) : tr('{name} zrywa sojusz', { name })); this.sfx.voices.news('news-betrayed'); }
        else h.toast(tr('{name} zdradza sojuszników', { name }), 'bad'); break;
      }
      case 'denied': if (e.why === 'keep' || e.why === 'citadel') { this.toFort(T.DENIED[e.why]); break; } this.denied(); if (e.missing) h.shortage(e.missing); else h.toast(e.why === 'hands' ? this.handless() : T.DENIED[e.why]); if (e.missing) this.lacking(e.missing); else if (e.why === 'limit') this.advise('news-full', 25); else if (e.why in T.GOODS) this.lacking({ [e.why]: 1 }); break;
    }
  }

  /** An own knight who stands about in the picture with nothing to do. He is lent as he is seen: his place in the rules does not move. */
  private lend(): Loan | null {
    const c = this.stage.cam, ok = (a: Actor) => !!a.mine && a.fig.role === 'knight' && a.mine.mode === 'idle' && !a.mine.high && a.fig.moving < 0.6 && !this.selected.has(a.mine.id), all = [...this.actors.values()].filter((a) => ok(a) && Math.hypot(a.x - c.x, a.z - c.z) < 8 + c.d * 0.25); if (!all.length) return null;
    const a = all[Math.floor(Math.random() * all.length)], x = a.px, z = a.pz; return { at: { x, z }, free: () => this.actors.get(this.keyOf(a)) === a && !!a.mine && a.mine.mode === 'idle' && !this.selected.has(a.mine.id) && Math.hypot(a.px - x, a.pz - z) < 0.4, shift: (d) => { a.skit = d; } };
  }
  private keyOf(a: Actor) { for (const [k, q] of this.actors) if (q === a) return k; return ''; }
  /** Paws throw up earth, and more of it when a head breaks through. */
  private earth(at: P, n: number) { if (this.stage.cam.d < 130) { this.stage.fx.burst(at.x, at.z, '#7a5c40', n > 1 ? 16 : 3, n > 1 ? 6 : 3.5); if (n > 1) this.stage.fx.puff(at.x, at.z, 0.5, 0.5, 5, 0.6, 0.8); } if (n > 1) this.sfx.pluck(this.near(at) * 1.6); else this.sfx.mow(this.near(at) * 0.7); }
  private yelp(a: Actor, vol: number) { const v = this.sfx.voices, own = v.has('pack-yelp'); v.world(own ? 'pack-yelp' : 'beast-dog', vol * this.near(a), 0.4, own ? 0.95 + Math.random() * 0.1 : 1.75 + Math.random() * 0.2); }
  /** Final moment: the camera flies to the losing king. */
  finish(sum: Summary) {
    const loser = sum.winner === null ? null : (this.realms.map((_, s) => s).filter((s) => sum.teams[s] !== sum.winner).sort((a, b) => sum.paths[b].length - sum.paths[a].length)[0] as Side), path = loser === null ? null : sum.paths[loser], at = path?.[path.length - 1] ?? null;
    this.sfx.battle(null, this.stage.cam);
    this.ended = { t: 0, at }; this.selected.clear(); this.later = 0; this.stage.setVision(null);
    if (at && (sum.reason === 'king' || sum.reason === 'zone')) { this.stage.look(at.x, at.z, 26); this.stage.fx.burst(at.x, at.z, '#ffd15c', 34, 8); }
  }

  // ---------- frame ----------
  update(dt: number) {
    const s = this.snap; if (!s) return; this.settle();
    // The sample interval stays at 100 ms of real time. Keep that same interpolation buffer in game time.
    const rate = this.speed === 2 ? 2 : 1, live = this.speed ? dt : 0;
    if (live) { this.clock += dt * rate; const want = s.time - DELAY * rate; this.clock += (want - this.clock) * Math.min(1, dt * 3); if (Math.abs(want - this.clock) > 0.7) this.clock = want; }
    if (this.siege) this.survey();
    this.caravans.update(this.clock,live);
    this.steer(dt);
    for (const a of this.actors.values()) this.animate(a,live);
    this.dying = this.dying.filter((a) => { a.gone += live; a.fig.update(live); a.fig.ring = null; const slow = a.fig.fall >= 0; if (!slow || a.gone > 2.2) a.fig.root.scale.multiplyScalar(Math.max(0.01, 1 - dt * 9)); if (a.gone > (slow ? 2.7 : 0.45)) { this.remove(a); return false; } return true; });
    this.damage?.update(dt);
    this.ruins = this.ruins.filter((t) => { if (t.update(dt)) return true; this.stage.scene.remove(t.root); t.dispose(); return false; }); if (live) { this.overhear(dt); this.dote(dt); } this.aimTower(); this.thread();
    for (const { t, v, seen: keepSeen } of this.keeps.values()) if (t instanceof Piece) { t.open = false; if (v.kind === (this.siege ? 'gate' : 'wall') && v.built === 1) for (const a of this.actors.values()) if (a.fig.side === v.side && a.fig.moving > 0.4 && (a.x - v.x) ** 2 + (a.z - v.z) ** 2 < (this.siege ? 20 : 9)) { t.open = true; break; } if (t.litter || isYardSection(v.kind)) t.near = keepSeen && this.stage.cam.d < 170 && dist(t.root.position, this.stage.cam) < this.stage.cam.d * 1.1 + 15; t.update(v.built < 1 ? dt : live); }
    if (this.siege) this.yards(live);
    if (this.marker.visible) this.marker.scale.setScalar(1 + Math.sin(performance.now() / 220) * 0.12);
    this.hover();
  }
  /** How high somebody is above the ground: on the ground or on top of a wall. */
  private height(a: Actor): number {
    if (!this.siege) return 0;
    if (!a.mine?.high && !a.foe?.high) return 0;
    let best = 0, d = 3.4;
    for (const { v } of this.keeps.values()) {
      if (v.side !== a.fig.side || (v.kind !== 'wall' && v.kind !== 'gate' && v.kind !== 'tower')) continue;
      const dx = v.x - a.x, dz = v.z - a.z;
      if (Math.abs(dx) >= d || Math.abs(dz) >= d) continue;
      const k = Math.hypot(dx, dz);
      if (k < d) { d = k; best = WALK[v.kind][Math.min(1, v.level)] + (v.kind === 'tower' ? 1.7 * v.level : 0); }
    }
    return best || a.lift;
  }
  /** Apply offsets after both simulation actors and ambient animals have moved. */
  separate(dt: number) {
    if (!this.siege || !this.snap) return;
    const camera = this.stage.cam, range = camera.d * 1.1 + 18;
    for (const a of this.actors.values()) {
      if(a.fig instanceof Rider && a.lift < .5 && Math.abs(a.x-camera.x)<range && Math.abs(a.z-camera.z)<range)
        this.spacing.obstacle(a.fig.root.position,1.2,a.wx,a.wz);
      const f = a.fig;
      if (f instanceof Figure && f.fall < 0 && a.lift < .5 &&
          Math.abs(a.x-camera.x) < range && Math.abs(a.z-camera.z) < range) {
        this.spacing.add(a, f.role === 'king', !!((a.duty?.at && f.moving<.4) || a.path?.length || a.skit), f.mode === 'fight');
      }
    }
    this.stage.fauna.obstacles(this.spacing);
    this.stage.life.obstacles(this.spacing);
    for(const {pet} of this.stage.dogs.all) if(pet.root.visible) this.spacing.obstacle(pet.root.position,.67);
    this.spacing.resolve(standY,dt);
    for (const a of this.actors.values()) {
      const f = a.fig, rides = f instanceof Rider; if (!(rides || f instanceof Figure) || (f instanceof Figure && f.fall >= 0) || a.lift >= .5 || a.duty?.at || a.path?.length || a.skit || Math.abs(a.x-camera.x) > range || Math.abs(a.z-camera.z) > range) continue;
      const p = f.root.position, by = this.clearance.ease(a, p, f.heading, f instanceof Wagon ? CART : rides ? HORSE : PERSON, dt); if (!by) continue;
      const y = standY(p.x + by.x, p.z + by.z) - standY(p.x, p.z); if (Math.abs(y) > .45) continue; p.x += by.x; p.z += by.z; p.y += y;
    }
  }
  /** Finds everybody something to do, a few times a second. */
  private employ(a: Actor, f: Figure, dt: number) {
    if ((a.think -= dt) < 0) { a.think = 0.25; const d = duty(a as Actor & { fig: Figure }, this.hands(), this.keeps.values(), this.stage.woods, this.siege, this.clock, f.own && f.mode === 'idle' ? this.ruler() : null, (p) => { const g = this.stage.dogs.near(p, 1.9); return g ? { ...g.pet.at } : null; }); assignDuty(a, d); if (d.crop) f.crop = d.crop; if (d.task === 'stroke' && this.stage.cam.d < 90 && Math.random() < 0.12) this.pops.push({ x: a.x, z: a.z, t: performance.now(), el: '♥', kind: 'love' }); f.task = d.task; const t = toolOf(d.task); if (t) f.trade = t; else if (this.siege && f.mode === 'idle' && !d.task) f.trade = 'none'; if (d.task === 'saw') f.sawn = true; else if (d.task === 'chop') f.sawn = false; }
    const d = a.duty;
    if (d?.aisle && f.mode === 'work') f.trade = f.moving > 0.4 ? 'none' : toolOf(d.task) ?? 'none';
    if (d && d.face !== null && f.moving < 0.4 && f.mode !== 'fight') f.heading = d.face;
  }
  /** Where the own ruler walks right now; nobody bows to one who has been standing around for an hour. */
  private ruler(): P | null { for (const a of this.actors.values()) if (a.mine?.role === 'king') return a.fig.moving > 0.4 ? { x: a.x, z: a.z } : null; return null; }
  /** Hens, the cat, wild animals and the doors of the store react to a click. */
  /** The own finished house of this kind. */
  storehouse(kind: string): TowerView | undefined { return this.snap?.towers.find((t) => t.kind === kind && t.side === this.side && t.built === 1); }
  private showStores(s: Snapshot) {
    this.stage.stores?.set(this.side, s.stock, [...this.keeps.values()].flatMap(({ t, v }) => (t instanceof Piece && isStore(v.kind) ? [{ kind: v.kind, side: v.side, built: v.built, at: t.root, open: (bare: boolean) => t.unroof(bare) }] : [])));
  }
  private fondle(px: number, py: number): boolean {
    const p = this.stage.pick(px, py); if (!p || this.stage.cam.d > 120) return false; const v = this.sfx.voices;
    const pet = this.stage.life.poke(p); if (pet) { if (pet.kind === 'cat') this.pops.push({ x: pet.x, z: pet.z, t: performance.now(), el: '♥', kind: 'love' }); else this.stage.fx.burst(pet.x, pet.z, '#f6ecd8', 7, 3); v.world(pet.kind === 'cat' && v.has('beast-purr') ? 'beast-purr' : `beast-${pet.kind}`, 0.4, 0.4, 0.95 + Math.random() * 0.12); return true; }
    // Somebody who is giving orders is not looking for hedgehogs.
    const wild = this.selected.size ? null : this.stage.fauna.poke(p); if (wild) { if (belled(wild.kind)) this.sfx.cowbell(2); v.world(voiceOf(wild.kind, wild.young), 0.36, 0.4, 0.95 + Math.random() * 0.1); return true; }
    return false;
  }
  private drills = new Map<Piece, Drill>(); private creak = 4;
  /** Recruits in the yards of the barracks, and the crane of the quarry that creaks now and then. */
  private yards(dt: number) {
    const cam = this.stage.cam, on = new Set<Piece>();
    for (const { t, v } of this.keeps.values()) if (v.kind === 'barracks' && v.built >= 1 && t instanceof Piece) {
      on.add(t); let d = this.drills.get(t); if(d && d.extended!==!!v.level){d.dispose();d=undefined} if (!d) this.drills.set(t, (d = new Drill(t, v.side, v, (task, p) => { if (cam.d >= 135) return; const n = this.near(p); if (task === 'shoot') this.sfx.practise(n); else { this.sfx.clack(n); if (cam.d < 90) { this.stage.fx.burst(p.x, p.z, '#e0c27c', 2, 2.5); } } })));
      let danger = false; for (const a of this.actors.values()) if (dist(a, v) < 20 && (a.fig.mode === 'fight' || (!isBeast(a.fig.role as Role) && !this.friend(a.fig.side as Side) !== !this.friend(v.side)))) { danger = true; break; }
      d.update(dt, cam, danger, v.side === this.side && !!this.snap?.queue.length);
    }
    for (const [t, d] of this.drills) if (!on.has(t)) { d.dispose(); this.drills.delete(t); }
    if ((this.creak -= dt) < 0) { this.creak = 6 + Math.random() * 7; let best = 0; for (const { t, v } of this.keeps.values()) if ((v.kind === 'quarry' || v.kind === 'shaft') && t instanceof Piece && t.busy && this.friend(v.side)) best = Math.max(best, this.near(v)); this.sfx.crane(best); }
  }
  private *hands() { for (const a of this.actors.values()) if (a.fig instanceof Figure && a.fig.role === 'peasant') yield a as Actor & { fig: Figure }; }
  /** Hooves throw up dust or grass, and beat louder at a gallop. */
  private hoof(a: Actor, hard: number) {
    const n = this.near(a), d = this.stage.cam.d; if (d > 150 || n < 0.02) return; this.sfx.hoof(n * (0.45 + hard * 0.55), Math.max(-0.8, Math.min(0.8, this.stage.aside(a) / (18 + d * 0.4))));
    if (hard > 0.4 && d < 110 && Math.random() < 0.6) { const h = a.fig.heading, on = surface(a); this.stage.fx.burst(a.x - Math.sin(h) * 1.2 + (Math.random() - 0.5), a.z - Math.cos(h) * 1.2 + (Math.random() - 0.5), on === 'grass' ? '#a8a06c' : on === 'mud' ? '#6a5140' : on === 'stone' ? '#b9b4ac' : '#c9b48a', 2, 2.2); }
  }
  /** The tool meets wood, straw or stone. */
  private beat(a: Actor, t: string) {
    const n = this.near(a), f = a.fig, x = a.x + Math.sin(f.heading) * 1.3, z = a.z + Math.cos(f.heading) * 1.3, fx = this.stage.fx, close = this.stage.cam.d < 110;
    if(a.duty?.key.startsWith('work')){
      const place=this.keeps.get(a.duty.key.slice(4));
      if(place?.t instanceof Piece && isArsenal(place.v.kind)){
        place.t.stroke(t);
        if(t==='forge'){
          this.sfx.anvil(n);
          if(close)fx.burst(x,z,'#ffc35d',5,4.2);
        }else if(t==='quench')this.sfx.quench(n);
        else if(t==='blow' && place.v.kind==='armorer')this.sfx.bellows(n);
        else if(t==='build')this.sfx.nail(n);
        else if(t==='knead' && close)fx.burst(x,z,'#dfba78',2,1.6);
        return;
      }
    }
    // In the mill and the bakery the work leaves its mark on things.
    if (t === 'pour' || t === 'scoop' || t === 'knead' || t === 'bake' || t === 'lay') { for (const { t: p, v } of this.keeps.values()) if ((v.kind === 'mill' || v.kind === 'bakery') && p instanceof Piece && dist(v, a) < 6) { p.stroke(t, a.duty?.mark); break; } if (t === 'bake') { if (close) fx.burst(x, z, '#ffb45a', 5, 3); this.sfx.pluck(n * 0.6); } else if (t !== 'lay') { if (close) fx.burst(x, z, t === 'pour' ? '#e6c878' : '#f6f1e6', t === 'knead' ? 2 : 5, 2); if (t === 'pour') this.sfx.grain(n); else if (t === 'scoop') this.sfx.scoop(n); else this.sfx.dough(n); } return; }
    // The smith: a breath for the coals, sparks from the anvil, steam from the barrel.
    if (t === 'blow' || t === 'forge' || t === 'quench') { for (const { t: p, v } of this.keeps.values()) if (v.kind === 'smithy' && p instanceof Piece && dist(v, a) < 7) { p.stroke(t, t === 'blow' ? 1 : t === 'forge' ? 2 : 3); if (close && t === 'blow') { const q = onPlot(v, FLUE[0], FLUE[2] + 0.6); fx.burst(q.x, q.z, '#ff9a3c', 3, 2.5); } if (close && t === 'forge') { const q = onPlot(v, 1.75, 1.55); fx.burst(q.x, q.z, '#ffd27a', 6, 4.5); fx.burst(q.x, q.z, '#ff8a2c', 4, 3.5); } break; } if (t === 'blow') this.sfx.bellows(n); else if (t === 'forge') this.sfx.anvil(n); else this.sfx.quench(n); return; }
    // Every stroke of the scythe and every reach of the hand takes the very patch in front.
    if (t === 'scythe' || t === 'pickup' || t === 'reach') for (const { t: p, v } of this.keeps.values()) if ((v.kind === 'farm' || v.kind === 'orchard') && p instanceof Piece && a.duty?.plot === v.key) { p.reap(x, z, t === 'reach'); break; }
    if (t === 'chop') { this.sfx.chop(n); if (a.duty) this.stage.woods.hit(a.duty.tree); if (close) fx.burst(x, z, '#e0bd90', 3, 3); } else if (t === 'mine') { this.sfx.mine(n); if (close) { const ore = a.duty?.key[0] === 's'; fx.burst(x, z, ore ? ORE.rust[2] : '#c9cbd4', 3, 3.5); if (ore) fx.burst(x, z, '#fff0c8', 1, 4); } } else if (t === 'saw') { if (!this.music.sawPlaying()) this.sfx.saw(n); if (close) fx.burst(x, z, '#e0bd90', 1, 1); } else if (t === 'scythe') { this.sfx.mow(n); if (close) fx.burst(x, z, '#e6c878', 2, 2.5); } else if (t === 'build') this.sfx.nail(n); else this.sfx.pluck(n);
  }
  private animate(a: Actor, dt: number) {
    const b = a.buf, t = this.clock; let i = b.length - 1; while (i > 0 && b[i - 1].t > t) i--;
    const q = b[i], p = b[Math.max(0, i - 1)], k = q.t > p.t ? Math.max(0, Math.min(1, (t - p.t) / (q.t - p.t))) : 1, f = a.fig; let x = p.x + (q.x - p.x) * k, z = p.z + (q.z - p.z) * k; a.px = x; a.pz = z;
    // People at work step up to the very tree or row, a few feet from where the rules have them.
    if (this.siege && f instanceof Figure && a.mine?.role === 'king') { const w = f.mode === 'idle' && f.moving < 0.4 ? this.fuss : null; f.task = w?.task ?? null; if (w?.at) f.heading = Math.atan2(w.at.x - a.x, w.at.z - a.z); }
    if (f instanceof Figure && f.role === 'peasant') {
      if (!a.key.startsWith('bucket')) this.employ(a, f, dt);
      if (f.mode === 'fight' || f.fall >= 0) a.path = undefined;
      approachStation(a, dt);
      x += a.ox; z += a.oz;
    }
    // A knight in a small scene is only drawn elsewhere. Any order, and he is back in a moment.
    else if (a.skit || a.ox || a.oz) { const to = a.skit ?? { x: 0, z: 0 }, ex = to.x - a.ox, ez = to.z - a.oz, el = Math.hypot(ex, ez), st = Math.min(el, dt * (a.skit ? 5 : 7)); if (el > 0.001) { a.ox += (ex / el) * st; a.oz += (ez / el) * st; } x += a.ox; z += a.oz; }
    const vx = x - a.x, vz = z - a.z, step = Math.max(dt, 0.001), raw = Math.hypot(vx, vz) / step, ease = Math.min(1, dt * 9); a.wx += (vx / step - a.wx) * ease; a.wz += (vz / step - a.wz) * ease;
    // Being jostled is not walking: whoever fights keeps his eyes on his rival and his feet on the ground until he really goes somewhere.
    const worker=this.siege && f.role==='peasant';
    const pace = Math.hypot(a.wx, a.wz), fights = f.mode === 'fight', sp = (fights && pace < 2.4) || (f.mode === 'idle' && pace < 1) ? 0 : worker ? Math.min(raw,12) : raw; f.moving += (sp - f.moving) * Math.min(1, dt * 12);
    if (!fights) a.aim = null; else if (a.aim?.who && this.actors.get(a.aim.key) === a.aim.who) { a.aim.x = a.aim.who.x; a.aim.z = a.aim.who.z; }
    if (a.aim) f.heading = Math.atan2(a.aim.x - x, a.aim.z - z); else if (worker ? (pace>1.05 && raw>.55) : pace > (f.mode === 'walk' || f.mode === 'work' ? 0.6 : 1.5)) f.heading = Math.atan2(a.wx, a.wz); else if (f.mode === 'idle' && (a.mine?.high || a.foe?.high)) { const c = CASTLES[f.side]; f.heading = Math.atan2(x - c.x, z - c.z); }
    if (a.mine?.facing !== undefined && !a.aim && f.mode === 'idle' && pace < .6) f.heading = a.mine.facing;
    if (f instanceof Figure) f.astern = !!a.aim && Math.sin(f.heading) * a.wx + Math.cos(f.heading) * a.wz < 0;
    if (vx || vz) a.ground = standY(x, z);
    a.x = x; a.z = z; const up = this.height(a); if (Math.abs(up - a.lift) > 1.6 && a.leap <= 0 && (a.mine?.high || a.foe?.high || a.lift > 2)) a.leap = 0.5; a.leap = Math.max(0, a.leap - dt); a.lift += (up - a.lift) * Math.min(1, dt * 8); if (a.lift < 0.01) a.lift = 0; if (f instanceof Figure) f.plain = a.lift > 0.5 || (f.moving < 0.4 && (INDOORS.has(f.task) || !!a.duty?.key.startsWith('work'))); const y = a.ground + a.lift + Math.sin((a.leap / 0.5) * Math.PI) * 1.1; f.root.position.set(x, y, z); a.hold = Math.max(0, a.hold - dt); a.wait += a.hold > 0 ? dt * 0.12 : dt;
    // From high up, or outside the picture, a figure moves its limbs every third frame. Nobody can tell, and big battles cost a third as much.
    if (f instanceof Rider && !(f instanceof Wagon)) f.couch = this.runs(a, f);
    // At the other end of the land it is enough to keep up now and then.
    const c = this.stage.cam, off = Math.hypot(x - c.x, z - c.z), far = c.d > 150 || off > c.d * 1.1 + 15;
    // At 2× only idle poses in the middle distance can wait an extra frame. Positions still move every frame.
    const stride = far ? (off > c.d * 2 + 40 ? 8 : 3) : this.speed === 2 && c.d > 90 && f.mode === 'idle' && !this.stage.photo ? 2 : 1;
    if (stride === 1 || ++a.nap >= stride) { f.update(a.wait); a.wait = 0; a.nap = stride === 1 ? a.id % 3 : 0; }
    if (f.mode === 'work' && !(f instanceof Figure && f.task) && (a.chop += dt) > 1.1) { a.chop = 0; if (FORESTS.some((q) => dist(q, a) < q.r + 1)) this.sfx.chop(this.near(a)); }
    a.step += sp * dt;
    if (a.step > 2.1) {
      a.step = 0;
      if (!(f instanceof Rider) && c.d < (this.siege ? 135 : 95)) {
        // What lies under the feet takes a while to find out, so ask only for steps that will be heard.
        const vol = this.near(a) * (this.siege ? Math.min(1, (135 - c.d) / 50) : 1); if (vol > 0.15) this.sfx.step(vol, surface(a));
      }
    }
    const sel = !!a.mine && this.selected.has(a.mine.id), ring = a.fig.ring; if (ring) { const k = f.role === 'troll' || f.role === 'ram' || f.role === 'catapult' ? 1.9 : f.role === 'rider' ? 1.65 : 1; ring.size = (sel ? 1.12 : 1.18) * k; ring.on = sel || a === this.hot; if (ring.on) ring.color.set(sel ? '#fff0c4' : uiOf(f.side)); }
  }
  /** At a gallop, with somebody to run down close ahead: time to lower the lance. */
  private runs(a: Actor, f: Rider) {
    if (f.moving < 6) return false; const sx = Math.sin(f.heading), sz = Math.cos(f.heading);
    const allied = this.friend(f.side);
    for (const q of this.actors.values()) {
      const dx = q.x - a.x, dz = q.z - a.z;
      if (q === a || Math.abs(dx) >= 15 || Math.abs(dz) >= 15) continue;
      if (!isBeast(q.fig.role) && this.friend(q.fig.side as Side) === allied) continue;
      const d = Math.hypot(dx, dz);
      if (d < 15 && dx * sx + dz * sz > d * 0.72) return true;
    }
    return false;
  }
  /** The single most useful thing to do now. */
  advice(): Advice {
    if (this.snap!.out[this.side]) return { icon: 'eye', text: tr('Oglądasz grę do końca'), at: null };
    if (this.siege) return this.counsel();
    const s = { ...this.snap!, foes: this.snap!.foes.filter((f) => !isBeast(f.role)) }, us = s.units, king = us.find((u) => u.role === 'king'), n = (...r: Role[]) => us.filter((u) => r.includes(u.role)), ids = (q: MyUnit[]) => q.map((u) => u.id), own = HOME_HAMLET[s.side], foes = this.rivals(), men = n(...FIGHTERS), foe = s.foes.find((f) => f.role === 'king'), wood = NEAR_WOOD[s.side];
    if (king && s.time - this.kingHurt < 6) return { icon: 'king', text: (this.queen ? tr('Ratuj królową!') : tr('Ratuj króla!')), at: king, pick: ids(men), urgent: true };
    const fight = this.battle(); if (fight && fight.share < 0.4) return { icon: 'shield', text: tr('Przegrywasz. Odwrót (R)'), at: fight.at, urgent: true };
    const force = foe ? men.filter((u) => dist(u, foe) < 40).length : 0, against = foe ? s.foes.filter((f) => f.role !== 'peasant' && f.mode !== 'work' && dist(f, foe) < 14).length + (foes.some((q) => dist(foe, HOMES[q]) < CFG.towerRange) ? 3 : 0) : 0;
    if (foe && force > against) return { icon: 'king', text: tr('To wrogi władca. Atakuj!'), at: foe, pick: ids(men.filter((u) => dist(u, foe) < 60)), urgent: true };
    if (foe) return { icon: 'eye', text: tr('Wrogi władca ma silną obronę'), at: foe };
    if (s.zone !== null && king && Math.hypot(king.x, king.z) > s.zone - 14) return { icon: 'king', text: this.queen ? tr('Uciekaj królową na wyspę!') : tr('Uciekaj królem na wyspę!'), at: king, pick: [king.id], urgent: true };
    const hands = n('peasant'), idle = hands.filter((u) => u.site === null && u.mode === 'idle'), onWood = hands.filter((u) => u.site !== null && u.site >= FIELDS.length).length;
    if (idle.length && s.zone === null) { const w = onWood === 0 && hands.length > idle.length; return { icon: w ? 'wood' : 'food', text: w ? tr('Wyślij chłopa do lasu') : tr('Wyślij chłopów na pole'), at: SITES[w ? wood : own], pick: ids(w ? idle : idle.slice(0, Math.max(1, idle.length - 1))) }; }
    if (!onWood && hands.length > 1 && s.zone === null) return { icon: 'wood', text: tr('Wyślij chłopa do lasu'), at: SITES[wood], pick: ids(hands.slice(0, 1)) };
    if (s.hamlets[own].owner !== s.side) return { icon: 'flag', text: tr('Zajmij wioskę'), at: HAMLETS[own], pick: ids(men.filter((u) => !u.guard)) };
    if (king && !men.some((u) => u.guard)) return { icon: 'shield', text: this.queen ? tr('Daj królowej straż') : tr('Daj królowi straż'), at: king, pick: ids(n('knight').slice(0, 1)) };
    if (hands.length < 4 && s.zone === null && s.stock.food >= CFG.cost.peasant.food) return { icon: 'peasant', text: tr('Najmij chłopa'), at: null };
    if (this.crownAt && s.time - this.crownAt.time < 40 && men.length > 3) return { icon: 'eye', text: tr('Idź za złotymi śladami'), at: this.crownAt.at, pick: ids(men.filter((u) => !u.guard)) };
    if (s.stock.wood >= CFG.tower.cost[0].wood + 5 && s.towers.filter((t) => t.side === s.side && t.kind === 'tower').length < 2) return { icon: 'tower', text: tr('Postaw strażnicę'), at: HAMLETS[own], pick: ids(hands.slice(0, 1)) };
    const chest = s.chests.map((c) => ({ c, u: us.filter((u) => u.role !== 'king' && u.mode !== 'fight').sort((a, b) => dist(a, c) - dist(b, c))[0] })).filter((q) => q.u && dist(q.u, q.c) < 60)[0]; if (chest) return { icon: 'chest', text: tr('Zabierz skarb'), at: chest.c, pick: [chest.u.id] };
    const up = CFG.fort.cost[s.castle]; if (up && s.time > 180 && s.stock.food >= up.food && s.stock.wood >= up.wood) return { icon: 'fort', text: tr('Rozbuduj zamek'), at: HOMES[s.side] };
    if (s.shrines[s.side].rest === 0 && s.time > 90 && men.length > 2 && s.zone === null) return { icon: 'might', text: tr('Pomódl się w kamiennym kręgu'), at: SHRINES[s.side], pick: ids(men.filter((u) => !u.guard).slice(0, 2)) };
    if (us.length + s.queue.length < s.limit && s.stock.food >= CFG.cost.knight.food && s.stock.wood >= CFG.cost.knight.wood) return { icon: 'knight', text: tr('Najmij rycerza'), at: null };
    if (s.hamlets[ISLE].owner !== s.side) return { icon: 'flag', text: tr('Zajmij wyspę'), at: HAMLETS[ISLE], pick: ids(men.filter((u) => !u.guard)) };
    if (men.length < 6) return { icon: 'knight', text: tr('Zbierz sześciu wojowników'), at: null };
    return { icon: 'eye', text: tr('Szukaj wrogiego władcy'), at: HAMLETS[HOME_HAMLET[foes[0]]], pick: ids(men.filter((u) => !u.guard)) };
  }
  /** The same for the stronghold mode. */
  private counsel(): Advice {
    const s = this.snap!, us = s.units, king = us.find((u) => u.role === 'king'), men = us.filter((u) => FIGHTERS.includes(u.role)), ids = (q: MyUnit[]) => q.map((u) => u.id), home = HOMES[s.side];
    if (king && s.time - this.kingHurt < 6) return { icon: 'king', text: (this.queen ? tr('Ratuj królową!') : tr('Ratuj króla!')), at: king, pick: ids(men), urgent: true };
    const fight = this.battle(); if (fight && fight.share < 0.35 && dist(fight.at, home) > 50) return { icon: 'shield', text: tr('Przegrywasz. Odwrót (R)'), at: fight.at, urgent: true };
    const raid = s.foes.filter((f) => f.role !== 'peasant' && f.role !== 'dog' && !isBeast(f.role) && dist(f, home) < 62); if (raid.length > 1) return { icon: 'fight', text: tr('Wróg pod zamkiem!'), at: raid[0], pick: ids(men), urgent: true };
    const foe = this.rivals()[0], next = plan(s, (o) => this.friend(o), HOMES[foe ?? s.side]);
    const trial = s.deed && foe !== undefined ? trialAdvice(s, s.deed, next, ids(men.filter((u) => !u.guard)), (o) => this.friend(o), foe) : null; if (trial) return trial;
    // With friends only there is no castle to storm.
    return foe === undefined && next.at === HOMES[s.side] ? { icon: 'eye', text: tr('Buduj w spokoju, wrogów tu nie ma'), at: null } : next;
  }
  /** Inspect the workplace. Only the player can pause it in its own panel. */
  inspectWorkshop(t: TowerView) {
    if (this.placing) this.setPlacing(null);
    this.selected.clear();
    this.tower = t.id;
    this.stage.look(t.x, t.z, Math.min(this.stage.goal.d, 70));
    this.refresh();
  }
  follow(a: Advice) {
    // Advice to build puts the building in hand at once.
    if (this.siege && a.icon in S.cost && this.placing !== a.icon) this.quick(a.icon as Place);
    if (this.siege && a.icon === 'fort') return this.toFort(); if (this.siege && ['knight', 'archer', 'ram'].includes(a.icon)) this.hud.showArmy();
    if (a.at) this.stage.look(a.at.x, a.at.z, Math.min(this.stage.goal.d, 90)); if (a.pick?.length) { this.selected = new Set(a.pick); this.refresh(); }
  }
  /** Named places and passing numbers, drawn over the valley. */
  places() {
    const s = this.snap; if (!s) return []; const now = performance.now(), out: { key: string; x: number; y: number; cls: string; icon: keyof typeof import('./icons.ts').ICON | null; text: string }[] = [];
    const add = (key: string, p: P, y: number, cls: string, icon: (typeof out)[0]['icon'], text: string) => { const q = this.stage.project(p.x, y, p.z); if (q.ok) out.push({ key, x: q.x, y: q.y, cls, icon, text }); };
    HAMLETS.forEach((h, i) => { const q = s.hamlets[i]; if (q.flag) add(`h${i}`, h, 11, `place ${CORNER[q.flag.side]}`, q.flag.paused ? 'fight' : 'flag', q.flag.paused ? '' : `${Math.round(q.flag.k * 100)}%`); });
    waiting(s.deed).forEach((p, i) => add(`w${i}${p.x}`, p, 14, 'place seen', 'people', '+'));
    for (const [k, { v }] of this.keeps) if ((v.built < 1 && (v.kind !== 'wall' && v.kind !== 'trap' || v.built > 0)) || (v.up !== null && v.kind !== 'wall' && v.kind !== 'gate')) add(`b${k}`, v, v.kind === 'wall' || v.kind === 'trap' ? 4 : 9, `place ${CORNER[v.side]}`, v.kind, `${Math.round((v.built < 1 ? v.built : v.up!) * 100)}%`);
    s.shrines.forEach((q, i) => { if (q.k > 0) add(`s${i}`, SHRINES[i], 10, 'place seen', 'might', `${Math.round(q.k * 100)}%`); });
    const survey = !this.placing && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
    if (this.siege) for (const [k, { v }] of this.keeps) if (v.built === 1 && v.crew && v.side === this.side) {
      if (survey && !v.paused && v.shift && isShop(v.kind)) {
        add('eff'+k,v,7,'place '+(v.lack || !v.crew[0] ? 'want' : 'seen'),S.jobs[v.kind].makes,v.shift.work+'%');
        continue;
      }
      if (v.paused) add(`p${k}`, v, 7, 'place stopped', 'pause', ''); else if (v.full && isShop(v.kind)) { const kit = S.jobs[v.kind].makes; if (kit === 'arms' || isEquipment(kit)) add(`f${k}`, v, 7, 'place filled', kit, `${s.stock[kit] ?? 0}/${roomFor(kit, !!this.storehouse('armory'))}`); } else if (v.crew[0] < v.crew[1]) add(`c${k}`, v, 7, 'place seen', 'peasant', `${v.crew[0]}/${v.crew[1]}`); else if (v.lack) add(`l${k}${v.lack}`, v, 7, 'place want', v.lack, '!'); }
    if (this.placing === 'cottage' && this.shape?.visible) {
      const at = this.shape.position, n = beds(this.side, at);
      const pending = s.towers.reduce((total, t) => total + (t.side === this.side && t.kind === 'cottage' && t.built < 1 ? beds(this.side, t) : 0), 0);
      const gain = Math.max(0, Math.min(n, populationCap(s.out) - s.limit - pending));
      const label = tr('Miejsca: {n}', { n });
      add('beds', at, at.y + 10, 'place seen', 'unknown', gain < n ? `${label} (+${gain})` : label);
    }
    if (this.placing === 'quarry') ROCKS.forEach((q, i) => add(`o${i}`, q, 6, 'place seen', 'stone', tr('złoże kamienia')));
    if (this.placing === 'shaft') ORES.forEach((q, i) => add(`o${i}`, q, 6, 'place seen', 'iron', q.rich ? tr('bogate złoże') : tr('małe złoże')));
    s.camps?.forEach((q,i)=>{
      if(q.taken || (!q.progress && dist(this.stage.cam,q)>=65))return;
      const {rewards,party,wait}=S.logistics;
      const loot=q.kind==='trade'?tr('Kupcy · {gold} złota i {bread} chleba',rewards.trade):
        q.kind==='wood'?tr('Drwale · {wood} drewna i {stone} kamienia',rewards.wood):
        tr('Straż · {gold} złota i {arms} sztuki broni',rewards.guard);
      add('camp'+i,q,8,'place seen',q.kind==='wood'?'wood':q.kind==='trade'?'gold':'arms',
        q.progress?tr('Obóz · {n}%',{n:Math.round(q.progress*100)}):tr('{loot} · {party} żołnierzy na {wait} s',{loot,party,wait}));
    });
    if (this.lineCost) add('cost', this.lineCost.at, 6, `place ${this.lineCost.ok ? '' : 'no'}`, 'wood', String(this.lineCost.n * (this.siege ? S.cost.wall.wood : CFG.wall.cost)));
    if (this.kingSeen && s.time - this.kingSeen.time < 60) add('k', this.kingSeen.at, 15, 'place seen foe', 'king', `${Math.round(s.time - this.kingSeen.time)} s`);
    if (this.saying) { const a = this.monarch, q = a && this.stage.project(a.x, standY(a.x, a.z) + a.lift + 4.9, a.z); if (q?.ok) out.push({ key: 'words', x: Math.max(130, Math.min(innerWidth - 130, q.x)), y: Math.max(110, q.y - 34), cls: 'words', icon: null, text: this.saying.text }); }
    this.pops = this.pops.filter((p) => now - p.t < 1500); this.pops.forEach((p) => add(`p${p.t}${p.x}`, p, 5 + (now - p.t) / 450, `pop ${p.kind}`, p.kind === 'love' ? null : (p.kind as 'food' | 'wood' | 'stone'), p.el));
    return out;
  }
  /** The fight that matters most right now, and how it is going. */
  private tally: [number, number] = [0, 0]; private battleOn = 0; private battleAt: P = { x: 0, z: 0 };
  battle(): { at: P; ours: number; theirs: number; share: number; ids: number[]; beast: 'wolf' | 'troll' | null; rival?: Side } | null {
    const s = this.snap; if (!s) return null; const now = s.time, busy = s.units.filter((u) => u.mode === 'fight');
    if (busy.length) { if (now - this.battleOn > 7) this.tally = [0, 0]; this.battleOn = now; this.battleAt = { x: busy.reduce((a, u) => a + u.x, 0) / busy.length, z: busy.reduce((a, u) => a + u.z, 0) / busy.length }; if (busy.some((u) => dist(u, this.battleAt) > 30)) this.battleAt = busy[0]; }
    else if (this.battleOn && now - this.battleOn > 5) { this.battleOn = 0; const [won, lost] = this.tally; if (won + lost > 1) this.hud.toast(`${won > lost ? tr('Wygrana potyczka') : won < lost ? tr('Przegrana potyczka') : tr('Wyrównana potyczka')}. ${won} : ${lost}`, won >= lost ? 'good' : 'bad'); }
    if (!this.battleOn) return null;
    const here = (q: P) => dist(q, this.battleAt) < 22, us = s.units.filter((u) => here(u) && !HARMLESS.includes(u.role)), them = s.foes.filter((f) => here(f) && !HARMLESS.includes(f.role ?? 'thief')), power = (r: Role | undefined, hp: number) => hp * CFG.hp[r ?? 'thief'] * (CFG.dmg[r ?? 'thief'] / CFG.strike[r ?? 'thief']) * (r === 'witch' ? 2 : r === 'bomber' ? 1.6 : 1);
    if (!them.length) return null;
    const edge = (side: number) => (CFG.handicap[this.realms[side].level].deal / CFG.handicap[this.realms[side].level].take) ** 0.5, rival = them.find((f) => !isBeast(f.role))?.side;
    const a = us.reduce((n, u) => n + power(u.role, u.hp), 0) ** 0.5 * edge(this.side) * us.length ** 0.5, b = them.reduce((n, f) => n + power(f.role, f.hp ?? 1), 0) ** 0.5 * (rival === undefined ? 1 : edge(rival)) * them.length ** 0.5 + s.towers.filter((t) => t.kind === 'tower' && !this.friend(t.side) && dist(t, this.battleAt) < S.towerReach[t.level]).length * 45;
    return { at: this.battleAt, rival, ours: us.length, theirs: them.length, share: a / (a + b || 1), ids: s.units.filter((u) => here(u)).map((u) => u.id), beast: them.every((f) => isBeast(f.role)) ? (them.some((f) => f.role === 'troll') ? 'troll' : 'wolf') : null };
  }
  retreat() { const b = this.battle(); if (!b?.ids.length || this.rooted()) return; this.send({ t: 'move', ids: b.ids, ...HOMES[this.side] }); this.sfx.order(); }
  /** Still marks where the selected people are to stand: pale for a walk, red for a fight. Nothing is drawn along the way. */
  private threads = (() => { const ring = new THREE.RingGeometry(0.42, 0.6, 20).rotateX(-Math.PI / 2), m = new THREE.InstancedMesh(ring, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, toneMapped: false }), 80); m.setColorAt(0, new THREE.Color()); m.count = 0; m.frustumCulled = false; m.renderOrder = 6; return m; })();
  private readonly orderMatrix = new THREE.Matrix4();
  private readonly routeColor = new THREE.Color('#72efff');
  private thread() {
    const m = this.threads, fresh = performance.now() - this.told.t < 1600;
    if (!m.parent) this.stage.scene.add(m);
    this.showRally();
    if (!this.selected.size && !fresh) { m.count = 0; return; }
    // Reserve room for queued waypoints even when a large formation fills the marker pool.
    const route = this.selected.size ? this.snap?.units.find(u => u.route && this.selected.has(u.id))?.route : undefined;
    const limit = m.instanceMatrix.count - (route?.length ?? 0);
    const put: P[] = [];
    for (const a of this.actors.values()) {
      if (put.length >= limit) break;
      const u = a.mine;
      if (!u?.aim || !(this.selected.has(u.id) || (fresh && this.told.ids.has(u.id))) || dist(a, u.aim) < 1.5) continue;
      const q = u.aim;
      if (put.some(o => dist(o, q) < 0.7)) continue;
      const k = q.foe ? 1.9 : 1;
      m.setMatrixAt(put.length, this.orderMatrix.makeScale(k, 1, k).setPosition(q.x, standY(q.x, q.z) + 0.25, q.z));
      m.setColorAt(put.length, q.foe ? RED : PALE);
      put.push(q);
    }
    if (route) for (const p of route) {
      m.setMatrixAt(put.length, this.orderMatrix.makeScale(1.7,1,1.7).setPosition(p.x,standY(p.x,p.z)+0.4,p.z));
      m.setColorAt(put.length, this.routeColor);
      put.push(p);
    }
    m.count = put.length;
    uploadPrefix(m.instanceMatrix, m.count);
    if (m.count) uploadPrefix(m.instanceColor!, m.count);
  }
  private banner: THREE.Group | null = null;
  /** The place where recruits gather, only while the barracks is selected. */
  rally(): P | null { return (this.barracksSelected() && this.snap?.rally) || null; }
  dropRally() { if (this.snap?.rally) this.hud.toast(tr('Nowi żołnierze zostają przy koszarach')); this.send({ t: 'rally', point: null }); }
  /** A flag on the ground that keeps its size on the screen when the view moves away. */
  private showRally() {
    const p = this.rally(); if (!p) { if (this.banner) this.banner.visible = false; return; }
    if (!this.banner) {
      const g = (this.banner = new THREE.Group()), paint = (color: string) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 6, 6).translate(0, 3, 0), paint('#4a2f1a')), cloth = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.7, 8, 1).translate(1.45, 5, 0), paint(uiOf(this.side))), foot = new THREE.Mesh(new THREE.RingGeometry(1, 1.35, 32).rotateX(-Math.PI / 2).translate(0, 0.25, 0), paint('#fff0c4'));
      g.add(pole, cloth, foot); this.stage.scene.add(g);
    }
    const g = this.banner, cloth = (g.children[1] as THREE.Mesh).geometry.attributes.position, t = performance.now() / 260;
    for (let i = 0; i < cloth.count; i++) cloth.setZ(i, Math.sin(cloth.getX(i) * 2 - t) * 0.12 * cloth.getX(i)); cloth.needsUpdate = true;
    g.visible = true; g.position.set(p.x, standY(p.x, p.z), p.z); g.rotation.y = this.stage.cam.yaw; g.scale.setScalar(Math.max(1, this.stage.cam.d / 75));
  }
  /** Dots and health bars that float above heads. Rivals show a hood until they are recognised. */
  labels(): Mark[] {
    const out: Mark[] = [], one = this.siege && this.selected.size === 1 ? this.primary() : null, asked = this.hot?.mine ?? one, lord = asked?.role === 'templar' ? asked : null;
    for (const a of this.actors.values()) {
      const r = a.fig.role, u = a.mine ?? a.foe ?? a.mate; if (!u) continue;
      const p = this.stage.project(a.x, a.fig.root.position.y + (r === 'troll' ? 7.4 : r === 'ram' ? 5.6 : r === 'rider' ? 5.9 : r === 'wolf' ? 3.2 : a.fig.role === 'dog' ? 2.3 : 4.3), a.z); if (!p.ok) continue;
      const m = a.mine, sel = !!m && this.selected.has(m.id), hp = u.hp ?? 1, role = u.role ?? 'unknown';
      out.push({ x: p.x, y: p.y, side: m ? this.side : isBeast(role as Role) ? -1 : (a.foe ?? a.mate)!.side, role, hp: hp < 1 || sel ? hp : null, faint: !a.foe, sel, warn: !!m && (m.outside > 0 || (m.role === 'king' && !m.masked && !this.siege)), shield: !!m?.shield, vet: !!u.vet, rank: m?.victories ? rank(m.victories) : 0, ward: !!m?.ward && (m === asked || (!!lord && dist(m, lord) < S.ward.radius)) });
    }
    for (const { t, v } of this.keeps.values()) if ((v.hp < 1 && v.built === 1) || (v.id !== null && v.id === this.tower)) { const p = this.stage.project(v.x, t.root.position.y + (t instanceof Piece ? t.tall : t.top) + (t instanceof Piece && t.tall < t.top ? 2 : 4), v.z); if (p.ok) out.push({ x: p.x, y: p.y, side: v.side, role: 'tower', hp: v.hp, bare: true }); }
    this.stand.forEach((q, i) => { const hp = this.stage.stands?.hp(i) ?? 1; if (hp >= 1 || hp <= 0) return; const p = this.stage.project(q.x, 9, q.z); if (p.ok) out.push({ x: p.x, y: p.y, side: -1, role: 'tower', hp, bare: true }); });
    return out;
  }
  /** What blows have cost lately. Blows on one person add up in one number instead of raining over him. */
  private wounds: { x: number; z: number; n: number; t: number; last: number; key: unknown; own: boolean; big: boolean }[] = [];
  private wound(e: Extract<GameEvent, { e: 'hit' }>, key: unknown, own: boolean, big: boolean) {
    const now = performance.now(), was = this.wounds.find((w) => w.key === key && now - w.t < WOUND.gather);
    if (was) { was.n = e.kind === 'sweep' ? Math.max(was.n, e.n) : was.n + e.n; was.last = now; was.big ||= big; return; }
    // In a skirmish every number is worth reading. In a battle only the heavy blows and the king are, and never many at once.
    const fray = this.fighters > WOUND.fray; if (fray && !big && !e.king) return; if (this.near(e) < 0.12 || this.wounds.length >= (fray ? WOUND.few : WOUND.most) || this.wounds.some((w) => dist(w, e) < WOUND.apart)) return;
    this.wounds.push({ x: e.x, z: e.z, n: e.n, t: now, last: now, key, own, big: big || e.king });
  }
  losses(): Loss[] {
    const now = performance.now(), out: Loss[] = []; this.wounds = this.wounds.filter((w) => now - w.last < WOUND.stay);
    for (const w of this.wounds) { const p = this.stage.project(w.x, standY(w.x, w.z) + 5 + (now - w.t) / 700, w.z); if (p.ok) out.push({ x: p.x, y: p.y, n: w.n, k: (now - w.last) / WOUND.stay, own: w.own, big: w.big }); }
    return out;
  }
  /** Who stands on this spot. Events speak of the newest snapshot, while figures are drawn a moment late, so the newest position counts. */
  private actorNear(x: number, z: number) {
    let best: Actor | null = null, d = 1.8;
    for (const a of this.actors.values()) {
      if (a.key.startsWith('bucket')) continue;
      const p = a.buf[a.buf.length - 1] ?? a, dx = p.x - x;
      if (Math.abs(dx) >= d) continue;
      const dz = p.z - z;
      if (Math.abs(dz) >= d) continue;
      const k = Math.hypot(dx, dz);
      if (k < d) { d = k; best = a; }
    }
    return best;
  }

  // ---------- input ----------
  private listen() {
    const o = { signal: this.off.signal }, el = this.stage.renderer.domElement;
    el.addEventListener('contextmenu', (e) => e.preventDefault(), o);
    el.addEventListener('pointerdown', (e) => {
      if (this.ended) return;
      if (this.road) { this.road = null; this.refresh(); }
      if(this.roads.active && e.button!==1){
        if(e.button===2)this.roads.stop();
        else {this.roads.down(this.stage.pick(e.clientX,e.clientY));el.setPointerCapture(e.pointerId);}
        return;
      }
      if (this.defending) {
        this.defending = false;
        if (!this.selected.size) return;
        if (!e.button) {
          const p = this.stage.pick(e.clientX,e.clientY);
          if (p) {
            this.send({t:'defend',ids:[...this.selected],x:p.x,z:p.z});
            this.stage.fx.pulse(p.x,p.z,1,S.defence.radius,0.55,'#8fd0ff');
            this.sfx.order();
          }
        }
        return;
      }
      // A right drag moves the map, whoever is selected; with Ctrl it sets the front of the selected troops. The wheel held down, or Alt, turns the view.
      if (e.button === 1 || (e.button === 2 && (!this.placing || e.altKey))) {
        e.preventDefault();
        const order = e.button === 2 && !this.placing;
        const deploy = order && this.siege && e.ctrlKey && !e.shiftKey && !e.altKey && !this.barracksSelected() && this.troops().length > 0;
        this.pan = { button:e.button, x:e.clientX, y:e.clientY, moved:false, order, turn:e.button === 1 || e.altKey,
          from:deploy ? this.stage.pick(e.clientX,e.clientY) ?? undefined : undefined };
        el.setPointerCapture(e.pointerId);
        return;
      }
      if (e.button === 0 && this.placing) {
        if (this.placing === 'wall' && !this.anchor) {
          const p = this.stage.pick(e.clientX, e.clientY);
          if (this.siege && !p) return this.sfx.denied();
          this.anchor = p && (this.siege ? corner(p) : this.snapEnd(p));
          this.pressed = { x: e.clientX, y: e.clientY };
        } else this.plant(e.clientX, e.clientY, e.shiftKey, e.ctrlKey);
        return;
      }
      if (e.button === 2 && this.placing) { this.setPlacing(null); return; }
      if (e.button === 0) { this.drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false, turn: e.altKey }; el.setPointerCapture(e.pointerId); }
    }, o);
    addEventListener('pointermove', (e) => {
      if(this.roads.active && this.snap) this.roads.drag(this.stage.pick(e.clientX,e.clientY),this.snap);
      this.mouse = { x: e.clientX, y: e.clientY, in: true };
      if (this.pan) this.panTo(this.pan, e, false);
      if (this.drag) this.dragTo(this.drag, e, false);
    }, o);
    addEventListener('pointerup', (e) => {
      if (this.roads.active && !e.button && this.snap) {
        const road = this.roads.up(this.stage.pick(e.clientX,e.clientY), this.snap);
        if (road) this.pickRoad(road);
        return;
      }
      if (this.pan && e.button === this.pan.button) {
        const q = this.pan;
        this.panTo(q, e, true);
        this.endPan();
        if (q.moved && q.from) this.deploy(q.from,e,true);
        else if (q.order && !q.moved) this.command(e.clientX,e.clientY,e);
        else if (this.siege && !q.moved && e.button === 1) this.copyBuilding(e.clientX,e.clientY);
      }
      if (e.button === 0 && this.placing === 'wall' && this.anchor && this.pressed) { const far = Math.hypot(e.clientX - this.pressed.x, e.clientY - this.pressed.y) > 14; this.pressed = null; if (far) this.plant(e.clientX, e.clientY, e.shiftKey, e.ctrlKey); return; }
      if (e.button !== 0 || !this.drag) return;
      const d = this.drag;
      this.dragTo(d, e, true);
      this.drag = null; this.hud.box(0, 0, 0, 0); if (d.turn) document.body.classList.remove('panning'); if (d.moved && d.turn) return;
      this.siteId = null;
      if (d.moved) { const x0 = Math.min(d.x0, e.clientX), x1 = Math.max(d.x0, e.clientX), y0 = Math.min(d.y0, e.clientY), y1 = Math.max(d.y0, e.clientY); if (!e.shiftKey) this.selected.clear(); this.tower = null; for (const a of this.actors.values()) if (a.mine) { const p = this.stage.project(a.x, a.fig.root.position.y + 1.4, a.z); if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) this.selected.add(a.mine.id); } this.refresh(); return; }
      const hit = this.actorAt(e.clientX, e.clientY), a = this.worker(hit) ? null : hit;
      const site = !a && this.siteAt(e.clientX, e.clientY);
      if (site) {
        this.siteId = site.id;
        this.selected.clear(); this.tower = null; this.hud.villages.close();
        this.sfx.click(); this.refresh(); return;
      }
      // Workers take no orders, but they do have opinions. What stands behind them is picked all the same.
      if (hit && !a) { this.poke('peasant', this.woman(hit)); this.sfx.voices.reply(this.mood(hit)); }
      if (!hit) { const q = this.stage.pick(e.clientX, e.clientY), whose = q && this.stage.dogs.near(q)?.side, pet = q && this.stage.dogs.pet(q); if (pet) { if (whose === this.side) this.remark('pet', 40); this.pops.push({ ...pet, t: performance.now(), el: '♥', kind: 'love' }); this.sfx.voices.world('beast-dog', 0.4, 0.25, 1.4 + Math.random() * 0.2); return; } }
      // A free deposit puts its building in hand at once; the next click builds it.
      const lode = !hit && !d.moved ? this.lode(e.clientX, e.clientY) : null; if (lode) { this.selected.clear(); this.tower = null; this.hud.villages.close(); this.hud.showCard(lode.kind); this.refresh(); this.quick(lode.kind); return; }
      // Small things that answer a touch.
      if (!hit && this.siege && this.fondle(e.clientX, e.clientY)) return;
      this.hud.villages.close();
      const keep = a ? null : this.towerAt(e.clientX, e.clientY, true); this.tower = keep?.side === this.side ? keep.id : null; if (!a && !keep) { const p = this.stage.pick(e.clientX, e.clientY); if (p && dist(p, CASTLES[this.side]) < 13) this.tower = CASTLE;
        else if (p && this.siege) {
          const village = HAMLETS.findIndex((h,j)=>dist(h,p)<VILLAGE_R[j]);
          const i = village >= 0 ? village : this.outpostAt(e.clientX,e.clientY);
          if (i>=0) this.hud.villages.open(this,i);
        } }
      if (this.siege && !a && !keep && this.tower === null && this.hud.villages.root.hidden && this.snap) {
        const road = roadAt(this.stage.pick(e.clientX, e.clientY), this.snap.roads);
        if (road) return this.pickRoad(road);
      }
      if (this.siege && keep?.id != null && this.tower === keep.id) {
        // A double click on an own building takes another one of its kind in hand.
        if (this.pickedTwice(keep.id) && S.max[keep.kind as Place] > 1) { this.tower = null; this.selected.clear(); this.copyBuilding(e.clientX, e.clientY); return; }
      }
      if (this.tower !== null) {
        if (this.siege && (this.tower === CASTLE || keep?.kind === 'market')) this.hud.govern(keep?.kind === 'market');
        if (this.siege && keep?.kind === 'depot' && keep.built === 1) this.hud.showTrade();
        if (this.siege && keep?.kind === 'barracks') { this.hud.showArmy(); if (keep.built >= 1) this.hud.toast(tr('PPM ustawia punkt zbiórki rekrutów. X go usuwa.')); }
        const t = [...this.keeps.values()].find((q) => q.v === keep)?.t, puff = keep && PUFF[keep.kind]; if (keep && keep.built >= 1 && t instanceof Piece) { t.nudge(); if (puff && this.stage.cam.d < 110) this.stage.fx.burst(keep.x, keep.z + 2.5, puff[0], puff[1], 3); } this.selected.clear(); this.sfx.click(); this.refresh(); return; }
      // A double click, or a click with Ctrl, takes everyone of that kind in view.
      const now = performance.now(); if (a?.mine && (e.ctrlKey || (this.lastPick.id === a.mine.id && now - this.lastPick.t < 380))) { const role = a.mine.role; this.poke(role); if (!e.shiftKey) this.selected.clear(); for (const q of this.actors.values()) if (q.mine?.role === role) { const v = this.stage.project(q.x, 1.4, q.z); if (v.ok && v.x > 0 && v.x < innerWidth && v.y > 0 && v.y < innerHeight) this.selected.add(q.mine.id); } this.sfx.order(); this.refresh(); return; }
      if (a?.mine) this.lastPick = { id: a.mine.id, t: now };
      if (a?.mine) { this.poke(a.mine.role); if (!e.shiftKey) this.selected.clear(); if (e.shiftKey && this.selected.has(a.mine.id)) this.selected.delete(a.mine.id); else this.selected.add(a.mine.id); this.sfx.click(); }
      else if (!e.shiftKey) this.selected.clear();
      this.refresh();
    }, o);
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      // The wheel always zooms; with Alt, or while it is held down, it turns what is being placed. A touchpad sends many small steps, a mouse a few large ones.
      if (this.spinning() && (e.altKey || e.buttons & 4)) {
        if (this.rolled * e.deltaY < 0) this.rolled = 0;
        this.rolled += e.deltaMode ? e.deltaY * 33 : e.deltaY;
        if (Math.abs(this.rolled) >= 50) { this.spin(this.rolled > 0 ? -1 : 1); this.rolled = 0; }
        return;
      }
      this.stage.zoomAt(e.clientX, e.clientY, Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0016));
    }, { ...o, passive: false });
    document.addEventListener('pointerleave', () => { this.mouse.in = false; this.leftAt = performance.now(); }, o);
    const cancelPointer = () => {
      this.endPan();
      // A cancelled drag gets no pointerup. Never apply it on the next click.
      if (this.drag) { this.drag = null; this.hud.box(0, 0, 0, 0); }
      if (this.pressed) this.anchor = this.pressed = null;
    };
    addEventListener('pointercancel', cancelPointer, o);
    addEventListener('blur', () => { cancelPointer(); this.defending = false; this.keys.clear(); this.mouse.in = false; }, o);
    addEventListener('keydown', (e) => {
      // A lone Alt would put the browser's menu in focus.
      if (e.key === 'Alt' && !this.ended) e.preventDefault();
      if (e.code === 'ControlLeft' || e.code === 'ControlRight') this.keys.add(e.code);
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || this.ended || this.hud.modal()) return;
      if (this.siege && (e.ctrlKey || e.metaKey) && !e.shiftKey && e.code === 'KeyZ') {
        e.preventDefault();
        if (!e.repeat) { this.anchor = this.pressed = null; this.send({t:'undo'}); }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // Held toggle keys must not cycle stances or immediately dismiss the guard.
      if (this.siege && e.repeat && (e.code === 'KeyG' || e.code === 'KeyZ')) return;
      if (this.defending && e.code !== 'KeyG' && !e.code.startsWith('Shift')) this.defending = false;
      if (this.siege && e.shiftKey) {
        if (e.code === 'KeyG') { if (!e.repeat) this.quick('defend'); return; }
        if (e.code === 'KeyQ') { if (!e.repeat) this.pickFree(); return; }
        if (e.code === 'KeyC') { if (!e.repeat) this.copyBuilding(this.mouse.x,this.mouse.y); return; }
        if (e.code === 'KeyB') { if (!e.repeat) this.togglePlans(); return; }
      } // Ctrl+R reloads, it is not a retreat
      if (this.spinning() && (e.code === 'Comma' || e.code === 'Period')) { this.spin(e.code === 'Comma' ? 1 : -1); return; }
      this.keys.add(e.code);
      const n = /^Digit([1-9])$/.exec(e.code), quick = ({ KeyZ: 'food', KeyC: 'wood', KeyG: 'guard', KeyV: 'crown', KeyB: 'tower', KeyN: 'wall', KeyM: 'trap', ...(this.siege ? { KeyJ: 'gate', KeyU: 'barracks', KeyI: 'cottage', KeyL: 'hut', KeyO: 'farm', KeyP: 'quarry', KeyT: 'mill', KeyC: 'bakery', Comma: 'shaft', Period: 'smithy', Slash: 'playground', KeyV: undefined, KeyZ: undefined } : {}) } as const)[e.code as 'KeyZ'];
      if (n) this.group(Number(n[1]), e.shiftKey);
      else if (quick) { if (!this.siege || !e.repeat || !(quick in S.cost)) this.quick(quick); }
      else if (e.code === 'KeyZ') this.temper();
      else if (e.code === 'KeyR') this.retreat();
      else if (e.code === 'Delete' && !e.repeat) this.raze();
      else if (e.code === 'KeyQ') this.pickRoles(this.siege ? [...FIGHTERS, 'medic'] : FIGHTERS);
      else if (e.code === 'Home') { e.preventDefault(); this.stage.north(); }
      else if (e.code === 'KeyF') this.idlers();
      else if (e.code === 'KeyH') this.castle();
      else if (e.code === 'Tab') { e.preventDefault(); this.cycle(e.shiftKey ? -1 : 1); }
      else if (e.code === 'Space') { e.preventDefault(); if (this.lastEvent) this.stage.look(this.lastEvent.x, this.lastEvent.z); }
      else if (e.code === 'KeyV' && this.siege) this.hud.parley.toggle();
      else if (e.code === 'KeyY') { this.edgePan = !this.edgePan; this.onEdge?.(this.edgePan); this.hud.toast(this.edgePan ? tr('Widok jedzie za kursorem') : tr('Widok nie jedzie za kursorem')); }
      else if (e.code === 'KeyK') { const k = this.snap?.units.find((u) => u.role === 'king'); if (k) this.focus(k.id); }
      else if (e.code === 'KeyX' && this.barracksSelected()) this.dropRally();
      else if (e.code === 'KeyX' && this.selected.size) this.send({ t: 'stop', ids: [...this.selected] });
      else if (e.code === 'KeyE') { this.selected = new Set(this.snap?.units.map((u) => u.id)); this.refresh(); }
    }, o);
    addEventListener('keyup', (e) => this.keys.delete(e.code), o);
  }
  private troops() {
    return this.snap?.units.filter(u => this.selected.has(u.id) && (FIGHTERS.includes(u.role) || u.role === 'medic' || u.role === 'ram' || u.role === 'catapult' || u.role === 'king')) ?? [];
  }
  private deploy(from:P, e:PointerEvent, commit:boolean) {
    const us=this.troops(), to=this.stage.pick(e.clientX,e.clientY);
    if (!us.length || !to || this.ended || this.hud.modal() || dist(from,to)<.1) { this.orders?.clear(); return; }
    if (!commit) return this.orders?.preview(us,from,to);
    if (this.rooted()) { this.orders?.clear(); return; }
    this.send({t:'move',ids:us.map(u=>u.id),x:from.x,z:from.z,formation:deployment(from,to,us.length)});
    this.stage.fx.pulse(from.x,from.z,.4,1.7,.5,'#fff0c4');
    this.sfx.order();
  }
  private pickFree() {
    const free = this.snap?.units.filter(availableSoldier) ?? [];
    if (!free.length) return this.hud.toast(tr('Brak wolnych żołnierzy'));
    this.selected=new Set(free.map(u=>u.id));
    this.tower=null;
    this.setPlacing(null);
    this.sfx.click();
  }
  private copyBuilding(x: number, y: number) {
    const t = this.towerAt(x, y, true);
    if (!t && this.snap) {
      const road = roadAt(this.stage.pick(x, y), this.snap.roads);
      if (road) return this.layRoad(road.paved, true);
    }
    if (!t || t.side !== this.side) return this.sfx.denied();
    this.beginBuilding(t.kind, t);
  }
  /** Copying always asks for another building, even if the same preview is already active. */
  private beginBuilding(k: Place, copy?: TowerView) {
    if (!copy && this.placing === k) return this.setPlacing(null);
    const own = this.snap!.towers.filter(t => t.side === this.side && t.kind === k).length;
    const plans = this.planning ? this.reserved().filter(t => t.kind === k).length : 0;
    if (own + plans >= S.max[k]) return this.refuse(T.DENIED.many);
    if (k !== 'barn' && k !== 'depot' && this.founding().only) return this.refuse(tr('Najpierw postaw spichlerz i skład'));
    const level = S.civic.requires[k] ?? 0;
    if (level > this.snap!.castle) return this.toFort(level === 1 ? T.DENIED.keep : T.DENIED.citadel);
    if (k === 'cottage' && this.crowded()) return this.refuse(T.DENIED.full);
    if (!this.planning && this.short(priceOf(k, own))) return;
    this.defending = false;
    if (copy && turnable(k)) this.turn = (Math.round(copy.rot / (Math.PI / 2)) & 3) as typeof this.turn;
    this.setPlacing(k);
    if (copy) this.sfx.click();
  }
  /** Quarter turns to the left of what is being placed. It stays for the next building, so that a street faces one way. */
  private turn: 0 | 1 | 2 | 3 = 0; private rolled = 0; private taught = false;
  private spin(by: 1 | -1) { this.turn = ((this.turn + by) & 3) as typeof this.turn; this.sfx.click(); }
  private spinning() { return this.siege && !!this.placing && turnable(this.placing); }
  togglePlans() {
    this.planning=!this.planning;
    this.hud.toast(this.planning ? tr('Planowanie · budowa ruszy po dostawie drewna') : tr('Planowanie wyłączone'));
    this.refresh();
  }
  private panTo(q: NonNullable<Game['pan']>, e: PointerEvent, release: boolean) {
    const { x, y, moved } = q;
    if (!advanceDrag(q, e.clientX, e.clientY, 7)) return;
    if (q.from) {
      if (!release) this.deploy(q.from, e, false);
      return;
    }
    if (!moved && !release) document.body.classList.add('panning');
    if (q.turn) this.stage.turnBy(q.x - x);
    else this.stage.dragBy(x, y, q.x, q.y);
  }
  private dragTo(d: NonNullable<Game['drag']>, e: PointerEvent, release: boolean) {
    const { x, moved } = d;
    if (!advanceDrag(d, e.clientX, e.clientY, 6)) return;
    if (d.turn) {
      if (!moved && !release) document.body.classList.add('panning');
      this.stage.turnBy(d.x - x);
    } else if (!release) this.hud.box(d.x0, d.y0, d.x, d.y);
  }
  private endPan() { this.orders?.clear(); this.pan = null; document.body.classList.remove('panning'); }
  /** Shift and a digit remember the selection; the digit alone brings it back. */
  private group(n: number, store: boolean) { if (store) { this.groups.set(n, [...this.selected]); this.hud.toast(tr('Grupa {n} zapamiętana', { n })); return; } const ids = (this.groups.get(n) ?? []).filter((i) => this.unit(i)); if (!ids.length) return; const same = ids.length === this.selected.size && ids.every((i) => this.selected.has(i)); this.selected = new Set(ids); this.tower = null; if (same) { const us = ids.map((i) => this.unit(i)!); this.stage.look(us.reduce((a, u) => a + u.x, 0) / us.length, us.reduce((a, u) => a + u.z, 0) / us.length); } this.refresh(); }
  /** Everyone of these kinds; asking twice moves the camera to them. */
  pickRoles(roles: Role[], add = false) { const us = this.snap?.units.filter((u) => roles.includes(u.role)) ?? []; if (!us.length) return; const same = !add && us.length === this.selected.size && us.every((u) => this.selected.has(u.id)); if (!add) this.selected.clear(); for (const u of us) this.selected.add(u.id); this.tower = null; if (same) { const c = us[Math.floor((performance.now() / 700) % us.length)]; this.stage.look(c.x, c.z); } this.sfx.click(); this.refresh(); }
  /** Narrows the selection to one kind, or takes that kind out of it. */
  sift(role: Role, out: boolean) { for (const id of [...this.selected]) if ((this.unit(id)?.role === role) === out) this.selected.delete(id); this.refresh(); }
  private pressed: { x: number; y: number } | null = null;
  /** Selects the own castle and shows it. */
  castle() { if(this.siege)this.hud.govern(); this.selected.clear(); this.tower = CASTLE; this.stage.look(HOMES[this.side].x, HOMES[this.side].z); this.sfx.click(); this.refresh(); }
  private setPlacing(on: Place | null) { if(on)this.roads.stop(); this.rolled = 0; if (on && isYardSection(on)) this.hud.toast(tr('Wybierz wolny bok placu zabaw')); else if (on && !this.taught && this.siege && turnable(on)) { this.taught = true; this.hud.toast(tr('Alt i kółko myszy albo klawisze , i . obracają budynek')); } if(on)this.hud.villages.close(); this.placing = on; this.anchor = this.pressed = this.lineCost = null; for (const m of this.line) m.visible = false; document.body.classList.toggle('aiming', !!on); this.border.visible = this.siege && !!on && !roams(on); this.reach.visible = false; if (this.ghost) { this.stage.scene.remove(this.ghost.root); this.ghost.dispose(); this.ghost = null; } this.clearPreview(); U.uGrid.value.z = 0; this.netKey = ''; this.refresh(); }
  private shape: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  private previews = new Map<string, THREE.BufferGeometry>();
  private clearPreview() {
    if (this.shape) {
      this.stage.scene.remove(this.shape);
      this.shape.material.dispose();
      this.shape = null;
    }
    for (const g of this.previews.values()) g.dispose();
    this.previews.clear();
  }
  /** Everything that stands, as the rules of building see it. */
  private siteAt(x: number, y: number) {
    if (!this.snap?.sites?.length) return;
    const p = this.stage.pick(x, y);
    // A gate may be planned over the same span as its supporting wall.
    if (p) return this.snap.sites.findLast(q => gap(q, p) < 0.15);
  }
  private reserved() { return this.snap?.sites?.filter(q => !q.ruin) ?? []; }
  private plots() { return [...this.snap!.towers.filter(q => q.side === this.side),...this.reserved()]; }
  /** Tells the picture where the walls are, whenever a building that this player sees comes or goes. */
  private survey() {
    // Compare just the occupied footprints. Hit points, crews and production
    // change often, but none of them changes where people and carts fit.
    const towers = this.snap!.towers, old = this.surveyed;
    let same = old.length >= towers.length;
    for (let i = 0; same && i < towers.length; i++) {
      const t = towers[i], prev = old[i];
      same = t.x === prev.x && t.z === prev.z && t.rot === prev.rot && t.kind === prev.kind;
    }
    const standing = (i: number) => (this.stage.stands?.hp(i) ?? 1) > 0;
    let n = towers.length;
    for (let i = 0; same && i < this.stand.length; i++) if (standing(i)) same = old[n++] === this.stand[i];
    if (same && n === old.length) return;
    const all = towers.map(({ x, z, kind, rot }) => ({ x, z, kind, rot }));
    this.surveyed = [...all, ...this.stand.filter((_, i) => standing(i))];
    this.clearance.set(this.surveyed); this.caravans.survey(this.surveyed);
  }
  private things(): Thing[] { return [...this.reserved(),...this.snap!.towers.map((t) => ({ x: t.x, z: t.z, kind: t.kind, rot: t.rot })), ...this.stand.filter((_, i) => (this.stage.stands?.hp(i) ?? 1) > 0)]; }
  /** Is there too little wood for what is being placed? A plan may wait for it. */
  private buildingCost(k: Place) { return priceOf(k, this.snap!.towers.filter(t => t.kind === k && t.side === this.side).length); }
  private poor(k: Place | null = this.placing) { return !!k && !this.planning && this.snap!.stock.wood < this.buildingCost(k).wood!; }
  private yard() {
    return this.snap!.towers.find(q => q.side === this.side && q.kind === 'playground' && q.built === 1);
  }
  private yardFits(t: P) {
    const yard = this.yard();
    return yard && besideYard(t, yard);
  }
  private placement(kind: Build, cursor: P) {
    const yard = isYardSection(kind) && this.yard();
    if (yard) {
      const slot = yardSlots(yard).reduce((a,b) => dist(cursor,a) < dist(cursor,b) ? a : b);
      if (dist(cursor,slot) <= S.cell * 1.5) return snap(kind, slot, [], this.turn);
    }
    return snap(kind, cursor, this.plots(), this.turn);
  }
  /** The grid around the pointer: pale where one may build, yellow while the wood is missing, red where not. */
  private known = new Map<string, boolean>(); private netKey = '';
  private net(at: P, all: Thing[]) {
    const R = GRID_RADIUS, G = S.cell, cx = Math.floor(at.x / G), cz = Math.floor(at.z / G), s = this.snap!, key = `${cx},${cz},${all.length},${Math.floor(s.time)},${this.poor()}`, fine = this.poor() ? 192 : 255;
    if (key === this.netKey) return;
    this.netKey = key;
    U.uGrid.value.set((cx - R) * G, (cz - R) * G, G);
    const cells = buildCells.image.data!;
    cells.fill(0);
    if (this.placing && isYardSection(this.placing)) {
      const yard = this.yard();
      if (yard) for (const slot of yardSlots(yard)) {
        const color = this.room(snap(this.placing,slot), all) ? fine : 128;
        for (const dx of [-1,0]) for (const dz of [-1,0]) {
          const x = slot.x / G + dx - cx, z = slot.z / G + dz - cz;
          if (Math.abs(x) <= R && Math.abs(z) <= R) cells[(z+R)*GRID_WIDTH+x+R] = color;
        }
      }
      buildCells.needsUpdate = true;
      return;
    }
    const near = all.filter((t) => Math.abs(t.x - at.x) < 60 && Math.abs(t.z - at.z) < 60 && !isWall(t.kind)), castles = this.castles(), foes = this.menace();
    for (let i = -R; i <= R; i++) for (let k = -R; k <= R; k++) {
      if (i * i + k * k > R * R + 2) continue; const t: Thing = { x: (cx + i + 0.5) * G, z: (cz + k + 0.5) * G, kind: 'tower', rot: 0 }, id = `${cx + i},${cz + k}`; let ok = this.known.get(id); if (ok === undefined) this.known.set(id, (ok = fits(t))); if (ok) ok = (roams(this.placing!) || inland(t, this.side)) && castles.every((c) => dist(c, t) >= S.keepOut) && foes.every((f) => dist(f, t) >= S.foeGap) && !near.some((q) => clash(t, q));
      cells[(k + R) * GRID_WIDTH + i + R] = ok ? fine : 128;
    }
    buildCells.needsUpdate = true;
  }
  /** What stands in the way of this building, or null. */
  private bar(t: Thing, all: Thing[]) {
    if (isYardSection(t.kind) && !this.yardFits(t)) return 'yard';
    return barred(t, this.side, this.castles(), this.menace(), all); }
  private room(t: Thing, all: Thing[]) { return !this.bar(t, all); }
  private castles() { return HOMES.filter((_, q) => q !== this.side && !this.friend(q as Side)); }
  private menace() { return this.snap!.foes.filter((f) => f.role !== 'peasant' && f.role !== 'dog' && !isBeast(f.role)); }
  raze() { if (this.road) return this.changeRoad('unroad'); if (!this.siege || this.tower === null || this.tower === CASTLE) return; this.send({ t: 'raze', id: this.tower }); this.sfx.crash(0.6); this.tower = null; this.refresh(); }
  /** A new wall starts exactly where an old one ends. */
  private snapEnd(p: P): P { let best = p, bd = 3; for (const { v } of this.keeps.values()) if (v.kind === 'wall' && v.side === this.side) for (const k of [-2, 2]) { const q = { x: v.x + Math.sin(v.rot) * k, z: v.z + Math.cos(v.rot) * k }, d = dist(p, q); if (d < bd) { bd = d; best = q; } } return best; }
  private pieces(a: P, b: P) { const L = CFG.wall, d = dist(a, b) || 1, n = Math.max(1, Math.round(Math.min(L.line, d) / L.len)), ux = (b.x - a.x) / d, uz = (b.z - a.z) / d; return Array.from({ length: n }, (_, i) => ({ x: a.x + ux * L.len * (i + 0.5), z: a.z + uz * L.len * (i + 0.5), rot: Math.atan2(ux, uz) })); }
  private aimTower() {
    if (this.siege && !this.placing && this.selected.size) {
      const unit = this.snap?.units.find(u => this.selected.has(u.id) && u.duty);
      const p = this.defending ? this.stage.pick(this.mouse.x,this.mouse.y) : unit?.duty;
      if (p) {
        this.reach.visible = true;
        this.ringAt(p,!this.defending && unit?.duty?.escort ? S.defence.follow : S.defence.radius,'#8fd0ff');
        return;
      }
    }
    const own = this.tower !== null && this.tower !== CASTLE ? this.snap!.towers.find((t) => t.id === this.tower && t.kind === 'tower') : null;
    if (!this.placing && this.siege && this.selected.size === 1) {
      const u = this.primary();
      if (u?.role === 'catapult') { this.reach.visible = true; this.ringAt(u, CFG.reach.catapult, '#ffe2a0'); return; }
      if (u?.role === 'templar') { this.reach.visible = true; this.ringAt(u, S.ward.radius, '#fff1cf'); return; }
      if (u?.role === 'archer') {
        this.reach.visible = true;
        this.ringAt(u, CFG.reach.archer + (u.high ? S.highReach : 0), '#ffe2a0');
        return;
      }
    }
    if (!this.placing) { this.reach.visible = !!own || this.tower === CASTLE; if (own) this.ringAt(own, (this.siege ? S.towerReach : CFG.tower.range)[own.level], '#ffe2a0'); else if (this.tower === CASTLE) this.ringAt((this.siege ? CASTLES : HOMES)[this.side], this.siege ? S.range : CFG.fort.range[this.snap!.castle], '#ffe2a0'); return; }
    const m = this.stage.pick(this.mouse.x, this.mouse.y); if (!m) return;
    if (this.siege) {
      const all = this.things(), what = this.placing, paint = (q: THREE.Mesh, t: Thing, ok: boolean, poor = this.poor()) => { q.visible = true; q.position.set(t.x, standY(t.x, t.z), t.z); q.rotation.y = t.rot; q.scale.z = t.kind === 'gate' ? wallScale(t.rot) : 1; (q.material as THREE.MeshBasicMaterial).color.set(ok ? (this.planning ? '#69dbff' : poor ? '#ffd23f' : '#9dffb0') : '#ff6a70'); };
      this.net(m, all);
      if (what === 'wall') {
        const end = corner(m), run = this.anchor ? course(this.anchor, end, !this.keys.has('ControlLeft') && !this.keys.has('ControlRight')).slice(0, 60) : [{ x: end.x, z: end.z, kind: 'wall' as const, rot: 0 }], kept = this.plots().filter(t=>isWall(t.kind));
        let slots = S.max.wall - kept.filter(t => t.kind === 'wall').length;
        let left = Math.floor(this.snap!.stock.wood / S.cost.wall.wood), good = 0, want = 0;
        const preview = (long: boolean) => {
          const key = long ? 'wall/long' : 'wall';
          let g = this.previews.get(key);
          if (!g) { g = rampartGeo(this.side, 0, long).build(); this.previews.set(key, g); }
          return g;
        };
        if (!this.line.length) {
          const g = preview(false);
          for (let i = 0; i < 60; i++) {
            const q = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.62, toneMapped: false }));
            q.renderOrder = 7; this.line.push(q);
          }
          this.stage.scene.add(...this.line);
        }
        this.line.forEach((q, i) => {
          const t = run[i]; q.visible = false;
          if (!t) return;
          q.geometry = preview(!!diagonal(t.rot));
          if (!this.anchor) { paint(q, t, true); q.scale.set(1.2, 1, 0.16); return; }
          q.scale.x = 1;
          if (kept.some(o => sameSpan(o, t))) return;
          want++;
          const ok = slots > 0 && this.room(t, all), paid = this.planning || left > 0;
          if (ok) { slots--; left--; if (paid) good++; }
          paint(q, t, ok, !paid);
        });
        this.lineCost = this.anchor && want ? { at: end, n: good, ok: good === want } : null; return;
      }
      const t = this.placement(what, m), ok = this.room(t, all);
      const crop = what === 'orchard' ? neighbouringCrop(t, this.side, this.snap!.towers) ?? this.snap!.nextCrop : undefined;
      const variant = crop ? bedModel[crop] : what === 'tower' ? 0 : look(what, t.x, t.z, this.side);
      const beds = what === 'farm' || (what === 'orchard' && variant !== 0);
      const land = beds || what === 'playground' || isYardSection(what) ? biomeAt(t) : 'meadow';
      const key = `${what}/${variant}/${land}`;
      let geometry = this.previews.get(key);
      if (!geometry) {
        geometry = what === 'tower' ? towerShape(this.side, 0).body
          : beds ? farmGeo(this.side, variant, 'all', land).build()
          : MODEL[what](this.side, variant, land).build();
        this.previews.set(key, geometry);
      }
      if (!this.shape) {
        this.shape = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.72, toneMapped: false }));
        this.shape.renderOrder = 7;
        this.stage.scene.add(this.shape);
      } else this.shape.geometry = geometry;
      paint(this.shape, t, ok);
      if (what === 'playground' || isYardSection(what)) {
        const cache = this.shape.userData;
        if (cache.x !== t.x || cache.z !== t.z) {
          cache.x = t.x; cache.z = t.z;
          cache.yard = yardHeight(t.x, t.z) - 0.08;
        }
        this.shape.position.y = cache.yard;
      }
      this.reach.visible = true; this.ringAt(t, what === 'tower' ? S.towerReach[0] : what === 'gate' ? 3 : Math.max(...SIZE[what]) * 0.62, !ok ? '#ff6a70' : this.poor() ? '#ffd23f' : '#8ff0a4'); return;
    }
    if (this.placing === 'wall') {
      const p = this.snapEnd(m), at = this.anchor ? this.pieces(this.anchor, p) : [{ ...p, rot: 0 }]; let left = Math.floor(this.snap!.stock.wood / CFG.wall.cost), good = 0;
      if (!this.line.length) { const g = MODEL.wall(this.side, 0).build(); for (let i = 0; i < Math.ceil(CFG.wall.line / CFG.wall.len) + 1; i++) { const q = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.62, toneMapped: false })); q.renderOrder = 7; this.line.push(q); } this.stage.scene.add(...this.line); }
      this.line.forEach((q, i) => { const w = at[i]; q.visible = !!w; if (!w) return; const ok = !Sim.badWall(w) && this.lit(w) && left-- > 0; if (ok) good++; q.position.set(w.x, standY(w.x, w.z), w.z); q.rotation.y = w.rot; (q.material as THREE.MeshBasicMaterial).color.set(ok ? '#9dffb0' : '#ff6a70'); }); this.lineCost = this.anchor ? { at: p, n: good, ok: good === at.length } : null; return;
    }
    if (this.placing === 'trap') { this.reach.visible = true; this.ringAt(m, CFG.trap.radius + 0.3, this.canPlant(m) ? '#8ff0a4' : '#ff6a70'); return; }
    if (!this.ghost) { this.ghost = new Tower(this.side, 0, 0, 0); this.ghost.set(0, 1, false); this.stage.scene.add(this.ghost.root); }
    this.ghost.root.position.set(m.x, standY(m.x, m.z) - 0.1, m.z); this.reach.visible = true; this.ringAt(m, CFG.tower.range[0], this.canPlant(m) ? '#8ff0a4' : '#ff6a70');
  }
  /** Is this place in own sight, and far enough from the rival castle? */
  private lit(p: P) { const s = this.snap!; return HOMES.every((h, q) => q === this.side || dist(p, h) >= CFG.tower.keepOut) && (s.folk.some((u) => dist(u, p) < CFG.visionUnit) || dist(p, HOMES[this.side]) < CFG.visionHome || s.units.some((u) => dist(u, p) < CFG.visionUnit * (s.weather === 'fog' ? CFG.fogSight : 1)) || HAMLETS.some((h, i) => s.hamlets[i].owner === this.side && dist(h, p) < CFG.visionHamlet) || s.towers.some((t) => t.side === this.side && t.kind === 'tower' && dist(t, p) < CFG.tower.vision)); }
  private ringAt(p: P, r: number, c: string) { this.reach.position.set(p.x, standY(p.x, p.z) + 0.4, p.z); this.reach.scale.set(r, 1, r); (this.reach.material as THREE.MeshBasicMaterial).color.set(c); }
  private canPlant(p: P) { const k = this.placing; return this.lit(p) && !(k === 'tower' ? Sim.badSpot(p) : Sim.badWall(p)) && this.snap!.towers.every((t) => t.kind !== k || dist(t, p) >= (k === 'tower' ? CFG.tower.spacing : 3)); }
  private plant(x: number, y: number, more: boolean, square: boolean) {
    if (this.siege) {
      const p = this.stage.pick(x, y), what = this.placing;
      if (!what) return;
      if (!p) { this.setPlacing(null); return this.sfx.denied(); }
      const plan = this.planning ? { plan: true as const } : {};
      if (what === 'wall') {
        const a = this.anchor, b = corner(p);
        if (!a || dist(a, b) < 1) return this.sfx.denied();
        // Existing spans are skipped silently by the simulation. A partial overlap is fine.
        const kept = this.snap!.towers.filter(t => t.side === this.side && isWall(t.kind));
        if (course(a, b, !square).slice(0, 60).every(t => kept.some(o => sameSpan(o, t)))) return this.refuse(T.DENIED.taken);
        this.send({ t: 'wall', ids: [], ax: a.x, az: a.z, bx: b.x, bz: b.z, diagonal: !square, ...plan });
        this.anchor = more ? b : null;
        this.pressed = this.lineCost = null;
      } else {
        const t = this.placement(what, p), bar = this.bar(t, this.things());
        if (bar) return this.refuse(T.DENIED[bar]);
        if (what === 'cottage' && this.crowded()) { this.setPlacing(null); return this.refuse(T.DENIED.full); }
        this.send({ t: 'build', what, ids: [], x: t.x, z: t.z, ...plan, ...(this.turn && turnable(what) ? { turn: this.turn } : {}) });
        this.netKey = '';
        if (S.max[what] === 1) this.setPlacing(null);
      }
      if (!this.poor(what)) this.sfx.order();
      return;
    }
    const p = this.stage.pick(x, y), ids = [...this.selected], what = this.placing; if (!p || !ids.length || !what) { this.setPlacing(null); return; }
    if (what === 'wall') { const a = this.anchor, b = this.snapEnd(p); if (!a) return; if (dist(a, b) < 1.5) return; this.send({ t: 'wall', ids, ax: a.x, az: a.z, bx: b.x, bz: b.z }); this.sfx.order(); const end = this.pieces(a, b).pop()!; if (more) { this.anchor = { x: end.x + Math.sin(end.rot) * 2, z: end.z + Math.cos(end.rot) * 2 }; this.pressed = null; } else this.setPlacing(null); return; }
    if (!this.canPlant(p)) { this.hud.toast(T.DENIED.place); this.sfx.no(); return; } this.send({ t: 'build', what, ids, x: p.x, z: p.z }); this.sfx.order(); if (!more) this.setPlacing(null);
  }
  upgrade() { if (this.tower === null) return; if (this.tower === CASTLE) this.send({ t: 'fort' }); else this.send({ t: 'upgrade', id: this.tower }); this.sfx.buy(); this.refresh(); }
  /** Everyone without work, and the camera to them. */
  idlers() { const us = this.snap?.units.filter((q) => q.role === 'peasant' && q.mode === 'idle' && q.site === null) ?? []; if (!us.length) return; this.selected = new Set(us.map((u) => u.id)); this.tower = null; this.stage.look(us[0].x, us[0].z, Math.min(this.stage.goal.d, 80)); this.sfx.click(); this.refresh(); }
  // The roof may project outside the village boundary when viewed from the centre.
  /** The free deposit under the cursor, unless a building stands in front of it. */
  private lode(px: number, py: number) { if (!this.siege || !this.snap || this.towerAt(px, py, true)) return null; const p = this.stage.pick(px, py); return p && depositAt(p, this.snap.towers.filter((t) => t.kind !== 'trap')); }
  private outpostAt(px:number,py:number) {
    return this.snap?.hamlets.findIndex((h,i)=>h.owner===this.side && h.works?.some(({kind,left},j)=>{
      const p=villagePlots(i)[j], y=height(p.x,p.z);
      const top=left?3:kind==='watch'?8:4;
      for(let k=1;k<=top;k++){
        const point=this.stage.project(p.x,y+k,p.z);
        if(point.ok && Math.hypot(point.x-px,point.y-py)<Math.max(14,1950/this.stage.cam.d)) return true;
      }
      return false;
    })) ?? -1;
  }
  /** What lies in a house for goods, for the hint. */
  private contents(house: Storehouse) {
    const s = this.snap!, big = !!this.storehouse('armory');
    return kept(house, big).filter((k) => (s.stock[k] ?? 0) >= 1).map((k) => `${T.GOODS[k][0]}: ${Math.floor(s.stock[k] ?? 0)}${isEquipment(k) ? `/${roomFor(k, big)}` : ''}`).join(' · ') || tr('Pusto');
  }
  /** The building under the pointer: the first one the line of sight runs into. Only when there is none, one that is a few pixels away. */
  private towerAt(px: number, py: number, selecting = false): TowerView | null {
    const ray = this.stage.sight(px, py), spare = this.stage.metre(6); let best: TowerView | null = null, bd = Infinity, close: TowerView | null = null, cd = Infinity;
    for (const { v, t } of this.keeps.values()) {
      const thin = isWall(v.kind), [w, d] = thin ? [1.1, 2.1 * wallScale(v.rot)] : SIZE[v.kind as Build].map((q) => q / 2), y0 = t.root.position.y;
      const top = v.built < 1 ? Math.min(t.top, 3) : t.top + (v.level ? v.kind === 'barracks' ? 5 : v.kind === 'cottage' || v.kind === 'smithy' ? 2.4 : 0 : 0);
      // Soldiers are sent across the yard of a barracks, so an order there does not mean the house.
      const front = v.kind === 'barracks' && !(selecting && v.side === this.side) ? 2 : undefined;
      const block = { x: v.x, z: v.z, y0, y1: y0 + top, w, d, rot: v.rot, front }, hit = thin || v.kind === 'tower' ? strike : strikeHouse, at = hit(ray, block);
      if (at !== null) { if (at < bd) { bd = at; best = v; } } else if (!best) { const by = hit(ray, block, spare); if (by !== null && by < cd) { cd = by; close = v; } }
    }
    return best ?? close;
  }
  /** The own wall, gate or tower under the pointer, judged by its whole outline on the screen, with a little to spare. */
  private rampart(px: number, py: number): TowerView | null {
    if (!this.siege) return null; let best: TowerView | null = null, bd = Infinity;
    for (const { v, t } of this.keeps.values()) {
      if (v.side !== this.side || v.built < 1 || v.id === null || !(isWall(v.kind) || v.kind === 'tower')) continue; const w = v.kind === 'tower' ? 2 : 1.1, d = 2.1 * wallScale(v.rot), s = Math.sin(v.rot), c = Math.cos(v.rot), y0 = t.root.position.y, y1 = y0 + (v.kind === 'tower' ? t.top : 5.4); let x0 = 1e9, x1 = -1e9, q0 = 1e9, q1 = -1e9, ok = true;
      for (const a of [-w, w]) for (const b of [-d, d]) for (const y of [y0, y1]) { const p = this.stage.project(v.x + a * c + b * s, y, v.z - a * s + b * c); ok &&= p.ok; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); q0 = Math.min(q0, p.y); q1 = Math.max(q1, p.y); }
      const pad = 9; if (!ok || px < x0 - pad || px > x1 + pad || py < q0 - pad || py > q1 + pad) continue; const k = Math.hypot(px - (x0 + x1) / 2, (py - (q0 + q1) / 2) * 0.6); if (k < bd) { bd = k; best = v; }
    } return best;
  }
  /** Can anybody of the selection stand on a wall? */
  private climbers() { return this.snap?.units.some(u => this.selected.has(u.id) && u.role !== 'ram' && u.role !== 'catapult' && u.role !== 'rider'); }
  cancel() { if (this.road) { this.road = null; this.refresh(); return true; } if(this.roads.active){this.roads.stop();return true;} if (this.defending) { this.defending = false; return true; } if (this.pan?.from) { this.endPan(); return true; } if (this.hud.villages.close() || this.hud.closeCouncil()) return true; if (this.placing) { this.setPlacing(null); return true; } if (this.tower !== null || this.siteId !== null) { this.tower = this.siteId = null; this.refresh(); return true; } if (this.selected.size) { this.selected.clear(); this.refresh(); return true; } return false; }
  private speaker(ids: readonly number[]) {
    const r = this.snap && speakerRole(ids, this.snap.units);
    if (r === 'king' && this.queen) return 'queen';
    if (r === 'ram' || r === 'catapult') return 'knight';
    // Where these have no recordings of their own, somebody similar answers for them.
    if ((r === 'templar' || r === 'rider' || r === 'spear') && !this.sfx.voices.has(`${r}-pick`)) return 'knight';
    if ((r === 'bomber' || r === 'medic') && !this.sfx.voices.has(`${r}-pick`)) return 'peasant';
    return r === 'archer' && !this.sfx.voices.has('archer-pick') ? 'thief' : r;
  }
  private answer(o: Order, ids: number[]) {
    if (o.t === 'stop') return;
    const who = this.speaker(ids); if (!who) return;
    const cue = o.t === 'gather' ? (o.site < FIELDS.length ? 'food' : 'wood') : o.t === 'build' || o.t === 'wall' || o.t === 'help' ? 'build' : o.t === 'attack' ? 'attack' : o.t === 'guard' ? 'guard' : 'go';
    // Only peasants have words for work, so the others answer as if they were sent somewhere.
    this.sfx.voices.reply(`${who}-${(cue === 'food' || cue === 'wood' || cue === 'build') && who !== 'peasant' ? 'go' : cue === 'guard' && who !== 'knight' ? 'go' : cue === 'attack' && (who === 'king' || who === 'queen' || who === 'peasant' || who === 'medic') ? 'go' : cue}`, 0.65);
  }
  /** The advisor comments on trouble at home, and each kind of trouble only once in a while. */
  private nextComment = 0;
  private comment(line: Line, chance: number) {
    const time = this.snap!.time;
    if (time >= this.nextComment && this.sfx.voices.reply(line, chance)) this.nextComment = time + 35;
  }
  /** Veterans come in dozens during a long war. The advisor marvels at one now and then, and the others get only the sign on the screen. */
  private nextPraise = 0;
  private praise() { const time = this.snap!.time; if (time < this.nextPraise) return; this.nextPraise = time + 45; const before = this.nextComment; this.comment('news-vet', 0.3); if (this.nextComment !== before) this.nextPraise = time + 240; }
  /** The own ruler has a weakness for dachshunds: words in a bubble, spoken when they are recorded, and a gesture. `due` waits until the others have finished talking. */
  private saying: { text: string; until: number } | null = null; private due: { cue: keyof typeof T.RULERS.king; from: number; by: number } | null = null; private spoke = new Map<string, { n: number; at: number }>(); private fuss: { task: Task; at: P | null; until: number } | null = null; private fondness = 25;
  private get monarch() { for (const a of this.actors.values()) if (a.mine?.role === 'king') return a; return null; }
  private remark(cue: keyof typeof T.RULERS.king, gap: number) {
    const a = this.monarch, was = this.spoke.get(cue); if (!this.siege || this.ended || !a || this.saying || this.sfx.voices.talking || (was && this.clock - was.at < gap)) return false;
    const who = this.queen ? 'queen' : 'king', all = T.RULERS[who][cue], n = was ? (was.n + 1) % all.length : Math.floor(Math.random() * all.length), p = this.sfx.voices.exact(`${who}-${cue}`, n + 1, cue === 'pack' ? 0.8 : 0.62 * Math.max(0.5, this.near(a)));
    this.spoke.set(cue, { n, at: this.clock }); this.saying = { text: all[n], until: this.clock + (p ? p.duration + 0.4 : 3.4) }; return true;
  }
  /** Now and then, when all is quiet and somebody is looking, the ruler calls a dachshund over. */
  private dote(dt: number) {
    if (!this.siege) return; if (this.saying && this.clock > this.saying.until) this.saying = null; if (this.fuss && this.clock > this.fuss.until) this.fuss = null;
    if (this.due) { if (this.clock > this.due.by || (this.clock > this.due.from && this.remark(this.due.cue, 20))) this.due = null; return; }
    if ((this.fondness -= dt) > 0) return; this.fondness = 4; const a = this.monarch, c = this.stage.cam; if (!a || a.fig.mode !== 'idle' || a.fig.moving > 0.3 || a.mine!.high || c.d > 115 || dist(a, c) > 12 + c.d * 0.3 || this.saying || this.sfx.voices.talking || this.battle()) return;
    const at = this.stage.dogs.visit(this.side, 6.5); if (!at) return; this.fuss = { task: 'stroke', at, until: this.clock + 6.2 }; this.due = { cue: 'dogs', from: this.clock + 2.2, by: this.clock + 5 }; this.fondness = 70 + Math.random() * 60;
  }
  private advised = new Map<Line, number>();
  /** Routine news sits behind direct orders. A royal alarm still plays at full priority. */
  private advisor(line: Line) {
    const urgent = line === 'news-raid' || line === 'news-lostvillage';
    this.sfx.voices.news(line, this.siege ? (urgent ? 0.76 : 0.53) : undefined);
  }
  private advise(line: Line, gap: number) { const t = performance.now() / 1000; if (t < (this.advised.get(line) ?? 0)) return false; this.advised.set(line, t + gap); this.advisor(line); return true; }
  /** Names what is missing for a purchase. With several goods short, the next attempt names the next one. */
  private lacking(missing: Bag) {
    if (this.sfx.voices.announcing) return;
    const named = (l: Line) => this.advised.get(l) ?? 0, lines = (Object.keys(missing) as (keyof Bag)[]).map(lackLine).filter((l) => l !== null);
    const line = lines.sort((a, b) => named(a) - named(b))[0]; if (line) this.advise(line, 8);
  }
  /** Now and then the advisor reports on the town by himself. The words on the screen are for those who play without his voice. */
  private steward = new Steward(); private nextReport = 0;
  private report(s: Snapshot) {
    if (!this.siege || this.ended || s.out[s.side] || s.deed?.t === 'march' || (s.time < this.nextReport && s.time > this.nextReport - 5)) return; this.nextReport = s.time + 2;
    const r = this.steward.hear(s, !this.sfx.voices.talking && !s.card && !this.placing && !this.battle(), this.sfx.voices.silence); if (!r) return;
    this.hud.toast(r.text, r.bad ? 'bad' : ''); this.advise(r.line, 8); this.nextComment = s.time + 35;
  }
  /** Whoever is clicked over and over loses patience. */
  private pokes = { role: '' as string, n: 0, t: 0 };
  private poke(role: Role, woman = false) { const t = performance.now(), k = this.pokes; if (k.role !== role || t - k.t > 1500) k.n = 0; k.role = role; k.t = t; if (++k.n < 5) return; k.n = 0; if (role === 'knight' || role === 'peasant' || role === 'archer' || role === 'medic' || role === 'bomber' || role === 'rider' || role === 'templar' || role === 'spear') this.sfx.voices.news(woman ? this.herWords('peasant-annoyed') as Line : `${role}-annoyed`); }
  private greeted = new Set<number>();
  private greet() { const fresh = [...this.selected].filter((i) => !this.greeted.has(i)); this.greeted = new Set(this.selected); if (fresh.length) { const who = this.speaker(fresh); if (who) this.sfx.voices.reply(`${who}-pick`, 0.75); } }
  /** What is on the mind of somebody who works or idles at the castle: trouble first, then his trade. */
  private mood(a: Actor): string { const line = this.mind(a); return this.woman(a) ? this.herWords(line) : line; }
  private woman(a: Actor) { return a.fig instanceof Figure && a.fig.kind === 1; }
  /** A woman has lines of her own, where they are recorded. */
  private herWords(line: string): string { const own = line.replace(/^(peasant|folk|life)-/, 'baba-').replace('-village', '-pick') as Line; return this.sfx.voices.has(own) ? own : line; }
  private mind(a: Actor): string {
    const s = this.snap!, home = HOMES[this.side]; if (HAMLETS.some((h, i) => dist(h, a) < VILLAGE_R[i])) return 'life-village';
    if (s.foes.filter((f) => f.role !== 'peasant' && f.role !== 'dog' && !isBeast(f.role) && dist(f, home) < 62).length > 1) return 'folk-raid'; if (s.time > 60 && s.stock.food < 5) return 'folk-hungry';
    if (a.duty?.task === 'build') return 'peasant-build'; if (a.fig.load === 'wood' || a.duty?.task === 'chop' || a.duty?.task === 'saw') return 'peasant-wood'; if (dist(a, { x: home.x, z: home.z + 3 }) < 9) return 'folk-fire';
    const w = s.towers.filter((t) => t.side === this.side && t.crew && dist(t, a) < 10).sort((p, q) => dist(p, a) - dist(q, a))[0]?.kind; return w === 'shaft' || w === 'smithy' ? 'folk-quarry' : w === 'mill' || w === 'bakery' || w === 'quarry' ? `folk-${w}` : w === 'hut' ? 'peasant-wood' : w === 'farm' || a.fig.load === 'food' ? 'peasant-food' : 'peasant-pick';
  }
  private worker(a: Actor | null) { return !!a && this.siege && a.fig.role === 'peasant' && !a.mine && !a.foe && !a.mate; }
  private audibleSide = (side: Side) => this.friend(side);
  private workshopTimer = 0;
  private gossip = 20;
  /** In the stronghold a village grumbles once in about a minute and a half. In between one hears its animals. */
  private nextHearsay = 0;
  private hearsay() { if (!this.siege) return true; if (this.clock < this.nextHearsay) return false; this.nextHearsay = this.clock + 75 + Math.random() * 45; return true; }
  /** Now and then the world makes itself heard. Animals look after themselves, see `Fauna`. */
  private murmur = 6;
  private overhear(dt: number) {
    if (this.siege && (this.workshopTimer -= dt) <= 0) {
      this.workshopTimer = 0.1;
      if (!this.ended) {
        this.sfx.battle(this.tension.front, this.stage.cam, this.snap!.units);
        this.music.dialogue(this.sfx.voices.on && this.sfx.voices.talking);
        this.music.town(this.snap!, this.stage.cam, this.audibleSide, this.stage.time);
      }
    }
    if (this.siege && (this.gossip -= dt) < 0) {
      this.gossip = 40 + Math.random() * 30; const c = this.stage.cam, near = [...this.actors.values()].filter((a) => this.worker(a) && dist(a, c) < 30 + earshot(c.d)), a = near[Math.floor(Math.random() * near.length)];
      if (a && !this.battle() && !this.sfx.voices.talking) { const mood = this.mood(a); if (mood !== 'life-village' || this.hearsay()) { this.sfx.voices.world(mood, 0.33 * this.near(a), 45); this.murmur = Math.max(this.murmur, 9); } }
    }
    if ((this.murmur -= dt) > 0) return; this.murmur = 5 + Math.random() * 7; const c = this.stage.cam, v = this.sfx.voices; if (this.battle() || (this.siege && v.talking)) return;
    const i = HAMLETS.findIndex((h) => dist(h, c) < 26 + earshot(c.d)); if (i >= 0 && this.snap!.hamlets[i].visible && this.hearsay()) { v.world('life-village', this.siege ? 0.32 * this.near(HAMLETS[i]) : 0.6 * Math.max(0.5, 1 - c.d / 220), 6); return; }
  }
  refresh() {
    if (this.tower !== null || this.selected.size || this.placing) this.siteId = null;
    if (this.tower !== null || this.selected.size || this.placing || this.siteId !== null) this.road = null;
    this.greet(); if (this.snap) this.hud.update(this.snap, this);
  }
  private cycle(d: number) { const us = this.snap?.units ?? []; if (!us.length) return; const i = us.findIndex((u) => this.selected.has(u.id)); this.focus(us[(i + d + us.length) % us.length].id); }
  focus(id: number) { const u = this.snap?.units.find((q) => q.id === id); if (!u) return; this.selected = new Set([id]); this.stage.look(u.x, u.z, Math.min(this.stage.goal.d, 70)); this.refresh(); }
  private steer(dt: number) {
    if (this.ended || this.hud.modal()) return;
    let x = 0, z = 0; const k = this.keys, m = this.mouse, e = 24;
    if (k.has('KeyA') || k.has('ArrowLeft')) x--; if (k.has('KeyD') || k.has('ArrowRight')) x++; if (k.has('KeyW') || k.has('ArrowUp')) z--; if (k.has('KeyS') || k.has('ArrowDown')) z++;
    // The view rolls while the pointer rests at an edge, faster the closer it gets, and a moment longer when it slips out of the window.
    if (this.edgePan && !this.drag && !this.pan && (m.in || performance.now() - this.leftAt < 1400) && document.hasFocus()) { const near = (q: number) => Math.max(0, Math.min(1, (e - q) / e)); const l = near(m.x), rt = near(innerWidth - 1 - m.x), t = near(m.y), b = near(innerHeight - 1 - m.y), f = (q: number) => (q > 0 ? 0.35 + q * 0.85 : 0); x += f(rt) - f(l); z += f(b) - f(t); }
    const v = dt * (14 + this.stage.cam.d * 0.55); const go = this.stage.steer(x * v, z * v); this.stage.goal.x += go.x; this.stage.goal.z += go.z;
  }
  private actorAt(px: number, py: number): Actor | null {
    let best: Actor | null = null, bd = Infinity; const r = Math.max(30, 2600 / this.stage.cam.d);
    for (const a of this.actors.values()) { if(a.key.startsWith('bucket'))continue; const p = this.stage.project(a.x, a.fig.root.position.y + 1.5, a.z), d = Math.hypot(p.x - px, (p.y - py) * 0.75); if (p.ok && d < r && d < bd) { bd = d; best = a; } }
    return best;
  }
  private barracksSelected() {
    return this.siege && !this.selected.size && this.tower !== null && this.snap?.towers.some(t => t.id === this.tower && t.side === this.side && t.kind === 'barracks' && t.built >= 1);
  }
  groundOrder(p: P, e: PointerEvent) {
    if (!this.siege || this.ended || this.placing || this.hud.modal()) return;
    const ids = [...this.selected], point = { x:p.x, z:p.z };
    if (e.ctrlKey) { this.send({ t:'ping', ...point }); return; }
    if (this.barracksSelected()) {
      this.send({ t:'rally', point }); this.hud.toast(tr('Nowi żołnierze zbierają się tutaj. X przy koszarach to usuwa'));
    }
    else if (!ids.length || this.rooted()) return;
    else if (e.altKey) {
      if (!this.snap?.units.some(u => this.selected.has(u.id) && FIGHTERS.includes(u.role) && !u.high && dist(u,point) >= S.commands.minPatrol)) return;
      this.send({ t:'patrol', ids, ...point });
    } else {
      if (e.shiftKey && this.snap?.units.some(u => this.selected.has(u.id) && (u.route?.length ?? 0) >= S.commands.waypoints)) {
        this.hud.toast(tr('Trasa jest pełna')); return;
      }
      this.send({ t:'move', ids, ...point, ...(e.shiftKey ? {append:true} : {}) });
    }
    this.stage.fx.pulse(p.x,p.z,0.5,2.4,0.65,e.altKey ? '#72efff' : '#fff0c4'); this.sfx.order();
  }
  private canEscort(id:number) {
    return this.snap?.units.some(u => u.id!==id && this.selected.has(u.id) && FIGHTERS.includes(u.role));
  }
  private command(px: number, py: number, e: PointerEvent) {
    if (this.siege && (this.barracksSelected() || e.ctrlKey || e.altKey || e.shiftKey)) {
      const p = this.stage.pick(px,py);
      if (p) this.groundOrder(p,e);
      return;
    }
    const ids = [...this.selected]; if (!ids.length || this.rooted()) return;
    const a = this.actorAt(px, py), p = this.stage.pick(px, py);
    // A group order should not leave the chest between formation slots.
    const chest = p && this.snap?.spoils?.find(c=>dist(c,p)<S.loot.reach);
    if(chest && !a?.foe) {
      const collector = this.snap!.units.filter(u=>this.selected.has(u.id) && !u.high &&
        u.role!=='catapult' && u.role!=='ram' && u.role!=='dog').sort((x,y)=>
        Number(x.role==='king')-Number(y.role==='king') || dist(x,chest)-dist(y,chest))[0];
      if(collector) {
        const rest = ids.filter(id => id !== collector.id);
        if (rest.length) this.send({t:'move',ids:rest,x:chest.x,z:chest.z});
        this.send({t:'move',ids:[collector.id],x:chest.x,z:chest.z});
        this.stage.fx.pulse(chest.x,chest.z,.4,1.7,.5,'#ffd15c');
        this.sfx.order();
        return;
      }
    }
    // Own walls come first: whoever is selected leaps onto the piece that was pointed at.
    const up = a?.foe ? null : this.rampart(px, py); if (up && this.climbers()) {
      const ground = this.troops().filter(u => u.role === 'ram' || u.role === 'catapult' || u.role === 'rider');
      if (ground.length) this.send({t:'move',ids:ground.map(u=>u.id),x:up.x,z:up.z});
      this.send({ t: 'man', ids, id: up.id! }); this.stage.fx.pulse(up.x, up.z, 1, 3.4, 0.6, '#8fd0ff'); this.sfx.order(); return; }
    // Locate the king once per click instead of searching the whole army for every id.
    const king = this.snap?.units.find(u => u.role === 'king');
    const men = king && this.selected.has(king.id) ? ids.filter(id => id !== king.id) : ids;
    const attackers = this.siege || !men.length ? ids : men;
    if (a?.foe) {
      this.send({ t: 'attack', ids: attackers, target: a.foe.id }); this.stage.fx.pulse(a.x, a.z, 2.4, 1.2, 0.5, '#ff8080'); this.sfx.order(); return;
    }
    if (a?.mine?.role === 'king' && men.length) { this.send({ t: 'guard', ids: men }); this.stage.fx.pulse(a.x, a.z, 1, 4, 0.6, '#ffd15c'); this.sfx.order(); return; }
    if (this.siege && a?.mine && this.canEscort(a.mine.id)) {
      // Only fighters can escort. Other selected units still travel to the rendezvous.
      const companions = this.troops().filter(u => u.id !== a.mine!.id && !FIGHTERS.includes(u.role));
      if (companions.length) this.send({t:'move',ids:companions.map(u=>u.id),x:a.x,z:a.z});
      this.send({t:'escort',id:a.mine.id,ids});
      this.stage.fx.pulse(a.x,a.z,1,4,0.6,'#8fd0ff');
      this.hud.toast(tr('Eskorta')+' · '+T.ROLE[a.mine.role]);
      this.sfx.order();
      return;
    }
    const keep = this.towerAt(px, py);
    if (keep && !this.friend(keep.side)) {
      if (ids.every(id => this.unit(id)?.role === 'catapult' && dist(this.unit(id)!, keep) < S.catapult.min)) { this.hud.toast(tr('Za blisko dla katapulty')); this.sfx.no(); return; }
      this.send({ t: 'attack', ids: attackers, target: keep.key }); this.stage.fx.pulse(keep.x, keep.z, 4, 2.4, 0.5, '#ff8080'); this.sfx.order(); return; }
    if (keep && !this.siege && (keep.hp < 1 || keep.built < 1)) { this.send({ t: 'help', ids, id: keep.id! }); this.stage.fx.pulse(keep.x, keep.z, 2, 4, 0.5, '#8ff0a4'); this.sfx.order(); return; }
    if (!p) return; const ruin = this.standAt(p); if (ruin >= 0) { const q = this.stand[ruin]; this.send({ t: 'attack', ids: attackers, target: `s${ruin}` }); this.stage.fx.pulse(q.x, q.z, 5, 3, 0.5, '#ff8080'); this.sfx.order(); return; }
    const w = this.siege ? -1 : SITES.findIndex((q) => inSite(q, p, 1));
    if (w >= 0) { this.send({ t: 'gather', ids, site: w }); this.stage.fx.pulse(SITES[w].x, SITES[w].z, 2, SITES[w].r + 1, 0.6, '#ffd35c'); }
    else { this.send({ t: 'move', ids, x: p.x, z: p.z }); this.stage.fx.pulse(p.x, p.z, 0.4, 1.7, 0.5, '#fff0c4'); }
    this.sfx.order();
  }
  private unit(id: number) { return this.snap?.units.find((u) => u.id === id); }
  /** A house or a lair that can still be torn down here. Houses of own villages are left alone. */
  private standAt(p: P | null): number { return !p ? -1 : this.stand.findIndex((q, i) => dist(q, p) < 5 && (this.stage.stands?.hp(i) ?? 0) > 0 && !(q.kind === 'house' && this.ally(this.snap!.hamlets[HOUSE_OF[i]].owner))); }
  private ally(o: Side | null) { return o !== null && this.friend(o); }
  /** What the selected fighters do at the sight of a rival. The same order again takes it back; without one, go to the next. */
  private temper(want?: Stance) {
    const us = this.snap?.units.filter((u) => this.selected.has(u.id) && FIGHTERS.includes(u.role)) ?? []; if (!us.length) { this.hud.toast(tr('Najpierw zaznacz postać.')); this.sfx.no(); return; }
    const all = (s: Stance) => us.every((u) => u.stance === s), stance: Stance | null = want ? (all(want) ? null : want) : all('fury') ? 'hold' : all('hold') ? null : 'fury';
    this.send({ t: 'stance', ids: us.map((u) => u.id), stance }); this.sfx.order(); this.hud.toast(stance === 'fury' ? tr('Szał: atakuj wrogów i budynki') : stance === 'hold' ? tr('Pilnuj pozycji') : tr('Zwykłe zachowanie: walczą blisko i wracają'));
  }
  /** The two houses for goods nobody has asked for yet. While nothing else stands either, they are the only things to build. */
  founding() {
    const mine = this.snap ? this.plots() : [], left = (['barn', 'depot'] as const).filter((k) => !mine.some((t) => t.kind === k));
    return { left, only: left.length > 0 && !mine.some((t) => t.kind !== 'barn' && t.kind !== 'depot') };
  }
  /** Nobody is sent anywhere before the two houses for goods are marked out. Says so, and returns true. */
  rooted() {
    if (!this.siege) return false;
    const { only } = this.founding();
    // A granary lost later does not take the army away from its owner.
    if (!only) this.founded = true;
    if (this.founded) return false;
    this.refuse(tr('Najpierw postaw spichlerz i skład')); return true;
  }
  private founded = false;
  /** One-click orders for everyone selected. */
  quick(what: 'defend' | 'fury' | 'hold' | 'food' | 'wood' | 'guard' | 'crown' | Place) {
    if (what === 'defend') {
      const men = this.siege ? this.snap?.units.filter(u => this.selected.has(u.id) && FIGHTERS.includes(u.role)) ?? [] : []; if (!men.length) return;
      // The same button again lets them go, like the other ways to behave.
      if (this.rooted()) return;
      if (!this.defending && men.every(u => u.duty)) { this.send({ t: 'stop', ids: men.map(u => u.id) }); this.sfx.order(); this.hud.toast(tr('Koniec pilnowania: walczą blisko i wracają')); return; }
      this.defending = !this.defending;
      if (this.defending) { this.setPlacing(null); this.hud.toast(tr('Kliknij środek obrony · Esc anuluje')); }
      return;
    }
    this.defending = false;
    if (this.siege && what !== 'barracks' && S.max[what as Place] === 1) {
      const shop=this.snap?.towers.find(t=>t.side===this.side && t.kind===what);
      if (shop) {
        this.setPlacing(null);
        this.hud.villages.close();
        this.selected.clear();
        this.tower=shop.id;
        this.lookAt(shop.x,shop.z);
        this.sfx.click();
        this.refresh();
        return;
      }
    }
    if (this.siege && what === 'barracks' && this.snap?.towers.some(t => t.side === this.side && t.kind === 'barracks')) {
      this.hud.showArmy(); return;
    }
    if (this.siege && what in S.cost) return this.beginBuilding(what as Place);
    if (this.siege && (what === 'crown' || what === 'food' || what === 'wood')) return;
    if (what === 'fury' || what === 'hold') return this.temper(what);
    const us = this.snap?.units.filter((u) => this.selected.has(u.id)) ?? []; if (!us.length) { this.hud.toast(tr('Najpierw zaznacz postać.')); this.sfx.no(); return; }
    if (what === 'tower' || what === 'wall' || what === 'trap') { if (this.snap!.stock.wood < { tower: CFG.tower.cost[0].wood, wall: CFG.wall.cost, trap: CFG.trap.cost }[what as 'tower']) { this.hud.toast(T.DENIED.wood); this.sfx.no(); this.lacking({ wood: 1 }); return; } this.setPlacing(this.placing === what ? null : what); return; }
    if (what === 'crown') { const u = us.find((q) => q.role !== 'king' && !q.crown); if (!u) return; if (this.snap!.stock.wood < CFG.crownCost) { this.hud.toast(T.DENIED.wood); this.sfx.no(); this.lacking({ wood: 1 }); return; } this.send({ t: 'crown', id: u.id }); this.sfx.trick(); return; }
    if (what === 'guard') {
      const men = us.filter((u) => u.role !== 'king'), ids = men.map((u) => u.id); if (!ids.length || this.rooted()) return;
      const off = this.siege && men.every((u) => u.guard); this.send({ t: off ? 'stop' : 'guard', ids }); this.sfx.order();
      if (this.siege) this.hud.toast(off ? tr('Koniec pilnowania: walczą blisko i wracają') : this.queen ? tr('Idą za królową i jej bronią') : tr('Idą za królem i go bronią')); return;
    }
    const i = SITES.map((q, k) => ({ q, k })).filter(({ q, k }) => (what === 'food') === (k < FIELDS.length) && !q.rich).sort((a, b) => dist(a.q, us[0]) - dist(b.q, us[0]))[0].k;
    this.send({ t: 'gather', ids: us.map((u) => u.id), site: i }); this.stage.fx.pulse(SITES[i].x, SITES[i].z, 2, SITES[i].r + 1, 0.6, '#ffd35c'); this.sfx.order();
  }
  /** The cottages, sites included, hold as many people as a kingdom may have. */
  crowded() { return this.siege && !!this.snap && crowded(this.side, this.snap.out, this.snap.towers.filter((t) => t.side === this.side && t.kind === 'cottage')); }
  /** Why nobody is free. Another cottage is the advice only while it helps. */
  handless() { return this.siege && this.snap ? recruitmentHint(this.snap) : T.DENIED.hands; }
  /** The council with the button that enlarges the castle, and why it is needed now. */
  toFort(why?: string) { if (this.placing) this.setPlacing(null); if (why) this.refuse(why); this.hud.govern(false, true); }
  /** Something cannot be done right now, and this is why. */
  short(cost: Bag) {
    const missing = this.snap && shortfall(this.snap.stock, cost);
    if (missing) this.refuse(missing);
    return !!missing;
  }
  refuse(why: string | Bag) {
    if (typeof why === 'string') this.hud.toast(why, 'bad');
    else {
      this.hud.shortage(why);
      // The toolbar and hotkeys share the same deficit.
      this.lacking(why);
    }
    this.denied();
  }
  private denied() { if (this.siege) this.sfx.denied(); else this.sfx.no(); }
  buy(role: Buyable) { this.send({ t: 'buy', role }); this.sfx.buy(); }
  lookAt(x: number, z: number) { this.stage.look(x, z); }
  /** Corners of the visible ground, for the small map. */
  viewBox(): P[] { return [[0, 0], [innerWidth, 0], [innerWidth, innerHeight], [0, innerHeight]].map(([x, y]) => this.stage.pick(x, y) ?? { x: 0, z: -60 }); }
  primary(): MyUnit | null { return this.snap?.units.find((u) => this.selected.has(u.id)) ?? null; }
  /** The piece of wall that a right click would send people to, outlined in light blue. */
  private edge: TowerView | null = null; private edgeBox: THREE.Mesh | null = null;
  private glowEdge() {
    const v = this.edge; if (!v) { if (this.edgeBox) this.edgeBox.visible = false; return; } if (!this.edgeBox) { this.edgeBox = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#8fd0ff', transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false })); this.edgeBox.renderOrder = 7; this.stage.scene.add(this.edgeBox); }
    const w = v.kind === 'tower' ? 4.6 : 2.5, h = v.kind === 'tower' ? 6.5 : WALK.wall[Math.min(1, v.level)] + 1.5; this.edgeBox.visible = true; this.edgeBox.scale.set(w, h, v.kind === 'tower' ? 4.6 : 4.15 * wallScale(v.rot)); this.edgeBox.position.set(v.x, standY(v.x, v.z) + h / 2, v.z); this.edgeBox.rotation.y = v.rot; (this.edgeBox.material as THREE.MeshBasicMaterial).opacity = 0.24 + Math.sin(performance.now() / 160) * 0.07;
  }
  private pupsAt([up, bed]: [number, number]) { const out = S.pack.dogs - up - bed; return [tr('Gotowe do obrony: {n} z {all}', { n: up, all: S.pack.dogs }), bed ? tr('Leczą się: {n}', { n: bed }) : '', out ? tr('Walczą: {n}', { n: out }) : ''].filter(Boolean).join('<br>'); }
  private hoverAt = 0; private hot: Actor | null = null;
  /** Explains what is under the cursor and what a right click would do. */
  private hover() {
    this.glowEdge(); if (performance.now() - this.hoverAt < 60) return; this.hoverAt = performance.now(); this.hot = null; this.edge = null;
    if (!this.mouse.in || this.hud.modal() || this.drag?.moved || this.pan?.moved) return this.hud.tip(null);
    if (document.elementFromPoint(this.mouse.x, this.mouse.y) !== this.stage.renderer.domElement) return this.hud.tip(null);
    const a = this.actorAt(this.mouse.x, this.mouse.y), u = this.primary(), act = (t: string) => (u ? `<em>${tr('Prawy: {what}', { what: t })}</em>` : ''), m = this.mouse; this.hot = a;
    if (a?.mine && (a.mine.kit || a.mine.ward || a.mine.role === 'templar' || a.mine.role === 'medic')) {
      const { kit, role, ward } = a.mine, less = Math.round(100 * (1 - S.ward.take)), n = role === 'templar' ? this.snap!.units.filter((q) => q.ward && dist(q, a.mine!) < S.ward.radius).length : 0, lines: string[] = [];
      if (kit) lines.push(T.equipmentTip(kit)); if (ward) lines.push(tr('Osłania go templariusz: obrażenia mniejsze o {n}%', { n: less })); if (n) lines.push(tr('Osłania teraz: {n}. Ich obrażenia są mniejsze o {less}%', { n, less })); if (role === 'medic' || (role === 'templar' && !n && !kit)) lines.push(T.SKILL[role]);
      return this.hud.tip(`<b>${T.ROLE[role]}${kit ? ` · ${T.GOODS[kit][0]}` : ''}</b>${lines.map((q) => `<p>${q}</p>`).join('')}`, m);
    }
    if (a?.mine) return this.hud.tip(u && a.mine.role === 'king' && u.role !== 'king' ? act(this.queen ? tr('strzeż królowej') : tr('strzeż króla')) : this.siege && this.canEscort(a.mine.id) ? act(tr('eskortuj')) : null, m);
    if (a?.foe) { const r = a.foe.role; return this.hud.tip(`<b>${isBeast(r) ? T.ROLE[r!] : r ? `${r === 'king' ? T.ruler(this.realms[a.foe.side]?.look.queen) : T.ROLE[r]}: ${this.label(a.foe.side)}` : tr('Kto to?')}</b>${isBeast(r) || r === 'dog' ? T.SKILL[r!] : ''}${act(tr('atakuj'))}`, m); }
    if (a?.mate?.side === this.side) return this.hud.tip(`<b>${T.ROLE.dog}</b>${this.queen ? tr('Broni królowej') : tr('Broni króla')}`, m); if (a?.mate) return this.hud.tip(`<b>${T.ROLE[a.mate.role!]}: ${this.label(a.mate.side)}</b>${tr('Sojusznik')}`, m);
    if (this.placing) return this.hud.tip(null);
    const site = this.siteAt(m.x, m.y);
    if (site) return this.hud.tip(`<b>${T.ROLE[site.kind]}</b>${site.ruin ? tr('Odbuduj') : tr('Anuluj plan')}`, m);
    const ramp = u && this.climbers() ? this.rampart(m.x, m.y) : null; this.edge = ramp; if (ramp) return this.hud.tip(`<b>${T.ROLE[ramp.kind]}</b>${act(tr('wskocz na górę'))}`, m);
    const keep = this.towerAt(m.x, m.y); if (keep) { const own = keep.side === this.side; return this.hud.tip(own && this.siege ? `<b>${T.ROLE[keep.kind]}</b>${keep.kind === 'cottage' ? tr('Miejsca: {n}', { n: beds(this.side, keep) + (keep.level ? S.extraBeds : 0) }) : ''}${isStore(keep.kind) && keep.built === 1 ? this.contents(keep.kind) : ''}${keep.paused ? tr('Produkcja wstrzymana') : keep.crew ? tr('Pracuje {n} z {all}', { n: keep.crew[0], all: keep.crew[1] }) : ''}${keep.pups && keep.built === 1 ? this.pupsAt(keep.pups) : ''}${keep.lack ? `<em>${keep.kind === 'hut' ? tr('Brakuje drzew') : tr('Czeka: {what}', { what: T.GOODS[keep.lack][0].toLowerCase() })}</em>` : keep.full ? `<em>${isArsenal(keep.kind) && !this.storehouse('armory') ? tr('Zapas pełny. Postaw zbrojownię, a zmieści się dwa razy więcej') : tr('Zapas pełny, praca stoi')}</em>` : ''}` : own ? (keep.built < 1 ? act(tr('buduj')) : keep.hp < 1 ? act(tr('napraw')) : null) : `<b>${T.ROLE[keep.kind]}: ${this.label(keep.side)}</b>${this.friend(keep.side) ? tr('Sojusznik') : act(tr('zburz'))}`, m); }
    const p = this.stage.pick(m.x, m.y); if (!p) return this.hud.tip(null);
    const dog = this.stage.dogs.near(p); if (dog) return this.hud.tip(`<b>${dog.kind === 'jamnik' ? tr('Jamnik') : tr('Jamniczka')}</b><em>${tr('Kliknij: pogłaszcz')}</em>`, m);
    const lode = this.lode(m.x, m.y); if (lode) return this.hud.tip(`<b>${lode.kind === 'quarry' ? tr('Złoże kamienia') : lode.rich ? tr('Bogate złoże żelaza') : tr('Małe złoże żelaza')}</b><em>${lode.kind === 'quarry' ? tr('Kliknij: postaw kamieniołom') : tr('Kliknij: postaw kopalnię')}</em>`, m);
    const pet = this.siege ? this.stage.life.near(p) : null; if (pet === 'cat') return this.hud.tip(`<b>${tr('Kot')}</b><em>${tr('Kliknij: pogłaszcz')}</em>`, m);
    const t = this.stage.fx.printNear(p.x, p.z), s = this.snap!;
    if (t) { this.onHoverPrint?.(t.p.king); return this.hud.tip(`<b>${t.p.king ? tr('Złote ślady') : tr('Obce ślady')}</b>${tr('{n} s temu', { n: Math.max(5, Math.round(t.age / 5) * 5) })}`, m); }
    const cargo = s.spoils?.find(c => dist(c,p) < S.loot.reach);
    if (cargo) return this.hud.tip(`<b>${T.GOODS[cargo.kind][0]} × ${cargo.amount}</b>${act(tr('Podejdź po łup · {n} s',{n:Math.ceil(cargo.left)}))}`,m);
    if (s.chests.some((c) => dist(c, p) < 2.2)) return this.hud.tip(`<b>${tr('Skrzynia')}</b>${act(tr('otwórz'))}`, m);
    const k = SHRINES.findIndex((q) => dist(q, p) < 8.5); if (k >= 0) return this.hud.tip(`<b>${tr('Kamienny krąg')}</b>${s.shrines[k].rest ? tr('Znów gotowy za {time}', { time: T.time(s.shrines[k].rest) }) : `${tr('Postój tu 5 sekund, a zyskasz dar.')}${act(tr('módl się'))}`}`, m);
    const ruin = this.standAt(p); if (ruin >= 0) { const q = this.stand[ruin]; return this.hud.tip(`<b>${T.ROLE[q.kind as Role]}</b>${q.kind === 'lair' ? T.SKILL.lair : ''}${act(tr('zburz'))}`, m); }
    if (!this.siege && dist(p, CASTLES[this.side]) < 12) return this.hud.tip(`<b>${tr('Twój zamek')}</b><em>${tr('Kliknij: rozbudowa')}</em>`, m);
    const w = this.siege ? -1 : SITES.findIndex((q) => inSite(q, p, 1)); if (w >= 0) return this.hud.tip(u ? act(w < FIELDS.length ? tr('koś zboże') : tr('ścinaj drzewa')) : null, m);
    const h = HAMLETS.findIndex((q, i) => dist(q, p) < (i === ISLE ? CFG.captureRadius : VILLAGE_R[i])); if (h >= 0) return this.hud.tip(`<b>${T.hamlet(h)}</b>${s.hamlets[h].owner === this.side ? (this.siege ? tr('Kliknij, aby rozbudować wieś') : tr('Twoja')) : act(tr('zajmij'))}`, m);
    this.hud.tip(null);
  }
}
