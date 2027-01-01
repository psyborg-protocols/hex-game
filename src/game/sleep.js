// sleep.js
// Where you lie down, and what the night does about it.
//
// At night you must sleep: awake at midnight and you are tired all tomorrow, and
// a turn before dawn you drop where you stand (MIDNIGHT in state.js).
//   warm   a lit fire beside you, a roof, a village bed, or a cloak: no cold
//   chill  without any of those, how cold it is here: worse the higher you lie,
//          and a little worse across the river
//   safe   a roof, a fire, or a village: the dogs keep off (or your own dog hears)
//   thief  the chance somebody goes through your pack (bandit.js): none behind a
//          door, and more each night from the third until the raid
// A tent is a poor roof and a house a good one; it is the difference between
// waking healed and waking.

import { distance } from '../world/hexgrid.js';
import { TURNS_PER_DAY, dayOf, isNight, homes, isFree } from './state.js';
import { maxEnergy, countItem, breakfast } from './inventory.js';
import { maxHp } from './gear.js';
import { neighbors } from '../world/hexgrid.js';
import { fireWithin } from './fires.js';
import { isRaided, villageKey, isTrusted } from './economy.js';
import { freeBedTonight } from './jobs.js';
import { abroad, alive } from './raiders.js';
import { ambush } from './animals.js';
import { banditRisk, visit, lootWords } from './bandit.js';
import { advanceTurn } from './turns.js';
import { farBank } from '../world/banks.js';
import { TUNING as T } from './tuning.js';

export const VILLAGE_SLEEP_COST = 4;
export const DOG_CHANCE_PER_TURN = 0.05;
/** You will not close your eyes with raiders this near. */
export const RAIDERS_TOO_NEAR = 9;

/** The chance, each turn of a night in the open, that the cold takes a heart. */
export const chillAt = (map, at) => Math.min(T.coldMost, T.cold + T.coldPerHeight * Math.max(0, map.surfaceAt(at.q, at.r) - 2) + (farBank(map, at) ? T.coldFar : 0));

/** What each roof gives back in a night. */
const ROOFS = { house: 99, hut: 8, cave: 6, tent_set: 4 };

const villageBeside = (map, at) => [at, ...neighbors(at.q, at.r)].map(c => map.get(c.q, c.r)).find(c => c?.feature?.type === 'village') || null;

/** What sleeping here would be like. */
export function sleepContext(map, state, at) {
  const village = villageBeside(map, at);
  const inVillage = !!village && !isRaided(state, village.q, village.r) && isTrusted(state, village.q, village.r);
  const roof = homes(state).filter(h => distance(h.q, h.r, at.q, at.r) <= 1).sort((a, b) => ROOFS[b.item] - ROOFS[a.item])[0]?.item || null;
  const nearFire = !!fireWithin(map, state, at, 1);
  const freeBed = inVillage && freeBedTonight(state, villageKey(village.q, village.r));
  const inBed = inVillage && !roof;
  const cost = inBed && !freeBed ? VILLAGE_SLEEP_COST : 0;
  const raiders = abroad(state).some(u => alive(u) && distance(u.q, u.r, at.q, at.r) <= RAIDERS_TOO_NEAR);
  const ctx = {
    village: inBed ? village : null, inVillage: inBed, freeBed, nearFire, roof, cloaked: !!state.cloak,
    warm: nearFire || inBed || !!roof || !!state.cloak,
    safe: inBed || !!roof || nearFire,
    cost, canAfford: isFree(state) || (state.gold || 0) >= cost, raiders,
  };
  ctx.chill = ctx.warm ? 0 : chillAt(map, at);
  ctx.thief = banditRisk(map, state, at, ctx);
  return ctx;
}

export function canSleep(map, state, at) {
  const ctx = sleepContext(map, state, at);
  if (!isNight(state)) return { ok: false, reason: "It's too early to sleep.", ctx };
  if (state.fight) return { ok: false, reason: 'Not now.', ctx };
  if (ctx.raiders) return { ok: false, reason: "I can hear them out there. I can't sleep with them this close.", ctx };
  // Cannot pay? Then you sleep outside the wall like anybody else.
  if (ctx.inVillage && !ctx.canAfford) {
    const out = { ...ctx, inVillage: false, village: null, cost: 0, warm: ctx.nearFire || ctx.cloaked, safe: ctx.nearFire, outside: true };
    return { ok: true, ctx: { ...out, chill: out.warm ? 0 : chillAt(map, at), thief: banditRisk(map, state, at, out) } };
  }
  return { ok: true, ctx };
}

/** Lie down for the night: call `step()` until it says `done`. Pays for the bed now. */
export function beginSleep(world, state, player, { rng } = {}) {
  const check = canSleep(world.map, state, player);
  if (!check.ok) return { ok: false, message: check.reason, ctx: check.ctx };
  const gold = isFree(state) ? 0 : check.ctx.cost;
  state.gold -= gold;
  return restUntilDawn(world, state, player, check.ctx, rng, gold);
}
/** You stayed up until the turn before dawn, and drop where you stand. */
export function beginPassOut(world, state, player, { rng } = {}) {
  const ctx = { ...sleepContext(world.map, state, player), cost: 0 };
  return restUntilDawn(world, state, player, ctx, rng, 0, true);
}
export function finishNight(night) {
  let s;
  do s = night.step(); while (!s.done);
  return s.result;
}
export const sleepNight = (world, state, player, opts = {}) => {
  const n = beginSleep(world, state, player, opts);
  return n.ok ? finishNight(n) : n;
};

function restUntilDawn(world, state, player, ctx, rng, goldSpent, passedOut = false) {
  const remaining = Math.max(1, TURNS_PER_DAY - dayOf(state).turnInDay);
  state.sleptNight = dayOf(state).day;
  const events = [];
  const changed = [];
  let slept = 0;
  let cold = 0;
  let woken = null;
  let stolen = null;
  let result = null;
  // If he comes, it is in the dead of the night, and not in its last hour.
  const thiefAt = ctx.thief && remaining > 2 && rng.next() < ctx.thief ? 1 + Math.floor(rng.next() * (remaining - 2)) : 0;

  function step() {
    if (result) return { done: true, result };
    // With friends, the morning is everybody's (party.js): you sleep on until they are done too.
    if (world.party && !world.party.mayPass(state)) return { done: false, waiting: true };
    const turn = advanceTurn(world, state, player, { sleeping: true, rng });
    slept += 1;
    changed.push(...turn.changed);
    events.push(...turn.events);
    let up = slept >= remaining;

    if (ctx.chill && cold < T.coldHearts && rng.next() < ctx.chill) { cold += 1; state.hp -= 1; }
    // Raiders at the door, or a beast in the yard: nobody sleeps through that.
    if (abroad(state).some(u => distance(u.q, u.r, player.q, player.r) <= 4)) { woken = 'raiders'; up = true; }
    const mine = countItem(state, 'dog') > 0;
    if (!woken && turn.events.some(e => ['rooted', 'ransack', 'destroyed'].includes(e.type) && distance(e.q, e.r, player.q, player.r) <= (mine ? 6 : 3))) { woken = 'noise'; up = true; }
    if (!woken && !up && !ctx.safe && rng.next() < DOG_CHANCE_PER_TURN * (mine ? 0.4 : 1)) {
      const dogs = ambush(world.map, state, player, rng);
      if (dogs.length) { woken = 'dogs'; up = true; result = { dogs }; }
    }
    if (thiefAt && slept === thiefAt && !woken && !up && state.hp > 0) {
      const v = visit(world, state, player, rng);
      if (v?.unit) { woken = v.off ? 'thief' : 'bandit'; up = true; result = { dogs: [v.unit] }; }
      else if (v) stolen = v;
    }
    if (state.hp <= 0) up = true;
    const dogs = result?.dogs || [];
    result = null;
    if (up) result = morning(dogs);
    return { done: !!result, turn, result };
  }

  function morning(dogs) {
    const out = { ok: true, ctx, slept, cold, woken, dogs, stolen, goldSpent, changed, events, passedOut, died: state.hp <= 0, dish: null };
    if (out.died) { out.message = 'I got so cold in the night that I passed out.'; return out; }
    const eMax = maxEnergy(state);
    state.turnProgress = 0;
    if (woken) {
      state.energy = Math.min(eMax, state.energy + Math.round(Math.max(0, eMax - state.energy) * (slept / remaining)));
      out.message = woken === 'dogs' ? 'There are dogs all around me.' : woken === 'bandit' ? "There's a man leaning over me with his hand in my pack, and he's got a knife." : woken === 'thief' ? `There's a man running off with my things. He's got ${lootWords({ gold: dogs[0].purse, items: dogs[0].carry })}.` : woken === 'raiders' ? "I can hear voices outside. They're here." : "There's something moving around out in the field.";
      return out;
    }
    state.eatenThisTurn = 0;
    state.energy = ctx.warm ? eMax : Math.max(state.energy, Math.round(eMax * 0.8));
    const heal = ctx.roof ? ROOFS[ctx.roof] : ctx.inVillage ? 5 : ctx.nearFire ? 3 : 1;
    state.hp = Math.min(maxHp(state), state.hp + heal);
    out.dish = breakfast(state);
    state.hp = Math.min(maxHp(state), state.hp);
    out.message = passedOut ? 'I must have fallen asleep standing up.'
      : ctx.inVillage ? (goldSpent ? `I slept in a warm bed at ${ctx.village.feature.name}.` : 'They gave me a bed at the inn in return for the evening\u2019s work.')
        : ctx.outside ? "I couldn't pay for a bed, so I slept outside against their wall."
          : ctx.roof === 'house' ? 'I slept really well in my own bed.' : ctx.roof ? 'I slept well. It makes such a difference, having a roof.'
            : ctx.nearFire ? 'I slept by the fire, and it kept me warm.' : "I hardly slept at all, but it's morning now.";
    if (cold) out.message += ' I got very cold in the night.';
    if (stolen) out.message = `Someone's been through my pack while I was asleep. They took ${lootWords(stolen.stolen)}, and I never even woke up.`;
    return out;
  }

  return { ok: true, ctx, remaining, step };
}
