import { distanceToRoad, roadLength, roadSite, straight, yardAt, yardCost } from './frontier.ts';
import { CFG } from './config.ts';
import { CASTLES, choice, HAMLETS, HOMES, ORES, ROCKS, dist, useMap, type MapId } from './map.ts';
import { nearestFree } from './path.ts';
import { yardSlots, enlist, isArsenal, extensionCost, crowded, allies, barred, clash, course, fits, isWall, overbuilt, priceOf, snap, standing, tight, inland, type Thing } from './siege.ts';
import { approach, approachPoint, bottleneck, crossing, exposed, observe, route, supplyValue, village, type Reports } from './strategy.ts';
import { Tactics } from './tactics.ts';
import type { DeedKind } from './deeds.ts';
import type { ArsenalShop, VillageWork, Bag, Build, Buyable, Commodity, Goods, Lord, MyUnit, Order, P, Role, Side, Skill, Snapshot } from './types.ts';
import { YARD_SECTIONS, KINDS_OF_GOODS } from './types.ts';

type Plan = { kind: Build; x: number; z: number } | { kind: 'wall'; a: [number, number]; b: [number, number] } | { kind: 'stone' } | /** A mine on the closest deposit, or on the closest rich one. */ { kind: 'ore'; rich: boolean } | /** A quarry on the closest free outcrop. */ { kind: 'rock' };
/**
 * Three castles, in metres from the keep, as the blue side builds them. The rival comes from +x and +z.
 * Build the main gates first to keep exits open. A diagonal gate replaces a planned span.
 */
const at = (kind: Build, x: number, z: number): Plan => ({ kind, x, z }), wall = (ax: number, az: number, bx: number, bz: number): Plan => ({ kind: 'wall', a: [ax, az], b: [bx, bz] });
const clippedFront = wall(-24, 32, 36, 20);
export const LAYOUTS: Plan[][] = [
  // A clipped front corner with a second exit facing the rival.
  [
    at('barracks', 18, 20), at('cottage', -12, 20), at('gate', 10, 32),
    clippedFront, at('gate', 36, 6), wall(36, 20, 36, -24),
    at('tower', 36, 20), at('cottage', -12, 8), at('tower', 36, 0), at('cottage', 4, 20),
    at('gate', -24, 6), wall(-24, 32, -24, -24), at('gate', 10, -24),
    wall(-24, -24, 36, -24), at('cottage', 28, -16), at('tower', 4, 32),
    { kind: 'stone' }, at('tower', 36, -24), at('cottage', -12, -12),
    at('tower', -24, 32), at('tower', 20, 32),
  ],
  // A recessed gate between two projecting wings. Keep the rear open for the lumber camps.
  [
    at('cottage', -12, 16), at('barracks', 18, 20), at('gate', 2, 32),
    wall(-8, 32, 8, 32), at('tower', -16, 40), wall(-8, 32, -16, 40), wall(-16, 40, -24, 40),
    at('tower', 16, 40), wall(8, 32, 16, 40), wall(16, 40, 36, 40), at('cottage', -12, 4),
    at('gate', 36, 2), wall(36, 40, 36, -20), at('tower', 36, 40),
    { kind: 'stone' }, at('cottage', 28, 4), at('tower', 36, 8),
    at('gate', -24, 6), wall(-24, 40, -24, -20), at('cottage', 28, -16),
    at('tower', -24, 40), at('cottage', 4, 20),
  ],
  // A stepped curtain wraps the barracks with a fortified corner facing the centre.
  [
    at('barracks', 18, 20), at('cottage', -12, 8),
    at('gate', 2, 32), wall(-24, 32, 8, 32), at('tower', 8, 32),
    wall(8, 32, 16, 40), wall(16, 40, 28, 40), at('tower', 28, 40),
    at('cottage', -12, -12), wall(28, 40, 40, 28), at('gate', 34, 34),
    at('gate', 40, -2), wall(40, 28, 40, -24), at('tower', 40, 28),
    { kind: 'stone' }, at('cottage', 28, 4), at('cottage', 28, -16),
    at('gate', -24, 6), wall(-24, 32, -24, -24), at('gate', 10, -24),
    wall(-24, -24, 40, -24), at('cottage', 4, 20), at('tower', -24, 32),
  ],
];
/** An expeditionary camp. Two short independent barricades and a forward watch post. */
const BOLD: Plan[] = [
  at('barracks', 18, 20), at('cottage', -12, 8),
  at('cottage', 28, 4), at('cottage', -12, -12), at('tower', 36, 32),
  at('gate', 2, 32), wall(-20, 32, 32, 24), at('cottage', 28, -16),
  at('tower', 20, 32), at('gate', 36, 2), wall(36, 16, 36, -16),
  at('cottage', 4, 20), at('tower', 36, 16),
];
/** The castle of a hostess: the front is ready early, and pits wait on the lawn before both gates. */
const TEA: Plan[] = [at('barracks', 18, 20), at('cottage', -12, 20), at('gate', 10, 32), clippedFront, at('tower', 36, 20), at('trap', 10, 40), at('gate', 36, 6), wall(36, 20, 36, -24), at('trap', 44, 6), at('cottage', -12, 8), at('trap', 42, 38), at('tower', 4, 32), at('trap', 4, 42), at('tower', 36, 0), at('trap', 46, 0), at('trap', 16, 42), at('cottage', 4, 20), at('trap', 46, 12), at('tower', 20, 32), at('trap', 26, 40), at('gate', -24, 6), wall(-24, 32, -24, -24), at('gate', 10, -24), wall(-24, -24, 36, -24), { kind: 'stone' }, at('cottage', 28, -16), at('tower', 36, 12), at('trap', 44, 24), at('tower', 36, -24), at('tower', -24, 32), at('cottage', -12, -12)];
/** What feeds each castle, and after how many steps of the plan above it comes. */
const FEED: [number, Plan][] = [[0, at('hut', 0, -40)], [0, at('hut', 12, -40)], [0, at('farm', -34, -10)], [1, at('cottage', -36, 28)], [1, at('hut', -12, -40)], [2, at('farm', -34, 6)], [2, { kind: 'rock' }], [3, at('mill', 20, -16)], [3, at('bakery', 20, 8)], [4, { kind: 'ore', rich: false }], [4, at('smithy', 0, -20)], [4, at('hut', 24, -40)], [5, { kind: 'ore', rich: true }], [5, at('farm', -50, -10)], [6, at('playground', 12, -20)], [7, at('farm', -34, -26)], [9, at('hut', -12, -52)], [9, at('mill', -44, -36)], [9, at('bakery', -28, -36)], [11, at('farm', -50, -26)], [12, at('smithy', -12, -20)], [12, { kind: 'rock' }]];
/** Rotate the four plans together so no seat always gets the same defences. */
export function castleStyle(side: Side, kingdoms: number, seed: number): Side {
  return kingdoms === 4 ? ((side + (seed >>> 0)) % 4) as Side : side;
}

// Keep the first two lumber camps. Then favour food, timber for soldiers, or a later quarry for the expeditionary camp.
export function buildingPlan(side: Side, lord: Lord, kingdoms: number, skill: Skill = 'normal', map?: MapId) {
  const style = kingdoms === 2 ? (lord === 'gromislaw' ? 3 : 0) : side;
  // With many kingdoms every land keeps its own shape of castle, and the hostess only adds pits before its front gates.
  const plan = kingdoms === 2 && lord === 'hrabina' ? TEA : style === 3 ? BOLD : LAYOUTS[style], pits = lord === 'hrabina' && kingdoms > 2 ? plan.flatMap((p) => p.kind !== 'gate' ? [] : p.z >= 24 ? [at('trap', p.x, p.z + 8), at('trap', p.x + 6, p.z + 10)] : p.x >= 24 ? [at('trap', p.x + 8, p.z), at('trap', p.x + 10, p.z + 6)] : []) : [];
  const todo = FEED.map(([step, p]): [number, Plan] => {
    if (style === 1 && p.kind === 'farm') step = Math.max(0, step - 1);
    if (style === 2 && p.kind === 'hut') step = Math.max(0, step - 2);
    if (style === 3 && skill !== 'hard' && p.kind === 'rock' && step === 2) step = 5;
    return [step, p];
  }).sort((a, b) => a[0] - b[0]);
  const out: Plan[] = [];
  plan.forEach((p, i) => {
    while (todo.length && todo[0][0] <= i) out.push(todo.shift()![1]);
    out.push(p);
    // Keep FEED's timing independent of the extra gate on the clipped corner.
    if (p === clippedFront) out.push(at('gate', 30, 26));
  });
  out.push(...todo.map(q => q[1]), ...pits);
  if (skill !== 'hard') return out;

  // Keep the wings and the expeditionary camp distinct, but give both a way
  // out to the woodcutters through a gate instead of an open rear.
  if (style === 1) out.push(wall(-24, -20, -24, -24), wall(36, -20, 36, -24),
    at('gate', 10, -24), wall(-24, -24, 36, -24));
  if (style === 3) out.push(wall(32, 24, 36, 16), wall(36, -16, 36, -24),
    at('gate', -20, 6), wall(-20, 32, -24, -24), at('gate', 10, -24), wall(-24, -24, 36, -24));

  // The rocky corners on Eagles reject the usual straight runs. Follow the
  // inside edges of the outcrops, where the normal placement rules allow it.
  if (map === 'eagles') {
    if (style !== 3) out.push(wall(-24, 28, -20, 32));
    out.push(wall(36, -16, 24, -16), wall(24, -16, 24, -24));
  }

  // Secure the yard after the first bakery, before mines, traps and extra workshops.
  const opening = out.splice(0, out.findIndex(p => p.kind === 'bakery') + 1);
  return [...opening, ...out.filter(p => isWall(p.kind)), ...out.filter(p => !isWall(p.kind) && p.kind !== 'stone')];
}
const FIGHT: Role[] = ['knight', 'templar', 'spear', 'rider', 'bomber'], FALLS = new Set<Role>([...FIGHT, 'archer']);

/** The bot of the stronghold mode. It plays from the same snapshot as a human and never sees the simulation. */
export class Warlord {
  private next = 0; private plan: Plan[]; private tries = new Map<number, number>(); private busy = new Map<number, number>();
  private war: { all?: boolean; meet?: P; since: number; force: number; on: number; walls: number } | null = null; private rest = 0; private again = 240; private manned = 0; private goal: { hamlet: number; until: number } | null = null;
  /** Marches that came to nothing. */
  private failed = 0;
  private entrenched = new Map<Side,number>();

  /** Remember the scale of a scouted curtain, never an unseen target key. */
  private artilleryGoal(s:Snapshot, men:number) {
    if (this.level==='easy') return 0;
    const plan=CFG.bots.artillery, keep=CASTLES[this.foe];
    let score=0;
    for (const t of s.towers) {
      if (t.side!==this.foe || t.built<1 || dist(t,keep)>CFG.bots.siegePlan.stand) continue;
      score+=t.kind==='tower' ? plan.towerWeight : isWall(t.kind) ? 1 : 0;
    }
    if (score>=plan.walls) this.entrenched.set(this.foe,s.time+plan.memory);
    if ((this.entrenched.get(this.foe)??0)<=s.time || men<plan.minimum ||
        s.stock.food<CFG.siege.civic.bot.low || s.foes.some(f=>dist(f,CASTLES[this.side])<CFG.siege.lords[this.lord].meet)) return 0;
    return men>=plan.second ? CFG.siege.catapult.limit : 1;
  }
  private retake = new Map<number, number>();
  /** Villages a rival took from this ruler: how many times lately, how many soldiers were seen there, and when. */
  private grudges = new Map<number, { times: number; seen: number; at: number }>();
  private held: number[] = [];
  /** Recruits who win a village back while the army is away. */
  private errand: number[] = [];
  /** A village just won back is watched for a while by those who did it. */
  private watch: { hamlet: number; size: number; until: number } | null = null;
  /** Soldiers who fell lately: when, and whose gain it was. */
  private toll: { at: number; n: number }[] = [];
  private side: Side; private level: Skill; private wits = new Tactics(); private other: { hamlet: number; until: number } | null = null; private rnd: () => number; private lord: Lord; /** The largest troop seen under the own walls lately. */ private siege = { most: 0, till: 0 };
  constructor(side: Side, level: Skill, rnd: () => number = Math.random, teams: readonly number[] = [0, 1], lord: Lord = 'baron', map?: MapId, seed = 0) { this.map = map ?? choice(teams.length)[0]; this.foes = teams.map((_, s) => s as Side).filter((s) => teams[s] !== teams[side]); this.side = side; this.level = level; this.rnd = rnd; this.lord = lord;
    this.kingdoms = teams.length;
    this.plan = buildingPlan(castleStyle(side,teams.length,seed), lord, teams.length, level, this.map);
  }
  private map: MapId;
  private kingdoms: number;
  private to = (x: number, z: number): P => { const c = CASTLES[this.side], a = c.x > 0 ? -1 : 1, b = this.map === 'eagles' ? a : c.z > 0 ? -1 : 1; return { x: c.x + x * a, z: c.z + z * b }; };
  /** `foe` is the rival whose castle comes next: the closest one still standing. */
  /** Everybody was in one team from the start: a match to build in peace, so nobody ends the pact. */
  private pals = true;
  private foes: Side[]; private duo = true; private foe: Side = 0; private ours = (o: Side | null) => o !== null && !this.foes.includes(o);

  checkpoint() {
    return Object.fromEntries(Object.entries(this).filter(([, value]) => typeof value !== 'function'));
  }
  restore(state: Record<string, unknown>) {
    const { wits, ...rest } = state;
    Object.assign(this, rest);
    Object.assign(this.wits, wits);
    // Older saves stored the rotated plan, but not the original rotation seed.
    // Replace only an exact legacy plan and discard retries indexed by its steps.
    if (this.level === 'hard' && !('kingdoms' in state)) {
      const saved = JSON.stringify(this.plan);
      const styles = this.kingdoms === 4 ? [0, 1, 2, 3] as const : [this.side];
      const style = styles.find(i => JSON.stringify(buildingPlan(i, this.lord, this.kingdoms)) === saved);
      if (style !== undefined) {
        this.plan = buildingPlan(style, this.lord, this.kingdoms, this.level, this.map);
        this.tries.clear();
      }
    }
  }

  due(time: number) { return time >= this.next; }
  private survey=0;
  private outing?: { ids:number[]; at:P; until:number };
  private expeditionAt=0;

  private logistics(s:Snapshot,out:Order[]) {
    const L=CFG.siege.logistics, home=CASTLES[this.side];
    if(!s.kingdom && s.castle && s.roads) out.push({t:'charter',kind:this.lord==='baron'?'forge':this.lord==='hrabina'?'grove':'march'});
    if(!s.roads || this.level==='easy' || this.war || s.foes.some(f=>dist(f,home)<CFG.bots.campaign.relief)) {
      this.outing=undefined;
      return s;
    }
    if(s.time>=this.survey && s.stock.food>=CFG.siege.civic.bot.low) {
      this.survey=s.time+L.survey;
      const store=s.towers.find(t=>t.side===this.side && t.kind==='depot' && t.built===1);
      const roads=s.roads;
      if(store && s.stock.wood>=L.roadReserve && roads.length<3) {
        const taken=overbuilt(s.towers.filter(t=>t.side===this.side));
        const destinations=[...s.towers.filter(t=>t.side===this.side && t.built===1 && (t.kind==='quarry'||t.kind==='shaft'||t.kind==='hut')),
          ...HAMLETS.filter((_,i)=>s.hamlets[i]?.owner===this.side)].sort((a,b)=>dist(b,store)-dist(a,store));
        for(const p of destinations) {
          // Straight along the longer way. The rest is walked across the grass, so a place at a sharp angle gains nothing from a road.
          const dx=p.x-store.x,dz=p.z-store.z,flat=Math.abs(dx)>=Math.abs(dz),long=Math.max(Math.abs(dx),Math.abs(dz)),off=Math.min(Math.abs(dx),Math.abs(dz));
          if(off>long*L.slant) continue;
          const end=Math.min(long-off-4,L.max*CFG.siege.cell+4); let from=4; const at=(k:number)=>flat ? {x:store.x+Math.sign(dx)*k,z:store.z} : {x:store.x,z:store.z+Math.sign(dz)*k};
          while(from<end && taken(at(from))) from+=CFG.siege.cell;
          if(end-from<12) continue;
          const r=straight(at(from),at(end));
          if(!roadSite(r,this.side,s.hamlets,taken) || roads.some(q=>distanceToRoad({x:r.bx,z:r.bz},q)<L.width)) continue;
          out.push({t:'road',x:r.x,z:r.z,bx:r.bx,bz:r.bz});break;
        }
      }
      if((s.stock.stone??0)>=L.pavingReserve && s.castle>=1) {
        const best=roads.filter(r=>!r.paved).sort((a,b)=>roadLength(b)-roadLength(a))[0];
        if(best) out.push({t:'pave',index:roads.indexOf(best),x:best.x,z:best.z,bx:best.bx,bz:best.bz});
        // With stone to spare the houses around the depot get a paved yard.
        else if(store && roads.length && roads.length<L.roads && !roads.some(r=>r.yard)) for(const r of [8,4].map(k=>yardAt({x:store.x-k,z:store.z-k},{x:store.x+k,z:store.z+k}))) {
          const c=yardCost(r,roads);
          if(s.stock.wood<L.roadReserve+c.wood || (s.stock.stone??0)<L.pavingReserve+c.stone || !roadSite(r,this.side,s.hamlets)) continue;
          out.push({t:'road',x:r.x,z:r.z,bx:r.bx,bz:r.bz,yard:true});break;
        }
      }
    }
    const camps=s.camps?.filter(c=>!c.taken).sort((a,b)=>dist(a,home)-dist(b,home)) ?? [];
    if(this.outing && (this.outing.until<s.time || !camps.some(c=>dist(c,this.outing!.at)<1) ||
      s.units.filter(u=>this.outing!.ids.includes(u.id)).length<L.party)) this.outing=undefined;
    if(!this.outing && !this.raid && !this.hunt && s.towers.some(t=>t.side===this.side && t.kind==='barracks' && t.built===1) && s.towers.some(t=>t.side===this.side && t.kind==='depot' && t.built===1) && camps.length && s.time>=this.expeditionAt && s.time>this.calm && s.units.filter(u=>FALLS.has(u.role)).length>=L.expedition) {
      const idle=s.units.filter(u=>FIGHT.includes(u.role) && !u.guard && (this.busy.get(u.id)??0)<=s.time && !u.high && !u.duty && u.mode!=='fight' && dist(u,home)<CFG.bots.campaign.relief);
      if(idle.length>=L.party) {
        const ids=idle.slice(0,L.party+1).map(u=>u.id), at=camps[0];
        this.expeditionAt=s.time+L.retry;
        this.outing={ids,at,until:s.time+L.retry/2};
        out.push({t:'move',ids,x:at.x,z:at.z});
      }
    }
    const party=this.outing;
    return party ? {...s,units:s.units.filter(u=>!party.ids.includes(u.id))} : s;
  }
  think(s: Snapshot, canBuild = true): Order[] {
    if (s.time < this.next) return []; useMap(this.map); if (this.posted.length) s = { ...s, units: s.units.filter((u) => !this.posted.includes(u.id)) }; if (s.teams) this.foes = s.teams.map((_, q) => q as Side).filter((q) => s.teams![q] !== s.teams![this.side]); const talk = this.parley(s);
    // No rival is left, yet the match goes on: the pact has served its purpose, and somebody has to end it.
    if (this.foes.length) this.pals = false;
    if (s.teams && !this.pals && !this.foes.some(q => !s.out[q])) {
      this.scout=this.raid=null;
      this.reports=[];
      this.war=null;
      this.next=s.time+1;
      if(!this.peace) {
        const [a,b]=CFG.siege.truce;
        this.peace=s.time+a+this.rnd()*(b-a);
      }
      return s.time<this.peace ? talk : [...talk,{t:'betray'}];
    }
    this.peace = 0;
    const proposal=talk.find(o=>o.t==='propose');
    const pending=s.offers?.find(o=>o.from===this.side && o.terms)?.terms;
    const accepting=talk.find(o=>o.t==='answer' && o.yes && s.offers?.some(p=>p.id===o.id && p.kind==='joint'));
    const terms=proposal?.terms ?? pending;
    const commands=this.rule(canBuild ? this.logistics(s,talk) : s,canBuild,terms?.kind==='joint' || !!accepting,terms?.kind==='demand' ? terms.hamlet : undefined);
    // Only send an uncommitted nearby soldier. Never interrupt a battle to loot.
    if (s.spoils?.length) for (const p of s.spoils) {
      const u=s.units.find(q=>q.mode==='idle' && !q.guard && !q.high && FIGHT.includes(q.role)
        && dist(q,p)<Math.min(CFG.reach.archer, p.left*CFG.speed*.65)
        && !commands.some(o=>'ids' in o && o.ids?.includes(q.id)));
      if (!u || s.foes.some(f=>dist(f,p)<CFG.reach.archer)) continue;
      commands.push({t:'move',ids:[u.id],x:p.x,z:p.z});
      break;
    }
    return [...talk,...commands];
  }
  /** Sides played by other bots. Only allied marches can be proposed to another bot. */
  kin: Side[] = []; private ask = 0; /** When a pact without rivals ends. */ private peace = 0; private heard = new Set<number>();
  // One bounded record per ruler. Only news already delivered to this seat counts.
  private relations = new Map<Side, { goodwill: number; grudge: number; pause: number }>();
  private relation(side: Side) {
    let r = this.relations.get(side);
    if (!r) { r = { goodwill: 0, grudge: 0, pause: 0 }; this.relations.set(side, r); }
    return r;
  }
  private remember(s: Snapshot) {
    const c = CFG.bots.relations, memory = c.stance[this.lord].memory;
    for (const e of s.events) {
      if (e.e === 'agreed' && e.result!=='joint') this.paidUntil=s.time+CFG.siege.diplomacy.cooldown*2;
      if (e.e === 'refused' && e.kind === 'pact') this.relation(e.by).pause = s.time + c.pause;
      if (e.e === 'deal') {
        const got = this.value(e.got), gave = this.value(e.gave);
        if (got >= (gave ? c.trade : c.gift) && got >= gave) this.relation(e.with).goodwill = s.time + c.goodwill;
      }
      if (e.e !== 'fate') continue;
      const r = this.relation(e.who);
      if (['robbed', 'unpaid', 'unpaidBill', 'captives'].includes(e.news)) {
        r.grudge = s.time + c.grudge * memory;
        r.goodwill = 0;
      } else if (['gift', 'warned', 'lent', 'repaid', 'paid'].includes(e.news)) r.goodwill = s.time + c.goodwill;
    }
  }
  private value(b: Bag) {
    return (Object.keys(b) as Goods[]).reduce((n, k) => n + b[k]! * CFG.bots.relations.value[k], 0);
  }
  private willing(s: Snapshot, side: Side) {
    const r = this.relation(side), c = CFG.bots.relations;
    if (s.traitors?.includes(side) || r.grudge > s.time || r.pause > s.time) return false;
    const lands = (q: Side) => s.hamlets.filter(h => h.owner === q).length;
    // Distrust a dominant neighbour. An ally is welcome against a common stronger enemy.
    const mine = lands(this.side), theirs = lands(side);
    const threatened = this.foes.some(q => q !== side && !s.out[q] && lands(q) > mine && lands(q) >= theirs);
    return threatened || r.goodwill > s.time || (s.time >= c.stance[this.lord].wait && theirs <= mine);
  }
  /** What one piece is worth to somebody who has `have` of it. */
  private worth(k: Goods, have: number) { return CFG.bots.relations.value[k] * (have < 40 ? 1.5 : have > 400 ? 0.5 : have > 200 ? 0.75 : 1); }
  private paidUntil = 0;
  // A proposal can fail because the other ruler is already in private talks.
  // Never keep a whole army waiting by sending the same request every decision.
  private tryAgain = 0;
  private mobilised(s: Snapshot) {
    const n=CFG.bots.negotiation;
    return s.units.filter(u=>FIGHT.includes(u.role) && !u.high && u.hp>n.recover && u.mode!=='fight').length>=n.force &&
      s.units.some(u=>u.role==='ram') && !s.foes.some(u=>u.role!=='peasant' && dist(u,CASTLES[this.side])<n.nearby);
  }
  private negotiate(s: Snapshot, out: Order[], reserve: Record<Goods,number>) {
    const d=CFG.siege.diplomacy, n=CFG.bots.negotiation;
    const agreement=s.accords?.find(a=>a.terms.kind==='joint');
    const pending=s.offers?.filter(o=>o.terms) ?? [];
    for (const o of pending) {
      if (!o.terms || o.to!==this.side || o.left>d.answer-n.decide || this.heard.has(o.id)) continue;
      this.heard.add(o.id);
      if (o.terms.kind==='joint') {
        const target=o.terms.target;
        const yes=!agreement && !this.war && !s.traitors?.includes(o.from) &&
          this.relation(o.from).grudge<=s.time && !this.foes.includes(o.from) &&
          this.foes.includes(target) && !s.out[target] && this.mobilised(s) && this.rest<=s.time;
        out.push({t:'answer',id:o.id,yes});
        continue;
      }
      const village=o.terms.hamlet, at=HAMLETS[village];
      const attackers=s.foes.filter(u=>u.side===o.from && u.role && FALLS.has(u.role) &&
        !u.high && dist(u,at)<d.vicinity && (u.hp??0)>n.recover);
      const relief=[...s.units,...s.mates].filter(u=>u.role && FALLS.has(u.role) && dist(u,at)<n.nearby);
      const villages=s.hamlets.filter(h=>h.owner===this.side);
      const resisted=relief.some(u=>dist(u,at)<CFG.captureRadius);
      const danger=!resisted && attackers.length>=Math.max(d.pressure,relief.length*n.ratio) &&
        attackers.some(u=>dist(u,at)<CFG.captureRadius);
      // Do not pay a recurring tax, sell the last village or spend the reserve.
      const concede=danger && this.paidUntil<=s.time && !s.traitors?.includes(o.from) &&
        this.relation(o.from).grudge<=s.time && s.hamlets[o.terms.hamlet].owner===this.side;
      if (concede && reserve.wood>=n.reserve+d.tribute) {
        reserve.wood-=d.tribute;
        out.push({t:'answer',id:o.id,yes:true,tribute:true});
      } else {
        const otherRaid=s.hamlets.some((h,i)=>i!==village && h.owner===this.side && h.flag?.side===o.from && !h.flag.paused);
        out.push({t:'answer',id:o.id,yes:concede && villages.length>1 && otherRaid});
      }
    }
    if (pending.length || s.proposalWait || s.time<this.tryAgain || s.time<n.first || this.level==='easy') return;
    if (s.teams && !agreement && !this.war && this.rest<=s.time && this.mobilised(s)) {
      const ally=s.out.findIndex((lost,q)=> !lost && q!==this.side && s.teams?.[q]===s.teams?.[this.side] &&
        !s.traitors?.includes(q as Side) && this.relation(q as Side).grudge<=s.time);
      const target=this.foes.filter(q=>!s.out[q]).sort((a,b)=>
        s.hamlets.filter(h=>h.owner===b).length-s.hamlets.filter(h=>h.owner===a).length)[0];
      if (ally>=0 && target!==undefined) {
        out.push({t:'propose',to:ally as Side,terms:{kind:'joint',target}});
        return;
      }
    }
    // A bot only addresses a human rival. No implicit bot cartel.
    if (s.stock.wood>=n.reserve || this.war || this.paidUntil>s.time) return;
    for (const [i,h] of s.hamlets.entries()) {
      if (h.owner===null || !this.foes.includes(h.owner) || this.kin.includes(h.owner) ||
        s.accords?.some(a=>a.protected.includes(i)) || s.traitors?.includes(h.owner)) continue;
      const at=HAMLETS[i], troops=s.units.filter(u=>FALLS.has(u.role) && !u.high && u.hp>n.recover && dist(u,at)<d.vicinity);
      if (troops.length<d.pressure || !troops.some(u=>dist(u,at)<CFG.captureRadius)) continue;
      if (s.foes.some(u=>u.role && FALLS.has(u.role) && dist(u,at)<d.vicinity)) continue;
      out.push({t:'propose',to:h.owner,terms:{kind:'demand',hamlet:i}});
      return;
    }
  }

  private barter(s: Snapshot): Order[] {
    const q = this.swap, c = CFG.bots.swap, value = CFG.bots.relations.value;
    if (!q || s.time < this.swapAt || s.out[q.to] || s.offers?.some(o => o.from === this.side && o.to === q.to)) return [];
    if ((s.stock[q.give] ?? 0) < c.lot + c.keep || (s.stock[q.want] ?? 0) >= c.enough) return [];
    this.swapAt = s.time + c.every;
    return [{ t: 'offer', to: q.to, give: { [q.give]: c.lot }, want: { [q.want]: Math.ceil(c.lot * value[q.give] / value[q.want]) } }];
  }
  private parley(s: Snapshot): Order[] {
    const barter = this.barter(s);
    const out: Order[] = [...barter], st = s.stock as Record<Goods, number>, sum = (b: Bag) => (Object.keys(b) as Goods[]).reduce((n, k) => n + b[k]! * this.worth(k, st[k] ?? 0), 0);
    this.remember(s);
    // Expired or replaced offers need no history. A repeated request cannot reroll a refusal.
    const pending = new Set((s.offers ?? []).map(o => o.id));
    for (const id of this.heard) if (!pending.has(id) && id !== s.card?.id) this.heard.delete(id);
    const c = CFG.bots.relations, reserve = { ...st };
    this.negotiate(s,out,reserve);
    for (const o of s.offers ?? []) {
      if (o.terms) continue;
      if (o.to !== this.side || o.left > CFG.siege.offer - 3 || this.heard.has(o.id)) continue;
      this.heard.add(o.id);
      const r = this.relation(o.from);
      if (o.kind === 'pact') {
        const yes = this.willing(s, o.from);
        if (!yes && r.pause <= s.time) r.pause = s.time + c.pause;
        out.push({ t: 'answer', id: o.id, yes });
        continue;
      }
      const price = s.traitors?.includes(o.from) ? c.price.traitor : r.grudge > s.time ? c.price.offended
        : !this.foes.includes(o.from) ? c.price.ally : r.goodwill > s.time ? c.price.partner : c.price.rival;
      const keys = Object.keys(o.want) as Goods[];
      // No circular barter, simultaneous overdrafts or buy-low/sell-high loops.
      const spare = keys.every(k => !o.give[k] && (reserve[k] ?? 0) - o.want[k]! >= (k === 'food' ? 40 : 10));
      const yes = spare && this.value(o.give) >= this.value(o.want) && sum(o.give) >= sum(o.want) * price;
      if (yes) for (const k of keys) reserve[k] -= o.want[k]!;
      out.push({ t: 'answer', id: o.id, yes });
    }
    // Questions of the advisor: whatever comes to his mind, if he can pay for it.
    if (s.card && s.card.left < CFG.siege.fate.stand - 5 && !this.heard.has(s.card.id)) { this.heard.add(s.card.id); const dear = (Object.entries(CFG.siege.fate.cards[s.card.kind][0].cost) as [Goods, number][]).some(([k, n]) => (st[k] ?? 0) < n * 1.5); out.push({ t: 'choose', id: s.card.id, pick: dear || this.rnd() < 0.5 ? 1 : 0 }); }
    if (out.some(o=>o.t==='propose')) {
      this.tryAgain = s.time + CFG.siege.diplomacy.answer;
      return out;
    }
    if (!this.ask) this.ask = 200 + this.rnd() * 200; if (s.time < this.ask) return out; this.ask = s.time + 240 + this.rnd() * 240;
    const folk = s.out.map((_, q) => q as Side).filter((q) => q !== this.side && !s.out[q] && !this.kin.includes(q)); if (!folk.length) return out; const to = folk[Math.floor(this.rnd() * folk.length)];
    if (s.teams && allies(this.side,to,s.teams,s.out) && this.willing(s,to)) {
      const partner=this.lord==='baron' && this.relation(to).goodwill>s.time;
      if(partner || this.rnd()<0.5) { out.push({t:'pact',to}); return out; }
    }
    if (s.traitors?.includes(to) || this.relation(to).grudge > s.time) return out;
    const all = (['food', 'wood', 'stone', 'bread', 'iron'] as Goods[]).sort((a, b) => (st[b] ?? 0) - (st[a] ?? 0)), much = all[0], few = all[all.length - 1];
    if ((st[much] ?? 0) > 160 && (st[few] ?? 0) < 60) {
      // Apply the same value floor in both directions. Rounding down paid a margin on resale.
      const count = Math.ceil(60 * c.value[much] / c.value[few]);
      out.push({ t:'offer', to, give:{ [much]:60 }, want:{ [few]:count } });
    }
    return out;
  }
  // Only plain data goes into a checkpoint. Commands still go through send()
  // so a returning scout cannot also be ordered to a village on the same tick.
  private reports: Reports = [];
  private scout: { id:number; foe:Side; point:P; until:number } | null = null;
  private raid: { ids:number[]; foe:Side; point:P; until:number } | null = null;
  private scoutAt = 0;
  private raidAt = 0;
  /** An ally who has `give` and lacks `want` keeps asking `to` for a fair exchange. */
  swap: { to: Side; give: Goods; want: Goods } | null = null; private swapAt = 60;
  /** Seconds for which this lord leaves everybody in peace. Skirmishes of the trail begin with some. */
  calm = 0;
  /** What a skirmish of the trail is about, when it is not the fall of a king: gold makes a merchant of him, bells send him after every village. */
  deed: DeedKind | null = null;
  /** Guards of villages who never leave their post, so he does not count them. */
  posted: number[] = [];
  /** The bell of the ship gave a rival king away. A small troop looks for him there. */
  private hunt: { ids: number[]; side: Side; point: P; until: number } | null = null;
  private chase(s: Snapshot, men: MyUnit[], out: Order[]) {
    const h = this.hunt, c = CFG.bots.hunt; if (!h) return men;
    if (!h.ids.length) {
      const fit = men.filter(u => !u.high && !u.guard && u.mode !== 'fight' && u.hp > CFG.bots.strategy.safe && (this.busy.get(u.id) ?? 0) <= s.time);
      // Horsemen first: the king does not wait.
      h.ids = fit.sort((a,b) => Number(b.role === 'rider') - Number(a.role === 'rider') || dist(a,h.point) - dist(b,h.point))
        .slice(0, Math.min(c.most, Math.floor(men.length / 2))).map(u => u.id);
      if (h.ids.length < c.least) { h.ids = []; if (s.time >= h.until) this.hunt = null; return men; }
    }
    const squad = men.filter(u => h.ids.includes(u.id)), rest = men.filter(u => !h.ids.includes(u.id));
    const prey = s.foes.find(f => f.role === 'king' && f.side === h.side);
    if (prey) { h.point = { x: prey.x, z: prey.z }; h.until = Math.max(h.until, s.time + c.chase); }
    const home = prey && dist(prey, CASTLES[h.side]) < CFG.siege.land, there = !prey && squad.some(u => dist(u, h.point) < c.arrive);
    if (squad.length < c.least || s.time >= h.until || home || there || !this.foes.includes(h.side) || this.guarded(s, h.point)) {
      this.send(s, squad, out, { t: 'move', ids: [], ...this.to(18,20) }, 0); this.hunt = null; return rest;
    }
    const idle = squad.filter(u => !u.aim || u.aim.foe !== !!prey || dist(u.aim, h.point) > c.arrive);
    this.send(s, idle, out, prey ? { t: 'attack', ids: [], target: prey.id } : { t: 'move', ids: [], ...h.point }, 0);
    return rest;
  }
  private operations(s:Snapshot, men:MyUnit[], out:Order[]) {
    const c=CFG.bots.strategy, style=c.style[this.lord], yard=CASTLES[this.side], keep=CASTLES[this.foe];
    const available=men.filter(u=>!u.high && !u.guard && u.mode!=='fight' && u.hp>c.safe &&
      (this.busy.get(u.id)??0)<=s.time);
    const assigned=new Set<number>();
    const home=this.to(18,20);
    const reserve=(group:MyUnit[])=>group.forEach(u=>assigned.add(u.id));
    const close=(p:P)=>s.foes.filter(u=>u.role && FALLS.has(u.role) && dist(u,p)<c.observe);

    // Reconnaissance never postpones a siege or empties the reserve.
    if(!this.scout && s.time>=Math.max(style.scout,this.scoutAt,this.calm) && men.length>=c.minimum && !tight()) {
      const rider=available.find(u=>u.role==='rider' && !this.raid?.ids.includes(u.id));
      if(rider) {
        const post=approachPoint(yard,keep,c.scoutRange,this.lord==='gromislaw'?-1:1);
        this.scout={id:rider.id,foe:this.foe,point:post,until:s.time+c.scoutTime};
        this.scoutAt=s.time+c.interval;
      }
    }
    if(this.scout) {
      const a=this.scout, u=men.find(m=>m.id===a.id);
      if(!u) this.scout=null;
      else {
        const back=a.foe!==this.foe || s.time>=a.until || u.hp<c.safe || dist(u,a.point)<c.margin ||
          close(u).length || s.towers.some(t=>t.side===this.foe && t.kind==='tower' && dist(t,u)<c.radius);
        reserve([u]);
        if(back) {
          this.send(s,[u],out,{t:'move',ids:[],...home},0);
          this.busy.set(u.id,s.time+c.hold);
          this.scout=null;
        } else if(!u.aim || dist(u.aim,a.point)>c.margin) this.send(s,[u],out,{t:'move',ids:[],...a.point},c.hold);
      }
    }
    const target=exposed(s,this.foe,this.reports);
    if(!this.raid && target && s.time>=Math.max(style.raid,this.raidAt,this.calm) && men.length-assigned.size>=c.minimum) {
      const team=available.filter(u=>!assigned.has(u.id) && u.role!=='archer')
        .sort((a,b)=>dist(a,target)-dist(b,target)).slice(0,c.detachment);
      if(team.length>=c.guard) {
        this.raid={ids:team.map(u=>u.id),foe:this.foe,point:{x:target.x,z:target.z},until:s.time+style.window};
        this.raidAt=s.time+c.interval;
      }
    }
    if(this.raid) {
      const a=this.raid, squad=men.filter(u=>a.ids.includes(u.id));
      const t=s.towers.find(t=>t.side===a.foe && t.built===1 && supplyValue(t)>0 && dist(t,a.point)<1);
      const lost=!t && (squad.some(u=>dist(u,a.point)<c.observe) ||
        !this.reports.some(r=>r.kind==='supply' && r.side===a.foe && dist(r,a.point)<1));
      const abort=lost ||
        squad.some(u=>u.hp<c.safe) || a.foe!==this.foe || s.time>=a.until || squad.length<c.guard ||
        this.guarded(s,a.point) || squad.some(u=>close(u).length>=c.guard);
      reserve(squad);
      if(abort) {
        this.send(s,squad,out,{t:'move',ids:[],...home},0);
        this.raid=null;
      } else {
        const idle=squad.filter(u=>u.mode!=='fight' && (!u.aim || u.aim.foe!==!!t || dist(u.aim,a.point)>c.margin));
        this.send(s,idle,out,t?{t:'attack',ids:[],target:t.key}:{t:'move',ids:[],...a.point},c.hold);
      }
    }
    // A small screen holds a crossing instead of keeping the entire army at home.
    if(style.blockade && men.length-assigned.size>=c.minimum && s.time>=c.opening) {
      const point=crossing(yard,keep,style.blockade);
      if(point && !this.guarded(s,point)) {
        const group=men.filter(u=>!assigned.has(u.id) && !u.high && u.hp>c.safe && !u.guard && (u.mode!=='fight'||dist(u,point)<c.observe))
          .sort((a,b)=>dist(a,point)-dist(b,point)).slice(0,c.guard);
        reserve(group);
        const threats=close(point);
        const prey=threats.find(u=>!u.high && dist(u,point)<c.margin*2);
        // Keep the screen on its own bank. Never chase a lone horse across the bridge.
        const idle=group.filter(u=>u.mode!=='fight');
        if(prey && dist(prey,yard)<=dist(point,yard) && group.length>threats.length)
          this.send(s,idle,out,{t:'attack',ids:[],target:prey.id},c.hold);
        else this.send(s,idle.filter(u=>dist(u,point)>c.margin || u.aim?.foe),out,{t:'move',ids:[],...point},c.hold);
      }
    }
    return men.filter(u=>!assigned.has(u.id));
  }

  private reviewAt = 0;
  private chooseFront(s: Snapshot) {
    const live = this.foes.filter(q => !s.out[q]);
    // With friends only the castle still faces somebody: the first of them.
    if (this.pals) { this.foe = this.side ? 0 : 1; return true; }
    if (!live.length) return false;
    const joint=s.accords?.find(a=>a.terms.kind==='joint');
    if (joint?.terms.kind==='joint' && live.includes(joint.terms.target) && !this.war) {
      if (this.foe!==joint.terms.target) this.toll=[];
      this.foe=joint.terms.target;
      return true;
    }
    const valid = live.includes(this.foe);
    if (valid && (this.war || s.time < this.reviewAt)) return true;
    const f = CFG.bots.fronts, yard = CASTLES[this.side];
    const lands = (q: Side) => s.hamlets.filter(h => h.owner !== null && !s.out[h.owner] &&
      (s.teams ? s.teams[h.owner] === s.teams[q] : h.owner === q)).length;
    const score = (q: Side) => {
      if(live.length===1) return 0;
      const advantage = lands(q) - lands(this.side);
      const pressure = this.level !== 'easy' && advantage >= f.lead ? advantage * f.pressure : 0;
      const walk=route(yard,CASTLES[q],this.reports,s.time);
      const cost=this.level==='easy' ? dist(CASTLES[q],yard) : walk.distance + walk.danger*CFG.bots.strategy.style[this.lord].risk;
      return cost - pressure - (valid && this.reviewAt > 0 && q === this.foe ? f.switchCost : 0);
    };
    const ranked = live.map(side => ({side, cost:score(side) + (live.length > 1 ? this.rnd()*f.nearer : 0)}));
    const next = ranked.sort((a,b) => a.cost-b.cost)[0].side;
    if (next !== this.foe) {
      this.toll = []; this.war = null; this.foe = next;
    }
    this.reviewAt = s.time + f.review;
    return true;
  }
  private rule(s: Snapshot, canBuild: boolean, awaitingAlly: boolean, parleyAt?: number): Order[] {
    this.duo = s.out.length < 3;
    useMap(this.map);
    if (this.level!=='easy') this.reports=observe(this.reports,s,this.foes);
    if (!this.chooseFront(s)) return [];
    const easy = this.level === 'easy', { think, clever } = CFG.bots.skill[this.level], out: Order[] = []; this.next = s.time + think + this.rnd() * (clever ? 0.2 : 0.5);
    const king = s.units.find((u) => u.role === 'king'); if (!king) return out;
    const usual = CFG.siege.lords[this.lord], K = CFG.siege.close, way = tight() ? { ...usual, first: usual.first * K.first, base: Math.min(usual.base, K.base), bare: Math.max(usual.bare, K.bare) } : usual, home = HOMES[this.side], yard = CASTLES[this.side], bows = s.units.filter((u) => u.role === 'archer'); let spare = bows.slice(6), men = [...s.units.filter((u) => FIGHT.includes(u.role)), ...(this.war ? spare : bows.slice(way.bows))]; const rams = s.units.filter((u) => u.role === 'ram'), foes = s.foes.filter((f) => f.role !== 'wolf' && f.role !== 'troll' && f.role !== 'dog'), own = s.towers.filter((t) => t.side === this.side);
    // Allied buildings also occupy land, but are never targets.
    this.workforce(s,own,out);
    const goal = this.artilleryGoal(s,men.length);
    const fieldGuns = s.units.filter(u=>u.role==='catapult');
    const artillery = fieldGuns.length + s.queue.filter(q=>q.role==='catapult').length;
    const preparing = goal>artillery && own.some(t=>t.kind==='barracks' && t.built===1) &&
      own.some(t=>t.kind==='bakery' && t.built===1) && own.some(t=>t.kind==='hut' && t.built===1);
    const budget = CFG.siege.civic.upgrades[s.castle] ?? enlist('catapult',s.stock).cost;
    // Leave ordinary construction alone if the economy cannot fund this plan.
    const saving = preparing && !!s.free &&
      (s.stock.bread??0)>=CFG.siege.civic.bot.bread &&
      (own.some(t=>t.kind==='quarry' && t.built===1) || (s.stock.stone??0)>=budget.stone!);
    const reserve=saving && s.stock.wood < budget.wood! + CFG.bots.artillery.surplus;
    if (canBuild && !this.govern(s, own, out,preparing) && !reserve && !this.armyIndustry(s,own,out) && !this.invest(s, own, out)) this.build(s, own, out);
    if (canBuild && this.level === 'hard' && !preparing && !out.some(o => o.t === 'fort' || o.t === 'upgrade')) {
      this.reinforce(s, own, out);
    }
    const visible = s;
    s = { ...s, towers: s.towers.filter((t) => t.side === this.side || this.foes.includes(t.side)) };
    for (const f of foes) if (f.role) this.met.set(f.id, { role: f.role, at: s.time }); for (const [k, q] of this.met) if (s.time - q.at > 150) this.met.delete(k);
    this.buy(s, men.length, rams.length, bows.length, own, out, {goal,artillery,saving});
    // Keep a small part of the existing garrison by the king. Archers can
    // cover the gate without leaving him exposed to a second wave.
    const garrison=bows.slice(0,this.war ? 6 : way.bows);
    const guards=easy ? [] : garrison.filter(u=>!u.high)
      .sort((a,b)=>Number(b.guard)-Number(a.guard) || dist(a,king)-dist(b,king))
      .slice(0,CFG.bots.strategy.style[this.lord].bodyguards);
    const fresh=guards.filter(u=>!u.guard && u.mode!=='fight');
    if(fresh.length) out.push({t:'guard',ids:fresh.map(u=>u.id)});
    this.physicians(s, men, out);
    this.garrison(s, garrison.filter(u=>!guards.includes(u)), own, foes, out);
    if (dist(king, home) > 9 && king.mode !== 'fight' && this.free(king, s, 6)) out.push({ t: 'move', ids: [king.id], ...home });
    if (this.pals) return out; // Nobody to march against.

    if (parleyAt!==undefined) {
      // Hold the flag during negotiations, rather than sending the envoys home.
      men=men.filter(u=>dist(u,HAMLETS[parleyAt])>=CFG.siege.diplomacy.vicinity || u.mode==='fight');
    }
    // Count losses before defence or a tactical retreat returns early. Otherwise
    // the garrison misses the rout it just caused and waits for another full army.
    const C = CFG.bots.counter;
    for (const e of s.events) if (e.e === 'slain' && FALLS.has(e.role) && (e.mine || e.side === this.foe))
      this.toll.push({ at:s.time, n:e.mine ? -1 : 1 });
    this.toll = this.toll.filter(q => s.time - q.at < C.over);

    // Good players leave a lost fight and spare the wounded.
    if (clever) { const prey = s.foes.find((f) => f.role === 'king'), lost = this.wits.fight({ ...s, foes }, men, home, (!!prey && men.some((u) => dist(u, prey) < 30)) || foes.some((f) => f.role !== 'peasant' && dist(f, home) < 45), s.towers.filter((t) => t.side !== this.side), out, CFG.bots.tactics.swap); men = men.filter((u) => !this.wits.resting(u)); spare = spare.filter((u) => !this.wits.resting(u)); if (lost) { if (this.war) this.failed++; this.war = null; this.goal = this.other = null; this.rest = s.time + Math.max(CFG.bots.tactics.pause, CFG.siege.lords[this.lord].rest); this.send(s, rams, out, { t: 'move', ids: [], ...this.to(10, 38) }, 0); } if (this.wits.running(s)) { this.scout=this.raid=null; return out; } }
    const policy = CFG.bots.campaign;
    // A village just lost is probably still defended. Do not feed reinforcements into it.
    if (!easy) for (const e of s.events) {
      if (e.e !== 'captured') continue;
      const old = this.grudges.get(e.hamlet), fresh = old && s.time - old.at < CFG.bots.grudge.forget ? old : null;
      if (this.foes.includes(e.side)) {
        const times = (fresh?.times ?? 0) + (this.held.includes(e.hamlet) ? 1 : 0);
        if (times) this.grudges.set(e.hamlet, { times, seen: this.crowd(s, e.hamlet), at: s.time });
        // The more often it is taken, the sooner he is back.
        this.retake.set(e.hamlet, s.time + policy.relief / Math.max(1, times));
      } else if (e.side === this.side && fresh) this.watch = { hamlet: e.hamlet, size: this.answer(fresh), until: s.time + CFG.bots.grudge.stay };
    }
    this.held = s.hamlets.flatMap((h, i) => h.owner === this.side ? [i] : []);
    // A surviving vanguard inside the enemy keep may finish the assault even
    // while the rest withdraws. Do not send reinforcements after a wandering king.
    const prey = (this.war || this.lord==='gromislaw') && !easy && foes.find(f => f.role === 'king' && f.side === this.foe &&
      dist(f, CASTLES[this.foe]) < policy.outer);
    const nearKing=prey ? men.filter(u => dist(u,prey) < CFG.siege.eyes.unit) : [];
    // A raider can finish an exposed king, but a lone sighting is no reason to march.
    const vanguard = new Set(this.war || (nearKing.length>=CFG.bots.strategy.guard && prey && !this.guarded(s,prey)) ? nearKing : []);
    if (prey) {
      this.storm(s, prey, [...vanguard], out);
      for (const u of vanguard) this.busy.set(u.id,s.time+CFG.bots.campaign.commit);
    }
    const close = foes.filter((f) => f.role !== 'peasant' && dist(f, yard) < 66), army = men.filter(u => u.mode !== 'fight' && !vanguard.has(u));
    // A lone engine beyond bowshot is a threat, not a scout. Send a sortie unless it is escorted.
    if (!easy && close.length <= policy.sortie) {
      const gun = foes.find(f => f.role === 'catapult' && dist(f,yard) < policy.regroup + CFG.reach.catapult);
      const hit = s.events.find(e => e.e === 'hit' && e.kind === 'stone' && e.side === this.side && dist(e,yard) < policy.regroup);
      const scouts = (at: P, n: number) => army.filter(u => u.role !== 'archer' && dist(u,yard) < way.meet)
        .sort((a,b) => dist(a,at)-dist(b,at)).slice(0,n);
      if (gun) this.send(s, scouts(gun,policy.sortie), out, { t:'attack', ids:[], target:gun.id }, 3);
      else if (hit?.e === 'hit' && !close.length) {
        // Only the impact is known. Search beyond that section of the defences, never aim through fog.
        const k = policy.search / Math.max(1,dist(yard,hit));
        const p = nearestFree({ x:hit.x + (hit.x-yard.x)*k, z:hit.z + (hit.z-yard.z)*k });
        this.send(s, scouts(hit,policy.bait), out, { t:'move', ids:[], ...p }, 10);
      }
    }
    if (!easy) for (const e of s.events) if (e.e === 'bell' && this.foes.includes(e.side))
      this.hunt = { ids: [], side: e.side, point: { x: e.x, z: e.z }, until: s.time + CFG.bots.hunt.search };
    // Guests who leave in a hurry are seen home, before they can gather again.
    if (s.time > this.siege.till) this.siege.most = 0; if (close.length && close.length >= this.siege.most) this.siege = { most: close.length, till: s.time + 60 };
    if (way.riposte && !this.war && this.siege.most >= way.riposte && close.length <= this.siege.most * 0.3) { this.siege.most = 0; const fit = [...new Set([...men, ...spare])].filter((u) => u.hp > 0.5).length; if (rams.length && fit >= way.riposte + (easy ? 3 : 0)) this.war = { since: s.time, force: fit, on: 0, walls: 0 }; }
    if(this.war || close.length) this.scout=this.raid=null;
    // Finish a breach that is already within reach, even during a raid.
    // Only skip assembly for a full invasion when a column is too far to
    // relieve the king. A handful of riders must not trigger a panic rush.
    const enemy=CASTLES[this.foe], c=CFG.bots.strategy;
    const crossed=(u:MyUnit)=>dist(u,enemy)<c.commit && dist(u,home)>c.relief;
    const pressed=!easy && !!this.war && close.length>=c.invasion &&
      close.filter(f=>f.role && FALLS.has(f.role) && !f.high).length>=c.invasion &&
      men.filter(crossed).length>=c.invasion;
    const racing=pressed || (!easy && this.war && men.some(u=>dist(u,enemy)<way.meet));
    // A scout circling at the edge must not pin the whole field army at home.
    if (!easy && close.length && close.length <= policy.bait && close.every(f => dist(f, yard) > policy.outer && f.role !== 'ram')) {
      const t = close[0], detail = army.filter(u => dist(u, yard) < way.meet).sort((a,b) => dist(a,t) - dist(b,t)).slice(0, close.length + 1);
      this.send(s, detail, out, { t: 'attack', ids: [], target: t.id }, 3);
    } else if (close.length && (!this.war || close.length > 3)) {
      const t = close.sort((a,b) => dist(a,yard)-dist(b,yard))[0];
      if (dist(t,yard) > way.meet) {
        this.send(s, army.filter(u => dist(u,yard)<c.relief && dist(u,this.to(14,16))>12), out, { t:'move', ids:[], ...this.to(14,16) }, 5);
        // On Crown keep the reserve inside. Armies that have crossed must
        // still be able to finish their assaults outside the opposing gates.
        if (!pressed && (!this.war || this.duo)) return out;
      } else {
        const relief=army.filter(u=>dist(u,home)<c.relief && (!racing || dist(u,home)<dist(u,enemy)));
        this.send(s, relief, out, { t:'attack', ids:[], target:t.id }, 3);
        if(!racing) return out;
      }
    }

    // March when strong enough, go home when beaten.
    const broken = !easy && this.toll.reduce((n, q) => n + q.n, 0) >= C.fell, full = !easy && s.people >= s.limit - 2 && s.limit > 60;
    const many = way.crowd, slow = (easy ? 160 : 0) + this.calm, want = (broken || full ? C.part : 1) * (this.duo ? Math.min(easy ? Math.min(12, way.top) : way.top, way.base + (easy ? 1 : 0) + s.time / (easy ? Math.max(90, way.per) : way.per)) : Math.min(easy ? Math.min(12, many.top) : many.top, many.base + s.time / many.per)) + (clever && !broken && !full ? Math.min(3, this.failed) * CFG.bots.tactics.lesson : 0), ready = [...new Set([...men, ...spare])].filter((u) => u.hp > 0.6);
    // Beaten, or stuck so long that recruits only trickle to their death one by one: go home and gather again.
    if (this.war && (men.length < this.war.force * way.quit || (s.time - this.war.since > policy.stalled && (!this.duo || !men.some(u => u.mode === 'fight' && dist(u, HOMES[this.foe]) < policy.outer))))) { this.failed++; this.war = null; this.rest = s.time + (clever ? Math.max(CFG.bots.tactics.pause, way.rest) : way.rest * (easy ? 2 : 1)); this.send(s, [...men.filter(u => !vanguard.has(u)), ...rams], out, { t: 'move', ids: [], ...this.to(10, 38) }, 0); return out; }
    // Step up the next assault after a failed push, unless a counterattack or lack of beds calls for an earlier march.
    const lastDuel = !this.duo && s.out.filter(out => !out).length === 2;
    const allIn = !easy && (this.duo || lastDuel) && s.time > policy.siege;
    const fieldGun = !easy && fieldGuns.length>0;
    const normal = allIn && this.duo && !broken && !full ? Math.min(policy.force, want + this.failed * CFG.bots.tactics.lesson) : want;
    const threshold = fieldGun ? Math.min(normal,CFG.bots.artillery.column) : normal;
    const joint=s.accords?.find(a=>a.terms.kind==='joint' && a.terms.target===this.foe);
    const coordinated=joint && s.time>=this.calm && !joint.marchIn && this.mobilised(s) && s.time>=this.rest;
    if (!this.war && (awaitingAlly || joint?.marchIn)) { this.scout=this.raid=null; return out; }
    if (!this.war && (coordinated || (s.time > (this.duo ? way.first : many.first) + slow && (broken || s.time > this.rest) && ready.length >= threshold && (rams.length > 0 || fieldGun || (way.bare > 0 && s.time < way.bare + slow - this.calm) || s.time > 2400)))) this.war = { since: s.time, force: ready.length, on: 0, walls: 0, all: broken };
    if (this.war) {
      this.scout=this.raid=this.hunt=null;
      // Use the nearest part of the existing reserve as the royal escort.
      // Keep the rest free to answer a sortie on the other side of the keep.
      const keepReserve=this.duo || (!lastDuel && this.foes.filter(q=>!s.out[q]).length>1) || s.time<1200;
      const count=easy ? 2 : keepReserve ? Math.floor(men.length*(allIn||this.war.all?policy.campaignGuard:way.guard)) : 0;
      const stay=[...men].sort((a,b)=>Number(b.guard)-Number(a.guard) || dist(a,yard)-dist(b,yard))
        .slice(0,count).filter(u=>dist(u,yard)<90);
      if(!easy) {
        const detail=stay.filter(u=>!u.high && u.mode!=='fight' && (this.busy.get(u.id)??0)<=s.time)
          .slice(0,CFG.bots.strategy.style[this.lord].bodyguards).filter(u=>!u.guard);
        if(detail.length) out.push({t:'guard',ids:detail.map(u=>u.id)});
      }
      // Recruits who ran after a storm already under way died one by one. They wait at home for the next march.
      const late=!easy && !tight() && this.war.on>0 && s.time-this.war.on>policy.recruits;
      // Meanwhile they can win back a village. Once on their way they no longer belong to the march.
      const waiting=late && !close.length ? men.filter(u=>!stay.includes(u) && !u.guard && (this.errand.includes(u.id) || dist(u,yard)<policy.near)) : [];
      const insult=this.insult(s,waiting);
      const party=insult ? waiting.sort((a,b)=>Number(this.errand.includes(b.id))-Number(this.errand.includes(a.id)) || a.id-b.id).slice(0,insult.size) : [];
      this.errand=party.map(u=>u.id);
      if(insult) this.capture(s,party,HAMLETS[insult.hamlet],out);
      const field=(u:MyUnit)=>!stay.includes(u) && !party.includes(u) && !(late && dist(u,yard)<policy.near) && (!pressed || dist(u,home)>c.relief);
      this.attack(s,men.filter(field),army.filter(field),rams,out,pressed);
      return out;
    }
    const guns = s.units.filter(u => u.role === 'catapult' && dist(u,yard) > policy.regroup);
    if (guns.length) this.send(s, guns, out, { t:'move', ids:[], ...this.to(18,26) }, 8);
    if (rams.length) this.send(s, rams.filter((u) => dist(u, this.to(18, 26)) > 14), out, { t: 'move', ids: [], ...this.to(18, 24) }, 8);

    if(vanguard.size) men=men.filter(u=>!vanguard.has(u));
    if (!easy && !close.length && !joint && parleyAt===undefined && !this.mine && s.time>=this.rest) {
      men=this.operations(s,this.chase(s,men,out),out);
    } else this.scout=this.raid=this.hunt=null;
    const insult = easy ? null : this.insult(s, men);
    if (insult) {
      const team = [...men].sort((a, b) => a.id - b.id).slice(0, insult.size);
      this.send(s, army.filter(u => men.includes(u) && !team.includes(u) && dist(u, this.to(24, 36)) > policy.regroup), out, { t: 'move', ids: [], ...this.to(22, 36) }, 10);
      this.capture(s, team, HAMLETS[insult.hamlet], out); return out;
    }
    // Keep the bulk near home so it can leave as one column with its siege engines.
    if (!easy && s.time > policy.muster && men.length > policy.raid) {
      const detach = Math.min(policy.raid, Math.ceil(men.length * policy.reserve));
      const field = [...men].sort((a, b) => a.id - b.id).slice(0, detach);
      this.send(s, army.filter(u => men.includes(u) && !field.includes(u) && dist(u, this.to(24, 36)) > policy.regroup), out, { t: 'move', ids: [], ...this.to(22, 36) }, 10);
      men = field;
    }
    // Rich iron lies between the kingdoms. Now and then the troop goes there and stays until the mine stands.
    if (!this.scout && !this.raid && men.length >= (easy ? 9 : 6) && s.time > 330 && this.dig(visible, men, yard, out)) return out;
    const available = (i: number) => !s.accords?.some(a=>a.protected.includes(i)) &&
      !s.offers?.some(o=>o.from===this.side && o.terms?.kind==='demand' && o.terms.hamlet===i) && !this.ours(s.hamlets[i].owner) && (this.retake.get(i) ?? 0) <= s.time;
    const live = s.out.filter(q => !q).length;
    const friends = s.out.filter((lost, i) => !lost && this.ours(i as Side)).length;
    const share = Math.ceil(s.hamlets.length * friends / live);
    // In a stalemated duel, let the small detachment cut enemy supplies while the army regroups.
    const short = s.stock.food < CFG.siege.spare || s.stock.wood < CFG.siege.hire.ram.wood!;
    const lands = this.deed === 'bells' ? (easy ? share : s.hamlets.length) : easy || ((this.duo || lastDuel) && this.failed > 0) || s.time < policy.muster ? way.lands : Math.min(way.lands, share + (short ? 1 : 0));
    if (men.length >= 3 && s.hamlets.filter((h) => this.ours(h.owner)).length < lands) {
      const reach=this.duo?270:210;
      if (!this.goal || s.time>this.goal.until || !available(this.goal.hamlet)) {
        const n=easy ? HAMLETS.map((h,i)=>({i,d:dist(h,yard)})).filter(q=>available(q.i) && q.d<reach)
          .sort((a,b)=>a.d-b.d)[0] : village(s,this.lord,this.reports,available,reach);
        this.goal=n ? {hamlet:n.i,until:s.time+90} : null;
      }
      if (this.goal) {
        // A clever lord with enough soldiers takes two villages at a time.
        const h = HAMLETS[this.goal.hamlet]; let first = men;
        if (clever && men.length >= 10) {
          if (!this.other || s.time>this.other.until || this.other.hamlet===this.goal.hamlet || !available(this.other.hamlet)) {
            const n=village(s,this.lord,this.reports,i=>i!==this.goal!.hamlet && available(i),reach);
            this.other=n ? {hamlet:n.i,until:s.time+90} : null;
          }
          if (this.other) {
            const by=[...men].sort((a,b)=>a.id-b.id);
            first=by.filter((_,i)=>i%5<=2);
            this.capture(s,by.filter((_,i)=>i%5>2),HAMLETS[this.other.hamlet],out);
          }
        }
        this.capture(s,first,h,out); return out;
      }
    }
    this.send(s, men.filter((u) => u.mode !== 'fight' && dist(u, this.to(24, 36)) > 18), out, { t: 'move', ids: [], ...this.to(22, 36) }, 10); return out;
  }
  /** Enemy soldiers in sight around a village. */
  /** Medics go where most of the army is and find their work there. */
  private physicians(s: Snapshot, men: MyUnit[], out: Order[]) {
    const idle = s.units.filter((u) => u.role === 'medic' && u.mode === 'idle'); if (!idle.length || !men.length) return;
    const near = (p: MyUnit) => men.reduce((n, q) => n + (dist(p, q) < CFG.siege.medic.bot.stray ? 1 : 0), 0), best = men.map((u) => [u, near(u)] as const).sort((a, b) => b[1] - a[1])[0][0];
    const far = idle.filter((u) => dist(u, best) > CFG.siege.medic.bot.stray); if (far.length) out.push({ t: 'move', ids: far.map((u) => u.id), x: best.x, z: best.z });
  }
  private crowd(s: Snapshot, i: number) { return s.foes.filter(f => f.role && FALLS.has(f.role) && this.foes.includes(f.side) && dist(f, HAMLETS[i]) < CFG.bots.grudge.near).length; }
  /** How many go to win a village back: more after every loss, and always more than were seen there. */
  private answer(g: { times: number; seen: number }) { const c = CFG.bots.grudge; return Math.min(c.most, Math.max(CFG.bots.campaign.raid + c.step * (g.times - 1), Math.ceil(g.seen * c.odds))); }
  /** The village whose loss is worth an answer now. A ruler too weak for it gathers first instead of sending a few to die. */
  private insult(s: Snapshot, men: MyUnit[]): { hamlet: number; size: number } | null {
    const c = CFG.bots.grudge, have = Math.floor(men.length * c.share);
    if (this.watch && (s.time > this.watch.until || s.hamlets[this.watch.hamlet].owner !== this.side)) this.watch = null;
    for (const [i, g] of [...this.grudges].sort((a, b) => b[1].times - a[1].times)) {
      if (s.time - g.at > c.forget) { this.grudges.delete(i); continue; }
      if (this.ours(s.hamlets[i].owner) || (this.retake.get(i) ?? 0) > s.time || s.accords?.some(a => a.protected.includes(i))) continue;
      g.seen = Math.max(g.seen, this.crowd(s, i));
      const size = Math.min(have, this.answer(g));
      if (size >= CFG.bots.strategy.guard && size > g.seen) return { hamlet: i, size };
    }
    return this.watch && { hamlet: this.watch.hamlet, size: Math.min(have, this.watch.size) };
  }
  /** A marching column otherwise walks past swords without striking back.
   * Engage only inside weapon range, in groups and outside castle fire. */
  private capture(s:Snapshot, party:MyUnit[], flag:P, out:Order[]) {
    const c=CFG.bots.strategy;
    const walking=party.filter(u=>u.mode!=='fight' && dist(u,flag)>6);
    const targets=s.foes.filter(f=>f.role && FALLS.has(f.role) && !f.high && this.foes.includes(f.side));
    if(this.level!=='easy' && targets.length) {
      const orders=new Map<string,number[]>();
      const assigned=new Set(out.flatMap(o=>o.t==='attack'||o.t==='move'?o.ids:[]));
      for(const u of walking) {
        if(assigned.has(u.id) || u.aim?.foe || u.high || u.hp<c.safe ||
          this.foes.some(q=>!s.out[q] && dist(u,CASTLES[q])<CFG.siege.range)) continue;
        const score=(f:typeof targets[number])=>(f.hp??1)/(CFG.siege.versus[u.role]?.[f.role!]??1);
        const t=targets.filter(f=>dist(f,u)<=CFG.reach[u.role]).sort((a,b)=>score(a)-score(b))[0];
        if(!t || party.filter(v=>dist(v,u)<c.observe).length<targets.filter(v=>dist(v,u)<c.observe).length ||
          s.towers.some(b=>b.kind==='tower' && this.foes.includes(b.side) && dist(b,u)<CFG.siege.towerReach[b.level])) continue;
        orders.set(t.id,[...(orders.get(t.id)??[]),u.id]);
        this.busy.set(u.id,s.time+c.hold);
      }
      for(const [target,ids] of orders) out.push({t:'attack',ids,target});
    }
    this.send(s,walking,out,{t:'move',ids:[],...flag},7);
  }
  /** Rivals met lately, by their name: who they are decides whom to hire. */
  private met = new Map<string, { role: Role; at: number }>();
  /** A stopped shop keeps no workers on standby. Use the same order as the
   * player, and check supplies again even when nobody happens to be free. */
  private reviewJobs = 0;
  private workforce(s: Snapshot, own: Snapshot['towers'], out: Order[]) {
    if (s.time < this.reviewJobs) return;
    const c = CFG.bots.workforce, rules = CFG.siege;
    this.reviewJobs = s.time + c.review;
    const shops = own.filter(t => t.id !== null && t.crew && t.built === 1);
    const switchShop = (t: typeof shops[number], paused: boolean) =>
      out.push({t:'production',id:t.id!,paused,all:false});
    // Restart processing when the entire recipe is available, not just the first missing ingredient.
    for (const t of shops) if (t.paused) {
      const k = t.kind;
      if (k === 'quarry' || k === 'shaft') {
        const enough = k === 'quarry' ? (s.stock.stone ?? 0) >= c.stone*c.reopen : (s.stock.iron ?? 0) >= c.iron*c.reopen;
        if (enough) continue;
      } else if (k === 'mill' || k === 'smithy' || k === 'bakery' || k === 'inn' || k === 'brewery') {
        const job = rules.jobs[k], available = (s.stock[job.from!] ?? 0) - (k === 'mill' ? rules.spare : 0);
        if (available < job.take || s.stock.wood < (job.also?.wood ?? 0)) continue;
        if (k === 'smithy' && (s.stock.arms ?? 0) >= rules.plenty) continue;
        if (k === 'mill' && (s.stock.flour ?? 0) >= rules.jobs.bakery.take * rules.reserveBatches) continue;
        if (k === 'bakery' && (s.stock.bread ?? 0) >= rules.stock.bread) continue;
      } else continue;
      return switchShop(t,false);
    }
    if (s.free) return;
    const busy = shops.filter(t => !t.paused && t.crew![0]);
    // Equipment workshops release idle workers and resume on their own.
    const stalled = busy.find(t => !isArsenal(t.kind) && (t.full || (t.lack && t.kind !== 'hut')));
    if (stalled) return switchShop(stalled,true);
    // Spare a miner when an essential post is vacant. Prefer the less productive
    // shaft, and never close the food or timber supply to fill another post.
    const short = shops.some(t => !t.paused && !t.full && !t.lack && t.kind !== 'quarry' && t.kind !== 'shaft' && t.crew![0] < t.crew![1]);
    if (!short || this.level === 'easy') return;
    const spare = busy.find(t => t.kind === 'quarry' && (s.stock.stone ?? 0) >= c.stone)
      ?? busy.find(t => t.kind === 'shaft' && (s.stock.iron ?? 0) >= c.iron && !ORES.some(q=>q.rich && dist(q,t)<2));
    if (spare) switchShop(spare,true);
  }

  private guarded(s: Snapshot, p: P) {
    const c = CFG.bots.prospect;
    return s.foes.filter(u => u.role && FALLS.has(u.role) && dist(u,p) < c.guard).length >= c.force ||
      s.towers.some(t => this.foes.includes(t.side) && t.kind === 'tower' && t.built === 1 && dist(t,p) < CFG.siege.towerReach[t.level]);
  }

  /** The walk to a rich deposit: where to, until when, and not before when the next one. */
  private mine: { x: number; z: number; till: number } | null = null; private mineAt = 0;
  private dig(s: Snapshot, men: MyUnit[], yard: P, out: Order[]) {
    const c = CFG.bots.prospect;
    const on = (p: P) => s.towers.find(t => t.kind === 'shaft' && dist(t,p) < 2);
    const taken = (p: P) => { const t = on(p); return !!t && this.ours(t.side); };
    if (!this.mine) {
      if (s.time < this.mineAt || ORES.some(v => v.rich && on(v)?.side === this.side)) return false;
      const options = ORES.filter(v => v.rich && !taken(v) && dist(v,yard) < c.range && !this.guarded(s,v));
      const q = options.sort((a,b) => Number(!!on(a))-Number(!!on(b)) || dist(a,yard)-dist(b,yard))[0];
      if (!q) return false;
      this.mineAt = s.time + c.revisit;
      this.mine = { x: q.x, z: q.z, till: s.time + c.stay };
    }
    const at = this.mine, t = on(at);
    if (s.time > at.till || (t && this.ours(t.side) && (t.side !== this.side || t.built >= 1)) || this.guarded(s,at)) {
      this.mine = null;
      return false;
    }
    if (t && t.side !== this.side && men.some((u) => dist(u, at) < 40)) this.send(s, men.filter((u) => u.mode !== 'fight'), out, { t: 'attack', ids: [], target: t.key }, 5);
    // Beside the deposit, not on it, or nobody could build there.
    else this.send(s, men.filter((u) => u.mode !== 'fight' && dist(u, { x: at.x, z: at.z + 9 }) > 9), out, { t: 'move', ids: [], x: at.x, z: at.z + 9 }, 7);
    return true;
  }
  /** The first archers keep watch on the walls, where the rival is closest. */
  private garrison(s: Snapshot, bows: MyUnit[], own: Snapshot['towers'], foes: Snapshot['foes'], out: Order[]) {
    const idle = bows.filter((u) => !u.high && u.mode === 'idle'); if (!idle.length || s.time < this.manned || !own.some((t) => (t.kind === 'gate' || t.kind === 'tower') && t.built === 1)) return; this.manned = s.time + 9;
    const home = CASTLES[this.side], foe = foes.filter((f) => f.role !== 'peasant' && dist(f, home) < 90)[0] ?? HOMES[this.foe], w = own.filter((t) => isWall(t.kind) && t.built === 1 && t.id !== null).sort((a, b) => dist(a, foe) - dist(b, foe))[0]; if (w) out.push({ t: 'man', ids: idle.map((u) => u.id), id: w.id! });
  }
  private free(u: MyUnit, s: Snapshot, hold: number) { if ((this.busy.get(u.id) ?? 0) > s.time) return false; this.busy.set(u.id, s.time + hold); return true; }
  private send(s: Snapshot, us: MyUnit[], out: Order[], o: Extract<Order, { t: 'move' | 'attack' | 'defend' | 'escort' }>, hold: number) { const ids = us.filter((u) => hold === 0 || this.free(u, s, hold)).map((u) => u.id).slice(0, 80); if (ids.length) out.push({ ...o, ids }); }

  private attack(s: Snapshot, men: MyUnit[], army: MyUnit[], rams: MyUnit[], out: Order[], pressed:boolean) {
    const there = HOMES[this.foe], keep = CASTLES[this.foe];
    const foe = s.foes.find(f => f.role === 'king' && f.side === this.foe && dist(f,keep) < CFG.bots.campaign.outer);
    const walls = s.towers.filter(t => t.side === this.foe && t.kind !== 'trap');
    const plan = CFG.bots.siegePlan;
    // One idle guard follows each gun. Reinforce only when the enemy closes in.
    const guns = s.units.filter(u => u.role === 'catapult');
    if (this.war?.on) for (const gun of guns) {
      const threat = s.foes.filter(f => f.role && FALLS.has(f.role) && !f.high && dist(f,gun)<plan.danger)
        .sort((a,b) => dist(a,gun)-dist(b,gun))[0];
      if (!threat) {
        const escort = army.find(q => (q.role === 'spear' || q.role === 'knight') && !q.high &&
          (q.duty?.escort === gun.id || (q.mode === 'idle' && dist(q,gun) < CFG.siege.defence.aid)));
        if (escort && army.length > plan.escort+2) {
          if (escort.duty?.escort !== gun.id) this.send(s,[escort],out,{t:'escort',id:gun.id,ids:[]},0);
          army = army.filter(u => u !== escort);
        }
        continue;
      }
      const score = (u: MyUnit) => dist(u,gun) - (threat.role === 'rider' && u.role === 'spear' ? plan.screen : 0);
      const screen = army.filter(u => u.role !== 'archer' && !u.high && dist(u,gun)<plan.danger)
        .sort((a,b) => score(a)-score(b)).slice(0,plan.escort);
      this.send(s,screen,out,{t:'attack',ids:[],target:threat.id},plan.hold);
      army = army.filter(u => !screen.includes(u));
    }
    if (foe && men.some(u => dist(u,foe) < 34)) this.send(s, army, out, { t:'attack', ids:[], target:foe.id }, 3);
    else {
      // Rams are slow. Everybody meets before the last stretch, then walks beside them until there is a way in.
      const w = this.war!, near = walls.filter(q => isWall(q.kind) && dist(q,keep)<60).length;
      // Freeze the approach once chosen. New sightings inform the next expedition.
      const turn = this.level !== 'easy' && this.failed && !tight()
        ? CFG.bots.campaign.flank * (this.failed % 2 ? 1 : -1) : 0;
      const meet = w.meet ??= approach(this.side,this.foe,turn,this.reports,s.time,this.lord);
      const bearing = Math.atan2(meet.z-keep.z,meet.x-keep.x);
      if (!w.on && (pressed || !rams.length || s.time - w.since > 190 || (rams.some((r) => dist(r, meet) < 20) && army.filter((u) => dist(u, meet) < 34).length > army.length * 0.6))) { w.on = s.time; w.walls = near; }
      const open = pressed || !rams.length || near < w.walls || (w.on > 0 && s.time - w.on > 110);
      if (!w.on) {
        // Rams that are close to the soldiers go in one column with them; the others catch up alone.
        const go = (us: MyUnit[]) => this.send(s, us, out, { t: 'move', ids: [], ...meet }, 6), men = army.filter((u) => dist(u, meet) > 14), carts = rams.filter((u) => dist(u, meet) > 12), by = carts.filter((r) => men.filter((u) => dist(u, r) < 30).length >= 4), group = by.length ? men.filter((u) => by.some((r) => dist(u, r) < 40)) : [];
        // The slow engine has to leave with the rams to arrive before the first breach.
        go(s.units.filter(u => u.role === 'catapult' && u.mode !== 'fight' && dist(u,meet) > 12));
        if (by.length) go([...group, ...by]); go(men.filter((u) => !group.includes(u))); go(carts.filter((r) => !by.includes(r))); return;
      }
      // A rival who leaves the valley undefended can still mass an army behind the gate.
      // Give the guns a bounded firing window before committing the column.
      if (!pressed && guns.length && this.prepareBattery(s) && s.time-w.on < plan.barrage) {
        const point = nearestFree({x:keep.x + Math.cos(bearing)*plan.stand, z:keep.z + Math.sin(bearing)*plan.stand});
        this.send(s, [...army, ...rams].filter(u=>dist(u,point)>CFG.siege.catapult.min),out,{t:'move',ids:[],...point},5);
        for (const gun of guns) if (gun.mode!=='fight') {
          const t=walls.filter(w=>dist(gun,w)>=CFG.siege.catapult.min && dist(gun,w)<=CFG.reach.catapult+plan.roll)
            .sort((a,b)=>a.hp-b.hp+Number(b.kind==='tower')-Number(a.kind==='tower'))[0];
          if (t || dist(gun,point)>plan.approach) this.send(s,[gun],out,t?{t:'attack',ids:[],target:t.key}:{t:'move',ids:[],...point},5);
        }
        return;
      }
      if (open) this.send(s, army, out, { t: 'move', ids: [], ...there }, 6); else this.send(s, army.filter((u) => dist(u, rams[0]) > 12), out, { t: 'move', ids: [], x: rams[0].x, z: rams[0].z }, 3);
    }
    // Mass rams on the weakest section along the way in. A cheap outlying shed
    // must not lure the whole column away.
    const breach = (t: Snapshot['towers'][number]) =>
      (isWall(t.kind) ? 0 : plan.breach) +
      (t.kind === 'gate' ? -plan.gate : 0) + t.hp * plan.damaged + (t.level * plan.gate);
    const targets = new Set<string>();
    for (const r of rams) {
      const score = (t: Snapshot['towers'][number]) => dist(r,t) + dist(t,keep)*0.6 + breach(t);
      const t = walls.filter(w => dist(w,r) < plan.ramReach).sort((a,b) => score(a)-score(b))[0];
      if (t) targets.add(t.key);
      if (r.mode !== 'fight') this.send(s, [r], out, t ? { t: 'attack', ids: [], target: t.key } : { t: 'move', ids: [], ...there }, t ? 4 : 9);
    }
    for (const gun of guns) {
      if (gun.mode === 'fight') continue;
      const score = (t: Snapshot['towers'][number]) => {
        const priority = t.kind === 'tower' ? plan.tower : targets.has(t.key) ? plan.breach * t.hp :
          t.kind === 'barracks' || isArsenal(t.kind) || t.kind === 'smithy' || t.kind === 'bakery' ? plan.economy :
          t.kind === 'mill' || t.kind === 'farm' || t.kind === 'shaft' ? plan.supply : 0;
        return Math.max(0,dist(t,gun)-CFG.reach.catapult) + t.hp*plan.damaged - priority;
      };
      const t = walls.filter(w => dist(w,gun) >= CFG.siege.catapult.min)
        .sort((a,b) => score(a)-score(b))[0];
      this.send(s,[gun],out,t ? {t:'attack',ids:[],target:t.key} : {t:'move',ids:[],...there},5);
    }
  }

  /** Only six blades find room around a king, and a fighter at his side halves every blow. So the closest go for
   * him, a few for each of those who shield him, and the others for the rest of his guards. When all of them ran
   * at the king, most stood in a queue and the guards cut them down from behind. */
  private storm(s: Snapshot, king: Snapshot['foes'][number], us: MyUnit[], out: Order[]) {
    const c = CFG.bots.storm, aims = (u: MyUnit, p: P) => !!u.aim?.foe && dist(u.aim,p) < 1;
    const guards = s.foes.filter(f => f.role && FALLS.has(f.role) && !f.high && this.foes.includes(f.side) && dist(f,king) < c.cover);
    const jobs = new Map<string, MyUnit[]>(), give = (id: string, u: MyUnit) => jobs.set(id, [...(jobs.get(id) ?? []), u]);
    let rest = [...us].sort((a,b) => dist(a,king) - dist(b,king));
    const cost = (u: MyUnit, f: P) => dist(u,f) - (aims(u,f) ? c.stick : 0);
    for (const f of guards.filter(f => dist(f,king) < CFG.shieldRadius).sort((a,b) => (a.hp ?? 1) * CFG.hp[a.role!] - (b.hp ?? 1) * CFG.hp[b.role!])) {
      const team = [...rest].sort((a,b) => cost(a,f) - cost(b,f)).slice(0, c.unguard);
      for (const u of team) give(f.id, u);
      rest = rest.filter(u => !team.includes(u));
    }
    const most = guards.length ? c.most : rest.length;
    for (const [i, u] of rest.entries()) {
      const f = i < most ? null : [...guards].sort((a,b) => cost(u,a) + (jobs.get(a.id)?.length ?? 0) * c.spread - cost(u,b) - (jobs.get(b.id)?.length ?? 0) * c.spread)[0];
      give((f ?? king).id, u);
    }
    // Reissuing an attack could interrupt a blow already in progress.
    for (const f of [king, ...guards]) this.send(s, (jobs.get(f.id) ?? []).filter(u => !aims(u,f)), out, { t:'attack', ids:[], target:f.id }, 0);
  }

  /** Rescue the first essential building if its usual plot is unbuildable on this land.
   * Keep the wall courses clear and use only visible obstructions and public terrain. */
  private replacement(kind: Build, plot: P, s: Snapshot) {
    const step = CFG.siege.cell;
    const known: Thing[] = [...s.towers, ...standing().filter((_,i)=>!s.standing?.some(([k,hp])=>i===k && hp===0))];
    const walls = this.plan.flatMap(p => p.kind === 'wall' ? course(this.to(...p.a),this.to(...p.b),true) : []);
    const enemies = s.foes.filter(u => u.role !== 'wolf' && u.role !== 'troll' && u.role !== 'dog' && u.role !== 'peasant');
    const castles = this.foes.map(q=>HOMES[q]);
    // Search in the local orientation of the keep. Identical mirrored sites get the same tie-break.
    let best: Thing | null = null, distance = Infinity;
    const origin = this.to(0,0);
    for (let r = step; r < distance && r <= 2 * CFG.siege.land; r += step) {
      for (let x = -r; x <= r; x += step) for (let z = -r; z <= r; z += step) {
        if (Math.max(Math.abs(x),Math.abs(z)) !== r) continue;
        const d = Math.hypot(x,z);
        if (d >= distance) continue;
        const offset = this.to(x,z);
        const q = snap(kind,{x:plot.x+offset.x-origin.x,z:plot.z+offset.z-origin.z});
        if (!inland(q,this.side) || walls.some(w=>clash(q,w)) || barred(q,this.side,castles,enemies,known)) continue;
        best = q;
        distance = d;
      }
    }
    return best;
  }

  /** What stands between the people who wait and their arms comes first, then what the next extension lacks. */
  private shortage(s: Snapshot, cost: Bag | undefined) {
    const plan = CFG.siege.civic.bot, st = s.stock;
    if (st.food < plan.low) return 'food';
    if (s.free && (st.bread ?? 0) < plan.loaves) return 'bread';
    if (st.wood < plan.timber) return 'wood';
    if (cost && (st.stone ?? 0) < cost.stone!) return 'stone';
    if ((st.arms ?? 0) < 2 && (st.iron ?? 0) < CFG.siege.jobs.smithy.take) return 'iron';
    return (st.bread ?? 0) < plan.loaves || (st.gold ?? 0) > plan.target * 2 && (st.bread ?? 0) < plan.loaves * 3 ? 'bread' : null;
  }
  /** Timber put aside for the first extension of the castle. */
  private saving(s: Snapshot, own: Snapshot['towers']) {
    const c = CFG.siege.civic, plan = c.bot;
    if (this.level === 'easy' || !s.council || s.time < plan.save || this.war || this.siege.most >= CFG.bots.negotiation.force) return 0;
    return !s.castle && (s.stock.gold ?? 0) >= c.upgrades[0].gold! && (s.stock.stone ?? 0) >= c.upgrades[0].stone! ? c.upgrades[0].wood! : 0;
  }
  private nextWorkshop = 0;
  private armyIndustry(s:Snapshot, own:Snapshot['towers'], out:Order[]) {
    const rules=CFG.siege, plan=rules.arsenal.bot, stock=s.stock;
    if (s.time<plan.first || s.time<this.nextWorkshop || stock.food<rules.civic.bot.low ||
        ((stock.bread??0)<rules.civic.bot.bread && !s.castle) || own.some(t=>t.built<1 && !isWall(t.kind))) return false;
    const has=(k:Build)=>own.some(t=>t.kind===k && t.built===1);
    if (!has('bakery') || !has('barracks') || !has('hut')) return false;
    // Leave timber for the next keep before diversifying the arsenal.
    if (!s.castle && own.some(t=>isArsenal(t.kind))) return false;
    this.nextWorkshop=s.time+plan.review;
    const home=CASTLES[this.side];
    if (s.foes.some(u=>dist(u,home)<CFG.bots.campaign.regroup)) return false;
    const metal = (stock.iron??0)>=plan.iron || (has('shaft') && !!stock.arms);
    const smith = has('smithy') && metal;
    const enemy = (r:Role)=>s.foes.some(f=>f.role===r) || [...this.met.values()].some(t=>t.role===r);
    const defensive=this.lord==='baron';
    const choices: ArsenalShop[]=[];
    const siege = metal && s.time>=plan.siege && (this.failed || !defensive);
    if (siege && (this.lord==='gromislaw' || this.failed)) choices.push('engineer');
    if (smith && s.castle && (stock.arms || this.lord==='baron')) choices.push('armorer');
    if (enemy('archer') || enemy('rider')) choices.push('shieldmaker');
    if (siege) choices.push('engineer');
    if (defensive || this.lord==='hrabina') choices.push('bowyer');
    if (smith) choices.push('armorer');
    choices.push('shieldmaker','bowyer');
    if (own.filter(t=>isArsenal(t.kind)).length>1 && !has('armory') && stock.wood>=rules.cost.armory.wood+plan.reserve) {
      const at=this.replacement('armory',this.to(18,-19),s);
      if(at) { out.push({t:'build',ids:[],what:'armory',x:at.x,z:at.z}); this.nextWorkshop=s.time+plan.interval; return true; }
    }
    for (const kind of new Set(choices)) {
      if (has(kind) || s.castle<(rules.civic.requires[kind]??0)) continue;
      const j=rules.jobs[kind], timber=j.from==='wood'?j.take:j.also?.wood??0;
      if(stock.wood<rules.cost[kind].wood+Math.max(timber,plan.reserve)) continue;
      const p=this.replacement(kind,this.to(18,-19),s);
      if(!p) continue;
      out.push({t:'build',ids:[],what:kind,x:p.x,z:p.z});
      this.nextWorkshop=s.time+plan.interval;
      return true;
    }
    return false;
  }

  private nextInvestment = 0;
  private invest(s: Snapshot, own: Snapshot['towers'], out: Order[]) {
    const {investment: plan, village: villageRules, civic} = CFG.siege;
    if (s.time < plan.first || s.time < this.nextInvestment || !own.some(t=>t.kind==='bakery' && t.built===1)) return false;
    this.nextInvestment = s.time + civic.bot.review;
    const home = CASTLES[this.side], stock = s.stock;
    if (s.foes.some(u=>dist(u,home)<CFG.bots.campaign.regroup)) return false;
    const afford = (cost: Bag) => stock.wood >= (cost.wood ?? 0) + plan.reserve &&
      (stock.stone ?? 0) >= (cost.stone ?? 0) + plan.stone;
    const commit = (order: Order) => {
      this.nextInvestment = s.time + plan.interval;
      out.push(order);
      return true;
    };
    const nearby = (i:number) => s.units.filter(u => FIGHT.includes(u.role) && dist(u,HAMLETS[i])<CFG.captureRadius);
    const villages = s.hamlets.map((h,i)=>({h,i,d:dist(home,HAMLETS[i])}))
      .filter(({h})=>h.owner===this.side && h.visible).sort((a,b)=>a.d-b.d);
    for (const {h,i} of villages) {
      if (!h.works?.some(w=>w.kind==='post' && !w.left) || nearby(i).length) continue;
      if (!h.flag && !s.foes.some(u=>dist(u,HAMLETS[i])<villageRules.reach*2)) continue;
      const guards = s.units.filter(u=>FIGHT.includes(u.role) && u.mode==='idle' && !u.guard)
        .sort((a,b)=>dist(a,HAMLETS[i])-dist(b,HAMLETS[i]));
      if (guards.length >= plan.ready) this.send(s,guards.slice(0,villageRules.defenders),out,{t:'defend',ids:[],...HAMLETS[i]},plan.interval);
    }
    const hungry = stock.food < civic.bot.low;
    const expand = (kind:Build) => {
      if (kind!=='cottage' && own.some(t=>t.kind===kind && (t.level || t.up!==null))) return false;
      const t = own.find(t=>t.kind===kind && t.id!==null && t.built===1 && !t.paused && !t.level && t.up===null);
      const cost = extensionCost(kind);
      return !!(s.castle && t && cost && afford(cost) && commit({t:'upgrade',id:t.id!}));
    };
    if (!hungry && (s.queue.length || (stock.bread ?? 0) >= civic.bot.bread) && expand('barracks')) return true;
    if (!hungry && (stock.arms ?? 0) && expand('smithy')) return true;
    if (!crowded(this.side, s.out, own.filter((t) => t.kind === 'cottage')) && (s.people ?? 0) + plan.crowd >= s.limit && expand('cottage')) return true;
    if (!hungry && (stock.bread ?? 0) < civic.bot.bread && expand((stock.flour ?? 0) ? 'bakery' : 'mill')) return true;
    const yard = own.find(t => t.kind === 'playground' && t.built === 1);
    if (yard && !hungry && (stock.bread ?? 0) >= civic.bot.bread) {
      const kind = YARD_SECTIONS.find(k => !own.some(t => t.kind === k));
      if (kind && afford(CFG.siege.cost[kind])) {
        const known = [...s.towers, ...standing()];
        const walls = this.plan.flatMap(p => p.kind === 'wall' ? course(this.to(...p.a), this.to(...p.b), true) : []);
        const castles = this.foes.map(q => HOMES[q]);
        for (const slot of yardSlots(yard)) {
          const t = snap(kind, slot);
          if (walls.some(w => clash(t,w)) || barred(t,this.side,castles,s.foes,known)) continue;
          return commit({ t:'build', what:kind, ids:[], x:t.x, z:t.z });
        }
      }
    }
    for (const {h,i,d} of villages) {
      const works = h.works ?? [];
      if (h.flag || works.length >= villageRules.slots || works.some(w=>w.left)) continue;
      const danger = s.foes.some(u=>dist(u,HAMLETS[i]) < CFG.bots.campaign.regroup);
      const needs: VillageWork[] = [];
      if (danger || this.lord==='baron') needs.push(nearby(i).length ? 'post' : 'watch');
      if (hungry) needs.push('granary');
      if ((stock.gold ?? 0) < civic.bot.reserve) needs.push('fair');
      if (d > plan.distant) needs.push('stable');
      needs.push(this.lord==='hrabina' ? 'fair' : 'sawmill','granary','watch','post');
      const work = needs.find(k=>!works.some(w=>w.kind===k) && afford(villageRules.costs[k]));
      if (work) return commit({t:'develop',hamlet:i,work});
    }
    if (!hungry && !own.some(t=>t.kind==='well') && afford(CFG.siege.cost.well)) {
      const p = this.replacement('well',this.to(8,-16),s);
      if (p) return commit({t:'build',ids:[],what:'well',x:p.x,z:p.z});
    }
    if (!hungry && s.units.some(u=>u.role==='archer') && expand('bowyer')) return true;
    if (!hungry && s.castle) for (const kind of ['mill','bakery','barracks','smithy'] as const) {
      if (kind==='bakery' && !s.free) continue;
      if (expand(kind)) return true;
    }
    return false;
  }

  private reviewCouncil = 0;
  private govern(s: Snapshot, own: Snapshot['towers'], out: Order[], preparing:boolean) {
    if (!s.council || s.time < this.reviewCouncil) return false;
    const c = CFG.siege.civic, plan = c.bot, st = s.stock, gold = st.gold ?? 0;
    this.reviewCouncil = s.time + plan.review;
    const ration = st.food < plan.low ? 0 : st.food > plan.high ? 4 : 2;
    const savingGold = preparing && gold < (c.upgrades[s.castle]?.gold ?? 0);
    const tax = this.deed === 'fair' ? (s.council.mood > c.base + 5 ? 3 : 2) : (gold < plan.reserve || savingGold) && s.council.mood >= c.base ? 4 : gold > plan.target && s.castle === 2 ? 0 : 2;
    if (s.council.ration !== ration) out.push({t:'policy',key:'ration',value:ration});
    if (s.council.tax !== tax) out.push({t:'policy',key:'tax',value:tax});
    const has = (kind:Build) => own.some(t=>t.kind===kind && t.built===1);
    if (this.deed === 'fair') { this.peddle(s, own, out); return false; }
    if (!has('barracks')) return false;
    const cost = c.upgrades[s.castle];
    if (cost && s.time >= (s.castle ? plan.second : plan.first) &&
        KINDS_OF_GOODS.every(k => (st[k] ?? 0) >= (cost[k] ?? 0))) {
      out.push({t:'fort'});
      return true;
    }
    const easy = this.level === 'easy';
    {
      const need = easy ? st.food < plan.low ? 'food' : cost && (st.stone ?? 0) < cost.stone! ? 'stone' : (st.bread ?? 0) < plan.bread ? 'bread' : null : this.shortage(s, cost ?? (preparing ? enlist('catapult',st).cost : undefined));
      const spendReserve = need === 'food' || (!easy && !preparing && (need === 'bread' || need === 'wood')) ||
        (preparing && !cost && need==='stone');
      const keep = spendReserve ? 0 : (cost?.gold ?? plan.reserve);
      if (need && gold >= c.prices[need][1] + keep) out.push({t:'trade',good:need,buy:true});
      else if (st.wood > plan.wood && gold < plan.target) out.push({t:'trade',good:'wood',buy:false});
      // Rubble and spare swords feed nobody. With gold they become bread and timber.
      else if (!easy && gold < plan.target && (st.stone ?? 0) > plan.rubble) out.push({t:'trade',good:'stone',buy:false});
      else if (!easy && gold < plan.target && (st.arms ?? 0) > plan.spare) out.push({t:'trade',good:'arms',buy:false});
    }
    if (preparing) return false;
    if (s.time < plan.start || !has('bakery') || own.some(t=>t.built<1 && !isWall(t.kind))) return false;
    // Bots trade by hand, so a market, which only spares the clicks, is of no use to them.
    for (const kind of ['orchard','hopyard','brewery','inn'] as const) {
      if (has(kind)) continue;
      if (s.castle < (c.requires[kind] ?? 0) || st.wood < Math.max(priceOf(kind,0).wood!, kind === 'orchard' ? 0 : plan.brew) + plan.reserve) break;
      const at = this.replacement(kind,this.to(-16,-26),s);
      if (at) {
        out.push({t:'build',ids:[],what:kind,x:at.x,z:at.z});
        return true;
      }
    }
    return false;
  }

  /** At the fair a lord sells what he can spare: first what the fair is after, or else whatever brings most. He buys only grain, when the barn runs empty. */
  private peddle(s: Snapshot, own: Snapshot['towers'], out: Order[]) {
    const { prices } = CFG.siege.civic, { keep } = CFG.bots.fair, st = s.stock, deed = s.deed?.t === 'fair' ? s.deed : null, rising = own.length < 12;
    if (st.food < CFG.siege.civic.bot.low && (st.gold ?? 0) >= prices.food[1]) { out.push({ t: 'trade', good: 'food', buy: true }); return; }
    const goods = (Object.keys(prices) as Commodity[]).filter((k) => (st[k] ?? 0) >= prices[k][0] + (k === 'arms' || k === 'iron' ? 0 : k === 'wood' && rising ? keep * 2 : keep));
    const worth = (k: Commodity) => prices[k][2] * (deed?.craze === k ? deed.times : 1), best = goods.sort((a, b) => worth(b) - worth(a))[0];
    if (best) out.push({ t: 'trade', good: best, buy: false });
  }
  /** The granary beside the keep, close to the mill and the bakery, and the storehouse on the side of the woods. Both are free, so they come before everything else. */
  private stores(s: Snapshot, own: Snapshot['towers'], out: Order[]) {
    if (s.time < this.shelter) return;
    for (const [kind, x, z] of [['barn', 16, -4], ['depot', 4, -16]] as const) {
      if (own.some((t) => t.kind === kind)) continue; this.shelter = s.time + 12;
      const want = snap(kind, this.to(x, z)), free = !own.some((t) => clash(want, t)) && fits(want), at = free ? want : this.replacement(kind, want, s);
      if (at) out.push({ t: 'build', ids: [], x: at.x, z: at.z, what: kind });
    }
  }
  private shelter = 0;
  /** A wall order spends stone on the whole connected run. Let the keep
   * advance between batches and start at a gate facing the closest rival. */
  private reinforce(s: Snapshot, own: Snapshot['towers'], out: Order[]) {
    const { wallStone } = CFG.siege, batch = CFG.bots.masonry.batch;
    if ((s.stock.stone ?? 0) < batch * wallStone) return;
    const walls = own.filter(t => isWall(t.kind) && t.built === 1);
    const strong = walls.filter(t => t.level || t.up !== null).length;
    const next = CFG.siege.civic.upgrades[s.castle];
    if (next && strong >= (s.castle + 1) * batch &&
        ((s.stock.stone ?? 0) < next.stone! + batch * wallStone || s.stock.wood >= next.wood!)) return;
    const target = walls.filter(t => !t.level && t.up === null && t.id !== null)
      .sort((a,b) => Number(b.kind === 'gate') - Number(a.kind === 'gate') ||
        dist(a, CASTLES[this.foe]) - dist(b, CASTLES[this.foe]))[0];
    if (target) out.push({ t: 'upgrade', id: target.id! });
  }

  private build(s: Snapshot, own: Snapshot['towers'], out: Order[]) {
    this.stores(s, own, out);
    if (own.some((t) => t.built < 1 && !isWall(t.kind) && t.kind !== 'barn' && t.kind !== 'depot')) return; if (s.time > this.again) { this.again = s.time + 90; this.tries.clear(); } const things: Thing[] = own.map((t) => ({ x: t.x, z: t.z, kind: t.kind, rot: t.rot })), cost = CFG.siege.cost;
    const skill = CFG.bots.skill[this.level], towers = own.filter((t) => t.kind === 'tower').length;
    const urgent=this.level!=='easy' && bottleneck(s,own,this.lord);
    const indices=this.plan.map((_,i)=>i);
    if(urgent) indices.sort((a,b)=>Number(this.plan[b].kind===urgent)-Number(this.plan[a].kind===urgent));
    for (const i of indices) {
      const p = this.plan[i]; if ((this.tries.get(i) ?? 0) > 3 || (p.kind === 'farm' && s.stock.food > 260) || (p.kind === 'stone' && !skill.stone) || (p.kind === 'tower' && towers >= skill.towers)) continue; let need: number, order: Order | null = null;
      if (p.kind === 'stone') { const soft = own.find((t) => isWall(t.kind) && t.level === 0 && t.up === null); if (!soft || soft.id === null) continue; need = 0; if ((s.stock.stone ?? 0) < 60 || (s.castle<2 && s.time >= CFG.siege.civic.bot.start && (s.stock.stone ?? 0) < CFG.siege.civic.upgrades[s.castle].stone! + CFG.bots.workforce.stone)) continue; order = { t: 'upgrade', id: soft.id }; }
      else if (p.kind === 'wall') {
        const a = this.to(...p.a), b = this.to(...p.b);
        const miss = course(a, b, true).filter(t => fits(t) && !things.some(q => clash(t, q)));
        if (!miss.length) continue;
        need = miss.length * cost.wall.wood;
        order = { t: 'wall', ids: [], ax: a.x, az: a.z, bx: b.x, bz: b.z, diagonal: true };
      }
      else if (p.kind === 'ore') {
        const yard = CASTLES[this.side], deposits = ORES.filter(v => v.rich === p.rich);
        if (deposits.some(v => own.some(t => t.kind === 'shaft' && dist(t,v) < 3))) continue;
        // The expedition may have chosen the second deposit. Build where the escort actually is.
        const q = deposits.filter(v => dist(v,yard) <= CFG.bots.prospect.range &&
          (s.units.some(u => dist(u,v)<24) || own.some(t => dist(t,v)<20)) &&
          !s.towers.some(t => t.kind === 'shaft' && dist(t,v)<3) && !this.guarded(s,v) &&
          !s.foes.some(u => u.role !== 'peasant' && u.role !== 'troll' && u.role !== 'wolf' && u.role !== 'dog' && dist(u,v)<CFG.siege.foeGap))
          .sort((a,b) => dist(a,this.mine ?? yard)-dist(b,this.mine ?? yard))[0];
        if (!q) continue;
        if (s.banned?.includes('shaft')) continue;
        const have = own.filter((t) => t.kind === 'shaft').length; if (p.rich && have && !own.some((t) => t.kind === 'smithy')) continue; need = priceOf('shaft', have).wood!; order = { t: 'build', ids: [], x: q.x, z: q.z, what: 'shaft' };
      }
      else if (p.kind === 'rock') {
        if (s.banned?.includes('quarry')) continue;
        // Every step of the plan asks for one more quarry, so those that stand already count first.
        const yard = CASTLES[this.side], have = own.filter((t) => t.kind === 'quarry').length; if (have > this.plan.slice(0, i).filter((v) => v.kind === 'rock').length) continue;
        const q = ROCKS.filter((v) => !s.towers.some((t) => t.kind === 'quarry' && dist(t, v) < 3)).sort((a, b) => dist(a, yard) - dist(b, yard))[0]; if (!q || dist(q, yard) > 150) continue;
        need = priceOf('quarry', have).wood!; order = { t: 'build', ids: [], x: q.x, z: q.z, what: 'quarry' };
      }
      else {
        if (p.kind === 'cottage' && crowded(this.side, s.out, own.filter((t) => t.kind === 'cottage'))) continue;
        const target = this.to(p.x,p.z), intended = snap(p.kind,target,things);
        // A missing diagonal cannot take a gate yet. Never snap it onto a nearby edge.
        if (p.kind === 'gate' && dist(target, intended) > 0.5) continue;
        const have = own.filter(t=>t.kind===p.kind).length;
        if (things.some(t=>t.kind===p.kind && dist(t,intended)<3)) continue;
        let q = intended;
        if (things.some(t=>clash(intended,t)) || !fits(intended) || !inland(intended,this.side)) {
          // No displaced wall, speculative extra factory or fallback for a depleted deposit.
          if (have || !['barracks','hut','farm','mill','bakery','smithy','playground'].includes(p.kind)) continue;
          const alternative = this.replacement(p.kind,intended,s);
          if (!alternative) { this.tries.set(i,4); continue; }
          q = alternative;
        }
        need = priceOf(p.kind,have).wood!;
        order = { t:'build',ids:[],x:q.x,z:q.z,what:p.kind };
      }
      // Where wood is scarce, some of it is kept for soldiers and rams.
      const repair = this.level === 'hard' && isWall(p.kind);
      if (s.stock.wood < need + (!repair && !this.duo && s.time > 400 ? 46 : 0)) return;
      this.tries.set(i, (this.tries.get(i) ?? 0) + (p.kind === 'wall' ? 0.25 : 1)); this.busy.set(-1, s.time); out.push(order); return;
    }
    // Soldiers need beds: another cottage whenever the castle is full.
    if (s.people >= s.limit - 1 && !crowded(this.side, s.out, own.filter((t) => t.kind === 'cottage')) && s.stock.wood >= 15) { const p = this.plot(things); if (p) { out.push({ t: 'build', ids: [], x: p.x, z: p.z, what: 'cottage' }); return; } }
    if (!skill.stone) return; const up = own.find((t) => t.kind === 'tower' && t.level < (s.castle >= CFG.siege.civic.finalTower ? 3 : 2) && t.up === null), c = up && CFG.siege.towerUp[up.level]; if (up && c && up.id !== null && s.time > 300 && s.stock.wood > c.wood + 20 && (s.stock.stone ?? 0) >= c.stone) out.push({ t: 'upgrade', id: up.id });
  }
  /** Level ground for one more cottage behind the castle. After a refusal the next look may pick another place. */
  private plot(things: Thing[]): P | null {
    const free: P[] = []; for (let x = -28; x >= -60; x -= 8) for (let z = -32; z >= -72; z -= 8) { const p = this.to(x, z), q = snap('cottage', p); if (inland(q, this.side) && fits(q) && !things.some((t) => clash(q, t))) free.push(q); }
    const c = this.to(-44, -48); free.sort((a, b) => dist(a, c) - dist(b, c)); return free[Math.floor(this.rnd() * Math.min(3, free.length))] ?? null;
  }
  // Owning nearly the entire valley gives time to bring artillery to a dug-in rival.
  private prepareBattery(s: Snapshot) {
    // When just two of the original kingdoms survive, repeated repulses
    // warrant a prepared assault too, even with no change of ownership.
    if (!this.duo && s.time>CFG.bots.campaign.siege && this.failed>=CFG.bots.siegePlan.setbacks && s.out.filter(out=>!out).length===2) return true;
    return this.duo && s.hamlets.length>2 && s.hamlets.filter(h=>h.owner!==this.side).length<=1;
  }
  private buy(s: Snapshot, men: number, rams: number, bows: number, own: Snapshot['towers'], out: Order[], batteryPlan: {goal:number; artillery:number; saving:boolean}) {
    if (this.deed === 'fair' && men >= CFG.bots.fair.army) return;
    const saved = this.saving(s,own);
    const way = CFG.siege.lords[this.lord], easy = this.level === 'easy', can = (role: Buyable) => { const c = enlist(role,s.stock).cost; return (CFG.siege.civic.requires[role] ?? 0) <= s.castle && s.stock.food >= 12 + (c.food ?? 0) && KINDS_OF_GOODS.every((k) => (s.stock[k] ?? 0) >= (c[k] ?? 0) + (k === 'wood' && c.wood ? saved : 0)); }, buy = (role: Buyable) => {
      if (!can(role)) return;
      out.push({ t: 'buy', role });
      // Only pair infantry when the second recruit leaves both a worker and a weapons reserve.
      if (!['spear','archer','knight'].includes(role) || s.queue.length || (s.free ?? 0)<3 ||
          !own.some(t=>t.kind==='barracks' && t.level) || (s.people ?? 0)-s.units.length<=reserve+1) return;
      const first = enlist(role,s.stock), rest={...s.stock};
      if(first.kit) rest[first.kit]!--;
      const second=enlist(role,rest);
      if (KINDS_OF_GOODS.every(k=>(s.stock[k]??0)>=(first.cost[k]??0)+(second.cost[k]??0)+(k==='bread'?CFG.siege.civic.bot.bread:k==='wood'?saved:0))) out.push({t:'buy',role});
    };
    // Workplaces are filled first; whoever is left becomes a soldier.
    if (!s.free || s.queue.length > (easy ? 0 : this.level === 'hard' ? 2 : 1) || !own.some((t) => t.kind === 'barracks' && t.built >= 1)) return; const poor = s.stock.wood < 45 && men >= 9;
    // A builder is counted as free. At the housing cap recruiting even the
    // last one would strand every site, including the next cottage.
    const trades = ['farm','mill','bakery','hut'] as const;
    const posts = trades.reduce((n,k) => n + own.filter(t => t.kind === k && !t.paused).reduce((sum,t)=>sum+(t.crew?.[1] ?? CFG.siege.jobs[k].crew),0), 1);
    const reserve = Math.min(posts, Math.floor(s.limit * CFG.bots.workforce.share));
    // Existing workers still count when destroyed cottages put the town over its limit.
    if (Math.max(s.people,s.limit) - s.units.length - s.queue.length <= reserve) return;
    const cost = enlist('catapult',s.stock).cost;
    // A fortified front can call for reinforcements during an assault.
    const {goal,artillery,saving} = batteryPlan;
    if (goal>artillery && can('catapult')) { out.push({t:'buy',role:'catapult'}); return; }
    if (saving && goal>artillery) {
      // Preserve the last free worker and the stone, gold and wood for the keep.
      if (s.free>1 && (s.stock.bread??0)>=CFG.siege.civic.bot.loaves) {
        if (can('knight')) out.push({t:'buy',role:'knight'});
        else if (can('spear') && s.stock.wood>=(CFG.siege.civic.upgrades[s.castle]?.wood ?? cost.wood!) + CFG.siege.hire.spear.wood!) out.push({t:'buy',role:'spear'});
      }
      return;
    }
    // Save for an engine after a failed push, or a battery when the valley is ours.
    // The Baron can bring one engine on the first march without making
    // the rams wait. A full opening barrage still requires control of the field.
    const fortified=this.lord==='baron' && this.reports.some(r=>r.kind==='tower' && r.side===this.foe &&
      dist(r,CASTLES[this.foe])<CFG.bots.siegePlan.stand);
    const battery = this.prepareBattery(s);
    if (!easy && s.castle >= CFG.siege.civic.requires.catapult! && (s.stock.gold ?? 0) >= (cost.gold ?? 0) && (this.failed || battery || fortified) && !this.war && rams && men >= way.base && s.stock.food >= 12 &&
        s.stock.wood + (s.flow?.wood ?? 0) >= cost.wood! &&
        !s.foes.some(f => dist(f,CASTLES[this.side]) < way.meet) &&
        (s.stock.stone ?? 0) >= cost.stone! && artillery < (battery ? CFG.siege.catapult.limit : 1)) {
      if (s.stock.wood >= cost.wood!) buy('catapult');
      return;
    }
    // Engines take beds and escorts. A second wave has to replace its infantry
    // before expanding the train, including machines that are still in the queue.
    const queued = (role: Role) => s.queue.filter(q => q.role === role).length;
    const train = rams + queued('ram') +
      queued('catapult') + s.units.filter(u => u.role === 'catapult').length;
    const escort = easy || rams === 0 || train * CFG.bots.campaign.escort < men;
    if (escort && rams + queued('ram') < (easy ? 2 : Math.min(way.rams, 1 + Math.floor(s.time / 330))) && men >= 9 && s.time > (easy ? 480 : 240) && !(poor && (s.stock.arms ?? 0) >= 2) && (!saved || can('ram'))) { buy('ram'); return; } if (men >= CFG.bots.skill[this.level].army) return;
    if (can('archer') && bows < way.bows && bows * way.mix < men && (s.stock.bows || (!poor && own.filter((t) => isWall(t.kind)).length > 10))) { buy('archer'); return; }
    const n = (r: Role) => s.units.filter((u) => u.role === r).length + s.queue.filter((q) => q.role === r).length, met = new Map<Role, number>(); for (const q of this.met.values()) met.set(q.role, (met.get(q.role) ?? 0) + 1);
    const { knightsPerTemplar, hire } = CFG.siege;
    if (!easy && can('templar') && n('knight') >= (n('templar') + 1) * knightsPerTemplar && KINDS_OF_GOODS.every(k => (s.stock[k] ?? 0) >= (hire.templar[k] ?? 0) + (hire.knight[k] ?? 0))) {
      buy('templar'); return;
    }
    const M = CFG.siege.medic.bot; if (!easy && !saved && can('medic') && n('medic') < Math.min(M.most, Math.floor(men / M.per))) { buy('medic'); return; }
    // A mixed troop that leans against what the rival has shown lately. Without arms from the smithy it does with spears and bombs.
    const all = Math.max(1, FIGHT.reduce((q, r) => q + (met.get(r) ?? 0), met.get('archer') ?? 0)), part = (...r: Role[]) => (easy || this.met.size < 4 ? 0 : r.reduce((q, v) => q + (met.get(v) ?? 0), 0) / all);
    const wish: Partial<Record<Role, number>> = { knight: 4 * (1 + part('spear')), spear: 2.6 * (1 + 3 * part('rider')), rider: 1.6 * (1 + 2.5 * part('archer', 'bomber') - part('spear')), bomber: 2 * (1 - 0.5 * part('rider')) };
    for(const role of FIGHT){
      const kit=CFG.siege.arsenal.classes[role];
      if(kit && s.stock[kit] && wish[role]) wish[role]!*=CFG.siege.arsenal.bot.preference;
    }
    const next=FIGHT.filter(r=>r!=='templar')
      .filter(r=>!hire[r as 'knight'].arms || (s.stock.arms??0)>=1)
      .filter(r=>(s.stock.gold??0)>=(hire[r as 'rider'].gold??0))
      .filter(r=>!poor || (enlist(r as Buyable,s.stock).cost.wood??0)<10)
      .filter(r=>can(r as Buyable))
      .sort((a,b)=>(n(a)+1)/wish[a]!-(n(b)+1)/wish[b]!)[0];
    if(next) buy(next as Buyable);
  }
}
