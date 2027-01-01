// panels/fighters.js — the people who came to help: who is where, for how long, and
// what you can tell them (src/game/fighters.js). Opened from the count under the clock,
// or by tapping one of them.

import { companies, extendOffer, timeWords, givesWords, GUARD_RANGE, MOST_EXTRA } from '../../game/fighters.js';
import { whereabouts, showOnMap } from './journal.js';
import { escapeHtml } from '../ui.js';

const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export const fightersPanel = {
  title: () => 'Fighters',

  render(game) {
    const { state, player } = game;
    const all = companies(state, player);
    if (!all.length) return '<p class="lede">There\'s nobody with you now.</p>';
    const rows = all.map((c, i) => {
      const n = c.who.length, hurt = c.who.filter(u => u.hp < u.maxHp).length, o = extendOffer(state, c.who);
      const off = c.near ? '' : ' disabled';
      const where = c.post ? `Holding a place. ${escapeHtml(whereabouts(player, c.post))} <button class="link-btn" data-show="${c.post.q},${c.post.r}">Show me</button>` : 'Walking with you.';
      const orders = c.post ? `<button data-recall="${i}"${off}>Come with me</button>`
        : `<button data-station="${n}"${off}>${n > 1 ? 'All of you, hold this place' : 'Hold this place'}</button>${n > 1 ? `<button data-station="${Math.floor(n / 2)}"${off}>Only ${Math.floor(n / 2)} of you</button>` : ''}`;
      const longer = o.done ? `<p class="dim">They've stayed ${MOST_EXTRA} extra days, and that's as long as they can.</p>`
        : `<p class="dim">One more day, which costs more each time:</p><div class="orders">
          <button data-extend="${i}" data-how="gold"${c.near && o.canGold ? '' : ' disabled'}>Pay ${o.gold} gold</button>
          <button data-extend="${i}" data-how="food"${c.near && o.canFood ? '' : ' disabled'}>${o.canFood ? `Feed them${o.gives.length ? `: ${escapeHtml(givesWords(o.gives))}` : ''}` : `Feed them: needs ${o.food} energy of food`}</button></div>`;
      return `<div class="recipe ready company"><div class="recipe-head"><div><b>${many(n, 'fighter')}</b><span class="desc">${where}</span></div><span class="stay${c.hours <= 6 ? ' late' : ''}">${escapeHtml(timeWords(c.hours))} left</span></div>
        ${hurt ? `<p class="dim">${hurt === n ? (n === 1 ? 'Hurt.' : 'All hurt.') : `${hurt} of them hurt.`} A meal heals them.</p>` : ''}
        <div class="orders">${orders}</div>${longer}${c.near ? '' : '<p class="why-far">Go closer to talk to them.</p>'}</div>`;
    }).join('');
    return `<div class="recipes">${rows}</div>
      <p class="dim">Fighters holding a place go up to ${GUARD_RANGE} hexes to meet raiders, then come back to it. They hit twice as hard with you beside them, and a wall next to them softens the blows they take. Nobody goes home in the middle of a fight.</p>`;
  },

  bind(game, body) {
    const all = companies(game.state, game.player);
    const on = (sel, fn) => { for (const b of body.querySelectorAll(sel)) b.addEventListener('click', () => fn(b)); };
    on('[data-station]', b => game.doStation(Number(b.dataset.station)));
    on('[data-recall]', b => game.doRecall(all[Number(b.dataset.recall)]?.post));
    on('[data-extend]', b => game.doExtendStay(all[Number(b.dataset.extend)]?.who || [], b.dataset.how));
    on('[data-show]', b => showOnMap(game, b.dataset.show));
  },
};
