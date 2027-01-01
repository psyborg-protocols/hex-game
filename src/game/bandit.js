// bandit.js
// The thief who comes over ahead of the raid.
//
// For two nights after the last raid nobody is about. From the third, somebody
// has come across to see what there is, and the nearer the raid the bolder he is
// (T.banditNights). He wants what is in your pack, not you: he will not come
// through a door, into a village, near a shrine, or under a watchtower. A fire
// keeps the dogs off and shows him where you are. Trees hide you, if you sit in
// the dark. A tent is hide and a knot, so it counts as outside, at half the chance.
//
// Whether you wake is your Mind (T.banditWake). Wake, and he is beside you with
// your things in his hands. Hit him once or twice and he drops them and runs. Sleep
// on, and you find out in the morning. Either way what gets away goes to the camp
// he came from, and it is there when you burn it.

import { ITEMS, ITEM_BASE_PRICES } from '../../data/game_data.js';
import { distance, neighbors } from '../world/hexgrid.js';
import { isWater } from '../world/tileset.js';
import { canStep } from '../world/pathfinding.js';
import { moonOf, dayOf, isFree, homes, itemName } from './state.js';
import { countItem, lentCount, removeItem } from './inventory.js';
import { levelOf } from './skills.js';
import { campsLeft, makeUnit, occupied, sheltered, TOWER_RANGE } from './raiders.js';
import { note, answer } from './journal.js';
import { TUNING as T } from './tuning.js';

const key = (q, r) => `${q},${r}`;
const TAKES = new Set(['raw', 'material', 'food']);

/** Is anybody about tonight at all? The nights of the moon that have a thief in them. */
export function bandOfThieves(map, state) {
  const night = moonOf(state).day;
  return isFree(state) || !campsLeft(map).length ? 0 : T.banditNights[night - 1] || 0;
}

/**
 * The chance that he finds you, lying down here: 0 behind a door.
 * @param ctx  what sleepContext() knows: { roof, inVillage, nearFire }
 */
export function banditRisk(map, state, at, ctx) {
  const about = bandOfThieves(map, state);
  if (!about || state.thiefOn === dayOf(state).day) return 0;
  if (ctx.inVillage || (ctx.roof && ctx.roof !== 'tent_set') || sheltered(state, at)) return 0;
  if (state.built.some(b => b.item === 'watchtower' && distance(b.q, b.r, at.q, at.r) <= TOWER_RANGE)) return 0;
  if ((state.units || []).some(u => u.faction === 'ally' && u.hp > 0 && distance(u.q, u.r, at.q, at.r) <= 3)) return 0;
  const hidden = !ctx.nearFire && map.get(at.q, at.r)?.feature?.type === 'trees';
  return Math.min(0.95, about + (ctx.nearFire ? T.banditFire : 0)) * (ctx.roof === 'tent_set' ? T.banditTent : 1) * (hidden ? T.banditTrees : 1);
}

/** The chance that you wake while he is at it. */
export const wakeChance = state => Math.min(0.97, (T.banditWake[levelOf(state, 'mind')] ?? 0.9) + (countItem(state, 'dog') ? T.banditDog : 0));

/** The best pile of plain goods among some slots, or as much of it as he can carry: { id, qty }. */
function bestPile(slots, lent = () => 0) {
  const piles = new Map();
  for (const s of slots) if (s && TAKES.has(ITEMS[s.id]?.kind)) piles.set(s.id, (piles.get(s.id) || 0) + s.qty);
  return [...piles].map(([id, n]) => [id, n - lent(id)]).filter(([, n]) => n > 0)
    .map(([id, n]) => { const worth = ITEM_BASE_PRICES[id] || 1; const qty = Math.max(1, Math.min(Math.ceil(n / 2), Math.floor(T.banditWorth / worth))); return { id, qty, worth: worth * qty }; })
    .sort((a, b) => b.worth - a.worth)[0] || null;
}

/** Out of a cart that was left standing (cart.js). Takes it from the slots, and says what it was, or null. */
export function rifleStash(slots) {
  const best = bestPile(slots);
  if (!best) return null;
  let left = best.qty;
  slots.forEach((s, i) => { if (s?.id !== best.id || !left) return; const n = Math.min(left, s.qty); s.qty -= n; left -= n; if (!s.qty) slots[i] = null; });
  return { gold: 0, items: [{ id: best.id, qty: best.qty }] };
}

/** Out of the pack: some coin, and the best pile of plain goods, or a part of it. Never a tool, or anything lent. */
function rifle(state) {
  const gold = Math.min(T.banditCoin, Math.ceil((state.gold || 0) / 3));
  const best = bestPile(state.inventory, id => lentCount(state, id));
  if (best) removeItem(state, best.id, best.qty);
  state.gold = (state.gold || 0) - gold;
  return { gold, items: best ? [{ id: best.id, qty: best.qty }] : [] };
}

/**
 * He has come. Returns null if there was nothing to take, else
 * { unit } if you woke, or { stolen, camp } if you did not.
 */
export function visit(world, state, player, rng) {
  const { map } = world;
  const camps = campsLeft(map).sort((a, b) => !!a.feature.boss - !!b.feature.boss || distance(a.q, a.r, player.q, player.r) - distance(b.q, b.r, player.q, player.r));
  const camp = camps[0];
  state.thiefOn = dayOf(state).day;
  if (!camp) return null;
  const loot = rifle(state);
  if (!loot.gold && !loot.items.length) return null;
  const from = { q: camp.q, r: camp.r, name: camp.feature.name };
  const taken = occupied(state);
  const open = (from, n) => { const c = map.get(n.q, n.r); return c && !isWater(c.terrain) && canStep(map, n, from, { raider: true }) && !taken.has(key(n.q, n.r)) && !['village', 'camp', 'place', 'structure'].includes(c.feature?.type); };
  const beside = neighbors(player.q, player.r).filter(n => open(player, n));
  const further = beside.flatMap(b => neighbors(b.q, b.r).filter(n => distance(n.q, n.r, player.q, player.r) === 2 && open(b, n)));
  if (beside.length && rng.next() < wakeChance(state)) {
    // Mostly you catch him at it. Sometimes he is up and off already: one stone, one arrow, or he has it.
    const off = further.length && rng.next() < T.banditOff;
    const spots = off ? further : beside;
    const at = spots[Math.floor(rng.next() * spots.length)];
    const unit = makeUnit('bandit', 'raider', at, { mode: 'thief', carry: loot.items, purse: loot.gold, nerve: 1 + Math.floor(rng.next() * 2), turn: off ? 2 : 0, off, home: { q: camp.q, r: camp.r }, facing: player.q >= at.q ? 1 : -1 }, state);
    state.units.push(unit);
    return { unit, off: !!off, loot, camp: from };
  }
  gone(state, loot, from);
  return { stolen: loot, camp: from };
}

const counted = (n, id) => `${n} ${itemName(id).toLowerCase()}`;
/** "3 hide and 5 coin" */
export function lootWords({ gold = 0, items = [] }) {
  const parts = [...items.map(s => counted(s.qty, s.id)), ...(gold ? [`${gold} coin`] : [])];
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0] || 'nothing';
}

/** He got away with it. It is not lost: it is in his camp. */
export function gone(state, loot, camp, { quiet = false } = {}) {
  if (!loot.gold && !loot.items.length) return;
  if (!quiet) state.stats.robbed = (state.stats.robbed || 0) + 1;
  (state.stolen ||= []).push({ gold: loot.gold, items: loot.items.map(s => ({ ...s })), q: camp.q, r: camp.r, day: dayOf(state).day });
  if (!quiet) note(state, `stolen:${dayOf(state).day}`, `I was robbed in the night. They took ${lootWords(loot)}, and the tracks go down to the river, towards ${camp.name || 'their camp'}.`, { q: camp.q, r: camp.r });
}

/** What a camp had of yours, when it has burned. The last of them has the rest. */
export function recover(map, state, camp) {
  const last = !campsLeft(map).length;
  const mine = (state.stolen || []).filter(s => last || (s.q === camp.q && s.r === camp.r));
  if (!mine.length) return null;
  state.stolen = state.stolen.filter(s => !mine.includes(s));
  const out = { gold: 0, items: [] };
  for (const s of mine) {
    out.gold += s.gold;
    for (const i of s.items) { const have = out.items.find(x => x.id === i.id); if (have) have.qty += i.qty; else out.items.push({ ...i }); }
    answer(state, `stolen:${s.day}`, 'I got it all back when I burned their camp.');
  }
  return out;
}

/** The evening sign: who is about tonight. Nothing to say if you are close to a door of your own. */
export function signAtDusk(map, state, player) {
  const p = bandOfThieves(map, state), m = moonOf(state);
  if (!p || m.phase !== 'fair') return null;
  if (homes(state).some(h => h.item !== 'tent_set' && distance(h.q, h.r, player.q, player.r) <= 8)) return null;
  const first = !state.toldThieves;
  state.toldThieves = 1;
  return { type: 'prowl', night: m.day, first };
}
