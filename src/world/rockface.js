// rockface.js
// Cliffs, as we look at them. The camera sees a hex's south walls, so a thing cut
// into the rock (a mine, a bear's cave) stands at the foot of the hex to its
// north and is painted up that wall. This finds such a wall, or makes one.

import { neighbor, neighbors } from './hexgrid.js';
import { isWater } from './tileset.js';

/** Levels of wall the mine and the cave are painted for. */
export const FACE = 3;

/** Ground that can be cut back to bare rock: nobody's, dry, and not a road. */
const isRock = col => col && !isWater(col.terrain) && col.terrain !== 'path' && (!col.feature || ['trees', 'ore'].includes(col.feature.type));

/** How good a rock face stands behind this hex: 0 for none, 4 and up for a whole one. */
export function rockFace(map, c) {
  const h = map.heightAt(c.q, c.r);
  const [n, ne, nw] = [0, 1, 5].map(e => { const p = neighbor(c.q, c.r, e), col = map.get(p.q, p.r); return isRock(col) ? col.h - h : -9; });
  if (n < 2) return 0;
  return (n >= FACE ? 4 : 1) + [ne, nw].reduce((a, d) => a + (d >= 3 ? 2 : d >= 2 ? 1.5 : d >= 1 ? 0.5 : 0), 0);
}

/**
 * Make a whole one: the hex behind goes up to three levels, its shoulders to two
 * where they stand up at all, and all of it goes to bare stone.
 * @returns what was there before, for `uncut`; null if it cannot be done
 */
export function cutFace(map, c, max = 20) {
  const h = map.heightAt(c.q, c.r), was = [];
  for (const [edge, need] of [[0, FACE], [1, 2], [5, 2]]) {
    const n = neighbor(c.q, c.r, edge), col = map.get(n.q, n.r);
    if (!isRock(col) || h + need > max) { if (edge) continue; return null; }
    if (edge && col.h - h < 1) continue;
    was.push({ q: n.q, r: n.r, h: col.h, terrain: col.terrain, sprite: col.sprite, frame: col.frame, feature: col.feature });
    map.place(n.q, n.r, 'stony', Math.max(col.h, h + need));
  }
  return was;
}
export function uncut(map, was) {
  for (const o of was) { map.place(o.q, o.r, o.terrain, o.h, { sprite: o.sprite, frame: o.frame }); if (o.feature) map.get(o.q, o.r).feature = o.feature; }
}

/** Everywhere that can be walked to from here, up one level at a time and down two. */
export function walkFrom(map, start) {
  const key = c => `${c.q},${c.r}`, seen = new Set([key(start)]), queue = [start];
  while (queue.length) {
    const cur = queue.pop(), h = map.surfaceAt(cur.q, cur.r);
    for (const n of neighbors(cur.q, cur.r)) {
      const col = map.get(n.q, n.r);
      if (!col || seen.has(key(n)) || (isWater(col.terrain) && !map.bridgeAt(n.q, n.r))) continue;
      const climb = map.surfaceAt(n.q, n.r) - h;
      if (climb > 1 || climb < -2) continue;
      seen.add(key(n)); queue.push(n);
    }
  }
  return seen;
}
