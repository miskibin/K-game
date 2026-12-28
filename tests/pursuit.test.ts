import assert from 'node:assert/strict';
import test from 'node:test';
import { CFG } from '../shared/config.ts';
import { Siege } from '../shared/siege.ts';
import { Sim } from '../shared/sim.ts';

const start = { x: -100, z: -80 }, end = { x: -48, z: -80 };

test('a knight can finish a swing in pursuit, but the victim still moves and the attacker is not slowed', () => {
  const s = new Siege(1, ['king']);
  const target = s.add(1, 'knight', start), knight = s.add(0, 'knight', { ...start, x: -103 });
  knight.target = target; knight.swing = 0;
  s.order(1, { t: 'move', ids: [target.id], ...end });
  for (let i = 0; i < 25; i++) s.step();
  assert.ok(target.hp <= CFG.hp.knight * CFG.siege.soldierTough - 2 * CFG.dmg.knight);
  assert.ok(target.x > start.x + 10);
  assert.equal(knight.struckAt, undefined);
});

test('simultaneous hits do not stack, reordering does not clear the slow and speed recovers', () => {
  class Battle extends Siege {
    volley() {
      const t = this.units.find(u => u.role === 'knight')!;
      for (let i = 0; i < 4; i++) this.hits.push({ by: null, side: 0, from: start, to: t, dmg: 8, kind: 'arrow' });
      this.resolve();
    }
  }
  const s = new Battle(1, ['king']), target = s.add(1, 'knight', start);
  const normal = CFG.speed * CFG.siege.pace.knight! / CFG.tick;
  s.volley();
  for (let i = 0; i < 11; i++) {
    if (i === 3) s.volley();
    if (i === 0 || i === 4) s.order(1, { t: 'move', ids: [target.id], ...end });
    const x = target.x;
    s.step();
    assert.ok(Math.abs(target.x - x - normal * (i < 9 ? 0.8 : 1)) < 1e-6);
  }
});

test('fire towers lead a moving target, but a change of direction dodges the marked area', () => {
  for (const turn of [false, true]) {
    const s = new Siege(1, ['king']), runner = s.add(1, 'knight', start);
    s.add(0, 'tower', { x: -85, z: -90 }).level = 3;
    s.order(1, { t: 'move', ids: [runner.id], ...end });
    let aim = 0, landed = false;
    for (let i = 0; i < 35 && !landed; i++) {
      s.step();
      for (const e of s.view(0).events) {
        if (e.e === 'wind' && e.kind === 'magic') {
          aim = e.x;
          assert.ok(aim > runner.x);
          if (turn) s.order(1, { t: 'move', ids: [runner.id], x: -120, z: -80 });
        }
        if (e.e === 'blast') { assert.equal(e.x, aim); landed = true; }
      }
    }
    assert.ok(landed);
    assert.equal(runner.hp < CFG.hp.knight * CFG.siege.soldierTough, !turn);
  }
});

test('a hit in hooded mode leaves the common pace alone', () => {
  const s = new Sim(1, ['king']), runner = s.add(1, 'knight', start);
  s.add(0, 'tower', { x: runner.x + 8, z: runner.z });
  for (let i = 0; i < CFG.tick; i++) s.step();
  assert.ok(runner.hp < CFG.hp.knight * CFG.siege.soldierTough);
  assert.equal(runner.struckAt, undefined);
});

test('idle archers shoot across their full range even when swordsmen already cover the target', () => {
  for (const [distance, allies] of [[11, 2], [14, 0], [15, 0], [20, 0]]) {
    const s = new Siege(1, ['king']), archer = s.add(0, 'archer', start);
    const foe = s.add(1, 'knight', { x: start.x + distance, z: start.z });
    for (let i = 0; i < allies; i++) s.add(0, 'knight', { x: foe.x + 3, z: foe.z + 3 * i }).target = foe;
    let arrows = 0;
    for (let i = 0; i < 11; i++) {
      s.step();
      arrows += s.view(0).events.filter(e => e.e === 'hit' && e.kind === 'arrow').length;
    }
    assert.equal(arrows, distance <= CFG.reach.archer ? 1 : 0);
    assert.equal(archer.x, start.x);
  }
});

test('fury closes a visible 26 m gap even in fog, while an ordinary march or return home stays on course', () => {
  for (const order of ['idle', 'out', 'home', 'calm', 'fog', 'hold']) {
    const s = new Siege(1, ['king']), at = { x: -60, z: -20 };
    const u = s.add(0, 'knight', at), foe = s.add(1, 'peasant', { ...at, x: at.x + 26 });
    if (order !== 'calm') s.order(0, { t: 'stance', ids: [u.id], stance: order === 'hold' ? 'hold' : 'fury' });
    if (order === 'fog') s.weather = 'fog';
    if (order === 'out' || order === 'home') {
      const to = order === 'home' ? s.king(0) : { x: 40, z: 0 };
      s.order(0, { t: 'move', ids: [u.id], x: to.x, z: to.z });
    }
    for (let i = 0; i < 6; i++) s.step();
    assert.equal(u.target === foe, order === 'idle' || order === 'out' || order === 'fog', order);
  }
});

test('fury breaks an enemy building and resumes the march without attacking friendly or neutral structures', () => {
  const s = new Siege(1, ['king'], ['even', 'even', 'even'], [0, 0, 1]);
  const u = s.add(0, 'knight', start);
  const own = s.add(0, 'farm', { ...start, z: -89 });
  const ally = s.add(1, 'mill', { ...start, z: -70 });
  const enemy = s.add(2, 'cottage', { ...start, x: -76, z: -73 });
  enemy.hp = 10;
  s.order(0, { t: 'stance', ids: [u.id], stance: 'fury' });
  s.order(0, { t: 'move', ids: [u.id], ...end });
  for (let i = 0; i < 145; i++) s.step();
  assert.ok(!enemy.alive);
  assert.ok(own.alive && ally.alive);
  assert.ok(Math.hypot(u.x - end.x, u.z - end.z) < 3);
});

test('fury prefers defenders, respects explicit targets and stops raiding when switched off', () => {
  const s = new Siege(1, ['king']), u = s.add(0, 'archer', start);
  const farm = s.add(1, 'farm', { ...start, x: -89 });
  s.add(1, 'trap', { ...start, x: -96 });
  const plan = s.add(1, 'tower', { ...start, x: -92 });
  plan.built = 0; // A hidden building order must never take priority over a visible farm.
  const ticks = () => { for (let i = 0; i < 3; i++) s.step(); };
  ticks();
  assert.equal(u.target?.id, undefined);
  s.order(0, { t: 'stance', ids: [u.id], stance: 'fury' });
  ticks();
  assert.equal(u.target?.id, farm.id);
  s.order(0, { t: 'stance', ids: [u.id], stance: 'hold' });
  ticks();
  assert.equal(u.target?.id, undefined);
  s.order(0, { t: 'stance', ids: [u.id], stance: 'fury' });
  ticks();
  const foe = s.add(1, 'knight', { ...start, x: -85 });
  ticks();
  assert.equal(u.target?.id, foe.id);
  const key = s.view(0).towers.find(t => t.kind === 'farm')!.key;
  s.order(0, { t: 'attack', ids: [u.id], target: key });
  ticks();
  assert.equal(u.target?.id, farm.id);
});

test('a furious archer on a wall raids only within reach and switches back to enemy troops', () => {
  const s = new Siege(5, ['king']);
  s.order(0, { t: 'wall', ids: [], ax: -144, az: -60, bx: -136, bz: -60 });
  const w = s.works(0)[0];
  w.built = 1;
  const u = s.add(0, 'archer', { x: -140, z: -70 });
  s.order(0, { t: 'man', ids: [u.id], id: w.id });
  const run = (ticks: number) => { for (let i = 0; i < ticks; i++) s.step(); };
  run(8 * CFG.tick);
  assert.ok(s.view(0).units.find(q => q.id === u.id)?.high);
  const farm = s.add(1, 'farm', { x: u.x, z: u.z + 14 });
  const tower = s.add(1, 'tower', { x: u.x + 27, z: u.z });
  tower.built = 0.4;
  s.order(0, { t: 'stance', ids: [u.id], stance: 'fury' });
  run(2 * CFG.tick);
  assert.equal(u.target?.id, farm.id);
  assert.ok(farm.hp < CFG.hp.farm);
  const foe = s.add(1, 'knight', { x: u.x - 12, z: u.z });
  run(4);
  assert.equal(u.target?.id, foe.id);
  assert.ok(s.view(0).units.find(q => q.id === u.id)?.high);
});

test('ready archers intercept a rider crossing the edge of range between tactical scans', () => {
  for (const wall of [false, true]) for (const stance of [null, 'hold', 'fury'] as const) {
    for (let offset = 0; offset < 12; offset++) {
      const s = new Siege(1, ['king']);
      const bow = s.add(0, 'archer', wall ? { x: -140, z: -70 } : start);
      if (wall) {
        s.order(0, { t: 'wall', ids: [], ax: -144, az: -60, bx: -136, bz: -60 });
        const section = s.works(0)[0];
        section.built = 1;
        s.order(0, { t: 'man', ids: [bow.id], id: section.id });
        for (let i = 0; i < 80; i++) s.step();
      }
      s.order(0, { t: 'stance', ids: [bow.id], stance });
      const z = bow.z + CFG.reach.archer + (wall ? CFG.siege.highReach : 0) - 0.05;
      const rider = s.add(1, 'rider', { x: bow.x - 24 - offset * 0.23, z });
      s.order(1, { t: 'move', ids: [rider.id], x: bow.x + 25, z });
      let hit = false;
      for (let i = 0; i < 60 && !hit; i++) {
        s.step();
        hit = s.view(0).events.some(e => e.e === 'hit' && e.kind === 'arrow' && e.side === 1 && Math.hypot(e.fx - bow.x, e.fz - bow.z) < 2);
      }
      assert.ok(hit, JSON.stringify({ wall, stance, offset }));
    }
  }
});

test('a bow reacquires after the player it was fighting leaves', () => {
  const s = new Siege(1, ['king'], ['even', 'even', 'even'], [0, 1, 2]);
  const bow = s.add(0, 'archer', start);
  const first = s.add(1, 'peasant', { x: start.x + 10, z: start.z });
  for (let i = 0; i < 12; i++) s.step();
  assert.equal(bow.target, first);
  s.defeat([1], 'left');
  const next = s.add(2, 'peasant', { x: bow.x + 10, z: bow.z }), hp = next.hp;
  for (let i = 0; i < 50; i++) s.step();
  assert.ok(next.hp < hp);
});
