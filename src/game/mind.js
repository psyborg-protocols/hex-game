// mind.js
// Where Mind comes from.
//
// Mostly from going places and looking, and a little from every new thing you do:
// the first fire, the first of each tool, each thing built, each crop sown (see
// firstTime in skills.js). Making it again teaches the hand and not the Mind. Of
// the rest: a little for ground you had not stood on, more for what you find in it by hand, a
// good share for country seen from a height, and most for sitting down somewhere
// worth it. There are no milestones to collect: the further and higher you go,
// the more of it there is, and that is all.

import { neighbors } from '../world/hexgrid.js';
import { addXp, levelOf } from './skills.js';
import {
  ensureMind, exploreHex, meditateHex, revealAround, revealVistaFrom, checkOreSign,
  isExplored, factsOf, distanceFromCivilisation, TIERS, TRADE_REVEAL_RADIUS,
} from './discovery.js';
import { TUNING as T } from './tuning.js';

/** For arriving at a village for the first time, and for earning its trust. */
export const VILLAGE_XP = 3;
export const TRUST_XP = 4;
export const SUMMIT_XP = 16;

const key = (q, r) => `${q},${r}`;
const moment = (kind, title, xp, extra = {}) => ({ kind, title, xp, ...extra });

function settle(state, moments, more = 0) {
  const total = moments.reduce((s, m) => s + (m.xp || 0), 0) + more;
  return { moments, levels: total ? addXp(state, 'mind', total) : [] };
}

/** You have come to a hex: villages reached, the far country, and what a height shows. */
export function onStep(world, state, at) {
  const { map } = world;
  const mind = ensureMind(state);
  const col = map.get(at.q, at.r);
  if (!col) return { revealed: [], ...settle(state, []) };
  const moments = [];
  for (const c of [col, ...neighbors(col.q, col.r).map(n => map.get(n.q, n.r))]) {
    if (c?.feature?.type !== 'village') continue;
    const k = key(c.q, c.r);
    if (mind.villages[k]) continue;
    mind.villages[k] = 1;
    moments.push(moment('village', `Arrived at ${c.feature.name}`, VILLAGE_XP));
  }
  const far = distanceFromCivilisation(map, col.q, col.r);
  if (Number.isFinite(far) && far > mind.farthest) mind.farthest = far;

  if (col === factsOf(map).summit && !mind.done.summit) {
    mind.done.summit = 1;
    moments.push(moment('summit', 'The top of the world', SUMMIT_XP));
  }
  let revealed = [];
  if (isExplored(state, col.q, col.r)) {
    checkOreSign(map, state, col);
    revealed = revealVistaFrom(map, state, col);
  }
  return { revealed, ...settle(state, moments, revealed.length * T.mindFromHeight) };
}

/** Standing still long enough, you have looked the place over. */
export function onExplored(world, state, at) {
  const found = exploreHex(world.map, state, at.q, at.r);
  if (!found) return { found: null, ...settle(state, []) };
  const moments = [];
  if (found.first && found.tier > 0) moments.push(moment('scenic', found.name, 0, { tier: found.tier, tierName: TIERS[found.tier].name }));
  const xp = (found.first ? T.mindPerHex : T.mindPerHex / 2) + found.revealed.length * T.mindFromHeight + (found.first ? 0 : found.fresh.length * T.mindPerFind);
  return { found, ...settle(state, moments, xp) };
}

/** A hidden thing taken with your own hands, for the first time on this hex. */
export function onFind(state, q, r, id) {
  const mind = ensureMind(state);
  mind.found ||= {};
  const k = `${q},${r}:${id}`;
  if (mind.found[k]) return [];
  mind.found[k] = 1;
  return addXp(state, 'mind', T.mindPerFind);
}

/** Finished sitting somewhere worth sitting. */
export function onMeditated(world, state, at) {
  const med = meditateHex(world.map, state, at.q, at.r);
  if (!med) return { meditated: null, ...settle(state, []) };
  return { meditated: med, ...settle(state, [moment('meditate', med.name, med.xp, { tier: med.tier })]) };
}

/** A village trusts you, and tells you what it knows of the country round it. */
export function onTrust(world, state, village) {
  const mind = ensureMind(state);
  const k = key(village.q, village.r);
  if (mind.traded[k]) return { revealed: [], ...settle(state, []) };
  mind.traded[k] = 1;
  const revealed = revealAround(world.map, state, village.q, village.r, TRADE_REVEAL_RADIUS + (levelOf(state, 'mind') >= 4 ? 3 : 0));
  return { revealed, ...settle(state, [moment('trade', `Trusted at ${village.feature?.name || 'the village'}`, TRUST_XP)]) };
}
