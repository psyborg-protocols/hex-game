// panels/place.js — an old place, and the ways it might be mended.

import { placeOf, placeWays } from '../../game/places.js';
import { ITEMS, itemName } from '../../game/state.js';
import { countItem } from '../../game/inventory.js';
import { skillName, levelOf } from '../../game/skills.js';
import { icon, escapeHtml } from '../ui.js';

export const placePanel = {
  title: props => escapeHtml(placeOf(props.col)?.name || ''),

  render(game, { col }) {
    const { state } = game;
    const p = placeOf(col);
    if (!p || p.feature.done) return `<p class="lede">${escapeHtml(p?.done || '')}</p>`;
    const rows = placeWays(state, col).map(w => {
      const parts = Object.entries(w.inputs).map(([id, n]) => { const have = countItem(state, id); return `<span class="ingredient${have < n ? ' short' : ''}" title="${escapeHtml(itemName(id))}">${icon(ITEMS[id], 16)} ${n}<span class="dim">/${have}</span></span>`; }).join('');
      const skill = levelOf(state, w.skill) >= w.level ? '' : `<span class="ingredient short">${escapeHtml(skillName(w.skill))} ${w.level}</span>`;
      return `<div class="recipe${w.ok ? ' ready' : ' locked'}"><div class="recipe-head"><div><b>I could ${escapeHtml(w.word)}</b></div><button data-mend="${w.index}" ${w.ok ? '' : 'disabled'}>Do it</button></div>
        <div class="ingredients">${parts}${skill}<span class="dim lvl">${escapeHtml(skillName(w.skill))} ${w.level}</span></div></div>`;
    }).join('');
    return `<p class="lede">${escapeHtml(p.seen)}</p><div class="recipes">${rows}</div>`;
  },

  bind(game, body, { col }) {
    for (const b of body.querySelectorAll('[data-mend]')) b.addEventListener('click', () => game.doMendPlace(col, Number(b.dataset.mend)));
  },
};
