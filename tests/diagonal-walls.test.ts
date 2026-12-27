import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CFG } from '../shared/config.ts';
import { dist } from '../shared/map.ts';
import { clear } from '../shared/path.ts';
import { Siege, TOWN, clash, course, gap, sameSpan, snap } from '../shared/siege.ts';
import { maxHp } from '../shared/sim.ts';
import { parse } from '../shared/validate.ts';

class Yard extends Siege {
  constructor() {
    super(5, ['king']);
    this.stock[0].wood = this.stock[0].stone = 1000;
  }
  wall(ax: number, az: number, bx: number, bz: number) {
    this.order(0, { t: 'wall', ids: [], ax, az, bx, bz, diagonal: true });
  }
  finish() {
    for (const w of this.works(0)) { w.built = 1; w.hp = maxHp(w); }
    this.refence();
  }
  clearGate(side: 0 | 1) {
    return clear({ x: -98, z: -74 }, { x: -116, z: -92 }, this.fence, this.bits[side]);
  }
  run(sec: number) { for (let i = 0; i < sec * CFG.tick; i++) this.step(); }
}

test('wall orders preserve the bend option over the wire and the preview reaches every octant', () => {
  const o = { t: 'wall', ids: [], ax: 0, az: 0, bx: 8, bz: 12, diagonal: true };
  const msg = { m: 'order', o };
  assert.deepEqual(parse(JSON.stringify(msg)), msg);
  assert.equal(parse(JSON.stringify({ m: 'order', o: { ...o, diagonal: 'no' } })), null);
  const a = { x: 0, z: 0 };
  assert.equal(course(a, { x: 8, z: 12 }).length, 5);
  for (const x of [-1, 1]) for (const z of [-1, 1]) for (const wide of [true, false]) {
    const b = { x: x * (wide ? 12 : 8), z: z * (wide ? 8 : 12) };
    const pieces = course(a, b, true);
    assert.equal(pieces.length, 3);
    assert.equal(pieces[0].rot, wide ? Math.PI / 2 : 0);
    assert.equal(pieces[1].rot, x * z * Math.PI / 4);
    assert.deepEqual(pieces[2], { x: b.x - x * 2, z: b.z - z * 2, kind: 'wall', rot: x * z * Math.PI / 4 });
  }
});

test('diagonal plots use the actual timber, including the ends, and reject a crossing', () => {
  const [w] = course({ x: 0, z: 0 }, { x: 4, z: 4 }, true);
  const [cross] = course({ x: 4, z: 0 }, { x: 0, z: 4 }, true);
  assert.equal(gap(w, { x: 4, z: 4 }), 0);
  assert.ok(gap(w, { x: 4, z: 0 }) > 2);
  assert.ok(!sameSpan(w, cross) && clash(w, cross));
  assert.ok(sameSpan(w, { ...w, rot: 0.79 }));
  assert.ok(clash(w, snap('cottage', { x: 4, z: 4 })));
  assert.ok(!clash(w, snap('cottage', { x: 4, z: -4 })));
  assert.ok(!clash(w, snap('tower', { x: 4, z: 4 })));
});

test('a diamond holds a knight inside until a diagonal gate opens a route only for friends', () => {
  const s = new Yard();
  s.wall(-112, -76, -96, -92); s.wall(-96, -92, -80, -76);
  s.wall(-80, -76, -96, -60); s.wall(-96, -60, -112, -76);
  s.wall(-96, -92, -112, -76);
  assert.equal(s.works(0).length, 16);
  assert.equal(s.stock[0].wood, 1000 - 16 * CFG.siege.cost.wall.wood);
  s.finish();
  assert.ok(!s.clearGate(0) && !s.clearGate(1));
  const knight = s.add(0, 'knight', { x: -96, z: -76 }), goal = { x: -114, z: -94 };
  const move = () => s.order(0, { t: 'move', ids: [knight.id], ...goal });
  move(); s.run(10);
  assert.ok(Math.abs(knight.x + 96) + Math.abs(knight.z + 76) < 16);
  s.order(0, { t: 'build', what: 'gate', ids: [], x: -106, z: -82 });
  s.finish();
  assert.equal(s.works(0).length, 16);
  assert.equal(s.works(0).find(w => w.role === 'gate')?.rot, -Math.PI / 4);
  assert.ok(s.clearGate(0) && !s.clearGate(1));
  move(); s.run(10);
  assert.ok(dist(knight, goal) < 2);
});

test('archers and stone upgrades follow shared endpoints, skipping the parallel wall', () => {
  const s = new Yard();
  s.wall(-112, -80, -96, -68);
  assert.equal(s.stock[0].wood, 1000 - 4 * 4, 'one straight span and three diagonals at four wood each');
  s.wall(-108, -76, -96, -64);
  s.finish();
  const walls = s.works(0);
  assert.equal(walls.length, 7);
  const archer = s.add(0, 'archer', { x: -110, z: -86 });
  const man = (id: number) => s.order(0, { t: 'man', ids: [archer.id], id });
  man(walls[0].id); s.run(6);
  assert.ok(s.view(0).units.find(q => q.id === archer.id)?.high);
  man(walls[3].id);
  for (let i = 0; i < 7; i++) { s.run(1); assert.ok(s.view(0).units.find(q => q.id === archer.id)?.high); }
  assert.ok(dist(archer, walls[3]) < 2);
  s.order(0, { t: 'upgrade', id: walls[0].id });
  assert.deepEqual(walls.map(q => q.up > 0), [true, true, true, true, false, false, false]);
});

test('builders complete a mixed front and a diagonal gate from the castle side', () => {
  const s = new Yard();
  s.stock[0].food = 500;
  for (let i = 0; i < 5; i++) s.add(0, 'peasant', { x: -126, z: -85 + i }).folk = TOWN;
  s.wall(-124, -64, -104, -84);
  s.wall(-104, -84, -104, -108);
  s.wall(-104, -108, -124, -128);
  s.order(0, { t: 'build', ids: [], what: 'gate', x: -114, z: -74 });
  s.run(50);
  const front = s.works(0);
  assert.equal(front.length, 16);
  assert.ok(front.every(w => w.built === 1));
  assert.equal(front.find(w => w.role === 'gate')?.rot, -Math.PI / 4);
  for (const u of s.units) if (u.side === 0 && u.folk === TOWN) {
    assert.ok(u.x < -104 && u.x + u.z < -188 && u.x - u.z < 4);
  }
});
