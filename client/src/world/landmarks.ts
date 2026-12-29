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

/** A desert windcatcher: leaning mudbrick walls, tall vents under a crown of merlons, and a trader's porch in its shade. */
export function windTower(): Scene {
  const g=new Geo(92), r=rng(921);
  const mud='#d39a66', pale='#e6b983', brick=['#b87a4e','#c68a5a','#a86c45'], shade='#4a2f2b', tile='#1f8583', cream='#f0dcb0';
  /** Walls that lean inwards. Half widths at the foot and at the top. */
  const wall=(y:number,w:number,d:number,top:number,w1:number,d1:number,col:string)=>{
    const k=Math.SQRT2; g.loft([[0,y,0,w*k,d*k],[0,top,0,w1*k,d1*k]],4,col,undefined,.03);
  };
  const jar=(x:number,y:number,z:number,s:number,col:string)=>{
    g.loft([[x,y,z,.15*s],[x,y+.3*s,z,.3*s],[x,y+.62*s,z,.12*s],[x,y+.76*s,z,.18*s]],8,col);
    g.cyl(.12*s,.12*s,.02,8,shade,x,y+.77*s,z);
  };
  // The house: a stone footing, plastered walls, and brick where the plaster has come off.
  wall(-.6,1.86,1.62,.42,1.8,1.56,'#a8714c');
  for(const s of [-1,1]){
    for(let i=0;i<5;i++)g.box(.6+r()*.12,.3+r()*.16,.16,brick[i%3],(i-2)*.7,.16,s*1.6,undefined,.12);
    for(let i=0;i<4;i++)g.box(.16,.3+r()*.16,.62+r()*.12,brick[(i+1)%3],s*1.84,.16,(i-1.5)*.76,undefined,.12);
  }
  wall(.4,1.74,1.5,2.95,1.6,1.36,mud);
  for(const [x,y,n] of [[1.12,.72,3],[-1.3,2.1,2],[1.05,2.25,2]])for(let j=0;j<n;j++)for(let i=0;i<n-(j>1?1:0);i++)
    g.box(.24,.105,.06,brick[(i+j)%3],x+(i-(n-1)/2)*.27+(j%2)*.1,y+j*.135,1.515-(y-.4)*.055,undefined,.12);
  for(const s of [-1,1])for(let i=0;i<5;i++)g.box(.1,.11,.1,brick[i%3],s*(1.715-Math.floor(i/2)*.008),1.1+Math.floor(i/2)*.15,-.6+(i%2)*.27+(i>3?.13:0),undefined,.12);
  // Beam ends of the ceiling, the ledge above them and stepped merlons around the roof.
  for(let i=0;i<6;i++)for(const s of [-1,1])g.cyl(.075,.075,.5,6,i%2?oak:'#7c4f34',(i-2.5)*.52,2.58,s*1.52,[Math.PI/2,0,0]);
  wall(2.9,1.7,1.46,3.08,1.7,1.46,pale);
  for(const s of [-1,1]){
    g.box(3.34,.3,.17,mud,0,3.2,s*1.34); g.box(.17,.3,2.6,mud,s*1.58,3.2,0);
    for(let i=0;i<5;i++){g.box(.42,.17,.19,pale,(i-2)*.73,3.42,s*1.34);g.box(.2,.15,.19,pale,(i-2)*.73,3.57,s*1.34);}
    for(let i=1;i<4;i++){g.box(.19,.17,.42,pale,s*1.58,3.42,(i-2)*.67);g.box(.19,.15,.2,pale,s*1.58,3.57,(i-2)*.67);}
  }
  // A small dome on the roof, with jars set out to cool.
  g.cyl(.62,.66,.3,12,pale,.92,3.2,.55);
  g.loft([[.92,3.33,.55,.6],[.92,3.58,.55,.54],[.92,3.8,.55,.36],[.92,3.93,.55,.09]],12,tile,undefined,.05);
  g.cyl(.025,.04,.36,5,'#d8a640',.92,4.08,.55); g.ball(.075,'#e0b04a',.92,4.12,.55,1);
  jar(1.22,3.08,-.5,.8,'#b5623a'); jar(.88,3.08,-.82,.62,'#c98a55');
  // The shaft, set back towards one corner.
  g.at(-.5,0,-.35,0,()=>{
    wall(3,1.06,.96,5.5,.86,.8,pale);
    // Rungs of palm wood stay in the walls for whoever sweeps the vents.
    for(let j=0;j<3;j++)for(const x of [-.44,0,.44]){
      const y=3.72+j*.56, h=.96-(y-3)*.064;
      for(const k of [-1,1])g.cyl(.05,.05,.42,5,oak,x,y,k*(h+.08),[Math.PI/2,0,0]);
      g.cyl(.05,.05,.42,5,oak,h+.18,y,x*.9,[0,0,Math.PI/2]);
      g.cyl(.05,.05,.42,5,oak,-h-.18,y,x*.9,[0,0,Math.PI/2]);
    }
    wall(5.42,.98,.92,5.62,1.06,1,mud);
    wall(5.6,1.02,.96,5.98,1.02,.96,tile);
    for(const [n,w,d] of [[0,1.02,.96],[1,.96,1.02],[2,1.02,.96],[3,.96,1.02]])g.at(0,0,0,n*Math.PI/2,()=>{
      for(let i=0;i<5;i++)g.box(.17,.17,.05,cream,(i-2)*w*.38,5.79,d+.012,[0,0,Math.PI/4]);
      // Three deep vents to a side: piers, pointed heads and a dark throat behind them.
      g.box(w*1.5,1.9,.08,shade,0,6.95,d-.3);
      for(const k of [-1,1])g.box(.26,2.02,.3,pale,k*(w-.13),6.98,d-.15);
      for(const k of [-1,1])g.box(.15,1.96,.24,pale,k*w*.27,6.96,d-.13);
      for(let i=-1;i<2;i++)for(const k of [-1,1]){
        const x=i*w*.52, y=7.96;
        g.tri([x+k*.21,y-.5,d-.03],[x+k*(k>0?.21:0),y,d-.03],[x+k*(k>0?0:.21),y,d-.03],pale);
        g.box(.05,.42,.05,oak,x+k*.055,6.24,d-.1);
      }
      g.box(w*1.5,.06,.07,oak,0,6.44,d-.1);
      for(const k of [-1,1])g.cyl(.045,.045,.62,5,'#7c4f34',k*w*.52,8.12,d+.12,[Math.PI/2,0,0]);
    });
    // The crown spreads a little beyond the vents.
    wall(5.94,1.09,1.03,6.06,1.09,1.03,pale);
    wall(7.92,1.03,.97,8.3,1.17,1.11,mud);
    wall(8.28,1.22,1.16,8.42,1.22,1.16,pale);
    for(const a of [-1,1])for(const b of [-1,1]){
      g.box(.38,.26,.38,pale,a*1,8.54,b*.94); g.box(.22,.24,.22,pale,a*1.05,8.76,b*.99);
    }
    for(const s of [-1,1]){
      g.box(.34,.17,.2,pale,0,8.5,s*1.02); g.box(.17,.15,.18,pale,0,8.65,s*1.02);
      g.box(.2,.17,.34,pale,s*1.08,8.5,0); g.box(.18,.15,.17,pale,s*1.08,8.65,0);
    }
    wall(8.4,.8,.74,8.75,.12,.12,mud);
  });
  // The doorway in a frame of glazed tiles.
  g.at(-.34,0,1.46,0,()=>{
    g.box(1.34,2.12,.16,tile,0,1.04,.02); g.box(1.46,.1,.2,cream,0,2.12,.03);
    for(const k of [-1,1])for(let i=0;i<6;i++)g.box(.12,.12,.04,i%2?cream:'#d9973c',k*.57,.26+i*.33,.115,[0,0,Math.PI/4]);
    g.box(.94,1.56,.06,shade,0,.82,.1);
    g.tri([-.47,1.6,.13],[.47,1.6,.13],[0,2.03,.13],shade);
    for(let i=0;i<4;i++)g.box(.2,1.5+(i%3?.2:0),.07,i%2?'#8a5535':'#75452e',(i-1.5)*.215,.83+(i%3?.1:0),.15,undefined,.1);
    for(const y of [.55,1.35])g.box(.86,.08,.04,dark,0,y,.2);
    g.ball(.06,'#d8a640',.24,1,.22,1); g.box(1.5,.16,.5,'#a8714c',0,.04,.3);
  });
  // A latticed window at the back and one in each side, so that no wall is blank.
  for(const [wx,wz,a,lean] of [[.5,-1.44,Math.PI,.055],[1.68,.45,Math.PI/2,.055],[-1.68,.45,-Math.PI/2,.055]] as const)g.at(wx,0,wz,a,()=>{
    g.box(.86,1.02,.14,cream,0,1.72,0,[-lean,0,0]); g.box(.62,.76,.05,shade,0,1.74,.07,[-lean,0,0]);
    for(let i=-1;i<2;i++)g.box(.05,.76,.05,oak,i*.17,1.74,.1,[-lean,0,0]);
    for(const y of [1.56,1.92])g.box(.62,.05,.05,oak,0,y,.115,[-lean,0,0]);
    g.box(1,.11,.3,'#a8714c',0,1.18,.08); g.box(.98,.1,.24,tile,0,2.28,.03);
  });
  // The awning sags between its poles and ends in a scalloped hem.
  const n=9, x=(i:number)=>-1.62+i*.36, sag=(t:number)=>2.42-t*.55-Math.sin(t*Math.PI)*.11;
  for(let i=0;i<n;i++){
    const col=i%2?cream:tile;
    for(let j=0;j<4;j++){
      const a=j/4,b=(j+1)/4,za=1.45+a*1.5,zb=1.45+b*1.5;
      g.quad([x(i),sag(b),zb],[x(i+1),sag(b),zb],[x(i+1),sag(a),za],[x(i),sag(a),za],col,1-j*.02);
      g.quad([x(i),sag(a)-.03,za],[x(i+1),sag(a)-.03,za],[x(i+1),sag(b)-.03,zb],[x(i),sag(b)-.03,zb],col,.55);
    }
    const y=sag(1), m=x(i)+.18;
    for(const s of [1,-1]){
      const p=[x(s>0?i:i+1),y,2.95], q=[x(s>0?i+1:i),y,2.95];
      g.quad([p[0],y-.16,2.96],[q[0],y-.16,2.96],q,p,col,.88);
      g.tri([p[0],y-.16,2.96],[m,y-.3,2.96],[q[0],y-.16,2.96],col,.88);
    }
  }
  g.cyl(.045,.045,3.4,6,oak,0,1.85,2.93,[0,0,Math.PI/2]);
  for(const s of [-1,1]){
    g.cyl(.055,.08,2.6,6,oak,s*1.56,.68,2.93); g.ball(.09,'#d8a640',s*1.56,2.02,2.93,1);
  }
  // What the trader has laid out: a carpet, dates in baskets, water jars and a bolt of cloth.
  for(let i=0;i<5;i++)g.box(.2,.05,1.05,['#8a3f3a','#d8a03c','#a84a38','#d8a03c','#8a3f3a'][i],.62+i*.2,.06,2.3);
  for(const [bx,bz,c] of [[.72,2.05,'#7d3a22'],[1.3,2.1,'#dc9a34']] as const){
    g.cyl(.25,.18,.27,9,'#bd9152',bx,.21,bz); g.lump(.22,c,bx,.33,bz,.12,1,.5);
  }
  g.cyl(.11,.11,.75,8,'#b8452f',1.05,.2,2.66,[0,0,Math.PI/2]); g.cyl(.115,.115,.12,8,cream,1.05,.2,2.66,[0,0,Math.PI/2]);
  jar(-1.38,-.03,2.02,1.05,'#b5623a'); jar(-1.32,-.03,2.52,.8,'#c98a55');
  g.ground(.72,2.2,-.1);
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
