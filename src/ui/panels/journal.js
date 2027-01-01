// panels/journal.js — what I have seen, and could not reach, or have not
// finished. Not a list of tasks: nothing here has a box, and nothing is given
// for it. It is what the Wanderer would turn over in their mind by the fire.

import { pages } from '../../game/journal.js';
import { distance, tileCenter } from '../../world/hexgrid.js';
import { escapeHtml } from '../ui.js';

const WAYS = [['north', -90], ['north-east', -35], ['south-east', 35], ['south', 90], ['south-west', 145], ['north-west', -145]];

/** Which way it lies, and about how far. */
export function whereabouts(player, e) {
  if (e.q == null) return '';
  const n = distance(player.q, player.r, e.q, e.r);
  if (n <= 2) return 'Right here.';
  const a = tileCenter(player.q, player.r, 0), b = tileCenter(e.q, e.r, 0);
  const deg = Math.atan2(b.cy - a.cy, b.cx - a.cx) * 180 / Math.PI;
  const off = x => { const d = Math.abs(deg - x) % 360; return Math.min(d, 360 - d); };
  const [name] = [...WAYS].sort((x, y) => off(x[1]) - off(y[1]))[0];
  return `${n <= 9 ? 'A short walk' : n <= 20 ? 'Some way' : 'A long way'} ${name}.`;
}

/** Close up, and look at a hex: "q,r". */
export function showOnMap(game, at) {
  const [q, r] = at.split(',').map(Number);
  game.ui.closePanel();
  game.g.follow = false;
  const c = tileCenter(q, r, Math.max(0, game.map.surfaceAt(q, r)));
  game.camera.moveTo(c.cx, c.cy);
  game.g.pings.add(q, r, 1, performance.now());
}

export const journalPanel = {
  title: () => "What I've seen",

  render(game) {
    const { open, done } = pages(game.state);
    const entry = e => `<li><p>${escapeHtml(e.text)}</p><span class="dim">Day ${e.day}. ${escapeHtml(whereabouts(game.player, e))}</span>${e.q != null ? ` <button class="link-btn" data-show="${e.q},${e.r}">Show me</button>` : ''}</li>`;
    const past = e => `<li class="past"><p>${escapeHtml(e.after || e.text)}</p><span class="dim">Day ${e.doneDay || e.day}.</span></li>`;
    if (!open.length && !done.length) return '<p class="dim">Nothing yet, except an old campfire. I want to have a look around.</p>';
    return `<ul class="journal">${open.map(entry).join('')}</ul>${done.length ? `<h3>And since</h3><ul class="journal">${done.map(past).join('')}</ul>` : ''}`;
  },

  bind(game, body) {
    for (const b of body.querySelectorAll('[data-show]')) {
      b.addEventListener('click', () => showOnMap(game, b.dataset.show));
    }
  },
};
