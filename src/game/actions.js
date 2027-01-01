// actions.js
// Doing things to the world: taking what it holds. Everything here changes the
// map as well as you: a vein runs out, a wood is felled to bare floor, a bed of
// clay is dug down to nothing.
//
// Building is in build.js, fires in fires.js, fields in farm.js.

import { harvestSpec, nearbyOre, cliffTarget, markPicked, toolFor } from './harvests.js';
import { addItem, countItem, removeItem, spend, canSpend } from './inventory.js';
import { learnGather, levelOf } from './skills.js';
import { itemName, ITEMS, isFree, worldClock, dayOf } from './state.js';
import { harvestsHere } from './discovery.js';
import { takeNode, snareCaught, snareSprung, SNARE_TURNS } from './nodes.js';
import { useTool, wears, hidesFrom, readyKnife, KNIFE } from './ways.js';
import { fieldWork, reap, weed } from './farm.js';
import { isLitFire } from './fires.js';
import { neighbors } from '../world/hexgrid.js';

export * from './fires.js';
export * from './build.js';

const roll = (rng, [lo, hi]) => lo + Math.floor(rng.next() * (hi - lo + 1));
const TOO_TIRED = 'Too tired to work. You need something to eat.';

/** What may be buried: nobody leaves nothing. */
const CACHES = [
  { gold: 8, items: {} }, { gold: 3, items: { flint: 3, cord: 2 } }, { gold: 0, items: { ingot: 1 } },
  { gold: 5, items: { salve: 2 } }, { gold: 0, items: { beans: 5, pumpkin: 1 } }, { gold: 4, items: { block: 3 } },
  { gold: 0, items: { hide: 3 } }, { gold: 0, items: { ore: 3 } },
];

/** How an axe goes, in the middle of a tree. */
const BREAKS = {
  head: 'The cord came undone before I got the tree down.',
  handle: 'The head flew off into the bushes before the tree came down.',
  gone: 'It broke before the tree did.',
};

/** Smoke keeps bees quiet: a fire on the hex or beside it, or a cloak pulled close. */
export const smoked = (map, state, at) => [at, ...neighbors(at.q, at.r)].some(c => isLitFire(state, map.get(c.q, c.r)));

/**
 * Run a harvest at the player's feet.
 * @returns {{ok, gained?, levels?, message, changed?, broke?, stung?, thought?}}
 *          `changed` lists columns whose art needs picking again.
 */
export function harvest(world, state, at, id, rng) {
  const { map } = world;
  const spec = harvestSpec(id);
  const entry = harvestsHere(map, state, at).find(h => h.spec.id === id);
  if (!spec || !entry) return { ok: false, message: 'There is nothing to gather here.' };
  if (!entry.ok) return { ok: false, message: entry.reasons[0] };
  if (!canSpend(state, spec.energy)) return { ok: false, message: TOO_TIRED };

  const col = map.get(at.q, at.r);
  const free = isFree(state);
  const k = `${col.q},${col.r}`;
  const changed = [];
  const out = { ok: true, changed, broke: [] };

  // --- a snare is set now and looked at later ----------------------------
  if (id === 'hunt') {
    if (!free && !removeItem(state, 'cord', 1)) return { ok: false, message: 'You need cord to set a snare.' };
    spend(state, spec.energy);
    state.snares ||= {};
    const luck = 0.7 + 0.05 * levelOf(state, 'homesteading');
    state.snares[k] = { q: col.q, r: col.r, at: worldClock(state), lucky: rng.next() < luck };
    state.stats.snares = (state.stats.snares || 0) + 1;
    return { ...out, gained: [], levels: learnGather(state, spec.skill, spec.xp), message: "I've set the snare where it runs. Now I'll leave it alone for a while." };
  }
  if (id === 'check_snare') {
    const s = state.snares?.[k];
    if (!snareSprung(state, s)) return { ok: false, message: `Nothing yet. I'll give it ${SNARE_TURNS - (worldClock(state) - s.at) > 3 ? 'half a day' : 'a little longer'}.` };
    if (!snareCaught(state, s)) {
      delete state.snares[k];
      addItem(state, 'cord', 1);
      (state.picked ||= {})[`${k}:rabbit`] = worldClock(state) + 12;
      return { ...out, gained: [], levels: [], message: 'It got away, but I still have the cord.' };
    }
  }

  const gained = [];
  const give = (item, qty) => {
    if (!qty) return;
    const got = addItem(state, item, qty);
    if (!got) return;
    const g = gained.find(x => x.id === item);
    if (g) g.qty += got; else gained.push({ id: item, qty: got });
  };

  // --- what comes of it --------------------------------------------------
  if (id === 'open_cache') {
    const c = CACHES[Math.floor(rng.next() * CACHES.length)];
    state.gold += c.gold;
    out.gold = c.gold;
    for (const [item, n] of Object.entries(c.items)) give(item, n);
  } else if (id === 'gather_cracked') {
    const c = col.cracked;
    for (const item of ['stone', 'ore']) {
      const before = countItem(state, item);
      give(item, c[item]);
      c[item] -= countItem(state, item) - before;
    }
    if (!(c.stone + c.ore)) delete col.cracked;
  } else {
    for (const [item, range] of Object.entries(spec.yields)) give(item, roll(rng, range));
    for (const [tool, extra] of Object.entries(spec.bonus || {})) {
      if (countItem(state, tool) === 0) continue;
      for (const [item, range] of Object.entries(extra)) {
        const n = roll(rng, range);
        if (item !== 'hide') { give(item, n); continue; }
        if (n) { readyKnife(state); give(item, hidesFrom(state, n)); if (useTool(state, KNIFE, rng)?.dull) out.dulled = true; }
      }
    }
  }

  // --- the tool that did it: a stone one may break, and give nothing -----
  const tool = spec.tool && toolFor(state, spec);
  if (tool && wears(tool) && !free) {
    const wore = useTool(state, tool, rng, id === 'fish' ? 0 : 1);
    if (wore?.broke) {
      out.broke.push(wore);
      // An axe that breaks, breaks before the tree does.
      if (id === 'fell_tree') {
        for (const g of gained) removeItem(state, g.id, g.qty);
        spend(state, spec.energy);
        return { ...out, gained: [], levels: learnGather(state, spec.skill, spec.xp / 2), message: BREAKS[wore.left] || BREAKS.gone };
      }
    }
  }

  if (!gained.length && !out.gold) return { ok: false, message: 'Your pack is full.' };
  spend(state, spec.energy);
  markPicked(state, col, id);
  takeNode(state, col, id, gained.reduce((n, g) => n + g.qty, 0));

  // --- what it costs the world ------------------------------------------
  if (id === 'check_snare') { delete state.snares[k]; (state.picked ||= {})[`${k}:rabbit`] = worldClock(state) + 24; }
  if (id === 'shoot_rabbit') (state.picked ||= {})[`${k}:rabbit`] = worldClock(state) + 24;

  if (spec.depletes === 'trees' && col.feature) {
    col.feature.remaining--;
    if (col.feature.remaining <= 0) {
      const pine = col.feature.kind === 'pine' || col.terrain.startsWith('pine');
      map.place(col.q, col.r, pine ? 'pine_floor' : 'forest_floor', col.h);
      changed.push(map.get(col.q, col.r));
    }
  }
  if (spec.depletes === 'ore') {
    const vein = nearbyOre(map, col);
    if (vein) {
      vein.feature.remaining -= gained.find(g => g.id === 'ore')?.qty || 1;
      if (vein.feature.remaining <= 0 && vein.feature.type === 'ore') delete vein.feature;
      if (vein.feature) vein.feature.remaining = Math.max(0, vein.feature.remaining);
      changed.push(vein);
    }
  }
  if (id === 'take_honey' && !smoked(map, state, at) && !free) {
    state.hp = Math.max(1, state.hp - 2);
    out.stung = 2;
  }

  out.gained = gained;
  out.levels = learnGather(state, spec.skill, spec.xp);
  const what = [...(out.gold ? [`${out.gold} gold`] : []), ...gained.map(g => `${g.qty} ${itemName(g.id)}`)].join(', ');
  out.message = `+ ${what}`;
  return out;
}

/** Reap, weed, or say what is needed at a field you stand on. */
export function workField(world, state, at) {
  const col = world.map.get(at.q, at.r);
  const w = fieldWork(world.map, state, col);
  if (!w || w.do === 'sow') return { ok: false, message: w ? "There's nothing growing here. I could sow it again." : "It's growing. I'll leave it alone." };
  if (!canSpend(state, 0.5)) return { ok: false, message: TOO_TIRED };
  const res = w.do === 'reap' ? reap(world.map, state, col) : weed(state, col);
  if (!res.ok) return res;
  spend(state, 0.5);
  return { ...res, do: w.do, changed: [col], levels: learnGather(state, 'homesteading', w.do === 'reap' ? 3 : 1.5) };
}

/** How many turns before a shaken wood has anything loose in it again. */
const SHAKE_AGAIN = 4;

/**
 * Shake a tree you have no axe for. It does not come down, but a branch does:
 * trying the thing you cannot yet do is never nothing.
 */
export function shakeTree(world, state, at) {
  const col = world.map.get(at.q, at.r);
  if (!col || col.feature?.type !== 'trees' || !(col.feature.remaining > 0)) return { ok: false };
  const k = `${col.q},${col.r}:shake`;
  state.picked ||= {};
  const turn = worldClock(state);
  if ((state.picked[k] ?? -1) > turn) return { ok: true, gained: [] };
  state.picked[k] = turn + SHAKE_AGAIN;
  const got = addItem(state, 'branch', 1);
  return { ok: true, gained: got ? [{ id: 'branch', qty: got }] : [] };
}

/** Read the Rock (Mind 3): on bare stone, the veins about you. Once a day anywhere. */
export const PROSPECT_RADIUS = 4;
export function prospect(world, state, at, distance) {
  if (levelOf(state, 'mind') < 3) return { ok: false, message: 'You do not yet know what to look for.' };
  if (!spend(state, 1)) return { ok: false, message: TOO_TIRED };
  const found = [];
  for (const col of world.map) {
    if (col.feature?.type !== 'ore' || col.feature.known) continue;
    if (distance(col.q, col.r, at.q, at.r) > PROSPECT_RADIUS) continue;
    col.feature.known = true;
    found.push(col);
  }
  (state.mind.prospected ||= {})[`${at.q},${at.r}`] = dayOf(state).day;
  return { ok: true, found, message: found.length === 0 ? 'No ore in this ground.'
    : found.length === 1 ? 'You read the rock, and find a vein of ore.' : 'You read the rock, and find veins of ore.' };
}

/** Is an item gear the player keeps when they fall? */
export const isKeepsake = id => ['tool', 'gear'].includes(ITEMS[id]?.kind);

/**
 * You fell. You wake at home with your tools and gear, but half of everything
 * else, and half your gold, is left lying where you went down.
 */
export function penaltyOnDeath(state) {
  const lost = [];
  for (let i = 0; i < state.inventory.length; i++) {
    const s = state.inventory[i];
    if (!s || isKeepsake(s.id)) continue;
    const drop = Math.floor(s.qty / 2);
    if (!drop) continue;
    s.qty -= drop;
    lost.push({ id: s.id, qty: drop });
    if (s.qty <= 0) state.inventory[i] = null;
  }
  const gold = Math.floor((state.gold || 0) / 2);
  state.gold -= gold;
  return { lost, gold };
}

export { cliffTarget };
