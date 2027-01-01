// reach.mjs — can everything still be got to? Over many worlds, with a boat and no
// bridge, and the ladders a carpenter could have by then.
//   node tools/reach.mjs 200
import { neighbors, columnKey as K } from '../src/world/hexgrid.js';
import { generateWorld } from '../src/world/worldgen.js';
import { canStep } from '../src/world/pathfinding.js';
import { isWater, TERRAIN } from '../src/world/tileset.js';

const n = +process.argv[2] || 100, from0 = +process.argv[3] || 0;
const flood = (map, opts, ladder = 0) => {
  const seen = new Set([K(map.spawn.q, map.spawn.r)]), q = [map.spawn];
  while (q.length) {
    const c = q.pop();
    for (const m of neighbors(c.q, c.r)) {
      const k = K(m.q, m.r), b = map.get(m.q, m.r), a = map.get(c.q, c.r);
      if (!b || seen.has(k)) continue;
      const up = ladder && !isWater(a.terrain) && !isWater(b.terrain) && TERRAIN[b.terrain]?.walk && Math.abs(b.h - a.h) <= ladder;
      if (up || canStep(map, c, m, opts)) { seen.add(k); q.push(m); }
    }
  }
  return seen;
};
/** Everything you could get back to where you started from. */
const back = map => {
  const seen = new Set([K(map.spawn.q, map.spawn.r)]), q = [map.spawn];
  while (q.length) { const c = q.pop(); for (const m of neighbors(c.q, c.r)) { const k = K(m.q, m.r); if (!seen.has(k) && map.get(m.q, m.r) && canStep(map, m, c, { boat: true })) { seen.add(k); q.push(m); } } }
  return seen;
};
const missed = {}; let traps = 0, trapWorlds = []; let launches = [], cut = 0;
for (let i = from0; i < from0 + n; i++) {
  const map = (w => w.map || w)(generateWorld({ seed: `reach${i}` }));
  const plain = flood(map, { boat: true }), tall = flood(map, { boat: true }, 3), foot = flood(map, {}), any = flood(map, { boat: true }, 99);
  const rows = [];
  for (const c of map) {
    const t = c.feature?.type; if (!['camp', 'village', 'place'].includes(t)) continue;
    const near = s => s.has(K(c.q, c.r)) || neighbors(c.q, c.r).some(x => s.has(K(x.q, x.r)) && !isWater(map.get(x.q, x.r).terrain) && Math.abs(map.get(x.q, x.r).h - c.h) <= 1);
    const id = t === 'place' ? c.feature.place : t === 'camp' ? (c.feature.boss ? 'hold' : 'camp') : t;
    if (!near(plain)) rows.push([id, near(tall) ? 'ladder 3' : near(any) ? 'taller ladder' : 'NEVER']);
  }
  for (const [id, how] of rows) { const k = `${id}: ${how}`; (missed[k] ||= []).push(i); }
  let near = 0;
  for (const c of map) if (isWater(c.terrain) && plain.has(K(c.q, c.r)) && neighbors(c.q, c.r).some(x => foot.has(K(x.q, x.r)) && canStep(map, x, c, { boat: true }))) near++;
  launches.push(near);
  const home = back(map), stuck = [...plain].filter(k => !home.has(k) && !map.get(...k.split(',').map(Number)).feature);
  const wet = stuck.filter(k => isWater(map.get(...k.split(',').map(Number)).terrain)).length;
  if (stuck.length) { traps++; trapWorlds.push(`${i}(${stuck.length}, ${wet} wet)`); }
}
launches.sort((a, b) => a - b);
console.log(`${n} worlds. Places to put a boat in, from where you start: fewest ${launches[0]}, middle ${launches[n >> 1]}`);
console.log(`  worlds with ground a boat could get you into and not out of: ${traps}  ${trapWorlds.slice(0, 12).join(' ')}`);
for (const [k, v] of Object.entries(missed).sort()) console.log(`  ${k}: ${v.length} worlds  ${v.slice(0, 8).join(' ')}`);
