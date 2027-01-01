// jobs.js
// Work in the villages: half a day at a master's side for a little money, the
// trade's know-how and a perk; errands with a borrowed tool and a deadline; and,
// for those who stay, the trade's own tool.
//
// Rank comes from time served, not XP: shifts worked and errands done at that
// village (JOB_RANKS). A job is an opening, not a career: XP from it stops at
// JOB_XP_CAP, and by then your own work earns more than the wage.
//
// state.jobs:
//   lastShiftDay   the day you last worked (one shift a day, anywhere)
//   places         "q,r" -> { shifts, errandsDone, sinceErrand, firedUntil, rank }
//   gifts          job id -> true, once given
//   errand         { village, name, job, bring, lent, given, due, level } | null
//   owed           [{ village, name, items }]: lent tools kept past a deadline
//   bedDay         the day whose night you sleep free at the inn you worked

import {
  VILLAGE_JOBS, JOB_RANKS, JOB_XP_CAP, JOB_SHIFT_TURNS, JOB_XP_PER_SHIFT,
} from '../../data/game_data.js';
import { DAY_TURNS, TURNS_PER_DAY, dayOf, moonOf, itemName } from './state.js';
import { addXp, levelOf, learnWork } from './skills.js';
import { addItem, removeItem, countItem, hasRoomFor, lentCount } from './inventory.js';
import { villageKey, isRaided, sellPrice, kindOf, isTrusted } from './economy.js';

export { JOB_SHIFT_TURNS };

/** Turns you have to bring an errand back: two days. */
export const ERRAND_TURNS = 2 * TURNS_PER_DAY;
/** Let go for missing a deadline: no work there for three days. */
export const FIRED_TURNS = 3 * TURNS_PER_DAY;
/** Once an apprentice, the chance a finished shift ends with an errand. */
export const ERRAND_CHANCE = 0.4;
/** ...and it is certain after this many shifts there without one. */
export const ERRAND_EVERY = 3;
/** What a Journeyman pays for the village's own goods. */
export const STAFF_PRICE = 0.75;
/** The inn's evening shift starts in the last turns of the afternoon (turn in day). */
export const INN_FROM = DAY_TURNS - 3;
export const INN_TO = DAY_TURNS - 1;
/** A day shift needs this many daylight turns left to start. */
const DAY_START_BY = DAY_TURNS - JOB_SHIFT_TURNS;

export function ensureJobs(state) {
  state.jobs ||= {};
  const j = state.jobs;
  j.places ||= {};
  j.gifts ||= {};
  j.owed ||= [];
  if (j.errand === undefined) j.errand = null;
  return j;
}

/** The job a village offers, if any (herbalists don't hire). */
export const jobOf = feature => (feature?.type === 'village' ? VILLAGE_JOBS[feature.kind] || null : null);

function place(state, key) {
  const j = ensureJobs(state);
  j.places[key] ||= { shifts: 0, errandsDone: 0, sinceErrand: 0, firedUntil: -1 };
  return j.places[key];
}

/** 'hand' | 'apprentice' | 'journeyman' at the village at `key`. */
export function rankAt(state, key) {
  const p = ensureJobs(state).places[key];
  if (!p) return 'hand';
  const jm = JOB_RANKS.journeyman;
  if (p.shifts >= jm.shifts && p.errandsDone >= (jm.errands || 0)) return 'journeyman';
  if (p.shifts >= JOB_RANKS.apprentice.shifts) return 'apprentice';
  return 'hand';
}

export const RANK_NAMES = { hand: 'Hand', apprentice: 'Apprentice', journeyman: 'Journeyman' };

/** Gold for a full shift at this rank. */
export const payFor = (job, rank) => job.pay + (rank === 'apprentice' ? 1 : rank === 'journeyman' ? 2 : 0);

/** Does the work still teach you? Not past the cap. */
export const teaches = (state, job) => !!job.skill && levelOf(state, job.skill) < JOB_XP_CAP;

/** A Journeyman's price for one of the village's own goods. */
export function staffPrice(state, col, itemId, price) {
  if (rankAt(state, villageKey(col.q, col.r)) !== 'journeyman') return price;
  if (!kindOf(col.feature).sells.includes(itemId)) return price;
  return Math.max(1, Math.floor(price * STAFF_PRICE));
}

/** Can you work a shift here now? { ok, job, key } or { ok: false, reason }. */
export function canWork(state, col) {
  const job = jobOf(col?.feature);
  if (!job) return { ok: false, reason: 'Nobody here is hiring.' };
  // A village puts a stranger to no work: trust comes first, from the favour.
  if (!isTrusted(state, col.q, col.r)) return { ok: false, reason: 'They do not take on strangers.' };
  const key = villageKey(col.q, col.r);
  const j = ensureJobs(state);
  const p = j.places[key];
  const turn = Math.floor(state.turn || 0);
  if (p && p.firedUntil > turn) {
    return { ok: false, reason: `The ${job.master} turns away from you. You will not be taken on here again for some days yet.` };
  }
  if (isRaided(state, col.q, col.r)) return { ok: false, reason: 'The raiders have been through. Nobody is working today.' };
  const { day, turnInDay } = dayOf(state);
  if (j.lastShiftDay === day) return { ok: false, reason: 'You have worked your half-day. The rest of it is your own.' };
  if (job.shift === 'evening') {
    const m = moonOf(state);
    if (m.phase !== 'fair') return { ok: false, reason: 'Not tonight. The whole village is barring its doors against the raid.' };
    if (turnInDay < INN_FROM) return { ok: false, reason: 'The supper trade starts late in the afternoon. Come back then.' };
    if (turnInDay > INN_TO) return { ok: false, reason: 'The supper trade is already under way. Come back tomorrow afternoon.' };
  } else if (turnInDay > DAY_START_BY) {
    return { ok: false, reason: turnInDay >= DAY_TURNS
      ? 'The workshop is shut for the night. Come back in the morning.'
      : 'Too little daylight left for a half-day\'s work. Come back in the morning.' };
  }
  return { ok: true, job, key };
}

/** Clock in: the day's shift is spent, whether you finish it or not. */
export function startShift(state, col) {
  const check = canWork(state, col);
  if (!check.ok) return check;
  ensureJobs(state).lastShiftDay = dayOf(state).day;
  return {
    ok: true,
    shift: { key: check.key, job: check.job, name: col.feature.name, turns: JOB_SHIFT_TURNS, done: 0, hp: state.hp },
  };
}

/**
 * Clock out. A full shift (`shift.done >= shift.turns`) pays in full and counts
 * for rank, trust, the gift and errands; a cut-short one pays for the turns put in.
 * Returns what happened, for the UI to say.
 */
export function endShift(state, col, shift, rng = Math.random) {
  const { job, key } = shift;
  const full = shift.done >= shift.turns;
  const p = place(state, key);
  const before = rankAt(state, key);
  const out = { full, job, gold: 0, goods: [], xp: 0, levels: [], trusted: false, rank: before, promoted: null, gift: null, errand: null, bed: false };

  out.gold = full ? payFor(job, before) : Math.floor(payFor(job, before) * shift.done / shift.turns);
  state.gold = (state.gold || 0) + out.gold;
  if (!full) return out;

  for (const [id, qty] of Object.entries(job.goods || {})) {
    const n = addItem(state, id, qty);
    if (n) out.goods.push({ id, qty: n });
  }
  if (teaches(state, job)) {
    out.xp = JOB_XP_PER_SHIFT;
    // Half a day in a workshop is one more thing you have had your hands on.
    out.levels = learnWork(state, job.skill, `job:${job.id}`, JOB_XP_PER_SHIFT);
  }
  if (job.bed) {
    ensureJobs(state).bedDay = dayOf(state).day;
    ensureJobs(state).bedAt = key;
    out.bed = true;
  }

  p.shifts += 1;
  p.sinceErrand += 1;
  Object.assign(out, promote(state, key, job, before));

  // An apprentice is sent on errands now and then; never two at once.
  const j = ensureJobs(state);
  if (out.rank !== 'hand' && !j.errand && (p.sinceErrand >= ERRAND_EVERY || rng() < ERRAND_CHANCE)) {
    out.errand = giveErrand(state, col, job);
  }
  return out;
}

/** Rank up if the time served says so, with the gift at Journeyman. */
function promote(state, key, job, before) {
  const rank = rankAt(state, key);
  const res = { rank, promoted: rank !== before ? rank : null, gift: null };
  const j = ensureJobs(state);
  if (rank === 'journeyman' && job.gift && !j.gifts[job.id]) {
    j.gifts[job.id] = true;
    // The pack may be full; the master waits for you to make room.
    if (addItem(state, job.gift, job.giftQty || 1)) res.gift = job.gift;
    else { j.gifts[job.id] = false; res.giftWaiting = job.gift; }
  }
  return res;
}

/** The errand for your level in the trade. */
export function errandFor(state, job) {
  const skill = job.errandSkill || job.skill;
  let level = Math.max(1, Math.min(3, levelOf(state, skill)));
  // Ore wants Lore; without it, the errand a level down.
  while (level > 1 && job.errands[level]?.needs) {
    const [, s, l] = job.errands[level].needs.split(':');
    if (levelOf(state, s) >= Number(l)) break;
    level -= 1;
  }
  return { level, ...job.errands[level] };
}

/** Do you carry one of these (any-of list)? Your own, not something already lent. */
const hasAny = (state, ids) => ids.some(id => countItem(state, id) - lentCount(state, id) > 0);

/** Send the apprentice out. Lends the tools you don't have. Null if there's no room for them. */
export function giveErrand(state, col, job) {
  const e = errandFor(state, job);
  const lend = [];
  for (const entry of e.lend || []) {
    const ids = Array.isArray(entry) ? entry : [entry];
    if (!hasAny(state, ids)) lend.push(ids[0]);
  }
  if (lend.some(id => !hasRoomFor(state, id, 1))) return null;
  for (const id of lend) addItem(state, id, 1);
  const turn = Math.floor(state.turn || 0);
  const errand = {
    village: villageKey(col.q, col.r), name: col.feature.name, job: job.id, kind: col.feature.kind,
    bring: { ...e.bring }, lent: lend, given: turn, due: turn + ERRAND_TURNS, level: e.level,
  };
  ensureJobs(state).errand = errand;
  place(state, errand.village).sinceErrand = 0;
  return errand;
}

/** "4 Log, 2 Ore". */
export const bringText = bring => Object.entries(bring).map(([id, n]) => `${n} ${itemName(id)}`).join(', ');

// ----------------------------------------------------------- how people say it

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
/** Goods as a person would ask for them: [singular, plural]. */
const SPOKEN = {
  log: ['log', 'logs'], plank: ['plank', 'planks'], block: ['cut stone', 'cut stones'],
  stone: ['stone', 'stones'], ore: ['lump of ore', 'lumps of ore'], berries: ['handful of berries', 'handfuls of berries'],
  grain: ['sheaf of grain', 'sheaves of grain'], bread: ['loaf', 'loaves'], fish: ['fish', 'fish'],
  meat: ['cut of meat', 'cuts of meat'], meal: ['hot meal', 'hot meals'], bow: ['bow', 'bows'],
};

/** Tools that come in pairs, said as such: "a pair of iron tongs", "these tongs". */
const PAIRS = new Set(['wood_tongs', 'iron_tongs', 'hen']);

/** One tool, as a person would name it: "an iron axe", "a pair of iron tongs". */
export function aTool(id) {
  const name = itemName(id).toLowerCase();
  if (id === 'hen') return 'a pair of hens';
  if (PAIRS.has(id)) return `a pair of ${name}`;
  return `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`;
}

/** "four logs", "a loaf", "two cuts of meat". */
export function spokenGoods(bring) {
  const parts = Object.entries(bring).map(([id, n]) => {
    const [one, many] = SPOKEN[id] || [itemName(id).toLowerCase(), `${itemName(id).toLowerCase()}s`];
    if (n === 1) return `${/^[aeiou]/.test(one) ? 'an' : 'a'} ${one}`;
    return `${NUMBER_WORDS[n] || n} ${many}`;
  });
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0] || '';
}

/** A turn, said as a time of day: "first light", "midday", "nightfall"... */
function partOfDay(turnInDay) {
  if (turnInDay < 2) return 'first light';
  if (turnInDay < 5) return 'mid-morning';
  if (turnInDay < 8) return 'midday';
  if (turnInDay < DAY_TURNS) return 'late afternoon';
  if (turnInDay < DAY_TURNS + 2) return 'nightfall';
  if (turnInDay < DAY_TURNS + 7) return 'the dead of night';
  return 'the small hours';
}

/** When something is due, as a person would say it: "the day after tomorrow, around midday". */
export function dueText(state, due) {
  const now = Math.floor(state.turn || 0);
  if (due <= now) return 'now';
  const today = dayOf(state).day;
  const then = dayOf({ turn: due });
  const days = then.day - today;
  const when = partOfDay(then.turnInDay);
  const at = when === 'first light' || when === 'nightfall' ? `at ${when}` : `around ${when}`;
  if (days <= 0) return `today, ${at}`;
  if (days === 1) return `tomorrow, ${at}`;
  if (days === 2) return `the day after tomorrow, ${at}`;
  return `in ${NUMBER_WORDS[days] || days} days`;
}

/** What you still need for the errand: [{ id, need, have }]. */
export function errandShort(state) {
  const e = ensureJobs(state).errand;
  if (!e) return [];
  return Object.entries(e.bring).map(([id, need]) => {
    // A lent tool you are carrying back is not part of the goods.
    const have = Math.max(0, countItem(state, id) - lentCount(state, id));
    return { id, need, have };
  }).filter(x => x.have < x.need);
}

/**
 * Hand the errand in at its village: the goods go, the lent tools go back, and
 * you are paid what the goods would fetch there, plus a little.
 */
export function handIn(state, col) {
  const j = ensureJobs(state);
  const e = j.errand;
  const key = villageKey(col.q, col.r);
  if (!e || e.village !== key) return { ok: false, reason: 'You have no errand for this village.' };
  const short = errandShort(state);
  if (short.length) return { ok: false, reason: `You are still short: ${spokenGoods(Object.fromEntries(short.map(s => [s.id, s.need - s.have])))}.` };
  const job = VILLAGE_JOBS[e.kind] || jobOf(col.feature);
  let worth = 0;
  for (const [id, n] of Object.entries(e.bring)) {
    removeItem(state, id, n);
    worth += sellPrice(col.feature, id) * n;
  }
  j.errand = null;          // the tools are no longer lent...
  for (const id of e.lent) removeItem(state, id, 1); // ...because they go back
  const gold = worth + 3;
  state.gold = (state.gold || 0) + gold;
  const out = { ok: true, gold, xp: 0, levels: [], returned: e.lent, thanks: [] };
  if (job && teaches(state, job)) { out.xp = 3; out.levels = addXp(state, job.skill, 3); }
  for (const [id, qty] of Object.entries(job?.thanks || {})) {
    const n = addItem(state, id, qty);
    if (n) out.thanks.push({ id, qty: n });
  }
  const p = place(state, key);
  const before = rankAt(state, key);
  p.errandsDone += 1;
  if (job) Object.assign(out, promote(state, key, job, before));
  return out;
}

/**
 * Called as turns pass: an errand past its deadline costs you the job, and the
 * tool is owed. Returns the lapsed errand, or null.
 */
export function checkErrandDeadline(state) {
  const j = ensureJobs(state);
  const e = j.errand;
  if (!e || Math.floor(state.turn || 0) <= e.due) return null;
  j.errand = null;
  place(state, e.village).firedUntil = Math.floor(state.turn || 0) + FIRED_TURNS;
  if (e.lent.length) j.owed.push({ village: e.village, name: e.name, kind: e.kind, items: [...e.lent] });
  return e;
}

/** Take back, from pack, worn gear or stash, what you kept past a deadline. */
export function confiscate(state, col) {
  const j = ensureJobs(state);
  const key = villageKey(col.q, col.r);
  const debts = j.owed.filter(o => o.village === key);
  if (!debts.length) return [];
  j.owed = j.owed.filter(o => o.village !== key);
  const taken = [];
  for (const d of debts) {
    for (const id of d.items) {
      if (removeItem(state, id, 1)) { taken.push(id); continue; }
      const i = (state.stash || []).findIndex(s => s?.id === id);
      if (i >= 0) {
        state.stash[i].qty -= 1;
        if (state.stash[i].qty <= 0) state.stash[i] = null;
        taken.push(id);
      }
    }
  }
  return taken;
}

/** A free bed tonight: you worked the inn's evening shift today. */
export const freeBedTonight = (state, key) => {
  const j = ensureJobs(state);
  return j.bedDay === dayOf(state).day && dayOf(state).isNight && (key == null || j.bedAt === key);
};

/** Is anything you carry lent? For the pack's tags. */
export const isLentOut = (state, id) => lentCount(state, id) > 0 && countItem(state, id) <= lentCount(state, id);

// ------------------------------------------------------------- the masters

/**
 * The chance, over a whole shift, that the master says something while you
 * work: spread evenly over its turns, so a line comes now and then, not on a beat.
 */
export const MASTER_SPEAKS = 0.8;

/** What the masters say while you work, now and then. */
export const MASTER_LINES = {
  bakery: [
    "I was up at three this morning. I'm always up at three. You get used to it, and then you get old.",
    "Push it with the heel of your hand. No, harder than that. It's only dough.",
    "Don't open the oven again. I know you want to look. Everybody wants to look.",
    "The back corner burns everything. I've been meaning to fix it for eleven years.",
    "That one's a bit lopsided. We'll eat it ourselves, and nobody has to know.",
    "You've got flour all down your back. How did you even do that?",
    "There's an old man down the lane who wants his bread without a crust. I just cut it off. Don't tell him it's that easy.",
    "You're getting faster. Yesterday I could have had a nap between loaves.",
  ],
  inn: [
    "The stew goes to the table by the fire. If they say they ordered fish, they didn't.",
    "If the fishermen start telling you about the big one, just keep walking.",
    "The third stair's loose. I like it that way. I can hear who's coming down.",
    "Somebody's left a boot in the room upstairs. Just the one. I've stopped asking.",
    "You haven't dropped anything all evening. I had a boy here once who got through nine bowls in a night.",
    "Put another log on, would you? They drink more when they're warm.",
    "You're sleeping here tonight, so I'd make that bed properly if I were you.",
    "This soup's been going since spring. I just keep putting things in.",
  ],
  carpenter: [
    "You're fighting it. Turn the board round and try it from the other end.",
    "I measured that door twice, and it still doesn't shut. It's my own door, too.",
    "Leave the knot in. Nobody ever looks up at a roof beam.",
    "That's a good joint. I'd give it a pull before you go telling anyone, though.",
    "Sweep up the shavings for me, will you? My sister gets through a sack of them a week, lighting her stove.",
    "Watch your fingers. I've got nine and a half, and I was being careful.",
    "I built half the roofs you can see from here. The ones that leak are my brother's.",
    "That's oak. If you miss, it won't be the oak that breaks.",
  ],
  mason: [
    "Tap along it until it sounds different. There, hear that? That's where it'll split.",
    "You've been hitting that side for an hour. Turn it over, and it'll go in one.",
    "Bend your knees when you lift that. I didn't, and now my back can tell you when it's going to rain.",
    "It doesn't have to be pretty. It just has to be there when they come over the river.",
    "My father laid the bottom of this wall. He got one stone wrong, and I've had to look at it every day since.",
    "You're covered in dust. Please don't sneeze near the mortar.",
    "That's a good block. I'm going to put it at the front, where people can see it.",
    "I had a helper once who could carry two of those. He ate like it, too.",
  ],
  smithy: [
    "Not yet. Not yet. Now! Hit it!",
    "You'll have to speak up. Thirty years of this, and I can't hear a thing on that side.",
    "It can be black and still burn you. Everybody learns that once.",
    "Keep those bellows going. If you stop to talk, I have to start again.",
    "I dropped that on my foot the week I started. I've never dropped it since.",
    "That's not bad. I've sold worse. I won't say who to.",
    "You've got soot on your face. No, other side. Never mind, now it's both.",
    "Somebody brought me a sword to mend last week. They'd been chopping onions with it.",
  ],
};

/**
 * A line from the master, now and then: on any turn of a shift of `turns`, by
 * chance, about MASTER_SPEAKS times in all. '' when they keep their peace.
 */
export function masterLine(job, turns, rng = Math.random) {
  const lines = MASTER_LINES[job.id] || [];
  if (!lines.length || rng() >= MASTER_SPEAKS / Math.max(1, turns)) return '';
  return lines[Math.floor(rng() * lines.length)];
}

/** What the master says at the moments that matter. */
export function milestoneLine(job, what, extra = {}) {
  const m = job.master;
  switch (what) {
    case 'first': return `The ${m} looks me over. "Have you done this before? Well, never mind. Grab that and come with me."`;
    case 'trusted': return `"You're all right, you are. Come and buy from us whenever you like, and there's a bed here if you need one."`;
    case 'apprentice': return `"You keep turning up, and I've stopped checking your work. You're my apprentice now, if you'll have it."`;
    case 'journeyman': return `"There isn't much left that I can show you. You're a journeyman, and I don't say that to many people.${extra.gift ? ` ${PAIRS.has(extra.gift) ? 'These' : 'This'} ${itemName(extra.gift).toLowerCase()} ${PAIRS.has(extra.gift) ? 'are' : 'is'} for you. Go on, take ${PAIRS.has(extra.gift) ? 'them' : 'it'}."` : '"'}`;
    case 'capped': return `"You've learned everything you're going to learn from me. I've still got work for you, though, if you want it."`;
    case 'errand': {
      const tools = (extra.lent || []).map(id => itemName(id).toLowerCase()).join(' and ');
      const one = Object.values(extra.bring || {}).reduce((a, b) => a + b, 0) === 1;
      return `"Could you get me ${spokenGoods(extra.bring)}? I need ${one ? 'it' : 'them'} here ${extra.when ? `by ${extra.when}` : 'soon'}.${tools ? ` You can take my ${tools}, but I do want ${extra.lent.length > 1 || PAIRS.has(extra.lent[0]) ? 'them' : 'it'} back."` : '"'}`;
    }
    case 'handed': return `"Oh, good, you got it. I was starting to worry. Here, this is for you."`;
    case 'fired': return `"I waited and waited, and you never came. I can't give you any more work for a while."`;
    case 'taken': return `"You've still got my ${extra.items.map(id => itemName(id).toLowerCase()).join(' and ')}. I'll have ${extra.items.length > 1 || PAIRS.has(extra.items[0]) ? 'them' : 'it'} back now, please."`;
    default: return '';
  }
}
