// discovery.js
// What the world keeps from you until you go and look, and then look again.
//
// Some things are plain from a distance: trees, a cliff, reeds along a bank. The
// rest are hidden. Every hex has its own store of finds, up to a cap set by its
// ground, and each is hidden more or less well. A look at a hex shows whatever is
// hidden less deep than you can see. How deep you can see is the point:
//
//   a first look, whatever your Mind        about a third of what is there
//   Read the Land (Homesteading 1)          a little more, and a tenth more again
//                                           for every level of Mind from then on
//   coming back on another day              a little more each time, by luck
//   from high ground                        half as deep, but everything below you
//
// So a hex is never quite finished with, and the same ground pays again when you
// come back knowing more.
//
// Everything here is decided by the world seed and the coordinates, never by a
// stateful RNG. A hex has the same finds and the same scenery whenever you look.

import { xmur3, hash2 } from '../core/rng.js';
import { neighbors, distance, toAxial } from '../world/hexgrid.js';
import { TERRAIN } from '../world/tileset.js';
import { harvestSpec, availableHarvests, waterside } from './harvests.js';
import { hasNode, NODE_HARVESTS, takenGround } from './nodes.js';
import { levelOf, readsLand, readsRock } from './skills.js';
import { createMindState, dayOf } from './state.js';
import { TUNING as T } from './tuning.js';

/** The hidden harvests, for icons and words. */
export const HIDDEN = {
  forage: { icon: 'berries', label: 'berries' },
  gather_grain: { icon: 'grain', label: 'wild grain' },
  gather_beans: { icon: 'beans', label: 'wild beans' },
  find_herb: { icon: 'herb', label: 'herbs' },
  gather_flint: { icon: 'flint', label: 'flint' },
  dig_clay: { icon: 'clay', label: 'clay' },
  fish: { icon: 'fish', label: 'fish' },
  take_log: { icon: 'log', label: 'a fallen log' },
  take_honey: { icon: 'honey', label: 'wild bees' },
  open_cache: { icon: 'chest', label: 'something buried' },
};
export const isHidden = id => id in HIDDEN;

/** How many finds a kind of ground can hold, and what they are likely to be. */
const STORE = {
  meadow:       [3, { gather_grain: 4, forage: 2, find_herb: 1.5, gather_beans: 1, none: 1 }],
  grass:        [2, { gather_grain: 2, forage: 2, gather_beans: 0.5, none: 3 }],
  steppes:      [2, { gather_flint: 1.6, gather_grain: 1, forage: 0.8, none: 2 }],
  stony:        [3, { gather_flint: 4, find_herb: 0.6, none: 2 }],
  oak_wood:     [3, { forage: 3, take_log: 2.4, find_herb: 1.6, gather_beans: 1, take_honey: 0.6, none: 1 }],
  forest_floor: [2, { forage: 2, take_log: 1.6, find_herb: 1, gather_beans: 1, none: 2 }],
  pine_wood:    [3, { take_log: 3, forage: 1, find_herb: 1, take_honey: 0.4, none: 2 }],
  pine_floor:   [2, { take_log: 2, forage: 1, find_herb: 1, none: 2 }],
};
/** And what a shore adds to it. */
const SHORE = [2, { dig_clay: 3, fish: 3.4, gather_flint: 0.8, none: 1.4 }];

/** The chance a hex keeps something buried deep. */
const CACHE_CHANCE = 0.035;

/** How far a village's knowledge of the land reaches, once you trade there. */
export const TRADE_REVEAL_RADIUS = 4;

/** An unknown vein this close to an explored hex shows as a trace. */
export const ORE_SIGN_RADIUS = 2;

// -------------------------------------------------------------- mind state

/** Fill in anything an older save is missing. */
export function ensureMind(state) {
  const fresh = createMindState();
  state.mind = { ...fresh, ...(state.mind || {}) };
  return state.mind;
}

const key = (q, r) => `${q},${r}`;

export const isExplored = (state, q, r) => key(q, r) in (state.mind?.explored || {});
export const isKnown = (state, q, r) => !!state.mind?.known?.[key(q, r)];
export const isMeditated = (state, q, r) => !!state.mind?.meditated?.[key(q, r)];

// ------------------------------------------------------------ the finds

/** A stable 0..1 roll for (world, hex, purpose). */
function roll(map, q, r, salt) {
  const s = seedSalt(map) ^ xmur3(salt)();
  return hash2(q, r, s) / 4294967296;
}

const saltCache = new Map();
function seedSalt(map) {
  const seed = String(map.seed);
  if (!saltCache.has(seed)) saltCache.set(seed, xmur3(seed)());
  return saltCache.get(seed);
}

/**
 * What this world is short of, and what it has plenty of. Two kinds of find are
 * scarce and one is not, by the seed: a world with hardly any clay wants another
 * road to a furnace than one with a bank of it behind the camp.
 */
const traitCache = new WeakMap();
export function worldTraits(map) {
  let t = traitCache.get(map);
  if (t) return t;
  const kinds = ['find_herb', 'dig_clay', 'gather_flint', 'fish', 'gather_grain', 'gather_beans', 'take_log'];
  const order = kinds.map((id, i) => [roll(map, i * 7 + 1, i * 13 + 5, 'trait'), id]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  t = { scarce: order.slice(0, 2), plenty: order[order.length - 1] };
  traitCache.set(map, t);
  return t;
}

const weigh = (map, table) => {
  const { scarce, plenty } = worldTraits(map);
  return Object.entries(table).map(([id, w]) => [id, w * (scarce.includes(id) ? T.scarce : id === plenty ? T.plenty : 1)]);
};

/** What must turn up within a short walk of where you wake, or there is no opening. */
const OPENING = [['forage', 4, 3], ['gather_flint', 6, 2], ['gather_grain', 6, 1], ['take_log', 7, 1]];
const openingCache = new WeakMap();
function openingFinds(map) {
  let sure = openingCache.get(map);
  if (sure) return sure;
  sure = new Map();
  openingCache.set(map, sure);
  if (!map.spawn) return sure;
  const near = [...map].filter(c => {
    const d = distance(c.q, c.r, map.spawn.q, map.spawn.r);
    return d >= 1 && d <= 7 && !isWaterCol(c) && !takenGround(c);
  }).sort((a, b) => roll(map, a.q, a.r, 'opening') - roll(map, b.q, b.r, 'opening'));
  for (const [id, within, n] of OPENING) {
    let left = n;
    const fits = c => (STORE[c.terrain]?.[1]?.[id] || 0) > 0;
    for (const strict of [true, false]) {
      for (const c of near) {
        if (left <= 0) break;
        if (distance(c.q, c.r, map.spawn.q, map.spawn.r) > within || (strict && !fits(c))) continue;
        const k = key(c.q, c.r);
        if (sure.has(k)) continue;
        sure.set(k, id);
        left--;
      }
    }
  }
  return sure;
}

/**
 * Everything a hex is keeping, found or not.
 * @returns {Array<{id:string, depth:number}>} `depth` 0..1: how well it is hidden.
 */
export function findsAt(map, col) {
  if (!col || takenGround(col) || isWaterCol(col)) return [];
  const cache = (resourceCache.get(map) || resourceCache.set(map, new Map()).get(map));
  const k = `${col.q},${col.r},${col.terrain},${col.h}`;
  const hit = cache.get(k);
  if (hit) return hit;

  const out = [];
  const home = !!map.spawn && map.spawn.q === col.q && map.spawn.r === col.r;
  if (!home) {
    const add = (id, depth) => {
      const have = out.find(f => f.id === id);
      if (have) have.depth = Math.min(have.depth, depth);
      else out.push({ id, depth });
    };
    const draw = ([slots, table], salt) => {
      const weights = weigh(map, table);
      const total = weights.reduce((s, [, w]) => s + w, 0);
      for (let i = 0; i < slots; i++) {
        let x = roll(map, col.q, col.r, `${salt}${i}`) * total;
        const pick = weights.find(([, w]) => (x -= w) < 0)?.[0] || 'none';
        if (pick !== 'none') add(pick, roll(map, col.q, col.r, `${salt}d${i}`));
      }
    };
    if (STORE[col.terrain]) draw(STORE[col.terrain], 'find');
    if (waterside(col, map)) draw(SHORE, 'shore');
    if (roll(map, col.q, col.r, 'cache') < CACHE_CHANCE) add('open_cache', 0.55 + 0.45 * roll(map, col.q, col.r, 'cached'));
    const sure = openingFinds(map).get(key(col.q, col.r));
    if (sure) add(sure, 0.1);
  }
  cache.set(k, out);
  return out;
}
const resourceCache = new WeakMap();

/** How deep one look goes, for this player. */
export function lookDepth(state) {
  const base = T.look + (readsLand(state) ? T.readLand + T.lookPerMind * levelOf(state, 'mind') : 0);
  return Math.min(T.lookMost, base);
}

/** The finds you know of on a hex: the ids, whatever state they are in. */
export function resourcesAt(map, col, state = null) {
  const depth = state ? (state.mind?.known?.[key(col.q, col.r)] || 0) : 1;
  return findsAt(map, col).filter(f => f.depth <= depth).map(f => f.id);
}

/**
 * Look at a hex with your own eyes. A first look, or a second on another day.
 * @returns {null | {fresh:string[]}} what this look turned up; null if you have
 *          already looked today.
 */
export function lookAt(map, state, col, { strength = 1, own = true } = {}) {
  const mind = ensureMind(state);
  const k = key(col.q, col.r);
  const day = dayOf(state).day;
  const was = mind.known[k] || 0;
  if (own) {
    if (mind.lookedOn[k] === day) return null;
    const again = mind.lookedOn[k] != null;
    mind.lookedOn[k] = day;
    mind.known[k] = Math.min(1, Math.max(was, lookDepth(state)) + (again ? T.again : 0));
  } else {
    mind.known[k] = Math.max(was, lookDepth(state) * strength);
  }
  const now = mind.known[k];
  return { fresh: findsAt(map, col).filter(f => f.depth <= now && f.depth > was).map(f => f.id) };
}

/** Would another look here, today, show you anything you have not seen? (For the bot and the tests.) */
export function moreToFind(map, state, col) {
  const now = state.mind?.known?.[key(col.q, col.r)] || 0;
  return findsAt(map, col).some(f => f.depth > now);
}

/**
 * Harvests the player can see here: the obvious ones, plus the hidden ones only
 * where this hex is known and actually has them. A hidden harvest that is not
 * there is left out entirely, blocked reasons and all, so the list never hints.
 */
export function harvestsHere(map, state, at) {
  const col = map.get(at.q, at.r);
  if (!col) return [];
  const present = new Set(resourcesAt(map, col, state));
  return availableHarvests(map, state, at)
    .filter(h => !isHidden(h.spec.id) || present.has(h.spec.id))
    // And what is taken off the ground has to be on the ground: a rock, a
    // branch, a rabbit. A thing that is regrowing stays listed, with its reason.
    .filter(h => !NODE_HARVESTS.has(h.spec.id) || !h.ok || hasNode(map, state, col, h.spec.id));
}

/** Told about the country round a place: half a look at every hex within `radius`. */
export function revealAround(map, state, q, r, radius) {
  const mind = ensureMind(state);
  const fresh = [];
  for (const col of map) {
    if (distance(col.q, col.r, q, r) > radius) continue;
    const k = key(col.q, col.r);
    const wasKnown = !!mind.known[k];
    lookAt(map, state, col, { strength: T.highGround, own: false });
    checkOreSign(map, state, col);
    if (!wasKnown) fresh.push(col);
  }
  return fresh;
}

// ------------------------------------------------------------------ scenery

export const EXPLORE_SECONDS = 1.2;
export const MEDITATION_SECONDS = 3.2;

export const TIERS = [
  { id: 'common', name: 'Common', xp: 0, meditateXp: 0, seconds: EXPLORE_SECONDS },
  { id: 'copper', name: 'Quiet', xp: 0, meditateXp: 4, seconds: EXPLORE_SECONDS },
  { id: 'silver', name: 'Serene', xp: 0, meditateXp: 7, seconds: EXPLORE_SECONDS },
  { id: 'gold', name: 'Sublime', xp: 0, meditateXp: 12, seconds: EXPLORE_SECONDS },
];

const WOODED = new Set(['oak_wood', 'pine_wood']);
const OPEN = new Set(['meadow', 'grass', 'steppes']);
const isWaterCol = c => !!c && !!TERRAIN[c.terrain]?.water;

/** Per-map facts the scenic score needs: where civilisation is, the summit. */
const worldFacts = new WeakMap();
export function factsOf(map) {
  let f = worldFacts.get(map);
  if (f) return f;
  // Where you started counts as civilisation too: it is home, and without it a
  // world that spawns you far from any road hands out "far away" on turn one.
  const civ = map.spawn && map.get(map.spawn.q, map.spawn.r) ? [map.spawn] : [];
  let summit = null;
  for (const col of map) {
    if (col.terrain === 'path' || col.feature?.type === 'village') civ.push(col);
    if (!summit || col.h > summit.h) summit = col;
  }
  f = { civ, summit, scenic: new Map() };
  worldFacts.set(map, f);
  return f;
}

/** Hex distance to the nearest road, village or the spawn; Infinity if none. */
export function distanceFromCivilisation(map, q, r) {
  let best = Infinity;
  for (const c of factsOf(map).civ) {
    const d = distance(c.q, c.r, q, r);
    if (d < best) best = d;
  }
  return best;
}

/**
 * Is this a place worth finding, and how good?
 *
 * The heuristic scores what makes a hex distinctive: standing above everything
 * round it, a sheer drop at its edge, the middle of a wood, a clearing ringed by
 * trees, a spit of land in the lake, two waters meeting, and plain remoteness.
 * Then a seeded roll scales that score, so a good spot is only *likely* to be
 * scenic, and two similar summits can come out differently. Ordinary ground
 * gets a small chance of its own so a meadow can still surprise you.
 *
 * @returns {{tier:number, name:string|null}}
 */
export function scenicOf(map, col) {
  if (!col) return { tier: 0, name: null };
  const facts = factsOf(map);
  const k = key(col.q, col.r);
  const cached = facts.scenic.get(k);
  if (cached) return cached;

  const around = neighbors(col.q, col.r).map(n => map.get(n.q, n.r));
  const land = around.filter(c => c && !isWaterCol(c));
  const scores = [];
  const add = (name, pts) => { if (pts > 0) scores.push({ name, pts }); };

  if (!isWaterCol(col)) {
    // Standing above everything nearby. Taller and more isolated is better.
    const higher = land.filter(c => c.h > col.h).length;
    if (!higher && col.h >= 5 && land.length) {
      const rise = col.h - land.reduce((s, c) => s + c.h, 0) / land.length;
      add(col === facts.summit ? 'The Summit' : 'A Peak', 1.5 + Math.min(2.5, rise * 0.5 + col.h * 0.08));
    }
    if (col.h >= 10) add('High Crag', 1.5);

    // A cliff edge you can see off.
    const drop = Math.max(0, ...land.map(c => col.h - c.h));
    if (drop >= 3) add('An Overlook', 0.8 + Math.min(1.6, (drop - 3) * 0.25));

    // The heart of a wood.
    const woods = around.filter(c => c && WOODED.has(c.terrain)).length;
    if (WOODED.has(col.terrain) && woods === 6) add('Deep Woods', 1.0);

    // A clearing with trees all round.
    if (OPEN.has(col.terrain) && woods >= 4) add('A Glade', 1.0 + (woods - 4) * 0.5);

    // Land with water on several sides.
    const wet = around.filter(isWaterCol).length;
    if (wet >= 3) add(wet >= 5 ? 'A Spit of Land' : 'The Waterside', 0.6 + (wet - 3) * 0.6);

    // Where a stream meets bigger water.
    const kinds = new Set(around.filter(isWaterCol).map(c => c.terrain));
    if (kinds.has('stream') && (kinds.has('river') || kinds.has('water'))) add('The Meeting of Waters', 1.6);

    // The edge of the world.
    if (around.some(c => !c)) add("The World's Edge", 0.4);

    // Out where nobody goes. Half the map can be roadless, so remoteness only
    // nudges a place up; on its own it is rarely enough.
    const far = distanceFromCivilisation(map, col.q, col.r);
    if (far >= 10) add('The Wilds', 0.35);
  }

  const points = scores.reduce((s, x) => s + x.pts, 0);
  const u = roll(map, col.q, col.r, 'scenic');
  const quality = points * (0.35 + 1.3 * u);

  let tier = quality >= 5.5 ? 3 : quality >= 3.4 ? 2 : quality >= 2.0 ? 1 : 0;
  let name = tier ? scores.sort((a, b) => b.pts - a.pts)[0].name : null;

  // The roof of the world is never a disappointment.
  if (col === facts.summit && !isWaterCol(col)) { tier = 3; name = 'The Summit'; }

  // A little luck anywhere on land: the quiet spot nobody would think to stop at.
  if (!tier && !isWaterCol(col) && roll(map, col.q, col.r, 'quiet') < 0.015) {
    tier = 1;
    name = 'A Quiet Spot';
  }

  const out = { tier, name };
  facts.scenic.set(k, out);
  return out;
}

/** How long standing on this hex takes to explore it, in seconds. */
export const exploreSeconds = (map, col) => TIERS[scenicOf(map, col).tier].seconds;

// ---------------------------------------------------------------- exploring

/** How many hexes away a height advantage of `drop` levels can see. */
export function sightForDrop(drop) {
  if (drop < 3) return 0;
  if (drop >= 15) return 8;
  if (drop >= 12) return 7;
  if (drop >= 9) return 6;
  if (drop >= 6) return 5;
  if (drop >= 4) return 4;
  return 3;
}

/** The summit sees furthest of all. */
const SUMMIT_SIGHT = 9;

/** How far exploring one hex sees across the country round it. Higher ground sees further. */
export function exploreRadius(map, col) {
  if (!col || isWaterCol(col) || col.h < 3) return 0;
  let adjDrop = 0;
  let underCliff = false;
  for (const n of neighbors(col.q, col.r)) {
    const c = map.get(n.q, n.r);
    if (!c) continue;
    if (col.h - c.h > adjDrop) adjDrop = col.h - c.h;
    if (c.h - col.h >= 3) underCliff = true;
  }
  // A foothill sitting under a steep cliff with no 3-level drop of its own sees nothing.
  if (underCliff && adjDrop < 3) return 0;
  // In the lowlands, gentle ground without a 3-level cliff edge sees nothing.
  if (col.h < 6 && adjDrop < 3) return 0;
  if (col === factsOf(map).summit && adjDrop >= 3) return SUMMIT_SIGHT;
  if (underCliff) return sightForDrop(adjDrop);

  let maxDrop = adjDrop;
  for (const c of map) {
    if (distance(c.q, c.r, col.q, col.r) <= 8 && col.h - c.h > maxDrop) {
      maxDrop = col.h - c.h;
    }
  }
  if (col === factsOf(map).summit && maxDrop >= 3) return SUMMIT_SIGHT;
  return sightForDrop(maxDrop);
}

/** Whether any taller ridge blocks the sightline from a vantage point to a lower hex. */
function hasLineOfSight(map, origin, target) {
  const d = distance(origin.q, origin.r, target.q, target.r);
  if (d <= 1) return true;
  const a = toAxial(origin.q, origin.r);
  const b = toAxial(target.q, target.r);
  const ax = a.aq, az = a.ar, ay = -ax - az;
  const bx = b.aq, bz = b.ar, by = -bx - bz;
  for (let i = 1; i < d; i++) {
    const t = i / d;
    const x = ax + (bx - ax) * t + 1e-6;
    const y = ay + (by - ay) * t + 1e-6;
    const z = az + (bz - az) * t - 2e-6;
    let rx = Math.round(x), ry = Math.round(y), rz = Math.round(z);
    const dx = Math.abs(rx - x), dy = Math.abs(ry - y), dz = Math.abs(rz - z);
    if (dx > dy && dx > dz) rx = -ry - rz;
    else if (dy > dz) ry = -rx - rz;
    else rz = -rx - ry;
    const mid = map.get(rx, rz + ((rx - (rx & 1)) >> 1));
    if (mid && mid.h >= origin.h) return false;
  }
  return true;
}

/** Record an ore trace on `col` if the player has Lore (Mind 3) and an unknown vein is near. */
export function checkOreSign(map, state, col) {
  if (!col || !readsRock(state)) return false;
  const mind = ensureMind(state);
  const k = key(col.q, col.r);
  if (mind.oreSigns[k]) return false;
  for (const c of map) {
    if (c.feature?.type !== 'ore' || c.feature.known || !(c.feature.remaining > 0)) continue;
    if (distance(c.q, c.r, col.q, col.r) <= ORE_SIGN_RADIUS) {
      mind.oreSigns[k] = 1;
      return true;
    }
  }
  return false;
}

/** Reveal any lower countryside overlooked by `col` that is not yet known. */
export function revealVistaFrom(map, state, col) {
  if (!col) return [];
  const mind = ensureMind(state);
  const far = levelOf(state, 'mind') >= 4 ? 1.35 : 1;      // a practised eye
  const radius = Math.round(exploreRadius(map, col) * far);
  const isSummit = col === factsOf(map).summit;
  const revealed = [];
  if (radius > 0) {
    for (const c of map) {
      const d = distance(c.q, c.r, col.q, col.r);
      if (c === col || d > radius) continue;
      const drop = col.h - c.h;
      if (drop < 3) continue;
      if (!isSummit && d > sightForDrop(drop) * far) continue;
      if (!hasLineOfSight(map, col, c)) continue;
      const fresh = !mind.known[key(c.q, c.r)];
      lookAt(map, state, c, { strength: T.highGround, own: false });
      if (fresh) revealed.push(c);
    }
  }
  return revealed;
}

/**
 * Finish exploring a hex: mark it, learn its resources, reveal surrounding
 * ground when high enough to overlook it, and note whether it is scenic.
 * Scenic Mind xp is earned by sitting down to meditate there (see meditateHex).
 *
 * @returns {null | {tier, name, first, xp, meditateXp, resources:string[], fresh:string[], oreSign:boolean, revealed:Array, radius:number}}
 *          null if you have already looked here today.
 */
export function exploreHex(map, state, q, r) {
  const mind = ensureMind(state);
  const col = map.get(q, r);
  const k = key(q, r);
  if (!col) return null;
  const first = !(k in mind.explored);
  const look = lookAt(map, state, col);
  if (!first && !look) return null;

  const { tier, name } = scenicOf(map, col);
  mind.explored[k] = tier;
  mind.surveyed[k] = tier;

  const radius = exploreRadius(map, col);
  const revealed = revealVistaFrom(map, state, col);
  const oreSign = checkOreSign(map, state, col);

  return {
    tier, name, first, xp: 0, meditateXp: TIERS[tier].meditateXp,
    resources: first ? resourcesAt(map, col, state) : look.fresh, fresh: look.fresh, oreSign, revealed, radius,
  };
}

/** Finish meditating on an explored scenic hex. Pays Mind xp once. */
export function meditateHex(map, state, q, r) {
  const mind = ensureMind(state);
  mind.meditated ||= {};
  const col = map.get(q, r);
  const k = key(q, r);
  if (!col || !isExplored(state, q, r) || mind.meditated[k]) return null;
  const { tier, name } = scenicOf(map, col);
  if (!tier) return null;
  mind.meditated[k] = 1;
  return { tier, name, xp: TIERS[tier].meditateXp };
}
