import { CFG } from '../../shared/config.ts';
import { CASTLES, HAMLETS, NEAR_WOOD, ORES, ROCKS, SITES, dist } from '../../shared/map.ts';
import { blocked } from '../../shared/path.ts';
import { crowded, enlist, half, isWall, populationCap, priceOf } from '../../shared/siege.ts';
import type { Buyable, P, Side, Snapshot, TowerView } from '../../shared/types.ts';
import type { Advice } from './game.ts';
import { tr } from './lang.ts';
import { availableSoldier } from './recruitment.ts';
import { DENIED, GOODS } from './text.ts';

type Build = keyof typeof CFG.siege.cost;
const S = CFG.siege, SOLDIERS = ['knight', 'templar', 'rider', 'spear', 'bomber', 'archer'];
/** How far from the keep a wall can still count as one around the castle. */
const FAR = 84;
/** Can nobody walk from the keep to the open land? Rivers and cliffs close a wall too, and a gate counts as a piece of it. */
export function enclosed(home: P, works: readonly TowerView[]): boolean {
  const n = FAR * 2 + 1, shut = new Uint8Array(n * n), at = (x: number, z: number) => (x + FAR) * n + z + FAR;
  for (const t of works) {
    if ((!isWall(t.kind) && t.kind !== 'tower') || t.built < 1) continue;
    // A little is added, so that a thin wall covers a whole row of cells and pieces that meet leave no hole.
    const [w, d] = half(t).map((q) => q + 0.3);
    for (let x = Math.ceil(t.x - w - home.x); x <= t.x + w - home.x; x++) for (let z = Math.ceil(t.z - d - home.z); z <= t.z + d - home.z; z++) if (Math.abs(x) <= FAR && Math.abs(z) <= FAR) shut[at(x, z)] = 1;
  }
  const walk: [number, number][] = [[0, 0]]; shut[at(0, 0)] = 1;
  while (walk.length) {
    const [x, z] = walk.pop()!;
    for (const [a, b] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) {
      if (Math.abs(a) > FAR || Math.abs(b) > FAR) return false; if (shut[at(a, b)]) continue; shut[at(a, b)] = 1;
      // The keep itself is solid, but people do come out of it.
      if (Math.hypot(a, b) < 9 || !blocked({ x: home.x + a, z: home.z + b })) walk.push([a, b]);
    }
  }
  return true;
}
let ring = { key: '', shut: false };
/** The answer changes only when a piece is built or lost, so it is kept. */
function closed(home: P, own: readonly TowerView[]) {
  const key = `${home.x},${home.z}:${own.filter((t) => t.built >= 1 && (isWall(t.kind) || t.kind === 'tower')).map((t) => t.key).join()}`;
  if (key !== ring.key) ring = { key, shut: enclosed(home, own) }; return ring.shut;
}

/** Shared by the barracks and the advisor. A full roster of workers does not imply full housing. */
export function recruitmentHint(s: Snapshot) {
  if (s.people < s.limit) return !s.stock.food && !s.stock.apples
    ? tr('Brak wolnych ludzi. Uzupełnij zapas jedzenia')
    : tr('Brak wolnych ludzi. Nowi przychodzą sami');
  if (s.limit >= populationCap(s.out)) return DENIED.spent;
  if (s.towers.some(t => t.side === s.side && t.kind === 'cottage' && (t.built < 1 || t.up)))
    return tr('Brak wolnych ludzi. Powstają nowe miejsca');
  return DENIED.hands;
}

/** The next step of a stronghold while nothing urgent happens. `friend` tells allies, `foe` is the closest rival castle. */
export function plan(s: Snapshot, friend: (side: Side) => boolean, foe: P): Advice {
  const home = CASTLES[s.side], own = s.towers.filter((t) => t.side === s.side), all = (k: string) => own.filter((t) => t.kind === k), has = (k: string) => all(k).length, rising = (k: string) => own.some((t) => t.kind === k && t.built < 1);
  const troops = s.units.filter((u) => SOLDIERS.includes(u.role)), idle = troops.filter(availableSoldier).map((u) => u.id), queued = (r?: string) => s.queue.filter((q) => (r ? q.role === r : SOLDIERS.includes(q.role))).length;
  const missing = (cost: Partial<Record<string, number>>) => { for (const [k, v] of Object.entries(cost)) { const n = Math.ceil(v! - (s.stock[k as 'wood'] ?? 0)); if (n > 0) return tr('Brakuje: {what} {n}', { what: GOODS[k as 'wood'][0].toLowerCase(), n }); } return undefined; };
  const needs = (k: Build) => missing(priceOf(k, has(k))), rich = (k: Build) => !needs(k) && has(k) < S.max[k];
  const build = (icon: Build & Advice['icon'], text: string, at: P | null = home): Advice => ({ icon, text, at, why: needs(icon) });
  /** The closest place of this kind where nobody has built yet. */
  const spare = (list: readonly P[]) => list.filter((p) => !s.towers.some((t) => dist(t, p) < 9)).sort((a, b) => dist(a, home) - dist(b, home))[0];
  const packed = crowded(s.side, s.out, all('cottage')), mine = s.hamlets.filter((h) => h.owner === s.side).length;
  // Villages of allies are left alone, and so is one that is being taken already.
  const near = HAMLETS.map((h, i) => ({ h, v: s.hamlets[i] })).filter(({ v }) => (v.owner === null || !friend(v.owner)) && v.flag?.side !== s.side).sort((a, b) => dist(a.h, home) - dist(b.h, home))[0]?.h, taking = s.hamlets.some((h) => h.flag?.side === s.side && h.owner !== s.side);

  // Until there are houses for goods, everybody carries them all the way to the keep.
  if (!has('barn')) return build('barn', tr('Postaw spichlerz. Wybierz miejsce blisko farm'));
  if (!has('depot')) return build('depot', tr('Postaw skład. Wybierz miejsce blisko lasu'));
  if (has('hut') < 2) return build('hut', tr('Postaw chatę drwala przy lesie (L)'), SITES[NEAR_WOOD[s.side]]);
  if (!has('farm')) return build('farm', tr('Postaw farmę (O)'));
  if (s.stock.food < 15 && s.time > 60 && (s.flow?.food ?? 0) <= 0 && !rising('farm') && has('farm') < S.max.farm) return { ...build('farm', tr('Brakuje zboża. Postaw farmę (O)')), urgent: true };
  if (!has('barracks')) return build('barracks', tr('Postaw koszary (U)'));
  if (mine < 1 && near && idle.length && !taking) return { icon: 'flag', text: tr('Zajmij wioskę'), at: near, pick: idle };
  if (s.people >= s.limit - 1 && !packed && !rising('cottage') && has('cottage') < S.max.cottage) return build('cottage', tr('Postaw chatę dla ludzi (I)'));
  if (has('farm') < 2) return build('farm', tr('Postaw drugą farmę (O)'));
  if (!has('mill')) return build('mill', tr('Postaw młyn (T)'));
  if (!has('bakery')) return build('bakery', tr('Postaw piekarnię (C)'));
  const rock = spare(ROCKS), ore = spare(ORES);
  if (!has('quarry') && rock && !s.banned?.includes('quarry')) return build('quarry', tr('Postaw kamieniołom na skałach (P)'), rock);
  // Damaged defences heal by themselves, but not without goods.
  const torn = own.find((t) => t.lack && (isWall(t.kind) || t.kind === 'tower')); if (torn) return { icon: torn.lack === 'stone' ? 'stone' : 'wood', text: torn.lack === 'stone' ? tr('Mury czekają na kamień') : tr('Mury czekają na drewno'), at: torn };
  if (mine < 2 && near && idle.length && !taking) return { icon: 'flag', text: tr('Zajmij drugą wioskę'), at: near, pick: idle };
  if (!has('shaft') && ore && !s.banned?.includes('shaft')) return build('shaft', tr('Postaw kopalnię na rudzie (,)'), ore);
  if (!has('smithy') && has('shaft')) return build('smithy', tr('Postaw kuźnię (.)'));
  // Whoever has begun a wall knows about walls. How much of it he wants is up to him.
  if (!has('wall') && rich('gate')) return build('wall', tr('Otocz się murem (N)'));
  if (has('wall') && !has('gate') && closed(home, own)) return build('gate', tr('Wstaw bramę (J)'));
  if (has('tower') < 2 && rich('tower')) return build('tower', tr('Postaw basztę (B)'));
  const force = troops.length + queued();
  /** Which soldier can be hired, or what stands in the way of the cheapest one. */
  const hire = (icon: 'knight' | 'archer' | 'ram', text: string, roles: Buyable[]): Advice => {
    const bar = all('barracks').every((t) => t.built < 1) ? DENIED.barracks : !s.free ? recruitmentHint(s) : roles.some((r) => !missing(enlist(r, s.stock).cost)) ? undefined : missing(enlist(roles[0], s.stock).cost);
    return { icon, text, at: null, why: bar };
  };
  if (force < 12) return hire('knight', tr('Najmij żołnierzy ({n} z 12)', { n: force }), ['spear', 'knight', 'archer', 'bomber']);
  const next = S.civic.upgrades[s.castle];
  if (next && !missing(next)) return { icon: 'fort', text: s.castle ? tr('Rozbuduj zamek do Cytadeli') : tr('Rozbuduj zamek do Warowni'), at: null };
  if (!has('playground') && rich('playground')) return build('playground', tr('Postaw plac zabaw (/)'));
  if (has('wall') > 6 && !s.units.some((u) => u.role === 'archer') && !queued('archer')) return hire('archer', tr('Najmij łuczników na mury'), ['archer']);
  if (!s.units.some((u) => u.role === 'ram') && !queued('ram')) return hire('ram', tr('Zbuduj taran'), ['ram']);
  if (!idle.length) return { icon: 'king', text: tr('Pokonaj wrogiego władcę'), at: foe };
  // Count the whole attacking force, but only select those without orders.
  let host = 0, arrived = 0;
  for (const u of s.units) {
    if (u.role === 'ram') {
      if (!u.guard && u.mode === 'idle' && !u.aim && !u.route?.length) idle.push(u.id);
    } else if (u.high || u.guard || !SOLDIERS.includes(u.role)) continue;
    host++;
    if (dist(u, foe) < 60) arrived++;
  }
  if (arrived > host / 2) return { icon: 'king', text: tr('Pokonaj wrogiego władcę'), at: foe };
  return { icon: 'fight', text: tr('Szturmuj wrogi zamek'), at: foe, pick: idle };
}
