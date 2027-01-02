// nodes.js
// The things on a hex you can see, and so can work.
//
// The rule this file exists for: if you can use it, you can see it. A hex does
// not "offer stone" behind a button; there is a rock lying on it, and when you
// have picked the rock up it is gone. Reeds stand on a shore until they are cut
// and grow back as stubble first. A berry bush is green when it is bare. The
// list of what a hex gives you is the list of what is drawn on it, and the way
// to take a thing is to click the thing.
//
// A node is a small record: what it is, where on the hex's top face it stands,
// which harvest takes it, and whether it is ready. Nothing here is stored with
// the map. Where nodes are is decided by the world seed and the coordinates;
// what has been taken is the only state (`state.taken` for what never comes
// back, `state.picked` for what regrows).

import { xmur3, hash2 } from '../core/rng.js';
import { neighbors, distance } from '../world/hexgrid.js';
import { TERRAIN } from '../world/tileset.js';
import { HARVESTS, regrowsAt } from './harvests.js';
import { worldClock } from './state.js';
import { resourcesAt, isKnown } from './discovery.js';

/** Where on a top face a thing on the ground may lie, as offsets from its centre. */
const OPEN_SPOTS = [
  { dx: -8, dy: 2 }, { dx: 7, dy: -3 }, { dx: 0, dy: 6 }, { dx: -3, dy: -5 },
  { dx: 9, dy: 4 }, { dx: -10, dy: -2 }, { dx: 3, dy: 1 },
];
/** Under trees the ground that shows is the front of the hex. */
const WOOD_SPOTS = [
  { dx: -9, dy: 6 }, { dx: 6, dy: 7 }, { dx: -1, dy: 9 }, { dx: 10, dy: 3 }, { dx: -11, dy: 2 },
];

const WOODED = new Set(['oak_wood', 'pine_wood', 'forest_floor', 'pine_floor']);
const OPEN = new Set(['meadow', 'grass', 'steppes']);

/** How many rocks lie on a kind of ground: the chance of any, and the most. */
const ROCKS = {
  stony:        [0.38, 2],
  steppes:      [0.22, 1],
  meadow:       [0.16, 1],
  grass:        [0.08, 1],
  forest_floor: [0.07, 1],
  pine_floor:   [0.07, 1],
  oak_wood:     [0.05, 1],
  pine_wood:    [0.05, 1],
};

/** Every hex this close to where you wake has a fair chance of a rock: an axe needs two. */
const HOME_RADIUS = 4;
const HOME_ROCKS = 0.3;

/** How much of the ground that suits a rabbit has one living in it: more of it round where you wake. */
const BURROWS = 0.10, HOME_BURROWS = 0.16, BURROWS_NEAR = 7;
/** How long after one is caught before another moves in, and after one got away before it comes out again. */
export const BURROW_EMPTY = 24, BURROW_WARY = 12;

// ------------------------------------------------------------------ rolls

const saltCache = new Map();
function seedSalt(map) {
  const seed = String(map.seed);
  if (!saltCache.has(seed)) saltCache.set(seed, xmur3(seed)());
  return saltCache.get(seed);
}
const tagCache = new Map();
function tagSalt(tag) {
  if (!tagCache.has(tag)) tagCache.set(tag, xmur3(tag)());
  return tagCache.get(tag);
}
/** A stable 0..1 roll for (world, hex, purpose). */
const roll = (map, q, r, tag) => hash2(q, r, seedSalt(map) ^ tagSalt(tag)) / 4294967296;

const key = (q, r) => `${q},${r}`;
const isWaterCol = c => !!c && !!TERRAIN[c.terrain]?.water;
const isSpawn = (map, col) => !!map.spawn && col.q === map.spawn.q && col.r === map.spawn.r;

// ------------------------------------------------------------- what is where

/** Rocks this hex started with, before anyone picked any up. */
export function rocksOn(map, col) {
  const table = ROCKS[col.terrain];
  if (!table) return 0;
  let [chance, most] = table;
  const home = map.spawn ? distance(col.q, col.r, map.spawn.q, map.spawn.r) : Infinity;
  if (home === 0) return 0;
  else if (home >= 1 && home <= HOME_RADIUS) chance = Math.max(chance, HOME_ROCKS);
  if (col.h >= 8 && (col.terrain === 'stony' || col.terrain === 'steppes')) {
    chance = Math.max(chance, 0.7);
    most = Math.max(most, 2);
  }
  if (roll(map, col.q, col.r, 'rock') >= chance) return 0;
  return 1 + Math.floor(roll(map, col.q, col.r, 'rocks') * most);
}

/** Fallen branches a hex has, when none have been gathered lately. */
function branchesOn(map, col) {
  if (isSpawn(map, col)) return 0;
  const chance = WOODED.has(col.terrain) ? 0.5 : col.terrain === 'meadow' ? 0.12 : 0;
  if (!chance || roll(map, col.q, col.r, 'branch') >= chance) return 0;
  return 1;
}

/** Does a rabbit live on this hex? A burrow stays where it is, whoever is at home. */
export function burrowOn(map, col) {
  if (isSpawn(map, col) || !HARVESTS.hunt.where(col, map)) return false;
  const near = map.spawn && distance(col.q, col.r, map.spawn.q, map.spawn.r) <= BURROWS_NEAR;
  return roll(map, col.q, col.r, 'burrow') < (near ? HOME_BURROWS : BURROWS);
}
/** Where on the hex: off to one side, so that nobody standing there is in front of it. */
export function burrowSpot(map, col) {
  const side = roll(map, col.q, col.r, 'burrowside') < 0.5 ? -1 : 1;
  return { dx: side * 8, dy: WOODED.has(col.terrain) ? 7 : 3 };
}

/** Ground that is somebody's already: nothing lies about on it to be picked up. */
export const takenGround = col => col.terrain === 'path' || col.terrain === 'farm'
  || ['structure', 'village', 'camp', 'place', 'field'].includes(col.feature?.type);
const taken = takenGround;

/**
 * Everything standing or lying on a hex.
 *
 * @returns {Array<{kind, harvest, q, r, dx, dy, ready:boolean, variant:number, on?:{q,r}}>}
 *   `q, r` is the hex you work it from. `on` is set when it is drawn somewhere
 *   else: fish show as rings on the water beside the bank you fish from.
 */
export function nodesAt(map, state, col) {
  if (!col || isWaterCol(col) || isSpawn(map, col)) return [];
  const out = [];
  const turn = worldClock(state);
  const k = key(col.q, col.r);
  const back = id => regrowsAt(state, col, id) > turn;
  const base = { q: col.q, r: col.r };

  if (col.feature?.type === 'trees' && col.feature.remaining > 0) {
    out.push({ ...base, kind: 'tree', harvest: 'fell_tree', dx: 0, dy: -6, ready: true, variant: 0 });
  }
  if (col.feature?.type === 'field' && (col.feature.ripe || !col.feature.crop)) {
    out.push({ ...base, kind: 'field', harvest: 'work_field', dx: 0, dy: 0, ready: true, variant: 0 });
  }
  const cracked = !!col.cracked && (col.cracked.stone || 0) + (col.cracked.ore || 0) > 0;
  if (cracked && taken(col)) out.push({ ...base, kind: 'cracked', harvest: 'gather_cracked', dx: 9, dy: 5, ready: true, variant: col.cracked.ore ? 1 : 0 });
  if (taken(col)) return out;

  // A burrow has its own corner of the hex, and so has a snare over one.
  const snare = state?.snares?.[k];
  const den = (snare || burrowOn(map, col)) && burrowSpot(map, col);

  // Ground spots, dealt out in a per-hex order so neighbours do not match. Everything the
  // hex began with keeps its spot, taken or not: picking up a stone must not move the bush.
  let spots = col.feature?.type === 'trees' ? WOOD_SPOTS : OPEN_SPOTS;
  if (den) spots = spots.filter(s => Math.hypot(s.dx - den.dx, s.dy - den.dy) > 7);
  const first = Math.floor(roll(map, col.q, col.r, 'spot') * spots.length);
  let used = 0;
  const place = (kind, harvest, ready, variant = 0, there = true) => {
    const s = spots[(first + used++) % spots.length];
    if (there) out.push({ ...base, kind, harvest, dx: s.dx, dy: s.dy, ready, variant });
  };

  const rocks = rocksOn(map, col), lifted = state?.taken?.[`${k}:stone`] || 0;
  for (let i = 0; i < rocks; i++) place('stone', 'gather_stone', true, Math.floor(roll(map, col.q, col.r, `rockv${i}`) * 4), i >= lifted);

  // A cut bed is still there, as stubble, so you can see it will be back.
  if (HARVESTS.cut_reeds.where(col, map)) {
    const cut = back('cut_reeds');
    const v = roll(map, col.q, col.r, 'reedv') < 0.5 ? 0 : 1;
    place('reeds', 'cut_reeds', !cut, v);
  }

  for (let i = 0; i < branchesOn(map, col); i++) place('branch', 'gather_branch', true, i, !back('gather_branch'));

  // A snare you left, whether or not anything has come to it.
  if (snare) out.push({ ...base, ...den, kind: 'snare', harvest: 'check_snare', ready: snareSprung(state, snare), variant: !snareSprung(state, snare) ? 0 : snareCaught(state, snare) ? 1 : 2 });

  // The hidden ones: only on ground you know, and only what you have looked deep enough to see.
  if (isKnown(state, col.q, col.r)) {
    const has = new Set(resourcesAt(map, col, state)), all = new Set(resourcesAt(map, col));
    const gone = id => !!state?.taken?.[`${k}:${id}`];
    // A find you have not seen yet keeps its spot too, or it would push the others about when you do.
    const find = (id, kind, { there = true, ready = true, variant = 0 } = {}) => { if (all.has(id)) place(kind, id, ready, variant, has.has(id) && there); };
    find('forage', 'berries', { ready: !back('forage'), variant: Math.floor(roll(map, col.q, col.r, 'bush') * 3) });
    if (has.has('gather_grain')) {
      out.push({ ...base, kind: 'grain', harvest: 'gather_grain', dx: 0, dy: 0, ready: !back('gather_grain'), variant: Math.floor(roll(map, col.q, col.r, 'grainv') * 4) });
    }
    find('gather_beans', 'beans', { ready: !back('gather_beans') });
    find('find_herb', 'herb', { there: !back('find_herb') });
    find('gather_flint', 'flint', { there: all.has('gather_flint') && bedLeft(map, state, col, 'gather_flint') > 0 });
    find('dig_clay', 'clay', { there: all.has('dig_clay') && bedLeft(map, state, col, 'dig_clay') > 0 });
    find('take_log', 'fallen', { there: !gone('take_log') });
    find('take_honey', 'bees', { there: !gone('take_honey'), ready: !back('take_honey') });
    find('open_cache', 'cache', { there: !gone('open_cache') });
    if (has.has('fish') && !back('fish')) {
      const waters = neighbors(col.q, col.r).map(n => map.get(n.q, n.r)).filter(isWaterCol);
      if (waters.length) {
        const w = waters[Math.floor(roll(map, col.q, col.r, 'fishat') * waters.length)];
        out.push({ ...base, kind: 'fish', harvest: 'fish', dx: 0, dy: 0, ready: true, variant: 0, on: { q: w.q, r: w.r } });
      }
    }
    if (den && !snare) out.push({ ...base, ...den, kind: 'game', harvest: 'hunt', ready: !((state?.picked?.[`${k}:rabbit`] ?? -1) > turn), variant: Math.floor(roll(map, col.q, col.r, 'gamev') * 2) });
  }
  if (cracked) place('cracked', 'gather_cracked', true, col.cracked.ore ? 1 : 0);

  return out;
}

/** Is there a thing here, ready, that this harvest takes? */
export function hasNode(map, state, col, harvestId) {
  const id = harvestId === 'shoot_rabbit' ? 'hunt' : harvestId;
  return nodesAt(map, state, col).some(n => n.harvest === id && n.ready);
}

// --------------------------------------------------------------- beds, snares

/** A bed of clay or a scatter of flint holds so much and no more. */
export function bedLeft(map, state, col, id) {
  const bed = HARVESTS[id].bed;
  const size = bed[0] + Math.floor(roll(map, col.q, col.r, `bed:${id}`) * (bed[1] - bed[0] + 1));
  return Math.max(0, size - (state?.taken?.[`${col.q},${col.r}:${id}`] || 0));
}

/** How long a snare wants, at the least. */
export const SNARE_TURNS = 7;
/** Has something come to it? Decided when it was set, and seen when enough time has gone by. */
export const snareCaught = (state, snare) => snare.lucky && worldClock(state) - snare.at >= SNARE_TURNS;
export const snareSprung = (state, snare) => worldClock(state) - snare.at >= SNARE_TURNS;

/** Harvests that take a thing off the ground, as against cutting into the land itself. */
export const NODE_HARVESTS = new Set([
  'gather_stone', 'gather_branch', 'cut_reeds', 'forage', 'gather_grain', 'gather_beans', 'find_herb',
  'gather_flint', 'dig_clay', 'fish', 'hunt', 'shoot_rabbit', 'check_snare', 'fell_tree', 'gather_cracked',
  'take_log', 'take_honey', 'open_cache',
]);

/** What is taken and does not come back: a rock, a log, so much out of a bed. */
export function takeNode(state, col, harvestId, n = 1) {
  const spec = HARVESTS[harvestId];
  if (harvestId !== 'gather_stone' && !spec?.once && !spec?.bed) return;
  state.taken ||= {};
  const k = harvestId === 'gather_stone' ? `${key(col.q, col.r)}:stone` : `${key(col.q, col.r)}:${harvestId}`;
  state.taken[k] = (state.taken[k] || 0) + (spec.bed ? n : 1);
}

/** How near a pointer has to be to a thing to mean it, in world pixels. */
const REACH = { tree: 13, field: 12, grain: 12, fish: 11, game: 9, bees: 9, fallen: 9, cache: 8, cracked: 9, snare: 8 };

/** Hover offset of a meadow bee relative to its node spot. */
export function beeOffset(variant = 0, t = 0) {
  const a = t * 2.6 + variant * 1.9;
  return {
    ox: Math.round(Math.sin(a) * 3.5),
    oy: -6 + Math.round(Math.sin(a * 2) * 1.5),
  };
}

const RABBIT_WAYPOINTS = [
  { dx: -6, dy: 2 }, { dx: 5, dy: -2 }, { dx: 6, dy: 3 }, { dx: -4, dy: -3 },
  { dx: 1, dy: 4 }, { dx: -7, dy: -1 }, { dx: 4, dy: 1 }, { dx: -1, dy: -3 },
];

/**
 * Live position and pose of a rabbit wandering around its hex's top face.
 * Deterministic from (col, variant, t) so both rendering and clicking agree.
 */
export function rabbitMotion(col, variant = 0, t = 0) {
  const seed = hash2(col.q, col.r, (variant + 1) * 0x9e3779b1);
  const start = seed % RABBIT_WAYPOINTS.length;
  const pts = [0, 1, 2, 3].map(i => RABBIT_WAYPOINTS[(start + i * 2 + ((seed >>> (i + 3)) & 1)) % RABBIT_WAYPOINTS.length]);

  const cycle = 2.6;
  const moveDur = 1.05;
  const phaseOffset = ((seed >>> 8) & 255) / 255 * cycle * pts.length;
  const totalT = Math.max(0, t) + phaseOffset;
  const legIdx = Math.floor(totalT / cycle) % pts.length;
  const localT = totalT % cycle;
  const from = pts[legIdx];
  const to = pts[(legIdx + 1) % pts.length];

  if (localT < moveDur) {
    const moveP = localT / moveDur;
    const ease = moveP * moveP * (3 - 2 * moveP);
    const dx = from.dx + (to.dx - from.dx) * ease;
    const dy = from.dy + (to.dy - from.dy) * ease;
    const hop = Math.abs(Math.sin(moveP * Math.PI * 3)) * 2.2;
    const legPhase = Math.sin(moveP * Math.PI * 6);
    const facing = to.dx === from.dx ? (variant ? -1 : 1) : (to.dx > from.dx ? 1 : -1);
    return {
      dx: Math.round(dx),
      dy: Math.round(dy),
      hop: Math.round(hop),
      legPhase,
      facing,
      moving: true,
      earTwitch: 0,
    };
  }

  const pauseP = (localT - moveDur) / (cycle - moveDur);
  const prev = pts[(legIdx - 1 + pts.length) % pts.length];
  const facing = to.dx === from.dx
    ? (from.dx >= prev.dx ? 1 : -1)
    : (pauseP > 0.72 ? (to.dx > pts[(legIdx + 2) % pts.length].dx ? -1 : 1) : (to.dx > from.dx ? 1 : -1));
  const earTwitch = (pauseP > 0.45 && pauseP < 0.58) || (pauseP > 0.78 && pauseP < 0.86) ? 1 : 0;
  return {
    dx: Math.round(to.dx),
    dy: Math.round(to.dy),
    hop: 0,
    legPhase: 0,
    facing,
    moving: false,
    earTwitch,
  };
}

/**
 * The rabbit whose burrow `n` is. It potters about until somebody steps onto its hex, and then it
 * makes for its own front door, and sits on top of it looking at them. `fright` goes from 0 (none) to 1 (there).
 */
export function rabbitAt(col, n, t, fright = 0) {
  const w = rabbitMotion(col, n.variant, t);
  if (fright <= 0) return w;
  const door = { dx: n.dx, dy: n.dy - 5 }, inward = n.dx > 0 ? -1 : 1;
  if (fright >= 1) return { ...door, hop: 0, legPhase: 0, facing: inward, moving: false, earTwitch: Math.sin(t * 2.3 + n.dx) > 0.86 ? 1 : 0 };
  const along = (a, b) => Math.round(a + (b - a) * fright);
  return { dx: along(w.dx, door.dx), dy: along(w.dy, door.dy), hop: Math.round(Math.abs(Math.sin(fright * Math.PI * 2)) * 3), legPhase: Math.sin(fright * Math.PI * 5), facing: door.dx >= w.dx ? 1 : -1, moving: true, earTwitch: 0 };
}

/**
 * The thing under a point, given the hex the point is on.
 * `px, py` are relative to the centre of that hex's top face. Fish belong to a
 * bank but lie on the water, so the neighbours' are asked after too.
 */
export function nodeNear(map, state, col, px, py, t = performance.now() / 1000) {
  if (!col) return null;
  let best = null;
  const consider = (n, dx, dy) => {
    const reach = REACH[n.kind] || 7;
    const d = Math.hypot(px - dx, py - dy);
    if (d > reach) return;
    // A tree, field, or tall grass stand spans the hex; anything small standing inside wins.
    const score = d + (n.kind === 'tree' || n.kind === 'field' || n.kind === 'grain' ? 6 : 0);
    if (!best || score < best.score) best = { node: n, score };
  };
  if (isWaterCol(col)) {
    for (const nb of neighbors(col.q, col.r)) {
      const bank = map.get(nb.q, nb.r);
      for (const n of nodesAt(map, state, bank)) {
        if (n.on && n.on.q === col.q && n.on.r === col.r) consider(n, 0, 0);
      }
    }
  } else {
    for (const n of nodesAt(map, state, col)) {
      if (n.on) continue;
      if (n.kind === 'game') {
        // The rabbit, or its front door.
        const m = rabbitMotion(col, n.variant, t);
        if (n.ready) consider(n, m.dx, m.dy - 2);
        consider(n, n.dx, n.dy - 2);
      } else if (n.kind === 'grain') {
        consider(n, 0, 0);
      } else {
        consider(n, n.dx, n.dy - (n.kind === 'tree' ? 4 : 2));
      }
    }
  }
  return best?.node || null;
}
