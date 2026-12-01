// economy.js
// Villages: the favour that earns their trust, and the trade it opens.
//
// A village will not deal with a stranger. Each asks one small favour first,
// sized to where you are in the game, and once it is done the village trades,
// lets you work at its station, and tells you about the land around it. That is
// the whole of the quest system: one more gate among the others.
//
// Each village has a kind (farmers, smiths...) which decides what it sells cheap
// and which station it lends. Not every world has every kind.

import { Rng } from '../core/rng.js';
import { ITEM_BASE_PRICES, ITEMS, VILLAGE_KINDS, FAVOUR_POOL, VILLAGE_JOBS } from '../../data/game_data.js';
import { isBuilding, itemName, isFree, TURNS_PER_DAY } from './state.js';
import { worldClock } from './shared.js';
import { addItem, removeItem, hasItem, hasRoomFor, countItem, canPart, lentBy } from './inventory.js';
import { staffPrice } from './jobs.js';

export const villageKey = (q, r) => `${q},${r}`;

export const kindOf = feature => VILLAGE_KINDS[feature?.kind] || VILLAGE_KINDS.farmers;

/**
 * Gold a village pays for its favour: none. Its trust is the reward (its market,
 * its station, its map); early gold comes from selling and from work (jobs.js).
 */
export const FAVOUR_REWARD = 0;

/**
 * Fill in a village's prices and favour the first time it is visited. Prices are
 * seeded off its coordinates, so they are the same every time you come back.
 */
export function ensureVillage(state, village, q, r, worldSeed = '') {
  const key = villageKey(q, r);
  state.trust ||= {};
  if (!state.trust[key]) state.trust[key] = { done: false, favour: favourFor(state, key, worldSeed) };
  if (!state.prices[key]) {
    const rng = new Rng(`${worldSeed}:village:${key}`);
    const kind = kindOf(village);
    const extras = rng.shuffle(['berries', 'branch', 'stone', 'reed', 'hide', 'cord', 'meat', 'grain', 'herb', 'clay'])
      .filter(id => !kind.sells.includes(id)).slice(0, 3);
    const prices = {};
    for (const id of kind.sells) prices[id] = Math.max(1, Math.round(ITEM_BASE_PRICES[id] * rng.range(0.7, 0.95)));
    for (const id of extras) prices[id] = Math.max(1, Math.round(ITEM_BASE_PRICES[id] * rng.range(1.0, 1.3)));
    if (!prices.stone_knife) prices.stone_knife = Math.max(1, Math.round(ITEM_BASE_PRICES.stone_knife * rng.range(0.95, 1.15)));
    state.prices[key] = prices;
  }
  // Older saves: a village first visited before its kind sold something new
  // (the cloak) stocks it now, at its usual discount.
  const prices = state.prices[key];
  for (const id of kindOf(village).sells) {
    if (prices[id] == null && ITEM_BASE_PRICES[id] != null) {
      const rng = new Rng(`${worldSeed}:village:${key}:${id}`);
      prices[id] = Math.max(1, Math.round(ITEM_BASE_PRICES[id] * rng.range(0.7, 0.95)));
    }
  }
  return prices;
}

/**
 * What a village asks of a stranger: one thing from the pool, drawn by the
 * world and the village's place so it asks the same thing every visit. Before
 * any village trusts you, only the easy ones (no tool needed) are drawn.
 */
export function favourFor(state, key, worldSeed = '') {
  const trusted = Object.values(state.trust || {}).filter(t => t.done).length;
  const pool = trusted ? FAVOUR_POOL : FAVOUR_POOL.filter(f => f.easy);
  const pick = pool[Math.floor(new Rng(`${worldSeed}:favour:${key}`).next() * pool.length)];
  return { item: pick.item, qty: pick.qty, word: pick.word };
}

/** How the elder names what the village is short of. */
export const favourWord = favour => favour.word
  || FAVOUR_POOL.find(f => f.item === favour.item)?.word
  || itemName(favour.item).toLowerCase();

export const trustOf = (state, q, r) => state.trust?.[villageKey(q, r)] || null;
export const isTrusted = (state, q, r) => !!trustOf(state, q, r)?.done;

/** A village recently raided is shuttered until the next day. */
export const isRaided = (state, q, r) => (state.raidedUntil?.[villageKey(q, r)] ?? -1) > worldClock(state);

/** What crafting needs to know about a village you are standing at. */
export function villageContext(state, col) {
  if (!col) return null;
  return {
    name: col.feature.name,
    kind: col.feature.kind,
    station: kindOf(col.feature).station,
    trusted: isTrusted(state, col.q, col.r) && !isRaided(state, col.q, col.r),
  };
}

/** Hand over the favour. Returns what happened for the UI to say. */
export function giveFavour(state, col) {
  const t = trustOf(state, col.q, col.r);
  if (!t || t.done) return { ok: false, message: 'They already trust you.' };
  const { item, qty } = t.favour;
  if (!isFree(state) && countItem(state, item) < qty) {
    return { ok: false, message: "You don't have enough yet." };
  }
  if (!isFree(state)) removeItem(state, item, qty);
  t.done = true;
  if (FAVOUR_REWARD) state.gold += FAVOUR_REWARD;
  return { ok: true, message: `${col.feature.name} trusts you now. Their market and their ${itemName(kindOf(col.feature).station).toLowerCase()} are open to you.` };
}

export const stockOf = (state, q, r) => state.prices[villageKey(q, r)] || {};

/**
 * A stall holds only so much. The village's own plain goods (a farm's grain, a
 * mason's stone) never run out; its tools and gear, and whatever it buys in from
 * elsewhere, are a few of each, and gone when bought. Every moon the stall is
 * stocked again.
 */
export const RESTOCK_TURNS = 3 * TURNS_PER_DAY;
const PLAIN = new Set(['raw', 'material', 'food']);

/** How many of `id` a full stall holds: Infinity for the village's own plain goods. */
function fullStock(feature, id, rng) {
  const plain = PLAIN.has(ITEMS[id]?.kind);
  if (kindOf(feature).sells.includes(id)) return plain ? Infinity : 2;
  return plain ? rng.irange(3, 6) : 1;
}

/** This moon's stall, stocked afresh when a new moon has begun. */
function stall(state, col) {
  const key = villageKey(col.q, col.r);
  const moon = Math.floor(worldClock(state) / RESTOCK_TURNS);
  state.stock ||= {};
  let s = state.stock[key];
  if (!s || s.moon !== moon) {
    const rng = new Rng(`stock:${key}:${moon}`);
    s = state.stock[key] = { moon, left: {} };
    for (const id of Object.keys(stockOf(state, col.q, col.r))) {
      const n = fullStock(col.feature, id, rng);
      if (Number.isFinite(n)) s.left[id] = n;
    }
  }
  return s;
}

/** How many of `id` the stall has left: Infinity if it never runs out, 0 if it is not sold here. */
export function stockLeft(state, col, id) {
  if (stockOf(state, col.q, col.r)[id] == null) return 0;
  return stall(state, col).left[id] ?? Infinity;
}

/** Who a lent tool belongs to, as a master: "the carpenter". */
function lenderOf(state, id) {
  const j = state.jobs;
  const e = j?.errand?.lent?.includes(id) ? j.errand : (j?.owed || []).find(o => o.items?.includes(id));
  const master = e && VILLAGE_JOBS[e.kind]?.master;
  return master ? `the ${master}` : (lentBy(state, id) || 'a master');
}

/** What a village pays for something: half its worth, a third if they make it. */
export function sellPrice(feature, itemId) {
  const base = ITEM_BASE_PRICES[itemId] ?? 1;
  const theirs = kindOf(feature).sells.includes(itemId);
  return Math.max(1, Math.floor(base * (theirs ? 0.34 : 0.5)));
}

export function buy(state, col, itemId) {
  const { q, r } = col;
  if (!isTrusted(state, q, r)) return { ok: false, message: 'They will not trade with a stranger.' };
  if (isRaided(state, q, r)) return { ok: false, message: 'The stalls are wrecked. Come back tomorrow.' };
  const listed = stockOf(state, q, r)[itemId];
  if (listed == null) return { ok: false, message: 'They do not sell that.' };
  if (stockLeft(state, col, itemId) <= 0) return { ok: false, message: 'They have none left.' };
  // A Journeyman pays what the family pays for the village's own goods (jobs.js).
  const price = staffPrice(state, col, itemId, listed);
  const free = isFree(state);
  if (!free && state.gold < price) return { ok: false, message: "You can't afford that." };
  if (!hasRoomFor(state, itemId, 1)) return { ok: false, message: 'No room to carry it.' };
  if (!free) state.gold -= price;
  addItem(state, itemId, 1);
  const s = stall(state, col);
  if (s.left[itemId] != null) s.left[itemId] -= 1;
  return { ok: true, message: '', price };
}

export function sell(state, col, itemId) {
  const { q, r } = col;
  if (!isTrusted(state, q, r)) return { ok: false, message: 'They will not trade with a stranger.' };
  if (isRaided(state, q, r)) return { ok: false, message: 'The stalls are wrecked. Come back tomorrow.' };
  if (!hasItem(state, itemId, 1)) return { ok: false, message: `You have no ${itemName(itemId)}.` };
  if (isBuilding(itemId) || !ITEMS[itemId]) return { ok: false, message: 'That is not yours to sell.' };
  if (!canPart(state, itemId, 1)) return { ok: false, message: `That ${itemName(itemId).toLowerCase()} isn't yours to sell. It belongs to ${lenderOf(state, itemId)}.` };
  const price = sellPrice(col.feature, itemId);
  removeItem(state, itemId, 1);
  state.gold += price;
  // What they stock but can run out of, they put out on the stall again.
  const s = stall(state, col);
  if (s.left[itemId] != null) s.left[itemId] += 1;
  return { ok: true, message: '', price };
}
