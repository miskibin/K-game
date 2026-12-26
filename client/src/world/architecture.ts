import { shingles } from './roofs.ts';
import { C, Geo } from './geo.ts';
import { brazier, cloth, door, flag, slit } from './parts.ts';

const beam = '#4d3025', pine = '#915435', ivory = '#f0d7a1', ochre = '#bd804a';
const iron = '#373747', basalt = '#56566a', cap = '#9291a0';

// A steep shingled gable with carved ridge ends. The ridge runs front to back.
function ridge(g: Geo, y: number, w: number, d: number, rise: number, roof: string, tiled = false) {
  const pitch = Math.atan2(rise, w), length = Math.hypot(w, rise);
  for (const k of [-1, 1]) {
    const z = k * (d - 0.35);
    g.tri([-w * k, y, z], [w * k, y, z], [0, y + rise, z], pine);
    g.box(0.18, rise, 0.18, beam, 0, y + rise / 2, z);
    if (tiled) {
      const rows = Math.ceil(length / 0.61);
      shingles(g, roof, Array.from({ length: rows + 1 }, (_, i) => {
        const t = i / rows;
        return [k * d, -k * d].map(depth => [k * w * (1 - t), y + rise * t, depth]);
      }), false);
      g.box(0.18, 0.27, 2 * d, beam, k * w, y - 0.08, 0);
    } else for (let i = 0; i < 7; i++) {
      const t = (i + 0.5) / 7;
      g.box(length / 7 + 0.13, 0.19, d * 2, roof, k * w * t, y + rise * (1 - t), 0, [0, 0, -k * pitch + k * 0.10]);
    }
    for (const f of [-1, 1]) g.box(length + 0.48, 0.22, 0.22, beam, k * w / 2, y + rise / 2, f * d, [0, 0, -k * pitch]);
    g.loft([[0, y + rise - 0.1, k * (d - 0.5), 0.2], [0, y + rise + 0.16, k * (d + 0.22), 0.16], [0, y + rise + 0.75, k * (d + 0.45), 0.06]], 6, C.gold);
  }
  g.box(0.36, 0.28, 2 * d, beam, 0, y + rise, 0);
}

function cupola(g: Geo, y: number, r: number, roof: string, ribbed = false) {
  g.at(0, y, 0, 0, () => {
    g.cyl(1, 1.05, 0.12, 16, C.gold);
    const profile = [[0, 0.04, 0, 0.94], [0, 0.34, 0, 1], [0, 0.66, 0, 0.89], [0, 0.96, 0, 0.55], [0, 1.24, 0, 0.09]];
    if (ribbed) {
      for (let i = 0; i < 8; i++) g.at(0, 0, 0, i * Math.PI / 4, () => {
        g.loft(profile.map(([, h, , radius]) => [0, h, radius, 0.022]), 5, C.gold);
      });
    }
    if (ribbed && r > 2) {
      // Split the large copper panels at the same angles as the gilded ribs.
      const rings = profile.map(([, h, , radius]) => Array.from({ length: 16 }, (_, i) =>
        [Math.sin(i * Math.PI / 8) * radius, h, Math.cos(i * Math.PI / 8) * radius]));
      const courses = [rings[0]];
      for (let i = 1; i < rings.length; i++) {
        courses.push(rings[i].map((p, j) => p.map((v, k) => (v + rings[i - 1][j][k]) / 2)), rings[i]);
      }
      shingles(g, roof, courses, true, 0.175, 0.018);
    } else g.loft(profile, 16, roof);
    g.cone(0.09, 0.56, 8, C.gold, 0, 1.43, 0);
    g.ball(0.11, C.gold, 0, 1.31, 0);
  }, r);
}

function terrace(g: Geo, y: number, w: number) {
  battlements(g, y, w);
  const step = (2 * w - 1.24) / 5;
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    g.box(step - 0.045, 0.09, step - 0.045, Math.abs(i) + Math.abs(j) === 2 ? cap : basalt, i * step, y + 0.035, j * step);
  }
}

function battlements(g: Geo, y: number, w: number) {
  g.box(w * 2, 0.42, w * 2, iron, 0, y - 0.2, 0);
  for (let i = 0; i < 4; i++) g.at(0, y, 0, i * Math.PI / 2, () => {
    for (const x of [-w + 0.32, 0]) {
      g.box(0.64, 0.82, 0.64, basalt, x, 0.38, w - 0.32);
      g.box(0.73, 0.15, 0.73, cap, x, 0.85, w - 0.32);
    }
  });
}

/** Siege keeps use the same local gate and torch sockets. */
export function regionalKeep(g: Geo, l: Geo, side: number, roof: string) {
  const banner = (x: number, y: number, z: number) => g.at(x, y, z, 0, () => cloth(g, { main: roof, trim: C.gold }, 1.15, 2.45));
  if (side === 1) {
    // Stave hall. Two low aisles flank a much taller central nave.
    g.box(9.6, 1, 7.3, C.stoneDark, 0, 0.42, 0);
    for (let i = 0; i < 10; i++) g.box(9.1, 0.4, 6.8, i % 2 ? pine : '#7b442d', 0, 1 + i * 0.4, 0);
    for (const k of [-1, 1]) {
      for (const z of [-3.32, 0, 3.32]) g.box(0.4, 4.9, 0.4, beam, k * 4.5, 2.42, z);
      g.box(0.32, 4.6, 0.32, beam, k * 1.65, 2.35, 3.48);
      banner(k * 3, 4.22, 3.47);
      for (const z of [-1.6, 1.6]) l.box(0.12, 1.25, 0.62, C.glow, k * 4.56, 2.8, z);
    }
    ridge(g, 4.55, 5.25, 4, 5, roof, true);
    g.box(4.4, 4, 5.6, pine, 0, 8.82, 0);
    for (const k of [-1, 1]) {
      for (const z of [-2.7, 2.7]) g.box(0.35, 4, 0.35, beam, k * 2.15, 8.8, z);
      for (const z of [-1.5, 0, 1.5]) l.box(0.14, 1.55, 0.52, C.glow, k * 2.2, 9.5, z);
      l.box(0.45, 1.12, 0.16, C.glow, k * 0.66, 10.1, 2.8);
    }
    // Carved sun wheel and splayed gable braces.
    for (const k of [-1, 1]) g.box(0.18, 2.26, 0.19, beam, k * 0.84, 11.46, 3.19, [0, 0, k * 0.81]);
    g.cyl(0.69, 0.69, 0.26, 12, C.gold, 0, 12.35, 3.27, [Math.PI / 2, 0, 0]);
    g.cyl(0.54, 0.54, 0.14, 12, roof, 0, 12.35, 3.43, [Math.PI / 2, 0, 0]);
    g.ball(0.22, C.gold, 0, 12.35, 3.51);
    ridge(g, 10.55, 3.05, 3.45, 4.8, roof, true);
    for (const k of [-1, 1]) g.box(0.32, 3.95, 0.32, beam, k * 1.47, 1.98, 4.37);
    g.at(0, 0, 3.86, 0, () => ridge(g, 3.88, 1.85, 1.04, 1.8, roof, true));
  } else if (side === 2) {
    // Sandstone court with a ribbed drum and four lantern towers.
    g.box(9, 5.25, 6.8, ivory, 0, 2.6, 0);
    g.box(9.4, 0.85, 7.1, ochre, 0, 0.37, 0);
    g.box(9.6, 0.32, 7.4, ochre, 0, 5.2, 0);
    g.cyl(3.43, 3.7, 2.45, 16, ivory, 0, 6.48, 0);
    for (let i = 0; i < 16; i++) g.at(0, 0, 0, (i + 0.5) * Math.PI / 8, () => {
      g.box(0.51, 1.45, 0.34, roof, 0, 6.44, 3.49);
      g.box(0.23, 1.08, 0.13, C.glow, 0, 6.45, 3.64);
    });
    cupola(g, 7.72, 3.83, roof, true);
    for (const k of [-1, 1]) {
      banner(k * 1.94, 4.75, 3.43);
      for (const z of [-2.6, 2.65]) g.at(k * 4.26, 0, z, 0, () => {
        const h = z < 0 ? 11.6 : 6.4;
        g.cyl(0.86, 1.28, h, 10, ivory, 0, h / 2, 0);
        for (const y of [0.6, h - 1.65, h]) g.cyl(1.27, 1.21, 0.27, 10, ochre, 0, y, 0);
        for (let j = 0; j < 5; j++) g.at(0, 0, 0, j * Math.PI * 0.4, () => g.box(0.24, 1, 0.16, iron, 0, h - 0.8, 0.85));
        cupola(g, h + 0.13, 1.12, roof, true);
      });
    }
  } else {
    // A blackstone gatehouse between broad, stepped bastions.
    g.box(8.7, 6.7, 6.8, basalt, 0, 3.32, 0);
    g.box(5.5, 3.36, 4.25, iron, 0, 8, -1.32);
    g.at(0, 0, -1.32, 0, () => terrace(g, 9.92, 2.9));
    g.at(0, 9.92, -1.32, 0, () => flag(g, 4.2, roof, C.gold, 3));
    for (const k of [-1, 1]) {
      const x = k * 3.64;
      g.at(x, 0, 1.34, 0, () => {
        g.box(3.5, 10.9, 4.3, basalt, 0, 5.42, 0);
        for (const y of [0.48, 4, 8.6, 10.6]) g.box(3.92, y < 1 ? 1 : 0.42, 4.55, iron, 0, y, 0);
        for (const f of [-1, 1]) {
          g.box(0.41, 10.7, 0.45, iron, f * 1.6, 5.34, 2.12);
          g.box(0.28, 1.28, 0.15, '#1b1a28', f * 0.59, 9.65, 2.15);
        }
        terrace(g, 11.15, 2.33);
      });
      for (const y of [2.4, 6.6, 9.6]) for (const z of [0.44, 2.23])
        g.box(0.14, 1.12, 0.27, '#211d2b', k * 5.4, y, z);
      banner(x, 8.32, 3.56);
      brazier(g, l, x, 11.18, 1.34, 2.1);
      slit(g, l, x, 2.28, 3.51, 0.36, 1.23);
      g.box(0.33, 5.25, 0.3, iron, k * 1.58, 2.62, 3.45);
    }
    for (let i = -3; i <= 3; i++) g.box(0.18, 1.6, 0.16, iron, i * 0.4, 5.87, 3.52);
    g.box(3.58, 0.36, 0.66, cap, 0, 6.67, 3.55);
  }
  g.at(0, 0.55, 3.6, 0, () => door(g, 1.9, 2.75, beam, side === 2 ? ochre : C.stoneLight));
}

/** Side-specific shafts and parapets. Leave the firing deck and the level-three throwing arm clear. */
export function watchPost(g: Geo, l: Geo, side: number, level: number, h: number, w: number, roof: string) {
  const high = level >= 2, covered = level === 0 || level === 2;
  const post = (x: number, z: number, col: string) => g.box(0.18, 2.45, 0.18, col, x, h + 1.43, z);
  if (side === 1) {
    // Log blockhouse with a projecting gallery and a carved double ridge.
    g.box(w * 2 + 0.45, 0.9, w * 2 + 0.45, C.stoneDark, 0, 0.34, 0);
    const n = Math.ceil(h / 0.46);
    for (let i = 0; i < n; i++) g.box(w * 1.7 + (i % 2) * 0.28, h / n, w * 1.7 + (1 - i % 2) * 0.28, i % 2 ? pine : '#79442e', 0, (i + 0.5) * h / n, 0);
    for (const k of [-1, 1]) for (const f of [-1, 1]) {
      g.box(0.26, h, 0.26, beam, k * w * 0.85, h / 2, f * w * 0.85);
      g.box(0.24, 1.7, 0.24, beam, k * w * 0.77, h - 0.78, f * (w + 0.09), [f * 0.57, 0, 0]);
      if (covered) post(k * w, f * w, beam);
    }
    for (let i = 0; i < 4; i++) g.at(0, 0, 0, i * Math.PI / 2, () => {
      g.box(w * 2 + 0.85, 0.88, 0.14, pine, 0, h + 0.62, w + 0.42);
      g.box(w * 2 + 1, 0.16, 0.24, beam, 0, h + 1.12, w + 0.42);
      for (const x of [-w, 0, w]) g.box(0.16, 1.2, 0.18, beam, x, h + 0.58, w + 0.5);
      if (high) g.box(w * 1.8, 0.22, 0.24, iron, 0, h / 2, w * 0.85 + 0.15);
    });
    g.box(w * 2 + 1.2, 0.4, w * 2 + 1.2, beam, 0, h + 0.04, 0);
    for (const k of [-1, 1]) for (const z of [-0.6, 0.6])
      g.box(0.14, 0.88, 0.2, '#291c19', k * (w * 0.85 + 0.14), h * 0.62, z);
    g.at(0, 0.1, w * 0.85 + 0.16, 0, () => door(g, 1, 2.1, beam));
    if (covered) ridge(g, h + 2.63, w + 0.75, w + 0.72, high ? 3.1 : 2.45, roof);
  } else if (side === 2) {
    // Tapered round lantern with a ring of arches.
    g.cyl(w * 0.79, w + 0.25, h, 12, ivory, 0, h / 2 - 0.04, 0);
    g.cyl(w + 0.28, w + 0.45, 0.8, 12, ochre, 0, 0.32, 0);
    g.cyl(w + 0.42, w * 0.78, 1.1, 12, ochre, 0, h - 0.54, 0);
    g.cyl(w + 0.6, w + 0.52, 0.36, 12, ivory, 0, h + 0.08, 0);
    if (high) for (const y of [h * 0.43, h * 0.47]) g.cyl(w + 0.14, w + 0.18, 0.16, 12, roof, 0, y, 0);
    for (let i = 0; i < 12; i++) g.at(0, 0, 0, i * Math.PI / 6, () => {
      const z = w + 0.33;
      g.box(z * 0.52, 0.57, 0.22, ivory, 0, h + 0.51, z);
      if (i % 2 === 0) {
        g.box(0.46, 0.75, 0.35, ochre, 0, h + 0.78, z);
        if (covered) post(0, z, ivory);
        if (i !== 0 && i !== 6) g.box(0.24, 1.12, 0.34, iron, 0, h * 0.64, w * 0.87 + 0.03);
      }
    });
    g.box(1.46, 2.34, 0.46, ochre, 0, 1.18, w + 0.04);
    g.at(0, 0.1, w + 0.29, 0, () => door(g, 1, 1.9, beam, ochre));
    if (covered) cupola(g, h + 2.61, w + 0.64, roof);
  } else {
    // Open iron-bound beacon. The fire stands behind the archer.
    g.box(w * 2, h, w * 2, basalt, 0, h / 2, 0);
    for (const y of [0.42, h * 0.58, h - 0.38]) g.box(w * 2 + 0.38, y < 1 ? 1 : 0.34, w * 2 + 0.38, iron, 0, y, 0);
    for (const k of [-1, 1]) for (const f of [-1, 1]) {
      g.box(0.52, h, 0.52, iron, k * w, h / 2, f * w);
      if (high) g.cone(0.45, 1.44, 4, cap, k * (w + 0.18), h + 1.8, f * (w + 0.18));
    }
    for (const k of [-1, 1]) for (const z of [-0.5, 0.5])
      g.box(0.16, 1.24, 0.26, '#211d2b', k * w, h * 0.4, z);
    battlements(g, h + 0.25, w + 0.55);
    g.at(0, 0.11, w + 0.06, 0, () => door(g, 1, 2.1, beam, cap));
    if (covered) {
      g.cyl(0.48, 0.76, 2.12, 8, iron, 0, h + 1.27, -w * 0.7);
      brazier(g, l, 0, h + 2.32, -w * 0.7, 1.75);
    }
  }
  for (const f of [-1, 1]) g.at(0, h + 0.06, f * (w + 0.63), f === 1 ? 0 : Math.PI, () => cloth(g, { main: roof, trim: C.gold }, 1.14, 1.82));
}
