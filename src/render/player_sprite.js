// player_sprite.js
// The hooded traveller: the player, drawn in the hex grid's six directions.
//
// The style is the hooded figure from before the Wanderer (see
// docs/character_art.md): a box of a hood with a peak at the back, a short boxy
// cloak with gold trim, two stubby boots, everything closed in one dark ink line.
// Four views are authored (s, se, ne, n); sw and nw are se and ne mirrored.
// Its moves: idle (a breath, blinks, a glance about), walking, the work swings,
// attacking, foraging, building, sitting, sleeping, climbing, rowing, and the
// moods: eating, waving, cheering, being hurt and falling.
//
// Every grid is a list of rows, one letter per pixel, '.' for nothing, drawn at
// (x0, y0) from the feet. The pen mirrors about the figure's centre line, so a
// turn never shifts the figure a pixel sideways.
//
// The cloak is not a worn slot: donning one is permanent (`state.cloak`), and its
// colour is the player's chosen colour (`state.playerColor`, see CLOAK_COLORS).
// Without one, the traveller wears an undyed wool hood and cloak.
//
// Equipped slots:
//   head    : amulet | null
//   hand    : staff | stone_knife | stone_axe | stone_hammer | iron_axe | pickaxe | bow | sword | null
//   offhand : shield | null
//   body    : hide_armor | iron_mail | null
//   feet    : boots | null
//   pack    : basket | leather_pack | cart | null


// ------------------------------------------------------------------ palettes

const TEAL = { a: '#8ae8d0', b: '#3fae9f', c: '#25687a' };
const GOLD = { a: '#ffe08a', b: '#e0a640', c: '#a0642a' };
const RED = { a: '#ff9a94', b: '#d8434e', c: '#8a2236' };

/**
 * The colours a player can choose for their cloak. Each comes with the scarf that
 * suits it, so the figure always keeps exactly one accent.
 */
export const CLOAK_COLORS = [
  { id: 'crimson', name: 'Crimson', scarf: TEAL, cloak: { o: '#2a1626', h: '#ec7a5c', l: '#c8443f', m: '#922d3e', s: '#5f1e37' } },
  { id: 'amber', name: 'Amber', scarf: TEAL, cloak: { o: '#33200f', h: '#ffc66a', l: '#e08c32', m: '#ad5f26', s: '#73391b' } },
  { id: 'rose', name: 'Rose', scarf: TEAL, cloak: { o: '#381525', h: '#ffb4c4', l: '#e67c9a', m: '#b65074', s: '#7c3052' } },
  { id: 'forest', name: 'Forest', scarf: GOLD, cloak: { o: '#132219', h: '#9ad67e', l: '#55a052', m: '#33703f', s: '#1f472d' } },
  { id: 'ocean', name: 'Ocean', scarf: GOLD, cloak: { o: '#141a36', h: '#86bdf2', l: '#4479cc', m: '#2c5199', s: '#1d3468' } },
  { id: 'plum', name: 'Plum', scarf: GOLD, cloak: { o: '#1f1430', h: '#cf98e8', l: '#9558bf', m: '#693a91', s: '#442462' } },
  { id: 'slate', name: 'Slate', scarf: RED, cloak: { o: '#15161e', h: '#a4aec2', l: '#6b7690', m: '#4a5268', s: '#30354a' } },
  { id: 'snow', name: 'Snow', scarf: RED, cloak: { o: '#3a3430', h: '#ffffff', l: '#e6e0d4', m: '#c0b6a4', s: '#8e8474' } },
];
export const DEFAULT_COLOR = 'crimson';
export const cloakColor = id => CLOAK_COLORS.find(c => c.id === id) || CLOAK_COLORS[0];


const INK = '#1b1420';
/** Undyed wool: the cloak before you buy one in your colour. */
const WOOL = { h: '#c99c6c', l: '#a67a52', m: '#7c573b', s: '#553a28' };
const TRIM = { g: '#e2c26b', G: '#fff0a8' };
const SKIN = { F: '#eccca2', f: '#cf9f72' };
/** What shows where the cloak hangs open: the tunic, or the armour over it. */
const CHEST = {
  tunic: { t: '#e2d2ac', T: '#ad9470' },
  hide_armor: { t: '#d39a5c', T: '#8a5630' },
  iron_mail: { t: '#9aa8bc', T: '#5e6a80' },
};
/** Feet: lit and shaded, and the shin above them (q). */
const FEET = {
  boots: { B: '#b07a48', b: '#7a4a2a', q: '#7a4a2a' },
  bare: { B: '#9a8470', b: '#5e4c42', q: '#4f4568' },
};

/** Wood, stone, steel, leather, straw, gold: the gear. */
const GEAR = {
  O: INK,
  w: '#d29a62', W: '#9a6238', d: '#5e3a22',
  t: '#e2d0a2',
  r: '#e4ded2', R: '#a9a196', X: '#6e675f',
  S: '#f6f8fb', E: '#c2d0de', D: '#7a8ca4', I: '#46526a',
  c: '#73eff7',
  g: '#f6cf6e', G: '#b8862f',
  L: '#a06a3e', l: '#cf9150', J: '#5c361a',
  y: '#f2d27a', Y: '#c98a3e', j: '#8a5630',
  V: '#9fbf72', v: '#5f8048',
  a: '#d8434e', A: '#ff9a94',
};

const SHADOW = 'rgba(20, 16, 30, 0.32)';
const SMEAR = 'rgba(255, 246, 222, 0.8)';
const SMEAR_SOFT = 'rgba(255, 246, 222, 0.45)';
const SLEEP_Z = '#e8e4ff';
const LEAVES = ['#a7f070', '#38b764'];
const CHIPS = [GEAR.w, GEAR.g];
const SPARKS = [GEAR.S, GEAR.g];

const cloakOf = id => {
  const c = (CLOAK_COLORS.find(x => x.id === id) || CLOAK_COLORS[0]).cloak;
  return { h: c.h, l: c.l, m: c.m, s: c.s };
};

// ------------------------------------------------------------------ pen

/** A pen at (ox, oy) that mirrors about the line between ox - 1 and ox when f < 0. */
function makePen(ctx, f, ox, oy) {
  ox = Math.round(ox);
  oy = Math.round(oy);
  const put = (c, dx, dy, w = 1, h = 1) => {
    if (!c) return;
    ctx.fillStyle = c;
    ctx.fillRect(f > 0 ? ox + dx : ox - dx - w, oy + dy, w, h);
  };
  const grid = (g, pal, dx = 0, dy = 0) => {
    const { rows, x0, y0 } = g;
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j];
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch === '.') continue;
        put(pal[ch], x0 + i + dx, y0 + j + dy);
      }
    }
  };
  return { put, grid, f, ctx, ox, oy };
}

const G = (x0, y0, rows) => ({ x0, y0, rows });

// ------------------------------------------------------------------ the views
//
// k ink · h l m s cloak (highlight, lit, main, shade) · g G gold trim
// F f skin · e eye · t T what shows under the cloak

const VIEWS = {
  // Facing you.
  s: {
    head: G(-5, -16, [
      '...kk.....',
      '..khlkk...',
      '..khlmmk..',
      '..klFFsk..',
      '..keFFek..',
      '..kfFFfk..',
      '..kkkkkk..',
    ]),
    body: G(-5, -9, [
      '.khlgGmsk.',
      '.klmmmmsk.',
      '.klmmmmsk.',
      '.klmtTmsk.',
      '.klmtTmsk.',
      '.kggtTggk.',
      '.kkkkkkkk.',
    ]),
    kick: null,
    // Legs: the x of each two-wide leg, far then near, and how they travel.
    legs: { far: -3, near: 0, travel: 'lift' },
    hand: [-5, -6],
    eyes: [[-2, -12], [1, -12]],
    mouthY: -11,
    amulet: [[-1, -8], [0, -8], [-1, -7, 'stone']],
  },
  // Three-quarters, facing you and to the right.
  se: {
    head: G(-5, -16, [
      '...kk.....',
      '...kmmk...',
      '..khlmmk..',
      '..klFFFk..',
      '..ksFFek..',
      '..ksffFk..',
      '..kkkkkk..',
    ]),
    body: G(-5, -9, [
      '.khlmmgGk.',
      '.klmmmmsk.',
      '.klmmmmsk.',
      '.klmmmtTk.',
      '.klmmmtTk.',
      '.kggggtTk.',
      '.kkkkkkkk.',
    ]),
    kick: G(-5, -5, ['k', 'k']),
    legs: { far: -3, near: 0, travel: 'stride' },
    hand: [4, -6],
    eyes: [[1, -12]],
    mouthY: -11,
    amulet: [[1, -8], [1, -7, 'stone']],
  },
  // Three-quarters, facing away and to the right.
  ne: {
    head: G(-5, -16, [
      '...kk.....',
      '...kmmk...',
      '..khlmmk..',
      '..klmmsk..',
      '..klmmFk..',
      '..kmmmfk..',
      '..kkkkkk..',
    ]),
    body: G(-5, -9, [
      '.khlmtTsk.',
      '.klmmmmsk.',
      '.klmmmmsk.',
      'kllmmmmsk.',
      'klmmmmssk.',
      'kggggggsk.',
      '.kkkkkkkk.',
    ]),
    kick: G(-6, -6, ['.k', 'km', 'kg', '.k']),
    legs: { far: -3, near: 0, travel: 'stride' },
    hand: [4, -6],
    eyes: [],
    amulet: [[0, -9]],
    back: true,
  },
  // Facing away.
  n: {
    head: G(-5, -16, [
      '.....kk...',
      '...kklmk..',
      '..khlmmk..',
      '..klmmsk..',
      '..klmssk..',
      '..kmmssk..',
      '..kkkkkk..',
    ]),
    body: G(-5, -9, [
      '.khltTmsk.',
      '.klmmmmsk.',
      '.klmmmmsk.',
      '.klmmmssk.',
      '.klmmmssk.',
      '.kggggggk.',
      '.kkkkkkkk.',
    ]),
    kick: null,
    legs: { far: -3, near: 0, travel: 'lift' },
    hand: [4, -6],
    eyes: [],
    amulet: [[-1, -9], [0, -9]],
    back: true,
  },
};

for (const [k, v] of Object.entries(VIEWS)) v.name = k;

/** Which authored view each of the six directions uses, and whether it is mirrored. */
export const DIRS = {
  s: ['s', 1], se: ['se', 1], ne: ['ne', 1], n: ['n', 1], nw: ['ne', -1], sw: ['se', -1],
};
export const DIR_ORDER = ['n', 'ne', 'se', 's', 'sw', 'nw'];

/** Where each direction points on screen, in degrees (y down). */
const ANGLE = { n: -90, ne: -30, se: 30, s: 90, sw: 150, nw: -150 };
const gap = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

/**
 * The direction from one screen point toward another, as one of the six. It
 * holds on to the way it was already facing until the new way is clearly
 * better, so a walk that zig-zags across the hexes does not flip every step.
 */
export function dirToward(dx, dy, prev = null, stick = 20) {
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return prev || 's';
  const a = Math.atan2(dy, dx) * 180 / Math.PI;
  let best = 's';
  // On a tie, turn toward the viewer.
  for (const d of ['s', 'se', 'sw', 'n', 'ne', 'nw']) if (gap(a, ANGLE[d]) < gap(a, ANGLE[best])) best = d;
  if (prev && ANGLE[prev] != null && gap(a, ANGLE[prev]) <= 30 + stick) return prev;
  return best;
}

// ------------------------------------------------------------------ gear grids

const SHIELD = G(0, 0, [
  '.OOO.',
  'OwwWO',
  'OwSWO',
  'OwEdO',
  'OWddO',
  '.OOO.',
]);
const PACK_SIDE = {
  basket: ['.OOOO', 'OyyyO', 'OYjYO', 'OjYjO', 'OYjYO', '.OOOO'],
  leather_pack: ['.OOOO', 'OVVvO', 'OOOOO', 'OlLLO', 'OlgJO', '.OOOO'],
};
const PACK_BACK = {
  basket: ['.OOOOO.', 'OyyyyyO', 'OYjYjYO', 'OjYjYjO', 'OYjYjYO', '.OOOOO.'],
  leather_pack: ['.OOOOO.', 'OVVVvvO', 'OOOOOOO', 'OlLLLJO', 'OlLgLJO', '.OOOOO.'],
};

/** The hand cart, side-on and from behind; it trails along on the ground. */
const CART_SIDE = [
  '...OOOOO......',
  '..OAABCCO.....',
  '.OOOOOOOOO....',
  '.OwwwwwwwO....',
  '.OWdWWWdWOOOOO',
  '.OOOOOOOOOwwwO',
  '...OOO....OOO.',
  '..OEDEO.......',
  '..ODIDO.......',
  '..OEDEO.......',
  '...OOO........',
];
const CART_BACK = [
  '...OOOOOOO...',
  '..OAABBCCCO..',
  '.OOOOOOOOOOO.',
  '.OwwwwwwwwWO.',
  'OOWdWWWWWdWOO',
  'OEOOOOOOOOOEO',
  'ODO.......ODO',
  'OEO.......OEO',
  '.O.........O.',
];


/** Held items, upright, with the cell under the hand. Rotated for swings. */
const ITEMS = {
  staff: { grip: [0, 5], rows: ['dd', 'wd', 'wd', 'tt', 'Wd', 'Wd', 'Wd', 'Wd', 'Wd', 'Wd', 'dd'] },
  sword: { grip: [1, 8], rows: ['.S.', '.SD', '.ED', '.ED', '.ED', '.ED', '.ED', 'GgG', '.d.', '.g.'] },
  bow: { grip: [2, 5], rows: ['.d.', 't.w', 't.w', 't.W', 't.W', 't.L', 't.W', 't.W', 't.w', 't.w', '.d.'] },
  iron_axe: { grip: [0, 6], rows: ['dES', 'wEc', 'WDE', 'W..', 'W..', 'W..', 'W..', 'd..'] },
  stone_axe: { grip: [0, 4], rows: ['tRr', 'wXr', 'W..', 'W..', 'W..', 'd..'] },
  pickaxe: { grip: [2, 5], rows: ['DEwES', 'D.W.c', '..W..', '..W..', '..W..', '..W..', '..d..'] },
  stone_hammer: { grip: [1, 4], rows: ['XRr', 'XRr', '.t.', '.W.', '.W.', '.d.'] },
  iron_hammer: { grip: [1, 4], rows: ['DES', 'DES', '.t.', '.W.', '.W.', '.d.'] },
  stone_knife: { grip: [0, 2], rows: ['r', 'R', 'd', 'd'] },
  spear: { grip: [1, 7], rows: ['.r.', 'rRX', '.R.', '.t.', '.w.', '.W.', '.W.', '.W.', '.W.', '.W.', '.W.', '.d.'] },
  yew_bow: { grip: [2, 5], rows: ['.g.', 't.r', 't.w', 't.w', 't.w', 't.g', 't.w', 't.w', 't.w', 't.r', '.g.'] },
  berry: { grip: [0, 0], rows: ['aA', 'aa'] },
};

function rotateItem(item, orient) {
  const { rows } = item;
  const R = rows.length;
  const C = Math.max(...rows.map(r => r.length));
  const cell = (c, r) => rows[r][c] || '.';
  const [gc, gr] = item.grip;
  if (orient === 'up') return { rows, grip: [gc, gr] };
  if (orient === 'down') {
    const out = [];
    for (let r = R - 1; r >= 0; r--) {
      let s = '';
      for (let c = C - 1; c >= 0; c--) s += cell(c, r);
      out.push(s);
    }
    return { rows: out, grip: [C - 1 - gc, R - 1 - gr] };
  }
  const out = [];
  if (orient === 'fwd') {
    for (let c = 0; c < C; c++) {
      let s = '';
      for (let j = 0; j < R; j++) s += cell(c, R - 1 - j);
      out.push(s);
    }
    return { rows: out, grip: [R - 1 - gr, gc] };
  }
  for (let i = 0; i < C; i++) {
    let s = '';
    for (let j = 0; j < R; j++) s += cell(C - 1 - i, j);
    out.push(s);
  }
  return { rows: out, grip: [gr, C - 1 - gc] };
}

function drawItem(pen, id, gx, gy, orient = 'up') {
  const base = ITEMS[id];
  if (!base) return false;
  const it = rotateItem(base, orient);
  pen.grid(G(gx - it.grip[0], gy - it.grip[1], it.rows), GEAR);
  return true;
}

// ------------------------------------------------------------------ outfit

/**
 * Normalize legacy `{ weapon, shield }` or 6-slot equipment snapshots, plus the
 * permanent `cloak` flag and the player's chosen `color`.
 * `staff` belongs in `hand` (mutually exclusive with sword/weapons/tools).
 */
export function normalizeEquipped(eq) {
  if (!eq) {
    return {
      head: null,
      hand: null,
      offhand: null,
      body: null,
      feet: null,
      pack: null,
      chopTool: null,
      mineTool: null,
      cloak: false,
      color: DEFAULT_COLOR,
    };
  }
  let hand = eq.hand ?? eq.weapon ?? null;
  let offhand = eq.offhand ?? eq.shield ?? null;
  if (offhand === 'staff') {
    if (!hand) hand = 'staff';
    offhand = null;
  }
  const chopTool = eq.chopTool ?? (hand === 'iron_axe' || hand === 'stone_axe' ? hand : null);
  const mineTool = eq.mineTool ?? (['pickaxe', 'stone_hammer', 'iron_hammer'].includes(hand) ? hand : null);
  return {
    head: eq.head || null,
    hand,
    offhand,
    body: eq.body || null,
    feet: eq.feet || null,
    pack: eq.pack || null,
    chopTool,
    mineTool,
    cloak: !!eq.cloak,
    color: eq.color || DEFAULT_COLOR,
  };
}


/** The look: cloak colours, chest, feet, and the gear, from the game's worn-gear snapshot. */
function lookOf(eq = {}) {
  eq = eq || {};
  const cloak = eq.cloak ? cloakOf(eq.color) : WOOL;
  const chest = CHEST[eq.body] || CHEST.tunic;
  const feet = eq.feet === 'boots' ? FEET.boots : FEET.bare;
  const pal = { k: INK, e: INK, E: '#6a3440', a: '#f2a48c', V: GEAR.V, v: GEAR.v, ...cloak, ...TRIM, ...SKIN, ...chest, ...feet };
  let hand = eq.hand ?? eq.weapon ?? null;
  let offhand = eq.offhand ?? eq.shield ?? null;
  if (offhand === 'staff') { hand = hand || 'staff'; offhand = null; }
  const pack = eq.pack || null;
  return {
    pal, hand, offhand, pack,
    amulet: eq.head === 'amulet',
    chopTool: eq.chopTool ?? (hand === 'iron_axe' || hand === 'stone_axe' ? hand : null),
    mineTool: eq.mineTool ?? (['pickaxe', 'stone_hammer', 'iron_hammer'].includes(hand) ? hand : null),
  };
}

// ------------------------------------------------------------------ parts

/** Two short legs from under the hem to the feet. Ink first, so they share it. */
function drawLegs(pen, V, pal, hemY, feet) {
  // feet: [{ x, y, fx }] far then near; y is the row of the foot's ink sole (0 on
  // the ground), and fx where the foot itself is, if it reaches past the shin.
  // Ink round the outside and the sole of each leg; between them, the ground shows.
  feet.forEach(({ x, y, fx = x }) => {
    const outer = x < 0 ? x - 1 : x + 2;
    const outerFoot = fx < 0 ? fx - 1 : fx + 2;
    pen.put(INK, outer, hemY, 1, y - hemY);
    pen.put(INK, outerFoot, y - 1, 1, 2);
    pen.put(INK, fx, y, 2, 1);
    pen.put(INK, x, hemY, 2, 1);
  });
  feet.forEach(({ x, y, fx = x }, i) => {
    const h = y - hemY - 1;
    if (h <= 0) return;
    const near = i === 1 || V.legs.travel === 'lift';
    // The shin, then the foot on the bottom row.
    if (h > 1) pen.put(pal.q, x, hemY + 1, 2, h - 1);
    pen.put(near ? pal.B : pal.b, fx, y - 1, 1, 1);
    pen.put(pal.b, fx + 1, y - 1, 1, 1);
  });
}

/** Where the feet are for a walk frame (0-3), or standing. */
function feetFor(V, frame, moving) {
  const { far, near, travel } = V.legs;
  if (!moving) return [{ x: far, y: 0 }, { x: near, y: 0 }];
  if (travel === 'lift') {
    // From the front or back: one foot comes up as it passes the other.
    return [
      { x: far, y: frame === 1 ? -1 : 0 },
      { x: near, y: frame === 3 ? -1 : 0 },
    ];
  }
  // Three-quarters: the feet reach a pixel apart on contact, the passing one lifts.
  // On the backswing the back leg stays under the cloak; only its foot pokes out.
  const reach = frame === 0 ? 1 : frame === 2 ? -1 : 0;
  return [
    reach > 0 ? { x: far, fx: far - 1, y: 0 } : { x: far - reach, y: frame === 3 ? -1 : 0 },
    { x: near + reach, y: frame === 1 ? -1 : 0 },
  ];
}

function drawHead(pen, V, pal, dy, face) {
  // A glance: the head turns for a moment while the body stays put.
  if (face.glance) {
    const turned = { s: ['se', face.glance], se: ['s', 1], ne: ['n', 1], n: ['ne', face.glance] }[V.name];
    if (turned) {
      const p2 = makePen(pen.ctx, turned[1] * pen.f, pen.ox, pen.oy);
      return drawHead(p2, VIEWS[turned[0]], pal, dy, { ...face, glance: 0 });
    }
  }
  pen.grid(V.head, pal, 0, dy);
  if (!V.eyes.length) return;
  // Eyes: open, shut for a blink, or glancing a pixel to one side.
  for (const [ex, ey] of V.eyes) {
    pen.put(pal.F, ex, ey + dy);
    pen.put(face.shut ? pal.f : INK, ex, ey + dy);
  }
  if (face.mouth) pen.put(pal.f, V.eyes.length === 2 ? Math.round((V.eyes[0][0] + V.eyes[1][0]) / 2) : V.eyes[0][0], V.mouthY + dy);
}

/** The cart, trailing on the ground behind; its spokes turn as it rolls. */
function drawCart(pen, view, frame = -1) {
  const turn = frame === 1 || frame === 3;
  if (view === 'se' || view === 'ne') {
    pen.grid(G(-18, -10, CART_SIDE), GEAR);
    pen.put(turn ? GEAR.E : GEAR.D, -15, -3);
    pen.put(turn ? GEAR.D : GEAR.E, -14, -2);
    pen.put(turn ? GEAR.E : GEAR.D, -15, -1);
  } else if (view === 's') {
    pen.grid(G(-10, -9, CART_SIDE.slice(1, 10).map(r => r.slice(0, 5))), GEAR);
  } else {
    pen.grid(G(-6, -10 + (turn ? 1 : 0), CART_BACK), GEAR);
  }
}

function drawPackBehind(pen, view, look, dy, frame = -1) {
  if (!look.pack) return;
  if (look.pack === 'cart') return drawCart(pen, view, frame);
  if (view === 'se') pen.grid(G(-7, -9 + dy, PACK_SIDE[look.pack]), GEAR);
  // From the front, its top corner peeks over the left shoulder.
  if (view === 's') pen.grid(G(-5, -12 + dy, PACK_BACK[look.pack].slice(0, 3)), GEAR);
}

function drawPackOver(pen, view, look, dy) {
  if (!look.pack || look.pack === 'cart') return;
  if (view === 'ne') pen.grid(G(-6, -10 + dy, PACK_SIDE[look.pack]), GEAR);
  if (view === 'n') pen.grid(G(-4, -10 + dy, PACK_BACK[look.pack]), GEAR);
  if (view === 's') {
    // The straps over the shoulders: straw for a basket, leather for a pack.
    const strap = look.pack === 'basket' ? GEAR.j : GEAR.J;
    pen.put(strap, -3, -9 + dy, 1, 2);
    pen.put(strap, 2, -9 + dy, 1, 2);
  }
}

function drawShield(pen, view, look, dy, front) {
  if (look.offhand !== 'shield') return;
  const at = { s: [2, -8, true], se: [-6, -9, false], ne: [3, -9, false], n: [-7, -8, true] }[view];
  if (!at || at[2] !== front) return;
  pen.grid(G(at[0], at[1] + dy, SHIELD.rows), GEAR);
}

function drawAmulet(pen, V, look, dy) {
  if (!look.amulet || !V.amulet) return;
  for (const [x, y, k] of V.amulet) pen.put(k === 'stone' ? GEAR.R : GEAR.g, x, y + dy);
}

/** The held item, carried: upright in the hand, swinging a pixel with the stride. */
function drawCarried(pen, V, look, dy, sway) {
  if (!look.hand) return;
  const [hx, hy] = V.hand;
  const id = look.hand;
  drawItem(pen, id, hx + sway, hy + dy, 'up');
  pen.put(SKIN.F, hx + sway, hy + dy);
}

// ------------------------------------------------------------------ swings

const SWING = {
  side: {
    wind: { hand: [0, -15], orient: 'back' },
    strike: { hand: [6, -8], orient: 'fwd' },
    follow: { hand: [5, -5], orient: 'down' },
    smear: [[-1, -17], [0, -18], [1, -18], [2, -18], [3, -18], [4, -17], [5, -17], [6, -16], [7, -15], [7, -14], [8, -13], [8, -12], [8, -11], [8, -10], [8, -9]],
    impact: [10, -7],
  },
  front: {
    wind: { hand: [-6, -14], orient: 'up' },
    strike: { hand: [-6, -8], orient: 'down' },
    follow: { hand: [-5, -6], orient: 'down' },
    smear: [[-6, -19], [-7, -18], [-8, -17], [-8, -16], [-9, -15], [-9, -14], [-9, -13], [-9, -12], [-9, -11], [-9, -10], [-8, -9], [-8, -8], [-7, -7]],
    impact: [-6, 1],
  },
  back: {
    wind: { hand: [5, -14], orient: 'up' },
    strike: { hand: [3, -12], orient: 'up' },
    follow: { hand: [3, -11], orient: 'up' },
    smear: [[6, -18], [5, -19], [4, -20], [3, -20], [2, -20], [1, -20], [0, -19], [-1, -18]],
    impact: [1, -20],
  },
};
const swingSet = view => (view === 's' ? SWING.front : view === 'n' ? SWING.back : SWING.side);
const swingKey = p => (p < 0.38 ? 'wind' : p < 0.62 ? 'strike' : 'follow');

function burst(pen, [ix, iy], cols, p) {
  if (p < 0.4 || p > 0.95) return;
  const k = Math.round((p - 0.4) * 8);
  pen.put(cols[0], ix + 1 + k, iy - 1 - (k >> 1));
  pen.put(cols[1], ix + 2 + (k >> 1), iy + 1 - k);
  if (k > 1) pen.put(cols[0], ix + k, iy - 2 - k);
}

function drawSwing(pen, view, id, p, particles, smear = SMEAR) {
  const S = swingSet(view);
  const key = swingKey(p);
  const kf = S[key];
  if (key === 'strike') for (const [dx, dy] of S.smear) pen.put(smear, dx, dy);
  drawItem(pen, id, kf.hand[0], kf.hand[1], kf.orient);
  pen.put(SKIN.F, kf.hand[0], kf.hand[1]);
  if (particles) burst(pen, S.impact, particles, p);
}

/** The body's offset for an action: a lean into the strike, a crouch, a lunge. */
function actionPose(kind, p) {
  if (kind === 'attack') {
    const k = swingKey(p);
    return { dx: k === 'wind' ? -1 : k === 'strike' ? 2 : 1, dy: k === 'wind' ? 0 : 0 };
  }
  if (kind === 'chop' || kind === 'mine') {
    const k = swingKey(p);
    return { dx: k === 'wind' ? -1 : k === 'strike' ? 1 : 0, dy: k === 'strike' ? 1 : 0 };
  }
  if (kind === 'forage') return { dx: 0, dy: p > 0.15 && p < 0.9 ? 2 : 1 };
  if (kind === 'build') return { dx: 0, dy: (p * 2) % 1 > 0.5 ? 1 : 0 };
  return { dx: 0, dy: 0 };
}

/** Building: where the hammer is raised and where it comes down, per view. */
const BUILD = {
  s: { up: { hand: [-5, -11], orient: 'up' }, down: { hand: [-5, -7], orient: 'down' }, spark: [-5, -2] },
  side: { up: { hand: [4, -11], orient: 'up' }, down: { hand: [5, -7], orient: 'fwd' }, spark: [10, -6] },
  n: { up: { hand: [4, -12], orient: 'up' }, down: { hand: [4, -7], orient: 'down' }, spark: [4, -2] },
};

function drawActionHand(pen, view, look, action) {
  const { kind, p } = action;
  if (kind === 'chop') {
    if (look.chopTool) return drawSwing(pen, view, look.chopTool, p, CHIPS);
    // Bare hands: shake the tree, and the leaves come down.
    const push = Math.floor(p * 6) % 2;
    const [hx, hy] = view === 's' ? [-6, -9 - push] : view === 'n' ? [5, -10 - push] : [6 + push, -8];
    pen.put(SKIN.F, hx, hy);
    const drop = Math.round(p * 5);
    const lx = view === 's' ? -8 : view === 'n' ? 7 : 8;
    pen.put(LEAVES[0], lx, -15 + drop);
    pen.put(LEAVES[1], lx + 2, -13 + drop);
    pen.put(LEAVES[0], lx - 1, -11 + drop);
    return;
  }
  if (kind === 'mine') return drawSwing(pen, view, look.mineTool || 'stone_hammer', p, SPARKS);
  if (kind === 'build') {
    // Two taps: the hammer raised on a sleeved arm, then brought down onto the work.
    const B = BUILD[view] || BUILD.side;
    const down = (p * 2) % 1 > 0.5;
    const kf = down ? B.down : B.up;
    const [hx, hy] = kf.hand;
    if (hy < -9) {
      // A raised arm shows the sleeve from the shoulder up to the hand.
      const outer = hx < 0 ? hx - 1 : hx + 1;
      pen.put(INK, outer, hy, 1, -8 - hy);
      pen.put(look.pal.m, hx, hy + 1, 1, -9 - hy);
    }
    drawItem(pen, 'stone_hammer', hx, hy, kf.orient);
    pen.put(SKIN.F, hx, hy);
    if (down) {
      const [sx, sy] = B.spark;
      pen.put(GEAR.g, sx, sy);
      pen.put(GEAR.S, sx + 1, sy - 1);
      if ((p * 2) % 1 < 0.75) pen.put(GEAR.g, sx - 1, sy - 2);
    }
    return;
  }
  if (kind === 'forage') {
    const [hx, hy] = view === 's' ? [-5, -1] : view === 'n' ? [4, -3] : [6, -1];
    pen.put(SKIN.F, hx, hy);
    if (p > 0.35 && p < 0.85) {
      pen.put(GEAR.g, hx + 1, hy - 2);
      pen.put(GEAR.S, hx + 2, hy - 3);
    }
    return;
  }
  // attack
  const hand = look.hand;
  const bow = hand === 'bow' || hand === 'yew_bow';
  if (!hand || hand === 'staff' || hand === 'spear' || bow) {
    const reach = p > 0.3 && p < 0.75 ? 2 : 0;
    const [hx, hy] = view === 's' ? [-5, -7 + reach] : view === 'n' ? [4, -9 - reach] : [5 + reach, -7];
    const orient = view === 's' ? 'down' : view === 'n' ? 'up' : 'fwd';
    if (hand) drawItem(pen, hand, hx, hy, bow ? 'up' : orient);
    pen.put(SKIN.F, hx, hy);
    if (reach) {
      const len = hand && !bow ? 8 : 2;
      const [ix, iy] = view === 's' ? [hx, hy + len] : view === 'n' ? [hx, hy - len] : [hx + len, hy];
      pen.put(GEAR.S, ix, iy);
      for (const [a, b] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) pen.put(SMEAR, ix + a, iy + b);
      pen.put(GEAR.g, ix + 1, iy - 1);
    }
    return;
  }
  drawSwing(pen, view, hand, p, hand === 'sword' ? null : CHIPS, hand === 'sword' ? SMEAR : SMEAR_SOFT);
}

// ------------------------------------------------------------------ poses

/** Sitting: the same head, a cloak pooled on the ground, the boots peeping out. */
const SEATED = {
  s: G(-6, -6, [
    '..khlgGmsk..',
    '..klmmmmsk..',
    '..klmtTmsk..',
    '.khlmtTmssk.',
    'khlmmtTmmssk',
    'kgggkBbkgggk',
    '.kkkkkkkkkk.',
  ]),
  se: G(-5, -6, [
    '.khlmmgGk..',
    '.klmmmmsk..',
    '.klmmmtTk..',
    '.klmmmmmmsk',
    'kgggggggggk',
    '.kkkkkkkBbk',
    '........kk.',
  ]),
  ne: G(-5, -6, [
    '.khlmmmsk..',
    '.klmmmmsk..',
    '.klmmmmsk..',
    '.klmmmmmsk.',
    '.klmmmmmmsk',
    'kggggggggsk',
    '.kkkkkkkkkk',
  ]),
  n: G(-5, -6, [
    '.khlmmmsk.',
    '.klmmmmsk.',
    '.klmmmmsk.',
    'khlmmmmssk',
    'klmmmmmssk',
    'kggggggggk',
    '.kkkkkkkk.',
  ]),
};

/** Lying asleep on a bedroll under the cloak, head on the pack. Faces right. */
/** Lying down, asleep or fallen: hood on the left, boots on the right. Faces right. */
const LYING = G(-9, -5, [
  '.kkkkk............',
  'khllmk.kkkkkkk....',
  'klFFFkkkhllmmmkk..',
  'kFffFkkhlmmmmmssk.',
  'kfFFFkklmmmmmsskBk',
  '.kkkkkkkkkkkkkkkk.',
]);
/**
 * Asleep: the lying pose, the hood pulled down over the face. Its brim shades
 * most of it (shaded skin, the shut eyes a dark line in the shadow); only the
 * chin catches the light. At the crown, the end furthest from the body, the
 * hood comes further down, slanting across the face.
 */
const ASLEEP = G(-9, -5, [
  '.kkkkk............',
  'khllmk.kkkkkkk....',
  'kmmmskkkhllmmmkk..',
  'kmsEfkkhlmmmmmssk.',
  'ksfFFkklmmmmmsskBk',
  '.kkkkkkkkkkkkkkkk.',
]);
/** A Z, big and small, for sleep. */
const ZED = { 4: [[0, 0, 4], [2, 1, 1], [1, 2, 1], [0, 3, 4]], 3: [[0, 0, 3], [1, 1, 1], [0, 2, 3]] };

/**
 * Climbing a ladder, facing the cliff (the view is the way to the wall). Hand over
 * hand: one arm reaches high while the opposite knee comes up, then they swap,
 * and the body rises a pixel between holds. From the front you see the face
 * looking up the ladder; three-quarters, the far hand reaches over the hood.
 */
function drawClimb(pen, view, look, legT, face) {
  const V = VIEWS[view];
  const pal = look.pal;
  const c = Math.floor(legT * 8) % 4;
  const dy = c % 2 ? -1 : 0;
  const leftHigh = c < 2;
  const front = view === 's' || view === 'se';
  const side = view === 'se' || view === 'ne';
  const arm = (x, high) => {
    const top = (high ? -16 : -13) + dy;
    const outer = x < 0 ? x - 1 : x + 1;
    pen.put(INK, outer, top, 1, -8 - top);
    pen.put(INK, x, top - 1, 1, 1);
    pen.put(pal.m, x, top + 1, 1, -9 - top);
    pen.put(SKIN.F, x, top);
  };
  // Three-quarters, the far arm reaches up behind the hood, showing only above it
  // when it is the one reaching.
  if (side && !leftHigh) arm(2, true);
  if (look.pack === 'cart') pen.grid(G(-6, -11 + dy, CART_BACK.slice(0, 5)), GEAR);
  else if (front) drawPackBehind(pen, view, look, dy);
  // What was in the hand is slung behind the shoulders for the climb.
  if (look.hand) drawItem(pen, look.hand, -5, -8 + dy, 'up');
  drawShield(pen, view, look, dy, false);
  drawLegs(pen, V, pal, -3 + dy, [{ x: -3, y: c === 0 ? -1 : 0 }, { x: 0, y: c === 2 ? -1 : 0 }]);
  pen.grid(V.body, pal, 0, dy);
  if (!front) drawPackOver(pen, view, look, dy);
  drawAmulet(pen, V, look, dy);
  drawHead(pen, V, pal, dy, { ...face, glance: 0 });
  drawShield(pen, view, look, dy, true);
  if (!side) arm(-5, leftHigh);
  arm(4, side ? leftHigh : !leftHigh);

}

/** In a little boat: the head and shoulders, a hull, and the oar. */
function drawBoat(pen, view, look, t, moving, legT, ghost, face) {
  const pal = look.pal;
  const V = VIEWS[view];
  const bob = Math.sin(t * 2.4) > 0.3 ? 1 : 0;
  if (!ghost) {
    pen.put('rgba(18, 24, 58, 0.34)', -8, 2 + bob, 16, 2);
    const rip = Math.floor(t * 3) % 2;
    pen.put('rgba(232, 244, 255, 0.55)', -10 - rip, 2 + bob, 2, 1);
    pen.put('rgba(232, 244, 255, 0.55)', 8 + rip, 1 + bob, 2, 1);
  }
  const dy = 2 + bob;
  // The gear comes along: the pack on the back, what was in the hand slung behind.
  drawPackBehind(pen, view, look, dy);
  if (look.hand) drawItem(pen, look.hand, -5, -8 + dy, 'up');
  pen.grid(G(-5, -9, V.body.rows.slice(0, 5)), pal, 0, dy);
  drawPackOver(pen, view, look, dy);
  drawHead(pen, V, pal, dy, face);
  // The hull, end-on from front or back, side-on otherwise.
  const end = view === 's' || view === 'n';
  const w = end ? 12 : 18;
  const x0 = -w / 2;
  pen.put(INK, x0, -4 + bob, w, 5);
  pen.put(INK, x0 + 2, 1 + bob, w - 4, 1);
  pen.put('#5e381d', x0 + 1, -3 + bob, w - 2, 3);
  pen.put('#8e5a32', x0 + 1, -3 + bob, w - 2, 2);
  pen.put('#be8550', x0 + 1, -3 + bob, Math.round(w / 2), 1);
  if (!end) pen.put(TRIM.g, x0 + w - 2, -4 + bob, 1, 1);
  // The oar, pulling.
  const stroke = moving ? Math.round(Math.sin(legT * Math.PI * 2) * 2) : Math.round(Math.sin(t * 1.8));
  const ox = end ? (view === 's' ? -7 : 6) : 1;
  pen.put(INK, ox - 1 + stroke, -7 + bob, 3, 10);
  pen.put('#c48d56', ox + stroke, -6 + bob, 1, 8);
  pen.put('#e5c690', ox + stroke, 2 + bob, 2, 1);
  pen.put(SKIN.F, ox + stroke, -6 + bob);
}

// ------------------------------------------------------------------ draw

/**
 * Draw the hooded traveller with their feet at (x, y).
 *
 * anim: { dir (one of DIRS), t, moving, walkPhase, climbing, boat, seated,
 *         sleeping, action: { kind, p }, emote: { kind, p }, equipped, legT }
 * Actions: chop, mine, forage, build, attack. Emotes: eat, wave, cheer, hurt, die.
 */
export function drawHooded(ctx, x, y, anim = {}, ghost = false) {
  const {
    dir = 's', t = 0, moving = false, walkPhase = 0, legT = 0,
    climbing = false, boat = false, seated = false, sleeping = false,
    action = null, emote = null, equipped = null,
  } = anim;
  const [view, f] = DIRS[dir] || DIRS.s;
  const V = VIEWS[view];
  const look = lookOf(equipped);
  // A hit flashes the whole figure pale for an instant.
  if (emote?.kind === 'hurt' && emote.p < 0.16) {
    for (const k of Object.keys(look.pal)) if (k !== 'k' && k !== 'e') look.pal[k] = '#fff4ec';
  }
  const pal = look.pal;
  const pen = makePen(ctx, f, x, y);

  // The face: a blink every few seconds, and now and then a glance aside.
  const blinkT = (t + 0.7) % 3.7;
  const glanceT = t % 7.5;
  const face = {
    shut: blinkT < 0.13 || sleeping,
    glance: !moving && !action && glanceT > 5.4 && glanceT < 6.6 ? (glanceT < 6 ? 1 : -1) : 0,
    mouth: false,
  };

  const shadow = (w = 10) => {
    if (ghost) return;
    pen.put(SHADOW, -Math.floor(w / 2), 0, w, 1);
    pen.put(SHADOW, -Math.floor(w / 2) + 1, 1, w - 2, 1);
  };

  // ----- lying down
  const dying = emote?.kind === 'die';
  if (sleeping || (dying && emote.p > 0.45)) {
    const lie = makePen(ctx, f, x, y);
    if (!ghost) lie.put(SHADOW, -9, 1, 18, 1);
    if (sleeping) {
      lie.grid(ASLEEP, pal);
      // Z's drift up from the hood and fade.
      for (let i = 0; i < 2; i++) {
        const z = ((t * 0.45) + i * 0.5) % 1;
        const zx = -6 + Math.round(z * 5);
        const zy = -8 - Math.round(z * 8);
        const c = `rgba(232, 228, 255, ${Math.min(1, 1.6 * (1 - z)).toFixed(2)})`;
        // Letters never mirror.
        const zp = makePen(ctx, 1, x + (f > 0 ? zx : -zx - 4), y);
        for (const [px, py, w] of ZED[4]) zp.put(c, px, zy + py, w, 1);
      }
    } else {
      lie.grid(LYING, pal);
    }
    return;
  }

  if (boat) {
    drawBoat(pen, view, look, t, moving, legT, ghost, face);
    return;
  }

  if (climbing) {
    shadow(8);
    drawClimb(pen, view, look, legT, face);
    return;
  }

  // ----- sitting (and kneeling, the first half of a fall)
  if ((seated && !moving && !action) || dying) {
    shadow(12);
    const breath = (t % 3.1) > 2.4 ? 1 : 0;
    if (view === 'se' || view === 's') drawPackBehind(pen, view, look, 3);
    // The stick laid down beside them.
    if (look.hand && !dying) {
      const it = rotateItem(ITEMS[look.hand] || ITEMS.staff, 'fwd');
      pen.grid(G(view === 'n' || view === 'ne' ? -9 : -8, 0, it.rows.slice(0, 2)), GEAR);
    }
    if (look.pack === 'cart') pen.grid(G(-9, -4, ['OOOO', 'OAAO', 'OwWO', 'OOOO']), GEAR);
    pen.grid(SEATED[view], pal);
    drawShield(pen, view, look, 3, false);
    drawPackOver(pen, view, look, 3);
    drawHead(pen, V, pal, 3 + breath + (dying ? 1 : 0), { ...face, shut: face.shut || dying });
    drawAmulet(pen, V, look, 3 + breath);
    return;
  }

  // ----- standing, walking, working
  const frame = moving ? Math.floor(walkPhase * 4) % 4 : -1;
  const bob = moving && (frame === 1 || frame === 3) ? -1 : 0;
  const pose = action ? actionPose(action.kind, action.p) : { dx: 0, dy: 0 };
  let hop = 0;
  let ex = pose.dx;
  let ey = pose.dy;
  // Emotes move the body too.
  if (emote) {
    const p = emote.p;
    if (emote.kind === 'cheer') hop = Math.round(Math.sin(Math.min(1, p * 2) * Math.PI) * 3);
    if (emote.kind === 'hurt') ex -= p < 0.5 ? 1 : 0;
    if (emote.kind === 'eat') ey += Math.floor(p * 8) % 2;
  }
  // Breath: a long hold, then a short settle.
  const breath = !moving && !action && !emote && (t % 2.8) > 2.2 ? 1 : 0;
  const dy = bob + ey;
  const bodyPen = makePen(ctx, f, x + (f > 0 ? ex : -ex), y - hop);

  shadow();
  drawPackBehind(bodyPen, view, look, dy, frame);
  drawShield(bodyPen, view, look, dy, false);

  // Behind the body for the back views: what is in the hand.
  const carrying = !action && !(emote && (emote.kind === 'wave' || emote.kind === 'eat' || emote.kind === 'cheer'));
  // The stick walks like a staff: planted for most of each stride, then one quick
  // lift and swing forward. It keeps its own timing against the steps rather than
  // jumping every frame. Planted, it drifts back as the body passes over it.
  const stick = (() => {
    if (!moving) return { dx: 0, dy };
    const ph = (walkPhase + (view === 'n' ? 0.5 : 0)) % 1;
    const side = view !== 's' && view !== 'n';
    if (ph < 0.62) {
      // Planted: on the ground, sliding back a pixel as you pass it.
      return { dx: side ? (ph < 0.2 ? 1 : ph < 0.42 ? 0 : -1) : 0, dy: ey };
    }
    // Lifted: up and forward in one arc, then down again.
    const k = (ph - 0.62) / 0.38;
    return { dx: side ? (k < 0.5 ? 0 : 1) : 0, dy: ey + (k < 0.2 || k > 0.8 ? -1 : -2) };
  })();
  if (carrying && (view === 'n')) drawCarried(bodyPen, V, look, stick.dy, stick.dx);

  const crouch = action && action.kind === 'forage' ? pose.dy : 0;
  const feet = feetFor(V, frame, moving);
  drawLegs(bodyPen, V, pal, -3 + dy, feet.map(ft => ({ x: ft.x, y: Math.max(ft.y, -3 + dy + 1 + (crouch ? 0 : 0)) })));
  // The cloak: kicked back a pixel on the contact frames.
  bodyPen.grid(V.body, pal, 0, dy);
  if (V.kick && (frame === 0 || frame === 2)) bodyPen.grid(V.kick, pal, 0, dy);

  drawPackOver(bodyPen, view, look, dy);
  drawAmulet(bodyPen, V, look, dy + breath);

  // The head: a beat behind the body when you are hit.
  const hurt = emote?.kind === 'hurt';
  drawHead(bodyPen, V, pal, dy + breath, { ...face, shut: face.shut || hurt, mouth: emote?.kind === 'eat' && Math.floor(emote.p * 8) % 2 === 0 });

  drawShield(bodyPen, view, look, dy, true);
  if (carrying && view !== 'n') drawCarried(bodyPen, V, look, stick.dy, stick.dx);

  if (action) drawActionHand(bodyPen, view, look, action);

  if (emote) drawEmote(bodyPen, view, V, look, emote, dy);

}

function drawEmote(pen, view, V, look, emote, dy) {
  const { kind, p } = emote;
  const [hx0] = V.hand;
  if (kind === 'wave') {
    // A hand up beside the hood, waving.
    const w = Math.floor(p * 8) % 2;
    const hx = (view === 's' ? -6 : view === 'n' ? 5 : 5) + (w ? 1 : 0);
    pen.put(SKIN.F, hx, -14 + dy);
    pen.put(SKIN.f, hx, -13 + dy);
    if (look.hand) drawItem(pen, look.hand, view === 's' ? 5 : -6, -6 + dy, 'up');
  } else if (kind === 'cheer') {
    // Both hands up; the item held high; a sparkle.
    const hx = view === 's' ? -6 : 5;
    if (look.hand) drawItem(pen, look.hand, hx, -15 + dy, 'up');
    pen.put(SKIN.F, hx, -15 + dy);
    pen.put(SKIN.F, view === 's' ? 5 : -6, -15 + dy);
    const s = Math.floor(p * 6) % 3;
    pen.put(GEAR.g, -1 + s * 2 - 2, -20 + dy);
    pen.put(GEAR.S, 3 - s, -19 + dy);
  } else if (kind === 'eat') {
    // A berry to the mouth, and crumbs.
    if (!V.eyes.length) return;
    const up = p < 0.85;
    const mx = view === 's' ? -1 : 1;
    if (up) {
      drawItem(pen, 'berry', mx, -10 + dy, 'up');
      pen.put(SKIN.F, mx, -9 + dy);
    }
    if (Math.floor(p * 8) % 3 === 1) pen.put(GEAR.a, mx + 2, -8 + dy);
    if (look.hand) drawItem(pen, look.hand, hx0, -6 + dy, 'up');
  } else if (kind === 'hurt') {
    // A little burst where the blow landed.
    if (p < 0.5) {
      const k = Math.floor(p * 8);
      pen.put(GEAR.S, 5 + k, -12);
      pen.put(GEAR.a, 6 + k, -10);
      pen.put(GEAR.S, 4 + k, -8);
    }
    if (look.hand) drawItem(pen, look.hand, V.hand[0], V.hand[1] + dy, 'up');
  }
}

/** The game's drawPawn signature, for swapping in: dir is one of the six. */
export function drawPawn(ctx, x, y, facing = 1, ghost = false, anim = {}) {
  let dir = anim.dir6;
  if (!dir) {
    const d = anim.dir || 'side';
    dir = d === 'up' ? 'n' : d === 'down' ? 's' : facing >= 0 ? 'se' : 'sw';
  }
  drawHooded(ctx, x, y, { ...anim, dir }, ghost);
}
