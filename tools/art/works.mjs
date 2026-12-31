// works.mjs — what you build, where the released game had nothing to draw it with.
import { Paint, stone, tuft } from './paint.mjs';
import { course } from './places.mjs';

/** A pitched roof seen from the front and above: rows of slates or thatch, lit from the top left. */
function roof(p, x, y, w, rows, ramp, { inset = 1, hang = 1 } = {}) {
  const [line, dark, mid, lit, ridge] = ramp;
  for (let j = 0; j < rows; j++) {
    const a = x + Math.max(0, Math.round((rows - 1 - j) * inset * 0.5)), b = x + w - 1 - Math.max(0, Math.round((rows - 1 - j) * inset * 0.5));
    const row = Math.floor(j / 3), low = j % 3 === 2;
    for (let X = a; X <= b; X++) {
      const u = (X - a) / (b - a);
      const joint = (X + (row % 2 ? 2 : 0)) % 4 === 0;
      let c = low ? (u > 0.62 ? line : dark) : joint ? (u > 0.6 ? dark : mid) : u < 0.42 - row * 0.03 ? lit : u < 0.74 ? mid : dark;
      if (j === 0) c = ridge; else if (j === 1 && u < 0.7) c = lit;
      p.px(X, y + j, c);
    }
  }
  // the eave stands out over the wall
  if (hang) { const Y = y + rows; for (let X = x - 1; X <= x + w; X++) p.px(X, Y, line); }
  return p;
}
const SLATE = ['-', '+', '=', '<', '>'];
const THATCH = ['?', ':', ';', ',', '|'];

/** The line round a building: each part's own dark, so nothing looks cut out with scissors. */
const own = (x, y, near) => {
  const has = str => near.some(c => str.includes(c));
  if (has('?:;,|')) return '?';
  if (has('-+=<>')) return '-';
  if (has('abcdefgh')) return 'a';
  if (has('jklmn')) return 'o';
  if (has('Wz')) return 'R';
  if (has('IJKL')) return 'I';
  if (has('234567')) return '1';
  if (has('qrstuv')) return 'q';
  return null;
};

export const house = () => {
  const p = new Paint();
  p.ground(2, 1, 13, 3);
  // chimney, behind, and clear of the ridge
  course(p, 4, -34, 5, 12, {}); p.rows(3, -35, ['0766650', '0000000']);
  // stone below
  course(p, -10, -7, 21, 8, {});
  p.rect(7, -7, 4, 8, '3'); for (let y = -5; y <= 0; y += 3) p.h_(7, y, 4, '1');
  // timber and plaster above, standing out a little over the stone
  p.rect(-11, -16, 23, 8, 'l'); p.rect(-11, -16, 8, 8, 'm'); p.rect(7, -16, 5, 8, 'k');
  p.h_(-11, -16, 23, 'j').h_(-11, -15, 23, 'k');                       // the shade of the eave
  for (const x of [-11, -4, 3, 11]) { p.v_(x, -16, 8, 'c'); if (x < 9) p.px(x, -14, 'e').px(x, -13, 'e'); }
  p.rows(-12, -9, ['bgggfffgffffffgffffeeeedb', 'abbbbbbbbbbbbbbbbbbbbbbba']);
  // windows, lit
  const pane = (x, y) => p.rows(x, y, ['ccccc', 'cMNMc', 'cHMHc', 'beeeb']);
  pane(-10, -14); pane(-3, -14); pane(5, -14); pane(4, -5);
  p.rows(3, -2, ['.vuv%u.', 'bgfffeb']);
  // the door, up a step
  p.rows(-6, -7, ['.0000.', '0abba0', 'abgfca', 'abgfca', 'abgMca', 'abgfca', 'abgfca', 'abgfca']);
  p.rows(-7, 1, ['66666653', '22222221']);
  // the roof
  roof(p, -13, -28, 27, 12, SLATE, { inset: 0.7 });
  // a dormer to let the smoke of the kitchen out and the morning in
  p.rows(-8, -26, ['...>>...', '..<<=+..', '.<<==++.', '<<lmkl++', '.-lMMk-.', '.-lHMk-.', '.------.']);
  p.outline(own);
  // things by the wall
  p.rows(-15, -5, ['.bbb.', 'bgfeb', 'IJJJI', 'bgfeb', 'IJJJI', '.bbb.']);
  p.rows(10, -4, ['.aaaaa.', 'aihgfia', 'ahiaihg', 'aaaaaaa', 'gihahia', '.aaaaa.']);
  tuft(p, -9, 2, 0); tuft(p, 7, 2, 0);
  return p;
};

export const tent_set = () => {
  const p = new Paint();
  p.ground(1, 1, 10, 2);
  // the poles, crossed at the top
  p.line(-3, -20, 1, -15, 'g').line(3, -20, -1, -15, 'e').line(0, -21, 0, -15, 'f');
  // the cover: hides sewn edge to edge, taut from the ridge to the pegs
  const half = j => Math.round(1.4 + j * 0.46 + (j > 12 ? (j - 12) * 0.35 : 0));
  for (let j = 0; j <= 16; j++) {
    const n = half(j);
    for (let X = -n; X <= n; X++) {
      const u = (X + n) / (2 * n);
      p.px(X, -15 + j, u < 0.24 ? 'l' : u < 0.52 ? 'k' : u < 0.76 ? 'j' : 'p');
    }
  }
  // seams, following the slope, with the stitches showing
  p.line(-2, -10, -6, 0, 'j').line(3, -10, 6, 0, 'o').px(-4, -6, 'n').px(-5, -3, 'n').line(-4, -6, 5, -7, 'j');
  // patches of a different beast
  p.rows(-7, -4, ['.g', 'gf']); p.rows(2, -12, ['pp', '.o']);
  // the door flap, folded back on itself
  p.rows(-2, -9, ['..X..', '..XXm', '.XXXml', '.XXXml', '.XXYml', 'XXYYYm', 'XXYYYm', 'XYYYYY', 'XYZZYY', 'YZZZZY']);
  p.outline((x, y) => (y > -14 ? 'o' : 'a'));
  // guys and pegs, and a bedroll that is out to air
  p.line(-10, 0, -13, 2, 'Q').line(10, 0, 13, 2, 'Q'); p.rows(-14, 1, ['g', 'b']); p.rows(14, 1, ['g', 'b']);
  p.rows(8, -1, ['.ooooo.', 'opgfgpo', 'oefgfeo', '.ooooo.']);
  return p;
};

export const coop = () => {
  const p = new Paint();
  p.ground(1, 2, 12, 2);
  for (const x of [-8, 7]) p.rows(x, -4, ['bgb', 'bfb', 'bfb', 'beb', 'aaa']);
  // boards, a gap of dark under them
  p.rect(-7, -3, 15, 2, 'o');
  for (let i = 0; i < 6; i++) { const y = -13 + i * 2 - (i > 4 ? 1 : 0); p.h_(-8, y, 17, i % 2 ? 'f' : 'g').h_(-8, y + 1, 17, 'd'); p.h_(5, y, 4, 'e').h_(5, y + 1, 4, 'c'); }
  for (const x of [-4, 3]) for (const y of [-12, -8, -5]) p.px(x, y, 'c');
  p.h_(-8, -13, 17, 'c');
  // the pop-hole, and somebody at home
  p.rows(-3, -11, ['.bbbb.', 'boooob', 'boooob', 'bonnob', 'bo%nob', 'boMnob', 'bbbbbb']);
  p.rows(4, -10, ['bbbb', 'bXXb', 'bbbb', 'bXXb', 'bbbb']);
  // straw coming out of everything
  p.rows(-9, -4, ['Q.', 'VQ', '.O']); p.rows(-4, -5, ['V.....QV', '.Q...O..']);
  // the ramp
  p.rows(-6, -3, ['..bggb', '..bcfb', '.bggb.', '.bcfb.', 'bggb..', 'bcfb..', 'bbbb..']);
  roof(p, -10, -22, 21, 9, THATCH, { inset: 0.9 });
  p.rows(-6, -23, ['||||||||||,,']); p.px(-9, -13, ':').px(-5, -13, ';').px(1, -13, ':').px(6, -13, ':').px(9, -13, '?');
  p.outline(own);
  // a trough
  p.rows(2, 3, ['bbbbbbbbb', 'bVQVQVQOb', 'aaaaaaaaa']);
  return p;
};

export const hive = () => {
  const p = new Paint();
  p.ground(1, 2, 9, 2);
  // the stool it stands on
  p.rows(-8, -3, ['bbbbbbbbbbbbbbbbb', 'bggggfgggggfffeeb', 'bcccccccccccccccb', '.bfb.........beb.', '.bfb.........beb.', '.bbb.........bbb.']);
  // straw rope, coiled round and round to a point
  const w = [2, 3, 4, 5, 5, 6, 6, 6];
  w.forEach((n, i) => {
    const y = -19 + i * 2;
    for (let X = -n; X <= n; X++) { const u = (X + n) / (2 * n); p.px(X, y, u < 0.15 ? ',' : u < 0.42 ? '|' : u < 0.7 ? ',' : ';'); p.px(X, y + 1, (X + i) % 3 === 0 ? ':' : u < 0.7 ? ';' : ':'); }
  });
  p.rows(-1, -21, [',|;', '?:?']);
  p.rows(-2, -7, ['.???.', '?XXX?', '?XXX?']);
  p.outline((x, y, near) => (near.some(c => ':;,|?'.includes(c)) ? '?' : null));
  // what brought them
  const flower = (x, y, c) => p.rows(x, y, [`.${c}.`, `${c}N${c}`, `.${c}.`, '.r.', 'ur.']);
  flower(-13, -3, 'n'); flower(8, -1, '^'); flower(-10, 1, '~'); flower(11, -4, 'n');
  tuft(p, -12, 4, 0); tuft(p, 9, 5, 0);
  return p;
};

export const net_set = () => {
  const p = new Paint();
  // two poles in the bed of it, and the net let down between them, bellied by the water
  const sag = x => Math.round(Math.sin(((x + 12) / 24) * Math.PI) * 4);
  for (let x = -11; x <= 11; x++) {
    const top = -9 + sag(x), deep = 9 - Math.round(Math.abs(x) * 0.18);
    for (let j = 1; j < deep; j++) { const on = (x + j) % 4 === 0 || (x - j + 40) % 4 === 0; if (on) p.px(x, top + j, j > 6 ? '~' : j > 4 ? 'k' : 'l'); }
    p.px(x, top, 'Q').px(x, top + 1, 'O');
  }
  for (const x of [-7, 0, 7]) p.rows(x - 1, -10 + sag(x), ['.%.', '%z%', 'W%W']);
  for (const x of [-14, 11]) p.rows(x, -15, ['.hh.', 'bgeb', 'bgeb', 'bfeb', 'bgeb', 'QVQO', 'bgeb', 'bfdb', 'bgeb', 'bgeb', 'bfdb', 'bgeb', 'bcdb', 'bccb', 'aaaa']);
  p.rows(-16, 0, ['^^.....^^', '.^^^^^^^.']); p.rows(9, 0, ['^^.....^^', '.^^^^^^^.']);
  p.rows(-3, 2, ['.6L6..', '6LKL6J', '.6K6..']);
  return p;
};

export const brick_furnace = (lit = true) => {
  const p = new Paint();
  p.ground(1, 2, 11, 2);
  // the stack, drawn in as it goes up, a stone cap on it
  const bricks = (x, y, w, h, shift = 0) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const u = i / w, bed = j % 3 === 2, joint = (i + (Math.floor(j / 3) % 2 ? 2 : 0) + shift) % 5 === 4;
      p.px(x + i, y + j, bed ? (u > 0.7 ? 'R' : 'W') : joint ? 'W' : u < 0.3 ? 'z' : u < 0.72 ? 'T' : 'S');
    }
    // a brick here and there fired darker or paler than its neighbours
    for (const [a, b, c] of [[1, 3, 'U'], [w - 4, 0, 'W'], [Math.floor(w / 2), 6, 'S']]) if (b < h - 1 && a + 2 < w) p.h_(x + a, y + b, 2, c);
  };
  bricks(-1, -24, 6, 6); bricks(-3, -18, 10, 5, 2); p.rows(-2, -26, ['.76665.', '6555553', '2222221']);
  bricks(-9, -13, 19, 14, 1);
  p.rows(-10, -14, ['666666666666666666653', '555555555555555555533', '222222222222222222221']);
  // two mouths: bread to the left, iron to the right
  const F = lit ? { X: 'F', Y: 'G', Z: 'H', N: 'M' } : { X: 'X', Y: 'Y', Z: 'Z', N: 'Y' };
  const arch = (x, y) => { p.rows(x, y, ['.UzUU.', 'UWXXWU', 'WXXXXW', 'zXYYXS', 'WYZZYR', 'WZNNZR'], F); };
  arch(-7, -7); arch(2, -7);
  p.rows(-10, -1, ['66666666666666666665', '22222222222222222221']);
  p.outline(own);
  // a peel and tongs leant on the wall
  p.line(11, -11, 13, 0, 'f').line(12, -11, 14, 0, 'c'); p.rows(10, -14, ['.hg.', 'hgfe', 'gffe', '.fe.']);
  return p;
};
export const brick_furnace_cold = () => brick_furnace(false);
void stone;
