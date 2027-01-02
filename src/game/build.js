// build.js
// Putting things up, and what it means where you put them.
//
// Nothing stands just anywhere. A field wants earth and somebody living near; a
// ladder wants a cliff you cannot climb and planks for every step of it; a net
// wants narrow water; a house wants a hut to grow out of. placementSpots says
// where, siteNotes says what the ground there would do for it.

import { neighbors, neighbor, distance } from '../world/hexgrid.js';
import { MAX_CLIMB } from '../world/pathfinding.js';
import { variantFor, TERRAIN, isWater } from '../world/tileset.js';
import { addItem, countItem, removeItem } from './inventory.js';
import { levelOf, learnWork, firstTime } from './skills.js';
import { recordBuilt, forgetBuilt, itemName, RECIPES, STRUCTURE_HP, ITEMS, homes, worldClock, isFree } from './state.js';
import { craft, checkRecipe, outputOf } from './crafting.js';
import { waterside } from './harvests.js';
import { fireFeature, isOldCamp, branchesToLight, campfireWants, isLitFire, rockBeside, knowsFireSetting } from './fires.js';
import { newField, soilOf } from './farm.js';
import { TUNING as T } from './tuning.js';

/** The widest water a bridge will span. */
export const MAX_SPAN = 9;
/** How far from a home you can keep a field: a house has somebody to walk it. */
export const FIELD_REACH = 2;
export const HOUSE_REACH = 3;

/** The tallest cliff your ladders reach: Wood Crafting 3, 4 and 5. */
export const ladderReach = state => (isFree(state) ? 99 : { 3: 3, 4: 5, 5: 99 }[levelOf(state, 'woodcrafting')] || 0);

const ladderBetween = (map, a, b) => map.structures.some(s => s.type === 'ladder'
  && ((s.from.q === a.q && s.from.r === a.r && s.to.q === b.q && s.to.r === b.r)
    || (s.to.q === a.q && s.to.r === a.r && s.from.q === b.q && s.from.r === b.r)));

const bridged = (map, q, r) => !!map.bridgeAt(q, r);

/**
 * The bridge you could lay from here across one edge: a straight run of water
 * that lands on dry ground within MAX_SPAN hexes.
 * @returns {{edge, tiles, landing, h}|null}
 */
export function bridgeSpan(map, at, edge, most = MAX_SPAN) {
  const start = map.get(at.q, at.r);
  if (!start) return null;
  const tiles = [];
  let cur = { q: at.q, r: at.r };
  for (let i = 0; i <= most; i++) {
    cur = neighbor(cur.q, cur.r, edge);
    const col = map.get(cur.q, cur.r);
    if (!col) return null;
    if (isWater(col.terrain)) {
      if (bridged(map, col.q, col.r)) return null;
      tiles.push(col);
      continue;
    }
    if (!tiles.length) return null;
    // The deck rests on the lower bank. A far bank more than a step above it
    // would leave the bridge ending at a wall, and water standing higher than
    // the deck would drown it, so neither is a crossing.
    const h = Math.min(start.h, col.h);
    if (Math.abs(start.h - col.h) > MAX_CLIMB) return null;
    if (tiles.some(t => t.h > h)) return null;
    return { edge, tiles, landing: col, h };
  }
  return null;
}

const DIRT = new Set(['grass', 'meadow', 'steppes', 'forest_floor', 'pine_floor']);

/** Is there somebody living near enough to keep a field here? */
export function homeFor(map, state, col) {
  if (isFree(state)) return true;
  const near = homes(state).some(h => distance(h.q, h.r, col.q, col.r) <= (h.item === 'house' ? HOUSE_REACH : FIELD_REACH));
  return near
    || state.built.some(b => ['hearth', 'brick_furnace'].includes(b.item) && distance(b.q, b.r, col.q, col.r) <= FIELD_REACH)
    || (map.spawn && distance(map.spawn.q, map.spawn.r, col.q, col.r) <= FIELD_REACH);
}

/** Beside trees or water: where herbs will grow. */
export const isShady = (map, col) => waterside(col, map)
  || neighbors(col.q, col.r).some(n => map.get(n.q, n.r)?.feature?.type === 'trees');

/** Narrow water: land on at least two sides of it. */
const narrow = (map, col) => neighbors(col.q, col.r).filter(n => {
  const o = map.get(n.q, n.r);
  return o && !isWater(o.terrain);
}).length >= 2;

/**
 * Columns you could put this on, from where you stand. Each may carry `rise`
 * (a ladder's), `span` (a bridge's).
 */
export function placementSpots(world, state, at, recipeId, { crop = null } = {}) {
  const { map } = world;
  const recipe = RECIPES[recipeId];
  const here = map.get(at.q, at.r);
  if (!recipe || !here) return [];
  const item = outputOf(recipe);
  const deck = bridged(map, at.q, at.r);

  if (item === 'ladder') {
    if ((isWater(here.terrain) && !deck) || here.feature?.wall) return [];
    const base = map.surfaceAt(at.q, at.r);
    const most = ladderReach(state);
    return neighbors(at.q, at.r).map(c => map.get(c.q, c.r))
      .filter(col => col && TERRAIN[col.terrain]?.walk && col.h - base > MAX_CLIMB && col.h - base <= Math.max(most, 3)
        && !ladderBetween(map, at, col))
      .map(col => ({ ...col, rise: col.h - base }));
  }

  if (item === 'bridge') {
    if (isWater(here.terrain)) return [];
    const out = [];
    for (let e = 0; e < 6; e++) {
      const span = bridgeSpan(map, at, e);
      if (span) out.push({ ...span.tiles[0], span });
    }
    return out;
  }

  const around = [{ q: at.q, r: at.r }, ...neighbors(at.q, at.r)].map(c => map.get(c.q, c.r)).filter(Boolean);

  if (item === 'net_set') {
    return around.filter(col => isWater(col.terrain) && !col.feature && !bridged(map, col.q, col.r) && narrow(map, col) && here.h - col.h <= 2);
  }

  if (recipe.on) return around.filter(col => col.feature?.type === 'structure' && col.feature.item === recipe.on);

  return around.filter(col => TERRAIN[col.terrain]?.walk && col.terrain !== 'farm' && !col.feature && !bridged(map, col.q, col.r)
    && Math.abs(col.h - here.h) <= 1
    && (col.terrain !== 'path' || ['campfire', 'palisade', 'stone_wall'].includes(item))
    && (!isOldCamp(map, col) || ['campfire', 'hearth'].includes(item))
    && (item !== 'field' || (DIRT.has(col.terrain) && homeFor(map, state, col) && (crop !== 'herb' || isShady(map, col)))));
}

/** The extra a thing costs for its size: planks for each step of a ladder, each hex of a bridge. */
export function extraFor(recipeId, spot) {
  const r = RECIPES[recipeId];
  const [per, n] = r?.perSpan ? [r.perSpan, spot?.span?.tiles.length || 1] : r?.perRise ? [r.perRise, Math.max(1, spot?.rise || 2)] : [null, 0];
  return per ? Object.fromEntries(Object.entries(per).map(([id, q]) => [id, q * n])) : null;
}

/** What this ground would do for it, in a few words, for the player choosing a hex. */
export function siteNotes(world, state, recipeId, col, crop = null) {
  const { map } = world;
  const item = outputOf(RECIPES[recipeId]) || recipeId;
  const near = (n, test) => [...neighborsWithin(map, col, n)].filter(test);
  switch (item) {
    case 'field': {
      const s = soilOf(map, col);
      const bees = near(1, c => c.feature?.item === 'hive').length;
      return [['Thin soil', 'Fair soil', 'Good soil', 'Rich soil'][Math.min(3, s)],
        ...(waterside(col, map) ? ['water beside it'] : []), ...(bees ? ['bees near'] : [])].join(', ');
    }
    case 'campfire':
    case 'hearth': {
      const rock = item === 'campfire' && rockBeside(map, col);
      return rock ? (knowsFireSetting(state) ? 'Against bare rock, so the rock will crack by morning' : 'Against bare rock') : '';
    }
    case 'watchtower': return col.h >= 5 ? "High up, so you'll see a long way" : col.h >= 3 ? 'A fair height' : "Low ground, so you won't see far";
    case 'shrine': return `It would watch over the land for ${shrineSight(col)} hexes around`;
    case 'hive': {
      const f = near(1, c => c.terrain === 'farm').length;
      const m = near(1, c => c.terrain === 'meadow').length;
      return f ? `Beside ${f} field${f > 1 ? 's' : ''}` : m ? 'Beside a meadow, so you get more honey' : 'No fields or flowers beside it';
    }
    case 'coop': {
      const f = near(1, c => c.terrain === 'farm').length;
      return f ? `Manure for ${f} field${f > 1 ? 's' : ''}` : 'No field beside it';
    }
    case 'hut':
    case 'tent_set':
    case 'house': {
      const good = near(FIELD_REACH, c => DIRT.has(c.terrain) && !c.feature && soilOf(map, c) >= 2).length;
      const wet = near(FIELD_REACH, c => isWater(c.terrain)).length;
      return `${good ? `Room for ${good} good field${good > 1 ? 's' : ''} close by` : 'No good soil close by'}${wet ? ', and water nearby' : ''}`;
    }
    default: return '';
  }
}

export function* neighborsWithin(map, at, n) {
  for (let dq = -n; dq <= n; dq++) {
    for (let r = at.r - n - 1; r <= at.r + n + 1; r++) {
      const c = map.get(at.q + dq, r);
      if (c && distance(c.q, c.r, at.q, at.r) <= n) yield c;
    }
  }
}

/** How far a shrine keeps watch for finds: further, the higher it stands. */
export const shrineSight = col => 2 + Math.floor((col?.h || 0) / 3);

/** Every check that has to do with the place as well as the recipe. */
export function checkBuild(world, state, at, recipeId, target, ctx = {}, opts = {}) {
  const spot = placementSpots(world, state, at, recipeId, opts).find(c => c.q === target.q && c.r === target.r);
  if (!spot) return { ok: false, reasons: [whyNot(world, state, target, recipeId, opts)] };
  if (spot.rise > ladderReach(state)) return { ok: false, spot, reasons: [`That's ${spot.rise} steps up. You can't make a ladder that long yet.`] };
  const extra = extraFor(recipeId, spot);
  const seed = RECIPES[recipeId].seed && opts.crop ? { [opts.crop]: RECIPES[recipeId].seed } : null;
  const need = { ...(extra || {}), ...(seed || {}) };
  const check = checkRecipe(state, recipeId, ctx, Object.keys(need).length ? need : null);
  // The old camp still has dry wood in it.
  if (recipeId === 'campfire' && isOldCamp(world.map, target)) {
    const wants = campfireWants(state, 1);
    if (!wants) return { ...check, ok: true, reasons: [], spot, need, old: true };
  }
  if (RECIPES[recipeId].seed && !opts.crop) return { ok: false, spot, reasons: ['You need something to sow.'] };
  return { ...check, spot, need };
}

function whyNot(world, state, target, recipeId, opts) {
  const col = world.map.get(target.q, target.r);
  switch (outputOf(RECIPES[recipeId])) {
    case 'ladder': return 'A ladder has to lean against a cliff you cannot climb.';
    case 'bridge': return 'A bridge has to start at the water\u2019s edge and reach the other side.';
    case 'net_set': return 'A net goes across narrow water, with a bank on both sides.';
    case 'house': return 'You can only build a house where your hut already stands.';
    case 'brick_furnace': return 'You can only build a brick furnace where a hearth already stands.';
    case 'field':
      if (col && DIRT.has(col.terrain) && !homeFor(world.map, state, col)) return "That's too far from your home to look after.";
      if (opts.crop === 'herb') return 'Herbs only grow in the shade, beside trees or water.';
      return 'Nothing would grow there.';
    default: return 'Too far, or the ground is wrong.';
  }
}

/**
 * Craft a 'build' recipe and put the result on a column.
 * @returns {{ok, message, column?, levels?, broke?}}
 */
export function build(world, state, at, recipeId, target, ctx = {}, opts = {}) {
  const { map } = world;
  const col = map.get(target.q, target.r);
  if (!col) return { ok: false, message: 'Nothing to build on.' };
  const check = checkBuild(world, state, at, recipeId, target, ctx, opts);
  if (!check.ok) return { ok: false, message: check.reasons[0], reasons: check.reasons };
  const { spot } = check;
  const item = outputOf(RECIPES[recipeId]);

  let result;
  if (check.old && !isFree(state)) {
    removeItem(state, 'branch', 1);
    result = { ok: true, broke: [], levelsGained: learnWork(state, 'homesteading', 'campfire', RECIPES.campfire.xp) };
    state.stats.crafted = (state.stats.crafted || 0) + 1;
  } else {
    result = craft(state, recipeId, ctx, Object.keys(check.need).length ? check.need : null, opts.rng);
    if (!result.ok) return { ok: false, message: result.reasons[0], reasons: result.reasons };
  }
  const done = (message, column = map.get(col.q, col.r)) => ({ ok: true, message, column, item, levels: result.levelsGained, broke: result.broke });

  if (item === 'ladder') {
    map.addStructure({ type: 'ladder', from: { q: at.q, r: at.r }, to: { q: col.q, r: col.r } });
    recordBuilt(state, item, at.q, at.r);
    return done("The ladder's up, and it reaches the top.", map.get(at.q, at.r));
  }
  if (item === 'bridge') {
    const tiles = spot.span.tiles.map(t => ({ q: t.q, r: t.r }));
    map.addStructure({ type: 'bridge', edge: spot.span.edge, h: spot.span.h, tiles });
    recordBuilt(state, item, tiles[0].q, tiles[0].r);
    return done('You lay a bridge across the water.', col);
  }
  if (item === 'field') {
    liftSnare(state, col);
    newField(map, state, col, opts.crop);
    firstTime(state, `crop:${opts.crop}`, `The first ${opts.crop}`);
    recordBuilt(state, 'field', col.q, col.r);
    return done("I've dug the field over and sown it.");
  }

  if (RECIPES[recipeId].on) {
    const old = col.feature;
    forgetBuilt(state, col.q, col.r);
    const hp = STRUCTURE_HP[item];
    const stash = old.stash ? [...old.stash, ...Array(Math.max(0, (ITEMS[item].stash || 0) - old.stash.length)).fill(null)] : undefined;
    col.feature = { type: 'structure', item, name: itemName(item), hp, maxHp: hp, ...(stash ? { stash } : {}),
      ...(item === 'brick_furnace' ? { fuelUntil: Math.max(old.fuelUntil || 0, worldClock(state) + T.logTurns), litAt: worldClock(state) } : {}) };
    recordBuilt(state, item, col.q, col.r);
    return done(item === 'house' ? "It's taken me half the day, but now I've got a house." : "I've closed the hearth in with brick and built the chimney up. It burns so much hotter like this.");
  }

  if (item === 'campfire' || item === 'hearth') {
    liftSnare(state, col);
    col.feature = fireFeature(state, item, item === 'campfire' ? T.campfireTurns : T.logTurns * 2);
    state.stats.firesLit = (state.stats.firesLit || 0) + 1;
    recordBuilt(state, item, col.q, col.r);
    return done(item === 'campfire' ? "The spark's caught, and I've got a fire going." : "The hearth's built, and I've lit it.");
  }

  place(map, state, col, item, { ...opts, wild: recipeId === 'hive_wild' });
  return done(`I've finished the ${itemName(item).toLowerCase()}.`);
}

/** Whatever goes up on a hex takes the place of a snare there, and the cord comes back to you. */
function liftSnare(state, col) {
  const k = `${col.q},${col.r}`;
  if (!state.snares?.[k]) return;
  delete state.snares[k];
  addItem(state, 'cord', 1);
}

/** Stand a structure on a column. */
export function place(map, state, col, item, { lime = false, ends, wild = false } = {}) {
  let hp = STRUCTURE_HP[item] || 8;
  if (lime) hp *= 2;
  liftSnare(state, col);
  col.feature = {
    type: 'structure', item, name: itemName(item), hp, maxHp: hp,
    ...(ITEMS[item]?.wall ? { wall: true, ...(ends != null ? { ends } : {}) } : {}),
    ...(ITEMS[item]?.stand ? { stand: true } : {}),
    ...(ITEMS[item]?.stash ? { stash: new Array(ITEMS[item].stash).fill(null) } : {}),
    ...(item === 'coop' ? { feed: 0, eggs: 0 } : {}),
    ...(item === 'hive' ? { honey: 0, ...(wild ? { wild: true } : {}) } : {}),
    ...(item === 'net_set' ? { fish: 0 } : {}),
    ...(lime ? { lime: true } : {}),
  };
  recordBuilt(state, item, col.q, col.r);
  return col;
}

/** Lay a wall in lime: the masons' secret, and twice the wall. */
export function limeWall(state, col) {
  const f = col?.feature;
  if (!['stone_wall', 'stone_furnace', 'house', 'shrine'].includes(f?.item) || f.lime) return { ok: false, message: '' };
  if (!isFree(state) && !removeItem(state, 'lime', 1)) return { ok: false, message: 'You need lime for that.' };
  f.lime = true;
  f.maxHp *= 2;
  f.hp = f.maxHp;
  return { ok: true, message: "I've filled the joints with lime. It's twice as strong now." };
}

/** Where the tent in your pack could go. */
export const tentSpots = (world, at) => {
  const here = world.map.get(at.q, at.r);
  return [{ q: at.q, r: at.r }, ...neighbors(at.q, at.r)].map(c => world.map.get(c.q, c.r))
    .filter(col => col && TERRAIN[col.terrain]?.walk && !['path', 'farm'].includes(col.terrain) && !col.feature
      && !isOldCamp(world.map, col) && Math.abs(col.h - here.h) <= 1);
};

export function pitchTent(world, state, at, target) {
  const col = tentSpots(world, at).find(c => c.q === target.q && c.r === target.r);
  if (!col) return { ok: false, message: "There's no room for a tent there." };
  if (!removeItem(state, 'tent', 1)) return { ok: false, message: "You don't have a tent." };
  place(world.map, state, col, 'tent_set');
  return { ok: true, message: "The tent's up. This is home for now.", column: col };
}

/** Roll it up again: what is in it has to fit your pack. */
export function packTent(world, state, col) {
  if (col?.feature?.item !== 'tent_set') return { ok: false, message: '' };
  if ((col.feature.stash || []).some(Boolean)) return { ok: false, message: 'Take everything out of it first.' };
  if (!addItem(state, 'tent', 1)) return { ok: false, message: 'Your pack is full.' };
  forgetBuilt(state, col.q, col.r);
  delete col.feature;
  return { ok: true, message: "I've rolled the tent up.", column: col };
}

/** Mend what the raiders knocked about, with what it is made of. */
const MEND_WITH = {
  palisade: 'log', stone_wall: 'block', watchtower: 'plank', hut: 'log', house: 'block', hearth: 'brick', brick_furnace: 'brick',
  stone_furnace: 'block', coop: 'branch', shrine: 'block', tent_set: 'hide', cart_set: 'plank',
};
export const mendCost = col => (col?.feature?.type === 'structure' && col.feature.hp < col.feature.maxHp ? MEND_WITH[col.feature.item] || null : null);
export function mend(state, col) {
  const id = mendCost(col);
  if (!id) return { ok: false, message: "There's nothing wrong with it." };
  const alt = id === 'brick' && countItem(state, 'brick') < 1 ? 'block' : id;
  if (!isFree(state) && !removeItem(state, alt, 1)) return { ok: false, message: `You need a ${itemName(id).toLowerCase()} to mend it.` };
  col.feature.hp = Math.min(col.feature.maxHp, col.feature.hp + Math.ceil(col.feature.maxHp / 2));
  return { ok: true, message: "I've mended it.", column: col };
}

/** A structure falls. A field goes back to grass; what a home held is theirs now. */
export function destroyStructure(world, state, col) {
  const f = col.feature;
  if (!f) return null;
  const item = f.type === 'field' ? 'field' : f.item;
  if (f.type === 'field') world.map.place(col.q, col.r, 'grass', col.h);
  else delete col.feature;
  forgetBuilt(state, col.q, col.r);
  return { item, loot: (f.stash || []).filter(Boolean) };
}

/** Re-pick the sprite for columns whose terrain changed under them. */
export function refreshArt(world, columns) {
  for (const col of columns) {
    if (['water', 'river', 'stream', 'path', 'farm'].includes(col.terrain)) continue;
    const v = variantFor(col.terrain, col.q, col.r);
    col.sprite = v.sprite;
    col.frame = v.frame;
  }
}

export { isLitFire };
