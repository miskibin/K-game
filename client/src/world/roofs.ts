import { C, Geo, rng } from './geo.ts';

type Ring = number[][];
const lerp = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);

// Cut each course into staggered tiles. Share a dark exposed lip across the
// whole course, and keep the side's paint token on every face for live reskins.
export function shingles(g: Geo, color: string, rings: Ring[], closed = true, width = 0.6, lift = 0.088) {
  const rand = rng(961);
  for (let row = 0; row < rings.length - 1; row++) {
    const lo = rings[row],
      hi = rings[row + 1],
      t = row / (rings.length - 1);
    const shade = (0.69 + 0.5 * t) * (row % 2 ? 1.025 : 0.975);
    for (let i = 0; i < lo.length - (closed ? 0 : 1); i++) {
      const j = (i + 1) % lo.length;
      const a = lo[i].slice(),
        b = lo[j].slice();
      a[1] += lift;
      b[1] += lift;
      g.quad(lo[i], lo[j], b, a, color, 0.43);
      const n = Math.max(1, Math.round(Math.hypot(a[0] - b[0], a[2] - b[2]) / width));
      let left = a,
        top = hi[i];
      for (let k = row % 2 && n > 1 ? 0.5 : 1; k < n + 1; k++) {
        const end = Math.min(k, n) / n,
          cut = end - 0.066 / n;
        const p = lerp(a, b, cut),
          q = lerp(hi[i], hi[j], cut);
        // Shade each lap towards the course above. Work in vertex colours
        // so the same relief survives a live change of the heraldry.
        const start = g.pos.length;
        g.quad(left, p, q, top, color, shade * (0.94 + 0.28 * rand()));
        g.underLedge(start, q[1], q[1] - p[1], .38);
        left = lerp(a, b, end);
        top = lerp(hi[i], hi[j], end);
        g.quad(p, left, top, q, color, 0.37 * shade);
      }
    }
  }
}

export function keepSpire(g: Geo, y: number, r: number, h: number, color: string) {
  const rows = Math.ceil(h / 0.58);
  const rings = Array.from({ length: rows + 1 }, (_, k) => {
    const t = k / rows,
      q = r * (1 - t) * (1 + 0.16 * (1 - t) ** 3) + 0.03;
    return Array.from({ length: 10 }, (_, i) => [Math.sin((i * Math.PI) / 5) * q, y + h * t, Math.cos((i * Math.PI) / 5) * q]);
  });
  shingles(g, color, rings);
  const e = r * 1.16 + 0.03;
  g.cyl(e, e - 0.05, 0.12, 10, C.timberDark, 0, y - 0.06);
  g.cyl(e + 0.01, e + 0.01, 0.055, 10, C.gold, 0, y + 0.016);
  g.cone(0.26, 0.72, 10, C.gold, 0, y + h - 0.07);
  g.ball(0.145, C.gold, 0, y + h + 0.26, 0, 1);
  g.cone(0.075, 0.52, 6, '#f0cb70', 0, y + h + 0.56);
}

export function keepHip(g: Geo, glass: Geo, color: string) {
  const rings = Array.from({ length: 11 }, (_, k) => {
    const t = k / 10,
      z = 4 * (1 - t) + 0.05,
      x = z + 1.1,
      y = 7.7 + 4.4 * t - 0.5 * (1 - t) ** 3;
    return [
      [-x, y, z],
      [x, y, z],
      [x, y, -z],
      [-x, y, -z],
    ];
  });
  shingles(g, color, rings);
  const e = rings[0];
  g.quad(e[3], e[2], e[1], e[0], C.timberDark);
  for (let i = 0; i < 4; i++)
    g.loft(
      rings.map((row) => [row[i][0], row[i][1] + 0.085, row[i][2], 0.113]),
      6,
      '#484554'
    );
  g.box(2.6, 0.24, 0.31, C.gold, 0, 12.19);
  for (const s of [-1, 1]) {
    g.ball(0.22, C.gold, s * 1.1, 12.34, 0, 1);
    g.cone(0.1, 0.68, 5, '#f0cb70', s * 1.1, 12.8);
    // Paired attic windows over the gate, set into the slope.
    const x = s * 1.81;
    g.at(x, 8.17, 3.38, 0, () => {
      g.box(1.34, 1.15, 1.18, C.timberDark, 0, 0.49, -0.59);
      g.tri([-0.68, 1, 0], [0.68, 1, 0], [0, 1.76, 0], C.timber);
      g.box(1.54, 0.15, 0.32, C.stoneLight, 0, 0.02, 0);
      g.box(0.09, 0.89, 0.16, C.timberDark, 0, 0.55, 0.09);
      for (const k of [-1, 1]) {
        g.box(1.27, 0.16, 2.1, color, k * 0.41, 1.39, -0.88, [0, 0, -k * 0.75]);
        g.box(1.36, 0.135, 0.15, C.gold, k * 0.41, 1.39, 0.19, [0, 0, -k * 0.75]);
      }
    });
    glass.window(x, 8.7, 3.41);
    glass.box(0.84, 0.78, 0.08, C.glow, x, 8.7, 3.41);
  }
}
