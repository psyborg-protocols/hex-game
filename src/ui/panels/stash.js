// panels/stash.js — what is put by in a tent, a hut, a house or the cave: tap a
// stack to move it. Safe from a fall, but not from raiders who burn the roof.

import { ITEMS, itemName } from '../../game/state.js';
import { addItem, countItem, capacity, usedSlots, lentCount, lentBy } from '../../game/inventory.js';
import { stashAdd } from '../../game/farm.js';
import { icon, escapeHtml } from '../ui.js';

const grid = (slots, side) => slots.map((s, i) => (s
  ? `<button class="slot" data-${side}="${i}" title="${escapeHtml(itemName(s.id))}">${icon(ITEMS[s.id], 28)}${s.qty > 1 ? `<span class="qty">${s.qty}</span>` : ''}</button>`
  : '<div class="slot empty"></div>')).join('');

const NAMES = { tent_set: 'In the Tent', hut: 'In the Hut', house: 'In the House', cart_set: 'In the Cart' };

export const stashPanel = {
  title: props => NAMES[props.col?.feature?.item] || 'In the Cave',
  wide: true,

  render(game, { col }) {
    const s = game.state;
    const put = col.feature.stash || [];
    const helper = col.feature.item === 'house' ? '<p class="dim">Your helper lives here. They work the fields nearby and feed the hens, and they eat from what\'s in here, so leave them some food.</p>' : '';
    const safe = col.feature.item === 'cart_set' ? 'Tap a stack to move it. The cart stays here until you come back for it. From the third night after a raid, thieves may go through a cart left in the open.'
      : 'Tap a stack to move it. You keep what is in here if you fall, but if raiders burn the building it is lost.';
    return `<p class="dim">${safe}</p>${helper}
      <div class="trade-cols">
        <div><h3>My pack <span class="dim">${usedSlots(s)}/${capacity(s)}</span></h3><div class="slots">${grid(s.inventory.slice(0, capacity(s)), 'pack')}</div></div>
        <div><h3>In here <span class="dim">${put.filter(Boolean).length}/${put.length}</span></h3><div class="slots">${grid(put, 'stash')}</div></div>
      </div>`;
  },

  bind(game, body, { col }) {
    const s = game.state;
    const put = col.feature.stash || [];
    const done = () => { game.syncPlayerGear(); game.ui.refreshPanel(); };
    for (const b of body.querySelectorAll('[data-pack]')) {
      b.addEventListener('click', () => {
        const slot = s.inventory[+b.dataset.pack];
        if (!slot) return;
        const qty = Math.min(slot.qty, countItem(s, slot.id) - lentCount(s, slot.id));
        if (qty <= 0) return game.ui.notify(`That belongs to ${lentBy(s, slot.id)}. You have to give it back, so keep it with you.`, 3600, 'bad');
        const { id } = slot;
        const moved = stashAdd(col, id, qty);
        if (!moved) return game.ui.notify("There's no more room in here.", 3000, 'bad');
        slot.qty -= Math.min(moved, slot.qty);
        if (slot.qty <= 0) s.inventory[+b.dataset.pack] = null;
        return done();
      });
    }
    for (const b of body.querySelectorAll('[data-stash]')) {
      b.addEventListener('click', () => {
        const i = +b.dataset.stash;
        const slot = put[i];
        if (!slot) return;
        const got = addItem(s, slot.id, slot.qty);
        slot.qty -= got;
        if (slot.qty <= 0) put[i] = null;
        if (!got) game.ui.notify('Your pack is full.', 3000, 'bad');
        done();
      });
    }
  },
};
