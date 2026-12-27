import { FIELDS, FORESTS, HOMES, dist, inSite } from '../../../shared/map.ts';
import { localOffset, onPlot, quarter } from '../../../shared/siege.ts';
import type { P, TowerView } from '../../../shared/types.ts';
import type { Figure, Task, Tool } from './figure.ts';
import { look } from './fort.ts';
import type { Woods } from './nature.ts';

/** What somebody does, where exactly he stands for it, and which way he turns. */
export interface Duty { mark?: number; aisle?: Aisle; plot?: string; crop?: TowerView['crop']; task: Task | null; at: P | null; face: number | null; tree: number; key: string; /** When a job with several steps began. */ t0?: number }
export interface Hand { path?: P[]; fig: Figure; x: number; z: number; /** Where the rules see him. */ px: number; pz: number; id: number; duty: Duty | null }
const TOOL: Partial<Record<Task, Tool>> = { serve:'none', stir:'none', chop: 'axe', saw: 'axe', scythe: 'scythe', mine: 'pick', build: 'hammer', pickup: 'none', reach: 'none', fletch: 'none', pour: 'none', scoop: 'shovel', knead: 'none', bake: 'peel', lay: 'none', blow: 'none', forge: 'sledge', quench: 'tongs' };
const to = (a: P, b: P) => Math.atan2(b.x - a.x, b.z - a.z), NONE: Duty = { task: null, at: null, face: null, tree: -1, key: '' };

// Local x of the entrance and z of the clear lane behind the furniture.
const AISLES: Partial<Record<TowerView['kind'], [number, number]>> = {
  bakery: [0.09, 1.96], inn: [-0.26, 1.69], smithy: [0.44, 0.12], armorer: [-0.06, 1.55], quarry: [0.34, 0.22],
};
interface Aisle { shop: string; inside: P; outside: P; side?: [P, P] }

/** Route the visual offset through the gap between counters. Keep the simulation's destination intact. */
export function assignDuty(h: Pick<Hand, 'duty' | 'path'>, next: Duty) {
  const old = h.duty?.aisle, enter = next.aisle;
  if (old?.shop !== enter?.shop) {
    if (enter) h.path = enter.side ? [enter.outside, ...enter.side] : [enter.outside, enter.inside];
    else if (old) {
      // The far baker rounds the end of the bench. Retrace the steps on an interrupted job.
      if (old.side && h.duty?.task !== 'lay') {
        const route = [old.outside, ...old.side];
        h.path = route.slice(0, route.length - (h.path?.length ?? 0)).reverse();
      } else h.path = h.path?.length === 2 ? undefined : [old.inside, old.outside];
    }
  }
  h.duty = next;
}
type Walker = Pick<Hand, 'duty' | 'path' | 'x' | 'z' | 'px' | 'pz'> & { ox: number; oz: number };
/** Advance the visual displacement only. In an aisle the actual carrier may already have left. */
export function approachStation(h: Walker, dt: number) {
  while (h.path?.length && dist(h, h.path[0]) < 0.1) h.path.shift();
  const via = h.path?.[0], to = via ?? h.duty?.at;
  if (via) { h.ox = h.x - h.px; h.oz = h.z - h.pz; }
  const dx = (to ? to.x - h.px : 0) - h.ox, dz = (to ? to.z - h.pz : 0) - h.oz;
  const length = Math.hypot(dx, dz);
  if (length < 0.001) return;
  const step = Math.min(1, dt * (via ? 5.6 : to ? 3.2 : 4.5) / length);
  h.ox += dx * step;
  h.oz += dz * step;
}

/** Where a worker of this building stands and what he does there. `me` is in the frame of the building. */
function station(h: Hand, all: Iterable<Hand>, own: TowerView, me: P, time: number): Duty | null {
  if (own.kind === 'hut') {
    // The log and plank stack swap sides between the two mirrored yards.
    const horse = look('hut', own.x, own.z) ? -.99 : .99;
    return { task: 'saw', at: { x: own.x + horse, z: own.z + 3.93 }, face: Math.PI, tree: -1, key: 'saw' };
  }
  if (own.kind === 'quarry') { let slot = 0; for (const q of all) if (q !== h && q.duty?.key === `m0${own.key}` && h.duty?.key !== `m0${own.key}`) slot = 1; return { task: 'mine', at: { x: own.x + (slot ? -0.17 : 1.61), z: own.z - 0.22 }, face: Math.PI + (slot ? 0.1 : -0.1), tree: -1, key: `m${slot}${own.key}` }; }
  // One miner on either side of the mouth, at the seams of ore.
  if (own.kind === 'shaft') { let slot = 0; for (const q of all) if (q !== h && q.duty?.key === `s0${own.key}` && h.duty?.key !== `s0${own.key}`) slot = 1; return { task: 'mine', at: { x: own.x + (slot ? 2.3 : -2.3), z: own.z + 1.59 }, face: Math.PI + (slot ? -0.08 : 0.08), tree: -1, key: `s${slot}${own.key}` }; }
  if((own.kind==='armorer' || own.kind==='engineer' || own.kind==='bowyer' || own.kind==='shieldmaker')){
    const t0=h.duty?.t0??time,t=time-t0,o=own;
    const job=(task:Task,x:number,z:number,face=0):Duty=>({
      task,at:{x:o.x+x,z:o.z+z},face,tree:-1,key:'work'+o.key,t0
    });
    if(o.kind==='armorer')return t<3.6 ? job('blow',1.96,1.2,Math.PI)
      : t<11.5 ? job('forge',1.1,1.05) : job('quench',2.78,1.05);
    if(o.kind==='engineer')return t<12 ? job('build',-.45,3.98,Math.PI) : job('blow',2.64,3.46,Math.PI);
    if(o.kind==='bowyer')return t<9.5 ? job('knead',.06,3.84,Math.PI) : job('fletch',3.24,3.26,Math.PI);
    return t<7.2 ? job('build',.55,4.03,Math.PI) : job('knead',2.85,3.73,Math.PI);
  }
  // The smith fans the coals, hammers the glowing iron, and cools it in the barrel.
  if (own.kind === 'smithy') { const t0 = h.duty?.t0 ?? time, t = time - t0, o = own, job = (task: Task, x: number, z: number, face: number): Duty => ({ task, at: { x: o.x + x, z: o.z + z }, face, tree: -1, key: task, t0 }); return t < 3.6 ? job('blow', 0.56, 0.04, Math.PI) : t < 9.8 ? job('forge', 1.4, 0.09, 0) : job('quench', 2.68, 0.11, 0); }
  // The miller empties a sack into the hopper and then shovels flour. The baker kneads, bakes and lays out the loaves.
  if (own.kind === 'mill' || own.kind === 'bakery') {
    const t0 = h.duty?.t0 ?? time, t = time - t0, o = own, job = (task: Task, x: number, z: number, face: number): Duty => ({ task, at: { x: o.x + x, z: o.z + z }, face, tree: -1, key: task, t0 });
    if (own.kind === 'mill') return t < 4.2 ? job('pour', 0.14, 2.95, Math.PI / 2)
      : job('scoop', own.level ? 0.18 : -0.24, 3.28, -Math.PI / 2);
    // Keep the second baker in his bay even if the first goes out to deliver.
    const key = 'oven' + own.key;
    let second = h.duty?.key === key + 'b';
    if (own.level && !second && h.duty?.key !== key) {
      for (const q of all) if (q !== h && q.duty?.key === key) { second = true; break; }
    }
    const left = own.level && !second;
    const x = left ? 1.55 : 3.05;
    const task = t < 4 ? job('knead', x, 1.98, 0)
      : t < 8 ? job('bake', second ? 3.09 : own.level ? 1.36 : 2, 1.98, Math.PI)
      : job('lay', second ? -1.32 : -2.91, 1.94, 0);
    return { ...task, mark: task.task === 'knead' ? (left ? 2 : 1) : undefined, key: second ? key + 'b' : key };
  }
  if ((own.kind === 'orchard' && (!own.crop || own.crop === 'apples')) || own.kind === 'hopyard') {
    const row = me.z < own.z ? -3.35 : .65;
    const x = Math.max(-1,Math.min(1,Math.round((me.x-own.x)/3.6)))*3.6;
    return {crop:own.crop,task:'reach',at:{x:own.x+x,z:own.z+row+(own.kind==='orchard'?2.76:1.79)},face:Math.PI,tree:-1,key:own.key+'pick'};
  }
  if (own.kind === 'inn' || own.kind === 'brewery') {
    const t0 = h.duty?.t0 ?? time, t = time - t0;
    if (own.kind === 'inn') return {task:'serve',at:{x:own.x+1.38+Math.sin(t*.72)*.36,z:own.z+1.69},face:0,tree:-1,key:own.key+'tap',t0};
    return {task:t<3.2?'pour':'stir',at:{x:own.x+.16,z:own.z+2.22},face:Math.PI/2,tree:-1,key:own.key+'brew',t0};
  }
  if (own.kind === 'farm' || own.kind === 'orchard') {
    const crop = own.crop, plot = own.key;
    const x = Math.max(-4.3, Math.min(4.3, me.x - own.x)), row = Math.max(0, Math.min(4, Math.round((me.z - own.z + 1.06) / 1.28))), z = -1.06 + row * 1.28;
    if (crop === 'pears') { const k = Math.max(0, Math.min(4, Math.round((x + 4.4) / 2.2))), i = Math.max(0, Math.min(1, Math.round((z - 0.6) / 2.6))); return { crop, plot, task: 'reach', at: { x: own.x - 4.4 + k * 2.2, z: own.z - 1 + i * 2.6 + (k % 2) * 0.3 + 1.2 }, face: Math.PI, tree: -1, key: `f${k}${i}` }; }
    // People stand between two rows. Mowers go along them; pickers turn to the row behind the furrow and bend down to it.
    const inner = Math.abs(x) > 2.6 ? (x > 0 ? -1 : 1) : h.id % 2 ? 1 : -1; return { crop, plot, task: crop ? 'pickup' : 'scythe', at: { x: own.x + x, z: own.z + z }, face: !crop ? (inner * Math.PI) / 2 : row < 2 ? inner * 0.5 : Math.PI + inner * 0.5, tree: -1, key: 'row' };
  }
  return null;
}

/**
 * The rules only know that somebody works at a place. This finds a tree, a rock or a row for him, so that people do things
 * to the world instead of waving tools in the air. Looks alone: nothing here goes back to the rules.
 */
export function duty(h: Hand, all: Iterable<Hand>, keeps: Iterable<{ v: TowerView }>, woods: Woods, siege: boolean, time: number, king: P | null = null, pet: (p: P) => P | null = () => null): Duty {
  const f = h.fig, me = { x: h.px, z: h.pz }, side = f.side;
  // A medic turns to whoever lies closest and works with both hands.
  if (f.role === 'medic') { if (f.mode !== 'work') return NONE; let near: Hand | null = null, d = 5; for (const q of all) if (q.id !== h.id && q.fig.side === side) { const k = dist(me, { x: q.px, z: q.pz }); if (k < d) { d = k; near = q; } } return { ...NONE, task: 'knead', face: near && d > 0.1 ? to(me, { x: near.px, z: near.pz }) : null, key: 'tend' }; }
  if (f.role !== 'peasant' || (f.masked && !f.own)) return NONE;
  if (f.mode === 'work') {
    let own: TowerView | null = null, od = 9;
    for (const { v } of keeps) if (v.side === side && v.kind !== 'wall' && v.kind !== 'gate' && v.kind !== 'trap') {
      // A loaded woodcutter at the saw may be closer to a neighbouring field.
      if (f.load === 'wood' && v.kind === 'hut' && v.built >= 1 && dist(v, me) < 6) { own = v; break; }
      const d = dist(v, me) - (v.kind === 'farm' || v.kind === 'orchard' || v.kind === 'hopyard' ? 3 : 0);
      if (d < od) { od = d; own = v; }
    }
    const wood = FORESTS.findIndex((q) => dist(q, me) < q.r + 1.5);
    if (own && (own.built < 1 || own.hp < 0.97) && siege) return { task: 'build', at: null, face: to(me, own), tree: -1, key: 'build' };
    if (wood >= 0 && !(own && dist(own, me) < 5)) {
      if (h.duty?.task === 'chop' && woods.stands(h.duty.tree)) return h.duty;
      const taken = new Set<number>(); for (const q of all) if (q !== h && q.duty?.task === 'chop') taken.add(q.duty.tree); const i = woods.near(me, taken), t = woods.at(i); if (!t || dist(t, me) > 9) return { task: 'chop', at: null, face: null, tree: -1, key: 'air' };
      const a = to(t, { x: h.x, z: h.z }); return { task: 'chop', at: { x: t.x + Math.sin(a) * 1.75, z: t.z + Math.cos(a) * 1.75 }, face: a + Math.PI, tree: i, key: `t${i}` };
    }
    if (own) {
      // Stations are given for a front that faces south, then turned together with the building.
      const off = localOffset(own, me.x - own.x, me.z - own.z), d = station(h, all, own, { x: own.x + off.x, z: own.z + off.z }, time);
      if (d) {
        const door = own.kind === 'shaft' ? [d.key.startsWith('s0') ? -1.32 : 1.32, 1.91] : AISLES[own.kind];
        if (door) d.aisle = h.duty?.aisle?.shop === own.key ? h.duty.aisle : {
          shop: own.key, outside: onPlot(own, door[0], own.kind === 'bakery' ? 4.51 : 4.27), inside: onPlot(own, door[0], door[1]),
          side: own.kind === 'bakery' && own.level && d.mark === 1
            ? [onPlot(own, 4.47, 4.51), onPlot(own, 4.47, door[1])] : undefined
        };
        return { ...d, at: d.at && onPlot(own, d.at.x - own.x, d.at.z - own.z), face: d.face === null ? null : d.face + quarter(own) * Math.PI / 2 };
      }
    }
    const q = FIELDS.find((w) => inSite(w, me, 1)); if (q) return { task: 'scythe', at: null, face: q.rot + (h.id % 2 ? Math.PI / 2 : -Math.PI / 2), tree: -1, key: 'field' };
    return { task: siege ? 'build' : null, at: null, face: null, tree: -1, key: '' };
  }
  // Evenings at the fire: some sit, some warm their hands, some tell stories.
  if (siege && f.mode === 'idle') {
    // The ruler passes by, or a dachshund wants to be stroked.
    if (king && dist(king, me) < 5 && dist(king, me) > 1.2 && (h.id * 5 + Math.floor(time / 9)) % 3 === 0) return { task: 'bow', at: null, face: to(h, king), tree: -1, key: 'bow' }; const dog = (h.id + Math.floor(time / 11)) % 4 === 0 ? pet({ x: h.x, z: h.z }) : null; if (dog) return { task: 'stroke', at: null, face: to(h, dog), tree: -1, key: 'dog' };
    const fire = { x: HOMES[side].x, z: HOMES[side].z + 3 }, d = dist(me, fire); if (d < 9) {
      const mood = (h.id * 7 + Math.floor((time + h.id * 3.7) / 17)) % 5; if (d > 2 && d < 4.4 && mood < 2) return { task: mood ? 'warm' : 'sit', at: null, face: to(me, fire), tree: -1, key: 'fire' }; if (mood === 2 && d < 6) return { task: 'sit', at: null, face: to(me, fire), tree: -1, key: 'fire' };
      if (mood === 3) { let mate: Hand | null = null, bd = 3.4; for (const q of all) if (q !== h && q.fig.side === side && q.fig.mode === 'idle') { const k = Math.hypot(q.x - h.x, q.z - h.z); if (k > 0.3 && k < bd) { bd = k; mate = q; } } if (mate) return { task: 'talk', at: null, face: to(h, mate), tree: -1, key: 'talk' }; }
      return { ...NONE, face: to(me, fire) };
    }
  }
  return NONE;
}
/** The tool that goes with a duty; it stays in hand on the way until there is something else to do. */
export const toolOf = (t: Task | null) => (t ? TOOL[t] : undefined);
