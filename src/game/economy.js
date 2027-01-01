// economy.js
// Villages: the favour that earns their trust, and everything it opens.
//
// A village will not deal with a stranger. Each asks one small favour first;
// once it is done they trade, let you use what stands there, hire out a tool by
// the day, and (some) teach a Way for coin. Each kind sells one thing found
// nowhere else in the world.
//
// Coin is the wall on this road. A village buys at half what a thing is worth, a
// third if it is their own trade, and only while its purse holds: the purse
// fills again each market day, every third one.

import { Rng } from '../core/rng.js';
import { ITEM_BASE_PRICES, ITEMS, VILLAGE_KINDS, FAVOUR_POOL, VILLAGE_JOBS, LESSON_PRICE, WAYS } from '../../data/game_data.js';
import { isBuilding, itemName, isFree, TURNS_PER_DAY, worldClock, dayOf, moonOf, forgetBuilt } from './state.js';
import { addDrop } from './drops.js';
import { addItem, removeItem, hasItem, hasRoomFor, countItem, canPart, lentBy, lentCount } from './inventory.js';
import { beTaught, knowsWay } from './ways.js';
import { maxHp } from './gear.js';
import { staffPrice } from './jobs.js';

export const villageKey = (q, r) => `${q},${r}`;

export const kindOf = feature => VILLAGE_KINDS[feature?.kind] || VILLAGE_KINDS.farmers;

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
    const extras = rng.shuffle(['berries', 'flint', 'stone', 'reed', 'hide', 'cord', 'meat', 'grain', 'herb', 'clay', 'log'])
      .filter(id => !kind.sells.includes(id)).slice(0, 3);
    const prices = {};
    for (const id of kind.sells) prices[id] = Math.max(1, Math.round(ITEM_BASE_PRICES[id] * rng.range(0.7, 0.95)));
    for (const id of extras) prices[id] = Math.max(1, Math.round(ITEM_BASE_PRICES[id] * rng.range(1.0, 1.3)));
    state.prices[key] = prices;
  }
  return state.prices[key];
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
  const kind = kindOf(col.feature);
  return {
    name: col.feature.name, kind: col.feature.kind, q: col.q, r: col.r,
    amenities: kind.amenities, fee: kind.fee || 0,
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
  return { ok: true, message: `${col.feature.name} trusts you now. You can trade there and use ${kindOf(col.feature).spot}.` };
}

export const stockOf = (state, q, r) => state.prices[villageKey(q, r)] || {};

/**
 * A stall holds only so much: a dozen of the village's own plain goods, a couple
 * of its tools, a few of whatever it buys in from elsewhere. Every third day is
 * market day: the stall is stocked again, and the purse is filled.
 */
export const RESTOCK_TURNS = 3 * TURNS_PER_DAY;
/** When the next market day is, in words: 'tomorrow', 'in 2 days'. */
export function marketDay(state) {
  const days = Math.ceil((RESTOCK_TURNS - (worldClock(state) % RESTOCK_TURNS)) / TURNS_PER_DAY);
  return days <= 1 ? 'tomorrow' : `in ${days} days`;
}
const PLAIN = new Set(['raw', 'material', 'food']);

/** How many of `id` a full stall holds. */
function fullStock(feature, id, rng) {
  const plain = PLAIN.has(ITEMS[id]?.kind);
  if (kindOf(feature).sells.includes(id)) return ITEMS[id]?.only ? (id === 'hen' ? 2 : id === 'lime' ? 6 : 1) : plain ? (ITEMS[id].dish || id === 'ingot' || id === 'ore' ? 4 : 12) : 2;
  return plain ? rng.irange(3, 6) : 1;
}

/** The stall as it stands, stocked afresh each market day. */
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
  if (!ITEM_BASE_PRICES[itemId]) return { ok: false, message: "They don't buy that here." };
  if (isBuilding(itemId) || !ITEMS[itemId]) return { ok: false, message: 'That is not yours to sell.' };
  if (!canPart(state, itemId, 1)) return { ok: false, message: `That ${itemName(itemId).toLowerCase()} isn't yours to sell. It belongs to ${lenderOf(state, itemId)}.` };
  const price = sellPrice(col.feature, itemId);
  const purse = purseOf(state, col);
  if (!isFree(state) && purse.left < price) return { ok: false, message: `They've run out of money until market day, ${marketDay(state)}.` };
  removeItem(state, itemId, 1);
  state.gold += price;
  purse.left -= price;
  // What they stock but can run out of, they put out on the stall again.
  const s = stall(state, col);
  if (s.left[itemId] != null) s.left[itemId] += 1;
  return { ok: true, message: '', price };
}

// ----------------------------------------------------------------- the purse

export const PURSE = 26;
export const PURSE_PER_MOON = 8;
/** What a village has left to spend before market day. */
export function purseOf(state, col) {
  const key = villageKey(col.q, col.r);
  const moon = Math.floor(worldClock(state) / RESTOCK_TURNS);
  state.purses ||= {};
  const p = state.purses[key];
  if (!p || p.moon !== moon) state.purses[key] = { moon, left: PURSE + PURSE_PER_MOON * Math.min(4, moon) };
  return state.purses[key];
}

// ------------------------------------------------------------ hired by the day

/** What a village hires out, with the price: [{ id, price, ok, reason }]. */
export function hireOffers(state, col) {
  const kind = kindOf(col.feature);
  return Object.entries(kind.hires || {}).map(([id, price]) => {
    const barred = (state.hireBarred || {})[villageKey(col.q, col.r)] > worldClock(state);
    const have = (state.hired || []).some(h => h.id === id);
    const reason = barred ? "You brought the last one back late, so they won't hire you another yet." : have ? "You've already got one." : !isFree(state) && state.gold < price ? "You can't afford that." : '';
    return { id, price, ok: !reason, reason };
  });
}

/** Take a tool until this time tomorrow. */
export function hire(state, col, id) {
  if (!isTrusted(state, col.q, col.r) || isRaided(state, col.q, col.r)) return { ok: false, message: 'Not today.' };
  const offer = hireOffers(state, col).find(o => o.id === id);
  if (!offer?.ok) return { ok: false, message: offer?.reason || "They don't hire that out." };
  if (!hasRoomFor(state, id, 1)) return { ok: false, message: 'No room to carry it.' };
  if (!isFree(state)) state.gold -= offer.price;
  addItem(state, id, 1);
  (state.hired ||= []).push({ id, village: villageKey(col.q, col.r), name: col.feature.name, due: worldClock(state) + TURNS_PER_DAY + 6, price: offer.price });
  return { ok: true, message: `The ${itemName(id).toLowerCase()} is yours until tomorrow evening.` };
}

/** Bring back what you hired here. A late one costs another day. */
export function returnHired(state, col) {
  const key = villageKey(col.q, col.r);
  const mine = (state.hired || []).filter(h => h.village === key);
  if (!mine.length) return { ok: false, message: '' };
  if (mine.every(h => h.left)) return { ok: false, message: `The ${itemName(mine[0].id).toLowerCase()} is still standing where you left it. Fetch it first.` };
  let late = 0;
  for (const h of mine.filter(x => !x.left)) {
    state.hired = state.hired.filter(x => x !== h);
    removeItem(state, h.id, 1);
    if (worldClock(state) > h.due) late += Math.min(state.gold, h.price);
  }
  state.gold -= late;
  return { ok: true, returned: mine.filter(h => !h.left).map(h => h.id), late, message: late ? `It's a day late, so that's another ${late} coin.` : 'They look it over and take it back.' };
}
export const hiredFrom = (state, col) => (state.hired || []).filter(h => h.village === villageKey(col.q, col.r));

/** Two days past the time, they come and get it, and will not hire to you for a while. */
export function checkHired(state, map = null) {
  const gone = [];
  for (const h of [...(state.hired || [])]) {
    if (worldClock(state) <= h.due + 2 * TURNS_PER_DAY) continue;
    state.hired = state.hired.filter(x => x !== h);
    const left = h.left && map?.get(h.left.q, h.left.r);
    if (left?.feature?.item === 'cart_set') {
      // They tip out what was in it, and wheel it home.
      addDrop(state, left.q, left.r, { items: left.feature.stash.filter(Boolean) });
      forgetBuilt(state, left.q, left.r);
      delete left.feature;
    } else if (countItem(state, h.id)) removeItem(state, h.id, 1);
    (state.hireBarred ||= {})[h.village] = worldClock(state) + 6 * TURNS_PER_DAY;
    gone.push(h);
  }
  return gone;
}

// --------------------------------------------------- lessons, healing, the ferry

/** The Way a village teaches, if any and if you do not know it. */
export function lessonOffer(state, col) {
  const id = kindOf(col.feature).teaches;
  if (!id || knowsWay(state, id)) return null;
  return { id, way: WAYS[id], price: LESSON_PRICE, ok: isFree(state) || state.gold >= LESSON_PRICE };
}
export function takeLesson(state, col) {
  const o = lessonOffer(state, col);
  if (!o || !isTrusted(state, col.q, col.r) || isRaided(state, col.q, col.r)) return { ok: false, message: 'Not today.' };
  if (!o.ok) return { ok: false, message: "You can't afford that." };
  if (!isFree(state)) state.gold -= o.price;
  beTaught(state, o.id);
  return { ok: true, way: o.way, message: `They've shown me how to make ${o.way.name}. ${o.way.line}` };
}

export function healOffer(state, col) {
  const price = kindOf(col.feature).heals;
  return price && state.hp < maxHp(state) ? { price, ok: isFree(state) || state.gold >= price } : null;
}
export function beHealed(state, col) {
  const o = healOffer(state, col);
  if (!o || !isTrusted(state, col.q, col.r)) return { ok: false, message: '' };
  if (!o.ok) return { ok: false, message: "You can't afford that." };
  if (!isFree(state)) state.gold -= o.price;
  state.hp = maxHp(state);
  return { ok: true, message: 'They cleaned me up and bandaged me. I feel so much better.' };
}

/** Coin for the crossing, where the fishers have a boat out. */
export const ferryPrice = col => kindOf(col.feature).ferry || 0;

/** Villages near enough their fire to be asked, that know you. */
export const trustingVillages = (map, state) => [...map].filter(c => c.feature?.type === 'village' && isTrusted(state, c.q, c.r) && !isRaided(state, c.q, c.r));
export { dayOf, moonOf, lentCount, hasItem };
