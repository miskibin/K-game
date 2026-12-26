import { HAMLETS, HOUSES, VILLAGE_R, bank, dist, roadDist } from './map.ts';
import { lift } from './relief.ts';
import type { P } from './types.ts';

// The renderer, pathfinder and watchmen all use the same two foundations.
// A different land installs a different HAMLETS array.
const sites = new WeakMap<P[], P[][]>();
export function villagePlots(i: number) {
  let list = sites.get(HAMLETS);
  if (!list) sites.set(HAMLETS,list=[]);
  if (list[i]) return list[i];
  const h = HAMLETS[i], slots: P[] = [];
  for (let k=0;k<2;k++) {
    let best = -Infinity, at = h;
    for (let j=0;j<48;j++) {
      const a = j*Math.PI/24;
      for (const r of [VILLAGE_R[i]-3, VILLAGE_R[i]-4.5, 9]) {
        const x = h.x+r*Math.sin(a), z = h.z+r*Math.cos(a), p={x,z};
        const clearance = HOUSES.reduce((min,q)=>Math.min(min,dist(p,q)), 10);
        const separation = k ? dist(slots[0],p) : 14;
        const slope = Math.max(Math.abs(lift(x+2,z)-lift(x-2,z)),Math.abs(lift(x,z+2)-lift(x,z-2)));
        const score = Math.min(7,clearance)*3 + Math.min(3,roadDist(p)) + Math.min(4,bank(p))*4 -
          slope*5 + Math.min(14,separation)*0.3 - Math.max(0,8-separation)*10;
        if (score>best) { best=score; at=p; }
      }
    }
    slots.push(at);
  }
  return list[i]=slots;
}
