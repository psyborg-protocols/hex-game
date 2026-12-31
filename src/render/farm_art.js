// farm_art.js — what stands in a field that the farming sheets do not have:
// grain, in three heights, and the small signs that a field wants you.

const px = (ctx, c, x, y, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };

/** Rows across the turned earth, the back ones first. */
const ROWS = [[-9, -6, 9], [-12, -2, 12], [-12, 2, 12], [-9, 6, 9]];

export function drawGrain(ctx, x, y, stage, t = 0) {
  for (const [x0, dy, x1] of ROWS) {
    for (let dx = x0; dx <= x1; dx += 3) {
      const at = x + dx, base = y + dy;
      const lean = stage > 0 && Math.sin(t * 1.3 + at * 0.35 + dy) > 0.45 ? 1 : 0;
      if (stage === 0) { px(ctx, '#5c7d25', at, base - 1, 1, 2); px(ctx, '#8db85a', at + 1, base - 2, 1, 1); continue; }
      if (stage === 1) { px(ctx, '#4d6b1c', at, base - 4, 1, 5); px(ctx, '#7c9b34', at + lean, base - 5, 1, 3); px(ctx, '#98b84a', at + 1, base - 3, 1, 2); continue; }
      px(ctx, '#a67b26', at, base - 5, 1, 6);
      px(ctx, '#d9ad48', at + lean, base - 8, 2, 4);
      px(ctx, '#f5dc8f', at + lean, base - 8, 1, 2);
    }
  }
}

/** Weeds come up between the rows when nobody has been by. */
export function drawWeeds(ctx, x, y) {
  for (const [dx, dy] of [[-8, 0], [5, -3], [1, 4], [9, 3]]) { px(ctx, '#3f5a1c', x + dx, y + dy - 2, 1, 3); px(ctx, '#7c9b34', x + dx + 1, y + dy - 3, 1, 2); px(ctx, '#7c9b34', x + dx - 1, y + dy - 2, 1, 1); }
}

/** A crow or two, on a field that nothing is guarding. */
export function drawCrow(ctx, x, y, t = 0) {
  const peck = Math.sin(t * 2.6 + x) > 0.4 ? 1 : 0;
  px(ctx, '#1b1420', x - 2, y - 3, 4, 2); px(ctx, '#3a3350', x - 1, y - 3, 2, 1); px(ctx, '#1b1420', x + 2, y - 5 + peck, 2, 2); px(ctx, '#c9a227', x + 4, y - 4 + peck, 1, 1); px(ctx, '#1b1420', x - 4, y - 2, 2, 1); px(ctx, '#1b1420', x, y - 1, 1, 1);
}
