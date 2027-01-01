// panels/crafting.js
// What you can make, each thing showing exactly what stands in its way. The
// first tab is what you could make this minute; the rest are the five skills.

import { ITEMS, SKILLS, isBuilding, RECIPES, itemName } from '../../game/state.js';
import { checkRecipe, recipesBySkill, recipeKnown, toolSlots, needGroups, describeRequirement } from '../../game/crafting.js';
import { skillIcon, skillName, levelOf } from '../../game/skills.js';
import { countItem } from '../../game/inventory.js';
import { failChance, crackChance, gradeWords, WAYS } from '../../game/ways.js';
import { kindOf } from '../../game/economy.js';
import { icon, escapeHtml } from '../ui.js';
import { clearWords, asideWords } from '../../game/item_words.js';

const percent = p => `${Math.round(p * 100)} in 100`;

/** What could go wrong, said before it does. */
function gamble(state, recipe, check) {
  if (recipe.way) {
    const f = failChance(state, recipe.way);
    const g = state.ways?.[recipe.way]?.grade || 0;
    return f > 0 ? `<span class="gamble">${percent(f)} chance it breaks while you make it. You get better every time you try.</span>` : `<span class="dim">${escapeHtml(gradeWords(g, recipe.id))}</span>`;
  }
  if (recipe.cracks) {
    const at = check.toolPlan?.[0];
    const f = at ? crackChance(state, at.via === 'village' ? 'village' : at.id) : 0;
    if (f > 0) return `<span class="gamble">${percent(f)} chance it cracks in the fire.</span>`;
  }
  return '';
}

export function recipeRow(game, recipe, check, { action = 'craft', extra = '' } = {}) {
  const { state } = game;
  const out = Object.entries(recipe.output)[0] || [null, 1];
  const item = ITEMS[out[0]];
  const chip = (id, qty, word = '') => {
    const have = countItem(state, id);
    return `<span class="ingredient${have < qty ? ' short' : ''}" title="${escapeHtml(itemName(id))}">${icon(ITEMS[id], 16)} ${qty}${word || `<span class="dim">/${have}</span>`}</span>`;
  };
  const inputs = Object.entries(recipe.inputs || {}).map(([id, qty]) => {
    const swaps = recipe.swaps?.[id];
    return chip(id, qty) + (swaps ? `<span class="dim">or ${swaps.map(x => icon(ITEMS[x], 16)).join(' ')}</span>` : '');
  }).join('');
  const per = [
    ...Object.entries(recipe.perSpan || {}).map(([id, n]) => chip(id, n, ' for each hex of water')),
    ...Object.entries(recipe.perRise || {}).map(([id, n]) => chip(id, n, ' for each step up')),
    ...(recipe.seed ? [`<span class="dim">${recipe.seed} of what you sow</span>`] : []),
  ].join('');
  const tools = toolSlots(recipe).map(slot => `<span class="tool">${slot.map(t => escapeHtml(itemName(t))).join(' or ')}</span>`).join(', ');
  const needs = needGroups(recipe).map(g => g.map(describeRequirement).join(' or ')).join(', ');
  const on = recipe.on ? `<span class="dim">built where you have a ${escapeHtml(itemName(recipe.on).toLowerCase())}</span>` : '';
  const why = check.ok ? '' : `<ul class="why">${check.reasons.map(r => `<li>${escapeHtml(r)}</li>`).join('')}</ul>`;
  const words = clearWords(out[0], recipe.id), aside = asideWords(out[0], recipe.id);

  return `<div class="recipe${check.ok ? ' ready' : ' locked'}">
    <div class="recipe-head">
      ${icon(item || ITEMS.cake, 30)}
      <div>
        <b>${escapeHtml(recipe.name)}${out[1] > 1 ? ` <span class="dim">&times;${out[1]}</span>` : ''}</b>
        <span class="desc">${escapeHtml(words)}</span>
        ${aside ? `<span class="aside">${escapeHtml(aside)}</span>` : ''}
      </div>
      ${extra || `<button data-${action}="${recipe.id}" ${check.ok ? '' : 'disabled'}>${isBuilding(out[0]) ? 'Build' : 'Make'}</button>`}
    </div>
    <div class="ingredients">${inputs}${per}${tools ? `<span class="tools dim">with ${tools}</span>` : ''}${check.fuel ? `<span class="dim">and ${check.fuel} log${check.fuel > 1 ? 's' : ''} of heat</span>` : ''}${check.fee ? `<span class="dim">and ${check.fee} coin</span>` : ''}${on}${needs ? `<span class="dim">${escapeHtml(needs)}</span>` : ''}
      <span class="dim lvl">${escapeHtml(skillName(recipe.skill))} ${recipe.level}</span></div>
    ${gamble(state, recipe, check)}
    ${why}
  </div>`;
}

const sortRows = rows => rows.sort((a, b) => (b.check.ok - a.check.ok) || (a.r.level - b.r.level) || (a.check.reasons.length - b.check.reasons.length));

export const craftingPanel = {
  title: () => 'Craft',
  wide: true,

  render(game, props = {}) {
    const { state } = game;
    const tab = props.skill || 'ready';
    const ctx = game.craftingContext();
    const tabs = [`<button class="tab${tab === 'ready' ? ' on' : ''}" data-skill="ready">&#10022; Ready</button>`,
      ...SKILLS.map(s => `<button class="tab${s === tab ? ' on' : ''}" data-skill="${s}">
        <img src="${skillIcon(s)}" alt="" width="18" height="18"> <span>${escapeHtml(skillName(s))}</span> <b>${levelOf(state, s)}</b></button>`)].join('');

    // Buildings are the Build panel's; here are the things you carry away.
    const pool = (tab === 'ready' ? Object.values(RECIPES) : recipesBySkill()[tab] || [])
      .filter(r => r.category !== 'build' && recipeKnown(state, r) && !(r.id === 'cut_block' && levelOf(state, 'stoneworking') >= 5));
    let list = pool.map(r => ({ r, check: checkRecipe(state, r.id, ctx) }));
    if (tab === 'ready') list = list.filter(x => x.check.ok);
    const rows = sortRows(list).map(({ r, check }) => recipeRow(game, r, check)).join('');

    const v = ctx.village && game.sim.villageHere();
    const use = v ? kindOf(v.feature).amenities.map(id => itemName(id).toLowerCase()).join(' and ') : '';
    const where = v ? `<p class="where">${ctx.village.trusted ? `${escapeHtml(v.feature.name)} lets you use their ${escapeHtml(use)}.` : `${escapeHtml(v.feature.name)} only lets people it trusts use its tools.`}</p>` : '';

    const fire = game.fireNear();
    const burning = fire ? `<p class="where fire">${escapeHtml(game.fireWords(fire))} <button data-feed>${fire.feature.cold ? 'Light it' : 'Add wood'}</button></p>` : '';

    const ways = tab === 'ready' || tab === 'mind' ? unknownWays(state) : '';
    const empty = tab === 'ready' ? '<p class="dim">There\'s nothing you can make right now. Open a skill to see what each thing needs.</p>'
      : '<p class="dim">Nothing yet. Pick a few things up and you\'ll get some ideas.</p>';
    return `<div class="tabs">${tabs}</div>${where}${burning}<div class="recipes">${rows || empty}</div>${ways}`;
  },

  bind(game, body, props = {}) {
    for (const t of body.querySelectorAll('[data-skill]')) {
      t.addEventListener('click', () => { game.ui.currentPanel.props = { ...props, skill: t.dataset.skill }; game.ui.refreshPanel(); });
    }
    for (const b of body.querySelectorAll('[data-craft]')) b.addEventListener('click', () => game.doCraft(b.dataset.craft));
    body.querySelector('[data-feed]')?.addEventListener('click', () => { const f = game.fireNear(); if (f) game.doFeedFire(f); });
    body.querySelector('[data-insight]')?.addEventListener('click', () => game.ui.openPanel('insight'));
  },
};

/** The tools you do not know how to make yet, and how one comes to know. */
function unknownWays(state) {
  const no = Object.values(WAYS).filter(w => !state.ways?.[w.id]);
  if (!no.length) return '';
  return `<p class="dim ways-note">You don't know how to make ${no.map(w => w.name).join(' or ')} yet. Sit for a while somewhere high and beautiful and you may work it out, or a village can show you.</p>`;
}
