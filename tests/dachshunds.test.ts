import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CFG } from '../shared/config.ts';
import { CASTLES, HOMES, W, H, choice, dist, useMap } from '../shared/map.ts';
import { blocked } from '../shared/path.ts';
import { Siege, clash, course, fits, snap, within, type Thing } from '../shared/siege.ts';
import { Sim, isPerson, maxHp, type Unit } from '../shared/sim.ts';
import type { GameEvent, Level, P, Role, Side } from '../shared/types.ts';
import { parse } from '../shared/validate.ts';
import { buildingPlan } from '../shared/warlord.ts';

const D = CFG.siege.pack, T = CFG.tick;
const run = (s: Sim, sec: number, each?: () => void) => { for (let i = 0; i < sec * T && !s.over; i++) { s.step(); each?.(); } };
/** As if peasants had finished everything. Walls stop people only once somebody has begun to build them, so the fences are drawn again. */
const finish = (s: Siege, side: Side) => { for (const u of s.works(side)) { u.built = 1; u.hp = maxHp(u); } (s as unknown as { refence(): void }).refence(); };
/** Blue has a ruler and, unless told otherwise, a playground whose dachshunds have settled in. */
function world(yard = true, who: Role[] = ['king'], levels: Level[] = ['even', 'even'], teams?: number[]) {
  const s = new Siege(5, who, levels, teams); for (const q of s.sides) s.stock[q] = { food: 5000, wood: 5000, bread: 500, stone: 500 }; if (!yard) return s;
  s.order(0, { t: 'build', what: 'playground', ids: [], x: HOMES[0].x + 14, z: HOMES[0].z + 14 }); assert.equal(s.works(0).length, 1, 'the playground stands'); finish(s, 0); run(s, D.fresh + 2); return s;
}
const dogs = (s: Siege, side: Side = 0) => s.units.filter((u) => u.alive && u.role === 'dog' && u.side === side);
/** Red soldiers around the blue ruler, all ordered to kill him. */
function raid(s: Siege, role: Role, n: number, far = 3): Unit[] {
  const k = s.king(0), us = Array.from({ length: n }, (_, i) => s.add(1, role, { x: k.x + Math.cos(i * 6.283 / n) * far, z: k.z + Math.sin(i * 6.283 / n) * far })); for (let i = 0; i < 4; i++) s.step(); const f = s.view(1).foes.find((q) => q.role === 'king'); assert.ok(f, 'red sees the ruler'); s.order(1, { t: 'attack', ids: us.map((u) => u.id), target: f.id }); return us;
}

test('without a playground nobody defends the ruler', () => {
  const s = world(false); raid(s, 'knight', 6); let seen = 0; run(s, 120, () => { seen += dogs(s).length; }); assert.equal(seen, 0); assert.equal(s.over?.reason, 'king'); assert.equal(s.over?.winner, 1);
});

test('a playground costs wood, there is one for each kingdom, and only the stronghold mode has it', () => {
  const s = world(), wood = s.stock[0].wood; s.order(0, { t: 'build', what: 'playground', ids: [], x: HOMES[0].x - 14, z: HOMES[0].z + 14 }); assert.equal(s.works(0).length, 1); assert.equal(s.stock[0].wood, wood);
  assert.deepEqual(parse(JSON.stringify({ m: 'order', o: { t: 'build', ids: [], x: 1, z: 2, what: 'playground' } })), { m: 'order', o: { t: 'build', ids: [], x: 1, z: 2, what: 'playground' } });
  const v = s.view(0); assert.deepEqual(v.towers[0].pups, [D.dogs, 0]); assert.deepEqual(v.dogs, []); assert.equal('dogs' in new Sim(3).view(0), false); assert.equal(v.units.some((u) => u.role === 'dog'), false);
});

test('an attack on the ruler calls the dachshunds, who bite, and he is not hurt before the last one is beaten', () => {
  const s = world(), k = s.king(0), us = raid(s, 'knight', 8); for (const u of us) { u.tough = 6; u.hp = maxHp(u); } let out = 0, down = 0, last = -1, arrived = false; const ev: GameEvent[] = [];
  run(s, 200, () => {
    const all = dogs(s); out = Math.max(out, all.length); if (all.some((d) => dist(d, k) < D.near)) arrived = true; 
    if (arrived && all.some((d) => d.mode !== 'work' && dist(d, k) < D.near)) { if (last >= 0) assert.ok(k.hp >= last - 0.001 || !all.length, `hurt with ${all.length} dogs around`); } last = k.hp; ev.push(...s.view(0).events);
    down = ev.filter((e) => e.e === 'pack' && e.now === 'down').length;
  });
  assert.equal(out, D.dogs); assert.equal(ev.filter((e) => e.e === 'pack' && e.now === 'out').length, 1); assert.equal(down, 1); assert.ok(us.some((u) => u.hp < maxHp(u) || !u.alive), 'somebody was bitten'); assert.equal(s.over?.reason, 'king');
});

test('the ruler falls sooner or later, whoever attacks, wherever he and the playground are', () => {
  const free = (p: P) => !blocked(p) && Math.abs(p.x) < W / 2 - 8 && Math.abs(p.z) < H / 2 - 8;
  for (const [i, role] of (['knight', 'archer', 'bomber', 'rider', 'peasant'] as Role[]).entries()) for (const place of ['home', 'afield', 'walled', 'wall top', 'walking'] as const) {
    const s = world(), k = s.king(0), ids: number[] = []; k.tough = 0.6; k.hp = maxHp(k);
    if (place === 'afield') { let p = { x: 20 + i * 9, z: 30 }; while (!free(p)) p = { x: p.x + 3, z: p.z }; k.x = p.x; k.z = p.z; }
    if (place === 'walled' || place === 'wall top') { const x = Math.round(k.x / 4) * 4, z = Math.round(k.z / 4) * 4; for (const [ax, az, bx, bz] of [[x + 24, z + 24, x - 24, z - 24], [x - 24, z - 24, x + 24, z + 24]]) s.order(0, { t: 'wall', ids, ax, az, bx, bz }); }
    // The playground stands in a yard of its own that nobody can leave on foot.
    if (place === 'walled') { const b = s.works(0).find((u) => u.role === 'playground')!, x = Math.round(b.x / 4) * 4, z = Math.round(b.z / 4) * 4; for (const [ax, az, bx, bz] of [[x - 8, z - 8, x + 8, z + 8], [x + 8, z + 8, x - 8, z - 8]]) s.order(0, { t: 'wall', ids, ax, az, bx, bz }); }
    finish(s, 0);
    if (place === 'wall top') { const w = s.works(0).find((u) => u.role === 'wall')!; s.order(0, { t: 'man', ids: [k.id], id: w.id }); run(s, 14); }
    const who = place === 'wall top' && role !== 'bomber' ? 'archer' : role, us = raid(s, who, 8, who === 'archer' || who === 'bomber' ? 8 : 3); for (const u of us) { u.tough = 40; u.hp = maxHp(u); }
    let n = 0; run(s, 400, () => { n++; if (place === 'walking' && n % 30 === 0 && k.alive) s.order(0, { t: 'move', ids: [k.id], x: HOMES[0].x + ((n / 30) % 2 ? 40 : -20), z: HOMES[0].z + 30 }); if (n % 40 === 0) { const f = s.view(1).foes.find((q) => q.role === 'king'); if (f) s.order(1, { t: 'attack', ids: us.map((u) => u.id), target: f.id }); } });
    assert.equal(s.over?.reason, 'king', `${who} against a ruler ${place}: ${k.hp.toFixed(0)} left, ${dogs(s).length} dogs`);
  }
});

test('even a ruler nobody can reach on foot loses either strength or a dog with every blow', () => {
  const s = world(), k = s.king(0), a = s.add(1, 'archer', { x: k.x + 8, z: k.z }); a.tough = 500; a.hp = maxHp(a); const sum = () => k.hp + dogs(s).reduce((n, d) => n + d.hp, 0) + (s.view(0).towers.find((t) => t.kind === 'playground')?.pups?.[0] ?? 0) * CFG.hp.dog;
  s.step(); let was = sum(), blows = 0; for (let i = 0; i < 900 && !s.over; i++) { (s as unknown as { hits: unknown[] }).hits.push({ by: a, from: a, to: k, dmg: 20, kind: 'arrow' }); s.step(); const now = sum(); if (s.over) break; assert.ok(now < was - 0.5, `blow ${i} did nothing: ${was} to ${now}`); was = now; blows++; }
  assert.equal(s.over?.reason, 'king'); assert.ok(blows > 10);
});

test('dachshunds locked in a yard, or far from the ruler, dig their way to him', () => {
  const s = world(), b = s.works(0)[0], k = s.king(0), x = Math.round(b.x / 4) * 4, z = Math.round(b.z / 4) * 4; for (const [ax, az, bx, bz] of [[x - 8, z - 8, x + 8, z + 8], [x + 8, z + 8, x - 8, z - 8]]) s.order(0, { t: 'wall', ids: [], ax, az, bx, bz }); finish(s, 0); k.tough = 50; k.hp = maxHp(k); raid(s, 'peasant', 1); let dug = false; run(s, D.run + 4, () => { dug ||= dogs(s).some((d) => d.mode === 'work'); }); assert.ok(dug); assert.equal(dogs(s).filter((d) => dist(d, k) < D.near).length, D.dogs);
  const far = world(), q = far.king(0); q.x = 0; q.z = 20; q.tough = 50; q.hp = maxHp(q); raid(far, 'peasant', 1); run(far, D.run + 4); assert.equal(dogs(far).filter((d) => dist(d, q) < D.near).length, D.dogs);
});

test('when it is quiet again they go home, heal in bed, and nobody is left behind', () => {
  const s = world(), us = raid(s, 'peasant', 2); run(s, 5); assert.equal(dogs(s).length, D.dogs); const one = dogs(s)[0]; one.hp = 1; for (const u of us) u.alive = false; run(s, D.calm + D.run * 3 + 4); assert.equal(dogs(s).length, 0); const p = s.view(0).towers[0].pups!; assert.equal(p[0] + p[1], D.dogs); assert.ok(p[1] >= 1, 'the wounded one is in bed'); run(s, D.heal + 2); assert.deepEqual(s.view(0).towers[0].pups, [D.dogs, 0]);
});

test('beaten dachshunds do not come back while the ruler is under attack, and a new playground does not help either', () => {
  const s = world(), k = s.king(0); k.tough = 200; k.hp = maxHp(k); const us = raid(s, 'knight', 8); for (const u of us) { u.tough = 40; u.hp = maxHp(u); } run(s, 60); assert.equal(dogs(s).length, 0); run(s, D.heal + 20, () => assert.equal(dogs(s).length, 0));
  s.order(0, { t: 'raze', id: s.works(0)[0].id }); const b = s.add(0, 'playground', { x: HOMES[0].x + 14, z: HOMES[0].z + 14 }); assert.ok(b); run(s, 40, () => assert.equal(dogs(s).length, 0)); assert.ok(k.hp < maxHp(k));
});

test('a playground torn down in the middle of a fight leaves nobody without a way home', () => {
  const s = world(), k = s.king(0); k.tough = 50; k.hp = maxHp(k); const us = raid(s, 'peasant', 1); run(s, 4); assert.equal(dogs(s).length, D.dogs); s.order(0, { t: 'raze', id: s.works(0).find((u) => u.role === 'playground')!.id }); for (const u of us) u.alive = false; run(s, D.calm + 5); assert.equal(dogs(s).length, 0);
});

test('dachshunds are nobody’s soldiers: no room, no villages, no orders', () => {
  const s = world(), v = s.view(0), us = raid(s, 'peasant', 1); run(s, 3); const w = s.view(0), d = dogs(s)[0]; assert.ok(us.length); assert.equal(w.people, s.units.filter((u) => u.alive && u.side === 0 && isPerson(u.role)).length); assert.equal(w.units.length, v.units.length); assert.equal(w.dogs!.length, D.dogs); const at = { x: d.x, z: d.z }; s.order(0, { t: 'attack', ids: [d.id], target: 's0' }); assert.ok(dist(d, at) < 0.01 && d.target?.role !== 'house');
});

test('rivals learn about dachshunds only what they see', () => {
  const s = world(true, ['king'], ['even', 'even', 'even'], [0, 1, 2]), us = raid(s, 'knight', 3); let seen = 0, told = 0; const last = new Map<string, number>();
  run(s, 25, () => {
    const all = dogs(s); for (const side of [1, 2] as Side[]) {
      const v = s.view(side); assert.deepEqual(v.dogs, [], 'only own and allied ones are told openly'); for (const f of v.foes) if (f.role === 'dog') { seen++; assert.deepEqual(Object.keys(f).filter((q) => q !== 'vet').sort(), ['hp', 'id', 'load', 'masked', 'mode', 'role', 'side', 'x', 'z']); const d = all.find((q) => dist(q, f) < 0.02); assert.ok(d && s.sees(side, d)); assert.notEqual(f.id, String(d.id)); }
      for (const e of v.events) if (e.e === 'pack') { assert.equal(side, 1, 'nobody else saw the ruler'); assert.deepEqual(Object.keys(e).sort(), ['e', 'now', 'side']); told++; } for (const t of v.towers) if (t.pups) { const key = `${side}${t.x}`; if (s.sees(side, t, CFG.siege.sightHouse)) last.set(key, s.n); assert.ok(s.n - (last.get(key) ?? -99) < 4, 'buildings are looked up every third step'); }
    }
  }); assert.ok(us.length && seen > 0 && told > 0);
  const f = world(true, ['king'], ['even', 'even', 'even', 'even'], [0, 1, 1, 0]); raid(f, 'knight', 2); run(f, 3); const own = dogs(f).filter((d) => d.side === 0); assert.ok(own.length > 0); assert.equal(f.view(3).dogs!.length, own.length, 'an ally is told of every living one'); assert.equal(f.view(3).foes.some((q) => q.role === 'dog' && q.side === 0), false);
});

test('every castle of a bot keeps room for its playground, on every land', () => {
  try {
    for (const n of [2, 3, 4]) for (const land of choice(n)) {
      useMap(land); for (let side = 0; side < n; side++) for (let style = 0; style < (n === 2 ? 1 : n); style++) for (const lord of ['baron', 'gromislaw', 'hrabina'] as const) {
        const c = CASTLES[side], to = (x: number, z: number) => ({ x: c.x + x * (c.x > 0 ? -1 : 1), z: c.z + z * (c.z > 0 ? -1 : 1) }), all: Thing[] = []; let yard: Thing | null = null;
        for (const p of buildingPlan(style as Side, lord, n)) {
          if (p.kind === 'wall') all.push(...course(to(...p.a), to(...p.b), true)); else if (p.kind === 'playground') yard = snap(p.kind, to(p.x, p.z)); else if ('x' in p) all.push(snap(p.kind, to(p.x, p.z), all));
        }
        const at = `${land}, seat ${side}, plan ${style}, ${lord}`; assert.ok(yard, at); assert.ok(fits(yard) && within(yard, side as Side), at); assert.ok(!all.some((t) => clash(yard, t)), at);
      }
    }
  } finally { useMap('realm'); }
});

test('each section needs a full edge of a completed own playground', () => {
  const s = world(false), yard = snap('playground', { x: HOMES[0].x + 14, z: HOMES[0].z + 14 });
  const put = (x: number, z: number) => s.order(0, { t: 'build', what: 'dogrun', ids: [], x: yard.x + x, z: yard.z + z });
  put(8,0);
  assert.equal(s.works(0).length, 0);
  s.order(0, { t:'build', what:'playground', ids:[], x:yard.x, z:yard.z });
  put(8,0);
  assert.equal(s.works(0).length, 1);
  finish(s,0);
  const wood = s.stock[0].wood;
  put(8,8); put(8,4); put(16,0);
  assert.equal(s.stock[0].wood, wood);
  put(8,0); put(0,8);
  assert.equal(s.stock[0].wood, wood - CFG.siege.cost.dogrun.wood);
  assert.equal(s.works(0).length, 2);
});

test('a reserved pond waits for its playground to be rebuilt before taking wood', () => {
  const s = world(), yard = s.works(0)[0];
  s.stock[0].wood = 0;
  const order = { t:'build', what:'dogpond', x:yard.x, z:yard.z+8, ids:[], plan:true } as const;
  assert.ok(parse(JSON.stringify({m:'order',o:order})));
  s.order(0, {...order,ids:[]});
  assert.equal(s.view(0).sites?.length, 1);
  s.order(0, { t:'raze', id:yard.id });
  s.stock[0].wood = 100;
  run(s,2);
  assert.equal(Math.floor(s.stock[0].wood), 100);
  assert.equal(s.works(0).length, 0);
  s.order(0, { t:'build', what:'playground', x:yard.x, z:yard.z, ids:[] });
  finish(s,0);
  run(s,2);
  assert.ok(s.works(0).some(q => q.role === 'dogpond'));
  assert.equal(Math.floor(s.stock[0].wood), 100 - CFG.siege.cost.playground.wood - CFG.siege.cost.dogpond.wood);
});

test('the expanded playground speeds recovery of the existing litter only after the fighting stops', () => {
  const s = world(), yard = s.works(0)[0];
  const attackers = raid(s, 'peasant', 2);
  run(s, 5);
  const pack = dogs(s);
  assert.equal(pack.length, D.dogs);
  pack[0].hp = 1;
  for (const u of attackers) u.alive = false;
  run(s, D.calm + D.run * 3 + 4);
  const counts = () => s.view(0).towers.find(t => t.id === yard.id)!.pups!;
  assert.ok(counts()[1] > 0);
  s.order(0, { t: 'build', what:'dogrun', ids:[], x:yard.x+8, z:yard.z });
  s.order(0, { t: 'build', what:'dogpond', ids:[], x:yard.x, z:yard.z+8 });
  assert.equal(s.works(0).length, 3);
  finish(s,0);
  run(s, D.heal - 2 * D.secondsPerSection - 50);
  assert.ok(counts()[1] > 0);
  run(s, 50);
  assert.deepEqual(counts(), [D.dogs, 0]);
});
