import * as THREE from 'three';
import { CASTLES, ROADS, biomeAt, dist, roadDist } from '../../../shared/map.ts';
import type { P } from '../../../shared/types.ts';
import { landscape } from './turf.ts';
import { Geo, U, rng } from './geo.ts';

export interface WildLight {
  at: THREE.Vector3;
  kind: 'mint' | 'lilac' | 'ice' | 'lamp';
  live?: () => boolean;
}

/** A small, stable selection of clearings. Use a separate stream so adding a
 * lantern never moves a tree or a mushroom. Prefer woodland close to a path. */
export function lanternSites(caps: WildLight[], fits: (x: number, z: number) => boolean) {
  const rand = rng(991), sites: P[] = [];
  if (!ROADS.length) return sites;
  const biomes = new Set<string>();
  for (let i = 0; i < 240 && sites.length < 6; i++) {
    const nearCaps = i < 60 && caps.length > 0;
    const road = ROADS[Math.floor(rand() * ROADS.length)];
    const base = nearCaps ? caps[Math.floor(rand() * caps.length)].at : road[Math.floor(rand() * road.length)];
    const a = rand() * 2 * Math.PI, d = nearCaps ? 7 + rand() * 6 : 4 + rand() * 4;
    const p = { x: base.x + Math.cos(a) * d, z: base.z + Math.sin(a) * d };
    if (sites.some(q => dist(p, q) < 56) || CASTLES.some(q => dist(p, q) < 60)) continue;
    const path = roadDist(p);
    // A couple can be deep in the woods. Spread the rest across biomes.
    if (path < 3.5 || (nearCaps ? sites.length >= 2 && path > 15 : path > 7)) continue;
    const biome = biomeAt(p);
    if ((i < 180 && biomes.has(biome)) || !fits(p.x, p.z)) continue;
    biomes.add(biome);
    sites.push(p);
  }
  return sites;
}

export const BULB = 3.56;

/** Fluted cast iron, a brass collar, a pair of ladder rests and a six-sided glass lamp. */
export function waysideLamp() {
  const g = new Geo(213), iron = '#394451', trim = '#b98b51', cap = '#36414d';
  g.loft([[0,-.18,0,.4],[0,.12,0,.4],[0,.16,0,.31],[0,.6,0,.24],
    [0,.82,0,.15],[0,2.77,0,.105],[0,2.96,0,.19],[0,3.04,0,.34]], 8, iron);
  for (const [y, r] of [[.18,.32],[.7,.215],[2.46,.16],[2.78,.16],[3.06,.36]]) g.cyl(r,r,.065,8,trim,0,y,0);
  g.cyl(.054,.054,1.52,6,iron,0,2.59,0,[0,0,Math.PI/2]);
  for (const k of [-1,1]) {
    g.ball(.09,trim,k*.78,2.59,0);
    g.box(.064,.55,.064,iron,k*.295,2.39,0,[0,0,-k*.84]);
  }
  g.cyl(.37,.26,.12,6,cap,0,3.14,0);
  g.shine(() => g.cyl(.455,.31,.76,6,'#ffb85b',0,BULB,0,undefined,0));
  for (let i = 0; i < 6; i++) g.at(0,0,0,i*Math.PI/3,()=>{
    g.box(.054,.81,.058,iron,0,BULB,.397,[.18,0,0]);
  });
  g.cyl(.536,.49,.09,6,trim,0,3.98,0);
  g.cyl(.12,.59,.36,6,cap,0,4.2,0);
  g.cyl(.1,.14,.15,6,iron,0,4.44,0);
  g.ball(.095,trim,0,4.58,0);
  return g.build();
}

/** One shared material. Give the lower rim more light than the tip so the
 * caps keep their shape at night instead of becoming solid neon triangles. */
export function shadeCaps(material: THREE.MeshBasicMaterial, geometry: THREE.BufferGeometry, light: number[]) {
  geometry.setAttribute('aLustre', new THREE.Float32BufferAttribute(light, 1));
  material.customProgramCacheKey = () => 'mushroom-caps';
  material.onBeforeCompile = shader => {
    shader.uniforms.uDusk = U.uDusk;
    shader.uniforms.uLandscape = landscape;
    shader.vertexShader = 'attribute float aLustre; uniform bool uLandscape; uniform float uDusk;\n' +
      shader.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
        if (uLandscape) {
          float night = smoothstep(.47,1.,uDusk);
          vec3 tint = mix(vColor.rgb,vec3(.61,.79,.74),.10);
          vColor.rgb = mix(vColor.rgb,tint*aLustre,night);
        }`);
  };
}
