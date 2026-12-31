// panels/menu.js — saving, loading, and starting somewhere else.

import { localInfo } from '../../game/save.js';
import { dayOf } from '../../game/state.js';
import { escapeHtml } from '../ui.js';
import { CLOAK_COLORS, cloakColor } from '../../render/player_sprite.js';

export const menuPanel = {
  title: () => 'Game',

  render(game) {
    const kept = localInfo();
    const controls = game.controls();

    return `
      <p>World <b>${escapeHtml(game.world.seed)}</b>
        <span class="dim">&middot; day ${dayOf(game.state).day}</span></p>

      <button class="line" data-act="help"><span></span><span>How to play</span></button>

      <h3>Your colour</h3>
      <div class="swatches" role="radiogroup" aria-label="Your colour">
        ${CLOAK_COLORS.map(c => {
          const on = cloakColor(game.state.playerColor).id === c.id;
          return `<button type="button" class="swatch${on ? ' on' : ''}" role="radio" aria-checked="${on}"
            data-color="${c.id}" title="${escapeHtml(c.name)}" aria-label="${escapeHtml(c.name)}"
            style="--sw-lit:${c.cloak.h};--sw-mid:${c.cloak.l};--sw-shade:${c.cloak.m};--sw-edge:${c.cloak.o};--sw-accent:${c.scarf.b}"></button>`;
        }).join('')}
      </div>
      <p class="dim">${game.state.cloak
        ? `Your cloak is dyed <b>${escapeHtml(cloakColor(game.state.playerColor).name)}</b>.`
        : 'Dyes your cloak, once you have one. Some villages sell them.'}</p>

      <h3>Controls</h3>
      <button class="line" data-controls="wheel" aria-pressed="${controls === 'wheel'}"><span></span><span>Action wheel</span>
        <span class="dim">${controls === 'wheel' ? 'on' : ''}</span></button>
      <button class="line" data-controls="rightclick" aria-pressed="${controls === 'rightclick'}"><span></span><span>${game.ui.touch ? 'Press-and-hold menus' : 'Right-click menus'}</span>
        <span class="dim">${controls === 'rightclick' ? 'on' : ''}</span></button>
      <p class="dim">${controls === 'wheel'
        ? 'What you can do where you stand turns along the bottom of the screen' + (game.ui.touch ? '. Slide it, and tap.' : '; Space does the one in the middle.')
        : `${game.ui.touch ? 'Press and hold' : 'Right-click'} yourself, or any hex, for everything you can do there.`}</p>

      <h3>Save</h3>
      <p class="dim">${game.canKeep() ? `The game keeps itself ${game.keepsOnline() ? 'in this browser and beside this page on your Claude account' : 'in this browser'} as you go, and picks up where you left off.` : 'This browser will not let the page keep anything, so the game ends when you close it.'}</p>
      <button class="line" data-act="save" ${game.canKeep() ? '' : 'disabled'}><span></span><span>Save now</span></button>
      <button class="line" data-act="load" ${kept ? '' : 'disabled'}>
        <span></span><span>Go back to the last save</span>
        <span class="dim">${kept ? `day ${kept.day}, ${escapeHtml(new Date(kept.savedAt).toLocaleString())}` : 'none yet'}</span>
      </button>

      <h3>New world</h3>
      <p class="dim">The next save will be of the new world, over the old one.</p>
      <div class="trade-row">
        <span>Seed</span>
        <input id="seed-input" value="" placeholder="any word, or leave it empty">
        <button data-act="new">Begin again</button>
      </div>

      <h3>Testing</h3>
      <button class="line" data-act="free"><span></span><span>Free resources</span><span class="dim">${game.state.free ? 'on' : 'off'}</span></button>
      <p class="dim">Making, building and trade cost nothing, and every level is open. Terrain, cliffs, the river and raiders still work as they do.</p>`;
  },

  bind(game, body) {
    const actions = {
      save: () => game.doSave(),
      load: () => game.doLoad(),
      new: () => game.doNewWorld(body.querySelector('#seed-input').value.trim()),
      free: () => game.doToggleFree(),
      help: () => game.showHelp(),
    };
    for (const btn of body.querySelectorAll('[data-controls]')) {
      btn.addEventListener('click', () => game.doSetControls(btn.dataset.controls));
    }
    for (const btn of body.querySelectorAll('[data-color]')) {
      btn.addEventListener('click', () => game.doSetColor(btn.dataset.color));
    }
    for (const btn of body.querySelectorAll('[data-act]')) {
      btn.addEventListener('click', () => actions[btn.dataset.act]());
    }
  },
};
