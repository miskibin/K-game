import * as THREE from 'three';
import type { TowerView } from '../../../shared/types.ts';
import { standY } from './terrain.ts';

import { fireBatch } from './fire.ts';
import { U } from './geo.ts';

const CAP = 256, ROOFS = 21, PLUMES = 5;

type Chunk = { chip?: boolean; colour: THREE.Color; x:number; z:number; dx:number; dz:number; height:number; wood:boolean; t:number; ground:number };

/** Visible damage belongs to this match. The debris is scenery and cannot block a breach. */
export class Damage {
  readonly root = new THREE.Group();
  private timber = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1), new THREE.MeshLambertMaterial(), CAP);
  private flame = fireBatch(ROOFS * PLUMES, U.uTime);
  private chunks: Chunk[] = [];
  private burning: THREE.Vector3[] = [];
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
  sync(buildings: Iterable<{ t:{ top:number }; v:TowerView; seen:boolean }>) {
    this.burning = [];
    for (const { t,v,seen } of buildings) {
      if (!seen || !v.burning) continue;
      if (this.burning.length >= ROOFS) break;
      // Anchor to the actual roof. In particular the barracks has a large empty drill yard.
      const rear = v.kind === 'barracks' ? 4.8 : v.kind === 'farm' ? 0 : 0.9;
      const left = v.kind === 'bakery' ? 1.55 : v.kind === 'hut' ? 0.9 : v.kind === 'cottage' ? 0.4 : 0;
      const roof = v.kind === 'farm' ? 0.56 : v.kind === 'quarry' ? 1.1 : t.top - 0.75;
      const c = Math.cos(v.rot), s = Math.sin(v.rot);
      this.burning.push(new THREE.Vector3(v.x-left*c-rear*s,standY(v.x,v.z)+roof,v.z+left*s-rear*c));
    }
    // The roof anchors change on snapshots only. All motion runs on the GPU.
    const m = this.d.matrix;
    this.flame.count = this.burning.length * PLUMES;
    this.burning.forEach((v, i) => {
      for (let j = 0; j < PLUMES; j++) {
        const a = j * Math.PI / 2 + v.x, radius = j ? 1.52 : 0;
        const h = j ? 2.7 + .55 * Math.cos(a * 3) : 4.1;
        m.makeScale(j ? 3.2 : 4, h, 1).setPosition(v.x + Math.sin(a)*radius,
          v.y - .24 - radius * .31, v.z + Math.cos(a)*radius);
        this.flame.setMatrixAt(i * PLUMES + j, m);
      }
    });
    if (this.flame.count) this.flame.instanceMatrix.needsUpdate = true;
    return this.burning;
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
