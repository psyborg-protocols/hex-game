// swarm.js — wild bees, and taking them home.
//
// The herbalists sell bees that are used to people. These are not. It takes a skep you
// wove yourself, smoke beside the nest, and an evening, when they are all at home. The
// tree is empty afterwards either way. What you bring back makes honey half as often.

import { isFree, dayOf, DAY_TURNS } from './state.js';
import { countItem, removeItem, addItem, canSpend, spend } from './inventory.js';
import { levelOf, learnWork } from './skills.js';
import { nodesAt } from './nodes.js';
import { smoked } from './actions.js';
import { TUNING as T } from './tuning.js';

export const SWARM_LEVEL = 3;
/** A nest in the tree where you stand, whether or not there is honey in it. */
export const nestHere = (map, state, at) => nodesAt(map, state, map.get(at.q, at.r)).some(n => n.harvest === 'take_honey');
/** From the last few hours of light until morning they are all in the nest. */
export const beesHome = state => dayOf(state).turnInDay >= DAY_TURNS - 3;
export const swarmChance = state => Math.min(0.97, (beesHome(state) ? T.swarmEvening : T.swarmDay) + 0.05 * (levelOf(state, 'homesteading') - SWARM_LEVEL));

/** What stands in the way of it, or ''. */
export function swarmWants(map, state, at) {
  if (!nestHere(map, state, at)) return "There aren't any bees here.";
  if (isFree(state)) return '';
  if (!countItem(state, 'skep_empty')) return 'I need an empty skep to put them in. I could weave one from reeds.';
  if (levelOf(state, 'homesteading') < SWARM_LEVEL) return `I don't know enough about bees yet. That takes Homesteading ${SWARM_LEVEL}.`;
  if (!smoked(map, state, at)) return 'I need smoke first. A campfire right beside the nest would do it.';
  return '';
}

export function catchSwarm(world, state, at, rng) {
  const { map } = world, why = swarmWants(map, state, at);
  if (why) return { ok: false, message: why };
  if (!canSpend(state, 2)) return { ok: false, message: "I'm too tired for that." };
  spend(state, 2);
  const k = `${at.q},${at.r}:take_honey`;
  (state.taken ||= {})[k] = 1;
  if (state.picked) delete state.picked[k];
  if (rng.next() >= swarmChance(state)) {
    state.hp = Math.max(1, state.hp - 1);
    return { ok: true, caught: false, stung: 1, message: beesHome(state) ? "They got past me, and now they're gone. I still have the skep, at least." : 'Half of them were out, and the rest went up over the trees. I should have waited until evening.' };
  }
  if (!isFree(state)) removeItem(state, 'skep_empty', 1);
  addItem(state, 'wild_skep', 1);
  return { ok: true, caught: true, skill: 'homesteading', levels: learnWork(state, 'homesteading', 'swarm', 12), gained: [{ id: 'wild_skep', qty: 1 }], message: '+ 1 Skep of Wild Bees' };
}
