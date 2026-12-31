// panels/trade.js — what a village has to say to you: a stranger's welcome, and
// the blocks its cards are made of (ui/village_cards.js).

import { ITEMS, itemName, isFree } from '../../game/state.js';
import { trustOf, kindOf, ensureVillage, villageKey, favourWord, lessonOffer, hireOffers, hiredFrom, healOffer } from '../../game/economy.js';
import { countItem, lentCount } from '../../game/inventory.js';
import { jobOf, canWork, rankAt, payFor, teaches, errandShort, RANK_NAMES, ensureJobs, dueText, aTool } from '../../game/jobs.js';
import { JOB_XP_PER_SHIFT } from '../../../data/game_data.js';
import { escapeHtml } from '../ui.js';

export const VILLAGE_HINTS = [
  'An axe will bring a tree down. Bare hands will only shake a branch loose.',
  'Your first axe will break. So will your second. Mine did.',
  'You can be shown a thing in an afternoon. Work it out for yourself and it takes a month, and then you make a better one than the man who would have shown you.',
  'Reeds grow where the shore is low. Twist them into cord, and half the work of the valley is open to you.',
  'Look at the same ground twice. You will not see the same things.',
  'Raw meat fills a belly for an hour. Cook it, and it does till evening.',
  'Eat bread in the morning if you mean to walk, cake if you mean to work, and stew if you mean trouble.',
  'Do not chase a rabbit. Set a snare of cord where it runs, and come back after dinner.',
  'Deer will let you come close, if there are trees round you when they look up.',
  'Grain tires the ground. Beans put it right again. My grandmother said it better.',
  'Put your field beside water, and your bees beside your field.',
  'Boar will come a long way for a pumpkin.',
  'A fire laid against bare rock will crack it by morning. You want to know what you are about, though.',
  'No one lifts hot iron by hand. Green wood stands it for a heat or two, if you know your wood and your fire.',
  'There is an old mine somewhere about, with the props gone. Good iron in it, they used to say.',
  'When smoke rises over the far bank, trouble is coming. Whatever is lit at night, they see first.',
  'Never stand where they are swinging. It sounds simple, said indoors.',
  'Hit them from above. A step up is worth a better axe.',
  'A brute is slow. Let him swing, and then it is your turn.',
  'Dogs will not come beside a fire. Nor will a boar.',
  'Hens? You will not find those anywhere but with the farmers. They do not like to say why.',
  'When a place takes your breath away, sit a while. Nothing clears the mind like it.',
  'Make a smoke near one of their camps, and those of us who know you will come.',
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
    row(thing(learn.way.makes), `Be shown ${escapeHtml(learn.way.name)}. <span class="dim">A shown tool never fails in the making, but never gets as good as one you worked out.</span>`,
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
  if (heal) row('<img class="px" src="icons/hud/heart.svg" alt="">', 'They could see to those cuts.', `<button type="button" class="retro-btn" data-heal ${heal.ok ? '' : 'disabled'}>Be bandaged ${coin(heal.price)}</button>`);
  const ferry = sim.ferry();
  if (ferry && !ferry.back) row(thing('boat'), 'They will pole you over the river, and watch for you to come back.', `<button type="button" class="retro-btn" data-ferry ${state.gold >= ferry.price || isFree(state) ? '' : 'disabled'}>Cross ${coin(isFree(state) ? 0 : ferry.price)}</button>`);
  const use = kind.amenities.map(id => itemName(id).toLowerCase());
  const words = use.length > 1 ? `${use.slice(0, -1).join(', ')} and ${use.at(-1)}` : use[0];
  rows.push(`<p class="dim card-note">Their ${escapeHtml(words)} ${use.length > 1 ? 'are' : 'is'} yours to use while you stand here${kind.fee ? `, for ${kind.fee} coin a heat` : ''}. Open Craft.</p>`);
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
