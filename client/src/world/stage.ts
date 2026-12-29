import * as THREE from 'three';
import { CFG } from '../../../shared/config.ts';
import { H, HAMLETS, HOMES, MAP, MOUNDS, OPEN, W, dist, roadDist, useMap, type MapId } from '../../../shared/map.ts';
import type { HamletView, P, Side, Weather } from '../../../shared/types.ts';
import { buildBuildings, buildVillages, campfire } from './buildings.ts';
import { Effects } from './effects.ts';
import { tintFigures } from './figure.ts';
import type { Skin } from '../skins.ts';
import { C, Geo, TEAM, U, painted, unpaint, duskify, solidMat, wear } from './geo.ts';
import { GROVES, NESTS, buildNature, type Woods } from './nature.ts';
import { Fauna } from './beasts.ts';
import { horizon } from './horizon.ts';
import { Glide, lean, photoDistance } from './glide.ts';
import { Dogs } from './dachshund.ts';
import { Birds } from './birds.ts';
import { Scenes, type Loan, type Noise } from './skits.ts';
import { Traces } from './traces.ts';
import { roomy } from './extras.ts';
import { Breeze, gustAt } from './breeze.ts';
import { civicForts } from './civic.ts';
import { buildForts } from './fort.ts';
import { Stores } from './stores.ts';
import { Stands } from './strong.ts';
import { Wonders } from './wonders.ts';
import { crowd } from './crowd.ts';
import { drawIcons } from './portraits.ts';
import { Post } from './post.ts';
import { Reach } from './reach.ts';
import { QualityPace, qualityAt, type Quality } from './quality.ts';
import { Sky } from './weather.ts';
import { Sea } from './beyond.ts';
import { Life } from './life.ts';
import { Butterflies, buildDetails } from './details.ts';
import { Outposts } from './outposts.ts';
import { NightSources } from './night.ts';
import { landscape, nightfall, setLandscape } from './turf.ts';
import { buildCrags } from './crags.ts';
import { hermitage } from './hermitage.ts';
import { countryside } from './countryside.ts';
import { gardens, pastureSites } from './pastureSites.ts';
import { sunkenCity } from './sunken.ts';
import { cascade } from './cascade.ts';
import { buildTerrain, height, standY } from './terrain.ts';

export type { Quality } from './quality.ts';

const AIR = ['#759bb6', '#8e7194', '#91a0b0'].map((c) => new THREE.Color(c));
const HAZE = ['#dbe6ea', '#a892b8', '#aab4c0'].map((c) => new THREE.Color(c));
const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));
const VW = 128, VH = 96;
/** The widest zoom. On the stronghold lands it takes in most of the land, as far as the shadows reach. */
const widest = () => (OPEN ? 380 : 210);

/** What the debug window can change. `null` leaves it to the match. */
export interface Tune { day: number | null; weather: Weather | null; sun: number; sky: number; turn: number; height: number; shadow: number; clouds: number; haze: number; blur: number; light: number; colour: number }
export const DEFAULTS: Readonly<Tune> = { day: null, weather: null, sun: 1, sky: 1, turn: 299, height: 40, shadow: 0.8, clouds: 1, haze: 1, blur: 1, light: 1, colour: 1 };
/** Where the light comes from. */
const COOL_FILL = new THREE.Color('#a9c4ff'), WARM_FILL = new THREE.Color('#ffdec2'), SKY_BOUNCE = new THREE.Color('#ffecd4');
const MOON_AIR = new THREE.Color('#243e66');
const MOON_SKY = new THREE.Color('#75b5fa'), MOON_GROUND = new THREE.Color('#6380ae');
const BOUNCE_FROM = new THREE.Vector3(-80, 55, 120);
const SUN = new THREE.Vector3(-165, 160, 93), UP = new THREE.Vector3(0, 1, 0);
/** Renderer, light, camera and everything in the valley that is not a player. */
/** The background asks and never tells: whether something is built at a place, where the cursor is, whether an own knight is idle, and to play a small sound. */
export interface Hooks { built: (p: P, r?: number) => boolean; cursor: () => P | null; knight: () => Loan | null; noise: (n: Noise | 'toll', at: P) => void }
export const QUIET: Hooks = { built: () => false, cursor: () => null, knight: () => null, noise: () => {} };

/** What never moves again needs its place in the world worked out once, not in every frame. */
function still(o: THREE.Object3D) { o.updateMatrixWorld(true); o.updateMatrixWorld = () => {}; }

export class Stage {
  private outposts!: Outposts;
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(30, 1, 3, 1500);
  fx!: Effects;
  /** Camera goal and smoothed state. */
  /** `yaw` is how far the view is turned: 0 looks north. */
  goal = { x: 0, z: 0, d: 120, yaw: 0 }; cam = { x: 0, z: 0, d: 120, yaw: 0 };
  orbit: number | null = null;
  /** The free camera, or null. `all` shows the whole land. */
  photo: { x: number; y: number; z: number; yaw: number; pitch: number; all: boolean } | null = null;
  clock = 0;
  lamps?: NightSources;
  private city?: ReturnType<typeof sunkenCity>;
  private fill: THREE.DirectionalLight; private skyColour = new THREE.Color();
  private sun = new THREE.DirectionalLight('#ffe0b4', 2.5); private hemi = new THREE.HemisphereLight('#cfe2ff', '#a39a72', 2.1); private post!: Post; private day = 0;
  private fading = false; private vis = new Float32Array(VW * VH); private visTex: THREE.DataTexture; private visGoal = new Float32Array(VW * VH);
  private flags: { cloth: THREE.Mesh; base: THREE.Mesh; mats: THREE.MeshLambertMaterial; y: number; phase: number }[] = [];
  private quality: Quality = 'medium'; woods!: Woods; private cloth!: THREE.MeshLambertMaterial[];
  sky2 = new Sky(); weather: Weather = 'sun'; private thick = 0; private haze = new THREE.Color('#dfe3e0');
  private ray = new THREE.Raycaster(); private v = new THREE.Vector3();

  /** Only the low quality draws straight to the page. The others smooth their edges earlier, and a page with samples of its own would only cost memory and time. */
  constructor(canvas: HTMLCanvasElement, gameTime: () => number, quality: Quality = 'medium') {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'low', powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.autoUpdate = false; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.visTex = new THREE.DataTexture(new Uint8Array(VW * VH), VW, VH, THREE.RedFormat); this.visTex.magFilter = this.visTex.minFilter = THREE.LinearFilter; this.visTex.needsUpdate = true; U.uVis.value = this.visTex;
    const s = this.scene; s.matrixAutoUpdate = false; s.background = new THREE.Color('#c8d3dc'); s.fog = new THREE.Fog('#d9d3c8', 200, 420);
    s.add(this.hemi, this.sky2.rain);
    this.sun.castShadow = true; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.12; s.add(this.sun, this.sun.target);
    this.fill = new THREE.DirectionalLight(COOL_FILL, 0.35); this.fill.position.set(60, 40, -50); s.add(this.fill);
    s.add(horizon(this.sunOffset, U.uSiege)); this.sun.shadow.radius = 3; this.sun.shadow.intensity = 0.8; s.add(crowd.group); still(crowd.group); this.gameTime = gameTime;
    this.light();
    this.build(); this.post = new Post(this.renderer, s, this.camera, this.sun); this.setQuality(quality); this.setTime(0); this.fx.warm();
  }
  private gameTime: () => number; /** The land that is drawn now, and everything that belongs to it. */
  map: MapId = MAP; private scenery = new THREE.Group(); private paint: [number, number] = [0, 0]; stands: Stands | null = null; stores: Stores | null = null;
  /** Draws another land. Takes a second or two, so it happens behind a curtain. */
  setMap(id: MapId) {
    if (id === this.map) { useMap(id); return; } useMap(id); this.map = id; const q = this.quality; this.fauna.dispose(); this.birds.dispose(); this.scenes.dispose(); this.traces.dispose(); this.dogs.dispose(); this.life.dispose(); this.wonders.clear(); this.scene.remove(this.scenery);
    const mats = new Set<THREE.Material>(); this.scenery.traverse((o) => { const m = o as THREE.Mesh; if (!m.geometry) return; m.geometry.dispose(); for (const k of Array.isArray(m.material) ? m.material : [m.material]) mats.add(k); (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose(); }); for (const m of mats) m.dispose();
    unpaint(this.paint[0], this.paint[1]); this.flags = []; this.scenery = new THREE.Group(); this.vis.fill(0); this.visGoal.fill(0); (this.visTex.image.data as Uint8Array).fill(0); this.visTex.needsUpdate = true; this.build(); this.setQuality(q); this.fx.warm();
  }
  private build() {
    const s = this.scenery, from = painted(); s.matrixAutoUpdate = false; this.scene.add(s);
    // Settle the height grid for this map before any props sample it.
    this.outposts=new Outposts(); s.add(this.outposts.group);
    this.city = MAP === 'bells' ? sunkenCity() : undefined;
    if (this.city) s.add(this.city.root);
    if(MAP==='eagles'){
      const falls=cascade(), twin=falls.clone();
      falls.position.x=-136;falls.rotation.y=Math.PI/4;
      twin.position.x=136;twin.rotation.y=-3*Math.PI/4;
      s.add(falls,twin);
    }
    const terrain = buildTerrain(); terrain.matrixAutoUpdate = false; this.sea = new Sea(); const details = buildDetails();
    if (MAP === 'bells') details.footprints.push(...pastureSites().map(p=>({...p,r:13})),...gardens());
    s.add(terrain, this.sea.group, details.group, this.moths.mesh); const b = buildBuildings(); this.stands = this.stores = null; if (OPEN) { this.stands = new Stands(b); this.stores = new Stores(); s.add(this.stands.group, this.stores.group); const forts = civicForts(); this.forts = forts.tiers; s.add(forts.group); } else { const forts = buildForts(); this.forts = forts.tiers; s.add(forts.group); }
    this.wonders = new Wonders(b.glows); this.dogs = new Dogs(); this.life = new Life(details.yards); s.add(this.wonders.group); const n = buildNature(b.glows, details.footprints), vill = buildVillages(); n.group.matrixAutoUpdate = n.lush.matrixAutoUpdate = false;
    const farms = MAP === 'bells' ? countryside(n.woods) : undefined;
    if (farms) s.add(farms.root, hermitage());
    this.fauna = new Fauna(GROVES, farms?.grazing); this.fauna.settle(NESTS); this.woods = n.woods; this.birds = new Birds(n.woods); this.birds.show(); this.breeze = new Breeze(); s.add(this.breeze.mesh); this.lush = n.lush; this.cloth = vill.cloth; s.add(b.group, n.group, vill.group, buildCrags()); still(terrain); still(n.group);
    // In the valley a small fire burns next to every castle, off the road and clear of the trees.
    if (!OPEN) for (const h of HOMES) { let best: P | null = null, bd = 1e9; for (let i = 0; i < 400; i++) { const a = i * 2.4, d = 10.5 + i * 0.03, p = { x: h.x + Math.cos(a) * d, z: h.z + Math.sin(a) * d }; if (d < bd && roomy(p, 3.4) && roadDist(p) > 5 && !n.woods.all.some((q) => dist(q, p) < 4.5)) { best = p; bd = d; } } if (best) s.add(campfire(b, best)); }
    this.lamps = this.stands ? new NightSources(b, this.stands.group, n.wild) : undefined;
    this.fx = new Effects(b, b.glows, this.gameTime); s.add(this.fx.group); this.buildFlags(); this.paint = [from, painted()];
    this.traces = new Traces(); s.add(this.traces.group); this.traces.built = (p) => this.hooks.built(p, 1); this.traces.onCaw = (p) => this.hooks.noise('flap', p);
    this.scenes = new Scenes({ dogs: this.dogs, woods: this.woods, fx: this.fx, breeze: this.breeze, fires: b.fires, clutter: details.footprints, standing: (i) => (this.stands?.hp(i) ?? 1) > 0, built: (p, r) => this.hooks.built(p, r), folk: () => this.folk, cursor: () => this.hooks.cursor(), knight: () => this.hooks.knight(), noise: (n, p) => this.hooks.noise(n, p) }); this.scenes.danger = (k) => this.danger(k);
  }
  /** The time of a stronghold match, by which the ship sails, or null. */
  sail(time: number | null) { this.sea.clock = time; }
  private sea!: Sea; private moths = new Butterflies(); private lush!: THREE.Group; wonders!: Wonders; fauna!: Fauna; dogs!: Dogs; life!: Life; birds!: Birds; breeze!: Breeze; scenes!: Scenes; traces!: Traces; /** What the background may ask a match. */ hooks: Hooks = { ...QUIET }; /** Do people fight in the picture? Then the background keeps still. */ brawl: () => boolean = () => false; danger: (hamlet: number) => boolean = () => false; private forts!: THREE.Object3D[][]; folk: Iterable<P> = [];
  /** Shows the additions of a castle up to its level. */
  setFort(side: Side, level: number) { this.forts[side]?.forEach((t, i) => { t.visible = i < level; }); }
  private buildFlags() {
    HAMLETS.forEach((h) => {
      const y = height(h.x, h.z), g = new Geo(9); g.cyl(1.5, 1.75, 0.35, 9, C.stone, 0, 0.12, 0); g.cyl(1.0, 1.1, 0.3, 9, C.stoneLight, 0, 0.42, 0); g.cyl(0.1, 0.14, 7.2, 6, C.timberDark, 0, 3.9, 0); g.ball(0.26, C.gold, 0, 7.6, 0);
      const pole = new THREE.Mesh(g.build(), solidMat()); pole.position.set(h.x, y, h.z); pole.castShadow = true;
      const geo = new THREE.PlaneGeometry(2.9, 1.7, 7, 2).translate(1.5, 0, 0), mat = duskify(new THREE.MeshLambertMaterial({ color: '#d8cfc0', side: THREE.DoubleSide, flatShading: true }));
      const cloth = new THREE.Mesh(geo, mat); cloth.position.set(h.x, y + 6.4, h.z); cloth.castShadow = true;
      const base = new THREE.Mesh(new THREE.RingGeometry(CFG.captureRadius - 0.16, CFG.captureRadius + 0.16, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#d8cfc0', transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false })); base.position.set(h.x, y + 0.3, h.z); base.renderOrder = 2;
      this.scenery.add(pole, cloth, base); this.flags.push({ cloth, base, mats: mat, y: y + 6.4, phase: 0 });
    });
  }
  /** Dresses both sides. Scenery is repainted, people are dressed anew. */
  wear(skins: Skin[], mine: Side = 0) { wear(skins); tintFigures(); drawIcons(this.renderer, mine); }
  private jolt = 0; private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  shake(v: number) { if (!this.calm) this.jolt = Math.min(1, Math.max(this.jolt, v)); }
  /**
   * The shadow box follows the camera in whole texels of the map, measured along the light, so edges stand still while the view moves.
   * Its size changes in steps, and the light keeps one direction: every change of either would make all edges crawl.
   */
  private lx = new THREE.Vector3(); private ly = new THREE.Vector3(); private spot = new THREE.Vector3(); private boxed = 0;
  private groundColour = new THREE.Color();
  private sunOffset = new THREE.Vector3();
  private placeSun(x: number, z: number, d: number) {
    const cam = this.sun.shadow.camera, want = Math.min(190, 20 + d * 0.62); let r = this.boxed;
    if (want > r || want < r * 0.68) { r = this.boxed = Math.min(190, 24 * 1.22 ** Math.ceil(Math.log(want / 24) / Math.log(1.22))); cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 10; cam.far = 520; cam.updateProjectionMatrix(); }
    // Keep the basis for snapping and caster culling aligned with the actual light.
    this.sunOffset.copy(SUN);
    if (landscape.value) {
      this.sunOffset.y *= .79;
      this.sunOffset.setLength(SUN.length());
    }
    this.lx.crossVectors(UP, this.sunOffset).normalize(); this.ly.crossVectors(this.sunOffset, this.lx).normalize(); this.spot.set(x, 0, z); const texel = (r * 2) / this.sun.shadow.mapSize.x, a = this.spot.dot(this.lx), b = this.spot.dot(this.ly);
    this.spot.addScaledVector(this.lx, Math.round(a / texel) * texel - a).addScaledVector(this.ly, Math.round(b / texel) * texel - b); this.sun.target.position.copy(this.spot); this.sun.position.copy(this.spot).add(this.sunOffset);
  }
  tune: Tune = { ...DEFAULTS }; get time() { return this.day; } readonly size2 = new THREE.Vector2();
  applyTune() { const t = this.tune, a = (t.turn * Math.PI) / 180, h = (t.height * Math.PI) / 180; SUN.set(Math.sin(a) * Math.cos(h), Math.sin(h), Math.cos(a) * Math.cos(h)).multiplyScalar(248); U.uCloud.value = t.clouds; this.post.light.value = t.light; this.post.colour.value = t.colour; this.post.soften = t.blur; this.setTime(this.day); }
  /** Shows the whole land in full colour. */
  bare = false;
  /** Moves the sun: 0 is a golden afternoon, 1 is dusk. */
  setTime(k: number) {
    k = this.tune.day ?? k; this.day = k; const mix = (a: string, b: string) => new THREE.Color(a).lerp(new THREE.Color(b), k);
    U.uDusk.value = k; this.sun.color.copy(mix(OPEN ? '#ffdbab' : '#ffe0b2', '#ff9f78')).lerp(new THREE.Color('#a7c7ff'), THREE.MathUtils.smoothstep(k, 0.48, 1)); this.skyColour.copy(mix(OPEN ? '#bed6ff' : '#c3d4f2', '#a7a6ee')); this.groundColour.copy(mix('#a39a72', '#797899'));
    const f = this.scene.fog as THREE.Fog; f.color.copy(mix('#d9cfbb', '#7a6a9c'));
  }
  setHamlets(hs: HamletView[] | null) {
    this.outposts.sync(hs);
    this.flags.forEach((f, i) => {
      const h = hs?.[i], side: Side | null = h?.flag ? h.flag.side : (h?.owner ?? null), col = side === null ? '#d8cfc0' : TEAM[side];
      f.mats.color.set(col); (f.base.material as THREE.MeshBasicMaterial).color.set(h?.flag ? TEAM[h.flag.side] : h?.owner != null ? TEAM[h.owner] : '#efe6d2'); this.cloth[i].color.set(h?.owner != null ? TEAM[h.owner] : '#e6dcc8');
      f.cloth.userData.y = h?.flag ? f.y - 4.4 * (1 - h.flag.k) : f.y;
    });
  }

  /** Recomputes what is lit. Pass null to show the whole valley. */
  setVision(src: { x: number; z: number; r: number }[] | null) {
    U.uFull.value = src ? 0 : 1;
    if (!src) return;
    this.fading = true; this.visGoal.fill(0); const soft = OPEN ? 9 : 3.2, sx = W / VW, sz = H / VH;
    // A fully contained circle cannot increase the maximum visibility,
    // including the soft edge. A castle usually covers most of the town.
    let largest = src[0];
    for (const s of src) if (s.r > largest.r) largest = s;
    for (const s of src) {
      const gap = largest.r - s.r;
      if (gap > 0 && (largest.x - s.x) ** 2 + (largest.z - s.z) ** 2 < gap * gap) continue;
      const i0 = Math.max(0, Math.floor((s.x - s.r + W / 2) / sx)), i1 = Math.min(VW - 1, Math.ceil((s.x + s.r + W / 2) / sx)), j0 = Math.max(0, Math.floor((s.z - s.r + H / 2) / sz)), j1 = Math.min(VH - 1, Math.ceil((s.z + s.r + H / 2) / sz));
      for (let j = j0; j <= j1; j++) {
        const z = (j + 0.5) * sz - H / 2 - s.z, zz = z * z;
        if (zz >= s.r * s.r) continue;
        for (let i = i0; i <= i1; i++) {
          const k = j * VW + i;
          if (this.visGoal[k] >= 1) continue;
          const x = (i + 0.5) * sx - W / 2 - s.x, d2 = x * x + zz;
          if (d2 >= s.r * s.r) continue;
          const v = (s.r - Math.sqrt(d2)) / soft;
          if (v > this.visGoal[k]) this.visGoal[k] = Math.min(1, v);
        }
      }
    }
  }

  private pace = new QualityPace();
  get suggestHigh() { return this.quality === 'ultra' && this.pace.suggestHigh; }
  setQuality(q: Quality) {
    this.pace = new QualityPace();
    this.quality = q; const size = { low: 0, medium: 2048, high: 4096, ultra: 4096 }[q]; U.uPlain.value = q === 'low' ? 1 : 0;
    U.uPaneGain.value = q === 'high' ? .56 : 1;
    this.sun.castShadow = size > 0; if (size) { this.sun.shadow.mapSize.set(size, size); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.fx?.mists.forEach((m) => { m.visible = q !== 'low'; }); this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight, effective = qualityAt(this.quality, this.pace.step);
    setLandscape(OPEN, effective.tier);
    if (this.lush) this.lush.visible = effective.lush;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, { low: 0.8, medium: 1, high: 2, ultra: 2 }[this.quality]) * effective.ratio);
    this.renderer.setSize(w, h, false); this.post?.size(w, h, this.renderer.getPixelRatio(), effective.tier); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  look(x: number, z: number, d?: number, now = false) { this.goal.x = x; this.goal.z = z; if (d) this.goal.d = d; if (now) { Object.assign(this.cam, this.goal); this.glide.reset(); } }
  private glide = new Glide();
  /** Ground point under a pixel. */
  pick(px: number, py: number): P | null {
    this.ray.setFromCamera(new THREE.Vector2((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2), this.camera);
    const { origin: o, direction: d } = this.ray.ray; if (d.y > -0.02) return null;
    // Crags may hide the ground behind them, so there the ray is followed step by step.
    if (MOUNDS.length) { const top = Math.max(...MOUNDS.map((m) => m.h + m.peak * 1.3)) + 6; let a = Math.max(0, (top - o.y) / d.y); const end = (-3 - o.y) / d.y, under = (t: number) => o.y + d.y * t < standY(o.x + d.x * t, o.z + d.z * t); while (a < end && !under(a)) a += 0.8; let lo = a - 0.8; for (let i = 0; i < 6; i++) { const m = (lo + a) / 2; if (under(m)) a = m; else lo = m; } return { x: o.x + d.x * a, z: o.z + d.z * a }; }
    let t = -o.y / d.y; for (let i = 0; i < 7; i++) t = (standY(o.x + d.x * t, o.z + d.z * t) - o.y) / d.y;
    return { x: o.x + d.x * t, z: o.z + d.z * t };
  }
  /** The line of sight through this place on the screen. */
  sight(px: number, py: number) { this.ray.setFromCamera(new THREE.Vector2((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2), this.camera); const { origin, direction } = this.ray.ray; return { o: origin.clone(), d: direction.clone() }; }
  /** How many metres this many pixels cover in the middle of the picture. */
  metre(px: number) { return (px * 2 * this.cam.d * Math.tan((this.camera.fov * Math.PI) / 360)) / innerHeight; }
  project(x: number, y: number, z: number) { this.v.set(x, y, z).project(this.camera); return { x: ((this.v.x + 1) / 2) * innerWidth, y: ((1 - this.v.y) / 2) * innerHeight, ok: this.v.z < 1 && Math.abs(this.v.x) < 1.1 && Math.abs(this.v.y) < 1.15 }; }
  /** Where the line of sight meets a level plane. A drag measures on it: on the ground itself the grabbed spot would leap from the foot of a cliff to its top. */
  private level(px: number, py: number, y: number): P | null {
    const { o, d } = this.sight(px, py); if (d.y > -0.02) return null; const t = (y - o.y) / d.y; return { x: o.x + d.x * t, z: o.z + d.z * t };
  }
  /** Moves the valley with the cursor, so that the grabbed spot stays under it. */
  dragBy(x0: number, y0: number, x1: number, y1: number) {
    const y = MAP === 'eagles' ? this.glide.floor - 1 : 0, a = this.level(x0, y0, y), b = this.level(x1, y1, y); if (!a || !b) return;
    const dx = a.x - b.x, dz = a.z - b.z, g = this.goal, c = this.cam; g.x = clamp(c.x + dx, W / 2 - 8); g.z = clamp(c.z + dz, H / 2 - 7); c.x = g.x; c.z = g.z; this.aim();
  }
  /** Turns the view with the cursor, around the middle of the screen. */
  turnBy(px: number) { this.goal.yaw -= px * 0.006; this.cam.yaw = this.goal.yaw; }
  /** Back to the usual side, by the shorter way. */
  north() { this.cam.yaw = Math.atan2(Math.sin(this.cam.yaw), Math.cos(this.cam.yaw)); this.goal.yaw = 0; }
  /** Metres on the ground for a step to the right and a step towards the player, as the view is turned now. */
  steer(right: number, near: number): P { const s = Math.sin(this.cam.yaw), c = Math.cos(this.cam.yaw); return { x: right * c + near * s, z: near * c - right * s }; }
  /** How far to the right of the middle of the view a place lies. */
  aside(p: P) { return (p.x - this.cam.x) * Math.cos(this.cam.yaw) - (p.z - this.cam.z) * Math.sin(this.cam.yaw); }
  zoomAt(px: number, py: number, f: number) {
    const a = f < 1 ? this.pick(px, py) : null, d0 = this.goal.d; this.goal.d = Math.max(15, Math.min(widest(), d0 * f));
    if (a) { const k = 1 - this.goal.d / d0; this.goal.x += (a.x - this.goal.x) * k; this.goal.z += (a.z - this.goal.z) * k; }
  }

  /** Places the camera and returns the point it looks at. */
  private aim(dt = 0) {
    const c = this.cam;
    // The free camera comes close to the ground, which the usual one never does.
    const near = this.photo ? 0.6 : 3; if (this.camera.near !== near) { this.camera.near = near; this.camera.updateProjectionMatrix(); }
    if (this.photo) {
      // Everything else asks how far the view is and what lies in the middle of it, so that follows the free camera.
      const p = this.photo, s = -Math.sin(p.pitch), target = OPEN ? photoDistance(p, widest(), standY) : Math.max(15, Math.min(widest(), s > 0.05 ? p.y / s : widest()));
      // Crossing a ridge can move the ray hit hundreds of metres in one frame.
      // Ease focus and detail distance without changing the actual eye pose.
      const d = c.d + (target - c.d) * -Math.expm1(-dt * 9), run = Math.min(d, 200) * Math.cos(p.pitch);
      Object.assign(c, { x: p.x - Math.sin(p.yaw) * run, z: p.z - Math.cos(p.yaw) * run, d, yaw: p.yaw }); Object.assign(this.goal, c);
      this.camera.position.set(p.x, p.y, p.z); this.camera.lookAt(p.x - Math.sin(p.yaw) * Math.cos(p.pitch), p.y + Math.sin(p.pitch), p.z - Math.cos(p.yaw) * Math.cos(p.pitch)); this.camera.updateMatrixWorld(); return { x: c.x, z: c.z };
    }
    let pitch = lean(c.d), yaw = c.yaw; const x = c.x, z = c.z;
    if (this.orbit !== null) { yaw = Math.sin(this.orbit) * 0.45; pitch = 0.42; }
    const floor = MAP === 'eagles' ? this.glide.floor : 1; if (MAP === 'eagles') pitch = Math.max(pitch, this.glide.pitch(c.d));
    this.camera.position.set(x + Math.sin(yaw) * Math.cos(pitch) * c.d, floor + Math.sin(pitch) * c.d, z + Math.cos(yaw) * Math.cos(pitch) * c.d); this.camera.lookAt(x, floor, z); this.camera.updateMatrixWorld();
    return { x, z };
  }

  /** The match stands still while the player looks around: animals and birds wait as well. */
  frozen = false;
  update(dt: number, playing: boolean) {
    this.outposts.update(this.gameTime());
    if (!this.frozen) U.uTime.value += dt; this.clock += dt;
    if (this.city) {
      const t = U.uTime.value;
      this.city.update(t, this.day);
      if (playing && t % 30 >= 3 && t % 30 - dt < 3 && !this.brawl()) this.hooks.noise('toll', this.city.root.position);
    }
    const step = this.pace.step;
    if (!document.hidden || this.quality === 'ultra') this.pace.sample(dt, this.quality, this.clock, playing && !document.hidden);
    if (step !== this.pace.step) this.resize();
    const g = this.goal, c = this.cam, k = 1 - Math.exp(-dt * 9);
    g.x = clamp(g.x, W / 2 - 8); g.z = clamp(g.z, H / 2 - 7);
    c.x += (g.x - c.x) * k; c.z += (g.z - c.z) * k; c.d += (g.d - c.d) * k; c.yaw += (g.yaw - c.yaw) * k;
    if (this.orbit !== null) this.orbit += dt * 0.025;
    if (MAP === 'eagles' && !this.photo) this.glide.update(dt, c.x, c.z, c.d, this.orbit !== null ? Math.sin(this.orbit) * 0.45 : c.yaw, standY);
    const { x, z } = this.aim(dt); this.jolt = Math.max(0, this.jolt - dt * 3.5); if (this.jolt && !this.photo) { const a = this.jolt * this.jolt * c.d * 0.0055, t = U.uTime.value; this.camera.position.x += Math.sin(t * 71) * a; this.camera.position.y += Math.sin(t * 83 + 1) * a; this.camera.updateMatrixWorld(); }
    // Siege composites air once from depth, including water and custom materials.
    // Low draws straight to screen so it still needs the material fog.
    const f = this.scene.fog as THREE.Fog;
    if (OPEN && this.quality !== 'low') {
      f.near = this.camera.far; f.far = f.near + 1;
    } else {
      f.near = c.d + 80; f.far = c.d + (OPEN ? 590 : 400);
      if (OPEN) f.color.copy(this.haze);
    }
    const ahead = this.steer(0, -4); this.placeSun(x + ahead.x, z + ahead.z, c.d); this.sun.target.updateMatrixWorld();

    if (this.fading) {
      const data = this.visTex.image.data as Uint8Array, q = Math.min(1, dt * 4);
      let changed = false; this.fading = false;
      for (let i = 0; i < data.length; i++) {
        const to = this.visGoal[i], was = this.vis[i];
        if (was === to) continue;
        const v = Math.abs(to - was) < 0.002 ? to : was + (to - was) * q;
        this.vis[i] = v;
        if (this.vis[i] !== to) this.fading = true;
        const b = (v * 255) | 0;
        if (b !== data[i]) { data[i] = b; changed = true; }
      }
      if (changed) this.visTex.needsUpdate = true;
    }
    this.flags.forEach((fl, i) => {
      const y = fl.cloth.userData.y ?? fl.y; fl.cloth.position.y += (y - fl.cloth.position.y) * Math.min(1, dt * 7);
      // A gust stretches the cloth and makes it flutter fast instead of rolling.
      const g = gustAt(fl.cloth.position.x, fl.cloth.position.z), p = fl.cloth.geometry.attributes.position; fl.phase += dt * (4 + g * 11); for (let n = 0; n < p.count; n++) { const px = p.getX(n); p.setZ(n, Math.sin(px * (1.9 + g * 0.9) - fl.phase + i) * 0.13 * (1 - g * 0.62) * px); } p.needsUpdate = true; fl.cloth.rotation.y = -Math.atan2(U.uGust.value.y, U.uGust.value.x) * g * 0.7; fl.cloth.rotation.z = -0.05 + g * 0.08; fl.cloth.scale.x = 1 + g * 0.05;
    });
    const sky = this.tune.weather ?? this.weather; this.sky2.update(dt, sky, c.d, this.quality === 'low'); if (this.bare || this.photo?.all) U.uFull.value = 1; const gl = U.uGloom.value;
    // Keep skylight in the shade, but favour the sun on clear afternoons.
    const clear = landscape.value ? (1 - this.day) * (1 - gl) : 0;
    // Lift open ground and shadowed units with skylight. Keep the moon
    // and local lamps at their normal strength to avoid blown highlights.
    const night = nightfall(this.day);
    // At low sun angles the keep can cast a shadow across the entire town.
    // Reuse the fill light to bring warm ground bounce onto the shaded walls.
    const daylight = clear * (1 - night);
    const bounce = daylight * (1 - THREE.MathUtils.smoothstep(this.sunOffset.y / SUN.length(), .40, .61));
    this.fill.position.set(60, 40, -50).lerp(BOUNCE_FROM, bounce);
    this.fill.color.copy(COOL_FILL).lerp(WARM_FILL, bounce);
    this.fill.intensity = .35 * (1 + .83 * night) + .49 * bounce;
    this.hemi.groundColor.copy(this.groundColour);
    this.hemi.color.copy(this.skyColour).lerp(SKY_BOUNCE, .60 * daylight);
    this.sun.intensity = (3.5 - this.day * 1.85) * (1 - gl * 0.3) * this.tune.sun * (1 + clear * 0.36) * (1 + .25 * night);
    this.hemi.intensity = (1.62 - this.day * 0.32) * this.tune.sky * (1 - clear * 0.23) * (1 + .70 * night) * (1 + .19 * daylight + .16 * bounce);
    // The lighter presets have no bounced-light pass. Use the existing
    // fill and skylight to warm shaded walls by day and separate them at night.
    if (OPEN && !landscape.value) {
      const sun = (1 - this.day) * (1 - gl);
      const moon = THREE.MathUtils.smoothstep(this.day, .47, 1);
      this.fill.color.lerp(WARM_FILL, .85 * sun);
      this.fill.intensity += .21 * sun + .07 * moon;
      this.hemi.color.lerp(SKY_BOUNCE, .38 * sun).lerp(MOON_SKY, moon);
      this.hemi.groundColor.lerp(MOON_GROUND, moon);
      this.sun.intensity *= 1 + .21 * sun;
    }
    this.sun.shadow.intensity = Math.min(1, this.tune.shadow * (1 + clear * 0.18) * (1 - .09 * daylight));
    this.sun.shadow.radius = 3 + 2.45 * clear;
    this.thick += ((sky === 'fog' ? 1 : sky === 'sun' ? 0 : 0.3) - this.thick) * Math.min(1, dt * 0.7); const palette = OPEN ? AIR : HAZE;
    this.haze.copy(palette[0]).lerp(palette[1], this.day).lerp(palette[2], gl * 0.75);
    this.haze.multiplyScalar(1 - (OPEN ? .87 : .55) * night);
    if (OPEN && !landscape.value) this.haze.lerp(MOON_AIR, THREE.MathUtils.smoothstep(this.day, .47, 1));
    const calm = this.brawl(), rich = this.quality !== 'low', live = this.frozen ? 0 : dt; this.breeze.update(live, c, calm, rich); this.birds.update(live, this.folk, c, calm, rich); this.traces.update(live, this.folk, c, calm, rich); this.scenes.update(live, c, calm, rich);
    this.fx.face.copy(this.camera.quaternion); this.fx.update(dt, c.d); this.woods.update(dt); this.moths.update(live, U.uTime.value, c); this.sea.update(dt, U.uTime.value, c); this.wonders.update(dt); this.stands?.update(dt); this.stores?.update(dt); this.dogs.update(live, c, this.folk); this.life.update(live, this.folk, c, this.danger, this.scenes.mood); this.fauna.update(live, this.folk, c, U.uTime.value);
  }
  private reach = new Reach(); private nth = 99; private litFrom = new THREE.Vector3(Infinity, 0, 0);
  /** Set for a frame that already has a lot to do: shadows wait for the next one. */ busy = false;
  /** The pass that draws shadows leaves out what cannot be seen, and takes lighter copies of the trees. */
  private light() {
    (this.sun.shadow as unknown as { _frustum: THREE.Frustum })._frustum = this.reach;
    const map = this.renderer.shadowMap as unknown as { render(l: THREE.Light[], s: THREE.Scene, c: THREE.Camera): void; needsUpdate: boolean }, own = map.render;
    map.render = (l, s, c) => {
      if (!map.needsUpdate) return;
      this.reach.aim(c, this.way.copy(this.sunOffset).negate(), this.slack()); this.woods.cast(true); crowd.cast(true);
      try { own.call(map, l, s, c); } finally { this.woods.cast(false); crowd.cast(false); }
    };
  }
  private way = new THREE.Vector3(); private slack() { return 4 + this.cam.d * 0.08; }
  /** From far away nobody sees a shadow lag by three frames. */
  private shadows(fast: boolean) {
    const every = (this.cam.d > 260 ? 4 : crowd.packed ? 3 : 2) + (fast && this.cam.d > 90 ? 1 : 0), at = this.camera.position; this.nth++;
    // A sudden jump of the view would show land whose shadows were left out.
    const jump = at.distanceTo(this.litFrom) > this.slack() * 0.6, due = jump || this.nth > every || (this.nth === every && !this.busy); this.busy = false;
    if (due) { this.nth = 0; this.litFrom.copy(at); } return due;
  }
  render(fast = false) { this.camera.updateMatrixWorld(); crowd.draw(this.camera, this.cam.d, this.renderer.domElement.height / (2 * this.cam.d * Math.tan((this.camera.fov * Math.PI) / 360))); this.woods.thin(this.camera.position); this.renderer.shadowMap.needsUpdate = this.shadows(fast);
    if (this.quality === 'low') {
      this.lamps?.update(0);
      this.renderer.render(this.scene, this.camera);
    } else this.post.render({ siege: OPEN, high: this.quality === 'high', photo: !!this.photo, dusk: this.day, focus: this.cam.d, haze: this.haze, thick: this.thick * this.tune.haze, gloom: U.uGloom.value, time: U.uTime.value }, this.lamps); }
}
