// inventory.js
// Slot-based carrying, and food as energy.
//
// Food is never "used". You carry it, and it tops your energy up on its own as
// work and walking spend it, cheapest food first and never wasting any. So the
// question provisioning asks is simply: how much work can I do before I have to
// go and find more? Better food packs more energy into each slot.

import { ITEMS, DISHES } from '../../data/game_data.js';
import { isFree, BASE_SLOTS, BASE_MAX_ENERGY, WORN_SLOTS, createWorn, hasBuilt, fatigueOf, FATIGUE, dayOf, isMine } from './state.js';

export const MAX_BITES_PER_TURN = 1;

// ------------------------------------------------------------------ layout
//
// The first FOOD_SLOTS slots of the pack are numbered, and hold food. You eat out
// of them in order: slot 1 first, then 2, 3 and 4. Food anywhere else in the pack is
// being saved, and is only touched when you are nearly spent.
//
// So where a thing lies is the whole of the rule, and moving it is how you change
// it (moveSlot). Food you could eat as it is goes into the numbered slots by itself,
// the cheapest first. What wants a fire, a pot or a field goes in the main pack. A
// slot you have put something in yourself is yours: it keeps its place, and the
// next of the same kind you find goes back there (state.foodPlan).

export const FOOD_SLOTS = 4;

/** Anything you eat. Salve is not: it mends you, and lies with the rest. */
export const isFood = id => !!ITEMS[id]?.food;

/** The order food falls into by itself: cheapest first, and the best for last. */
const EAT_ORDER = ['berries', 'meal', 'egg', 'pumpkin', 'bread', 'cake', 'stew', 'fish', 'meat', 'honey', 'beans', 'grain', 'broth'];
const eatRank = id => { const i = EAT_ORDER.indexOf(id); return i < 0 ? 99 : i; };

/** Saved for the fire, the pot, the field or a night abroad, unless you say otherwise. */
const KEPT = new Set(['fish', 'meat', 'grain', 'beans', 'honey', 'broth']);

export const foodPlan = state => (state.foodPlan ||= new Array(FOOD_SLOTS).fill(null));

/** The pack slots `id` may go in, in the order to try them, below `limit`. */
function slotOrder(state, id, limit) {
  const main = [];
  for (let i = FOOD_SLOTS; i < limit; i++) main.push(i);
  if (!isFood(id)) return main;
  const plan = foodPlan(state), rows = [...plan.keys()].filter(i => i < limit);
  const mine = rows.filter(i => plan[i] === id), open = rows.filter(i => !plan[i]), others = rows.filter(i => plan[i] && plan[i] !== id);
  return KEPT.has(id) ? [...mine, ...main, ...open.reverse(), ...others] : [...mine, ...open, ...main, ...others];
}

/** Put the numbered slots nobody has arranged into the usual order. Yours stay where they are. */
function tidyFood(state) {
  const plan = foodPlan(state), inv = state.inventory;
  const open = [...plan.keys()].filter(i => !plan[i]);
  const held = open.map(i => inv[i]).filter(Boolean).sort((a, b) => eatRank(a.id) - eatRank(b.id));
  open.forEach((i, k) => { inv[i] = held[k] || null; });
}

/** The first empty slot `id` may go in (below `limit`, capacity by default), or -1. */
export function freeSlotFor(state, id, limit = capacity(state)) {
  for (const i of slotOrder(state, id, limit)) if (!state.inventory[i]) return i;
  return -1;
}

/**
 * Sort a pack from before the numbered slots meant anything. Returns false if
 * there was nothing to do.
 */
export function ensurePackLayout(state) {
  const inv = state.inventory;
  if (!inv) return false;
  const old = !state.foodPlan;
  foodPlan(state);
  delete state.keepDish;
  const wrong = s => s && (!isFood(s.id) || (old && KEPT.has(s.id)));
  if (!inv.slice(0, FOOD_SLOTS).some(wrong)) return false;
  const moved = [];
  for (let i = 0; i < FOOD_SLOTS; i++) if (wrong(inv[i])) { moved.push(inv[i]); inv[i] = null; }
  // Food that had spilled into the main pack comes forward, which makes room there.
  for (let i = FOOD_SLOTS; i < inv.length; i++) {
    if (!inv[i] || !isFood(inv[i].id) || KEPT.has(inv[i].id)) continue;
    const to = inv.slice(0, FOOD_SLOTS).findIndex(x => !x);
    if (to >= 0) { inv[to] = inv[i]; inv[i] = null; }
  }
  const cap = capacity(state);
  for (const s of moved) {
    let i = freeSlotFor(state, s.id, cap);
    if (i < 0) i = inv.findIndex((x, j) => j >= Math.max(cap, FOOD_SLOTS) && !x);
    if (i >= 0) inv[i] = s;
  }
  tidyFood(state);
  return true;
}

/**
 * Move what is in pack slot `from` to slot `to`: into an empty slot, onto more of the
 * same, or changing places. Only food goes in a numbered slot, and a numbered slot
 * you have put something in is kept for it.
 */
export function moveSlot(state, from, to) {
  const inv = state.inventory, a = inv[from], b = inv[to];
  if (!a || from === to) return { ok: false, reason: '' };
  if (to < 0 || to >= capacity(state)) return { ok: false, reason: "There's no slot there." };
  const row = i => i < FOOD_SLOTS;
  if ((row(to) && !isFood(a.id)) || (row(from) && b && b.id !== a.id && !isFood(b.id))) return { ok: false, reason: 'Only food goes in the numbered slots.' };
  const plan = foodPlan(state), stack = ITEMS[a.id].stack || 1;
  if (b?.id === a.id && b.qty < stack) {
    const n = Math.min(stack - b.qty, a.qty);
    b.qty += n; a.qty -= n;
    if (a.qty <= 0) inv[from] = null;
  } else { inv[to] = a; inv[from] = b || null; }
  if (row(from)) plan[from] = inv[from]?.id || null;
  if (row(to)) plan[to] = a.id;
  return { ok: true, id: a.id };
}

/** Put what is in slot `from` at the head of the numbered slots, and move the rest along. */
export function eatFirst(state, from) {
  const inv = state.inventory, a = inv[from];
  if (!a || !isFood(a.id)) return { ok: false, reason: 'Only food goes in the numbered slots.' };
  if (from === 0) return { ok: true, id: a.id };
  const plan = foodPlan(state);
  // The gap it is to close up: its own, or the first empty one, or else the last, whose food goes where this was.
  const free = inv.findIndex((s, i) => i < FOOD_SLOTS && !s);
  const gap = from < FOOD_SLOTS ? from : free >= 0 ? free : FOOD_SLOTS - 1;
  if (gap !== from) inv[from] = inv[gap];
  for (let i = gap; i > 0; i--) { inv[i] = inv[i - 1]; plan[i] = inv[i] ? inv[i].id : plan[i - 1]; }
  inv[0] = a; plan[0] = a.id;
  return { ok: true, id: a.id };
}

/** Let anything go in numbered slot `i` again. */
export function freeFoodSlot(state, i) { foodPlan(state)[i] = null; tidyFood(state); }

// ------------------------------------------------------------- lent tools
//
// A tool a village master lent you for an errand (jobs.js), or that you hired by
// the day (economy.js), is yours to use, not
// to sell, trade, drop, toss or stash: the errand, or the debt if you were let go,
// names it. While it does, that many of the tool are held back.

export function lentCount(state, id) {
  let n = (state.hired || []).filter(h => h.id === id).length;
  const j = state.jobs;
  if (!j) return n;
  n += (j.errand?.lent || []).filter(x => x === id).length;
  for (const o of j.owed || []) n += (o.items || []).filter(x => x === id).length;
  return n;
}

/** Can you part with `qty` of `id` and still have what you were lent? */
export const canPart = (state, id, qty = 1) => countItem(state, id) - qty >= lentCount(state, id);

/** Who lent you `id`, if you have no copy of your own to spare. */
export function lentBy(state, id) {
  if (canPart(state, id, 1)) return null;
  const h = (state.hired || []).find(x => x.id === id);
  if (h) return h.name;
  const j = state.jobs;
  if (!j) return null;
  if (j.errand?.lent?.includes(id)) return j.errand.name;
  return (j.owed || []).find(o => o.items?.includes(id))?.name || null;
}

/**
 * Take `qty` (all of it if omitted) from pack slot `index`, to drop or toss.
 * Refused for what you were lent. Returns { ok, id, qty } or { ok: false, reason }.
 */
export function takeFromPack(state, index, qty = null) {
  const slot = state.inventory[index];
  if (!slot) return { ok: false, reason: 'Nothing there.' };
  const n = Math.max(1, Math.min(slot.qty, qty ?? slot.qty));
  if (!canPart(state, slot.id, n)) {
    return { ok: false, reason: `That ${ITEMS[slot.id]?.name || slot.id} was lent to you by ${lentBy(state, slot.id) || 'a master'}. Return it.` };
  }
  slot.qty -= n;
  if (slot.qty <= 0) state.inventory[index] = null;
  return { ok: true, id: slot.id, qty: n };
}

/** Take off what is worn in `slotKey` without putting it in the pack (to drop it). */
export function takeFromWorn(state, slotKey) {
  const worn = ensureWorn(state);
  const id = worn[slotKey];
  if (!id) return { ok: false, reason: 'Nothing worn there.' };
  if (!canPart(state, id, 1)) return { ok: false, reason: `That was lent to you by ${lentBy(state, id) || 'a master'}. Return it.` };
  if (slotKey === 'pack' && usedSlots(state) > BASE_SLOTS) return { ok: false, reason: 'Make room in your pack before taking that off.' };
  worn[slotKey] = null;
  if (slotKey === 'pack') compactBelow(state, BASE_SLOTS);
  return { ok: true, id, qty: 1 };
}

// ------------------------------------------------------------------ worn

export function ensureWorn(state) {
  if (!state.worn) state.worn = createWorn();
  for (const s of WORN_SLOTS) if (!(s.id in state.worn)) state.worn[s.id] = null;
  return state.worn;
}

export function isWorn(state, id) {
  const worn = ensureWorn(state);
  return WORN_SLOTS.some(s => worn[s.id] === id);
}

export function wornItem(state, slotId) {
  return ensureWorn(state)[slotId] || null;
}

// ---------------------------------------------------------------- capacity

/** Only a worn pack (basket, leather pack, or cart) opens extra pack slots. */
export function capacity(state) {
  const packId = ensureWorn(state).pack;
  const bonus = packId ? (ITEMS[packId]?.slots || 0) : 0;
  return Math.min(state.inventory.length, BASE_SLOTS + bonus);
}

export function countInPack(state, id) {
  let n = 0;
  for (const slot of state.inventory) if (slot && slot.id === id) n += slot.qty;
  return n;
}

export function countItem(state, id) {
  let n = countInPack(state, id);
  const worn = ensureWorn(state);
  for (const s of WORN_SLOTS) if (worn[s.id] === id) n += 1;
  return n;
}

export const hasItem = (state, id, qty = 1) => countItem(state, id) >= qty;

/**
 * Add up to `qty`, auto-equipping into an empty worn slot if wearable, then
 * topping up part-filled pack stacks before opening new pack slots.
 * @returns {number} how many actually fitted.
 */
export function addItem(state, id, qty = 1) {
  const item = ITEMS[id];
  if (!item) return 0;
  const stack = item.stack || 1;
  const worn = ensureWorn(state);
  let left = qty;

  if (item.slot && !worn[item.slot] && left > 0) {
    worn[item.slot] = id;
    left -= 1;
  }

  const cap = capacity(state);
  for (let i = 0; i < state.inventory.length && left > 0; i++) {
    const slot = state.inventory[i];
    if (!slot || slot.id !== id) continue;
    const add = Math.min(stack - slot.qty, left);
    if (add <= 0) continue;
    slot.qty += add;
    left -= add;
  }

  for (const i of slotOrder(state, id, cap)) {
    if (left <= 0) break;
    if (state.inventory[i]) continue;
    const add = Math.min(stack, left);
    state.inventory[i] = { id, qty: add };
    left -= add;
  }

  const added = qty - left;
  if (added > 0 && isFood(id)) tidyFood(state);
  if (added > 0) (state.seen ||= {})[id] = 1;
  return added;
}

/** Whether the player has held or built this item yet (used to reveal recipes). */
export function hasSeenItem(state, id) {
  return !!(state?.seen?.[id] || countItem(state, id) > 0 || hasBuilt(state, id));
}

/** Remove `qty` from pack first, then from worn slots if needed. */
export function removeItem(state, id, qty = 1) {
  if (!hasItem(state, id, qty)) return false;
  let left = qty;
  for (let i = state.inventory.length - 1; i >= 0 && left > 0; i--) {
    const slot = state.inventory[i];
    if (!slot || slot.id !== id) continue;
    const take = Math.min(slot.qty, left);
    slot.qty -= take;
    left -= take;
    if (slot.qty <= 0) state.inventory[i] = null;
  }
  if (left > 0) {
    const worn = ensureWorn(state);
    for (const s of WORN_SLOTS) {
      if (left <= 0) break;
      if (worn[s.id] === id) {
        worn[s.id] = null;
        left -= 1;
      }
    }
  }
  return true;
}

/** Keep pack entries packed below `limit` when capacity shrinks. */
function compactBelow(state, limit) {
  for (let i = limit; i < state.inventory.length; i++) {
    if (!state.inventory[i]) continue;
    const dst = freeSlotFor(state, state.inventory[i].id, limit);
    if (dst < 0) return false;
    state.inventory[dst] = state.inventory[i];
    state.inventory[i] = null;
  }
  return true;
}

/**
 * Put on a donnable item (the Hooded Cloak) from `packIndex`. It leaves the pack
 * and becomes part of you for good; there is no taking it off.
 */
export function donFromPack(state, packIndex) {
  const slot = state.inventory[packIndex];
  const item = slot && ITEMS[slot.id];
  if (!item?.don) return { ok: false, reason: 'You cannot put that on.' };
  if (state.cloak) return { ok: false, reason: 'You already wear a cloak.' };
  slot.qty -= 1;
  if (slot.qty <= 0) state.inventory[packIndex] = null;
  state.cloak = true;
  return { ok: true, donned: item.id };
}

/** Equip a wearable item from `packIndex`, swapping with any item already in that worn slot. */
export function equipFromPack(state, packIndex) {
  const slot = state.inventory[packIndex];
  const item = slot && ITEMS[slot.id];
  if (!item?.slot) return { ok: false, reason: 'You cannot wear that.' };

  const worn = ensureWorn(state);
  const slotKey = item.slot;
  const prev = worn[slotKey];

  if (slotKey === 'pack') {
    const newCap = Math.min(state.inventory.length, BASE_SLOTS + (item.slots || 0));
    const needed = prev ? usedSlots(state) : Math.max(0, usedSlots(state) - 1);
    if (needed > newCap) return { ok: false, reason: 'Make room in your pack before swapping to a smaller pack.' };
  }

  if (slot.qty > 1) {
    if (prev && !hasRoomFor(state, prev, 1)) return { ok: false, reason: 'Your pack is full.' };
    slot.qty -= 1;
    worn[slotKey] = slot.id;
    if (prev) addItem(state, prev, 1);
  } else {
    state.inventory[packIndex] = prev ? { id: prev, qty: 1 } : null;
    worn[slotKey] = slot.id;
  }

  if (slotKey === 'pack') compactBelow(state, capacity(state));
  return { ok: true, equipped: item.id, replaced: prev, slot: slotKey };
}

/** Take off the item in `slotKey` and return it to the pack. */
export function unequipSlot(state, slotKey) {
  const worn = ensureWorn(state);
  const id = worn[slotKey];
  if (!id) return { ok: false, reason: 'Nothing worn there.' };

  if (slotKey === 'pack') {
    if (usedSlots(state) + 1 > BASE_SLOTS) {
      return { ok: false, reason: 'Make room in your pack before taking that off.' };
    }
    compactBelow(state, BASE_SLOTS);
    const dst = freeSlotFor(state, id, BASE_SLOTS);
    if (dst < 0) return { ok: false, reason: 'Your pack is full.' };
    worn[slotKey] = null;
    state.inventory[dst] = { id, qty: 1 };
    return { ok: true, unequipped: id };
  }

  const dst = freeSlotFor(state, id);
  if (dst < 0) return { ok: false, reason: 'Your pack is full.' };
  worn[slotKey] = null;
  state.inventory[dst] = { id, qty: 1 };
  return { ok: true, unequipped: id };
}

/** Take off the item in `slotKey` and lay it in pack slot `to`, if that is empty. */
export function unequipTo(state, slotKey, to) {
  const had = state.inventory.slice();
  const res = unequipSlot(state, slotKey);
  if (!res.ok) return res;
  const at = state.inventory.findIndex((s, i) => s && !had[i] && s.id === res.unequipped);
  if (at >= 0 && !state.inventory[to] && to >= FOOD_SLOTS) moveSlot(state, at, to);
  return res;
}

/** Is there anywhere to put this at all? */
export function hasRoomFor(state, id, qty = 1) {
  const item = ITEMS[id];
  if (!item) return false;
  const stack = item.stack || 1;
  const allowed = new Set(slotOrder(state, id, capacity(state)));
  let room = 0;
  for (let i = 0; i < state.inventory.length; i++) {
    const slot = state.inventory[i];
    if (!slot) { if (allowed.has(i)) room += stack; }
    else if (slot.id === id) room += stack - slot.qty;
    if (room >= qty) return true;
  }
  return false;
}

export const usedSlots = state => state.inventory.filter(Boolean).length;
export const freeSlots = state => capacity(state) - usedSlots(state);

// ---------------------------------------------------------------- energy

/** What a roof adds to a night's rest. The best one you have is the one that counts. */
const ROOF_REST = { house: 8, hut: 6, cave: 4, tent_set: 2 };

/** Max energy when well rested. */
export function restedMaxEnergy(state) {
  let roof = 0;
  for (const b of state.built || []) if (isMine(state, b)) roof = Math.max(roof, ROOF_REST[b.item] || 0);
  return BASE_MAX_ENERGY + roof;
}

/** Max energy right now: staying up past midnight takes a share of it all the next day. */
export function maxEnergy(state) {
  const full = restedMaxEnergy(state);
  const level = fatigueOf(state);
  return level ? Math.round(full * (1 - FATIGUE[level].cut)) : full;
}

/** Total nourishment carried and not yet eaten. */
export function foodValue(state) {
  let total = 0;
  for (const slot of state.inventory) {
    const item = slot && ITEMS[slot.id];
    if (item?.food) total += item.food * slot.qty;
  }
  return total;
}

/**
 * Food to hand over, worth at least `need`: [{ id, qty }], or null if you have not got it.
 * The plainest first, and what you would sooner cook, sow or keep only if there is nothing else.
 */
export function foodToGive(state, need) {
  const piles = state.inventory.map((s, i) => ({ s, i })).filter(({ s }) => s && isFood(s.id))
    .sort((a, b) => eatRank(a.s.id) - eatRank(b.s.id) || b.i - a.i);
  const out = [];
  for (const { s } of piles) {
    if (need <= 0) break;
    const qty = Math.min(s.qty, Math.ceil(need / ITEMS[s.id].food));
    need -= qty * ITEMS[s.id].food;
    const have = out.find(x => x.id === s.id);
    if (have) have.qty += qty; else out.push({ id: s.id, qty });
  }
  return need > 0 ? null : out;
}

/** You eat once the tank drops below this share of its size... */
export const HUNGRY_AT = 0.4;
/** ...and what you are saving only below this. */
export const STARVING_AT = 0.15;

export const canEatMore = state => (state.eatenThisTurn || 0) < MAX_BITES_PER_TURN;

/**
 * The slot you would eat from next, or -1: the numbered slots in order, and then,
 * if it has come to that (`spent`), what you were saving, cheapest first.
 */
export function nextBite(state, spent = false) {
  const inv = state.inventory;
  for (let i = 0; i < FOOD_SLOTS; i++) if (inv[i] && isFood(inv[i].id)) return i;
  if (!spent) return -1;
  let best = -1;
  for (let i = FOOD_SLOTS; i < inv.length; i++) if (inv[i] && isFood(inv[i].id) && (best < 0 || eatRank(inv[i].id) < eatRank(inv[best].id))) best = i;
  return best;
}

// ------------------------------------------------------------- the day's dish
//
// Food feeds you by itself. A cooked dish does one thing more: the first one
// you eat in a day sets the day (DISHES). You have one when you wake: the first
// dish in the numbered slots. To save one, lay it with the rest of your pack.

/** The dish whose day this is, or null. */
export function dishToday(state) {
  const d = state.dish;
  return d && d.day === dayOf(state).day ? DISHES[d.id] : null;
}

/** The slot your next breakfast is in, or -1. */
export function nextDish(state) {
  for (let i = 0; i < FOOD_SLOTS; i++) if (ITEMS[state.inventory[i]?.id]?.dish) return i;
  return -1;
}

/** One bite from a slot. A first dish sets the day, and a good breakfast is never wasted: it can fill you past full. */
function eatAt(state, i) {
  const slot = state.inventory[i], { id } = slot, item = ITEMS[id], max = maxEnergy(state);
  slot.qty -= 1;
  if (slot.qty <= 0) state.inventory[i] = null;
  const sets = item.dish && !dishToday(state);
  state.energy = Math.min(sets ? max + item.food : Math.max(max, state.energy), state.energy + item.food);
  state.eatenThisTurn = (state.eatenThisTurn || 0) + 1;
  if (['meat', 'fish'].includes(id) && state.stats) state.stats.ateRaw = (state.stats.ateRaw || 0) + 1;
  if (sets) {
    state.dish = { id: item.dish, day: dayOf(state).day };
    const d = DISHES[item.dish];
    if (d.heal) state.hp = (state.hp || 0) + d.heal;      // gear.js holds it to the most you can have
  }
  tidyFood(state);
  return id;
}

/** On waking: a dish, if there is one in the numbered slots. Returns its id, or null. */
export function breakfast(state) {
  if (isFree(state) || dishToday(state)) return null;
  const i = nextDish(state);
  return i >= 0 ? eatAt(state, i) : null;
}

/**
 * Eat when you are getting low, from the numbered slots in order, at most
 * MAX_BITES_PER_TURN a turn. What you are saving is left alone until you are
 * nearly spent.
 * @returns {string[]} what was eaten
 */
export function topUp(state, force = false) {
  const max = maxEnergy(state);
  if (isFree(state)) { state.energy = max; return []; }
  const eaten = [];
  const target = force ? max : max * HUNGRY_AT;
  // One bite a turn: staying up too late drains you faster than eating fills you.
  while (canEatMore(state) && state.energy < target) {
    const i = nextBite(state, force || state.energy < max * STARVING_AT);
    if (i < 0) break;
    eaten.push(eatAt(state, i));
  }
  return eaten;
}

/** Kept for older callers: the tank after eating what fits. */
export function recomputeEnergy(state) {
  state.energy = Math.min(state.energy ?? 0, maxEnergy(state));
  topUp(state);
  return state.energy;
}

/** Can you afford this much work? Eats first if it has to (respecting turn bite limit). */
export function canSpend(state, n) {
  if (isFree(state) || n <= 0) return true;
  if (state.energy < n) topUp(state, true);
  return state.energy >= n;
}

/** Spend energy on work. Returns false (and spends nothing) if you cannot. */
export function spend(state, n) {
  if (isFree(state) || n <= 0) return true;
  if (!canSpend(state, n)) return false;
  state.energy -= n;
  topUp(state);
  return true;
}

/** Ordinary steps per point of energy spent walking (a road takes half the work, a wood more). */
export const STEPS_PER_ENERGY = 4;

/**
 * A step's worth of hunger.
 * @returns {{exhausted?:boolean}} what happened, for the UI to say.
 */
export function walkOneStep(state, { cartOnRoad = false, effort = 1 } = {}) {
  state.stepsWalked++;
  if (isFree(state)) return {};
  // The work of each step adds up; a whole point of it costs a point of energy.
  state.walkEffort = (state.walkEffort || 0) + (cartOnRoad ? effort / 2 : effort) / STEPS_PER_ENERGY;
  if (state.walkEffort < 1 - 1e-9) return {};
  state.walkEffort -= 1;
  if (state.energy > 0 || canSpend(state, 1)) {
    state.energy = Math.max(0, state.energy - 1);
    topUp(state);
    return { exhausted: state.energy <= 0 && foodValue(state) === 0 };
  }
  return { exhausted: true };
}
