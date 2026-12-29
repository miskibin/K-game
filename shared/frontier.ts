import { CFG } from './config.ts';
import { CASTLES, HAMLETS, W, H, bank, dist, FIELDS, FORESTS, OUTCROPS, PACKS, HOUSES } from './map.ts';
import { blocked, cell } from './path.ts';
import type { P, Road, Side, Kingdom } from './types.ts';

const L = CFG.siege.logistics;
export const charters = {
  march: { shop:'farm', soldier:'spear' },
  forge: { shop:'smithy', soldier:'knight' },
  grove: { shop:'hut', soldier:'archer' },
} as const satisfies Record<Kingdom,unknown>;
export const rank = (kills:number) => kills >= L.elite ? 3 : kills >= CFG.vetKills ? 2 : kills >= L.seasoned ? 1 : 0;
const G = CFG.siege.cell;
/** The middle of a square of the building grid. A road fills whole squares, so that it lines up with houses and walls. */
const middle = (v:number) => (Math.floor(v/G)+.5)*G;
/** A stretch straight along the grid between the squares of these two points, the way that is longer. */
export function straight(a:P,b:P):Road {
  const x=middle(a.x),z=middle(a.z),bx=middle(b.x),bz=middle(b.z);
  return Math.abs(bx-x)>=Math.abs(bz-z) ? {x,z,bx,bz:z,paved:false} : {x,z,bx:x,bz,paved:false};
}
/** From one square to another: straight, or round one corner. The legs share no square. */
export function roadLine(a:P,b:P):Road[] {
  const first=straight(a,b),to={x:middle(b.x),z:middle(b.z)},dx=to.x-first.bx,dz=to.z-first.bz;
  return dx||dz ? [first,straight({x:first.bx+Math.sign(dx)*G,z:first.bz+Math.sign(dz)*G},to)] : [first];
}
/** A rectangle between two corners. Older yard orders always meant paving. */
export const yardAt=(a:P,b:P,paved=true):Road=>({x:middle(Math.min(a.x,b.x)),z:middle(Math.min(a.z,b.z)),bx:middle(Math.max(a.x,b.x)),bz:middle(Math.max(a.z,b.z)),paved,yard:true});
/** The middles of all squares of a road. Matches saved earlier have slanting ones as well. */
export function roadCells(r:Road):P[] {
  if(r.yard) { const all:P[]=[]; for(let z=r.z;z<=r.bz;z+=G) for(let x=r.x;x<=r.bx;x+=G) all.push({x,z}); return all; }
  const n=Math.max(1,Math.ceil(Math.hypot(r.bx-r.x,r.bz-r.z))),out:P[]=[];
  for(let i=0;i<=n;i++) {
    const x=middle(r.x+(r.bx-r.x)*i/n),z=middle(r.z+(r.bz-r.z)*i/n);
    if(!out.some(q=>q.x===x && q.z===z)) out.push({x,z});
  }
  return out;
}
export const roadLength = (r:Road) => roadCells(r).length*G;
/** Paving costs the same for every square, a new road nothing where another one already lies. */
export const roadCost = (r:Road,others:readonly Road[]=[]) => {
  const cost=yardCost(r,others);
  return r.paved ? cost.stone : cost.wood;
};
/** Charge only for missing layers of the requested surface. */
export function yardCost(r:Road,others:readonly Road[]=[]) {
  const old=network(others); let wood=0,stone=0;
  for(const p of roadCells(r)) { const q=old.get(`${p.x},${p.z}`); if(!q) wood+=L.wood; if(r.paved && !q?.paved) stone+=L.stone; }
  return {wood,stone};
}
export const nearRoad = (p:P,r:Road):P => {
  if(r.yard) return {x:Math.min(r.bx,Math.max(r.x,p.x)),z:Math.min(r.bz,Math.max(r.z,p.z))};
  const x=r.bx-r.x,z=r.bz-r.z,t=Math.min(1,Math.max(0,((p.x-r.x)*x+(p.z-r.z)*z)/(x*x+z*z||1)));
  return {x:r.x+x*t,z:r.z+z*t};
};
export const distanceToRoad = (p:P,r:Road) => dist(p,nearRoad(p,r));
/** `taken` tells where houses stand. A road goes round them, a yard is laid about them. */
export function roadSite(r:Road,side:Side,villages:readonly {owner:Side|null}[],taken:(p:P)=>boolean=()=>false) {
  // Count before listing: the corners come from the player.
  if(r.yard ? ((r.bx-r.x)/G+1)*((r.bz-r.z)/G+1)>L.yard : r.x!==r.bx && r.z!==r.bz) return false;
  const cells=roadCells(r);
  if(!r.yard && cells.length>L.max) return false;
  return cells.every(p=>{
    if(Math.abs(p.x)>=W/2-2 || Math.abs(p.z)>=H/2-2 || (!r.yard && taken(p)) || [[0,0],[1,0],[-1,0],[0,1],[0,-1]].some(([x,z])=>blocked({x:p.x+x,z:p.z+z}))) return false;
    return dist(p,CASTLES[side])<=L.range || HAMLETS.some((h,k)=>villages[k]?.owner===side && dist(p,h)<L.village);
  });
}
/** Every square with a road once, paved if any of its roads is. */
export function network(roads:readonly Road[]) {
  const out=new Map<string,P & {paved:boolean}>();
  for(const r of roads) for(const p of roadCells(r)) { const k=`${p.x},${p.z}`,q=out.get(k); if(q) q.paved||=r.paved; else out.set(k,{...p,paved:r.paved}); }
  return out;
}
/** The middle strip of every road, one byte a metre: 1 for dirt, 2 for paving. A list of roads is never changed in place, so each has its own. */
const strips=new WeakMap<readonly Road[],Uint8Array>();
export function strip(roads:readonly Road[]):Uint8Array {
  let out=strips.get(roads);
  if(!out) {
    strips.set(roads,out=new Uint8Array(W*H));
    const kinds=network(roads);
    for(const q of kinds.values()) for(let x=-2;x<2;x++) for(let z=-2;z<2;z++) {
      // The middle of the square, and an arm to every road beside it.
      const i=x<-1 ? -1 : x>0 ? 1 : 0,j=z<-1 ? -1 : z>0 ? 1 : 0;
      // Corners belong to it only where four squares meet, so a yard has no gaps.
      const on=(a:number,b:number)=>kinds.has(`${q.x+a*G},${q.z+b*G}`);
      if((i || j) && !(on(i,0) && on(0,j) && on(i,j))) continue;
      out[cell({x:q.x+x+.5,z:q.z+z+.5})]=q.paved?2:1;
    }
  }
  return out;
}
/** Prefer roads when planning, without changing actual walking speeds. */
export const EASE = [1,L.roadPreference/L.dirt,L.roadPreference/L.paved] as const;
/** Cheap prefilter before A*. Allow for diagonal approaches to a nearby road. */
export const helps = (a:P,b:P,roads:readonly Road[]) => {
  const d=dist(a,b);
  return d>CFG.siege.cell && roads.some(r=>{
    const p=nearRoad(a,r),q=nearRoad(b,r),along=dist(p,q);
    return along>0 && dist(a,p)+along*EASE[r.paved?2:1]+dist(q,b) <= d+CFG.siege.cell;
  });
};
/** Find clear, public sites on the flanks, away from starts, resources and flags. */
export function campsites() {
  const sites:P[]=[];
  for(const home of CASTLES) {
    const direction=Math.atan2(-home.z,-home.x);
    for(let i=0;i<600;i++) {
      const r=L.campDistance+(i%7)-3+(i>=160 ? i%31-15 : 0),a=direction+(.84+i*2.4);
      const p={x:Math.round(home.x+r*Math.cos(a)),z:Math.round(home.z+r*Math.sin(a))};
      if(Math.abs(p.x)>W/2-10 || Math.abs(p.z)>H/2-10 || bank(p)<6 || CASTLES.some(q=>q!==home && dist(p,q)<r-2) ||
         [...HAMLETS,...sites].some(q=>dist(q,p)<34) || [...PACKS,...OUTCROPS,...HOUSES].some(q=>dist(p,q)<14) ||
         FORESTS.some(q=>dist(p,q)<q.r+4) || FIELDS.some(q=>dist(p,q)<Math.max(q.w,q.d)*.5+4)) continue;
      if([p,...[0,1,2,3,4,5,6,7].map(j=>({x:p.x+5*Math.sin(j*.785),z:p.z+5*Math.cos(j*.785)}))].some(blocked)) continue;
      sites.push(p);break;
    }
  }
  return sites;
}
