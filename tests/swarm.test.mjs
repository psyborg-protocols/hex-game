// swarm.test.mjs — taking wild bees home.

import { test, run, eq, ok } from './_harness.mjs';
import { Rng } from '../src/core/rng.js';
import { WorldMap } from '../src/world/mapformat.js';
import { generateWorld } from '../src/world/worldgen.js';
import { neighbors } from '../src/world/hexgrid.js';
import { Sim } from '../src/game/sim.js';
import { addItem, countItem } from '../src/game/inventory.js';
import { TURNS_PER_DAY } from '../src/game/state.js';
import { nestHere, swarmChance } from '../src/game/swarm.js';
import { offersHere } from '../src/game/offers.js';
import { farmDawn } from '../src/game/farm.js';
import { place } from '../src/game/build.js';
import { nodesAt } from '../src/game/nodes.js';
import { fireFeature } from '../src/game/fires.js';

const json = JSON.stringify(generateWorld({ seed: 'two' }).toJSON());
const game = (hour = 10, { skep = 1, level = 3, fire = true, seed = 0 } = {}) => {
  const map = WorldMap.fromJSON(JSON.parse(json)); map.seed = 'two';
  const sim = new Sim({ map, rng: new Rng(`b${seed}`) }), s = sim.state;
  s.units = []; s.animals = []; s.turn = TURNS_PER_DAY + hour; s.skills.homesteading.level = level;
  for (const c of map) { s.mind.known[`${c.q},${c.r}`] = 9; s.mind.explored[`${c.q},${c.r}`] = 1; }
  const at = [...map].find(c => nodesAt(map, s, c).some(n => n.harvest === 'take_honey'));
  ok(at, 'no wild bees in the world at all');
  sim.player.q = at.q; sim.player.r = at.r;
  if (skep) addItem(s, 'skep_empty', 1);
  if (fire) { const c = neighbors(at.q, at.r).map(n => map.get(n.q, n.r)).find(c => c && !c.feature); c.feature = fireFeature(s, 'campfire', 30); }
  return sim;
};

test('it takes a skep, smoke and Homesteading 3, and says which you lack', () => {
  ok(/empty skep/.test(game(10, { skep: 0 }).catchSwarm().message));
  ok(/Homesteading 3/.test(game(10, { level: 2 }).catchSwarm().message));
  ok(/campfire/.test(game(10, { fire: false }).catchSwarm().message));
  ok(offersHere(game()).some(o => o.kind === 'catchSwarm' && o.important));
});

test('in the evening you mostly get them, at midday you mostly do not, and the tree is empty either way', () => {
  const tries = hour => { let n = 0; for (let i = 0; i < 40; i++) { const sim = game(hour, { seed: i }), hp = sim.state.hp; const r = sim.catchSwarm(); ok(r.ok, r.message); ok(!nestHere(sim.map, sim.state, sim.player), 'the nest is still there'); eq(countItem(sim.state, 'wild_skep') + countItem(sim.state, 'skep_empty'), 1); if (r.caught) n++; else eq(sim.state.hp, hp - 1); } return n; };
  const evening = tries(10), noon = tries(5);
  ok(evening >= 28 && noon <= 26 && noon >= 8 && evening > noon, `${evening} and ${noon} of 40`);
  ok(swarmChance(game(10, { level: 5 }).state) > swarmChance(game(10).state));
});

test('wild bees help the fields as much as any, and make honey half as often', () => {
  const sim = game(), s = sim.state;
  const two = [...sim.map].filter(c => !c.feature && c.terrain === 'grass').slice(0, 2);
  place(sim.map, s, two[0], 'hive'); place(sim.map, s, two[1], 'hive', { wild: true });
  const got = [0, 0];
  for (let d = 0; d < 8; d++) { s.turn += TURNS_PER_DAY; farmDawn(sim.world, s, [], sim.rng); two.forEach((c, i) => { const per = c.feature.honey; if (per) got[i]++; c.feature.honey = 0; }); }
  eq(got, [4, 2]);
  const own = game(); addItem(own.state, 'wild_skep', 1);
  const open = [...own.map].find(c => c.terrain === 'grass' && !c.feature && neighbors(c.q, c.r).every(n => own.map.get(n.q, n.r)?.terrain === 'grass')); own.player.q = open.q; own.player.r = open.r;
  const spot = own.sites('hive_wild').find(c => own.canBuild('hive_wild', c).ok);
  ok(spot && own.build('hive_wild', spot).ok && own.map.get(spot.q, spot.r).feature.wild);
});

run('swarm');
