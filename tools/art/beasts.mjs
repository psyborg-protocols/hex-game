// beasts.mjs — deer, boar, bear, and hens. All face right; the game turns them.
//
// Each is a body and a set of legs. Four ways of standing: 0 still, 1 and 3 the
// two halves of a stride, 2 passing between them.
import { Paint } from './paint.mjs';

const beast = (rows, legs, step, { x, y, legY, lift = 0, shadow }) => {
  const p = new Paint(48, 48, 24, 38);
  p.ground(shadow[0], 0, shadow[1], 1);
  p.rows(x, y - lift, rows);
  p.rows(x, legY, legs[step]);
  return p;
};

// ---------------------------------------------------------------------- deer
const DEER_UP = [
  '................k..k...k',
  '...............kk.kk..kk',
  '................kk.kk.k.',
  '.................kk.kk..',
  '..............bb..kbk...',
  '..............bhhbggbb..',
  '...............bbgghggb.',
  '...............bggXgggmo',
  '...............bghggmmb.',
  '..............bgghebbb..',
  '..bb.........bgggeb.....',
  '.bnnbbbbbbbbbggggeb.....',
  '.bnmhhhhhhhhhhggeeb.....',
  '..bmghngngnhhggggeb.....',
  '...bgggngngggggggeb.....',
  '...bggggggggggggedb.....',
  '...bdeegggggggeeedb.....',
  '....bdeemmmmmmeedb......',
];
const DEER_DOWN = [
  '..bb....................',
  '.bnnbbbbbbbbbbb.........',
  '.bnmhhhhhhhhhhhbb.......',
  '..bmghngngnhhggggb......',
  '...bgggngngggggggebb....',
  '...bgggggggggggggggeb...',
  '...bdeegggggggeeebgggb..',
  '....bdeemmmmmmeedb.bggb.',
];
const DEER_HEAD = ['.kk.bggb.', 'k.kkbggggb', '..kkbgXgggb', '.k..bbggmmo', '......bbbo.'];
const DEER_LEGS = [
  ['....bdebbbbbbbdeeb......', '....bdb.......bdbeb.....', '....beb.......bdbeb.....', '....bdb.......bcbdb.....', '....beb.......bdbeb.....', '....ooo.......ooooo.....'],
  ['...bdebddbbbbbdedeb.....', '..beb..bdb...bdb.beb....', '..bdb...bcb..bcb..bdb...', '.beb....bdb..bdb...beb..', '.bdb....bcb...bdb..bdb..', '.oo.....oo....oo....oo..'],
  ['....bdebbbbbbbdeeb......', '....bdcb......bdceb.....', '.....bdeb.....bdeb......', '.....bceb.....bceb......', '.....bdeb.....bdeb......', '.....oooo.....oooo......'],
  ['....bdedbbbbbbdeceb.....', '....bdbcb....bebbcb.....', '...bdb..bdb..bdb.bdb....', '...beb..bcb..beb..bcb...', '..bdb...bdb..bdb..bdb...', '..oo....oo...oo...oo....'],
];
export const deer = (step, down = false) => {
  if (!down) return beast(DEER_UP, DEER_LEGS, step, { x: -12, y: -23, legY: -5, shadow: [-1, 9] });
  const p = beast(DEER_DOWN, DEER_LEGS, step, { x: -12, y: -13, legY: -5, shadow: [1, 11] });
  p.rows(5, -5, DEER_HEAD);
  return p;
};

// ---------------------------------------------------------------------- boar
// All shoulder: the back falls away behind it and the head hangs off the front.
const BOAR = up => [
  up ? '..........a.a.a.a.......' : '........................',
  up ? '.......a.aDaDaDaDa......' : '..........aaaaaaa.......',
  '......aaaDCEDCEDCDa.aa..',
  '...aaaCDCDCDCDCDCCCaBa..',
  '..aCDCCDCCDCCDCCCCBaBCa.',
  '.aCDCCCCCCCCCCCCCCBBCCCa',
  'aaCCCCCDCCCCCCCCCBABCCCCa',
  'a.aBCCCCCCCCCCCCBBACXCCCDa',
  'a.aBBCCCCCCCCCCBBAABCCCCDDa',
  '..aABBBCCCCCCBBBAaABBnCDokk',
  '..aAABBBBBBBBBBAAa.aBnnBokk',
  '...aaAABBBBBBAAAa...aanaaa.',
];
const BOAR_LEGS = [
  ['...aAABaaaaaaABaAa......', '...aAAa.....aAAaAa......', '....aAa......aAaAa......', '....ooa......ooaoa......'],
  ['...aAABaAaaaaABaAAa.....', '...aAa..aAa..aAa.aAa....', '..aAa...aAa..aAa..aAa...', '..oo....oo...oo...oo....'],
  ['...aAABaaaaaaABaAa......', '....aAAa.....aAAAa......', '....aAAa......aAAa......', '....oooa......oooa......'],
  ['...aAABaAaaaaABAAa......', '...aAaaAa....aAaAa......', '...aAa.aAa...aAa.aAa....', '...oo...oo...oo...oo....'],
];
export const boar = (step, angry = false) => {
  const p = beast(BOAR(angry), BOAR_LEGS, step, { x: -13, y: -14, legY: -3, shadow: [-1, 11] });
  if (angry) p.px(7, -7, '%');
  return p;
};

// ---------------------------------------------------------------------- bear
const BEAR = [
  '..............................',
  '.....................oo....oo.',
  '......ooooooo.......opeo..opeo',
  '....oopeeeeepoo....oopeooooepo',
  '..ooppeeffffeepooooopeeeffeepo',
  '.opppeeffffffeeeppppeefffffepo',
  '.oppeeefffffffeeeppeefXfffXeo.',
  'oppeeeeefffffeeeeppeeffhhffeo.',
  'oppeeeeeeffeeeeeeppeefhoohfeo.',
  'opppeeeeeeeeeeeeepppeefhohfpo.',
  'oppppeeeeeeeeeeeeepppeeffeepo.',
  'oppppppeeeeeeeeeeeepppeeeppo..',
  'oopppppppeeeeeeeeepppppppoo...',
  '.ooppppppppppeeeepppppooo.....',
];
const BEAR_LEGS = [
  ['.opppppoopppppppooppppo.......', '.oppppo..oppppo.opppppo.......', '.oppppo..opppo..oppppo........', '.opeppo..oppeo..opeppo........', '.okokoo..okoko..okokoo........'],
  ['opppppo.oopppppoopppppo.......', 'oppppo...oppppo..oppppo.......', 'opppo.....opppo...oppppo......', 'oppeo.....oppeo....opeppo.....', 'okoko......okok....okokoo.....'],
  ['.opppppoopppppppooppppo.......', '..oppppppo....oopppppo........', '..opppppo......oppppo.........', '..opeeppo......opeppo.........', '..okokoko......okokoo.........'],
  ['..opppppoopppppoopppppo.......', '..oppppo.oppppo.oppppo........', '...opppo..opppo.opppo.........', '...oppeo..oppeooppeo..........', '...okoko..okokookoko..........'],
];
export const bear = step => beast(BEAR, BEAR_LEGS, step, { x: -15, y: -18, legY: -4, shadow: [-1, 13] });

// ----------------------------------------------------------------------- hens
const HEN = { n: 'n', m: 'm', k: 'k' }, RED = { n: 'g', m: 'e', k: 'c' };
const HEN_UP = ['......%%..', '.....%nnn.', '.k...nXnH.', 'knk..nn%..', 'knnkknnn..', 'knmnnnnm..', '.kmmnnm...', '..kmmk....', '...H.H....'];
const HEN_DOWN = ['.k........', 'knk.kkk...', 'knnnnnnk..', 'knmnnnnnk.', '.kmmnnmnn%', '..kmmk.nXn', '...H.H.%nH'];
export const hen = (red, down) => { const p = new Paint(24, 24, 12, 18); p.ground(0, 0, 4, 0); const R = down ? HEN_DOWN : HEN_UP; p.rows(-4, 1 - R.length, R, red ? RED : HEN); return p; };
