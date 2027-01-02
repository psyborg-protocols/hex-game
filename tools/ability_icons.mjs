// ability_icons.mjs — the pictures on the skill tree that are not already an item's,
// into icons/abilities/<node id>.svg, and the two empty and wild skeps.
//
//   node tools/ability_icons.mjs
//
// Same hand as the item icons: sixteen pixels, the sixteen colours, a dark outline,
// light from the top left. Each grid is a character a pixel. Where an ability is a
// thing you already know done better, its picture starts from the item's own.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'icons');
mkdirSync(join(root, 'abilities'), { recursive: true });

const PAL = {
  k: '#1a1c2c', p: '#5d275d', r: '#b13e53', o: '#ef7d57', y: '#ffcd75', l: '#a7f070', g: '#38b764', t: '#257179',
  n: '#29366f', b: '#3b5dc9', u: '#41a6f6', c: '#73eff7', w: '#f4f4f4', s: '#94b0c2', d: '#566c86', D: '#333c57',
};
const INV = Object.fromEntries(Object.entries(PAL).map(([k, v]) => [v, k]));

const grid = text => {
  const rows = text.replace(/^\n|\n\s*$/g, '').split('\n').map(r => r.trim());
  if (rows.length !== 16 || rows.some(r => r.length !== 16)) throw new Error(`not 16 by 16: ${rows.length} rows, ${rows.map(r => r.length)}\n${text}`);
  return rows.map(r => [...r]);
};
/** An icon that is there already, as a grid. */
const load = name => {
  const g = Array.from({ length: 16 }, () => Array(16).fill('.'));
  for (const [, fill, d] of readFileSync(join(root, `${name}.svg`), 'utf8').matchAll(/fill="(#\w+)" d="([^"]+)"/g)) {
    for (const [, x, y, w] of d.matchAll(/M(\d+) (\d+)h(\d+)/g)) for (let i = 0; i < +w; i++) g[+y][+x + i] = INV[fill.toLowerCase()] || 'k';
  }
  return g;
};
/** Lay `rows` over a grid at x, y; '.' lets it through, '_' rubs it out. */
const over = (g, x, y, rows) => { const o = g.map(r => r.slice()); rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.' && o[y + j]?.[x + i] !== undefined) o[y + j][x + i] = ch === '_' ? '.' : ch; })); return o; };
const swap = (g, map) => g.map(r => r.map(c => map[c] || c));
const shift = (g, dx, dy) => g.map((r, y) => r.map((_, x) => g[y - dy]?.[x - dx] ?? '.'));

function svg(g) {
  const runs = {};
  g.forEach((row, y) => { for (let x = 0; x < 16;) { const c = row[x]; let n = 1; while (row[x + n] === c) n++; if (c !== '.') (runs[c] ||= []).push(`M${x} ${y}h${n}v1h-${n}z`); x += n; } });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="64" height="64" shape-rendering="crispEdges">\n${Object.entries(runs).map(([c, d]) => `  <path fill="${PAL[c]}" d="${d.join('')}"/>`).join('\n')}\n</svg>\n`;
}
const save = (name, g) => writeFileSync(join(root, `${name}.svg`), svg(g));

const A = {};

A.snare = grid(`
.............kk.
............kok.
............kork
....kkkkkk.wkokk
..kkllglgtywkork
.klgllgggywlkork
.kllggyyyygtkork
klggyykkkkyykork
klgyykkkkkkyykrk
kgtykkkkkkkkykrk
kgrykkkkkkkkyrtk
krrykkkkkkkkyrpk
krpyykkkkkkyyrpk
.kkrryyyyyyrrkk.
...kkkkkkkkkk...
................
`);
/** What you find in it, on the button: the face that looks out at you. */
const RABBIT = grid(`
...kkk....kkk...
..kook....kook..
..koyk....kyok..
..koyk....kyok..
..koyk....kyok..
..kooyk..kyork..
...kookkkkook...
..kooooooooork..
.koooooyooooork.
.kokkooyyookkrk.
.kokwoowwookwrk.
.koooowrrwooork.
..kooowwwwoork..
..kkooowwoorkk..
....kkkkkkkk....
................
`);

A.split_planks = grid(`
......kkk.......
.....kwssk......
....kwssddk.....
....kssdddkk....
.....kddkkyok...
......kk.kyok...
.........kyok...
kkkkkkk..kyok...
kyyyyyok.kkkk...
koooooork..kkkkk
krrrrrrk..kyyyyk
.kkkkkk..kooooyk
kyyyyok.kroooork
kooorrk..krrrrk.
krrrrk....kkkk..
.kkkk...........
`);

A.saw_planks = grid(`
................
kkkkkkkkkkkkkkk.
kcccccccccskoork
kssssssssddkokrk
kkskskskskskorrk
.kkkkkkkkkk.kkk.
................
.kkkkkkkkkkkkkk.
kyyyyyykkyyyyyyk
kooooorkkooooork
.kkkkkkkkkkkkkk.
kyyyyyykkyyyyyyk
kooooorkkooooork
.kkkkkkkkkkkkkk.
................
................
`);

A.wedge_planks = grid(`
....kkkkkkk.....
...kwwssssdk....
...kwsssdddk....
....kkkkkkk.....
......kyk.......
.....kkkkk......
.....kwsdk......
.....kwsdk......
kkkkkkksdkkkkkk.
kyyyyyykdkyyyyok
kooooookkkooooork
`.replace('kooooookkkooooork', 'kooooookkoooooyk') + `krrrrrrkkrrrrrok
kooooooroooooork
krrrrrrrrrrrrrrk
.kkkkkkkkkkkkkk.
................
`);

A.prop_mine = grid(`
.....kkkkkk.....
...kkwssssdkk...
..kwsssdddddsk..
.kwskkkkkkkkdsk.
kwskyooooooorkdk
ksskrrrrrrrrrkdk
ksdkkkkkkkkkkkdk
ksdkykDDDDkykddk
kddkokDnnDkokddk
kddkokDnnDkokdDk
kddkokDnnDkokdDk
kdDkokDnnDkokDDk
kdDkokksskkokDDk
kDDkrksddskrkDDk
.kkkkkkkkkkkkkk.
................
`);

A.long_ladder = grid(`
.........kyk.kyk
.........kyyyyok
.........kok.kok
kkkk....kyk.kyk.
kyykkk..kyyyyok.
kooookk.kok.kok.
krrrrokkyk.kyk..
ksssrrkkyyyyok..
kwsssrkkok.kok..
kssddskyk.kyk...
kwsssdkyyyyok...
kssddskok.kok...
kwssskyk.kyk....
kssddkyyyyok....
kkkkkkok.kok....
.....kk...kk....
`);

A.any_ladder = grid(`
.......kkrr.....
.......kkrrrr...
.......kk.......
......kwwk......
.....kwwssk.....
.....kwssdk.kk..
..kkkwssddkkyk..
.kwwksssddkyyk..
kwwssssdddkykyk.
kwsssssddkyyyyk.
ksssssdddkykkyk.
ksssssddkyyyyyk.
kssssdddkykkyk..
ksssdddkyyyyyk..
kkkkkkkkykkykkkk
.......kk..kk...
`);

A.stone_hearth = grid(`
.kkkkkkkkkkkkkk.
kwwssdkwsskwwssk
kssdddkssdkssddk
kkkkkkkkkkkkkkkk
kwsskDDDDDDkwsdk
kssdkDDDoDDksddk
kkkkkDDooDDkkkkk
kwsskDooyoDkwsdk
kssdkDoyyoDksddk
kkkkkroywyrkkkkk
kwsskryyyyrkwsdk
kssdkkkkkkkksddk
kkkkkkkkkkkkkkkk
kwsssskwsssskwsk
.kkkkkkkkkkkkkk.
................
`);

A.mend_bridge = grid(`
................
................
................
......kkkk......
...kkkywwykkk...
.kkssdkyywksskk.
kwwssdkkkkwssddk
ksssskkkkkkssddk
kssskkbuubkksddk
kwskkbuuuubkkddk
ksskbuucuuubksdk
kdskbuuuuuubkddk
kkkkbbuuucubkkkk
.bbbbuubbbbbbbb.
..bbb....bbb....
................
`);

A.master_block = over(shift(load('stone_block'), -1, 1), 11, 0, [
  '.w...',
  'wcw..',
  '.w..w',
  '...wc',
  '....w',
]);

A.read_land = grid(`
................
.....kkkkkk.....
...kkwwwwwwkk...
..kwwskkkkswwk..
.kwwskggggkswwk.
kwwskglkkwgkswwk
.kwwskgkkgkswwk.
..kkwskggkswkk..
....kkkkkkkk....
.l..............
.ll.l...l....l..
lgllg.l.ll..llg.
glggllglgllglgll
gtgtggtggtgggtgg
ttkttgttkttgttkt
.tttttttttttttt.
`);

A.fire_setting = grid(`
........kkkkkkkk
.......kwwssssdk
.......kwskssdDk
......kwsskksddk
......kwssdkkdDk
......kssskkddDk
...k..kwskkdddDk
..kyk.kssdkdkddk
..kyok.ksskddkDk
.koyyokkwsdkdkkk
.kywyokkssddkkDk
koywwyokksddkkDk
kryyyorkkdddDkDk
.krrrrkkkkkkkkkk
kooookroorkoook.
.kkkkkkkkkkkkk..
`);

A.catch_swarm = grid(`
rrookkkkkkkooorr
krrrroooorrrrrkk
.kkkkkkyykkkkk..
...kkyyyyyykk...
..kyyoooooyyyk..
..koooookoooork.
.kyyyyykkkyyyyok
.kooooookkooork.
..kyyyyyyyyyok..
..koooooooork...
k..kkyyyyokk..w.
wy...krrrk...wkk
.kk...kkk...kyky
.ykyk....w...kk.
..kk....wkk.....
.......kyky.....
`);

A.feast = grid(`
....kk....kk....
....yw....yw....
...kook..kook...
...kkkkkkkkwk...
..kkyyyoookkwk..
..kyywyoooorkwk.
.kkyyoooorrrkkk.
kwwkkkkkkkkkkwwk
kwwwwwwwwwwwwwsk
kswswswswswswsdk
.kkkkkkkkkkkkkk.
..kok......kok..
..kok......kok..
..krk......krk..
..kkk......kkk..
................
`);

A.more_iron = grid(`
.......w........
......kwk.......
....kkwwwkk.w...
...kcccwwssk....
..kccwwwsssdk...
..kwssssssddk...
..kkkkkkkkkkk...
.kkkkkk.kkkkkkk.
kcccwwskcccwwssk
kwwwsssdwwwsssdk
kwssssddwssssddk
kssssdddkssssddk
.kkkkkkkkkkkkkk.
................
................
................
`);

A.look = grid(`
................
................
....kkkkkkkk....
..kkwwwwwwwwkk..
.kwwwwkkkkwwwwk.
kwwwwkuuuukwwwwk
kwwwkuucwuukwwwk
kwwwkubkkwukwwsk
kwwwkubkkuukwssk
kswwwkbuuukwwssk
.kswwwkkkkwwssk.
..kkssssssssk...
....kkkkkkkk....
................
................
................
`);

const lamp = load('insight');
const pip = ['kkkk', 'kywk', 'koyk', 'kkkk'];
A.insight_1 = over(lamp, 12, 0, pip);
A.insight_2 = over(over(lamp, 12, 0, pip), 12, 3, pip);
A.insight_3 = over(over(over(lamp, 12, 0, pip), 12, 3, pip), 12, 6, pip);

A.read_slinger = grid(`
..........kkkk..
.........kwssdk.
.......kkwssddk.
......w.ksssddk.
.........kdddk..
.....w....kkk...
....w...........
................
...w...kk.......
..w...kyok......
......kyok......
.rrr.kyokkkkk...
r...rkyokyyyok..
r.r.rkokrooork..
r...rkrkkrrrk...
.rrr..kk.kkk....
`);

A.read_brute = grid(`
.........kkkkk..
.r......koooork.
..r...kkoyookork
......koyoooorrk
.rr...koooookrrk
.....kokkooorrk.
.....kyooorkrk..
....kyokrrrkk...
...kyokkkkk..r..
..kyok......r...
.kyok...........
kyok....w.r.w...
kok...w..r.r..w.
.k......rwwwr...
.....kkkwwwwwkkk
.....krrrrrrrrrk
`);

A.read_warlord = grid(`
k..............k
kk............kk
kwk..kkkkkk..kwk
kwwkkrrrrrrkkwsk
.kwwkroooorkwsk.
..kkrrooyorrkk..
...krroooorrk...
...krrrrrrrrk...
...kkkkkkkkkk...
...kkywkkywkk...
...krkkrrkkrk...
...krrrkkrrrk...
....krrkkrrk....
....krkkkkrk....
.....kk..kk.....
................
`);

A.read_rock = grid(`
....kkkkkkk.....
..kkwwsssssk....
.kwwsssssdddkk..
.kwssosssddddk..
kwsoyoossdddddk.
kssooyysoddddDk.
ksssoosssddddDk.
kssssssdddoodDk.
kwssssddooyyodDk
kssyosdddooyodDk
ksoyyoddddooddDk
ksooyodddddddDDk
kddoodddddddDDk.
kDDDDDDDDDDDDDk.
.kkkkkkkkkkkkk..
................
`);

A.far_sight = grid(`
............yy..
...........yyyy.
......kk...yyyy.
.....kwwk...yy..
....kwwssk......
...kwwssddk.....
...kwsssddk.....
..kwsssdddDk....
.kkssssddddDk...
kggkssddddDDk..k
lggggkddddDkkkgk
glggggkkkkkllgrk
gggtggglggggkrwk
bbbggttggggtkwkk
uubbbbbtttggggtt
bubuuubbbbbbbttt
`);

A.light_sleeper = grid(`
...kkkk.........
..kywyk.......r.
.kywyk........r.
.kyyk.......r.r.
.kyyk...k....r..
.kyyyk.kyk......
..kyyyyyyk......
...kyyyok.......
....kkkk..kkk...
.........kooyk..
...kkk...kooyk..
..kooyk..kroyk..
..kooyk...kkk...
..kroyk..kork...
...kkk...kkk....
...kork.........
`);

A.foresee = grid(`
............kk..
..kkkkkkkk.kyyk.
..kyrrrrrkkyyyyk
..kywrrwrrkyywyk
..kywkkwrrrkyyk.
..kyrwwrrrrkkk..
..kyrkkrrrk.....
..kyrrrrrrk.....
..kykkkkkkk.....
..kyk.....o.....
..kyk....oyo....
..kyk...oywyo...
..kyk...oywyo...
..kyk...ryyyr...
.krrrk.krrrrrk..
.kkkkk.kkkkkkk..
`);

const skep = load('skep');
const empty = over(skep, 11, 0, ['_____', '_____', '_____', '_____', '..___']);
save('skep_empty', swap(empty, { o: 'g', y: 'l', r: 't' }));
save('skep_wild', over(swap(empty, { o: 'g', y: 'l', r: 't' }), 0, 0, ['.w...........w..', 'wyk.........wyk.', '.ykk.........ykk', '................']));
A.weave_skep = swap(empty, { o: 'g', y: 'l', r: 't' });

const hammer = ['.kkkkk.', 'kwsssdk', 'ksdkddk', '.kkykk.', '..kok..', '..kok..', '..krk..', '..kkk..'];
A.mend_tower = over(shift(load('watchtower'), -3, 0), 9, 7, hammer);
A.mend_forge = over(load('forge'), 9, 1, hammer);

save('rabbit_face', RABBIT);
for (const [id, g] of Object.entries(A)) save(`abilities/${id}`, g);
console.log(`${Object.keys(A).length} ability pictures`);
