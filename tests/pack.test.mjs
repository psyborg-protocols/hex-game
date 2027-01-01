// pack.test.mjs — the pack's four food slots, and dropping or tossing what you carry.

import { test, eq, ok, run } from './_harness.mjs';
import { createState } from '../src/game/state.js';
import {
  addItem, countItem, capacity, hasRoomFor, FOOD_SLOTS, isFood, ensurePackLayout, takeFromPack,
  takeFromWorn, equipFromPack, unequipSlot, freeSlotFor, moveSlot, topUp, breakfast,
} from '../src/game/inventory.js';

const empty = () => { const s = createState(); s.inventory.fill(null); return s; };

const ids = (s, n = FOOD_SLOTS) => s.inventory.slice(0, n).map(x => x?.id || null);

test('food you could eat as it is goes in the numbered slots, cheapest first; the rest goes in the main pack', () => {
  const s = empty();
  addItem(s, 'stone', 3);
  addItem(s, 'stew', 1);
  addItem(s, 'berries', 4);
  addItem(s, 'bread', 1);
  addItem(s, 'salve', 1);
  addItem(s, 'meat', 2);
  eq(ids(s), ['berries', 'bread', 'stew', null]);
  eq(s.inventory.slice(FOOD_SLOTS, FOOD_SLOTS + 3).map(x => x?.id), ['stone', 'salve', 'meat'], 'salve is not eaten, and raw meat is saved for the fire');
  ok(!isFood('stone') && !isFood('salve') && isFood('bread') && isFood('grain'));
});

test('food spills into the main pack; nothing else goes in a food slot', () => {
  const s = empty();
  for (const id of ['berries', 'bread', 'meal', 'egg']) addItem(s, id, 1);
  addItem(s, 'stew', 1);
  ok(s.inventory.slice(0, FOOD_SLOTS).every(Boolean), 'four food slots full');
  eq(s.inventory[FOOD_SLOTS]?.id, 'stew', 'a fifth food spills into the main pack');
  // Fill the main pack with stone: no room for a log, even with food slots empty.
  const t = empty();
  for (let i = FOOD_SLOTS; i < capacity(t); i++) t.inventory[i] = { id: 'stone', qty: 30 };
  ok(!hasRoomFor(t, 'log', 1), 'no room for a log in the food slots');
  eq(addItem(t, 'log', 1), 0);
  ok(hasRoomFor(t, 'berries', 1) && hasRoomFor(t, 'meat', 1), 'but berries fit, and so does meat if it must');
  eq(addItem(t, 'meat', 1), 1);
  eq(capacity(t) - FOOD_SLOTS, 12, 'twelve main slots out of sixteen');
});

test('you eat from slot 1, then 2, 3 and 4, whatever you put there', () => {
  const s = empty();
  addItem(s, 'berries', 1); addItem(s, 'meal', 1); addItem(s, 'meat', 2);
  const at = s.inventory.findIndex(x => x?.id === 'meat');
  ok(moveSlot(s, at, 0).ok, 'raw meat first, if that is what you want');
  eq(ids(s).filter(Boolean).length, 2, 'and what was there has changed places with it');
  eq(ids(s)[0], 'meat');
  const ate = [];
  for (let i = 0; i < 3; i++) { s.energy = 5; s.eatenThisTurn = 0; ate.push(...topUp(s)); }
  eq(ate, ['meat', 'meat', 'meal']);
  ok(countItem(s, 'berries') === 1, 'the berries went to the main pack, and are being saved');
  s.energy = 5; s.eatenThisTurn = 0;
  eq(topUp(s), [], 'not yet');
  s.energy = 1; s.eatenThisTurn = 0;
  eq(topUp(s), ['berries'], 'but nobody starves with food in the pack');
});

test('a slot you have put something in is kept for it', () => {
  const s = empty();
  addItem(s, 'berries', 1); addItem(s, 'bread', 1);
  ok(moveSlot(s, 0, 1).ok);
  eq(ids(s), ['bread', 'berries', null, null]);
  addItem(s, 'meal', 1); addItem(s, 'egg', 1);
  eq(ids(s), ['bread', 'berries', 'meal', 'egg'], 'the ones you have not arranged sort themselves');
  s.energy = 5; s.eatenThisTurn = 0;
  eq(topUp(s), ['bread']);
  addItem(s, 'stew', 1);
  eq(ids(s)[0], null, 'nothing else takes the place while there is room for it');
  addItem(s, 'bread', 2);
  eq(ids(s)[0], 'bread', 'more of the same goes back there');
});

test('moving: into a gap, onto the same, changing places, and never a stone among the food', () => {
  const s = empty();
  addItem(s, 'stone', 30); addItem(s, 'stone', 5); addItem(s, 'log', 2); addItem(s, 'berries', 2);
  ok(!moveSlot(s, 4, 1).ok, 'a stone');
  ok(!moveSlot(s, 0, 4).ok, 'or changing places with one');
  ok(moveSlot(s, 6, 9).ok && s.inventory[9].id === 'log' && !s.inventory[6]);
  ok(moveSlot(s, 5, 4).ok, 'a full stack and a part of one change places');
  eq(countItem(s, 'stone'), 35);
  ok(moveSlot(s, 9, 4).ok && s.inventory[4].id === 'log' && s.inventory[9].id === 'stone');
  ok(!moveSlot(s, 4, capacity(s)).ok, 'not past the end of the pack');
});

test('breakfast is the first dish in the numbered slots; one laid in the main pack is saved', () => {
  const s = empty();
  addItem(s, 'bread', 1); addItem(s, 'stew', 1);
  ok(moveSlot(s, 0, 8).ok);
  eq(breakfast(s), 'stew');
  s.dish = null;
  eq(breakfast(s), null, 'the bread is for another day');
  eq(countItem(s, 'bread'), 1);
});

test('an old pack is sorted into the new layout, nothing lost', () => {
  const s = empty();
  delete s.foodPlan;
  // Sixteen slots of an old save: tools and stone in the first four.
  const old = ['stone_axe', 'stone', 'meat', 'berries', 'reed', 'bread', 'flint', 'clay',
    'cord', 'plank', 'branch', 'hide', 'log', 'grain', 'fish', 'salve'];
  old.forEach((id, i) => { s.inventory[i] = { id, qty: 1 }; });
  ok(ensurePackLayout(s));
  ok(s.inventory.slice(0, FOOD_SLOTS).every(x => !x || isFood(x.id)), 'only food up front');
  for (const id of old) eq(countItem(s, id), 1, `${id} kept`);
  eq(ensurePackLayout(s), false, 'sorting twice changes nothing');
});

test('unequipping lands in the main pack', () => {
  const s = empty();
  s.worn.hand = 'stone_axe';
  ok(unequipSlot(s, 'hand').ok);
  ok(s.inventory.findIndex(x => x?.id === 'stone_axe') >= FOOD_SLOTS);
  eq(freeSlotFor(s, 'berries'), 0);
});

test('drop and toss take from a slot; a pack can come off to be dropped', () => {
  const s = empty();
  addItem(s, 'berries', 5);
  const one = takeFromPack(s, 0, 1);
  eq(one, { ok: true, id: 'berries', qty: 1 });
  eq(countItem(s, 'berries'), 4);
  const all = takeFromPack(s, 0);
  eq(all.qty, 4);
  eq(s.inventory[0], null);
  s.worn.pack = 'basket';
  const off = takeFromWorn(s, 'pack');
  ok(off.ok);
  eq(s.worn.pack, null);
});

test('what a master lent you cannot be dropped or tossed', () => {
  const s = empty();
  addItem(s, 'pickaxe', 1);
  s.jobs = { errand: { name: 'Ashford', lent: ['pickaxe'], bring: { stone: 8 } }, owed: [], places: {}, gifts: {} };
  const where = s.inventory.findIndex(x => x?.id === 'pickaxe');
  if (where >= 0) eq(takeFromPack(s, where).ok, false);
  else eq(takeFromWorn(s, 'hand').ok, false, 'worn straight away, and held back there too');
});

run('pack');
