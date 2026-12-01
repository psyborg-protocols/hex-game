// pathfinding.js
// A* across columns.
//
// The movement rules are what make the terrain a puzzle rather than a backdrop:
//
//   climb at most 1 level    — a 2-high face is a wall until you mine or ladder it
//   drop at most 2 levels    — you can jump down a bank, not off a cliff
//   never enter water        — unless a bridge spans it, or you carry a boat
//
// Raiders walk by looser rules: they climb and drop further, wade streams, and
// raft across the river (slowly) — but only at the crossings the map marks.
// What stops them is walls.

import { neighbors, distance, columnKey } from './hexgrid.js';
import { isWater } from './tileset.js';

export const MAX_CLIMB = 1;
export const MAX_DROP = 2;

/** A boat can land on a bank this high above the water. */
export const BOAT_LANDING = 3;

/**
 * Can a walker step from one column to an adjacent one?
 * @param opts {{boat?:boolean, raider?:boolean, breakWalls?:boolean}}
 */
export function canStep(map, from, to, opts = {}) {
  const a = map.get(from.q, from.r);
  const b = map.get(to.q, to.r);
  if (!a || !b) return false;

  // A bridge is walked at the height of its deck, not of the water under it.
  const deckA = map.bridgeAt(from.q, from.r);
  const deckB = map.bridgeAt(to.q, to.r);
  const climb = (deckB ? deckB.h : b.h) - (deckA ? deckA.h : a.h);

  if (opts.raider) {
    if (b.feature?.wall && !opts.breakWalls) return false;
    // A band wades a stream anywhere, but it poles its rafts over the river
    // only at a crossing, or walks over on a bridge somebody built.
    if (isOpenWater(b.terrain) && !deckB && map.hasCrossings() && b.feature?.type !== 'crossing') return false;
    return climb <= 2 && -climb <= 3;
  }

  // A ladder joins its two ends whatever the drop between them.
  if (findLadder(map, from, to)) return true;

  const wetA = isWater(a.terrain) && !deckA;
  const wetB = isWater(b.terrain) && !deckB;

  if (opts.boat) {
    if (wetA && wetB) return true;
    // Landing: a boat noses up to any bank, or bridge, that is not a cliff.
    if (wetA && !wetB) return climb <= BOAT_LANDING;
    if (!wetA && wetB) return true;
  } else if (wetA || wetB) {
    return false;
  }

  // Along a deck is always level. Stepping on or off one is an ordinary step,
  // measured from the deck: that is what stops a bridge being a way up a cliff.
  if (deckA && deckB) return true;
  return climb <= MAX_CLIMB && -climb <= MAX_DROP;
}

/** The river and the lakes: water too wide to wade, as a stream is not. */
export const isOpenWater = terrain => terrain === 'river' || terrain === 'water';

function findLadder(map, from, to) {
  return map.structures.find(s => s.type === 'ladder' && (
    (s.from.q === from.q && s.from.r === from.r && s.to.q === to.q && s.to.r === to.r) ||
    (s.to.q === from.q && s.to.r === from.r && s.from.q === to.q && s.from.r === to.r)));
}

/**
 * How hard a hex is to walk across, as a share of an ordinary step: a road
 * is half the work, a wood half as much again. It is what a step costs in
 * energy (main.js), and what the player's route weighs, so a road round is
 * often the shorter way.
 */
export const ROAD_EFFORT = 0.5;
export const FOREST_EFFORT = 1.5;
const WOODS = new Set(['oak_wood', 'pine_wood']);
export function walkEffort(col) {
  if (!col) return 1;
  if (col.terrain === 'path') return ROAD_EFFORT;
  if (WOODS.has(col.terrain) || col.feature?.type === 'trees') return FOREST_EFFORT;
  return 1;
}

export function isBridged(map, at) {
  return !!map.bridgeAt(at.q, at.r);
}

/**
 * Shortest walkable route between two columns.
 * @returns {Array<{q,r}>|null} including both ends, or null if there is no way.
 */
export function findPath(map, from, to, opts = {}) {
  if (from.q === to.q && from.r === to.r) return [];
  const goal = map.get(to.q, to.r);
  if (!goal) return null;

  const open = new MinHeap();
  const best = new Map();
  const cameFrom = new Map();
  const startKey = columnKey(from.q, from.r);
  const goalKey = columnKey(to.q, to.r);
  const limit = opts.limit ?? 6000;

  // The cheapest a step can be, so the estimate never overshoots and a road is
  // found. Raiders keep the old, quicker reckoning: they do not seek out roads.
  const h = (q, r) => distance(q, r, to.q, to.r) * (opts.raider ? 1 : ROAD_EFFORT);
  best.set(startKey, 0);
  open.push({ q: from.q, r: from.r, g: 0, f: h(from.q, from.r) });

  let expanded = 0;
  while (open.size) {
    const cur = open.pop();
    const curKey = columnKey(cur.q, cur.r);
    if (cur.g > (best.get(curKey) ?? Infinity)) continue;
    if (curKey === goalKey) return rebuild(cameFrom, from, to);
    if (++expanded > limit) return null;

    for (const n of neighbors(cur.q, cur.r)) {
      if (!canStep(map, cur, n, opts)) continue;
      const nKey = columnKey(n.q, n.r);
      const g = cur.g + stepCost(map, cur, n, opts);
      if (g >= (best.get(nKey) ?? Infinity)) continue;
      best.set(nKey, g);
      cameFrom.set(nKey, curKey);
      open.push({ q: n.q, r: n.r, g, f: g + h(n.q, n.r) });
    }
  }
  return null;
}

/**
 * Climbing costs more than walking, rowing more again; roads less and woods
 * more, by the same effort a step takes (walkEffort). Raiders keep to their
 * old reckoning: a road is a little easier, a wood no harder.
 */
function stepCost(map, from, to, opts) {
  const b = map.get(to.q, to.r);
  const base = opts.raider ? (b.terrain === 'path' ? 0.7 : 1) : walkEffort(b);
  let c = base + Math.abs(map.surfaceAt(to.q, to.r) - map.surfaceAt(from.q, from.r)) * 0.4;
  if (isWater(b.terrain) && !isBridged(map, to)) c += opts.raider ? 3 : 1;
  if (b.feature?.wall) c += 14;     // only reachable with breakWalls
  return c;
}

function rebuild(cameFrom, from, to) {
  const path = [];
  let key = columnKey(to.q, to.r);
  const startKey = columnKey(from.q, from.r);
  while (key !== startKey) {
    const [q, r] = key.split(',').map(Number);
    path.push({ q, r });
    key = cameFrom.get(key);
    if (key === undefined) return null;
  }
  path.push({ q: from.q, r: from.r });
  return path.reverse();
}

/** All columns within `budget` steps. */
export function reachableWithin(map, from, budget, opts = {}) {
  const seen = new Map([[columnKey(from.q, from.r), 0]]);
  const queue = [{ ...from, d: 0 }];
  while (queue.length) {
    const cur = queue.shift();
    if (cur.d >= budget) continue;
    for (const n of neighbors(cur.q, cur.r)) {
      const k = columnKey(n.q, n.r);
      if (seen.has(k) || !canStep(map, cur, n, opts)) continue;
      seen.set(k, cur.d + 1);
      queue.push({ ...n, d: cur.d + 1 });
    }
  }
  return seen;
}

// ---------------------------------------------------------------- heap

class MinHeap {
  constructor() { this.items = []; }
  get size() { return this.items.length; }

  push(item) {
    const a = this.items;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }

  pop() {
    const a = this.items;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let small = i;
        if (l < a.length && a[l].f < a[small].f) small = l;
        if (r < a.length && a[r].f < a[small].f) small = r;
        if (small === i) break;
        [a[small], a[i]] = [a[i], a[small]];
        i = small;
      }
    }
    return top;
  }
}
