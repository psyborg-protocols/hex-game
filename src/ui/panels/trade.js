// panels/trade.js — what a village has to say to you: a stranger's welcome, and
// the blocks its cards are made of (ui/village_cards.js).

import { ITEMS, itemName, isFree } from '../../game/state.js';
import { trustOf, kindOf, ensureVillage, villageKey, favourWord, lessonOffer, hireOffers, hiredFrom, healOffer } from '../../game/economy.js';
import { countItem, lentCount } from '../../game/inventory.js';
import { jobOf, canWork, rankAt, payFor, teaches, errandShort, RANK_NAMES, ensureJobs, dueText, aTool } from '../../game/jobs.js';
import { JOB_XP_PER_SHIFT } from '../../../data/game_data.js';
import { escapeHtml } from '../ui.js';

export const VILLAGE_HINTS = [
  "You won't get a tree down without an axe. You can shake one, I suppose, and get a branch.",
  'Your first axe is going to break, and probably the second one too. Mine did.',
  'We can show you how to make one in an afternoon. My cousin worked it out all by himself, and it took him ages, but his are better than ours now.',
  "If you're after reeds, try where the shore's low. You can twist them into cord, and you're going to need a lot of cord.",
  "Go back and look at a place again in a week or two. I'm always finding things I walked straight past.",
  "Please tell me you're not eating that meat raw. You'd get twice as much out of it if you cooked it.",
  "I have bread in the morning if I'm walking anywhere. Cake's better if there's a lot of work to do, and if I thought there'd be a fight I'd want stew.",
  "You'll never catch a rabbit by running after it. Put a snare where you've seen one and go and have your dinner.",
  "You can get right up close to a deer if there are trees around you. They don't see you until you're nearly on top of them.",
  "We always grow beans after grain. I couldn't tell you why it works, but the next grain's terrible if we don't.",
  "My best field's the one by the water. I've got bees next to it, too, and I think they help.",
  'Boar love pumpkins. I lost nine in one night once.',
  "You can light a fire right up against a rock and it'll crack by morning. You do have to know what you're doing, though.",
  "Don't ever pick up hot iron with your hands. You can make tongs out of green wood if you have to, but they won't last.",
  "There's an old mine around here somewhere. My grandfather said there was still plenty of iron in it when the roof came down.",
  "If you see smoke over the far bank, they're coming. They always go for whatever's lit up at night.",
  "I got hit because I just stood there. Watch where they're going to swing, and make sure you're not there.",
  'Get up on something if you have to fight them. It makes a huge difference.',
  'The big ones are slow. I always let them swing first, and then I hit them.',
  'Sleep next to a fire and the dogs will leave you alone. So will the boar.',
  "If you want hens you'll have to ask the farmers. Nobody else has any, and they won't tell us why.",
  "There's a spot up the hill where I go and sit when I can't think straight. You must have found one of your own by now.",
  "If you're ever over by one of their camps, light a fire. We'll see the smoke, and some of us will come and help.",
];

/** The village's job: what it pays, your rank, and whether you can start now. */
export function workBlock(game, col) {
  const { state } = game;
  const job = jobOf(col.feature);
  if (!job) return '';
  const key = villageKey(col.q, col.r);
  const rank = rankAt(state, key);
  const p = ensureJobs(state).places[key];
  const shifts = p?.shifts || 0;
  const check = canWork(state, col);
  // The wage exactly, since it is what you are deciding on; the rest in words.
  const kind = [
    ...(job.goods?.bread ? ['fresh bread'] : []),
    ...(job.bed ? ['a bed for the night'] : []),
  ];
  const pays = `${payFor(job, rank)} gold${kind.length ? ` and ${kind.join(' and ')}` : ''}${teaches(state, job) ? ', and you learn something of the trade' : ''}`;
  const exact = [
    `${payFor(job, rank)} gold`,
    ...Object.entries(job.goods || {}).map(([id, n]) => `${n} ${itemName(id)}`),
    ...(teaches(state, job) ? [`${JOB_XP_PER_SHIFT} ${job.skill} xp`] : []),
    ...(job.bed ? ['a free bed'] : []),
  ].join(' \u00b7 ');
  // What the next rank brings. A journeyman's discount is left to be found at the stalls.

  const next = rank === 'hand'
    ? `Keep coming back, and the ${job.master} may take you on as an apprentice.`
    : rank === 'apprentice'
      ? `An apprentice who serves well becomes a journeyman${job.gift ? `, and is given ${aTool(job.gift)} of their own` : ''}.`
      : '';
  const about = job.shift === 'evening'
    ? `The ${job.master} needs hands for the supper trade, from late afternoon into the night.`
    : `The ${job.master} will take on a helper for half a day's work.`;
  return `<div class="job">
      <p class="rank">${RANK_NAMES[rank]}</p>
      <p class="dim">${escapeHtml(about)}</p>
      <div class="trade-row"><span title="${escapeHtml(exact)}">It pays ${escapeHtml(pays)}.</span>
        <button data-work ${check.ok ? '' : 'disabled'}>${job.shift === 'evening' ? 'Work the evening' : 'Work half a day'}</button></div>
      ${check.ok ? '' : `<p class="dim hint">${escapeHtml(check.reason)}</p>`}
      ${shifts && next ? `<p class="dim">${escapeHtml(next)}</p>` : ''}
    </div>`;
}

/** The errand you are on, if it is for this village. */
export function errandBlock(game, col) {
  const { state } = game;
  const e = ensureJobs(state).errand;
  if (!e || e.village !== villageKey(col.q, col.r)) return '';
  const short = errandShort(state);
  // Shown like the elder's ask: the goods in a slot with the count, a bead for each you carry.
  const rows = Object.entries(e.bring).map(([id, n]) => {
    const have = Math.min(n, Math.max(0, countItem(state, id) - lentCount(state, id)));
    const beads = Array.from({ length: n }, (_, i) => `<i class="${i < have ? 'on' : ''}"></i>`).join('');
    return `<div class="ask">
        <div class="well" title="${escapeHtml(itemName(id))}"><img class="px" src="${ITEMS[id]?.icon}" alt=""><span class="qty">${n}</span></div>
        <div class="ask-beads" title="You have ${have}">${beads}</div>
      </div>`;
  }).join('');
  const job = jobOf(col.feature);
  const lent = e.lent.map(id => itemName(id).toLowerCase()).join(' and ');
  return `<div class="errand">
      <h3>Errand <span class="dim">&middot; due ${escapeHtml(dueText(state, e.due))}</span></h3>
      ${rows}
      <div class="trade-row"><span class="dim">${e.lent.length
        ? escapeHtml(`The ${job?.master || 'master'}'s ${lent} ${e.lent.length > 1 ? 'go' : 'goes'} back with them.`)
        : ''}</span>
        <button data-hand-in ${short.length ? 'disabled' : ''}>Hand over</button></div>
    </div>`;
}

const coin = n => `<span class="coin"><img class="px" src="icons/gold.svg" alt="gold"><b>${n}</b></span>`;
const thing = id => `<img class="px" src="${ITEMS[id]?.icon}" alt="">`;

/**
 * What a village does for those it trusts, besides buy and sell: a lesson, a
 * tool for the day, the use of the place, a bandage, a crossing.
 */
export function servicesBlock(game, col) {
  const { state, sim } = game;
  const kind = kindOf(col.feature);
  const rows = [];
  const row = (icon, text, button) => rows.push(`<div class="service">${icon}<span>${text}</span>${button}</div>`);
  const learn = lessonOffer(state, col);
  if (learn) {
    row(thing(learn.way.makes), `Learn how to make ${escapeHtml(learn.way.name)}. <span class="dim">It never breaks while you make it, but it never gets as good as one you worked out for yourself.</span>`,
      `<button type="button" class="retro-btn" data-lesson ${learn.ok ? '' : 'disabled'}>Learn ${coin(learn.price)}</button>`);
  }
  for (const h of hireOffers(state, col)) {
    row(thing(h.id), `${escapeHtml(itemName(h.id))}, until tomorrow evening.${h.reason ? ` <span class="dim">${escapeHtml(h.reason)}</span>` : ''}`,
      `<button type="button" class="retro-btn" data-hire="${h.id}" ${h.ok ? '' : 'disabled'}>Hire ${coin(isFree(state) ? 0 : h.price)}</button>`);
  }
  const mine = hiredFrom(state, col);
  if (mine.length) {
    row(thing(mine[0].id), `You have ${mine.map(h => `their ${itemName(h.id).toLowerCase()}`).join(' and ')} <span class="dim">due ${escapeHtml(dueText(state, mine[0].due))}</span>`,
      '<button type="button" class="retro-btn" data-give-back>Give it back</button>');
  }
  const heal = healOffer(state, col);
  if (heal) row('<img class="px" src="icons/hud/heart.svg" alt="">', 'They can clean those cuts up for you.', `<button type="button" class="retro-btn" data-heal ${heal.ok ? '' : 'disabled'}>Be bandaged ${coin(heal.price)}</button>`);
  const ferry = sim.ferry();
  if (ferry && !ferry.back) row(thing('boat'), "They'll take you across the river, and come back for you when you signal.", `<button type="button" class="retro-btn" data-ferry ${state.gold >= ferry.price || isFree(state) ? '' : 'disabled'}>Cross ${coin(isFree(state) ? 0 : ferry.price)}</button>`);
  const use = kind.amenities.map(id => itemName(id).toLowerCase());
  const words = use.length > 1 ? `${use.slice(0, -1).join(', ')} and ${use.at(-1)}` : use[0];
  rows.push(`<p class="dim card-note">You can use their ${escapeHtml(words)} while you're standing here${kind.fee ? `, for ${kind.fee} coin each time` : ''}. Open Craft.</p>`);
  return `<div class="services">${rows.join('')}</div>`;
}
export function bindServices(game, el, col) {
  el.querySelector('[data-lesson]')?.addEventListener('click', () => game.doLesson(col));
  for (const b of el.querySelectorAll('[data-hire]')) b.addEventListener('click', () => game.doHire(col, b.dataset.hire));
  el.querySelector('[data-give-back]')?.addEventListener('click', () => game.doGiveBack(col));
  el.querySelector('[data-heal]')?.addEventListener('click', () => game.doHeal(col));
  el.querySelector('[data-ferry]')?.addEventListener('click', () => game.doFerry());
}

/** What the elder says to a stranger, by the village: a little different from place to place. */
const STRANGER_LINES = [
  word => `We don't trust strangers. We are running a little short on ${word}, though...`,
  word => `We don't know you, and we won't trade with anyone we don't know. Still, we could use some ${word}...`,
  word => `Strangers get nothing here. Though we are short of ${word} this season...`,
];

/**
 * A village that does not know you yet: no market, no work, no bed. Only the
 * elder, what they are short of, and whether you have it. Shown, not told: the
 * goods as a slot with the count asked, and a bead for each one you carry.
 */
/** Back again, still a stranger: the elder has said their piece already. */
const RETURN_LINES = ['What have you got for us?', 'Have you got anything for us?'];

function strangerCard(game, col, again = false) {
  const { state } = game;
  const { favour } = trustOf(state, col.q, col.r);
  const { item, qty } = favour;
  const have = Math.min(qty, countItem(state, item) - lentCount(state, item));
  const ready = have >= qty || state.free;
  const key = villageKey(col.q, col.r);
  const pick = [...key].reduce((n, c) => n + c.charCodeAt(0), 0);
  const line = again
    ? RETURN_LINES[(pick + (trustOf(state, col.q, col.r).visits || 0)) % RETURN_LINES.length]
    : STRANGER_LINES[pick % STRANGER_LINES.length](favourWord(favour));
  const beads = Array.from({ length: qty }, (_, i) => `<i class="${i < have ? 'on' : ''}"></i>`).join('');
  return `<div class="stranger">
      <p class="elder">&ldquo;${escapeHtml(line)}&rdquo;</p>
      <div class="ask">
        <div class="well" title="${escapeHtml(itemName(item))}">
          <img class="px" src="${ITEMS[item]?.icon}" alt=""><span class="qty">${qty}</span></div>
        <div class="ask-beads" title="You have ${Math.max(0, have)}">${beads}</div>
        <button type="button" class="retro-btn" data-favour ${ready ? '' : 'disabled'}>Hand them over</button>
      </div>
    </div>`;
}

/** The stranger's card on its own: what an untrusted village shows. */
export const strangerPanel = {
  title: props => props.village?.feature?.name || 'Village',
  frame: 'village',
  render: (game, props) => {
    const col = props.village;
    ensureVillage(game.state, col.feature, col.q, col.r, game.world.seed);
    return strangerCard(game, col, !!props.again);
  },
  bind(game, body, props) {
    body.querySelector('[data-favour]')?.addEventListener('click', () => game.doFavour(props.village));
  },
};
