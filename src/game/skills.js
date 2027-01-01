// skills.js
// Five skills, nought to five. Every level opens something you can make or do;
// there are no empty levels.
//
// A level wants two things. Work, counted in xp; and breadth, counted in how
// many *different* things you have made in that skill (WORKS_FOR). Any of them
// will do, so a world that is short of something never locks a level; but
// twisting cord forty times does not make a carpenter. Making the same thing
// again teaches a little less each time.
//
// Mind is the slowest of the five (T.mindCurve). It comes of going and looking
// (mind.js), and a little of everything done for the first time (firstTime).

import { SKILL_INFO, SKILLS, MAX_LEVEL } from './state.js';
import { WORKS_FOR, ITEMS, RECIPES } from '../../data/game_data.js';
import { TUNING as T } from './tuning.js';

export { SKILLS, MAX_LEVEL };

export const xpToNext = (level, skill = '') => (skill === 'mind' ? T.mindCurve[level] : T.xpCurve[level]) ?? 999;
export const levelOf = (state, skill) => state.skills[skill]?.level ?? 0;
export const meetsLevel = (state, skill, level) => levelOf(state, skill) >= level;
export const skillName = skill => SKILL_INFO[skill]?.name || skill;

/** How many different things you have made in a skill. */
export const worksIn = (state, skill) => Object.keys(state.works?.[skill] || {}).length;

/** How many different things the next level wants. Mind is not made, so it wants none. */
export const worksForNext = (level, skill) => (skill === 'mind' ? 0 : WORKS_FOR[level] ?? 0);

/** Has this skill the work but not the breadth for its next level? */
export function wantsBreadth(state, skill) {
  const s = state.skills[skill];
  if (!s || s.level >= MAX_LEVEL) return 0;
  const short = worksForNext(s.level, skill) - worksIn(state, skill);
  return s.xp >= xpToNext(s.level, skill) && short > 0 ? short : 0;
}

/**
 * Award xp, rolling over as many levels as it earns.
 * @returns {number[]} the levels reached, for the UI to announce.
 */
export function addXp(state, skill, xp) {
  const s = state.skills[skill];
  if (!s) return [];
  const gained = [];
  s.xp += xp || 0;
  while (s.level < MAX_LEVEL && s.xp >= xpToNext(s.level, skill)
    && worksIn(state, skill) >= worksForNext(s.level, skill)) {
    s.xp -= xpToNext(s.level, skill);
    s.level++;
    gained.push(s.level);
  }
  if (s.level >= MAX_LEVEL) s.xp = 0;
  // Work past the level you are held at is kept, but only up to a level's worth.
  else s.xp = Math.min(s.xp, xpToNext(s.level, skill) * 1.5);
  return gained;
}

/** Something made: counts towards breadth, and teaches less each time it is made again. */
export function learnWork(state, skill, id, xp) {
  state.works ||= {};
  const w = (state.works[skill] ||= {});
  const n = w[id] || 0;
  w[id] = n + 1;
  if (!n) firstTime(state, `made:${id}`, FIRSTS[id] || `The first ${(ITEMS[id]?.name || RECIPES[id]?.name || '').toLowerCase()}`.trim());
  return addXp(state, skill, xp * (T.repeat[Math.min(n, T.repeat.length - 1)]));
}

const FIRSTS = { edge: 'An edge on a blade', fire_setting: 'Rock, split by fire', field: 'The first field' };
/**
 * Anything done for the first time clears the Mind a little (T.mindPerFirst): a
 * thing made or built, a crop sown, an old place put right, a trade tried, a kind of
 * beast or raider beaten, the river crossed, a dog won over. Once each, for good.
 */
export function firstTime(state, id, title = '') {
  state.firsts ||= {};
  if (state.firsts[id]) return;
  // The first insight is for going out and looking: firsts alone take you half way to it.
  const xp = levelOf(state, 'mind') ? T.mindPerFirst : Math.max(0, Math.min(T.mindPerFirst, T.mindCurve[0] / 2 - Object.keys(state.firsts).length * T.mindPerFirst));
  state.firsts[id] = 1;
  (state.taught ||= []).push({ skill: 'mind', first: title || 'Something new', xp, levels: addXp(state, 'mind', xp) });
}

/** Work learnt in passing, inside some other act. The page hears of a level from it at the end of the act. */
export function teach(state, skill, id, xp) {
  const levels = learnWork(state, skill, id, xp);
  if (levels.length) (state.taught ||= []).push({ skill, levels });
}

/** Plain gathering teaches a beginner, and hardly anyone after that. */
export function learnGather(state, skill, xp) {
  return addXp(state, skill, xp * (T.gatherTeaches[levelOf(state, skill)] ?? 0));
}

/** Progress towards the next level, 0..1. */
export function progress(state, skill) {
  const s = state.skills[skill];
  if (!s || s.level >= MAX_LEVEL) return 1;
  return Math.min(1, s.xp / xpToNext(s.level, skill));
}

export const abilitiesAt = (skill, level) => SKILL_INFO[skill]?.[level] || [];

export function unlockedAbilities(state, skill) {
  const out = [];
  for (let l = 0; l <= levelOf(state, skill); l++) {
    for (const line of abilitiesAt(skill, l)) out.push({ level: l, text: line });
  }
  return out;
}

/** Green-wood tongs: the carpenter who keeps a hearth gets into a forge by the back door. */
export const knowsGreenWood = state => levelOf(state, 'woodcrafting') >= 3 && levelOf(state, 'homesteading') >= 2;

/** The perk at Homesteading 1: your Mind sees what the ground is hiding. */
export const readsLand = state => levelOf(state, 'homesteading') >= 1;
/** And at Mind 3, what the rock is. */
export const readsRock = state => levelOf(state, 'mind') >= 3;

export const skillIcon = skill => `icons/skills/${skill}.svg`;
export const abilityIcon = (skill, level) => `icons/abilities/${skill}_lvl${Math.max(1, level)}.svg`;
