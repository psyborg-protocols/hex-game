// beasts.js — deer, boar and bear: which picture, and when. The pictures are
// painted (tools/art/beasts.mjs, decor/Works.png), facing right.
//
// `o` is { facing, t, moving, legT, alert, flash }.

import { drawWork } from './works.js';

export function drawBeast(ctx, x, y, kind, o = {}) {
  x = Math.round(x); y = Math.round(y);
  const t = o.t || 0;
  const step = o.moving ? Math.floor((o.legT || 0) * 4 + 1) % 4 : 0;
  let name = `${kind}_${step}`;
  // A deer grazes until it hears you; a boar puts its back up.
  if (kind === 'deer' && !o.moving && !o.alert && Math.sin(t * 0.5 + x) < -0.2) name = 'deer_graze';
  if (kind === 'boar' && o.alert) name = `boar_angry_${step}`;
  drawWork(ctx, name, x, y, { flip: (o.facing ?? 1) < 0, flash: o.flash });
  if (kind === 'bear' && o.alert && !o.flash) {
    const f = (o.facing ?? 1) < 0 ? -1 : 1;
    ctx.fillStyle = '#c23a22';
    for (const dx of [7, 11]) ctx.fillRect(x + dx * f, y - 12, 1, 1);
  }
}
