// item_words.js
// What the Wanderer makes of a thing, when you point at it.
//
// One line of what it is, and at most the one use nearest to hand, in their
// own voice ("I could probably..."). Never where it came from: you are holding
// it. Never the numbers: the detail panel has those. Some lines change as you
// learn: a branch is kindling until you have lit a fire, and a handle after.
//
// Items not named here say their plain description from the data.

import { ITEMS } from './state.js';
import { levelOf } from './skills.js';
import { countItem } from './inventory.js';
import { gradeWords, toolInHand, wears, isDull, KNIFE } from './ways.js';

const done = (s, key) => (s?.stats?.[key] || 0) > 0;
const made = (s, id) => (s?.stats?.made?.[id] || 0) > 0;
const homely = s => levelOf(s, 'homesteading') >= 1;

const WORDS = {
  branch: s => (done(s, 'firesLit')
    ? 'A dry branch. I could probably make a handle out of this...'
    : 'A dry branch. I could probably start a fire with this...'),
  flint: s => (done(s, 'firesLit') ? 'A sharp flintstone. There is an edge in there somewhere.' : 'A sharp flintstone. I could start a fire with this.'),
  reed: s => (made(s, 'cord')
    ? 'Reeds. I could probably weave a basket out of these...'
    : 'Reeds. I could probably twist these into cord...'),
  cord: s => (done(s, 'snares') ? 'Good strong cord.' : 'Cord. I could probably set a snare with this...'),
  grain: s => (homely(s) ? 'Grain. Bread, or next year\u2019s field. It cannot be both.' : 'Wild grain. If I had a home, I could sow this near it...'),
  beans: s => (homely(s) ? 'Beans. They put back what grain takes out of the ground.' : 'Wild beans. They would sow, if I had somewhere to sow them...'),
  clay: s => (levelOf(s, 'forging') >= 1 ? 'Good red clay. Pots, or bricks, if there is a fire.' : 'Clay. It might hold a shape, if I got it hot enough...'),
};

/** The line for an item, for this player. A tool you made says how good it is. */
export function itemWords(state, id) {
  const say = WORDS[id];
  const line = say ? say(state) : (ITEMS[id]?.desc || '');
  const tool = state?.grades && wears(id) ? toolInHand(state, id) : null;
  if (id === KNIFE && state?.inventory && countItem(state, KNIFE) && isDull(state)) return 'It has gone dull. It tears more than it cuts. Any stone will bring the edge back, and I keep the stone.';
  return tool ? `${line} ${gradeWords(tool.g, id)}` : line;
}

// What is spoken of by the lump and not by the piece.
const BY_THE_LUMP = new Set(['berries', 'grain', 'cord', 'clay', 'meat', 'fish', 'honey', 'lime', 'beans', 'herb', 'ore', 'bread', 'eggs']);

/** "3 branches", "1 flint", "2 grain". `name` is the item's own name. */
export function counted(n, id, name) {
  const word = name.toLowerCase();
  if (n === 1 || BY_THE_LUMP.has(id) || /s$/.test(word)) return `${n} ${word}`;
  return `${n} ${/(ch|sh|x|z)$/.test(word) ? `${word}es` : /fe$/.test(word) ? `${word.slice(0, -2)}ves` : `${word}s`}`;
}
