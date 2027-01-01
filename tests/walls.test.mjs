// Walls run along the hexes they join, and turn the right way by themselves.
import { test, ok, eq, run } from './_harness.mjs';
import { WorldMap } from '../src/world/mapformat.js';
import { neighbors } from '../src/world/hexgrid.js';
import { canStep } from '../src/world/pathfinding.js';
import { wallWays, wallArms } from '../src/world/walls.js';
import { place } from '../src/game/build.js';
import { createState } from '../src/game/state.js';

const plain = (h = 1) => { const m = new WorldMap({ seed: 't' }); for (let q = 0; q < 11; q++) for (let r = 0; r < 11; r++) m.place(q, r, 'grass', h); return m; };
const wall = (m, s, q, r, opts) => place(m, s, m.get(q, r), 'palisade', opts);
const arms = (m, q, r) => wallArms(m, m.get(q, r)).arms;
const step = (c, d) => neighbors(c.q, c.r)[d];

test('a row joins up in all three directions, and its loose ends run on to the edge of their hex', () => {
  for (const d of [0, 1, 2]) {
    const m = plain(), s = createState(), a = { q: 5, r: 5 }, b = step(a, d), c = step(b, d);
    for (const x of [a, b, c]) wall(m, s, x.q, x.r);
    for (const x of [a, b, c]) eq(arms(m, x.q, x.r), [d, d + 3], `direction ${d}`);
  }
});
test('corners and forks go to every wall beside them, and nowhere else', () => {
  const m = plain(), s = createState(), o = { q: 5, r: 5 };
  wall(m, s, 5, 5);
  for (const d of [0, 2, 4]) { const x = step(o, d); wall(m, s, x.q, x.r); }
  eq(arms(m, 5, 5), [0, 2, 4]);
  eq(wallWays(m, m.get(5, 5)).length, 1, 'there is nothing to turn');
});
test('a gap stays a gap: one open hex between two walls joins nothing', () => {
  const m = plain(), s = createState(), a = { q: 5, r: 5 }, b = step(step(a, 1), 1);
  wall(m, s, a.q, a.r); wall(m, s, b.q, b.r);
  eq(wallArms(m, m.get(a.q, a.r)).links, []);
});
test('one by itself closes the gap it stands in, and lies across a road, not along it', () => {
  const m = plain(), o = { q: 5, r: 5 };
  for (const d of [1, 4]) { const x = step(o, d); m.place(x.q, x.r, 'water', 1); }
  eq(wallWays(m, m.get(5, 5))[0], [1, 4], 'from the water to the water');
  const n = plain();
  for (const d of [0, 3]) { const x = step(o, d); n.place(x.q, x.r, 'path', 1); }
  n.place(5, 5, 'path', 1);
  ok(String(wallWays(n, n.get(5, 5))[0]) !== '0,3', 'it ran along the road');
  const c = plain();
  for (const d of [2, 5]) { const x = step(o, d); c.place(x.q, x.r, 'grass', 4); }
  eq(wallWays(c, c.get(5, 5))[0], [2, 5], 'from cliff to cliff');
});
test('the last of a row turns to meet a cliff', () => {
  const m = plain(), s = createState(), a = { q: 5, r: 5 }, b = step(a, 2), c = step(b, 1);
  m.place(c.q, c.r, 'grass', 5);
  wall(m, s, a.q, a.r); wall(m, s, b.q, b.r);
  eq(arms(m, b.q, b.r), [1, 5]);
});
test('turned by hand it stays as you put it, until another wall joins it', () => {
  const m = plain(), s = createState(), ways = wallWays(m, m.get(5, 5)), pick = ways[ways.length - 1];
  wall(m, s, 5, 5, { ends: pick });
  const again = WorldMap.fromJSON ? WorldMap.fromJSON(JSON.parse(JSON.stringify(m.toJSON()))) : m;
  eq(String(again.get(5, 5).feature.ends), String(pick), 'and through a save');
  const shape = wallArms(m, m.get(5, 5));
  ok(pick === 'flat' ? shape.flat : String(shape.arms) === String(pick));
  const x = step({ q: 5, r: 5 }, 0), y = step({ q: 5, r: 5 }, 3); wall(m, s, x.q, x.r); wall(m, s, y.q, y.r);
  eq(arms(m, 5, 5), [0, 3]);
});
test('a wall from an older game has no direction written on it, and finds its own', () => {
  const m = plain(), a = { q: 5, r: 5 }, b = step(a, 2);
  for (const x of [a, b]) m.get(x.q, x.r).feature = { type: 'structure', item: 'stone_wall', hp: 20, maxHp: 20, wall: true, stand: true };
  eq(arms(m, a.q, a.r), [2, 5]);
});
test('which way it runs changes nothing about who gets past: raiders are stopped from every side', () => {
  const m = plain(), s = createState(); wall(m, s, 5, 5, { ends: [0, 3] });
  for (const n of neighbors(5, 5)) ok(!canStep(m, n, { q: 5, r: 5 }, { raider: true }));
});
run('walls');
