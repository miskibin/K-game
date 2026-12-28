import type { Bridge } from '../../../shared/map.ts';
import { type Geo, rng } from './geo.ts';

const ashlar = '#aa9981', coping = '#d5c3a2', copper = '#38766e', bronze = '#765338';

/** The old city's eight-pointed star, set flush with the road. */
function mosaic(g: Geo) {
  const point = (i: number, r: number) => [r * Math.sin(i * Math.PI / 8), 1.512, r * Math.cos(i * Math.PI / 8)];
  const radius = (i: number) => i % 2 ? .54 : i % 4 ? 1.05 : 1.4;
  for (let i = 0; i < 16; i++) {
    const a = radius(i), b = radius(i + 1);
    g.tri(point(0, 0), point(i, a), point(i + 1, b), i % 2 ? '#c09450' : '#f1cc7d');
    g.quad(point(i, a), point(i, 1.5), point(i + 1, 1.5), point(i + 1, b), i % 2 ? '#3d6365' : '#3b5557');
    g.quad(point(i, 1.5), point(i, 1.62), point(i + 1, 1.62), point(i + 1, 1.5), '#b48a51');
  }
}

function lantern(g: Geo) {
  g.box(1.05, 2.8, 1.05, ashlar, 0, -.4, 0);
  g.box(1.2, .18, 1.2, coping, 0, 1.02, 0);
  g.cyl(.35, .58, .34, 8, '#807262', 0, 1.28, 0);
  g.cyl(.32, .25, .48, 6, bronze, 0, 1.64, 0);
  g.cyl(.48, .46, .12, 6, '#ac7c39', 0, 1.9, 0);
  g.shine(() => g.band(.38, .78, 6, '#ffb344', 0, 2.34, 0));
  for (let i = 0; i < 6; i++) g.at(0, 0, 0, i * Math.PI / 3, () => g.box(.065, .8, .065, bronze, 0, 2.34, .38));
  g.cyl(.52, .45, .13, 6, bronze, 0, 2.76, 0);
  g.cyl(.23, .62, .39, 6, copper, 0, 3.01, 0);
  g.cone(.26, .48, 6, '#499485', 0, 3.43, 0);
  g.ball(.12, '#eab95a', 0, 3.68, 0);
}

/** Masonry follows the same parabola as standY. The parapets sit outside the walkable strip. */
export function lakeBridge(g: Geo, b: Bridge): void {
  const h = b.len / 2 + .4, edge = b.w / 2 + .58, deck = (z: number) => 1.5 - 1.15 * (z / h) ** 2;
  const r = rng(3546 + Math.round(13 * b.len + b.x + b.z));
  const pier = h * .41;
  // Three elliptic vaults. Their dark undersides share the inner curve with the pale wedge stones.
  for (const [left, right, count] of [[-h, -pier, 9], [-pier, pier, 13], [pier, h, 9]]) {
    const mid = (right + left) / 2, span = (right - left) / 2;
    const curve = (i: number, outer: boolean) => {
      const t = Math.PI * i / count, z = mid - (span - (outer ? 0 : .49)) * Math.cos(t);
      return { z, y: -1.65 + (deck(z) + (outer ? 1.34 : .88)) * Math.sin(t) };
    };
    for (let i = 0; i < count; i++) {
      const a = curve(i, false), c = curve(i + 1, false), p = curve(i, true), q = curve(i + 1, true);
      g.quad([-edge, a.y, a.z], [edge, a.y, a.z], [edge, c.y, c.z], [-edge, c.y, c.z], '#6b6159');
      for (const side of [-1, 1]) {
        const x = edge * side, key = i === (count - 1) / 2;
        const u = [x, a.y, a.z], v = [x, p.y, p.z], w = [x, q.y, q.z], t = [x, c.y, c.z];
        const vp = [x, deck(p.z) - .04, p.z], wq = [x, deck(q.z) - .04, q.z];
        const shade = key ? '#e5c992' : i % 2 ? '#cbb89c' : '#b5a389';
        if (side > 0) { g.quad(u, v, w, t, shade); g.quad(v, vp, wq, w, '#958675'); }
        else { g.quad(t, w, v, u, shade); g.quad(w, wq, vp, v, '#958675'); }
      }
    }
  }
  for (const s of [-1, 1]) {
    const z = s * pier;
    g.box(edge * 2 - .02, 2.32, 1.08, '#78716c', 0, -.62, z);
    g.box(edge * 2 - .02, 1.97, 1.1, '#857864', 0, -.66, s * (h - .55));
    // A dressed threshold buries the exposed edge of the paving in the bank.
    g.box(edge * 2 - .18, .4, .27, '#97846f', 0, -.064, s * (h + .045), [.26 * s, 0, 0]);
    for (const side of [-1, 1]) {
      const x = side * edge;
      g.at(x, deck(z), z, 0, () => {
        g.cyl(.83, 1.12, 3.36, 8, '#8a8076', 0, -1.88);
        g.cyl(.93, .95, .25, 8, coping, 0, -.21);
        g.box(.78, 1.05, .86, ashlar, 0, .37);
        g.box(.92, .17, 1.02, coping, 0, .95);
        g.cyl(.27, .47, .32, 8, copper, 0, 1.19);
        g.ball(.21, '#cb9847', 0, 1.48, 0);
      });
      const end = s * (h - .61);
      g.at(x, deck(end), end, 0, () => lantern(g));
    }
  }
  // Stagger the road stones. Only their tops are visible, with mortar in the gaps.
  const n = Math.round(h / .45);
  for (let i = 0; i < n; i++) {
    const a = h * (2 * i / n - 1), c = h * (2 * (i + 1) / n - 1);
    const slab = (x0: number, x1: number, color: string, off: number, gap: number) => {
      const u = a + gap, v = c - gap;
      g.quad([x0, deck(u) + off, u], [x0, deck(v) + off, v], [x1, deck(v) + off, v], [x1, deck(u) + off, u], color, .9 + r() * .18);
    };
    slab(-edge, edge, '#847464', -.05, 0);
    for (let x = -edge; x < edge; ) {
      const next = Math.min(edge, x + 1.16 + r() * .74);
      if (next - x > .04) slab(x + .018, next - .018, '#baa78c', 0, .018);
      x = next;
    }
    // A continuous low wall and its lighter coping, joined flush at each seam.
    for (const side of [-1, 1]) {
      const x = side * (edge - .15), point = (z: number, dx: number, dy: number) => [x + dx, deck(z) + dy, z];
      for (const dir of [-1, 1]) {
        const u = dir > 0 ? a : c, v = dir > 0 ? c : a, dx = dir * .32, lip = dir * .38;
        g.quad(point(u, dx, -.14), point(u, dx, .63), point(v, dx, .63), point(v, dx, -.14), ashlar, .86 + .24 * r());
        g.quad(point(u, lip, .63), point(u, lip, .81), point(v, lip, .81), point(v, lip, .63), coping);
        g.quad(point(u, dx, .63), point(u, lip, .63), point(v, lip, .63), point(v, dx, .63), '#887666');
      }
      g.quad(point(a, -.38, .81), point(c, -.38, .81), point(c, .38, .81), point(a, .38, .81), coping, .88 + .18 * r());
      if (i === 0 || i === n - 1) {
        const z = i === 0 ? a : c, dx = i === 0 ? .38 : -.38;
        g.quad(point(z, -dx, -.14), point(z, -dx, .81), point(z, dx, .81), point(z, dx, -.14), ashlar);
      }
    }
  }
  mosaic(g);
  // Tapered sprays, shaded underneath. Keep the hanging leaves against the stone.
  const russet = ['#942e25', '#bf4921', '#ce6321', '#ce9530'];
  for (const s of [-1, 1]) for (const sign of [-1, 1]) {
    const centre = sign * (pier + 1.95 + r() * 1.1);
    for (let i = -3; i <= 3; i++) {
      const z = centre + i * .29, leaves = Math.floor(4.5 + r() * 3 - Math.abs(i) * 1.22);
      if (i % 2 === 0) g.lump(.28 + .11 * r(), russet[2 + Math.floor(2 * r())], s * (edge + .04), deck(z) + .815, z, .24, 0, .62);
      for (let j = 0; j < leaves; j++) {
        const size = .26 + .1 * r() - .02 * j, u = z + .2 * r(), y = deck(u) + .81 - j * .22 + .12 * (r() - .5);
        const x = s * (edge + (j < 4 ? .17 : .04) + .05 * r()), shade = russet[Math.floor(r() * 2 + (j ? 0 : 2))];
        const tip = [x, y - size, u + .18 * (r() - .5)], top = [x, y + size * .72, u], bud = [x + s * size * .8, y, u];
        const left = [x - s * .13, y, u - size * s], right = [x - s * .13, y, u + size * s];
        g.tri(bud, top, right, shade, 1.15);
        g.tri(bud, right, tip, shade, .78);
        g.tri(bud, tip, left, shade, .67);
        g.tri(bud, left, top, shade, .98);
      }
    }
  }
}
