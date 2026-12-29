import { tr } from './lang.ts';
import { abbey } from './world/hermitage.ts';
import { boat } from './world/boats.ts';
import { orchard, pasture, vineyard } from './world/countryside.ts';
import { lakeBridge } from './world/lakeBridge.ts';
import { belfry } from './world/belfry.ts';
import { cloister, sunkenCity, votive } from './world/sunken.ts';
import { riverLantern, snag } from './world/landmarks.ts';
import { waysideLamp } from './world/wildLights.ts';
import { lanternModel } from './world/night.ts';
import { Drill } from './world/drill.ts';
/** Every model on one stand, for whoever changes them: `npm run dev`, then /gallery.html. Not part of the build. */
import { CFG } from '../../shared/config.ts';
import { BLOCKS, blockGeo, blockMat } from './world/crags.ts';
import { depositGeo, depositMat } from './world/deposits.ts';
import { STORES } from '../../shared/types.ts';
import { Stores } from './world/stores.ts';
import * as THREE from 'three';
import type { Blow, Role, Side } from '../../shared/types.ts';
import { dress } from './skins.ts';
import { Figure } from './world/figure.ts';
import { assignDuty, approachStation, duty, toolOf, type Hand } from './world/trades.ts';
import type { TowerView } from '../../shared/types.ts';
import { cascade } from './world/cascade.ts';
import { Wagon, campGeo } from './world/frontier.ts';
import { roadMesh } from './world/paving.ts';
import { network } from '../../shared/frontier.ts';
import { Rider } from './world/rider.ts';
import { Beast, KIND, WILD, animal, caught, stroll, grazingCow } from './world/beasts.ts';
import { COATS, Dachshund, defender, type Trick } from './world/dachshund.ts';
import { henParts } from './world/extras.ts';
import { catParts } from './world/life.ts';
import { Bird } from './world/birds.ts';
import { setLandscape } from './world/turf.ts';
import { Ram, lairGeo } from './world/strong.ts';
import { Piece } from './world/fort.ts';
import { Damage } from './world/damage.ts';
import { crowd } from './world/crowd.ts';
import { brazier } from './world/parts.ts';
import { litMesh, glowMat, U, Geo, duskify, solidMat, stoneMat, wear } from './world/geo.ts';
import { CASTLES, HAMLETS, HOUSES, useMap } from '../../shared/map.ts';
import { buildBuildings, buildVillages } from './world/buildings.ts';
import { buildForts, trapGeo, wallGeo } from './world/fort.ts';
import { height } from './world/terrain.ts';
import { islandTrees } from './world/beyond.ts';
import { treeModels } from './world/nature.ts';
import { shape } from './world/tower.ts';
import { CURIOS } from './world/curios.ts';
import { scenes } from './world/scenes.ts';
import { rotor } from './world/windmill.ts';
import { DRAW, chestGeo } from './world/wonders.ts';

const canvas = document.getElementById('view') as HTMLCanvasElement, renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.ACESFilmicToneMapping; U.uFull.value = 1;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.5, 400), sun = new THREE.DirectionalLight('#ffe0b4', 3.2), mat = solidMat(), stand = new THREE.Group(); mat.side = THREE.DoubleSide;
scene.background = new THREE.Color('#767d8c'); sun.position.set(-14, 22, 16); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 90 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#7b8464' })); floor.receiveShadow = true; scene.add(sun, new THREE.HemisphereLight('#cfe2ff', '#8a8468', 1.7), floor, stand, crowd.group); U.uTime.value = 5;

type Live = { root: THREE.Object3D; update?(dt: number): void; hide?(): void }; let live: Live[] = [];
const PEOPLE: (Role | null)[] = [null, 'king', 'knight', 'templar', 'thief', 'witch', 'peasant', 'archer', 'bomber', 'spear', 'medic'];
/** A workshop with its people at work, just as a match shows it. */
function shop(kind: Piece['kind'], crew: number, side: Side, level = 0): [number, number, number] {
  const p = new Piece(side, kind, 0, 0.08, 0, 0), v = { key: 'k', x: 0, z: 0, side, kind, level, rot: 0, built: 1, hp: 1 } as unknown as TowerView, hands: (Hand & { ox: number; oz: number })[] = []; let time = 0; p.set(level, 1, true); p.busy = true; live.push(Object.assign(p, { hide: () => p.dispose() }));
  if (kind === 'barracks') {
    const drill = new Drill(p, side, { x: 0, z: 0, kind, rot: 0, level }, () => {});
    const view = { x: 0, z: 0, d: 32 };
    live.push({ root: p.root, update: dt => drill.update(dt, view, false, true), hide: () => drill.dispose() });
    return [level ? 3.8 : 2.4, level ? 37 : 32, 0.52];
  }
  for (let i = 0; i < crew; i++) {
    const f = new Figure(side);
    f.role = 'peasant'; f.kind = i + 1; f.plain = true; f.own = true; f.masked = false; f.mode = 'work'; f.trade = 'none'; f.show();
    hands.push({ fig: f, x: -0.15, z: 3.95, ox: 0, oz: 0, px: -0.15, pz: 3.95, id: i, duty: null });
    f.onBeat = (t) => p.stroke(t, hands[i].duty?.mark ?? (t === 'blow' ? 1 : t === 'forge' ? 2 : t === 'quench' ? 3 : 0));
    live.push(f);
  }
  const jobs: Partial<Record<Piece['kind'], { sec: number }>> = CFG.siege.jobs;
  const duration = jobs[kind]?.sec ?? 13;
  live.push({ root: p.root, update(dt) {
    time += dt;
    for (const h of hands) {
      const f = h.fig;
      f.mode = (time + (h.id ? duration : 0)) % (duration + 1.8) < duration ? 'work' : 'walk';
      const d = duty(h, hands, [{ v }], null as never, true, time);
      assignDuty(h, d);
      approachStation(h, dt);
      const x = h.px + h.ox - h.x, z = h.pz + h.oz - h.z, step = Math.hypot(x, z);
      h.x += x; h.z += z;
      if (dt) f.moving += (step / dt - f.moving) * Math.min(1, dt * 12);
      f.root.position.set(h.x, 0, h.z);
      if (step > 0.001) f.heading = Math.atan2(x, z);
      else if (d.face !== null) f.heading = d.face;
      f.task = d.task;
      f.trade = f.moving > 0.4 ? 'none' : toolOf(d.task) ?? 'none';
    }
  } });
  return [Math.max(2.4, p.top * 0.44), Math.max(21, p.top * 2.6, kind === 'depot' ? 30 : 0), 0.5];
}
const row = <T>(list: T[], gap: number, put: (q: T, x: number) => void) => list.forEach((q, i) => put(q, (i - (list.length - 1) / 2) * gap));
const mesh = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0, s = 1) => { const m = litMesh(g, mat); m.position.set(x, y, z); m.scale.setScalar(s); m.castShadow = m.receiveShadow = true; stand.add(m); return m; };
const people = (turn = 0.3, side: Side = 0) => row(PEOPLE, 2.6, (role, x) => { const f = new Figure(side); f.role = role; f.own = !!role; f.root.position.set(x, 0, 0); f.heading = f.root.rotation.y = turn; f.show(); live.push(f); });
/** Part of the real valley, moved to the middle. */
const site = (p: { x: number; z: number }, v: [number, number, number]) => { const b = buildBuildings().group, f = buildForts(), w = buildVillages().group; for (const q of [b, f.group, w]) { q.position.set(-p.x, -height(p.x, p.z), -p.z); stand.add(q); } return v; };
function dogPark(...sections: ('dogrun' | 'dogpond')[]): [number,number,number] {
  const plots = (['playground', ...sections] as const).map(kind =>
    ({kind, x:kind === 'playground' ? 0 : kind === 'dogrun' ? -8 : 8, z:0, rot:0}));
  for (const {kind,x} of plots) {
    const p = new Piece(0, kind, x, 0.08, 0, 0);
    p.joinYard(plots);
    p.set(0, 1, false);
    p.litter?.set([4,0]);
    live.push({ root: p.root, update: dt => { p.update(dt); }, hide: () => p.dispose() });
  }
  return [0.8, sections.length ? 38 : 19, 0.75];
}
function showBoat(sailing: boolean): [number,number,number] {
  const vessel = boat(sailing);
  vessel.root.rotation.y = 1.1;
  stand.add(vessel.root);
  let time = 0;
  live.push({root:vessel.root,update(dt) { vessel.update(time += dt); }});
  return sailing ? [3.4,19,.24] : [1,13,.4];
}

const VIEWS: Record<string, () => [number, number, number]> = {
  ...Object.fromEntries((['barn','depot','armory','bakery','bowyer','armorer','shieldmaker','engineer','brewery','inn','hut','market','cottage','orchard','hopyard','farm'] as const)
    .map(kind => [kind, () => shop(kind, ['barn','depot','armory','market','cottage'].includes(kind) ? 0 : 1, 0)])),
  fireWell: () => {
    const view = shop('well',0,0);
    const f = new Figure(0);
    f.role='peasant'; f.masked=false; f.trade='none'; f.mode='walk';
    f.heading=f.root.rotation.y=Math.PI/2;
    f.show();
    let t=0;
    live.push({root:f.root, hide:()=>f.hide(),update(dt){
      t=(t+dt)%5;
      const out=t<2.5, k=out?t:5-t;
      f.bucket=out;
      f.moving=k>.35 && k<2.15 ? 4 : 0;
      f.heading=out?Math.PI/2:-Math.PI/2;
      f.root.position.set(Math.max(0,Math.min(1,(k-.35)/1.8))*7,0,3.2);
      f.update(dt);
    }});
    return view;
  },
  fireBows: () => shop('bowyer',1,0,1),
  academy: () => shop('barracks', 0, 0, 1),
  greatMill: () => shop('mill', 1, 0, 1),
  greatSmithy: () => shop('smithy', 1, 0, 1),
  ovens: () => shop('bakery', 2, 0, 1),
  ...Object.fromEntries((['ram','catapult'] as const).map(kind => [kind, () => {
    const engine = new Ram(0, kind);
    engine.show(); live.push(engine);
    return [1.65, 12, 0.35];
  }])),
  // The three houses for goods, closed and with the roof off.
  stores: () => { STORES.forEach((k, i) => { for (const bare of [false, true]) { const q = new Piece(bare ? 1 : 0, k, (i - 1) * 18, 0, bare ? 8 : -8, 0); q.set(0, 1, false); q.unroof(bare); live.push({ root: q.root, update: (dt) => { q.update(dt); }, hide: () => q.dispose() }); } }); const heaps = new Stores(), houses = STORES.map((k, i) => ({ kind: k, side: 1 as Side, built: 1, at: new THREE.Object3D(), open: () => {} })); houses.forEach((h, i) => h.at.position.set((i - 1) * 18, 0, 8)); heaps.set(1, { food: 250, flour: 80, bread: 150, apples: 60, hops: 30, ale: 40, wood: 300, stone: 170, iron: 60, arms: 16, bows: 12, shields: 12, armor: 8, gears: 4 }, houses); live.push({ root: heaps.group, update: (dt) => heaps.update(dt), hide: () => scene.remove(heaps.group) }); scene.add(heaps.group); return [1, 62, 0.75]; },
  waterfall: () => {const fall=cascade();fall.position.z=-66;stand.add(fall);return [11,60,.32];},
  freight: () => {
    for(const [i,load] of (['stone','iron','wood','food'] as const).entries()){
      const w=new Wagon(0,i,load);w.root.position.set(i*6-9,0,0);w.heading=w.root.rotation.y=0;w.moving=3;w.show();live.push(w);
    }
    // A small network: straight stretches, a corner, a crossing and an end, in dirt and in stone.
    stand.add(roadMesh([...network([
      {x:-10,z:-10,bx:-10,bz:10,paved:true},{x:-14,z:2,bx:-2,bz:2,paved:true},{x:-2,z:-10,bx:-2,bz:2,paved:true},
      {x:2,z:2,bx:14,bz:2,paved:false},{x:6,z:-10,bx:6,bz:10,paved:false},{x:14,z:-6,bx:14,bz:2,paved:false},{x:-6,z:14,bx:-6,bz:14,paved:true},{x:-2,z:14,bx:-2,bz:14,paved:true},{x:14,z:10,bx:14,bz:10,paved:false},{x:-14,z:14,bx:-14,bz:14,paved:true},{x:18,z:-10,bx:30,bz:-2,paved:true,yard:true}]).values()],true));
    return [1.4,32,.59];
  },
  camps: () => {(['guard','trade','wood'] as const).forEach((k,i)=>mesh(campGeo(false,k),(i-1)*12));return [2,46,.42];},
  abandoned: () => {mesh(campGeo(true,'guard'));return [2,22,.42];},
  riders: () => { row([0, 1, 2, 3], 5.2, (i, x) => { const f = new Rider(i as Side, i); f.root.position.set(x, 0, 0); f.heading = f.root.rotation.y = 0.9; f.show(); live.push(f); }); return [2.6, 20, 0.14]; },
  barracks: () => shop('barracks', 0, 0), shaft: () => shop('shaft', 2, 1), smithy: () => shop('smithy', 1, 0), mill: () => shop('mill', 1, 2), quarry: () => shop('quarry', 2, 3),
  rider: () => { const f = new Rider(0, 0); f.heading = f.root.rotation.y = Math.PI / 2; f.show(); live.push(f); return [2.7, 15, 0.08]; }, spear: () => { const f = new Figure(1); f.role = 'spear'; f.own = true; f.heading = f.root.rotation.y = Math.PI / 2; f.show(); live.push(f); return [2, 10, 0.08]; },
  spears: () => { row([0.3, 1.2, 2.2, 3.4], 3.4, (a, x) => { const f = new Figure(Math.abs(Math.round(x)) % 4 as Side); f.role = 'spear'; f.own = true; f.root.position.set(x, 0, 0); f.heading = f.root.rotation.y = a; f.show(); live.push(f); }); return [2.2, 14, 0.12]; },
  people: () => { people(); return [1.7, 35, 0.12]; }, red: () => { people(0.3, 1); return [1.7, 35, 0.12]; }, backs: () => { people(Math.PI + 0.4); return [1.7, 35, 0.12]; },
  looks: () => { row([0, 1, 2, 3], 2.6, (v, x) => { const f = new Figure(0); f.role = 'peasant'; f.kind = v; f.trade = 'none'; f.own = true; f.root.position.set(x, 0, 0); f.heading = f.root.rotation.y = 0.3; f.show(); live.push(f); }); return [1.7, 13, 0.12]; },
  work: () => { row(['chop', 'saw', 'scythe', 'pickup', 'reach', 'mine', 'build', 'sweep', 'warm', 'sit', 'talk'] as const, 2.7, (t, x) => { const f = new Figure(0); f.role = 'peasant'; f.kind = Math.abs(Math.round(x)) % 4; f.mode = 'work'; f.task = t; f.own = true; f.root.position.set(x, 0, 0); f.heading = f.root.rotation.y = 0.9; f.show(); live.push(f); }); return [1.6, 36, 0.12]; },
  queens: () => { row([0, 1, 2, 3, 4, 5], 2.6, (e, x) => { const s = dress({ skin: [7, 4, 2, 0, 5, 1][e], trim: e % 5, hair: e, extra: e, queen: true }); for (const [role, z] of [['king', 0], ['knight', -2.6], ['witch', -5.2], ['archer', -7.8]] as const) { const f = new Figure(0, s); f.role = role; f.own = true; f.root.position.set(x, 0, z); f.heading = f.root.rotation.y = 0.25; f.show(); live.push(f); } }); return [1.6, 20, 0.3]; },
  loads: () => { row([['iron', false], ['arms', false], ['wood', false], ['wood', true], ['food', false], ['food', true], ['stone', false], [null, false], [null, true]] as const, 2.7, ([l, b], x) => { const f = new Figure(0); f.role = 'peasant'; f.kind = Math.abs(Math.round(x)) % 4; f.load = l; f.sawn = b; f.trade = l === 'food' ? (b ? 'none' : 'scythe') : b ? 'pick' : 'axe'; f.moving = 4.4; f.own = true; f.root.position.set(x, 0, 0); f.heading = f.root.rotation.y = 0.9; f.show(); live.push(f); }); return [1.6, 16, 0.12]; },
  beasts: () => { for (const [i, b] of ([[-96, -66], [40, -84], [100, 62]] as const).entries()) { const at = { x: b[0], z: b[1] }; for (const k of ['wolf', 'troll'] as const) { const f = new Beast(k, at); f.root.position.set((i - 1) * 7 + (k === 'wolf' ? 3 : 0), 0, k === 'wolf' ? 1.5 : 0); f.heading = f.root.rotation.y = 0.5; f.show(); live.push(f); } } return [2.8, 24, 0.12]; },
  fauna: () => { row(Object.keys(KIND), 2.05, (k, x) => { const { root } = animal(k), i = Math.round(x / 2.05 + 20) % 2; root.position.set(x, 0, i ? 1.4 : -1.6); root.rotation.y = 0.8; const p = { root, side: WILD, tint: 0, ring: null, plain: true }; crowd.people.add(p); live.push({ root, hide: () => { crowd.people.delete(p); } }); }); return [1.3, 17, 0.16]; },
  // Animals doing what they are known for, and what lies about on every land.
  /** The animals of one group from the side, walking on the spot. */
  ...Object.fromEntries(Object.entries({ pasture: ['cow', 'cowred', 'sheep', 'donkey'], woods: ['deer', 'fox', 'boar', 'ibex'], sands: ['camel', 'packcamel', 'meerkat'], small: ['rabbit', 'hare', 'hedgehog', 'turtle', 'frog', 'penguin'], birds2: ['stork', 'heron', 'goose', 'duck', 'crow', 'eagle'] }).map(([name, kinds]) => [name, (): [number, number, number] => { const small = name === 'small' || name === 'birds2'; row(kinds, small ? 1.7 : name === 'sands' ? 4.4 : 3.3, (k, x) => { const a = stroll(k); a.root.position.set(x, 0, 0); a.root.rotation.y = 1.15; const p = { root: a.root, side: WILD, tint: 0, ring: null, plain: true }; crowd.people.add(p); live.push({ root: a.root, update: a.update, hide: () => { crowd.people.delete(p); } }); }); return small ? [0.7, 12, 0.2] : name === 'sands' ? [1.7, 23, 0.16] : [1.1, 20, 0.16]; }])),
  henhouse: () => { [0, 1, 2].forEach((i) => { const { root } = henParts(i); root.position.set(i * 1.5 - 4.4, 0, 0); root.rotation.y = 1.1; const p = { root, side: WILD, tint: 0, ring: null, plain: true }; crowd.people.add(p); live.push({ root, hide: () => { crowd.people.delete(p); } }); }); [0, 1, 2, 3].forEach((i) => { const { root } = catParts(i); root.scale.setScalar(1.5); root.position.set(i * 1.7 + 0.2, 0, 0); root.rotation.y = 0.9; const p = { root, side: WILD, tint: 0, ring: null, plain: true }; crowd.people.add(p); live.push({ root, hide: () => { crowd.people.delete(p); } }); }); return [0.6, 11, 0.2]; },
  tricks: () => { row([['stork', {}], ['stork', { act: 1.2 }], ['stork', { fly: true, trip: 1 }], ['heron', {}], ['heron', { act: 0.7 }], ['turtle', {}], ['turtle', { gape: 1 }], ['ibex', {}], ['cow', {}], ['cow', { down: 1 }], ['cowred', {}], ['donkey', {}], ['donkey', { act: 0.7 }], ['donkey', { act: 1.65 }], ['meerkat', {}], ['meerkat', { act: 2 }], ['eagle', {}], ['eagle', { act: 1 }], ['eagle', { fly: true, trip: 1 }], ['packcamel', {}], ['hare', {}], ['fox', { act: 0.6 }], ['penguin', { act: 0.8 }], ['penguin', { v: 3, scare: 1 }]] as const, 2.3, ([k, now], x) => { const { root } = caught(k, now), i = Math.round(x / 2.3 + 20) % 2; root.scale.setScalar(KIND[k].s); root.position.set(x, 'fly' in now ? 1.4 : 0, i ? 1.8 : -2); root.rotation.y = 0.8; const p = { root, side: WILD, tint: 0, ring: null, plain: true }; crowd.people.add(p); live.push({ root, hide: () => crowd.people.delete(p) }); }); return [1.9, 34, 0.2]; },
  ...Object.fromEntries((['pass', 'mire', 'market', 'balk', 'realm', 'wells', 'eagles', 'gorge', 'cherry', 'fen', 'bells'] as const).map((m) => [m === 'market' ? 'marketMap' : m, (): [number, number, number] => { const all = scenes(m), n = Math.ceil(all.length / 2); all.forEach(([make], i) => { const q = make(), x = ((i % n) - (n - 1) / 2) * 7.5, z = i < n ? -4 : 5; mesh(q.body.build(), x, 0, z).rotation.y = 0.3; if (q.lit) mesh(q.lit.build(), x, 0, z).rotation.y = 0.3; }); return [3.4, Math.max(34, 14 + n * 9), 0.39]; }])),
  crags: () => { const m = blockMat(); for (let i = 0; i < BLOCKS; i++) { const o = mesh(blockGeo(i), (i % 3 - 1) * 7, i < 4 ? 3 : 0, i < 3 ? -4 : 4); o.material = m; } return [0.7, 26, 0.45]; },
  deposits: () => { const m = depositMat(); (['stone', 'iron'] as const).forEach((k, j) => ([0, 1, 2] as const).forEach((i) => { const o = mesh(depositGeo(k, i), (i - 1) * 6, 0, j * 7 - 3.5); o.material = m; })); return [0.9, 24, 0.4]; },
  curios: () => { const all = [...new Set(Object.values(CURIOS).flat())]; all.forEach((f, i) => { mesh(f().build(), ((i % 9) - 4) * 3.4, 0, Math.floor(i / 9) * 3.6 - 3.6); }); return [0.6, 29, 0.5]; },
  siege: () => { row(['king', 'knight', 'templar', 'thief', 'spear', 'peasant'] as Role[], 2.8, (role, x) => { const f = new Figure(1); f.role = role; f.own = true; f.masked = false; f.mode = 'fight'; f.root.position.set(x, 0, 0); f.heading = f.root.rotation.y = 1.2; f.show(); let t = 0; live.push(f, { root: f.root, update: (dt) => { if ((t -= dt) < 0) { t = 1.3; f.strike('blade', 0.4, true); } } }); }); return [1.6, 23, 0.12]; },
  dogs: () => { row(['stand', 'sit', 'lie', 'sleep', 'belly', 'dig', 'bark', 'bow', 'sniff', 'sulk', 'shake', 'beg', 'scratch', 'stretch'] as Trick[], 2, (t, x) => { const i = Math.round(x / 2 + 6.5), q = new Dachshund(COATS[i % 4], 1.25, { side: WILD, plain: true, collar: '#4a9a8a' }); q.trick = t; q.root.position.set((i % 7 - 3) * 2.2, 0, i < 7 ? -1.6 : 1.4); q.face(0.8); q.show(); live.push(q); }); return [0.7, 15, 0.3]; },
  pack: () => { row([0, 1, 2, 3, 4, 5, 6], 2.3, (i, x) => { const q = defender(0, i); q.root.position.set(x, 0, 0); q.face(1.1); q.show(); if (i === 1) q.moving = 2; if (i === 2) q.moving = 7; if (i === 3) q.mode = 'fight'; if (i === 4) q.mode = 'work'; if (i === 5) q.surface(); if (i === 6) q.fall = 0; live.push(q); }); return [0.7, 15, 0.25]; },
  yard: () => dogPark(),
  course: () => dogPark('dogrun'),
  pond: () => dogPark('dogpond'),
  park: () => dogPark('dogrun','dogpond'),
  ward: () => { const p = new Piece(1, 'playground', 0, 0.08, 0, 0); p.set(0, 1, false); p.litter!.set([1, 3]); live.push({ root: p.root, update: (dt) => { p.update(dt); }, hide: () => p.dispose() }); return [0.8, 19, 0.75]; },
  birds: () => { row([0, 1, 2, 0, 1, 2], 1.1, (k, x) => { const q = new Bird(k, 3), i = Math.round(x / 1.1 + 2.5); q.root.position.set(x, 1, 0); q.root.rotation.y = 0.7; q.show(); live.push({ root: q.root, update: (dt) => { if (i < 3) q.sit(dt, performance.now() / 1000); else q.fly(dt, i === 5 ? -2 : 2); }, hide: () => q.hide() }); }); return [0.5, 7, 1]; },
  islandTrees: () => {
    islandTrees().forEach((g, i) => {
      const tree = mesh(g, i ? 2.6 : -2.6, 0, 0, 2);
      tree.material = new THREE.MeshLambertMaterial({ vertexColors: true, color: i ? '#416344' : '#758d48' });
    });
    return [3, 18, .26];
  },
  trees: () => { row(treeModels(true), 5, (g, x) => { const i = Math.round(x / 5 + 40) % 2; mesh(g, x * 0.55, 0, i ? 0 : -7); }); return [3.5, 46, 0.22]; },
  towers: () => { row([0, 1, 2, 3], 7.5, (lv, x) => { const q = shape(0, lv); mesh(q.body, x); mesh(q.light, x); }); return [5.5, 36, 0.2]; },
  forts: () => { row([0, 1], 9, (lv, x) => { for (const k of [-1, 0, 1]) mesh(wallGeo(0, lv).build(), x + k * 0, 0, k * 4).rotation.y = 0; }); mesh(trapGeo(0).build(), 0, 0, 3); mesh(chestGeo(false).build(), 0, 0, -1); mesh(chestGeo(true).build(), 0, 0.95, -1.55).rotation.x = -0.9; stand.rotation.y = 0.9; return [1.6, 21, 0.3]; },
  castle: () => site(CASTLES[0], [8, 74, 0.45]), village: () => site(HAMLETS[0], [2, 62, 0.5]), snow: () => site(HAMLETS[3], [2, 56, 0.5]), sand: () => site(HAMLETS[2], [2, 62, 0.5]), swamp: () => site(HAMLETS[4], [2, 56, 0.5]), house: () => site(HOUSES[0], [2.5, 26, 0.3]), windmill: () => site(HOUSES[13], [4, 34, 0.25]),
  hillAbbey: () => { stand.add(abbey()); return [13,68,.33]; },
  vineyard: () => { mesh(vineyard()); return [2,48,.56]; },
  appleGrove: () => { mesh(orchard()); return [2.4,34,.45]; },
  cattle: () => {
    mesh(pasture());
    const f = new Figure(0);
    f.role = 'peasant'; f.kind = 3; f.trade = 'fork'; f.own = true;
    f.plain = true; f.root.position.set(-1.45, 0, 4.65); f.heading = f.root.rotation.y = 2.31;
    f.show(); live.push(f);
    const a = grazingCow('cow');
    const p = {root:a.root,side:WILD,tint:0,ring:null,plain:true};
    crowd.people.add(p);
    live.push({root:a.root,update:a.update,hide:()=>{crowd.people.delete(p);}});
    return [1.35, 16, .21];
  },
  bellPasture: () => {
    mesh(pasture());
    row(['cow','cowred'], 8, (kind, x) => {
      const a = stroll(kind); a.root.position.set(x,0,x/2); a.root.rotation.y = -Math.sign(x)*.9;
      const p = {root:a.root,side:WILD,tint:0,ring:null,plain:true};
      crowd.people.add(p);
      live.push({root:a.root,update:a.update,hide:()=>{crowd.people.delete(p);}});
    });
    return [1.4,44,.61];
  },
  sailboat: () => showBoat(true),
  rowboat: () => showBoat(false),
  sunkenCity: () => {
    const city = sunkenCity(); city.root.position.y = 0; stand.add(city.root);
    let time = 0; live.push({ root: city.root, update(dt) { city.update(time += dt, U.uDusk.value); } });
    return [8, 102, .48];
  },
  belfry: () => {
    const tower = belfry(); stand.add(tower.root);
    let time = 0; live.push({ root: tower.root, update(dt) { tower.update(time += dt, U.uDusk.value); } });
    return [13, 64, .21];
  },
  cloister: () => { mesh(cloister()); return [3, 73, .4]; },
  votive: () => {
    const bowl = mesh(votive()); bowl.material = duskify(new THREE.MeshLambertMaterial({ vertexColors: true }), { alive: true });
    let time = 0; live.push({ root: bowl, update(dt) { time += dt; bowl.position.y = .05 * Math.sin(time); bowl.rotation.x = .055 * Math.sin(time + .7); bowl.rotation.z = .04 * Math.cos(time); } });
    return [.36, 3.2, .4];
  },
  lakeBridge: () => {
    const g = new Geo(); lakeBridge(g, { x: 0, z: -68, rot: 0, w: 10, len: 24 });
    const deck = mesh(g.build(), 0, 1.25); deck.material = duskify(new THREE.MeshLambertMaterial({ vertexColors: true }), { alive: true });
    deck.rotation.y = Math.PI / 2; return [2.4, 43, .32];
  },
  waysideLamp: () => { mesh(waysideLamp()); return [2.28, 12, .18]; },
  lairs: () => {
    const rock = stoneMat();
    row(['#cfc8bc', '#e6edf5', '#e8b890'], 10, (color, x) => { mesh(lairGeo(color).build(), x).material = rock; });
    return [1.6, 34, 0.33];
  },
  lantern: () => { mesh(lanternModel()); return [.42, 2.8, .25]; },
  burning: () => {
    const kind = 'cottage', level = 1;
    const t = new Piece(0, kind, 0, .08, 0, 0);
    t.set(level, 1, false, 2);
    const damage = new Damage();
    damage.sync([{ t, v: { kind, level, x: 0, z: 0, rot: 0, burning: true } as TowerView, seen: true }]);
    stand.add(damage.root);
    live.push({ root: t.root, update: dt => t.update(dt), hide: () => { t.dispose(); damage.dispose(); } });
    return [6, 28, .32];
  },
  fire: () => {
    const g = new Geo(), l = new Geo();
    brazier(g, l, 0, .1, 0);
    mesh(g.build()); stand.add(litMesh(l.build(), glowMat()));
    return [1.13, 5.85, .18];
  },
  well: () => { const g = new Geo(17), l = new Geo(1); DRAW.well(g, l); mesh(g.build(), 0); mesh(l.build(), 0); return [3, 21, 0.42]; },
  fordAndFen: () => {
    const lamp = new Geo(13), trunk = new Geo(27);
    riverLantern(lamp); snag(trunk, 87);
    mesh(lamp.build(),-2); mesh(trunk.build(),2);
    return [2.4, 17, .27];
  },
  fieldMill: () => {
    const g = new Geo(17), l = new Geo(1);
    DRAW.mill(g,l); mesh(g.build()); mesh(l.build()); spinMill(0);
    return [7.1, 38, .22];
  },
  wonders: () => { row(Object.values(DRAW), 15, (f, x) => { const g = new Geo(17), l = new Geo(1); f(g, l); mesh(g.build(), x); const light = litMesh(l.build(), glowMat(), f === DRAW.beacon); light.position.x = x; stand.add(light); if(f===DRAW.mill) spinMill(x); }); return [6, 88, 0.22]; },
};
function spinMill(x: number) {
  const root = rotor();
  root.position.x = x;
  stand.add(root);
  live.push({root, update(dt) { root.rotation.z -= dt*.54; }});
}
let look: [number, number, number] = [2, 14, 0.12], yaw = 0;
function show(name: string) { for (const q of live) q.hide?.(); live = []; stand.clear(); stand.rotation.y = 0;
  useMap(['castle', 'village', 'snow', 'sand', 'swamp', 'house', 'forts', 'towers', 'trees', 'wonders', 'well'].includes(name) ? 'valley' : 'crown');
  setLandscape(name === 'lairs' || name === 'crags', 'ultra');
  look = VIEWS[name](); resize(); }
function resize() { renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
/** Moves everything on by `dt` and draws one frame. */
function frame(dt: number) { U.uTime.value += dt; for (const q of live) q.update?.(dt); const [y, d, p] = look; cam.position.set(Math.sin(yaw) * Math.cos(p) * d, y + Math.sin(p) * d, Math.cos(yaw) * Math.cos(p) * d); cam.lookAt(0, y, 0); cam.updateMatrixWorld(); crowd.draw(cam); renderer.render(scene, cam); }
const strike = (kind?: Blow, wind = 0.4) => { for (const q of live) if (q instanceof Ram) q.strike('blade', q.role === 'catapult' ? CFG.wind.catapult : CFG.wind.ram); else if (q instanceof Dachshund) q.strike('blade', wind); else if (q instanceof Figure || q instanceof Beast || q instanceof Rider) q.strike(kind ?? (q.role === 'spear' ? 'thrust' : q.role === 'witch' ? 'magic' : q.role === 'bomber' ? 'bomb' : q.role === 'thief' ? 'stab' : 'blade'), wind); };
const ui = document.getElementById('ui')!, add = (t: string, f: () => void) => { const b = document.createElement('button'); b.textContent = t; b.onclick = f; ui.append(b); };
add(tr('Koronne Wzgórze'), () => location.assign('./?demo'));
// One narrow strip at the bottom, so nothing covers the model. The address picks the scene and the view:
// #freight, #freight/90/0.5/40 (turned by 90 degrees, at half the distance, from 40 degrees above). ?bare leaves the strip out.
const pick = document.createElement('select'), home = { yaw: 0, zoom: 1, tilt: 0 };
for (const k of Object.keys(VIEWS).sort()) pick.add(new Option(k)); ui.append(pick); ui.hidden = new URLSearchParams(location.search).has('bare');
const open = () => {
  const [name, turn, near, up] = decodeURIComponent(location.hash.slice(1)).split('/'); const scene = name in VIEWS ? name : 'people'; pick.value = scene; show(scene);
  yaw = (Number(turn) || 0) * Math.PI / 180; look = [look[0], look[1] * (Number(near) || 1), up ? Number(up) * Math.PI / 180 : look[2]]; Object.assign(home, { yaw, zoom: look[1], tilt: look[2] });
};
pick.onchange = () => { location.hash = pick.value; pick.blur(); };
addEventListener('hashchange', open);
renderer.domElement.addEventListener('pointermove', (e) => { if (e.buttons & 1) { yaw -= e.movementX * 0.008; look = [look[0], look[1], Math.min(1.5, Math.max(0.02, look[2] + e.movementY * 0.006))]; } });
renderer.domElement.addEventListener('wheel', (e) => { e.preventDefault(); look = [look[0], Math.min(300, Math.max(2, look[1] * Math.exp(e.deltaY * 0.001))), look[2]]; }, { passive: false });
add('od nowa', () => { yaw = home.yaw; look = [look[0], home.zoom, home.tilt]; });
add('cios', () => strike()); add('zamach', () => strike('sweep')); add('bieg', () => { for (const q of live) if (q instanceof Figure || q instanceof Beast || q instanceof Rider) q.moving = q.moving ? 0 : q instanceof Rider ? 9 : 6; }); add('strój', () => { wear([0, 1, 2, 3].map(() => dress({ skin: Math.floor(Math.random() * 8), trim: Math.floor(Math.random() * 5), hair: Math.floor(Math.random() * 7), extra: Math.floor(Math.random() * 6), queen: Math.random() < 0.5 }))); }); add('obrót', () => { yaw += 0.6; });
addEventListener('resize', resize); open(); let last = performance.now(); renderer.setAnimationLoop(() => { const now = performance.now(); frame(Math.min(0.05, (now - last) / 1000)); last = now; });
Object.assign(window, { dbg: { show, frame, strike, renderer, cam, get live() { return live; }, set look(v: [number, number, number]) { look = v; }, set yaw(v: number) { yaw = v; } } });
