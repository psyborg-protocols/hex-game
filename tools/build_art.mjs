// build_art.mjs — paints decor/Works.png and decor/works.json from tools/art/.
//   node tools/build_art.mjs
//
// Everything this update adds that stands on the ground: the old places, the new
// buildings, the beasts, what lies about, what grows in a row. Each is painted by
// letter with the colours of the artist's own sheets (tools/art/palette.mjs), so
// nothing here can be a colour he did not use. Run it after changing any of them.

import { writeFileSync } from 'node:fs';
import { encodePngRGBA } from './png_write.js';
import * as places from './art/places.mjs';
import * as works from './art/works.mjs';
import * as finds from './art/finds.mjs';
import * as beasts from './art/beasts.mjs';
import { deckEnd } from './art/broken.mjs';

const S = {};
for (const id of ['old_mine', 'mine_open', 'bear_cave', 'cave_home', 'cold_forge', 'old_tower', 'standing_stones', 'stones_read', 'old_bridge', 'bridge_pile', 'lost_garden', 'garden_kept']) S[id] = places[id]();
for (const id of ['house', 'tent_set', 'coop', 'hive', 'net_set', 'brick_furnace', 'brick_furnace_cold']) S[id] = works[id]();
for (const kind of ['deer', 'boar', 'bear']) for (let i = 0; i < 4; i++) S[`${kind}_${i}`] = beasts[kind](i);
S.deer_graze = beasts.deer(0, true); for (let i = 0; i < 4; i++) S[`boar_angry_${i}`] = beasts.boar(i, true);
for (const c of [0, 1]) for (const d of [0, 1]) S[`hen_${c}${d ? '_peck' : ''}`] = beasts.hen(!!c, !!d);
Object.assign(S, {
  beans: finds.beans(true), beans_bare: finds.beans(false), fallen: finds.fallen(), nest: finds.nest(true), nest_bare: finds.nest(false),
  cache: finds.cache(), cracked: finds.cracked(false), cracked_ore: finds.cracked(true), burrow: finds.burrow(),
  snare: finds.snare('set'), snare_caught: finds.snare('caught'), snare_missed: finds.snare('missed'),
  weeds: finds.weeds(), crow: finds.crow(false), crow_peck: finds.crow(true), vein: finds.vein(),
});
for (const i of [0, 1, 2]) { S[`grain_${i}`] = finds.grain(i); S[`beanpole_${i}`] = finds.beanpole(i); S[`herbrow_${i}`] = finds.herbrow(i); }
S.grain_1_lean = finds.grain(1, 1); S.grain_2_lean = finds.grain(2, 1);

for (const f of [0, 1, 2]) { S[`deck_${f}_a`] = deckEnd(f, -1); S[`deck_${f}_b`] = deckEnd(f, 1); }

/** Only the part with something in it. */
function crop(p) {
  let x0 = p.w, y0 = p.h, x1 = -1, y1 = -1;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.g[y * p.w + x] !== '.' || p.s[y * p.w + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { rgba: p.rgba(), pw: p.w, x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1, footX: p.ax - x0, footY: p.ay - y0 };
}
const list = Object.entries(S).map(([name, p]) => ({ name, ...crop(p) })).sort((a, b) => b.h - a.h || (a.name < b.name ? -1 : 1));
const W = 256; let x = 1, y = 1, row = 0;
for (const s of list) { if (x + s.w + 1 > W) { x = 1; y += row + 1; row = 0; } s.x = x; s.y = y; x += s.w + 1; row = Math.max(row, s.h); }
const H = y + row + 1, out = Buffer.alloc(W * H * 4);
for (const s of list) for (let j = 0; j < s.h; j++) s.rgba.copy(out, ((s.y + j) * W + s.x) * 4, ((s.y0 + j) * s.pw + s.x0) * 4, ((s.y0 + j) * s.pw + s.x0 + s.w) * 4);
const root = new URL('../decor/', import.meta.url);
writeFileSync(new URL('Works.png', root), encodePngRGBA(W, H, out));
const sprites = {};
for (const s of list.sort((a, b) => (a.name < b.name ? -1 : 1))) sprites[s.name] = { x: s.x, y: s.y, w: s.w, h: s.h, footX: s.footX, footY: s.footY };
writeFileSync(new URL('works.json', root), JSON.stringify({ image: 'Works.png', width: W, height: H, sprites }, null, 1) + '\n');
console.log(`Works.png ${W}x${H}, ${list.length} sprites`);
