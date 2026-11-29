// village_view.js — a village up close.
//
// On the map a village is a small sprite: two or three buildings of its trade
// on a hex, a yard and a banner (drawVillage, structures.js). Walk into one and
// the camera eases down onto it, and this draws *that same village* again at
// twice the landscape's pixel density: the same buildings in the same places
// and materials, with a little more to them (framing, coursed stone, paned
// windows, plank doors), still plainly pixel art. The open front of the hex,
// which the sprite leaves bare, gets a market stall in the trade's colour and a
// notice board.
//
// Everything is in "art pixels", half a world pixel, with the hex's top-face
// centre at (0, 0). The sprite's layout is in world pixels, so its numbers
// appear here times two. The ground and every shadow are clipped to the hex's
// top face, so nothing spills over its edge; the buildings stand up out of it.
//
// The parts you can use carry signs (HTML, laid over by main.js at the points
// `villageParts` gives); the part under the pointer is lit.

import { INK, PAL, KIND_COLORS, px, linePx, stamp, box, shadow, pixelRoof, flame, smoke } from './structures.js';

/** Art pixels per world pixel. */
export const DENSITY = 2;
const K = DENSITY;

const CREAM = '#efe3c2';
const BLUE_TIMBER = { lit: '#6d97c4', mid: '#4b729f', shade: '#314c6e' };
const GLASS = { lit: '#a6f0ff', mid: '#63c5e6', shade: '#3c8eab', ridge: '#d8f9ff' };

/** The top face of a hex, in art pixels: flat top and bottom, points left and right. */
const TOP_FACE = [[-20, -24], [20, -24], [32, 0], [20, 24], [-20, 24], [-32, 0]];

// ------------------------------------------------------------- materials

/** A paned window: dark frame, warm glow, a mullion. */
function pane(ctx, x, y, t, lit = true) {
  px(ctx, INK, x - 1, y - 1, 5, 5);
  const flick = 0.85 + 0.15 * Math.sin(t * 2.5 + x * 0.7);
  px(ctx, lit ? (flick > 0.92 ? '#ffe38a' : '#f5b64c') : '#3b3a4f', x, y, 3, 3);
  if (lit) px(ctx, '#fff6c4', x, y, 1, 1);
  px(ctx, PAL.timber.dark, x + 1, y, 1, 3);
}

/** A plank door with an iron strap and a ring. */
function door(ctx, x, y) {
  px(ctx, INK, x - 3, y - 8, 6, 8);
  px(ctx, PAL.timber.mid, x - 2, y - 7, 4, 7);
  px(ctx, PAL.timber.shade, x, y - 7, 1, 7);
  px(ctx, '#3b3a4f', x - 2, y - 5, 4, 1);
  px(ctx, '#f7c86b', x + 1, y - 3, 1, 1);
}

/**
 * The wall's face, by what it is made of: framed plaster, laid logs, or coursed
 * stone. The materials are the sprite's own palettes.
 */
function wallFace(ctx, left, top, w, h, pal, timber) {
  box(ctx, left, top, w, h, pal.mid, pal.lit, pal.shade);
  if (timber) {
    // Framed plaster: corner posts, a rail, a brace each side.
    px(ctx, PAL.timber.dark, left, top, 1, h);
    px(ctx, PAL.timber.dark, left + w - 1, top, 1, h);
    if (h >= 10) px(ctx, PAL.timber.shade, left, top + Math.floor(h / 2), w, 1);
    linePx(ctx, PAL.timber.shade, left + 1, top + Math.floor(h / 2) - 1, left + Math.floor(w / 4), top + 1);
  } else if (pal === PAL.stone) {
    // Coursed stone: a mortar line every few rows, joints staggered.
    for (let r = 3; r < h; r += 3) {
      px(ctx, PAL.stone.shade, left, top + r, w, 1);
      for (let c = (r % 6 === 3 ? 1 : 4); c < w; c += 6) px(ctx, PAL.stone.shade, left + c, top + r - 2, 1, 2);
    }
  } else {
    // Laid logs: a dark seam every other row, the ends showing at the corners.
    for (let r = 1; r < h; r += 2) px(ctx, pal.shade, left, top + r, w, 1);
    for (let r = 0; r < h; r += 2) {
      px(ctx, '#d9b07a', left - 1, top + r, 1, 1);
      px(ctx, '#d9b07a', left + w, top + r, 1, 1);
    }
  }
}

/**
 * The sprite's `miniHouse`, twice the size and a little finer. Takes the
 * sprite's own numbers (in world pixels) so a building sits exactly where it
 * does on the map: `x, y` the middle of its front at ground level, `w, h, roofH`
 * its size.
 */
function bigHouse(ctx, x, y, w, h, roofH, wallPal, roofPal, o = {}) {
  const { t = 0, timber = true, doorX = -1, winX = 2, winY = -Math.max(4, h - 2), win2 = false,
    chimney = 0, darkSmoke = false, crenellated = false, stilts = false, finial = false } = o;
  const X = x * K, Y = y * K, W = w * K, H = h * K, R = roofH * K;
  const half = Math.floor(W / 2);
  if (stilts) {
    for (const dx of [-half + 1, half - 4]) { px(ctx, INK, X + dx, Y, 3, 5); px(ctx, PAL.timber.shade, X + dx + 1, Y, 1, 4); }
  }
  wallFace(ctx, X - half, Y - H, W, H, wallPal, timber);
  if (doorX !== null) door(ctx, X + doorX * K + 1, Y);
  if (winX !== null) {
    pane(ctx, X + winX * K - 1, Y + winY * K, t);
    if (win2) pane(ctx, X + winX * K - 1, Y - H + 3, t);
  }
  if (chimney !== 0) {
    const cx = X + (chimney > 0 ? Math.max(2, half - 6) : -half + 2);
    const cy = Y - H - R + 2;
    box(ctx, cx, cy, 5, 10, PAL.stone.mid, PAL.stone.lit, PAL.stone.shade);
    px(ctx, INK, cx - 1, cy - 1, 7, 1);
    smoke(ctx, cx + 2, cy - 2, t, darkSmoke);
  }
  if (crenellated) {
    for (let mx = -half; mx <= half - 3; mx += 5) box(ctx, X + mx, Y - H - 4, 3, 3, PAL.stone.lit, '#d2cfe0', PAL.stone.mid);
  }
  px(ctx, 'rgba(27, 20, 32, 0.35)', X - half, Y - H, W, 1);         // the eaves' shadow
  const roofY = crenellated ? Y - H - 4 - R : Y - H - R;
  pixelRoof(ctx, X, roofY, half + 2, R, roofPal, true);
  if (finial) {
    px(ctx, INK, X - 1, roofY - 3, 3, 3);
    px(ctx, PAL.timber.lit, X, roofY - 2, 1, 2);
  }
}

/** The trade's banner on its pole, swallowtailed, in the village's colour. */
function bigBanner(ctx, x, y, t, kind) {
  const kc = KIND_COLORS[kind] || KIND_COLORS.farmers;
  const H = 22;
  px(ctx, INK, x - 1, y - H, 3, H);
  px(ctx, PAL.timber.mid, x, y - H + 1, 1, H - 1);
  px(ctx, '#e2c26b', x - 1, y - H - 1, 3, 1);
  const wave = Math.floor(t * 3.5) % 2;
  px(ctx, INK, x + 2, y - H + 1, 13, 10);
  px(ctx, kc.fill, x + 3, y - H + 2, 11 - wave, 8);
  px(ctx, kc.lit, x + 3, y - H + 2, 10 - wave, 1);
  // The swallowtail's notch.
  px(ctx, INK, x + 12 - wave, y - H + 4, 3, 1);
  px(ctx, INK, x + 11 - wave, y - H + 5, 4, 2);
  px(ctx, INK, x + 12 - wave, y - H + 7, 3, 1);
}

// ----------------------------------------------------- each kind's yard

function hayBale(ctx, x, y) {
  box(ctx, x - 5, y - 4, 10, 6, '#d9ad48', '#f0cf73', '#a67b26');
  for (let i = 2; i < 10; i += 2) px(ctx, '#c4962e', x - 5 + i, y - 3, 1, 4);
  px(ctx, PAL.timber.shade, x - 2, y - 4, 1, 6); px(ctx, PAL.timber.shade, x + 2, y - 4, 1, 6);
}

function logPile(ctx, x, y) {
  for (const [lx, ly] of [[-5, -4], [1, -4], [-2, -7]]) {
    stamp(ctx, x + lx, y + ly, ['.ooo.', 'otTto', 'oTtTo', '.ooo.'], { o: INK, t: PAL.timber.mid, T: '#e5c690' });
  }
}

function ashlar(ctx, x, y) {
  box(ctx, x - 6, y - 5, 10, 6, PAL.stone.lit, '#d2cfe0', PAL.stone.mid);
  box(ctx, x + 1, y - 10, 8, 6, PAL.stone.mid, PAL.stone.lit, PAL.stone.shade);
}

function fishRack(ctx, x, y, t) {
  for (const dx of [-8, 5]) { px(ctx, INK, x + dx, y - 12, 3, 12); px(ctx, PAL.timber.mid, x + dx + 1, y - 11, 1, 11); }
  px(ctx, INK, x - 9, y - 13, 18, 3);
  px(ctx, PAL.timber.lit, x - 8, y - 12, 16, 1);
  for (const fx of [-5, -1, 3]) {
    const s = Math.round(Math.sin(t * 1.6 + fx) * 0.6);
    px(ctx, '#b8d0e0', x + fx + s, y - 10, 2, 5);
    px(ctx, '#e8f4ff', x + fx + s, y - 10, 1, 3);
  }
}

function greenhouse(ctx, x, y) {
  box(ctx, x - 8, y - 10, 16, 10, '#50b4d8', '#8be9fd', '#3a88a8');
  for (const dx of [-8, -3, 2]) px(ctx, PAL.timber.dark, x + dx, y - 10, 1, 10);
  pixelRoof(ctx, x, y - 18, 10, 8, GLASS, false);
  box(ctx, x - 7, y + 1, 14, 3, PAL.timber.mid, PAL.timber.lit, PAL.timber.shade);
  for (const [fx, c] of [[-6, '#b9a4f0'], [-2, '#ffd166'], [2, '#b9a4f0'], [5, '#ffd166']]) px(ctx, c, x + fx, y, 2, 1);
}

function anvil(ctx, x, y) {
  box(ctx, x - 3, y - 3, 6, 4, PAL.timber.shade, PAL.timber.mid, PAL.timber.dark);
  px(ctx, INK, x - 6, y - 7, 12, 4);
  px(ctx, '#8b95a8', x - 5, y - 6, 10, 1);
  px(ctx, '#c7d2e2', x - 5, y - 6, 4, 1);
  px(ctx, '#ef7d57', x - 2, y - 8, 4, 1);
}

function jetty(ctx, x, y) {
  box(ctx, x - 1, y - 2, 22, 4, PAL.timber.mid, PAL.timber.lit, PAL.timber.shade);
  for (let i = 3; i < 22; i += 4) px(ctx, PAL.timber.shade, x - 1 + i, y - 2, 1, 4);
}

function blastChimneys(ctx, x, y, t) {
  for (const cx of [-8, 6]) {
    box(ctx, x + cx, y - 34, 6, 20, PAL.stone.mid, PAL.stone.lit, PAL.stone.shade);
    px(ctx, INK, x + cx - 1, y - 35, 8, 1);
    smoke(ctx, x + cx + 3, y - 37, t + cx * 0.1, true);
  }
}

function furnace(ctx, x, y, t) {
  px(ctx, INK, x - 6, y - 10, 8, 8);
  px(ctx, '#2a1a1a', x - 5, y - 9, 6, 7);
  px(ctx, 0.6 + 0.4 * Math.sin(t * 6) > 0.7 ? '#f7a53b' : '#e05328', x - 5, y - 4, 6, 2);
  flame(ctx, x - 2, y - 3, t, 1);
}

// ------------------------------------------------- the open front: shared

/** The market stall: posts, an awning striped in the village's colour, goods in crates. */
function marketStall(ctx, x, y, t, kind, goods) {
  const kc = KIND_COLORS[kind] || KIND_COLORS.farmers;
  const stripes = [kc.fill, CREAM];
  px(ctx, INK, x - 8, y - 6, 16, 7);
  px(ctx, PAL.timber.mid, x - 7, y - 5, 14, 5);
  for (let i = 0; i < 14; i += 3) px(ctx, PAL.timber.shade, x - 7 + i, y - 5, 1, 5);
  px(ctx, PAL.timber.lit, x - 8, y - 7, 16, 1);
  goods.slice(0, 3).forEach((c, i) => {
    const gx = x - 6 + i * 4;
    px(ctx, INK, gx - 1, y - 10, 4, 3);
    px(ctx, c[0], gx, y - 10, 2, 2);
    px(ctx, c[1], gx, y - 10, 1, 1);
  });
  for (const dx of [-8, 7]) { px(ctx, INK, x + dx, y - 15, 1, 15); }
  for (let r = 0; r < 4; r++) {
    const ww = 20 - (3 - r) * 2;
    for (let s = 0; s < ww; s++) px(ctx, stripes[Math.floor((s + (3 - r)) / 3) % 2], x - Math.floor(ww / 2) + s, y - 19 + r, 1, 1);
  }
  px(ctx, INK, x - 10, y - 20, 20, 1);
  for (let s = 0; s < 6; s++) px(ctx, stripes[s % 2], x - 9 + s * 3, y - 15, 3, 1);
}

/** The notice board: two posts, a little roof, notes pinned up. */
function noticeBoard(ctx, x, y) {
  for (const dx of [-6, 5]) px(ctx, INK, x + dx, y - 13, 1, 13);
  px(ctx, INK, x - 6, y - 12, 12, 8);
  px(ctx, PAL.timber.shade, x - 5, y - 11, 10, 6);
  for (const [nx, ny, w, h] of [[-4, -10, 3, 4], [0, -10, 4, 3], [1, -7, 3, 2]]) {
    px(ctx, CREAM, x + nx, y + ny, w, h);
    px(ctx, '#b13e53', x + nx + 1, y + ny, 1, 1);
  }
  for (let r = 0; r < 2; r++) px(ctx, r ? PAL.thatch.mid : PAL.thatch.lit, x - 7 + r, y - 14 + r, 14 - r * 2, 1);
  px(ctx, INK, x - 8, y - 15, 16, 1);
}

/** A villager standing about. */
function villager(ctx, x, y, t, tunic) {
  const bob = Math.sin(t * 2 + x) > 0.6 ? 1 : 0;
  px(ctx, INK, x - 1, y - 9 + bob, 3, 9 - bob);
  px(ctx, '#e8b796', x, y - 8 + bob, 1, 2);
  px(ctx, tunic[0], x - 1, y - 6 + bob, 3, 3);
  px(ctx, tunic[1], x - 1, y - 6 + bob, 1, 3);
}

/** What each kind of village sells, as crate colours (top, highlight). */
const GOODS = {
  farmers: [['#e8c36a', '#fff1b0'], ['#c98a3c', '#f2c27a'], ['#b13e53', '#ef7d57']],
  woodcutters: [['#8e5a32', '#d9b07a'], ['#e2c48e', '#fff1c8'], ['#94b0c2', '#c7d8e4']],
  masons: [['#8b8698', '#b8b3c4'], ['#b8b3c4', '#e0dde8'], ['#9e8d73', '#cbbb9f']],
  fishers: [['#94b0c2', '#c7d8e4'], ['#73eff7', '#c7f5fa'], ['#c8b47c', '#e2d29d']],
  herbalists: [['#5f9a3a', '#8fce5a'], ['#38b764', '#a7f070'], ['#b13e53', '#ef7d57']],
  smiths: [['#566c86', '#94b0c2'], ['#333c57', '#566c86'], ['#ef7d57', '#ffcd75']],
};

// ------------------------------------------------------------- layout

/**
 * Each kind's village, as on its map sprite: the buildings and the yard, in
 * world pixels from the hex's centre exactly as drawVillage places them. `use`
 * says which building a sign hangs on: `work` (the trade's workshop) or `inn`.
 * For fishers the inn is the workshop.
 */
const LAYOUTS = {
  farmers: [
    { at: [5, -3], house: [8, 9, 6, PAL.timber, PAL.thatch, { timber: false, doorX: null, winX: 0, winY: -7, finial: true }] },
    { at: [-4, -1], house: [11, 7, 7, PAL.plaster, PAL.thatch, { timber: true, doorX: -2, winX: 2, winY: -5, chimney: -1 }], use: 'work' },
    { at: [3, 2], house: [8, 5, 4, PAL.plaster, PAL.thatch, { timber: true, doorX: -1, winX: 1, winY: -3 }], use: 'inn' },
    { at: [-7, 3], draw: hayBale, shadow: [6, 2] },
  ],
  woodcutters: [
    { at: [-4, -2], house: [10, 9, 7, PAL.timber, PAL.mossRoof, { timber: false, doorX: -2, winX: 1, winY: -4, win2: true, chimney: 1, finial: true }], use: 'inn' },
    { at: [5, 1], house: [9, 6, 5, PAL.timber, PAL.thatch, { timber: false, doorX: -2, winX: 1, winY: -4 }], use: 'work' },
    { at: [-8, 3], draw: logPile, shadow: [7, 2] },
  ],
  masons: [
    { at: [4, -2], house: [8, 10, 6, PAL.stone, PAL.slate, { timber: false, doorX: null, winX: 0, winY: -7, win2: true, crenellated: true, finial: true }], use: 'work' },
    { at: [-5, 1], house: [11, 7, 6, PAL.stone, PAL.slate, { timber: false, doorX: -1, winX: 2, winY: -5, chimney: -1 }], use: 'inn' },
    { at: [4, 3], draw: ashlar, shadow: [8, 2] },
  ],
  fishers: [
    { at: [-4, -2], house: [9, 9, 7, PAL.plaster, PAL.reedRoof, { timber: true, doorX: -1, winX: 1, winY: -7, win2: true, finial: true }], use: 'work' },
    { at: [1, 3], draw: jetty, shadow: null },
    { at: [5, 1], house: [10, 6, 5, BLUE_TIMBER, PAL.reedRoof, { timber: false, doorX: -2, winX: 1, winY: -4, stilts: true }] },
    { at: [-8, 2], draw: fishRack, shadow: [8, 2] },
  ],
  herbalists: [
    { at: [0, -3], house: [9, 9, 8, PAL.plaster, PAL.mossRoof, { timber: true, doorX: null, winX: 0, winY: -7, chimney: 1, finial: true }] },
    { at: [-6, 1], house: [9, 6, 5, PAL.plaster, PAL.mossRoof, { timber: true, doorX: -1, winX: 1, winY: -4 }], use: 'inn' },
    { at: [6, 2], draw: greenhouse, shadow: [9, 2] },
  ],
  smiths: [
    { at: [-4, -3], draw: blastChimneys, shadow: null },
    { at: [-4, -2], house: [11, 8, 6, PAL.stone, PAL.slate, { timber: false, doorX: null, winX: null }], use: 'work', after: furnace },
    { at: [5, 1], house: [9, 6, 5, PAL.plaster, PAL.shingle, { timber: true, doorX: -2, winX: 1, winY: -4 }], use: 'inn' },
    { at: [-2, 3], draw: anvil, shadow: [6, 2] },
  ],
};

/**
 * The village's parts for its kind: where each stands (art pixels, the middle
 * of its front at ground level), how to draw it, its shadow, and where its sign
 * hangs. Parts with an `id` open a card:
 *   work    the trade's workshop (the inn, for fishers)
 *   inn     a bed for the night
 *   market  the stall
 *   board   the notice board
 */
export function villageParts(kind, jobName = null) {
  const layout = LAYOUTS[kind] || LAYOUTS.farmers;
  const fishers = kind === 'fishers';
  const parts = [];
  for (const L of layout) {
    const x = L.at[0] * K, y = L.at[1] * K;
    let id = L.use || null;
    if (id === 'work' && !jobName) id = null;
    const label = id === 'work' ? (fishers ? 'Inn' : jobName) : id === 'inn' ? 'Inn' : null;
    if (L.house) {
      const [w, h, roofH, , , opts] = L.house;
      const top = y - (h + roofH + (opts.crenellated ? 2 : 0)) * K;
      parts.push({ id, label, x, y, shadow: [w + 1, 3], sign: [x, top - 3], house: L.house, after: L.after });
    } else {
      parts.push({ x, y, draw: L.draw, shadow: L.shadow });
    }
  }
  // The open front of the hex, which the sprite leaves bare.
  parts.push({ id: 'market', label: 'Market', x: -9, y: 17, sign: [-9, -4], shadow: [9, 2], stall: true });
  parts.push({ id: 'board', label: 'Notice Board', x: 11, y: 19, sign: [11, 3], shadow: [7, 2], board: true });
  parts.push({ x: 1, y: 21, villager: ['#3b5dc9', '#29366f'], shadow: [2, 1] });
  // The trade's banner, where the sprite plants it.
  parts.push({ x: 20, y: 2, banner: true, shadow: [2, 1] });
  return parts;
}

/**
 * Draw the village up close.
 * @param ctx     the full-resolution canvas context (after the world's upscale)
 * @param origin  the hex's top-face centre on screen, in canvas pixels
 * @param unit    canvas pixels per art pixel (the camera's scale / DENSITY)
 * @param o.parts   from villageParts
 * @param o.hover   the id of the part under the pointer, lit
 * @param o.raided  smashed stalls, fire on the roofs
 */
export function drawVillageView(ctx, origin, unit, kind, t, o = {}) {
  const parts = o.parts || villageParts(kind);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(origin.x), Math.round(origin.y));
  ctx.scale(unit, unit);

  // On the hex, and only on it: the green, trodden earth, every shadow, the hover's light.
  ctx.save();
  ctx.beginPath();
  TOP_FACE.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = 'rgba(72, 62, 48, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 8, 27, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 30; i++) {
    const a = i * 2.39996, r = 3 + (i * 37 % 20);
    px(ctx, i % 3 ? '#7d6a55' : '#9c8a72', Math.round(Math.cos(a) * r * 1.2), Math.round(Math.sin(a) * r * 0.6) + 9, 1, 1);
  }
  for (const p of parts) {
    if (p.id && p.id === o.hover) {
      ctx.fillStyle = 'rgba(255, 205, 117, 0.3)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, (p.shadow?.[0] || 7) + 3, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (p.shadow) shadow(ctx, p.x + 1, p.y + 1, p.shadow[0], p.shadow[1]);
  }
  ctx.restore();

  // The parts, back to front.
  const goods = GOODS[kind] || GOODS.farmers;
  for (const p of [...parts].sort((a, b) => a.y - b.y)) {
    if (p.house) {
      const [w, h, roofH, wall, roof, opts] = p.house;
      bigHouse(ctx, p.x / K, p.y / K, w, h, roofH, wall, roof, { ...opts, t });
      p.after?.(ctx, p.x, p.y, t);
    } else if (p.stall) marketStall(ctx, p.x, p.y, t, kind, o.raided ? [] : goods);
    else if (p.board) noticeBoard(ctx, p.x, p.y);
    else if (p.banner) bigBanner(ctx, p.x, p.y, t, kind);
    else if (p.villager) villager(ctx, p.x, p.y, t, p.villager);
    else p.draw?.(ctx, p.x, p.y, t);
  }

  if (o.raided) {
    flame(ctx, -10, -20, t, 2);
    flame(ctx, 10, -12, t + 0.3, 1);
    smoke(ctx, -8, -30, t, true);
  }
  ctx.restore();
}
