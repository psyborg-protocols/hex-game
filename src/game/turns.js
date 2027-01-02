// turns.js
// The clock, and everything that goes by it.
//
// Each day is 12 turns and each night is 12. Nothing is ever capped or
// interrupted: 9 hexes walked (more with boots, a staff, or bread this morning),
// 3 things done (4 after a cake), or any mix of them, and a turn goes by. Stay up
// past midnight and tomorrow costs you (MIDNIGHT in state.js), unless there was
// broth.

import {
  BASE_MOVE_DISTANCE, ACTIONS_PER_TURN, TURNS_PER_DAY, dayOf, isFree,
  MIDNIGHT, SMALL_HOURS, PASS_OUT, setFatigue, fatigueOf, homes,
} from './state.js';
import { maxEnergy, topUp, ensureWorn, dishToday, countItem } from './inventory.js';
import { moveBonus, maxHp } from './gear.js';
import { burnFires, fireWithin } from './fires.js';
import { TUNING } from './tuning.js';
import { distance } from '../world/hexgrid.js';
import { growCrops, farmDawn } from './farm.js';
import { stepRaiders } from './raiders.js';
import { cartsAtNight } from './cart.js';
import { stepAnimals } from './animals.js';
import { checkErrandDeadline } from './jobs.js';
import { checkHired } from './economy.js';
import { addXp } from './skills.js';
import { lookAt } from './discovery.js';
import { shrineSight, neighborsWithin } from './build.js';

export { BASE_MOVE_DISTANCE, ACTIONS_PER_TURN };
export const MIN_MOVE_DISTANCE = 4;

/** Hexes of walking that make a turn: less as you tire, more for boots, a staff, a loaf. */
export function maxMoveDistance(state) {
  const max = maxEnergy(state);
  const ratio = max > 0 ? (state.energy ?? 0) / max : 0;
  const base = isFree(state) ? BASE_MOVE_DISTANCE
    : (state.energy ?? 0) <= 0 ? 5 : ratio < 0.25 ? 6 : ratio < 0.55 ? 7 : BASE_MOVE_DISTANCE;
  const walk = dishToday(state)?.walk || 0;
  return Math.max(MIN_MOVE_DISTANCE, Math.round((base + moveBonus(state)) * (1 + walk)));
}
export const hexesPerTurn = maxMoveDistance;
/** Things done that make a turn. */
export const actionsPerTurn = state => ACTIONS_PER_TURN * (1 + (dishToday(state)?.work || 0));

export function ensureTurnState(state) {
  ensureWorn(state);
  if (state.turn == null) state.turn = 0;
  if (state.turnProgress == null || Number.isNaN(state.turnProgress)) state.turnProgress = 0;
  if (state.eatenThisTurn == null) state.eatenThisTurn = 0;
  if (state.fatigue === undefined) state.fatigue = null;
  return state;
}

/**
 * One turn of the world: bedtime, food, crops, fires, beasts, raiders.
 *
 * Awake at night, three turns matter: MIDNIGHT makes you tired for all of
 * tomorrow, SMALL_HOURS exhausted, and PASS_OUT drops you where you stand
 * (`passOut`; the caller sleeps you till dawn). The turn before each is a warning.
 * Slept part of the night and woken? Then you never drop, and it costs the less.
 *
 * @param ctx {{rng, sleeping?, stop?:(unit)=>boolean}} `stop`: near enough to you
 *            that beats should take over.
 */
export function advanceTurn(world, state, player, ctx = {}) {
  ensureTurnState(state);
  const rng = ctx.rng || { next: Math.random };
  const wasInfo = dayOf(state);
  state.turn = Math.max(0, Math.floor(state.turn || 0)) + 1;
  state.eatenThisTurn = 0;

  const dayInfo = dayOf(state);
  const becameNight = !wasInfo.isNight && dayInfo.isNight;
  const becameDawn = wasInfo.isNight && !dayInfo.isNight;

  let fatigued = 0;
  let warn = null;
  let passOut = false;
  let brokenSleep = false;
  if (dayInfo.isNight && !ctx.sleeping && !isFree(state) && !dishToday(state)?.awake) {
    const t = dayInfo.turnInDay;
    if (state.sleptNight === dayInfo.day) {
      if ([MIDNIGHT, SMALL_HOURS, PASS_OUT].includes(t) && fatigueOf(state) < 1) { fatigued = setFatigue(state, 1); brokenSleep = t !== MIDNIGHT; }
      if (t === MIDNIGHT - 1 && fatigueOf(state) < 1) warn = 'midnight';
    } else {
      if (t === MIDNIGHT) fatigued = setFatigue(state, 1);
      else if (t === SMALL_HOURS) fatigued = setFatigue(state, 2);
      else if (t === PASS_OUT) passOut = true;
      if (t === MIDNIGHT - 1) warn = 'midnight';
      else if (t === SMALL_HOURS - 1) warn = 'small_hours';
      else if (t === PASS_OUT - 1) warn = 'pass_out';
    }
    if (fatigued) state.energy = Math.min(state.energy ?? 0, maxEnergy(state));
  }

  // A turn of rest first, and then food, if it is still wanted: sitting down saves you a meal.
  if (ctx.resting) state.energy += restGain(world, state, player);
  const eaten = topUp(state);
  const most = maxHp(state);
  if (state.turn % TURNS_PER_DAY === 0 && state.hp > 0 && state.hp < most && !state.fight) state.hp = Math.min(most, state.hp + 1);
  if (state.hp > most) state.hp = most;

  const events = [];
  let changed = [];
  if (world?.map && world.party) {
    // With friends: what is near you goes by your hours, and the rest is party.js's to see to.
    changed.push(...growCrops(world, state));
    if (becameDawn) shrines(world, state, events);
    const mine = world.party.mine(player);
    stepAnimals(world, state, player, events, rng, { stop: ctx.stop, sleeping: ctx.sleeping, mine, rounds: false });
    stepRaiders(world, state, player, events, rng, ctx.stop, { mine, schedule: false });
    const lapsed = checkErrandDeadline(state);
    if (lapsed) events.push({ type: 'errandLapsed', errand: lapsed });
    for (const h of checkHired(state, world.map)) events.push({ type: 'hireLapsed', hired: h });
  } else if (world?.map) {
    changed.push(...growCrops(world, state));
    changed.push(...burnFires(world, state, events));
    if (becameDawn) { changed.push(...farmDawn(world, state, events, rng)); shrines(world, state, events); }
    if (player) {
      cartsAtNight(world, state, player, rng);
      stepAnimals(world, state, player, events, rng, { stop: ctx.stop, sleeping: ctx.sleeping });
      stepRaiders(world, state, player, events, rng, ctx.stop);
    }
    const lapsed = checkErrandDeadline(state);
    if (lapsed) events.push({ type: 'errandLapsed', errand: lapsed });
    for (const h of checkHired(state, world.map)) events.push({ type: 'hireLapsed', hired: h });
  }
  return { turn: state.turn, dayInfo, eaten, changed, events, becameNight, becameDawn, fatigued, brokenSleep, warn, passOut };
}

/** By a lit fire, or at home. */
export const warmHere = (world, state, at) => !!at && !!world?.map && (fireWithin(world.map, state, at, 1)
  || homes(state).some(h => distance(h.q, h.r, at.q, at.r) <= 1));

/** The energy a turn of rest would give you here. Only energy: hearts come back with sleep, salve and stew. */
export function restGain(world, state, at) {
  if (state.fight || isFree(state)) return 0;
  return Math.max(0, Math.min(warmHere(world, state, at) ? TUNING.restWarm : TUNING.restEnergy, maxEnergy(state) - (state.energy || 0)));
}

/** A shrine keeps watch: a little Mind each morning, and new finds in the ground it looks over. */
function shrines(world, state, events) {
  for (const b of state.built) {
    if (b.item !== 'shrine') continue;
    const at = world.map.get(b.q, b.r);
    if (!at) continue;
    const levels = addXp(state, 'mind', 2);
    let n = 0;
    for (const c of neighborsWithin(world.map, at, shrineSight(at))) n += lookAt(world.map, state, c, { strength: 1, own: false })?.fresh.length || 0;
    events.push({ type: 'shrine', q: b.q, r: b.r, finds: n, levels });
  }
}

/** Add turn progress; a turn goes by whenever it reaches one. */
export function addTurnProgress(world, state, player, delta, ctx = {}) {
  ensureTurnState(state);
  state.turnProgress = Math.max(0, (state.turnProgress || 0) + delta);
  const turns = [];
  while (state.turnProgress >= 1 - 1e-9) {
    // With friends, morning waits for everybody (party.js). Until then this hour is spent and the next has not come.
    if (world.party && !world.party.mayPass(state)) { state.turnProgress = 1; break; }
    state.turnProgress = Math.max(0, state.turnProgress - 1);
    const t = advanceTurn(world, state, player, ctx);
    turns.push(t);
    if (t.passOut) { state.turnProgress = 0; break; }
  }
  return turns;
}

/** One hex walked. A hired cart, or your own, rolls on a road. */
export const spendMoveStep = (world, state, player, ctx = {}, share = 1) => addTurnProgress(world, state, player, share / maxMoveDistance(state), ctx);
/** `cost` things done. */
export const spendAction = (world, state, player, cost = 1, ctx = {}) => addTurnProgress(world, state, player, cost / actionsPerTurn(state), ctx);
export { countItem };
