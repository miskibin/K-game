import * as THREE from 'three';
import type { TowerView } from '../../../shared/types.ts';
import { standY } from './terrain.ts';

const CAP = 256;
// The hot base remains visible from above, even when the camera rotates.
function flameShape() {
  const shape = new THREE.ConeGeometry(0.52,1,6,4).translate(0,0.5,0);
  const p = shape.getAttribute('position'), colours = [];
  const heat = ['#ff8420','#ffed82','#ffbe27','#ff7520','#dc3616'].map(hex => new THREE.Color(hex));
  for (let i=0;i<p.count;i++) {
    const y = p.getY(i), band = Math.round(y*4), width = [0.55,1.05,1.1,1,1][band];
    p.setXYZ(i,p.getX(i)*width + y*y*0.24,y,p.getZ(i)*width);
    colours.push(...heat[band].toArray());
  }
  shape.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  return shape;
}

type Chunk = { chip?: boolean; colour: THREE.Color; x:number; z:number; dx:number; dz:number; height:number; wood:boolean; t:number; ground:number };

/** Visible damage belongs to this match. The debris is scenery and cannot block a breach. */
export class Damage {
  readonly root = new THREE.Group();
  private timber = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1), new THREE.MeshLambertMaterial(), CAP);
  private flame = new THREE.InstancedMesh(flameShape(), new THREE.MeshBasicMaterial({vertexColors:true, toneMapped:false}), CAP);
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
      if (this.burning.length >= Math.floor(CAP/12)) break;
      // Anchor to the actual roof. In particular the barracks has a large empty drill yard.
      const rear = v.kind === 'barracks' ? 4.8 : v.kind === 'farm' ? 0 : 0.9;
      const left = v.kind === 'bakery' ? 1.55 : v.kind === 'hut' ? 0.9 : v.kind === 'cottage' ? 0.4 : 0;
      const roof = v.kind === 'farm' ? 0.56 : v.kind === 'quarry' ? 1.1 : t.top - 0.75;
      const c = Math.cos(v.rot), s = Math.sin(v.rot);
      this.burning.push(new THREE.Vector3(v.x-left*c-rear*s,standY(v.x,v.z)+roof,v.z+left*s-rear*c));
    }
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
    const d = this.d, time = this.clock += dt;
    this.flame.count = this.burning.length * 12;
    this.burning.forEach((v,i) => {
      for (let j=0;j<12;j++) {
        const a = j*2.4 + i, phase = time*8 + a*7, radius = 0.6 + (j%4)*0.54;
        const size = (1-0.14*(j%3))*(1+0.18*Math.sin(phase));
        d.scale.set(size*1.8,size*3.4,size*1.8);
        d.position.set(v.x+Math.sin(a)*radius,v.y-0.24 - radius*0.31,v.z+Math.cos(a)*radius);
        d.rotation.set(0.14*Math.sin(phase),a,0.18*Math.cos(phase*0.8));
        d.updateMatrix(); this.flame.setMatrixAt(i*12+j,d.matrix);
      }
    });
    if (this.flame.count) this.flame.instanceMatrix.needsUpdate = true;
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
