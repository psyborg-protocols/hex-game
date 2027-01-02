// finds.mjs — what lies about on the ground, and what grows in a field.
import { Paint, stone, tuft } from './paint.mjs';

const small = () => new Paint(40, 40, 20, 30);

/** Wild beans, up a couple of sticks and over the top. `ready`: with pods. */
export const beans = (ready = true) => {
  const p = small();
  p.ground(0, 0, 5, 1);
  p.line(-4, 0, 1, -13, 'e').line(4, 0, -1, -13, 'c').line(-3, 0, 2, -13, 'c');
  p.rows(-6, -12, [
    '....rr.rr...',
    '...rvurvur..',
    '..rvuuruutr.',
    '...rrtrrrr..',
    '.rr.rvurrr..',
    'rvurvuurvur.',
    'rutruutruutr',
    '.rr.rrr.rtr.',
    '.rvurrvurr..',
    'rvuutruutur.',
    'rutrrrrutrr.',
    '.rr....rr...',
  ]);
  if (ready) for (const [x, y] of [[-5, -5], [0, -8], [3, -4], [-1, -3], [2, -11]]) p.rows(x, y, ['V.', 'Vw', 'wu', '.u']);
  return p;
};

/** One good log, a while on the ground: moss along the top, the butt end to us. */
export const fallen = () => {
  const p = small();
  p.ground(1, 0, 10, 1);
  p.rows(-10, -7, [
    '...............bbb..',
    '..vvu.bbbbbbbbbgfcb.',
    'bvuutvfggfffgfgbbbb.',
    'bfrrrgeffffffebhihhb',
    'bfgfffffeffffebighib',
    'bdefeeeedeeeedbhghhb',
    'bcddcdddddcdddcbhhb.',
    '.bbbbbbbbbbbbbbbbb..',
  ]);
  return p;
};

/** A hollow stump, comb in it, and honey down the bark when there is any. */
export const nest = (ready = true) => {
  const p = small();
  p.ground(1, 0, 6, 1);
  p.rows(-6, -11, [
    '..bbb.bbb...',
    '.bhiihhhib..',
    '.bbhhghhbb..',
    '.bgbbbbbdb..',
    '.bfooooedbV.',
    '.bgXX;Xocbu.',
    '.bfX,;Xodb..',
    '.bgf,,oedb..',
    '.bfge,eecb..',
    'vbgfeeedcbb.',
    'bffeedccdceb',
    'bbbbbbbbbbbb',
  ]);
  if (ready) p.rows(-1, -4, ['|,', ',;', ';;']);
  else p.tint(-3, -8, 5, 5, { ';': 'Y', ',': 'Y' });
  return p;
};

/** A box somebody buried and did not come back for: the ground has been let down round it. */
export const cache = () => {
  const p = small();
  p.rows(-8, -3, ['...((((((((((....', '.((())))))))((...', '(()))[[[[))))))(.', '.((())))))))((...', '...((((((((......']);
  p.rows(-5, -9, [
    '..bbbbbbb..',
    '.bghgggfeb.',
    'IKLKKKKKJJI',
    'bffffMeeedb',
    'IKKKIHIKJJI',
    'bfeeeeeeddb',
    'bfeeeeeeddb',
    'bbbbbbbbbbb',
  ]);
  p.rows(-7, -2, ['.[[', '[])']); p.rows(5, -2, ['[[.', '[)(']);
  return p;
};

/** Rock the fire split: two halves standing apart, scorched at the foot; with rust in it, or not. */
export const cracked = (ore = false) => {
  const p = small();
  p.ground(1, 0, 9, 1);
  p.rows(-9, -10, [
    '....00000.........',
    '..0067765X..000...',
    '.067666550X0676500',
    '.066665550X0665550',
    '0665555444XX055440',
    '0555544433X0554430',
    '0544443333X0444330',
    '043333222200333220',
    '0322YY22YY0X02YYY0',
    '.0000000000.00000.',
  ]);
  if (ore) { p.rows(-6, -8, ['.U.', 'UTT', '.TS']); p.rows(-8, -4, ['UT', '.S']); p.rows(4, -7, ['UT', 'TS']); }
  p.px(-9, 0, '5').px(3, 0, '4').px(9, 0, 'Y');
  return p;
};

/** Where a rabbit lives: a low hump of trodden earth with grass over the top, and a way in. */
export const burrow = () => {
  const p = small();
  p.ground(0, 0, 6, 1);
  p.rows(-7, -6, [
    '...r.rv.rr....',
    '..rvrvuruvr...',
    '.ru]{{{]]uvr..',
    '.b]{bXXXb][ur.',
    'b][bXXXXXb[(b.',
    'b[(bXXXXYb((b.',
    '.b{]]]]{][(b..',
  ]);
  return p;
};

/**
 * A loop of cord over the way in, tied to a peg. `how`: 'set' and waiting; 'caught', with
 * somebody in it; 'missed', pulled off its peg with nobody in it.
 */
export const snare = (how = 'set') => {
  const p = burrow();
  if (how === 'missed') {
    p.rows(-5, 0, ['.V.VVP.', 'V.P...V', '.VPVVP.']);      // the loop, flat on the ground
    p.rows(3, -1, ['bhb....', '.bgeb..', '..bfeb.', '...bbb.']);   // the peg, over on its side
    return p;
  }
  // The peg, leaning a little away from what pulls on it.
  p.rows(5, -11, ['.bb.', '.bhb', '.bgb', '.beb', 'bgb.', 'beb.', 'bgb.', 'bfb.', 'beb.', 'bdb.', '.b..']);
  if (how === 'set') {
    p.rows(0, -9, ['....QVV', '..QV...', 'VV.....']);
    p.rows(-4, -7, ['..VmVV.', '.V....Q', 'm.....Q', 'V.....Q', 'V.....P', '.Q...P.', '..QPP..']);
  } else {
    p.rows(2, -9, ['...VV', '..V..', '.Q...', 'V....']);
    // Stuck in its own front door, with the loop round its neck.
    p.rows(-4, -11, [
      '.R...R.',
      '.eh.he.',
      '.eh.he.',
      '.Reeee.',
      '.egggeR',
      'eoghgoR',
      'eggmgeR',
      '.RmnmR.',
      'VVQVVQV',
      '.Ve.eQ.',
      '.ge.eg.',
      '.mm.mm.',
    ]);
  }
  return p;
};

/** Iron where the eye finds it: a rust-red seam in the rock it runs in. */
export const vein = () => {
  const p = small();
  p.ground(1, 1, 9, 1);
  p.rows(-9, -6, [
    '.....0000.........',
    '...00677500..000..',
    '..0667UU5530067500',
    '.0665UTTS53065UT30',
    '.055UTTSS3305UTS30',
    '0555TTS3333055S330',
    '05533S33222033322.',
    '.00000000000.0000.',
  ]);
  return p;
};

// -------------------------------------------------------------- in the fields

/** A stand of grain: three heights, leaning or not. */
export const grain = (stage, lean = 0) => {
  const p = new Paint(24, 24, 12, 18);
  if (stage === 0) return p.rows(-3, -3, ['v..v...', 'vu.vu.v', '.ru.ruu', '.r..r.r']);
  if (stage === 1) {
    p.rows(-4, -7, ['...v..v..', '.v.vu.vv.', '.vuvuvuv.', 'v.uuuvuu.', 'uvuruurut', '.uruuruut', '.ruturutr', '..rrtrrr.']);
    return p;
  }
  // ripe: each ear three grains fat, lit from the left, bowing under itself
  const L = lean;
  p.rows(-4, -6, ['.;.;..;.;', '.:;:;:;:.', '.;:;:;::.', '.:;::;:;.', '.::;:;::.', '..:::::..', '...?:?...']);
  p.rows(-5 + L, -12, [
    '..|...|....',
    '.|,;.|,;.|.',
    '.|,;.|,;|,;',
    '|,;|,,;:|,;',
    ',;|,;:|,;,;',
    ',;:,;:,;:;:',
    '.:.;:.;:.:.',
  ]);
  return p;
};

/** Beans in a field: three sticks tied at the top, and the vine finding its way up them. */
export const beanpole = stage => {
  const p = new Paint(24, 32, 12, 26);
  p.ground(0, 0, 4, 0);
  p.rows(-4, -15, ['..b.b.b..', '...QVO...', '...ede...', '..b.d.b..', '..e.d.c..', '..e.d.c..', '..e.d.c..', '.b..d..b.', '.e..d..c.', '.e..d..c.', '.e..d..c.', '.e..d..c.', 'b...d...b', 'e...d...c', 'e...d...c', 'b...b...b']);
  if (stage === 0) return p.rows(-5, -3, ['.v..v...v.', 'vu.vur.vu.', '.r..r...r.']);
  if (stage === 1) return p.rows(-5, -9, ['.....v.....', '.v..vur....', 'vur..rv..v.', '.rv..vurvur', '.vur.rut.r.', 'vuutvur.vu.', '.rur.rvvuut', 'vutrvuurrur', 'rr.rrrr.rr.']);
  p.rows(-5, -14, ['....vu.....', '...vuur....', '..vuurvu...', '..rutvuur..', '.vurrrutr..', 'vuutvurrvu.', '.rurvuutuur', '.vurruurutr', 'vuutrrrvur.', 'ruurvuuvuur', '.rrvuutruutr'.slice(0, 11), 'vuurrurvurr', 'rutrvurruur', '.rr.rr..rr.']);
  for (const [x, y] of [[-4, -8], [0, -11], [2, -6], [-1, -4]]) p.rows(x, y, ['V.', 'Vw', 'wu', '.u']);
  return p;
};

/** Herbs in a row: grey-green, close to the ground, and in flower when they are ready to cut. */
export const herbrow = stage => {
  const p = new Paint(24, 24, 12, 18);
  p.ground(0, 0, 4, 0);
  if (stage === 0) return p.rows(-3, -3, ['.y...y', 'yxy.yx', '.q...q']);
  p.rows(-5, -5, ['..y..y..y..', '.yvy.yy.yy.', 'yxvxyvxyvxy', 'qxyxxyxxyxq', '.qxqqxqxqq.', '..q..q..q..']);
  if (stage === 2) p.rows(-5, -9, ['..n...n....', '.nMn.nMn.n.', '..n...n.nMn', '..x.n.x..n.', '..xnMnx..x.', '..x.n.x..x.']);
  return p;
};

/** Between the rows when nobody has been by: dock and thistle, darker than any crop. */
export const weeds = () => {
  const p = new Paint(24, 24, 12, 18);
  p.rows(-5, -6, ['....^.....', '..y~^y....', '.yx.y.xy..', 'yxxyyyxxy.', '.qyxyxyq..', '..qqyqq...', '...qqq....']);
  return p;
};

export const crow = (down = false) => {
  const p = new Paint(24, 24, 12, 18);
  p.ground(0, 0, 4, 0);
  p.rows(-5, -7, down
    ? ['..........', '..........', 'IYY.......', '.IJYYYI...', '..YJJJYI..', '...YYYYYY.', '....H.HYMY', '....H.H.HH']
    : ['......YYY.', '......YMYH', '......IYY.', 'IYY.YYJY..', '.IJYJJJY..', '..YYJJYY..', '...YYYY...', '....H.H...']);
  return p;
};
void stone;
