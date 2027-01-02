// panels/inventory.js — the pack, docked at the bottom right.
//
// Not a screen you stop to look at: a frame that stays open while you play,
// the way an old adventure game keeps your satchel in the corner. What you wear
// is a strip across the top, what you carry is a grid four wide, and food is
// the bottom row, eaten from on its own as you work.
//
// It shows rather than tells. There are no headings and no stats (the corner of
// the screen has those): point at a thing for its name and what the Wanderer
// makes of it; click to put it on; drag it to put it somewhere else; right-click
// (or hold) for the rest, moving it included.
//
// The bottom row is numbered: you eat from 1, then 2, 3 and 4. In the save those
// are state.inventory[0..3] (inventory.js).

import { ITEMS, WORN_SLOTS } from '../../game/state.js';
import { DISHES } from '../../../data/game_data.js';
import {
  capacity, ensureWorn, equipFromPack, unequipSlot, unequipTo, donFromPack, FOOD_SLOTS, lentBy,
  moveSlot, eatFirst, freeFoodSlot, foodPlan, isFood, nextBite, dishToday,
} from '../../game/inventory.js';
import { escapeHtml } from '../ui.js';
import { draggable } from './pack_drag.js';
import { itemWords } from '../../game/item_words.js';
import { isDull, KNIFE } from '../../game/ways.js';
import { sellPrice } from '../../game/economy.js';

const SLOT_LABELS = Object.fromEntries(WORN_SLOTS.map(s => [s.id, s.label]));

/** A faint picture in an empty worn slot, of the kind of thing that goes there. */
const WORN_HINT = {
  hand: 'stone_axe', offhand: 'shield', body: 'hide_armor', feet: 'boots', pack: 'basket',
};

const img = (src, cls = 'px') => `<img class="${cls}" src="${src}" alt="" draggable="false">`;
const itemImg = id => img(ITEMS[id]?.icon || 'icons/stone.svg');

/** What a thing does, as icons with a number: the numbers, on request. */
function statsOf(item) {
  const s = [];
  const stat = (src, v) => `<span class="tip-stat">${img(src)}${v}</span>`;
  const w = item.weapon;
  if (item.food) s.push(stat('icons/hud/energy.svg', `+${item.food}`));
  if (item.heal) s.push(stat('icons/hud/heart.svg', `+${item.heal}`));
  if (w) s.push(stat('icons/sword.svg', `${w.dmg}${w.open ? `, ${w.open} after a miss` : ''}${w.ranged ? `, ${w.ranged[0]} to ${w.ranged[1]} hexes` : w.reach ? `, reaches ${w.reach}` : ''}`));
  if (item.armor) s.push(stat('icons/hide_armor.svg', `\u2212${item.armor}`));
  if (item.moveBonus) s.push(stat('icons/boots.svg', `+${item.moveBonus}`));
  if (item.slots) s.push(stat('icons/basket.svg', `+${item.slots}`));
  return s.join('');
}

/** Where a piece of food stands in the order it is eaten. */
function eatenWhen(state, i) {
  if (i >= FOOD_SLOTS) return 'Saved. You only eat this if the numbered slots are empty and you are almost worn out.';
  const before = state.inventory.slice(0, i).filter(Boolean).length;
  return before ? `You eat this after slot ${i === 1 ? '1' : `1 to ${i}`}.` : 'You eat this first.';
}

/** The tooltip for one thing: its name, its numbers, and the Wanderer's line. */
function tipFor(state, id, i = -1) {
  const item = ITEMS[id];
  if (!item) return '';
  const lender = lentBy(state, id);
  const dish = item.dish && (dishToday(state) ? '' : `If it is the first dish of the day, ${DISHES[item.dish].does}.`);
  return `<b>${escapeHtml(item.name)}</b>
    ${statsOf(item) ? `<div class="tip-stats">${statsOf(item)}</div>` : ''}
    <p>${escapeHtml(itemWords(state, id))}</p>
    ${dish ? `<p class="tip-dish">${escapeHtml(dish)}</p>` : ''}
    ${i >= 0 && isFood(id) ? `<p class="tip-note">${eatenWhen(state, i)}</p>` : ''}
    ${lender ? `<p class="tip-lent">Lent by ${escapeHtml(lender)}</p>` : ''}`;
}

/** And for a numbered slot with nothing in it. */
function emptyFoodTip(state, i) {
  const kept = foodPlan(state)[i];
  return `<b>Food slot ${i + 1}</b>
    <p class="tip-note">You eat from slot 1 first, then 2, 3 and 4. Drag food here to choose the order. Food anywhere else in the pack is saved for later.</p>
    ${kept ? `<p class="tip-dish">Kept for ${escapeHtml(ITEMS[kept].name.toLowerCase())}: the next one you get goes here. ${isTouch() ? 'Tap' : 'Click'} to let anything go here.</p>` : ''}`;
}
const isTouch = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** Carry out a move, and say why not if it cannot be. */
function moved(game, res) {
  if (!res.ok && res.reason) game.ui.notify(res.reason, 3200, 'bad');
  if (res.ok) game.syncPlayerGear?.();
  game.ui.refreshPack(true);
}

/** Wait for the next well that is tapped, and put it there: the way to move a thing without dragging it. */
function beginMove(game, from) {
  game.ui.movingFrom = from;
  game.ui.refreshPack(true);
}

/** Put the cloak on for good. */
function donCloak(game, idx) {
  const res = donFromPack(game.state, idx);
  if (!res.ok) return game.ui.notify(res.reason, 3200, 'bad');
  game.syncPlayerGear?.();
  game.ui.notify("You pull on the hooded cloak. It is yours now, and the night chill can't reach you.");
  game.ui.refreshPack(true);
}

/** The menu for a pack slot: drop on the ground, or toss for good. */
function packMenu(game, idx, x, y) {
  const slot = game.state.inventory[idx];
  if (!slot) return;
  const item = ITEMS[slot.id];
  const name = item?.name || slot.id;
  const lender = lentBy(game.state, slot.id);
  const arrange = [
    ...(slot.id === 'salve' && game.state.hp < maxHp(game.state) ? [{ label: 'Put it on', run: () => { game.doSalve(); game.ui.refreshPack(true); } }] : []),
    ...(isFood(slot.id) && idx !== 0 ? [{ label: 'Eat this first', run: () => moved(game, eatFirst(game.state, idx)) }] : []),
    { label: 'Move', run: () => beginMove(game, { slot: idx }) },
  ];
  if (lender) {
    game.ui.showMenu(x, y, [...arrange, { label: `Lent by ${lender}: return it`, disabled: true }]);
    return;
  }
  const many = slot.qty > 1;
  const precious = ['tool', 'gear'].includes(item?.kind);
  const toss = qty => (precious
    ? () => game.ui.showMenu(x, y, [
      { label: `Toss the ${name} for good`, bad: true, run: () => game.doTossFromPack(idx, qty) },
      { label: 'Keep it' },
    ])
    : () => game.doTossFromPack(idx, qty));
  game.ui.showMenu(x, y, [
    ...arrange,
    ...(slot.id === 'cart' ? [{ label: 'Leave the Cart here', run: () => game.doLeaveCart() }] : []),
    { label: many ? `Drop one ${name}` : `Drop ${name}`, run: () => game.doDropFromPack(idx, 1) },
    ...(many ? [{ label: `Drop all ${slot.qty}`, run: () => game.doDropFromPack(idx, slot.qty) }] : []),
    { label: many ? 'Toss one' : `Toss ${name}`, bad: true, run: toss(1) },
    ...(many ? [{ label: `Toss all ${slot.qty}`, bad: true, run: toss(slot.qty) }] : []),
  ]);
}

/** The menu for worn gear: take it off, or drop it. */
function wornMenu(game, slotKey, x, y) {
  const id = ensureWorn(game.state)[slotKey];
  if (!id) return;
  const lender = lentBy(game.state, id);
  game.ui.showMenu(x, y, [
    ...(id === 'cart' ? [{ label: 'Leave the Cart here', run: () => game.doLeaveCart() }] : []),
    { label: 'Take off', run: () => unequip(game, slotKey) },
    lender
      ? { label: `Lent by ${lender}: return it`, disabled: true }
      : { label: `Drop ${ITEMS[id]?.name || id}`, run: () => game.doDropWorn(slotKey) },
  ]);
}

function unequip(game, slotKey, to = null) {
  const res = to == null ? unequipSlot(game.state, slotKey) : unequipTo(game.state, slotKey, to);
  if (!res.ok) return game.ui.notify(res.reason, 3200, 'bad');
  game.syncPlayerGear?.();
  game.ui.refreshPack(true);
}

/** Right-click, or hold on a touch screen, opens `open(x, y)`. */
function onMenu(el, open) {
  el.addEventListener('contextmenu', e => { e.preventDefault(); open(e.clientX, e.clientY); });
  let hold = null, x0 = 0, y0 = 0;
  el.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return;
    x0 = e.clientX; y0 = e.clientY;
    hold = setTimeout(() => { hold = 'fired'; open(e.clientX, e.clientY); }, 520);
  });
  const cancel = () => { if (hold && hold !== 'fired') clearTimeout(hold); };
  el.addEventListener('pointerup', cancel);
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('pointerleave', cancel);
  // Once it has moved it is being dragged, and there is no menu to open.
  el.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 8) cancel(); });
  el.addEventListener('click', e => {
    if (hold === 'fired') { e.stopImmediatePropagation(); e.preventDefault(); }
    hold = null;
  }, true);
}

/** What the pack looks like now, so it is only drawn again when that changes. */
export function packSignature(state) {
  return JSON.stringify([state.gold, state.foodPlan, state.inventory, ensureWorn(state), capacity(state), state.cloak ? 1 : 0, state.jobs?.errand?.lent]);
}

const nameAt = (state, at) => (ITEMS[at.worn ? ensureWorn(state)[at.worn] : state.inventory[at.slot]?.id]?.name || '').toLowerCase();

/** May what is at `from` go to `to`? Each is {slot: i} or {worn: key}. */
function canGo(state, from, to) {
  const id = from.worn ? ensureWorn(state)[from.worn] : state.inventory[from.slot]?.id;
  if (!id) return false;
  if (to.worn) return !from.worn && ITEMS[id].slot === to.worn;
  const there = state.inventory[to.slot]?.id, row = i => i < FOOD_SLOTS;
  if (to.slot >= capacity(state)) return false;
  if (from.worn) return !there && !row(to.slot);
  return from.slot !== to.slot && !(row(to.slot) && !isFood(id)) && !(row(from.slot) && there && there !== id && !isFood(there));
}

/** And then it does. */
function go(game, from, to) {
  const { state } = game;
  game.ui.movingFrom = null;
  if (!canGo(state, from, to)) return game.ui.refreshPack(true);
  if (from.worn) return unequip(game, from.worn, to.slot);
  return moved(game, to.worn ? equipFromPack(state, from.slot) : moveSlot(state, from.slot, to.slot));
}

export const packDock = {
  // At a market the pack shows prices, so it redraws when you start or stop selling.
  signature: (state, game) => packSignature(state) + (game?.ui.sellingAt ? `@${game.ui.sellingAt.q},${game.ui.sellingAt.r}` : '') + (dishToday(state) ? '*' : ''),

  render(game) {
    const { state } = game;
    const worn = ensureWorn(state);
    const cap = capacity(state);
    const market = game.ui.sellingAt;
    const moving = game.ui.movingFrom, next = nextBite(state);
    const takes = i => !!moving && canGo(state, moving, { slot: i }) ? ' takes' : '';

    const wornRow = WORN_SLOTS.map(s => {
      const id = worn[s.id];
      return id
        ? `<button type="button" class="well worn${moving && canGo(state, moving, { worn: s.id }) ? ' takes' : ''}${id === KNIFE && isDull(state) ? ' dull' : ''}" data-worn-slot="${s.id}" data-item="${id}" aria-label="${escapeHtml(ITEMS[id]?.name || id)}, worn">${itemImg(id)}</button>`
        : `<div class="well worn empty${moving && canGo(state, moving, { worn: s.id }) ? ' takes' : ''}" data-empty-worn="${s.id}" title="${escapeHtml(SLOT_LABELS[s.id])}">${img(ITEMS[WORN_HINT[s.id]]?.icon, 'px hint')}</div>`;
    }).join('');

    const well = i => {
      const slot = state.inventory[i];
      const row = i < FOOD_SLOTS, kept = row && foodPlan(state)[i];
      const food = `${row ? ' food' : ''}${i === next ? ' next' : ''}`;
      const num = row ? `<span class="num">${i + 1}</span>` : '';
      if (!slot) {
        return `<div class="well empty${food}${takes(i)}" data-empty="${i}"${row ? ` tabindex="0" role="button" aria-label="Food slot ${i + 1}, empty"` : ''}>${row ? img(ITEMS[kept]?.icon || 'icons/berries.svg', `px hint${kept ? ' kept' : ''}`) : ''}${num}</div>`;
      }
      const lent = lentBy(state, slot.id);
      // At a market, what each thing fetches, on a tag in its corner.
      const price = market && !lent ? sellPrice(market.feature, slot.id) : 0;
      const held = moving?.slot === i ? ' lifted' : '';
      return `<button type="button" class="well${food}${takes(i)}${held}${lent ? ' lent' : ''}${slot.id === KNIFE && isDull(state) ? ' dull' : ''}${i >= cap ? ' over' : ''}${market ? ' selling' : ''}" data-pack-index="${i}" data-item="${slot.id}" aria-label="${escapeHtml(ITEMS[slot.id]?.name || slot.id)}${slot.qty > 1 ? `, ${slot.qty}` : ''}${row ? `, food slot ${i + 1}` : ''}">
        ${itemImg(slot.id)}${slot.qty > 1 ? `<span class="qty">${slot.qty}</span>` : ''}${num}${price ? `<span class="sell-tag">${price}</span>` : ''}</button>`;
    };

    // The main pack in rows of four, then the food row at the bottom.
    const lastUsed = state.inventory.reduce((n, s, i) => (s ? i + 1 : n), 0);
    const end = Math.max(cap, lastUsed);
    const main = [];
    for (let i = FOOD_SLOTS; i < end; i++) main.push(well(i));
    while (main.length % 4) main.push('<div class="well void"></div>');
    const food = Array.from({ length: FOOD_SLOTS }, (_, i) => well(i)).join('');

    return `<div class="pack-frame">
        <div class="pack-purse" aria-label="${state.gold || 0} gold">${img('icons/gold.svg')}<b>${state.gold || 0}</b></div>
        <div class="pack-worn">${wornRow}</div>
        <div class="pack-grid">${main.join('')}</div>
        <div class="pack-food">${food}</div>
        ${moving ? `<p class="pack-moving">Where should the ${escapeHtml(nameAt(state, moving))} go?</p>` : ''}
        ${state.cloak ? `<div class="pack-cloak" title="Your hooded cloak keeps you warm when you sleep outside.">${img(ITEMS.cloak?.icon)}</div>` : ''}
      </div>`;
  },

  bind(game, el) {
    const tip = game.ui.packTip;
    const show = (target, html) => {
      if (game.ui.dragging) return;
      tip.innerHTML = html;
      tip.hidden = false;
      const r = target.getBoundingClientRect();
      const t = tip.getBoundingClientRect();
      // To the left of the pack, level with the slot; above it on a narrow screen.
      let x = r.left - t.width - 10;
      let y = r.top + r.height / 2 - t.height / 2;
      if (x < 8) { x = Math.max(8, Math.min(innerWidth - t.width - 8, r.left + r.width / 2 - t.width / 2)); y = r.top - t.height - 8; }
      tip.style.left = `${Math.round(x)}px`;
      tip.style.top = `${Math.round(Math.max(8, y))}px`;
    };
    const hide = () => { tip.hidden = true; };

    const point = (b, html) => {
      b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(b, html()); });
      b.addEventListener('pointerleave', hide);
      b.addEventListener('focus', () => show(b, html()));
      b.addEventListener('blur', hide);
    };
    const place = w => (w.dataset.packIndex != null ? { slot: +w.dataset.packIndex } : w.dataset.empty != null ? { slot: +w.dataset.empty }
      : w.dataset.wornSlot ? { worn: w.dataset.wornSlot } : w.dataset.emptyWorn ? { worn: w.dataset.emptyWorn } : null);

    // A thing chosen with Move goes to the next well you press, or back if that is no place for it.
    const moving = game.ui.movingFrom;
    if (moving) {
      for (const w of el.querySelectorAll('.well')) {
        w.addEventListener('click', e => { e.stopImmediatePropagation(); hide(); const to = place(w); if (to) go(game, moving, to); else { game.ui.movingFrom = null; game.ui.refreshPack(true); } }, true);
      }
      return;
    }

    for (const b of el.querySelectorAll('[data-item]')) {
      const from = place(b);
      point(b, () => tipFor(game.state, b.dataset.item, from.slot ?? -1));
      draggable(game.ui, el, b, {
        picture: itemImg(b.dataset.item),
        can: w => { const to = place(w); return !!to && canGo(game.state, from, to); },
        drop: w => go(game, from, place(w)),
        start: hide,
      });
    }
    for (const b of el.querySelectorAll('.well.empty.food')) {
      const i = +b.dataset.empty;
      point(b, () => emptyFoodTip(game.state, i));
      b.addEventListener('click', () => {
        if (foodPlan(game.state)[i]) { freeFoodSlot(game.state, i); game.ui.refreshPack(true); }
        const now = el.querySelector(`[data-empty="${i}"]`);
        if (now) show(now, emptyFoodTip(game.state, i));
      });
    }

    for (const b of el.querySelectorAll('[data-pack-index]')) {
      const idx = Number(b.dataset.packIndex);
      onMenu(b, (x, y) => { hide(); packMenu(game, idx, x, y); });
      b.addEventListener('click', () => {
        const slot = game.state.inventory[idx];
        if (!slot) return;
        // At a market, a click sells one.
        const market = game.ui.sellingAt;
        if (market) { hide(); game.doSell(market, slot.id); return; }
        const item = ITEMS[slot.id];
        if (item?.don) { hide(); donCloak(game, idx); return; }
        if (item?.slot) { hide(); moved(game, equipFromPack(game.state, idx)); return; }
        if (item?.placeable) { hide(); game.ui.togglePack(false); game.beginPitch(); return; }
        // Nothing to put on: a tap says what it is.
        if (game.ui.touch) show(b, tipFor(game.state, slot.id, idx));
      });
    }
    for (const b of el.querySelectorAll('[data-worn-slot]')) {
      onMenu(b, (x, y) => { hide(); wornMenu(game, b.dataset.wornSlot, x, y); });
      b.addEventListener('click', () => { hide(); unequip(game, b.dataset.wornSlot); });
    }
  },
};
