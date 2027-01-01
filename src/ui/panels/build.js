// panels/build.js
// What you can put up. Choosing one lights the hexes that will take it, with
// what each would do for it; the next tap sites it.

import { RECIPES, ITEMS, isFree, itemName, homes } from '../../game/state.js';
import { checkRecipe, recipeKnown } from '../../game/crafting.js';
import { CROP_KINDS, cropsToSow } from '../../game/farm.js';
import { countItem } from '../../game/inventory.js';
import { recipeRow } from './crafting.js';
import { icon, escapeHtml } from '../ui.js';

const GROUPS = [
  ['Fire', ['campfire', 'hearth', 'stone_hearth', 'brick_furnace', 'stone_furnace']],
  ['Home', ['hut', 'house']],
  ['The farm', ['field', 'coop', 'hive', 'hive_wild', 'net_set']],
  ['Getting about', ['ladder', 'bridge']],
  ['Keeping it', ['palisade', 'stone_wall', 'watchtower', 'shrine']],
];

/** A field is sown as it is dug: a button for each thing you have two of. */
function fieldRow(game, check) {
  const { state } = game;
  const crops = Object.values(CROP_KINDS).filter(c => isFree(state) || countItem(state, c.item) > 0);
  const can = new Set(cropsToSow(state));
  const buttons = crops.map(c => `<button data-crop="${c.id}" title="${escapeHtml(c.desc)}" ${check.ok && can.has(c.id) ? '' : 'disabled'}>${icon(ITEMS[c.item], 18)}</button>`).join('');
  const lines = crops.map(c => `<li>${icon(ITEMS[c.item], 14)} <b>${escapeHtml(c.name)}</b> <span class="dim">${c.days} days. ${escapeHtml(c.desc)}</span></li>`).join('');
  const why = { ...check, reasons: [...check.reasons, ...(homes(state).length ? [] : ['A home within two hexes']), ...(can.size ? [] : ['Two of something to sow'])] };
  why.ok = check.ok && can.size > 0 && homes(state).length > 0;
  return recipeRow(game, RECIPES.field, why, { extra: `<span class="crop-pick">${buttons}</span>` })
    .replace(/<\/div>\s*$/, `<ul class="crops">${lines}</ul></div>`);
}

export const buildPanel = {
  title: () => 'Build',
  wide: true,

  render(game) {
    const { state } = game;
    const ctx = game.craftingContext();
    const groups = GROUPS.map(([name, ids]) => {
      const rows = ids.map(id => RECIPES[id]).filter(r => r && recipeKnown(state, r) && (r.id !== 'field' || state.seen.grain || state.seen.beans || isFree(state)))
        .map(r => ({ r, check: checkRecipe(state, r.id, ctx) }))
        .map(({ r, check }) => (r.id === 'field' ? fieldRow(game, check) : recipeRow(game, r, check, { action: 'site' }))).join('');
      return rows ? `<h3>${name}</h3><div class="recipes">${rows}</div>` : '';
    }).join('');
    const tent = countItem(state, 'tent') ? `<div class="recipe ready"><div class="recipe-head">${icon(ITEMS.tent, 30)}<div><b>${itemName('tent')}</b><span class="desc">It's in your pack. You can pitch it anywhere flat.</span></div><button data-pitch>Pitch it</button></div></div>` : '';
    return `${tent}${groups || '<p class="dim">Nothing yet. Pick up some stone, wood and clay, and you\'ll see what you can build.</p>'}`;
  },

  bind(game, body) {
    for (const b of body.querySelectorAll('[data-site]')) b.addEventListener('click', () => game.beginPlacement(b.dataset.site));
    for (const b of body.querySelectorAll('[data-crop]')) b.addEventListener('click', () => game.beginPlacement('field', { crop: b.dataset.crop }));
    body.querySelector('[data-pitch]')?.addEventListener('click', () => { game.ui.closePanel(); game.beginPitch(); });
  },
};
