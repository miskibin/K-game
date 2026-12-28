import * as THREE from 'three';
import { C, Geo, solidMat } from './geo.ts';

export const sails = () => {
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

/** The gallery projects 3.9 m. Keep the entire rotor in front of it. */
export function rotor() {
  const m = new THREE.Mesh(sails().build(), solidMat());
  m.position.set(0, 9.3, 4.42);
  m.scale.setScalar(1.7);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Landmark mill. Stone undercroft, limewashed upper storey and a shingled turning cap. */
export function mill(g: Geo, l: Geo) {
  const beam = '#58382b', wood = '#98613d', trim = '#c99a61', iron = '#403c40';
  const n = 12, step = Math.PI*2/n;
  g.cyl(3.21,3.8,3.7,n,'#796960',0,1.35,0);
  for (let j=0;j<7;j++) for(let i=0;i<24;i++) {
    const y=.18+.45*j, r=3.63-.15*y;
    g.at(0,y,0,(i+j%2*.5)*step/2,()=>{
      g.box(.247*r,.415,.27,['#a49681','#b7aa93','#938372','#cab79d'][(i*7+j*j+i*j)%4],0,0,r-.09,[-.14,0,0],.09);
    });
  }
  g.cyl(2.23,3.12,5.7,n,'#eedabb',0,6.03,0);
  for(const [y,r] of [[3.17,3.98],[3.4,3.94],[6.02,2.77],[8.65,2.5]]) g.cyl(r,r,.21,n,beam,0,y,0);
  for(let i=0;i<n;i++) {
    g.at(0,0,0,step*i,()=>{
      g.box(.18,5.44,.19,beam,0,6.02,2.7,[-.155,0,0]);
      g.box(.18,1.1,.18,beam,0,4,3.88);
      g.box(.2,1.4,.2,wood,0,2.6,3.51,[.62,0,0]);
      g.box(.24,.12,.24,trim,0,4.59,3.88);
    });
    g.at(0,0,0,step*(i+.5),()=>{
      for(const h of [3.83,4.48])g.box(2.04,.105,.13,wood,0,h,3.75);
      for(const x of [-.54,0,.54])g.box(.065,.95,.07,wood,x,3.98,3.75);
      for(const x of [-.37,.37])g.box(.12,2.65,.14,wood,x,7.36,2.43,[-.15,0,x*.78]);
      if(i%2===0) return;
      g.at(0,5.16,2.76,0,()=>{
        g.box(.87,1.26,.19,beam);
        g.box(1.09,.12,.41,trim,0,-.62,.08);
        for(const x of [-.165,.165]) for(const y of [-.24,.24]) l.at(0,0,0,step*(i+.5),()=>l.box(.26,.41,.06,'#ffc079',x,5.16+y,2.87));
        for(const k of [-1,1])g.box(.32,1.1,.085,'#386967',k*.61,0,0);
      });
    });
  }
  // An inset plank door with a stone surround and strap hinges.
  g.box(1.62,2.34,.4,beam,0,1.35,3.47);
  for(let j=0;j<7;j++)g.box(.19,2.15,.1,wood,(j-3)*.204,1.32,3.69);
  for(const y of [.65,1.97])g.box(1.18,.12,.09,iron,-.13,y,3.77);
  g.ball(.1,trim,.49,1.25,3.83);
  for(const x of [-.9,.9])for(let i=0;i<5;i++)g.box(.33,.44,.53,'#d7c6a9',x,.46+i*.46,3.46);
  g.box(2.25,.25,.6,'#dec8a4',0,2.68,3.45);
  g.box(2.05,.31,.8,'#928473',0,.21,3.93);
  g.cyl(2.43,2.46,1.18,n,wood,0,9.1,0);
  for(let i=0;i<24;i++)g.at(0,9.08,0,i*step/2,()=>g.box(.59,1.04,.12,i%3 ? wood : '#ad7044',0,0,2.42));
  g.cyl(2.94,2.94,.26,n,beam,0,9.69,0);
  for(let j=0;j<7;j++) {
    const r=3-.39*j, y=9.81+j*.39;
    for(let i=0;i<24;i++){
      const a=(i+.5*(j%2))*step/2;
      const at=(angle:number,d:number,h:number)=>[Math.sin(angle)*d,h,Math.cos(angle)*d];
      const b=a+step/2;
      g.quad(at(a,r,y),at(b,r,y),at(b,r-.45,y+.45),at(a,r-.45,y+.45),
        ['#913e29','#b45430','#c0663b','#a4492b'][(i*3+j+Math.floor(i/5))%4]);
    }
    g.cyl(r-.1,r,.1,24,'#663524',0,y-.045,0);
  }
  g.cone(.55,.65,12,iron,0,12.67,0);
  g.cyl(.052,.085,1.7,7,iron,0,13.3,0);
  g.ball(.17,'#d4993a',0,14.18,0,1);
  g.box(1.66,.08,.08,iron,0,13.78,0);
  g.box(.51,.42,.06,'#c38b37',-.58,13.78,0);
  g.cyl(.24,.31,2.27,10,beam,0,9.3,3.25,[Math.PI/2,0,0]);
  for(const [x,z] of [[-2.7,2.85],[-2,3.44],[2.65,2.78],[3.25,2.05]]) {
    g.loft([[x,.1,z,.38],[x,.53,z,.48],[x,1.1,z,.16],[x,1.22,z,.23]],8,'#dac598');
    g.band(.2,.08,8,wood,x,1.06,z);
  }
}
