import assert from 'node:assert/strict';
import test from 'node:test';
import { CFG } from '../shared/config.ts';
import { dist } from '../shared/map.ts';
import { Siege } from '../shared/siege.ts';

const left = { x: -18, z: -90 }, right = { x: 18, z: -90 };

test('a repeated ground click preserves Fury and the original formation, a real redirect disengages', () => {
  const s = new Siege(1, ['king']);
  const men = Array.from({length: 12}, (_, i) => s.add(0, 'knight', { x: left.x - 2 * (i % 3), z: left.z + 2 * (i >> 2) }));
  const ids = men.map(u => u.id);
  s.add(1, 'spear', { x: -4, z: left.z });
  s.order(0, { t: 'stance', ids, stance: 'fury' });
  s.order(0, { t: 'move', ids, ...right });
  const goals = men.map(u => u.goal);
  for (let i = 0; i < 3; i++) s.step();
  assert.ok(men.some(u => u.target));
  s.order(0, { t: 'move', ids: ids.slice().reverse(), ...right, z: right.z + 0.5 });
  assert.ok(men.every((u, i) => !u.directMove && u.goal === goals[i]));
  assert.ok(men.some(u => u.target));
  s.order(0, { t: 'move', ids, x: -50, z: left.z });
  assert.ok(men.every(u => u.directMove && !u.target));
});

test('one marcher cannot disable Fury for fresh troops, and Stop breaks click repetition', () => {
  const s = new Siege(1, ['king']);
  const men = Array.from({length: 149}, (_, i) => s.add(0, 'knight', { x: left.x - 2 * (i % 12), z: left.z + 2 * ((i % 13) - 6) }));
  const ids = men.map(u => u.id);
  s.order(0, { t: 'stance', ids, stance: 'fury' });
  s.order(0, { t: 'move', ids: [ids[0]], ...right });
  s.order(0, { t: 'move', ids, ...right });
  assert.equal(men.filter(u => u.directMove).length, 1);
  s.order(0, { t: 'stop', ids });
  s.order(0, { t: 'move', ids, ...right });
  assert.ok(men.every(u => u.goal && !u.directMove && !u.haltUntil));
});

test('two soldiers passing in opposite directions both land one hit and keep their destination', () => {
  for (const role of ['knight', 'spear', 'templar', 'rider', 'archer'] as const) {
    const s = new Siege(2, ['king']);
    const a = s.add(0, role, left), b = s.add(1, role, right);
    const hp = a.hp;
    s.order(0, { t: 'move', ids: [a.id], ...right });
    s.order(1, { t: 'move', ids: [b.id], ...left });
    const ga = a.goal, gb = b.goal;
    for (let i = 0; i < 9 * CFG.tick; i++) {
      s.step();
      for (const u of [a, b]) {
        assert.ok(!u.target && u.mode !== 'fight', role);
        if (u.goal) assert.equal(u.goal, u === a ? ga : gb);
      }
    }
    assert.ok(a.hp < hp && b.hp < hp, role);
    assert.deepEqual([a.struckAt, b.struckAt], [undefined, undefined], role);
    if (role === 'knight') assert.equal(hp - a.hp, CFG.dmg.knight * CFG.siege.fray.passing);
    assert.deepEqual([a.blows, b.blows], [1, 1], role);
    assert.ok(dist(a, right) < 1 && dist(b, left) < 1, role);
  }
});

test('passing attacks respect teams, reach and cooldown, and leave the waypoint queue alone', () => {
  for (const mode of ['ally','wide','reloading','contact'] as const) {
    const s = new Siege(1, ['king'], ['even','even','even','even'], [0,0,1,1]);
    const a = s.add(0, 'knight', {x:-60,z:75});
    const b = s.add(mode === 'ally' ? 1 : 2, 'knight', {x:-30,z:75+(mode==='wide'?4:1)});
    if (mode === 'reloading') a.swing = 20;
    s.order(0, {t:'move', ids:[a.id], x:-33, z:75});
    s.order(0, {t:'move', ids:[a.id], x:-20, z:75, append:true});
    s.order(b.side, {t:'move', ids:[b.id], x:-60, z:b.z});
    for(let i=0;i<10*CFG.tick;i++)s.step();
    assert.equal(a.blows, mode==='contact'?1:0, mode);
    assert.ok(dist(a,{x:-20,z:75})<1,mode);
  }
});

test('a repeated click never cancels a subsequent attack, waypoint or formation order', () => {
  const s = new Siege(2, ['king']);
  const a = s.add(0, 'archer', left), ids = [a.id];
  s.add(1, 'knight', { x: 0, z: left.z });
  s.step(); s.step();
  const target = s.view(0).foes.find(f => f.role === 'knight')!.id;
  s.order(0, { t: 'move', ids, ...right });
  s.order(0, { t: 'attack', ids, target });
  assert.equal(a.target?.role, 'knight');
  s.order(0, { t: 'move', ids, ...right });
  assert.ok(a.goal && !a.target);
  s.order(0, { t: 'move', ids, ...right, formation: { angle: 1, files: 1 } });
  assert.equal(a.facing, 1);
  s.order(0, { t: 'move', ids, ...left, append: true });
  assert.equal(s.view(0).units.find(q => q.id === a.id)?.route?.length, 1);
});

test('indexed and small battles resolve the same shoves in the same order', () => {
  class Field extends Siege { separateRanks() { this.spread(); } }
  function field(large: boolean) {
    const s = new Field(7, ['king']);
    const men = Array.from({ length: 127 }, (_, i) => {
      const u = s.add(i % 2 ? 0 : 1, i % 3 ? 'knight' : 'rider', {
        x: -8 + (i % 11) * 1.33, z: -98 + Math.floor(i / 11) * 1.6,
      });
      if (i % 4 === 0) u.mode = 'fight';
      return u;
    });
    // These distant troops only push the second field over the indexing threshold.
    if (large) for (let i = 0; i < 80; i++) s.add(0, 'knight', { x: -80 + i % 10, z: 40 + Math.floor(i / 10) });
    return { s, men };
  }
  const a = field(false), b = field(true);
  for (let tick = 0; tick < 25; tick++) {
    a.s.separateRanks(); b.s.separateRanks();
    assert.deepEqual(a.men.map(u => [u.x, u.z]), b.men.map(u => [u.x, u.z]));
  }
});
