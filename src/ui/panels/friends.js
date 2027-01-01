// panels/friends.js — playing with friends: open your world to them and send the
// link, or see who is in it with you.

import { CLOAK_COLORS, cloakColor } from '../../render/player_sprite.js';
import { myName } from '../../net/friends.js';
import { MAX_PLAYERS } from '../../net/room.js';
import { escapeHtml } from '../ui.js';
import { roomInfo } from '../../game/save.js';

const swatchStyle = c => `--sw-lit:${c.cloak.h};--sw-mid:${c.cloak.l};--sw-shade:${c.cloak.m};--sw-edge:${c.cloak.o};--sw-accent:${c.scarf.b}`;
const swatches = (selected, taken = []) => `<div class="swatches" role="radiogroup" aria-label="Your colour">
    ${CLOAK_COLORS.map(c => {
      const gone = taken.includes(c.id), on = c.id === selected;
      return `<button type="button" class="swatch${on ? ' on' : ''}${gone ? ' taken' : ''}" role="radio" aria-checked="${on}" data-color="${c.id}" ${gone ? 'disabled' : ''}
        title="${escapeHtml(c.name)}${gone ? ' (taken)' : ''}" aria-label="${escapeHtml(c.name)}${gone ? ', taken' : ''}" style="${swatchStyle(c)}"></button>`;
    }).join('')}
  </div>`;

const MODES = {
  coop: ['Together', "Everybody against the raiders. What one of you builds, all of you can use, and when the last camp burns you've all won."],
  race: ['A race', 'Whoever burns the most camps wins, and the Warlord\u2019s Hold counts for two. What you build is yours, the villages get to know each of you separately, and you can fight each other.'],
};

const HOW = `<h3>How it works</h3>
  <ul class="rules">
    <li>Everybody plays their own day at their own pace. Morning comes when all of you have gone to sleep, or dropped where you stood.</li>
    <li>On the night of a raid you all reach nightfall together, and play that night side by side.</li>
    <li>If you're near a friend who's fighting, you're in the fight. Each round, everybody does one thing, and then they answer.</li>
    <li>If you go down, a friend beside you can help you up. You only lose anything if all of you go down.</li>
    <li>Stand next to a friend to trade with them.</li>
  </ul>`;
const HOW_RACE = `<h3>How a race works</h3>
  <ul class="rules">
    <li>Everybody plays their own day at their own pace. Morning comes when all of you have gone to sleep, or dropped where you stood. On the night of a raid you all reach nightfall together.</li>
    <li>A camp is worth a point to whoever burns it, and the Warlord's Hold two. When the last one burns, the most points win.</li>
    <li>What you build is yours. Nobody else can open it or sleep in it, but they can break it down, and then what was inside is on the ground. Crops, eggs and honey go to whoever gets there first.</li>
    <li>Stand next to somebody to trade with them, or to fight them. In a fight you both choose in secret: a strike gets in before a lunge, a lunge goes through a guard, and a guard turns a strike. Step back to get away, unless they lunge.</li>
    <li>Whoever goes down drops half of what they carry and wakes up at home. In the morning that costs them eight hours, later on the rest of the day. Nobody can go for them again until the next day.</li>
  </ul>`;

export const friendsPanel = {
  title: () => 'Play with friends',

  render(game, props = {}) {
    const { mp } = game;
    if (!mp.active) {
      const color = props.color || game.state.playerColor, kept = ['room', 'left'].map(roomInfo).filter(Boolean);
      return `
        <p class="lede">Open this world to up to ${MAX_PLAYERS - 1} friends. They join with a link, in their own browser.</p>
        <label class="join-field">Your name
          <input id="mp-name" maxlength="20" autocomplete="nickname" value="${escapeHtml(props.name ?? myName())}" placeholder="Wanderer">
        </label>
        <h3>Your colour</h3>
        ${swatches(color)}
        <h3>How you'll play</h3>
        <div class="mode-pick" role="radiogroup" aria-label="How you'll play">${Object.entries(MODES).map(([id, [name, what]]) => `<label><input type="radio" name="mp-mode" value="${id}" ${id === (props.mode || 'coop') ? 'checked' : ''}><span><b>${name}</b><small>${what}</small></span></label>`).join('')}</div>
        ${props.error ? `<p class="join-error">${escapeHtml(props.error)}</p>` : ''}
        <button type="button" class="big primary" id="mp-host" ${props.busy ? 'disabled' : ''}>${props.busy ? 'Opening\u2026' : 'Open the world'}</button>
        ${kept.length ? `<h3>Worlds you've shared</h3>
          ${kept.map(k => `<button type="button" class="line" data-again="${k.slot}"><span></span><span>${k.slot === 'room' ? 'The one you opened' : 'The one you were a guest in'}${k.friends.length ? `, with ${escapeHtml(k.friends.join(', '))}` : ''}</span><span class="dim">day ${k.day}</span></button>`).join('')}
          <p class="dim">If your friends are still playing in it, you go back in. If not, it opens again in this browser.</p>` : ''}
        ${HOW}`;
    }
    return `
      <p class="lede">${mp.isHost ? 'Your world is open.' : "You're in a friend's world."}${mp.mode === 'race' ? " It's a race." : ''}</p>
      <div class="share">
        <input id="mp-link" readonly value="${escapeHtml(mp.link)}" aria-label="The link to this world">
        <button type="button" id="mp-copy">Copy</button>
      </div>
      <p class="dim">Send this link to a friend. They open it, pick a colour, and turn up beside ${mp.isHost ? 'you' : 'the host'}.</p>
      <h3>Who's here</h3>
      <ul class="roster">${mp.rows().map(r => `<li><i class="pip" style="--pip:${r.color.cloak.l};--pip-edge:${r.color.cloak.o}"></i><b>${escapeHtml(r.name)}</b><span class="dim">${r.down ? 'down' : r.when}${r.score != null ? `, ${r.score} ${r.score === 1 ? 'point' : 'points'}` : ''}</span></li>`).join('')}</ul>
      <p class="dim">${mp.roster.length} of ${MAX_PLAYERS}.</p>
      <h3>Your colour</h3>
      ${swatches(cloakColor(game.state.playerColor).id, mp.taken())}
      <button type="button" class="line" id="mp-leave"><span></span><span>${mp.isHost ? 'Close the world to friends' : 'Leave, and go on alone'}</span></button>
      <p class="dim">${mp.isHost ? 'If you go while they are still playing, the world moves to one of their browsers and they carry on.' : "You keep a copy of this world, here under Play with friends. The game you play on your own stays as it was."}</p>
      ${mp.mode === 'race' ? HOW_RACE : HOW}`;
  },

  bind(game, body, props = {}) {
    const { mp } = game, panel = game.ui.currentPanel;
    const update = patch => { panel.props = { ...props, name: body.querySelector('#mp-name')?.value, mode: body.querySelector('[name=mp-mode]:checked')?.value, ...patch }; game.ui.refreshPanel(); };
    if (!mp.active) {
      for (const b of body.querySelectorAll('[data-color]')) b.addEventListener('click', () => update({ color: b.dataset.color }));
      for (const b of body.querySelectorAll('[name=mp-mode]')) b.addEventListener('change', () => update({}));
      for (const b of body.querySelectorAll('[data-again]')) b.addEventListener('click', () => { b.disabled = true; b.querySelector('.dim').textContent = 'looking\u2026'; game.doReopen(b.dataset.again); });
      body.querySelector('#mp-host').addEventListener('click', async () => {
        const name = body.querySelector('#mp-name').value.trim() || 'Wanderer', mode = body.querySelector('[name=mp-mode]:checked')?.value || 'coop';
        update({ busy: true, error: null, name });
        try { await mp.host({ mode, name, color: props.color || game.state.playerColor }); panel.props = {}; game.afterChange(); } catch (e) { update({ busy: false, error: words(e), name }); }
      });
      return;
    }
    for (const b of body.querySelectorAll('[data-color]')) b.addEventListener('click', () => game.doSetColor(b.dataset.color));
    body.querySelector('#mp-copy').addEventListener('click', async () => {
      const input = body.querySelector('#mp-link');
      try { await navigator.clipboard.writeText(input.value); } catch { input.select(); document.execCommand?.('copy'); }
      game.ui.notify('Copied. Send it to a friend.');
    });
    body.querySelector('#mp-leave').addEventListener('click', () => { game.doLeaveFriends(); });
  },
};

/** Why it would not open, in words somebody can do something with. */
function words(e) {
  const t = String(e?.message || e);
  if (/did not load|Could not load/i.test(t)) return "This page isn't allowed to connect to other browsers. Playing with friends works on the game's own site.";
  return t;
}
