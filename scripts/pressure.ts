/** Adversarial duels through ordinary player orders. Run node scripts/pressure.ts [seed] [strategy].
 * Deliberately extreme strategies, useful for finding exploits and stalls, not for estimating player win rates. */
import { CFG } from '../shared/config.ts';
import { CASTLES, HAMLETS, HOMES, dist } from '../shared/map.ts';
import { Siege } from '../shared/siege.ts';
import { isFighter } from '../shared/sim.ts';
import type { Order, Side, Snapshot } from '../shared/types.ts';
import { Warlord } from '../shared/warlord.ts';

const plans = ['templar','rider','villages','turtle'] as const;
type Strategy = typeof plans[number];
function pressure(plan: Strategy, v: Snapshot, commands: Order[], rival: Side) {
  const home = CASTLES[v.side], every = v.units.filter(u => isFighter(u.role));
  const move = (at: { x:number; z:number }): Order => ({ t:'move', x:at.x, z:at.z, ids:every.filter(u=>u.mode!=='fight').map(u=>u.id) });
  if (plan === 'turtle') {
    // All building and recruitment decisions stand. Keep the army at the castle.
    return commands.filter(o => (o.t!=='move' && o.t!=='patrol' || dist(o,home)<65) &&
      (o.t!=='attack' || v.foes.some(u=>u.id===o.target && dist(u,home)<65)));
  }
  if (plan === 'villages') {
    // Only castle and village income. Permit milling, baking, housing and training.
    const out: Order[] = commands.filter(o => o.t==='buy' || (o.t==='build' && ['mill','bakery','barracks','cottage'].includes(o.what)));
    const next = HAMLETS.filter((_,i)=>v.hamlets[i].owner!==v.side).sort((a,b)=>dist(a,home)-dist(b,home))[0];
    if (every.length) out.push(move(next ?? HOMES[rival]));
    return out;
  }
  const out: Order[] = commands.filter(o=>o.t!=='buy');
  if (v.free && v.queue.length<2 && v.towers.some(t=>t.side===v.side && t.kind==='barracks' && t.built===1))
    out.push({t:'buy',role:plan});
  // Attack the public castle position as soon as the first group can march.
  const trained = every.filter(u=>u.role===plan);
  if (trained.length >= (plan==='rider'?3:2) && v.time%10<1.5) out.push(move(HOMES[rival]));
  return out;
}

const seed = Number(process.argv[2] ?? 701), only = process.argv[3];
if (!Number.isSafeInteger(seed) || (only && !plans.some(p=>p===only))) throw Error('Expected [seed] [templar|rider|villages|turtle]');
for (const plan of plans) if (!only || plan===only) for (const seat of [0,1] as const) {
  const s=new Siege(seed,CFG.siege.start,['even','even'],[0,1],'realm');
  let state=seed;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const minds=s.sides.map(q=>new Warlord(q,'normal',random));
  for (const bot of minds) bot.kin=s.sides.slice();
  let villages=0, troops=0, towers=0;
  while (!s.over && s.time<2400) {
    s.step();
    for (const q of s.sides) if (!s.over && minds[q].due(s.time)) {
      const v=s.view(q), orders=minds[q].think(v);
      if (q===seat) {
        villages=Math.max(villages,v.hamlets.filter(h=>h.owner===q).length);
        troops=Math.max(troops,v.units.filter(u=>plan==='templar'||plan==='rider'?u.role===plan:isFighter(u.role)).length);
        towers=Math.max(towers,v.towers.filter(t=>t.side===q && t.kind==='tower' && t.built===1).length);
      }
      for (const o of q===seat?pressure(plan,v,orders,s.sides.find(side=>side!==q)!):orders) s.order(q,o);
    }
  }
  console.log(JSON.stringify({seed,plan,seat,seconds:s.time,won:s.over?.winner==null?null:s.over.winner===seat,villages,troops,towers}));
}
