import type { P, Side } from '../../../shared/types.ts';
import { onPlot, quarter, type Thing } from '../../../shared/siege.ts';
import { Figure, type Task } from './figure.ts';
import type { Piece } from './fort.ts';
import { height } from './terrain.ts';

/** Where the recruits stand in the yard, seen from the middle of the building, and what each of them practises. */
const POSTS: { x: number; z: number; face: number; tasks: Task[]; mark: number; order: number; retreat: number }[] = [
  { x: -1.38, z: 1.7, face: -Math.PI / 2, tasks: ['drill', 'slash'], mark: 1, order: 2, retreat: 3.45 },
  { x: -1.38, z: 5.5, face: -Math.PI / 2, tasks: ['slash', 'drill'], mark: 2, order: 0, retreat: 4.15 },
  { x: 4, z: 6.5, face: Math.PI, tasks: ['shoot'], mark: 3, order: 1, retreat: 4.4 },
  { x: .55, z: 1.95, face: 0, tasks: ['slash','drill'], mark: 0, order: 4, retreat: 6.6 },
  { x: .55, z: 5.25, face: Math.PI, tasks: ['drill','slash'], mark: 0, order: 3, retreat: 5.2 },
];
const DOOR = { x: 0, z: -0.4 };
interface Recruit { fig: Figure; x: number; z: number; t: number; wait: number }

/**
 * Recruits in the yard of the barracks. They are scenery: nobody can order, count or hurt them, and there are always as many
 * of them, so a rival learns nothing about the army. They stay
 * in the picture at every zoom, like everybody else: fading them out in dots looked like a fault. When fighting comes close they run inside.
 */
export class Drill {
  private men: Recruit[]; private side: Side; private at: Thing; private home: Piece;
  readonly extended: boolean;
  constructor(home: Piece, side: Side, at: Thing & {level?:number}, onHit: (task: Task, p: P) => void) {
    this.side = side; this.at = at; this.home = home;
    this.extended=!!at.level;
    this.men = POSTS.slice(0,this.extended?5:3).map((q, i) => {
      const fig = new Figure(this.side); fig.recruit = true; fig.role = 'peasant'; fig.own = true; fig.masked = false; fig.kind = i * 2 % 4; fig.trade = i === 2 ? 'arrow' : 'sword'; fig.bow = i === 2;
      // The sound and straw burst belong at the point of contact, including on rotated plots.
      const hit = !q.mark ? onPlot(at, .55, 3.6) : onPlot(at, q.mark === 3 ? q.x : -3.63, q.z);
      fig.onBeat = (t) => { if (q.mark) home.stroke(t, q.mark); onHit(t, hit); };
      fig.root.visible = false; fig.show();
      return { fig, x: DOOR.x, z: DOOR.z, t: i * 5.3, wait: q.order * .66 };
    });
  }
  /** `keen`: soldiers are being trained right now, so nobody rests. */
  update(dt: number, view: { x: number; z: number; d: number }, danger: boolean, keen: boolean) {
    const seen = Math.hypot(this.at.x - view.x, this.at.z - view.z) < 40 + view.d * 0.9;
    this.men.forEach((m, i) => {
      const q = POSTS[i], f = m.fig;
      // Let the back row clear the doorway first, also after a retreat.
      if (!danger && m.wait > 0) { m.wait -= dt; f.root.visible = false; return; }
      const to = danger ? DOOR : q, dx = to.x - m.x, dz = to.z - m.z, d = Math.hypot(dx, dz), sp = d > 0.08 ? (danger ? q.retreat : Math.min(2.4, d * 4 + 0.4)) : 0, step = Math.min(d, sp * dt);
      if (danger && d - step < .3) {
        m.x = DOOR.x; m.z = DOOR.z; m.wait = q.order * .66; f.root.visible = false; return;
      }
      m.t += dt; if (d > 0.08) { m.x += (dx / d) * step; m.z += (dz / d) * step; f.heading = Math.atan2(dx, dz); } else { m.x = q.x; m.z = q.z; f.heading = q.face; }
      // Fifteen seconds of work, then a short breath: a hand to the forehead, a look around.
      const rest = !keen && m.t % 21 > 15, set = q.tasks[Math.floor(m.t / 5) % q.tasks.length];
      f.moving = sp; f.mode = 'idle'; f.task = sp || danger || rest ? null : set; f.heading += quarter(this.at) * Math.PI / 2; f.root.visible = seen; if (!f.root.visible) return;
      const { x, z } = onPlot(this.at, m.x, m.z); f.root.position.set(x, Math.max(height(x, z), this.home.root.position.y + 0.14), z); f.plain = true; f.update(dt);
    });
  }
  dispose() { for (const m of this.men) m.fig.hide(); }
}
