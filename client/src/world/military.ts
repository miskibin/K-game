import type { ArsenalShop, Equipment, Side } from '../../../shared/types.ts';
import { C, Geo, WORN, rng } from './geo.ts';
import { cloth, door, flag, gable, hip, masonry, pane } from './parts.ts';
import type { Moving } from './strong.ts';

const dark='#432b24', heart='#78432b', oak='#a8693c', ash='#d4a467', iron='#434553',
  rim='#c48c38', brass='#fcc561', bone='#f6e8cb', steel='#9caaba', bright='#dbe4ed';
const front: [number,number,number]=[Math.PI/2,0,0];
const slate=['#414b61','#59687e','#697589'], clay=['#913e2c','#b35339','#cd7442'], moss=['#47695e','#577869','#6c8c70'];
const disk=(g:Geo,r:number,d:number,tone:string,x:number,y:number,z:number,n=16)=>
  g.cyl(r,r,d,n,tone,x,y,z,front);
const beam=(g:Geo,x:number,y:number,a:number,b:number,z:number,w:number,col:string)=>
  g.box(w,Math.hypot(a-x,b-y),w,col,(x+a)/2,(y+b)/2,z,[0,0,Math.atan2(x-a,b-y)]);

function bow(g:Geo, paint:string) {
  g.loft([[-1,-.12,0,.033],[-.92,-.22,0,.046],[-.61,.11,0,.065],[-.25,.25,0,.055],
    [0,.225,0,.076],[.25,.25,0,.055],[.61,.11,0,.065],[.92,-.22,0,.046],[1,-.12,0,.033]],8,'#bc7034');
  g.box(1.86,.023,.024,bone,0,-.21,0);
  for(const k of [-1,1]){
    g.ball(.055,brass,k*.94,-.19,0);
    g.box(.065,.13,.14,rim,k*.19,.237,0);
  }
  g.box(.31,.14,.15,paint,0,.225,0);
  g.cyl(.034,.034,1.58,6,ash,0,0,.09);
  g.cone(.125,.33,5,bright,0,.88,.09);
  for(const k of [-1,1])g.box(.075,.35,.052,paint,k*.065,-.65,.09,[0,0,k*.3]);
}

function shield(g:Geo,side:Side,round=false){
  const s=WORN[side];
  if(round){
    disk(g,.87,.17,iron,0,0,0);
    disk(g,.81,.19,rim,0,0,.02);
    disk(g,.71,.21,s.main,0,0,.044);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      g.ball(.043,brass,.764*Math.cos(a),.764*Math.sin(a),.125);
    }
    for(const k of [-1,1])g.box(.115,1.37,.07,bone,0,0,.15,[0,0,k*.75]);
  }else{
    for(const [w,h,z,c] of [[.79,1,0,iron],[.74,.94,.06,brass],[.63,.8,.123,s.main]] as const) {
      g.loft([[0,-h,0+z,.025,.04],[0,-.49*h,z,w*.67,.11],[0,.16*h,z,w,.16],[0,.72*h,z,w,.16],[0,.86*h,z,.05,.06]],8,c);
    }
    g.box(.14,1.28,.074,bone,0,-.04,.26);
    g.box(1.06,.14,.08,bone,0,.2,.26);
  }
  g.ball(.18,brass,0,.12,.27,1);
}

function cuirass(g:Geo,side:Side){
  const s=WORN[side];
  g.loft([[0,-.66,0,.55,.3],[0,-.46,0,.43,.27],[0,.26,.04,.68,.39],[0,.52,0,.56,.27],[0,.62,0,.25,.24]],10,steel);
  for(const k of [-1,1]){
    g.cyl(.29,.34,.24,8,s.cloak,k*.63,.17,.01,[0,0,k*.36]);
    for(let i=0;i<3;i++)g.cyl(.16+i*.046,.28+i*.025,.145,8,i===2?rim:bright,k*(.56+.07*i),.51-.1*i,0,[0,0,k*.42]);
    beam(g,0,-.02,k*.35,.27,.39,.066,brass);
  }
  g.cyl(.32,.43,.15,10,iron,0,.55,.02);
  g.cyl(.31,.32,.052,10,brass,0,.64,.02);
  g.cyl(.49,.5,.13,10,heart,0,-.43,0);
  g.box(.21,.165,.135,brass,0,-.43,.49);
  for(let i=0;i<2;i++)g.cyl(.51+i*.05,.56+i*.05,.15,10,i?iron:steel,0,-.63-.15*i,0);
}

export function wheel(g:Geo,teeth=true){
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,x=Math.sin(a),y=Math.cos(a);
    g.box(.33,.145,.2,i%2?oak:heart,.78*x,.78*y,0,[0,0,-a]);
    g.box(.34,.057,.234,iron,.86*x,.86*y,0,[0,0,-a]);
    if(teeth)g.box(.17,.18,.18,ash,.946*x,.946*y,0,[0,0,-a]);
    if(i%2===0)g.box(.104,.75,.115,ash,.4*x,.4*y,0,[0,0,-a]);
  }
  disk(g,.23,.34,rim,0,0,0,10);
  disk(g,.123,.43,iron,0,0,0,8);
}

export function equipmentModel(kind:Equipment,side:Side) {
  const g=new Geo(810);
  if(kind==='bows')bow(g,WORN[side].main);
  if(kind==='shields')shield(g,side);
  if(kind==='armor')cuirass(g,side);
  if(kind==='gears')wheel(g);
  return g;
}

/** Mortised posts and a cut-stone sill. All positions are relative to the centre of the plot. */
function house(g:Geo,side:Side,w:number,d:number,h:number,wall:string,roof:string[],rise:number,hipped=false) {
  const r=rng(113+w),s=WORN[side],start=g.pos.length;
  g.box(w*2+.25,.79,d*2+.25,C.stoneDark,0,.34,0);
  masonry(g,r,w*2+.28,d*2+.28,.08,.72,21);
  g.box(w*2,h-.64,d*2,wall,0,(h+.64)/2,0);
  for(const y of [.83,h-.1])g.box(w*2+.23,.2,d*2+.23,dark,0,y,0);
  for(const k of [-1,1]){
    for(const j of [-1,1]){
      g.box(.21,h-.57,.2,heart,k*w,(h+.59)/2,j*d);
      beam(g,k*w,h-1.09,k*(w-.92),h-.15,d+.04,.14,heart);
    }
    g.at(k*(w+.025),2.24,0,k*Math.PI/2,()=>pane(g,g,r,s.cloak,false));
    if(!hipped)g.at(0,0,0,k*Math.PI/2,()=>{
      g.tri([-d,h,w],[d,h,w],[0,h+rise,w],wall);
      g.box(.17,rise,.14,heart,0,h+rise/2,w+.03);
      for(const j of [-1,1])beam(g,j*d,h,0,h+rise,w,.15,heart);
    });
  }
  g.underLedge(start,h,1.2,.43);
  if(hipped){
    const width=w*2+.82,depth=d*2+.83;
    hip(g,0,h,0,width,depth,rise,roof[0]);
    // Stagger the fired tiles on the four narrowing faces of the shield hall.
    for(let i=0;i<4;i++)g.at(0,0,0,i*Math.PI/2,()=>{
      const point=(k:number,t:number,lip:number)=>{
        const u=1-k/8, half=(i%2?depth:width)/2-depth*k/16+.06*lip;
        return [half*t,h+rise*(1-u)-.5*u**3+.026+lip*.016,depth*u/2+.06*lip+.012+(i%2?(width-depth)/2:0)];
      };
      for(let k=0;k<8;k++){
        const count=(i%2?8:13)-k;
        for(let j=0;j<count;j++){
          const a=2*(j+.026)/count-1,b=2*(j+.974)/count-1;
          const tone=roof[Math.floor(r()*roof.length)];
          g.quad(point(k,a,1),point(k,b,1),point(k+1,b,0),point(k+1,a,0),tone,.76+k*.05+r()*.11);
        }
      }
    });
  }
  else {
    for(const k of [-1,1])g.box(w*2+.78,.095,Math.hypot(d+.71,rise+.44),dark,0,h+rise*.5-.31,k*(d+.72)/2,[k*Math.atan2(rise+.45,d+.75),0,0]);
    gable(g,r,w,d,h,rise,roof,false);
  }
  g.at(-w*.5,.34,d+.09,0,()=>door(g,1.13,2.24,s.cloak));
  g.box(1.7,.28,.7,C.stoneLight,-w*.5,.17,d+.43);
  g.at(w*.45,2.08,d+.08,0,()=>pane(g,g,r,s.cloak,false));
  g.at(0,h-.23,d+.15,0,()=>cloth(g,s,.73,1.22));
}

function bench(g:Geo,x:number,z:number,w:number){
  for(const k of [-1,1])for(const j of [-1,1])g.box(.16,1,.135,heart,x+k*(w/2-.23),.57,z+j*.31,[0,0,-k*.078]);
  for(let i=0;i<3;i++)g.box(w,.14,.343,i%2?ash:oak,x,1.09,z+(i-1)*.35);
  g.box(w-.27,.13,.14,dark,x,.38,z);
}
function sheaf(g:Geo,side:Side){
  g.cyl(.4,.31,1.04,9,heart,0,.59,0);
  for(const y of [.25,.97])g.cyl(.426,.42,.09,9,iron,0,y,0);
  for(let i=0;i<11;i++){
    const a=i*2.39,x=Math.cos(a)*.32,z=Math.sin(a)*.32,y=1.72+(i%4)*.105;
    g.cyl(.026,.026,y-.6,5,ash,x,.3+y/2,z);
    for(const k of [-1,1])g.box(.046,.29,.07,i%2?bone:WORN[side].main,x+k*.048,y-.12,z,[0,0,k*.25]);
  }
}

function bowyer(side:Side) {
  const g=new Geo(812),s=WORN[side];
  g.at(-1.04,0,-1.47,0,()=>house(g,side,2.12,1.68,3.54,'#ecdbb8',moss,1.98));
  // A yew bow and an arrow above the ridge.
  for(const k of [-1,1])g.box(.13,1.11,.14,dark,-1.04+k*.68,5.62,-1.46);
  g.at(-1.04,6.18,-1.46,0,()=>bow(g,s.main),1.68);
  for(const k of [-1,1])g.box(.17,2.3,.16,heart,2.55+k*.57,1.12,-2.36,[0,0,-k*.22]);
  g.at(2.55,2.23,-2.28,-.35,()=>{
    for(const [i,tone] of [oak,bone,'#ba4732',bone,'#ba4732'].entries())disk(g,1.13-i*.22,.24,tone,0,0,.035*i);
    for(const x of [-.24,.1]){
      g.cyl(.031,.031,1.03,5,ash,x,x*.6,.8,front);
      g.box(.085,.12,.29,s.main,x,x*.6,1.22);
    }
  });
  for(let i=0;i<5;i++)g.cyl(.106,.098,2.9,7,i%2?ash:oak,2.1+i*.23,.21,-.38,front);
  g.at(3.21,0,1.92,0,()=>sheaf(g,side));
  g.at(-2.87,0,2.41,0,()=>sheaf(g,side));
  g.box(.15,.16,1.14,heart,1.05,3.28,.39);
  g.box(.13,.96,.13,dark,1.05,3.02,.37,[-.77,0,0]);
  bench(g,.01,2.44,3.85);
  for(const k of [-1,1])g.cyl(.09,.12,.33,7,iron,k*1.52,1.31,2.4);
  return g.ground(.7,1.92);
}

function shieldmaker(side:Side){
  const g=new Geo(815);
  g.at(.21,0,-1.66,0,()=>house(g,side,2.88,1.66,3.74,'#d7ad77',clay,2.18,true));
  g.at(.23,4.52,.47,0,()=>shield(g,side),1.42);
  for(const k of [-1,1])g.box(.134,1.38,.14,dark,.24+k*.42,4,.28);
  g.at(-2.64,0,2.03,-.33,()=>{
    for(const k of [-1,1])g.box(.14,2.3,.13,heart,k*.77,1.15,0);
    for(const y of [.32,1.46])g.box(1.79,.16,.29,oak,0,y,0);
    g.at(0,1.26,.14,0,()=>shield(g,side,true));
    g.at(0,1.08,-.77,Math.PI,()=>shield(g,side));
  });
  bench(g,.24,2.53,2.65);
  for(let i=0;i<4;i++)g.cyl(.63,.63,.128,12,i%2?heart:oak,.21,1.22+i*.13,2.53);
  g.cyl(.166,.16,.09,10,brass,.21,1.74,2.53);
  for(const k of [-1,1])g.box(.19,1.56,.19,heart,2.85+k*.58,.78,2.04,[0,0,-k*.37]);
  disk(g,.19,.91,dark,2.85,1.52,2.15);
  g.box(1.94,.16,.84,heart,2.85,.19,2.23);
  return g.ground(.66,2);
}

function armorer(side:Side){
  const g=new Geo(818),s=WORN[side];
  g.at(-1.73,0,-1.44,0,()=>house(g,side,1.77,1.83,4.26,'#a49d98',slate,1.94));
  g.at(-1.73,5.02,.99,0,()=>cuirass(g,side),1.29);
  for(const k of [-1,1])g.box(.14,1.31,.14,dark,-1.73+k*.49,4.49,.62);
  // A square ashlar stack, a hood with a riveted lip and a hot bed.
  g.at(1.94,0,-1.64,0,()=>{
    g.box(3.26,1.05,2.94,C.stoneDark,0,.49,0);
    masonry(g,rng(213),3.29,2.96,0,1,6);
    g.box(3.38,.19,3.08,C.stoneLight,0,1.07,0);
    g.box(2.98,2.07,1.67,'#412725',0,1.98,-.53);
    for(const k of [-1,1])g.box(.43,1.45,2.57,C.stone,k*1.34,1.82,.16);
    for(let i=0;i<6;i++)g.box(3.28-i*.32,.29,3.11-i*.26,i%2?'#8f4935':'#b06041',0,2.56+i*.29,0);
    for(let i=0;i<11;i++){
      const y=4.33+i*.335;
      g.box(1.49,.333,1.49,i%3?'#8b4e3d':'#ac654d',0,y,0);
      for(let k=0;k<4;k++) g.at(0,y,0,k*Math.PI/2,()=>{
        g.box(.62,.27,.055,i%2?'#a65939':'#78392b',i%2?.33:-.33,0,.752);
      });
      if(i%4===0)g.box(1.67,.126,1.67,iron,0,y+.04,0);
    }
    for(let i=0;i<3;i++)g.box(1.64+i*.16,.16,1.64+i*.16,i===1?rim:C.stoneLight,0,7.89+i*.16,0);
    g.box(1.42,.09,1.42,'#2c2526',0,8.34,0);
    g.box(3.45,.31,.15,iron,0,2.57,1.57);
    for(let i=-4;i<=4;i++)g.ball(.069,brass,i*.36,2.57,1.67);
    for(let j=0;j<12;j++)g.lump(.235,j%3?'#ff8b22':'#f63615',(j%6-2.5)*.37,1.22,.64+.44*(j%2),.2,0);
    g.at(0,7.01,.84,0,()=>cloth(g,s,1.02,1.56));
  });
  for(let i=0;i<2;i++)g.at(-3.11+i*1.49,0,2.56,.18,()=>{
    g.box(.88,.16,.77,dark,0,.19,0);g.box(.16,2.28,.16,oak,0,1.24,0);
    g.at(0,1.65,.09,0,()=>cuirass(g,side),.79);
    g.cyl(.35,.38,.28,10,iron,0,2.38,0);g.cone(.4,.48,10,steel,0,2.72,0);
    g.box(.074,.36,.076,brass,0,2.48,.384);
  });
  g.cyl(.44,.55,.78,11,heart,1.37,.49,2.48);
  g.box(.64,.36,.54,iron,1.37,.97,2.48);
  g.box(1.39,.24,.63,steel,1.37,1.27,2.48);
  g.box(.95,.075,.22,'#ffb433',1.31,1.44,2.48);
  g.cyl(.54,.44,1.09,12,oak,3.16,.64,2.45);
  for(const y of [.29,1.08])g.cyl(.57,.56,.098,12,iron,3.16,y,2.45);
  g.cyl(.50,.49,.04,12,'#5295b8',3.16,1.18,2.45);
  return g.ground(.7,2.7);
}

function engineer(side:Side) {
  const g=new Geo(820),s=WORN[side];
  g.at(-2.61,0,-1.45,0,()=>house(g,side,2.52,1.72,3.98,'#c7a582',slate,2.32));
  // Timber gantry on masonry footings. Two suspended slings take the weight of the axle.
  for(const x of [.46,5.08]) {
    for(const z of [-2.84,1.65]){
      g.box(.84,.72,.84,C.stoneDark,x,.33,z);
      g.box(.51,6.39,.51,heart,x,3.43,z);
      for(const y of [.84,4.55,6.01])g.box(.58,.23,.58,iron,x,y,z);
      g.box(.36,2.16,.33,oak,x+(x<2?.68:-.68),5.77,z,[0,0,x<2?-.72:.72]);
    }
    g.box(.41,.44,5.37,oak,x,6.51,-.59);
    for(const k of [-1,1])g.box(.3,5.35,.27,heart,x,2.89,-.63,[k*.89,0,0]);
  }
  g.box(5.96,.49,.5,dark,2.77,6.96,1.65);
  g.box(5.94,.37,.45,heart,2.77,6.81,-2.84);
  for(const x of [1.71,3.83]){
    g.box(.28,.28,4.97,oak,x,6.75,-.56);
    disk(g,.34,.23,iron,x,6.8,2);
    disk(g,.14,.29,brass,x,6.8,2.05);
  }
  for(const z of [-2.45,-1.81,-1.17])for(let i=0;i<2;i++)
    g.cyl(.34,.34,3.85,9,i?ash:oak,2.8,.46+i*.6,z,[0,0,Math.PI/2]);
  for(const k of [-1,1]){
    g.box(.26,1.32,.37,dark,2.77+k*1.63,.69,1.89);
    g.box(.63,.24,.63,heart,2.77+k*1.63,1.29,1.89);
  }
  g.at(.46,6.83,1.65,0,()=>flag(g,2.14,s.main,s.trim,1.92));
  g.at(5.08,5.85,2,0,()=>cloth(g,s,.91,1.61));
  // A windlass, a trestle and the partly assembled carriage.
  for(const x of [-4.7,-2.54]){
    g.box(.34,1.69,1.32,heart,x,.82,2.31);
    g.box(.93,.22,1.38,dark,x,.21,2.31);
  }
  g.cyl(.29,.29,2.89,8,oak,-3.62,1.54,2.31,[0,0,Math.PI/2]);
  for(let j=0;j<7;j++)g.cyl(.37,.37,.1,10,ash,-3.98+j*.13,1.54,2.31,[0,0,Math.PI/2]);
  bench(g,-.88,2.48,1.97);
  g.at(-.84,1.19,2.42,0,()=>{
    for(let i=0;i<7;i++)g.box(1.42,.09,.13,i%2?oak:ash,0,i*.085,-.24+i%3*.2);
  });
  return g.ground(.66,2.45);
}

export const militaryModels: Record<ArsenalShop,(s:Side)=>Geo>={bowyer,shieldmaker,armorer,engineer};

// Store time per component so an idle workshop coasts to a stop and resumes without jumping.
function drive(o:Parameters<Moving['move']>[0],t:number,busy:boolean){
  const u=o.userData,dt=Math.min(.1,Math.max(0,t-(u.last??t)));
  u.last=t;
  u.velocity=(u.velocity??0)+((busy?1:0)-(u.velocity??0))*(1-Math.exp(-4.8*dt));
  u.cycle=(u.cycle??0)+dt*u.velocity;
  return u.cycle as number;
}
const hoist=(t:number)=>1.78+1.23*(1-Math.cos(t*1.07));
export const militaryMotion:Record<ArsenalShop,Moving[]>={
  engineer:[
    {
      at:[2.77,0,1.94],turn:0,
      geo:()=>{
        const g=new Geo(896);
        g.box(3.96,.46,.51,oak);
        for(const x of [-1.06,1.06]){
          g.box(.17,.61,.58,'#be9c62',x,.04,0);
          g.ball(.128,iron,x,.38,0);
        }
        for(const x of [-1.78,1.78])g.box(.24,.52,.56,iron,x,0,0);
        return g;
      },
      move(o,t,b){
        const cycle=drive(o,t,b);
        o.position.y=hoist(cycle);
        o.rotation.z=.013*Math.sin(cycle*2.14);
      }
    },
    {
      at:[2.77,6.84,1.94],turn:0,
      geo:()=>{
        const g=new Geo(897);
        for(const x of [-1.06,1.06])g.cyl(.061,.061,1,7,ash,x,-.5,0);
        return g;
      },
      move(o,t,b){o.scale.y=6.54-hoist(drive(o,t,b))}
    },
    {
      at:[-3.68,1.69,2.92],turn:0,
      geo:()=>{const g=new Geo(898);g.at(0,0,0,0,()=>wheel(g),1.5);return g},
      move(o,t,b){o.rotation.z=hoist(drive(o,t,b))*2.2}
    },
  ],
  shieldmaker:[
    {
      at:[2.85,1.49,2.46],turn:0,
      geo:side=>{const g=new Geo(900);shield(g,side,true);return g},
      move(o,t,b){o.rotation.z=-drive(o,t,b)*1.59}
    },{
      at:[.21,1.85,2.53],turn:0,
      geo:()=>{const g=new Geo(901);for(let i=0;i<5;i++)g.ball(.063,brass,.55*Math.sin(i*1.22),-.12,.55*Math.cos(i*1.22));return g},
      move(o,_t,_b,k){o.position.y=1.85-.035*k}
    }
  ],
  bowyer:[
    {
      at:[0,1.32,2.43],turn:0,
      geo:()=>{
        const g=new Geo(902);
        g.loft([[-1.52,0,0,.063],[-1.17,0,.23,.07],[-.53,0,.43,.09],[0,0,.47,.104],[.53,0,.43,.09],[1.17,0,.23,.07],[1.52,0,0,.063]],8,ash);
        for(const k of [-1,1])g.box(.145,.16,.17,heart,k*.22,0,.47);
        g.box(3.09,.025,.025,bone);
        return g;
      },
      move(o,t,b,k){o.scale.z=.59+.42*Math.pow(Math.sin(drive(o,t,b)*1.86),2)+.18*k}
    },
    {
      at:[1.05,3.25,.84],turn:0,
      geo:side=>{const g=new Geo(903);g.box(.104,.49,.098,dark,0,-.18,0);g.at(0,-.79,0,0,()=>bow(g,WORN[side].main),.73);return g},
      move(o,t){o.rotation.z=.15*Math.sin(2.4*t)+.028*Math.cos(4.7*t)}
    }
  ],
  armorer:[
    {
      at:[1.94,1.29,-.47],turn:0,
      geo:()=>{
        const g=new Geo(904);
        for(let i=0;i<7;i++){
          const x=(i-3)*.286,y=.41+.55*Math.abs(Math.sin(i*2));
          g.cone(.198,y,6,'#ef5825',x,y*.42,0,[0,0,.16*Math.cos(i*6)]);
          g.cone(.138,y*.79,6,'#ffc844',x,y*.35,.122);
        }
        return g;
      },
      move(o,t,b,k){o.scale.y=(b?.89:.29)+.14*Math.sin(t*11)+.052*Math.cos(t*22)+k*.22}
    },
    {
      at:[1.36,1.47,2.49],turn:0,
      geo:()=>{const g=new Geo(905);for(let i=0;i<14;i++)g.ball(.047,i%2?'#ff8b25':'#ffdd77',Math.sin(i*2.45),.23+Math.abs(Math.cos(i*3.4)),.53*Math.cos(i*2.45));return g},
      move(o,_t,_b,k){
        const t=1-k;
        o.visible=k>.05;
        o.scale.set(.03+t,Math.max(.01,2.72*t*(1-t)),.03+t);
      }
    }
  ]
};
