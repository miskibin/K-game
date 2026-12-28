import type { ServerMsg, Snapshot } from './types.ts';

/*
 * Snapshots on their way to a player. The first one goes out whole, every later one as what has changed since.
 * Both ends work on finished snapshots only, so nothing travels that `Sim.view()` did not let out.
 * The connection keeps the order and loses nothing; a new connection starts with a whole snapshot again.
 */
type Row = Record<string, unknown>;
/** Lists of things that have a name of their own, and which field holds it. */
const LISTS = { units: 'id', foes: 'id', mates: 'id', towers: 'key', folk: 'id' } as const;
type List = keyof typeof LISTS;
const NAMES = Object.keys(LISTS) as List[];
/**
 * A list: places that emptied (counted before), new rows with their places, then changes by place (counted after).
 * Steps are place, x, z in centimetres, one after another, because most of what changes is where people stand. `gone` names fields that vanished.
 */
interface Rows { all?: Row[]; off?: number[]; add?: [number, Row][]; step?: number[]; set?: [number, Row, string[]?][] }
export interface Delta { set: Row; gone?: string[]; lists: Partial<Record<List, Rows>> }
export type WireMsg = Exclude<ServerMsg, { m: 'snap' }> | { m: 'snap'; s: Snapshot } | { m: 'next'; d: Delta };

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  // Snapshot arrays are dense, including the hundreds of [index, value] pairs.
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false;
    return true;
  }
  if (Array.isArray(b)) return false;
  for (const k in a) if (!Object.hasOwn(b, k) || !same((a as Row)[k], (b as Row)[k])) return false;
  for (const k in b) if (!Object.hasOwn(a, k)) return false;
  return true;
}
const cm = (v: unknown) => Math.round((v as number) * 100);

function diff(was: Row[], now: Row[], key: string): Rows | null {
  // Mostly nobody comes or goes, and then a row is found right after the one before.
  let old: Map<unknown, number> | undefined;
  const out: Rows = {}, add: [number, Row][] = [], step: number[] = [], set: [number, Row, string[]?][] = [], off: number[] = [];
  let next = 0;
  for (let i = 0; i < now.length; i++) {
    const r = now[i], name = r[key];
    if (was[next]?.[key] !== name) {
      if (!old) {
        old = new Map();
        for (let j = 0; j < was.length; j++) old.set(was[j][key], j);
      }
      const k = old.get(name);
      if (k === undefined) { add.push([i, r]); continue; }
      if (k < next) return { all: now };
      // Retained rows stay in order, so a gap is exactly a run of removals.
      while (next < k) off.push(next++);
    }
    const w = was[next++];
    let c: Row | null = null, gone: string[] | undefined;
    for (const f in r) if (f !== 'x' && f !== 'z' && r[f] !== undefined && !same(w[f], r[f])) (c ??= {})[f] = r[f];
    for (const f in w) if (w[f] !== undefined && r[f] === undefined) (gone ??= []).push(f);
    if (c || gone) set.push(gone ? [i, c ?? {}, gone] : [i, c!]);
    if (r.x === w.x && r.z === w.z) continue; const dx = cm(r.x) - cm(w.x), dz = cm(r.z) - cm(w.z); if (dx || dz) step.push(i, dx, dz);
  }
  while (next < was.length) off.push(next++);
  if (off.length) out.off = off; if (add.length) out.add = add; if (step.length) out.step = step; if (set.length) out.set = set; return off.length || add.length || step.length || set.length ? out : null;
}
function patch(was: Row[], d: Rows): Row[] {
  if (d.all) return d.all; let out = was.slice(); if (d.off) { const off = new Set(d.off); out = out.filter((_, i) => !off.has(i)); }
  if (d.add) { const rest = out, add = d.add; out = []; for (let i = 0, a = 0, r = 0; i < rest.length + add.length; i++) out.push(a < add.length && add[a][0] === i ? add[a++][1] : rest[r++]); }
  // Rows are copied before they change: whoever still holds the last snapshot sees it as it was.
  for (let q = 0; d.step && q < d.step.length; q += 3) { const i = d.step[q], r = out[i]; out[i] = { ...r, x: (cm(r.x) + d.step[q + 1]) / 100, z: (cm(r.z) + d.step[q + 2]) / 100 }; }
  for (const [i, c, gone] of d.set ?? []) { const r: Row = { ...out[i], ...c }; for (const f of gone ?? []) delete r[f]; out[i] = r; }
  return out;
}

/** One for every connection, on the side of the server. */
export class Packer {
  private last: Row | null = null;
  pack(m: ServerMsg | WireMsg): WireMsg {
    // Packed elsewhere already, by the computer that runs the match.
    if (m.m === 'next') { this.last = null; return m; }
    if (m.m === 'start') this.last = null; if (m.m !== 'snap') return m;
    const now = m.s as unknown as Row, was = this.last; this.last = now; if (!was) return m;
    const d: Delta = { set: {}, lists: {} }; for (const k of NAMES) { const q = diff(was[k] as Row[], now[k] as Row[], LISTS[k]); if (q) d.lists[k] = q; }
    for (const k in now) if (!(k in LISTS) && now[k] !== undefined && !same(was[k], now[k])) d.set[k] = now[k];
    for (const k in was) if (was[k] !== undefined && now[k] === undefined) (d.gone ??= []).push(k); return { m: 'next', d };
  }
}
/** The other end, in the page. Null means that there is nothing to build on. */
export class Unpacker {
  private last: Row | null = null;
  open(m: WireMsg): ServerMsg | null {
    if (m.m === 'start') this.last = null; if (m.m === 'snap') { this.last = m.s as unknown as Row; return m; } if (m.m !== 'next') return m;
    const was = this.last; if (!was) return null; const now: Row = { ...was, ...m.d.set }; for (const k of m.d.gone ?? []) delete now[k]; for (const k of NAMES) { const q = m.d.lists[k]; if (q) now[k] = patch(was[k] as Row[], q); }
    this.last = now; return { m: 'snap', s: now as unknown as Snapshot };
  }
}
