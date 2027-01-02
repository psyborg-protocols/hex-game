// places.js
// The old places: seven of them, five in any world, no two alike.
//
// Each is a thing somebody left, that you can see before you can use. What opens
// it is always a mix, and always more than one mix (PLACES[id].ways); what it
// gives, nothing else gives.

import { distance, neighbors } from '../world/hexgrid.js';
import { PLACES } from '../../data/game_data.js';
import { itemName, recordBuilt, isFree } from './state.js';
import { addItem, countItem, removeItem, spend, canSpend, lentCount } from './inventory.js';
import { addXp, learnWork, levelOf, skillName } from './skills.js';
import { revealAround, isKnown } from './discovery.js';
import { note, answer } from './journal.js';

export { PLACES };

export const placeOf = col => (col?.feature?.type === 'place' ? { col, feature: col.feature, ...PLACES[col.feature.place], id: col.feature.place } : null);

export function allPlaces(map) {
  const out = [];
  for (const col of map) if (col.feature?.type === 'place') out.push(col);
  return out;
}

/** The old place on this hex or the next one. */
export function placeNear(map, at) {
  for (const c of [at, ...neighbors(at.q, at.r)]) {
    const p = placeOf(map.get(c.q, c.r));
    if (p) return p;
  }
  return null;
}

/** What each way of mending it wants, and what you are short of. */
export function placeWays(state, col) {
  const p = placeOf(col);
  if (!p || p.feature.done || !p.ways) return [];
  return p.ways.map((w, index) => {
    const reasons = [];
    if (!isFree(state)) {
      if (levelOf(state, w.skill) < w.level) reasons.push(`${skillName(w.skill)} ${w.level}`);
      for (const [id, n] of Object.entries(w.inputs)) {
        const have = countItem(state, id) - lentCount(state, id);
        if (have < n) reasons.push(`${n - have} ${itemName(id)}`);
      }
      if (!canSpend(state, 2)) reasons.push('Too tired. Eat something first, or rest.');
    }
    return { ...w, index, ok: !reasons.length, reasons };
  });
}

/** Mend it one of its ways. */
export function mendPlace(world, state, col, index) {
  const p = placeOf(col);
  const w = placeWays(state, col)[index];
  if (!p || !w) return { ok: false, message: '' };
  if (!w.ok) return { ok: false, message: w.reasons[0], reasons: w.reasons };
  if (!isFree(state)) {
    spend(state, 2);
    for (const [id, n] of Object.entries(w.inputs)) removeItem(state, id, n);
  }
  const res = finishPlace(world, state, col);
  res.levels = learnWork(state, w.skill, `place:${p.id}`, 10 + w.level * 5);
  return res;
}

/** It is yours, or open, or understood. What it gives comes with it. */
export function finishPlace(world, state, col) {
  const { map } = world;
  const p = placeOf(col);
  if (!p || p.feature.done) return { ok: false, message: '' };
  p.feature.done = true;
  state.mind.places[p.id] = 'done';
  const gained = [];
  for (const [id, n] of Object.entries(p.gives || {})) {
    const got = addItem(state, id, n);
    if (got) gained.push({ id, qty: got });
  }
  let revealed = [];
  if (p.vein) p.feature.remaining = p.vein;
  if (p.id === 'old_bridge') {
    const { tiles, edge, h } = p.feature.span;
    map.addStructure({ type: 'bridge', edge, h, tiles, old: true });
  }
  if (p.id === 'cold_forge') recordBuilt(state, 'stone_furnace', col.q, col.r);
  if (p.id === 'old_tower') { recordBuilt(state, 'watchtower', col.q, col.r); revealed = revealAround(map, state, col.q, col.r, 9); }
  if (p.id === 'bear_cave') { recordBuilt(state, 'cave', col.q, col.r); p.feature.stash = new Array(12).fill(null); }
  let levels = [];
  if (p.id === 'standing_stones') { state.extraInsights = (state.extraInsights || 0) + 1; levels = addXp(state, 'mind', 10); }
  if (p.id === 'lost_garden') levels = addXp(state, 'mind', 6);
  answer(state, `place:${p.id}`, p.done);
  return { ok: true, message: p.done, gained, revealed, column: col, mindLevels: levels, place: p.id };
}

/** With friends: one of you has put it right, and what there is to understand or to see from it is there for all. */
export function alsoMine(world, state, id) {
  const p = PLACES[id], col = [...world.map].find(c => c.feature?.type === 'place' && c.feature.place === id);
  if (!p || !col || state.mind.places[id] === 'done') return null;
  state.mind.places[id] = 'done';
  let levels = [], revealed = [];
  if (id === 'standing_stones') { state.extraInsights = (state.extraInsights || 0) + 1; levels = addXp(state, 'mind', 10); }
  if (id === 'lost_garden') levels = addXp(state, 'mind', 6);
  if (id === 'old_tower') revealed = revealAround(world.map, state, col.q, col.r, 9);
  answer(state, `place:${id}`, p.done);
  return { levels, revealed };
}

/** How far off you notice one: further, if it stands above you. */
const NOTICE = 5;
const NOTICE_HIGH = 9;

/** Old places, camps and heights you can make out from here for the first time. */
export function notice(world, state, at) {
  const { map } = world;
  const here = map.surfaceAt(at.q, at.r);
  const out = [];
  for (const col of landmarks(map)) {
    const d = distance(col.q, col.r, at.q, at.r);
    const f = col.feature;
    if (!f) continue;
    const near = d <= NOTICE || (d <= NOTICE_HIGH && (col.h >= here + 3 || here >= col.h + 3)) || isKnown(state, col.q, col.r);
    if (f.type === 'place' && !state.mind.places[f.place] && near) {
      state.mind.places[f.place] = 'seen';
      const e = note(state, `place:${f.place}`, PLACES[f.place].seen, { q: col.q, r: col.r });
      if (e) out.push(e);
    }
    if (f.type === 'camp' && !f.burned && (d <= NOTICE + 2 || (here >= 5 && d <= 14))) {
      const e = note(state, `camp:${col.q},${col.r}`, f.boss
        ? "There's a lot more smoke a long way back from the river. I think that's where their leader is."
        : "There's smoke on the other side of the river, and that's a much bigger fire than you'd need for cooking.", { q: col.q, r: col.r });
      if (e) out.push(e);
    }
  }
  return out;
}

const marks = new WeakMap();
function landmarks(map) {
  let m = marks.get(map);
  if (!m) { m = [...map].filter(c => ['place', 'camp'].includes(c.feature?.type)); marks.set(map, m); }
  return m;
}
