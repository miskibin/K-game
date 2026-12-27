import * as THREE from 'three';
import { CFG } from '../../../shared/config.ts';
import { ranks } from '../../../shared/march.ts';
import { nearestFree } from '../../../shared/path.ts';
import { SIZE, wallScale, isWall } from '../../../shared/siege.ts';
import type { MyUnit, P, SitePlan } from '../../../shared/types.ts';
import { standY } from './terrain.ts';

const M = CFG.siege.march;

export function deployment(from: P, to: P, count: number) {
  const x = to.x - from.x, z = to.z - from.z;
  return { angle: Math.atan2(x,z), files: Math.min(count, M.maxFiles, Math.max(2,Math.round(Math.hypot(x,z)/M.apart))) };
}

/** A single draw for all foundations and one for the facing arrows during a drag. */
export class OrderMarks {
  private ground = this.layer(.48);
  private army = this.layer(.96);
  private key = '';
  constructor(scene: THREE.Scene) { scene.add(this.ground,this.army); }
  private layer(opacity: number) {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial({
      vertexColors:true, transparent:true, depthWrite:false, depthTest:false, opacity, side:THREE.DoubleSide, toneMapped:false,
    }));
    mesh.frustumCulled=false;
    mesh.visible=false;
    mesh.renderOrder=8;
    return mesh;
  }
  private draw(mesh: typeof this.ground, paint: (triangle:(a:P,b:P,c:P,color:THREE.Color)=>void)=>void) {
    const xyz:number[]=[], rgb:number[]=[];
    paint((a,b,c,color)=>{
      for (const p of [a,b,c]) {
        xyz.push(p.x,standY(p.x,p.z)+.16,p.z);
        rgb.push(color.r,color.g,color.b);
      }
    });
    mesh.visible=!!xyz.length;
    if (!xyz.length) return;
    mesh.geometry.dispose();
    mesh.geometry=new THREE.BufferGeometry();
    mesh.geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    mesh.geometry.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  }
  sites(sites: SitePlan[] = []) {
    const key = sites.map(t=>t.ruin ? -t.id : t.id).join();
    if (this.key === key) return;
    this.key=key;
    this.draw(this.ground,triangle=>{
      for (const t of sites) {
        const [w,d]=isWall(t.kind) ? [1.35,CFG.siege.cell*wallScale(t.rot)] : SIZE[t.kind];
        const color = new THREE.Color(t.ruin ? '#ffae60' : '#69dbff');
        const point = (i:number, k:number) => {
          const x = (i<2 ? -1 : 1)*(w/2-k), z = ((i+1)%4<2 ? -1 : 1)*(d/2-k);
          return {x:t.x+x*Math.cos(t.rot)+z*Math.sin(t.rot), z:t.z+z*Math.cos(t.rot)-x*Math.sin(t.rot)};
        };
        for (let i=0;i<4;i++) {
          const j=(i+1)%4;
          triangle(point(i,0),point(i,.4),point(j,0),color);
          triangle(point(j,0),point(i,.4),point(j,.4),color);
          triangle(point(i,.4),point(j,.4),t,color.clone().multiplyScalar(.25));
        }
      }
    });
  }
  preview(us: MyUnit[], from:P, to:P) {
    const {angle,files}=deployment(from,to,us.length);
    const center=nearestFree(from), sin=Math.sin(angle), cos=Math.cos(angle);
    const at=(f:number,r:number)=>({x:center.x+sin*f+cos*r,z:center.z+cos*f-sin*r});
    this.draw(this.army,triangle=>{
      let front=0;
      const arrow=(f:number,r:number,k:number,color:THREE.Color)=>{
        for (const sign of [-1,1]) triangle(at(f+k,r),at(f-.6*k,r+sign*.78*k),at(f-.18*k,r),color);
      };
      ranks(us,angle,files).forEach(([f,r],i)=>{
        front=Math.max(front,f);
        const p=at(f,r), g=nearestFree(p);
        const blocked=Math.hypot(p.x-g.x,p.z-g.z)>.5;
        arrow(f,r,.89,new THREE.Color(blocked?'#ff785f':us[i].role==='archer'?'#9ae8ff':'#fff0aa'));
      });
      arrow(front+3.1,0,1.9,new THREE.Color('#ffb344'));
    });
  }
  clear() { this.army.visible=false; }
  dispose() {
    for(const mesh of [this.ground,this.army]) {
      mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose();
    }
  }
}
