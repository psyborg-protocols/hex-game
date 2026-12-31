// dog.js — the dog that did not go away.
//
// The rules live elsewhere: it wakes you when something comes at night
// (sleep.js) and goes for whoever is weakest in a fight (fight.js). This is only
// how it gets about: a step or two behind you, wandering a little when you stop,
// and in among them when you are fighting.

import { distance } from '../world/hexgrid.js';
import { findPath } from '../world/pathfinding.js';
import { countItem } from './inventory.js';

export const DOG_SPEED = 3.6;

const SPOTS = [{ ox: -7, oy: 3 }, { ox: 7, oy: -2 }, { ox: 6, oy: 4 }, { ox: -6, oy: -3 }];

export const makeDog = at => ({ q: at.q, r: at.r, facing: 1, leg: null, path: [], repath: 0, ox: -7, oy: 3, spot: 0, restless: 3, attackAt: -10, wag: false, stance: 'idle' });

/** state.dog is there exactly while you have a dog. */
export function ensureDog(map, state, player) {
  if (!countItem(state, 'dog')) { state.dog = null; return null; }
  if (!state.dog || state.dog.ox == null || !map.get(state.dog.q, state.dog.r)) state.dog = makeDog(player);
  return state.dog;
}

export function updateDog({ map, state, player, boat, rng = Math.random }, dt) {
  const d = ensureDog(map, state, player);
  if (!d) return;
  const near = distance(d.q, d.r, player.q, player.r);

  // A bite, as the fight said there was one.
  if (d.bite) { d.attackAt = state.time; d.lunge = d.bite; d.bite = null; }

  if (d.leg) {
    d.leg.t += dt * DOG_SPEED * (near > 3 ? 1.6 : 1);
    if (d.leg.t >= 1) { d.q = d.leg.to.q; d.r = d.leg.to.r; d.leg = null; }
  }
  if (!d.leg && d.path.length) {
    const to = d.path.shift();
    if (distance(d.q, d.r, to.q, to.r) === 1) { d.facing = to.q === d.q ? d.facing : to.q > d.q ? 1 : -1; d.leg = { from: { q: d.q, r: d.r }, to, t: 0 }; }
    else d.path = [];
  }

  d.repath -= dt;
  if (!d.leg && !d.path.length && near > 1 && d.repath <= 0) {
    d.repath = 0.5;
    if (near > 9) { d.q = player.q; d.r = player.r; }
    else {
      const p = findPath(map, d, player, { boat, limit: 600 });
      if (p) d.path = p.slice(1, -1);
      else { d.q = player.q; d.r = player.r; }      // a ladder, a ferry: it found its own way
    }
  }
  if (!d.leg && !d.path.length) {
    d.restless -= dt;
    if (d.restless <= 0) { d.restless = 2.5 + rng() * 5; d.spot = (d.spot + 1) % SPOTS.length; d.wag = rng() < 0.5; }
    const s = SPOTS[d.spot];
    const move = dt * 9;
    const dx = s.ox - d.ox, dy = s.oy - d.oy, far = Math.hypot(dx, dy);
    if (far > 0.5) { d.ox += (dx / far) * Math.min(move, far); d.oy += (dy / far) * Math.min(move, far); d.facing = dx > 0 ? 1 : -1; d.pacing = true; } else d.pacing = false;
  } else { d.ox *= 0.8; d.oy *= 0.8; d.pacing = true; }
  d.stance = d.leg || d.pacing ? 'move' : state.time - d.attackAt < 0.3 ? 'attack' : 'sit';
}
