// ways.js
// The Ways: how to make an axe, a hammer, a knife. They are not recipes you
// have but things you know, and there are two ways to know one.
//
// Taught, by a village master, for coin. A taught tool never fails in the
// making and starts out decent; but you were shown how, not why, and there is a
// ceiling to it.
//
// Worked out, by yourself, with an insight: your Mind gives you one at 1, 2 and
// 3, and the standing stones one more. The first few break in your hands. Every
// one you make is a little better than the last, to a higher ceiling than any
// master would have shown you. (That is the iterative mastery of the notes.)
//
// So nobody has all three early, and which you take first decides the game.
//
// The knife is the odd one out. The axe breaks on you; the knife you look after.
// It never breaks, in the making or in use: it goes dull, and any stone in the
// pack puts the edge back, and is still a stone afterwards. Each time you do it
// you do it a little better, and the edge lasts longer.

import { WAYS } from '../../data/game_data.js';
import { TUNING as T } from './tuning.js';
import { levelOf, teach } from './skills.js';
import { countItem, removeItem, addItem, lentCount, spend } from './inventory.js';
import { isFree } from './state.js';

export { WAYS };

const INSIGHT_LEVELS = [1, 2, 3];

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
  if (!w || wayId === 'knife' || w.how === 'taught' || isFree(state)) return 0;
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

export const KNIFE = 'bone_knife';

const WEARS = {
  stone_axe: [T.axeBreak, T.axeBreakPer],
  stone_hammer: [T.hammerBreak, T.hammerBreakPer],
};
export const wears = id => id in WEARS || id === KNIFE;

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
 * @returns {null|{dull:true}|{broke:string, left:?string}} what came of it. A knife goes
 *   dull. The others break; an axe leaves you its handle, and with luck its head.
 */
export function useTool(state, id, rng, share = 1) {
  if (isFree(state) || !wears(id) || !countItem(state, id)) return null;
  if (lentCount(state, id) >= countItem(state, id)) return null;
  const tool = toolInHand(state, id);
  if (id === KNIFE) {
    const was = isDull(state);
    tool.used += share;
    return !was && isDull(state) ? { dull: true } : null;
  }
  const broke = rng.next() < breakChance(state, id) * share;
  tool.used += share;
  if (!broke) return null;
  gradesOf(state, id).shift();
  removeItem(state, id, 1);
  return { broke: id, left: id === 'stone_axe' ? comesApart(state, tool.g, rng) : null };
}

// ---------------------------------------------------------------- the axe

/**
 * An axe comes apart one of two ways. The binding gives, and you have the head
 * and the handle and want only cord; or the head flies off, and you have the
 * handle. The head is where the skill went, so it keeps its grade.
 */
function comesApart(state, g, rng) {
  addItem(state, 'branch', 1);
  if (rng.next() < Math.max(0.1, T.axeHeadLost - T.axeHeadLostPer * g)) return 'handle';
  if (!addItem(state, HEAD, 1)) return 'handle';
  gradesOf(state, HEAD).push({ g, used: 0 });
  return 'head';
}
export const HEAD = 'axe_head';

/** The best head you have goes on a new handle, and is as good as it ever was. */
export function tieOn(state) {
  const heads = gradesOf(state, HEAD).sort((a, b) => b.g - a.g);
  gradesOf(state, 'stone_axe').push({ g: heads.shift()?.g ?? T.boughtGrade, used: 0 });
}

// -------------------------------------------------------------- the knife

/** How many jobs the edge on it lasts. */
export const edgeOf = state => ((toolInHand(state, KNIFE)?.g ?? 0) * T.knifeEdgePer + T.knifeEdge) / (countItem(state, 'whetstone') ? T.whetstone : 1);

/** A knife that has gone dull. A lent one is a master's, and holds its edge. */
export function isDull(state) {
  const tool = !isFree(state) && toolInHand(state, KNIFE);
  return !!tool && lentCount(state, KNIFE) < countItem(state, KNIFE) && tool.used >= edgeOf(state);
}

/** Something to put an edge on it with. It is not used up. */
export const grindstone = state => ['whetstone', 'stone'].find(id => countItem(state, id) > 0) || null;

/** Put the edge back. You learn a little each time it has really gone. */
export function sharpen(state) {
  const tool = toolInHand(state, KNIFE);
  if (!tool || !grindstone(state)) return false;
  const gone = isDull(state);
  tool.used = 0;
  // A bone edge is worked on stone, and you learn something of both.
  if (gone) teach(state, 'stoneworking', 'edge', T.edgeTeaches);
  const way = state.ways?.knife;
  if (way && gone) { way.grade = Math.min(capOf(way), way.grade + 1); tool.g = Math.max(tool.g, way.grade); }
  return true;
}

/** Before a job: with a stone in the pack a dull knife is seen to first, for a moment's work. */
export function readyKnife(state) {
  if (!countItem(state, KNIFE) || !isDull(state) || !sharpen(state)) return false;
  spend(state, T.sharpenCost);
  return true;
}

/** What your knife can take off a beast: 0 with none, less with a dull one, more once you know it well. */
export function hidesFrom(state, whole) {
  if (!countItem(state, KNIFE)) return 0;
  if (isDull(state)) return Math.floor(whole / 2);
  return whole + (whole > 1 && (toolInHand(state, KNIFE)?.g ?? 0) >= T.knifeThrift ? 1 : 0);
}

/** How good a tool is, in the Wanderer's words. */
export function gradeWords(g, id = '') {
  if (id === KNIFE) {
    if (g <= 0) return "It doesn't stay sharp for long, though.";
    if (g <= 2) return "I'm getting better at sharpening it, too.";
    if (g <= 4) return 'It stays sharp for a good while now.';
    if (g <= 7) return 'I hardly ever waste a hide any more.';
    return 'I could shave a peach with it.';
  }
  if (g <= 0) return "I'm a bit surprised it's holding together.";
  if (g <= 2) return "It's better than my first one, at least.";
  if (g <= 4) return 'This is a pretty good one.';
  if (g <= 6) return "I'm really happy with how this one came out.";
  return "I don't think I could make a better one.";
}

/** The chance a pot or a batch of bricks spoils in a fire. */
export function crackChance(state, where = 'campfire') {
  if (isFree(state) || where === 'village') return 0;
  const p = Math.max(0, T.crackAt0 - T.crackPerLevel * levelOf(state, 'forging'));
  return where === 'campfire' ? p : p / 2;
}
