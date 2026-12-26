import * as THREE from 'three';
import { OPEN } from '../../../shared/map.ts';
import type { Side } from '../../../shared/types.ts';
import { PLAIN, type Skin } from '../skins.ts';
import { cloak, costume, arm, hood, logs, off } from './figure.ts';
import { CORNER, Geo, WORN } from './geo.ts';
import { shape } from './tower.ts';
import { Rider } from './rider.ts';
import { Beast } from './beasts.ts';
import { trapGeo, wallGeo } from './fort.ts';
import { barnGeo } from './stores.ts';
import { militaryModels, equipmentModel } from './military.ts';
import { EQUIPMENT, ARSENAL } from '../../../shared/types.ts';
import { civicModels } from './civic.ts';
import { Ram, bakeryGeo, barracksGeo, cottageGeo, farmGeo, gateGeo, hutGeo, millGeo, MOVING, quarryGeo, shaftGeo, smithyGeo, lairGeo, leafGeo } from './strong.ts';
import { defender } from './dachshund.ts';
import { playgroundGeo } from './playground.ts';
import { chestGeo } from './wonders.ts';

/*
 * Every coloured icon of the interface is a small render of a real model, so an icon looks like the thing it stands for,
 * and people wear the chosen skin.
 */
const PX = 128;
type Shot = { parts: { g: THREE.BufferGeometry; at?: [number, number, number] }[]; y: number; r: number; yaw?: number; pitch?: number };
const one = (g: Geo, y: number, r: number, yaw = 0.45, pitch = 0.2): Shot => ({ parts: [{ g: g.build() }], y, r, yaw, pitch });
const ROLES = { king: [2.72, 0.86], knight: [2.72, 0.84], templar: [2.7, 0.9], thief: [2.6, 0.74], witch: [2.86, 1.08], peasant: [2.56, 0.9], archer: [2.62, 0.95], bomber: [2.62, 0.98], spear: [2.72, 0.98] } as const;

function people(s: Skin): Record<string, Shot> {
  const out: Record<string, Shot> = { unknown: { parts: [{ g: cloak(s) }, { g: hood(s), at: [0, 2.12, 0] }], y: 2.38, r: 0.88, yaw: 0.35, pitch: 0.05 } };
  for (const [k, [y, r]] of Object.entries(ROLES)) out[k] = { parts: [{ g: costume(k as keyof typeof ROLES, s) }, { g: off(k as keyof typeof ROLES, s), at: [-0.56, 1.86, 0] as [number, number, number] }, { g: arm(k as keyof typeof ROLES, s, k === 'knight' || k === 'templar' || k === 'peasant' || k === 'spear' ? 'limb' : 'both'), at: [0.56, 1.86, 0] as [number, number, number] }], y, r, yaw: 0.42, pitch: 0.06 };
  return out;
}
function cloud(g: Geo, c: string) { g.lump(0.62, c, -0.45, 0.5, 0, 0.05, 2, 0.85, 0.03).lump(0.8, c, 0.25, 0.66, 0, 0.05, 2, 0.85, 0.03).lump(0.5, c, 0.95, 0.45, 0, 0.05, 2, 0.85, 0.03); }
function things(side: Side): Record<string, Shot> {
  const s = WORN[side], out: Record<string, Shot> = {};
  { const g = new Geo(5); for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.17, z = (i % 3 - 1) * 0.16, L = 1.25 + (i % 2) * 0.16, x = Math.sin(a), y = Math.cos(a); g.box(0.06, 2, 0.06, '#c9a24a', x * 0.35, y * 0.35 - 0.35, z, [0, 0, -a]); for (let k = 0; k < 5; k++) for (const s of [-1, 1]) g.ball(0.12, k % 2 ? '#ffd45a' : '#f2b431', x * (L - 0.45 + k * 0.17) + y * s * 0.09, y * (L - 0.45 + k * 0.17) - x * s * 0.09 - 0.25, z, 0, 1.45); } g.cyl(0.36, 0.36, 0.2, 9, '#8a5a34', 0, -0.52, 0); out.food = one(g, 0, 1.36, 0.15, 0.05); }
  out.wood = { parts: [{ g: logs() }], y: 0.12, r: 0.86, yaw: 0.75, pitch: 0.42 };
  const towerIcon = (level: number): Shot => {
    const { body, light } = shape(side, level);
    body.computeBoundingBox();
    const y = body.boundingBox!.max.y / 2;
    return { parts: [{ g: body }, { g: light }], y, r: y + 1.1, yaw: 0.6, pitch: 0.3 };
  };
  out.tower = towerIcon(1);
  out.up = towerIcon(2);
  { out.wall = { parts: [{ g: wallGeo(side, 1).build() }], y: 1.7, r: 2.75, yaw: 0.95, pitch: 0.28 }; out.trap = { parts: [{ g: trapGeo(side).build() }], y: 0.3, r: 2, yaw: 0.4, pitch: 0.75 }; out.chest = { parts: [{ g: chestGeo(false).build() }, { g: chestGeo(true).build().rotateX(-1.1), at: [0, 0.95, -0.55] }], y: 0.95, r: 1.3, yaw: 0.45, pitch: 0.35 }; }
  { const g = new Geo(2); g.box(3.4, 2.6, 2.4, '#a0a3b0', 0, 1.3, 0); g.box(3.6, 0.4, 2.6, '#7f8393', 0, 0.2, 0); for (const x of [-1, 0, 1]) g.box(0.6, 0.6, 0.5, '#c0c3ce', x * 1.35, 2.9, 1); for (const k of [-1, 1]) { g.cyl(0.85, 0.95, 4, 9, '#8f93a4', k * 2, 2, 0.4); g.cyl(1.05, 0.9, 0.5, 9, '#c0c3ce', k * 2, 4.1, 0.4); g.cone(1.2, 1.7, 9, s.main, k * 2, 5.2, 0.4); g.ball(0.2, '#ffd23f', k * 2, 6.15, 0.4, 1); } g.box(1.5, 2, 0.2, '#4b352e', 0, 1, 1.25); g.box(1.6, 2.4, 1.6, '#8f93a4', 0, 4, -0.4); g.cone(1.5, 2, 4, s.main, 0, 6.2, -0.4, [0, 0.785, 0]); g.ball(0.26, '#ffd23f', 0, 7.3, -0.4, 1); out.fort = one(g, 3.6, 4, 0.35, 0.18); }
  { const g = new Geo(3); g.lump(0.5, '#e8b48c', 0, 0.25, 0.1, 0.05, 1, 0.95); for (let i = 0; i < 4; i++) g.lump(0.17, '#f0c29c', -0.33 + i * 0.22, 0.48, 0.42, 0.04, 1, 1.2); g.lump(0.16, '#f0c29c', 0.42, 0.12, 0.4, 0.04, 1); g.cyl(0.36, 0.4, 0.7, 8, s.main, 0, -0.5, 0); g.cyl(0.46, 0.46, 0.2, 8, s.trim, 0, -0.22, 0); for (let i = 0; i < 7; i++) { const a = -1.3 + i * 0.433; g.cone(0.1, 0.45, 4, i % 2 ? '#ffd23f' : '#ff8a3a', Math.sin(a) * 1, 0.25 + Math.cos(a) * 0.95, 0, [0, 0, -a]); } out.might = one(g, 0.2, 1.22, 0.1, 0.05); }
  { const g = new Geo(4); g.box(0.62, 1, 0.55, '#9a5f34', -0.15, 0.2, 0); g.box(0.62, 0.3, 1.25, '#9a5f34', -0.15, -0.42, 0.3); g.lump(0.33, '#a86c3e', -0.15, -0.35, 0.85, 0.03, 1, 0.8); g.box(0.7, 0.13, 1.45, '#4b352e', -0.15, -0.62, 0.32); g.box(0.75, 0.24, 0.68, '#ffd23f', -0.15, 0.66, 0); for (let i = 0; i < 3; i++) g.box(0.09, 0.24, 0.95 - i * 0.24, i % 2 ? '#dff4ff' : '#ffffff', 0.25, 0.42 - i * 0.26, -0.72 + i * 0.09, [0.35 + i * 0.12, 0, 0]); out.swift = one(g, 0.02, 1.12, 1.15, 0.1); }
  { const g = new Geo(5); g.lump(0.8, '#fff7dc', 0, 0, 0, 0.02, 2, 0.62, 0.02); g.ball(0.38, '#ffb52e', 0, 0, 0.5, 2); g.ball(0.18, '#141225', 0, 0, 0.8, 1); for (let i = 0; i < 9; i++) { const a = -1.4 + i * 0.35; g.cone(0.09, 0.4, 4, '#ffd23f', Math.sin(a) * 1.05, Math.cos(a) * 0.9, 0, [0, 0, -a]); } out.sight = one(g, 0.15, 1.2, 0.08, 0.02); }
  out.gate = { parts: [{ g: gateGeo(side, 1).build() }, { g: leafGeo(1).build() }], y: 3.7, r: 4.4, yaw: 1.1, pitch: 0.25 }; out.barracks = one(barracksGeo(side), 3.1, 5.8, 0.5, 0.35); out.cottage = one(cottageGeo(side), 2.8, 4.4, 0.5, 0.35); out.hut = one(hutGeo(side), 2.1, 4, 0.45, 0.35); out.farm = one(farmGeo(side), 1.3, 5.7, 0.5, 0.5); out.quarry = one(quarryGeo(side), 2, 4.2, 0.4, 0.35); { const g = new Geo(17); g.box(1.25, 0.72, 0.85, '#a8abb8', -0.35, -0.35, 0, [0, 0.2, 0], 0.05); g.box(1, 0.66, 0.8, '#8f93a2', 0.72, -0.38, 0.15, [0, -0.3, 0], 0.05); g.box(1.05, 0.66, 0.8, '#c6c9d4', 0.1, 0.34, 0.05, [0, 0.5, 0], 0.05); out.stone = one(g, 0, 1.3, 0.4, 0.35); }
  if(OPEN){
    for(const name of ARSENAL){
      const shot=one(militaryModels[name](side),3.1,name==='engineer'?6.65:5.09,.34,.41);
      for(const m of MOVING[name]??[]) shot.parts.push({g:m.geo(side).build().rotateY(m.turn),at:m.at});
      out[name]=shot;
    }
    for(const kit of EQUIPMENT)out[kit]=one(equipmentModel(kit,side),0,1.14,.28,.2);
  }
  if (OPEN) for(const [name,make] of Object.entries(civicModels)) {
    const shot = one(make(side),name==='inn'||name==='brewery'?3.5:2,7.15,.42,.49);
    for(const m of MOVING[name] ?? []) shot.parts.push({g:m.geo(side).build(),at:m.at});
    out[name]=shot;
  }
  out.mill = { parts: [{ g: millGeo(side).build() }, { g: MOVING.mill![0].geo(side).build().rotateZ(0.5), at: MOVING.mill![0].at }], y: 4.3, r: 5, yaw: 0.45, pitch: 0.25 }; out.bakery = one(bakeryGeo(side), 3, 4.9, 0.3, 0.35);
  { const add = (k: 'shaft' | 'smithy', body: Geo, turn: number[]): Shot['parts'] => [{ g: body.build() }, ...MOVING[k]!.filter((_, i) => turn.includes(i)).map((m) => ({ g: m.geo(side).build().rotateY(m.turn), at: m.at }))]; out.shaft = { parts: add('shaft', shaftGeo(side), [0, 1, 2]), y: 2.9, r: 4.5, yaw: 0.35, pitch: 0.35 }; out.smithy = { parts: add('smithy', smithyGeo(side), [0, 1, 4, 5, 6, 7]), y: 3.2, r: 5, yaw: 0.3, pitch: 0.35 }; }
  { const g = new Geo(21); for (const [x, y, z, q, c] of [[-0.5, -0.35, 0, 0.62, '#a4553a'], [0.52, -0.38, 0.05, 0.6, '#8a4632'], [0.02, 0.35, 0, 0.58, '#b8694a'], [0.05, -0.45, 0.6, 0.4, '#6f6a78']] as const) g.lump(q, c, x, y, z, 0.2, 1, 0.88, 0.05); for (const [x, y, z, t] of [[-0.45, -0.1, 0.55, 0], [-0.75, -0.4, 0.45, 0.5], [0.5, -0.15, 0.55, 0.3], [0.78, -0.45, 0.45, -0.4], [0.1, 0.5, 0.52, 0], [-0.15, 0.75, 0.3, 0.6], [0.1, -0.3, 0.95, 0.2]]) g.box(0.24, 0.15, 0.12, '#eef0f8', x, y, z, [0.2, t, 0.5], 0.02); out.iron = one(g, 0, 1.2, 0.2, 0.3); }
  { const g = new Geo(22); for (const k of [-1, 1]) { const q = [0, 0, k * 0.62] as [number, number, number], s1 = -Math.sin(q[2]), c1 = Math.cos(q[2]), put = (w: number, h: number, d: number, col: string, y: number) => g.box(w, h, d, col, s1 * y, c1 * y, k * 0.09, q); put(0.24, 1.7, 0.08, '#dfe5f2', 0.32); put(0.08, 1.6, 0.11, '#ffffff', 0.3); put(0.66, 0.15, 0.18, '#e0a92e', -0.58); put(0.14, 0.4, 0.15, '#6f4c34', -0.82); g.ball(0.13, '#ffcf4d', s1 * -1.05, c1 * -1.05, k * 0.09, 1); g.cone(0.12, 0.26, 4, '#dfe5f2', s1 * 1.28, c1 * 1.28, k * 0.09, q); } g.cyl(0.52, 0.52, 0.16, 14, s.trim, 0, -0.05, 0.3, [Math.PI / 2, 0, 0]); g.cyl(0.42, 0.42, 0.2, 14, s.main, 0, -0.05, 0.32, [Math.PI / 2, 0, 0]); g.ball(0.16, '#ffcf4d', 0, -0.05, 0.42, 1); out.arms = one(g, 0.05, 1.32, 0.12, 0.08); }
  { const g = new Geo(18); g.loft([[0, -1, 0, 0.72], [0, -0.2, 0, 0.92], [0, 0.55, 0, 0.6], [0, 0.72, 0, 0.36], [0, 1, 0, 0.56]], 10, '#f6f1e6', undefined, 0.03); g.cyl(0.42, 0.42, 0.14, 10, '#a0713f', 0, 0.7, 0); g.box(0.62, 0.5, 0.1, '#d8b36a', 0, -0.25, 0.86); out.flour = one(g, 0, 1.2, 0.3, 0.15); }
  { const g = new Geo(19); g.lump(0.95, '#c97f35', 0, -0.1, 0, 0.04, 2, 0.62, 0.03); g.lump(0.84, '#dd9a4a', 0, 0.06, 0.05, 0.03, 2, 0.58, 0.03); for (const x of [-0.4, 0, 0.4]) g.box(0.12, 0.08, 0.85, '#f6dca6', x, 0.55 - Math.abs(x) * 0.22, 0.12, [0, 0.5, 0]); out.bread = one(g, 0.05, 1.12, 0.3, 0.5); }
  { const g = new Geo(20); g.box(1.5, 1.55, 0.08, '#f3e4bf', 0, 0, 0); for (const y of [-0.85, 0.85]) { g.cyl(0.2, 0.2, 1.62, 10, '#e2cd9a', 0, y, 0.04, [0, 0, Math.PI / 2]); for (const x of [-0.95, 0.95]) g.ball(0.17, '#8a5a34', x, y, 0.04, 1); } for (let i = 0; i < 3; i++) g.box(1.05 - (i === 2 ? 0.45 : 0), 0.09, 0.04, '#8b7658', i === 2 ? -0.22 : 0, 0.42 - i * 0.28, 0.06); g.cyl(0.29, 0.29, 0.12, 12, '#c8402f', 0.42, -0.4, 0.08, [Math.PI / 2, 0, 0]); g.cyl(0.17, 0.17, 0.05, 8, '#e06a55', 0.42, -0.4, 0.15, [Math.PI / 2, 0, 0]); out.scroll = one(g, 0, 1.22, 0.2, 0.05); }
  out.house = one(barnGeo(side), 3.6, 4.9, 0.5, 0.3); out.lair = one(lairGeo('#b8aca4'), 1.8, 4.6, 0.3, 0.3);
  for (const role of ['ram','catapult'] as const) { const b = new Ram(side,role), parts: Shot['parts'] = []; b.root.updateMatrixWorld(true); b.root.traverse((o) => { const g = o.userData.geo as THREE.BufferGeometry | undefined; if (g) parts.push({ g: g.clone().applyMatrix4(o.matrixWorld) }); }); out[role] = { parts, y: 2.1, r: 3.5, yaw: 0.75, pitch: 0.22 }; }
  { const b = new Rider(side, side === 0 ? 1 : side), parts: Shot['parts'] = []; b.man.look = 0; for (let i = 0; i < 40; i++) b.update(0.03); b.root.position.set(0, 0, 0); b.root.rotation.set(0, 0, 0); b.root.updateMatrixWorld(true); b.root.traverseVisible((o) => { const g = o.userData.geo as THREE.BufferGeometry | undefined; if (g) parts.push({ g: g.clone().applyMatrix4(o.matrixWorld) }); }); out.rider = { parts, y: 3.75, r: 2.2, yaw: 0.75, pitch: 0.1 }; }
  { const g = new Geo(16); g.cyl(0.09, 0.11, 2.3, 7, '#8a5f3c', 0, 0, 0, [0, 0, -0.7]); g.box(1.15, 0.55, 0.5, '#9aa2b4', 0.72, 0.86, 0, [0, 0, -0.7]); g.box(0.2, 0.6, 0.56, '#c3c9d8', 1.14, 0.5, 0, [0, 0, -0.7]); g.box(0.2, 0.6, 0.56, '#c3c9d8', 0.3, 1.2, 0, [0, 0, -0.7]); for (const [x, y, q] of [[-0.9, 0.75, 0.24], [-0.45, 1.05, 0.16], [-1.05, 0.25, 0.15]] as const) g.lump(q, '#a89d98', x, y, 0.1, 0.2, 0); out.raze = one(g, 0.15, 1.35, 0.2, 0.05); }
  for (const k of ['wolf', 'troll'] as const) { const b = new Beast(k, { x: 0, z: 0 }); b.root.updateMatrixWorld(true); const parts: Shot['parts'] = []; b.root.traverse((o) => { const g = o.userData.geo as THREE.BufferGeometry | undefined; if (g) parts.push({ g: g.clone().applyMatrix4(o.matrixWorld) }); }); out[k] = k === 'wolf' ? { parts, y: 1.75, r: 1.35, yaw: 0.55, pitch: 0.1 } : { parts, y: 4.6, r: 2.7, yaw: 0.35, pitch: 0.08 }; }
  out.playground = one(playgroundGeo(side), 1.1, 4.6, 0.42, 0.55);
  { const b = defender(side, 0), parts: Shot['parts'] = []; b.update(0); b.root.scale.setScalar(1); b.root.updateMatrixWorld(true); b.root.traverse((o) => { const g = o.userData.geo as THREE.BufferGeometry | undefined; if (g) parts.push({ g: g.clone().applyMatrix4(o.matrixWorld) }); }); out.dog = { parts, y: 0.82, r: 0.86, yaw: 0.62, pitch: 0.1 }; }
  { const g = new Geo(6); g.cyl(1, 1, 0.16, 6, s.trim, 0, 0, 0, [Math.PI / 2, 0, 0]); g.cone(1, 0.95, 6, s.trim, 0, -0.98, 0, [Math.PI, 0, 0]); g.cyl(0.84, 0.84, 0.24, 6, s.main, 0, 0.02, 0.02, [Math.PI / 2, 0, 0]); g.cyl(0.46, 0.42, 0.22, 10, '#ffcf4d', 0, -0.12, 0.3); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; g.cone(0.13, 0.42, 4, '#ffdf7a', Math.sin(a) * 0.42, 0.14, 0.3 + Math.cos(a) * 0.42); } out.shield = one(g, -0.2, 1.22, 0.25, 0.1); }
  { const g = new Geo(7); for (const [x, y, z] of [[-0.45, 0, 0.75], [0.35, 0, 0.1], [-0.35, 0, -0.65]]) { g.box(0.42, 0.12, 0.6, '#ffc93c', x, y, z); g.ball(0.21, '#ffd95e', x, y, z + 0.33, 1, 0.35); g.ball(0.19, '#ffb928', x, y, z - 0.33, 1, 0.4); } g.cyl(0.42, 0.38, 0.24, 10, '#ffcf4d', 0.5, 1.12, -0.5); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; g.cone(0.11, 0.36, 4, '#ffe48c', 0.5 + Math.sin(a) * 0.4, 1.38, -0.5 + Math.cos(a) * 0.4); } out.crown = one(g, 0.45, 1.3, 0.35, 0.7); }
  { const g = new Geo(8); g.ball(0.62, '#ffd23f', 0, 0, 0, 2, 1, 0.03); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; g.cone(0.17, 0.5, 4, '#ffb020', Math.sin(a) * 0.98, Math.cos(a) * 0.98, 0, [0, 0, -a]); } out.sun = one(g, 0, 1.3, 0, 0); }
  { const g = new Geo(9); cloud(g, '#dbe6f2'); for (let i = 0; i < 5; i++) g.cone(0.13, 0.5, 5, '#4aa8ff', -0.6 + i * 0.36, -0.42 - (i % 2) * 0.28, 0.2); out.rain = one(g, 0.2, 1.22, 0, 0.05); }
  { const g = new Geo(10); cloud(g, '#8f9bb0'); g.tri([0.35, 0, 0.7], [-0.25, -0.62, 0.7], [0.15, -0.55, 0.7], '#ffd23f'); g.tri([0.1, -0.42, 0.72], [0.5, -0.5, 0.72], [-0.1, -1.15, 0.72], '#ffd23f'); g.tri([0.15, -0.55, 0.7], [-0.25, -0.62, 0.7], [0.35, 0, 0.7], '#ffd23f'); g.tri([-0.1, -1.15, 0.72], [0.5, -0.5, 0.72], [0.1, -0.42, 0.72], '#ffd23f'); out.storm = one(g, 0.12, 1.24, 0, 0.05); }
  { const g = new Geo(11); for (let i = 0; i < 4; i++) g.box(1.9 - (i % 2) * 0.5, 0.24, 0.24, i % 2 ? '#a9bccd' : '#e2ebf3', (i % 2 ? -0.2 : 0.12), 0.66 - i * 0.44, 0); out.fog = one(g, 0, 1.25, 0.2, 0.05); }
  { const g = new Geo(12); g.box(0.12, 2.4, 0.12, '#7a553c', -0.7, 0, 0); g.ball(0.16, '#ffcf4d', -0.7, 1.26, 0, 1); for (let i = 0; i < 4; i++) g.box(0.4, 0.95 - i * 0.03, 0.09, '#f4efe4', -0.42 + i * 0.39, 0.62 + Math.sin(i * 1.2) * 0.07, Math.sin(i * 1.3) * 0.12, [0, Math.cos(i * 1.3) * 0.3, 0]); out.flag = one(g, 0.05, 1.3, 0.15, 0.05); }
  { const g = new Geo(13); for (const k of [-1, 1]) g.at(0, 0, k * 0.08, 0, () => { g.box(0.24, 1.9, 0.07, '#e4ebf6', k * 0.12, 0.25, 0, [0, 0, k * 0.72]); g.box(0.62, 0.14, 0.16, '#e0a92e', k * -0.5, -0.48, 0, [0, 0, k * 0.72]); g.box(0.14, 0.42, 0.14, '#6f4c34', k * -0.68, -0.68, 0, [0, 0, k * 0.72]); }); out.fight = one(g, 0.1, 1.12, 0, 0.05); }
  { const g = new Geo(14); g.lump(0.95, '#f7f4ec', 0, 0, 0, 0.02, 2, 0.62, 0.02); g.ball(0.42, '#3a86d8', 0, 0, 0.62, 2, 1, 0.03); g.ball(0.2, '#141225', 0, 0, 0.95, 1); g.ball(0.08, '#ffffff', 0.12, 0.13, 1.1, 1); out.eye = one(g, 0, 1.08, 0.1, 0.02); }
  return out;
}

let kit: { scene: THREE.Scene; cam: THREE.OrthographicCamera; rt: THREE.WebGLRenderTarget; mat: THREE.Material } | null = null;
function shoot(r: THREE.WebGLRenderer, q: Shot): string {
  if (!kit) {
    const scene = new THREE.Scene(), key = new THREE.DirectionalLight('#fff2dc', 3), fill = new THREE.DirectionalLight('#a9c4ff', 1.1); key.position.set(3, 5, 6); fill.position.set(-5, 1, 3); scene.add(new THREE.HemisphereLight('#ffffff', '#8a80a8', 2), key, fill);
    kit = { scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80), rt: new THREE.WebGLRenderTarget(PX, PX, { samples: 4 }), mat: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }) };
  }
  for (const { g } of q.parts) { const c = g.attributes.color?.array; if (c) for (let i = 0; i < c.length; i += 3) if (Math.max(c[i], c[i + 1]) > 1.7) { c[i] /= 5; c[i + 1] /= 5; c[i + 2] /= 5; } } // windows, see `Geo.shine`
  const { scene, cam, rt, mat } = kit, ms = q.parts.map(({ g, at }) => { const m = new THREE.Mesh(g, mat); if (at) m.position.set(...at); scene.add(m); return m; }), yaw = q.yaw ?? 0.45, pitch = q.pitch ?? 0.1;
  cam.left = cam.bottom = -q.r; cam.right = cam.top = q.r; cam.position.set(Math.sin(yaw) * Math.cos(pitch) * 30, q.y + Math.sin(pitch) * 30, Math.cos(yaw) * Math.cos(pitch) * 30); cam.lookAt(0, q.y, 0); cam.updateProjectionMatrix();
  const was = r.getRenderTarget(), old = new THREE.Color(), alpha = r.getClearAlpha(); r.getClearColor(old); r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(scene, cam);
  const px = new Uint8Array(PX * PX * 4); r.readRenderTargetPixels(rt, 0, 0, PX, PX, px); r.setRenderTarget(was); r.setClearColor(old, alpha); for (const m of ms) { scene.remove(m); m.geometry.dispose(); }
  const a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = a.height = b.width = b.height = PX; const x = a.getContext('2d')!, im = x.createImageData(PX, PX);
  for (let j = 0; j < PX; j++) for (let i = 0; i < PX; i++) { const f = ((PX - 1 - j) * PX + i) * 4, t = (j * PX + i) * 4, al = px[f + 3]; for (let k = 0; k < 3; k++) im.data[t + k] = Math.min(255, 262 * (px[f + k] / Math.max(1, al)) ** 0.4545); im.data[t + 3] = al; }
  x.putImageData(im, 0, 0);
  // A dark rim keeps the picture readable on any background.
  const y = b.getContext('2d')!; for (let i = 0; i < 16; i++) y.drawImage(a, Math.cos(i * 0.3927) * 4.5, Math.sin(i * 0.3927) * 4.5); y.globalCompositeOperation = 'source-in'; y.fillStyle = '#17112b'; y.fillRect(0, 0, PX, PX); y.globalCompositeOperation = 'source-over'; y.drawImage(a, 0, 0); return b.toDataURL('image/png');
}
const made = new Map<string, string>(); let sheet: HTMLStyleElement | null = null;
/** Draws the icons for both sides. `mine` is the side that the plain classes refer to. */
export function drawIcons(r: THREE.WebGLRenderer, mine: Side) {
  const css: string[] = [], rule = (sel: string, k: string, url: string) => css.push(`${sel}.ic.${k}{background-image:url(${url})}`), get = (key: string, q: () => Shot) => { let u = made.get(key); if (!u) made.set(key, (u = shoot(r, q()))); return u; };
  for (const side of WORN.keys()) { if (WORN[side] === PLAIN) continue; const s = WORN[side], all = people(s); for (const k of Object.keys(all)) { const u = get(`${s.name}${k}`, () => all[k]); if (side === mine) rule('', k, u); if (side === mine) rule('.ours ', k, u); rule(`.${CORNER[side]} `, k, u); } }
  const s = WORN[mine], t = things(mine); for (const k of Object.keys(t)) rule('', k, get(['tower', 'up', 'shield', 'wall', 'trap', 'fort', 'might', 'gate', 'barracks', 'cottage', 'ram', 'catapult', 'hut', 'farm', 'quarry', 'mill', 'bakery', 'playground', 'dog', 'orchard','hopyard','brewery','inn','market',...ARSENAL,...EQUIPMENT,'shaft', 'smithy', 'rider', 'arms'].includes(k) ? `${OPEN}/${mine}/${s.name}${k}` : k, () => t[k])); for (const side of WORN.keys()) if (side !== mine && WORN[side] !== PLAIN) { let all: Record<string, Shot> | null = null; for (const k of ['tower', 'rider', 'dog']) rule(`.${CORNER[side]} `, k, get(`${OPEN}/${side}/${WORN[side].name}${k}`, () => (all ??= things(side as Side))[k])); }
  if (!sheet) document.head.append((sheet = document.createElement('style'))); sheet.textContent = css.join('\n');
}
