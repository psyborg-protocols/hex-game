// broken.mjs — the ends of a bridge that lost its middle, cut from the artist's
// own bridge (new_tiles/Tiles_Bridge.png) and left out in the weather.

import { readPng } from '../png_read.js';
import { fileURLToPath } from 'node:url';
import { Paint } from './paint.mjs';
import { PAL } from './palette.mjs';

const WOOD = [...'abcdefghi'], OLD = { a: 'A', b: 'b', c: 'B', d: 'C', e: 'd', f: 'D', g: 'E', h: 'E', i: 'l' };
const rgb = c => [1, 3, 5].map(i => parseInt(PAL[c].slice(i, i + 2), 16));
const near = (r, g, b) => WOOD.map(c => [c, rgb(c).reduce((a, v, i) => a + (v - [r, g, b][i]) ** 2, 0)]).sort((a, z) => a[1] - z[1])[0][0];

/**
 * @param frame  which of his decks: 0 up and down, 1 rising to the right, 2 falling to it
 * @param side   -1 or 1: the end of it that is still there, up/left or down/right
 */
export function deckEnd(frame, side) {
  const file = fileURLToPath(new URL('../../new_tiles/Tiles_Bridge.png', import.meta.url));
  const { width, data } = readPng(file);
  const p = new Paint(32, 48, 16, 28);
  const snap = [0, 2, 1, 3, 1, 0, 2, 1];
  for (let y = 0; y < 48; y++) for (let x = 0; x < 32; x++) {
    const i = (y * width + frame * 32 + x) * 4;
    if (data[i + 3] < 128) continue;
    const X = x - 16, Y = y - 28;
    const along = (frame === 0 ? Y : X) * side;
    const across = frame === 0 ? X : Y - (frame === 1 ? -X : X) * 0.36;
    const beam = Math.abs(across) > 4.2;                      // the rails run on after the planks have gone
    const keep = along >= (beam ? 1 + (across > 0 ? 3 : 0) : 4 + snap[((Math.round(across) % 8) + 8) % 8]);
    if (!keep) continue;
    const c = near(data[i], data[i + 1], data[i + 2]);
    p.px(X, Y, along < 9 || (x * 7 + y * 3) % 5 === 0 ? OLD[c] : c);
  }
  // a pale splintered edge where it went
  const cut = [];
  p.each((x, y, c) => { if (c !== '.' && c !== 'A') { const [a, b] = frame === 0 ? [x, y - side] : [x - side, y]; if (p.get(a, b) === '.' && Math.abs(frame === 0 ? y : x) < 9) cut.push([x, y]); } return null; });
  for (const [x, y] of cut) p.px(x, y, 'h');
  return p;
}
