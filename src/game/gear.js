// gear.js
// What you wear and hold, turned into how you fight and how far you walk.
//
// Weapons do not stack and do not come in better and worse: each does a thing
// the others cannot (ITEMS[id].weapon, read by fight.js). Armour takes a little
// off every blow. Nothing here is a chance.

import { ITEMS } from '../../data/game_data.js';
import { BASE_MAX_HP, SKILLS, WORN_SLOTS } from './state.js';
import { countItem, ensureWorn, dishToday } from './inventory.js';
import { levelOf } from './skills.js';
import { isDull, KNIFE } from './ways.js';
import { TUNING as T } from './tuning.js';

/** Weapons a whetstone can sharpen. */
const EDGED = new Set(['bone_knife', 'stone_axe', 'iron_axe', 'pickaxe', 'sword', 'spear']);

const FISTS = { id: null, name: 'Fists', dmg: 1, open: 2, reach: 1 };

/** How the thing in your hand fights: fists, if it is not a weapon. */
export function weaponOf(state, id = ensureWorn(state).hand) {
  const w = id && ITEMS[id]?.weapon;
  if (!w) return FISTS;
  if (id === KNIFE && isDull(state)) return { reach: 1, ...w, id, name: ITEMS[id].name, open: T.dullOpen, dull: true };
  const keen = EDGED.has(id) && countItem(state, 'whetstone') > 0 ? 1 : 0;
  return { reach: 1, ...w, id, name: ITEMS[id].name, open: (w.open ?? w.dmg + 1) + keen };
}

/** Everything you carry that you could fight with, the one in hand first. */
export function weaponsCarried(state) {
  const hand = ensureWorn(state).hand;
  const out = [];
  const add = id => { if (id && ITEMS[id]?.weapon && !out.includes(id)) out.push(id); };
  add(hand);
  for (const s of state.inventory) if (s) add(s.id);
  return out;
}

export const armourOf = state => ITEMS[ensureWorn(state).body]?.armor || 0;
export const hasShield = state => !!ITEMS[ensureWorn(state).offhand]?.guard;
/** Good boots take a steeper step. */
export const sureFooted = state => !!ITEMS[ensureWorn(state).feet]?.sure;

/** Further each turn from what you wear: boots, a staff in the hand. */
export function moveBonus(state) {
  const worn = ensureWorn(state);
  return WORN_SLOTS.reduce((n, s) => n + (ITEMS[worn[s.id]]?.moveBonus || 0), 0);
}

/** Health grows with all-round experience, and a stew puts some on for the day. */
export function maxHp(state) {
  const gained = SKILLS.reduce((n, s) => n + levelOf(state, s), 0);
  return BASE_MAX_HP + Math.floor(gained / 2) + (dishToday(state)?.hp || 0);
}

/** What the figure on the map is wearing and holding. */
export function playerGearSnapshot(state) {
  const worn = ensureWorn(state);
  const hand = worn.hand || null;
  const first = (...ids) => (ids.includes(hand) ? hand : ids.find(id => countItem(state, id) > 0) || null);
  return {
    head: null,
    hand,
    offhand: worn.offhand || null,
    body: worn.body || null,
    feet: worn.feet || null,
    pack: worn.pack || null,
    chopTool: first('iron_axe', 'stone_axe'),
    mineTool: first('pickaxe', 'iron_hammer', 'stone_hammer'),
    cloak: !!state.cloak,
    color: state.playerColor || 'crimson',
  };
}
