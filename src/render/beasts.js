// beasts.js — deer, boar and bear, in the same idiom as the dog and the rabbit:
// a dark back, a mid flank, a lit top, whole pixels, and a shadow under them.
//
// Drawn facing right and mirrored. `o` is { facing, t, moving, legT, alert,
// flash, open }.

const shadow = (ctx, x, y, w) => { ctx.fillStyle = 'rgba(20, 16, 30, 0.30)'; ctx.fillRect(x - w, y, w * 2, 2); ctx.fillRect(x - w + 1, y - 1, w * 2 - 2, 1); };

/** Plot helper: `dx` counts from the middle, forward positive. */
function plotter(ctx, x, y, f, flash) {
  return (c, dx, dy, w = 1, h = 1) => {
    ctx.fillStyle = flash ? '#ffffff' : c;
    ctx.fillRect(f > 0 ? x + dx : x - dx - w + 1, y + dy, w, h);
  };
}

export function drawBeast(ctx, x, y, kind, o = {}) {
  x = Math.round(x); y = Math.round(y);
  const f = (o.facing ?? 1) >= 0 ? 1 : -1;
  const p = plotter(ctx, x, y, f, o.flash);
  const step = o.moving ? Math.round(Math.sin((o.legT || 0) * Math.PI * 2) * 2) : 0;
  const breath = !o.moving && Math.sin((o.t || 0) * 2 + x) > 0.5 ? 1 : 0;
  if (kind === 'deer') return deer(ctx, x, y, p, step, breath, o);
  if (kind === 'boar') return boar(ctx, x, y, p, step, breath, o);
  if (kind === 'bear') return bear(ctx, x, y, p, step, breath, o);
}

function deer(ctx, x, y, p, step, breath, o) {
  shadow(ctx, x, y, 6);
  const D = '#4a2e1b', M = '#a5683a', L = '#c98d55', W = '#f0dfc0';
  // Legs, thin and long.
  for (const [dx, s] of [[-5, step], [-3, -step], [2, -step], [4, step]]) { p(D, dx + (s > 0 ? 1 : s < 0 ? -1 : 0), -5, 1, 5); }
  p(D, -6, -11, 11, 6); p(M, -5, -10, 9, 4); p(L, -5, -10, 8, 1); p(W, -4, -6, 6, 1);
  for (const [dx, dy] of [[-3, -8], [0, -9], [2, -8]]) p(W, dx, dy);
  p(W, -7, -10, 1, 2);
  // Neck and head: up when it has heard you, down when it has not.
  const up = o.alert || o.moving || Math.sin((o.t || 0) * 0.5 + x) > -0.2;
  if (up) {
    p(D, 3, -16, 4, 6); p(M, 4, -15, 2, 6); p(D, 4, -19, 6, 4); p(M, 5, -18, 4, 2); p(L, 5, -18, 2, 1); p(D, 9, -17); p('#1b1420', 7, -18);
    p(D, 3, -20, 2, 2); p(L, 3, -19);
    p('#d9c08c', 5, -23, 1, 4); p('#d9c08c', 7, -24, 1, 5); p('#d9c08c', 4, -23); p('#d9c08c', 8, -22); p('#d9c08c', 9, -24);
  } else {
    p(D, 4, -9, 4, 6); p(M, 5, -8, 2, 5); p(D, 6, -4 - breath, 6, 4); p(M, 7, -3 - breath, 4, 2); p('#1b1420', 9, -3 - breath);
    p('#d9c08c', 6, -7, 1, 3); p('#d9c08c', 8, -8, 1, 4);
  }
}

function boar(ctx, x, y, p, step, breath, o) {
  shadow(ctx, x, y, 7);
  const D = '#231819', M = '#4d3a35', L = '#6f574c';
  for (const [dx, s] of [[-5, step], [-3, -step], [2, -step], [4, step]]) p(D, dx + (s > 0 ? 1 : 0), -3, 2, 3);
  p(D, -7, -10 - breath, 13, 8); p(M, -6, -9 - breath, 11, 5); p(L, -6, -9 - breath, 8, 1);
  // Bristles along the back, up when it is angry.
  for (let i = -5; i < 5; i += 2) p(D, i, -11 - breath - (o.alert ? 1 : 0), 1, 2);
  p(D, 4, -8, 6, 6); p(M, 5, -7, 4, 4); p('#8a6a5e', 9, -5, 2, 3); p(D, 10, -4);
  p('#f0e6d2', 8, -3, 2, 1); p('#f0e6d2', 9, -4); p(o.alert ? '#f06070' : '#e6c98a', 7, -7);
  p(D, 4, -10, 2, 2); p(M, -8, -8, 1, 3);
}

function bear(ctx, x, y, p, step, breath, o) {
  shadow(ctx, x, y, 10);
  const D = '#2a1a14', M = '#5a3a28', L = '#83583c';
  for (const [dx, s] of [[-8, step], [-4, -step], [3, -step], [6, step]]) { p(D, dx + (s > 0 ? 1 : 0), -5, 4, 5); p(M, dx + 1 + (s > 0 ? 1 : 0), -5, 2, 3); }
  p(D, -10, -15 - breath, 18, 12); p(M, -9, -14 - breath, 16, 9); p(L, -8, -14 - breath, 12, 2); p(D, -5, -16 - breath, 9, 1); p(L, -4, -15 - breath, 7, 1);
  p(D, 5, -17, 9, 9); p(M, 6, -16, 7, 7); p(L, 6, -16, 4, 1); p('#a87c58', 11, -12, 4, 3); p(D, 14, -12, 1, 1);
  p(D, 6, -19, 2, 2); p(D, 10, -19, 2, 2); p(M, 6, -18); p('#1b1420', 10, -14); if (o.alert) { p('#f06070', 10, -14); p('#f0e6d2', 12, -9, 1, 1); p('#f0e6d2', 14, -9, 1, 1); }
}
