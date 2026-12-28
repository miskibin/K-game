import * as THREE from 'three';
import type { P } from '../../../shared/types.ts';
import { Geo, rng, solidMat } from './geo.ts';
import type { Woods } from './nature.ts';
import { gardens, pastureSites } from './pastureSites.ts';
import { height } from './terrain.ts';

const oak = '#825032', split = '#bb8050', straw = '#e8af48', dark = '#56362b';
const flat = () => 0;
type Floor = (x: number, z: number) => number;

/** The little roofs keep the rain off the bell rope. */
function gate(g: Geo) {
  for (const s of [-1, 1]) {
    g.box(.39, 3.65, .42, oak, s*1.72, 1.64);
    g.box(.57, .81, .61, '#a18d77', s*1.72, .26);
    g.box(.21, 1.42, .24, split, s*1.28, 2.71, 0, [0,0,s*.74]);
    for (let j=0; j<4; j++) {
      g.box(4.88, .16, .55, ['#8e3d25','#ae4926','#bf582b','#ce6530'][j], 0, 3.47+j*.21, s*(1.07-j*.29), [s*.61,0,0]);
    }
  }
  g.box(4.5,.3,.44,dark,0,3.23);
  g.box(5,.18,.27,oak,0,4.27);
  g.cyl(.052,.052,.75,6,dark,0,2.94);
  g.cyl(.27,.44,.55,10,'#c58231',0,2.56);
  g.cyl(.45,.57,.15,10,'#ffd472',0,2.23);
  g.ball(.14, dark, 0,2.12);
  for (const s of [-1,1]) {
    g.box(.52,.52,.085,'#2d6c68',0,3.23,s*.245,[0,0,.785]);
    g.box(.27,.27,.11,'#ffd473',0,3.23,s*.27,[0,0,.785]);
  }
}

function hay(g: Geo) {
  g.cyl(.09,.12,3.15,6,oak,0,1.52);
  g.cyl(1.11,1.36,1.46,10,'#bc7a2c',0,.66);
  for (let j=0;j<5;j++) {
    const r = 1.4-j*.245;
    g.cyl(r-.29,r,.6,10,j%2 ? '#d99232' : straw,.06*j,.81+j*.4,0,[0,j*.18,.06]);
  }
  g.band(1.24,.088,10,oak,.045,1.1,0,[0,0,.06]);
}

export function pasture() {
  const g = new Geo(811), roll = rng(527);
  // A crooked split-rail fence with an opening towards the keep and a second gap behind the herd.
  const posts = Array.from({length:22}, (_,i) => {
    const a = (i-.5)*Math.PI/11, r = 11.6 + roll()*.87;
    if (i<2) return {x:i ? 1.72 : -1.72, z:11.86};
    return {x:r*Math.sin(a),z:r*Math.cos(a)};
  });
  for (const [i,p] of posts.entries()) {
    if (i===11) continue;
    const q=posts[(i+1)%posts.length], dx=q.x-p.x, dz=q.z-p.z, l=Math.hypot(dx,dz);
    if (i>=2) g.box(.23,1.67,.24,oak,p.x,.69,p.z,[0,roll()*.35,roll()*.12-.06]);
    if (i!==0 && i!==10) g.at((p.x+q.x)/2,0,(p.z+q.z)/2,-Math.atan2(dz,dx),()=>{
      for (const y of [.53,1.14]) g.box(l+.14,.175,.13,split,0,y,.12,[0,0,roll()*.045-.022]);
      if (i%3===0) g.box(l,.13,.11,oak,0,.82,.22,[0,0,.25]);
    });
    if (i%4!==1) for (let j=0; j<5; j++) {
      const x=p.x+roll()*1.8-.9, z=p.z+roll()*1.5-.75;
      g.ball(.32+roll()*.32, j%2 ? '#769336' : '#97ae40', x,.18,z,0,.8);
      g.ball(.15,j%3 ? '#ffebbd' : '#e55323',x,.51,z);
    }
  }
  // Clover and longer tufts take root around the rails, where the animals cannot graze.
  for (let i=0; i<114; i++) {
    const a=roll()*Math.PI*2;
    if (Math.abs(Math.sin(a)) < .23) continue;
    const r=10.4+roll()*2.2, x=r*Math.sin(a), z=r*Math.cos(a);
    for(let j=0;j<5;j++) {
      const o=roll()*Math.PI*2, dx=.19*Math.sin(o), dz=.19*Math.cos(o);
      const colour=j%2 ? '#c1bb48' : '#829832';
      const u=[x-dz,-.05,z+dx], v=[x+dz,-.05,z-dx], w=[x+dx*2,.24+roll()*.45,z+dz*2];
      g.tri(u,v,w,colour); g.tri(v,u,w,colour);
    }
    if(i%3===0) g.ball(.12,i%2 ? '#fff7bf' : '#f09c2e',x,.39,z);
  }
  g.at(0,0,11.86,0,()=>gate(g));
  g.at(-5.4,0,-8.6,.6,()=>hay(g),1.3);
  g.at(-8.1,0,-6.8,.4,()=>hay(g),.96);
  // Hollowed log trough with iron hoops.
  g.at(9.92,0,2.47,1.83,()=>{
    g.box(3.9,.75,1.12,oak,0,.37);
    g.box(3.53,.04,.79,'#55b5b4',0,.78);
    for(const s of [-1,1]) {
      g.box(3.98,.2,.16,split,0,.8,s*.49);
      g.box(.2,.2,1.1,split,s*1.87,.8);
      g.box(.12,.86,1.16,'#4e4b46',s*1.46,.42);
    }
  });
  return g.ground(.6,1.5).build();
}

/** Russet apple trees, a picking ladder and straw skeps under the lower boughs. */
export function orchard(floor: Floor = flat) {
  const g = new Geo(616), roll = rng(459);
  for (const [i,[x,z]] of [[-5,-3],[-.3,-4.3],[4.8,-2.5],[-5.7,2.4],[2.5,2.9]].entries()) {
    g.at(x,floor(x,z),z,roll()*3,()=>{
      g.loft([[0,-.34,0,.37],[.13,1.31,0,.26],[-.25,2.35,.15,.17],[0,3.8,0,.12]],6,dark);
      for(let j=0;j<5;j++) g.at(0,0,0,j*2.4,()=>{
        const y=3.1+roll()*.6, r=j===4 ? 0 : 1.21;
        if (r) g.loft([[0,1.45,0,.16],[.09,2.2,.98,.12],[0,y,1.28,.07]],5,oak);
        const colour = i%2 ? ['#6b8c30','#88a439','#a5b939'] : ['#b47221','#dd9322','#ecb136'];
        g.lump(1.63,colour[j%3],0,y+(r?0:1.12),r,.19,1,.85,.14,true);
        if (r) for(const side of [-1,1]) {
          const ax = side*(.22+roll()*.49), ay = y-.62+roll()*.68;
          g.loft([[ax*.52,y,1.86,.049],[ax,ay+.08,2.52,.038]],4,oak);
          g.ball(.25, '#b42c17', ax,ay,2.54);
          g.ball(.115, '#ffe29c', ax+.04,ay+.125,2.61);
        }
      });
    },.89+roll()*.2);
  }
  g.at(-5.66,floor(-5.66,5.25),5.25,.18,()=>{
    for (const s of [-1,1]) g.box(.105,3.58,.11,split,s*.58,1.55,-.56,[-.34,0,0]);
    for (let j=1;j<=7;j++) g.box(1.24,.092,.13,oak,0,j*.41,-j*.145);
  });
  for (let i=0;i<3;i++) {
    const x=-2.95+i*1.48, z=5.2+.49*i;
    g.at(x,floor(x,z),z,-.3,()=>{
      g.box(1.22,.19,1.22,oak,0,.29);
      for (const s of [-1,1]) g.box(.2,.52,1,dark,s*.38,.04);
      for(let j=0;j<7;j++){
        const r=.56-.025*Math.max(0,j-2)**2;
        g.cyl(r-.04,r,.18,9,j%2 ? straw : '#d29340',0,.46+j*.16);
      }
      g.box(.24,.16,.1,dark,0,.54,.526);
    });
  }
  // Fallen windfalls and the picker's slatted crate at the foot of the ladder.
  g.at(-3.75,floor(-3.75,3.8),3.8,.24,()=>{
    g.box(1.86,.21,1.24,oak,0,.07);
    for (const s of [-1,1]) {
      for (const t of [-1,1]) g.box(.13,.96,.13,dark,.84*s,.42,.55*t);
      for (const y of [.34,.65]) {
        g.box(1.9,.23,.09,split,0,y,.63*s);
        g.box(.09,.23,1.32,split,.96*s,y);
      }
    }
    for (let i=0;i<15;i++) g.ball(.23,i%3 ? '#c93419' : '#ea8921',(i%5-2)*.33,.63+roll()*.17,(Math.floor(i/5)-1)*.34);
  });
  for (let i=0;i<20;i++) {
    const x=roll()*11-5.5, z=roll()*8-4;
    g.ball(.17,'#c64721',x,floor(x,z)+.1,z);
  }
  return g.ground(.58,2.3).build();
}

/** Curved trellises, vines at different stages of turning, a dry stone wall and two cypresses. */
export function vineyard(floor: Floor = flat, seed = 255) {
  const g=new Geo(240), roll=rng(seed);
  const colours=seed%2 ? ['#76373a','#99392b','#b65629','#c77824','#ab9329'] :
    ['#8c4825','#b55d23','#c89224','#b79b2a','#849337'];
  for(let row=0; row<6; row++) {
    const length=[7,10,11,10,8,6][row]-Math.floor(roll()*2), base=2.93*row-8.6;
    for(let i=-length; i<=length; i++) {
      const x=i*1.14, z=base+.025*x*x+.2*Math.sin(x*.45), y=floor(x,z);
      if ((i+length)%3===0 || i===length) g.box(.18,2.63,.18,split,x,y+.95,z,[.06,0,i===length?-.15:i===-length?.15:0]);
      g.box(.12,1.53,.14,dark,x,y+.56,z,[0,0,roll()*.22-.11]);
      const hue=Math.min(4,Math.floor(1.51+Math.sin(row*1.3+x*.16)*1.31+roll()*1.8));
      g.lump(.86,colours[hue],x,y+1.24,z,.19,0,1,.16,true);
      g.ball(.54,colours[Math.min(4,hue+1)],x+.41,y+1.69+roll()*.23,z-.12,0,.85);
      if(i%2===0) {
        g.cyl(.17,.045,.41,5,'#4e2945',x,y+.91,z+.65);
        g.box(.054,.48,.06,oak,x,y+1.23,z+.55,[-.48,0,0]);
      }
    }
  }
  for (let i=-8;i<=8;i++) {
    const x=i*1.64,z=-10.64+.024*x*x;
    g.at(x,floor(x,z),z,-x*.048,()=>{
      g.box(1.67,1.29,.87,'#998575',0,.21);
      g.box(1.63,.26,.99,'#c7af8c',0,.97);
      if (i%2===0) for(let j=0;j<3;j++) g.ball(.48,'#768039',roll()*1.2-.6,.19,roll()-.97);
    });
  }
  for(const [x,z,h] of [[-12.4,-5.7,1.08],[-10,-6.45,.82],[11.3,-5.6,.96]]) g.at(x,floor(x,z),z,0,()=>{
    g.cyl(.19,.31,3,7,dark,0,1);
    g.loft([[0,1,0,.36],[0,2.78,0,1.41],[.19,5.4,0,1.06],[.24,8,.2,.54],[.13,9.3,.24,.02]],8,'#315a40',undefined,.18);
    for(let j=0;j<15;j++) {
      const a=j*2.4, r=1-j*.046;
      g.ball(r*.66,j%3===0 ? '#3d6944' : '#2d563a',r*Math.sin(a),2.57+j*.387,r*Math.cos(a),0,1.92);
    }
  },h);
  return g.ground(.59,1.9).build();
}

/** Use the same clearing and rematch lifecycle as wild trees and flowers. */
export function countryside(woods: Woods) {
  const root = new THREE.Group(), mat = solidMat(), pens: THREE.InstancedMesh[] = [];
  function place(p: P, r: number, angle: number, geometry: THREE.BufferGeometry) {
    const mesh = new THREE.InstancedMesh(geometry, mat, 1);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.set(p.x,height(p.x,p.z),p.z);
    mesh.rotation.y=angle;
    root.add(mesh);
    woods.scatter({...p,r,m:mesh,i:0});
    return mesh;
  }
  const pen = pasture();
  for (const p of pastureSites()) {
    const angle = Math.sign(p.x)*1.27;
    pens.push(place(p,13,angle,pen));
  }
  // Level plots reuse a single mesh for each crop. Outlying rows hug the slopes.
  const apples = orchard(), grapes = vineyard();
  for (const p of gardens()) {
    if (!p.hillside) {
      place(p,p.r,p.angle,p.kind === 'vineyard' ? grapes : apples);
      continue;
    }
    const c=Math.cos(p.angle), s=Math.sin(p.angle), y=height(p.x,p.z);
    const floor: Floor = (x,z) => height(p.x+c*x+s*z,p.z+c*z-s*x)-y;
    place(p,p.r,p.angle,p.kind === 'vineyard' ? vineyard(floor,256) : orchard(floor));
  }
  return {root, grazing: (site: number) => woods.has(pens[site],0)};
}
