// banks.js
// Which side of the river a hex is on: yours, where you woke, or theirs.

import { neighbors } from './hexgrid.js';

const open = c => c.terrain === 'river' || c.terrain === 'water';
const near = new WeakMap();

/** Is this hex across the river from where the game began? Water is on neither side. */
export function farBank(map, at) {
  let mine = near.get(map);
  if (!mine) {
    near.set(map, mine = new Set([`${map.spawn.q},${map.spawn.r}`]));
    const queue = [map.spawn];
    for (const c of queue) for (const n of neighbors(c.q, c.r)) {
      const k = `${n.q},${n.r}`, o = map.get(n.q, n.r);
      if (!o || open(o) || mine.has(k)) continue;
      mine.add(k);
      queue.push(n);
    }
  }
  const col = map.get(at.q, at.r);
  return !!col && !open(col) && !mine.has(`${at.q},${at.r}`);
}
