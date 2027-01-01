// editor.test.mjs: every piece of the map editor can be put down, taken away, saved, and played on.
import { test, ok, eq, run } from './_harness.mjs';
import { WorldMap } from '../src/world/mapformat.js';
import { PIECES, placePiece, removePiece, emptyPieces, playtestData, buildPlaytest, START_TIMES } from '../src/game/playtest.js';
import { Sim } from '../src/game/sim.js';
import { Player } from '../src/game/player.js';
import { alive } from '../src/game/raiders.js';

const ground = () => {
  const map = new WorldMap({ name: 'test' });
  for (let q = 0; q < 16; q++) for (let r = 0; r < 12; r++) map.place(q, r, r === 11 ? 'water' : 'grass', r < 3 ? 3 : 0);
  map.spawn = { q: 8, r: 8 };
  return map;
};
const spotFor = p => (p.structure === 'net_set' ? [5, 11] : p.structure === 'ladder' ? [5, 3] : [5, 6]);

test('every piece goes down, and comes away again', () => {
  for (const p of PIECES) {
    if (p.remove || p.id === 'player') continue;
    const map = ground(), pieces = emptyPieces(), [q, r] = spotFor(p);
    ok(placePiece(map, pieces, p.id, q, r), `${p.id} goes down`);
    ok(removePiece(map, pieces, q, r), `${p.id} comes away`);
    eq(pieces, emptyPieces(), `${p.id} leaves nothing behind`);
    ok(!map.get(q, r).feature && !map.structures.length, `${p.id} leaves the ground clear`);
  }
});

test('nothing but a net goes into the water', () => {
  for (const p of PIECES) {
    if (p.remove || p.loot) continue;
    eq(placePiece(ground(), emptyPieces(), p.id, 5, 11), p.structure === 'net_set', p.id);
  }
});

test('a saved map comes back the same', () => {
  const map = ground(), pieces = emptyPieces();
  let q = 1;
  for (const id of ['hut', 'ripe_beans', 'village_smiths', 'camp', 'cold_forge', 'palisade', 'raider', 'deer', 'loot']) placePiece(map, pieces, id, q++, 7);
  placePiece(map, pieces, 'ladder', 5, 3);
  const text = JSON.stringify(playtestData(map, pieces, { start: 'raid', gold: 3 })), back = JSON.parse(text);
  const again = WorldMap.fromJSON(back.map);
  for (const col of map) eq(again.get(col.q, col.r).feature, col.feature, `${col.q},${col.r}`);
  eq(again.structures, map.structures);
  eq(back.pieces, pieces);
});

test('a play test can be played for two days, from any hour, with everything on the map', () => {
  for (const start of Object.keys(START_TIMES)) {
    const map = ground(), pieces = emptyPieces(), all = PIECES.filter(p => !p.remove && p.id !== 'player' && p.structure !== 'net_set' && p.structure !== 'ladder');
    let i = 0;
    for (let r = 4; r < 11; r++) for (let q = 0; q < 16; q += 2) if (all[i] && !(q === 8 && r === 8)) placePiece(map, pieces, all[i++].id, q, r);
    ok(i >= all.length, `room for all ${all.length}`);
    const game = buildPlaytest(JSON.parse(JSON.stringify(playtestData(map, pieces, { start, gold: 50, level: 3 }))));
    const sim = new Sim({ ...game, player: new Player(game.map, game.player) });
    eq(sim.state.gold, 50);
    ok(sim.state.units.some(u => u.mode === 'raid') && sim.state.units.some(u => u.kind === 'militia'), 'the raider is raiding, and the fighter is yours');
    ok([...game.map].some(c => c.feature?.ripe && c.feature.crop === 'pumpkin'), 'ripe is ripe');
    const from = sim.state.turn;
    for (let k = 0; k < 200 && sim.state.turn < from + 48; k++) {
      sim.state.hp = 10;
      if (sim.state.fight) { const o = sim.fightOptions(); sim.act(o.find(x => x.do === 'strike') || o.find(x => x.do === 'guard') || { do: 'guard' }); } else sim.wait(1);
      sim.drain();
    }
    ok(sim.state.turn >= from + 20, `${start}: the clock runs (${sim.state.turn - from} hours)`);
    ok(sim.state.units.filter(alive).every(u => game.map.get(u.q, u.r)), 'everybody is still on the map');
  }
});

run('The map editor');
