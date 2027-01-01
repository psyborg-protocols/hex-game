// item_words.js
// What a thing says about itself, for this player (data/words.js has the lines).
//
//   itemWords    the Wanderer's own thought, in the pack and out in the world
//   clearWords   what it does, plainly, where you are choosing what to make or buy
//   asideWords   a line of character to go under the clear one, where there is one

import { ITEMS, homes } from './state.js';
import { SAYS, CLEAR, AND } from '../../data/words.js';
import { levelOf } from './skills.js';
import { countItem } from './inventory.js';
import { gradeWords, toolInHand, wears, isDull, KNIFE } from './ways.js';

/** What the lines are allowed to know about you. */
const facts = state => ({
  home: homes(state).length > 0,
  mind: levelOf(state, 'mind'), forging: levelOf(state, 'forging'),
  litFire: (state.stats?.firesLit || 0) > 0, snares: (state.stats?.snares || 0) > 0,
  smelted: (state.stats?.made?.ingot || 0) > 0,
  dull: countItem(state, KNIFE) > 0 && isDull(state),
  made: id => (state.stats?.made?.[id] || 0) > 0,
  has: id => countItem(state, id) > 0,
});

/** The Wanderer on a thing. A tool they made, they also judge. */
export function itemWords(state, id) {
  const say = SAYS[id];
  const k = state?.inventory && typeof say === 'function' ? facts(state) : null;
  const line = typeof say === 'function' ? (k ? say(k) : '') : say || '';
  const tool = state?.grades && wears(id) && !k?.dull ? toolInHand(state, id) : null;
  return tool ? `${line} ${gradeWords(tool.g, id)}` : line;
}

/** What it does for you. Two ways to one thing are two different choices, so the recipe speaks first. */
export const clearWords = (id, recipeId = null) => CLEAR[recipeId] || CLEAR[id] || ITEMS[id]?.desc || '';
export const asideWords = (id, recipeId = null) => AND[recipeId] || AND[id] || '';

// What is spoken of by the lump and not by the piece.
const BY_THE_LUMP = new Set(['berries', 'grain', 'cord', 'clay', 'meat', 'fish', 'honey', 'lime', 'beans', 'herb', 'ore', 'bread', 'eggs']);

/** "3 branches", "1 flint", "2 grain". `name` is the item's own name. */
export function counted(n, id, name) {
  const word = name.toLowerCase();
  if (n === 1 || BY_THE_LUMP.has(id) || /s$/.test(word)) return `${n} ${word}`;
  return `${n} ${/(ch|sh|x|z)$/.test(word) ? `${word}es` : /fe$/.test(word) ? `${word.slice(0, -2)}ves` : `${word}s`}`;
}
