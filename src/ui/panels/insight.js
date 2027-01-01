// panels/insight.js — something has come clear, and you choose what it was.
// The first of these decides the shape of a game, so it says what each opens.

import { WAYS, waysUnknown } from '../../game/ways.js';
import { escapeHtml } from '../ui.js';

export const insightPanel = {
  title: () => "I've had an idea",

  render(game) {
    const { state } = game;
    const rows = waysUnknown(state).map(id => {
      const w = WAYS[id];
      const shown = state.ways?.[id];
      return `<button class="way" data-way="${id}"><img class="px" src="${w.icon}" alt="">
        <span><b>${escapeHtml(w.name[0].toUpperCase() + w.name.slice(1))}</b><i>${escapeHtml(w.line)}</i>
        <em>${shown ? "You've been shown how to make this. Work it out for yourself and yours can get better than theirs." : escapeHtml(w.opens)}</em></span></button>`;
    }).join('');
    return `<p class="lede">I've had a lot of time to think out here, and I'm sure I can work out how to make one of these.</p>
      <div class="ways-pick">${rows}</div>
      <p class="dim">The first few you make will probably break. You can work out the others later, get a village to show you, or buy one.</p>`;
  },

  bind(game, body) {
    for (const b of body.querySelectorAll('[data-way]')) b.addEventListener('click', () => game.doWorkOut(b.dataset.way));
  },
};
