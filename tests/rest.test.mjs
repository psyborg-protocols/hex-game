// rest.test.mjs — a turn's rest gives back energy, and nothing else; hearts come from sleep and salve.

import { test, run, eq, ok } from './_harness.mjs';
import { Rng } from '../src/core/rng.js';
import { WorldMap } from '../src/world/mapformat.js';
import { generateWorld } from '../src/world/worldgen.js';
import { Sim } from '../src/game/sim.js';
import { addItem, countItem, maxEnergy, foodValue } from '../src/game/inventory.js';
import { maxHp } from '../src/game/gear.js';
import { fireFeature } from '../src/game/fires.js';
import { offersHere } from '../src/game/offers.js';
import { TUNING } from '../src/game/tuning.js';
import { DAY_TURNS } from '../src/game/state.js';

const json = JSON.stringify(generateWorld({ seed: 'one' }).toJSON());
const game = (items = {}, seed = 'rest') => {
  const map = WorldMap.fromJSON(JSON.parse(json)); map.seed = 'one';
  const sim = new Sim({ map, rng: new Rng(seed) });
  sim.state.units = []; sim.state.animals = []; sim.state.inventory = sim.state.inventory.map(() => null);
  for (const [id, n] of Object.entries(items)) addItem(sim.state, id, n);
  return sim;
};
const offer = (sim, kind) => offersHere(sim).find(o => o.kind === kind);

test('a turn of rest gives back energy and no hearts, and more of it beside a fire', () => {
  const sim = game(); Object.assign(sim.state, { energy: 5, hp: 4 });
  const was = sim.state.turn;
  eq(offer(sim, 'rest')?.gain, TUNING.restEnergy); ok(sim.wait(1).ok);
  eq(sim.state.turn, was + 1); eq(sim.state.energy, 5 + TUNING.restEnergy); eq(sim.state.hp, 4, 'no hearts');
  const fire = [...sim.map].find(c => c.q === sim.player.q && c.r === sim.player.r); fire.feature = fireFeature(sim.state, 'campfire', 1000);
  sim.state.built.push({ item: 'campfire', q: fire.q, r: fire.r });
  Object.assign(sim.state, { energy: 5, hp: 4 }); eq(offer(sim, 'rest')?.gain, TUNING.restWarm); sim.wait(3);
  eq(sim.state.energy, Math.min(maxEnergy(sim.state), 5 + TUNING.restWarm * 3)); eq(sim.state.hp, 4, 'not by a fire either');
  sim.wait(4); eq(sim.state.energy, maxEnergy(sim.state), 'never more than you can hold');
});

test('you rest before you eat, so it saves a meal', () => {
  const sim = game({ meal: 2 }); sim.state.energy = 6;
  sim.wait(1); eq(countItem(sim.state, 'meal'), 2); eq(sim.state.energy, 6 + TUNING.restEnergy);
});

test('by day it is offered once you are half spent; by night a turn can always be passed', () => {
  const sim = game(); const most = maxEnergy(sim.state);
  sim.state.energy = most; ok(!offer(sim, 'rest') && !offer(sim, 'wait'));
  sim.state.energy = most / 2 + 1; ok(!offer(sim, 'rest'));
  sim.state.energy = most / 2; ok(offer(sim, 'rest')); ok(!offer(sim, 'wait'), 'one button, not two');
  sim.state.turn = DAY_TURNS + 1; sim.state.energy = most; ok(offer(sim, 'wait') && !offer(sim, 'rest'));
  sim.state.energy = most - 2; eq(offer(sim, 'rest')?.gain, 2); ok(!offer(sim, 'wait'));
});

test('a salve goes on when you want it: five hearts, and never a wasted one', () => {
  const sim = game({ salve: 2 }), most = maxHp(sim.state);
  sim.state.hp = most; ok(!offer(sim, 'salve')); ok(!sim.useSalve().ok); eq(countItem(sim.state, 'salve'), 2);
  sim.state.hp = most - 6; eq(offer(sim, 'salve')?.gain, 5); ok(sim.useSalve().ok); eq(sim.state.hp, most - 1); eq(countItem(sim.state, 'salve'), 1);
  ok(!offer(sim, 'salve'), 'not for a scratch'); eq(sim.useSalve().healed, 1);
  sim.state.hp = 1; ok(!sim.useSalve().ok, 'none left'); eq(foodValue(sim.state), 0);
});

test('a night gives hearts back: a few on bare ground, half of them by a fire', () => {
  const night = (fire, n = 0) => {
    const sim = game({}, `night${n}`), at = sim.map.get(sim.player.q, sim.player.r);
    if (fire) { at.feature = fireFeature(sim.state, 'campfire', 1000); sim.state.built.push({ item: 'campfire', q: at.q, r: at.r }); }
    sim.state.cloak = true;      // so the cold does not come into it
    Object.assign(sim.state, { turn: DAY_TURNS + 2, energy: 3, hp: 1 });
    const r = sim.sleepThrough(); ok(r.ok && n < 20, r.message);
    if (r.woken) return night(fire, n + 1);      // dogs: another night, then
    return [sim.state.hp, sim.state.energy];
  };
  const [bare] = night(false), [warm, energy] = night(true);
  ok(bare >= 2 && bare < warm, `${bare} on the ground, ${warm} by a fire`); ok(warm >= 6); ok(energy >= 19, 'and wide awake');
});

run('rest');
