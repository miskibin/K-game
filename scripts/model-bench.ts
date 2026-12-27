/** Run with node scripts/model-bench.ts on both revisions. CPU poses and instance
 * collection only. Counts include the outline pass and list shadow triangles separately. */
import * as THREE from 'three';
import { useMap } from '../shared/map.ts';
import { crowd } from '../client/src/world/crowd.ts';
import { defender } from '../client/src/world/dachshund.ts';
import { Figure } from '../client/src/world/figure.ts';
import { Piece } from '../client/src/world/fort.ts';
import { Ram } from '../client/src/world/strong.ts';

const buildings = [
  'cottage', 'mill', 'barracks', 'bakery', 'market', 'orchard', 'hut', 'hopyard',
  'farm', 'armory', 'depot', 'barn', 'smithy', 'shaft', 'playground', 'quarry',
  'brewery', 'inn', 'armorer', 'engineer', 'shieldmaker', 'bowyer', 'gate', 'wall'
] as const;
const scenes = {
  close: { distance: 36, people: 8, engines: 2, dogs: 4 },
  town: { distance: 158, people: 120, engines: 4, dogs: 12 },
  battle: { distance: 82, people: 144, engines: 8, dogs: 12 }
};
type Scene = keyof typeof scenes;
function run(name: Scene) {
  const { distance, people, engines, dogs } = scenes[name];
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 3, 1500);
  camera.position.set(0, .68 * distance, .7332 * distance);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const dots = 1080 / (2 * distance * Math.tan(Math.PI / 12));
  const live: { update(dt: number): void }[] = [];
  const town = name === 'town', battle = name === 'battle';
  let seed = 0;
  Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  function put(kind: Piece['kind'] | 'dog' | 'ram' | 'catapult' | 'knight' | 'peasant' | 'archer', x: number, z: number, i: number) {
    seed = 1001 + i;
    const side = i % 2 ? 1 : 0;
    let actor: Ram | Figure | ReturnType<typeof defender>;
    if (kind === 'dog') actor = defender(side, i);
    else if (kind === 'ram' || kind === 'catapult') actor = new Ram(side, kind);
    else if (kind === 'peasant' || kind === 'archer' || kind === 'knight') {
      const f = new Figure(side);
      f.role = kind; f.kind = i % 4; f.own = true; f.mode = town ? 'work' : 'walk';
      f.plain = town;
      if (town) f.task = (['knead', 'mine', 'build', 'forge'] as const)[i % 4];
      actor = f;
    } else {
      const p = new Piece(side, kind, x, .08, z, 0);
      p.set(0, 1, true); p.busy = true; live.push(p);
      return;
    }
    actor.root.position.set(x, 0, z); actor.show();
    if (!(actor instanceof Figure && town)) actor.moving = 3;
    live.push(actor);
  }
  const start = performance.now();
  if (town) for (let i = 0; i < 48; i++)
    put(buildings[i % buildings.length], (i % 8 - 3.5) * 15, (Math.floor(i / 8) - 2.5) * 13 - 3, i);
  if (name === 'close') (['barn', 'armory', 'bakery', 'mill', 'hut', 'cottage'] as const)
    .forEach((kind, i) => put(kind, (i % 3 - 1) * 11, Math.floor(i / 3) * 10 - 6, i));
  for (let i = 0; i < people; i++)
    put(town ? 'peasant' : i % 3 ? 'knight' : 'archer', (i % 16 - 7.5) * (town ? 6 : battle ? 2.45 : 1.55),
      (Math.floor(i / 16) - 4) * (town ? 8 : battle ? 2 : 1) + (town ? 2 : battle ? 0 : 4), i);
  for (let i = 0; i < engines; i++) put(i % 2 ? 'ram' : 'catapult', (i - (engines - 1) / 2) * 5, battle ? 11 : town ? 18 : 7, i);
  for (let i = 0; i < dogs; i++) put('dog', (i - 4) * 2, battle ? 9 : town ? 23 : 6, i);
  const step = () => {
    for (const q of live) q.update(1 / 60);
    crowd.draw(camera, distance, dots);
  };
  step(); step();
  const setupMs = Math.round(performance.now() - start);
  let batches = 0, vertices = 0, triangles = 0, shadows = 0;
  for (const m of crowd.group.children) if (m instanceof THREE.InstancedMesh && m.visible && m.count) {
    const tri = (m.geometry.index?.count ?? m.geometry.attributes.position.count) * m.count / 3;
    batches++; vertices += m.geometry.attributes.position.count * m.count; triangles += tri;
    if (m.castShadow) shadows += tri;
  }
  const times = [];
  for (let i = 0; i < 120; i++) {
    const t = performance.now();
    for (let j = 0; j < 10; j++) step();
    if (i >= 20) times.push((performance.now() - t) / 10);
  }
  times.sort((a, b) => a - b);
  console.log(JSON.stringify({ name, setupMs, batches, vertices, triangles, shadows, medianMs: times[50], p95Ms: times[95] }));
  crowd.people.clear();
  crowd.clear();
}
useMap('crown');
const random = Math.random;
try { for (const name of Object.keys(scenes) as Scene[]) run(name); }
finally { Math.random = random; }
