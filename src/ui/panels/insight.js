// panels/insight.js — something has come clear, and you choose what it was.
// The first of these decides the shape of a game, so it says what each opens.

import { WAYS, waysUnknown } from '../../game/ways.js';
import { escapeHtml } from '../ui.js';

export const insightPanel = {
  title: () => 'It comes to me',

  render(game) {
    const { state } = game;
    const rows = waysUnknown(state).map(id => {
      const w = WAYS[id];
      const shown = state.ways?.[id];
      return `<button class="way" data-way="${id}"><img class="px" src="${w.icon}" alt="">
        <span><b>${escapeHtml(w.name[0].toUpperCase() + w.name.slice(1))}</b><i>${escapeHtml(w.line)}</i>
        <em>${shown ? 'I was shown this. If I saw why it works, I could make a better one than theirs.' : escapeHtml(w.opens)}</em></span></button>`;
    }).join('');
    return `<p class="lede">Out here, with nobody talking, a thing turns over in my head until I see how it goes together. One thing at a time.</p>
      <div class="ways-pick">${rows}</div>
      <p class="dim">The first few will break in my hands. The others will come later, or somebody will show me, or I will buy one.</p>`;
  },

  bind(game, body) {
    for (const b of body.querySelectorAll('[data-way]')) b.addEventListener('click', () => game.doWorkOut(b.dataset.way));
  },
};
