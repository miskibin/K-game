import * as THREE from 'three';
import { ivy } from './parts.ts';
import { Geo, duskify, facadeMat, rng } from './geo.ts';

const stone = '#cbb89b', pale = '#f1dab0', ash = '#9b8975', shade = '#554440', gold = '#edb450', brass = '#ac622d';
const copper = '#358e88', seam = '#15454b', slate = '#18344c', quarter = Math.PI / 2, dialY = 7.65;

/** A two-centred arch. The stones wrap under the vault, so the opening reads from below as well. */
function arch(g: Geo) {
  const edge = (i: number, outer: boolean, z: number) => {
    const t = (i - 6) / 6, w = outer ? 2.64 : 2.19, h = outer ? 2.77 : 2.3;
    return [w * Math.sin(t * quarter), 13.42 + h * Math.cos(t * quarter) * (1 - 0.39 * Math.abs(t)), z];
  };
  for (let i = 0; i < 12; i++) {
    const a = edge(i, false, 3.19), b = edge(i + 1, false, 3.19), c = edge(i + 1, true, 3.19), d = edge(i, true, 3.19);
    const u = edge(i, false, 2.22), v = edge(i + 1, false, 2.22);
    g.quad(a, b, c, d, i % 3 === 1 ? stone : pale);
    g.quad(a, u, v, b, ash);
    g.quad(v, u, [u[0], 16.4, u[2]], [v[0], 16.4, v[2]], ash);
    g.quad(d, c, [c[0], 16.4, c[2]], [d[0], 16.4, d[2]], '#b6a48c');
  }
  g.box(.44, .44, .34, gold, 0, 15.95, 3.12, [0, 0, quarter / 2]);
  for (const s of [-1, 1]) {
    g.box(.22, 2.52, .22, pale, 2.31 * s, 12.1, 3.06);
    g.box(.39, .21, .41, ash, 2.31 * s, 13.34, 3.06);
  }
}

/** Enamel dial with a gilded sunburst, half-hour studs and a separate hand train. */
function dial(g: Geo, glints: Geo) {
  // The face of each step is an annulus. None of the lower layers need a hidden back or centre.
  let back = 3.04;
  const disc = (outer: number, inner: number, front: number, col: string) => {
    const pt = (i: number, r: number, z: number) => [Math.cos(i * Math.PI / 16) * r, dialY + Math.sin(i * Math.PI / 16) * r, z];
    for (let i = 0; i < 32; i++) {
      const a = pt(i, outer, front), b = pt(i + 1, outer, front);
      g.quad(pt(i, outer, back), pt(i + 1, outer, back), b, a, col, .79);
      if (inner) g.quad(a, b, pt(i + 1, inner, front), pt(i, inner, front), col);
      else g.tri(a, b, [0, dialY, front], col);
    }
    back = front;
  };
  disc(2.36, 2.25, 3.22, shade);
  disc(2.25, 2.09, 3.34, gold);
  disc(2.09, 1.48, 3.395, slate);
  disc(1.48, 1.41, 3.425, brass);
  disc(1.41, .49, 3.455, '#245967');
  for (let j = 0; j < 24; j++) {
    const a = j * Math.PI / 12, x = Math.sin(a), y = Math.cos(a);
    if (j % 2) {
      g.box(.11, .11, .08, gold, 1.85 * x, dialY + 1.85 * y, 3.43, [0, 0, quarter / 2 - a]);
    } else {
      const cardinal = j % 6 === 0;
      glints.box(cardinal ? .2 : .105, cardinal ? .39 : .29, .106, '#ffce67', x * 1.79, dialY + y * 1.79, 3.44, [0, 0, -a]);
      const tip = cardinal ? 1.32 : 1.03;
      g.tri([.32 * x - .16 * y, dialY + .32 * y + .16 * x, 3.47], [.32 * x + .16 * y, dialY + .32 * y - .16 * x, 3.47], [tip * x, dialY + tip * y, 3.47], '#c68138');
    }
  }
  disc(.49, 0, 3.52, gold);
  g.ball(.18, '#ffe69a', 0, dialY, 3.76);
}

function lancets(g: Geo, glass: Geo) {
  for (const x of [-.79, .79]) {
    for (const [layer, col] of [pale, shade, '#ffc45a'].entries()) {
      const mesh = layer === 2 ? glass : g, d = 3.13 + layer * .06, w = .77 - layer * .145, h = 2.99;
      mesh.box(w * 2, h + .14, .14, col, x, (h - .14) / 2, d - .07);
      mesh.tri([x - w, h, d], [x + w, h, d], [x, h + 1.38 * w, d], col);
    }
    g.box(.09, 3.53, .13, shade, x, 1.81, 3.29);
    for (const y of [1.01, 2.07, 2.97]) g.box(1.04, .1, .14, shade, x, y, 3.29);
  }
  g.cyl(.48, .48, .19, 12, shade, 0, 3.97, 3.18, [quarter, 0, 0]);
  glass.cyl(.35, .35, .09, 8, '#ffbb57', 0, 3.97, 3.27, [quarter, 0, 0]);
  for (const s of [-1, 1]) g.box(.1, .81, .1, shade, 0, 3.97, 3.34, [0, 0, s * quarter / 2]);
}

function masonry(g: Geo, glass: Geo, glints: Geo) {
  const r = rng(93);
  g.box(6.1, 11.6, 6.1, stone, 0, 4.5, 0);
  for (let side = 0; side < 4; side++) {
    const a = side * quarter;
    g.at(0, 0, 0, a, () => {
      glass.at(0, 0, 0, a, () => lancets(g, glass));
      glints.at(0, 0, 0, a, () => dial(g, glints));
      // Stepped corner buttress and the stubs of the old foundations.
      g.at(2.89, 0, 2.89, 0, () => {
        g.box(1.13, 11.2, 1.13, ash, 0, 4.59, 0);
        for (let j = 0; j < 16; j++) {
          const w = 1.22 + (j % 2) * .12, tint = j < 2 ? '#749086' : j % 3 ? stone : '#b6a58c';
          g.box(w, .602, 2.56 - w, tint, 0, j * .63 + .28, 0, undefined, .09);
        }
        g.box(1.5, 3.65, 1.5, ash, .09, .76, .09);
        for (let k = 0; k < 5; k++) {
          const tint = k < 2 ? '#749086' : '#ab9d85';
          g.box(1.58 + r() * .1, .52, 1.58 + r() * .1, tint, .09, .08 + k * .545, .09);
        }
        g.box(1.78, .23, 1.78, pale, .09, 2.59, .09);
        g.cyl(.84, 1.28, .65, 4, '#678883', .09, 3, .09, [0, quarter / 2, 0]);
        for (let k = 0; k < 5; k++) {
          const h = Math.pow(r(), 1.8) * (1.42 - k * .24);
          g.box(.74, 1 + h, .8, k % 2 ? '#768c7c' : '#9d9076', .32 - k * .42, h / 2 - .47, .91 + r() * .33, [.16 * r(), r() * .22, r() * .35]);
        }
      });
      for (const s of [-1, 1]) for (let k = 0; k < 12; k++) {
        if (r() < .46) continue;
        const y = .2 + k * .4;
        g.box(.47 + r() * .27, .362, .18, k < 3 ? '#788f77' : k % 3 ? '#b1a38c' : '#dfcbad', s * 1.91, y, 3.02);
      }
      // Creepers survived on a few of the corbels above the flood mark.
      const offset = side % 2 ? 2.84 : -2.96;
      for (let i = 0; i < 3; i++) ivy(g, r, offset + (i - 1) * .28, 4.93, 3.53, .57, -.52 - r() * 1.32, ['#857329', '#ab6e2b', '#a44822'][i]);
      ivy(g, r, -offset, 2.66, 3.84, 1.1, -1.35, '#6c8433');
      arch(g);
      // Four clustered piers around the open bell chamber.
      g.at(2.64, 0, 2.64, 0, () => {
        g.box(.96, 5.7, .96, stone, 0, 13.59, 0);
        g.cyl(.22, .26, 5.63, 8, pale, .45, 13.59, .45);
        for (const y of [11.05, 13.35, 16.2]) g.box(1.44, .26, 1.44, pale, 0, y, 0);
      });
      for (const x of [-1.84, -.92, 0, .92, 1.84]) g.box(.33, .38, .52, stone, x, 10.1, 3.31, [.31, 0, 0]);
    });
  }
  g.ground(.45, 2.8);
  for (const [y, w, h, col] of [[4.83, 7.12, .24, ash], [5.06, 7.29, .23, pale], [10.33, 7.2, .3, ash], [10.61, 7.64, .29, pale], [10.85, 7.25, .19, stone], [16.4, 7.09, .31, pale], [16.66, 7.55, .25, shade]] as const) {
    g.box(w, h, w, col, 0, y);
  }
  // The yoke hangs on two bearings. The axle points along the actual axis of rotation.
  for (const s of [-1, 1]) {
    g.box(.47, 1.94, .36, shade, 0, 15.47, 1.86 * s);
    g.cyl(.285, .285, .45, 10, brass, 0, 14.68, 1.86 * s, [quarter, 0, 0]);
    g.cyl(.12, .12, .5, 8, gold, 0, 14.68, 1.86 * s, [quarter, 0, 0]);
    for (const d of [-1, 1]) g.box(.19, 1.82, .22, shade, d * .48, 15.66, 1.86 * s, [0, 0, -d * .55]);
  }
}

/** Standing seams catch the light down the eight sides of the copper spire. */
function roofs(g: Geo, glass: Geo) {
  g.cyl(3.21, 5.59, 1.32, 4, copper, 0, 17.41, 0, [0, quarter / 2, 0]);
  for (let i = 0; i < 4; i++) g.at(0, 0, 0, i * quarter, () => {
    g.box(7.98, .15, .16, seam, 0, 16.79, 3.94);
    // A little gabled dormer faces out from each slope above the ringing chamber.
    g.box(1.14, 1.23, 1.5, seam, 0, 18.59, 2.06);
    g.tri([-.57, 19.2, 2.81], [.57, 19.2, 2.81], [0, 20.08, 2.81], seam);
    g.box(1.34, .12, .28, brass, 0, 18.11, 2.78);
    for (const s of [-1, 1]) {
      g.box(.13, 1.32, 1.65, '#659e8b', s * .33, 19.57, 2.13, [0, 0, .59 * s]);
      g.box(.13, 1.34, .1, gold, s * .33, 19.57, 2.97, [0, 0, .59 * s]);
      glass.at(0, 0, 0, i * quarter, () => glass.box(.25, .76, .1, '#ffb444', s * .19, 18.68, 2.82));
    }
    g.at(2.97, 0, 2.97, 0, () => {
      g.cyl(.67, .81, 1.95, 8, stone, 0, 17.55, 0);
      g.cyl(.84, .75, .2, 8, pale, 0, 18.54, 0);
      g.cyl(.71, .98, .45, 8, seam, 0, 18.86, 0);
      g.cone(.78, 2.94, 8, copper, 0, 20.48, 0);
      g.ball(.19, gold, 0, 21.93, 0);
      g.cone(.085, .52, 6, brass, 0, 22.25, 0);
    });
  });
  const point = (k: number, y: number, r: number) => [Math.sin((k + .5) * quarter / 2) * r, y, Math.cos((k + .5) * quarter / 2) * r];
  const rows = [[17.74, 3.31], [18.38, 2.79], [19.08, 2.41], [19.79, 2.05], [20.51, 1.73], [21.26, 1.45], [22.07, 1.19], [22.96, .93], [23.91, .66], [25.01, .37], [25.91, .14]];
  for (let i = 1; i < rows.length; i++) {
    const [y, r] = rows[i - 1], [top, end] = rows[i];
    for (let j = 0; j < 8; j++) {
      const a = point(j, y, r), b = point(j + 1, y, r), c = point(j + 1, top, end), d = point(j, top, end);
      const rim = r - .048 * (r - end) / (top - y);
      const u = point(j, y + .048, rim), v = point(j + 1, y + .048, rim);
      g.quad(a, b, v, u, seam);
      g.quad(u, v, c, d, [copper, '#2c7779', '#408f86'][(i + j % 3) % 3]);
      if (i === 1) g.tri(b, a, [0, y, 0], seam);
      const rib = point(j, y, r + .084), next = point(j, top, end + .084);
      g.quad(a, rib, next, d, '#7db19d');
      g.quad(rib, a, d, next, seam);
    }
  }
  g.cyl(.15, .43, .95, 8, brass, 0, 25.52, 0);
  g.ball(.39, gold, 0, 26.11, 0, 1);
  g.cone(.14, 1.52, 6, gold, 0, 26.94, 0);
}

/** Follow the outside of the cast shell up from the lip, then back down the dark hollow. */
function bell() {
  const g = new Geo();
  g.cyl(.15, .15, 3.72, 10, brass, 0, 0, 0, [quarter, 0, 0]);
  g.box(.57, .36, 1.86, shade, 0, 0, 0);
  for (const s of [-1, 1]) {
    g.box(.59, .39, .15, brass, 0, 0, s * .73);
    g.box(.21, .71, .21, brass, 0, -.45, s * .26, [s * .28, 0, 0]);
  }
  // Every raised moulding belongs to the shell, including its little return edges.
  const profile: [number, number, string][] = [
    [1.53, -2.97, gold], [1.53, -2.88, gold], [1.49, -2.83, brass], [1.18, -2.51, brass],
    [1.18, -2.43, gold], [1.12, -2.42, brass], [1.09, -2.34, brass], [1.09, -2.28, gold],
    [1.02, -2.18, brass], [.89, -1.37, brass], [.94, -1.35, brass], [.93, -1.28, gold],
    [.87, -1.26, brass], [.84, -1.13, brass], [.88, -1.11, brass], [.86, -1.04, gold],
    [.62, -.81, brass], [.28, -.69, brass], [0, -.69, brass], [0, -.93, shade],
    [.52, -.98, shade], [.7, -1.33, shade], [.85, -2.18, shade], [1.02, -2.57, shade],
    [1.3, -2.97, shade], [1.53, -2.97, '#854620'],
  ];
  for (let j = 0; j < 20; j++) {
    const at = (i: number, k: number) => [profile[i][0] * Math.sin(k * Math.PI / 10), profile[i][1], profile[i][0] * Math.cos(k * Math.PI / 10)];
    for (let i = 1; i < profile.length; i++) {
      if (!profile[i - 1][0] && !profile[i][0]) continue;
      const a = at(i - 1, j), b = at(i - 1, j + 1), c = at(i, j + 1), d = at(i, j);
      if (profile[i - 1][0]) g.tri(a, b, c, profile[i][2]);
      if (profile[i][0]) g.tri(a, c, d, profile[i][2]);
    }
    if (j % 2 === 0) g.at(0, 0, 0, j * Math.PI / 10, () => {
      g.box(.27, .27, .075, gold, 0, -1.82, .96, [-.16, 0, quarter / 2]);
    });
  }
  return g;
}

/** All four faces share the same two rates. Only the hands and the bell move. */
export function belfry() {
  const root = new THREE.Group(), g = new Geo(), glass = new Geo(), glints = new Geo(), stonework = facadeMat();
  masonry(g, glass, glints);
  roofs(g, glass);
  const body = new THREE.Mesh(g.build(), stonework);
  body.castShadow = body.receiveShadow = true;
  const windows = duskify(new THREE.MeshBasicMaterial({ vertexColors: true }));
  const gilding = facadeMat();
  root.add(body, new THREE.Mesh(glass.build(), windows), new THREE.Mesh(glints.build(), gilding));
  const chime = new THREE.Mesh(bell().build(), stonework);
  chime.position.y = 14.68;
  const tongue = new Geo().cyl(.068, .087, 2.4, 8, shade, 0, -1.15).ball(.26, brass, 0, -2.3, 0);
  const clapper = new THREE.Mesh(tongue.build(), stonework);
  clapper.position.y = -.9;
  chime.add(clapper);
  root.add(chime);

  const local = new THREE.Matrix4(), matrix = new THREE.Matrix4();
  const hand = (length: number, width: number, depth: number) => {
    const h = new Geo();
    h.box(width, length, .073, '#ffe598', 0, length * .5 - .14);
    h.box(.23, .23, .096, '#fff0bd', 0, length - .19, 0, [0, 0, quarter / 2]);
    const mesh = new THREE.InstancedMesh(h.build(), gilding, 4);
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, dialY, 0), 4.3);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(mesh);
    const bases = Array.from({ length: 4 }, (_, j) => new THREE.Matrix4().makeRotationY(j * quarter).multiply(new THREE.Matrix4().makeTranslation(0, dialY, depth)));
    return (angle: number) => {
      local.makeRotationZ(-angle);
      for (let j = 0; j < 4; j++) mesh.setMatrixAt(j, matrix.multiplyMatrices(bases[j], local));
      mesh.instanceMatrix.needsUpdate = true;
    };
  };
  const hour = hand(1.16, .155, 3.59), minute = hand(1.59, .1, 3.71);
  const update = (time: number, dusk: number) => {
    const turn = Math.PI * 2 * (time / 60 + 1 / 6);
    minute(turn);
    hour((turn + Math.PI * 20) / 12);
    // Two strokes coincide with the rings on the water at 3 and 5 seconds.
    // The tongue is hinged inside the bell. Its maximum angle just reaches the flared lip.
    const t = time % 30, swing = .048 + .392 * THREE.MathUtils.smoothstep(t, 0, 2.6) * (1 - THREE.MathUtils.smoothstep(t, 5, 11));
    chime.rotation.z = Math.sin(time * quarter) * swing;
    clapper.rotation.z = -Math.sin(time * quarter + .09) * swing;
    const glow = THREE.MathUtils.smoothstep(dusk, .27, .77);
    windows.color.setRGB(.043 + glow * 1.73, .156 + glow * .89, 1.65 + glow * .24);
    gilding.emissive.setRGB(.88 * glow, .4 * glow, .065 * glow);
  };
  update(0, 0);
  return { root, update };
}
