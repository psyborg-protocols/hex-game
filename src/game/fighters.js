// fighters.js — the people who come when you lay a feast, or light a fire in sight of a camp.
//
// They walk with you, or they hold a place you have shown them: they stand round it, go
// a few hexes to meet raiders, and come back. You have to be near them to tell them so,
// or to pay them. They go home when their time is up, unless there is a fight on. Food
// or gold buys another day, dearer each time, three days at the most.
//
// Beside you they fight in your beats (fight.js). Anywhere else an hour is one exchange
// of blows, settled here, and they do worse than they would with you there.

import { distance, neighbors } from '../world/hexgrid.js';
import { TURNS_PER_DAY, worldClock, isFree, ITEMS } from './state.js';
import { KINDS, abroad, besideHex, march, moved } from './raiders.js';
import { foodToGive, removeItem } from './inventory.js';
import { TUNING as T } from './tuning.js';

/** How far from their place they go to meet somebody. */
export const GUARD_RANGE = 4;
/** How near you have to be to speak to them. */
export const SPEAK_RANGE = 4;
export const MOST_EXTRA = 3;

const near = (u, at, n) => distance(u.q, u.r, at.q, at.r) <= n;
export const fighters = state => (state.units || []).filter(u => u.kind === 'militia' && u.hp > 0);
/** Those who walk with you. Somebody else's walk with them. */
export const following = state => fighters(state).filter(u => !u.post && (!u.leader || u.leader === state.me));
/** Hours until the first of these goes home. */
export const hoursLeft = (state, who = fighters(state)) => (who.length ? Math.max(0, Math.min(...who.map(u => u.until)) - worldClock(state)) : 0);

/** Those who walk with you, and those at each place: [{ post, who, hours, near }]. */
export function companies(state, player) {
  const by = new Map();
  for (const u of fighters(state)) { if (!u.post && u.leader && u.leader !== state.me) continue; const k = u.post ? `${u.post.q},${u.post.r}` : ''; (by.get(k) || by.set(k, []).get(k)).push(u); }
  return [...by].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, who]) => ({ post: who[0].post || null, who, hours: hoursLeft(state, who), near: who.some(u => near(u, player, SPEAK_RANGE)) }));
}

/** "1 day 4 hours", "5 hours", "less than an hour" */
export function timeWords(hours) {
  const d = Math.floor(hours / TURNS_PER_DAY), h = Math.round(hours % TURNS_PER_DAY);
  const say = (n, w) => (n ? `${n} ${w}${n > 1 ? 's' : ''}` : '');
  return [say(d, 'day'), say(h, 'hour')].filter(Boolean).join(' ') || 'less than an hour';
}

// ------------------------------------------------------------------ orders

/** Hold this place. `n` of those who walk with you, or all of them. */
export function station(state, at, n = Infinity) {
  const who = following(state).filter(u => near(u, at, SPEAK_RANGE)).sort((a, b) => distance(a.q, a.r, at.q, at.r) - distance(b.q, b.r, at.q, at.r)).slice(0, n);
  for (const u of who) u.post = { q: at.q, r: at.r };
  return who.length;
}
/** Come with me. */
export function recall(state, player, post) {
  const who = fighters(state).filter(u => u.post && (!post || (u.post.q === post.q && u.post.r === post.r)));
  if (!who.some(u => near(u, player, SPEAK_RANGE))) return 0;
  for (const u of who) { delete u.post; if (state.me) u.leader = state.me; }
  return who.length;
}

// ------------------------------------------------------------- another day

/** What another day costs for these, and whether you have it: { n, gold, food, gives, canGold, canFood, done }. */
export function extendOffer(state, who) {
  const open = who.filter(u => (u.extra || 0) < MOST_EXTRA);
  const gold = open.reduce((a, u) => a + T.fighterGold + T.fighterMore * (u.extra || 0), 0);
  const food = open.reduce((a, u) => a + T.fighterFood + T.fighterMore * (u.extra || 0), 0);
  const gives = open.length && !isFree(state) ? foodToGive(state, food) : [];
  return { n: open.length, gold, food, gives, canGold: isFree(state) || state.gold >= gold, canFood: isFree(state) || !!gives, done: !open.length };
}

/** Pay them, in gold or in food, for one more day. A good meal puts them back on their feet as well. */
export function extend(state, player, who, how) {
  const o = extendOffer(state, who);
  if (!who.some(u => near(u, player, SPEAK_RANGE))) return { ok: false, message: "They're too far away to hear me." };
  if (o.done) return { ok: false, message: "They've stayed as long as they can. They have their own fields to see to." };
  if (how === 'food' ? !o.canFood : !o.canGold) return { ok: false, message: how === 'food' ? "That's more food than I have." : "I can't afford that." };
  if (!isFree(state)) { if (how === 'food') for (const g of o.gives) removeItem(state, g.id, g.qty); else state.gold -= o.gold; }
  for (const u of who) {
    if ((u.extra || 0) >= MOST_EXTRA) continue;
    u.extra = (u.extra || 0) + 1;
    u.until += TURNS_PER_DAY;
    u.told = false;
    if (how === 'food') u.hp = u.maxHp;
  }
  return { ok: true, n: o.n, message: how === 'food' ? "They eat well, and they'll stay another day." : "They'll stay another day." };
}
export const givesWords = gives => gives.map(g => `${g.qty} ${ITEMS[g.id].name.toLowerCase()}`).join(', ');

// ------------------------------------------------------------------ an hour

/** A turn of one of them, when it is not your fight. */
export function stepFighter(map, state, player, u, events) {
  const at = u.post || player;
  const foe = abroad(state).filter(f => near(f, at, u.post ? GUARD_RANGE : 6)).sort((a, b) => distance(a.q, a.r, u.q, u.r) - distance(b.q, b.r, u.q, u.r))[0];
  const left = u.until == null ? Infinity : u.until - worldClock(state);
  // Nobody walks out on a fight.
  if (left < 0 && !foe) { u.hp = 0; u.gone = true; events.push({ type: 'fighterLeft', id: u.id, post: u.post || null }); return; }
  if (left <= T.fighterWarn && left >= 0 && !u.told) { u.told = true; events.push({ type: 'fighterSoon', id: u.id, hours: left, post: u.post || null }); }
  const goal = foe || at, d = distance(u.q, u.r, goal.q, goal.r);
  if (d > 1) moved(events, u, march(map, state, u, besideHex(map, u, goal), T.foeHexesPerTurn + 2));
}

/** Has somebody got hold of this raider? Then it stands and fights, and your things can wait. */
export const beset = (state, f) => fighters(state).some(u => distance(u.q, u.r, f.q, f.r) <= 1);

/** Blows traded this hour wherever you are not in it. Both sides strike at once. */
export function clashes(world, state, player, events, ours = () => true) {
  const theirs = abroad(state).filter(f => !f.engaged && ours(f)), mine = fighters(state);
  if (!theirs.length || !mine.length) return;
  const weakest = list => list.sort((a, b) => a.hp - b.hp || a.id - b.id)[0];
  const blows = [];
  for (const u of mine) {
    const f = weakest(theirs.filter(x => near(x, u, 1)));
    if (f) blows.push({ to: f, by: u, dmg: Math.max(1, (near(u, player, 6) ? KINDS.militia.dmg : T.fighterAlone) - KINDS[f.kind].armour) });
  }
  for (const f of theirs) {
    if (f.mode === 'return') continue;
    const reach = KINDS[f.kind].ranged?.[1] ? 2 : 1;
    const u = weakest(mine.filter(x => near(x, f, reach)));
    // A wall to stand behind takes one off it.
    if (u) blows.push({ to: u, by: f, dmg: Math.max(1, KINDS[f.kind].dmg - (neighbors(u.q, u.r).some(n => world.map.get(n.q, n.r)?.feature?.wall) ? 1 : 0)) });
  }
  for (const b of blows) {
    if (b.to.hp <= 0) continue;
    b.to.hp -= b.dmg;
    events.push({ type: 'clash', id: b.to.id, by: b.by.id, dmg: b.dmg, q: b.to.q, r: b.to.r });
    if (b.to.hp <= 0) events.push({ type: 'fell', unit: b.to, by: b.to.kind === 'militia' ? 'raider' : 'ally' });
  }
}
