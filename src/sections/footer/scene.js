/* Footer street: everything the code needs to know about the artwork.
 *
 * Coordinates are pixels in the 2172×724 scene (the background panorama).
 * Sprite frames are boxes on the sprite sheet (assets-src/footer/sprites.png, also 2172×724):
 *   [x, y, w, h, ax, ay]  ax/ay = the frame's anchor (0–1): feet for things that stand,
 *                         the body's centre for things in flight, the hook for things that hang.
 * The sheet ships at SHEET.q of its size (see scripts/footer-assets.mjs).
 */
export const SCENE = { w: 2172, h: 724 };
export const SHEET = { q: 0.6 };

export const F = {
  // Sparrow
  'bird-sit': [44, 86, 109, 91, 0.5, 0.97],
  'bird-look': [190, 82, 96, 95, 0.55, 0.97],
  'bird-crouch': [327, 116, 119, 60, 0.5, 0.97],
  'bird-up': [470, 36, 120, 141, 0.45, 0.62],
  'bird-level': [614, 94, 132, 78, 0.5, 0.5],
  'bird-down': [766, 108, 121, 88, 0.5, 0.4],
  'bird-glide': [914, 88, 145, 66, 0.5, 0.5],
  // Pigeon
  'pig-stand': [1128, 84, 129, 107, 0.5, 0.97],
  'pig-peck': [1295, 114, 136, 71, 0.45, 0.97],
  'pig-stand2': [1466, 82, 119, 107, 0.5, 0.97],
  'pig-walk': [1633, 82, 123, 109, 0.5, 0.97],
  'pig-up': [1814, 31, 129, 148, 0.5, 0.6],
  'pig-fly': [1969, 98, 157, 105, 0.5, 0.5],
  // Monkey (anchor = where it sits on the wire; the tail hangs below)
  'mk-sit': [44, 278, 161, 174, 0.62, 0.8],
  'mk-scratch': [264, 268, 162, 187, 0.66, 0.81],
  'mk-curl': [478, 278, 181, 147, 0.66, 0.97],
  'mk-jump': [701, 251, 273, 169, 0.55, 0.55],
  // Dog
  'dog-sleep': [1028, 326, 217, 88, 0.5, 0.97],
  'dog-ear': [1281, 290, 228, 124, 0.5, 0.97],
  'dog-head': [1549, 298, 233, 117, 0.5, 0.97],
  'dog-wag': [1837, 295, 258, 125, 0.55, 0.97],
  // Chai seller (anchor under his head, so poses line up)
  'chai-stand': [1469, 485, 155, 208, 0.54, 1],
  'chai-pour': [1671, 484, 210, 215, 0.66, 1],
  'chai-give': [1930, 493, 212, 201, 0.41, 1],
  // Temple bell (hangs from its top ring) and its chain
  bell: [1200, 514, 127, 176, 0.5, 0.02],
  chain: [1378, 539, 33, 127, 0.5, 0.02],
};
// Ten prayer flags, hung from the middle of their top edge.
for (let i = 0; i < 10; i++) {
  const xs = [39, 152, 269, 385, 497, 607, 721, 831, 940, 1059];
  F[`flag-${i}`] = [xs[i], 556, 95, 92, 0.5, 0.06];
}

/* ---------- Telephone wires ----------
 * Insulator pins on the four poles, read off the background. Each wire is a chain of spans
 * from pole to pole; every span is its own little string that sags, sways and gets pushed around. */
const P = {
  up: [
    [112, 134, 202, 134],
    [660, 155, 733, 155],
    [1242, 140, 1316, 140],
    [1972, 140, 2053, 140],
  ],
  low: [
    [132, 170, 185, 170],
    [677, 187, 713, 187],
    [1250, 182, 1305, 182],
    [1980, 181, 2045, 181],
  ],
};
const chain = (pins, side, sags, edgeY) => {
  const pts = [[-30, edgeY], ...pins.map((p) => (side ? [p[2], p[3]] : [p[0], p[1]])), [2202, edgeY + 6]];
  return pts.slice(1).map((b, i) => ({ a: pts[i], b, sag: sags[i] }));
};
export const WIRES = [
  ...chain(P.up, 0, [10, 38, 44, 50, 8], 150),
  ...chain(P.up, 1, [14, 54, 62, 66, 12], 156),
  ...chain(P.low, 0, [8, 30, 36, 40, 10], 182),
];

// The prayer-flag string, hung between the lower crossarms of the middle poles.
export const FLAG_LINE = { a: [713, 190], b: [1250, 185], sag: 88, flags: 13 };

/* ---------- Where things sit ----------
 * Perches: wire spans are WIRES indexes; `y` instead means a fixed ledge (the house roof). */
export const PERCHES = [
  { wire: 1, x: 300 },
  { wire: 1, x: 336, flip: true },
  { wire: 6, x: 560 },
  { wire: 2, x: 1110, flip: true },
  { wire: 7, x: 1180 },
  { wire: 3, x: 1490 },
  { wire: 3, x: 1532, flip: true },
  { wire: 8, x: 1700 },
  { wire: 3, x: 1860, flip: true },
  { wire: 6, x: 410 },
  { wire: 8, x: 1600, flip: true },
  { wire: 2, x: 1020 },
  { y: 262, x: 1372 }, // ridge of the house roof
  { y: 262, x: 1330, flip: true },
];
export const BIRDS = 8;

export const MONKEYS = [
  { wire: 2, x: 892, s: 0.4 },
  { wire: 2, x: 960, s: 0.31, flip: true },
];

export const SPOTS = {
  ground: 652, // where the pigeons walk
  grain: [770, 900], // the scattered grain they peck at
  pigeonRange: [560, 1140],
  pigeons: [770, 836, 880],
  dog: [712, 625],
  seller: [1042, 578],
  counter: 531, // the seller is hidden below this line
  stall: [893, 425, 270, 107], // the inside of the stall (seller is clipped to it)
  kettle: [953, 486],
  bellPivot: [2052, 388],
  lens: [476, 486],
  lantern: [1201, 446],
  lamp: [1834, 368],
  headlight: [1582, 540],
};

// Things you can press, for both the pointer and the keyboard: [x, y, w, h].
export const HOTSPOTS = {
  bell: [2000, 380, 106, 128],
  camera: [376, 452, 190, 206],
  scooter: [1532, 520, 190, 128],
  chai: [893, 425, 272, 135],
  dog: [650, 575, 130, 56],
};
