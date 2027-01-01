// state.js
// The player's whole mutable state, and the vocabulary derived from
// data/game_data.js that the rest of the game asks about.

import { ITEMS, RECIPES, SKILL_INFO, STRUCTURE_HP } from '../../data/game_data.js';

export { ITEMS, RECIPES, SKILL_INFO, STRUCTURE_HP };

export const SKILLS = Object.keys(SKILL_INFO);
export const MAX_LEVEL = 5;

/** Pack slots before any basket or cart. */
export const BASE_SLOTS = 16;
/** The array is this long so gear can open slots without reshaping it. */
export const MAX_SLOTS = 40;

export const BASE_MAX_ENERGY = 20;
export const BASE_MAX_HP = 10;

/** Turn-based day-night cycle: 12 turns of day followed by 12 turns of night. */
export const DAY_TURNS = 12;
export const NIGHT_TURNS = 12;
export const TURNS_PER_DAY = DAY_TURNS + NIGHT_TURNS;
export const DAY_LENGTH = TURNS_PER_DAY;

/**
 * Bedtime. A turn is an hour: nightfall is turn 12 of the day, so midnight is turn 18.
 * Still awake at midnight and you are tired all the next day; three turns later,
 * exhausted; one turn before dawn, you drop where you stand and sleep till morning.
 */
export const MIDNIGHT = DAY_TURNS + NIGHT_TURNS / 2;
export const SMALL_HOURS = MIDNIGHT + 3;
export const PASS_OUT = TURNS_PER_DAY - 1;
/** Fatigue levels, by how much of your max energy each one takes away. */
export const FATIGUE = [
  null,
  { id: 'tired', name: 'Tired', cut: 0.25 },
  { id: 'exhausted', name: 'Exhausted', cut: 0.5 },
];

export const DUSK = DAY_TURNS / TURNS_PER_DAY;

/**
 * Days in a moon: four fair days and a morning in which no raid ever sets out,
 * an afternoon of omens, and the night it comes. See moonOf, and raiders.js. Two
 * of the nights before it are quiet and the rest have a thief in them (bandit.js).
 */
export const MOON_DAYS = 5;
export const OMENS_TURN = 6;
export const OMENS_AT = OMENS_TURN / TURNS_PER_DAY;

export const BASE_MOVE_DISTANCE = 9;
export const ACTIONS_PER_TURN = 3;

export const WORN_SLOTS = [
  { id: 'hand', label: 'Hand' },
  { id: 'offhand', label: 'Off-hand' },
  { id: 'body', label: 'Body' },
  { id: 'feet', label: 'Feet' },
  { id: 'pack', label: 'Pack' },
];

export const createWorn = () => ({ hand: null, offhand: null, body: null, feet: null, pack: null });

/** Items that are structures rather than carryable goods. */
export const BUILDINGS = new Set(Object.values(ITEMS).filter(i => i.kind === 'structure').map(i => i.id));

/** How close you have to be to a structure to work at it. */
export const BUILD_REACH = 1;

export const isBuilding = id => BUILDINGS.has(id);
export const itemName = id => ITEMS[id]?.name || id;

/** Free-resource mode: a testing switch that turns off every *cost* and leaves every *rule*. */
export const isFree = state => !!state?.free;

/** The part of the state Mind keeps: what you have explored and found. */
export function createMindState() {
  return {
    explored: {},    // "q,r" -> scenic tier (0 = common)
    surveyed: {},    // "q,r" -> scenic tier explored personally by the player
    known: {},       // "q,r" -> how well you have looked: finds hidden less deep than this show
    lookedOn: {},    // "q,r" -> the day you last looked with your own eyes
    meditated: {},   // "q,r" -> 1 where the player has meditated at a scenic spot
    oreSigns: {},    // "q,r" -> 1 where an explored hex showed traces of ore
    roads: {},
    villages: {},    // "q,r" -> 1 for each village visited
    traded: {},
    places: {},      // place id -> 'seen' | 'done'
    farthest: 0,
    done: {},
  };
}

export function createState({ gold = 6, free = false } = {}) {
  const inventory = new Array(MAX_SLOTS).fill(null);
  // A few berries in your pocket, so the first minute is spent exploring rather
  // than starving.
  inventory[0] = { id: 'berries', qty: 5 };
  // And what was left of somebody's supper, out of the ashes: half a knife, to
  // whoever thinks of it.
  inventory[4] = { id: 'bone', qty: 1 };        // the first slot that is not for food (FOOD_SLOTS)
  return {
    inventory,
    worn: createWorn(),
    cloak: false,           // donned for good once you put a Hooded Cloak on
    playerColor: 'crimson', // your colour: dyes the cloak
    free,
    gold,
    energy: BASE_MAX_ENERGY,
    hp: BASE_MAX_HP,
    turn: 0,                // turn clock; see DAY_TURNS / NIGHT_TURNS
    turnProgress: 0,        // combined move + action fraction [0, 1) toward next turn
    eatenThisTurn: 0,
    fatigue: null,          // { level, until }: see FATIGUE and fatigueOf
    time: 0,                // animation / real-time frame seconds
    stepsWalked: 0,
    skills: Object.fromEntries(SKILLS.map(s => [s, { level: 0, xp: 0 }])),
    works: {},              // skill -> { recipe or place id: times made }
    ways: {},               // way id -> { how: 'taught' | 'own', grade }
    insightsSpent: 0,
    extraInsights: 0,       // the standing stones
    grades: {},             // tool id -> [{ g, used }] for each one you have, first in hand first
    dish: null,             // { id, day }: the dish that set today
    foodPlan: [null, null, null, null],     // what you have put in each numbered food slot yourself
    built: [],              // { item, q, r }
    stash: new Array(32).fill(null),
    prices: {},             // "q,r" of a village -> { itemId: price }
    trust: {},              // "q,r" of a village -> { done, favour }
    purses: {},             // "q,r" -> { moon, left }
    hired: [],              // { id, village, name, due }: tools hired by the day
    seen: { berries: 1 },   // items held or seen so far; unlocks recipes in UI
    thoughts: {},           // one-time lines already said
    journal: [],            // { id, day, text }: what you have seen and could not reach
    stats: { kills: 0, campsBurned: 0, deaths: 0, crafted: 0, nightsHeld: 0 },
    raid: null,             // the raid schedule; see raiders.js
    units: [],              // raiders, militia
    animals: [],            // deer, boar, wild dogs, the bear
    fight: null,            // the fight you are in; see fight.js
    drops: [],
    dropSeq: 0,
    won: false,
    log: [],
    mind: createMindState(),
  };
}

/** The clock everything runs on. */
export const worldClock = state => Math.max(0, Math.floor(state?.turn || 0));

/** Day number (from 1), turn within day (0..23), phase turn (1..12), and fraction (0..1). */
export function dayOf(state) {
  const t = Math.max(0, Math.floor(state?.turn || 0));
  const day = Math.floor(t / TURNS_PER_DAY) + 1;
  const turnInDay = t % TURNS_PER_DAY;
  const night = turnInDay >= DAY_TURNS;
  const phaseTurn = night ? (turnInDay - DAY_TURNS + 1) : (turnInDay + 1);
  const frac = turnInDay / TURNS_PER_DAY;
  return { day, turnInDay, isNight: night, phaseTurn, frac };
}
export const isNight = state => dayOf(state).isNight;

/** The fatigue level (0 rested, 1 tired, 2 exhausted) weighing on you this turn. */
export function fatigueOf(state) {
  const f = state?.fatigue;
  if (!f || isFree(state)) return 0;
  return (state.turn || 0) < f.until ? f.level : 0;
}

/**
 * Stayed up past a bedtime: raise fatigue to `level` until nightfall after next
 * dawn (all of tomorrow). Returns the level now in force.
 */
export function setFatigue(state, level) {
  const { day, isNight: night } = dayOf(state);
  const until = (night ? day : day - 1) * TURNS_PER_DAY + DAY_TURNS;
  const now = Math.max(fatigueOf(state), level);
  state.fatigue = { level: now, until: Math.max(until, state.fatigue?.until || 0) };
  return now;
}

/**
 * Where we are in the moon (in turns).
 *   phase   'fair'   nothing is coming
 *           'omens'  the last afternoon: tonight's raid is known
 *           'raid'   the last night
 */
export function moonOf(state) {
  const t = Math.max(0, Math.floor(state?.turn || 0));
  const span = MOON_DAYS * TURNS_PER_DAY;
  const index = Math.floor(t / span);
  const startAt = index * span;
  const day = Math.floor((t - startAt) / TURNS_PER_DAY) + 1;
  const turnInDay = t % TURNS_PER_DAY;
  const frac = turnInDay / TURNS_PER_DAY;
  const last = day === MOON_DAYS;
  return {
    moon: index + 1,
    day,
    turnInDay,
    frac,
    phase: last && turnInDay >= DAY_TURNS ? 'raid' : last && turnInDay >= OMENS_TURN ? 'omens' : 'fair',
    progress: (t - startAt) / span,
    startAt,
    omensAt: startAt + (MOON_DAYS - 1) * TURNS_PER_DAY + OMENS_TURN,
    duskAt: startAt + (MOON_DAYS - 1) * TURNS_PER_DAY + DAY_TURNS,
    dawnAt: startAt + span,
  };
}

// ------------------------------------------------------------- structures

/** `race` and `me` are only there in a race with friends (party.js): then what you build is yours. */
export function recordBuilt(state, item, q, r) {
  state.built.push({ item, q, r, ...(state.race ? { by: state.me } : {}) });
  return state.built[state.built.length - 1];
}

export function forgetBuilt(state, q, r) {
  state.built = state.built.filter(b => !(b.q === q && b.r === r));
}

/** In a race: is this mine, or whose is it? */
export const isMine = (state, b) => !state.race || !b?.by || b.by === state.me;
export const builtAt = (state, q, r) => state.built.find(b => b.q === q && b.r === r) || null;
export const theirsAt = (state, col) => { const b = state.race && col ? builtAt(state, col.q, col.r) : null; return b && !isMine(state, b) ? b : null; };

/** Does this structure stand anywhere in the world? */
export const hasBuilt = (state, item) => state.built.some(b => b.item === item);

/** Is there one within reach of `at`? */
export function builtNear(state, item, at, withinTiles, distanceFn) {
  if (!at) return false;
  return state.built.some(b => b.item === item
    && distanceFn(b.q, b.r, at.q, at.r) <= withinTiles);
}

/** The homes you have: a tent, a hut, a house, or a cave you took. */
export const homes = state => state.built.filter(b => (ITEMS[b.item]?.home || b.item === 'cave') && isMine(state, b));
