// places.mjs — the seven old places, as they are found and as they are left.
import { Paint, stone, tuft } from './paint.mjs';

// ------------------------------------------------------------------- the mine
//
// It is cut into the wall of the hex behind (scene.js puts it only where there
// is one). The foot of that wall is at y = -12 and runs from x = -10 to 10; the
// timbers stand proud of it, and everything else lies on the ground in front.

const WALL = -12;

/**
 * What cutting a way in did to the wall: chips off the edge, cracks running up
 * from the corners, and seams of ore, which is why anybody came. The wall itself
 * is left as the tile has it, so the mine is in this cliff and not in front of one.
 */
function hewn(p) {
  p.rows(-14, -37, [
    '..........0.................',
    '.........06..........0......',
    '.........0............06....',
    '....................0..0....',
  ]);
  // left of the frame, lit; right of it, in the shade the timbers throw
  p.rows(-13, -28, ['.660', '6550', '.560', '.0.0', '6600', '.550', '..60', '.000', '6660', '.550', '.600', '...0', '.660', '6550', '6550', '0000']);
  p.rows(9, -28, ['022.', '0223', '023.', '000.', '022.', '0223', '022.', '000.', '02..', '0223', '022.', '000.', '022.', '0223', '0220', '0000']);
  p.rows(9, -35, ['U.....', 'TU....', '.TTU..', '...S..']);
  p.rows(10, -24, ['TU.', '.ST', '..S']);
  p.rows(-13, -20, ['T..', 'UT.', '.S.']);
}

/** The way in: dark, darker further in, with the next pair of props just showing. */
function mouth(p, top) {
  p.rect(-6, top, 12, WALL - top + 1, 'X');
  // the next frame in, dim, and the floor coming out of it into the light
  p.v_(-4, top + 5, WALL - top - 6, 'Y').v_(3, top + 5, WALL - top - 6, 'Y').h_(-4, top + 4, 8, 'Z');
  p.rows(-5, WALL - 3, ['...YYYY...', '..YYYYYY..', '.YYZZZZYY.', 'YZZZZZZZZY']);
}

/** Ground worn bare by boots and barrows, ragged at the edge. */
function yard(p, rows, x, y) { return p.rows(x, y, rows); }

/** Two irons on sleepers, running out from the dark. */
function rails(p, from, to, { old = false } = {}) {
  for (let y = from + 2, n = 0; y <= to; y += 4, n++) {
    if (old && n === 2) continue;
    const s = old && n === 1 ? 2 : 0;
    p.h_(-6 + s, y, 12 - s, old ? 'C' : 'e').h_(-6 + s, y + 1, 12 - s, old ? 'A' : 'b');
    p.px(-6 + s, y, old ? 'D' : 'g').px(-5 + s, y, old ? 'D' : 'f').px(5, y, old ? 'B' : 'd');
  }
  for (const x of [-4, 3]) for (let y = from; y <= to + 1; y++) {
    if (old && x === 3 && y > from + 5 && y < from + 11) continue;
    p.px(x, y, old ? (y % 5 === 1 ? 'T' : 'S') : (y % 6 === 2 ? 'L' : 'K')).px(x + 1, y, old ? 'R' : 'I');
  }
}

/** An ore cart, seen from the front and a little above: iron-bound planks on two axles. */
function cart(p, x, y) {
  p.rows(x - 7, y - 14, [
    '....1111..11...',
    '..111665115T1..',
    '.166515UT15531.',
    'II55UT1551T331I',
    'IKKKKKKKKKKKKJI',
    'IJcccccccccccJI',
    'IKgfffKfffeeeJI',
    'IKfeeeKeeedddJI',
    '.JbbbbJbbbbbbI.',
    '.JgfffKfffeedI.',
    '.IfeeeKeeedddI.',
    '..IIIIIIIIIII..',
    '.IKJI.YYY.IKJI.',
    '..II..YYY..II..',
  ]);
}

/** The same cart on its side, wheels to the sky, with what was in it. */
function wreck(p, x, y) {
  p.rows(x - 9, y - 10, [
    '..RRR...............',
    '.RSTSR.AAAAAAA......',
    '.RTKSRADDSDDDCA.....',
    '.RSSSRACCSCCCXXA....',
    '..RRRIADDSDCBXXA....',
    '....JIACCSCCBXYXA.11',
    '....JIADDSDCBXXYA165',
    '..RRRIACCSCBBXYA1653',
    '.RSTSRABBSBBBXAU1531',
    '.RTKSR.AAAAAAA15T311',
    '..RRR......1.155331.',
    '.............11111..',
  ]);
}

function lantern(p, x, y) { p.rows(x, y, ['.I.', 'IJI', 'IMI', 'INI', 'IMI', 'III']); }

/** What came out and was not worth the carrying. */
function spoil(p, x, y) {
  p.rows(x, y, [
    '....11.....',
    '..116511...',
    '.16555331..',
    '15565T1331.',
    '1565533U531',
    '.153355T331',
    '..11111111.',
  ]);
}

const DIRT = [
  '.....[[[[[[[[[[[[[[[[.....',
  '....[[[]][[[[[[[[[[)[[....',
  '...[[[[[[[[[[[[[[[[[[[[...',
  '...[[)[[[[[[[[[[[[]][[[...',
  '....[[[[[[[[[[[[[[[[[[....',
  '..[[[[[[[[[[[[[[[[[[)[[...',
  '..[[[]][[[[[[[[[[[[[[[[[..',
  '...[[[[[[[[[[[[[[[[[[[[...',
  '..)[[[[[[[[[[[[[[[[[[)[...',
  '...[[[[[[[[[[[[[[[]][[....',
  '....[[)[[[[[[[[[[[[[[[....',
  '...[[[[[[[[[[[[[[[[[[.....',
  '....)[[[]][[[[[[[[)[[.....',
  '.....[[[[[[[[[[[[[[[......',
  '......)[[[[[[[[[[[[.......',
  '.....)[[[[[[]][[[[[.......',
  '.......)[[[[[[[[[)........',
  '........)[[[)[[[..........',
  '..........))[[............',
];

export const old_mine = () => {
  const p = new Paint();
  // the yard has nearly grown over
  p.rows(-9, WALL + 1, [
    '...[[[[[[[[[[[....',
    '..[[[)[[[[[)[[[...',
    '...[[[[..[[[[[[...',
    '...)[[....)[[[....',
    '....[[[..[[[[.....',
    '......[[[[[.......',
    '......)[[)........',
  ]);
  hewn(p);
  mouth(p, -28);
  rails(p, WALL + 1, 4, { old: true });
  // the props: grey with age; one still up, one broken off, the cap cracked and sagging
  p.rows(-9, -28, ['ACBA', 'ADCA', 'ADCA', 'AECA', 'ADCA', 'ADBA', 'ADCA', 'ACCA', 'ADCA', 'AECA', 'ADCA', 'ADCA', 'ADBA', 'ADCA', 'ADCA', 'ACCA', 'AAAA']);
  p.rows(4, -27, ['.ADBA', '.ADCA', '.ADCA', '.AEBA', '.ADCA', 'ADCA.', 'ADBA.', 'AACA.', '..AA.']);
  p.rows(4, -16, ['..A..', '.ADAA', '.ADCA', '.AECA', '.AAAA']);
  p.rows(-12, -32, [
    '.AAAAAAAAAAAA...........',
    'AEEDDDDDEDDDDAAAAAA.....',
    'ADCCCCCCCCCCCADDDDEAAAA.',
    'ABBBCCBBBBCACCCCCCCDDDDA',
    '.AAAAAAAAAAABBBBCBBCCCCA',
    '...........AAAAAAABBBBBA',
    '.................AAAAAA.',
  ]);
  // the dark right under the cap
  // roots and creeper let down over it from the top of the cliff
  p.rows(-14, -38, [
    '..rvvur.........',
    '.rvuuutrrvur....',
    'rvuutuurvuutr...',
    '.rutrrutruutur..',
    '..rur.rur.rurr..',
    '..rtr..r..rur...',
    '...ur.....rt....',
    '...tr......r....',
    '...r............',
  ]);
  // what fell
  stone(p, 1, WALL, 6); stone(p, 6, WALL + 2, 4); stone(p, -4, WALL + 2, 4); stone(p, 3, WALL + 4, 3); p.px(2, WALL - 4, 'U').px(3, WALL - 4, 'T');
  p.ground(-7, 7, 9, 1);
  wreck(p, -8, 7);
  tuft(p, 5, 2, 1); tuft(p, 8, -5, 0); tuft(p, -1, 7, 0); tuft(p, -14, -5, 0);
  return p;
};

export const mine_open = () => {
  const p = new Paint();
  p.rows(-13, WALL + 1, DIRT);
  hewn(p);
  mouth(p, -28);
  for (const x of [-9, 5]) p.rows(x, -28, ['bccb', 'bdcb', 'bfdb', 'bgeb', 'bgeb', 'bgeb', 'bgdb', 'bfdb', 'bgdb', 'bgeb', 'bgeb', 'bgeb', 'bfeb', 'bfdb', 'bgdb', 'bbbb']);
  p.rows(-6, -28, ['bcb......bcb', 'cb........bc', 'b..........b']);        // knee braces
  p.rows(-12, -33, [
    '.bbbbbbbbbbbbbbbbbbbbbb.',
    'bhggggggghgggggggghgggdb',
    'bgfffeffffffffefffffffdb',
    'bfffffffeffffeffffeffedb',
    'bdeeedeeeedeeeeeedeeeedb',
    '.bbbbbbbbbbbbbbbbbbbbbb.',
  ]);
  rails(p, WALL, 9);
  p.ground(0, 5, 8, 1);
  cart(p, 0, 5);
  // the end of the line: a log across it, spiked down
  p.ground(1, 10, 8, 0);
  p.rows(-8, 7, ['.bbbbbbbbbbbbb..', 'bhggfgggfgffebb.', 'bgffeffffeeedib.', '.bbbbbbbbbbbbb..']);
  p.ground(10, -3, 5, 1);
  spoil(p, 7, -10);
  stone(p, 11, 1, 2);
  lantern(p, -13, -27);
  return p;
};

// ------------------------------------------------------------------- the cave
//
// The same foot of a cliff, and nobody cut it: water did. No corners, no timber,
// an overhang with a brow of its own, and what the owner leaves about.

function cleft(p) {
  // the brow: the bed above has come forward and hangs over
  p.rows(-15, -36, [
    '...........000000.............',
    '.......000066665500000........',
    '.....00666655555555556000.....',
    '....0666555555533555555550....',
    '...066555555333333335555530...',
    '..0665555533222222223335553...',
    '..0655553222000000000222553...',
    '..0655532200XXXXXXXXX0022330..',
    '..065553200XXXXXXXXXXX002230..',
    '..06553220XXXXXXXXXXXXX00230..',
    '..0655320XXXXXXXXXXXXXXX0230..',
    '...055320XXXXXXXXXXXXXXXX0230.',
    '..0655320XXXXXXXXXXXXXXXX0230.',
    '..065530XXXXXXXXXXXXXXXXXX030.',
    '..065520XXXXXXXXXXXXXXXXXX030.',
    '..0655320XXXXXXXXXXXXXXXXX0230',
    '..0665530XXXXXXXXXXXXXXXXX0230',
    '.06555530XXXXXXXXXXXXXXXX02330',
    '.06555320XXXYYYYYYYYYXXXX02330',
    '.0655532XXYYYYYYYYYYYYXXXX0230',
    '.0655532XYYYZZZZZZZZYYYXXX0230',
    '06555322YYZZZZZZZZZZZZYYYX0233',
    '06555320YZZZZZZZZZZZZZZZYY0233',
    '00000000ZZZZZZZZZZZZZZZZZZ0000',
  ]);
}
const LEDGE = [
  '...vv.....vur.....',
  '.rvuutr.rvuutr....',
  'rvutrurrrutrrur...',
  '.rur.rr..ru..rr...',
  '..r...r...r...r...',
];
/** The ground at the door, dug over and slept on. */
const EARTH = [
  '...[[[[[[[[[[[[[[[...',
  '..[[[]][[[[[[[[)[[[..',
  '...[[[[[[[[[[[[[[[...',
  '....)[[[[[[[]][[[....',
  '......[[[[[[[[[).....',
  '........)[[[[).......',
];

export const bear_cave = () => {
  const p = new Paint();
  p.rows(-10, WALL + 1, EARTH);
  cleft(p);
  p.rows(-13, -39, LEDGE);
  // claw marks down the rock, and eyes a long way in
  p.rows(-14, -21, ['0.0.0', '0.0.0', '.0.0.', '.0.0.']);
  p.px(-1, -19, 'M').px(3, -19, 'M');
  // bones
  p.rows(3, -6, ['.kk....k.', 'kmmllllmk', '.kk.kkkmk', '.......k.']);
  p.rows(-9, -4, ['.kkk.', 'kmmmk', 'kXmXk', '.kmk.', '.k.k.']);
  p.rows(-3, 1, ['kmk', '.k.']);
  stone(p, 12, -8, 4); stone(p, -13, -8, 3);
  tuft(p, 8, 1, 1); tuft(p, -12, 2, 0);
  return p;
};

/**
 * Yours. One thing says so from across the map: there is a fire in it, and the
 * rock round the fire is warm. The bones are gone, the ground is swept, and there
 * is wood by the door. The flame and its smoke are drawn in code, over this.
 */
export const cave_home = () => {
  const p = new Paint();
  p.rows(-10, WALL + 1, EARTH); p.rows(-8, WALL + 6, ['....[[[[[[[[....', '.....[[[][......']);
  cleft(p);
  p.rows(-13, -39, LEDGE);
  // firelight up the back wall, by steps, the way a lamp falls off on rock
  const lit = [[10.5, 10.5, 'a'], [8.5, 8.2, 'b'], [6.4, 6, 'c'], [4.2, 3.8, 'd']];
  for (const [rx, ry, c] of lit) p.each((x, y, o) => ('XYZ'.includes(o) && ((x + 1) / rx) ** 2 + ((y + 17) / ry) ** 2 <= 1 ? c : null));
  p.each((x, y, o) => ('XYZ'.includes(o) && y > -17 ? 'a' : null));
  // the floor by the fire, and the fire's stones
  p.rows(-6, -15, ['..dddddddddd...', 'cdddeeeeeedddc.', '.ccddddddddcc..']);
  p.rows(-5, -15, ['.1....1..', '153..153.', '.151153..']);
  // a bed of furs against the wall, turned down
  p.rows(3, -17, ['.mm.....', 'kmmgggf.', 'kkefffed', 'oooooooo']);
  // the rim of the mouth takes the light
  p.tint(6, -27, 6, 14, { 0: '1' });
  // and some of it falls out on the ground
  p.rows(-5, -10, ['..]]]]]]]..', '....]]]....']);
  // wood stacked against the rock
  p.rows(9, -12, ['..aaaaa..', '.ahiahia.', 'ahhahhaha', 'aaaaaaaaa', 'hiahiahia', 'hhahhahha', '.aaaaaaa.']);
  p.ground(14, -6, 4, 0);
  return p;
};

// ----------------------------------------------------------- the cold smithy
//
// A forge under half a hood. The chimney has lost its top and the hood its slates,
// and the hearth has not been lit since.

const wallRow = (p, x, y, w, seed) => { for (let i = 0; i < w; i++) p.px(x + i, y, '5'); void seed; };

/** Coursed stone: blocks two high, joints broken, each lit on its top left. */
export function course(p, x, y, w, h, { joint = '2', lit = '6', body = '5', dark = '3', shift = 0 } = {}) {
  p.rect(x, y, w, h, body);
  for (let j = 0, n = 0; j < h; j += 3, n++) {
    p.h_(x, y + j + 2, w, joint);
    const step = 5, off = (n % 2 ? 3 : 0) + shift;
    for (let i = -step; i < w + step; i += step) {
      const a = Math.max(x, x + i + off), b = Math.min(x + w - 1, x + i + off + step - 2);
      if (b < a) continue;
      if (j + 0 < h) p.h_(a, y + j, Math.max(1, b - a), lit);
      if (j + 1 < h && b <= x + w - 1) p.px(b, y + j + 1, dark).px(b, y + j, body);
      const J = x + i + off + step - 1;
      if (J >= x && J < x + w) p.v_(J, y + j, Math.min(2, h - j), joint);
    }
  }
  void wallRow;
  return p;
}

export const cold_forge = () => {
  const p = new Paint();
  p.ground(1, 1, 15, 4);
  // the chimney stack, broken off
  course(p, 3, -22, 8, 14, { shift: 1 });
  p.rows(3, -25, ['..55....', '.6652.5.', '66552652']);
  p.v_(10, -22, 14, '3').v_(9, -22, 14, '3');
  // the hearth block
  course(p, -9, -10, 21, 11);
  p.rect(9, -10, 3, 11, '3'); for (let y = -8; y <= 1; y += 3) p.h_(9, y, 3, '1');
  p.rows(-10, -12, ['66666666666666666666666', '55555555555555555555533']);
  // the arch of the fire, cold
  p.rows(-5, -8, ['..00000...', '.0XXXXX0..', '0XXYYYXX0.', '0XYYYYYX0.', '0XYBCBYX0.', '0XBCDCBX0.', '0ACDCDCA0.', '0000000000'].map(r => r.slice(0, 9)));
  // what is left of the hood: slates coming down off the stack, and bare rafters where they stop
  p.line(-13, -12, -5, -17, 'B').line(-13, -13, -5, -18, 'D').line(-11, -12, -4, -16, 'B');
  p.rows(-6, -22, [
    '......1111.',
    '.....13222.',
    '....1322232',
    '...13222322',
    '..111111111',
    '..132223222',
    '.1322232222',
    '..111111111',
    '..13222.132',
    '...132...12',
  ]);
  // creeper on the stack, and a birch through the floor
  p.rows(5, -24, ['.vur.', 'vuutr', 'rutur', '.rut.', '..ur.', '..r..']);
p.rows(-10, -15, ['..vv....', '.vuuvur.', 'vuutuutr', 'rttrutr.']);
  // the anvil on its stump, rusted; a fallen slate or two
  p.ground(-15, 2, 5, 1);
  p.rows(-20, -6, ['.RRRRRRRRR.', 'RUTTTTTSSSR', '.RRRSSSRRR.', '...RSSR....', '..RRSSRR...', '..aaaaaa...', '.agffedca..', '.aedddcba..', '..aaaaaa...']);
  p.rows(13, -1, ['.111.', '16521', '11111']); stone(p, 13, 5, 2);
  tuft(p, -9, 4, 0); tuft(p, 6, 4, 1);
  p.outline((x, y, near) => (near.some(c => 'vutrqs'.includes(c)) ? 'q' : near.some(c => 'RST'.includes(c)) ? null : near.some(c => 'BCDabceg'.includes(c)) ? 'a' : near.some(c => 'lj'.includes(c)) ? 'j' : near.some(c => '2356'.includes(c)) ? '1' : null));
  return p;
};

// ------------------------------------------------------- the fallen watchtower
//
// Timber, like the one it becomes when it is mended (render/structures.js), so
// what you see lying here is what you will be standing up again: four legs on a
// stone footing, two of them snapped, and the deck and its roof on the grass.

export const old_tower = () => {
  const p = new Paint();
  p.ground(2, 2, 16, 4);
  // the footing
  course(p, -9, -4, 17, 6, {});
  p.rows(-10, -6, ['.66666666666666666.', '6655555555555555533']);
  // the leg still up, with its brace; and the one that went
  p.rows(-8, -31, ['..h.', '.gfb', 'bgeb', 'bgeb', 'bfeb', 'bgeb', 'bgdb', 'bgeb', 'bfeb', 'bgeb', 'bgeb', 'bfdb', 'bgeb', 'bgeb', 'bfeb', 'bgeb', 'bgeb', 'bfdb', 'bgeb', 'bgeb', 'bfeb', 'bgeb', 'bgeb', 'bfdb', 'bgeb', 'bbbb']);
  p.rows(4, -17, ['h..h.', 'ghgfb', '.gfeb', 'bgeb.', 'bfeb.', 'bgeb.', 'bgdb.', 'bfeb.', 'bgeb.', 'bgeb.', 'bfdb.', 'bbbb.']);
  p.line(-4, -24, 3, -13, 'b').line(-4, -23, 3, -12, 'e').line(-4, -22, 3, -11, 'b');
  p.rows(-5, -17, ['bbbbbbbbbb', 'gfffeffffe', 'bbbbbbbbbb']);
  // the ladder, hanging by one end
  p.line(-10, -26, -15, -2, 'c').line(-7, -26, -12, -2, 'c'); for (let i = 0; i < 6; i++) p.h_(-10 - Math.round(i * 0.85), -23 + i * 4, 3, 'g');
  // the deck, come down edge first
  p.ground(10, 5, 9, 2);
  p.rows(1, -5, [
    '..........bbbbbb...',
    '.......bbbgffffgb..',
    '...bbbbfffeffffeeb.',
    'bbbgfffbeeeebeeeedb',
    'bgffeeeebbbbgfffffb',
    '.bffffgfffffbeeeedb',
    '.bgeeeebeeeebbbbbb.',
    '..bbbbggffffgfeb...',
    '....abfeeeeebbb....',
    '.....bbbbbbb.......',
  ]);
  // thatch off its roof
  p.rows(-15, 0, ['...VV.V....', '.VQQPQQPV..', 'VQPQQPQQPQV', 'QPOPQPOPQPO', '.OOPOOPOOO.']);
  tuft(p, -4, 5, 0); tuft(p, 10, 9, 1);
  return p;
};

// ---------------------------------------------------------- the standing stones
//
// Old, blunt and heavy: field stones somebody stood on end a very long time ago.
// A silhouette is given row by row, top to bottom, as where it starts and ends,
// so no two are alike and none of them comes to a point. The light is worked out
// from it: lit top left, mauve and then slate to the bottom right, the edge
// between two tones wandering so that the face looks weathered and not cut.

const SHAPE = {
  tall: [[3, 7], [1, 8], [0, 9], [0, 9], [0, 10], [0, 10], [0, 9], [0, 9], [0, 10], [-1, 10], [-1, 10], [-1, 10], [-1, 11], [-1, 11], [-1, 11], [0, 10]],
  hunched: [[2, 5], [1, 7], [0, 8], [0, 9], [0, 9], [-1, 9], [-1, 9], [-1, 10], [-1, 10], [-1, 10], [-1, 10], [0, 9]],
  loaf: [[4, 8], [2, 9], [1, 10], [0, 10], [0, 10], [0, 11], [0, 11], [-1, 11], [-1, 11], [-1, 11], [0, 10]],
  leaning: [[5, 8], [3, 9], [2, 9], [2, 9], [1, 9], [1, 8], [0, 8], [0, 8], [0, 7], [0, 7], [0, 7]],
  stump: [[2, 4], [1, 6], [0, 7], [0, 8], [0, 8], [-1, 8], [0, 8]],
  fallen: [[3, 9], [1, 12], [0, 14], [0, 14], [1, 13]],
  seat: [[3, 11], [1, 13], [0, 14], [1, 13], [3, 11]],
  kerb: [[1, 4], [0, 6], [0, 6], [0, 6]],
  pebble: [[1, 3], [0, 4], [0, 4]],
  // the two that hold a third up, and the one they hold
  post: [[1, 7], [0, 7], [0, 7], [0, 7], [0, 6], [0, 6], [-1, 7], [-1, 7], [0, 7], [0, 8], [-1, 8], [-1, 8], [-1, 8], [-1, 9], [-1, 9], [0, 8]],
  post2: [[0, 6], [0, 7], [1, 7], [1, 7], [1, 8], [1, 8], [0, 8], [0, 8], [0, 8], [0, 9], [0, 9], [-1, 9], [-1, 9], [-1, 9], [0, 8]],
  lintel: [[3, 11], [1, 19], [0, 25], [0, 28], [0, 29], [1, 29], [4, 29], [12, 27]],
  great: [[5, 9], [3, 11], [2, 12], [1, 12], [1, 13], [0, 13], [0, 13], [0, 13], [0, 14], [0, 14], [-1, 14], [-1, 13], [-1, 13], [-1, 14], [-1, 14], [-1, 14], [-1, 15], [-2, 15], [-2, 15], [-2, 15], [-2, 15], [-1, 14]],
};
const wander = (x, y, seed) => Math.sin(x * 0.9 + seed * 1.7 + y * 0.35) * 0.5 + Math.sin(y * 0.8 - x * 0.5 + seed * 2.9) * 0.5;
/** What is cut in them, worn shallow: a tool each. */
const CUT = {
  axe: ['00.0', '0000', '00.0', '...0', '...0', '...0'],
  hammer: ['00000', '00000', '..0..', '..0..', '..0..'],
  knife: ['.0.', '00.', '00.', '000', '.0.', '.0.'],
  // the same, small enough to go along a lintel
  axe_s: ['0..0.', '00000', '0..0.', '...0.', '...0.'],
  hammer_s: ['00000', '00000', '..0..', '..0..', '..0..'],
  knife_s: ['.0.', '00.', '00.', '000', '.0.'],
};
const LICHEN = { E: ['E.', '.E'], v: ['.v', 'v.'] };
function rock(p, x, y, id, { seed = 1, cuts = [], worn = false, crack = null, moss = [], lichen = [], shadow = true } = {}) {
  const R = SHAPE[id], h = R.length, W = Math.max(...R.map(r => r[1])) + 1, X = x - Math.round(W / 2), Y = y - h + 1;
  const s = new Paint();
  R.forEach(([l, r], j) => {
    for (let i = l; i <= r; i++) {
      const u = (i - l + 0.5) / (r - l + 1), v = (j + 0.5) / h;
      const light = 1.05 - u * 0.85 - v * 0.42 + wander(i, j, seed) * 0.10;
      const top = j === 0 || i < (R[j - 1]?.[0] ?? 99) || i > (R[j - 1]?.[1] ?? -99);
      s.px(X + i, Y + j, top && u < 0.75 ? '7' : light > 0.72 ? '6' : light > 0.34 ? '5' : light > 0.1 ? '3' : '2');
    }
  });
  if (crack) crack.forEach(([i, j, c = '1']) => s.px(X + i, Y + j, c));
  for (const [id2, i, j] of cuts) {
    const C = CUT[id2];
    C.forEach((r, b) => [...r].forEach((c, a) => { if (c === '0' && C[b + 1]?.[a] !== '0') s.px(X + i + a, Y + j + b + 1, '7'); }));
    s.rows(X + i, Y + j, C, { 0: worn ? '2' : '0' });
  }
  for (const [i, j, c] of lichen) s.rows(X + i, Y + j, LICHEN[c]);
  for (const [i, j, rows] of moss) s.rows(X + i, Y + j, rows);
  s.outline((a, b, near) => (near.every(c => 'vutrs'.includes(c)) ? null : near.includes('7') && !near.includes('2') ? '1' : '0'));
  if (shadow) p.ground(x + 2, y, Math.round(W / 2) + 1, 1);
  p.stamp(s);
  return p;
}
const CAP = ['vvu...', 'vuuvu.', 'ut.ut.', '....r.'], DRIP = ['vu.', 'vut', 'u..', 'r..'];
/** Turf worn thin where people have walked. */
const WORN = ['....[[[[[[...', '..[[[[[[[[[[.', '.[[[[][[[[[[[', '..[[[[[[][[..', '....[[[[[....'];

/** One: a loose ring with room to walk about in it. */
export const ring_stones = (done = false) => {
  const p = new Paint(), worn = !done;
  p.rows(-6, 0, WORN);
  rock(p, 1, -7, 'tall', { seed: 1, worn, cuts: [['axe', 3, 5]], moss: [[-1, 0, worn ? CAP : DRIP]], lichen: [[7, 11, 'E']] });
  rock(p, 14, -2, 'loaf', { seed: 2, worn, cuts: [['hammer', 3, 3]], moss: [[7, 0, ['.vu.', 'vutu']]], lichen: [[1, 7, 'E']] });
  rock(p, -12, -3, 'leaning', { seed: 3, worn, cuts: [['knife', 3, 3]], lichen: [[1, 7, 'E']] });
  rock(p, 7, 9, 'stump', { seed: 4, moss: [[0, 0, DRIP]] });
  rock(p, -5, 9, 'fallen', { seed: 5, moss: [[8, 0, ['vuv..', 'utuvu', '..r.r']]] });
  tuft(p, -17, -2, 0); tuft(p, 6, -6, 0); tuft(p, 15, 0, 0); tuft(p, 9, 11, 0); tuft(p, -6, -6, 0);
  return p;
};

/** Two: a doorway to nowhere, two stones and the one laid over them. */
export const gate_stones = (done = false) => {
  const p = new Paint(), worn = !done;
  p.rows(-6, -2, WORN); p.rows(-5, 2, ['..[[[[[[..', '...[[][...', '....[[[...']);
  rock(p, -9, 0, 'post', { seed: 2, lichen: [[1, 9, 'E']] });
  rock(p, 10, 0, 'post2', { seed: 5, crack: [[5, 5], [4, 6], [4, 7], [5, 8]] });
  rock(p, 0, -14, 'lintel', { seed: 3, shadow: false, lichen: [[26, 3, 'E']],
    moss: [[1, 0, worn ? ['.vvuvvu..', 'vuuvuuvu.', 'ut.uut.ut', '.r.ut...r', '....r....'] : ['.vvu.....', 'vuut.....', 'ut.......', '.r.......']], [20, 1, worn ? ['.vvu', 'vutu', 'u..t', 'r...'] : ['..vu', '..tu']]] });
  // the marks: cut into the face of it, above whoever stands in the door
  const M = done ? '1' : '2', cut = (x, y, n) => CUT[n].forEach((r, j) => [...r].forEach((c, i) => { if (c === '0' && '5637'.includes(p.get(x + i, y + j))) p.px(x + i, y + j, M); }));
  cut(-7, -19, 'axe_s'); cut(0, -19, 'hammer_s'); cut(7, -18, 'knife_s');
  rock(p, -7, 8, 'pebble', { seed: 1 }); rock(p, 7, 9, 'kerb', { seed: 6 });
  tuft(p, -15, 1, 1); tuft(p, 13, 1, 0); tuft(p, -6, 1, 0);
  return p;
};

/** Three: the one great stone, and what is cut down the face of it. */
export const great_stone = (done = false) => {
  const p = new Paint(), worn = !done;
  p.rows(-6, 2, WORN);
  rock(p, 0, 1, 'great', { seed: 4, worn, cuts: [['axe', 2, 4], ['hammer', 7, 9], ['knife', 3, 13]], moss: [[1, 0, worn ? ['...vvu..', '.vvuuvu.', 'vuut.ut.', 'ut....r.'] : ['...vu...', '.vuut...', 'vut.....']]], lichen: [[10, 4, 'E'], [11, 16, 'E']] });
  rock(p, -12, 0, 'kerb', { seed: 1 }); rock(p, 13, -1, 'stump', { seed: 2, moss: [[0, 0, DRIP]] });
  rock(p, -7, 9, 'pebble', { seed: 3 }); rock(p, 6, 10, 'kerb', { seed: 6 });
  tuft(p, -9, 3, 1); tuft(p, 8, 3, 0); tuft(p, -15, 5, 0);
  return p;
};
export const standing_stones = { ring: ring_stones, great: great_stone }[globalThis.process?.env?.STONES] || gate_stones;
export const stones_read = () => standing_stones(true);

// ------------------------------------------------------------ the broken bridge
//
// It was Tiles_Bridge's, and it still is: both ends of it are standing, the
// planks snapped off short, grey with weather (tools/build_art.mjs cuts them out
// of his sheet). Between them the piles, one hex of river at a time. On the bank,
// here, is what somebody dragged out and stacked, meaning to come back.

export const old_bridge = () => {
  const p = new Paint();
  p.ground(1, 1, 11, 2);
  // a stack of good planks, end on, a broken one across it
  p.rows(-9, -7, [
    '....bbbbbbbbbbbb......',
    '..bbhgggggfggggfbbb...',
    '.bgggfffgffffeffeedbb.',
    'bihbbbbbbbbbbbbbbbbeeb',
    'bhgbhggfggggfgggffbeeb',
    '.bbbffffeffffeffeebdb.',
    'bihbbbbbbbbbbbbbbbbeeb',
    'bhgbggfgggfgggfgffbedb',
    '.bbbfeffffeffffeeebb..',
    '...bbbbbbbbbbbbbbb....',
  ]);
  p.rows(-3, -11, ['...........bb', '........bbbgb', '.....bbbggfb.', '..bbbggffbb..', 'bbggffbbb....', '.hfebb.......', 'b.hb.........']);
  // a coil of rope, and the maul that was going to drive the piles
  p.rows(-15, -3, ['..QVVQ..', '.QOOOOV.', 'QVQVVQVO', 'OQOQOQOO', '.OOOOOO.']);
  p.rows(12, -9, ['bbbbbb', 'bhgfeb', 'bgfedb', 'bbbbbb', '..gb..', '..gb..', '..fb..', '..gb..', '..fb..', '..eb..', '..bb..']);
  tuft(p, -11, 4, 0); tuft(p, 9, 4, 1);
  return p;
};

/** A pile standing in the river, and one leaning. */
export const bridge_pile = () => {
  const p = new Paint();
  p.rows(-9, -8, ['.h.h.', 'AEBEA', 'AEDCA', 'AEDCA', 'ADCCA', 'AEDBA', 'ADCBA', 'ACBBA', 'AAAAA']);
  p.rows(5, -4, ['h.h..', 'AEDCA', 'ADCCA', 'ACBBA', 'AAAAA']);
  p.line(-4, -5, 5, -2, 'D').line(-4, -4, 5, -1, 'A');
  p.rows(-9, 0, ['.rrr.']); p.rows(5, 0, ['.rr..']);
  return p;
};

// -------------------------------------------------------------- the lost garden
//
// Somebody's walled bed on an island. The wall has come down at one corner and
// the pumpkins have gone over it; an apple, never pruned; a skep still working.

export function pumpkin(p, x, y, big = true) {
  return p.rows(x, y, big
    ? ['....qu....', '..!!qr!!..', '.!##!##@!.', '!#$#@##@@!', '!#$#@##@@!', '!###@#@@@!', '!@#@!@@@!!', '.!!!!!!!!.']
    : ['..qu..', '.!qr!.', '!#$#@!', '!##@@!', '!@@@!!', '.!!!!.']);
}

function vine(p, pts) {
  for (let i = 0; i + 1 < pts.length; i++) p.line(...pts[i], ...pts[i + 1], 'r');
  pts.forEach(([x, y], i) => p.rows(x - 2, y - 2, i % 2 ? ['.uu.', 'uvut', 'rutr', '.rr.'] : ['.vu..', 'vuut.', 'rutrr']));
}

export const lost_garden = (done = false) => {
  const p = new Paint();
  p.ground(1, 4, 13, 3);
  // the bed itself
  p.rows(-13, -3, [
    '.....(((((((((((((((......',
    '...(()))[)))))))))))((....',
    '..())))))))))[)))))))((...',
    '..()))[))))))))))))[)))(..',
    '.())))))))))))))))))))))(.',
    '.()))))))[)))))))))))))((.',
    '..())))))))))))[))))))((..',
    '..(()))))))))))))))[))(...',
    '....(())))))))))))((((....',
    '.......(((((((((((........',
  ]);
  // the tree behind the wall: the oak out of Decor.png, with fruit on it
  p.rows(4, -20, ['bceb..', '.bceb.', '.bceeb', '.bceb.', '.bceb.', '.bcdb.', '.bceb.', '.bcdb.', '.bceb.', 'bccdeb']);
  p.rows(-3, -32, [
    '.....rrrrr.rrrr....',
    '...rrvvvvurvvuurr..',
    '..rvvvuvvuuvuuuutr.',
    '.rvvuvvuuuuuutuuutr',
    '.rvuvvuu%uuuuuututr',
    'rvvuuuuuuuuutuuttur',
    'ruuvuuuutuu%uuutttr',
    'ruuuut%uuuuuuttuttr',
    '.ruuuuuuttuutuutrr.',
    '.rutuuttutttut%ttr.',
    '..rrttuttrrttttrr..',
    '....rrrrr..rrrr....',
  ]);
  // the wall: whole on the left, down to its foot in the middle
  const w = new Paint();
  course(w, -13, -11, 11, 8, {}); w.rows(-13, -12, ['66666666666']);
  course(w, -2, -7, 6, 4, { shift: 2 });
  course(w, 6, -9, 7, 6, { shift: 1 }); w.rows(6, -10, ['666.666']);
  w.outline('1'); p.stamp(w);
  stone(p, 5, -3, 3); stone(p, 2, -2, 2);
  p.rows(-13, -14, ['.vuu..vur..', 'vuutuvuutr.', 'rutrrutrutu', '.r.r.rr.ru.', '....r....r.']);
  if (!done) {
    vine(p, [[-10, 3], [-6, 0], [-1, 4], [4, 1], [9, 3]]);
    pumpkin(p, -10, -1); pumpkin(p, 0, -2); pumpkin(p, 6, 2, false); pumpkin(p, -4, 4, false);
  } else {
    // dug over: rows, what was left to seed, and a fork standing in the ground
    for (const [y, a, b] of [[0, -9, 9], [3, -10, 10], [6, -6, 8]]) { p.h_(a, y, b - a, '('); p.h_(a, y - 1, b - a, '['); for (let x = a + 2; x < b - 1; x += 4) p.rows(x, y - 3, ['v.v', '.r.']); }
    pumpkin(p, 7, 2, false);
    p.rows(-12, -5, ['.b.', '.g.', '.g.', '.g.', '.f.', 'JKJ', 'K.K', 'K.K']);
  }
  tuft(p, -13, 3, 1); tuft(p, 11, 5, 0);
  return p;
};
export const garden_kept = () => lost_garden(true);
