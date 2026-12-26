import { CASTLES, dist } from '../../shared/map.ts';
import type { P, Role, Snapshot } from '../../shared/types.ts';

const soldier = (r?: Role) => r !== 'peasant' && r !== 'ladder' && r !== 'wolf' && r !== 'troll';
export type Front = P & { size: number };

/** A keep fires once a second without putting its archers in the snapshot.
 * Only use strikes we actually see. Walking past an empty castle is quiet. */
function assault(s: Snapshot): Front | null {
  const teams = s.teams;
  if (!teams) return null;
  const friendly = (side: number) => teams[side] === teams[s.side];
  for (const e of s.events) {
    if (e.e !== 'hit' || e.side >= teams.length) continue;
    const source = { x: e.fx, z: e.fz };
    const volley = (e.kind === 'arrow' || e.kind === 'magic') && (
      CASTLES.some((c, i) => friendly(i) !== friendly(e.side) && dist(c, source) < 6) ||
      s.towers.some(t => t.kind === 'tower' && friendly(t.side) !== friendly(e.side) && dist(t, source) < 1)
    );
    const fort = !volley && s.towers.some(t => t.side === e.side &&
      (t.kind === 'gate' || t.kind === 'wall' || t.kind === 'tower') && dist(t, e) < 1);
    if (!volley && !fort) continue;
    const defending = fort ? friendly(e.side) : !friendly(e.side);
    const troop = defending ? s.foes : s.units;
    const at = volley ? e : source;
    let size = 0;
    for (const u of troop) if (soldier(u.role) && dist(u, at) < 25) size++;
    if (size >= 3) return { x: at.x, z: at.z, size: size + 3 };
  }
  return null;
}

/** Find the largest engagement, even when the first soldier is fighting elsewhere. */
function melee(s: Snapshot): Front | null {
  const ours = s.units.filter(u => u.mode === 'fight' && soldier(u.role));
  if (ours.length < 3) return null;
  const foes = s.foes.filter(u => u.mode === 'fight' && soldier(u.role));
  if (foes.length < 3) return null;
  let front: Front | null = null;
  for (const at of ours) {
    let a = 0, b = 0, x = 0, z = 0;
    for (const u of ours) if (dist(u, at) < 30) { a++; x += u.x; z += u.z; }
    if (a < 3) continue;
    for (const u of foes) if (dist(u, at) < 34) { b++; x += u.x; z += u.z; }
    if (b >= 3 && a + b > (front?.size ?? 0)) front = { x: x / (a + b), z: z / (a + b), size: a + b };
    if (a + b === ours.length + foes.length) break;
  }
  return front;
}

/** Strongholds use calm (0) or battle (2). Only hooded matches use the warning drums (1). */
export class Tension {
  private heat = 0; private last = 0; private on = false; private wary = 0;
  private siege: Front | null = null; private until = 0;
  private fade = 0;
  private quietUntil = 0;
  front: Front | null = null;
  read(s: Snapshot, home: P, kingHurt: number): 0 | 1 | 2 {
    const dt = Math.min(1, Math.max(0, s.time - this.last)); this.last = s.time;
    const foes = s.foes.filter(f => soldier(f.role)), king = s.units.find(u => u.role === 'king');
    const strike = assault(s);
    if (strike) { this.siege = strike; this.until = s.time + 1.5; }
    else if (s.time >= this.until) this.siege = null;
    const fight = melee(s);
    const front = (fight?.size ?? 0) > (this.siege?.size ?? 0) ? fight : this.siege;
    if (front) { this.front = front; this.fade = s.time + 1.2; }
    else if (s.time >= this.fade) this.front = null;
    const royal = !!king && s.time - kingHurt < 5 && foes.some(f => f.mode === 'fight' && dist(f, king) < 18);
    const teams = s.teams;
    if (teams) {
      // Small engagements still have a sound field. Only local contact in
      // a large fight should lower the score. Stray hits cannot keep it down.
      if (front && front.size >= 12 && s.events.some(e => e.e === 'hit' && e.side < teams.length && dist(e, front) < 35)) {
        this.quietUntil = s.time + 5;
      }
      return s.time < this.quietUntil ? 2 : 0;
    }
    this.heat = Math.max(0, Math.min(9, this.heat + dt * (royal ? 2 : fight ? 1 : -1)));
    if (this.heat >= 3) this.on = true;
    else if (this.heat === 0) this.on = false;
    // Drums only when a whole troop comes close to the own home or king.
    if (foes.filter(f => dist(f, home) < 75 || (king && dist(f, king) < 40)).length >= 4) this.wary = s.time + 8;
    return this.on ? 2 : s.time < this.wary ? 1 : 0;
  }
}
