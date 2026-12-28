import { Geo, rng } from './geo.ts';
import type { Scene } from './scenes.ts';

const dark='#4d3430', oak='#94603d', red='#af3925', slate='#304653';

/** Red post lanterns with flared bronze hoods, paired at the approaches to the ford. */
export function riverLantern(g: Geo) {
  g.cyl(.46,.59,.63,8,'#807979',0,.22,0);
  g.box(.39,3.54,.39,red,0,2,0);
  for(const y of [.65,2.1,3.3])g.box(.46,.14,.46,dark,0,y,0);
  g.box(1.05,.17,1.05,slate,0,3.71,0);
  g.shine(()=>g.box(.73,1.02,.73,'#ffc06c',0,4.27,0));
  for(const x of [-.38,.38])for(const z of [-.38,.38])g.box(.08,1.13,.08,dark,x,4.27,z);
  for(const y of [3.89,4.37,4.72])g.box(.84,.055,.84,dark,0,y,0);
  for(let i=0;i<4;i++)g.at(0,0,0,i*Math.PI/2,()=>{
    g.tri([-.83,4.87,.83],[.83,4.87,.83],[0,5.55,0],slate);
    g.box(1.59,.1,.13,'#445764',0,4.86,.8);
    for(const k of [-1,1])g.box(.44,.1,.135,slate,k*.86,4.93,.8,[0,0,k*.38]);
  });
  g.ball(.15,'#cb9645',0,5.59,0,1);
}

export function blossomShrine(): Scene {
  const g=new Geo(32);
  for(let i=0;i<3;i++)g.box(4.4-i*.38,.32,3.75-i*.3,'#877e7d',0,i*.32+.08,0);
  for(const x of [-1.4,1.4])for(const z of [-1,1]) {
    g.cyl(.14,.18,2.76,8,red,x,2.18,z);
    g.cyl(.23,.23,.22,8,dark,x,1,z);
  }
  g.box(3.64,.24,2.85,red,0,3.51,0);
  g.box(2.42,1.72,.24,dark,0,1.68,-1);
  for(let i=-4;i<=4;i++)g.box(.185,1.54,.13,'#c86436',i*.254,1.72,-.83);
  g.cyl(.34,.55,.72,12,'#ba8144',0,2.7,.64);
  g.cyl(.59,.59,.08,12,'#835335',0,2.34,.64);
  g.cyl(.04,.04,.5,6,'#daac58',0,3.25,.64);
  for(const k of [-1,1])for(let i=-9;i<=9;i++){
    const x=i*.244, rise=Math.pow(i/9,4)*.45;
    g.box(.252,.18,1.38,slate,x,4.5+rise,k*.58,[k*.73,0,0]);
    g.box(.252,.17,.97,'#435866',x,3.99+rise,k*1.52,[k*.14,0,0]);
    g.box(.25,.095,.15,'#b67e46',x,3.88+rise,k*1.96);
  }
  g.box(4.8,.22,.29,slate,0,4.99,0);
  return {body:g,front:true};
}

/** Remains of iron working, not a clickable foundry. */
export function bloomery(): Scene {
  const g=new Geo(117), r=rng(880);
  for(const [x,z,s] of [[-.8,0,1],[1.35,-.73,.65]])g.at(x,0,z,0,()=>{
    g.loft([[0,-.3,0,1.22],[0,.8,0,1.08],[0,2.7,0,.62],[0,3.28,0,.65]],10,'#994d32',undefined,.15);
    g.cyl(.55,.55,.08,10,'#32282b',0,3.29,0);
    for(let i=0;i<10;i++)g.at(0,0,0,i*.628,()=>g.box(.42,.28+r()*.38,.24,'#633833',0,3.29,.57));
    g.box(.75,.89,.24,'#251d23',0,.38,1.04);
    for(const k of [-1,1])g.box(.29,1,.4,'#b87852',k*.49,.43,1);
    g.box(1.22,.25,.35,'#744136',0,.89,.99);
  },s);
  for(let i=0;i<25;i++)g.lump(.16+r()*.28,i%3?'#44383a':'#ae6235',r()*2,.12,1+r(),.29,0,.67);
  return {body:g,front:true};
}

/** Split trunk and bleached branches rising from a flooded peat bed. */
export function snag(g:Geo,seed:number){
  const r=rng(seed);
  const wood='#4d4138';
  g.loft([[0,-2,0,.49],[.14,.6,0,.32],[-.17,2.3,.12,.19],[.24,4.4,0,.045]],7,wood);
  for(let i=0;i<5;i++)g.at(0,0,0,i*2.39,()=>{
    const y=.43+i*.56,d=.61+r();
    g.loft([[0,y,0,.147],[d*.63,y+.38,0,.104],[d,y+1.3,0,.029]],5,wood);
    g.loft([[d*.63,y+.38,0,.067],[d+.42,y+.75,.32,.018]],5,'#746354');
  });
}

/** A desert windcatcher with four open vents above its shaded mudbrick base. */
export function windTower(): Scene {
  const g=new Geo(92);
  g.box(3.3,3.3,3.1,'#c48455',0,1.42,0);
  g.box(2.08,4.34,2.08,'#e4ad70',-.45,4.13,-.32);
  for(const y of [3.1,6.1,8.48])g.box(y<4?3.62:2.57,.22,y<4?3.44:2.57,'#ac603e',y<4?0:-.45,y,y<4?0:-.32);
  g.at(-.45,0,-.32,0,()=>{
    g.box(1.94,2.14,1.94,'#503631',0,7.23,0);
    for(let i=0;i<4;i++)g.at(0,0,0,i*Math.PI/2,()=>{
      for(const x of [-1,-.33,.33])g.box(.18,2.26,.23,'#f1bf83',x,7.24,1);
      g.box(2.29,.18,.2,'#29817f',0,5.81,1);
      for(const x of [-.81,.81])g.box(.14,.14,.62,dark,x,6.05,1.12);
    });
  });
  g.box(1.08,2,.15,'#593534',-.24,.98,1.55);
  for(let i=-4;i<=4;i++)g.box(.35,.07,1.85,i%3?'#17696f':'#e2cb94',i*.348,2.41,2.32,[.24,0,0]);
  for(const x of [-1.44,1.44])g.cyl(.067,.08,2.3,6,oak,x,1.05,3.12);
  return {body:g,front:true};
}

/** A split belfry marking the snow trail. */
export function snowBell(): Scene {
  const g=new Geo(29);
  for(const k of [-1,1]){
    g.box(.35,4.5,.4,dark,k*1.13,2.04,0,[0,0,k*.055]);
    g.box(.56,.75,.7,'#737983',k*1.23,.22,0);
    g.box(1.86,.22,2.05,oak,.77*k,4.72,0,[0,0,-k*.53]);
    g.box(1.95,.32,2.11,'#ebf3fa',.85*k,4.92,0,[0,0,-k*.53]);
    g.box(.15,1.3,.18,oak,k*.76,3.59,0,[0,0,k*.68]);
  }
  g.box(3.2,.25,.35,dark,0,4.06,0);
  g.cyl(.07,.08,.54,7,dark,0,3.77,0);
  g.loft([[0,2.41,0,.69],[0,2.6,0,.55],[0,3.4,0,.37],[0,3.58,0,.13]],12,'#ac7840');
  g.cyl(.7,.74,.15,12,'#e0ad5a',0,2.44,0);
  g.ball(.14,dark,0,2.25,0);
  for(let i=0;i<9;i++)g.lump(.33+i%3*.14,'#e2eef7',-1.1+Math.cos(i)*.46,.11,Math.sin(i)*.53,.21,1,.62);
  return {body:g,front:true};
}

/** A lookout perched on a spur. */
export function lookout(): Scene {
  const g=new Geo(142);
  for(let j=0;j<4;j++)g.at(0,0,0,j*Math.PI/2,()=>{
    g.box(.32,6.35,.32,dark,1.32,2.92,1.32);
    for(const k of [-1,1])g.box(.18,5.34,.17,oak,0,2.58,1.32+k*.08,[0,0,.49*k]);
    for(let i=0;i<7;i++)g.box(.42,1.42,.15,i%3?oak:'#75432f',(i-3)*.455,5.88,1.49);
    g.box(3.53,.15,.23,dark,0,6.57,1.52);
    g.box(.18,2,.18,dark,1.3,7.16,1.3);
    for(let i=0;i<4;i++)g.box(4.39-i*1.02,.18,1.04,i%2?'#76332c':'#a74b2e',0,8.16+i*.43,1.72-i*.51,[.62,0,0]);
  });
  g.box(3.6,.32,3.6,dark,0,5.18,0);
  g.cyl(.05,.085,2.3,6,dark,0,10.3,0);
  for(let i=0;i<7;i++)g.box(.34,.78-i*.075,.06,'#cf7536',.15+i*.3,11.02+.14*Math.sin(i),.13*Math.sin(i),[0,-.4*Math.cos(i),0]);
  return {body:g};
}

/** Adjustable thatched hay barrack, the hay partly taken from one side. */
export function hayBarrack(): Scene {
  const g = new Geo(351), r = rng(33);
  for (const x of [-1.6,1.6]) for (const z of [-1.6,1.6]) {
    g.cyl(.084,.145,4.59,7,dark,x,2.13,z);
    for(const y of [2.67,3.04,3.78,4.15])g.box(.29,.067,.095,oak,x,y,z);
  }
  for(let i=0;i<32;i++) {
    const y=.18+i*.085, left=y>1.3 ? .49 : 0;
    g.box(3.08-left+r()*.21,.19,2.92+r()*.32,i%3?'#dca33b':'#f1c15c',-left*.5,y,0,[.01,r()*.057,.02],.1);
  }
  for(let i=0;i<4;i++)g.at(0,0,0,i*Math.PI/2,()=>{
    g.box(3.8,.14,.21,dark,0,3.33,1.7);
    for(let j=0;j<5;j++) {
      const w=2.24-.45*j;
      g.box(w*2,.24,.68,j%2?'#966138':'#b17f40',0,3.47+j*.33,w-.2,[.64,0,0]);
    }
  });
  g.cyl(.1,.22,.52,8,oak,0,4.96,0);
  for(let i=0;i<18;i++)g.box(1.13,.052,.11,'#ebc169',1.64+r(),.08,r()*3-1.5,[0,r()*3,0]);
  return {body:g};
}
