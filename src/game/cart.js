// cart.js — a cart you can leave standing.
//
// It goes where there is ground to roll on: not up a ladder, and not in a boat. So a
// cliff or the river is where you leave it, with everything in it, and take what you
// can carry. What lies past the first rows of your pack is what is in the cart, and
// stays there. Left out at night it is worth a look to a thief (bandit.js).

import { neighbors, distance } from '../world/hexgrid.js';
import { isWater, TERRAIN } from '../world/tileset.js';
import { canStep } from '../world/pathfinding.js';
import { ITEMS, BASE_SLOTS, isFree, forgetBuilt, homes, moonOf, dayOf, MIDNIGHT, TURNS_PER_DAY } from './state.js';
import { countItem, ensureWorn, usedSlots, capacity, canPart, freeSlotFor, addItem, equipFromPack, FOOD_SLOTS } from './inventory.js';
import { place } from './build.js';
import { bandOfThieves, rifleStash, gone } from './bandit.js';
import { sheltered, campsLeft, TOWER_RANGE } from './raiders.js';
import { note, answer } from './journal.js';
import { TUNING as T } from './tuning.js';

/** Have you a cart with you, pulled or packed? */
export const hasCart = state => !isFree(state) && countItem(state, 'cart') > 0;

/** How you may walk just now (pathfinding.js). An older game may have left you afloat with one: you can still land. */
export function walkOptsOf(state, map, at) {
  const cart = hasCart(state), here = map.get(at.q, at.r);
  const afloat = here && isWater(here.terrain) && !map.bridgeAt(at.q, at.r);
  return { boat: countItem(state, 'boat') > 0 && (!cart || afloat), cart };
}

/** Somewhere flat to stand it: beside you, or failing that where you are. */
export function cartSpot(map, at) {
  const here = map.get(at.q, at.r);
  const round = neighbors(at.q, at.r).map(n => map.get(n.q, n.r)).filter(Boolean).sort((a, b) => Math.abs(a.h - here.h) - Math.abs(b.h - here.h));
  return [...round, here].find(c => c && TERRAIN[c.terrain]?.walk && !isWater(c.terrain) && c.terrain !== 'farm'
    && !c.feature && !map.bridgeAt(c.q, c.r) && Math.abs(c.h - here.h) <= 1 && (c === here || canStep(map, at, c, { cart: true }))) || null;
}

/** Could a thief go through a cart standing here? Not near a door of yours, a shrine, a tower or somebody on watch. */
export const cartExposed = (state, c) => !(state.units || []).some(u => u.kind === 'militia' && u.hp > 0 && distance(u.q, u.r, c.q, c.r) <= 3) && !homes(state).some(h => h.item !== 'tent_set' && distance(h.q, h.r, c.q, c.r) <= 3) && !sheltered(state, c)
  && !state.built.some(b => b.item === 'watchtower' && distance(b.q, b.r, c.q, c.r) <= TOWER_RANGE);

export function leaveCart(world, state, at) {
  if (!hasCart(state)) return { ok: false, message: "I don't have a cart with me." };
  const loan = canPart(state, 'cart', 1) ? null : (state.hired || []).find(h => h.id === 'cart' && !h.left);
  const col = cartSpot(world.map, at);
  if (!col) return { ok: false, message: "There's no flat, open ground here to leave a cart on." };
  const worn = ensureWorn(state), inv = state.inventory, size = ITEMS.cart.slots;
  const stash = new Array(size).fill(null);
  if (worn.pack === 'cart') {
    for (let i = 0; i < size; i++) { stash[i] = inv[BASE_SLOTS + i] || null; inv[BASE_SLOTS + i] = null; }
    worn.pack = null;
    // Your hands are free again for the basket, if you have one with you.
    const b = inv.findIndex(s => s?.id === 'basket');
    if (b >= 0) equipFromPack(state, b);
  } else inv[inv.findIndex(s => s?.id === 'cart')] = null;
  place(world.map, state, col, 'cart_set');
  col.feature.stash = stash;
  if (loan) loan.left = { q: col.q, r: col.r };
  note(state, 'cart', 'I left my cart here. I have to remember to come back for it.', { q: col.q, r: col.r });
  const night = moonOf(state).day, soon = T.banditNights[Math.min(night, T.banditNights.length - 1)] > 0;
  const warn = campsLeft(world.map).length && cartExposed(state, col) && stash.some(Boolean);
  return { ok: true, column: col, message: warn ? `I'll leave the cart here, with everything in it. ${soon ? 'If it stands out in the open tonight, a thief might go through it.' : "It should be safe for a night or two. After that there'll be thieves about."}` : "I'll leave the cart here and come back for it." };
}

/** Is this where a cart has to stay behind: the foot or the top of a ladder, or the water's edge with a boat? */
export const cartStops = (map, state, at) => hasCart(state) && (
  map.structures.some(s => s.type === 'ladder' && [s.from, s.to].some(e => e.q === at.q && e.r === at.r))
  || (countItem(state, 'boat') > 0 && neighbors(at.q, at.r).some(n => { const c = map.get(n.q, n.r); return c && isWater(c.terrain) && !map.bridgeAt(n.q, n.r); })));

/** The cart beside you, if there is one. */
export const cartNear = (map, at) => [at, ...neighbors(at.q, at.r)].map(c => map.get(c.q, c.r)).find(c => c?.feature?.item === 'cart_set') || null;

export function takeCart(world, state, at, col = cartNear(world.map, at)) {
  if (!col) return { ok: false, message: '' };
  const worn = ensureWorn(state), inv = state.inventory, stash = col.feature.stash || [], full = BASE_SLOTS + ITEMS.cart.slots;
  const over = usedSlots(state) + (worn.pack ? 1 : 0) + stash.filter(Boolean).length - full;
  if (over > 0) return { ok: false, message: `I have too much to fit in the cart. I'd have to put down ${over === 1 ? 'one thing' : `${over} things`} first.` };
  const old = worn.pack, mine = inv.slice(BASE_SLOTS).filter(Boolean);
  for (let i = BASE_SLOTS; i < inv.length; i++) inv[i] = null;
  worn.pack = 'cart';
  stash.forEach((s, i) => { inv[BASE_SLOTS + i] = s; });
  for (const s of [...mine, ...(old ? [{ id: old, qty: 1 }] : [])]) {
    let i = freeSlotFor(state, s.id, capacity(state));
    if (i < 0) i = inv.findIndex((x, j) => !x && j >= FOOD_SLOTS && j < capacity(state));
    if (i >= 0) inv[i] = s; else addItem(state, s.id, s.qty);
  }
  const robbed = col.feature.robbed;
  for (const h of state.hired || []) if (h.left?.q === col.q && h.left?.r === col.r) delete h.left;
  forgetBuilt(state, col.q, col.r);
  delete col.feature;
  answer(state, 'cart', robbed ? 'I got it back. Somebody had been through it.' : 'It was right where I left it.');
  return { ok: true, column: col, robbed, message: '' };
}

/** Midnight, and a cart standing out in the open with something in it. */
export function cartsAtNight(world, state, player, rng) {
  if (state.turn % TURNS_PER_DAY !== MIDNIGHT || isFree(state)) return;
  const about = bandOfThieves(world.map, state) * T.banditCart;
  if (!about) return;
  for (const b of state.built.filter(x => x.item === 'cart_set')) {
    const col = world.map.get(b.q, b.r);
    if (!col?.feature?.stash?.some(Boolean) || (world.party ? world.party.closest(b) : distance(b.q, b.r, player.q, player.r)) <= 2 || !cartExposed(state, b)) continue;
    if (rng.next() >= about) continue;
    const camp = campsLeft(world.map).sort((x, y) => distance(x.q, x.r, b.q, b.r) - distance(y.q, y.r, b.q, b.r))[0];
    const loot = camp && rifleStash(col.feature.stash);
    if (!loot) continue;
    // You find out when you next come to it.
    col.feature.robbed = { ...loot, camp: { q: camp.q, r: camp.r, name: camp.feature.name }, day: dayOf(state).day };
    gone(state, loot, { q: camp.q, r: camp.r, name: camp.feature.name }, { quiet: true });
  }
}
/** What a thief took out of it, told once. */
export function cartNews(col) { const r = col?.feature?.robbed; if (!r || r.told) return null; r.told = true; return r; }
