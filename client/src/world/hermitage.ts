import * as THREE from 'three';
import { Geo, facadeMat, lights, rng } from './geo.ts';
import { door, gable } from './parts.ts';

const cream = '#e9d1a9', wall = '#c9b396', stone = '#a08f80', shadow = '#574547';
const copper = '#33877e', seam = '#205259', gilt = '#ebb24a', red = ['#b0432c', '#b95333', '#c66036', '#a6412d'];
const right = Math.PI / 2;

/** Five vaults take the weight of the terrace over the hollow between two peaks. */
function terrace(g: Geo) {
  const rand = rng(514);
  g.box(20.3, 12, 10.1, stone, 0, -.45, -1.05);
  for (let x = -10; x <= 10; x += 4) g.box(1.05, 11.6, .75, '#968474', x, -.47, -6.03);
  g.box(20.7, .56, 13.2, wall, 0, 5.57);
  g.box(20.94, .18, 13.46, cream, 0, 5.85);
  for (let x = -10; x <= 10; x += 4) {
    g.box(1.02, 10.1, 2.8, stone, x, -1.96, 5.02);
    g.box(1.31, .33, 2.96, wall, x, 2.99, 5.02);
    g.box(1.42, 8.25, 3.2, '#837675', x, -3.42, 5.08);
    g.box(1.55, .28, 3.4, wall, x, .72, 5.08);
    for (let j = 0; j < 5; j++) g.box(.83, .39, .36, j % 2 ? wall : '#bba790', x, 1.07 + j * .4, 6.35);
    // Stagger the joints of the pilings as they disappear down into the rock.
    for (let j = 0; j < 7; j++) g.box(1.46 + .08 * (j % 2), .73, 1.28, j % 2 ? '#9a8680' : '#90837c', x, .18 - .75 * j, 6.12);
    if (x === 10) break;
    const edge = (i: number, inner: boolean, z: number) => {
      const t = Math.PI * i / 9;
      return [x + 2 - Math.cos(t) * (inner ? 1.5 : 2), 3.08 + Math.sin(t) * (inner ? 1.71 : 2.25), z];
    };
    for (let j = 0; j < 9; j++) {
      const a = edge(j, true, 6.47), b = edge(j + 1, true, 6.47), c = edge(j + 1, false, 6.47), d = edge(j, false, 6.47);
      g.quad(a, b, c, d, j === 4 ? cream : j % 2 ? '#c1ab90' : wall);
      g.quad(d, c, [c[0], 5.37, c[2]], [d[0], 5.37, d[2]], stone);
      g.quad(a, edge(j, true, 3.96), edge(j + 1, true, 3.96), b, shadow);
    }
    g.box(2.98, 9.6, .18, '#73605a', x + 2, .11, 4.07);
    g.box(.4, 1.18, .16, '#362e32', x + 2, 2.26, 4.23);
  }
  for (const s of [-1, 1]) {
    for (const z of [-5, -1.2, 2.6]) g.box(.76, 11.6, 1.1, '#948071', 10.08 * s, -.47, z);
    g.box(.36, .86, 13.2, stone, s * 10.19, 6.23);
    g.box(.49, .16, 13.48, cream, s * 10.19, 6.69);
    g.box(20.66, .7, .42, wall, 0, 6.22, 6.42 * s);
    g.box(20.87, .18, .62, '#d6bd98', 0, 6.66, 6.42 * s);
  }
  for (let x = -10; x <= 10; x += 2) {
    g.box(.52, 1.08, .68, stone, x, 6.43, 6.47);
    g.box(.66, .16, .79, cream, x, 7, 6.47);
    if (x % 4 === 0 || x === 2) continue;
    const vine = x < -5 || x === 6 ? '#b54f2a' : '#799338';
    for (let j = 0; j < 3; j++) {
      const n = Math.round(3 + 6 * rand());
      for (let k = 0; k < n; k++) {
        const d = .38 - .21 * k / n;
        g.ball(d, k % 3 ? vine : '#a08637', x + .42 * (j - 1) + rand() * .24, 6.86 - k * .28, 6.77 - k * .028, 0, .89, .14);
      }
    }
  }
  g.ground(.57, 8, -2);
}

/** An eight-pointed star on a split-tailed, ochre-edged cloth. */
function banner(g: Geo) {
  g.cyl(.084, .084, 2.03, 6, gilt, 0, 0, 0, [0, 0, right]);
  for (const s of [-1, 1]) {
    g.ball(.14, gilt, s * 1.01, 0, 0);
    g.box(.077, 2.82, .09, gilt, .69 * s, -1.41, 0);
  }
  g.box(1.33, 2.43, .06, '#882534', 0, -1.21);
  g.tri([-.66, -2.96, 0], [0, -2.39, 0], [-.66, -2.39, 0], '#882534');
  g.tri([.66, -2.96, 0], [.66, -2.39, 0], [0, -2.39, 0], '#882534');
  const star = (i: number) => {
    const d = i % 2 ? .18 : i % 4 ? .35 : .55, a = i * Math.PI / 8;
    return [d * Math.cos(a), -1.24 + d * Math.sin(a), .055];
  };
  for (let i = 0; i < 16; i++) g.tri([0, -1.24, .055], star(i), star(i + 1), i % 2 ? '#fff1bf' : gilt);
}

function spire(g: Geo, size: number, height: number) {
  const path = [[0, 1], [.09, .78], [.22, .61], [.32, .61], [.44, .45], [.79, .17], [1, .035]];
  for (let i = 1; i < path.length; i++) {
    const [y, r] = path[i - 1], [top, end] = path[i];
    g.cyl(size * end, size * r, height * (top - y), 8, i === 3 ? seam : copper, 0, height * (top + y) / 2, 0, [0, Math.PI / 8, 0]);
    if (i === 1 || i === 4) g.band(size * r + .02, .16, 8, i === 1 ? seam : gilt, 0, height * y, 0, [0, Math.PI / 8, 0]);
  }
  g.ball(.28, gilt, 0, height);
  g.cone(.125, .98, 6, gilt, 0, height + .6);
}

/** The rose is a wheel of amber and aquamarine glass set into the gable. */
function rose(g: Geo, glass: Geo) {
  g.cyl(1.72, 1.72, .24, 24, cream, 0, 0, .09, [right, 0, 0]);
  g.cyl(1.51, 1.51, .12, 24, shadow, 0, 0, .25, [right, 0, 0]);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, pt = (r: number, off: number) => [r * Math.cos(a + off), r * Math.sin(a + off), .335];
    glass.quad(pt(.32, 0), pt(.94, -.208), pt(1.42, 0), pt(.94, .208), i % 2 ? '#ffb34e' : '#58d5d0');
  }
  glass.cyl(.29, .29, .05, 12, '#ffc864', 0, 0, .34, [right, 0, 0]);
}

/** One local model for the gallery and the match. The foundations continue below the gallery floor. */
export function abbey(): THREE.Group {
  const g = new Geo(621), glass = new Geo(635), rand = rng(631);
  const at = (x: number, y: number, z: number, yaw: number, fn: () => void) => g.at(x, y, z, yaw, () => glass.at(x, y, z, yaw, fn));
  const window = (x: number, y: number, z: number, h: number, w = .72) => {
    g.box(w + .22, h + .22, .12, shadow, x, y, z + .04);
    glass.box(w, h, .09, '#ffb950', x, y, z + .112);
    g.box(.097, h + .13, .09, shadow, x, y, z + .16);
    g.box(w + .08, .096, .09, shadow, x, y + h * .12, z + .16);
    g.box(w + .45, .16, .39, cream, x, y - h / 2 - .09, z + .1);
  };
  const hall = (w: number, d: number, h: number, rise: number) => {
    g.box(w * 2, h, d * 2, wall, 0, h / 2);
    for (const s of [-1, 1]) g.at(0, 0, 0, s < 0 ? Math.PI : 0, () => {
      // Close the gable up to the underside of the overhanging tiles.
      g.tri([-w - .66, h, d], [w + .66, h, d], [0, h + rise + .07, d], wall);
      const eave = w + .75;
      g.quad([eave, h - .46, d + .6], [eave, h - .46, -d - .6], [0, h + rise + .005, -d - .6], [0, h + rise + .005, d + .6], '#643426');
      g.box(w * 2 + .32, .27, .33, cream, 0, h - .19, d);
      for (const x of [-w, w]) g.box(.45, h, .44, cream, x, h / 2, d);
    });
    g.at(0, 0, 0, right, () => gable(g, rand, d, w, h, rise, red, false, 0, Math.ceil(d * 2)));
  };

  terrace(g);
  // Long nave. The steps land on the little walled walk overlooking the valley.
  at(.16, 5.89, -.84, 0, () => {
    hall(3.2, 4.74, 8.49, 5.54);
    for (const s of [-1, 1]) at(0, 0, 0, s * right, () => {
      for (const x of [-3.23, -1.09, 1.09, 3.23]) window(x, 6.42, 3.2, 2.22, .87);
    });
    for (const s of [-1, 1]) at(0, 0, 0, s < 0 ? Math.PI : 0, () => {
      at(0, 6.03, 4.74, 0, () => rose(g, glass));
      for (const x of [-2.46, 2.46]) {
        g.box(.52, 6.94, .78, stone, x, 3.47, 4.96);
        g.box(.64, .35, 1.03, cream, x, 6.98, 4.96);
        g.cone(.53, 1.57, 4, copper, x, 7.92, 4.96, [0, right / 2, 0]);
        g.ball(.115, gilt, x, 8.7, 4.96);
      }
      window(0, 10.05, 4.74, 1.89, .78);
    });
    g.box(2.07, 2.61, .09, shadow, 0, 1.93, 4.74);
    g.at(0, .63, 4.74, 0, () => door(g, 2.1, 3.24, '#733423', cream));
    for (let i = 0; i < 3; i++) g.box(3.57 - i * .24, .21, 1.34 - i * .36, i % 2 ? stone : wall, 0, .11 + i * .21, 5.39 - i * .18);
    g.cyl(.085, .12, 1.94, 6, gilt, 0, 14.99, 4.77);
    g.ball(.23, gilt, 0, 15.54, 4.77);
  });
  // The refectory and the long dormitory nestle against opposite sides.
  at(-6.48, 5.88, -3.22, -right, () => {
    hall(2.22, 3.31, 4.58, 2.83);
    for (const x of [-1, 1]) window(x, 2.52, 3.32, 1.7);
    at(0, 0, 0, -right, () => { for (const x of [-2, 0, 2]) window(x, 2.47, 2.23, 1.62); });
    g.box(.87, 2.93, .97, stone, -1.48, 6.17, 1.33);
    g.box(1.02, .28, 1.1, cream, -1.48, 7.68, 1.33);
  });
  at(6.39, 5.9, -1.67, 0, () => {
    hall(2.85, 3.94, 4.83, 3.28);
    at(0, 0, 0, right, () => { for (const x of [-2.85, -.97, .97, 2.85]) window(x, 2.61, 2.85, 1.69); });
    at(0, 0, 0, Math.PI, () => { for (const x of [-1.34, 1.34]) window(x, 2.63, 3.94, 1.69); });
    g.at(-1.35, 0, 3.94, 0, () => door(g, 1.3, 2.52, '#70372b', cream));
    window(0, 5.85, 3.94, 1.19);
  });
  // The western tower and the small octagonal chapel repeat the copper of the drowned steeple.
  at(-6.48, 5.88, 1.78, 0, () => {
    g.box(4.63, 12.62, 4.63, cream, 0, 6.31);
    for (const y of [.42, 7.44, 8.06, 11.96, 12.51]) g.box(5.14, .32, 5.14, y === 8.06 ? copper : wall, 0, y);
    for (let j = 0; j < 4; j++) at(0, 0, 0, j * right, () => {
      g.box(.41, 12.4, .41, stone, 2.27, 6.2, 2.27);
      for (const x of [-.79, .79]) {
        window(x, 9.92, 2.32, 2.13, .88);
        g.tri([x - .55, 11.08, 2.45], [x + .55, 11.08, 2.45], [x, 11.77, 2.45], shadow);
      }
      if (j === 0 || j === 3) {
        window(0, 2.31, 2.32, 1.97);
        g.at(0, 7.08, 2.53, 0, () => banner(g));
      }
    });
    g.cyl(2.79, 3.91, .84, 4, copper, 0, 12.99, 0, [0, right / 2, 0]);
    g.at(0, 13.36, 0, 0, () => spire(g, 2.62, 8.39));
  });
  at(8.02, 5.86, 3.4, 0, () => {
    g.cyl(2.11, 2.15, 7.43, 8, wall, 0, 3.715, 0, [0, Math.PI / 8, 0]);
    for (const y of [.45, 4.16, 7.36]) g.cyl(2.32, 2.32, .27, 8, cream, 0, y, 0, [0, Math.PI / 8, 0]);
    for (let j = -2; j <= 2; j++) at(0, 0, 0, j * right / 2, () => window(0, 5.73, 1.96, 1.96, .61));
    for (const j of [-1, 0, 1, 2]) at(0, 0, 0, j * right / 2, () => {
      g.box(.19, 1.2, .14, shadow, 0, 2.42, 1.97);
      g.box(.39, .17, .22, cream, 0, 3.14, 1.97);
    });
    g.at(0, 7.5, 0, 0, () => spire(g, 2.67, 5.68));
  });
  const group = new THREE.Group(), body = new THREE.Mesh(g.build(), facadeMat());
  body.castShadow = body.receiveShadow = true;
  group.add(body, lights(glass));
  return group;
}

/** West of the northern castle, entirely within the impassable summit. */
export function hermitage(): THREE.Group {
  const hill = abbey();
  hill.position.set(-193, 13.1, -171.5);
  hill.rotation.y = 1.1;
  return hill;
}
