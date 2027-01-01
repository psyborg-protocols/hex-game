// paint.mjs — a small grid to draw sprites on, by letter (palette.mjs).
// (0, 0) is the spot that stands on the middle of a hex; up is negative.

import { PAL, SHADE } from './palette.mjs';

export class Paint {
  constructor(w = 72, h = 80, ax = 36, ay = 56) { Object.assign(this, { w, h, ax, ay }); this.g = new Array(w * h).fill('.'); this.s = new Uint8Array(w * h); }
  i(x, y) { x = Math.round(x) + this.ax; y = Math.round(y) + this.ay; return x < 0 || y < 0 || x >= this.w || y >= this.h ? -1 : y * this.w + x; }
  get(x, y) { const i = this.i(x, y); return i < 0 ? '.' : this.g[i]; }
  px(x, y, c) { const i = this.i(x, y); if (i >= 0) this.g[i] = c; return this; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c); return this; }
  h_(x, y, n, c) { return this.rect(x, y, n, 1, c); }
  v_(x, y, n, c) { return this.rect(x, y, 1, n, c); }
  line(x0, y0, x1, y1, c) {
    const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    for (;;) { this.px(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
    return this;
  }
  /** Letters as they stand: '.' leaves what is there, ' ' too, '_' rubs it out. */
  rows(x, y, rows, swap = null) {
    rows.forEach((r, j) => [...r].forEach((c, i) => { if (c === '.' || c === ' ') return; this.px(x + i, y + j, c === '_' ? '.' : swap?.[c] ?? c); }));
    return this;
  }
  poly(pts, c) {
    const ys = pts.map(p => p[1]);
    for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
      const xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
        if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) xs.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.ceil(xs[i] - 0.5); x <= Math.floor(xs[i + 1] - 0.5); x++) this.px(x, y, c);
    }
    return this;
  }
  oval(cx, cy, rx, ry, c) { for (let y = -Math.ceil(ry); y <= ry; y++) for (let x = -Math.ceil(rx); x <= rx; x++) if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1) this.px(cx + x, cy + y, c); return this; }
  /** Change letters to others inside a box. */
  tint(x, y, w, h, map) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = this.get(x + i, y + j); if (map[c]) this.px(x + i, y + j, map[c]); } return this; }
  each(fn) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const c = this.g[y * this.w + x]; const n = fn(x - this.ax, y - this.ay, c); if (n) this.g[y * this.w + x] = n; } return this; }
  stamp(other, dx = 0, dy = 0, flip = false) { for (let y = 0; y < other.h; y++) for (let x = 0; x < other.w; x++) { const c = other.g[y * other.w + x]; const s = other.s[y * other.w + x]; const X = (flip ? -(x - other.ax) : x - other.ax) + dx, Y = y - other.ay + dy; if (s) this.shade(X, Y); if (c !== '.') this.px(X, Y, c); } return this; }
  /** A line round everything drawn so far: `pick(x, y, near)` chooses its letter. */
  outline(pick, corners = false) {
    const out = [];
    for (let y = -this.ay; y < this.h - this.ay; y++) for (let x = -this.ax; x < this.w - this.ax; x++) {
      if (this.get(x, y) !== '.') continue;
      const near = [[0, -1], [-1, 0], [1, 0], [0, 1], ...(corners ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : [])].map(([a, b]) => this.get(x + a, y + b)).filter(c => c !== '.');
      if (near.length) { const c = typeof pick === 'function' ? pick(x, y, near) : pick; if (c) out.push([x, y, c]); }
    }
    for (const [x, y, c] of out) this.px(x, y, c);
    return this;
  }
  shade(x, y) { const i = this.i(x, y); if (i >= 0) this.s[i] = 1; return this; }
  /** The soft shadow on the ground, falling a little to the right as the artist's does. */
  ground(cx, cy, rx, ry) { for (let y = -ry; y <= ry; y++) { const n = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + 0.4) * (ry + 0.4))))); for (let x = -n; x <= n; x++) this.shade(cx + x, cy + y); } return this; }
  /** RGBA, shadow under everything. */
  rgba() {
    const b = Buffer.alloc(this.w * this.h * 4);
    for (let i = 0; i < this.g.length; i++) {
      const c = this.g[i];
      if (c !== '.') { const h = PAL[c]; if (!h) throw new Error(`no colour ${c}`); b[i * 4] = parseInt(h.slice(1, 3), 16); b[i * 4 + 1] = parseInt(h.slice(3, 5), 16); b[i * 4 + 2] = parseInt(h.slice(5, 7), 16); b[i * 4 + 3] = 255; }
      else if (this.s[i]) { b[i * 4] = SHADE[0]; b[i * 4 + 1] = SHADE[1]; b[i * 4 + 2] = SHADE[2]; b[i * 4 + 3] = SHADE[3]; }
    }
    return b;
  }
}

// ------------------------------------------------------ things used all over

/** A boulder as Decor.png draws them: one line round it, lit top left, mauve bottom right. */
const STONES = {
  1: ['11'],
  2: ['.1.', '151', '.1.'],
  3: ['.11.', '1651', '1531', '.11.'],
  4: ['.111.', '16651', '16551', '15331', '.111.'],
  5: ['..111.', '.16651', '166551', '165531', '153331', '.1111.'],
  6: ['..1111..', '.166651.', '16665551', '16655551', '15555331', '15553331', '.111111.'],
  7: ['...1111...', '..166651..', '.16665551.', '1666555551', '1665555551', '1655555331', '1555533331', '.11111111.'],
};
export function stone(p, x, y, size, swap = null) { const r = STONES[size]; p.rows(x - Math.floor(r[0].length / 2), y - r.length + 1, r, swap); return p; }

/** A tuft of grass, or a leafy clump: dark below, light to the top left. */
const TUFTS = [
  ['v.u.', 'uvuv', '.rr.'],
  ['.v..v', 'uvu.u', 'ruvur', '.rrr.'],
  ['..vv..', '.vvuu.', 'vuuutr', 'uuttrr', '.rrrr.'],
];
export const tuft = (p, x, y, n = 0) => p.rows(x, y - TUFTS[n].length + 1, TUFTS[n]);

/** Fur-free rock, chipped into planes: each patch of `inside` takes the tone its plane would. */
export function facets(p, inside, planes, seedXY) {
  // planes: [{ x, y, c }] — the nearest one wins, with x weighed a little less so planes stand taller than wide.
  p.each((x, y) => {
    if (!inside(x, y)) return null;
    let best = null, bd = 1e9;
    for (const f of planes) { const d = ((x - f.x) * (f.sx || 1)) ** 2 + ((y - f.y) * (f.sy || 0.8)) ** 2; if (d < bd) { bd = d; best = f; } }
    return best.c;
  });
  void seedXY;
  return p;
}
