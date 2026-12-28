import { CFG } from './config.ts';
import { dist } from './map.ts';
import { clear, nearestFree } from './path.ts';
import type { P, Role } from './types.ts';

/** The least a column has to know about somebody who marches in it. */
export interface Walker extends P { id: number; role: Role; path: P[]; goal: P | null; target: unknown; alive: boolean; mode: string }
const M = CFG.siege.march;
/** Who walks where: spears in front, then swords, bows behind them, horses last, where they do not tread on anybody. */
const RANK: Partial<Record<Role, number>> = { spear: 0, knight: 1, templar: 1, thief: 2, king: 2, bomber: 3, archer: 4, medic: 2, rider: 5 };
/** Rams and catapults need more room than people. */
const GEAR: ReadonlySet<Role> = new Set<Role>(['ram', 'catapult']);
const own = (u: Walker) => CFG.siege.pace[u.role] ?? 1;

/** Places in ranks for people who go the way `a`, as metres forward and sideways from the middle, in the order of `us`. */
export function ranks(us: readonly Pick<Walker, 'x' | 'z' | 'id' | 'role'>[], a: number, files?: number): [number, number][] {
  const wide = files ?? Math.max(3, Math.min(M.files, Math.ceil(Math.sqrt(us.length * 1.6)))), out: [number, number][] = us.map(() => [0, 0]), side = (i: number) => us[i].x * Math.cos(a) - us[i].z * Math.sin(a);
  const all = us.map((_, i) => i).sort((p, q) => (RANK[us[p].role] ?? 6) - (RANK[us[q].role] ?? 6) || p - q), men = all.filter((i) => !GEAR.has(us[i].role)), gear = all.filter((i) => GEAR.has(us[i].role)), rows: { row: number[]; gap: number; back: number }[] = []; let back = 0;
  for (let i = 0; i < men.length; i += wide) { rows.push({ row: men.slice(i, i + wide), gap: M.apart, back }); back += M.deep; }
  // Heavy things follow in rows of their own.
  for (let i = 0, n = Math.max(2, Math.ceil(wide / 2)); i < gear.length; i += n) { if (back) back += (M.gear - M.deep) / (i ? 1 : 2); rows.push({ row: gear.slice(i, i + n), gap: M.gear, back }); back += M.deep; }
  const mid = rows[rows.length - 1].back / 2;
  for (const { row, gap, back } of rows) {
    // Nobody crosses the way of his neighbour, except for the king, who walks in the middle.
    row.sort((p, q) => side(p) - side(q)); const king = row.findIndex((i) => us[i].role === 'king'); if (king >= 0) row.splice(row.length >> 1, 0, row.splice(king, 1)[0]);
    const medic = row.findIndex(i => us[i].role === 'medic');
    if (medic >= 0 && king < 0) row.splice(row.length >> 1, 0, row.splice(medic, 1)[0]);
    // Not a parade: everybody is a little off his place.
    row.forEach((i, c) => { const id = us[i].id; out[i] = [mid - back + (files ? 0 : Math.sin(id * 2.4) * 0.3), (c - (row.length - 1) / 2) * gap + (files ? 0 : Math.cos(id * 1.7) * 0.25)]; });
  }
  return out;
}

/**
 * People who go somewhere together. A point moves along the way, and everybody keeps his place around it: late ones hurry, the first ones
 * slow down, and where it is narrow the ranks close up. All of them go at the pace of the slowest. Whoever fights, falls or gets another order is no longer counted.
 */
export class Column {
  private way: P[]; private far: number[] = [0]; private at = 0; private k = 0.7; private men: { u: Walker; goal: P; f: number; r: number; in: boolean; pace: number }[] = []; private by = new Map<Walker, { pace: number; in: boolean }>();
  constructor(us: readonly Walker[], way: P[], keepGoals = false) {
    this.way = way; for (let i = 1; i < way.length; i++) this.far.push(this.far[i - 1] + dist(way[i - 1], way[i]));
    const end = way[way.length - 1], [, d] = this.point(this.total), a = Math.atan2(d.x, d.z), at = ranks(us, a);
    us.forEach((u, i) => { const [f, r] = at[i], goal = keepGoals && u.goal ? u.goal : { x: end.x + d.x * f + d.z * r, z: end.z + d.z * f - d.x * r }, m = { u, goal, f, r, in: false, pace: 1 }; u.goal = goal; this.men.push(m); this.by.set(u, m); });
  }
  get total() { return this.far[this.far.length - 1]; }
  get over() { return !this.men.length; }
  /** How fast somebody walks right now, as a part of his usual pace. */
  pace(u: Walker) { const m = this.by.get(u); return m?.in ? m.pace : 1; }
  has(u: Walker) { return this.by.has(u); }
  /** Is he in his place in the ranks? Then the end of his path is only the next stretch and not the end of the way. */
  holds(u: Walker) { return !!this.by.get(u)?.in; }
  /** A point of the way and its direction there. It goes on straight beyond both ends. */
  private point(s: number): [P, P] { let i = 1; while (i < this.way.length - 1 && this.far[i] < s) i++; const a = this.way[i - 1], b = this.way[i], n = this.far[i] - this.far[i - 1] || 1, d = { x: (b.x - a.x) / n, z: (b.z - a.z) / n }, t = s - this.far[i - 1]; return [{ x: a.x + d.x * t, z: a.z + d.z * t }, d]; }
  /** One step. `fast` is how far a person walks in it, `look` whether to choose new places to head for, `bit` what stops one. */
  step(fast: number, look: boolean, fence: Uint8Array, bit: (u: Walker) => number, go: (u: Walker, p: P) => void) {
    this.men = this.men.filter((m) => { const ok = m.u.alive && m.u.goal === m.goal; if (!ok) this.by.delete(m.u); return ok; }); if (!this.men.length) return;
    // Rams do not roll on alone while their people fight. Close to the goal nobody waits: those behind are needed there.
    const all = this.men.reduce((v, m) => Math.min(v, own(m.u)), 2), busy = this.total - this.at > M.press && this.men.filter((m) => m.u.target).length * 3 > this.men.length;
    this.at += fast * this.k * all * (busy ? M.busy : 1); const done = this.at >= this.total; let late = 0, n = 0;
    for (const m of this.men) {
      const { u } = m; if (u.target) { m.in = false; continue; }
      if (done) { const g = nearestFree(m.goal); if (m.in) { if (clear(u, g, fence, bit(u))) { u.path = [g]; u.mode = 'walk'; } else { go(u, g); } } continue; }
      const s = this.at + m.f, [p, d] = this.point(s), x = p.x + d.z * m.r - u.x, z = p.z - d.x * m.r - u.z, behind = x * d.x + z * d.z;
      if (m.in) { m.pace = Math.max(M.slow, Math.min(M.hurry, (all * (busy ? M.slow : this.k) + behind * 0.12) / own(u))); n++; late += Math.max(0, behind); }
      if (!look) continue;
      if (Math.hypot(x, z) < M.join) {
        // Whoever is ahead walks on slowly and never back.
        const [q, e] = this.point(Math.min(Math.max(s + 5, s - behind + 2), this.total + m.f)); let to: P | null = null;
        for (const w of [1, 0.45, 0]) { const t = { x: q.x + e.z * m.r * w, z: q.z - e.x * m.r * w }; if (clear(u, t, fence, bit(u))) { to = t; break; } }
        if (to) { m.in = true; u.path = [to]; u.mode = 'walk'; continue; }
      }
      // Cut off from the others: he finds his own way and joins them later.
      if (m.in) { m.in = false; go(u, m.goal); u.goal = m.goal; }
    }
    if (done) { this.men = []; this.by.clear(); return; }
    // The point waits for those who lag, but never stops: an order to leave has to be obeyed at once.
    const lag = n ? late / n : 0; this.k += (Math.max(M.wait, Math.min(1, 1.15 - lag * 0.09)) - this.k) * 0.15;
  }
}
