import type { MyUnit, P } from '../../shared/types.ts';
import { isFighter } from '../../shared/sim.ts';

type Soldier = Pick<MyUnit, 'x' | 'z' | 'role' | 'mode'>;
export type Listener = P & { d: number; yaw?: number };

/** Only the player's own ranks. Nearby soldiers set the direction, the closest sets
 * the distance, and a crowd can never turn a distant whisper into a close one. */
export function armyMix(units: readonly Soldier[], cam: Listener) {
  const reach = 25 + Math.max(0, cam.d - 35) * 0.32;
  const zoom = Math.min(1, Math.max(0, (165 - cam.d) / 115));
  const sin = Math.sin(cam.yaw ?? 0), cos = Math.cos(cam.yaw ?? 0);
  const idle = { weight: 0, near: 0, pan: 0 }, march = { ...idle }, horse = { near: 0, pan: 0 };
  let fighting = 0;
  if (zoom) for (const u of units) {
    if (!isFighter(u.role)) continue;
    const x = u.x - cam.x, z = u.z - cam.z, distance = Math.hypot(x, z);
    if (distance >= reach) continue;
    const near = Math.min(1, (reach - distance) / (reach - 5)) ** 2;
    if (u.mode === 'fight') { fighting = Math.max(fighting, near); continue; }
    const group = u.mode === 'idle' ? idle : u.mode === 'walk' && u.role !== 'rider' ? march : null;
    if (!group) continue;
    const pan = Math.max(-0.75, Math.min(0.75, (x * cos - z * sin) / (reach * 0.65)));
    group.near = Math.max(group.near, near);
    group.weight += near;
    group.pan += near * pan;
    if (u.role === 'rider' && near > horse.near) { horse.near = near; horse.pan = pan; }
  }
  if (idle.weight) idle.pan /= idle.weight;
  if (march.weight) march.pan /= march.weight;
  const quiet = zoom * (1 - fighting);
  // A single walker already has individual surface footsteps. Voices need a group.
  return {
    gear: quiet * idle.near * Math.min(0.45, 0.14 + idle.weight * 0.045),
    talk: quiet * idle.near * Math.min(0.4, Math.max(0, idle.weight - 3) * 0.055),
    march: zoom * march.near * Math.min(0.62, Math.max(0, march.weight - 1) * 0.105),
    horse: quiet * horse.near, horsePan: horse.pan, idlePan: idle.pan, marchPan: march.pan,
  };
}
