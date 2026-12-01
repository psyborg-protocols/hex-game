// village_cards.js — what a sign in the village opens.
//
// Walk into a village that trusts you and its parts carry signs: the market,
// the workshop, the inn, the notice board. Each opens a small card beside its
// sign, in the same wooden frame as the pack, instead of one long screen with
// everything stacked in it. The pack stays open beside the market so you sell
// by clicking what you carry.

import { ITEMS, itemName, isNight } from '../game/state.js';
import { stockOf, isRaided, villageKey } from '../game/economy.js';
import { sleepContext } from '../game/sleep.js';
import { countItem } from '../game/inventory.js';
import { jobOf, staffPrice, freeBedTonight } from '../game/jobs.js';
import { itemWords } from '../game/item_words.js';
import { VILLAGE_HINTS, workBlock, errandBlock } from './panels/trade.js';
import { escapeHtml } from './ui.js';

const img = (src, cls = 'px') => `<img class="${cls}" src="${src}" alt="" draggable="false">`;
const coin = n => `<span class="coin">${img('icons/gold.svg')}<b>${n}</b></span>`;

const SMASHED = 'Raiders came through in the night. The stalls are smashed; come back tomorrow.';

/**
 * The bed: a price on the button, or yours for the evening's work, and only
 * after nightfall. The price is the one the sleep action outside charges.
 */
function bedRow(game, col) {
  const { state } = game;
  const free = freeBedTonight(state, villageKey(col.q, col.r));
  const sc = sleepContext(game.world.map, state, game.player);
  const cost = state.free ? 0 : sc.cost;
  const night = isNight(state);
  const can = night && (state.gold >= cost) && !isRaided(state, col.q, col.r);
  return `<div class="card-row">
      <span>${night ? (free ? 'A bed is yours tonight, for the evening’s work.' : 'A warm bed until morning.') : 'Beds are for after nightfall.'}</span>
      <button type="button" class="retro-btn" data-bed ${can ? '' : 'disabled'}>${cost ? `Take a bed ${coin(cost)}` : 'Take a bed'}</button>
    </div>`;
}

export const VILLAGE_CARDS = {
  /** The stall: the goods on the counter, a price under each; sell from the pack. */
  market: {
    title: () => 'Market',
    render(game, col) {
      const { state } = game;
      if (isRaided(state, col.q, col.r)) return `<p class="card-say">${SMASHED}</p>`;
      const goods = Object.entries(stockOf(state, col.q, col.r)).map(([id, listed]) => {
        const price = staffPrice(state, col, id, listed);
        const afford = state.free || state.gold >= price;
        return `<button type="button" class="ware${afford ? '' : ' dear'}" data-buy="${id}"
            title="${escapeHtml(`${itemName(id)}: ${itemWords(state, id)}`)}">
          <span class="well">${img(ITEMS[id]?.icon)}${countItem(state, id) ? `<span class="qty">${countItem(state, id)}</span>` : ''}</span>
          <span class="tag${price < listed ? ' staff' : ''}">${img('icons/gold.svg')}${price}</span>
        </button>`;
      }).join('');
      return `<div class="purse">${coin(state.gold)}</div>
        <div class="wares">${goods}</div>
        <p class="card-hint">Sell from your pack.</p>`;
    },
    bind(game, el, col) {
      for (const b of el.querySelectorAll('[data-buy]')) b.addEventListener('click', () => game.doBuy(col, b.dataset.buy));
    },
    /** While the market is open, the pack sells what you click. */
    sells: true,
  },

  /** The workshop: the master, the work, your rank, any errand pinned up. */
  work: {
    title: (game, col) => jobOf(col.feature)?.name || 'Workshop',
    render(game, col) {
      const job = jobOf(col.feature);
      const bed = job?.bed ? bedRow(game, col) : '';
      return `${workBlock(game, col)}${errandBlock(game, col)}${bed}`;
    },
    bind(game, el, col) {
      el.querySelector('[data-work]')?.addEventListener('click', () => { game.ui.closeVillageCard(); game.doWork(col); });
      el.querySelector('[data-hand-in]')?.addEventListener('click', () => game.doHandIn(col));
      el.querySelector('[data-bed]')?.addEventListener('click', () => game.doVillageBed());
    },
  },

  /** The inn: a bed for the night. */
  inn: {
    title: () => 'Inn',
    render: (game, col) => bedRow(game, col),
    bind(game, el) {
      el.querySelector('[data-bed]')?.addEventListener('click', () => game.doVillageBed());
    },
  },

  /** The notice board: what people are saying, one note at a time. */
  board: {
    title: () => 'Notice Board',
    render(game, col) {
      const i = (game.ui.villageCard?.rumour ?? Math.floor(Math.random() * VILLAGE_HINTS.length)) % VILLAGE_HINTS.length;
      if (game.ui.villageCard) game.ui.villageCard.rumour = i;
      return `<p class="card-say note">&ldquo;${escapeHtml(VILLAGE_HINTS[i])}&rdquo;</p>
        <div class="card-row end"><button type="button" class="retro-btn" data-next>Read another</button></div>`;
    },
    bind(game, el) {
      el.querySelector('[data-next]')?.addEventListener('click', () => {
        const card = game.ui.villageCard;
        card.rumour = (card.rumour + 1 + Math.floor(Math.random() * (VILLAGE_HINTS.length - 1))) % VILLAGE_HINTS.length;
        game.ui.refreshVillageCard();
      });
    },
  },
};
