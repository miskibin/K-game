import { Figure, shine } from '../world/figure.ts';
import { Pet, COATS } from '../world/dachshund.ts';
import { Bird } from '../world/birds.ts';
import { caught } from '../world/beasts.ts';
import { WILD, crowd } from '../world/crowd.ts';
import { rng } from '../world/geo.ts';
import { standY } from '../world/terrain.ts';
import { X, Z } from './plan.ts';
import type { Role } from '../../../shared/types.ts';

export function life(lots: { x: number; z: number; w: number; d: number; k: string }[]) {
  shine(false);
  const rand = rng(863),
    people: Figure[] = [];
  function person(x: number, z: number, role: Role, a: number, kind = 0, scale = 0.88) {
    const f = new Figure(0);
    f.role = role;
    f.own = true;
    f.kind = kind;
    f.root.scale.setScalar(scale);
    f.root.position.set(X + x, standY(X + x, Z + z) + 0.05, Z + z);
    f.heading = f.root.rotation.y = a;
    f.show();
    people.push(f);
    return f;
  }
  for (let k of [-1, 1]) {
    for (let i = 0; i < 6; i++) person(k * 10, -5 + i * 4.65, i % 3 ? 'spear' : 'knight', -k * 1.571);
    for (let i = 0; i < 4; i++) person(k * 3.1, 19.5 + i * 3.45, i % 2 ? 'knight' : 'spear', -k * 1.571);
    for (let i = 0; i < 4; i++) person(k * 3.35, -4 + i * 1.72, 'knight', -k * 1.57);
    for (let z of [35, 47, 114, 119]) person(k * 2.35, z, 'spear', 0);
  }
  person(0, -3.3, 'king', 0);
  // Leave the foreground of street-level views clear.
  const occupied = [
    [-77, -3],
    [-78.4, 44],
    [-75.7, 66],
    [-80, 119],
    [-5.8, 84.7],
    [0, 84],
  ];
  function neighbour(x: number, z: number) {
    if (occupied.some(([u, v], i) => Math.hypot(u - x, v - z) < (i < 6 ? 6 : 2.2))) return;
    if (lots.some((t) => t.k !== 'gate' && Math.abs(t.x - x) < t.w + 0.3 && Math.abs(t.z - z) < t.d + 0.3)) return;
    occupied.push([x, z]);
    const f = person(x, z, 'peasant', rand() * 6.28, Math.floor(rand() * 4), 0.7);
    if (z < 0) f.trade = 'axe';
    else if (rand() < 0.28) f.load = 'food';
    else f.trade = 'none';
  }
  for (const [x, z, n, d, a] of [
    [0, 70, 3, 7, 1],
    [-8, 82, 6, 6, 3],
    [8, 84, 6, 8, 2],
    [11, 103, 3, 1, 9],
    [-30, 84, 3, 1, 5],
    [32, 60, 4, 10, 1],
    [-76, -22, 3, 6, 1],
    [-93, -28, 3, 1, 5],
    [-76, 24, 3, 9, 1],
    [-76, 53, 4, 10, 1],
    [72, 22, 3, 10, 1],
    [0, 56, 3, 6, 1],
    [0, 108, 3, 6, 1],
    [-36, 97, 3, 9, 1],
    [64, 0, 3, 1, 6],
    [-51, 0, 3, 1, 7],
    [-58, 68, 4, 1, 13],
    [-76, 100, 3, 8, 1],
    [-84, 116, 3, 1, 9],
    [-45, 116, 3, 1, 8],
    [91, 40, 4, 1, 11],
    [12, 84, 3, 1, 6],
  ])
    for (let i = 0; i < n; i++) neighbour(x + (rand() * 2 - 1) * a, z + (rand() * 2 - 1) * d);
  const farmer = person(-75.7, 66, 'peasant', 0.98, 0, 1);
  farmer.load = 'food';
  farmer.look = 0.14;
  const shepherd = person(-78.4, 44, 'peasant', -0.55, 3, 1);
  shepherd.look = -0.25;
  shepherd.trade = 'fork';
  person(-77, -3, 'peasant', 0.74, 2, 1).trade = 'axe';
  const dog = new Pet(COATS[0], 1.3, '#377bce', { x: X - 5.8, z: Z + 84.7 });
  dog.root.position.y += 0.05;
  dog.face(0.93);
  dog.look = 0.36;
  dog.trick = 'sit';
  dog.show();
  for (let i = 0; i < 20; i++) {
    dog.update(0.05);
    for (const f of people) f.update(0.05);
  }
  function animal(kind: string, x: number, z: number, yaw: number, turn: number, scale = 1) {
    const a = caught(kind, {});
    a.root.position.set(X + x, standY(X + x, Z + z), Z + z);
    a.root.rotation.y = yaw;
    a.root.scale.setScalar(a.k.s * scale);
    a.head.rotation.set(-0.04, turn, 0);
    crowd.people.add({ root: a.root, side: WILD, tint: 0, plain: true, ring: null });
    return a;
  }
  const deer = animal('deer', -80.1, 119.3, -1.38, 0.72);
  const fox = animal('fox', 6.34, 42, -1.24, 1.07, 1.13);
  const sheep = animal('sheep', -80.1, 43, 0.77, -0.35);
  const flock = [
    [-22, 53, -19, 3],
    [-25, 51, -17, 1],
    [-29, 52, -20, 3],
    [16, 47, -21, 3],
    [20, 48, -18, 1],
    [24, 47, -18, 3],
    [28, 49, -18, 1],
    [26, 45, -15, 3],
  ].map(([x, y, z, k]) => {
    const f = new Bird(k, 1.52);
    f.show();
    f.fly(rand() * 0.2, 1);
    return { f, x, y, z };
  });
  let time = 0;
  return (dt: number) => {
    time += dt;
    for (const f of people) f.update(dt);
    dog.update(dt);
    deer.head.rotation.y = 0.72 + 0.23 * Math.sin(time * 0.78);
    fox.head.rotation.y = 0.88 + 0.22 * Math.cos(time * 1.1);
    sheep.head.rotation.x = 0.4 - 0.44 * Math.cos(time * 1.7);
    for (const { f, x, y, z } of flock) {
      const a = time * 0.18;
      f.root.position.set(X + x * Math.cos(a) - z * Math.sin(a), y + Math.sin(a * 4 + x), Z + x * Math.sin(a) + z * Math.cos(a));
      f.root.rotation.y = Math.atan2(-z, x) - a;
      f.fly(dt, 1);
    }
  };
}
