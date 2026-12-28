import * as THREE from 'three';
import { CFG } from '../../../shared/config.ts';
import { CASTLES } from '../../../shared/map.ts';
import { findPath } from '../../../shared/path.ts';
import type { Road, Camp, Side, Goods, Bag, P } from '../../../shared/types.ts';
import { roadLength } from '../../../shared/frontier.ts';
import { Geo, rng } from './geo.ts';
import { standY } from './terrain.ts';
import { wildGeo, wildPart } from './beasts.ts';
import { Rider } from './rider.ts';

function wheel(){
  const g=new Geo(36);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6, y=Math.cos(a),z=Math.sin(a);
    g.box(.17,.13,.36,'#653319',0,y*.64,z*.64,[a,0,0]);
    g.box(.18,.047,.39,'#41362d',0,y*.71,z*.71,[a,0,0]);
    g.box(.075,.6,.068,'#c48943',0,y*.31,z*.31,[a,0,0]);
  }
  g.cyl(.16,.16,.31,9,'#b5773c',0,0,0,[0,0,Math.PI/2]);
  g.cyl(.09,.09,.36,9,'#41362d',0,0,0,[0,0,Math.PI/2]);
  return g;
}
function wagon(load:Goods) {
  const g=new Geo(505), wood='#b57239', iron='#433935';
  g.box(2,.22,2.7,'#6b3924',0,.9,0);
  for(const k of [-1,1]){
    g.box(.12,.12,4.2,wood,k*.82,1.12,2.6,[-.12,0,0]);
    g.box(2.6,.15,.15,iron,0,.73,k*.84);
    for(let i=0;i<3;i++){
      g.box(.13,.21,2.66,wood,k*.98,1.1+i*.23,0);
      g.box(1.86,.21,.13,'#c38441',0,1.1+i*.23,k*1.25);
    }
    for(const z of [-1.12,0,1.12])g.box(.11,.84,.13,iron,k*1.08,1.31,z);
  }
  if(load==='wood'){
    for(let i=0;i<7;i++)g.cyl(.22,.24,2.96,9,'#704526',i<4?(i-1.5)*.44:(i-5)*.46,1.61+(i<4?0:.38),0,[Math.PI/2,0,0]);
  }else{
    const r=rng(54);
    for(let i=0;i<15;i++)g.box(.58,.58,.64,load==='food'?'#e7b961':load==='iron'?(i%4?'#57616a':'#a96844'):'#ada393',
      (i%3-1)*.55,1.48+r()*.26+(i>=12?.34:0),i>=12?0:(Math.floor(i/3)-1.5)*.55,[r()*.7,r()*.6,r()*.4]);
  }
  return g;
}

/** One actor, one position and one hitbox. Wheels roll with the horse's gait. */
export class Wagon extends Rider {
  private wheels:THREE.Object3D[]=[];
  constructor(side:Side,id:number,load:Goods){
    super(side,id);
    this.role='peasant';
    this.root.scale.setScalar(.78);
    this.draught();
    wildPart(wildGeo('wagon-'+load,()=>wagon(load)),this.root,0,0,-2.14);
    for(const k of [-1,1]) for(const i of [-1,1])
      this.wheels.push(wildPart(wildGeo('wagon-wheel',wheel),this.root,k*1.21,.73,-2.14+i*.84));
  }
  override update(dt:number){
    super.update(dt); this.man.root.visible=false;
    for(const w of this.wheels)w.rotation.x+=dt*this.moving/(.73*.78);
  }
}

// Deals settle atomically. Only the two trading players see these caravans.
// They use public terrain and never grant vision or reveal an opponent's buildings.
export class Caravans {
  private journeys:{cart:Wagon; path:P[]; time:number}[]=[];
  depart(from:Side,to:Side,bag:Bag,time:number) {
    const load=(Object.keys(bag) as Goods[]).sort((a,b)=>bag[b]!-bag[a]!)[0];
    if(!load || this.journeys.length>=8)return;
    const start=CASTLES[from], path=findPath(start,CASTLES[to]);
    if(!path.length)return;
    const cart=new Wagon(from,from+to,load);
    cart.root.position.set(start.x,standY(start.x,start.z),start.z);
    cart.heading=cart.root.rotation.y=Math.atan2(path[0].x-start.x,path[0].z-start.z);
    cart.mode='walk';
    cart.moving=CFG.speed*CFG.siege.logistics.wagon;
    cart.show();
    this.journeys.push({cart,path,time});
  }
  update(time:number,dt:number){
    for(let i=this.journeys.length-1;i>=0;i--){
      const trip=this.journeys[i], {cart,path}=trip, p=cart.root.position;
      let left=cart.moving*Math.max(0,time-trip.time);
      trip.time=Math.max(time,trip.time);
      while(path.length && left>0){
        const x=path[0].x-p.x,z=path[0].z-p.z,d=Math.hypot(x,z);
        if(d<=left){p.x=path[0].x;p.z=path[0].z;path.shift();left-=d;}
        else {cart.heading=Math.atan2(x,z);p.x+=x*left/d;p.z+=z*left/d;left=0;}
      }
      if(!path.length){cart.hide();this.journeys.splice(i,1);continue;}
      p.y=standY(p.x,p.z);cart.update(dt);
    }
  }
  dispose(){for(const j of this.journeys)j.cart.hide();this.journeys.length=0;}
}

// Narrow staggered joints, lighter edging stones and two sunken wheel tracks.
export function roadGeo(r:Road,flat=false) {
  const g=new Geo(77),random=rng(831),d=roadLength(r),dx=(r.bx-r.x)/d,dz=(r.bz-r.z)/d;
  const at=(u:number,v:number,h:number)=>{
    const x=r.x+dx*u-dz*v,z=r.z+dz*u+dx*v;
    return [x,(flat?0:standY(x,z))+h,z];
  };
  const slab=(a:number,b:number,l:number,h:number,y:number,c:string)=>{
    const t=[at(a,l,y),at(a,h,y),at(b,h,y),at(b,l,y)];
    g.quad(t[0],t[1],t[2],t[3],c);
  };
  const rows=Math.ceil(d/.82);
  for(let i=0;i<rows;i++){
    const a=i*d/rows,b=(i+1)*d/rows;
    slab(a,b,-2.02,2.02,.054,r.paved?'#726351':'#bb915a');
    for(const k of [-1,1]){
      const w=2.06+random()*.24;
      slab(a,b,k<0?-w:1.98,k<0?-1.98:w,.044,'#b69a62');
      if(!r.paved)slab(a,b,k*1.04-.19,k*1.04+.19,.072,i%3?'#a17a4d':'#aa8051');
    }
    if(!r.paved)continue;
    const pattern=i%2?[.3,.55,.77,.71,.64,.74,.29]:[.30,.84,.84,.84,.88,.30];
    let l=-2;
    for(const width of pattern){
      const curb=l< -1.99 || l+width>1.99,c=curb?'#d5bb94':['#998f84','#aca193','#c2ad92','#a59483','#b7ab9c'][Math.floor(random()*5)];
      const y=curb?.155:.103+random()*.026;
      const h=l+width;
      slab(a+.024,b-.024,l+.022,h-.022,y,c);
      const points=[[a+.024,l+.022],[a+.024,h-.022],[b-.024,h-.022],[b-.024,l+.022]];
      for(let j=0;j<4;j++){
        const [u,v]=points[j],[x,z]=points[(j+1)%4];
        g.quad(at(u,v,y),at(u,v,.048),at(x,z,.048),at(x,z,y),c,j%2?.77:.87);
      }
      l=h;
    }
  }
  return g.build();
}

export function campGeo(empty:boolean) {
  const g=new Geo(713);
  for(const k of [-1,1]){
    const x=k*2.35,z=k*.95;
    for(const side of [-1,1]){
      g.box(.14,3.98,4.6,empty?'#988572':'#e7c58c',x+side*1.1,1.69,z,[0,0,side*.59]);
      g.box(.18,4.07,.26,'#924428',x+side*1.1,1.69,z+1.98,[0,0,side*.59]);
    }
    g.box(.17,.17,5.25,'#61341d',x,3.38,z);
    for(const f of [-1,1])g.cyl(.09,.11,3.68,6,'#623b23',x,1.84,z+f*2.36);
    g.tri([x-2.1,0,z+2.14],[x+2.1,0,z+2.14],[x,3.32,z+2.14],'#503225');
  }
  for(let i=0;i<10;i++)g.box(.5,.32,.5,'#786856',Math.sin(i*.628),.13,3.4+Math.cos(i*.628),[0,i,0]);
  if(!empty){
    g.cyl(.73,.09,1.13,7,'#ec7929',0,.6,3.4);
    g.cyl(.47,.02,.76,6,'#ffc844',.16,.52,3.68);
    g.cyl(.09,.12,6,6,'#77442a',-3.85,3,2.2);
    g.box(2,1.12,.09,'#c24c2d',-2.86,5.18,2.2);
    g.box(.56,.56,.14,'#ffd989',-2.92,5.18,2.2,[0,0,.78]);
    for(const x of [3.3,4.46]){
      g.box(1.08,.94,1.1,'#a86633',x,.51,4);
      for(const f of [-1,1])g.box(.1,1,1.15,'#443424',x+f*.34,.51,4);
    }
  }
  return g.build();
}

export class Wayworks {
  root=new THREE.Group();
  private material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  private parts=new Map<string,THREE.Mesh>();
  private preview=new THREE.Mesh(new THREE.PlaneGeometry(4,1).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({transparent:true,opacity:.58,depthTest:false,depthWrite:false}));
  constructor(){this.preview.visible=false;this.preview.renderOrder=5;this.root.add(this.preview);}
  ghost(r?:Road,ok=false){
    this.preview.visible=!!r;if(!r)return;
    const p=this.preview,x=(r.x+r.bx)/2,z=(r.z+r.bz)/2;
    p.position.set(x,standY(x,z)+.2,z);p.scale.z=roadLength(r);p.rotation.y=Math.atan2(r.bx-r.x,r.bz-r.z);
    p.material.color.set(ok?'#a1f097':'#ed6e5e');
  }
  sync(roads:Road[]=[],camps:Camp[]=[]){
    const keep=new Set<string>();
    const put=(key:string,geo:()=>THREE.BufferGeometry,c?:Camp)=>{
      keep.add(key);if(this.parts.has(key))return;
      const m=new THREE.Mesh(geo(),this.material);m.receiveShadow=true;
      if(c){m.position.set(c.x,standY(c.x,c.z),c.z);m.castShadow=true;}
      this.parts.set(key,m);this.root.add(m);
    };
    for(const r of roads)put(JSON.stringify(r),()=>roadGeo(r));
    for(const c of camps)put([c.x,c.z,c.taken].join('/'),()=>campGeo(!!c.taken),c);
    for(const [k,m] of this.parts)if(!keep.has(k)){this.root.remove(m);m.geometry.dispose();this.parts.delete(k);}
  }
  dispose(){this.sync();this.preview.material.dispose();this.preview.geometry.dispose();this.material.dispose();this.root.removeFromParent();}
}
