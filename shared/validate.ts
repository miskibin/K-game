import { YARD_SECTIONS } from './types.ts';
import { CFG } from './config.ts';
import { ARSENAL, STORES, EQUIPMENT, KINDS_OF_GOODS, VILLAGE_WORKS } from './types.ts';
import { CHOICE } from './map.ts';
import type { Say } from './engine.ts';
import type { Bag, ClientMsg, Goods, Look, Order } from './types.ts';

const num = (v: unknown, m = 480): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= m;
const ids = (v: unknown): v is number[] => Array.isArray(v) && v.length > 0 && v.length <= CFG.siege.roomDuel && v.every((n) => Number.isInteger(n) && n > 0);
const some = (v: unknown): v is number[] => Array.isArray(v) && (v.length === 0 || ids(v));
const name = (v: unknown) => (typeof v === 'string' ? v.replace(/[\p{C}<>]/gu, '').trim().slice(0, 16) : '');

const GOODS: Goods[] = ['food', 'wood', 'stone', 'flour', 'bread', 'iron', 'arms'];
/** Whole amounts of known goods, or null. */
function bag(v: any): Bag | null { if (!v || typeof v !== 'object') return null; const out: Bag = {}; for (const k of GOODS) if (v[k] !== undefined) { if (!Number.isInteger(v[k]) || v[k] < 0 || v[k] > 9999) return null; if (v[k]) out[k] = v[k]; } return out; }

function order(o: any): Order | null {
  if (!o || typeof o !== 'object') return null;
  switch (o.t) {
    case 'undo': return {t:'undo'};
    case 'unqueue': case 'dismiss': return ids([o.id]) ? {t:o.t, id:o.id} : null;
    case 'rebuild': return o.id === undefined ? {t:'rebuild'} : ids([o.id]) ? {t:'rebuild', id:o.id} : null;
    case 'move': {
      if (!ids(o.ids) || !num(o.x) || !num(o.z) || (o.append !== undefined && typeof o.append !== 'boolean')) return null;
      const f = o.formation;
      if (f !== undefined && (o.append || !num(f?.angle, Math.PI) || !Number.isInteger(f.files) || f.files < 1 || f.files > CFG.siege.march.maxFiles)) return null;
      return { t:'move', ids:o.ids, x:o.x, z:o.z, ...(o.append ? {append:true} : {}), ...(f ? {formation:{angle:f.angle,files:f.files}} : {}) };
    }
    case 'escort': return ids(o.ids) && ids([o.id]) ? {t:'escort', ids:o.ids, id:o.id} : null;
    case 'defend': return ids(o.ids) && num(o.x) && num(o.z) ? {t:'defend', ids:o.ids, x:o.x, z:o.z} : null;
    case 'patrol': return ids(o.ids) && num(o.x) && num(o.z) ? { t: 'patrol', ids: o.ids, x: o.x, z: o.z } : null;
    case 'rally': return o.point === null ? { t:'rally', point:null } : num(o.point?.x) && num(o.point?.z) ? { t:'rally', point:{ x:o.point.x, z:o.point.z } } : null;
    case 'ping': return num(o.x) && num(o.z) ? { t:'ping', x:o.x, z:o.z } : null;
    case 'attack': return ids(o.ids) && typeof o.target === 'string' && o.target.length < 20 ? { t: 'attack', ids: o.ids, target: o.target } : null;
    case 'gather': return ids(o.ids) && Number.isInteger(o.site) && o.site >= 0 && o.site < 100 ? { t: 'gather', ids: o.ids, site: o.site } : null;
    case 'guard': return ids(o.ids) ? { t: 'guard', ids: o.ids } : null;
    case 'stance': return ids(o.ids) && (o.stance === null || o.stance === 'fury' || o.stance === 'hold') ? { t: 'stance', ids: o.ids, stance: o.stance } : null;
    case 'stop': return ids(o.ids) ? { t: 'stop', ids: o.ids } : null;
    case 'buy': return ['peasant', 'thief', 'witch', 'knight', 'templar', 'medic', 'ram', 'catapult', 'archer', 'bomber', 'spear', 'rider'].includes(o.role) ? { t: 'buy', role: o.role } : null;
    case 'build': return (o.plan === undefined || o.plan === true) && (o.turn === undefined || [1, 2, 3].includes(o.turn)) && some(o.ids) && num(o.x) && num(o.z) && ['tower', 'trap', 'gate', 'barracks', 'cottage', 'hut', 'farm', 'quarry', 'mill', 'bakery', 'shaft', 'smithy', 'orchard', 'hopyard', 'brewery', 'inn', 'market', ...ARSENAL, ...STORES, ...YARD_SECTIONS, 'well', 'playground'].includes(o.what) ? { t: 'build', ...(o.plan ? {plan:true} : {}), ids: o.ids, x: o.x, z: o.z, what: o.what, ...(o.turn ? { turn: o.turn } : {}) } : null;
    case 'charter': return ['march','forge','grove'].includes(o.kind) ? {t:o.t,kind:o.kind} : null;
    case 'road': case 'unroad': case 'pave': {
      if (![o.x,o.z,o.bx,o.bz].every(v=>num(v))) return null;
      const p={x:o.x,z:o.z,bx:o.bx,bz:o.bz};
      if (o.t === 'road') {
        if (o.yard !== undefined && o.yard !== true) return null;
        if (o.paved !== undefined && (o.yard !== true || typeof o.paved !== 'boolean')) return null;
        return o.yard ? { t:'road', ...p, yard:true, paved:o.paved ?? true } : { t:'road', ...p };
      }
      return Number.isInteger(o.index) && o.index>=0 && o.index<CFG.siege.logistics.roads ? {t:o.t,index:o.index,...p} : null;
    }
    case 'wall': return (o.plan === undefined || o.plan === true) && some(o.ids) && num(o.ax) && num(o.az) && num(o.bx) && num(o.bz) && (o.diagonal === undefined || typeof o.diagonal === 'boolean') ? { t: 'wall', ...(o.plan ? {plan:true} : {}), ids: o.ids, ax: o.ax, az: o.az, bx: o.bx, bz: o.bz, ...(o.diagonal ? { diagonal: true } : {}) } : null;
    case 'policy': return (o.key === 'tax' || o.key === 'ration') && [0,1,2,3,4].includes(o.value) ? { t:'policy', key:o.key, value:o.value } : null;
    case 'standing': { const n = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= CFG.siege.civic.standing; return o.good !== 'gold' && !EQUIPMENT.includes(o.good) && KINDS_OF_GOODS.includes(o.good) && n(o.buy) && (o.sell === null || (n(o.sell) && o.sell >= o.buy)) ? { t: 'standing', good: o.good, buy: o.buy, sell: o.sell } : null; }
    case 'trade':
      if (o.good === 'gold' || EQUIPMENT.includes(o.good) || !KINDS_OF_GOODS.includes(o.good) || typeof o.buy !== 'boolean') return null;
      if (o.small !== undefined && (o.small !== true || !o.buy)) return null;
      return { t:'trade', good:o.good, buy:o.buy, ...(o.small ? { small:true as const } : {}) };
    case 'fort': return { t: 'fort' };
    case 'help': return ids(o.ids) && ids([o.id]) ? { t: 'help', ids: o.ids, id: o.id } : null;
    case 'develop':
      return Number.isSafeInteger(o.hamlet) && o.hamlet >= 0 && VILLAGE_WORKS.includes(o.work)
        ? { t: 'develop', hamlet: o.hamlet, work: o.work } : null;
    case 'upgrade': return ids([o.id]) ? { t: 'upgrade', id: o.id } : null;
    case 'man': return ids(o.ids) && ids([o.id]) ? { t: 'man', ids: o.ids, id: o.id } : null;
    case 'offer': { const give = bag(o.give), want = bag(o.want); return seat(o.to) && give && want && Object.keys(give).length + Object.keys(want).length ? { t: 'offer', to: o.to as 0, give, want } : null; }
    case 'pact': return seat(o.to) ? { t: 'pact', to: o.to as 0 } : null;
    case 'propose': {
      const t = o.terms;
      if (!seat(o.to) || !t || typeof t !== 'object' || Array.isArray(t)) return null;
      if (t.kind === 'demand' && Number.isSafeInteger(t.hamlet) && t.hamlet >= 0)
        return { t:'propose', to:o.to, terms:{kind:'demand',hamlet:t.hamlet} };
      if (t.kind === 'joint' && seat(t.target) && t.target !== o.to)
        return { t:'propose', to:o.to, terms:{kind:'joint',target:t.target} };
      return null;
    }
    case 'answer':
      if (!ids([o.id]) || typeof o.yes !== 'boolean') return null;
      if (o.tribute !== undefined) return o.yes && o.tribute === true ? { t:'answer',id:o.id,yes:true,tribute:true } : null;
      return { t:'answer',id:o.id,yes:o.yes };
    case 'choose': return ids([o.id]) && (o.pick === 0 || o.pick === 1) ? { t: 'choose', id: o.id, pick: o.pick } : null;
    case 'betray': return { t: 'betray' };
    case 'production': return Number.isSafeInteger(o.id) && o.id > 0 && typeof o.paused === 'boolean' && typeof o.all === 'boolean'
      ? { t:'production', id:o.id, paused:o.paused, all:o.all } : null;
    case 'raze': return ids([o.id]) ? { t: 'raze', id: o.id } : null;
    case 'crown': return ids([o.id]) ? { t: 'crown', id: o.id } : null;
  }
  return null;
}

const seat = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 4;
const upto = (v: unknown, n: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < n;
/** How many of each there are to choose from; see `skins.ts`. */
export const LOOKS = { skin: 8, trim: 5, hair: 7, extra: 6 };
export const look = (v: any): Look | null => (v && upto(v.skin, LOOKS.skin) && upto(v.trim, LOOKS.trim) && upto(v.hair, LOOKS.hair) && upto(v.extra, LOOKS.extra) ? { skin: v.skin, trim: v.trim, hair: v.hair, extra: v.extra, queen: v.queen === true } : null);

const version = (v: unknown) => (typeof v === 'string' && v.length < 40 ? { v } : {});

/** Turns untrusted text into a known message, or null. */
export function parse(text: string): ClientMsg | null {
  if (text.length > 2048) return null;
  let v: any;
  try { v = JSON.parse(text); } catch { return null; }
  switch (v?.m) {
    case 'create': return { m: 'create', name: name(v.name), ...version(v.v) };
    case 'join': return typeof v.code === 'string' && /^[a-z0-9]{4,16}$/.test(v.code)
      ? { m: 'join', code: v.code, name: name(v.name), ...(typeof v.token === 'string' && v.token.length < 64 ? { token: v.token } : {}), ...version(v.v) } : null;
    case 'look': { const l = look(v.look); return l && { m: 'look', look: l }; }
    case 'team': return seat(v.seat) && upto(v.team, 4) ? { m: 'team', seat: v.seat, team: v.team } : null;
    case 'chair': return seat(v.seat) && ['open', 'closed', 'easy', 'normal', 'hard'].includes(v.kind) ? { m: 'chair', seat: v.seat, kind: v.kind } : null;
    case 'lord': return seat(v.seat) && (v.lord === 'baron' || v.lord === 'gromislaw' || v.lord === 'hrabina') ? { m: 'lord', seat: v.seat, lord: v.lord } : null;
    case 'level': return seat(v.seat) && ['light', 'even', 'heavy'].includes(v.level) ? { m: 'level', seat: v.seat, level: v.level } : null;
    case 'game': return v.game === 'hoods' || v.game === 'siege' ? { m: 'game', game: v.game } : null;
    case 'land': return v.land === 'any' || CHOICE.includes(v.land) ? { m: 'land', land: v.land } : null;
    case 'reckon': return v.by === 'server' || v.by === 'host' ? { m: 'reckon', by: v.by } : null;
    case 'lost': return { m: 'lost' };
    case 'ready': return { m: 'ready', on: v.on === true };
    case 'order': { const o = order(v.o); return o && { m: 'order', o }; }
    case 'surrender': return { m: 'surrender' };
    case 'leave': return { m: 'leave' };
  }
  return null;
}

/**
 * What the computer of a player says about the match it runs. It goes on to other people, so it may only be a view or an end of the match,
 * and no text in it may hold a mark that means something in HTML. Numbers may lie: whoever runs the match can cheat anyway.
 */
export function parseSay(text: string): Say | null {
  let v: any; try { v = JSON.parse(text); } catch { return null; }
  if (/[<\\]/.test(JSON.stringify(v) ?? '')) return null; const thing = (q: any) => !!q && typeof q === 'object' && !Array.isArray(q);
  switch (v?.t) {
    case 'view': if (!seat(v.side) || !thing(v.w)) return null; return v.w.m === 'snap' && thing(v.w.s) ? { t: 'view', side: v.side as 0, w: { m: 'snap', s: v.w.s } } : v.w.m === 'next' && thing(v.w.d) ? { t: 'view', side: v.side as 0, w: { m: 'next', d: v.w.d } } : null;
    case 'out': return Array.isArray(v.out) && v.out.length <= 4 && v.out.every((q: unknown) => typeof q === 'boolean') ? { t: 'out', out: v.out } : null;
    case 'over': { const s = v.summary; return thing(s) && (s.winner === null || seat(s.winner)) && ['teams', 'units', 'paths', 'crowns', 'captures', 'earned', 'kills', 'goods'].every((k) => Array.isArray(s[k])) && s.teams.every(seat) && Number.isFinite(s.time) && typeof s.reason === 'string' ? { t: 'over', summary: s } : null; }
  }
  return null;
}
