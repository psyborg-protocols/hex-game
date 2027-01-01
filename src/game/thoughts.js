// thoughts.js
// What crosses the Wanderer's mind, once each.
//
// Nobody tells you what to do next. But a person standing beside a cold fire
// with a branch in their hand thinks about lighting it, and these are those
// thoughts: each is said when what you have, or where you stand, would make
// anybody think it, and never again. They point at the next thing without
// ordering it, and by the second week they have nothing left to say.
//
// Pure: thoughtsAt() gives the ones that hold right now, the most pressing
// first. main.js says one at a time.

import { countItem, foodValue, maxEnergy, usedSlots, capacity, hasSeenItem } from './inventory.js';
import { levelOf } from './skills.js';
import { dayOf, homes, hasBuilt, isNight, DAY_TURNS } from './state.js';
import { distance } from '../world/hexgrid.js';
import { isWater } from '../world/tileset.js';
import { findPath } from '../world/pathfinding.js';
import { hasCart } from './cart.js';
import { insightsFree, isDull } from './ways.js';
import { armourOf } from './gear.js';
import { nestHere, beesHome } from './swarm.js';
import { kindOf } from './economy.js';
import { TIPS } from '../../data/words.js';
import { fireWithin } from './fires.js';
import { cropsToSow } from './farm.js';

const has = (s, id, n = 1) => countItem(s, id) >= n;
const lit = s => (s.stats?.firesLit || 0) > 0;
const lv = levelOf;

/** [id, when, what]. `w` is { state, map, player, near(n, test) }. */
const THOUGHTS = [
  // --- the first evening
  ['ready_to_light', w => !lit(w.state) && has(w.state, 'branch') && has(w.state, 'flint'), 'Wood, and a flint. I could get that old campfire going again...'],
  ['cold_campfire', w => !lit(w.state) && w.nearCamp(2) && !has(w.state, 'branch'), 'A dead campfire. A dry branch and a flint, and it would burn...'],
  ['need_flint', w => !lit(w.state) && has(w.state, 'branch') && !has(w.state, 'flint'), 'If only I had a flint, I could start a fire...'],
  ['need_branch', w => !lit(w.state) && has(w.state, 'flint') && !has(w.state, 'branch'), 'If only I had some wood, I could start a fire with this...'],
  ['dusk', w => w.day.day === 1 && w.day.turnInDay >= DAY_TURNS - 3 && !w.day.isNight, 'The light is going. I want to be beside a fire before dark.'],
  ['fire_anywhere', w => lit(w.state) && has(w.state, 'branch', 3) && has(w.state, 'flint') && !w.fireNear(3), 'Three branches and a flint. I can have a fire anywhere I like.'],
  ['roast', w => lit(w.state) && (has(w.state, 'meat') || has(w.state, 'fish')) && w.fireNear(1), 'Raw, it will do. Roasted, it would do twice as much.'],

  // --- the first tool, and the thing it opens
  ['insight', w => insightsFree(w.state) > 0, 'Something has come clear, sitting out here. I think I could work out how to make a tool.'],
  ['cord_first', w => has(w.state, 'reed', 2) && !has(w.state, 'cord'), 'Reeds. Twisted, they would make a cord, and most things begin with cord...'],
  ['axe_parts', w => w.state.ways?.axe && !hasSeenItem(w.state, 'stone_axe') && has(w.state, 'stone') && has(w.state, 'cord') && has(w.state, 'branch'), 'Stone, branch, cord. That is an axe, if my hands are up to it.'],
  ['planks', w => has(w.state, 'log', 2) && lv(w.state, 'woodcrafting') >= 2 && !hasSeenItem(w.state, 'plank'), 'Split along the grain, these logs would make planks.'],
  ['tent', w => has(w.state, 'hide', 2) && !homes(w.state).length, 'Hides. Stitched together over a few branches, that is a roof...'],
  ['no_home', w => w.day.day >= 3 && !homes(w.state).length && isNight(w.state), 'Another night on the ground. I should have a roof. Anything with a roof.'],

  // --- home, and what gathers round it
  ['sow', w => homes(w.state).length > 0 && lv(w.state, 'homesteading') >= 1 && !hasBuilt(w.state, 'field') && cropsToSow(w.state).length > 0, 'I have seed, and I have a home. The ground beside it wants turning.'],
  ['weeds', w => w.near(2, c => c.feature?.type === 'field' && c.feature.crop && !c.feature.ripe), 'A field looked after gives more than one left alone.'],
  ['hens', w => has(w.state, 'hen') && !hasBuilt(w.state, 'coop'), 'They will want a coop, and a fire or a dog between them and the night.'],
  ['swarm_wait', w => has(w.state, 'skep_empty') && !beesHome(w.state) && nestHere(w.map, w.state, w.player), "Half the bees are out looking for flowers. If I wait until evening, they'll all be at home."],
  ['swarm_smoke', w => has(w.state, 'skep_empty') && beesHome(w.state) && nestHere(w.map, w.state, w.player) && !w.fireNear(1), "They're all in there now. I want a campfire going right beside them before I try anything."],
  ['bees', w => (has(w.state, 'skep') || has(w.state, 'wild_skep')) && !hasBuilt(w.state, 'hive'), 'I should set this down among flowers. Or beside a field.'],
  ['bricks', w => has(w.state, 'brick', 4) && !hasBuilt(w.state, 'hearth') && !hasBuilt(w.state, 'brick_furnace'), 'Bricks enough for a hearth. A fire that is there in the morning.'],
  ['iron', w => has(w.state, 'ore') && !hasBuilt(w.state, 'stone_furnace') && !hasBuilt(w.state, 'brick_furnace'), 'Iron, asleep in a rock. It would take more fire than I have ever made.'],
  ['tongs', w => has(w.state, 'ingot') && !has(w.state, 'iron_tongs') && !has(w.state, 'wood_tongs'), 'It takes tongs to make tongs. Green wood might stand it, for a heat or two.'],

  // --- high ground, and the river
  ['look_up', w => w.here && w.here.h <= 1 && Object.keys(w.state.mind.explored).length >= 6, 'If I could get higher, I could see all around.'],
  ['look_up_2', w => w.here && w.here.h <= 2 && Object.keys(w.state.mind.explored).length >= 14 && !w.state.thoughts.high_ground, 'I should find some high ground, and get a look at the land.'],
  ['ladder_ready', w => has(w.state, 'plank', 4) && lv(w.state, 'woodcrafting') >= 3 && !hasBuilt(w.state, 'ladder'), 'I could make a ladder. There were places I could not get up to...'],
  ['river', w => w.here && w.near(1, c => c.terrain === 'river') && w.day.day >= 2, 'The river. Too deep to wade, and somebody keeps fires on the other side.'],
  ['boat_ready', w => has(w.state, 'boat') && !w.state.stats.crossed, 'It floats. There is nothing keeping me on this side but sense.'],

  // --- wear and tear
  ['hungry', w => w.state.energy <= maxEnergy(w.state) * 0.35 && foodValue(w.state) === 0, 'I am hungry, and there is nothing in my pack. Berries, if I look for them.'],
  ['hurt', w => w.state.hp <= 4 && !w.state.fight, 'That hurts. A while beside a fire would do me good.'],
  ['pack_full', w => usedSlots(w.state) >= capacity(w.state) - 1 && !w.state.worn.pack, 'My pack is nearly full. A basket of woven reeds would carry more.'],
];

/**
 * Tips, for somebody who is having a hard time of it: said again if it goes on, but only
 * `most` times and never two days running, and not once the trouble is dealt with.
 * [id, most, when => the line's key in words.js, or nothing].
 */
const LONG_DAY = 34, TIRING_DAY = 20;
const wearing = (s, id) => Object.values(s.worn || {}).includes(id) || has(s, id);
const TIPS_AT = [
  ['legs', 3, w => {
    const n = w.state.strides?.day === w.day.day ? w.state.strides.n : 0;
    if (n < LONG_DAY && !(n >= TIRING_DAY && w.state.energy <= maxEnergy(w.state) * 0.4)) return null;
    const staff = !wearing(w.state, 'staff'), boots = !wearing(w.state, 'boots');
    return staff && boots ? 'legs_both' : boots ? 'legs_boots' : staff ? 'legs_staff' : null;
  }],
  ['armour', 2, w => (w.state.stats.mauled || 0) >= 2 && !armourOf(w.state) && 'armour'],
  ['cloak', 2, w => (w.state.stats.coldNights || 0) >= 2 && !w.state.cloak && !has(w.state, 'cloak') && !homes(w.state).length && w.sells('cloak') && 'cloak'],
  ['door', 2, w => (w.state.stats.robbed || 0) >= 2 && !homes(w.state).some(h => h.item !== 'tent_set') && 'door'],
  ['axes', 1, w => (w.state.stats.axesBroken || 0) >= 3 && w.state.ways?.axe?.how !== 'taught' && w.sells('log') && 'axes'],
  ['raw', 2, w => (w.state.stats.ateRaw || 0) >= 3 && 'raw'],
  ['blunt', 2, w => has(w.state, 'bone_knife') && isDull(w.state) && !has(w.state, 'stone') && !has(w.state, 'whetstone') && 'blunt'],
];

/** The next time a thing may be said, as an id for state.thoughts, or null: `most` times, `gap` days apart. */
export function nextTime(state, id, most, gap = 2) {
  for (let i = 0; i < most; i++) {
    const day = state.thoughts?.[`${id}_${i}`];
    if (!day) return `${id}_${i}`;
    if (dayOf(state).day - day < gap) return null;
  }
  return null;
}

/** The thoughts that hold now and have not been said: [{ id, text }], the most pressing first. */
export function thoughtsAt({ state, map, player }) {
  const said = state.thoughts || {};
  const w = {
    state, map, player,
    here: map.get(player.q, player.r),
    day: dayOf(state),
    near: (n, test) => { for (const c of map) if (distance(c.q, c.r, player.q, player.r) <= n && test(c)) return true; return false; },
    nearCamp: n => distance(map.spawn.q, map.spawn.r, player.q, player.r) <= n,
    fireNear: n => !!fireWithin(map, state, player, n),
    sells: id => [...map].some(c => c.feature?.type === 'village' && kindOf(c.feature).sells.includes(id)),
  };
  const out = [];
  for (const [id, most, when] of TIPS_AT) {
    const turn = nextTime(state, id, most), line = turn && when(w);
    if (line) out.push({ id: turn, text: TIPS[line].say });
  }
  for (const [id, when, text] of THOUGHTS) if (!said[id] && when(w)) out.push({ id, text });
  return out;
}
export const THOUGHT_IDS = THOUGHTS.map(t => t[0]);

/** Why you cannot get there, in the Wanderer's words, and what would do it. */
export function unreachable(state, map, player, col) {
  // With the cart left behind there would be a way.
  if (col && hasCart(state) && findPath(map, player, col, { boat: has(state, 'boat') })) {
    return { text: has(state, 'boat') && !findPath(map, player, col, {}) ? "The cart won't fit in the boat. I'd have to leave it on the bank and come back for it." : "I can't get the cart up a ladder. I'd have to leave it at the bottom and come back for it.", cart: true };
  }
  if (col && isWater(col.terrain)) {
    return { note: 'river', text: has(state, 'plank', 4) ? 'Too deep to wade. With enough planks I could lay a bridge where it narrows.' : 'Too deep to wade. A boat would carry me over. Or a friend with one.' };
  }
  const drop = col ? col.h - map.surfaceAt(player.q, player.r) : 0;
  if (drop <= 1) return { note: 'river', text: 'I see no way there on foot. The river, or a cliff, is in between.' };
  const l = lv(state, 'woodcrafting');
  if (l >= 3) return { note: 'heights', text: 'Too high to climb. Standing at its foot, I could raise a ladder against it.' };
  if (hasSeenItem(state, 'plank')) return { note: 'heights', text: 'Too high to climb. I have the planks for a ladder, but not yet the hands to make one that would hold me.' };
  return { note: 'heights', text: 'Too high to climb. A ladder would do it, one day.' };
}

/** What finding a thing looks like, as you would see it. */
export const FIND_WORDS = {
  forage: 'There\u2019s a berry bush here.',
  gather_grain: 'Wild grain grows here.',
  gather_beans: 'Wild beans, climbing up whatever they can.',
  find_herb: 'Herbs grow here.',
  gather_flint: 'There\u2019s flint on the ground here.',
  dig_clay: 'The bank here is good clay.',
  fish: 'Fish are rising here.',
  take_honey: 'Bees, going in and out of a hollow tree.',
  take_log: 'A fallen trunk, still sound. No axe needed for that.',
  open_cache: 'The ground has been dug here, and filled in again.',
};
