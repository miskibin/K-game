import * as T from 'three';
import { HAMLETS, biomeAt } from '../../../shared/map.ts';
import { villagePlots } from '../../../shared/plots.ts';
import type { HamletView, VillageWork } from '../../../shared/types.ts';
import { C, Geo, TEAM, WORN, rng, solidMat } from './geo.ts';
import { archer, cloth, door, flag, gable, pane } from './parts.ts';
import { height } from './terrain.ts';
import { themeOf } from './villages.ts';

const oak='#875538', beam='#492f26', pine='#b58150', cream='#f7dfb0', hay='#e2b64f', iron='#393443';
const cross: [number,number,number] = [Math.PI/2,0,0];

function sack(g:Geo,x:number,y:number,z:number){
  g.loft([[x,y,z,.29],[x,y+.4,z,.39],[x+.04,y+.81,z,.19],[x+.06,y+.91,z,.23]],8,'#dbc194');
  g.cyl(.21,.23,.09,8,beam,x+.035,y+.75,z);
}

export function villageModel(kind: VillageWork, i:number, tone:string, building:boolean) {
  const g=new Geo(452+i), m=new Geo(617), r=rng(17+i), style=themeOf(i);
  const snow=biomeAt(HAMLETS[i])==='snow', paint={main:tone,trim:C.gold};
  const at=new T.Vector3(), span=1.84;
  let animate:(o:T.Object3D,t:number)=>void;
  const roof=(top:number,rise:number,thatch=false)=>{
    for(const k of [-1,1]) {
      const x=k*span;
      g.tri([x,top,k*1.52],[x,top,-k*1.52],[x,top+rise,0],style.plaster);
      g.box(.14,rise,.14,beam,x,top+rise/2,0);
    }
    for(const k of [-1,1]) {
      const tilt=Math.atan2(rise+.45,2.27);
      g.box(4.73,.11,Math.hypot(rise+.45,2.27),beam,0,top+rise/2-.31,k*1.135,[k*tilt,0,0]);
    }
    gable(g,r,span,1.52,top,rise,thatch?['#b58041','#c79e53','#d5aa5e']:style.roof,thatch,snow?.75:0);
  };
  const frame=(base:number,top:number)=>{
    for(const k of [-1,1])for(const s of [-1,1]){
      g.box(.24,top-base,.24,beam,k*span,(base+top)/2,s*1.52);
      g.box(.17,1.16,.19,oak,k*1.49,top-.46,s*1.52,[0,0,-k*.76]);
      g.box(.37,.26,.38,C.stoneDark,k*span,base+.1,s*1.52);
    }
    for(const z of [-1.52,1.52])g.box(4.1,.22,.26,oak,0,top-.06,z);
  };
  for(let n=0;n<11;n++)g.box(4.25,.25,.36,n%2?'#806554':'#8b7055',0,.055,(n-5)*.37);
  for(const k of [-1,1])for(let n=0;n<5;n++)g.box(.81,.45,.28,n%2?C.stone:C.stoneDark,(n-2)*.82,-.07,k*1.91);
  if(building){
    frame(.1,2.4);
    for(const k of [-1,1]){
      g.box(.15,4.35,.15,pine,0,1.35,k*1.5,[0,0,k*1.04]);
      for(let j=0;j<3;j++)g.box(3.55,.18,.27,oak,0,.33+j*.21,k*.63);
    }
    g.at(-1.85,2.32,1.52,0,()=>flag(g,1.65,tone,C.gold,1.17));
    // The carpenter kneels beside the stack. His hands and hammer share a pivot.
    g.at(1.24,.19,1.53,0,()=>{
      for(const k of [-1,1]){
        g.box(.21,.31,.51,'#604533',k*.18,.16,.2);
        g.loft([[k*.23,.81,0,.12],[k*.17,.59,-.34,.1],[k*.08,.66,-.64,.08]],6,tone);
      }
      g.loft([[0,.19,.04,.32],[0,.58,.02,.28],[0,.84,-.06,.31]],8,tone);
      g.ball(.24,C.skin,0,1.04,-.16);
      g.cyl(.27,.29,.12,9,'#744331',0,1.19,-.16);
      g.cone(.32,.23,9,'#bc8736',0,1.34,-.16);
    });
    at.set(1.24,.86,.89);
    m.box(.09,1,.09,oak,0,.46,0);
    m.box(.59,.24,.28,iron,0,.98,0);
    animate=(o,t)=>{o.rotation.x=-1.24-Math.pow(Math.abs(Math.cos(t*2.7)),3)*.61};
  } else if(kind==='watch'){
    frame(.12,5.25);
    for(let k=0;k<4;k++)g.at(0,0,0,k*Math.PI/2,()=>{
      const z=k%2?span:1.52;
      for(const s of [-1,1])g.box(.16,4.79,.16,oak,0,2.23,z+.09*s,[0,0,s*.71]);
      for(let n=-2;n<=2;n++)g.box(.76,1.02,.16,n%2?pine:oak,n*.79,4.72,2);
      for(const y of [4.23,5.28])g.box(4.22,.16,.28,beam,0,y,2);
      g.at(0,5.26,2.18,0,()=>cloth(g,paint,.94,1.37));
    });
    g.box(4.38,.26,4.38,beam,0,4.1,0);
    frame(4.15,6.8); roof(6.8,1.6);
    g.at(0,8.48,0,0,()=>flag(g,2.5,tone,C.gold,1.86));
    for(let j=0;j<10;j++)g.box(.86,.09,.11,pine,0,.33+j*.38,1.82-j*.029);
    for(const s of [-1,1])g.box(.1,4.05,.11,beam,s*.43,2.1,1.69,[-.08,0,0]);
    g.at(-.77,4.24,.97,.12,()=>archer(g,WORN[TEAM.indexOf(tone)]??WORN[0]));
    at.set(0,5.38,1.36);
    m.box(.24,.23,1.44,oak,0,.14,.35);
    m.loft([[-.95,.16,.24,.04],[0,.16,.73,.11],[.95,.16,.24,.04]],6,beam);
    m.cyl(.06,.06,2,6,pine,0,.28,.6,cross);
    m.cone(.13,.41,5,C.steel,0,.28,1.71,cross);
    animate=(o,t)=>{o.rotation.y=Math.sin(t*.78)*.86};
  } else if(kind==='fair'){
    for(const k of [-1,1])g.box(.14,3.8,.14,beam,k*1.85,2,0);
    for(let j=0;j<9;j++){
      const x=(j-4)*.52,c=j%2?cream:tone;
      for(const k of [-1,1])g.box(.524,.105,2.48,c,x,3.19,k*1.03,[k*.54,0,0]);
      g.box(.52,.38,.1,c,x,2.43,2.07);
      g.tri([x-.26,2.25,2.12],[x,2.04,2.12],[x+.26,2.25,2.12],c);
    }
    frame(.12,2.72);
    for(const z of [-.9,1.26]){
      g.box(3.74,.87,.94,oak,0,.61,z);
      for(let j=0;j<11;j++)g.box(.328,.83,.08,j%2?pine:oak,(j-5)*.33,.63,z+.48);
      g.box(3.98,.14,1.16,beam,0,1.1,z);
      for(let k=-1;k<=1;k++){
        g.box(1.18,.18,.96,pine,k*1.24,1.22,z);
        for(let j=0;j<12;j++)g.lump(.16,[hay,'#ce4027','#98b444'][k+1],k*1.24+(j%4-1.5)*.26,1.4+r()*.08,z+(Math.floor(j/4)-1)*.27,.1,1);
      }
    }
    at.set(-.86,3.14,.86);
    m.cyl(.025,.025,1.09,5,beam,0,-.54,0);
    m.box(.88,.52,.11,C.gold,0,-.84,0);
    m.cyl(.21,.21,.13,10,'#b15b25',0,-.84,0,cross);
    animate=(o,t)=>{o.rotation.z=.16*Math.sin(2*t)};
  } else if(kind==='granary'){
    frame(.08,3.93); roof(3.94,1.94,true);
    for(let j=0;j<9;j++)g.box(3.7,.32,3.01,j%2?oak:pine,0,.95+j*.33,0);
    for(const s of [-1,1]){
      g.box(.14,3.8,.12,beam,0,2.31,1.55+s*.06,[0,0,s*.78]);
      g.box(4.05,.22,.17,beam,0,.75,s*1.56);
      sack(g,s*1.61,.21,1.86);
    }
    g.at(0,.64,1.64,0,()=>door(g,1.38,1.94,oak));
    g.box(.19,.21,2.35,beam,.98,3.54,1.49);
    g.cyl(.27,.27,.15,9,C.gold,.98,3.39,2.48,[0,0,Math.PI/2]);
    g.at(-1.18,3.68,1.71,0,()=>cloth(g,paint,.69,1.21));
    at.set(.98,0,2.46);
    sack(m,0,0,0);m.cyl(.027,.027,2.35,5,cream,0,2,0);
    animate=(o,t)=>{o.position.y=.35+(1-Math.cos(t*1.18))*.64};
  } else if(kind==='sawmill'){
    frame(.12,3.42);roof(3.42,1.34);
    for(let j=0;j<5;j++)g.box(3.8,.29,.12,j%2?pine:oak,0,.45+j*.31,-1.47);
    for(let j=0;j<5;j++){
      const x=(j%3)*.65-1.51+(j>=3?.3:0),y=j>=3?1.06:.51;
      g.cyl(.31,.33,3.72,9,beam,x,y,0,cross);
      g.cyl(.26,.26,.06,9,'#d7a367',x,y,1.86,cross);
      g.cyl(.13,.13,.08,9,pine,x,y,1.86,cross);
    }
    for(const k of [-1,1])g.box(1.4,.91,.23,beam,1,.63,k*1.13);
    g.box(1.65,.18,3.91,oak,1,1.14,0);
    g.cyl(.31,.31,3.9,9,'#a3764b',.9,1.51,0,cross);
    at.set(.88,1.65,1.18);
    m.box(1.38,.22,.17,beam,0,.78,0);
    for(const k of [-1,1])m.box(.12,1.46,.13,pine,k*.62,.09,0);
    m.box(.09,1.92,.17,C.steel,0,-.14,0);
    for(let j=0;j<12;j++)m.box(.08,.095,.1,iron,0,.61-j*.121,.095,[.6,0,0]);
    animate=(o,t)=>{o.position.y=1.65+.37*Math.sin(t*5)};
  } else if(kind==='stable'){
    frame(.12,3.83);roof(3.84,1.37,true);
    g.box(3.73,2.16,.16,beam,0,2.45,-1.5);
    for(const s of [-1,1])g.box(.12,1.8,2.98,oak,s*1.83,2.42,0);
    g.at(-1.47,3.61,1.71,0,()=>cloth(g,paint,.58,1.1));
    for(let j=0;j<5;j++)g.box(3.7,.28,3.05,j%2?oak:pine,0,.32+j*.29,0);
    for(const s of [-1,1]){
      g.box(1.68,.22,.19,beam,s*.92,1.59,1.54);
      g.box(.14,1.92,.14,beam,s*.9,.91,1.59,[0,0,s*.85]);
      g.box(.13,3.45,.14,beam,0,1.85,1.5);
    }
    g.box(1.52,.46,.88,oak,-.97,.45,1.91);
    for(let j=0;j<11;j++)g.lump(.29,hay,-1.51+r()*1.08,.71,1.76+r()*.4,.26,1);
    at.set(.88,1.6,1.16);
    const chestnut='#82462f';
    m.loft([[0,-.16,-.52,.58],[0,.28,.15,.51],[0,1,.61,.35],[0,1.11,.81,.26]],9,chestnut);
    m.loft([[0,1.16,.61,.29],[0,1.01,.99,.36],[0,.68,1.47,.22],[0,.59,1.57,.21]],9,chestnut);
    g.loft([[.88,1.24,-.58,.65],[.88,1.91,.54,.56],[.88,1.96,1.06,.44]],9,chestnut);
    m.lump(.22,'#38242b',0,.56,1.57,.07,1);
    for(const k of [-1,1]){
      m.cone(.12,.37,5,chestnut,k*.2,1.4,.68,[.23,0,-k*.34]);
      m.ball(.075,'#15141c',k*.33,1.07,1.01);
      m.ball(.028,cream,k*.375,1.094,1.046);
      m.box(.045,.15,.68,beam,k*.302,.87,1.13,[.46,0,0]);
    }
    m.loft([[0,1.3,.96,.095],[0,1.18,1.23,.081],[0,.83,1.56,.058]],6,cream);
    m.loft([[0,.1,-.38,.11],[0,.95,.1,.14],[0,1.24,.65,.1]],6,'#392427');
    animate=(o,t)=>{o.rotation.x=.15+.17*Math.sin(t*1.72);o.rotation.y=.18*Math.sin(t*1.26)};
  } else {
    frame(.1,3.2);roof(3.22,1.73);
    g.box(3.66,2.91,2.98,style.plaster,0,1.68,0);
    g.box(3.85,.64,3.12,C.stone,0,.46,0);
    g.at(-.58,.2,1.54,0,()=>door(g,1.28,2.16,beam));
    g.at(1.05,1.75,1.54,0,()=>pane(g,g,r,tone,false));
    g.at(-1.83,3,1.6,0,()=>flag(g,2.86,tone,C.gold));
    for(let j=0;j<5;j++){
      const x=.52+j*.31;
      g.cyl(.044,.045,2.32,6,oak,x,1.25,1.96);
      g.cone(.115,.4,5,C.steel,x,2.55,1.96);
    }
    at.set(1.09,1.29,2.13);
    m.cyl(.68,.68,.18,12,C.steel,0,-.42,0,cross);
    m.cyl(.57,.57,.23,12,tone,0,-.42,0,cross);
    m.ball(.18,C.gold,0,-.42,.15);
    animate=(o,t)=>{o.rotation.z=.09*Math.sin(t*2.35)};
  }
  return {body:g.ground(), accent:m, at, animate};
}

export class Outposts {
  group=new T.Group();
  private material=solidMat();
  private sites=new Map<number,{key:string; root:T.Group; tick:(t:number)=>void}>();
  sync(hamlets: HamletView[] | null) {
    hamlets?.forEach((h,i)=>{
      if(!h.visible) return;
      h.works?.forEach(({kind,left},j)=>{
        const id=i*2+j, tone=h.owner===null?cream:TEAM[h.owner], key=kind+tone+(left>0);
        const prev=this.sites.get(id);
        if(prev?.key===key)return;
        if(prev)this.remove(prev.root);
        const model=villageModel(kind,i,tone,left>0),p=villagePlots(i)[j],v=HAMLETS[i];
        const root=new T.Group();
        root.position.set(p.x,height(p.x,p.z)-.04,p.z);
        root.rotation.y=Math.atan2(v.x-p.x,v.z-p.z);
        const body=new T.Mesh(model.body.build(),this.material),part=new T.Mesh(model.accent.build(),this.material);
        body.castShadow=body.receiveShadow=part.castShadow=part.receiveShadow=true;
        part.position.copy(model.at);
        root.add(body,part);this.group.add(root);
        const {animate}=model;
        this.sites.set(id,{key,root,tick:t=>animate(part,t+i*3+j)});
      });
    });
    if(!hamlets){for(const v of this.sites.values())this.remove(v.root);this.sites.clear()}
  }
  private remove(root:T.Group){
    this.group.remove(root);
    for(const child of root.children)(child as T.Mesh).geometry.dispose();
  }
  update(time:number){for(const v of this.sites.values())v.tick(time)}
}
