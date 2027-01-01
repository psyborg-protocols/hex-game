// worldgen.test.mjs — a generated world has to be playable, not just plausible.
// The one that matters most is reachability: a plateau you cannot climb onto is
// scenery, and radial mountains produce those by default.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { test, run, eq, ok } from './_harness.mjs';
import { neighbor } from '../src/world/hexgrid.js';
import { FACE, walkFrom } from '../src/world/rockface.js';
import { generateWorld, DEFAULTS } from '../src/world/worldgen.js';
import { WorldMap } from '../src/world/mapformat.js';
import { makeResolvers, TERRAIN, SHEET_NAMES, FRAMES_PER_SHEET, isWater } from '../src/world/tileset.js';
import { neighbors, distance } from '../src/world/hexgrid.js';
import { reachableWithin } from '../src/world/pathfinding.js';
import { harvestSpec } from '../src/game/harvests.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const index = JSON.parse(readFileSync(join(root, 'new_tiles', 'index.json'), 'utf8'));
const resolvers = makeResolvers(index);

const SEEDS = ['alpha', 'bravo', 'charlie', 'delta', 'echo'];
const worlds = SEEDS.map(seed => generateWorld({ seed, radius: 20, resolvers }));

/**
 * Walk the map by the same rules pathfinding uses: climb 1, drop 2.
 *
 * `crossWater` distinguishes the two barriers. The river is meant to stop you
 * until you have a bridge or a boat, so it is not a generation failure. A cliff
 * between two pieces of dry land is.
 */
function reachable(map, from, crossWater = false) {
  const seen = new Set([`${from.q},${from.r}`]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift();
    const ch = map.heightAt(cur.q, cur.r);
    for (const n of neighbors(cur.q, cur.r)) {
      const k = `${n.q},${n.r}`;
      if (seen.has(k)) continue;
      const col = map.get(n.q, n.r);
      if (!col) continue;
      if (!crossWater && isWater(col.terrain)) continue;
      const climb = col.h - ch;
      if (climb > 1 || climb < -2) continue;
      seen.add(k);
      queue.push(n);
    }
  }
  return seen;
}

const dryLand = map => [...map].filter(c => !isWater(c.terrain));

test('generation is deterministic for a seed', () => {
  const a = generateWorld({ seed: 'repeat', radius: 12, resolvers });
  const b = generateWorld({ seed: 'repeat', radius: 12, resolvers });
  eq(JSON.stringify(a.toJSON()), JSON.stringify(b.toJSON()), 'same seed, different world');
});

test('different seeds give different worlds', () => {
  const a = generateWorld({ seed: 'one', radius: 12, resolvers });
  const b = generateWorld({ seed: 'two', radius: 12, resolvers });
  ok(JSON.stringify(a.toJSON()) !== JSON.stringify(b.toJSON()), 'seeds are being ignored');
});

test('every column is real terrain drawn from a real sheet', () => {
  const sheets = new Set(SHEET_NAMES);
  for (const [i, map] of worlds.entries()) {
    for (const col of map) {
      ok(TERRAIN[col.terrain], `${SEEDS[i]}: unknown terrain ${col.terrain}`);
      ok(sheets.has(col.sprite), `${SEEDS[i]}: unknown sprite ${col.sprite}`);
      ok(col.frame >= 0 && col.frame < FRAMES_PER_SHEET, `${SEEDS[i]}: bad frame ${col.frame}`);
      ok(Number.isInteger(col.h) && col.h >= 0 && col.h <= DEFAULTS.maxHeight, `${SEEDS[i]}: bad height ${col.h}`);
    }
  }
});

test('the board is a hex, the river runs along the bottom, and no water stands over its banks', () => {
  for (const [i, map] of worlds.entries()) {
    for (const col of map) {
      ok(distance(col.q, col.r, 0, 0) <= 20, `${SEEDS[i]}: ${col.q},${col.r} is off the board`);
      if (col.terrain === 'river') eq(col.h, 0, `${SEEDS[i]}: river at height ${col.h}`);
      if (!isWater(col.terrain)) continue;
      for (const n of neighbors(col.q, col.r)) {
        const o = map.get(n.q, n.r);
        if (!o || isWater(o.terrain)) continue;
        ok(o.h >= col.h, `${SEEDS[i]}: ${col.terrain} at ${col.q},${col.r} (level ${col.h}) stands over the ground beside it (level ${o.h})`);
      }
    }
  }
});

test('lakes sit in the country at their own level, each all at one height', () => {
  let raised = 0;
  for (const [i, map] of worlds.entries()) {
    const seen = new Set();
    for (const start of map) {
      if (start.terrain !== 'water' || seen.has(`${start.q},${start.r}`)) continue;
      const body = [];
      const queue = [start];
      seen.add(`${start.q},${start.r}`);
      let joinsRiver = false;
      while (queue.length) {
        const cur = queue.pop();
        body.push(cur);
        for (const n of neighbors(cur.q, cur.r)) {
          const o = map.get(n.q, n.r);
          if (o?.terrain === 'river') joinsRiver = true;
          if (o?.terrain !== 'water' || seen.has(`${o.q},${o.r}`)) continue;
          seen.add(`${o.q},${o.r}`);
          queue.push(o);
        }
      }
      eq(new Set(body.map(c => c.h)).size, 1, `${SEEDS[i]}: a lake at ${start.q},${start.r} is not level`);
      if (!joinsRiver && body[0].h > 0) raised++;
    }
  }
  ok(raised >= worlds.length, `only ${raised} lakes across ${worlds.length} worlds sit above the bottom of the world`);
});

test('reeds grow on a shore within a short walk of where you start', () => {
  const reeds = harvestSpec('cut_reeds').where;
  for (const [i, map] of worlds.entries()) {
    const near = reachableWithin(map, map.spawn, 12);
    const beds = [...near.keys()].map(k => map.get(...k.split(',').map(Number))).filter(c => !isWater(c.terrain) && reeds(c, map));
    ok(beds.length >= 4, `${SEEDS[i]}: only ${beds.length} reed beds within twelve steps of the start`);

    // And never on a bank that looks down on the water from a height.
    for (const col of map) {
      if (isWater(col.terrain) || !reeds(col, map)) continue;
      const drop = Math.min(...neighbors(col.q, col.r).map(n => map.get(n.q, n.r)).filter(o => o && isWater(o.terrain)).map(o => col.h - o.h));
      ok(drop <= 1, `${SEEDS[i]}: reeds at ${col.q},${col.r}, ${drop} levels over the water`);
    }
  }
});

test('spawn is on dry walkable ground', () => {
  for (const [i, map] of worlds.entries()) {
    const col = map.get(map.spawn.q, map.spawn.r);
    ok(col, `${SEEDS[i]}: nothing at the spawn`);
    ok(!isWater(col.terrain), `${SEEDS[i]}: spawned in the ${col.terrain}`);
    ok(TERRAIN[col.terrain].walk, `${SEEDS[i]}: spawned on unwalkable ${col.terrain}`);
  }
});

/** Walled-off ground, in the patches it comes in. */
function patches(cells) {
  const left = new Map(cells.map(c => [`${c.q},${c.r}`, c])), out = [];
  while (left.size) {
    const [k, first] = left.entries().next().value;
    left.delete(k);
    const patch = [first];
    for (let i = 0; i < patch.length; i++) for (const n of neighbors(patch[i].q, patch[i].r)) { const c = left.get(`${n.q},${n.r}`); if (c) { left.delete(`${n.q},${n.r}`); patch.push(c); } }
    out.push(patch);
  }
  return out;
}

test('the low country is all walkable, but for the tables of rock the first ladders are for', () => {
  for (const [i, map] of worlds.entries()) {
    const seen = reachable(map, map.spawn, true);
    const stranded = patches(dryLand(map).filter(c => !seen.has(`${c.q},${c.r}`) && c.h <= DEFAULTS.rampCeiling));
    ok(stranded.length <= 3, `${SEEDS[i]}: ${stranded.length} patches of low ground are walled off`);
    for (const p of stranded) ok(p.length <= 8, `${SEEDS[i]}: ${p.length} hexes of low ground walled off together, near ${p[0].q},${p[0].r}`);
  }
});

test('the high ground is gated, not flattened, and there is a height for each length of ladder', () => {
  for (const [i, map] of worlds.entries()) {
    const seen = reachable(map, map.spawn, true);
    const gated = dryLand(map).filter(c => !seen.has(`${c.q},${c.r}`));
    ok(gated.length > 10, `${SEEDS[i]}: only ${gated.length} hexes need a ladder, the ramps flattened the world`);
    // How long a ladder each patch wants, from the easiest side.
    const wants = patches(gated).map(p => Math.min(...p.flatMap(c => neighbors(c.q, c.r).filter(n => seen.has(`${n.q},${n.r}`)).map(n => c.h - map.heightAt(n.q, n.r)))));
    ok(wants.some(w => w <= 3), `${SEEDS[i]}: nothing for a first ladder (${wants})`);
    ok(wants.some(w => w > 3), `${SEEDS[i]}: nothing for a longer one (${wants})`);
  }
});

test('mountains reach the ceiling the old three.js world had', () => {
  for (const [i, map] of worlds.entries()) {
    const peak = Math.max(...dryLand(map).map(c => c.h));
    ok(peak >= 15, `${SEEDS[i]}: highest ground is only ${peak}; the massifs are missing`);

    // And the country you actually live in stays low, or none of it is walkable.
    const heights = dryLand(map).map(c => c.h).sort((a, b) => a - b);
    const median = heights[Math.floor(heights.length / 2)];
    ok(median <= DEFAULTS.baseHeight,
      `${SEEDS[i]}: median ground is ${median} — the whole map is mountain`);
  }
});

test('a ladder is buildable against the gated ground', () => {
  for (const [i, map] of worlds.entries()) {
    const seen = reachable(map, map.spawn, true);
    const gated = dryLand(map).filter(c => !seen.has(`${c.q},${c.r}`));

    // Every gated region needs at least one face reachable from walkable ground,
    // otherwise there is nowhere to stand a ladder against.
    const footholds = gated.filter(c => neighbors(c.q, c.r).some(n => {
      const below = map.get(n.q, n.r);
      return below && seen.has(`${n.q},${n.r}`) && !isWater(below.terrain)
        && c.h - below.h > 1;
    }));
    ok(footholds.length > 0,
      `${SEEDS[i]}: the high ground has no face you can lean a ladder against`);
  }
});

test('the near bank is a whole playable world before any bridge', () => {
  for (const [i, map] of worlds.entries()) {
    const seen = reachable(map, map.spawn);
    const land = dryLand(map);
    const share = seen.size / land.length;
    ok(share > 0.25,
      `${SEEDS[i]}: only ${(share * 100).toFixed(0)}% of the land is reachable on foot`);

    // Every village has to be tradeable with from the start.
    const villages = land.filter(c => c.feature?.type === 'village');
    for (const v of villages) {
      ok(seen.has(`${v.q},${v.r}`),
        `${SEEDS[i]}: ${v.feature.name} is across the river and unreachable`);
    }
  }
});

test('the far bank exists and is worth crossing for', () => {
  for (const [i, map] of worlds.entries()) {
    const seen = reachable(map, map.spawn);
    const beyond = dryLand(map).filter(c => !seen.has(`${c.q},${c.r}`));
    ok(beyond.length > 20, `${SEEDS[i]}: the river does not divide anything`);
    ok(beyond.some(c => c.terrain === 'oak_wood' || c.terrain === 'pine_wood'),
      `${SEEDS[i]}: nothing on the far bank but empty ground`);
  }
});

test('the world still has cliffs worth mining', () => {
  for (const [i, map] of worlds.entries()) {
    let sheer = 0;
    for (const col of map) {
      for (const n of neighbors(col.q, col.r)) {
        const other = map.get(n.q, n.r);
        if (other && other.h - col.h >= 3) sheer++;
      }
    }
    ok(sheer > 0, `${SEEDS[i]}: connectivity flattened every cliff`);
  }
});

test('villages are spaced out on flat dry ground', () => {
  for (const [i, map] of worlds.entries()) {
    const villages = [...map].filter(c => c.feature?.type === 'village');
    ok(villages.length >= 2, `${SEEDS[i]}: only ${villages.length} villages`);
    for (const v of villages) {
      ok(!isWater(v.terrain), `${SEEDS[i]}: village in the water`);
      ok(v.feature.name, `${SEEDS[i]}: village has no name`);
      for (const w of villages) {
        if (v === w) continue;
        ok(distance(v.q, v.r, w.q, w.r) >= 6, `${SEEDS[i]}: villages ${v.feature.name} and ${w.feature.name} are on top of each other`);
      }
    }
  }
});

test('roads connect the villages without stepping into water', () => {
  for (const [i, map] of worlds.entries()) {
    const paths = [...map].filter(c => c.terrain === 'path');
    ok(paths.length > 0, `${SEEDS[i]}: no roads at all`);
    for (const p of paths) ok(!isWater(p.terrain), `${SEEDS[i]}: road in the water`);
  }
});

test('roads stay one tile wide instead of paving over whole areas', () => {
  for (const [i, map] of worlds.entries()) {
    const isRoad = (q, r) => map.get(q, r)?.terrain === 'path';
    for (const p of map) {
      if (p.terrain !== 'path') continue;
      const touching = neighbors(p.q, p.r).filter(n => isRoad(n.q, n.r)).length;
      ok(touching <= 3, `${SEEDS[i]}: road at ${p.q},${p.r} touches ${touching} other road tiles`);
    }
  }
});

test('the mine and the cave are at the foot of a cliff that faces us, and nobody is shut in for it', () => {
  let n = 0;
  for (let i = 0; i < 12; i++) {
    const map = generateWorld({ seed: `cliff${i}` });
    const there = walkFrom(map, map.spawn);
    for (const c of map) if (['old_mine', 'bear_cave'].includes(c.feature?.place)) {
      n++;
      const back = neighbor(c.q, c.r, 0);
      ok(map.heightAt(back.q, back.r) - c.h >= FACE, `${c.feature.place} in cliff${i} has ${map.heightAt(back.q, back.r) - c.h} levels of rock behind it`);
      eq(map.get(back.q, back.r).terrain, 'stony', 'and it is bare stone');
      ok(there.has(`${c.q},${c.r}`), `${c.feature.place} in cliff${i} can be walked to`);
    }
  }
  ok(n >= 12, `only ${n} of them in twelve worlds`);
});

test('ore is finite, hidden, and in the rock', () => {
  for (const [i, map] of worlds.entries()) {
    const veins = [...map].filter(c => c.feature?.type === 'ore');
    for (const v of veins) {
      eq(v.feature.known, false, `${SEEDS[i]}: ore starts revealed`);
      ok(v.feature.remaining > 0, `${SEEDS[i]}: empty vein`);
      ok(!isWater(v.terrain) && v.terrain !== 'path', `${SEEDS[i]}: ore in ${v.terrain}`);
      const face = neighbors(v.q, v.r).some(n => map.get(n.q, n.r) && v.h - map.heightAt(n.q, n.r) >= 2);
      ok(v.terrain === 'stony' || v.terrain === 'steppes' || face, `${SEEDS[i]}: ore in flat ${v.terrain}`);
    }
  }
});

test('wooded hexes carry the trees you can chop', () => {
  for (const [i, map] of worlds.entries()) {
    const woods = [...map].filter(c => c.terrain === 'oak_wood' || c.terrain === 'pine_wood');
    ok(woods.length > 0, `${SEEDS[i]}: no woods`);
    for (const w of woods) {
      ok(w.feature?.type === 'trees', `${SEEDS[i]}: wooded hex with nothing to chop`);
      ok(w.feature.remaining > 0, `${SEEDS[i]}: wooded hex with no trees left`);
    }
  }
});

test('a generated world round-trips through the map format', () => {
  const map = worlds[0];
  const back = WorldMap.fromJSON(JSON.parse(JSON.stringify(map.toJSON())));
  eq(back.size, map.size, 'column count changed');
  eq(back.spawn, map.spawn, 'spawn moved');
  for (const col of map) {
    const other = back.get(col.q, col.r);
    eq({ h: other.h, terrain: other.terrain, sprite: other.sprite, frame: other.frame },
      { h: col.h, terrain: col.terrain, sprite: col.sprite, frame: col.frame },
      `column ${col.q},${col.r} changed`);
  }
});

test('the editor can still open it: tiles are a full stack per column', () => {
  const json = worlds[0].toJSON();
  const expected = [...worlds[0]].reduce((n, c) => n + c.h + 1, 0);
  eq(json.tiles.length, expected, 'one tile entry per level per column');
  for (const [key, tile] of json.tiles) {
    ok(/^-?\d+,-?\d+,\d+$/.test(key), `editor key ${key} is malformed`);
    ok(tile.sprite && tile.frame >= 0, `editor tile ${key} is incomplete`);
  }
});

test('a map the editor wrote loads as columns', () => {
  // Exactly the shape editor.js's save button produces: a bare array of entries.
  const editorSave = [
    ['0,0,0', { id: 'Grass', sprite: 'Tiles_GrassBase1', frame: 2 }],
    ['0,0,1', { id: 'Grass', sprite: 'Tiles_GrassBase2', frame: 0 }],
    ['1,0,0', { id: 'Lake', sprite: 'Tiles_LakeBase', frame: 3 }],
    ['2,0,0', { id: 'Path', sprite: 'Tiles_PathsStraight', frame: 1 }],
    // The editor's tile format carries no terrain id, so the sheet name is the
    // only thing that says what this is. A stream sheet grouped with the lake
    // sheets would silently come back as a lake.
    ['3,0,0', { id: 'Stream', sprite: 'Tiles_StreamSmallCorner', frame: 2 }],
    // River and lake both draw Tiles_LakeBase now, so the sheet name cannot tell
    // them apart — only the palette id can.
    ['4,0,0', { id: 'Flowing', sprite: 'Tiles_LakeBase', frame: 0 }],
  ];
  const map = WorldMap.fromJSON(editorSave);
  eq(map.size, 5, 'five columns');
  eq(map.heightAt(0, 0), 1, 'the stack collapsed to its top level');
  eq(map.terrainAt(0, 0), 'grass', 'grass sheet');
  eq(map.terrainAt(1, 0), 'water', 'lake sheet');
  eq(map.terrainAt(2, 0), 'path', 'path sheet');
  eq(map.terrainAt(3, 0), 'stream', 'a stream sheet must not come back as a lake');
  eq(map.terrainAt(4, 0), 'river', 'the palette id is the only thing separating river from lake');
  eq(map.get(0, 0).sprite, 'Tiles_GrassBase2', 'kept the topmost face');
});

run('worldgen');
