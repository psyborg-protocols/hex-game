// raiders.js
// The war bands across the river: when they come, what for, and what stops them.
//
// Raids keep to the moon (state.js: moonOf). For four days and a morning nothing
// sets out, and that is a promise, not an average: it is what lets you walk to
// the far end of the map without the hut burning behind you. On the last
// afternoon come the omens: which camp, how many, and the way they will come. At
// nightfall they set out. At dawn whoever is still in your lands turns for home.
//
// state.raid.stage runs idle -> omen -> night -> done, once a moon.
//
// Everything here goes by turns: on each one a raider walks so many hexes, or
// hacks at what is in front of it. What happens when one of them meets you is
// fight.js, and goes by beats.

import { neighbors, distance } from '../world/hexgrid.js';
import { isWater } from '../world/tileset.js';
import { findPath } from '../world/pathfinding.js';
import { TURNS_PER_DAY, moonOf, worldClock, dayOf } from './state.js';
import { destroyStructure } from './build.js';
import { isLitFire } from './fires.js';
import { villageKey, isTrusted } from './economy.js';
import { stepFighter, clashes, beset } from './fighters.js';
import { TUNING as T } from './tuning.js';

/**
 * Everyone who fights.
 *   hp, dmg, armour
 *   reads   the Mind it takes to see what it is about to do
 *   hack    what it takes off a building in a turn
 *   gold    what it carries: [least, most]
 */
export const KINDS = {
  raider:  { name: 'Raider',   hp: 4,  dmg: 2, armour: 0, reads: 0, hack: 2, gold: [2, 4] },
  bandit:  { name: 'Bandit',   hp: 5,  dmg: 2, armour: 0, reads: 0, hack: 0, gold: [1, 3], speed: 2 },
  slinger: { name: 'Slinger',  hp: 3,  dmg: 1, armour: 0, reads: 1, hack: 1, gold: [2, 5], ranged: [2, 4] },
  brute:   { name: 'Brute',    hp: 8,  dmg: 4, armour: 1, reads: 2, hack: 4, gold: [6, 9] },
  warlord: { name: 'Warlord',  hp: 15, dmg: 3, armour: 1, reads: 3, hack: 4, gold: [40, 40] },
  militia: { name: 'Fighter',  hp: 6,  dmg: 2, armour: 0, reads: 0, hack: 0, gold: [0, 0], ally: true },
  wild_dog: { name: 'Wild Dog', hp: 2, dmg: 1, armour: 0, reads: 0, beast: true, speed: 2 },
  boar:    { name: 'Boar',     hp: 5,  dmg: 3, armour: 0, reads: 0, beast: true, speed: 2 },
  bear:    { name: 'Bear',     hp: 11, dmg: 3, armour: 0, reads: 1, beast: true },
  deer:    { name: 'Deer',     hp: 2,  dmg: 0, armour: 0, reads: 0, beast: true, speed: 4 },
};

const SHRINE_RADIUS = 3;
export const TOWER_RANGE = 3;

const key = (q, r) => `${q},${r}`;
export const alive = u => u.hp > 0;

export function newId(state) {
  state.unitSeq = (state.unitSeq || 0) + 1;
  return state.unitSeq;
}

export function makeUnit(kind, faction, at, extra = {}, state) {
  const k = KINDS[kind];
  return { id: newId(state), kind, faction, q: at.q, r: at.r, hp: k.hp, maxHp: k.hp, facing: 1, mode: 'raid', target: null, home: null, carry: [], ...extra };
}

export const hostiles = state => (state.units || []).filter(u => u.faction === 'raider' && alive(u));
/** Raiders out in your lands, as against the guards who stay by their fires. */
export const abroad = state => hostiles(state).filter(u => u.mode !== 'guard' && u.mode !== 'thief');

export const allCamps = map => [...map].filter(c => c.feature?.type === 'camp');
export const campsLeft = map => allCamps(map).filter(c => !c.feature.burned);

/** Raiders still standing guard at a camp. */
export const guardsAt = (state, camp) => hostiles(state).filter(u => u.mode === 'guard' && u.home?.q === camp.q && u.home?.r === camp.r).length;

/** Open ground around a hex to stand units on. */
export function standingRoom(map, at, n, taken = new Set()) {
  const out = [];
  const seen = new Set([key(at.q, at.r)]);
  const queue = [at];
  while (queue.length && out.length < n) {
    const cur = queue.shift();
    for (const nb of neighbors(cur.q, cur.r)) {
      const k = key(nb.q, nb.r);
      if (seen.has(k)) continue;
      seen.add(k);
      const col = map.get(nb.q, nb.r);
      if (!col || isWater(col.terrain)) continue;
      queue.push(nb);
      if (!taken.has(k) && !col.feature?.wall && !['village', 'camp', 'place'].includes(col.feature?.type)) { out.push({ q: nb.q, r: nb.r }); taken.add(k); }
      if (out.length >= n) break;
    }
  }
  return out;
}
export const occupied = state => new Set([...(state.units || []), ...(state.animals || [])].filter(alive).map(u => key(u.q, u.r)));

export const GARRISON = ['raider', 'raider', 'raider', 'slinger'];
export const HOLD = ['warlord', 'brute', 'brute', 'raider', 'slinger'];

function addGuard(map, state, camp, kind) {
  const at = standingRoom(map, camp, 1, occupied(state))[0] || camp;
  state.units.push(makeUnit(kind, 'raider', at, { mode: 'guard', home: { q: camp.q, r: camp.r } }, state));
}

/** Stand the guards at every camp. Called once, when a world starts. */
export function garrisonCamps(map, state) {
  for (const camp of campsLeft(map)) {
    if (guardsAt(state, camp)) continue;
    for (const kind of camp.feature.boss ? HOLD : GARRISON) addGuard(map, state, camp, kind);
  }
}

/** Left alone, a camp grows. */
function growCamps(map, state, moon, players = 1) {
  // With friends, one more at each fire for every one of you.
  if (moon > 1 && players > 1) for (const camp of campsLeft(map)) { const n = guardsAt(state, camp); if (n && n < Math.min(7, (camp.feature.boss ? HOLD : GARRISON).length + players - 1)) addGuard(map, state, camp, 'raider'); }
  if (moon <= 1 || (moon - 1) % T.campGrowsEvery) return;
  for (const camp of campsLeft(map)) {
    if (guardsAt(state, camp) >= 7) continue;
    addGuard(map, state, camp, moon % 2 ? 'brute' : 'raider');
  }
}

// ---------------------------------------------------------------- raids

const freshRaid = moon => ({ moon, stage: 'idle', from: null, target: null, band: [], startAt: null, route: null, routeAt: 0, felled: 0, lost: 0 });

export function ensureRaidState(state) {
  if (!state.raid || state.raid.stage == null) state.raid = freshRaid(0);
  return state.raid;
}

/**
 * The band a moon sends: few, and each one worth minding. Two the first moon, then
 * four, five, seven, and eight at most; a slinger for every three, a brute for every
 * four from the second moon. Each camp burned takes a quarter off it.
 */
export function raidBand(moon, burned = 0, players = 1) {
  // With friends, a third more for each of them.
  const size = Math.max(1, Math.min(12, Math.round(Math.min(T.raidMost, T.raidBase + T.raidPerMoon * moon) * Math.max(0.25, 1 - 0.25 * burned) * (1 + 0.3 * (players - 1)))));
  const band = Array(size).fill('raider');
  const slingers = moon >= 2 ? Math.floor(size / 3) : 0;
  const brutes = moon >= 2 ? Math.floor(size / 4) : 0;
  for (let i = 0; i < slingers; i++) band[size - 1 - i] = 'slinger';
  for (let i = 0; i < brutes; i++) band[i] = 'brute';
  return band;
}

const WORTH = { house: 7, hut: 5, brick_furnace: 4.5, stone_furnace: 4, hearth: 3.5, coop: 3.5, field: 3, tent_set: 3, hive: 2, watchtower: 2, campfire: 2, net_set: 0.5, cart_set: 1.5 };

/** Off limits: they will not come near a shrine. */
export const sheltered = (state, at) => state.built.some(s => s.item === 'shrine' && distance(s.q, s.r, at.q, at.r) <= SHRINE_RADIUS);

/** What a band goes for: something of yours, the brighter lit the better, or a village. */
function chooseTarget(map, state, from, rng) {
  const out = [];
  for (const b of state.built) {
    if (!WORTH[b.item] || sheltered(state, b) || map.get(b.q, b.r)?.feature?.type === 'place') continue;
    const lit = isLitFire(state, map.get(b.q, b.r)) ? 14 : 0;
    out.push({ kind: 'structure', q: b.q, r: b.r, score: WORTH[b.item] * 10 + lit - distance(b.q, b.r, from.q, from.r) * 0.6 + rng.next() * 12 });
  }
  for (const col of map) {
    if (col.feature?.type !== 'village') continue;
    out.push({ kind: 'village', q: col.q, r: col.r, score: 26 - distance(col.q, col.r, from.q, from.r) * 0.6 + rng.next() * 18 });
  }
  out.sort((a, b) => b.score - a.score);
  return out[0] ? { kind: out[0].kind, q: out[0].q, r: out[0].r } : null;
}

/** The night is over, one way or the other. */
function endNight(state, raid, events, type, extra = {}) {
  if (!raid.lost) state.stats.nightsHeld = (state.stats.nightsHeld || 0) + 1;
  events.push({ type, moon: raid.moon, felled: raid.felled || 0, lost: raid.lost || 0, ...extra });
}

/** The way the band will come, for the map to show. Worked out again as walls go up. */
function scoutRoute(map, raid, turn) {
  if (turn < (raid.routeAt || 0) || !raid.from || !raid.target) return;
  raid.routeAt = turn + 2;
  const p = pathFor(map, raid.from, besideHex(map, raid.from, raid.target));
  raid.route = p ? p.map(s => ({ q: s.q, r: s.r })) : null;
}

/** Turn the moon: omens, nightfall, dawn. */
export function tickSchedule(world, state, events, rng) {
  const { map } = world;
  const raid = ensureRaidState(state);
  const turn = worldClock(state);
  const m = moonOf(state);

  if (raid.moon !== m.moon) {
    if (raid.stage === 'night') {
      for (const u of abroad(state)) { u.mode = 'return'; u.target = null; }
      endNight(state, raid, events, 'dawn');
    }
    Object.assign(raid, freshRaid(m.moon));
    growCamps(map, state, m.moon, world.party ? world.party.present.length + 1 : 1);
  }

  const camps = campsLeft(map).filter(c => !c.feature.boss);
  const sources = camps.length ? camps : campsLeft(map);
  if (!sources.length) { raid.stage = 'done'; raid.route = null; return; }

  // A watchtower sees the fires being lit: the omens come a day sooner.
  // So does a Mind as clear as that.
  const tower = state.built.some(b => b.item === 'watchtower') || (state.skills?.mind?.level || 0) >= 5;
  const omensAt = tower ? m.omensAt - TURNS_PER_DAY : m.omensAt;

  if (raid.stage === 'idle' && turn >= omensAt) {
    const from = sources[Math.floor(rng.next() * sources.length)];
    raid.from = { q: from.q, r: from.r, name: from.feature.name };
    raid.target = chooseTarget(map, state, from, rng);
    raid.band = raidBand(m.moon, allCamps(map).length - campsLeft(map).length, world.party ? world.party.present.length + 1 : 1);
    raid.stage = 'omen';
    raid.routeAt = 0;
    raid.startAt = m.duskAt + Math.floor(rng.next() * 3);
    events.push({ type: 'omen', from: raid.from, target: raid.target, size: raid.band.length, tower });
  }
  if (raid.stage === 'omen' && turn >= raid.startAt) {
    raid.stage = 'night';
    const from = map.get(raid.from.q, raid.from.r);
    // Chosen again as they set out: what they came for may be gone, or be better lit.
    raid.target = from && !from.feature?.burned ? chooseTarget(map, state, from, rng) : null;
    if (raid.target) {
      const spots = standingRoom(map, from, raid.band.length, occupied(state));
      raid.band.forEach((kind, i) => state.units.push(makeUnit(kind, 'raider', spots[i] || from, { mode: 'raid', target: { ...raid.target }, home: { q: from.q, r: from.r } }, state)));
      events.push({ type: 'raid', from: raid.from, target: raid.target, size: raid.band.length });
    }
  }
  if (raid.stage === 'night' && !abroad(state).length) {
    raid.stage = 'done';
    raid.route = null;
    endNight(state, raid, events, 'held');
  }
  if (raid.stage === 'omen' || raid.stage === 'night') scoutRoute(map, raid, turn);
}

// ------------------------------------------------------------- movement

export function pathFor(map, u, goal) {
  return findPath(map, u, goal, { raider: true, limit: 3000 })
    || findPath(map, u, goal, { raider: true, breakWalls: true, limit: 3000 });
}

/** The free hex next to `t` nearest `u`, to walk to when you mean to stand by it. */
export function besideHex(map, u, t) {
  let best = null;
  for (const n of neighbors(t.q, t.r)) {
    const col = map.get(n.q, n.r);
    if (!col || isWater(col.terrain) || col.feature?.wall) continue;
    const d = distance(n.q, n.r, u.q, u.r);
    if (!best || d < best.d) best = { q: n.q, r: n.r, d };
  }
  return best || { q: t.q, r: t.r };
}

const face = (u, to) => { if (to.q !== u.q) u.facing = to.q > u.q ? 1 : -1; };

/** Walk up to `n` hexes toward a goal, stopping where `stop` says. Returns the hexes walked. */
export function march(map, state, u, goal, n, stop = () => false) {
  const path = pathFor(map, u, goal);
  const walked = [];
  let stood = 0;      // the last hex with room to stand
  if (!path) return walked;
  const taken = occupied(state);
  taken.delete(key(u.q, u.r));
  let left = n;
  for (const next of path.slice(1)) {
    const col = map.get(next.q, next.r);
    if (col?.feature?.wall) { u.bashing = { q: next.q, r: next.r }; break; }
    const cost = isWater(col?.terrain) && !map.bridgeAt(next.q, next.r) ? 2 : 1;
    if (left < cost) break;
    left -= cost;
    face(u, next);
    // A net across the water they wade is no net any more.
    if (col?.feature?.item === 'net_set') { walked.net = { q: next.q, r: next.r }; }
    walked.push({ q: next.q, r: next.r });
    if (!taken.has(key(next.q, next.r))) { u.q = next.q; u.r = next.r; stood = walked.length; }
    if (stop(u)) break;
  }
  walked.length = stood;
  return walked;
}

/** After a target falls: the next thing of yours nearby, or home with what they took. */
function retarget(state, map, u) {
  const next = state.built
    .filter(b => (WORTH[b.item] || ['palisade', 'stone_wall'].includes(b.item)) && !sheltered(state, b)
      && map.get(b.q, b.r)?.feature?.type !== 'place' && distance(b.q, b.r, u.q, u.r) <= 5)
    .sort((a, b) => distance(a.q, a.r, u.q, u.r) - distance(b.q, b.r, u.q, u.r))[0];
  if (next && u.carry.length < 3) u.target = { kind: 'structure', q: next.q, r: next.r };
  else { u.mode = 'return'; u.target = null; }
}

/** Something of yours took a blow. True if it fell. */
export function hack(world, state, u, col, events, dmg = KINDS[u.kind].hack) {
  const f = col?.feature;
  if (!f) return true;
  f.hp = (f.hp ?? 4) - dmg;
  events.push({ type: 'ransack', id: u.id, q: col.q, r: col.r });
  if (f.hp > 0) return false;
  const fallen = destroyStructure(world, state, col);
  if (state.raid) state.raid.lost = (state.raid.lost || 0) + 1;
  if (fallen) {
    u.carry.push(...fallen.loot);
    events.push({ type: 'destroyed', item: fallen.item, q: col.q, r: col.r, loot: fallen.loot });
  }
  for (const o of state.units) if (o.target?.q === col.q && o.target?.r === col.r) retarget(state, world.map, o);
  return true;
}

/**
 * A turn of everyone who is not fighting you just now.
 * @param stop  (unit) => boolean: near enough to you that beats should take over
 * @param opts  with friends: `mine`, which of them go by your hours, and not to turn the moon
 */
export function stepRaiders(world, state, player, events, rng, stop = () => false, { mine = () => true, schedule = true } = {}) {
  const { map } = world;
  if (schedule) tickSchedule(world, state, events, rng);
  for (const u of [...state.units]) {
    if (!alive(u) || u.engaged || !mine(u)) continue;
    u.bashing = null;
    // A thief nobody is fighting has gone, with whatever is still in his hands.
    if (u.mode === 'thief') { u.hp = 0; u.gone = true; events.push({ type: 'gotAway', unit: u }); continue; }
    if (u.faction === 'ally') { stepFighter(map, state, world.party?.leaderOf(u) || player, u, events); continue; }
    if (u.mode === 'guard') {
      if (u.home && distance(u.q, u.r, u.home.q, u.home.r) > 2) moved(events, u, march(map, state, u, besideHex(map, u, u.home), T.foeHexesPerTurn));
      continue;
    }
    if (u.mode === 'return') {
      if (!u.home || distance(u.q, u.r, u.home.q, u.home.r) <= 1 || map.get(u.home.q, u.home.r)?.feature?.burned) { u.hp = 0; u.gone = true; continue; }
      const w = march(map, state, u, besideHex(map, u, u.home), T.foeHexesPerTurn + 1);
      moved(events, u, w);
      // Nobody wanders about for ever: a day at the most, and they are home, or lost.
      u.going = (u.going || 0) + 1;
      if (u.going > 20 || (!w.length && (u.stuck = (u.stuck || 0) + 1) > 4)) { u.hp = 0; u.gone = true; }
      continue;
    }
    if (beset(state, u)) continue;
    const t = u.target;
    const tcol = t && map.get(t.q, t.r);
    const there = t && (t.kind === 'village' ? tcol?.feature?.type === 'village' : ['structure', 'field'].includes(tcol?.feature?.type));
    if (!there) { retarget(state, map, u); if (u.mode === 'return') continue; }
    if (distance(u.q, u.r, u.target.q, u.target.r) > 1) {
      if (stop(u)) continue;
      const w = march(map, state, u, besideHex(map, u, u.target), T.foeHexesPerTurn, stop);
      moved(events, u, w);
      if (w.net) { const net = map.get(w.net.q, w.net.r); if (net?.feature) { destroyStructure(world, state, net); events.push({ type: 'destroyed', item: 'net_set', q: net.q, r: net.r, loot: [] }); } }
      if (u.bashing) hack(world, state, u, map.get(u.bashing.q, u.bashing.r), events);
      else if (!w.length && (u.stuck = (u.stuck || 0) + 1) > 6) { u.mode = 'return'; }
      continue;
    }
    if (u.target.kind === 'village') pillage(state, u, map.get(u.target.q, u.target.r), events);
    else hack(world, state, u, map.get(u.target.q, u.target.r), events);
  }
  clashes(world, state, player, events, mine);
  towers(state, events, 2, mine);
  sweepUnits(state);
}

export function moved(events, u, path) { if (path.length) events.push({ type: 'moved', id: u.id, path: [...path] }); }

/** Two turns at a village's stalls, and it is shut for the whole of the next day. */
function pillage(state, u, col, events) {
  u.pillage = (u.pillage || 0) + 1;
  if (u.pillage < 2) return;
  state.raidedUntil ||= {};
  const k = villageKey(col.q, col.r);
  if (!(state.raidedUntil[k] > worldClock(state))) {
    state.raidedUntil[k] = (dayOf(state).day + 1) * TURNS_PER_DAY;
    if (isTrusted(state, col.q, col.r) && state.raid) state.raid.lost = (state.raid.lost || 0) + 1;
    events.push({ type: 'villageRaided', name: col.feature.name, q: col.q, r: col.r });
  }
  u.mode = 'return';
  u.target = null;
}

/** Watchtowers loose an arrow a turn at the nearest raider in range. */
export function towers(state, events, dmg = 2, mine = () => true) {
  for (const b of state.built) {
    if (b.item !== 'watchtower') continue;
    const foe = hostiles(state).filter(mine).map(u => ({ u, d: distance(u.q, u.r, b.q, b.r) })).filter(x => x.d <= TOWER_RANGE).sort((a, c) => a.d - c.d)[0];
    if (!foe) continue;
    foe.u.hp -= dmg;
    events.push({ type: 'arrow', from: { q: b.q, r: b.r }, id: foe.u.id, to: { q: foe.u.q, r: foe.u.r }, dmg });
    if (!alive(foe.u)) events.push({ type: 'fell', unit: foe.u, by: 'tower' });
  }
}

/** The dead and the departed leave the board. */
export function sweepUnits(state) {
  if (state.raid) state.raid.felled = (state.raid.felled || 0) + state.units.filter(u => !alive(u) && !u.gone && u.faction === 'raider' && !['guard', 'thief'].includes(u.mode)).length;
  state.units = state.units.filter(alive);
}

// ---------------------------------------------------------- those who help

/**
 * A fire lit where the villages can see it, near a camp: each that knows you
 * sends somebody. Once a moon, four at most, and they stay a day.
 */
export const SIGNAL_RADIUS = 7;
export function answerSignal(world, state, player, trusting) {
  const moon = moonOf(state).moon;
  if (state.signalled === moon || !trusting.length) return 0;
  const camp = campsLeft(world.map).find(c => distance(c.q, c.r, player.q, player.r) <= SIGNAL_RADIUS);
  if (!camp) return 0;
  state.signalled = moon;
  return muster(world, state, player, Math.min(4, trusting.length));
}
export function muster(world, state, at, n, days = 1) {
  const spots = standingRoom(world.map, at, n, new Set([...occupied(state), key(at.q, at.r)]));
  for (const s of spots) state.units.push(makeUnit('militia', 'ally', s, { mode: 'follow', until: worldClock(state) + days * TURNS_PER_DAY, ...(state.me ? { leader: state.me } : {}) }, state));
  return spots.length;
}

/** What a fallen foe leaves where it fell. `hides` says how much of a skin your knife can take off whole. */
export function spoilsOf(unit, rng, hides = () => 0) {
  const k = KINDS[unit.kind];
  const roll = (a, b) => a + Math.floor(rng.next() * (b - a + 1));
  const items = (unit.carry || []).filter(s => s?.qty > 0).map(s => ({ id: s.id, qty: s.qty }));
  const add = (id, qty) => qty > 0 && items.push({ id, qty });
  switch (unit.kind) {
    case 'raider': if (rng.next() < 0.35) add('hide', 1); break;
    case 'slinger': add('stone', roll(2, 4)); if (rng.next() < 0.3) add('flint', 1); break;
    case 'brute': add('ingot', 1); break;
    case 'warlord': add('ingot', 3); add('iron_mail', 1); break;
    case 'deer': add('meat', roll(2, 3)); add('bone', 2); add('hide', hides(roll(2, 3))); break;
    case 'boar': add('meat', roll(3, 4)); add('bone', 2); add('hide', hides(roll(1, 2))); break;
    case 'bear': add('meat', 4); add('bone', 3); add('honey', 2); add('hide', hides(4)); break;
    case 'wild_dog': add('bone', 1); add('hide', hides(1)); break;
    default:
  }
  return { gold: (k.gold ? roll(...k.gold) : 0) + (unit.purse || 0), items };
}

/** Torch a camp whose guards are all down. */
export function burnCamp(state, camp) {
  camp.feature.burned = true;
  if (state.race) camp.feature.by = state.me;
  state.stats.campsBurned = (state.stats.campsBurned || 0) + 1;
  for (const u of state.units) if (u.home?.q === camp.q && u.home?.r === camp.r && u.mode === 'return') u.home = null;
  const gold = camp.feature.boss ? 40 : 16;
  state.gold += gold;
  return { gold };
}
