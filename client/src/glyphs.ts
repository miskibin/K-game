/*
 * Drawn icons of the interface: one plain object each, lit from the top left, with a dark outline, so that they can be told
 * apart at fifteen pixels in a price as well as on a card. `--own` is the colour of the kingdom, set by `drawIcons`.
 */
const INK = '#38200f', OWN = 'var(--own,#4f86e8)';
/** The colours in use. Each one is a soft gradient that all icons share, which `DEFS` holds. */
const lit = new Set<string>();
const paint = (c: string) => { if (c[0] !== '#') return c; lit.add(c); return `url(#lit${c.slice(1)})`; };
const draw = (d: string) => `<svg class="glyph" viewBox="-1 -1 34 34" aria-hidden="true"><g stroke="${INK}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round" fill="none">${d}</g></svg>`;
/** The colour of a kingdom changes, so it cannot be a gradient; the light lies on top of it. */
const p = (fill: string, d: string, more = '') => `<path fill="${paint(fill)}" d="${d}" ${more}/>${fill === OWN ? `<path fill="url(#litown)" stroke="none" d="${d}"/>` : ''}`;
/** A coloured line with the same dark outline as everything else. */
const line = (c: string, d: string, w = 2.6) => `<path stroke-width="${w + 2.2}" d="${d}"/><path stroke="${c}" stroke-width="${w}" d="${d}"/>`;
/** A plain line of detail, without an outline. */
const mark = (c: string, d: string, w = 1.5) => `<path stroke="${c}" stroke-width="${w}" d="${d}"/>`;
const dot = (c: string, x: number, y: number, r: number, more = '') => `<circle fill="${paint(c)}" cx="${x}" cy="${y}" r="${r}" ${more}/>`;
const turn = (a: number, d: string) => `<g transform="rotate(${a} 16 16)">${d}</g>`;

const STEEL = '#cfd8e2', WOOD = '#b0733c', BARK = '#82502b', SKIN = '#f6c79b', STONE = '#aeb2b8', SHADE = '#868a94', GOLD = '#f2b93b', RED = '#b93a2b';

const sword = p(STEEL, 'M16 2l3 4v14h-6V6z') + mark('#9fb0c4', 'M16 6v13', 1.2) + p(GOLD, 'M9 20h14v3H9z') + p(BARK, 'M14.500 23h3v5h-3z') + dot(GOLD, 16, 28.500, 2);
const axe = p(WOOD, 'M14.500 4h3v25h-3z') + p(STEEL, 'M17 5c5-3 9-2 11 0-1 4-1 7 0 11-3 2-7 2-11-1z');
const pick = p(WOOD, 'M14.500 6h3v23h-3z') + p(STEEL, 'M3 13C7 4 25 4 29 13c-7-5-19-5-26 0z');
const ear = (x: number) => mark(INK, `M${x} 14v16`, 3.6) + mark('#e8ab2c', `M${x} 14v16`, 2) + `<g stroke-width="1.1">` + [0, 1, 2].map((i) => p('#f6c247', `M${x} ${13 + i * 5.500}c-6.500 0-6.500-4-6-6.500 4 0 6 2 6 6.500c0-4.500 2-6.500 6-6.500.5 2.500.5 6.500-6 6.500z`)).join('') + p('#f6c247', `M${x} 8.500c-4-3-1.500-7 0-8.500 1.500 1.500 4 5.500 0 8.500z`) + '</g>';
const wheat = turn(-24, ear(11)) + turn(24, ear(21)) + p(RED, 'M11 23h10v3.500H11z');
const loaf = p('#e39a45', 'M3 19c0-7 6-11 13-11s13 4 13 11c0 4-2 5-4 5H7c-2 0-4-1-4-5z') + mark('#fff0c4', 'M10 12l2 5M16 11l2 5M22 12l2 5', 2.2);
const mug = p('none', 'M21 14h4c3 0 3 10-1 10h-3', 'stroke-width="5"') + mark(WOOD, 'M21 14h4c3 0 3 10-1 10h-3', 2) + p('#f3a62d', 'M6 11h16v18H6z') + mark('#ffe08c', 'M11 16v9M17 16v9', 2.2) + p('#f6ecd8', 'M5 13C2 10 4 6 8 7c1-4 7-5 9-2 4-1 8 3 5 8z');
const crown = p(GOLD, 'M4 25L2.500 9l7.500 6 6-11 6 11 7.500-6L28 25z') + dot(RED, 16, 20, 2.200) + dot('#4f86e8', 9, 20.500, 1.500) + dot('#4f86e8', 23, 20.500, 1.500);
const shield = p(OWN, 'M16 2l12 4c0 12-3 19-12 24C7 25 4 18 4 6z');
const roof = (d: string) => p(OWN, d);
/** The face under every hat. */
const face = dot(SKIN, 13, 15, 6.500) + p(OWN, 'M3 30c0-6 4-9 10-9s10 3 10 9z') + mark(INK, 'M11 15.500v.5M15.500 15.500v.5', 2);
const wheels = (y: number) => [8, 24].map((x) => dot(WOOD, x, y, 4) + dot(INK, x, y, 0.800)).join('');
const battlement = (c: string, x: number, y: number, w: number, bottom: number) => { const u = w / 5; return p(c, `M${x} ${bottom}V${y}h${u}v3h${u}v-3h${u}v3h${u}v-3h${u}V${bottom}z`); };

/** A workshop: the same house for all of them, and large in front of it what is made there. */
const shop = (sign: string) => p(BARK, 'M4 12h24v18H4z') + mark('#6a3d1e', 'M10 13v16M16 13v16M22 13v16', 1.200) + p(OWN, 'M1 13L7 3h18l6 10z') + `<g transform="translate(6 11) scale(.64)">${sign}</g>`;
const bow = line(WOOD, 'M9 2c18 2 20 16 21 21', 2.800) + mark('#f6ecd8', 'M9 2l21 21', 1.300) + line('#d9b47c', 'M27 5L6 26', 1.500) + p(STEEL, 'M30 2l-7 2 5 5z') + p(RED, 'M3 25l5-1 1 1-1 5-3 1-3-3z');
const buckler = dot(OWN, 16, 16, 14) + '<circle fill="url(#litown)" stroke="none" cx="16" cy="16" r="14"/>' + mark(STEEL, 'M16 4a12 12 0 1 0 .1 0', 2.200) + mark('#f6ecd8', 'M16 7v18M7 16h18', 2.600) + dot(STEEL, 16, 16, 4.500);
const plate = p(STEEL, 'M8 3c1 6 15 6 16 0l6 4-3 8c1 6-1 11-3 14-5 2-11 2-16 0-2-3-4-8-3-14L2 7z') + mark('#8b98a8', 'M16 9v19M7 18c5 4 13 4 18 0', 1.500) + mark(GOLD, 'M9 7c3 4 11 4 14 0', 1.700);
const cog = p('#8d97a5', Array.from({ length: 16 }, (_, i) => { const a = (Math.floor(i / 2) + (i % 2 ? .62 : .12)) * Math.PI / 4, at = (r: number, q: number) => `${(16 + Math.cos(q) * r).toFixed(1)} ${(16 + Math.sin(q) * r).toFixed(1)}`; return i % 2 ? `L${at(14.500, a - .12)}L${at(10.500, a)}` : `${i ? 'L' : 'M'}${at(10.500, a - .1)}L${at(14.500, a)}`; }).join('') + 'z') + dot(BARK, 16, 16, 4.500);

/** A dachshund looks to the right: a long nose, a longer ear and a collar in the colour of the kingdom. */
const dachshund = p('#c0692f', 'M9 8c3-5 10-5 13-1l8 6c2 2 1 6-2 6l-8 1c-2 3-2 6-1 10H4c0-8 1-15 5-22z') + p('#e0a062', 'M19 17l10-1c1 2 0 3-1 3l-8 1z', 'stroke="none"') + p(OWN, 'M5 23c4 2 9 2 14 0l-.5 4.500c-4 2-10 2-14 0z') + p('#83401d', 'M9 7C3 8 0 16 2 21c2 4 7 3 8-1 1-5 4-9-1-13z') + dot(INK, 18.500, 11, 1) + dot(INK, 29.500, 14, 2);
export const GLYPH = {
  // Goods.
  gold: dot('#e0982b', 19, 20, 10) + dot(GOLD, 13, 13, 10.500) + mark('#fff0a8', 'M6.500 13a6.500 6.500 0 0 1 6.500-6.500', 2) + p('#e0982b', 'M13 8l4 5-4 5-4-5z', 'stroke="none"'),
  food: wheat,
  flour: p('#fff8e8', 'M9 9C1 17 2 30 8 30h16c6 0 7-13-1-21z') + p('#fff8e8', 'M8 3c3 2 13 2 16 0l-2 6H10z') + line(WOOD, 'M10 9h12', 1.600) + mark('#e0b04a', 'M16 26v-9m0 4c-3 0-4-2-4-3m4 3c3 0 4-2 4-3m-4 7c-3 0-4-2-4-3m4 3c3 0 4-2 4-3', 1.800),
  bread: loaf,
  wood: p('#b9773f', 'M10 3h17c4 0 4 11 0 11H10z') + mark('#e8ad70', 'M17 6h9', 1.600) + dot('#ffe3b0', 10, 8.5, 5.500) + mark('#b9773f', 'M10 6a2.500 2.500 0 1 0 .1 0', 1.400) + p('#b9773f', 'M7 17.5h17c4 0 4 11 0 11H7z') + mark('#e8ad70', 'M14 20.5h9', 1.600) + dot('#ffe3b0', 7, 23.0, 5.500) + mark('#b9773f', 'M7 20.5a2.500 2.500 0 1 0 .1 0', 1.400),
  stone: p(SHADE, 'M2 28v-9l5-3h9v12z') + p(STONE, 'M16 28V16h10l4 4v8z') + p('#dce0e8', 'M8 16V7l5-3h9l2 3v9z') + mark('#fff', 'M11 9l3-2h5', 1.500),
  iron: p('#7f9dc0', 'M1.500 28l3-10h9l3 10z') + p('#7f9dc0', 'M15.500 28l3-10h9l3 10z') + p('#b9d0ea', 'M8.500 17l3-10h9l3 10z') + mark('#fff', 'M13 10h6', 1.700),
  arms: turn(45, p(STEEL, 'M16-3l4 5v15h-8V2z') + mark('#9fb0c4', 'M16 2v14', 1.400) + p(GOLD, 'M7 17h18v4.500H7z') + p(BARK, 'M14 21.500h4v7h-4z') + dot(GOLD, 16, 30, 2.800)),
  apples: p('#cf4030', 'M16 11C7 5 1 13 4 21c3 8 8 10 12 7 4 3 9 1 12-7 3-8-3-16-12-10z') + line(BARK, 'M16 11V5', 1.200) + p('#7fbf3f', 'M17 7c1-5 6-6 10-5-1 5-5 7-10 5z') + mark('#ffb3a0', 'M8 15c-1 2 0 5 1 6', 2),
  hops: p('#5f9a35', 'M16 8C10 1 4 4 3 6c4 4 9 5 13 2 4 3 9 2 13-2-1-2-7-5-13 2z') + p('#9cbf4a', 'M16 7c-9 0-10 9-7 15 2 5 5 7 7 9 2-2 5-4 7-9 3-6 2-15-7-15z') + mark('#5f9a35', 'M9 14c3 4 5 3 7 1 2 2 4 3 7-1M10 21c3 3 4 2 6 0 2 2 3 3 6 0', 1.800),
  ale: mug,
  bows: bow, shields: buckler, armor: plate, gears: cog,
  bowyer: shop(bow), shieldmaker: shop(buckler), armorer: shop(plate), engineer: shop(cog),
  // Buildings: what is done there comes before how the house looks.
  barn: roof('M1 15L16 3l15 12z') + p('#fff0d0', 'M4 15h24v15H4z') + `<g transform="translate(4.500 9) scale(.72)">${wheat}</g>`,
  depot: roof('M1 14L16 4l15 10z') + p(BARK, 'M4 14h24v16H4z') + dot('#f0c283', 10, 25.500, 3.800) + dot('#f0c283', 18, 25.500, 3.800) + dot('#f0c283', 14, 19, 3.800) + p(STONE, 'M22 30v-9h5v9z'),
  armory: roof('M1 14L16 4l15 10z') + p(STONE, 'M4 14h24v16H4z') + `<g transform="translate(7 13) scale(.56)">${buckler}</g>`,
  hut: p(BARK, 'M4 22h24v7H4z') + dot('#f0c283', 5.500, 25.500, 3.500) + `<g transform="translate(1 -3) rotate(28 16 16)">${axe}</g>`,
  quarry: p(SHADE, 'M1.500 30l4-10 7-3 5 13z') + p(STONE, 'M11 30l4-13 9-1 6.500 14z') + `<g transform="translate(-1 -4) rotate(38 16 16)">${pick}</g>`,
  farm: p('#a8432f', 'M2 29V14l8-9 8 9v15z') + p('#fff0d0', 'M6 29v-9h8v9z') + mark(INK, 'M6 20l8 9M14 20l-8 9', 1.300) + `<g transform="translate(9 3) scale(.86)">${ear(16)}</g>` + `<g transform="translate(3 6) scale(.78)">${ear(22)}</g>`,
  mill: p('#fff0d0', 'M8 31l3-17h10l3 17z') + p(BARK, 'M13.500 31v-6h5v6z') + roof('M9 15c0-9 14-9 14 0z') + [20, 110, 200, 290].map((a) => `<g transform="rotate(${a} 16 11)">${p('#f6ecd8', 'M15.500 11V0h4.500v9z')}</g>`).join('') + dot(GOLD, 16, 11, 2),
  bakery: p('#d9764a', 'M3 30V17C3 1 29 1 29 17v13z') + mark('#f0a77c', 'M8 11h4M20 9h3M6 25h2M24 25h2', 1.800) + p('#4a2418', 'M8 27V19c0-9 16-9 16 0v8z') + `<g transform="translate(6.500 12) scale(.6)">${loaf}</g>` + p(SHADE, 'M5 26h22v4H5z'),
  shaft: p(SHADE, 'M1.500 30C2 10 9 3 16 3s14 7 14.500 27z') + p('#1d1512', 'M8 30V12h16v18z') + line(WOOD, 'M8 30V12M24 30V12M6 12h20', 2.400) + p('#7f9dc0', 'M11 21l3-4 3 2 3-1 1 3z') + p(STEEL, 'M10 21h12l-2 6h-8z') + dot(INK, 13, 28.500, 1.300) + dot(INK, 19, 28.500, 1.300),
  smithy: p('#8fa0b8', 'M2 15h6v-2h21c0 5-4 6-8 7v3l4 3v3H9v-3l4-3v-3C7 20 3 19 2 15z') + `<g transform="translate(5 -9) rotate(35 16 16)">${p(WOOD, 'M14.500 13h3v14h-3z') + p(STEEL, 'M10 8h12v6H10z')}</g>` + mark('#ffb02e', 'M10 9L7 6M14 7l-1-4M8 12H4', 2.200),
  cottage: p('#fff0d0', 'M5 14h22v16H5z') + p(BARK, 'M19 30v-9h5v9z') + p('#ffd873', 'M8 19h7v6H8z') + mark(INK, 'M11.500 19v6M8 22h7', 1.200) + p(BARK, 'M22 3h4v7h-4z') + roof('M1.500 17L16 3l14.500 14z'),
  dogrun: p('#c2844c', 'M4 28V6h4v22zm20 0V6h4v22z') + p('#fff1bd','M2 12h28v6H2z') + p('#de593b','M9 12h5l-3 6H6zm11 0h5l-3 6h-5z') + p('#ffcc56','M3 3h6v5H3zm20 0h6v5h-6z'),
  dogpond: p('#53c8dc','M2 20Q5 10 16 13Q30 11 30 21Q26 29 14 28Q2 28 2 20Z') + p('#fbdfa4','M7 17L4 5L10 17L13 3L13 17Z') + p('#ffca44','M20 17a6 6 0 1 1 1 0Z'),
  well: line('#935c37','M6 22V10M26 22V10',3) + p(OWN,'M1 12L16 2L31 12Z') + p('#c1b09c','M3 19H29V28Q16 32 3 28Z') + p('#66c4de','M3 19Q16 13 29 19Q16 25 3 19Z') + mark('#6c5a48','M4 25H28M12 22V25M20 25V29'),
  playground: p('#fff0d0', 'M4 14h24v16H4z') + p('#1d1512', 'M7 30v-7c0-7 11-7 11 0v7z') + roof('M1 16L11 3h10l10 13z') + `<g transform="translate(9 12) scale(.62)">${dachshund}</g>`,
  dog: dachshund,
  market: p('#fff0d0', 'M5 13h22v17H5z') + p(WOOD, 'M3 21h26v9H3z') + dot(RED, 9, 19, 2.800) + dot('#7fbf3f', 16, 19, 2.800) + dot(GOLD, 23, 19, 2.800) + p('#f6ecd8', 'M4 3h24l3 9c0 4-6 4-6 0 0 4-6 4-6 0 0 4-6 4-6 0 0 4-6 4-6 0 0 4-6 4-6 0z') + p(RED, 'M9.500 3h4L13 12c0 4-6 4-6 0zM18.500 3h4L25 12c0 4-6 4-6 0z'),
  orchard: p(BARK, 'M14 18h4v12h-4z') + p('#5f9a35', 'M16 2c7-1 9 4 9 6 6 2 5 12-3 12H10C2 20 1 10 7 8c0-2 2-7 9-6z') + dot(RED, 10, 13, 2.500) + dot(RED, 17, 8, 2.500) + dot(RED, 22, 14, 2.500),
  hopyard: line(WOOD, 'M6 3v27M26 3v27M4 5h24', 1.800) + `<g transform="translate(5.500 5) scale(.66)">${p('#9cbf4a', 'M16 3c-9 0-10 10-7 17 2 5 5 8 7 11 2-3 5-6 7-11 3-7 2-17-7-17z') + mark('#5f9a35', 'M9 12c3 4 5 3 7 1 2 2 4 3 7-1M10 20c3 3 4 2 6 0 2 2 3 3 6 0', 2.400)}</g>` + p('#5f9a35', 'M16 9c-3-4-7-3-8-1 3 3 6 3 8 1 2 2 5 2 8-1-1-2-5-3-8 1z'),
  brewery: p(WOOD, 'M7 3h18c4 8 4 18 0 26H7C3 21 3 11 7 3z') + mark(BARK, 'M12 4c-2 8-2 16 0 24M20 4c2 8 2 16 0 24', 1.300) + p(SHADE, 'M5 8h22v3H5zM5 21h22v3H5z') + dot('#f3a62d', 16, 16, 2.800),
  inn: line(BARK, 'M4 30V4h24', 2) + mark(INK, 'M11 5v4M23 5v4', 1.500) + p('#fff0d0', 'M7 9h21v20H7z') + `<g transform="translate(9 11) scale(.56)">${mug}</g>`,
  barracks: battlement(STONE, 1.500, 3, 29, 30) + p(RED, 'M6 10h20v17l-10-4-10 4z') + `<g transform="translate(6 7) scale(.62)">${turn(45, sword) + turn(-45, sword)}</g>`,
  wall: battlement(STONE, 1.500, 7, 29, 28) + mark(SHADE, 'M2 16h28M2 22h28M10 11v5M20 11v5M6 16v6M16 16v6M26 16v6M10 22v6M20 22v6', 1.700),
  gate: battlement(STONE, 2, 4, 28, 30) + p('#1d1512', 'M8 30V19c0-9 16-9 16 0v11z') + mark(WOOD, 'M12 14v16M16 12.500V30M20 14v16M8 19h16M8 25h16', 1.900),
  tower: p(STONE, 'M9 30V13h14v17z') + battlement('#d3d7df', 6, 5, 20, 14) + p('#1d1512', 'M14.500 18h3v6h-3z') + mark(SHADE, 'M10 17h3M19 21h3M10 26h3', 1.700),
  trap: p('#6b4426', 'M1.500 19c2-7 27-7 29 0 0 11-29 11-29 0z') + p('#1d1512', 'M5 19c3-5 19-5 22 0-2 7-20 7-22 0z') + [9, 16, 23].map((x) => p('#f0c283', `M${x - 3} 23l3-17 3 17z`)).join(''),
  fort: p(STONE, 'M9 30V15h14v15z') + battlement('#d3d7df', 2, 11, 9, 30) + battlement('#d3d7df', 21, 11, 9, 30) + p('#1d1512', 'M13 30v-6c0-4 6-4 6 0v6z') + line(BARK, 'M16 15V3', 1.200) + p(OWN, 'M16.500 3l8 3-8 3z'),
  // Soldiers: a face, a hat and the weapon that tells them apart.
  peasant: face + p('#f2c14e', 'M1.500 12c3-3 6-2 6-3C8 2 18 2 18.500 9c0 1 3 0 6 3-6 3-17 3-23 0z') + mark(RED, 'M8 9.500h10', 2) + line(WOOD, 'M27 30V9', 1.800) + mark(INK, 'M23 3v5c0 3 8 3 8 0V3M27 3v7', 3.400) + mark(STEEL, 'M23 3v5c0 3 8 3 8 0V3M27 3v7', 1.600),
  spear: face + p(STEEL, 'M2 13c4-1 4-8 11-8s7 7 11 8c-5 2-17 2-22 0z') + line(WOOD, 'M27.500 30V10', 1.800) + p(STEEL, 'M27.500 1l3.500 6-3.500 5-3.500-5z'),
  archer: p('#4f8f3c', 'M13 3c-7 1-10 8-9 19h18C23 11 20 4 13 3z') + dot(SKIN, 13, 15, 5.500) + p(OWN, 'M3 30c0-6 4-9 10-9s10 3 10 9z') + mark(INK, 'M11 15.500v.5M15.500 15.500v.5', 2) + line(WOOD, 'M23 3c9 6 9 20 0 26', 2) + mark('#fff', 'M23 3v26', 1.200),
  knight: p(OWN, 'M12 6C9-1 21-1 22 7c-3-2-6-2-10-1z') + p(OWN, 'M3 30c0-6 4-9 10-9s10 3 10 9z') + p(STEEL, 'M5 22V13c0-10 16-10 16 0v9l-8 3z') + mark(INK, 'M7 14h12', 2.800) + mark(INK, 'M13 14v9', 1.300) + `<g transform="translate(16 5) scale(.78)">${sword}</g>`,
  templar: p('#f6ecd8', 'M4 14C4 1 24 1 24 14v11l-10 5-10-5z') + mark(INK, 'M7 13h5M16 13h5', 3) + mark(RED, 'M14 16v11M9 20.500h10', 3.200) + `<g transform="translate(16.500 4) scale(.8)">${sword}</g>`,
  rider: p('#a5673a', 'M9 30c0-7 3-9 3-13l-6 3c-3 1-5-3-3-5l8-9 1-5 4 3c9 1 13 10 12 26z') + p(BARK, 'M16 4c9 1 13 10 12 26h-4c1-10-2-18-8-22z') + mark(INK, 'M11 11v.5', 2.600) + mark(GOLD, 'M8 12l4 6M12 17c4 0 6-2 7-6', 1.900),
  bomber: dot('#3b4152', 14, 19, 11) + mark('#8f9bb8', 'M7 18c0-4 3-6 5-6', 2.400) + p('#3b4152', 'M18 7l5 4-3 4-6-4z') + line(WOOD, 'M21 8c1-4 4-4 5-3', 1.500) + p('#ff8a2b', 'M27 0l1 3 3 0-2 3 1 3-3-1-3 2 0-4-2-2 3-1z'),
  medic: face + p('#fffaf0', 'M4 14C4 1 22 1 22 14c-5-4-13-4-18 0z') + p('#fffaf0', 'M17 17h14v14H17z') + mark('#3f9a55', 'M24 19.500v9M19.500 24h9', 3.600),
  ram: p(BARK, 'M2 19h22v5H2z') + p(OWN, 'M1 10L6 2h13l5 8z') + line(WOOD, 'M5 10v9M20 10v9', 1.600) + p(WOOD, 'M1 12h20v6H1z') + p(STEEL, 'M20 10h5l6 5-6 5h-5z') + dot(WOOD, 7, 26, 4) + dot(WOOD, 19, 26, 4),
  catapult: p(BARK, 'M3 20h26v4H3z') + line(WOOD, 'M11 20l5-10 5 10', 2) + line(WOOD, 'M26 21L9 7', 2.400) + p(WOOD, 'M3 7c0 7 9 7 10 1z') + dot(STONE, 7.500, 5, 4) + wheels(26),
  king: dot(SKIN, 16, 17, 7.500) + p('#a92f3d', 'M4 31c0-7 5-9 12-9s12 2 12 9z') + p('#f6ecd8', 'M8 24c4 4 12 4 16 0v4c-4 3-12 3-16 0z') + mark(INK, 'M13.500 18v.5M18.500 18v.5', 2) + `<g transform="translate(6.500 0) scale(.6)">${crown}</g>`,
  // The state of the realm.
  people: dot(SKIN, 22, 11, 5) + p('#a92f3d', 'M14 28c0-7 3-10 8-10s9 3 9 10z') + dot(SKIN, 11, 12, 6) + p(OWN, 'M1 30c0-7 4-10 10-10s10 3 10 10z'),
  village: line(BARK, 'M22 16V2', 1.500) + p(OWN, 'M22.500 2l8 3.500-8 3.500z') + p('#fff0d0', 'M5 18h20v12H5z') + p(BARK, 'M12.500 30v-7h5v7z') + p(RED, 'M1.500 19.500L15 8l13.500 11.500z'),
  // Orders and signs.
  crown,
  shield: shield + `<g transform="translate(8 8) scale(.5)">${crown}</g>`,
  fight: turn(45, sword) + turn(-45, sword),
  flag: line(BARK, 'M7 30V3', 1.800) + p('#f6ecd8', 'M8 4c6-3 10 3 20 0v14c-10 3-14-3-20 0z'),
  up: p('#5fae45', 'M16 2l13 14h-7v13H10V16H3z') + mark('#c5ec9d', 'M9 14l7-7.500', 1.800),
  raze: p(STONE, 'M2 30v-8h9v3h5v5z') + mark(SHADE, 'M2 26h9M7 22v4', 1.500) + `<g transform="translate(3 -2) rotate(40 16 16)">${p(WOOD, 'M14.500 11h3v18h-3z') + p(RED, 'M8 4h16v8H8z')}</g>`,
  scroll: p('#fff0c4', 'M7 5h18v21H7z') + p('#e2bd7c', 'M4 3h24v4H4zM4 25h24v4H4z') + mark('#8a5228', 'M11 11h10M11 15h10M11 19h5', 1.700) + dot(RED, 21, 20.500, 2.800),
} satisfies Record<string, string>;
export const glyph = (k: keyof typeof GLYPH) => draw(GLYPH[k]);

const mix = (c: string, to: number[], k: number) => '#' + [1, 3, 5].map((i, n) => Math.round(parseInt(c.slice(i, i + 2), 16) * (1 - k) + to[n] * k).toString(16).padStart(2, '0')).join('');
const fade = (id: string, stops: string) => `<linearGradient id="lit${id}" x1=".2" y1="0" x2=".7" y2="1">${stops}</linearGradient>`;
/** The gradients of all icons, once for the page. The picture is empty but not hidden, since a hidden one gives no paint. */
export const DEFS = `<svg style="position:absolute;width:0;height:0;pointer-events:none" aria-hidden="true"><defs>${fade('own', '<stop stop-color="#fff" stop-opacity=".38"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#1c0d04" stop-opacity=".38"/>')}${[...lit].map((c) => fade(c.slice(1), `<stop stop-color="${mix(c, [255, 250, 225], .42)}"/><stop offset=".45" stop-color="${c}"/><stop offset="1" stop-color="${mix(c, [58, 22, 10], .34)}"/>`)).join('')}</defs></svg>`;
if (typeof document !== 'undefined') document.body.insertAdjacentHTML('beforeend', DEFS);
