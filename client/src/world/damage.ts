import * as THREE from 'three';
import type { TowerView } from '../../../shared/types.ts';
import { standY } from './terrain.ts';

import { fireBatch } from './fire.ts';
import { U } from './geo.ts';
import { uploadPrefix } from './upload.ts';

const CAP = 256, ROOFS = 21;
// Three tongues along the ridge and two lower on the slopes.
const PLUMES = [[0, 0], [-1.34, 0], [1.34, 0], [-.46, -1.35], [.46, 1.35]] as const;

// Local ridge centre and drop towards each eave. The selection height also
// includes chimneys, flags and machinery, which often sit outside the roof.
type Roof = [x: number, y: number, z: number, drop?: number];
const roofs: Partial<Record<TowerView['kind'], Roof>> = {
  armory: [0, 5.3, 0, .8], barn: [0, 6.2, 0], depot: [0, 5.7, 0],
  bakery: [-1.55, 5.4, -1.2], smithy: [-2.22, 5.5, -1.6],
  bowyer: [-1.04, 5.52, -1.47], shieldmaker: [.21, 5.92, -1.66],
  armorer: [-1.73, 6.2, -1.44], engineer: [-2.61, 6.3, -1.45],
  brewery: [-.77, 6.07, -1.62, 1.5], inn: [-.66, 7.97, -1.34, 1.4],
  market: [-2.65, 3.75, -3.3, .7], mill: [0, 7.75, -.9, 1.25],
  shaft: [0, 3, -1.5], quarry: [0, .45, 0, 0],
  farm: [0, .56, 0, 0], orchard: [0, .56, 0, 0], hopyard: [0, .56, 0, 0],
};
type Structure = { root: THREE.Object3D; top: number; kindOf?: number; tall?: number };
function ridge(t: Structure, v: TowerView): Roof {
  if (v.kind === 'cottage') return [-.4, t.top + (v.level ? 2.45 : 0), -.9];
  if (v.kind === 'hut') return [t.kindOf ? -.9 : .9, 4.25, -1];
  // The academy has a bell tower in the middle. Burn the wing beside it.
  if (v.kind === 'barracks') return [v.level ? -3.1 : 0, 6.8, -4.8];
  if (t.tall !== undefined && t.tall < t.top) return [0, t.tall, 0, 0];
  return roofs[v.kind] ?? [0, .5, 0, 0];
}

type Chunk = { chip?: boolean; colour: THREE.Color; x:number; z:number; dx:number; dz:number; height:number; wood:boolean; t:number; ground:number };

/** Visible damage belongs to this match. The debris is scenery and cannot block a breach. */
export class Damage {
  readonly root = new THREE.Group();
  private timber = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1), new THREE.MeshLambertMaterial(), CAP);
  private flame = fireBatch(ROOFS * PLUMES.length, U.uTime);
  private chunks: Chunk[] = [];
  private d = new THREE.Object3D();
  private clock = 0;
  constructor() {
    for (const mesh of [this.timber,this.flame]) {
      mesh.count = 0; mesh.frustumCulled = false; this.root.add(mesh);
    }
  }
  dispose() {
    this.root.removeFromParent();
    for (const m of [this.flame,this.timber]) { m.geometry.dispose(); m.material.dispose(); m.dispose(); }
  }
  sync(buildings: Iterable<{ t: Structure; v: TowerView; seen: boolean }>) {
    const burning: THREE.Vector3[] = [];
    const m = this.d.matrix, p = this.d.position;
    this.flame.count = 0;
    for (const { t, v, seen } of buildings) {
      if (!seen || !v.burning) continue;
      if (burning.length >= ROOFS) break;
      const [x, y, z, drop = 1.1] = ridge(t, v);
      t.root.updateMatrix();
      burning.push(new THREE.Vector3(x, y, z).applyMatrix4(t.root.matrix));
      for (let j = 0; j < PLUMES.length; j++) {
        const [dx, dz] = PLUMES[j];
        const dy = dz || (dx && v.kind === 'mill') ? drop : 0;
        p.set(x + dx, y - .27 - dy, z + dz).applyMatrix4(t.root.matrix);
        const h = j ? 2.85 + .48 * Math.cos(j * 4 + v.x) : 4.15;
        m.makeScale(j ? 2.95 : 3.8, h, 1).setPosition(p);
        this.flame.setMatrixAt(this.flame.count++, m);
      }
    }
    uploadPrefix(this.flame.instanceMatrix, this.flame.count);
    return burning;
  }
  impact(x:number,z:number,stone:boolean) {
    const n = Math.min(9,CAP-this.chunks.length);
    for (let i=0;i<n;i++) {
      const a=i*2.4+this.clock, r=1.6+Math.random()*3;
      const dx=Math.cos(a)*r, dz=Math.sin(a)*r;
      this.chunks.push({chip:true,colour:new THREE.Color(stone?'#b8ab99':'#b37a46'),
        x,z,dx,dz,wood:!stone,ground:standY(x+dx,z+dz),height:2+Math.random()*2,t:0});
    }
  }
  collapse(v: TowerView) {
    const wall = v.kind === 'wall' || v.kind === 'gate';
    const wood = v.kind !== 'tower' && (!wall || !v.level);
    const count = wall ? 10 : 18;
    this.chunks.splice(0,Math.max(0,this.chunks.length + count - CAP));
    for (let i=0;i<count;i++) {
      const angle = i * 2.4 + v.rot, r = (0.25 + Math.random()*0.75) * (wall ? 2.7 : 4.6);
      const dx = Math.sin(angle)*r, dz = Math.cos(angle)*r;
      const colour = new THREE.Color(wood ? (i%2 ? '#855036':'#56362a') : (i%2 ? '#92857a':'#696777'));
      this.chunks.push({ colour,x:v.x,z:v.z,dx,dz,wood,ground:standY(v.x+dx,v.z+dz),height:1.6+Math.random()*(wall?3:6),t:0 });
    }
  }
  update(dt: number) {
    const d = this.d;
    this.clock += dt;
    if (!this.chunks.length) { this.timber.count = 0; return; }
    this.chunks = this.chunks.filter(c => (c.t += dt) < (c.chip ? 2 : 14));
    this.timber.count = this.chunks.length;
    this.chunks.forEach((c,i) => {
      const flight = Math.sqrt(2*c.height/9.81), k = Math.min(1,c.t/flight), age = Math.max(0,c.t-flight);
      const y = c.height*(1-k*k) + (c.chip ? 5*k*(1-k) : 0) + Math.max(0,2*age-4.9*age*age);
      d.position.set(c.x+k*c.dx,c.ground+0.16+y,c.z+k*c.dz);
      d.rotation.set(c.wood?0.12:0.36,c.dx*4, (1-k)*4 + 0.1*c.dz);
      d.scale.set(c.wood ? 1.15+Math.abs(c.dx)*0.38 : 0.8, c.wood ? 0.28 : 0.55, c.wood ? 0.34 : 0.74).multiplyScalar(c.chip ? 0.46*Math.min(1,2-c.t) : Math.min(1,14-c.t));
      d.updateMatrix(); this.timber.setMatrixAt(i,d.matrix);
      this.timber.setColorAt(i,c.colour);
    });
    this.timber.instanceMatrix.needsUpdate = true;
    if(this.timber.instanceColor) this.timber.instanceColor.needsUpdate = true;
  }
}
