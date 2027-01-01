// fight.js
// A fight goes by beats, and nothing moves until you do.
//
//   1. Every foe shows what it is about to do: the hex it will strike, the line
//      it will charge, the stone it will throw.
//   2. You do one thing: step, strike, guard, throw, shoot, wait.
//   3. Then it all happens, and they show you what comes next.
//
// There are no dice. A blow aimed at a hex you have left hits nothing, and
// whoever swung it is open: it loses a beat, and a blow on it bites deeper. So
// where you stand is the fight. Higher ground hits one harder and is hit one
// softer; trees stop stones and arrows; a push off a ledge hurts by the drop;
// beasts will not come beside a fire; a foe wading is as good as open.
//
// The rules live here and are pure: units are plain objects, everything that
// happened comes back as events. TURN_BEATS beats are a turn of the world.
//
// With friends (game/party.js) a beat is a round: each of you does one thing, in
// any order and at once (act), and when everybody has, they answer (answer). A
// "side" is everyone in the fight, [{ state, player }]. Alone it is you.

import { neighbors, neighbor, distance } from '../world/hexgrid.js';
import { isWater } from '../world/tileset.js';
import { canStep, findPath } from '../world/pathfinding.js';
import { KINDS, alive, makeUnit, standingRoom, hack, hostiles } from './raiders.js';
import { weaponOf, armourOf, hasShield } from './gear.js';
import { countItem, removeItem, ensureWorn, dishToday } from './inventory.js';
import { levelOf } from './skills.js';
import { useTool, wears } from './ways.js';
import { fireWithin } from './fires.js';
import { isNight, worldClock, isFree } from './state.js';
import { walkOptsOf } from './cart.js';
import { GUARD_RANGE } from './fighters.js';

export const TURN_BEATS = 6;
export const THROW = { dmg: 1, ranged: [2, 3] };

/** Too heavy to shove. */
export const HEAVY = new Set(['brute', 'warlord', 'boar', 'bear']);

const key = (q, r) => `${q},${r}`;
const same = (a, b) => a.q === b.q && a.r === b.r;

// --------------------------------------------------------------- the ground

const inWater = (map, at) => isWater(map.get(at.q, at.r)?.terrain) && !map.bridgeAt(at.q, at.r);
const wooded = col => col?.feature?.type === 'trees';

/** The height you fight from. A stone wall is yours to stand on, and only yours. */
export function heightOf(map, at, friend = false) {
  return map.surfaceAt(at.q, at.r) + (friend && map.get(at.q, at.r)?.feature?.stand ? 2 : 0);
}

/** The edge (0..5) that leads from a towards b in a straight line, or -1. */
export function lineEdge(a, b, most = 8) {
  for (let e = 0; e < 6; e++) {
    let c = a;
    for (let i = 0; i < most; i++) { c = neighbor(c.q, c.r, e); if (same(c, b)) return e; }
  }
  return -1;
}
const lineFrom = (a, e, n) => { const out = []; let c = a; for (let i = 0; i < n; i++) { c = neighbor(c.q, c.r, e); out.push({ q: c.q, r: c.r }); } return out; };

/** Hexes between two others, roughly: for what stands in the way of a stone. */
function between(a, b) {
  const n = distance(a.q, a.r, b.q, b.r);
  const out = [];
  let c = a;
  for (let i = 1; i < n; i++) {
    c = neighbors(c.q, c.r).slice().sort((x, y) => distance(x.q, x.r, b.q, b.r) - distance(y.q, y.r, b.q, b.r)
      || Math.abs(cross(a, b, x)) - Math.abs(cross(a, b, y)))[0];
    out.push({ q: c.q, r: c.r });
  }
  return out;
}
const flat = p => ({ x: p.q * 1.5, y: (p.r + (p.q & 1) * 0.5) * Math.sqrt(3) });
function cross(a, b, p) {
  const A = flat(a), B = flat(b), P = flat(p);
  return (B.x - A.x) * (P.y - A.y) - (B.y - A.y) * (P.x - A.x);
}

/** Can a stone or an arrow get from a to b? Trees stop it, and so does ground that stands higher than both. */
export function clearShot(map, a, b) {
  const top = Math.max(map.surfaceAt(a.q, a.r), map.surfaceAt(b.q, b.r));
  return between(a, b).every(c => { const col = map.get(c.q, c.r); return col && !wooded(col) && col.h <= top + 1 && !col.feature?.wall; });
}

const adjacentReach = (map, a, b, friendA = false) => Math.abs(heightOf(map, a, friendA) - heightOf(map, b, !friendA)) <= 3;

// ---------------------------------------------------------------- who is in it

const animalsIn = state => (state.animals || []).filter(a => a.kind !== 'deer');
/** Everyone against you in this fight. Somebody else's fight, elsewhere, is not yours. */
export const foes = state => (state.fight ? [...(state.units || []).filter(u => u.faction === 'raider'), ...animalsIn(state)].filter(u => alive(u) && u.engaged === state.fight.id) : []);
/** Everyone on your side of it. */
const sideOf = (world, state, player) => world.party?.side(state.fight) || [{ state, player }];
const nearest = (side, u) => (side.length === 1 ? side[0] : side.reduce((a, b) => (distance(b.player.q, b.player.r, u.q, u.r) < distance(a.player.q, a.player.r, u.q, u.r) ? b : a)));
/** Another player standing on this hex, if you are not alone in the world. */
const friendAt = (state, at) => (state.party ? Object.values(state.party).find(p => p.id !== state.me && !p.away && p.q === at.q && p.r === at.r) : null);
export const allies = state => (state.units || []).filter(u => alive(u) && u.faction === 'ally');
export const foeAt = (state, q, r) => foes(state).find(u => u.q === q && u.r === r) || null;

/** How near a foe has to come before it sees you. */
export function noticeRange(world, state, player, u) {
  const { map } = world;
  if (u.kind === 'wild_dog') return isNight(state) ? 5 : 3;
  if (u.kind === 'boar') return u.angry ? 6 : 2;
  if (u.kind === 'bear') return 2;
  let n = u.mode === 'guard' ? 4 : 3;
  if (isNight(state)) n -= fireWithin(map, state, player, 1) ? -1 : 1;
  if (wooded(map.get(player.q, player.r))) n -= 1;
  if (dishToday(state)?.awake) n -= 1;
  return Math.max(1, n);
}

/** Can it get at you from there without a long way round? */
function canReach(map, u, player, n) {
  if (KINDS[u.kind].ranged && distance(u.q, u.r, player.q, player.r) <= 4 && clearShot(map, u, player)) return true;
  if (inWater(map, player)) return false;
  const p = findPath(map, u, player, { raider: true, limit: 260 });
  return !!p && p.length - 1 <= n * 2 + 2;
}

/** The foes that have seen you, this moment, and are not in it yet. */
export function noticing(world, state, player) {
  const near = [...hostiles(state), ...animalsIn(state)].filter(u => alive(u) && !u.engaged && !(u.calm > worldClock(state)) && !['return', 'thief'].includes(u.mode));
  const seen = near.filter(u => {
    const n = noticeRange(world, state, player, u);
    return distance(u.q, u.r, player.q, player.r) <= n && canReach(world.map, u, player, n);
  });
  if (!seen.length) return seen;
  // One calls to the rest.
  for (const u of near) {
    if (seen.includes(u) || KINDS[u.kind].beast) continue;
    if (seen.some(s => !KINDS[s.kind].beast && distance(s.q, s.r, u.q, u.r) <= 3) && canReach(world.map, u, player, 5)) seen.push(u);
  }
  return seen;
}

/**
 * Bring foes in. Starts a fight if there is none.
 * @param surprise  you struck first, from where they had not seen you: they are open.
 */
export function engage(world, state, player, list, { surprise = false } = {}) {
  const events = [];
  const fresh = !state.fight;
  if (fresh) {
    state.fightSeq = (state.fightSeq || 0) + 1;
    state.fight = { id: state.fightSeq, beat: 0, since: 0, chase: 0, startedAt: worldClock(state) };
    state.reload = 0;
    world.party?.opened(state.fight);
  }
  for (const u of list) { u.engaged = state.fight.id; u.open = surprise; u.intent = null; u.idle = 0; }
  if (fresh) events.push({ type: 'fight', foes: list.map(u => u.id), surprise });
  planAll(world, sideOf(world, state, player));
  return events;
}

/** The fight is over, or left behind. */
export function endFight(state) {
  const f = state.fight;
  for (const u of [...(state.units || []), ...(state.animals || [])]) {
    if (!u.engaged || u.engaged !== f?.id) continue;
    u.engaged = false; u.intent = null; u.open = false; u.steady = false;
    u.calm = worldClock(state) + 2;
  }
  if (f) f.over = true;
  state.fight = null;
}

// ------------------------------------------------------------------ intents
//
// u.intent = { kind, cells:[{q,r}], dmg, heavy, to, path }
//   strike   one hex          cover    a hex you might step to
//   smash    three, in an arc sweep    all six round it
//   lunge    three in a line  charge   a line, as far as it goes
//   throw    a stone at a hex move, circle, call, hack, recover

const freeFor = (map, side, at, u) => {
  if (side.some(m => same(at, m.player))) return false;
  const { state } = side[0];
  if (friendAt(state, at)) return false;
  const all = [...state.units, ...(state.animals || [])];
  return !all.some(o => o !== u && alive(o) && same(o, at)) && !map.get(at.q, at.r)?.feature?.wall;
};

/** Who it goes for: you, or one of yours who is nearer. */
function preyOf(side, u) {
  const me = nearest(side, u), { player } = me;
  let best = { q: player.q, r: player.r, you: true, me, d: distance(u.q, u.r, player.q, player.r) };
  if (KINDS[u.kind].beast) return best;
  for (const a of allies(me.state)) {
    const d = distance(u.q, u.r, a.q, a.r);
    if (d < best.d) best = { q: a.q, r: a.r, unit: a, me, d };
  }
  return best;
}

/** One step along the way to a goal, round whoever is standing there. */
function stepTowards(map, side, u, goal, n = 1) {
  const p = findPath(map, u, goal, { raider: true, limit: 400 });
  const path = [];
  if (p) {
    for (const c of p.slice(1)) {
      if (path.length >= n || same(c, goal)) break;
      if (!freeFor(map, side, c, u)) break;
      path.push({ q: c.q, r: c.r });
    }
  }
  if (path.length) return path;
  // The way is taken: sidle round to another side.
  const d0 = distance(u.q, u.r, goal.q, goal.r);
  const round = neighbors(u.q, u.r).filter(c => canStep(map, u, c, { raider: true }) && freeFor(map, side, c, u) && distance(c.q, c.r, goal.q, goal.r) <= d0)
    .sort((a, b) => distance(a.q, a.r, goal.q, goal.r) - distance(b.q, b.r, goal.q, goal.r))[0];
  return round ? [{ q: round.q, r: round.r }] : [];
}

function stepAway(map, side, u, from) {
  const d0 = distance(u.q, u.r, from.q, from.r);
  return neighbors(u.q, u.r).filter(c => canStep(map, u, c, { raider: true }) && !isWater(map.get(c.q, c.r).terrain) && freeFor(map, side, c, u)
    && distance(c.q, c.r, from.q, from.r) > d0)
    .sort((a, b) => map.surfaceAt(b.q, b.r) - map.surfaceAt(a.q, a.r))[0] || null;
}

/** Away from you as fast as it can, and home if that is not through you. */
function runFrom(map, side, u, n) {
  const { player } = nearest(side, u);
  const path = [];
  let at = u;
  for (let i = 0; i < n; i++) {
    const d0 = distance(at.q, at.r, player.q, player.r);
    const next = neighbors(at.q, at.r).filter(c => canStep(map, at, c, { raider: true }) && freeFor(map, side, c, u) && distance(c.q, c.r, player.q, player.r) > d0)
      .sort((a, b) => isWater(map.get(a.q, a.r).terrain) - isWater(map.get(b.q, b.r).terrain) || (u.home ? distance(a.q, a.r, u.home.q, u.home.r) - distance(b.q, b.r, u.home.q, u.home.r) : 0))[0];
    if (!next) break;
    path.push({ q: next.q, r: next.r });
    at = next;
  }
  return path;
}

const arc = (u, t) => {
  const e = lineEdge(u, t, 1);
  return [e, (e + 1) % 6, (e + 5) % 6].map(x => { const c = neighbor(u.q, u.r, x); return { q: c.q, r: c.r }; });
};
const ring = u => neighbors(u.q, u.r).map(c => ({ q: c.q, r: c.r }));

export function planAll(world, side) {
  const claims = { strike: new Map(), cover: new Set() };
  const far = u => { const { player } = nearest(side, u); return distance(u.q, u.r, player.q, player.r); };
  const order = foes(side[0].state).sort((a, b) => far(a) - far(b) || a.id - b.id);
  const going = new Set();
  for (const u of order) {
    u.intent = plan(world, side, u, claims);
    const to = u.intent.path?.at(-1);
    if (to) { if (going.has(key(to.q, to.r))) u.intent = { kind: 'wait', cells: [] }; else going.add(key(to.q, to.r)); }
  }
}

function plan(world, side, u, claims) {
  const { map } = world;
  const k = KINDS[u.kind];
  if (u.open) return { kind: 'recover', cells: [] };
  if (u.dazed > 0) return { kind: 'recover', cells: [], dazed: true };
  const prey = preyOf(side, u);
  const { state, player } = prey.me;
  const at = { q: prey.q, r: prey.r };
  const d = prey.d;
  const level = adjacentReach(map, u, at);

  if (k.beast) {
    // Nothing on four legs comes beside a fire.
    const fire = fireWithin(map, state, player, 1);
    if (fire && u.kind !== 'bear') {
      const back = d <= 2 ? stepAway(map, side, u, player) : null;
      return { kind: 'circle', cells: [], path: back ? [{ q: back.q, r: back.r }] : [] };
    }
  }

  if (u.kind === 'boar') {
    const e = d >= 1 && d <= 5 ? lineEdge(u, at, 5) : -1;
    if (e >= 0) {
      const cells = [];
      let c = { q: u.q, r: u.r };
      for (const n of lineFrom(u, e, d + 1)) { if (!canStep(map, c, n, { raider: true }) || map.get(n.q, n.r)?.feature?.wall) break; cells.push(n); c = n; }
      if (cells.some(x => same(x, at))) return { kind: 'charge', cells, dmg: k.dmg, heavy: true, edge: e };
    }
    // Get in line with you.
    const spot = neighbors(u.q, u.r).filter(c => canStep(map, u, c, { raider: true }) && freeFor(map, side, c, u) && !isWater(map.get(c.q, c.r).terrain))
      .map(c => ({ c, line: lineEdge(c, at, 5) >= 0 && distance(c.q, c.r, at.q, at.r) >= 2 ? 0 : 3, d: distance(c.q, c.r, at.q, at.r) }))
      .sort((a, b) => (a.line + a.d) - (b.line + b.d))[0];
    return { kind: 'move', cells: [], path: spot ? [{ q: spot.c.q, r: spot.c.r }] : [] };
  }

  // He did not come for a fight. He will use the knife while you are in his way,
  // twice; then, or as soon as it has cost him enough, he is off.
  if (u.kind === 'bandit') {
    u.turn = (u.turn || 0) + 1;
    if (!u.ran && u.turn <= 2 && d === 1 && level) return { kind: 'strike', cells: [at], dmg: k.dmg };
    return { kind: 'flee', cells: [], path: runFrom(map, side, u, k.speed) };
  }

  if (u.kind === 'slinger') {
    const [lo, hi] = k.ranged;
    // It backs off, but not for ever: every other beat it has to look where it is going.
    if (d < lo) {
      const b = u.backed ? null : stepAway(map, side, u, at);
      u.backed = !!b;
      if (b) return { kind: 'move', cells: [], path: [{ q: b.q, r: b.r }] };
      if (level) return { kind: 'strike', cells: [at], dmg: k.dmg };
    }
    if (!u.reload && d <= hi && d >= lo && clearShot(map, u, at)) return { kind: 'throw', cells: [at], dmg: k.dmg };
    if (u.reload && d >= lo && d <= hi) return { kind: 'ready', cells: [] };
    return { kind: 'move', cells: [], path: stepTowards(map, side, u, at) };
  }

  if (u.kind === 'warlord') {
    if (!u.called && u.hp <= u.maxHp / 2) return { kind: 'call', cells: [] };
    if (d === 1 && level) {
      u.turn = (u.turn || 0) + 1;
      return u.turn % 2 ? { kind: 'strike', cells: [at], dmg: k.dmg } : { kind: 'sweep', cells: ring(u), dmg: k.dmg, heavy: true };
    }
    const e = d <= 3 ? lineEdge(u, at, 3) : -1;
    if (e >= 0) {
      const cells = [];
      let c = { q: u.q, r: u.r };
      for (const n of lineFrom(u, e, 3)) { if (!canStep(map, c, n, { raider: true }) || map.get(n.q, n.r)?.feature?.wall) break; cells.push(n); c = n; }
      if (cells.some(x => same(x, at))) return { kind: 'lunge', cells, dmg: k.dmg, heavy: true, edge: e };
    }
    return { kind: 'move', cells: [], path: stepTowards(map, side, u, at) };
  }

  if (d === 1 && level) {
    if (u.kind === 'brute') return { kind: 'smash', cells: arc(u, at), dmg: k.dmg, heavy: true };
    if (u.kind === 'bear') return { kind: 'maul', cells: arc(u, at), dmg: k.dmg, heavy: true };
    if (!prey.you) return { kind: 'strike', cells: [at], dmg: k.dmg };
    // The first goes for you. The next one watches where you might step.
    const already = claims.strike.get(player) || 0;
    claims.strike.set(player, already + 1);
    if (already > 0) {
      const c = neighbors(player.q, player.r).filter(n => distance(n.q, n.r, u.q, u.r) === 1 && !claims.cover.has(key(n.q, n.r))
        && canStep(map, player, n) && freeFor(map, side, n, null))
        .sort((a, b) => map.surfaceAt(b.q, b.r) - map.surfaceAt(a.q, a.r))[0];
      if (c) { claims.cover.add(key(c.q, c.r)); return { kind: 'cover', cells: [{ q: c.q, r: c.r }], dmg: k.dmg }; }
    }
    return { kind: 'strike', cells: [at], dmg: k.dmg };
  }
  // Out burning, and you are not close: they get on with it.
  if (u.mode === 'raid' && u.target?.kind === 'structure' && d >= 3 && distance(u.q, u.r, u.target.q, u.target.r) <= 1) return { kind: 'hack', cells: [], at: { q: u.target.q, r: u.target.r } };
  return { kind: 'move', cells: [], path: stepTowards(map, side, u, at, k.speed || 1) };
}

/** Can you read what this one is about to do? */
export const reads = (state, u) => levelOf(state, 'mind') >= KINDS[u.kind].reads || isFree(state);

/**
 * Everything about to land on a hex.
 * @returns {Array<{unit, dmg, heavy, known}>}
 */
export function threatsAt(state, at) {
  const out = [];
  for (const u of foes(state)) {
    const i = u.intent;
    if (i?.dmg && i.cells.some(c => same(c, at))) out.push({ unit: u, dmg: i.dmg, heavy: !!i.heavy, known: reads(state, u), kind: i.kind });
  }
  return out;
}

// ----------------------------------------------------------------- the blows

/** What a blow of theirs would take from you where you stand. */
export function takes(world, state, at, u, { dmg, heavy = false, guard = false, blocked = false } = {}) {
  const { map } = world;
  const mine = heightOf(map, at, true);
  const theirs = heightOf(map, u);
  let n = dmg + (theirs > mine ? 1 : 0) - (mine > theirs ? 1 : 0) - armourOf(state);
  if (blocked) return heavy ? Math.max(0, n - 2) : 0;
  if (guard) return Math.max(0, n - 1);
  return Math.max(1, n);
}

/** What a blow of yours would take from it. */
export function gives(world, state, player, u, w = weaponOf(state)) {
  const { map } = world;
  const open = u.open || u.dazed > 0 || inWater(map, u) || !u.engaged;
  const mine = heightOf(map, player, true);
  const theirs = heightOf(map, u);
  let n = (open ? w.open ?? w.dmg + 1 : w.dmg) + (mine > theirs ? 1 : 0) - (theirs > mine ? 1 : 0);
  if (!w.pierce) n -= KINDS[u.kind].armour;
  return Math.max(open || !KINDS[u.kind].armour ? 1 : 0, n);
}

/** Can you strike it from where you stand? */
export function inReach(world, player, u, w) {
  const d = distance(player.q, player.r, u.q, u.r);
  if (w.ranged) return d >= w.ranged[0] && d <= w.ranged[1] && clearShot(world.map, player, u);
  if (d > (w.reach || 1) || d < 1) return false;
  if (!adjacentReach(world.map, player, u, true)) return false;
  return d === 1 || clearShot(world.map, player, u);
}

/**
 * Everything you could do this beat.
 * @returns {Array<{do, id?, q?, r?, label, dmg?, risk}>} `risk` is what you would
 *          take for it, as far as you can read; -1 when you cannot.
 */
export function options(world, state, player) {
  const { map } = world;
  const w = weaponOf(state);
  const out = [];
  const risk = (at, extra = {}) => {
    const t = threatsAt(state, at).filter(x => !x.unit.gone && x.unit.id !== extra.without);
    if (t.some(x => !x.known)) return -1;
    let shield = extra.guard && hasShield(state);
    return t.reduce((n, x) => {
      const blocked = shield;
      shield = false;
      return n + takes(world, state, at, x.unit, { ...x, guard: extra.guard, blocked });
    }, 0);
  };
  for (const n of neighbors(player.q, player.r)) {
    if (!canStep(map, player, n, walkOptsOf(state, map, player)) || foeAt(state, n.q, n.r)) continue;
    if (allies(state).some(a => same(a, n)) || friendAt(state, n)) continue;
    if (map.get(n.q, n.r)?.feature?.type === 'village' || map.get(n.q, n.r)?.feature?.type === 'camp') continue;
    out.push({ do: 'step', q: n.q, r: n.r, risk: risk(n) });
  }
  for (const u of foes(state)) {
    if (inReach(world, player, u, w) && !(w.reload && state.reload > 0)) {
      const dmg = gives(world, state, player, u, w);
      const stops = dmg >= u.hp || (w.stun && !u.steady) || (w.push && !HEAVY.has(u.kind) && u.intent?.kind !== 'throw');
      out.push({ do: w.ranged ? 'shoot' : 'strike', id: u.id, q: u.q, r: u.r, dmg, kills: dmg >= u.hp, risk: risk(player, { without: stops ? u.id : null }) });
    }
    if (countItem(state, 'stone') > 0 && inReach(world, player, u, THROW)) {
      const dmg = gives(world, state, player, u, THROW);
      out.push({ do: 'throw', id: u.id, q: u.q, r: u.r, dmg, kills: dmg >= u.hp, risk: risk(player, { without: dmg >= u.hp ? u.id : null }) });
    }
  }
  // Somebody of yours is down beside you: a hand up is your beat.
  for (const f of fallenBeside(state, player)) out.push({ do: 'help', who: f.id, q: f.q, r: f.r, risk: risk(player) });
  out.push({ do: 'guard', risk: risk(player, { guard: true }) });
  out.push({ do: 'wait', risk: risk(player) });
  return out;
}

/** Friends who have gone down in this fight, within reach. */
const fallenBeside = (state, at) => (state.fight?.down || []).map(id => state.party?.[id]).filter(p => p && !p.away && distance(p.q, p.r, at.q, at.r) <= 1);

// ----------------------------------------------------------------- one beat

/**
 * You do one thing, and then it all happens.
 * @param a  {{do:'step'|'strike'|'shoot'|'throw'|'guard'|'wait', q?, r?, id?}}
 * @returns {{ok, message?, events, turn}} `turn` when TURN_BEATS have gone by.
 */
export function beat(world, state, player, a, rng) {
  const f = state.fight;
  if (!f) return { ok: false, events: [], message: '' };
  const r = act(world, state, player, a, rng);
  return r.ok ? answer(world, f, [{ state, player }], rng, r.events) : r;
}

/** Your part of a beat: { ok, message?, events }. It is done at once, and seen at once. */
export function act(world, state, player, a, rng) {
  const { map } = world;
  const events = [];
  const w = weaponOf(state);
  const target = a.id != null ? foes(state).find(u => u.id === a.id) : null;
  let guard = false;

  if (a.do === 'step') {
    const ok = options(world, state, player).some(o => o.do === 'step' && o.q === a.q && o.r === a.r);
    if (!ok) return { ok: false, events, message: "You can't step there." };
    events.push({ type: 'step', who: state.me, from: { q: player.q, r: player.r }, to: { q: a.q, r: a.r } });
    player.q = a.q; player.r = a.r;
  } else if (a.do === 'strike' || a.do === 'shoot' || a.do === 'throw') {
    const use = a.do === 'throw' ? THROW : w;
    if (!target || !inReach(world, player, target, use)) return { ok: false, events, message: "It's too far away." };
    if (a.do === 'throw' && !isFree(state) && !removeItem(state, 'stone', 1)) return { ok: false, events, message: "You don't have any stones to throw." };
    if (a.do === 'shoot' && state.reload > 0) return { ok: false, events, message: 'Drawing...' };
    const dmg = gives(world, state, player, target, use);
    hurtFoe(state, target, dmg, events, 'you', { how: a.do, from: { q: player.q, r: player.r } });
    if (a.do === 'shoot') state.reload = (w.reload || 0) + 1;
    if (a.do === 'strike' && alive(target)) {
      if (w.stun && !target.steady) { target.intent = { kind: 'recover', cells: [], dazed: true }; target.steady = 2; events.push({ type: 'stun', id: target.id }); }
      if (w.push && !HEAVY.has(target.kind)) push(map, state, player, target, events);
    }
    if (a.do === 'strike' && w.id && wears(w.id)) {
      const wore = useTool(state, w.id, rng, 0.5);
      if (wore) events.push(wore.dull ? { type: 'dulled', who: state.me, item: w.id } : { type: 'broke', who: state.me, item: w.id, left: wore.left });
    }
  } else if (a.do === 'help') {
    if (!fallenBeside(state, player).some(p => p.id === a.who) || !world.party?.helpUp(a.who)) return { ok: false, events, message: "I can't reach them." };
    events.push({ type: 'helped', who: a.who, by: state.me });
  } else if (a.do === 'guard') guard = true;
  state.stance = { guard, shield: guard && hasShield(state), riposte: guard ? w.riposte || 0 : 0, brace: guard ? w.brace || 0 : 0, reach: w.reach || 1 };
  return { ok: true, events };
}

/** Everybody has done one thing. Now those who came to help, the dogs, and then them. */
export function answer(world, f, side, rng, events = []) {
  const { map } = world;
  const { state } = side[0];

  // --- those with you -----------------------------------------------------
  for (const m of allies(state)) {
    // One who is holding a place comes to you only if you are fighting near it.
    const foe = foes(state).filter(u => !m.post || distance(u.q, u.r, m.post.q, m.post.r) <= GUARD_RANGE).map(u => ({ u, d: distance(u.q, u.r, m.q, m.r) })).sort((x, y) => x.d - y.d)[0];
    if (!foe || (world.party && foe.d > 9)) continue;
    if (foe.d <= 1) hurtFoe(state, foe.u, Math.max(1, KINDS.militia.dmg + (foe.u.open ? 1 : 0) - KINDS[foe.u.kind].armour), events, 'ally', { from: { q: m.q, r: m.r } });
    else { const p = stepTowards(map, side, m, foe.u); if (p.length) { m.q = p[0].q; m.r = p[0].r; events.push({ type: 'moved', id: m.id, path: p }); } }
  }
  f.beat += 1;
  for (const m of side) {
    if (!countItem(m.state, 'dog') || f.beat % 2 || m.state.hp <= 0) continue;
    const { player } = m;
    const foe = foes(state).filter(u => distance(u.q, u.r, player.q, player.r) <= 3).sort((x, y) => x.hp - y.hp)[0];
    if (foe) { hurtFoe(m.state, foe, 1, events, 'dog'); const { dog } = m.state; if (dog) { dog.q = player.q; dog.r = player.r; dog.bite = { q: foe.q, r: foe.r }; } }
  }

  // --- and them -----------------------------------------------------------
  const order = foes(state).sort((x, y) => (y.intent?.dmg ? 1 : 0) - (x.intent?.dmg ? 1 : 0));
  for (const u of order) {
    if (!alive(u)) continue;
    resolve(world, side, u, events, rng);
    if (side.every(m => m.state.hp <= 0)) break;
  }

  for (const { state: s } of side) {
    if (s.reload > 0) s.reload -= 1;
    // A salve, when it is that or fall.
    if (s.hp > 0 && s.hp <= 3 && countItem(s, 'salve') && !isFree(s)) {
      removeItem(s, 'salve', 1);
      s.hp += 5;
      events.push({ type: 'salve', who: s.me });
    }
  }
  const up = side.filter(m => m.state.hp > 0);

  // --- who is still in it ----------------------------------------------------
  let close = false;
  for (const u of foes(state)) {
    const { player } = nearest(up.length ? up : side, u);
    const d = distance(u.q, u.r, player.q, player.r);
    if (d <= 2) close = true;
    // Out of the light and gone, with whatever he still has hold of.
    if (u.kind === 'bandit' && u.intent?.kind === 'flee' && (d >= (u.off ? 4 : 5) || (u.cornered || 0) > 2)) {
      Object.assign(u, { hp: 0, gone: true, engaged: false });
      events.push({ type: 'gotAway', unit: u });
      continue;
    }
    const strayed = u.mode === 'guard' && u.home && distance(u.q, u.r, u.home.q, u.home.r) > 7;
    const gaveUp = u.intent?.kind === 'circle' ? (u.idle = (u.idle || 0) + 1) > 5 : false;
    const lost = d > 7 || (inWater(map, player) && !KINDS[u.kind].ranged);
    if (strayed || gaveUp || lost) {
      Object.assign(u, { engaged: false, intent: null, open: false, calm: worldClock(state) + (gaveUp ? 8 : 2) });
      if (gaveUp && u.kind === 'wild_dog') u.leaving = true;
      events.push({ type: 'left', id: u.id });
    }
  }
  f.chase = close ? 0 : f.chase + 1;
  // Ten beats with no blow landed by anybody, and it was only a stand-off.
  f.quiet = events.some(e => ['hit', 'hurt', 'allyHurt'].includes(e.type) && e.dmg > 0) ? 0 : (f.quiet || 0) + 1;
  if (f.quiet > (foes(state).some(u => u.mode === 'guard') ? 16 : 10)) for (const u of foes(state)) { Object.assign(u, { engaged: false, intent: null, open: false, calm: worldClock(state) + 4 }); events.push({ type: 'left', id: u.id }); }
  if (f.chase > 9) for (const u of foes(state)) if (u.mode === 'raid' || KINDS[u.kind].beast) { Object.assign(u, { engaged: false, intent: null, calm: worldClock(state) + 2 }); events.push({ type: 'left', id: u.id }); }

  for (const m of up.length ? up : side) for (const u of noticing(world, m.state, m.player)) { u.engaged = f.id; u.open = false; events.push({ type: 'joined', id: u.id }); }

  state.units = state.units.filter(alive);
  state.animals = (state.animals || []).filter(alive);
  for (const m of side) if (m.state.hp <= 0 && !m.state.down) { if (world.party) m.state.down = true; events.push({ type: 'down', who: m.state.me }); }
  if (!up.length) { endFight(state); return { ok: true, events, turn: false }; }
  if (!foes(state).length) { endFight(state); events.push({ type: 'fightOver' }); }
  else planAll(world, up);

  f.since += 1;
  const turn = f.since >= TURN_BEATS;
  if (turn) f.since = 0;
  return { ok: true, events, turn };
}

function hurtFoe(state, u, dmg, events, by, extra = {}) {
  u.hp -= dmg;
  events.push({ type: 'hit', who: state.me, id: u.id, dmg, by, q: u.q, r: u.r, ...extra });
  if (alive(u)) {
    // Once or twice, and nothing in your pack is worth it to him.
    if (u.kind === 'bandit' && dmg > 0 && !u.ran && (u.hits = (u.hits || 0) + 1) >= (u.nerve || 1)) {
      u.ran = true;
      events.push({ type: 'letGo', id: u.id, q: u.q, r: u.r, gold: u.purse || 0, items: u.carry || [] });
      u.carry = []; u.purse = 0;
    }
    return;
  }
  u.intent = null;
  if (state.raid && u.faction === 'raider' && !['guard', 'thief'].includes(u.mode)) state.raid.felled = (state.raid.felled || 0) + 1;
  events.push({ type: 'fell', who: state.me, unit: u, by });
}

/** Shoved a hex back: into the rock, off a ledge, into the river, or into a friend. */
function push(map, state, player, u, events) {
  const e = lineEdge(player, u, 2);
  if (e < 0) return;
  const to = neighbor(u.q, u.r, e);
  const col = map.get(to.q, to.r);
  const drop = col ? map.surfaceAt(u.q, u.r) - map.surfaceAt(to.q, to.r) : 0;
  const other = [...state.units, ...(state.animals || [])].find(o => o !== u && alive(o) && same(o, to)) || friendAt(state, to);
  if (u.intent && u.intent.kind !== 'throw') u.intent = { kind: 'reel', cells: [] };
  if (!col || drop < -1 || col.feature?.wall) { hurtFoe(state, u, 1, events, 'you', { how: 'rock' }); return; }
  if (other) { hurtFoe(state, u, 1, events, 'you', { how: 'shove' }); if (other.engaged && other.faction && other.faction !== 'ally') hurtFoe(state, other, 1, events, 'you', { how: 'shove' }); return; }
  events.push({ type: 'pushed', id: u.id, from: { q: u.q, r: u.r }, to: { q: to.q, r: to.r }, drop });
  u.q = to.q; u.r = to.r;
  if (inWater(map, u)) { u.dazed = 3; events.push({ type: 'splash', id: u.id }); }
  else if (drop >= 2) hurtFoe(state, u, Math.min(6, drop), events, 'you', { how: 'fall' });
}

/** A blow of theirs comes down on you, or on where you were. */
function land(world, side, u, events, i) {
  let hit = false;
  for (const { state, player } of side) {
    if (state.hp <= 0 || !i.cells.some(c => same(c, player))) continue;
    hit = true;
    const you = state.stance ||= {};
    const blocked = you.shield;
    const dmg = takes(world, state, player, u, { dmg: i.dmg, heavy: i.heavy, guard: you.guard, blocked });
    if (blocked) { you.shield = false; if (!i.heavy && i.kind !== 'throw') u.open = true; }
    state.hp -= dmg;
    events.push({ type: 'hurt', who: state.me, id: u.id, dmg, blocked, kind: i.kind, from: { q: u.q, r: u.r } });
    if (you.riposte && distance(u.q, u.r, player.q, player.r) <= 1) {
      hurtFoe(state, u, Math.max(1, you.riposte - KINDS[u.kind].armour), events, 'you', { how: 'riposte' });
      you.riposte = 0;
    }
  }
  if (i.kind !== 'throw') {
    for (const a of allies(side[0].state)) if (i.cells.some(c => same(c, a))) {
      hit = true;
      a.hp -= i.dmg;
      events.push({ type: 'allyHurt', id: a.id, dmg: i.dmg, q: a.q, r: a.r });
      if (!alive(a)) events.push({ type: 'fell', unit: a, by: 'raider' });
    }
  }
  return hit;
}

function resolve(world, side, u, events, rng) {
  const { map } = world;
  const { state } = side[0];
  const i = u.intent || { kind: 'wait', cells: [] };
  const go = path => {
    const walked = [];
    for (const c of path || []) {
      if (!freeFor(map, side, c, u)) break;
      if (c.q !== u.q) u.facing = c.q > u.q ? 1 : -1;
      u.q = c.q; u.r = c.r;
      walked.push(c);
      // Onto the point of a spear.
      const spear = side.find(m => m.state.stance?.brace && distance(u.q, u.r, m.player.q, m.player.r) <= m.state.stance.reach);
      if (spear) {
        hurtFoe(spear.state, u, Math.max(1, spear.state.stance.brace - KINDS[u.kind].armour), events, 'you', { how: 'brace' });
        spear.state.stance.brace = 0;
        break;
      }
    }
    if (walked.length) events.push({ type: 'moved', id: u.id, path: walked });
    return walked;
  };
  const was = u.open;
  u.open = false;
  if (u.steady > 0) u.steady -= 1;
  if (u.reload > 0) u.reload -= 1;

  switch (i.kind) {
    case 'recover':
      if (u.dazed > 0) u.dazed -= 1;
      if (u.dazed > 0) u.open = false;
      break;
    case 'strike':
    case 'cover':
    case 'smash':
    case 'maul':
    case 'sweep': {
      if (i.cells[0]?.q !== u.q && i.cells[0]) u.facing = i.cells[0].q > u.q ? 1 : -1;
      const hit = land(world, side, u, events, i);
      // A miss leaves it open. The heavy ones are open either way.
      if (alive(u) && i.kind !== 'cover' && (!hit || ['smash', 'sweep'].includes(i.kind))) { u.open = true; if (!hit) events.push({ type: 'miss', id: u.id, cells: i.cells }); }
      break;
    }
    case 'throw': {
      u.reload = 1;
      const hit = i.cells.some(c => side.some(m => same(c, m.player)));
      events.push({ type: 'stone', id: u.id, from: { q: u.q, r: u.r }, to: i.cells[0], hit });
      land(world, side, u, events, i);
      break;
    }
    case 'flee':
      u.cornered = go(i.path).length ? 0 : (u.cornered || 0) + 1;
      break;
    case 'charge':
    case 'lunge': {
      let hit = false;
      const path = [];
      for (const c of i.cells) {
        const met = side.find(m => same(c, m.player));
        if (met?.state.stance?.brace) {
          hurtFoe(met.state, u, met.state.stance.brace + 1 - KINDS[u.kind].armour, events, 'you', { how: 'brace' });
          met.state.stance.brace = 0;
          if (!alive(u)) break;
        }
        if (met) { hit = land(world, side, u, events, { ...i, cells: [c] }); break; }
        if (!freeFor(map, side, c, u)) break;
        path.push(c); u.q = c.q; u.r = c.r;
      }
      if (path.length) events.push({ type: 'moved', id: u.id, path, fast: true });
      if (!alive(u)) break;
      u.open = true;
      if (!hit) {
        events.push({ type: 'miss', id: u.id, cells: i.cells });
        // Straight on into whatever was behind you.
        const on = neighbor(u.q, u.r, i.edge);
        const col = map.get(on.q, on.r);
        if (u.kind === 'boar' && (!col || wooded(col) || col.h - map.surfaceAt(u.q, u.r) >= 2 || col.feature?.wall)) { hurtFoe(state, u, 2, events, 'you', { how: 'rock' }); if (alive(u)) u.dazed = 1; }
      }
      break;
    }
    case 'call': {
      u.called = true;
      const spots = standingRoom(map, u, 2, new Set([...state.units.filter(alive).map(o => key(o.q, o.r)), ...side.map(m => key(m.player.q, m.player.r))]));
      for (const s of spots) state.units.push(makeUnit('raider', 'raider', s, { mode: 'guard', home: u.home, engaged: u.engaged }, state));
      events.push({ type: 'call', id: u.id });
      break;
    }
    case 'hack': {
      const col = map.get(i.at.q, i.at.r);
      if (col?.feature) hack(world, state, u, col, events, Math.max(1, Math.round(KINDS[u.kind].hack / 2)));
      break;
    }
    case 'move':
    case 'circle': go(i.path); break;
    default:
  }
  void was; void rng;
}

/** Can a wild dog be won over from here? Mind 2, and something it would eat. */
export const DOG_LIKES = ['bone', 'meat', 'fish', 'meal'];
export function canFeed(state, player, u) {
  return u?.kind === 'wild_dog' && levelOf(state, 'mind') >= 2 && distance(u.q, u.r, player.q, player.r) <= 3
    && !countItem(state, 'dog') && DOG_LIKES.some(id => countItem(state, id) > 0);
}
export const inHand = state => ensureWorn(state).hand;
