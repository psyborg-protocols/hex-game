// crafting.js
// Whether a recipe can be made, and why not.
//
//   tools: [ 'pot', ['iron_tongs', 'wood_tongs'] ]
//     A list of slots. A slot is one thing, or an array meaning any one of them.
//     A slot naming a structure is filled by standing next to one, or by a
//     village that trusts you and keeps one.
//   needs: [ 'skill:mind:2', ['green', 'skill:forging:2'] ]
//     Gates that are not about where you are standing; arrays are any-of.
//   way:   the tool-way you must know (ways.js). Working one out, you fail at first.
//   swaps: what will do instead of an input.
//   fuel:  wood a furnace of your own burns for it.
//   cracks: clay in a fire may spoil.
//
// The check returns its reasons rather than a bare no: with this many gates, a
// list that says only "no" cannot be played.

import { RECIPES, WAYS } from '../../data/game_data.js';
import { isBuilding, BUILD_REACH, builtNear, hasBuilt, itemName, isFree } from './state.js';
import { countItem, hasRoomFor, addItem, removeItem, canSpend, spend, hasSeenItem, lentCount } from './inventory.js';
import { learnWork, teach, levelOf, skillName, knowsGreenWood } from './skills.js';
import { knowsWay, tryMake, useTool, wears, crackChance, isDull, grindstone, readyKnife, tieOn, KNIFE } from './ways.js';
import { TUNING as T } from './tuning.js';

const ANY = { next: Math.random };

export const outputOf = recipe => Object.keys(recipe?.output || {})[0] || null;

/** Have you seen what goes into this? Until then a recipe is not on the list. */
export function recipeKnown(state, recipe) {
  if (!recipe) return false;
  if (isFree(state)) return true;
  if (recipe.way && !state.ways?.[recipe.way]) return false;
  const parts = [...Object.keys(recipe.inputs || {}), ...Object.keys(recipe.perSpan || {}), ...Object.keys(recipe.perRise || {})];
  return parts.every(id => [id, ...(recipe.swaps?.[id] || [])].some(x => hasSeenItem(state, x)));
}

/** `tools` as a list of any-of slots. */
export const toolSlots = recipe => (recipe.tools || []).map(slot => (Array.isArray(slot) ? slot : [slot]));
export const needGroups = recipe => (recipe.needs || []).map(n => (Array.isArray(n) ? n : [n]));

export function meetsRequirement(state, req) {
  if (req === 'green') return knowsGreenWood(state);
  const [kind, a, b] = req.split(':');
  if (kind === 'skill') return levelOf(state, a) >= Number(b);
  if (kind === 'way') return knowsWay(state, a);
  if (kind === 'built') return hasBuilt(state, a);
  return false;
}

export function describeRequirement(req) {
  if (req === 'green') return 'green wood (Wood Crafting 3 and Homesteading 2)';
  const [kind, a, b] = req.split(':');
  if (kind === 'skill') return `${skillName(a)} ${b}`;
  if (kind === 'way') return WAYS[a]?.name || a;
  if (kind === 'built') return `a ${itemName(a)}`;
  return req;
}

/** What is actually used up: each input, or whatever you have instead of it. */
export function inputsFor(state, recipe) {
  const out = {};
  for (const [id, qty] of Object.entries(recipe.inputs || {})) {
    const options = [id, ...(recipe.swaps?.[id] || [])];
    const pick = options.find(x => spare(state, x) >= qty + (out[x] || 0)) || id;
    out[pick] = (out[pick] || 0) + qty;
  }
  return out;
}

/** What you can use up: not what somebody lent you. */
const spare = (state, id) => countItem(state, id) - lentCount(state, id);

export const energyCost = recipe => (recipe.category === 'build' ? 1.5 : 0.5) + Math.floor(recipe.level / 2) * 0.25;

/** How a slot is filled: by what you carry, by what stands beside you, or by a village. */
function fillToolSlot(state, slot, ctx) {
  for (const id of slot) {
    if (!isBuilding(id) && countItem(state, id) > 0) return { id, via: 'carried' };
  }
  for (const id of slot) {
    if (isBuilding(id) && ctx.at && ctx.distance && builtNear(state, id, ctx.at, BUILD_REACH, ctx.distance)) {
      return { id, via: 'built' };
    }
  }
  const v = ctx.village;
  if (v?.trusted) for (const id of slot) if (v.amenities?.includes(id)) return { id, via: 'village' };
  return null;
}

/** Wood on hand, in burnings: a log is one, four branches are one. */
export const woodOnHand = state => spare(state, 'log') + Math.floor(spare(state, 'branch') / 4);
/** Burn `n` burnings' worth, branches first. */
export function burnWood(state, n) {
  for (let i = 0; i < n; i++) {
    if (spare(state, 'branch') >= 4) removeItem(state, 'branch', 4);
    else removeItem(state, 'log', 1);
  }
}

/** The wood a heat takes: a stone furnace is hungry, a village feeds its own. */
function fuelFor(recipe, plan) {
  if (!recipe.fuel) return 0;
  const f = plan.find(p => p.id === 'stone_furnace' || p.id === 'brick_furnace');
  if (!f || f.via === 'village') return 0;
  return recipe.fuel * (f.id === 'stone_furnace' ? 2 : 1);
}

/** What the smiths ask for the use of their forge. */
const feeFor = (state, plan, ctx) => (ctx.village?.fee && plan.some(p => p.via === 'village' && p.id === 'stone_furnace') ? ctx.village.fee : 0);

/**
 * Everything standing between you and this recipe.
 * @param ctx {{at?:{q,r}, village?:{amenities, trusted, fee}, distance?:Function}}
 */
export function checkRecipe(state, recipeId, ctx = {}, extraCost = null) {
  const recipe = RECIPES[recipeId];
  if (!recipe) return { ok: false, recipe: null, reasons: ['No such recipe.'], missingInputs: {}, toolPlan: [] };
  const out = Object.entries(recipe.output)[0];
  const carried = out && !isBuilding(out[0]);

  if (isFree(state)) {
    const noRoom = carried && !hasRoomFor(state, out[0], out[1]);
    return { ok: !noRoom, recipe, reasons: noRoom ? ['No room to carry it.'] : [], missingInputs: {}, toolPlan: [], inputs: {}, energyNeeded: 0, fuel: 0, fee: 0 };
  }

  const reasons = [];
  if (levelOf(state, recipe.skill) < recipe.level) reasons.push(`${skillName(recipe.skill)} ${recipe.level}`);
  if (recipe.way && !knowsWay(state, recipe.way)) reasons.push(`You don't know how to make ${WAYS[recipe.way].name} yet.`);

  const inputs = inputsFor(state, recipe);
  for (const [id, n] of Object.entries(extraCost || {})) inputs[id] = (inputs[id] || 0) + n;
  const missingInputs = {};
  for (const [id, qty] of Object.entries(inputs)) {
    const have = spare(state, id);
    if (have >= qty) continue;
    missingInputs[id] = qty - have;
    const instead = recipe.swaps?.[id];
    reasons.push(`${qty - have} ${itemName(id)}${instead ? ` (or ${instead.map(itemName).join(', ')})` : ''}`);
  }

  const toolPlan = [];
  for (const slot of toolSlots(recipe)) {
    const fill = fillToolSlot(state, slot, ctx);
    if (fill) toolPlan.push(fill);
    else reasons.push(`Needs ${slot.map(itemName).join(' or ')}${slot.some(isBuilding) ? ' nearby' : ''}.`);
    if (fill?.id === KNIFE && fill.via === 'carried' && isDull(state) && !grindstone(state)) reasons.push('Your knife is blunt. Sharpen it with a stone.');
  }
  for (const group of needGroups(recipe)) {
    if (!group.some(req => meetsRequirement(state, req))) reasons.push(`Needs ${group.map(describeRequirement).join(' or ')}.`);
  }

  const fuel = fuelFor(recipe, toolPlan);
  if (fuel && woodOnHand(state) < fuel) reasons.push(fuel > 1 ? `Wood for the furnace: ${fuel} logs, or ${fuel * 4} branches` : 'Wood for the furnace: a log, or 4 branches');
  const fee = feeFor(state, toolPlan, ctx);
  if (fee && (state.gold || 0) < fee) reasons.push(`${fee} coin to use the forge`);

  const energyNeeded = energyCost(recipe);
  if (!canSpend(state, energyNeeded)) reasons.push('Too tired. Eat something first, or rest.');
  if (carried && !hasRoomFor(state, out[0], out[1])) reasons.push('No room to carry it.');

  return { ok: reasons.length === 0, recipe, reasons, missingInputs, toolPlan, inputs, energyNeeded, fuel, fee };
}

/**
 * Make it. A 'build' recipe does not hand you the structure: the caller places
 * it (build.js). What can go wrong is said in `failed`: 'broke' for a tool you
 * are still working out, 'cracked' for clay in a fire.
 * @param extraCost  more to use up than the recipe says (a bridge's length, a ladder's)
 */
export function craft(state, recipeId, ctx = {}, extraCost = null, rng = ANY) {
  const check = checkRecipe(state, recipeId, ctx, extraCost);
  if (!check.ok) return { ok: false, reasons: check.reasons };
  const { recipe, inputs, toolPlan } = check;
  const free = isFree(state);

  if (!free) {
    spend(state, check.energyNeeded);
    for (const [id, qty] of Object.entries(inputs)) removeItem(state, id, qty);
    if (check.fuel) burnWood(state, check.fuel);
    if (check.fee) state.gold -= check.fee;
  }

  // Tools wear, and green-wood tongs char.
  const broke = [];
  let dulled = false;
  if (!free) {
    for (const t of toolPlan) {
      if (t.via !== 'carried') continue;
      // A dull knife gets its edge back first: the stone is in the pack anyway.
      if (t.id === KNIFE) readyKnife(state);
      const wore = wears(t.id) && useTool(state, t.id, rng, recipe.id === 'cut_block' ? 1 : 0.5);
      if (wore?.broke) broke.push(t.id);
      if (wore?.dull) dulled = true;
      if (t.id === 'wood_tongs') {
        state.tongsUsed = (state.tongsUsed || 0) + 1;
        if (state.tongsUsed >= T.greenTongsUses) { state.tongsUsed = 0; removeItem(state, 'wood_tongs', 1); broke.push('wood_tongs'); }
      }
    }
  }

  const work = outputOf(recipe) || recipe.id;
  const produced = [];
  let failed = null;
  let grade = null;
  if (recipe.way) {
    const m = tryMake(state, recipe.way, rng);
    grade = m.grade;
    if (!m.made) {
      failed = 'broke';
      // The stone is still a stone, or some of it is.
      for (const [id, qty] of Object.entries(inputs)) if (qty >= 2) addItem(state, id, Math.floor(qty / 2));
    }
  } else if (recipe.id === 'haft_axe') {
    tieOn(state);
  } else if (recipe.cracks) {
    const at = toolPlan[0];
    const where = at?.via === 'village' ? 'village' : at?.id || 'campfire';
    if (rng.next() < crackChance(state, where)) failed = 'cracked';
  }

  const isBuild = recipe.category === 'build';
  if (!failed) {
    for (const [id, qty0] of Object.entries(recipe.output)) {
      let qty = qty0;
      if (id === 'ingot') qty += (levelOf(state, 'forging') >= 5 ? 1 : 0) + (countItem(state, 'bellows') ? 1 : 0);
      if (!isBuild) addItem(state, id, qty);
      produced.push({ id, qty });
    }
    state.stats.crafted = (state.stats.crafted || 0) + 1;
    state.stats.made ||= {};
    for (const p of produced) state.stats.made[p.id] = (state.stats.made[p.id] || 0) + p.qty;
  }
  if (recipe.way === 'knife') teach(state, 'stoneworking', 'edge', T.edgeTeaches);
  // Failing teaches too: a tool that broke as much as one that did not.
  const levelsGained = learnWork(state, recipe.skill, work, failed === 'cracked' ? recipe.xp / 2 : recipe.xp);
  return { ok: true, recipe, produced, failed, grade, broke, dulled, levelsGained, isBuild, toolPlan, effect: recipe.effect || null, fee: check.fee };
}

/** Recipes by skill, in level order, for the panel. */
export function recipesBySkill() {
  const out = {};
  for (const r of Object.values(RECIPES)) (out[r.skill] ||= []).push(r);
  for (const list of Object.values(out)) list.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
  return out;
}
