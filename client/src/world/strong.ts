import { joinedWidth, type FieldStyle } from './fields.ts';
import { militaryMotion } from './military.ts';
import { civicMotion, crate } from './civic.ts';
import * as THREE from 'three';
import { HOMES, HOUSES, PACKS, type Biome, biomeAt } from '../../../shared/map.ts';
import type { Blow, Goods, Mode, Role, Side } from '../../../shared/types.ts';
import { WILD, wildGeo, wildPart } from './beasts.ts';
import { campfire, house, type Built } from './buildings.ts';
import { crowd } from './crowd.ts';
import { gustAt } from './breeze.ts';
import { PLANK_AT, plankGeo } from './playground.ts';
import { C, Geo, WORN, lights, rng, solidMat } from './geo.ts';
import { flag, cloth, door, gable, ivy, furrow, masonry, pane, slit, soil } from './parts.ts';
import { height } from './terrain.ts';
import { LAND } from './theme.ts';

/* Buildings of the stronghold mode. Everything faces +z unless said otherwise. */

/** How high people stand on each building. */
export const WALK = { wall: [3.4, 4.6], gate: [5, 5], tower: [3.6, 4.6] } as const;
/** Walls of the realm are thick enough to walk on: a palisade with a boardwalk, then a stone rampart. */
export function rampartGeo(side: Side, level: number, long = false) {
  const g = new Geo(35 + level), r = rng(8 + level), s = WORN[side];
  // Add modules along the axis instead of stretching crests, posts and stonework.
  const length = long ? 4 * Math.SQRT2 : 4;
  if (level === 0) {
    const wood = ['#714831', '#916045', '#77513a', '#a07953', '#895c3a'];
    const posts = long ? 15 : 10, boards = long ? 13 : 9;
    for (const k of [-1, 1]) for (let i = 0; i < posts; i++) {
      const z = long ? (i - 7) * 0.42 : -1.98 + i * 0.44, h = 3.9 + r() * 0.72, x = k * (0.8 + r() * 0.09);
      const c = wood[Math.floor(r() * wood.length)];
      g.loft([[k * 0.86, -0.1, z, 0.24], [x, h, z, 0.2]], 6, c, undefined, 0.08);
      g.cone(0.2, 0.42, 6, i % 3 ? '#c29b6c' : '#dfb67c', x, h + 0.2, z);
    }
    for (let i = 0; i < boards; i++) g.box(1.5, 0.12, 0.43, i % 2 ? '#a07a50' : '#8f6b47', 0, 3.34, long ? (i - 6) * 0.44 : -1.8 + i * 0.45, undefined, 0.08);
    for (const y of [1, 2.7]) for (const k of [-1, 1]) {
      g.cyl(0.09, 0.09, length + 0.3, 6, C.timberDark, k * 1.1, y, 0, [Math.PI / 2, 0, 0]);
      for (let i = long ? -3 : -2; i <= (long ? 3 : 2); i++) g.box(0.2, 0.32, 0.1, '#c9b07c', k * 1.08, y, i * 0.88, undefined, 0.08);
    }
    for (let i = 0; i < (long ? 8 : 6); i++) for (const k of [-1, 1]) g.lump(0.42, i % 2 ? '#7d6a4c' : '#8a7755', k * 1.05, 0.02, (i - (long ? 3.5 : 2.5)) * 0.72, 0.2, 1, 0.5);
    // Keep the crest centred on both faces, even when the timbers are turned around.
    for (const k of [-1, 1]) g.at(k * 1.12, 1.95, 0, k * Math.PI / 2, () => {
      g.cyl(0.46, 0.46, 0.09, 12, s.trim, 0, 0, 0.06, [Math.PI / 2, 0, 0]);
      g.cyl(0.38, 0.38, 0.12, 12, s.main, 0, 0, 0.07, [Math.PI / 2, 0, 0]);
      g.box(0.7, 0.1, 0.03, s.trim, 0, 0, 0.14, [0, 0, Math.PI / 4]);
      g.ball(0.1, C.gold, 0, 0, 0.15);
    });
  } else {
    const half = length / 2, stones = long ? 7 : 5, first = long ? -2.43 : -1.62;
    const merlons = long ? [-2.4, -1.44, -0.48, 0.48, 1.44, 2.4] : [-1.55, -0.52, 0.52, 1.55];
    g.box(1.9, 4.4, length + 0.1, C.stone, 0, 2.2, 0); for (const k of [-1, 1]) g.at(0, 0, 0, (k * Math.PI) / 2, () => {
      g.quad([-half - 0.1, 0, 1.4], [half + 0.1, 0, 1.4], [half + 0.05, 1.1, 1], [-half - 0.05, 1.1, 1], C.stoneDark); g.box(length + 0.12, 0.16, 0.22, C.stoneLight, 0, 1.14, 0.98); for (let y = 0; y < 7; y++) for (let x = 0; x < stones; x++) if (r() > 0.26) g.box(0.78 - r() * 0.1, 0.36, 0.1, [C.stone, C.stoneLight, '#8a8ea0', C.stoneDark][Math.floor(r() * 4)], first + x * 0.81 + (y % 2) * 0.2 - 0.1, 1.5 + y * 0.42, 0.96, undefined, 0.08);
      for (const x of long ? merlons : [-1.5, -0.5, 0.5, 1.5]) g.box(0.3, 0.4, 0.4, C.stoneDark, x, 4.2, 1.02, [-0.4, 0, 0]); g.box(length + 0.12, 0.95, 0.28, C.stone, 0, 4.95, 1.02); for (const x of merlons) { g.box(0.62, 0.62, 0.36, C.stoneLight, x, 5.65, 1.02, undefined, 0.07); g.box(0.72, 0.1, 0.46, '#b3b5c0', x, 6, 1.02); }
      g.at(0, 4.05, 1.22, 0, () => cloth(g, s, 0.95, 1.9)); if (r() > 0.4) g.at(0, 0, 0, 0, () => ivy(g, r, (r() - 0.5) * 2.4, 0.4, 1.02, 1.6, 2.2)); });
    for (let i = 0; i < stones; i++) for (let k = 0; k < 2; k++) g.box(0.86, 0.12, 0.76, (i + k) % 2 ? '#9a9088' : '#8b837d', -0.44 + k * 0.88, 4.5, first + i * 0.81, undefined, 0.08);
  }
  return g.ground(0.62, 2.2);
}
/** A gate takes the place of one piece of wall, so it lies along z and people pass along x. The door leaf is separate. */
export function gateGeo(side: Side, level: number) {
  const g = new Geo(33 + level), r = rng(3 + level), s = WORN[side], stone = level > 0, main = stone ? C.stone : C.timber, dark = stone ? C.stoneDark : C.timberDark;
  for (const k of [-1, 1]) {
    g.box(1.9, 4.9, 0.8, main, 0, 2.45, k * 1.68); g.box(2.3, 0.7, 1, dark, 0, 0.35, k * 1.68); if (stone) for (let y = 0.95, i = 0; y < 4.6; y += 0.5, i++) for (const f of [-1, 1]) g.box(0.14, 0.42, i % 2 ? 0.76 : 0.5, r() > 0.5 ? C.stoneLight : '#8d90a0', f * 0.98, y, k * 1.68, undefined, 0.08);
    else for (let i = 0; i < 5; i++) for (const f of [-1, 1]) g.cyl(0.2, 0.2, 4.9, 6, ['#8a6343', '#7a553c'][i % 2], f * 0.95, 2.45, k * (1.4 + i * 0.16));
  }
  g.box(2.1, 0.7, 4.2, main, 0, 4.45, 0); g.box(2.4, 0.22, 4.4, stone ? C.stoneLight : '#7d5a45', 0, 4.9, 0);
  for (const f of [-1, 1]) for (let i = 0; i < 4; i++) g.box(0.26, stone ? 0.66 : 0.8, 0.62, stone ? C.stoneLight : '#8a6343', f * 1.05, 5.35, -1.55 + i * 1.03, undefined, 0.07);
  for (const z of [-1.7, 1.7]) for (const f of [-1, 1]) { g.cyl(0.05, 0.06, 1.5, 5, C.timberDark, f * 1.05, 6.4, z); g.tri([f * 1.05, 7.1, z], [f * 1.05, 6.5, z], [f * 1.05, 6.8, z + 0.8], s.main); g.tri([f * 1.05, 6.5, z], [f * 1.05, 7.1, z], [f * 1.05, 6.8, z + 0.8], s.main); }
  for (const f of [-1, 1]) g.at(f * 1.12, 4.35, 0, (f * Math.PI) / 2, () => cloth(g, s, 1.1, 1.5)); return g.ground(0.62, 2.2);
}
export const leafGeo = (level: number) => { const g = new Geo(34); for (let i = 0; i < 7; i++) g.box(0.24, 3.9, 0.36, i % 2 ? '#7a553c' : '#8a6343', 0, 2, -1.14 + i * 0.38, undefined, 0.08); for (const y of [0.7, 2, 3.3]) g.box(0.34, 0.22, 2.7, level ? '#4a4d5a' : C.timberDark, 0, y, 0); for (const y of [0.7, 2, 3.3]) for (const z of [-1, -0.35, 0.35, 1]) g.ball(0.07, '#c3c9d8', 0.2, y, z).ball(0.07, '#c3c9d8', -0.2, y, z); return g; };

/** The house, and with `yard` the fenced ground in front of it where recruits train. */
export function barracksGeo(side: Side, yard = false, land: Biome = 'meadow', academy = false) {
  const g = new Geo(51), r = rng(14), s = WORN[side], W = 9.4, D = 5.4, H = 3.7, Z = yard ? -4.4 : 0;
  g.at(0, 0, Z - 0.4, 0, () => {
    g.box(W + 0.5, 1, D + 0.5, C.stoneDark, 0, 0.4, 0); g.box(W, H, D, C.stone, 0, 0.7 + H / 2, 0); masonry(g, r, W + 0.05, D + 0.05, 1, H + 0.5, 30); g.box(W + 0.2, 0.26, D + 0.2, C.timber, 0, H + 0.65, 0);
    for (const k of [-1, 1]) g.at(0, 0, 0, (k * Math.PI) / 2, () => { g.tri([-D / 2, H + 0.7, W / 2], [D / 2, H + 0.7, W / 2], [0, H + 3.1, W / 2], C.plaster); g.box(0.2, 2.2, 0.16, C.timber, 0, H + 1.7, W / 2 + 0.05); for (const o of [-1, 1]) g.box(0.17, 2.1, 0.15, C.timber, o * 1.1, H + 1.4, W / 2 + 0.05, [0, 0, o * -0.8]); });
    gable(g, r, W / 2, D / 2, H + 0.7, 2.4, [s.roof, s.roof, s.roof], false); g.at(0, 0.55, D / 2 + 0.05, 0, () => door(g, 2, 2.7, '#6a4234')); for (let i = 0; i < 2; i++) g.box(3 + i * 0.4, 0.24, 0.6, C.stoneLight, 0, 0.42 - i * 0.24, D / 2 + 0.6 + i * 0.5);
    for (const x of [-3.3, 3.3]) { g.at(0, 0, 0, 0, () => slit(g, g, x, 2.7, D / 2 + 0.02, 0.7, 1.2)); g.at(0, 0, 0, Math.PI, () => slit(g, g, x, 2.7, D / 2 + 0.02, 0.7, 1.2)); } g.at(0, H + 2.15, D / 2 + 0.55, 0, () => { g.cyl(1.02, 1.02, 0.16, 14, s.trim, 0, 0, 0.06, [Math.PI / 2, 0, 0]); g.cyl(0.88, 0.88, 0.2, 14, s.main, 0, 0, 0.08, [Math.PI / 2, 0, 0]); for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6;
        const edge = (d: number) => [.86 * Math.cos(d), .86 * Math.sin(d), .19];
        g.tri([0,0,.19], edge(a), edge(a + Math.PI/6), i%6 < 3 ? s.cloak : s.main, i%2 ? 1 : .86);
      }
      g.cyl(.28,.28,.14,10,C.timberDark,0,0,.23,[Math.PI/2,0,0]);
      g.ball(.22,C.gold,0,0,.31); for (const k of [-1, 1]) { g.box(0.17, 2.7, 0.08, '#d9deea', 0, 0.15, 0.02 - k * 0.05, [0, 0, k * 0.8]); g.box(0.62, 0.13, 0.13, C.gold, k * 0.74, -0.62, 0, [0, 0, k * 0.8]); } }); for (const x of [-1.75, 1.75]) g.at(x, 4.1, D / 2 + 0.12, 0, () => cloth(g, s, 1, 1.9)); g.at(W / 2 + 0.05, 3.6, 0, Math.PI / 2, () => cloth(g, s, 1.3, 1.9));
  });
  g.at(-3.5, 0, Z + 3.35, 0, () => { for (const x of [-1.1, 1.1]) g.box(0.15, 1.3, 0.15, C.timberDark, x, 0.65, 0); g.box(2.5, 0.12, 0.12, C.timber, 0, 1.15, 0); for (let i = 0; i < 6; i++) { g.cyl(0.04, 0.04, 2.4, 5, '#8a6b4c', -0.95 + i * 0.38, 1.15, 0.16, [-0.13, 0, 0]); g.cone(0.09, 0.36, 4, '#d3d9e6', -0.95 + i * 0.38, 2.45, 0, [-0.13, 0, 0]); } });
  g.at(3.1, 0, Z + 3.3, 0.1, () => { for (let i = 0; i < 3; i++) { g.cyl(0.5, 0.5, 0.1, 12, i % 2 ? s.trim : s.main, i * 0.72 - 0.7, 0.55, 0, [Math.PI / 2 - 0.3, 0, 0]); g.ball(0.12, C.gold, i * 0.72 - 0.7, 0.57, 0.1); } }); g.cyl(0.06, 0.09, 5.4, 6, C.timberDark, 5.5, 2.7, Z + 3.4); g.ball(0.13, C.gold, 5.5, 5.46, Z + 3.4); g.ground(0.62, 2.6); if (!yard) return g;
  if (academy) {
    // Timber bell tower straddling the ridge, with an open belfry and a copper spire.
    g.at(0,0,Z-.4,0,()=>{
      g.box(3.1,2.4,3.1,C.stone,0,6.12,0);
      for(const y of [6.94,7.3,8.94])g.box(3.46,.17,3.46,C.timberDark,0,y,0);
      for(let j=0;j<7;j++)g.box(.46,.13,3.26,j%2?'#875339':'#926744',(j-3)*.466,7.4,0);
      for(const x of [-1.4,1.4])for(const z of [-1.4,1.4])g.box(.23,1.65,.23,C.timberDark,x,8.1,z);
      for(let i=0;i<4;i++)g.at(0,0,0,i*Math.PI/2,()=>{
        for(const k of [-1,1])g.box(.16,1.05,.15,C.timber,k*1.07,8.55,1.4,[0,0,k*.78]);
        g.box(3.25,.17,.16,s.main,0,7.13,1.54);
        for(const x of [-1.4,0,1.4])g.ball(.08,s.trim,x,7.13,1.64);
        g.box(3.06,.1,.11,C.timberDark,0,7.74,1.4);
        for(const x of [-.98,-.49,0,.49,.98])g.box(.08,.38,.08,C.timber, x,7.57,1.4);
      });
      // Each shingle tapers towards the flagstaff. Shadow under the eaves and between rows.
      g.cyl(.16,2.77,2.39,4,s.dark,0,10.15,0,[0,Math.PI/4,0]);
      for(let side=0;side<4;side++)g.at(0,0,0,side*Math.PI/2,()=>{
        g.box(4.05,.14,.12,C.timberDark,0,8.97,1.97);
        for(let i=0;i<8;i++){
          const bottom=2.06-.24*i,top=bottom-.28,y=9.02+i*.3,n=10-i;
          for(let j=0;j<n;j++){
            const l=j*2/n-1,r=l+2/n;
            const a=[l*bottom,y,bottom],b=[r*bottom-.012,y,bottom];
            g.quad(a,b,[r*top-.012,y+.31,top],[l*top,y+.31,top],s.roof,.86+.18*Math.cos(23*j+i)+.036*i);
            g.quad([a[0],y-.084,bottom],[b[0],y-.084,bottom],b,a,s.dark);
          }
        }
        g.loft([[2.04,9,2.04,.092],[.14,11.44,.14,.057]],6,s.dark);
        g.ball(.107,C.gold,2.04,9,2.04);
      });
      g.cyl(.13,.41,.26,8,C.gold,0,11.41,0);
      g.at(0,11.3,0,0,()=>flag(g,2.3,s.main,s.trim,2.35));
    });
    for(const k of [-1,1])g.at(k*5.55,0,7.5,-k*.4,()=>{
      g.cyl(.07,.12,3.95,7,C.timberDark,0,2,0);
      g.ball(.15,C.gold,0,4.05,0);
      g.box(1.55,.09,.09,C.gold,0,3.66,0);
      g.at(0,3.62,.12,0,()=>cloth(g,s,1.25,2.06));
    });
  }
  // Trodden sand, with a low rail around it and a way in at the front.
  g.at(0, 0, 3.2, 0, () => soil(g, r, 11.6, 9.4, ['#b3946a', '#bd9e73', '#a98a62', '#b89a70'], LAND[land].ground, 0.16));
  const post = (x: number, z: number) => { g.box(0.2, 1.05, 0.2, C.timberDark, x, 0.55, z, [0, r() * 0.3, 0]); g.box(0.27, 0.09, 0.27, C.timber, x, 1.1, z); }, rail = (x0: number, z0: number, x1: number, z1: number) => g.box(Math.hypot(x1 - x0, z1 - z0), 0.11, 0.09, r() > 0.5 ? '#9a744c' : '#8f6b47', (x0 + x1) / 2, 0.82, (z0 + z1) / 2, [0, Math.atan2(z0 - z1, x1 - x0), 0]);
  for (const k of [-1, 1]) { const zs = [0.4, 2.8, 5.2, 7.6]; zs.forEach((z, i) => { post(k * 5.7, z); if (i) rail(k * 5.7, zs[i - 1], k * 5.7, z); }); for (const x of [3.6, 1.5]) post(k * x, 7.6); rail(k * 5.7, 7.6, k * 3.6, 7.6); rail(k * 3.6, 7.6, k * 1.5, 7.6); g.at(k * 1.5, 0, 7.6, 0, () => { g.cyl(0.04, 0.05, 1.6, 5, C.timberDark, 0, 1.7, 0); g.tri([0, 2.45, 0.02], [0, 1.9, 0.02], [k * 0.75, 2.17, 0.02], s.main); g.tri([0, 1.9, 0], [0, 2.45, 0], [k * 0.75, 2.17, 0], s.main); }); }
  // The butt for the archers: a round of straw on a stand.
  g.at(4, 0, 0.55, 0, () => { for (const k of [-1, 1]) g.box(0.13, 2.1, 0.13, C.timberDark, k * 0.5, 1, -0.2, [0.12, 0, k * 0.12]); g.box(0.12, 1.9, 0.12, C.timberDark, 0, 0.9, -0.75, [-0.5, 0, 0]); g.cyl(0.95, 0.95, 0.34, 14, '#d2b06a', 0, 1.55, 0, [Math.PI / 2, 0, 0]); for (const [q, c] of [[0.78, '#f1e8d2'], [0.56, s.main], [0.34, '#f1e8d2'], [0.16, '#c8463a']] as const) g.cyl(q, q, 0.03, 14, c, 0, 1.55, 0.19 + (0.8 - q) * 0.03, [Math.PI / 2, 0, 0]); });
  g.cyl(0.32, 0.27, 0.6, 9, '#8f6b47', 5.1, 0.4, 6.4); for (let i = 0; i < 6; i++) g.box(0.03, 0.8, 0.03, '#d2b184', 5.1 + Math.cos(i) * 0.15, 0.95, 6.4 + Math.sin(i) * 0.15, [Math.sin(i) * 0.15, 0, Math.cos(i) * 0.15]); return g;
}
/** Homes differ in walls, roofs, size and in what stands in the yard. */
/** Tops of the chimneys, one for each look of a cottage. */
export const CHIMNEY: [number, number, number][] = [
  [1.11, 6.4, -1.6], [-2.02, 9.8, 0.06], [1.2, 7.3, -1.92],
  [-1.9, 6.72, -0.22], [0.81, 7.42, -1.6], [-2.08, 9.5, -2.12],
];
export const KINDS = { cottage: 6, hut: 2 } as const;
const cottages = [
    { w: 2.75, d: 2.1, top: 3.5, wall: '#cbc2b4', roof: ['#b0905e', '#a88858', '#9c7e50'], thatch: true, stone: false }, { w: 2.7, d: 2, top: 6.6, wall: '#d6c39c', roof: ['#8f5a48', '#9c6552', '#824f40'], thatch: false, stone: false },
    { w: 2.9, d: 1.9, top: 4.4, wall: C.stone, roof: ['#667086', '#5b6478', '#707a90'], thatch: false, stone: true }, { w: 2.5, d: 2.25, top: 3.6, wall: '#b9c0ae', roof: ['#a07a4a', '#937043', '#ad8653'], thatch: true, stone: false }, { w: 2.2, d: 2.1, top: 4.3, wall: '#d9cdbd', roof: ['#6f7d5a', '#7a8963', '#647150'], thatch: false, stone: false },
    { w: 2.8, d: 2.2, top: 6.6, wall: '#e1d5bc', roof: ['#53677a', '#637789', '#485969'], thatch: false, stone: false }];
export function cottageGeo(side: Side, v = 0, raised = false) {
  const g = new Geo(52 + v * 7), r = rng(15 + v * 31), s = WORN[side], q = cottages[v], { w, d } = q, top=q.top+(raised?2.45:0), rise = q.thatch ? 2.1 : 1.8;
  g.at(-0.4, 0, -0.9, 0, () => {
    const walls = g.pos.length;
    g.box(w * 2 + 0.4, 0.9, d * 2 + 0.4, C.stoneDark, 0, 0.35, 0); g.box(w * 2, top - 0.6, d * 2, q.wall, 0, 0.65 + (top - 0.6) / 2, 0, undefined, 0.02); if (q.stone) masonry(g, r, w * 2 + 0.05, d * 2 + 0.05, 0.9, top, 26); const beam = top - 0.7;
    for (const k of [-1, 1]) { g.at(0, 0, 0, (k * Math.PI) / 2, () => { g.tri([-d, top, w], [d, top, w], [0, top + rise, w], q.stone ? C.stoneLight : q.wall); if (!q.stone) for (const o of [-1, 0, 1]) g.box(0.18, beam, 0.14, C.timber, o * (d - 0.1), 0.7 + beam / 2, w + 0.04); g.box(d * 2, 0.22, 0.18, C.timber, 0, top, w + 0.04); }); g.at(0, 0, 0, k > 0 ? 0 : Math.PI, () => { if (!q.stone) for (const o of [-1, -0.15, 1]) g.box(0.18, beam, 0.14, C.timber, o * (w - 0.1), 0.7 + beam / 2, d + 0.04); g.box(w * 2, 0.22, 0.18, C.timber, 0, top - 0.06, d + 0.04); if (top > 4) g.box(w * 2, 0.2, 0.18, C.timber, 0, 2.75, d + 0.05); }); }
    g.underLedge(walls, top, 1.25, 0.44);
    gable(g, r, w, d, top, rise, q.roof, q.thatch); const dx = v % 2 ? w * 0.5 : -w * 0.56; g.at(dx, 0.6, d + 0.05, 0, () => door(g, 1.1, 2.1, s.cloak)); g.at(-dx * 0.8, top > 4 ? 1.75 : 2.25, d + 0.04, 0, () => pane(g, g, r, s.cloak)); g.at(w + 0.04, 2.25, 0, Math.PI / 2, () => pane(g, g, r, s.cloak)); if (top > 4) for (const o of [-0.5, 0.5]) g.at(o * w, 3.55, d + 0.04, 0, () => pane(g, g, r, s.cloak, false));
    if (q.top > 6) {
      // The top storey projects slightly beyond the beams, with paired front windows.
      g.box(w * 2 + 0.24, 0.26, d * 2 + 0.32, C.timberDark, 0, 4.42, 0);
      for (const k of [-1, 1]) {
        g.at(k * w * 0.5, 5.42, d + 0.05, 0, () => pane(g, g, r, s.cloak, false));
        g.at(k * (w + 0.05), 5.42, 0, k * Math.PI / 2, () => pane(g, g, r, s.cloak, false));
        g.box(0.15, 2.6, 0.15, C.timber, k * w * 0.49, 5.5, -d - 0.04, [0, 0, k * 0.94]);
      }
    }
    if (raised) {
      const y=q.top;
      g.box(w*2+.32,.26,d*2+.32,C.timberDark,0,y,0);
      g.box(w*2+.2,.14,d*2+.2,C.timber,0,y+.19,0);
      for(const k of [-1,1]){
        g.at(k*w*.53,y+1.31,d+.06,0,()=>pane(g,g,r,s.cloak,false));
        g.at(k*(w+.06),y+1.31,0,k*Math.PI/2,()=>pane(g,g,r,s.cloak,false));
        for(const j of [-1,1]) {
          g.box(.14,2.37,.14,C.timber,k*(w-.17),y+1.18,j*d);
          g.box(.14,2.47,.14,C.timber,k*w,y+1.22,j*d*.62,[j*.5,0,0]);
          g.box(.15,2.63,.15,C.timber,k*1.3,y+1.2,-d,[0,0,k*j*.71]);
        }
        g.box(.16,1.35,.17,C.timberDark,k*1.96,y-.53,d+.43,[.76,0,0]);
      }
      g.box(4.44,.15,1.15,'#976443',0,y+.07,d+.5);
      for(let i=-5;i<=5;i++)g.box(.095,.85,.095,C.timber,i*.42,y+.56,d+1);
      g.box(4.52,.12,.16,'#c38d51',0,y+1,d+1);
      for(const k of [-1,1]){
        g.box(.11,.12,1,C.timber,k*2.1,y+1,d+.51);
        g.box(1.12,.29,.34,'#86452a',k*1.43,y+.89,d+1.18);
        for(let i=0;i<5;i++){
          const x=k*1.43-.41+i*.2;
          g.ball(.18,'#52833e',x,y+1.07,d+1.21);
          g.ball(.1,i%2?'#e96143':'#ffce50',x,y+1.19,d+1.28);
        }
      }
    }
    // Use the smoke outlet as the source of truth for the cap and stack.
    const [x, outlet, z] = CHIMNEY[v], y=outlet+(top-q.top), cx = x + 0.4, cz = z + 0.9, base = top + 0.2;
    const stack = g.pos.length;
    g.box(0.75, y - 0.1 - base, 0.75, v % 2 ? '#a4644f' : C.stone, cx, (y - 0.1 + base) / 2, cz);
    g.underLedge(stack, y - 0.1, 0.85, 0.52);
    g.box(1, 0.2, 1, v % 2 ? '#66463f' : C.stoneDark, cx, y - 0.1, cz);
    g.at(dx, top > 4 ? 2.9 : 3.3, d + 0.12, 0, () => cloth(g, s, 0.6, 0.8)); if (v === 1) { g.box(2.6, 0.12, 0.9, '#8f6b47', -0.4, 2.8, d + 0.5); for (let i = 0; i < 5; i++) g.box(0.1, 0.8, 0.1, C.timberDark, -1.6 + i * 0.6, 3.2, d + 0.9); g.box(2.6, 0.1, 0.1, C.timber, -0.4, 3.6, d + 0.9); }
  });
  const fence = () => { for (let i = 0; i < 9; i++) { g.box(0.14, 0.9, 0.14, C.timberDark, -3.5 + i * 0.87, 0.42, 3.75); if (i < 8) for (const y of [0.35, 0.7]) g.box(0.86, 0.1, 0.07, C.timber, -3.06 + i * 0.87, y, 3.75); } }, wood = (x: number, z: number) => g.at(x, 0, z, 0, () => { for (let k = 0; k < 9; k++) g.cyl(0.15, 0.15, 1.1, 6, k % 2 ? '#a07a58' : '#8a6448', 0, 0.18 + Math.floor(k / 3) * 0.28, (k % 3) * 0.31, [0, 0, Math.PI / 2]); });
  if (v === 0) { for (let i = 0; i < 3; i++) { g.box(4.2, 0.16, 0.6, '#6f5138', 0.7, 0.05, 2 + i * 0.72); for (let k = 0; k < 6; k++) {
      const x = -1.1 + k * .72, z = 2 + i * .72;
      g.lump(.205, i === 1 ? '#d9853a' : i ? '#7fa04c' : '#9ac05a', x, .22, z, .13, 0, .83, .11, true);
      for (let j = 0; j < 5; j++) g.at(x,.32,z,1.257*j+k,()=>{
        g.tri([-.095,0,.09],[.095,0,.09],[0,.09,.26], j%2?'#92b848':'#4e8239');
      });
    } } fence(); wood(3.1, 0.6); }
  // Washing on a line, a well, beehives, or a cart with barrels.
  if (v === 1) { for (const x of [-3, 2.6]) g.box(0.13, 2.2, 0.13, C.timberDark, x, 1.05, 2.7); g.box(5.6, 0.03, 0.03, '#e8dcc0', -0.2, 2.1, 2.7); for (let i = 0; i < 5; i++) g.box(0.72, 0.85 + (i % 2) * 0.25, 0.04, ['#f2ead8', s.main, '#e6dcc4', '#c9b48a', '#f6f1e6'][i], -2.2 + i * 1, 1.6 - (i % 2) * 0.12, 2.7, [0, 0, (i % 3 - 1) * 0.03]); wood(3.2, -0.4); g.lump(0.5, '#7fae55', 3.1, 0.35, 2.2, 0.1, 1, 0.8, 0.08, true); }
  if (v === 2) { g.at(2.2, 0, 2.5, 0, () => { g.cyl(0.85, 1, 1.35, 11, C.stoneDark, 0, 0.17, 0); g.cyl(0.98, 0.98, 0.14, 11, C.stoneLight, 0, 0.9, 0); g.cyl(0.72, 0.72, 0.04, 11, '#2f5470', 0, 0.985, 0); for (const x of [-0.85, 0.85]) g.box(0.13, 1.9, 0.13, C.timberDark, x, 1.8, 0); g.cyl(0.08, 0.08, 1.8, 6, C.timber, 0, 2.2, 0, [0, 0, Math.PI / 2]); gable(g, r, 0.9, 0.25, 2.65, 0.5, ['#7a5a42', '#86654a'], false); }); for (let i = 0; i < 6; i++) g.cyl(0.42, 0.46, 0.08, 7, i % 2 ? '#a9a39a' : '#948e86', -2.4 + i * 0.62, 0.075, 1.9 + Math.sin(i) * 0.3); }
  if (v === 3) { for (let i = 0; i < 3; i++) g.at(-2.6 + i * 1.25, 0, 2.9, 0, () => { g.box(0.9, 0.1, 0.7, C.timber, 0, 0.45, 0); for (const x of [-0.35, 0.35]) g.box(0.1, 0.45, 0.6, C.timberDark, x, 0.22, 0); for (let y = 0; y < 5; y++) g.cyl(0.42 - y * y * 0.022, 0.45 - y * y * 0.018, 0.2, 10, y % 2 ? '#d9b45c' : '#c9a24a', 0, 0.6 + y * 0.18, 0); g.box(0.16, 0.12, 0.06, '#3a2a20', 0, 0.62, 0.43); }); fence(); for (let i = 0; i < 9; i++) { const x = 1.3 + (i % 3) * 0.6, z = 2 + Math.floor(i / 3) * 0.55; g.box(0.04, 0.5, 0.04, '#6f8f4c', x, 0.25, z); g.ball(0.12, ['#e8685a', '#f2d45c', '#c58ad0'][i % 3], x, 0.55, z, 1); } }
  if (v === 4) { g.at(0.6, 0, 2.7, 0.35, () => { g.box(1.5, 0.12, 2.4, C.timber, 0, 0.85, 0); for (const x of [-0.75, 0.75]) { g.box(0.1, 0.5, 2.4, C.timber, x, 1.12, 0); for (const z of [-0.7, 0.7]) g.cyl(0.52, 0.52, 0.12, 10, C.timberDark, x * 1.2, 0.52, z, [0, 0, Math.PI / 2]); } for (let i = 0; i < 4; i++) g.lump(0.36, '#d9b45c', (i % 2 - 0.5) * 0.7, 1.2, -0.6 + i * 0.4, 0.15, 1, 0.8); }); for (const [x, z] of [[-2.8, 2.4], [-2.1, 2.9], [-2.9, 3.2]]) { g.loft([[x, 0, z, 0.32], [x, 0.4, z, 0.4], [x, 0.9, z, 0.32]], 9, '#8a6343', undefined, 0.12); for (const y of [0.2, 0.7]) g.cyl(0.4, 0.4, 0.07, 9, '#3f4250', x, y, z); } }
  return g.ground(0.62, 2.4);
}
/** A woodcutter's hut: an open saw shed, stacked logs and a block with an axe. */
export function hutGeo(side: Side, v = 0) {
  const g = new Geo(55 + v), r = rng(19 + v), s = WORN[side];
  // Mirror the yard, keeping both sawhorses within reach of the worker at the front.
  const hand = v ? 1 : -1;
  g.at(-0.9 * hand, 0, -1, 0, () => {
    const walls = g.pos.length;
    for (let k = 0; k < 4; k++) g.at(0, 0, 0, k * 1.5708, () => { for (let i = 0; i < 6; i++) if (k !== 0 || i < 1 || i > 3) g.cyl(0.21, 0.21, 4.3, 7, i % 2 ? '#8a6343' : '#79563c', 0, 0.35 + i * 0.4, 1.95, [0, 0, Math.PI / 2]); });
    for (const x of [-1, 1]) g.box(0.24, 2.5, 0.24, C.timberDark, x * 0.95, 1.25, 2.02); g.box(1.7, 1.5, 0.08, '#2a1d18', 0, 1.1, 1.82); for (const k of [-1, 1]) g.at(0, 0, 0, (k * Math.PI) / 2, () => { for (let i = 0; i < 4; i++) g.cyl(0.18, 0.18, 3.4 - i * 0.95, 6, '#79563c', 0, 2.7 + i * 0.36, 1.95, [0, 0, Math.PI / 2]); });
    g.underLedge(walls, 2.55, 1.25, 0.44);
    gable(g, r, 2.15, 2.1, 2.55, v ? 1.84 : 1.7, v ? ['#8a8452', '#7d784a', '#969058'] : ['#7a5a42', '#86654a', '#6d4f3a'], !!v); g.at(0, 2.4, 2.35, 0, () => cloth(g, s, 0.75, 0.9));
    g.at(1.12 * hand, v ? 4.89 : 4.75, 0.2, v ? 0.25 : Math.PI + 0.32, () => { g.box(0.16, 2.5, 0.16, '#b98f5c', 0, 0, 0, [0, 0, -0.55]); g.loft([[0.42, 1.12, 0, 0.13, 0.4], [0.86, 0.86, 0, 0.1, 0.58], [1.02, 0.77, 0, 0.03, 0.66]], 6, '#cfd5e2', undefined, 0.04); g.box(0.44, 0.4, 0.26, '#8d93a4', 0.55, 1.03, 0, [0, 0, -0.55]); });
  });
  g.at(2.55 * hand, 0, -1.4, v ? 0.03 : -0.09, () => { for (let y = 0; y < 3; y++) for (let i = 0; i < 4 - y; i++) { const x = (i - (3 - y) / 2) * 0.56; g.cyl(0.27, 0.27, 3, 8, (i + y) % 2 ? '#8a6343' : '#7a553c', x, 0.28 + y * 0.48, 0, [Math.PI / 2, 0, 0]); for (const f of [-1, 1]) {
      const at = (j:number, r:number) => [x + f*r*Math.cos(j*Math.PI/4), .28+y*.48+r*Math.sin(j*Math.PI/4), f*1.515];
      for (let j=0;j<8;j++) g.tri(at(0,0),at(j,.212),at(j+1,.212),j%3?'#dcb98a':'#c79562');
      g.tri(at(1,.18),at(0,.044),at(2,.18),'#815036');
    } } });
  // Sawhorse with a half-cut trunk, then planks and the chopping block.
  g.at(-0.99 * hand, 0, 2.5, v ? 0.15 : -0.09, () => { for (const x of [-0.9, 0.9]) for (const k of [-1, 1]) g.box(0.12, 1.3, 0.12, C.timberDark, x, 0.55, k * 0.25, [k * 0.5, 0, 0]); g.cyl(.24,.24,2.9,8,'#87512f',0,1,0,[0,0,Math.PI/2]);
    for (const k of [-1,1]) {
      g.cyl(.19,.19,.026,8,'#e1b076',k*1.45,1,0,[0,0,Math.PI/2]);
      g.band(.248,.085,8,'#ceb37b',k*.9,1,0,[0,0,Math.PI/2]);
      g.tri([k*.31,1.248,0],[k*1.24,1.248,-.07],[k*1.1,1.248,.04],'#bd8246');
    } });
  g.at(1.94 * hand, 0, 2.42, v ? 0.27 : -0.46, () => { for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) g.box(2, 0.1, 0.34, (i + k) % 2 ? '#d2a878' : '#c2966a', 0, 0.08 + i * 0.12, (k - 1) * 0.38); }); g.cyl(0.42, 0.48, 0.6, 9, '#7a553c', 3.4 * hand, 0.3, 1.4); g.cyl(0.38, 0.38, 0.05, 9, '#dcb98a', 3.4 * hand, 0.62, 1.4); g.box(0.07, 1, 0.07, '#8a6b4c', 3.5 * hand, 1.05, 1.4, [0, 0, -0.5 * hand]); g.box(0.34, 0.22, 0.07, '#c3c9d8', 3.28 * hand, 0.7, 1.4, [0, 0, -0.5 * hand]); return g.ground(0.62, 2);
}
/** A field with rows of wheat behind a fence, and a small barn in the corner. */
/** The crops stand in small patches, five along and two deep, that are cut one by one. */
export const PATCHES = 10;
export const patchAt = (x: number, z: number) => Math.max(0, Math.min(4, Math.floor((x + 5.4) / 2.16))) + (z < 1.5 ? 0 : 5);
export function farmGeo(side: Side, v = 0, part: 'all' | 'yard' | number = 'all', land: Biome = 'meadow', style: FieldStyle = 'single') {
  // Extend the harvestable patches into the former barn strip. Keep the six original rows at the workers' feet.
  const start = style === 'rows' ? -3 : 0;
  const finish = () => {
    if (style !== 'single') for (let i = 0; i < g.pos.length; i += 3) g.pos[i] *= joinedWidth;
    return g;
  };
  const strip = (x: number, z: number) => part === 'all' || part === patchAt(x, z), yard = part === 'all' || part === 'yard';
  const snow = land === 'snow', dry = land === 'desert';
  const g = new Geo(56 + v), r = rng(20 + v * 13), s = WORN[side];
  const red = snow ? ['#754436', '#673930'] : dry ? ['#cc995d', '#ddae72'] : v % 2 ? ['#7d6248', '#6f563f'] : ['#a34e3c', '#93442f'];
  const roof = snow ? ['#506079', '#657791'] : dry ? ['#ad5339', '#c37048'] : ['#b0905e', '#a88858', '#9c7e50'];
  const rise = snow ? 2.15 : dry ? 0.94 : 1.4;
  if (yard) {
    // The piece sinks 8 cm. Keep the bed above ground, the furrows above the bed.
    const bed = snow ? ['#d5e0ed', '#c6d2e0', '#b9b5ae'] : dry ? ['#be945a', '#b58a52', '#c89f66'] : v === 2 ? ['#6f8a49', '#7a9450', '#668044', '#857f4c'] : ['#8f6d44', '#86643e', '#98764c'];
    if (style === 'single') g.at(0, 0, 1.5, 0, () => soil(g, r, 11, 7.8, bed, LAND[land].ground, 0.15));
    // Windfall and tufts under the fruit trees.
    if (v === 2 && !snow) for (let i = 0; i < 46; i++) { const x = (r() - 0.5) * 10.4, z = -2 + r() * 7; if (i % 6 === 0) g.ball(0.1, '#cfb442', x, 0.22, z); else { const q = 0.12 + r() * 0.14; for (let k = 0; k < 3; k++) g.cone(0.045, q * 2.2, 3, ['#7fa24e', '#8fb058', '#6a8c44'][k], x + (k - 1) * 0.09, 0.14 + q, z + (r() - 0.5) * 0.1, [(r() - 0.5) * 0.5, 0, (k - 1) * -0.35]); } }
    if (v !== 2) for (let i = start; i < 6; i++) {
      const z = -1.7 + i * 1.28;
      furrow(g, r, -5.4, 5.4, z, 0.35, snow ? '#68503f' : v === 0 ? '#b08a50' : '#7d5b3c');
      if (snow) for (const k of [-1, 1]) g.box(10.86, 0.18, 0.09, C.timber, 0, 0.2, z + k * 0.36);
      if (dry && i < 5) g.box(10.68, 0.08, 0.22, '#51939b', 0, 0.115, z + 0.64);
    }
    if (snow) for (const k of [-1, 1]) for (const z of [-1.4, 4.65])
      g.lump(0.82, '#f2f6ff', k * 5.38, 0.16, z, 0.14, 1, 0.37);
  }
  // Wheat for the mill, or vegetable, pear and pumpkin beds in a garden.
  if (v === 1) for (let i = start; i < 6; i++) for (let k = 0; k < 13; k++) { const x = -5 + k * 0.83, z = -1.7 + i * 1.28; if (!strip(x, z)) continue; if ((i + 3) % 3 === 0) { g.lump(0.3, '#8fb45a', x, 0.26, z, 0.16, 1, 0.75); g.lump(0.17, '#c4d98a', x, 0.42, z, 0.1, 1, 0.8); } else if ((i + 3) % 3 === 1) { g.cone(0.13, 0.3, 5, '#d9813a', x, 0.2, z, [Math.PI, 0, 0]); for (let q = 0; q < 3; q++) g.box(0.05, 0.42, 0.05, '#6f9a48', x + (q - 1) * 0.07, 0.5, z, [0, 0, (q - 1) * -0.4]); } else { g.lump(0.24, '#5f8a48', x, 0.3, z, 0.2, 1, 1); g.ball(0.09, '#c8443a', x + 0.14, 0.36, z + 0.14); g.ball(0.08, '#d8604a', x - 0.12, 0.28, z + 0.16); } }
  if (v === 2) for (let i = style === 'rows' ? -1 : 0; i < 3; i++) for (let k = 0; k < 5; k++) { const x = -4.4 + k * 2.2, z = -1 + i * 2.6 + (k % 2) * 0.3; if (yard) { g.loft([[x, 0, z, 0.2], [x + 0.05, 0.9, z, 0.13], [x, 1.5, z, 0.1]], 6, '#6a4c3a'); g.lump(0.95, ['#6d9a4c', '#7aa556', '#639046'][(i + 3 + k) % 3], x, 2.1, z, 0.14, 1, 0.85, 0.08, true);
    if (snow) g.lump(0.81, '#e8f3ff', x, 2.58, z, 0.12, 1, 0.49);
  } if (strip(x, z)) for (let q = 0; q < 5; q++) { const a = q * 1.257 + k, px = x + Math.cos(a) * 0.82, py = 1.95 + (q % 2) * 0.35, pz = z + Math.sin(a) * 0.82;
      g.ball(0.14, '#f2ce45', px, py, pz);
      g.cone(0.13, 0.24, 5, '#d5b347', px, py + 0.13, pz); } }
  if (v === 3) for (let i = start; i < 6; i++) for (let k = 0; k < 8; k++) { if (r() < 0.12) continue; const x = -4.9 + k * 1.38 + (r() - 0.5) * 0.4, z = -1.7 + i * 1.28, q = 0.26 + r() * 0.2; if (!strip(x, z)) continue; g.ball(q, i % 2 ? '#e08a35' : '#d2752c', x, q * 0.75, z, 1, 0.78); g.box(0.07, 0.18, 0.07, '#5f7a3c', x, q * 1.5, z); g.tri([x - 0.5, 0.16, z - 0.2], [x - 0.1, 0.2, z], [x - 0.5, 0.16, z + 0.25], '#6f9a48'); }
  // Use the same seed in every patch, independent of the yard and its furrows.
  const wheat = rng(20);
  if (v === 0) for (let i = start; i < 6; i++) for (let k = 0; k < 21; k++) {
    if (wheat() < .05) continue;
    const x = -5.2+k*.52, z = -1.7+i*1.28+(wheat()-.5)*.22, h = .88+wheat()*.38;
    if (!strip(x,z)) continue;
    for (const o of [-.13,.13]) {
      const u=x+o, v=z+o*1.42, ear=k%2?'#ffde7a':'#edb445';
      // Narrow stalk, curved blade and tapered ear, all moving with the patch.
      g.band(.044,h,3,'#d4ac44',u,h/2,v);
      const left = [u-.13,h+.01,v], right = [u+.13,h+.01,v];
      const tip = [u+o*.58,h+.38,v-.045], foot = [u,h-.2,v];
      for (const side of [-1,1]) {
        const mid=[u,h+.06,v+.13*side], a=side>0?left:right, b=side>0?right:left;
        g.tri(a,mid,tip,ear,1.18); g.tri(mid,b,tip,ear,.98);
        g.tri(a,foot,mid,ear,.84); g.tri(mid,foot,b,ear,.72);
        g.tri([u-.052,h*.42,v],[u+.052,h*.42,v],[u+o*1.88,h*.87,v+.22*side],'#b2a338');
      }
    }
  }
  if (!yard || style === 'rows') return finish();
  finish();
  if (style === 'single') {
    for (const k of [-1, 1]) for (let i = 0; i < 6; i++) { if (i < 2 || i > 3) g.box(0.16, 1.05, 0.16, C.timberDark, k * 5.75, 0.5, -2.2 + i * 1.55); if (i === 0 || i === 4) for (const y of [0.4, 0.78]) g.box(0.08, 0.11, 1.55, C.timber, k * 5.75, y, -1.42 + i * 1.55); } for (let i = 0; i < 8; i++) { if (i > 1 && i < 6) continue; /* open towards the yard, so that nobody has to walk through a fence */ for (const y of [0.4, 0.78]) g.box(1.42, 0.11, 0.08, C.timber, -5 + i * 1.44, y, 5.6); } for (let i = 0; i < 9; i++) if (i < 3 || i > 5) g.box(0.16, 1.05, 0.16, C.timberDark, -5.7 + i * 1.43, 0.5, 5.6);
  }
  g.at(-3, 0, -4, 0, () => { for (let k = 0; k < 4; k++) g.at(0, 0, 0, k * 1.5708, () => { const w = k % 2 ? 2.8 : 4.4, d = k % 2 ? 2.2 : 1.4; for (let i = 0; i < w / 0.5 - 0.1; i++) g.box(0.48, 2.3, 0.14, i % 2 ? red[0] : red[1], -w / 2 + 0.25 + i * 0.5, 1.2, d, undefined, 0.07); }); for (const k of [-1, 1]) g.at(0, 0, 0, (k * Math.PI) / 2, () => g.tri([-1.4, 2.35, 2.2], [1.4, 2.35, 2.2], [0, 2.35 + rise, 2.2], red[1])); gable(g, r, 2.2, 1.4, 2.35, rise, roof, !dry, snow ? 0.92 : 0); g.box(1.5, 1.8, 0.08, '#e8dcc4', 0, 1, 1.5); for (const k of [-1, 1]) g.box(0.12, 2.1, 0.05, red[1], 0, 1, 1.56, [0, 0, k * 0.68]); g.at(0, 2.23, 1.61, 0, () => cloth(g, s, 0.6, 0.55));
    if (snow) {
      g.box(0.6, 2.65, 0.6, C.stoneDark, 1.42, 3.58, -0.48);
      g.box(0.84, 0.21, 0.84, '#eff6ff', 1.42, 4.94, -0.48);
    } });
  if (v !== 0) {
    const tone = v === 1 ? '#91bd44' : v === 2 ? '#f2ce45' : '#f48720';
    for (const [x, z] of [[0.38, -4.65], [1.84, -4.63], [1.36, -3.58]]) crate(g, x, 0.1, z, tone);
  } else for (const [x,z,q] of [[1.2,-4.2,1],[2.9,-3.9,.8]] as const) {
    g.at(x,0,z,0,()=>{
      for (let i=0;i<3;i++) {
        const r=1.2-.084*i;
        g.add(new THREE.CylinderGeometry(r-.12,r,.52,10,1,true), i%2?'#bb8532':'#dfaa45',0,.27+i*.46,0,undefined,.13);
        g.band(r-.04,.067,10,'#935928',0,.22+i*.46,0);
      }
      g.cone(1.05,1,10,snow?'#eff6ff':'#efd078',0,1.87,0);
      if (!snow) for (let i=0;i<20;i++) g.at(0,0,0,i*Math.PI/10,()=>{
        g.tri([-.082,1.37,1.07],[.082,1.37,1.07],[0,2.19,.22],i%2?'#ffe39a':'#c99a45');
      });
    },q);
  }
  g.at(4.5, 0, -3.8, 0.4, () => { g.box(0.13, 2.3, 0.13, C.timberDark, 0, 1.1, 0); g.box(1.7, 0.12, 0.12, C.timberDark, 0, 1.6, 0); g.loft([[0, 0.8, 0, 0.3, 0.22], [0, 1.7, 0, 0.36, 0.26]], 7, s.main); g.ball(0.26, '#e6c878', 0, 2.05, 0, 1); g.cyl(.49,.51,.064,10,'#957237',0,2.28,0);
    g.cone(.4,.51,8,'#d7ad58',0,2.54,0);
    for (const k of [-1,1]) {
      g.box(.06,.069,.04,'#452a1e',k*.093,2.09,.231);
      g.box(.54,.28,.29,s.main,k*.53,1.57,0,[0,0,-k*.16]);
      for (const y of [1.49,1.57,1.64]) g.box(.34,.042,.054,'#e8c15d',k*.895,y,0,[0,0,k*(y-1.57)*2]);
    }
    g.box(.26,.17,.035,'#b9713b',-.07,1.1,.254,[0,0,.23]); }); return g;
}
/** A stone pit with a wooden crane. */
export function quarryGeo(side: Side, land: Biome = 'meadow') {
  const g = new Geo(57), r = rng(21), s = WORN[side], tone = ['#a8abb8', '#8f93a2', '#bcbec9', '#7c8090']; soil(g, r, 7.6, 7.4, ['#8f897f', '#98928a', '#868076'], LAND[land].ground, 0.13);
  for (const [x, z, h, w] of [[-2.2, -2.6, 2.3, 1.7], [-0.4, -3, 3, 1.9], [1.5, -2.7, 2.1, 1.6], [-3.1, -1, 1.5, 1.4], [2.9, -1.4, 1.3, 1.3]] as const) {
    g.box(w, h, w * 0.95, tone[Math.floor(r() * 4)], x, h / 2, z, [0, (r() - 0.5) * 0.4, 0], 0.07);
    g.box(w * 0.8, 0.35, w * 0.8, '#c9cbd4', x + 0.1, h + 0.12, z, [0, r(), 0], 0.06);
    // Weathered bedding planes with fresh chisel marks where the stone breaks away.
    g.at(x, 0, z, 0, () => {
      for (let i = 0; i < 3; i++) {
        const y = h * (i + 1) / 4;
        g.box(w * (0.75 + 0.1 * (i % 2)), 0.065, w * 0.98, '#74747d', 0, y, 0, [0, 0, 0.065]);
        g.box(w * 0.61, 0.19, 0.12, tone[i], w * (i % 2 ? 0.16 : -0.17), y + 0.12, w * 0.47, [0, 0, 0.065]);
      }
    });
  }
  for (let y = 0; y < 2; y++) for (let i = 0; i < 3 - y; i++) for (let k = 0; k < 2; k++) g.box(0.82, 0.6, 0.72, tone[(i + k + y) % 3], 1.75 + i * 0.88 + y * 0.44, 0.35 + y * 0.62, 1.7 + k * 0.78, undefined, 0.06);
  g.at(-2.01, 0, 0.6, -0.26, () => { for (const k of [-1, 1]) { g.box(0.22, 4.4, 0.22, C.timber, k * 0.7, 2.1, 0, [0, 0, k * 0.16]); g.box(0.18, 3.6, 0.18, C.timberDark, k * 0.5, 1.8, -1, [0.55, 0, 0]); } g.box(1.7, 0.2, 0.2, C.timberDark, 0, 1.3, 0); g.box(0.26, 0.26, 4.4, C.timber, 0, 4.3, 0.9, [-0.24, 0, 0]); g.cyl(0.4, 0.4, 0.18, 10, C.timberDark, 0, 4.85, 2.9, [0, 0, Math.PI / 2]); g.at(0, 3.9, 0.15, 0, () => cloth(g, s, 0.7, 0.9)); });
  for (let i = 0; i < 12; i++) g.lump(0.12 + r() * 0.16, tone[i % 4], (r() - 0.5) * 6.4, 0.1, (r() - 0.2) * 3.6, 0.25, 0, 0.7); g.at(3.2, 0, 0.4, 0.6, () => { g.box(1, 0.5, 1.5, C.timber, 0, 0.7, 0); g.cyl(0.36, 0.36, 0.14, 10, C.timberDark, 0, 0.36, 0.95, [0, 0, Math.PI / 2]); for (const k of [-1, 1]) g.box(0.08, 0.08, 1.3, C.timberDark, k * 0.4, 0.75, -1.2); g.lump(0.35, tone[0], -0.1, 1, 0.1, 0.2, 0).lump(0.28, tone[2], 0.2, 1, -0.3, 0.2, 0); }); return g.ground(0.66, 1.8);
}
/** A windmill: a stone foot, a plastered tower and a cap of shingles. The sails are a part of their own. */
export function millGeo(side: Side, great=false) {
  const g = new Geo(58), r = rng(22), s = WORN[side];
  g.at(0, 0, -0.9, 0, () => {
    g.loft([[0, 0, 0, 2.75], [0, 1.7, 0, 2.5]], 12, C.stone, undefined, 0.05); for (let i = 0; i < 40; i++) g.at(0, 0, 0, r() * 6.283, () => { const y = 0.21 + Math.floor(r() * 4) * 0.42; g.box(0.7, 0.34, 0.12, r() > 0.5 ? C.stoneLight : C.stoneDark, 0, y, 2.7 - y * 0.14, undefined, 0.08); });
    g.cyl(2.62, 2.62, 0.18, 12, C.timber, 0, 1.75, 0); g.loft([[0, 1.8, 0, 2.4], [0, 5.9, 0, 1.75]], 12, '#e6d9bf', undefined, 0.03); for (let i = 0; i < 6; i++) g.at(0, 0, 0, i * 1.047 + 0.52, () => g.box(0.16, 4.1, 0.12, C.timber, 0, 3.85, 2.1, [-0.155, 0, 0])); g.cyl(1.98, 1.98, 0.2, 12, C.timberDark, 0, 5.95, 0);
    // Tapered clay courses. The dark lower edge shades the next course down.
    for (let row = 0; row < 5; row++) {
      const y = 5.99 + row * .38, radius = 2.26 - row * .43;
      const at = (i: number, dr: number, dy: number) => {
        const a = (i + row * .5) * Math.PI / 8;
        return [Math.sin(a)*(radius+dr), y+dy, Math.cos(a)*(radius+dr)];
      };
      for (let i = 0; i < 16; i++) {
        const tone = ['#a04c36','#bf6242','#aa513d','#cf7146'][(i*3+row*7+Math.floor(i/3))%4];
        g.quad(at(i,0,0),at(i+1,0,0),at(i+1,-.49,.45),at(i,-.49,.45),tone);
        g.quad(at(i,-.09,-.09),at(i+1,-.09,-.09),at(i+1,0,0),at(i,0,0),tone,.58);
      }
    }
    for (let i = 0; i < 6; i++) g.at(0,0,0,i*Math.PI/3,()=>{
      g.box(.096,2.38,.13,C.timber,0,4.78,1.98,[-.14,0,.0]);
      for (const k of [-1,1]) g.box(.105,1.96,.14,'#916043',k*.57,5.08,1.84,[-.15,0,-k*.66]);
    });
    g.ball(0.2, C.gold, 0, 8.1, 0, 1); g.cyl(0.2, 0.2, great?1.95:1.3, 8, C.timberDark, 0, great?6.96:5.75, great?2.32:2, [Math.PI / 2, 0, 0]);
    g.at(0, 0, 2.55, 0, () => door(g, 1.25, 2.1, s.cloak)); g.at(0, 3.6, 2.12, 0, () => cloth(g, s, 0.8, 1.1)); for (const a of [-1.25, 1.25]) g.at(0, 3.1, 0, a, () => g.at(0, 0, 2.24, 0, () => pane(g, g, r, s.cloak)));
  });
  if(great)g.at(0,0,-.9,0,()=>{
    for(let i=0;i<16;i++)g.at(0,0,0,i*Math.PI/8,()=>{
      g.box(1.21,.14,1.04,i%2?'#a8784f':'#9b6946',0,4.23,2.5);
      g.box(.14,1.44,.16,C.timberDark,0,3.74,2.39,[.69,0,0]);
      g.box(.13,1.12,.13,C.timberDark,0,4.74,2.88);
      for(const h of [4.56,5.25])g.box(1.18,.1,.11,C.timber,0,h,2.88);
      if(i%2)g.box(1.12,.27,.11,s.main,0,4.08,2.95);
    });
    g.at(0,8,0,0,()=>flag(g,1.95,s.main,s.trim));
  });
  // A pair of millstones under a hopper on legs, a bin of flour, and full sacks waiting in a row.
  for(const x of great?[-1.95,1.95]:[1.95])g.at(x, 0, 2.9, 0, () => { g.cyl(1.12, 1.2, 0.34, 14, C.stoneDark, 0, 0.17, 0); g.cyl(1.2, 1.2, 0.1, 14, '#a07a50', 0, 0.36, 0); for (const x of [-0.95, 0.95]) for (const z of [-0.5, 0.5]) g.box(0.12, 1.75, 0.12, C.timberDark, x, 0.88, z); for (const z of [-0.5, 0.5]) g.box(2.1, 0.12, 0.12, C.timber, 0, 1.68, z); for (let i = 0; i < 4; i++) g.at(0, 0, 0, i * 1.5708, () => g.quad([-0.22, 1.05, 0.22], [0.22, 1.05, 0.22], [0.62, 1.85, 0.62], [-0.62, 1.85, 0.62], i % 2 ? '#a87c4a' : '#b98f5c')); g.cyl(0.5, 0.2, 0.05, 4, '#e6bd58', 0, 1.7, 0, [0, 0.785, 0]); });
  if(!great)g.at(-1.85, 0, 3.1, 0, () => { g.box(1.25, 0.12, 1.1, '#a87c4a', 0, 0.12, 0); for (const k of [-1, 1]) { g.box(1.25, 0.5, 0.1, '#b98f5c', 0, 0.32, k * 0.52); g.box(0.1, 0.5, 1.1, '#a07a50', k * 0.6, 0.32, 0); } });
  g.loft([[-0.95, 0, 4.05, 0.32], [-0.95, 0.4, 4.05, 0.38], [-0.95, 0.72, 4.05, 0.34]], 8, '#d8c9a4'); g.cyl(0.31, 0.31, 0.05, 8, '#f6f1e6', -0.95, 0.71, 4.05); for (const [x, z, h] of [[-3.05, 1.5, 1], [-3.2, 2.15, 0.9], [-2.55, 1.75, 0.95]] as const) { g.loft([[x, 0, z, 0.34], [x, 0.45 * h, z, 0.4], [x, 0.88 * h, z, 0.24], [x, 1.02 * h, z, 0.15]], 8, '#f2ece0'); g.cyl(0.16, 0.2, 0.1, 6, '#a0713f', x, 0.92 * h, z); }
  return g.ground(0.62, 2.2);
}
const sails = () => {
  const g = new Geo(74);
  g.cyl(.32,.32,.4,10,C.timberDark,0,0,0,[Math.PI/2,0,0]);
  g.cyl(.25,.25,.085,10,'#53525a',0,0,.24,[Math.PI/2,0,0]);
  g.ball(.15,C.gold,0,0,.3);
  for (let k=0;k<4;k++) {
    const a=k*Math.PI/2, c=Math.cos(a), n=Math.sin(a);
    const at=(x:number,y:number,z:number)=>[x*c-y*n,x*n+y*c,z];
    const put=(w:number,h:number,d:number,col:string,x:number,y:number,z:number)=>
      g.box(w,h,d,col,x*c-y*n,x*n+y*c,z,[0,0,a]);
    put(.16,3.7,.14,C.timber,0,1.85,.05);
    put(.075,2.82,.095,C.timberDark,.86,2.25,.05);
    for (let j=0;j<=5;j++) {
      const y=.92+j*.54;
      put(.91,.065,.09,C.timberDark,.44,y,.06);
      if (j===5) break;
      // Sewn linen bows out between spars. Give the back the same folds.
      const tone=j%2 ? '#f5e3bf' : '#f8edda';
      for (const line of [0,1]) {
        const lo=y+line*.27, hi=lo+.27, z0=line?.124:.025, z1=line?.025:.124;
        const A=at(.06,lo,z0), B=at(.84,lo,z0), D=at(.06,hi,z1), E=at(.84,hi,z1);
        g.quad(A,B,E,D,tone,line?1:.86);
        g.quad(D,E,B,A,tone,.78);
      }
      g.quad(at(.66,y,.04),at(.775,y,.04),at(.775,y+.27,.14),at(.66,y+.27,.14),'#b95635');
      g.quad(at(.66,y+.27,.14),at(.775,y+.27,.14),at(.775,y+.54,.04),at(.66,y+.54,.04),'#c66441');
    }
    put(.205,.19,.175,'#c79a57',0,.59,.05);
  }
  return g;
};
/** Top of the oven's chimney, for the smoke, and the mouth of the oven. */
export const OVENS = [1.32,3.09];
export const OVEN = [2, 6.6, -1.1] as const;
const LOAF = ['#d0893c', '#c47a30', '#e0a255'], loaf = (g: Geo, x: number, y: number, z: number, k: number, r = 0.24) => {
  // A scored crust on each small bun, with a darker baked base.
  g.lump(r, LOAF[k % 3], x, y, z, 0.04, 0, .8, .08, true);
  for (const side of [-1,1]) {
    const u = x + side*.29*r;
    g.tri([u-.22*r,y+.55*r,z-.56*r],[u+.16*r,y+.82*r,z],[u+.26*r,y+.5*r,z+.58*r],'#fbe09b');
  }
};
/** A bakery is an oven with a house around it: a big brick dome with a fire in it, a striped awning over the counter and a giant loaf on the roof. */
export function bakeryGeo(side: Side, twin=false) {
  const g = new Geo(59), r = rng(23), s = WORN[side], brick = ['#b5654a', '#c17255', '#a65a40', '#cb8062'];
  g.at(-1.55, 0, -1.2, 0, () => {
    const walls = g.pos.length;
    const w = 2, d = 1.8, top = 3.5; g.box(w * 2 + 0.4, 0.9, d * 2 + 0.4, C.stoneDark, 0, 0.35, 0); g.box(w * 2, top - 0.6, d * 2, '#f2dcb4', 0, 0.65 + (top - 0.6) / 2, 0, undefined, 0.02);
    for (const k of [-1, 1]) g.at(0, 0, 0, (k * Math.PI) / 2, () => { g.tri([-d, top, w], [d, top, w], [0, top + 1.9, w], '#f2dcb4'); for (const o of [-1, 0, 1]) g.box(0.18, top - 0.7, 0.14, C.timber, o * (d - 0.1), 0.7 + (top - 0.7) / 2, w + 0.04); g.box(d * 2, 0.22, 0.18, C.timber, 0, top, w + 0.04); }); for (const o of [-1, 1]) g.box(0.2, top - 0.7, 0.16, C.timber, o * (w - 0.1), 0.7 + (top - 0.7) / 2, d + 0.04); g.box(w * 2, 0.22, 0.18, C.timber, 0, top - 0.06, d + 0.04);
    g.underLedge(walls, top, 1.25, 0.44);
    gable(g, r, w, d, top, 1.9, ['#b5613f', '#c06c48', '#a55537'], false); g.at(-1.2, 0.6, d + 0.05, 0, () => door(g, 1, 2, s.cloak));
    // The open shop window with shelves, and an awning in the colours of the owner.
    g.box(2.1, 1.35, 0.1, '#4a3228', 0.75, 2.05, d + 0.03); for (const y of [1.55, 2.15]) { g.box(1.95, 0.07, 0.3, '#b98f5c', 0.75, y, d + 0.18); for (let i = 0; i < 5; i++) loaf(g, 0 + i * 0.37, y + 0.16, d + 0.2, i, 0.17); }
    for (let i = 0; i < 7; i++) { const x = -0.45 + i * 0.4; g.box(0.4, 0.08, 1.35, i % 2 ? '#f6f0e2' : s.main, x, 3.73, d + 0.31, [0.42, 0, 0]); g.box(0.38, 0.2, 0.05, i % 2 ? '#e6dcc4' : s.cloak, x, 3.39, d + 0.89); } for (const x of [-0.6, 2.1]) g.box(0.11, 0.84, 0.11, C.timberDark, x, 3.36, d + 0.41, [0.83, 0, 0]);
    // Nobody has to ask what is made here.
    g.at(0, top + 2.5, 0.1, 0, () => { for (const x of [-0.75, 0.75]) g.box(0.14, 0.9, 0.14, C.timberDark, x, -0.35, 0); g.loft([[-1.45, 0.22, 0, 0.14], [-1.15, 0.24, 0, 0.42], [-0.5, 0.27, 0, 0.6], [0.5, 0.27, 0, 0.6], [1.15, 0.24, 0, 0.42], [1.45, 0.22, 0, 0.14]], 10, '#d98f3e', undefined, 0.04); for (const x of [-0.75, -0.25, 0.25, 0.75]) g.box(0.13, 0.1, 0.78, '#fbe3b0', x, 0.84 - Math.abs(x) * 0.1, 0.06, [0, 0.55, 0]); });
  });
  for(const x of twin?OVENS:[2]){
    const start=g.pos.length;
    g.at(x, 0, -1.1, 0, () => {
    g.box(3, 0.85, 3, C.stone, 0, 0.42, 0); masonry(g, r, 3.05, 3.05, 0.1, 0.85, 16);
    // Rings of brick up to the top of the dome.
    for (let y = 0; y < 6; y++) { const a = (y + 0.5) * 0.25, n = Math.max(6, Math.round(15 * Math.cos(a))), q = 1.46 * Math.cos(a); for (let i = 0; i < n; i++) { const b = ((i + (y % 2) * 0.5) / n) * Math.PI * 2; if (y < 3 && Math.sin(b) > 0.86) continue; g.box((q * Math.PI * 2) / n - 0.04, 0.4, 0.34, brick[Math.floor(r() * 4)], Math.cos(b) * q, 0.98 + Math.sin(a) * 1.46, Math.sin(b) * q, [-a * 0.0, Math.PI / 2 - b, 0], 0.06); } } g.ball(1.4, '#8f4c36', 0, 0.9, 0, 2, 1);
    // The mouth: a stone arch, dark inside.
    g.box(1.24, 1.1, 0.5, '#2a1a16', 0, 1.4, 1.22); for (let i = 0; i < 7; i++) { const a = ((i + 0.5) / 7) * Math.PI; g.box(0.4, 0.34, 0.5, i === 3 ? C.stoneLight : C.stone, Math.cos(a) * 0.76, 1.5 + Math.sin(a) * 0.62, 1.34, [0, 0, a - Math.PI / 2], 0.08); } for (const k of [-1, 1]) g.box(0.32, 0.62, 0.5, C.stoneLight, k * 0.76, 1.16, 1.34); g.box(1.9, 0.16, 0.6, C.stoneLight, 0, 0.88, 1.55);
    for (let y = 0; y < 9; y++) for (let k = 0; k < 4; k++) g.at(0, 0, 0, k * 1.5708 + (y % 2) * 0.02, () => { for (const x of [-0.2, 0.2]) g.box(0.38, 0.38, 0.2, brick[Math.floor(r() * 4)], x, 2.3 + y * 0.42, 0.34, undefined, 0.06); }); g.box(.89,.2,.89,brick[0],0,5.96,0); g.box(1.05, 0.2, 1.05, C.stoneLight, 0, 6.1, 0); g.box(0.6, 0.16, 0.6, '#3a2a26', 0, 6.22, 0);
  });
    if(twin)for(let i=start;i<g.pos.length;i+=3)g.pos[i]=x+(g.pos[i]-x)*.57;
  }
  if(twin) {
    for(const x of OVENS) {
      for(const y of [4.36,5.68,6.06])g.box(.74,.16,1.18,y===5.68?'#ba7733':C.stoneLight,x,y,-1.1);
      g.box(.48,.16,.78,'#322329',x,6.22,-1.1);
    }
    g.box(2.56,.22,.21,C.timberDark,2.16,4.82,-.51);
    for(let i=0;i<9;i++)g.box(.45,.12,1.37,i%2?s.main:'#f4daa2',-3.77+i*.41,3.79,3.11,[.3,0,0]);
    for(const x of [-3.59,-1.02]){
      g.box(.12,3.6,.12,C.timber,x,1.84,3.54);
      g.box(.12,.95,.12,C.timber,x,3.25,3.36,[-.74,0,0]);
    }
    g.box(3.21,.12,.12,C.timberDark,-2.16,3.55,3.68);
  }
  // Keep the central aisle clear all the way from the street to the ovens.
  const table = (x: number, w: number, trough: boolean) => g.at(x, 0, 3.36, 0, () => {
    for (let i = -1; i <= 1; i++)
      g.box(w, 0.12, 0.265, i ? '#c28e52' : '#dfa960', 0, 1.1, i * 0.28);
    for (const k of [-1, 1]) {
      for (const z of [-0.29, 0.29]) g.box(0.14, 1.07, 0.14, C.timberDark, k * (w / 2 - 0.17), 0.54, z);
      g.box(w, 0.19, 0.08, '#92522c', 0, trough ? 1.19 : 0.96, k * 0.39);
      g.box(0.08, 0.08, 0.045, '#584941', k * (w / 2 - 0.17), trough ? 1.18 : 0.96, 0.44);
    }
    g.box(w - 0.22, 0.1, 0.64, C.timber, 0, 0.36, 0);
    if (trough) {
      for (let j = 0; j < 11; j++) g.ball(0.045 + r() * 0.062, '#fff0d3', (r() - 0.5) * 1.2, 1.17, (r() - 0.5) * 0.5, 0, 0.28);
    } else for (const u of [-0.91, -0.22, 0.66]) {
      g.loft([[u, 0.41, 0, 0.23], [u, 0.7, 0, 0.31], [u, 1, 0, 0.16]], 8, '#f6f1e6');
      g.cyl(0.19, 0.19, 0.06, 8, '#ae7647', u, 0.94, 0);
    }
  });
  table(-2.25, 2.7, false);
  table(3.05, 1.45, true);
  if (twin) table(1.55, 1.45, true);
  g.at(0.1, 0, 0.6, 0, () => { for (let k = 0; k < 9; k++) g.cyl(0.14, 0.14, 1.1, 6, k % 2 ? '#a07a58' : '#8a6448', 0, 0.16 + Math.floor(k / 3) * 0.27, (k % 3) * 0.3 - 0.3, [0, 0, Math.PI / 2]); }); return g.ground(0.66, 2.2);
}
/** Iron ore: rust over dark stone, with seams that glitter. */
export const ORE = { rust: ['#a4553a', '#8a4632', '#b8694a', '#77403a'], rock: ['#6f6a78', '#5d5867', '#827c88', '#8b7a78'], seam: '#d9dce8' };
const oreLump = (g: Geo, r: () => number, x: number, y: number, z: number, s: number) => { const a = r() * 6.3; g.lump(s, ORE.rust[Math.floor(r() * 4)], x, y, z, 0.2, 1, 0.8); g.box(s * 0.5, s * 0.16, s * 0.3, ORE.seam, x + Math.cos(a) * s * 0.55, y + s * 0.5, z + Math.sin(a) * s * 0.55, [0.5, a, 0.4]); };
/** A gallery that goes down into a hill of ore: timbers and a lantern at the mouth, rails for the cart, and a winding wheel on top. */
export function shaftGeo(side: Side, land: Biome = 'meadow') {
  const g = new Geo(61), r = rng(31), s = WORN[side], T = ['#7d5a40', '#8a6448', '#6f4e3a']; soil(g, r, 7.6, 7.4, ['#8b6f62', '#947869', '#7e6459'], LAND[land].ground, 0.13);
  // The hill, broken off steeply where people dig.
  for (const [x, z, w, h, d, k] of [[-2.5, -1.9, 2.3, 2.3, 2.6, 0], [2.5, -1.9, 2.3, 2.1, 2.6, 1], [-1.3, -2.7, 2.3, 3.5, 1.9, 2], [1.35, -2.7, 2.4, 3.3, 1.9, 0], [0, -2.4, 1.9, 3.7, 2.2, 1], [-3.2, -0.6, 1.2, 1.3, 1.6, 3], [3.2, -0.5, 1.2, 1.15, 1.6, 0], [0, -1, 2.9, 3, 1.4, 2]] as const) { g.box(w, h, d, ORE.rock[k], x, h / 2 - 0.05, z, [0, (r() - 0.5) * 0.24, (r() - 0.5) * 0.06], 0.07); g.box(w * 0.78, 0.4, d * 0.76, k % 2 ? '#978f9a' : '#877f8c', x + (r() - 0.5) * 0.2, h + 0.08, z, [0, r(), 0], 0.06); }
  // Rusty seams across the faces, with bright metal in them.
  for (const [x, y, z, w, a] of [[-2.35, 0.75, -0.56, 1.5, 0.3], [-2.6, 1.55, -0.6, 1.2, 0.2], [2.35, 0.7, -0.56, 1.5, -0.32], [2.6, 1.45, -0.6, 1.2, -0.2], [-1.15, 2.75, -0.3, 0.7, -0.5], [1.1, 2.7, -0.3, 0.8, 0.5]] as const) { g.box(w, 0.32, 0.3, ORE.rust[Math.floor(r() * 4)], x, y, z, [0, 0, a], 0.08); for (let i = 0; i < 4; i++) { const q = (i - 1.5) * w * 0.24; g.box(0.17, 0.1, 0.1, ORE.seam, x + q * Math.cos(a), y + q * Math.sin(a) + (r() - 0.5) * 0.16, z + 0.16, [0, 0, r() * 3]); } }
  for (const [x, z, q] of [[-3.2, 0.7, 0.34], [-2.9, 1.15, 0.22], [3.3, 0.65, 0.3], [2.8, 0.45, 0.22], [-1.75, -0.05, 0.28], [1.8, -0.05, 0.26]] as const) oreLump(g, r, x, q * 0.6 + 0.08, z, q);
  // The mouth: dark inside, frames of thick timber one behind the other, and wedges.
  g.box(1.75, 2.3, 0.5, '#17131a', 0, 1.2, -0.42); g.box(1.3, 1.9, 0.06, '#0d0a10', 0, 1, -0.14);
  for (const [z, w, h] of [[-0.02, 1.02, 2.4], [0.72, 1.1, 2.5]] as const) { for (const k of [-1, 1]) { g.box(0.28, h, 0.28, T[k > 0 ? 0 : 1], k * w, h / 2, z, [0, 0, k * 0.05]); g.box(0.16, 0.8, 0.16, T[2], k * (w - 0.3), h - 0.3, z, [0, 0, k * 0.78]); } g.box(w * 2 + 0.8, 0.32, 0.36, T[2], 0, h + 0.12, z); for (const k of [-1, 1]) { g.cyl(0.11, 0.11, 0.38, 7, '#d8b283', k * (w + 0.3), h + 0.12, z, [Math.PI / 2, 0, 0]); } }
  for (let i = 0; i < 6; i++) g.box(0.4, 0.1, 1.15, T[i % 3], -1.05 + i * 0.42, 2.84, 0.38, [0.08, (r() - 0.5) * 0.06, 0]); g.at(0, 2.7, 0.93, 0, () => { g.box(0.09, 0.95, 0.07, '#aab1c2', 0, 0.42, 0.03, [0, 0, 0.75]); g.box(0.09, 0.95, 0.07, '#aab1c2', 0, 0.42, 0.06, [0, 0, -0.75]); for (const k of [-1, 1]) g.loft([[k * 0.05, 0.78, 0.06, 0.02], [k * 0.33, 0.78, 0.06, 0.07, 0.05], [k * 0.55, 0.6, 0.06, 0.015]], 5, '#8d95a8'); g.ball(0.1, C.gold, 0, 0.42, 0.11, 1); });
  g.box(0.5, 0.06, 0.06, '#3a3e4c', 1.48, 2.15, 0.82); g.box(0.26, 0.36, 0.26, '#3a3e4c', 1.66, 1.88, 0.82); g.box(0.29, 0.22, 0.2, '#ffcf6a', 1.66, 1.88, 0.82); g.box(0.2, 0.22, 0.29, '#ffcf6a', 1.66, 1.88, 0.82); g.cone(0.22, 0.18, 4, '#3a3e4c', 1.66, 2.15, 0.82, [0, 0.785, 0]);
  // Rails on sleepers, and a stop at the end.
  for (let i = 0; i < 8; i++) g.box(1.35, 0.1, 0.2, T[i % 3], 0, 0.17, -0.1 + i * 0.5, [0, (r() - 0.5) * 0.1, 0]); for (const k of [-1, 1]) g.box(0.09, 0.1, 3.85, '#8d95a8', k * 0.42, 0.26, 1.7); g.box(1.4, 0.24, 0.22, T[2], 0, 0.52, 3.43); for (const k of [-1, 1]) { g.box(0.2, 0.62, 0.2, T[0], k * 0.5, 0.35, 3.43); g.box(0.14, 0.7, 0.14, T[1], k * 0.5, 0.32, 3.21, [0.6, 0, 0]); }
  // The winding frame on the hill.
  g.at(0, 3.5, -2.2, Math.PI / 2, () => { for (const x of [-0.42, 0.42]) { for (const k of [-1, 1]) g.box(0.17, 2.4, 0.17, T[k > 0 ? 0 : 1], x, 1.1, k * 0.55, [-k * 0.42, 0, 0]); g.box(0.15, 0.15, 1.1, T[2], x, 0.75, 0); } for (const x of [-0.42, 0.42]) g.box(0.26, 0.24, 0.34, T[2], x, 2.18, 0); g.box(1.3, 0.14, 1.6, T[1], 0, 0.02, 0); }); g.box(0.05, 1.5, 0.05, '#c0a67c', 0.86, 4.9, -2.2); g.box(0.05, 1.5, 0.05, '#c0a67c', -0.86, 4.9, -2.2);
  g.box(0.13, 2.6, 0.13, T[2], -2.55, 3.3, -1.3); g.ball(0.12, C.gold, -2.55, 4.65, -1.3, 1); g.box(1, 0.09, 0.09, T[2], -2.55, 4.4, -1.24); g.at(-2.55, 4.38, -1.17, 0, () => cloth(g, s, 0.85, 1.5));
  // Ore that waits to be fetched, tools, and spare timber.
  g.at(2.9, 0, 2.69, 0.1, () => { g.box(1.7, 0.1, 1.4, T[1], 0, 0.2, 0); for (const k of [-1, 1]) { g.box(1.7, 0.36, 0.09, T[0], 0, 0.36, k * 0.68); g.box(0.09, 0.36, 1.4, T[2], k * 0.82, 0.36, 0); } for (const [x, y, z, q] of [[-0.45, 0.5, -0.25, 0.36], [0.35, 0.5, -0.3, 0.38], [0, 0.52, 0.3, 0.38], [-0.5, 0.48, 0.32, 0.26], [0.52, 0.48, 0.3, 0.26], [0, 0.86, -0.02, 0.32]] as const) oreLump(g, r, x, y, z, q); });
  g.at(-2.95, 0, 2.7, -0.1, () => { for (let i = 0; i < 5; i++) g.cyl(0.15, 0.15, 2, 7, T[i % 3], 0, 0.28 + (i > 2 ? 0.27 : 0), (i % 3) * 0.32 - 0.32 + (i > 2 ? 0.16 : 0), [0, 0, Math.PI / 2]); g.cyl(0.04, 0.04, 1.2, 6, '#8a6343', 0.6, 0.85, 0.2, [0.3, 0, 0.5]); g.loft([[0.05, 1.16, 0.38, 0.02], [0.32, 1.4, 0.38, 0.06], [0.62, 1.42, 0.38, 0.02]], 5, '#9aa2b4'); });
  return g.ground(0.62, 2);
}
/** The smithy: a small house, an open hearth under a brick hood, bellows, an anvil, water, and finished arms on a rack. */
export const FLUE = [2.05, 7.2, -2.15] as const;
export function smithyGeo(side: Side, great=false) {
  const g = new Geo(62), r = rng(33), s = WORN[side], brick = ['#7c4a40', '#8b5447', '#6d4039', '#96604f'], T = ['#6a4c3e', '#7a5846', '#584036'], iron = '#5a6072';
  soil(g, r, 7.5, 7.3, ['#6f6660', '#7a706a', '#655d58'], '#7d7a62', 0.13); for (let i = 0; i < 9; i++) for (let k = 0; k < 5; k++) if (r() > 0.2) g.box(0.62, 0.1, 0.62, ['#8a8794', '#7b7887', '#9794a0'][Math.floor(r() * 3)], -0.6 + i * 0.5 - (k % 2) * 0.2, 0.13, -0.6 + k * 0.62, [0, (r() - 0.5) * 0.2, 0], 0.07);
  g.at(-2.22, 0, -1.6, 0, () => {
    const walls = g.pos.length;
    const w = 1.5, d = 1.75, top = 3.8; g.box(w * 2 + 0.3, 1.5, d * 2 + 0.3, C.stone, 0, 0.7, 0); masonry(g, r, w * 2 + 0.34, d * 2 + 0.34, 0.1, 1.45, 34); g.box(w * 2, top - 1.4, d * 2, '#d8c2a0', 0, 1.4 + (top - 1.4) / 2, 0, undefined, 0.02);
    for (const k of [-1, 1]) g.at(0, 0, 0, (k * Math.PI) / 2, () => { g.tri([-d, top, w], [d, top, w], [0, top + 1.8, w], '#d8c2a0'); for (const o of [-1, 0, 1]) g.box(0.2, top - 1.4, 0.15, T[0], o * (d - 0.1), 1.4 + (top - 1.4) / 2, w + 0.04); g.box(d * 2, 0.22, 0.18, T[2], 0, top, w + 0.04); g.box(0.18, 1.4, 0.14, T[0], 0, top + 0.75, w + 0.02); }); for (const o of [-1, 1]) g.box(0.2, top - 1.4, 0.16, T[0], o * (w - 0.1), 1.4 + (top - 1.4) / 2, d + 0.04); g.box(w * 2, 0.22, 0.18, T[2], 0, top - 0.06, d + 0.04);
    g.underLedge(walls, top, 1.25, 0.44);
    gable(g, r, w, d, top, 1.8, ['#4e566a', '#59627a', '#626c84'], false); g.at(-0.62, 0.12, d + 0.17, 0, () => door(g, 1.05, 2.1, '#5b3d2f')); g.box(0.75, 0.7, 0.08, '#ffcf7a', 0.78, 2.3, d + 0.03); for (const a of [-0.37, 0, 0.37]) g.box(0.07, 0.75, 0.1, T[2], 0.78 + a, 2.3, d + 0.06); g.box(0.85, 0.07, 0.1, T[2], 0.78, 2.3, d + 0.07); g.box(0.95, 0.12, 0.26, T[1], 0.78, 1.88, d + 0.12);
    // A golden anvil over the roof: nobody has to ask what is made here.
    g.at(0, top + 2.15, 0.1, 0, () => { for (const x of [-0.4, 0.4]) g.box(0.13, 0.9, 0.13, T[2], x, -0.4, 0); g.box(1.15, 0.18, 0.5, '#c9962f', 0, 0.12, 0); g.box(0.5, 0.34, 0.36, '#d9a53c', 0, 0.36, 0); g.box(1.3, 0.32, 0.5, '#e6b448', 0.05, 0.66, 0); g.loft([[0.65, 0.7, 0, 0.13, 0.2], [1.05, 0.76, 0, 0.09, 0.13], [1.35, 0.82, 0, 0.02]], 7, '#e6b448'); g.box(0.09, 1.15, 0.09, '#8a6343', -0.3, 1.18, 0.05, [0, 0, 0.7]); g.box(0.52, 0.3, 0.3, '#aab1c2', -0.65, 1.58, 0.05, [0, 0, 0.7]); });
  });
  // The lean-to over the hearth: posts and slates, open on three sides.
  for (const [x, z] of [[3.45, -3.3], [3.45, -0.42], [-0.35, -0.42]]) { g.box(0.24, 3.3, 0.24, T[0], x, 1.65, z); g.box(0.4, 0.2, 0.4, C.stone, x, 0.18, z); }
  g.box(4.1, 0.2, 0.22, T[2], 1.55, 3.3, -0.42); for (const [x, k] of [[3.2, -1], [-0.1, 1]]) g.box(0.13, 0.8, 0.13, T[1], x, 3, -0.42, [0, 0, -k * 0.78]); for (let i = 0; i < 9; i++) { const x = -0.4 + i * 0.47; if (Math.abs(x - 2.05) < 0.75) { g.box(0.46, 0.1, 0.95, ['#4e566a', '#59627a', '#626c84'][i % 3], x, 3.5, -0.08, [0.28, 0, 0]); continue; } for (let k = 0; k < 4; k++) g.box(0.46, 0.1, 1.02, ['#4e566a', '#59627a', '#626c84'][(i * 2 + k) % 3], x, 4.4 - k * 0.29, -3.1 + k * 0.95, [0.28, 0, 0], 0.06); }
  // The hearth with its brick hood, which narrows into the chimney.
  g.at(2.05, 0, -2.15, 0, () => {
    g.box(2.3, 1.05, 1.9, C.stoneDark, 0, 0.52, 0); masonry(g, r, 2.34, 1.94, 0.1, 1, 20); g.box(2.45, 0.16, 2.05, C.stoneLight, 0, 1.08, 0); g.box(1.7, 0.1, 1.3, '#2a1c1c', 0, 1.18, 0.1);
    for (const k of [-1, 1]) g.box(0.36, 1.05, 1.5, brick[k > 0 ? 0 : 1], k * 0.95, 1.65, -0.2, undefined, 0.05); g.box(2.2, 1.05, 0.3, '#3a2622', 0, 1.65, -0.8); g.box(2.35, 0.22, 1.7, C.stoneLight, 0, 2.25, -0.08);
    for (let y = 0; y < 11; y++) { const w = y < 5 ? 1.02 - y * 0.11 : 0.5, d = y < 5 ? 0.76 - y * 0.055 : 0.5, n = y < 5 ? 4 - Math.floor(y / 2) : 2, h = 2.55 + y * 0.4; for (let q = 0; q < 4; q++) g.at(0, 0, -0.1, q * 1.5708, () => { const a = q % 2 ? d : w, b = q % 2 ? w : d; for (let i = 0; i < n; i++) g.box((a * 2) / n - 0.03, 0.37, 0.26, brick[Math.floor(r() * 4)], -a + ((i + 0.5) * a * 2) / n, h, b - 0.08, undefined, 0.06); }); } g.box(1.25, 0.2, 1.25, C.stoneLight, 0, 6.86, -0.1); g.box(0.66, 0.16, 0.66, '#2a1c1c', 0, 6.98, -0.1);
    g.at(0, 2.75, 0.72, 0, () => { g.loft([[-0.42, 0.42, 0, 0.05], [-0.4, 0.05, 0, 0.07], [-0.2, -0.24, 0, 0.09], [0.2, -0.24, 0, 0.09], [0.4, 0.05, 0, 0.07], [0.42, 0.42, 0, 0.05]], 6, '#aab1c2'); });
  });
  if(great) {
    g.at(2.05,0,-2.25,0,()=>{
      for(let i=0;i<5;i++)g.box(1.22+i*.064,.38,1.22+i*.064,brick[i%4],0,7.12+i*.39,0);
      for(const y of [5.4,6.47,7.32,8.48,8.96])g.box(y<7?1.25:1.7,.16,y<7?1.25:1.7,y===8.48?C.gold:iron,0,y,0);
      for(const k of [-1,1])for(const j of [-1,1])g.box(.14,2.04,.14,iron,k*.69,7.91,j*.69);
      g.box(1.25,.07,1.25,'#281f24',0,9.07,0);
      g.at(0,8.38,.8,0,()=>cloth(g,s,.91,.94));
      for(const k of [-1,1]) {
        g.box(.17,1.51,.19,iron,k*1.04,1.62,.61);
        g.box(.32,.23,.32,C.gold,k*1.04,2.26,.62);
        g.box(.21,1.51,.22,iron,k*.73,5.04,.18,[0,0,-k*.32]);
      }
      g.box(2.51,.21,.23,iron,0,2.28,.6);
    });
    g.at(-1.11,4.11,1.21,.04,()=>cloth(g,s,.97,1.51));
    g.box(.12,4.17,.12,C.timberDark,-1.11,2.1,1.05);
    g.ball(.15,C.gold,-1.11,4.25,1.05);
  }
  // The stump of the anvil, the anvil, the barrel, and a grindstone frame.
  g.cyl(0.46, 0.54, 0.62, 10, '#7a553c', 1.75, 0.42, 1.55, undefined, 0.08); g.cyl(0.4, 0.4, 0.04, 10, '#c49a6c', 1.75, 0.74, 1.55); g.cyl(0.53, 0.53, 0.09, 10, iron, 1.75, 0.55, 1.55);
  g.at(1.75, 0.76, 1.55, 0, () => { g.box(0.75, 0.12, 0.42, '#4a4f60', 0, 0.06, 0); g.box(0.36, 0.2, 0.28, iron, 0, 0.2, 0); g.box(0.86, 0.22, 0.4, '#747b90', 0.02, 0.4, 0); g.box(0.84, 0.03, 0.36, '#b4bacb', 0.02, 0.52, 0); g.loft([[-0.41, 0.42, 0, 0.1, 0.17], [-0.61, 0.45, 0, 0.07, 0.11], [-0.76, 0.49, 0, 0.015]], 7, '#747b90'); });
  g.loft([[3.1, 0.1, 1.55, 0.4], [3.1, 0.55, 1.55, 0.48], [3.1, 1, 1.55, 0.42]], 11, '#8a6343'); for (const y of [0.3, 0.82]) g.cyl(0.48, 0.48, 0.08, 11, iron, 3.1, y, 1.55); g.cyl(0.37, 0.37, 0.04, 11, '#5a8fb4', 3.1, 0.97, 1.55);
  g.at(-0.74, 0, 2.5, 0.17, () => { for (const x of [-0.22, 0.22]) { for (const k of [-1, 1]) g.box(0.1, 1, 0.1, T[1], x, 0.52, k * 0.3, [-k * 0.42, 0, 0]); } g.box(0.7, 0.08, 0.9, T[0], 0, 0.32, 0); g.loft([[0, 0.38, -0.02, 0.18, 0.3], [0, 0.55, -0.02, 0.2, 0.34]], 6, '#5b3d2f'); });
  // Charcoal in a bin, bars of iron, and a rack that fills with arms.
  g.at(3.1, 0, 3.05, 0, () => { g.box(1.15, 0.5, 0.9, T[2], 0, 0.36, 0); for (let i = 0; i < 9; i++) g.lump(0.2, i % 2 ? '#2b2830' : '#3a3640', (i % 3 - 1) * 0.32, 0.66 + (i === 4 ? 0.14 : 0), (Math.floor(i / 3) - 1) * 0.24, 0.2, 0, 0.8); });
  g.at(1.82, 0, 3.2, 0.1, () => { for (const x of [-0.45, 0.45]) g.box(0.14, 0.14, 0.7, T[1], x, 0.2, 0); for (let i = 0; i < 5; i++) g.box(1.35, 0.11, 0.15, i % 2 ? '#8d95a8' : '#7d8498', (i % 2) * 0.06, 0.33 + (i > 2 ? 0.12 : 0), (i % 3 - 1) * 0.2 + (i > 2 ? 0.1 : 0)); });
  g.at(-2.5, 0, 2.75, 0.12, () => { for (const x of [-1.05, 1.05]) { g.box(0.14, 1.75, 0.14, T[0], x, 0.9, 0); g.box(0.14, 0.12, 0.9, T[2], x, 0.18, 0); g.ball(0.1, C.gold, x, 1.82, 0, 1); } g.box(2.2, 0.12, 0.16, T[1], 0, 1.4, -0.06); g.box(2.2, 0.12, 0.34, T[1], 0, 0.3, 0.05); g.at(0, 1.3, -0.12, Math.PI, () => cloth(g, s, 0.9, 0.9)); });
  g.at(-3.6, 1.9, -1.6, -Math.PI / 2, () => { for (const x of [-0.8, 0.8]) { g.cyl(0.46, 0.46, 0.1, 12, s.trim, x, 0, 0.12, [Math.PI / 2, 0, 0]); g.cyl(0.38, 0.38, 0.14, 12, s.main, x, 0, 0.12, [Math.PI / 2, 0, 0]); g.ball(0.13, C.steel, x, 0, 0.2, 1); } });
  return g.ground(0.62, 2.2);
}
/** Something finished on the rack of the smithy: swords, an axe, a spear. */
const armsGeo = (n: number) => { const g = new Geo(90 + n); if (n % 3 === 2) { g.cyl(0.04, 0.04, 2.3, 6, '#8a6343', 0, 0.95, 0); g.loft([[0, 2.05, 0, 0.05], [0, 2.25, 0, 0.12, 0.05], [0, 2.7, 0, 0.012]], 6, '#c9cfdd'); g.cyl(0.055, 0.055, 0.12, 6, C.gold, 0, 2.05, 0); } else { g.loft([[0, -0.08, 0, 0.015], [0, 0.12, 0, 0.09, 0.035], [0, 1.05, 0, 0.1, 0.035]], 6, '#c9cfdd'); g.box(0.42, 0.09, 0.1, n % 2 ? C.gold : '#8d95a8', 0, 1.1, 0); g.cyl(0.045, 0.045, 0.3, 6, '#5b3d2f', 0, 1.28, 0); g.ball(0.08, C.gold, 0, 1.48, 0, 1); } return g; };
/** Parts that move on their own: the saw, the load of the crane, the flag of the barracks. */
export interface Moving { mark?: number; geo: (side: Side) => Geo; at: [number, number, number]; turn: number; /** `kick` jumps to 1 with every stroke of the worker and fades; `given` counts what he has laid out. */ move: (o: THREE.Object3D, t: number, busy: boolean, kick: number, given: number) => void }
/** Where the cart is: `p` runs from 0 to 1 over a round. It only turns back when the round is done. */
const trolley = (o: THREE.Object3D, t: number, busy: boolean) => { const d = o.userData, k = Math.min(0.1, Math.max(0, t - (d.t ?? t))); d.t = t; d.p ??= 0; if (busy || d.p > 0) d.p += k / 15; if (d.p >= 1) d.p = 0; const s = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); }, p = d.p; return 2.7 - 3.5 * (s((p - 0.18) / 0.22) - s((p - 0.6) / 0.24)); };
const liftStone = (t: number, busy: boolean) => 1.75 + (busy ? Math.sin(t * 0.7) * 0.75 : -1);
export const MOVING: Partial<Record<string, Moving[]>> = {
  playground: [{ geo: plankGeo, at: PLANK_AT, turn: 0, move: () => { /* the pups do that */ } }],
  ...militaryMotion,
  ...civicMotion,
  mill: [{ geo: sails, at: [0, 5.75, 1.72], turn: 0, move: (o, t, busy) => { const d = o.userData, k = Math.min(0.1, Math.max(0, t - (d.t ?? t))); d.t = t; d.v = (d.v ?? 0) + ((busy ? 1.15 : 0.16) - (d.v ?? 0)) * Math.min(1, k * 0.8); o.rotation.z -= d.v * k; } },
    // The upper stone turns with the sails, and flour piles up in the bin.
    { geo: () => { const g = new Geo(78); g.cyl(0.86, 0.9, 0.3, 14, '#b4b7c3', 0, 0, 0, undefined, 0.05); for (let i = 0; i < 6; i++) g.box(0.08, 0.05, 0.5, '#8d91a2', Math.sin(i * 1.047) * 0.55, 0.16, Math.cos(i * 1.047) * 0.55, [0, i * 1.047, 0]); g.cyl(0.18, 0.18, 0.34, 8, '#3a2f2c', 0, 0.02, 0); return g; }, at: [1.95, 0.56, 2.9], turn: 0, move: (o, t, busy) => { const d = o.userData, k = Math.min(0.1, Math.max(0, t - (d.t ?? t))); d.t = t; d.v = (d.v ?? 0) + ((busy ? 2.4 : 0.1) - (d.v ?? 0)) * Math.min(1, k * 0.9); o.rotation.y += d.v * k; } },
    { geo: () => new Geo(79).lump(0.62, '#f8f4ea', 0, 0, 0, 0.12, 2, 0.6, 0.02), at: [-1.85, 0.42, 3.1], turn: 0, move: (o, _t, _b, kick, given) => { const s = o.scale.y + ((0.55 + given * 0.14) - kick * 0.12 - o.scale.y) * 0.12; o.scale.set(0.8 + s * 0.2, s, 0.72 + s * 0.12); } }],
  quarry: [
    // Only the rope changes length. Stretching the whole load would distort the stone.
    { geo: () => new Geo(72).box(0.06, 1, 0.06, '#c0a67c', 0, -0.5, 0),
      at: [-2.75, 4.85, 3.41], turn: 0,
      move: (o, t, busy) => { o.scale.y = 4.85 - liftStone(t, busy) - 0.4; } },
    { geo: () => {
        const g = new Geo(72);
        g.box(0.9, 0.7, 0.8, '#b4b7c3', 0, 0, 0, undefined, 0.09);
        for (const q of [-0.3, 0.3]) {
          g.box(0.06, 0.8, 0.86, '#c0a67c', q, 0, 0);
          g.box(0.45, 0.065, 0.065, '#c0a67c', q / 2, 0.53, 0, [0,0,-Math.sign(q)*0.74]);
        }
        return g;
      }, at: [-2.75, 1.95, 3.41], turn: -0.26,
      move: (o, t, busy) => { o.position.y = liftStone(t, busy); o.rotation.y = -0.26 + Math.sin(t * 0.5) * 0.5; } },
  ],
  barracks: [{ geo: (side) => { const g = new Geo(73), s = WORN[side], n = 5; for (let i = 0; i < n; i++) { const x = i * 0.48, z = Math.sin(i * 1.3) * 0.1, z2 = Math.sin((i + 1) * 1.3) * 0.1, h = 0.62 - i * 0.03; for (const f of [1, -1]) { const a = [x, h, z], b = [x, -h, z], c = [x + 0.48, -h + 0.03, z2], d = [x + 0.48, h - 0.03, z2]; if (f > 0) g.quad(b, c, d, a, i === 1 ? s.trim : s.main, i % 2 ? 0.94 : 1.05); else g.quad(a, d, c, b, i === 1 ? s.trim : s.main, i % 2 ? 0.94 : 1.05); } } return g; }, at: [5.5, 4.75, -1], turn: 0, move: (o, t) => { const g = gustAt(o.matrixWorld.elements[12], o.matrixWorld.elements[14]); o.rotation.y = (Math.sin(t * 1.7) * 0.22 + Math.sin(t * 3.9) * 0.08) * (1 - g * 0.75) + Math.sin(t * 19) * 0.05 * g; o.scale.x = 1 + Math.sin(t * 5.2) * 0.035 * (1 - g) + g * 0.06; } },
    // Two men of straw on a post. A blow knocks them back, and they swing until they are still.
    ...[1.7, 5.5].map((z): Moving => ({ geo: (side) => { const g = new Geo(82), s = WORN[side]; g.box(0.17, 2.1, 0.17, C.timberDark, 0, 0.95, 0); g.box(0.14, 0.14, 1.7, C.timberDark, 0, 1.45, 0); g.loft([[0, 0.6, 0, 0.27, 0.3], [0, 1.15, 0, 0.34, 0.42], [0, 1.65, 0, 0.24, 0.32]], 8, '#d2b06a'); for (const y of [0.85, 1.4]) g.cyl(0.36, 0.36, 0.07, 8, '#8a5a34', 0, y, 0); g.ball(0.27, '#dcbf7e', 0, 1.98, 0, 1); g.cone(0.34, 0.3, 8, '#8f93a2', 0, 2.25, 0); g.cyl(0.42, 0.42, 0.1, 11, s.main, 0.32, 1.2, -0.62, [0, 0, Math.PI / 2]); g.ball(0.1, C.gold, 0.4, 1.2, -0.62, 1); for (let i = 0; i < 6; i++) g.box(0.03, 0.3, 0.03, '#e0c27c', Math.cos(i) * 0.2, 0.5, Math.sin(i) * 0.24, [Math.sin(i) * 0.4, 0, Math.cos(i) * 0.4]); return g; }, at: [-4.1, 0.1, z], turn: 0, move: (o, t, _b, kick) => { const d = o.userData, k = Math.min(0.1, Math.max(0, t - (d.t ?? t))); d.t = t; if (kick > 0.95 && !d.hit) { d.v = (d.v ?? 0) + 3.4; d.hit = true; } if (kick < 0.5) d.hit = false; d.v = ((d.v ?? 0) - (d.a ?? 0) * 120 * k) * Math.exp(-3.4 * k); d.a = (d.a ?? 0) + d.v * k; o.scale.setScalar(1.18); o.rotation.z = d.a; } })),
    // The arrow in flight. It stays in the butt until the next one leaves the string.
    { geo: () => { const g = new Geo(83); g.cyl(0.02, 0.02, 1.1, 5, '#d2b184', 0, 0, 0, [Math.PI / 2, 0, 0]); for (const a of [0, 1.57]) g.box(0.15, 0.02, 0.22, '#efe6d2', 0, 0, 0.45, [0, 0, a]); return g; }, at: [4, 1.6, 1.2], turn: 0, move: (o, t, _b, kick) => { const d = o.userData; if (kick > 0.95 && !d.hit) { d.t0 = t; d.hit = true; d.x = Math.sin(t * 7.1) * 0.32; d.y = Math.cos(t * 5.3) * 0.32; } if (kick < 0.5) d.hit = false; const k = Math.min(1, (t - (d.t0 ?? -9)) / 0.24); o.visible = d.t0 !== undefined; o.position.set(4 + (d.x ?? 0) * k, 1.75 + ((d.y ?? 0) - 0.2) * k + Math.sin(k * Math.PI) * 0.22, 5.4 - 4.2 * k); } }],
  shaft: [
    // The cart waits at the end of the rails, goes back into the dark and comes out full.
    { geo: () => { const g = new Geo(84); g.loft([[0, 0.22, 0, 0.42, 0.5], [0, 0.72, 0, 0.54, 0.66]], 4, '#7a5846', undefined, 0.04); g.at(0, 0, 0, 0, () => { for (const k of [-1, 1]) { g.box(0.86, 0.09, 0.07, '#5a6072', 0, 0.72, k * 0.48); g.box(0.07, 0.09, 1, '#5a6072', k * 0.42, 0.72, 0); for (const z of [-0.32, 0.32]) { g.cyl(0.17, 0.17, 0.08, 10, '#4a4f60', k * 0.42, 0.17, z, [0, 0, Math.PI / 2]); g.cyl(0.06, 0.06, 0.1, 6, '#aab1c2', k * 0.42, 0.17, z, [0, 0, Math.PI / 2]); } } }); return g; }, at: [0, 0.3, 2.7], turn: 0, move: (o, t, busy) => { o.position.z = trolley(o, t, busy); } },
    { geo: () => { const g = new Geo(85), r = rng(4); for (const [x, y, z, q] of [[-0.18, 0.74, -0.2, 0.26], [0.18, 0.74, -0.18, 0.25], [0, 0.76, 0.2, 0.28], [0, 0.98, 0, 0.22]] as const) oreLump(g, r, x, y, z, q); return g; }, at: [0, 0.3, 2.7], turn: 0, move: (o, t, busy) => { o.position.z = trolley(o, t, busy); const p = o.userData.p as number; o.visible = p > 0.5 || p < 0.18; } },
    { geo: () => { const g = new Geo(86); g.cyl(0.2, 0.2, 0.34, 8, '#4a4f60', 0, 0, 0, [0, 0, Math.PI / 2]); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.box(0.2, 0.14, 0.48, i % 2 ? '#8a6448' : '#7d5a40', 0, Math.cos(a) * 0.86, Math.sin(a) * 0.86, [a, 0, 0]); } for (let i = 0; i < 4; i++) g.box(0.09, 1.7, 0.09, '#8d95a8', 0, 0, 0, [(i * Math.PI) / 4, 0, 0]); return g; }, at: [0, 5.68, -2.2], turn: Math.PI / 2, move: (o, t, busy) => { o.rotation.order = 'YXZ'; const d = o.userData, k = Math.min(0.1, Math.max(0, t - (d.t ?? t))); d.t = t; d.v = (d.v ?? 0) + ((busy ? 1.7 : 0) - (d.v ?? 0)) * Math.min(1, k * 1.2); o.rotation.x += d.v * k; } }],
  smithy: [
    // Coals that glow up with every breath of the bellows.
    { geo: () => { const g = new Geo(87), r = rng(6); for (let i = 0; i < 12; i++) g.lump(0.17, i % 3 ? '#ff7a2c' : '#5a2c26', (r() - 0.5) * 1.1, 0.04, (r() - 0.5) * 0.8, 0.2, 0, 0.7); for (const [x, h, c] of [[-0.3, 0.55, '#ff8a2c'], [0.3, 0.6, '#ff9a3c'], [0, 0.85, '#ffb44c'], [-0.12, 0.5, '#ffe07a'], [0.15, 0.42, '#ffe89a']] as const) g.cone(0.21, h, 5, c, x, 0.05 + h / 2, c > '#ffd' ? 0.14 : 0, undefined, 0.02); return g; }, at: [2.05, 1.24, -1.85], turn: 0, move: (o, t, busy, kick) => { const d = o.userData, k = busy ? 0.8 + kick * 0.6 : 0.3; d.k = (d.k ?? 0.3) + (k - (d.k ?? 0.3)) * 0.2; o.scale.set(0.9 + d.k * 0.15 + Math.sin(t * 9) * 0.06, d.k * (1 + Math.sin(t * 13) * 0.14 + Math.sin(t * 7.3) * 0.1), 1); } },
    // The bellows: the upper board and its lever sink under the hands and rise again.
    { geo: () => { const g = new Geo(88); g.box(0.95, 0.1, 0.85, '#7a5846', 0, 0.42, 0); for (let i = 0; i < 4; i++) g.box(0.84 - (i % 2) * 0.12, 0.1, 0.74 - (i % 2) * 0.1, i % 2 ? '#4a2f28' : '#6b4236', 0, 0.05 + i * 0.1, 0); g.box(0.09, 0.09, 1.25, '#8a6448', 0, 0.55, 0.42, [-0.12, 0, 0]); g.box(0.5, 0.09, 0.09, '#a07a58', 0, 0.63, 1.02); return g; }, at: [0.35, 0.72, -1.85], turn: 0, move: (o, _t, _b, kick) => { const w = 1 - Math.sin(Math.min(1, kick) * Math.PI) * 0.62; o.scale.y += (w - o.scale.y) * 0.4; } },
    // The glowing blade on the anvil, held with tongs. It cools down until the hammer comes back.
    { geo: () => { const g = new Geo(89); g.loft([[-0.52, 0, 0, 0.02], [-0.3, 0, 0, 0.035, 0.08], [0.5, 0, 0, 0.035, 0.075]], 5, '#ffb03c', undefined, 0.02); g.box(0.5, 0.045, 0.06, '#ffe89a', -0.05, 0.03, 0); for (const k of [-1, 1]) g.box(0.05, 0.05, 1, '#4a4f60', 0.5 + k * 0.05, 0.02 + k * 0.02, -0.42, [0.14, k * 0.1, 0]); return g; }, at: [1.75, 1.34, 1.5], turn: 0, move: (o, t, _b, kick) => { const d = o.userData; if (kick > 0.9) d.t0 = t; o.visible = t - (d.t0 ?? -9) < 1.3; o.position.y = 1.34 + Math.max(0, kick - 0.8) * 0.12; o.rotation.z = Math.max(0, kick - 0.75) * 0.12; } },
    // Steam over the barrel when the blade goes in.
    { geo: () => { const g = new Geo(80); for (const [x, y, z, q] of [[0, 0, 0, 0.36], [0.28, 0.35, 0.06, 0.3], [-0.24, 0.42, 0, 0.32], [0.05, 0.8, -0.06, 0.34], [0.2, 1.2, 0, 0.24]] as const) g.lump(q, '#f1f4fa', x, y, z, 0.15, 1, 0.9, 0.02); return g; }, at: [3.1, 1.05, 1.55], turn: 0, move: (o, t, _b, kick) => { const d = o.userData; if (kick > 0.9) d.t0 = t; const a = (t - (d.t0 ?? -9)) / 1.5; o.visible = a >= 0 && a < 1; if (o.visible) { o.scale.setScalar(Math.sin(Math.min(1, a * 1.1 + 0.08) * Math.PI) * 0.95 + 0.02); o.position.y = 1.05 + a * 1.3; o.rotation.y = a * 1.5; } } },
    { geo: () => { const g = new Geo(81); g.cyl(0.44, 0.44, 0.16, 16, '#a9a5a0', 0, 0, 0, [0, 0, Math.PI / 2], 0.05); g.cyl(0.09, 0.09, 0.6, 7, '#4a4f60', 0, 0, 0, [0, 0, Math.PI / 2]); g.box(0.06, 0.34, 0.07, '#4a4f60', 0.32, -0.15, 0); g.box(0.2, 0.06, 0.06, '#a07a58', 0.42, -0.3, 0); return g; }, at: [-0.5, 1, 2.5], turn: 0.35, move: (o, t, busy) => { const d = o.userData, k = Math.min(0.1, Math.max(0, t - (d.t ?? t))); d.t = t; d.v = (d.v ?? 0) + ((busy ? 0.8 : 0) - (d.v ?? 0)) * Math.min(1, k); o.rotation.order = 'YXZ'; o.rotation.x += d.v * k; } },
    ...[0, 1, 2, 3, 4].map((n): Moving => ({ geo: () => armsGeo(n), at: [-3.32 + n * 0.41, 0.36, 2.98 - n * 0.05], turn: 0.12, move: (o, _t, _b, _k, given) => { const s = o.scale.x + ((n < given ? 1 : 0.001) - o.scale.x) * 0.16; o.scale.setScalar(s); o.rotation.x = -0.08; } })),
  ],
  bakery: [
    // Flames in the mouth of the oven.
    { geo: () => { const g = new Geo(75); for (const [x, h, c] of [[-0.3, 0.5, '#ff8a2c'], [0.28, 0.56, '#ff9a3c'], [0, 0.72, '#ffb44c'], [-0.12, 0.42, '#ffe07a'], [0.14, 0.36, '#ffe89a']] as const) g.cone(0.2, h, 5, c, x, h / 2, c === '#ffe07a' || c === '#ffe89a' ? 0.12 : 0, undefined, 0.02); return g; }, at: [2, 0.96, 0.3], turn: 0, move: (o, t, busy) => { const k = busy ? 1 : 0.45; o.scale.set(1 + Math.sin(t * 9) * 0.08, k * (1 + Math.sin(t * 13) * 0.16 + Math.sin(t * 7.3) * 0.1), 1); } },
    // The dough gives way under the hands.
    { mark: 1, geo: () => { const g = new Geo(76); g.lump(0.46, '#f6ead0', 0, 0, 0, 0.1, 2, 0.55, 0.03); return g; }, at: [3.05, 1.23, 3.29], turn: 0, move: (o, t, _, kick) => { o.scale.set(1 + kick * 0.28, 1 - kick * 0.45, 1 + kick * 0.12); o.rotation.y = Math.sin(t * 0.4) * 0.5; } },
    // Fresh loaves gather on the counter; when it is full, they have all been sold to the army.
    ...[0, 1, 2, 3, 4].map((n): Moving => ({ geo: () => { const g = new Geo(77 + n); for (let i = 0; i < 4; i++) loaf(g, (i % 2) * 0.24, 0, i < 2 ? -0.16 : 0.16, i + n, 0.17); return g; }, at: [-3.39 + n * 0.49, 1.31, 3.36], turn: 0, move: (o, _t, _b, _k, given) => { const s = o.scale.x + ((n < given ? 1 : 0.001) - o.scale.x) * 0.16; o.scale.setScalar(s); } })),
  ],
};
/** A cave under heaped rocks, with bones in front of it. The mouth faces the camera. */
export function lairGeo(rock: string) {
  const g = new Geo(54), r = rng(18), dark = `#${new THREE.Color(rock).multiplyScalar(0.62).getHexString()}`, mid = `#${new THREE.Color(rock).multiplyScalar(0.82).getHexString()}`;
  g.lump(3.2, mid, 0, 1, -0.9, 0.2, 2, 0.85, 0.1, true); for (const [x, y, z, s] of [[-2.7, 0.9, 0.6, 1.7], [2.8, 0.8, 0.5, 1.8], [-1.9, 2.6, -0.4, 1.5], [1.8, 2.7, -0.6, 1.6], [0, 3.3, -0.3, 1.5], [-3.4, 0.3, -1.6, 1.3], [3.5, 0.3, -1.7, 1.2], [0.2, 0.9, -3.3, 1.8]] as const) g.lump(s, r() > 0.5 ? rock : mid, x, y, z, 0.24, 1, 0.9, 0.1, true);
  g.at(0, 0, 2.0, 0, () => { g.loft([[0, 1.05, -1.6, 1.4, 1.25], [0, 1.1, 0.35, 1.5, 1.35]], 10, '#15111a'); g.lump(0.9, dark, 0, 2.7, 0.1, 0.2, 1, 0.6); for (let i = 0; i < 5; i++) g.cone(0.16 + r() * 0.1, 0.6 + r() * 0.4, 5, rock, -1 + i * 0.5, 2.25 - Math.abs(i - 2) * 0.12, 0.45, [Math.PI, 0, 0]); }); for (const x of [-0.45, 0.45]) g.ball(0.11, '#ffcf4a', x, 1.25, 2.4, 1);
  for (let i = 0; i < 7; i++) { const x = (r() - 0.5) * 5, z = 3.2 + r() * 1.4; g.at(x, 0.12, z, r() * 6, () => { g.cyl(0.06, 0.06, 1, 5, '#efe6d2', 0, 0, 0, [Math.PI / 2, 0, 0]); for (const k of [-1, 1]) g.ball(0.12, '#f6efdf', 0, 0, k * 0.5); }); } g.at(1.5, 0.3, 3.5, 0.5, () => { g.lump(0.36, '#f2ead8', 0, 0, 0, 0.05, 1, 0.9); for (const k of [-1, 1]) g.ball(0.1, '#2a2026', k * 0.14, 0.05, 0.3); }); return g.ground(0.7, 2);
}
const rubble = (seed: number, tones: string[]) => { const g = new Geo(seed), r = rng(seed); for (let i = 0; i < 22; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 3.1; g.lump(0.25 + r() * 0.5, tones[i % tones.length], Math.cos(a) * d, 0.1, Math.sin(a) * d * 0.85, 0.25, 1, 0.65); } for (let i = 0; i < 6; i++) g.box(0.2, 0.2, 2 + r() * 1.6, i % 2 ? '#3f302a' : '#54402f', (r() - 0.5) * 4, 0.35 + r() * 0.4, (r() - 0.5) * 3, [(r() - 0.5) * 0.6, r() * 3, 0]); return g; };

/** Houses of the villages and lairs of beasts, in the order of `standing()` from the rules. */
export class Stands {
  group = new THREE.Group(); private all: { whole: THREE.Group; ruin: THREE.Mesh; smoke: THREE.Vector3[]; high: number[]; down: boolean; t: number; hp: number }[] = [];
  constructor(out: Built) {
    const mat = solidMat(), add = (x: number, z: number, body: THREE.BufferGeometry, light: Geo | null, smoke: THREE.Vector3[], tones: string[], i: number) => {
      const whole = new THREE.Group(), m = new THREE.Mesh(body, mat), ruin = new THREE.Mesh(rubble(90 + i, tones).build(), mat); m.castShadow = m.receiveShadow = ruin.castShadow = ruin.receiveShadow = true; whole.add(m); if (light) whole.add(lights(light)); ruin.position.set(x, height(x, z), z); ruin.visible = false; this.group.add(whole, ruin); this.all.push({ whole, ruin, smoke, high: smoke.map((p) => p.y), down: false, t: 9, hp: 1 });
    };
    HOUSES.forEach((h, i) => { const g = new Geo(40 + i), l = new Geo(2), own: Built = { ...out, chimneys: [], glows: [] }; house(own, g, l, h, i); out.chimneys.push(...own.chimneys); add(h.x, h.z, g.ground(0.62, 2.6).build(), l, own.chimneys, [C.stone, C.stoneDark, '#8a6a50'], i); });
    PACKS.forEach((p, i) => { const g = new Geo(1), rock = LAND[biomeAt(p)].rock; void g; const b = lairGeo(rock).build(); b.translate(p.x, height(p.x, p.z) - 0.1, p.z); add(p.x, p.z, b, null, [], [rock, C.stoneDark], 40 + i); });
    // The fire where people without work meet.
    HOMES.forEach((p) => this.group.add(campfire(out, { x: p.x, z: p.z + 3 })));
  }
  hp(i: number) { return this.all[i]?.hp ?? 1; }
  /** Sets the health of one of them; returns true when it has just fallen. */
  set(i: number, hp: number) { const q = this.all[i]; if (!q) return false; q.hp = hp; if (hp > 0 || q.down) return false; q.down = true; q.t = 0; for (const p of q.smoke) p.y = -60; return true; }
  reset() { for (const q of this.all) { q.down = false; q.hp = 1; q.t = 9; q.whole.visible = true; q.ruin.visible = false; q.whole.position.set(0, 0, 0); q.smoke.forEach((p, k) => { p.y = q.high[k]; }); } }
  update(dt: number) { for (const q of this.all) { if (!q.down || q.t > 2) continue; q.t += dt; const k = Math.min(1, q.t / 1.1); q.whole.position.y = -7.5 * k * k; q.whole.position.x = Math.sin(q.t * 40) * 0.08 * (1 - k); q.ruin.visible = q.t > 0.35; q.ruin.scale.y = Math.min(1, Math.max(0.01, (q.t - 0.35) * 2)); if (k >= 1) q.whole.visible = false; } }
}

const ramBody = (side: Side) => {
  const g = new Geo(61), s = WORN[side], r = rng(9); for (const x of [-1.05, 1.05]) { g.box(0.26, 0.3, 4.6, C.timber, x, 0.95, 0); for (const z of [-1.8, 0, 1.8]) g.box(0.2, 1.7, 0.2, C.timberDark, x, 1.8, z); g.box(0.22, 0.22, 4.4, C.timber, x, 2.6, 0); } for (const z of [-1.9, 1.9]) g.box(2.3, 0.24, 0.24, C.timber, 0, 0.95, z);
  // A steep roof of wet hides over the crew.
  for (const k of [-1, 1]) {
    const tilt = -k * 0.83;
    g.box(2.22, 0.1, 4.78, C.timberDark, k * 0.75, 3.14, 0, [0, 0, tilt]);
    for (let i = 0; i < 5; i++) {
      const z = (i - 2) * 0.95;
      for (let j = 0; j < 3; j++) {
        const c = i === 2 ? s.cloak : ['#7a5138', '#986846', '#875334'][(i + 2 * j) % 3];
        g.box(0.79, 0.11, 0.93, c, k * (0.32 + j * 0.49), 3.77 - j * 0.54, z, [0, 0, tilt]);
      }
      g.box(0.13, 0.16, 0.93, i === 2 ? s.trim : '#53515a', k * 1.57, 2.4, z);
      g.box(0.07, 0.08, 0.09, C.gold, k * 1.64, 2.4, z);
    }
    for (const z of [-2.32, -0.5, 0.5, 2.32])
      g.box(2.26, 0.09, 0.1, Math.abs(z) > 2 ? C.timber : s.trim, k * 0.89, 3.28, z, [0, 0, tilt]);
  }
  g.box(0.26, 0.26, 4.9, C.timberDark, 0, 3.98, 0); g.cone(0.2, 0.6, 5, C.gold, 0, 4.1, 2.5, [Math.PI / 2, 0, 0]);
  for (const f of [-1, 1]) g.at(0, 3.5, f * 2.42, f > 0 ? 0 : Math.PI, () => cloth(g, s, 0.8, 0.9)); for (const z of [-1.5, 1.5]) for (const x of [-0.3, 0.3]) g.box(0.05, 1.7, 0.05, '#c0a67c', x, 2.7, z * 0.75, [0, 0, x * 0.4]); void r; return g;
};
const ramLog = () => { const g = new Geo(62); g.loft([[0, 1.75, -2.5, 0.3], [0, 1.75, 0, 0.36], [0, 1.75, 2.6, 0.34]], 9, '#8a6343', undefined, 0.1); for (const z of [-1.1, 0, 1.1, 2.2]) g.band(0.4, 0.16, 9, '#4a4d5a', 0, 1.75, z, [Math.PI / 2, 0, 0]); g.loft([[0, 1.75, 2.5, 0.42], [0, 1.77, 3, 0.4], [0, 1.72, 3.4, 0.2]], 8, '#8a90a2'); for (const k of [-1, 1]) g.loft([[k * 0.3, 1.95, 2.8, 0.13], [k * 0.62, 2, 2.6, 0.12], [k * 0.72, 1.75, 2.85, 0.09], [k * 0.6, 1.6, 3.05, 0.04]], 6, '#c3c9d8'); return g; };
const carriageWheel = () => {
  const g = new Geo(63);
  // Four rotating wheels per engine. Join the rim segments directly so there
  // are no buried end caps between boards or inside the iron tyre.
  const point = (i: number, r: number, x: number) => [x, r * Math.cos(i * Math.PI / 8), r * Math.sin(i * Math.PI / 8)];
  for (let i = 0; i < 16; i++) {
    const next = i + 1, oak = i % 2 ? '#a8693c' : '#78432b';
    g.quad(point(i,.62,-.081), point(next,.62,-.081), point(next,.62,.081), point(i,.62,.081), '#434553');
    g.quad(point(i,.49,.07), point(next,.49,.07), point(next,.49,-.07), point(i,.49,-.07), '#66371f');
    for (const k of [-1, 1]) {
      const a = k > 0 ? i : next, b = k > 0 ? next : i;
      g.quad(point(a,.49,k*.07), point(a,.58,k*.07), point(b,.58,k*.07), point(b,.49,k*.07), oak);
      g.quad(point(a,.58,k*.07), point(a,.62,k*.081), point(b,.62,k*.081), point(b,.58,k*.07), '#515567');
    }
  }
  for (let i = 0; i < 4; i++) g.box(.082,1.03,.076,'#d4a467',0,0,0,[i*Math.PI/4,0,0]);
  const axis: [number, number, number] = [0,0,Math.PI/2];
  g.cyl(.16,.16,.24,8,'#c48c38',0,0,0,axis);
  g.cyl(.087,.087,.3,6,'#434553',0,0,0,axis);
  return g;
};
// A torsion engine. The arm is a separate rigid piece pivoting on the axle.
function engineFrame(side: Side) {
  const g = new Geo(72), s = WORN[side], iron = '#434657', oak = '#965834';
  const axis: [number, number, number] = [0, 0, Math.PI / 2];
  for (const d of [-1, 1]) {
    const x = d * 1.06;
    g.box(0.32, 0.38, 4.7, C.timberDark, x, 0.82, 0);
    g.box(0.33, 2.42, 0.35, oak, x, 2, 0.72);
    g.box(0.29, 2.87, 0.28, '#78432b', x, 1.9, -0.23, [0.76, 0, 0]);
    g.box(0.22, 1.82, 0.22, '#bc814a', x, 1.57, 1.34, [-0.73, 0, 0]);
    for (const y of [1.11, 2.77, 3.21]) {
      g.box(0.41, 0.17, 0.43, iron, x, y, 0.72);
      g.box(0.09, 0.09, 0.06, '#deb268', x, y, 0.95);
    }
    for (const z of [-1.5, 1.5]) g.box(0.38, 0.45, 0.22, iron, x, 0.82, z);
    g.cyl(0.36, 0.36, 0.16, 10, iron, d * 1.28, 1.25, 0, axis);
    g.cyl(0.21, 0.21, 0.2, 8, C.gold, d * 1.32, 1.25, 0, axis);
    g.at(d * 1.27, 1.78, -0.41, d * Math.PI / 2, () => cloth(g, s, 0.74, 0.94));
    for (const z of [-2.31, 2.31]) g.box(0.35, 0.4, 0.13, iron, x, 0.82, z);
  }
  for (const k of [-1, 1]) {
    g.box(0.12, 0.12, 4.04, '#603523', k * 0.69, 0.91, 0);
    for (const z of [-1.8, -1.32, 1.32, 1.8]) g.cyl(0.055, 0.055, 0.045, 6, '#aaa4a0', k * 0.69, 0.99, z);
  }
  for (const z of [-1.5, 1.5]) g.cyl(0.13, 0.13, 2.8, 8, iron, 0, 0.62, z, axis);
  for (let i = -4; i <= 4; i++) {
    g.box(1.86, 0.14, 0.43, i % 2 ? '#a96639' : '#865032', 0, 0.8, i * 0.46);
    for (const k of [-1, 1]) {
      const z = i * 0.46 + k * 0.092;
      g.tri([-0.67, 0.886, z], [0.59, 0.886, z + 0.028], [-0.28, 0.886, z - 0.03], k < 0 ? '#64351e' : '#c1814d');
    }
  }
  g.box(2.64, 0.38, 0.42, C.timberDark, 0, 3.04, 0.72);
  for (let i = -3; i <= 3; i++) g.box(0.118, 0.44, 0.49, i % 2 ? '#d9ac69' : '#af783e', i * 0.13, 3.04, 0.72);
  g.cyl(0.25, 0.25, 2.65, 10, '#8e643a', 0, 1.25, 0, axis);
  for (let i = -6; i <= 6; i++) if (Math.abs(i) > 1)
    g.band(0.28, 0.13, 10, i % 2 ? '#e5c181' : '#c7904b', i * 0.149, 1.25, 0, axis);
  return g.ground(0.65, 2);
}
function engineArm() {
  const g = new Geo(73);
  g.box(0.32, 0.33, 3.23, '#af713c', 0, 0, -1.2);
  for (const z of [-2.22, -1.94, -0.6, 0.28]) {
    g.box(0.39, 0.4, 0.16, '#44444c', 0, 0, z);
    g.box(0.43, 0.08, 0.08, C.gold, 0, 0, z);
  }
  g.cyl(0.57, 0.45, 0.19, 12, C.timberDark, 0, 0.14, -2.62);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    g.box(0.32, 0.31, 0.1, i % 2 ? '#945933' : '#b4793d', Math.sin(a) * 0.56, 0.3, -2.62 + Math.cos(a) * 0.56, [0, a, 0]);
  }
  g.add(new THREE.TorusGeometry(0.57, 0.065, 3, 12), '#747581', 0, 0.43, -2.62, [Math.PI / 2, 0, 0]);
  return g;
}
/** Battering ram. Has the same handles as `Figure`, so that a match treats both alike. */
export class Ram {
  root = new THREE.Group(); private hull = new THREE.Group(); private log: THREE.Object3D; private wheels: THREE.Object3D[] = [];
  heading = 0; moving = 0; mode: Mode = 'idle'; masked = false; fall = -1; own = false; load: Goods | null = null; tint = 0; ring: { size: number; color: THREE.Color; on?: boolean } | null = null; readonly side: Side = WILD; role: Role | null = 'ram';
  private blow: { wind: number; t: number } | null = null; private hurt = 0; private floor = 0; private t = 0;
  private stone?: THREE.Object3D;
  constructor(owner: Side, role: 'ram' | 'catapult' = 'ram') {
    const n = WORN[owner].name; this.role = role; this.root.rotation.order = 'YXZ'; this.root.add(this.hull);
    if (role === 'catapult') {
      wildPart(wildGeo(`cat${n}`, () => engineFrame(owner)), this.hull);
      this.log = wildPart(wildGeo('cat-arm', engineArm), this.hull, 0,1.25,0);
      this.log.rotation.x = 0.32;
      this.stone = wildPart(wildGeo('cat-stone', () => new Geo(74).lump(0.51, '#77716b', 0, 0, 0, 0.09, 0)), this.log, 0, 0.66, -2.62);
    } else {
      wildPart(wildGeo(`rb${n}`, () => ramBody(owner)), this.hull);
      this.log = wildPart(wildGeo('rl', ramLog), this.hull);
    }
    for (const x of [-1.35, 1.35]) for (const z of [-1.5, 1.5]) this.wheels.push(wildPart(wildGeo('rw', carriageWheel), this.root, x, 0.62, z)); }
  show() { crowd.people.add(this); }
  hide() { crowd.people.delete(this); }
  strike(_: Blow, wind: number) { this.blow = { wind: Math.max(0.2, wind), t: 0 }; }
  flinch() { this.hurt = 1; }
  update(dt: number) {
    this.t += dt; let d = this.heading - this.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); this.root.rotation.y += d * Math.min(1, dt * 3.5); this.hurt = Math.max(0, this.hurt - dt * 4); this.tint = Math.max(0, this.hurt - 0.4); for (const w of this.wheels) w.rotation.x += (this.moving * dt) / 0.62; this.hull.position.y = this.moving > 0.4 ? Math.abs(Math.sin(this.t * 7)) * 0.05 : 0;
    let z = Math.sin(this.t * 1.3) * 0.05; const b = this.blow; if (b) { b.t += dt; const a = b.t - b.wind; z = a < 0 ? -1.15 * Math.sin((b.t / b.wind) * 1.57) : a < 0.12 ? -1.15 + (a / 0.12) * 2.3 : 1.15 * Math.max(0, 1 - (a - 0.12) / 0.7); if (a > 0.85) this.blow = null; } if (this.role === 'catapult') {
      const t = this.blow?.t ?? 0;
      // Release over the axle, where Effects.stone starts the free flight.
      const swing = Math.min(1, Math.max(0, (t - 0.18) / 0.34));
      this.log.rotation.x = 0.32 + 1.29 * swing * Math.min(1, Math.max(0, (2.25 - t) / 1.6));
      if (this.stone) this.stone.visible = t < 0.46 || t >= 2.25;
    } else this.log.position.z = z; this.hull.rotation.x = this.hurt * 0.03;
    if (this.fall >= 0) { if (!this.fall) this.floor = this.root.position.y; this.fall += dt; this.hull.rotation.z = Math.min(0.5, this.fall); this.root.position.y = this.floor - Math.max(0, this.fall - 0.5) * 1.6; }
  }
}

/** Keep the original motion curves for all shared parts. */
export function extendedMotion(kind:string, variant:number): Moving[] {
  const base=MOVING[kind] ?? [];
  if(kind==='mill') {
    const [rotor,stone]=base;
    return [
      {...rotor,at:[0,6.96,2.38],move(o,...args){rotor.move(o,...args);o.scale.setScalar(1.09)}},
      stone,{...stone,at:[-1.95,.56,2.9]},
    ];
  }
  if(kind==='bakery'){
    const [fire,dough,...rest]=base;
    return [...OVENS.map((x,i):Moving=>({...fire,at:[x,.96,.3],move(o,t,b,k,n){
      fire.move(o,t+i*.75,b,k,n);o.scale.x*=.57;
    }})),dough,{...dough,mark:2,at:[1.55,1.23,3.29]},...rest];
  }
  if(kind==='barracks')return [...base,{
    at:[0,8.85,-4.8],turn:0,
    geo:()=>{
      const g=new Geo(392);
      g.box(.21,.32,.21,C.timberDark,0,-.12,0);
      g.cyl(.34,.55,.68,12,'#c6862f',0,-.6,0);
      g.cyl(.51,.68,.21,12,C.gold,0,-1,0);
      g.ball(.14,C.timberDark,0,-1.16,0);
      return g;
    },move(o,t,b){o.rotation.z=(b?.31:.04)*Math.sin(t*3.1)}
  }];
  if(kind==='smithy')return [...base,...[0,1,2].map((i):Moving=>({
    at:[2.05,9.12,-2.25],turn:0,geo:()=>{
      const g=new Geo(931+i);
      for(let j=0;j<4;j++)g.ball(.045+j*.008,j%2?'#ff8b38':'#ffd584',Math.sin(j*2.7)*.4,j*.12,Math.cos(j*2.7)*.4);
      return g;
    },move(o,t,b,k){
      const f=(t*1.12+i/3)%1;
      o.visible=b;o.position.y=9.14+f*1.66;o.position.x=2.05+f*.42;
      o.rotation.y=t*1.79+i;o.scale.setScalar((1-f)*(.93+k));
    }
  }))];
  if(kind==='cottage')return [{
    at:[-.4,cottages[variant].top,cottages[variant].d+.13],turn:0,
    geo:()=>{
      const g=new Geo(472);
      g.box(.07,.46,.07,C.timberDark,0,-.21,0);
      g.cyl(.17,.17,.4,6,'#ffd276',0,-.62,0);
      g.cone(.26,.26,6,'#514138',0,-.32,0);
      g.cyl(.2,.15,.12,6,C.timberDark,0,-.85,0);
      return g;
    },move(o,t){o.rotation.z=.14*Math.sin(t*2.14)+.04*Math.sin(t*3.56)}
  }];
  return base;
}
