// ways.js
// The Ways: how to make an axe, a hammer, a knife. They are not recipes you
// have but things you know, and there are two ways to know one.
//
// Taught, by a village master, for coin. A taught tool never fails in the
// making and starts out decent; but you were shown how, not why, and there is a
// ceiling to it.
//
// Worked out, by yourself, with an insight: your Mind gives you one at 1, 3 and
// 5, and the standing stones one more. The first few break in your hands. Every
// one you make is a little better than the last, to a higher ceiling than any
// master would have shown you. (That is the iterative mastery of the notes.)
//
// So nobody has all three early, and which you take first decides the game.

import { WAYS } from '../../data/game_data.js';
import { TUNING as T } from './tuning.js';
import { levelOf } from './skills.js';
import { countItem, removeItem, lentCount } from './inventory.js';
import { isFree } from './state.js';

export { WAYS };

const INSIGHT_LEVELS = [1, 3, 5];

export const insightsEarned = state => INSIGHT_LEVELS.filter(l => levelOf(state, 'mind') >= l).length + (state.extraInsights || 0);
export const waysUnknown = state => Object.keys(WAYS).filter(id => state.ways?.[id]?.how !== 'own');
/** Insights you have and have not used. None, once there is nothing left to work out. */
export const insightsFree = state => Math.min(waysUnknown(state).length, Math.max(0, insightsEarned(state) - (state.insightsSpent || 0)));

export const knowsWay = (state, id) => isFree(state) || !!state.ways?.[id];

/** Spend an insight on working a Way out for yourself (even one you were taught: now you see why). */
export function workOut(state, id) {
  if (!WAYS[id] || insightsFree(state) < 1 || state.ways?.[id]?.how === 'own') return { ok: false };
  state.insightsSpent = (state.insightsSpent || 0) + 1;
  state.ways[id] = { how: 'own', grade: state.ways[id]?.grade || 0 };
  return { ok: true, way: WAYS[id] };
}

/** A master shows you. */
export function beTaught(state, id) {
  if (!WAYS[id] || state.ways?.[id]) return { ok: false };
  state.ways[id] = { how: 'taught', grade: T.taughtGrade };
  return { ok: true, way: WAYS[id] };
}

const capOf = way => (way?.how === 'own' ? T.ownCap : T.taughtCap);

/** The chance the next one breaks in the making. */
export function failChance(state, wayId) {
  const w = state.ways?.[wayId];
  if (!w || w.how === 'taught' || isFree(state)) return 0;
  return Math.max(0, T.failAt0 - T.failPerGrade * w.grade);
}

/** Try to make one. Failing teaches you as much as not. */
export function tryMake(state, wayId, rng) {
  const w = state.ways?.[wayId] || { how: 'taught', grade: T.boughtGrade };
  const failed = rng.next() < failChance(state, wayId);
  const grade = w.grade;
  if (state.ways?.[wayId]) w.grade = Math.min(capOf(w), w.grade + 1);
  if (!failed) gradesOf(state, WAYS[wayId].makes).push({ g: grade, used: 0 });
  return { made: !failed, grade };
}

// ------------------------------------------------------------- wear

function gradesOf(state, id) {
  state.grades ||= {};
  return (state.grades[id] ||= []);
}

/** The tool in hand: how good it is and how much it has done. Bought ones are decent. */
export function toolInHand(state, id) {
  const list = gradesOf(state, id);
  const have = countItem(state, id);
  while (list.length > have) list.pop();
  while (list.length < have) list.push({ g: T.boughtGrade, used: 0 });
  return list[0] || null;
}

const WEARS = {
  stone_axe: [T.axeBreak, T.axeBreakPer],
  stone_hammer: [T.hammerBreak, T.hammerBreakPer],
  stone_knife: [T.knifeBreak, T.knifeBreakPer],
};
export const wears = id => id in WEARS;

/** The chance the next stroke breaks it. */
export function breakChance(state, id) {
  const w = WEARS[id];
  const tool = w && toolInHand(state, id);
  if (!tool) return 0;
  if (id === 'stone_axe' && tool.used >= T.axeStrokes + Math.floor(tool.g * T.axeStrokesPer)) return 1;
  const p = Math.max(0.02, w[0] - w[1] * tool.g);
  return p * (countItem(state, 'whetstone') ? T.whetstone : 1);
}

/**
 * A stroke with it. A tool that is not yours (lent, or hired) is a master's
 * tool, and holds.
 * @param share  how much of a stroke this was (a blow in a fight is half of one)
 * @returns {boolean} whether it broke
 */
export function useTool(state, id, rng, share = 1) {
  if (isFree(state) || !WEARS[id] || !countItem(state, id)) return false;
  if (lentCount(state, id) >= countItem(state, id)) return false;
  const tool = toolInHand(state, id);
  const broke = rng.next() < breakChance(state, id) * share;
  tool.used += share;
  if (!broke) return false;
  gradesOf(state, id).shift();
  removeItem(state, id, 1);
  return true;
}

/** How good a tool is, in the Wanderer's words. */
export function gradeWords(g) {
  if (g <= 0) return 'It holds together, just about.';
  if (g <= 2) return 'Better than my first.';
  if (g <= 4) return 'A decent one.';
  if (g <= 6) return 'A good one. It sits right.';
  return 'The best I know how to make.';
}

/** The chance a pot or a batch of bricks spoils in a fire. */
export function crackChance(state, where = 'campfire') {
  if (isFree(state) || where === 'village') return 0;
  const p = Math.max(0, T.crackAt0 - T.crackPerLevel * levelOf(state, 'forging'));
  return where === 'campfire' ? p : p / 2;
}
