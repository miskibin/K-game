/** Repeat small, mirrored stronghold encounters. These are isolated counters,
 * not win rates for whole matches. Run with node scripts/skirmish.ts 20. */
import { CFG } from '../shared/config.ts';
import { Siege } from '../shared/siege.ts';
import { maxHp } from '../shared/sim.ts';
import type { Role, Side } from '../shared/types.ts';

const cases: [string, Role[], Role[]][] = [
  ['armour vs equal arms and bread', Array(3).fill('templar'),Array(12).fill('knight')],
  ['charge vs archers',Array(6).fill('rider'),Array(10).fill('archer')],
  ['charge vs spears',Array(6).fill('rider'),Array(10).fill('spear')],
  ['towers vs infantry',Array(4).fill('tower'),Array(8).fill('knight')],
  ['towers vs artillery',Array(4).fill('tower'),['catapult','catapult','spear','spear']],
];
const samples = Number(process.argv[2] ?? 20);
for (const [label,left,right] of cases) {
  const wins = [0,0,0];
  for (let i=0;i<samples;i++) for (const flip of [0,1] as const) {
    const s = new Siege(101+i,['king']);
    const army = (side: Side, roles: Role[]) => roles.map((role,j) => {
      const row = Math.floor(j/4);
      const u = s.add(side,role,{x:-58 + (side ? 1 : -1)*(13+i%4+row*3),z:-20+(j%4-1.5)*5});
      if (role === 'tower') { u.built=1; u.hp=maxHp(u); }
      return u;
    });
    const a=army(flip,left), b=army(flip===0?1:0,right);
    const live = (us:typeof a) => us.some(u=>u.alive);
    for (let t=0;t<CFG.tick*75 && live(a) && live(b);t++) {
      if (!(t%CFG.tick)) for (const [us,them] of [[a,b],[b,a]]) {
        const target = them.find(u=>u.alive)!;
        for (const u of us) if (u.alive && !u.target && u.role !== 'tower' &&
          !(u.role==='spear' && them[0].role==='tower')) u.target=target;
      }
      s.step();
    }
    wins[live(a)===live(b)?2:live(a)?0:1]++;
  }
  console.log(label, {left:wins[0],right:wins[1],unresolved:wins[2]});
}
