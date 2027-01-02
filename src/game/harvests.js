// harvests.js
// What the world gives you, and where.
//
// Raw materials come from the ground, never from a recipe. This table binds each
// harvest to terrain, a skill, an optional tool and an energy cost, and it is the
// one place that decides what a hex is worth walking to.

import { TERRAIN } from '../world/tileset.js';
import { neighbors } from '../world/hexgrid.js';
import { countItem } from './inventory.js';
import { isFree, worldClock } from './state.js';

/** Terrain groups the harvest table refers to. */
const OPEN = ['meadow', 'grass', 'steppes'];
const WOODED = ['oak_wood', 'pine_wood'];
const FOREST = ['forest_floor', 'pine_floor'];
const ROCKY = ['stony', 'steppes'];

const on = (...ids) => col => ids.includes(col.terrain);
const beside = pred => (col, map) =>
  neighbors(col.q, col.r).some(n => {
    const other = map.get(n.q, n.r);
    return other && pred(other);
  });
const water = col => !!TERRAIN[col.terrain]?.water;
/**
 * A shore: ground no more than a step above the water it stands beside.
 *
 * It used to be "low ground next to water", measured from the bottom of the
 * world, which called the lip of the river gorge a reed bed because the lip
 * happened to be at level two. What matters is how far down the water is.
 */
export const waterside = (col, map) => beside(o => water(o) && col.h - o.h <= 1)(col, map);

/**
 * A harvest is:
 *   where    (column, map) => boolean — is this the right ground?
 *   tool     optional any-of list; one of them must be carried
 *   yields   what you get, as { item: [min, max] }
 *   bonus    extra yields when you carry something: { tool: { item: [min,max] } }
 *   energy   what the work costs
 *   xp       what it teaches a beginner (skills.js: learnGather)
 *   regrows  turns before it is back; `once` for what never is
 *   depletes what it uses up on the hex
 */
export const HARVESTS = {
  forage: {
    id: 'forage', name: 'Pick Berries', skill: 'homesteading', xp: 0.8, energy: 0, regrows: 40,
    where: () => true,
    yields: { berries: [2, 4] },
    bonus: { basket: { berries: [1, 2] } },
    verb: 'Picking',
  },
  gather_grain: {
    id: 'gather_grain', name: 'Gather Wild Grain', skill: 'homesteading', xp: 1, energy: 0.5, regrows: 60,
    where: () => true,
    yields: { grain: [1, 3] },
    bonus: { basket: { grain: [0, 1] } },
    verb: 'Gathering',
  },
  gather_beans: {
    id: 'gather_beans', name: 'Pick Wild Beans', skill: 'homesteading', xp: 1, energy: 0.5, regrows: 60,
    where: () => true,
    yields: { beans: [1, 2] },
    bonus: { basket: { beans: [0, 1] } },
    verb: 'Picking',
  },
  find_herb: {
    id: 'find_herb', name: 'Pick Herbs', skill: 'homesteading', xp: 0.6, energy: 0.5, regrows: 60,
    where: () => true,
    yields: { herb: [1, 2] },
    bonus: { bone_knife: { herb: [0, 1] } },
    verb: 'Picking',
  },
  take_honey: {
    // Bees do not give it away: without smoke you are stung for it (sim.js).
    id: 'take_honey', name: 'Take the Honey', skill: 'homesteading', xp: 2, energy: 1, regrows: 120,
    where: () => true,
    yields: { honey: [2, 3] },
    verb: 'Reaching in',
  },
  take_log: {
    id: 'take_log', name: 'Drag Out the Log', skill: 'woodcrafting', xp: 1.5, energy: 1, once: true,
    where: () => true,
    yields: { log: [1, 2] },
    verb: 'Dragging',
  },
  open_cache: {
    id: 'open_cache', name: 'Dig It Up', skill: 'mind', xp: 3, energy: 1, once: true,
    where: () => true,
    yields: {},
    verb: 'Digging',
  },
  gather_branch: {
    id: 'gather_branch', name: 'Gather Branches', skill: 'woodcrafting', xp: 0.7, energy: 0.5, regrows: 30,
    where: on(...WOODED, ...FOREST, 'meadow'),
    yields: { branch: [2, 3] },
    verb: 'Gathering',
  },
  fell_tree: {
    id: 'fell_tree', name: 'Fell a Tree', skill: 'woodcrafting', xp: 2, energy: 1,
    where: col => col.feature?.type === 'trees' && (col.feature.remaining ?? 0) > 0,
    tool: ['iron_axe', 'stone_axe'],
    yields: { log: [1, 1] },
    bonus: { iron_axe: { log: [1, 1] } },
    depletes: 'trees',
    verb: 'Chopping',
  },
  cut_reeds: {
    id: 'cut_reeds', name: 'Cut Reeds', skill: 'woodcrafting', xp: 0.7, energy: 0.5, regrows: 48,
    where: waterside,
    yields: { reed: [2, 3] },
    bonus: { bone_knife: { reed: [1, 1] } },
    verb: 'Cutting',
  },
  dig_clay: {
    id: 'dig_clay', name: 'Dig Clay', skill: 'forging', xp: 1, energy: 0.5, bed: [6, 12],
    where: waterside,
    yields: { clay: [2, 3] },
    verb: 'Digging',
  },
  gather_stone: {
    id: 'gather_stone', name: 'Gather Stone', skill: 'stoneworking', xp: 0.7, energy: 0.5,
    where: col => !!TERRAIN[col.terrain]?.walk,
    yields: { stone: [2, 2] },
    verb: 'Gathering',
  },
  gather_flint: {
    id: 'gather_flint', name: 'Pick Flint', skill: 'stoneworking', xp: 1.2, energy: 0.5, bed: [2, 4],
    where: () => true,
    yields: { flint: [1, 2] },
    verb: 'Searching',
  },
  gather_cracked: {
    id: 'gather_cracked', name: 'Pull the Cracked Rock', skill: 'stoneworking', xp: 1.5, energy: 1,
    where: col => (col.cracked?.stone || 0) + (col.cracked?.ore || 0) > 0,
    yields: {},
    verb: 'Pulling',
  },
  hunt: {
    id: 'hunt', name: 'Set a Snare', skill: 'homesteading', xp: 1, energy: 0.5,
    where: on(...OPEN, ...WOODED, ...FOREST),
    tool: ['cord'],
    yields: {},
    verb: 'Setting',
  },
  shoot_rabbit: {
    id: 'shoot_rabbit', name: 'Shoot the Rabbit', skill: 'homesteading', xp: 2, energy: 0.5,
    where: on(...OPEN, ...WOODED, ...FOREST),
    tool: ['bow', 'yew_bow'],
    yields: { meat: [1, 1], bone: [1, 1] },
    bonus: { bone_knife: { hide: [0, 1] } },
    verb: 'Drawing',
  },
  check_snare: {
    id: 'check_snare', name: 'Check the Snare', skill: 'homesteading', xp: 2.5, energy: 0,
    where: () => true,
    yields: { meat: [1, 2], bone: [1, 1] },
    bonus: { bone_knife: { hide: [1, 1] } },
    verb: 'Checking',
  },
  fish: {
    id: 'fish', name: 'Fish', skill: 'homesteading', xp: 1.2, energy: 0.5, regrows: 6,
    where: (col, map) => beside(water)(col, map),
    tool: ['fishing_rod'],
    yields: { fish: [1, 2] },
    verb: 'Fishing',
  },
  quarry: {
    id: 'quarry', name: 'Quarry', skill: 'stoneworking', xp: 2, energy: 1.5,
    tool: ['pickaxe', 'iron_hammer', 'stone_hammer'],
    // Stone out of an exposed cliff wall, without bringing the hex down.
    where: (col, map) => beside(o => o.h - col.h >= 2 && !water(o))(col, map),
    yields: { stone: [3, 4] },
    bonus: { pickaxe: { stone: [3, 3] }, iron_hammer: { stone: [1, 1] } },
    verb: 'Quarrying',
  },
  mine_ore: {
    id: 'mine_ore', name: 'Mine Ore', skill: 'forging', xp: 3, energy: 1.5,
    tool: ['pickaxe', 'iron_hammer', 'stone_hammer'],
    // The vein has to have been found first: Read the Rock, or the old mine.
    where: (col, map) => nearbyOre(map, col) !== null,
    yields: { ore: [1, 1] },
    bonus: { pickaxe: { ore: [2, 2] } },
    depletes: 'ore',
    verb: 'Mining',
  },
};

/** A known ore vein on this hex or one next to it. */
export function nearbyOre(map, col) {
  const isVein = c => c?.feature?.remaining > 0
    && ((c.feature.type === 'ore' && c.feature.known) || (c.feature.type === 'place' && c.feature.place === 'old_mine' && c.feature.done));
  if (isVein(col)) return col;
  for (const n of neighbors(col.q, col.r)) {
    const other = map.get(n.q, n.r);
    if (isVein(other)) return other;
  }
  return null;
}

/** The adjacent column a cliff harvest would cut into: the tallest face. */
export function cliffTarget(map, col) {
  let best = null;
  for (const n of neighbors(col.q, col.r)) {
    const other = map.get(n.q, n.r);
    if (!other || other.h - col.h < 2) continue;
    if (!best || other.h > best.h) best = other;
  }
  return best;
}

/**
 * Some ground needs time to recover: a bush picked bare, game spooked off, fish
 * gone quiet. Without this, one berry hex fed you forever and nothing ever made
 * you move on.
 */
const REGROW_TEXT = {
  forage: ['The bush has been picked clean.', 'Picked clean. It will grow back eventually...'],
  gather_grain: ['The grass has been stripped of seed.', 'Stripped of seed. It will grow back eventually...'],
  gather_beans: ['The vines have been picked over.', 'Picked over. They will grow back eventually...'],
  find_herb: ['The herbs here have been picked clean.', 'Picked clean. They will grow back eventually...'],
  take_honey: ['The honeycomb is empty.', 'Empty. The bees are still making more...'],
  hunt: ["There's nobody home. Another one will move in, if I give it a day.", 'Still empty. Rabbits are never long about it, though.'],
  fish: ['The fish have gone quiet.', 'The fish have gone quiet. They will come back eventually...'],
  gather_branch: ['Nothing is left lying here.', 'Nothing left. More will fall eventually...'],
  cut_reeds: ['The reeds are cut to the stubble.', 'Cut to the stubble. They will grow back eventually...'],
};

/** What a spent hex says: plainly the first time, and that it comes back once you try again. */
export const regrowText = (id, again = false) => (REGROW_TEXT[id] || ['Nothing is left here.', 'Nothing left. It will come back eventually...'])[again ? 1 : 0];

/** A tool named the way you would say it. */
const TOOL_WORDS = {
  stone_axe: 'an axe', iron_axe: 'an axe', stone_hammer: 'a hammer', iron_hammer: 'a hammer', pickaxe: 'a hammer or a pickaxe',
  fishing_rod: 'a fishing rod', bow: 'a bow', cord: 'some cord', bone_knife: 'a knife',
};
export const toolWords = tools => TOOL_WORDS[tools[0]] || `a ${tools[0].replace(/_/g, ' ')}`;
const pickKey = (col, id) => `${col.q},${col.r}:${id}`;
export const regrowsAt = (state, col, id) => state.picked?.[pickKey(col, id)] ?? -1;
export function markPicked(state, col, id) {
  const spec = HARVESTS[id];
  if (!spec?.regrows) return;
  state.picked ||= {};
  state.picked[pickKey(col, id)] = worldClock(state) + spec.regrows;
}

export function harvestSpec(id) {
  const h = HARVESTS[id];
  if (!h) return null;
  return { energy: 1, xp: 1, ...h };
}

/** The best tool you carry for a harvest: its list is in order. */
export const toolFor = (state, spec) => (spec.tool || []).find(t => countItem(state, t) > 0) || null;

/** Every harvest the player could start right here, with why-not for the rest. */
export function availableHarvests(map, state, at) {
  const col = map.get(at.q, at.r);
  if (!col) return [];

  const out = [];
  for (const id of Object.keys(HARVESTS)) {
    const spec = harvestSpec(id);
    if (!spec.where(col, map)) continue;

    const reasons = [];
    if (isFree(state)) { out.push({ spec, ok: true, reasons, col }); continue; }

    if (spec.tool && !toolFor(state, spec)) {
      reasons.push(id === 'hunt' ? 'You need cord to set a snare.' : `You'd need ${toolWords(spec.tool)} for that.`);
    }
    const back = regrowsAt(state, col, id);
    const turn = worldClock(state);
    const spent = back > turn;
    if (spent) reasons.push(regrowText(id));
    out.push({ spec, ok: reasons.length === 0, reasons, col, ...(spent ? { regrowing: true } : {}) });
  }
  return out;
}
