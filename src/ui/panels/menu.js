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
      <button class="line" data-act="friends"><span></span><span>Play with friends</span><span class="dim">${game.mp.active ? `${game.mp.roster.length} here` : ''}</span></button>

      <h3>Your colour</h3>
      <div class="swatches" role="radiogroup" aria-label="Your colour">
        ${CLOAK_COLORS.map(c => {
          const on = cloakColor(game.state.playerColor).id === c.id, gone = game.mp.active && game.mp.taken().includes(c.id);
          return `<button type="button" class="swatch${on ? ' on' : ''}${gone ? ' taken' : ''}" role="radio" aria-checked="${on}" ${gone ? 'disabled' : ''}
            data-color="${c.id}" title="${escapeHtml(c.name)}" aria-label="${escapeHtml(c.name)}"
            style="--sw-lit:${c.cloak.h};--sw-mid:${c.cloak.l};--sw-shade:${c.cloak.m};--sw-edge:${c.cloak.o};--sw-accent:${c.scarf.b}"></button>`;
        }).join('')}
      </div>
      <p class="dim">${game.mp.active ? 'With friends, everybody wears their own colour.' : game.state.cloak
        ? `Your cloak is dyed <b>${escapeHtml(cloakColor(game.state.playerColor).name)}</b>.`
        : 'This is the colour of your cloak, once you have one. Some villages sell them.'}</p>

      <h3>Controls</h3>
      <button class="line" data-controls="wheel" aria-pressed="${controls === 'wheel'}"><span></span><span>Action wheel</span>
        <span class="dim">${controls === 'wheel' ? 'on' : ''}</span></button>
      <button class="line" data-controls="rightclick" aria-pressed="${controls === 'rightclick'}"><span></span><span>${game.ui.touch ? 'Press-and-hold menus' : 'Right-click menus'}</span>
        <span class="dim">${controls === 'rightclick' ? 'on' : ''}</span></button>
      <p class="dim">${controls === 'wheel'
        ? 'The things you can do where you stand are in a row along the bottom of the screen' + (game.ui.touch ? '. Slide the row, and tap one.' : '. Space does the one in the middle.')
        : `${game.ui.touch ? 'Press and hold' : 'Right-click'} yourself, or any hex, for everything you can do there.`}</p>

      <h3>Save</h3>
      <p class="dim">${game.canKeep() ? `The game saves itself ${game.keepsOnline() ? 'in this browser and beside this page on your Claude account' : 'in this browser'} as you play, and carries on from where you left off.` : "This browser won't let the game save, so it ends when you close the page."}</p>
      <button class="line" data-act="save" ${game.canKeep() ? '' : 'disabled'}><span></span><span>Save now</span></button>
      <button class="line" data-act="load" ${kept ? '' : 'disabled'}>
        <span></span><span>Go back to the last save</span>
        <span class="dim">${kept ? `day ${kept.day}, ${escapeHtml(new Date(kept.savedAt).toLocaleString())}` : 'none yet'}</span>
      </button>
      <button class="line" data-act="download"><span></span><span>Save to a file</span></button>
      <label class="line file-pick"><span></span><span>Open a saved file</span><input type="file" accept=".json,application/json" data-open aria-label="Open a saved file"></label>

      <h3>New world</h3>
      <p class="dim">This replaces the world you have now, and the old save is lost.</p>
      <div class="trade-row">
        <span>Seed</span>
        <input id="seed-input" value="" placeholder="any word, or leave it empty">
        <button data-act="new">Begin again</button>
      </div>

      <h3>Testing</h3>
      <button class="line" data-act="editor"><span></span><span>Map editor</span></button>
      <button class="line" data-act="free"><span></span><span>Free resources</span><span class="dim">${game.state.free ? 'on' : 'off'}</span></button>
      <p class="dim">Crafting, building and trading are free, and every level is unlocked. Everything else works as usual.</p>`;
  },

  bind(game, body) {
    const actions = {
      save: () => game.doSave(),
      load: () => game.doLoad(),
      new: () => game.doNewWorld(body.querySelector('#seed-input').value.trim()),
      free: () => game.doToggleFree(),
      help: () => game.showHelp(),
      friends: () => { game.ui.closePanel(); game.ui.openPanel('friends'); },
      download: () => game.doDownload(),
      editor: () => { location.href = 'editor.html'; },
    };
    body.querySelector('[data-open]')?.addEventListener('change', e => { const f = e.target.files?.[0]; if (f) game.doOpenFile(f); });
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
