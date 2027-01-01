// fires.js
// Fires burn down, and can be seen.
//
//   campfire   three branches and a flint, anywhere. A night's warmth, a roast, a
//              pot. Then it is gone. Against a cliff it does another thing: the
//              rock cracks (Homesteading 2 and Mind 2), which is a way into stone
//              and ore for somebody with no hammer.
//   hearth     bricks or blocks. It stays, and wants wood every day.
//   furnace    of brick, it is a hearth that got hotter; of stone, it stands cold
//              and eats wood when there is iron in it (crafting.js).
//
// A light at night is seen a long way off (lightsAt): it keeps beasts back, and
// draws raiders.

import { neighbors, distance } from '../world/hexgrid.js';
import { ITEMS, STRUCTURE_HP, recordBuilt, forgetBuilt, isFree, worldClock } from './state.js';
import { countItem, removeItem, lentCount } from './inventory.js';
import { levelOf, teach } from './skills.js';
import { TUNING as T } from './tuning.js';

const FIRES = new Set(['campfire', 'hearth', 'brick_furnace']);
export const isFire = f => f?.type === 'structure' && FIRES.has(f.item);
/** A fire that is lit: warmth, a place to cook, a light in the dark. */
export const isLitFire = (state, col) => isFire(col?.feature) && !col.feature.cold;

/** Turns of burning left, or 0 when it is cold. */
export const fuelLeft = (state, col) => (isLitFire(state, col)
  ? Math.max(0, (col.feature.fuelUntil ?? worldClock(state)) - worldClock(state)) : 0);

/** Every fire burning in the world, from what you have built. */
export function litFires(map, state) {
  const out = [];
  for (const b of state.built) {
    if (!FIRES.has(b.item)) continue;
    const col = map.get(b.q, b.r);
    if (isLitFire(state, col)) out.push(col);
  }
  return out;
}
export const fireWithin = (map, state, at, n) => litFires(map, state).find(c => distance(c.q, c.r, at.q, at.r) <= n) || null;

/** What the fire still wants from you, in your own words; '' when you have it all. */
export function campfireWants(state, need = 3) {
  if (isFree(state)) return '';
  const wood = countItem(state, 'branch') - lentCount(state, 'branch') >= need;
  const flint = countItem(state, 'flint') >= 1;
  if (!wood && !flint) return "I'll need some dry branches and a flint to start that...";
  if (!wood) return need > 1 ? 'I need a few more branches...' : 'I need some wood...';
  if (!flint) return 'I need a flint to strike a spark.';
  return '';
}

/** The old ring of stones you wake beside. There is dry wood in it yet: one branch will do. */
export const isOldCamp = (map, at) => !!map.spawn && at.q === map.spawn.q && at.r === map.spawn.r;
export const branchesToLight = (map, at) => (isOldCamp(map, at) ? 1 : 3);

export function fireFeature(state, item, turns) {
  const hp = STRUCTURE_HP[item];
  return { type: 'structure', item, name: ITEMS[item].name, hp, maxHp: hp, fuelUntil: worldClock(state) + turns, litAt: worldClock(state) };
}

// ------------------------------------------------------------- feeding

/** Wood you could put on: { log, branch } to spare. */
const woodOf = state => ({ log: countItem(state, 'log') - lentCount(state, 'log'), branch: countItem(state, 'branch') - lentCount(state, 'branch') });

/** Would this fire take a piece of wood you have? */
export function feedable(state, col) {
  const f = col?.feature;
  if (!isFire(f)) return false;
  const camp = f.item === 'campfire';
  const left = f.cold ? 0 : Math.max(0, f.fuelUntil - worldClock(state));
  const have = isFree(state) ? { log: 1, branch: 1 } : woodOf(state);
  if (camp) return have.branch > 0 && left + T.branchTurns <= T.campfireTurns + 6;
  return (have.log > 0 && left + T.logTurns <= T.hearthMost + T.logTurns / 2) || (have.branch > 0 && left + T.branchTurns <= T.hearthMost);
}

/**
 * Put wood on. A hearth takes logs (a day each) or branches (a quarter of one),
 * up to ten days; a campfire a branch or two to see it through to morning.
 * @returns {{ok, message, turns?, column?}}
 */
export function feedFire(world, state, col) {
  const f = col?.feature;
  if (!isFire(f)) return { ok: false, message: '' };
  const turn = worldClock(state);
  const camp = f.item === 'campfire';
  const most = camp ? T.campfireTurns + 6 : T.hearthMost;
  const have = isFree(state) ? { log: 99, branch: 99 } : woodOf(state);
  let left = f.cold ? 0 : Math.max(0, f.fuelUntil - turn);
  if (left + T.branchTurns > most) return { ok: false, message: "There's no room for any more wood on it." };
  if (have.log < 1 && have.branch < 1) return { ok: false, message: 'I need some wood...' };
  let added = 0;
  const put = (id, turns, atMost) => {
    let n = 0;
    while (n < atMost && have[id] > 0 && left + turns <= most + turns / 2) { have[id]--; n++; left += turns; added += turns; }
    if (n && !isFree(state)) removeItem(state, id, n);
  };
  if (camp) put('branch', T.branchTurns, 1);
  else {
    put('log', T.logTurns, 5);
    if (!added) put('branch', T.branchTurns, 8);
  }
  if (!added) return { ok: false, message: "There's no room for any more wood on it." };
  const wasCold = !!f.cold;
  f.cold = false;
  f.fuelUntil = turn + left;
  if (wasCold) recordBuilt(state, f.item, col.q, col.r);
  return { ok: true, turns: added, column: col, message: wasCold ? "It's burning again." : 'That should keep it going for a while.' };
}

// ------------------------------------------------------- cracking the rock

/** Do you know that a fire against rock will split it? */
export const knowsFireSetting = state => levelOf(state, 'homesteading') >= 2 && levelOf(state, 'mind') >= 2;

/** The rock face a fire here would heat: a vein first, else the tallest cliff. */
export function rockBeside(map, col) {
  let best = null;
  for (const n of neighbors(col.q, col.r)) {
    const o = map.get(n.q, n.r);
    if (!o) continue;
    const vein = (o.feature?.type === 'ore' && o.feature.remaining > 0)
      || (o.feature?.type === 'place' && o.feature.place === 'old_mine' && o.feature.done && o.feature.remaining > 0);
    if (!vein && o.h - col.h < 2) continue;
    if (!best || (vein && !best.vein) || (vein === best.vein && o.h > best.col.h)) best = { col: o, vein };
  }
  return best;
}

/** A fire has stood against the rock long enough: the face splits. */
function crackRock(map, state, col) {
  const f = col.feature;
  if (f.cracked || !knowsFireSetting(state)) return null;
  if (worldClock(state) - (f.litAt ?? worldClock(state)) < T.crackRockTurns) return null;
  const rock = rockBeside(map, col);
  if (!rock) return null;
  f.cracked = true;
  col.cracked ||= { stone: 0, ore: 0 };
  col.cracked.stone += T.crackedStone;
  if (rock.vein) {
    const vf = rock.col.feature;
    const n = Math.min(T.crackedOre, vf.remaining);
    vf.known = true;
    vf.remaining -= n;
    col.cracked.ore += n;
    if (vf.remaining <= 0 && vf.type === 'ore') delete rock.col.feature;
  }
  teach(state, 'stoneworking', 'fire_setting', 5);
  return { type: 'cracked', q: col.q, r: col.r, ore: col.cracked.ore };
}

// --------------------------------------------------------------- burning

/**
 * Burn every fire down by the clock. A spent campfire is gone; a spent hearth
 * stands cold until it is fed. Either way it is no station any more.
 */
export function burnFires(world, state, events = []) {
  const { map } = world;
  const changed = [];
  const turn = worldClock(state);
  for (const b of [...state.built]) {
    if (!FIRES.has(b.item)) continue;
    const col = map.get(b.q, b.r);
    if (!isFire(col?.feature)) { forgetBuilt(state, b.q, b.r); continue; }
    const f = col.feature;
    const c = crackRock(map, state, col);
    if (c) { events.push(c); changed.push(col); }
    if (f.fuelUntil > turn) continue;
    const camp = f.item === 'campfire';
    if (camp) delete col.feature;
    else f.cold = true;
    forgetBuilt(state, col.q, col.r);
    changed.push(col);
    events.push({ type: 'fireOut', q: col.q, r: col.r, camp });
  }
  return changed;
}
