import * as THREE from 'three';
import { OPEN } from '../../../shared/map.ts';
import type { Side } from '../../../shared/types.ts';
import { PLAIN, type Skin } from '../skins.ts';
import { cloak, costume, arm, hood, off } from './figure.ts';
import { CORNER, Geo, WORN } from './geo.ts';
import { Beast } from './beasts.ts';
import { storeGeo, storeRoof } from './stores.ts';
import { lairGeo } from './strong.ts';
import { chestGeo } from './wonders.ts';

/*
 * The hoods and the beasts, signs and weather of the hooded mode are small renders of real models, and people wear the chosen skin.
 * All other icons are drawn in `glyphs.ts`.
 */
const PX = 128;
type Shot = { parts: { g: THREE.BufferGeometry; at?: [number, number, number] }[]; y: number; r: number; yaw?: number; pitch?: number };
const one = (g: Geo, y: number, r: number, yaw = 0.45, pitch = 0.2): Shot => ({ parts: [{ g: g.build() }], y, r, yaw, pitch });
const ROLES = { thief: [2.6, 0.74], witch: [2.86, 1.08] } as const;

function people(s: Skin): Record<string, Shot> {
  const out: Record<string, Shot> = { unknown: { parts: [{ g: cloak(s) }, { g: hood(s), at: [0, 2.12, 0] }], y: 2.38, r: 0.88, yaw: 0.35, pitch: 0.05 } };
  for (const [k, [y, r]] of Object.entries(ROLES)) out[k] = { parts: [{ g: costume(k as keyof typeof ROLES, s) }, { g: off(k as keyof typeof ROLES, s), at: [-0.56, 1.86, 0] as [number, number, number] }, { g: arm(k as keyof typeof ROLES, s, k === 'knight' || k === 'templar' || k === 'peasant' || k === 'spear' ? 'limb' : 'both'), at: [0.56, 1.86, 0] as [number, number, number] }], y, r, yaw: 0.42, pitch: 0.06 };
  return out;
}
function cloud(g: Geo, c: string) { g.lump(0.62, c, -0.45, 0.5, 0, 0.05, 2, 0.85, 0.03).lump(0.8, c, 0.25, 0.66, 0, 0.05, 2, 0.85, 0.03).lump(0.5, c, 0.95, 0.45, 0, 0.05, 2, 0.85, 0.03); }
function things(side: Side): Record<string, Shot> {
  const s = WORN[side], out: Record<string, Shot> = {};
  out.chest = { parts: [{ g: chestGeo(false).build() }, { g: chestGeo(true).build().rotateX(-1.1), at: [0, 0.95, -0.55] }], y: 0.95, r: 1.3, yaw: 0.45, pitch: 0.35 };
  { const g = new Geo(3); g.lump(0.5, '#e8b48c', 0, 0.25, 0.1, 0.05, 1, 0.95); for (let i = 0; i < 4; i++) g.lump(0.17, '#f0c29c', -0.33 + i * 0.22, 0.48, 0.42, 0.04, 1, 1.2); g.lump(0.16, '#f0c29c', 0.42, 0.12, 0.4, 0.04, 1); g.cyl(0.36, 0.4, 0.7, 8, s.main, 0, -0.5, 0); g.cyl(0.46, 0.46, 0.2, 8, s.trim, 0, -0.22, 0); for (let i = 0; i < 7; i++) { const a = -1.3 + i * 0.433; g.cone(0.1, 0.45, 4, i % 2 ? '#ffd23f' : '#ff8a3a', Math.sin(a) * 1, 0.25 + Math.cos(a) * 0.95, 0, [0, 0, -a]); } out.might = one(g, 0.2, 1.22, 0.1, 0.05); }
  { const g = new Geo(4); g.box(0.62, 1, 0.55, '#9a5f34', -0.15, 0.2, 0); g.box(0.62, 0.3, 1.25, '#9a5f34', -0.15, -0.42, 0.3); g.lump(0.33, '#a86c3e', -0.15, -0.35, 0.85, 0.03, 1, 0.8); g.box(0.7, 0.13, 1.45, '#4b352e', -0.15, -0.62, 0.32); g.box(0.75, 0.24, 0.68, '#ffd23f', -0.15, 0.66, 0); for (let i = 0; i < 3; i++) g.box(0.09, 0.24, 0.95 - i * 0.24, i % 2 ? '#dff4ff' : '#ffffff', 0.25, 0.42 - i * 0.26, -0.72 + i * 0.09, [0.35 + i * 0.12, 0, 0]); out.swift = one(g, 0.02, 1.12, 1.15, 0.1); }
  { const g = new Geo(5); g.lump(0.8, '#fff7dc', 0, 0, 0, 0.02, 2, 0.62, 0.02); g.ball(0.38, '#ffb52e', 0, 0, 0.5, 2); g.ball(0.18, '#141225', 0, 0, 0.8, 1); for (let i = 0; i < 9; i++) { const a = -1.4 + i * 0.35; g.cone(0.09, 0.4, 4, '#ffd23f', Math.sin(a) * 1.05, Math.cos(a) * 0.9, 0, [0, 0, -a]); } out.sight = one(g, 0.15, 1.2, 0.08, 0.02); }
  out.house = { parts: [{ g: storeGeo(side, 'depot').build() }, { g: storeRoof(side, 'depot').build() }], y: 2.7, r: 4.9, yaw: 0.5, pitch: 0.3 }; out.lair = one(lairGeo('#b8aca4'), 1.8, 4.6, 0.3, 0.3);
  for (const k of ['wolf', 'troll'] as const) { const b = new Beast(k, { x: 0, z: 0 }); b.root.updateMatrixWorld(true); const parts: Shot['parts'] = []; b.root.traverse((o) => { const g = o.userData.geo as THREE.BufferGeometry | undefined; if (g) parts.push({ g: g.clone().applyMatrix4(o.matrixWorld) }); }); out[k] = k === 'wolf' ? { parts, y: 1.75, r: 1.35, yaw: 0.55, pitch: 0.1 } : { parts, y: 4.6, r: 2.7, yaw: 0.35, pitch: 0.08 }; }
  { const g = new Geo(8); g.ball(0.62, '#ffd23f', 0, 0, 0, 2, 1, 0.03); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; g.cone(0.17, 0.5, 4, '#ffb020', Math.sin(a) * 0.98, Math.cos(a) * 0.98, 0, [0, 0, -a]); } out.sun = one(g, 0, 1.3, 0, 0); }
  { const g = new Geo(9); cloud(g, '#dbe6f2'); for (let i = 0; i < 5; i++) g.cone(0.13, 0.5, 5, '#4aa8ff', -0.6 + i * 0.36, -0.42 - (i % 2) * 0.28, 0.2); out.rain = one(g, 0.2, 1.22, 0, 0.05); }
  { const g = new Geo(10); cloud(g, '#8f9bb0'); g.tri([0.35, 0, 0.7], [-0.25, -0.62, 0.7], [0.15, -0.55, 0.7], '#ffd23f'); g.tri([0.1, -0.42, 0.72], [0.5, -0.5, 0.72], [-0.1, -1.15, 0.72], '#ffd23f'); g.tri([0.15, -0.55, 0.7], [-0.25, -0.62, 0.7], [0.35, 0, 0.7], '#ffd23f'); g.tri([-0.1, -1.15, 0.72], [0.5, -0.5, 0.72], [0.1, -0.42, 0.72], '#ffd23f'); out.storm = one(g, 0.12, 1.24, 0, 0.05); }
  { const g = new Geo(11); for (let i = 0; i < 4; i++) g.box(1.9 - (i % 2) * 0.5, 0.24, 0.24, i % 2 ? '#a9bccd' : '#e2ebf3', (i % 2 ? -0.2 : 0.12), 0.66 - i * 0.44, 0); out.fog = one(g, 0, 1.25, 0.2, 0.05); }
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
  const s = WORN[mine], t = things(mine); for (const k of Object.keys(t)) rule('', k, get(k === 'might' ? `${OPEN}/${mine}/${s.name}${k}` : k, () => t[k])); for (const side of WORN.keys()) if (side !== mine && WORN[side] !== PLAIN) { css.push(`.${CORNER[side]}{--own:${WORN[side].main}}`); }
  css.push(`:root,.ours{--own:${s.main}}`);
  if (!sheet) document.head.append((sheet = document.createElement('style'))); sheet.textContent = css.join('\n');
}
