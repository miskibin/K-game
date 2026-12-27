import type { Side } from '../../../shared/types.ts';
import { Geo, WORN, rng } from './geo.ts';
import type { Land } from './theme.ts';
import { soil } from './parts.ts';

const oak = '#96603c', dark = '#573a2b', iron = '#443d42', rope = '#d6aa69';
const front: [number, number, number] = [Math.PI / 2, 0, 0];

/** The straw and padding swing with the post. Its socket stays in the sand. */
export function practiceDummy(side: Side) {
  const g = new Geo(82), s = WORN[side];
  g.box(.17, 2.1, .17, dark, 0, .95, 0);
  g.box(.15, .16, 1.65, oak, 0, 1.44, 0);
  g.loft([[0,.57,0,.26,.31],[0,1.05,0,.32,.4],[0,1.48,0,.3,.43],[0,1.66,0,.23,.29]], 9, '#c99445', undefined, .19);
  for (const y of [.76, 1.37]) g.loft([[0,y-.042,0,.33,.43],[0,y+.042,0,.33,.43]],9,dark);
  for (const k of [-1, 1]) {
    g.box(.23, .28, .36, '#c69350', 0, 1.44, k*.61);
    g.box(.25, .31, .075, dark, 0, 1.44, k*.68);
  }
  g.loft([[0,1.66,0,.17],[0,1.79,0,.26],[0,2.1,0,.23],[0,2.17,0,.14]], 8, '#ebc47a');
  g.cyl(.17,.31,.2,8,'#777684',0,2.17,0);
  g.band(.33,.07,10,iron,0,2.08,0);
  g.band(.29,.12,9,s.main,0,1.68,0);
  // Padded strike mark faces the swordsman.
  g.at(.32,1.14,0,Math.PI/2,()=>{
    for (const [radius, z, color] of [[.285,0,dark],[.22,.04,'#f2dcac'],[.115,.08,'#a73726']] as const)
      g.cyl(radius,radius,.045,10,color,0,0,z,front);
  });
  const r = rng(88);
  for (let i=0;i<13;i++) {
    const a=i*2.4;
    g.tri([Math.sin(a)*.24,.7,Math.cos(a)*.3],[Math.sin(a+.39)*.24,.7,Math.cos(a+.39)*.3],
      [Math.sin(a)*.34,.32+r()*.24,Math.cos(a)*.39],i%2?rope:'#ad7039');
  }
  return g;
}

/** All static props share the building batch. Leave the gate and escape routes open. */
export function trainingYard(g: Geo, side: Side, land: Land, academy: boolean) {
  const s = WORN[side], r = rng(51), start = g.pos.length;
  g.at(0,0,3.2,0,()=>soil(g,r,11.9,9.7,['#a8784f','#cc995d','#b78350','#d1ab70'],land.ground,.16));
  // Bake worn tracks and contact shade into the sand, even with shadows off.
  for (let i=start;i<g.pos.length;i+=3) {
    const x=g.pos[i], z=g.pos[i+2];
    const edge=Math.min(1,Math.abs(x)/5.7), d=Math.hypot(x-.55,z-3.6);
    const scuff = Math.abs(d-1.83)<.36 ? .84 : 1;
    const k=scuff*(1.09-.48*edge**4-.28*Math.max(0,1-Math.abs(z-7.6))*Math.min(1,Math.abs(x)/2));
    g.col[i]*=k; g.col[i+1]*=k; g.col[i+2]*=k;
    // The trampled path continues through the gate, including over a road.
    const path = Math.min(1, Math.max(0, z-6.4)) * Math.min(1, Math.max(0, 2.3-Math.abs(x)));
    g.col[i] += path*(.45-g.col[i]); g.col[i+1] += path*(.23-g.col[i+1]); g.col[i+2] += path*(.085-g.col[i+2]);
    g.pos[i+1] -= Math.max(0, z-7.65)*.34;
  }
  // Thin patches of local grass survive under the rails. Keep the centre bare.
  const grass = rng(134);
  for(const k of [-1,1]) for(let i=0;i<24*land.tufts;i++) {
    const near = i%2===0;
    const x = k*(near ? 1.53+grass()*4 : 5.42+grass()*.46);
    const z = near ? 7.25+grass()*.53 : .4+grass()*6.9;
    for(let j=0;j<5;j++){
      const dx = (grass()-.5)*.4, dz = (grass()-.5)*.34;
      const a = [x+dx-.06,.07,z+dz], b = [x+dx+.06,.07,z+dz+.04];
      const tip = [x+dx*1.65,.24+grass()*.26,z+dz*1.55];
      g.tri(a,b,tip,j%2?land.tuft:land.ground,.66+grass()*.4);
    }
  }
  for(const [x,z,radius] of [[-.85,7.53,.39],[-.18,7.25,.36],[.64,7.55,.47],[.04,7.92,.32]]) {
    g.at(x,.08,z,x,()=>g.loft([[0,-.18,0,radius,radius*.7],[0,.1,0,radius,radius*.7],[0,.14,0,radius*.88,radius*.59]],6,'#a18c77'));
  }
  // Broken lime line round the sparring circle. The two gaps point at the doors.
  const point=(a:number,radius:number)=>[.55+Math.sin(a)*radius,.202,3.6+Math.cos(a)*radius];
  for(let i=0;i<40;i++){
    if(i%20===0 || i%20===19 || i===12 || i===34)continue;
    const a=i*Math.PI/20, b=a+.151-r()*.018, w=.064+.072*r();
    g.quad(point(a,1.82),point(a,1.82+w),point(b,1.82+w),point(b,1.82),'#efd5a1',.72+r()*.24);
  }
  // Chopped straw and boot scuffs are flat triangles, not separate meshes.
  for(let i=0;i<110;i++){
    const x=i<48?-4.1+(r()-.5)*1.8:(r()-.5)*9.4;
    const z=i<48?(i%2?1.7:5.5)+(r()-.5)*1.85:.38+r()*6.4;
    const a=r()*6.28, u=.06+r()*.19, w=i<48?.038:.065;
    const dx=Math.cos(a), dz=Math.sin(a);
    g.tri([x,.199,z],[x-dz*w,.199,z+dx*w],[x+dx*u,.199,z+dz*u],i<48?'#eabb67':i%3?'#926740':'#dfb578');
  }
  const post=(x:number,z:number)=>{
    g.box(.24,1.27,.24,dark,x,.61,z);
    g.box(.29,.13,.29,iron,x,1.14,z);
    g.box(.21,.08,.21,oak,x,1.24,z);
  };
  const bay=(x:number,z:number,length:number,turn:number,brace:boolean)=>g.at(x,0,z,turn,()=>{
    g.box(length,.18,.13,oak,0,.94,0);
    g.box(length,.12,.1,'#774630',0,.47,0);
    if(brace) for(const k of [-1,1])g.box(length-.13,.095,.07,oak,0,.7,k*.075,[0,0,k*.24]);
  });
  for (const k of [-1,1]) {
    for(let i=0;i<4;i++){
      post(k*5.7,.4+i*2.4);
      if(i)bay(k*5.7,-.8+i*2.4,2.4,Math.PI/2,i!==2);
    }
    for(const x of [3.6,1.5]){
      post(k*x,7.6);
      bay(k*(x+1.05),7.6,2.1,0,x===3.6);
    }
    g.at(k*1.5,0,7.6,k<0?Math.PI:0,()=>{
      g.cyl(.05,.07,1.45,6,dark,0,1.87,0);
      g.cone(.115,.24,6,s.trim,0,2.66,0);
      const a=[0,2.46,0], b=[0,1.79,0], tip=[.94,2.14,0];
      g.tri(a,b,tip,s.main); g.tri(tip,b,a,s.main);
      g.box(.11,.49,.044,s.trim,.19,2.13,0);
    });
    g.lantern(k*3.6,1.28,7.6);
    // Academy standards already occupy the outer corners.
    if(!academy)g.box(.29,.17,.29,s.main,k*5.7,.95,7.6);
  }
  for(const z of [1.7,5.5]){
    g.cyl(.31,.44,.28,7,dark,-4.1,.28,z);
    g.band(.39,.075,7,iron,-4.1,.33,z);
  }
  // Bound straw backstop and tripod behind the painted target.
  g.at(4,0,.55,0,()=>{
    for(const k of [-1,1])g.box(.16,2.15,.16,dark,k*.51,1.07,-.2,[.12,0,k*.16]);
    g.box(.16,1.96,.14,oak,0,.97,-.71,[.54,0,0]);
    g.box(1.7,.15,.22,oak,0,.61,-.12);
    g.cyl(1,1,.38,16,'#ad7539',0,1.55,0,front);
    for(let i=0;i<22;i++){
      const a=i*Math.PI/11;
      g.box(.075,.16,.37,i%2?rope:'#d49b4a',Math.cos(a)*.966,1.55+Math.sin(a)*.966,.018,[0,0,a]);
    }
    for(const [q,c,z] of [[.88,dark,.2],[.81,'#f7e3b6',.225],[.59,s.main,.25],[.38,'#f1deb3',.275],[.2,'#af302a',.3],[.08,'#edbd5b',.325]] as const)
      g.cyl(q,q,.025,16,c,0,1.55,z,front);
  });
  g.at(5,0,6.35,0,()=>{
    g.cyl(.33,.24,.77,8,dark,0,.56,0);
    for(const y of [.33,.88])g.band(y<.4?.28:.34,.09,8,rope,0,y,0);
    for(let i=0;i<6;i++) {
      const x=Math.cos(i),z=Math.sin(i),y=1.13+r()*.2;
      g.box(.035,.98,.035,rope,x*.15,y,z*.15,[z*.18,0,-x*.18]);
      g.box(.12,.21,.045,i%2?s.main:'#fdf0cf',x*.22,y+.37,z*.22,[z*.18,i,-x*.18]);
    }
  });
  g.box(1.88,.035,.15,'#ecd29c',4,.204,5.65);
}
