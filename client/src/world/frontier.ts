import * as THREE from 'three';
import { CFG } from '../../../shared/config.ts';
import { CASTLES } from '../../../shared/map.ts';
import { cell, findPath, newFence, refenced } from '../../../shared/path.ts';
import { half, isWall, type Thing } from '../../../shared/siege.ts';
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
    g.box(.12,.12,3.2,'#825334',k*.88,1.28,2.42,[-.1,0,0]);
    for(const z of [1.32,3.56,3.92])g.box(.14,.14,.12,iron,k*.88,1.28+.1*(z-2.42),z);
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
    super(side,id,undefined,true);
    this.role='peasant';
    this.root.scale.setScalar(.78);
    wildPart(wildGeo('wagon-'+load,()=>wagon(load)),this.root,0,0,-2.14);
    for(const k of [-1,1]) for(const i of [-1,1])
      this.wheels.push(wildPart(wildGeo('wagon-wheel',wheel),this.root,k*1.21,.73,-2.14+i*.84));
  }
  override update(dt:number){
    super.update(dt);
    for(const w of this.wheels)w.rotation.x+=dt*this.moving/(.73*.78);
  }
}

// Deals settle atomically. Only the two trading players see these caravans.
// They keep to open ground between the buildings this player sees, so they reveal nothing about the others.
export class Caravans {
  private journeys:{cart:Wagon; path:P[]; time:number}[]=[];
  private fence?:Uint8Array;
  /** Buildings cost a detour but never close the way: a castle may be walled in all round. */
  survey(things:readonly Thing[]) {
    const f=this.fence??=newFence(); f.fill(0); refenced(f);
    for(const t of things){
      if(t.kind==='trap'||t.kind==='gate')continue;
      const [w,d]=half(t),room=isWall(t.kind)?.3:1.1;
      for(let x=-w-room;x<=w+room;x+=.5)for(let z=-d-room;z<=d+room;z+=.5)f[cell({x:t.x+x,z:t.z+z})]|=1;
    }
    for(const trip of this.journeys)if(trip.path.length){
      const way=findPath(trip.cart.root.position,trip.path[trip.path.length-1],f,1);
      if(way.length)trip.path=way;
    }
  }
  depart(from:Side,to:Side,bag:Bag,time:number) {
    const load=(Object.keys(bag) as Goods[]).sort((a,b)=>bag[b]!-bag[a]!)[0];
    if(!load || this.journeys.length>=8)return;
    const start=CASTLES[from], path=findPath(start,CASTLES[to],this.fence,this.fence?1:0);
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
        else {let e=Math.atan2(x,z)-cart.heading;e=Math.atan2(Math.sin(e),Math.cos(e));cart.heading+=e*Math.min(1,dt*5);p.x+=x*left/d;p.z+=z*left/d;left=0;}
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

export function campGeo(empty:boolean, kind:Camp['kind']) {
  const g=new Geo(713), random=rng(389);
  const wood='#68432a',iron='#463e36', rope='#ae895e';
  const dye=empty?'#7b7160':{guard:'#88362c',trade:'#a26626',wood:'#3c5a49'}[kind];
  const pole=(a:number[],b:number[],r:number,col=wood)=>g.loft([[...a,r],[...b,r]],6,col);
  // Separate panels hang between the ridge and the guy ropes. Darker hems pick up mud.
  function tent(x:number,z:number,w:number,h:number,d:number){
    const linen=empty?'#938673':kind==='wood'?'#9b906b':'#c3ab80';
    pole([x,h,z-d-.25],[x,h,z+d+.25],.085);
    for(const k of [-1,1]){
      const at=(u:number,v:number)=>[x+k*(w*u-.15*Math.sin(u*Math.PI)+.035*Math.sin(10*Math.PI*v)),
        .06+h*(1-u)-.14*Math.sin(Math.PI*v)*(1-u),z+d*(2*v-1)];
      for(let j=0;j<20;j++){
        const a=j/20,b=(j+1)/20;
        for(const [l,r] of [[0,.23],[.23,.54],[.54,.87],[.87,.94],[.94,1]]){
          const col=l===.87 || j===1 || j===18 || (kind==='trade' && j%5<2)?dye:linen;
          const q=[at(l,a),at(l,b),at(r,b),at(r,a)];
          if(k<0)q.reverse();
          g.quad(q[0],q[1],q[2],q[3],col,(l===.94?.64:1)*(.9+.13*random()));
        }
      }
      const end=z+k*d;
      pole([x,0,end],[x,h+.29,end],.095);
      g.tri([x-w,0,end],[x+w,0,end],[x,h,end],'#342419');
      for(const f of [-1,1]){
        const edge=x+w*f;
        g.tri([edge,0,end+.04*k],[x+.54*w*f,0,end+.09*k],[x,h,end+.04*k],linen,.76);
        pole([x,h-.04,end],[x+.54*w*f,0,end+.12*k],.048,dye);
        const stake=[edge+f*.42,.28,end+k*.34];
        pole([stake[0],0,stake[2]],stake,.064);
        pole([x+.53*w*f,h*.45,end],stake,.026,rope);
      }
    }
  }
  tent(-1.65,-1.62,2.38,3.54,2.14);
  if(kind==='guard')tent(2.84,-1.85,1.58,2.56,1.76);
  else {
    // Open workshop with a bark roof or a trader's awning.
    for(const x of [1.46,4.36])for(const z of [-3.3,.24])pole([x,0,z],[x,2.95+.13*z,z],.085);
    for(let i=0;i<10;i++)g.box(.34,.094,4.21,kind==='trade'?(i%2?dye:'#d3bd96'):i%2?wood:'#8c6140',
      1.36+i*.34,2.57+random()*.045,-1.58,[-.13,0,0]);
    for(const z of [-3.3,.24])pole([1.3,2.65+.13*z,z],[4.54,2.65+.13*z,z],.1);
  }
  // Firepit and split kindling remain after the supplies are taken.
  g.cyl(1.27,1.35,.055,13,'#504033',-.55,.044,2.93);
  for(let i=0;i<13;i++)g.lump(.28+random()*.1,i%2?'#766b5d':'#938679',-.55+Math.sin(i*.483)*1.12,.17,2.93+Math.cos(i*.483)*1.12,.27,0,.79);
  for(let i=0;i<6;i++)pole([-.55+.83*Math.sin(i),.18,2.93+.83*Math.cos(i)],[-.55,.62,2.93],.13,'#37261d');
  if(empty)return g.build();
  for(let i=0;i<7;i++){
    const x=-.55+.33*Math.sin(i),z=2.93+.33*Math.cos(i);
    g.loft([[x,.23,z,.24],[x+.07,.66,z,.17],[x-.15,.86+random()*.78,z+.09,.012]],6,i%2?'#e26f24':'#ffc04a');
  }
  // A forked pennant, stitched edge and wind folds.
  pole([-4.29,0,1.56],[-4.29,5.55,1.56],.09);
  g.cone(.16,.42,6,'#ac854f',-4.29,5.72,1.56);
  const flag=(u:number,v:number)=>[-4.27+u*(2.06-.62*Math.sin(Math.PI*v)),5.34-1.28*v-.18*u,1.56+.21*Math.sin(u*6.28)];
  for(let j=0;j<8;j++)for(let i=0;i<9;i++){
    const u=i/9,v=j/8;
    g.quad(flag(u,v),flag(u,v+.125),flag(u+1/9,v+.125),flag(u+1/9,v),j===0||j===7?'#d1ae6b':dye);
  }
  function barrel(x:number,z:number){
    g.loft([[x,0,z,.46],[x,.63,z,.54],[x,1.29,z,.46]],12,'#8e5b34',undefined,.25);
    for(const y of [.14,.58,1.14])g.cyl(y===.58?.56:.51,y===.58?.56:.51,.09,12,iron,x,y,z);
    for(let j=-2;j<=2;j++)g.box(.165,.047,2*Math.sqrt(.45**2-(j*.17)**2),'#b58350',x+j*.17,1.31,z);
  }
  barrel(-3.75,3.1);
  if(kind==='guard'){
    for(const x of [1.9,4.3])pole([x,0,2.4],[x,1.8,2.4],.09);
    pole([1.78,1.46,2.4],[4.4,1.46,2.4],.1);
    for(let i=0;i<5;i++){
      const x=1.86+i*.58;
      pole([x,0,2.86],[x,3.05,2.17],.057);
      g.cone(.145,.65,5,'#a4a8a5',x,3.29,2.12,[-.22,0,0]);
    }
    for(const x of [2.41,3.8])for(const [r,c,z] of [[.68,iron,2.9],[.6,dye,2.99],[.23,'#b59a64',3.08]] as const)
      g.cyl(r,r,.13,12,c,x,.7,z,[1.36,0,0]);
  }else if(kind==='trade'){
    barrel(2,-1.6);barrel(3.2,-1.3);barrel(4.28,-1.98);
    for(const x of [1.55,4.32])g.box(.27,1,.85,wood,x,.5,1.15);
    g.box(3.48,.21,1.2,'#946539',2.93,1.08,1.15);
    for(let j=0;j<3;j++){
      const x=1.8+j*1.1;
      g.box(.98,.35,.87,'#60391c',x,1.34,1.15);
      for(let i=0;i<9;i++)g.ball(.155,j===0?'#ab4831':j===1?'#c79343':'#8c993e',x+(i%3-1)*.28,1.56+random()*.1,1.15+(Math.floor(i/3)-1)*.26);
      g.loft([[x,0,3,.44],[x,.64,3,.53],[x,1.03,3,.26],[x,1.26,3,.34]],8,'#b49a71');
      g.cyl(.285,.285,.09,9,rope,x,1.04,3);
    }
  }else{
    for(let row=0;row<3;row++)for(let i=0;i<4-row;i++){
      const x=1.68+(i+row*.5)*.8,y=.39+row*.67,z=1.98+random()*.32;
      g.cyl(.39,.39,4.85,10,i%2?wood:'#55331e',x,y,z-2.44,[Math.PI/2,0,0]);
      for(const r of [.32,.21,.15])g.cyl(r,r,.035,10,r===.21?'#956137':'#c99156',x,y,z-r*.18,[Math.PI/2,0,0]);
    }
    g.cyl(.58,.68,.86,11,wood,2.9,.43,3.94);
    g.cyl(.49,.49,.032,11,'#bd8b52',2.9,.87,3.94);
    pole([2.94,1.05,3.94],[4.23,1.98,3.94],.071);
    g.box(.4,.69,.19,'#656664',2.86,1.15,3.94,[0,0,.44]);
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
    for(const c of camps)put([c.x,c.z,c.kind,c.taken].join('/'),()=>campGeo(!!c.taken,c.kind),c);
    for(const [k,m] of this.parts)if(!keep.has(k)){this.root.remove(m);m.geometry.dispose();this.parts.delete(k);}
  }
  dispose(){this.sync();this.preview.material.dispose();this.preview.geometry.dispose();this.material.dispose();this.root.removeFromParent();}
}
