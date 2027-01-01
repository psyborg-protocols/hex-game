// walls.js — which way a wall runs.
//
// A wall closes its whole hex, whichever way it is drawn, so nothing here changes who
// gets past it: it is about seeing at a glance what is shut and what is open. A wall
// runs to every wall beside it. One with nothing beside it, or at the end of a row,
// runs on to the edge of its hex, towards what makes the best stop: a cliff, the
// water, a building. What the player chose, if they turned it, is kept on the wall
// (`feature.ends`); the rest is worked out fresh, so walls from an older game turn
// the right way by themselves.

import { neighbors } from './hexgrid.js';
import { isWater } from './tileset.js';

/** From the middle of a hex to the middle of each edge, in world pixels: N, NE, SE, S, SW, NW. */
export const EDGE_AT = [[0, -12], [13, -6], [13, 6], [0, 12], [-13, 6], [-13, -6]];

const around = (map, c) => neighbors(c.q, c.r).map(n => map.get(n.q, n.r));
export const isWall = c => !!c?.feature?.wall;

/** The edges with a wall on the other side of them. */
export const linksOf = (map, col) => around(map, col).flatMap((n, e) => (isWall(n) ? [e] : []));

/** What an edge leads to, as a place for a wall to stop: 2 nobody walks past it, 1 it is something solid, -1 a road. */
function stop(map, col, n) {
  if (!n) return 2;
  if (isWater(n.terrain) && !map.bridgeAt(n.q, n.r)) return 2;
  if (Math.abs(n.h - col.h) >= 2) return 2;
  if (['structure', 'village', 'place'].includes(n.feature?.type) && n.feature.item !== 'campfire') return 1;
  if (n.terrain === 'path') return -2;
  return n.feature?.type === 'trees' ? 0.3 : 0;
}

/** Which way trouble lies: the nearest crossing, or else a camp. */
function threat(map, col) {
  let best = null;
  for (const c of map) {
    if (c.feature?.type !== 'crossing' && !(c.feature?.type === 'camp' && !c.feature.cleared)) continue;
    const d = (c.q - col.q) ** 2 + (c.r + (c.q & 1) / 2 - col.r - (col.q & 1) / 2) ** 2 + (c.feature.type === 'camp' ? 400 : 0);
    if (!best || d < best.d) best = { d, x: (c.q - col.q) * 26, y: (c.r + (c.q & 1) / 2 - col.r - (col.q & 1) / 2) * 24 };
  }
  return best;
}

/**
 * The ways a wall on `col` could run, best first: each a list of edges it reaches
 * besides the walls it joins. 'flat' is straight across, corner to corner. A wall
 * that joins two others has only the one way.
 */
export function wallWays(map, col) {
  const links = linksOf(map, col), near = around(map, col).map(n => stop(map, col, n));
  if (links.length > 1) return [[]];
  const t = threat(map, col), far = t ? Math.hypot(t.x, t.y) || 1 : 1;
  // Best with its side to the trouble, not its end.
  const faces = ([x, y]) => (t ? 1.2 * (1 - Math.abs((x * t.x + y * t.y) / (Math.hypot(x, y) * far))) : 0);
  const score = (ends, line) => ends.reduce((s, e) => s + near[e], 0) + faces(line);
  const ways = links.length
    ? [3, 2, 4].map(d => (links[0] + d) % 6).map((e, i) => ({ ends: [e], s: near[e] + (i ? 0 : 1.5) }))
    : [...[0, 1, 2].map(a => ({ ends: [a, a + 3], s: score([a, a + 3], EDGE_AT[a]) + (near[a] > 1 && near[a + 3] > 1 ? 2 : 0) - (a ? 0 : 0.2) })),
      { ends: 'flat', s: faces([1, 0]) + (t ? -0.1 : 0.05) + Math.min(0, ...[1, 2, 4, 5].map(e => near[e] / 2)) }];
  ways.sort((a, b) => b.s - a.s);
  return [...ways.map(w => w.ends), ...(links.length ? [[]] : [])];
}

/** The edges this wall is drawn to: its joins, and its loose end or ends. `flat` is the corner-to-corner one. */
export function wallArms(map, col, ends = col.feature?.ends) {
  const links = linksOf(map, col);
  if (links.length > 1) return { arms: links, flat: false, links };
  const ways = wallWays(map, col);
  // What was chosen holds for as long as it still makes sense where it stands.
  const fits = ends != null && ways.some(w => String(w) === String(ends));
  const pick = fits ? ends : ways[0];
  return pick === 'flat' ? { arms: [], flat: true, links } : { arms: [...new Set([...links, ...pick])].sort(), flat: false, links };
}
