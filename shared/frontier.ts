import { CFG } from './config.ts';
import { CASTLES, HAMLETS, W, H, bank, dist, FIELDS, FORESTS, OUTCROPS, PACKS, HOUSES } from './map.ts';
import { blocked } from './path.ts';
import type { P, Road, Side, Kingdom } from './types.ts';

const L = CFG.siege.logistics;
export const charters = {
  march: { shop:'farm', soldier:'spear' },
  forge: { shop:'smithy', soldier:'knight' },
  grove: { shop:'hut', soldier:'archer' },
} as const satisfies Record<Kingdom,unknown>;
export const rank = (kills:number) => kills >= L.elite ? 3 : kills >= CFG.vetKills ? 2 : kills >= L.seasoned ? 1 : 0;
export const roadLength = (r:Road) => Math.hypot(r.bx-r.x,r.bz-r.z);
export const roadCost = (r:Road) => Math.ceil(roadLength(r)/L.section)*(r.paved ? L.stone : L.wood);
export function distanceToRoad(p:P,r:Road) {
  const x=r.bx-r.x,z=r.bz-r.z,t=Math.min(1,Math.max(0,((p.x-r.x)*x+(p.z-r.z)*z)/(x*x+z*z||1)));
  return Math.hypot(p.x-r.x-x*t,p.z-r.z-z*t);
}
export function roadSite(r:Road,side:Side,villages:readonly {owner:Side|null}[]) {
  const n=roadLength(r);
  if (!(n>=L.min && n<=L.max)) return false;
  const steps=Math.ceil(n);
  for(let i=0;i<=steps;i++){
    const p={x:r.x+(r.bx-r.x)*i/steps,z:r.z+(r.bz-r.z)*i/steps};
    if(Math.abs(p.x)>=W/2-2 || Math.abs(p.z)>=H/2-2 || blocked(p)) return false;
    if(dist(p,CASTLES[side])>L.range && !HAMLETS.some((h,k)=>villages[k]?.owner===side && dist(p,h)<L.village)) return false;
  }
  return true;
}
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
