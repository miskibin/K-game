import { CFG } from './config.ts';
import { dist } from './map.ts';
import type { Foe, MyUnit, Order, P, Role, Snapshot, TowerView } from './types.ts';

/** How much somebody counts for in a fight, a healthy knight being 1. Whoever hides under a hood counts as one. */
const MIGHT: Partial<Record<Role, number>> = { king: 1.2, knight: 1, templar: 2.5, medic: 0.3, witch: 0.9, bomber: 0.8, archer: 0.6, thief: 0.6, spear: 0.7, rider: 1.05, peasant: 0.15, wolf: 0.4, troll: 4, ram: 0 };
const might = (u: { role?: Role; hp?: number }) => (u.role ? (MIGHT[u.role] ?? 0) : 1) * (0.3 + 0.7 * (u.hp ?? 1));
const sum = (all: readonly { role?: Role; hp?: number }[]) => all.reduce((n, u) => n + might(u), 0);
const T = CFG.bots.tactics;

/**
 * What a good player does by hand in a fight: everybody strikes the weakest in reach, the wounded walk home before they fall,
 * and a lost fight is left in time. Bots of both modes use it, from the same snapshot a person gets.
 */
export class Tactics {
  /** The wounded, until they are well again. */
  private hurt = new Set<number>(); private fled = -99;
  /** Whom the bot must not send anywhere else. */
  resting(u: MyUnit) { return this.hurt.has(u.id); }
  /** Is he on the run right now? */
  running(s: Snapshot) { return s.time - this.fled < T.run; }
  /**
   * Gives orders for the fight and tells whether it is lost. `home` is where the wounded heal.
   * `last` means that there is nothing to save: the rival king is close, or it is the own house that burns.
   * Nobody leaves a rival within reach unless the other one is that much weaker: `swap` is the part of his strength. Else men turn from one to the next all the time.
   */
  fight(s: Snapshot, men: readonly MyUnit[], home: P, last: boolean, forts: readonly TowerView[], out: Order[], swap = 1): boolean {
    const here = new Set(men.map((u) => u.id)); for (const id of this.hurt) if (!here.has(id)) this.hurt.delete(id);
    for (const u of men) if (this.hurt.has(u.id) && (u.hp > T.well || last)) this.hurt.delete(u.id);
    const foes = s.foes.filter((f) => f.role !== 'peasant'); if (!last) for (const u of men) if (u.hp < T.weak && !this.hurt.has(u.id) && dist(u, home) > 16) { this.hurt.add(u.id); out.push({ t: 'move', ids: [u.id], ...home }); }
    const able = men.filter((u) => !this.hurt.has(u.id)), front = able.filter((u) => u.mode === 'fight'); if (!front.length || !foes.length) return false;
    const mid = { x: front.reduce((n, u) => n + u.x, 0) / front.length, z: front.reduce((n, u) => n + u.z, 0) / front.length }, ours = able.filter((u) => dist(u, mid) < T.near), theirs = foes.filter((f) => dist(f, mid) < T.near), walls = forts.filter((t) => t.kind === 'tower' && t.built === 1 && dist(t, mid) < T.near).length;
    if (!last && dist(mid, home) > 50 && sum(theirs) + walls * T.tower > sum(ours) * T.nerve) { this.fled = s.time; out.push({ t: 'move', ids: able.filter((u) => !u.high).map((u) => u.id), ...home }); return true; }
    const aim = new Map<string, number[]>();
    for (const u of ours) {
      if (u.mode !== 'fight' && !u.aim?.foe) continue; const far = u.role === 'archer' || u.role === 'witch' || u.role === 'bomber', reach = CFG.reach[u.role] + (far ? 0.5 : 1.5); let best: Foe | null = null, low = Infinity, now = Infinity;
      for (const f of theirs) { if (f.role === 'troll' || dist(u, f) > reach || (!far && !!f.high !== !!u.high)) continue; const v = (f.hp ?? 1) * CFG.hp[f.role ?? 'knight'] / (CFG.siege.versus[u.role]?.[f.role ?? 'knight'] ?? 1) * (f.role === 'king' ? 0.2 : f.role === 'ram' && far ? 9 : 1); if (v < low) { low = v; best = f; } if (u.aim?.foe && Math.abs(u.aim.x - f.x) + Math.abs(u.aim.z - f.z) < 0.3) now = v; }
      if (best && !(swap < 1 && low > now * swap) && !(u.aim?.foe && Math.abs(u.aim.x - best.x) + Math.abs(u.aim.z - best.z) < 0.3)) aim.set(best.id, [...(aim.get(best.id) ?? []), u.id]);
    }
    for (const [target, ids] of aim) out.push({ t: 'attack', ids, target }); return false;
  }
}
