// panels/inventory.js — the pack, docked at the bottom right.
//
// Not a screen you stop to look at: a frame that stays open while you play,
// the way an old adventure game keeps your satchel in the corner. What you wear
// is a strip across the top, what you carry is a grid four wide, and food is
// the bottom row, eaten from on its own as you work.
//
// It shows rather than tells. There are no headings and no stats (the corner of
// the screen has those): point at a thing for its name and what the Wanderer
// makes of it; click to put it on; right-click (or hold) to drop or toss it.
//
// Food is the bottom row on screen only. In the save, state.inventory[0..3] are
// still the food slots (inventory.js), so nothing about the pack's data moves.

import { ITEMS, WORN_SLOTS } from '../../game/state.js';
import { DISHES } from '../../../data/game_data.js';
import {
  capacity, ensureWorn, equipFromPack, unequipSlot, donFromPack, FOOD_SLOTS, lentBy,
} from '../../game/inventory.js';
import { escapeHtml } from '../ui.js';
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
  if (w) s.push(stat('icons/sword.svg', `${w.dmg}${w.open ? `, ${w.open} when open` : ''}${w.ranged ? `, ${w.ranged[0]} to ${w.ranged[1]} hexes` : w.reach ? `, reaches ${w.reach}` : ''}`));
  if (item.armor) s.push(stat('icons/hide_armor.svg', `\u2212${item.armor}`));
  if (item.moveBonus) s.push(stat('icons/boots.svg', `+${item.moveBonus}`));
  if (item.slots) s.push(stat('icons/basket.svg', `+${item.slots}`));
  return s.join('');
}

/** The tooltip for one thing: its name, its numbers, and the Wanderer's line. */
function tipFor(state, id) {
  const item = ITEMS[id];
  if (!item) return '';
  const lender = lentBy(state, id);
  return `<b>${escapeHtml(item.name)}</b>
    ${statsOf(item) ? `<div class="tip-stats">${statsOf(item)}</div>` : ''}
    <p>${escapeHtml(itemWords(state, id))}</p>
    ${item.dish ? `<p class="tip-dish">${escapeHtml(DISHES[item.dish].name)}, if it is the first dish of the day.${state.keepDish === id ? ' <b>Put by for the morning.</b>' : ' Tap to put it by.'}</p>` : ''}
    ${lender ? `<p class="tip-lent">Lent by ${escapeHtml(lender)}</p>` : ''}`;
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
  if (lender) {
    game.ui.showMenu(x, y, [{ label: `Lent by ${lender}: return it`, disabled: true }]);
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
    { label: 'Take off', run: () => unequip(game, slotKey) },
    lender
      ? { label: `Lent by ${lender}: return it`, disabled: true }
      : { label: `Drop ${ITEMS[id]?.name || id}`, run: () => game.doDropWorn(slotKey) },
  ]);
}

function unequip(game, slotKey) {
  const res = unequipSlot(game.state, slotKey);
  if (!res.ok) return game.ui.notify(res.reason, 3200, 'bad');
  game.syncPlayerGear?.();
  game.ui.refreshPack(true);
}

/** Right-click, or hold on a touch screen, opens `open(x, y)`. */
function onMenu(el, open) {
  el.addEventListener('contextmenu', e => { e.preventDefault(); open(e.clientX, e.clientY); });
  let hold = null;
  el.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return;
    hold = setTimeout(() => { hold = 'fired'; open(e.clientX, e.clientY); }, 520);
  });
  const cancel = () => { if (hold && hold !== 'fired') clearTimeout(hold); };
  el.addEventListener('pointerup', cancel);
  el.addEventListener('pointerleave', cancel);
  el.addEventListener('click', e => {
    if (hold === 'fired') { e.stopImmediatePropagation(); e.preventDefault(); }
    hold = null;
  }, true);
}

/** What the pack looks like now, so it is only drawn again when that changes. */
export function packSignature(state) {
  return JSON.stringify([state.gold, state.keepDish, state.inventory, ensureWorn(state), capacity(state), state.cloak ? 1 : 0, state.jobs?.errand?.lent]);
}

export const packDock = {
  // At a market the pack shows prices, so it redraws when you start or stop selling.
  signature: (state, game) => packSignature(state) + (game?.ui.sellingAt ? `@${game.ui.sellingAt.q},${game.ui.sellingAt.r}` : ''),

  render(game) {
    const { state } = game;
    const worn = ensureWorn(state);
    const cap = capacity(state);
    const market = game.ui.sellingAt;

    const wornRow = WORN_SLOTS.map(s => {
      const id = worn[s.id];
      return id
        ? `<button type="button" class="well worn${id === KNIFE && isDull(state) ? ' dull' : ''}" data-worn-slot="${s.id}" data-item="${id}" aria-label="${escapeHtml(ITEMS[id]?.name || id)}, worn">${itemImg(id)}</button>`
        : `<div class="well worn empty" title="${escapeHtml(SLOT_LABELS[s.id])}">${img(ITEMS[WORN_HINT[s.id]]?.icon, 'px hint')}</div>`;
    }).join('');

    const well = i => {
      const slot = state.inventory[i];
      const food = i < FOOD_SLOTS ? ' food' : '';
      if (!slot) return `<div class="well empty${food}"${food ? ' title="Food"' : ''}>${food ? img('icons/berries.svg', 'px hint') : ''}</div>`;
      const lent = lentBy(state, slot.id);
      // At a market, what each thing fetches, on a tag in its corner.
      const price = market && !lent ? sellPrice(market.feature, slot.id) : 0;
      const saved = ITEMS[slot.id]?.dish && state.keepDish === slot.id ? ' saved' : '';
      return `<button type="button" class="well${food}${saved}${lent ? ' lent' : ''}${slot.id === KNIFE && isDull(state) ? ' dull' : ''}${i >= cap ? ' over' : ''}${market ? ' selling' : ''}" data-pack-index="${i}" data-item="${slot.id}" aria-label="${escapeHtml(ITEMS[slot.id]?.name || slot.id)}${slot.qty > 1 ? `, ${slot.qty}` : ''}">
        ${itemImg(slot.id)}${slot.qty > 1 ? `<span class="qty">${slot.qty}</span>` : ''}${price ? `<span class="sell-tag">${price}</span>` : ''}</button>`;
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
        ${state.cloak ? `<div class="pack-cloak" title="Your hooded cloak keeps the night chill off.">${img(ITEMS.cloak?.icon)}</div>` : ''}
      </div>`;
  },

  bind(game, el) {
    const tip = game.ui.packTip;
    const show = (target, id) => {
      tip.innerHTML = tipFor(game.state, id);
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

    for (const b of el.querySelectorAll('[data-item]')) {
      b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(b, b.dataset.item); });
      b.addEventListener('pointerleave', hide);
      b.addEventListener('focus', () => show(b, b.dataset.item));
      b.addEventListener('blur', hide);
    }

    for (const b of el.querySelectorAll('[data-pack-index]')) {
      const idx = Number(b.dataset.packIndex);
      onMenu(b, (x, y) => { hide(); packMenu(game, idx, x, y); });
      b.addEventListener('click', e => {
        const slot = game.state.inventory[idx];
        if (!slot) return;
        // At a market, a click sells one.
        const market = game.ui.sellingAt;
        if (market) { hide(); game.doSell(market, slot.id); return; }
        const item = ITEMS[slot.id];
        if (item?.don) { hide(); donCloak(game, idx); return; }
        if (item?.slot) {
          hide();
          const res = equipFromPack(game.state, idx);
          if (!res.ok) return game.ui.notify(res.reason, 3200, 'bad');
          game.syncPlayerGear?.();
          game.ui.refreshPack(true);
          return;
        }
        if (item?.dish) game.doKeepDish(slot.id);
        if (item?.placeable) { hide(); game.ui.togglePack(false); game.beginPitch(); return; }
        // Nothing to put on: a tap says what it is.
        if (game.ui.touch) show(el.querySelector(`[data-pack-index="${idx}"]`) || b, slot.id);
      });
    }
    for (const b of el.querySelectorAll('[data-worn-slot]')) {
      onMenu(b, (x, y) => { hide(); wornMenu(game, b.dataset.wornSlot, x, y); });
      b.addEventListener('click', () => { hide(); unequip(game, b.dataset.wornSlot); });
    }
  },
};
