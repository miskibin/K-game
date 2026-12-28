import { isFighter } from '../../shared/sim.ts';
import type { MyUnit, Snapshot, TowerView } from '../../shared/types.ts';

/** Only suggest a staffed workplace already at a standstill. A shortage at
 * one post in a larger crew does not mean the whole building is idle. */
export function idleWorkshop(s: Pick<Snapshot, 'side' | 'out' | 'people' | 'limit' | 'free' | 'towers'>) {
  if (s.out[s.side] || s.free || s.people < s.limit) return;
  let waiting: TowerView | undefined, full: TowerView | undefined, barracks = false;
  for (const t of s.towers) {
    if (t.side !== s.side || t.id === null || t.built < 1 || t.hp <= 0) continue;
    if (t.kind === 'barracks') barracks = true;
    if (t.paused || t.crew?.[0] !== 1 || t.crew[1] !== 1) continue;
    // Keep food, morale and the auto-stopping equipment workshops out of this.
    if (t.kind === 'smithy' && t.full) full ??= t;
    if ((t.kind === 'smithy' || t.kind === 'hut') && t.lack) waiting ??= t;
  }
  return barracks ? full ?? waiting : undefined;
}

/** Leave sentries and every soldier with a current assignment alone. */
export function availableSoldier(u: MyUnit) {
  return isFighter(u.role) && u.mode === 'idle' && !u.aim && !u.high &&
    !u.guard && !u.duty && !u.patrol && !u.route?.length && u.stance !== 'hold';
}
