// columns.js
// Drawing a column of tiles.
//
// The art already solves this. A 32x48 frame is a flat-top hexagon in rows 16-39
// extruded straight down by an 8px earth wall — every tile carries its own side
// section. Stacking whole frames, each lifted by exactly that wall height, is
// therefore all a cliff needs: each copy covers the face of the one below it and
// leaves only its side showing, so an h-high column draws one surface over h
// bands of wall. On stone those bands read as bedding planes; on grass the tan
// bank reads as cut earth.
//
// Nothing here synthesises pixels. Earlier versions baked cliff-face variants and
// spliced filler rows to avoid seams that, rendered, turn out to be the thing
// that makes a tall column look like rock. The editor drew it this way from the
// start and was right.

import { frameOrigin, GEOM } from '../world/hexgrid.js';

/**
 * Height lighting. Applied per *level*, not per column, which is what gives a
 * cliff face its gradient: the stacked bands darken as they descend, so a tall
 * column reads as standing in its own shadow at the foot and catching the light
 * at the top.
 *
 * `LIGHT_BASE` is the height that renders untouched — ground above it lightens,
 * ground below it darkens. It sits at 3 because that is roughly the median of a
 * generated world, so the country you actually walk around in is the neutral
 * exposure and only the lake beds and the massifs reach the extremes. Setting it
 * at worldgen's `baseHeight` of 5 was the obvious guess and came out wrong: most
 * of the map is below that, so the whole world rendered dim.
 *
 * The ceiling is set high enough that the ramp never reaches it: 5% a level from
 * a base of 3 puts the tallest ground a world can generate, height 20, at 185%.
 * So the lift runs free across the whole height range and only the shadow side
 * clamps, at -20%.
 *
 * That is a deliberate choice about how the map should read rather than about
 * what the art likes. The stone and steppes sheets are pale to begin with, and
 * well before the peak they wash out toward white and give up their texture —
 * high ground reads as altitude rather than as rock. Lower LIGHT_MAX to around
 * 1.10 to trade that back for texture.
 *
 * Deliberately a constant rather than derived from the map — mining a cliff down
 * must not re-light the world around it.
 */
export const LIGHT_BASE = 3;
export const LIGHT_STEP = 0.05;
export const LIGHT_MIN = 0.80;
export const LIGHT_MAX = 1.95;

/** Brightness multiplier for ground at `level`. */
export function brightnessAt(level) {
  const b = 1 + (level - LIGHT_BASE) * LIGHT_STEP;
  return b < LIGHT_MIN ? LIGHT_MIN : b > LIGHT_MAX ? LIGHT_MAX : b;
}

/**
 * A copy of `img` at the exposure for `level`, baked once and cached on `res`.
 *
 * `ctx.filter` does this in one line, and that was the first version — but it
 * flushes canvas state on every change, and the exposure changes per level, so
 * it changed on nearly every blit. Measured over a heavy frame of 400 blits:
 *
 *   no lighting            6.3 ms
 *   ctx.filter per blit  193.3 ms      <- about five frames a second
 *   baked variants        13.5 ms
 *
 * So the filter still does the work, just once per (sheet, exposure) pair at
 * first use instead of thousands of times a second. There are only ten distinct
 * exposures between LIGHT_MIN and LIGHT_MAX, so the cache tops out around 270
 * small canvases and stays well inside a 16.7ms budget.
 */
export function litImage(res, key, img, level, dim = false) {
  const b = brightnessAt(level);
  // `dim` was a flag and is now a mode: true or 'dim' for the eye view's dark,
  // 'dormant' for ground you have not yet explored.
  const mode = dim === true ? 'dim' : (dim || '');
  if ((b === 1 && !mode) || !img) return img;

  // Asked thousands of times a frame, so found without building a string:
  // sheet, then mode, then exposure (as whole hundredths).
  const sheets = (res.litFast ||= new Map());
  let modes = sheets.get(key);
  if (!modes) sheets.set(key, modes = new Map());
  let byLight = modes.get(mode);
  if (!byLight) modes.set(mode, byLight = new Map());
  const light = Math.round(b * 100);
  const fast = byLight.get(light);
  if (fast) return fast;

  const cache = (res.litCache ||= new Map());
  const id = `${key}|${b.toFixed(2)}${mode ? `|${mode}` : ''}`;
  const hit = cache.get(id);
  if (hit) { byLight.set(light, hit); return hit; }

  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const c = canvas.getContext('2d');
  c.imageSmoothingEnabled = false;
  // The eye view's unexplored ground: the same exposure, pushed down into the
  // dark and drained of most of its colour, so explored ground stands out.
  // Dormant ground: the same picture with a little of the colour and light
  // taken out. Not dark, not grey — only less awake than the ground beside it
  // that you have stood on, so that where you have been looks like somewhere.
  // Glow: a hovered tree, lit up on top of the outline under it, so it is plain
  // which wood a click would fell.
  c.drawImage(img, 0, 0);
  const k = mode === 'dim' ? b * DIM : mode === 'dormant' ? b * DORMANT : mode === 'glow' ? b * GLOW : b;
  const sat = mode === 'dim' ? 0.45 : mode === 'dormant' ? 0.64 : 1;
  expose(c, canvas.width, canvas.height, k, sat);
  cache.set(id, canvas);
  byLight.set(light, canvas);
  return canvas;
}

/**
 * Brightness and saturation, done by hand on the pixels. `ctx.filter` says the
 * same thing in a line, but Safari has never drawn it, so on an iPhone every
 * hill was one flat shade. These are the numbers the CSS filters use.
 */
function expose(c, w, h, k, sat) {
  let data;
  try { data = c.getImageData(0, 0, w, h); } catch { return; }      // a picture from elsewhere: leave it as it is
  const d = data.data;
  const [r1, g1, b1] = [0.213 + 0.787 * sat, 0.715 - 0.715 * sat, 0.072 - 0.072 * sat];
  const [r2, g2, b2] = [0.213 - 0.213 * sat, 0.715 + 0.285 * sat, 0.072 - 0.072 * sat];
  const [r3, g3, b3] = [0.213 - 0.213 * sat, 0.715 - 0.715 * sat, 0.072 + 0.928 * sat];
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = Math.min(255, d[i] * k), g = Math.min(255, d[i + 1] * k), b = Math.min(255, d[i + 2] * k);
    if (sat === 1) { d[i] = r; d[i + 1] = g; d[i + 2] = b; continue; }
    d[i] = r * r1 + g * g1 + b * b1;
    d[i + 1] = r * r2 + g * g2 + b * b2;
    d[i + 2] = r * r3 + g * g3 + b * b3;
  }
  c.putImageData(data, 0, 0);
}

/** How dark unexplored ground goes in the eye view. */
export const DIM = 0.38;

/** How much light unexplored ground keeps the rest of the time. */
export const DORMANT = 0.93;

/** How much brighter a hovered tree is drawn. */
export const GLOW = 1.1;

/**
 * Draw one column, bottom level first so each level covers the one beneath it.
 *
 * @param {CanvasRenderingContext2D} ctx  world-space context (already translated)
 * @param {{images:Object}} res
 * @param {{q,r,h,sprite,frame}} col
 * @param {boolean|string} dim  '' as it is, 'dim' for the eye view, 'dormant' for unexplored
 * @param {number} sway  pixels to push the top level sideways
 */
export function drawColumn(ctx, res, col, dim = false, sway = 0) {
  const img = res.images[col.sprite];
  if (!img) return;

  const sx = col.frame * GEOM.frameWidth;
  const x = frameOrigin(col.q, col.r, 0).x;

  // The usual case: the whole stack, drawn once and stamped. Every column of
  // the same tile, frame and height looks the same, lighting and all.
  if (!sway && col.h > 0) {
    const stack = stackImage(res, col, img, dim);
    if (stack) {
      ctx.drawImage(stack, x, frameOrigin(col.q, col.r, col.h).y);
      return;
    }
  }

  for (let level = 0; level <= col.h; level++) {
    ctx.drawImage(litImage(res, col.sprite, img, level, dim),
      sx, 0, GEOM.frameWidth, GEOM.frameHeight,
      x + (level === col.h ? sway : 0), frameOrigin(col.q, col.r, level).y, GEOM.frameWidth, GEOM.frameHeight);
  }
}

/** How many stacks to keep before starting again: far more than a world uses. */
const STACK_LIMIT = 1600;

/**
 * A whole column, every level of it, lit and stacked into one small canvas:
 * drawn once for each tile, frame, height and mode, then stamped wherever that
 * column stands. A tall hill is one draw a frame instead of one per level.
 * The stack's top is the top level's frame; each level below sits a wall lower.
 */
const stackMemo = new WeakMap();   // column -> { sprite, frame, h, mode, stacks, canvas }
function stackImage(res, col, img, dim) {
  const mode = dim === true ? 'dim' : (dim || '');
  // The column remembers its own stack, so most frames find it without a key.
  const memo = stackMemo.get(col);
  if (memo && memo.mode === mode && memo.sprite === col.sprite && memo.frame === col.frame
    && memo.h === col.h && memo.stacks === res.stacks) return memo.canvas;
  const canvas = stackFor(res, col, img, dim, mode);
  stackMemo.set(col, { mode, sprite: col.sprite, frame: col.frame, h: col.h, stacks: res.stacks, canvas });
  return canvas;
}

function stackFor(res, col, img, dim, mode) {
  const stacks = (res.stacks ||= new Map());
  const key = `${col.sprite}|${col.frame}|${col.h}|${mode}`;
  let c = stacks.get(key);
  if (c) return c;
  if (stacks.size >= STACK_LIMIT) stacks.clear();
  c = document.createElement('canvas');
  c.width = GEOM.frameWidth;
  c.height = GEOM.frameHeight + col.h * GEOM.wallHeight;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const sx = col.frame * GEOM.frameWidth;
  for (let level = 0; level <= col.h; level++) {
    g.drawImage(litImage(res, col.sprite, img, level, dim),
      sx, 0, GEOM.frameWidth, GEOM.frameHeight,
      0, (col.h - level) * GEOM.wallHeight, GEOM.frameWidth, GEOM.frameHeight);
  }
  stacks.set(key, c);
  return c;
}
