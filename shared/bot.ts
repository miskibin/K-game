import { CFG } from './config.ts';
import { SHRINES, FIELDS, FORESTS, HAMLETS, HOME_FIELD, HOME_HAMLET, HOMES, ISLE, NEAR_WOOD, dist, isHome, mirror, useMap } from './map.ts';
import { Tactics } from './tactics.ts';
import type { Buyable, Lord, MyUnit, Order, P, Role, Side, Skill, Snapshot } from './types.ts';

const FIGHT: Role[] = ['knight', 'witch', 'thief'], MIDDLE: P = { x: 0, z: 0 };

/** Plays from the same filtered snapshot as a human. It never sees the simulation. */
export class Bot {
  private next = 0;
  private busy = new Map<number, number>();
  /** Where golden footprints or the king himself were last noticed. */
  private trail: { at: P; time: number } | null = null;
  private plan: { at: P; until: number } | null = null;
  private crownAt: number; private wits = new Tactics(); private way: (typeof CFG.bots.hoods)[Lord];
  private towerAt = 80; private hideAt = 20;
  private side: Side; private level: Skill; private rnd: () => number;
  private foes: Side[];
  /** `teams` tells who plays with whom, by side; `lord` whose manners he has. */
  constructor(side: Side, level: Skill, rnd: () => number = Math.random, teams: readonly number[] = [0, 1], lord: Lord = 'baron') { this.way = CFG.bots.hoods[lord]; this.crownAt = this.way.crown; this.side = side; this.level = level; this.rnd = rnd; this.foes = teams.map((_, s) => s as Side).filter((s) => teams[s] !== teams[side]); }
  /** The home of the closest rival who is still in the game. */
  private foeHome(s: Snapshot): P { const h = HOMES[this.side]; return HOMES[this.foes.filter((q) => !s.out[q]).sort((a, b) => dist(HOMES[a], h) - dist(HOMES[b], h))[0] ?? this.foes[0]]; }

  checkpoint() {
    return Object.fromEntries(Object.entries(this).filter(([, value]) => typeof value !== 'function'));
  }
  restore(state: Record<string, unknown>) {
    const { wits, ...rest } = state;
    Object.assign(this, rest);
    Object.assign(this.wits, wits);
  }

  /** Footprints are found by looking, so he looks several times a second. */
  due(time: number) { return Math.round(time * 10) % 3 === 0; }
  think(s: Snapshot): Order[] {
    const easy = this.level === 'easy', clever = CFG.bots.skill[this.level].clever, out: Order[] = [];
    for (const p of s.prints) if (p.king && p.age < 40) this.trail = { at: { x: p.x + Math.sin(p.a) * 12, z: p.z + Math.cos(p.a) * 12 }, time: s.time };
    for (const f of s.foes) if (f.role === 'king') this.trail = { at: { x: f.x, z: f.z }, time: s.time };
    if (s.time < this.next) return out;
    s = { ...s, foes: s.foes.filter((f) => f.role !== 'wolf' && f.role !== 'troll') };
    useMap(s.out.length > 2 ? 'glen' : 'valley'); this.next = s.time + CFG.bots.skill[this.level].think + this.rnd() * (clever ? 0.2 : 0.5);
    const king = s.units.find((u) => u.role === 'king'); if (!king) return out;
    const men = s.units.filter((u) => FIGHT.includes(u.role)), hands = s.units.filter((u) => u.role === 'peasant'), home = HOMES[this.side];
    this.work(s, hands, out); this.fortify(s, hands, out); this.buy(s, men.length, hands.length, out); this.moveKing(s, king, men, out);

    // A few stay with the king, everyone else marches as one army.
    const late = clever && !!s.zone && s.zone < 140, keep = easy ? 1 : late ? Math.ceil(men.length * CFG.bots.tactics.shield) : Math.max(1, (men.length > 16 ? 4 : men.length > 5 ? 2 : 1) + this.way.guards), guards = men.filter((u) => u.guard).slice(0, keep);
    for (const u of men.filter((q) => !q.guard && q.role !== 'thief').sort((a, b) => dist(a, king) - dist(b, king))) { if (guards.length >= keep) break; guards.push(u); out.push({ t: 'guard', ids: [u.id] }); }
    let army = men.filter((u) => !guards.includes(u)); if (!army.length) return out;
    const prey = s.foes.find((f) => f.role === 'king');
    if (clever) { const lost = this.wits.fight(s, army, home, !!s.zone || (!!prey && army.some((u) => dist(u, prey) < 25)) || s.foes.some((f) => dist(f, king) < 22), [], out); army = army.filter((u) => !this.wits.resting(u)); if (lost) { this.plan = null; return out; } if (!army.length || this.wits.running(s)) return out; }
    if (prey && !easy) { const ids = army.filter((u) => dist(u, prey) < (clever ? 80 : 45) && !(u.mode === 'fight' && u.aim && dist(u.aim, prey) < 1)).map((u) => u.id); if (ids.length) { out.push({ t: 'attack', ids, target: prey.id }); return out; } }
    const threat = s.foes.filter((f) => dist(f, home) < 40 || dist(f, king) < 18)[0];
    if (threat) { this.march(s, army, threat, out); return out; }
    if (army.some((u) => u.mode === 'fight')) { const at = army.find((u) => u.mode === 'fight')!; this.march(s, army.filter((u) => u.mode !== 'fight' && dist(u, at) < 40), at, out); return out; }
    const treat = s.zone ? undefined : s.chests.map((c) => ({ c, u: army.slice().sort((a, b) => dist(a, c) - dist(b, c))[0] })).filter((q) => dist(q.u, q.c) < 40 && (this.busy.get(q.u.id) ?? 0) < s.time)[0]; if (treat) { out.push({ t: 'move', ids: [treat.u.id], x: treat.c.x, z: treat.c.z }); this.busy.set(treat.u.id, s.time + 7); }
    if (this.plan && s.time < this.plan.until && army.some((u) => dist(u, this.plan!.at) > 5)) { this.march(s, army, this.plan.at, out); return out; }
    this.plan = { at: this.goal(s, army.length), until: s.time + 28 + this.rnd() * 12 }; this.march(s, army, this.plan.at, out);
    return out;
  }

  /** What the army should do next. */
  private goal(s: Snapshot, size: number): P {
    if (s.out.length > 2) return this.goal4(s, size);
    // In the last circle a clever bot keeps everybody around the king and leaves only for the rival one.
    if (CFG.bots.skill[this.level].clever && s.zone && s.zone < 140) { const king = s.units.find((u) => u.role === 'king')!; return clampZone(this.trail && s.time - this.trail.time < 12 ? this.trail.at : king, s.zone); }
    const order = this.side ? [2, 1, 0, 4, 3, 6, 5] : [0, 1, 2, 3, 4, 5, 6], easy = this.level === 'easy', foeHome = this.foeHome(s);
    if (s.zone && s.zone < 140) return this.trail && s.time - this.trail.time < 25 ? clampZone(this.trail.at, s.zone) : { x: (this.rnd() - 0.5) * 24, z: (this.rnd() - 0.5) * 24 };
    if (s.hamlets[order[0]].owner !== this.side) return HAMLETS[order[0]];
    if (this.trail && s.time - this.trail.time < this.way.trail && size >= 3) return this.trail.at;
    if (s.time > 45 && s.hamlets[order[3]].owner !== this.side) return HAMLETS[order[3]];
    const mine = SHRINES[this.side]; if (!easy && !s.zone && s.time > 70 && s.shrines[this.side].rest === 0 && this.rnd() < 0.5) return { x: mine.x, z: mine.z + 5.8 };
    if (s.hamlets[1].owner !== this.side) return s.time > (easy ? 150 : 60) ? HAMLETS[1] : HOMES[this.side];
    if (size < 4 || (easy && s.time < 330)) return this.rnd() < 0.5 ? HAMLETS[1] : HAMLETS[order[0]];
    for (const i of [5, 4, 6, 2]) if (s.hamlets[order[i]].owner !== this.side) return HAMLETS[order[i]];
    const field = FIELDS[this.side ? 0 : 2], wood = this.side ? FORESTS[1] : mirror(FORESTS[1]);
    if (size >= this.way.raid && !easy) return this.rnd() < 0.7 ? foeHome : field; return [field, wood, foeHome][Math.floor(this.rnd() * (size >= Math.min(8, this.way.raid) ? 3 : 2))];
  }
  /** The same on the land of three or four: villages in the order of their distance, then somebody else's home. */
  private goal4(s: Snapshot, size: number): P {
    const easy = this.level === 'easy', home = HOMES[this.side], fresh = this.trail && s.time - this.trail.time < this.way.trail, ours = (o: Side | null) => o !== null && !this.foes.includes(o);
    if (s.zone && s.zone < 140) return fresh ? clampZone(this.trail!.at, s.zone) : { x: (this.rnd() - 0.5) * 24, z: (this.rnd() - 0.5) * 24 };
    if (fresh && size >= 3) return this.trail!.at; if (!easy && !s.zone && s.time > 70 && s.shrines[this.side].rest === 0 && this.rnd() < 0.3) return { x: SHRINES[this.side].x, z: SHRINES[this.side].z + 5.8 };
    const free = HAMLETS.map((h, i) => ({ h, i, d: dist(h, home) })).filter((q) => !ours(s.hamlets[q.i].owner)).sort((a, b) => a.d - b.d)[0], reach = size < 4 ? 110 : size < 9 ? 190 : 260;
    if (free && free.d < reach && !(size >= this.way.raid && this.rnd() < 0.5)) return free.h; return size >= (easy ? 10 : Math.min(8, this.way.raid)) || !free ? this.foeHome(s) : free.h;
  }
  /** Watchtowers beside own villages, then stronger ones. */
  private fortify(s: Snapshot, hands: MyUnit[], out: Order[]) {
    const easy = this.level === 'easy', all = s.towers.filter((t) => t.side === this.side), mine = all.filter((t) => t.kind === 'tower'), open = all.find((t) => t.built < 1 || t.hp < 0.6);
    if (s.zone || s.time < this.towerAt || !hands.length) return; this.towerAt = s.time + (easy ? 90 : 30) + this.rnd() * 25;
    if (open) { const u = hands.slice().sort((a, b) => dist(a, open) - dist(b, open))[0]; if (dist(u, open) < 70) out.push({ t: 'help', ids: [u.id], id: open.id! }); return; }
    const fort = CFG.fort.cost[s.castle]; if (fort && s.time > 150 && s.stock.wood > fort.wood + 15 && s.stock.food > fort.food + 15) { out.push({ t: 'fort' }); return; }
    // A wall across the way to the first village, and pits behind it.
    if (!easy && s.time > 200 && s.stock.wood > 45 && all.length - mine.length < this.way.walls && mine.length) { const h = HAMLETS[HOME_HAMLET[this.side]], k = Math.hypot(h.x, h.z), ux = -h.x / k, uz = -h.z / k, u = hands.slice().sort((a, b) => dist(a, h) - dist(b, h))[0], c = { x: h.x + ux * 24, z: h.z + uz * 24 }; if (this.rnd() < 0.6) out.push({ t: 'wall', ids: [u.id], ax: c.x - uz * 9, az: c.z + ux * 9, bx: c.x + uz * 9, bz: c.z - ux * 9 }); else out.push({ t: 'build', what: 'trap', ids: [u.id], x: c.x - ux * 3 + (this.rnd() - 0.5) * 10, z: c.z - uz * 3 + (this.rnd() - 0.5) * 10 }); return; }
    const up = mine.find((t) => t.level < (easy ? 1 : 3) && t.up === null); if (up && mine.length > 1 && s.stock.wood > 60 && s.stock.food > 45) { out.push({ t: 'upgrade', id: up.id! }); return; }
    if (mine.length >= Math.min(easy ? 2 : 9, this.way.towers) || s.stock.wood < CFG.tower.cost[0].wood + 12) return;
    const at = [...HAMLETS.filter((_, i) => s.hamlets[i].owner === this.side && (i !== ISLE || s.time > 200)), FIELDS[HOME_FIELD[this.side]]].filter((h) => !mine.some((t) => dist(t, h) < 20))[0]; if (!at) return;
    const a = this.rnd() * 6.283, u = hands.slice().sort((p, q) => dist(p, at) - dist(q, at))[0]; out.push({ t: 'build', what: 'tower', ids: [u.id], x: at.x + Math.cos(a) * 14.5, z: at.z + Math.sin(a) * 14.5 }); this.towerAt = s.time + 6;
  }
  private march(s: Snapshot, us: MyUnit[], at: P, out: Order[]) {
    const ids = us.filter((u) => u.mode !== 'fight' && (this.busy.get(u.id) ?? 0) < s.time && dist(u, at) > 6).map((u) => u.id); if (!ids.length) return;
    // Regroup first: fighting one by one loses battles.
    const cx = us.reduce((a, u) => a + u.x, 0) / us.length, cz = us.reduce((a, u) => a + u.z, 0) / us.length, loose = us.length > 2 && us.some((u) => dist(u, { x: cx, z: cz }) > 22) && dist({ x: cx, z: cz }, at) > 30, to = clampZone(loose && this.level !== 'easy' ? { x: cx, z: cz } : at, s.zone);
    out.push({ t: 'move', ids, ...to }); for (const i of ids) this.busy.set(i, s.time + 3);
  }

  /** Keeps wheat and timber in balance; nobody works in the fog. */
  private work(s: Snapshot, hands: MyUnit[], out: Order[]) {
    if (s.zone && s.zone < 140) { const ids = hands.filter((u) => u.mode !== 'walk' && Math.hypot(u.x, u.z) > s.zone! - 14).map((u) => u.id); if (ids.length) out.push({ t: 'move', ids, x: 0, z: 0 }); return; }
    const field = HOME_FIELD[this.side], wood = NEAR_WOOD[this.side], onWood = hands.filter((u) => u.site !== null && u.site >= FIELDS.length).length, short = CFG.bots.skill[this.level].clever && s.stock.food > s.stock.wood * 2 + 60, want = Math.round(hands.length * (short ? 0.75 : s.stock.wood > s.stock.food + 15 ? 0.25 : 0.45));
    let n = onWood;
    for (const u of hands) if (u.site === null && u.mode === 'idle') { const w = n < want; if (w) n++; out.push({ t: 'gather', ids: [u.id], site: w ? wood : field }); }
    const move = hands.find((u) => u.load === null && u.mode === 'work' && (n < want ? u.site === field : n > want + 1 && u.site !== field)); if (move && this.rnd() < (short ? 0.5 : 0.15)) out.push({ t: 'gather', ids: [move.id], site: n < want ? wood : field });
  }

  private moveKing(s: Snapshot, king: MyUnit, men: MyUnit[], out: Order[]) {
    if ((this.busy.get(king.id) ?? 0) > s.time) return;
    const home = HOMES[this.side], go = (p: P, t: number) => { out.push({ t: 'move', ids: [king.id], ...clampZone(p, s.zone) }); this.busy.set(king.id, s.time + t); };
    const foes = s.foes.filter((f) => dist(f, king) < 16 && f.role !== 'peasant'), pals = men.filter((u) => dist(u, king) < 12).length;
    if (foes.length > pals || (king.hp < 0.5 && foes.length)) {
      const f = foes[0], d = dist(f, king) || 1, safe = s.zone && s.zone < 95 ? MIDDLE : home; go(dist(king, home) > 8 && dist(safe, f) > 8 ? safe : { x: king.x + ((king.x - f.x) / d) * 14, z: king.z + ((king.z - f.z) / d) * 14 }, 1.5); return;
    }
    if (s.zone && Math.hypot(king.x, king.z) > s.zone - 16) { go(clampZone(king, s.zone - 18), 2); return; }
    // Among working peasants nobody stands out.
    if (!s.zone && king.site === null && king.mode === 'idle' && s.time > this.hideAt) { this.hideAt = s.time + 60; out.push({ t: 'gather', ids: [king.id], site: this.rnd() < 0.6 ? HOME_FIELD[this.side] : NEAR_WOOD[this.side] }); this.busy.set(king.id, s.time + 20); return; }
    if (s.zone && king.site !== null) { go(clampZone(home, s.zone - 20), 4); return; }
    if (king.hp < 0.7 && !isHome(this.side, king) && !s.zone) go(home, 8);
  }

  private buy(s: Snapshot, men: number, hands: number, out: Order[]) {
    if (s.units.length + s.queue.length >= (this.level === 'easy' ? 18 : s.limit)) return;
    const more = s.queue.filter((q) => q.role === 'peasant').length, ok = (r: Exclude<Buyable, 'bomber' | 'templar' | 'medic' | 'catapult' | 'spear' | 'rider'>) => s.stock.food >= CFG.cost[r].food && s.stock.wood >= CFG.cost[r].wood, count = (r: Role) => s.units.filter((u) => u.role === r).length + s.queue.filter((q) => q.role === r).length;
    if (hands + more < (this.level === 'easy' ? 5 : this.way.hands + (this.level === 'hard' ? 3 : 0)) && s.time < 480) { if (ok('peasant') && (men > hands - 2 || s.time < 60 || hands < 3)) { out.push({ t: 'buy', role: 'peasant' }); return; } }
    const wish: Exclude<Buyable, 'bomber' | 'templar' | 'medic' | 'spear' | 'rider'> = count('witch') >= (count('knight') + count('witch')) * this.way.witch - 0.5 ? 'knight' : count('thief') < 1 ? 'thief' : 'witch';
    if (ok(wish)) out.push({ t: 'buy', role: wish });
    else if (this.level !== 'easy' && s.time > this.crownAt && s.stock.wood > CFG.crownCost + 14) { const u = s.units.find((q) => q.role === 'peasant' && !q.crown); this.crownAt = s.time + this.way.crowns + this.rnd() * 60; if (u) out.push({ t: 'crown', id: u.id }); }
  }
}

function clampZone(p: P, zone: number | null): P {
  if (!zone) return { x: p.x, z: p.z };
  const d = Math.hypot(p.x, p.z), m = Math.max(6, zone - 8);
  return d > m ? { x: (p.x / d) * m, z: (p.z / d) * m } : { x: p.x, z: p.z };
}
