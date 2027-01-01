// farm_art.js — what stands in a field that the farming sheets do not have:
// grain, beans up their sticks, herbs in rows, and the small signs that a field
// wants you. (Pumpkins are the artist's own.) Painted in tools/art/finds.mjs.

import { drawWork } from './works.js';

/** Where a plant stands on the turned earth, the back ones first. */
const GRAIN = [[-5, -3], [5, -3], [-10, 3], [0, 3], [10, 3], [-5, 8], [5, 8]];
const BEANS = [[-4, -1], [7, 0], [-9, 6], [2, 8]];
const HERBS = [[-5, -3], [6, -3], [-9, 3], [2, 3], [-5, 9], [6, 9]];

export function drawCrop(ctx, x, y, crop, stage, t = 0) {
  if (crop === 'grain') {
    for (const [dx, dy] of GRAIN) {
      const lean = stage > 0 && Math.sin(t * 1.3 + (x + dx) * 0.12 + dy * 0.3) > 0.45;
      drawWork(ctx, `grain_${stage}${lean ? '_lean' : ''}`, x + dx, y + dy);
    }
  } else if (crop === 'beans') for (const [dx, dy] of BEANS) drawWork(ctx, `beanpole_${stage}`, x + dx, y + dy);
  else if (crop === 'herb') for (const [dx, dy] of HERBS) drawWork(ctx, `herbrow_${stage}`, x + dx, y + dy);
}

/** Weeds come up between the rows when nobody has been by. */
export function drawWeeds(ctx, x, y) { for (const [dx, dy] of [[-10, 1], [4, -1], [8, 8]]) drawWork(ctx, 'weeds', x + dx, y + dy); }

/** A crow or two, on a field that nothing is guarding. */
export function drawCrow(ctx, x, y, t = 0) { drawWork(ctx, Math.sin(t * 2.6 + x) > 0.4 ? 'crow_peck' : 'crow', x, y, { flip: x % 2 === 0 }); }
