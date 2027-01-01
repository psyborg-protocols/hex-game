// farm.js
// Fields, hens, bees, a net, and whoever keeps them while you are away.
//
// What a field gives back is the ground it was dug in, what was grown there
// before, a little weeding, who its neighbours are, and what comes for it in the
// night. So two or three worked in turn beat six left alone:
//
//   soil      meadow 2, grass 1, the rest 0; one more beside water; 0 to 4
//   crops     grain and pumpkins take one out of it, beans put one back
//   hens      dung for the fields beside the coop, every other day
//   weeding   one more for a visit while it grows, twice at most
//   bees      one more for the fields beside the hive
//   crows     take from what stands ripe and unpicked
//   boar      take the lot, unless there is a fence, a fire, or a dog

import { neighbors, distance } from '../world/hexgrid.js';
import { cropFrame } from '../world/tileset.js';
import { CROPS as CROP_KINDS, ITEMS } from '../../data/game_data.js';
import { STRUCTURE_HP, TURNS_PER_DAY, dayOf, worldClock, itemName, isFree } from './state.js';
import { addItem, countItem, removeItem, lentCount } from './inventory.js';
import { levelOf } from './skills.js';
import { waterside } from './harvests.js';
import { fireWithin } from './fires.js';
import { TUNING as T } from './tuning.js';

export { CROP_KINDS };
export const SOIL_MOST = 4;
/** Pumpkins have a sheet of their own; the rest are drawn over the bare earth (render/farm_art.js). */
const SHEETS = { pumpkin: 'Tiles_FarmingPumpkins' };

const GROUND = { meadow: 2, grass: 1, forest_floor: 1, pine_floor: 0, steppes: 0 };

/** The soil a hex has, or would have as a field. */
export function soilOf(map, col) {
  if (col.feature?.type === 'field') return col.feature.soil;
  return (GROUND[col.terrain] ?? 0) + (waterside(col, map) ? 1 : 0);
}

const field = col => (col?.feature?.type === 'field' ? col.feature : null);
export const fieldsOf = (map, state) => state.built.filter(b => b.item === 'field').map(b => map.get(b.q, b.r)).filter(c => field(c));

function draw(col, stage) {
  const f = col.feature;
  col.sprite = SHEETS[f.crop] || 'Tiles_FarmingBase';
  col.frame = SHEETS[f.crop] ? cropFrame(stage, Math.abs(col.q * 7 + col.r * 13) % 2) : Math.abs(col.q * 7 + col.r * 13) % 3;
  f.stage = stage;
}

/** Turn the earth and sow it. */
export function newField(map, state, col, crop) {
  const soil = soilOf(map, col);
  map.place(col.q, col.r, 'farm', col.h, { sprite: 'Tiles_FarmingBase', frame: 0 });
  const c = map.get(col.q, col.r);
  c.feature = { type: 'field', crop: null, soil, hp: STRUCTURE_HP.field, maxHp: STRUCTURE_HP.field };
  sow(state, c, crop);
  return c;
}

function sow(state, col, crop) {
  Object.assign(col.feature, { crop, plantedAt: worldClock(state), weeded: 0, weededOn: dayOf(state).day, ripe: false, ripeAt: null, taken: 0 });
  draw(col, 0);
}

export const ripensAt = f => f.plantedAt + CROP_KINDS[f.crop].days * TURNS_PER_DAY - 6;

/** What this field would give if it were reaped now (or, unripe, when it is). */
export function yieldOf(map, state, col) {
  const f = field(col);
  const crop = f && CROP_KINDS[f.crop];
  if (!crop) return 0;
  const bees = neighbors(col.q, col.r).some(n => map.get(n.q, n.r)?.feature?.item === 'hive') ? 1 : 0;
  const skill = levelOf(state, 'homesteading') >= 4 ? 1 : 0;
  const n = crop.base + f.soil + Math.min(2, f.weeded || 0) + bees + skill;
  const per = f.crop === 'pumpkin' ? 0.5 : 1;     // fewer, and bigger
  return Math.max(1, Math.round(n * per) - (f.taken || 0));
}

/** What there is to do at a field: reap, weed, or sow it again. */
export function fieldWork(map, state, col) {
  const f = field(col);
  if (!f) return null;
  if (!f.crop) return { do: 'sow', label: 'Sow It Again', verb: 'Sowing' };
  if (f.ripe) return { do: 'reap', label: `Reap the ${CROP_KINDS[f.crop].name}`, verb: 'Reaping' };
  if (f.weededOn !== dayOf(state).day && (f.weeded || 0) < 2) return { do: 'weed', label: 'Weed the Field', verb: 'Weeding' };
  return null;
}

/** Reap it: the crop, and what it did to the ground. */
export function reap(map, state, col, into = null) {
  const f = field(col);
  if (!f?.ripe) return { ok: false, message: "It isn't ready yet." };
  const crop = CROP_KINDS[f.crop];
  const n = yieldOf(map, state, col);
  const got = into ? into(crop.item, n) : addItem(state, crop.item, n);
  if (!got) return { ok: false, message: 'Your pack is full.' };
  f.soil = Math.max(0, Math.min(SOIL_MOST, f.soil + crop.soil));
  const last = f.crop;
  Object.assign(f, { crop: null, ripe: false, last });
  col.sprite = 'Tiles_FarmingBase';
  col.frame = Math.abs(col.q * 7 + col.r * 13) % 3;
  return { ok: true, gained: [{ id: crop.item, qty: got }], message: `+ ${got} ${itemName(crop.item)}`, soil: f.soil };
}

export function weed(state, col) {
  const f = field(col);
  if (!f?.crop || f.ripe) return { ok: false, message: '' };
  f.weeded = Math.min(2, (f.weeded || 0) + 1);
  f.weededOn = dayOf(state).day;
  return { ok: true, message: "I've pulled the weeds out. I'll get more from it now." };
}

/** Sow a bare field again. Seeds come from `take`, your pack unless said. */
export function resow(state, col, crop, take = null) {
  const f = field(col);
  if (!f || f.crop) return { ok: false, message: '' };
  const seed = 2;
  const ok = take ? take(crop, seed) : (isFree(state) || (countItem(state, crop) - lentCount(state, crop) >= seed && removeItem(state, crop, seed)));
  if (!ok) return { ok: false, message: `You need ${seed} ${itemName(crop).toLowerCase()} to sow.` };
  sow(state, col, crop);
  return { ok: true, message: `You sow ${CROP_KINDS[crop].name.toLowerCase()}.` };
}

/** The crops you could sow from what you carry. */
export const cropsToSow = state => Object.keys(CROP_KINDS).filter(id => isFree(state) || countItem(state, id) - lentCount(state, id) >= 2);

// ------------------------------------------------------------- each turn

/** Fields grow by the clock. Returns the columns whose look changed. */
export function growCrops(world, state) {
  const changed = [];
  const turn = worldClock(state);
  for (const col of fieldsOf(world.map, state)) {
    const f = col.feature;
    if (!f.crop || f.ripe) continue;
    const need = ripensAt(f) - f.plantedAt;
    const age = turn - f.plantedAt;
    const stage = age >= need ? 2 : age >= need / 2 ? 1 : 0;
    if (stage !== f.stage) { draw(col, stage); changed.push(col); }
    if (age >= need) { f.ripe = true; f.ripeAt = turn; changed.push(col); }
  }
  return changed;
}

/** Ready to reap, here and now (the map editor's ripe fields). */
export function ripen(state, col) { const f = col.feature; f.plantedAt = worldClock(state) - CROP_KINDS[f.crop].days * TURNS_PER_DAY; f.ripe = true; f.ripeAt = worldClock(state); draw(col, 2); }

/** Is anything keeping beasts off this hex? A fence beside it, a fire near, a dog, a wall, somebody home. */
export function guarded(map, state, col) {
  if (neighbors(col.q, col.r).some(n => map.get(n.q, n.r)?.feature?.wall)) return 'fence';
  if (fireWithin(map, state, col, 2)) return 'fire';
  const dog = state.dog;
  if (dog?.mode === 'guard' && dog.guardAt && distance(dog.guardAt.q, dog.guardAt.r, col.q, col.r) <= 3) return 'dog';
  if (state.built.some(b => b.item === 'house' && distance(b.q, b.r, col.q, col.r) <= 3)) return 'house';
  return null;
}

/**
 * Dawn on the farm: hens lay, bees store, the net fills, crows and boar have had
 * their night, and the hand (if you keep one) does the round.
 */
export function farmDawn(world, state, events, rng) {
  const { map } = world;
  const changed = [];
  const day = dayOf(state).day;
  for (const b of [...state.built]) {
    const col = map.get(b.q, b.r);
    const f = col?.feature;
    if (!f) continue;
    if (b.item === 'coop') {
      if (f.feed > 0) { f.feed -= 1; f.eggs = Math.min(8, (f.eggs || 0) + 2); }
      if (day % 2 === 0) for (const n of neighbors(col.q, col.r)) {
        const o = field(map.get(n.q, n.r));
        if (o && o.soil < SOIL_MOST) o.soil += 1;
      }
    }
    // Bees that were bought are used to this. Wild ones take their time.
    if (b.item === 'hive' && day % 2 === 0) f.honey = Math.min(4, (f.honey || 0) + 1 + (neighborsMeadow(map, col) ? 1 : 0));
    if (b.item === 'net_set') f.fish = Math.min(4, (f.fish || 0) + 2);
  }
  // Crows: nobody picked it, so they do. A hand or a dog about keeps them off.
  for (const col of fieldsOf(map, state)) {
    const f = col.feature;
    if (!f.ripe || worldClock(state) - f.ripeAt < TURNS_PER_DAY) continue;
    if (['dog', 'house'].includes(guarded(map, state, col))) continue;
    if (yieldOf(map, state, col) > 1) {
      f.taken = (f.taken || 0) + 1;
      f.crows = true;
      events.push({ type: 'crows', q: col.q, r: col.r });
    }
  }
  for (const b of state.built.filter(x => x.item === 'house')) keepHouse(world, state, map.get(b.q, b.r), events, changed);
  return changed;
}

const neighborsMeadow = (map, col) => neighbors(col.q, col.r).some(n => ['meadow', 'farm'].includes(map.get(n.q, n.r)?.terrain));

// ----------------------------------------------------------- the stash

export function stashCount(col, id) {
  return (col?.feature?.stash || []).reduce((n, s) => n + (s?.id === id ? s.qty : 0), 0);
}
/** Put some in a home's stash; returns how many fitted. */
export function stashAdd(col, id, qty) {
  const stash = col?.feature?.stash;
  if (!stash) return 0;
  const stack = ITEMS[id]?.stack || 1;
  let left = qty;
  for (const s of stash) if (s?.id === id && left > 0) { const n = Math.min(stack - s.qty, left); s.qty += n; left -= n; }
  for (let i = 0; i < stash.length && left > 0; i++) {
    if (stash[i]) continue;
    const n = Math.min(stack, left);
    stash[i] = { id, qty: n };
    left -= n;
  }
  return qty - left;
}
export function stashTake(col, id, qty) {
  if (stashCount(col, id) < qty) return false;
  const stash = col.feature.stash;
  let left = qty;
  for (let i = stash.length - 1; i >= 0 && left > 0; i--) {
    if (stash[i]?.id !== id) continue;
    const n = Math.min(stash[i].qty, left);
    stash[i].qty -= n;
    left -= n;
    if (stash[i].qty <= 0) stash[i] = null;
  }
  return true;
}

// ------------------------------------------------- whoever lives with you

/** What the hand eats, plainest first. */
const HAND_EATS = ['egg', 'berries', 'meal', 'bread', 'pumpkin', 'beans', 'grain', 'fish', 'meat', 'honey', 'stew', 'cake'];

/**
 * A day's round: the fields within three hexes reaped, weeded and sown again
 * (what grew there last, unless the soil is spent and there are beans), the hens
 * fed, eggs and honey and fish brought in, the fire kept. For that they eat, out
 * of the stash; with nothing in it, nothing gets done.
 */
function keepHouse(world, state, home, events, changed) {
  if (home?.feature?.item !== 'house') return;
  const { map } = world;
  const f = home.feature;
  let hunger = 3;
  while (hunger > 0) {
    const id = HAND_EATS.find(x => stashCount(home, x) > (['grain', 'beans', 'pumpkin'].includes(x) ? 4 : 0));
    if (!id) break;
    stashTake(home, id, 1);
    hunger -= ITEMS[id].food;
  }
  f.handHungry = hunger > 0;
  if (f.handHungry) { events.push({ type: 'handHungry', q: home.q, r: home.r }); return; }

  const near = c => c && distance(c.q, c.r, home.q, home.r) <= 3;
  let brought = 0;
  const put = (id, n) => { const got = stashAdd(home, id, n); brought += got; return got; };
  for (const col of fieldsOf(map, state).filter(near)) {
    const w = col.feature;
    if (w.ripe) { const last = w.crop; if (reap(map, state, col, put).ok) { w.last = last; changed.push(col); } }
    if (!w.crop) {
      const want = w.soil <= 0 && stashCount(home, 'beans') >= 2 ? 'beans' : w.last;
      const crop = [want, 'beans', 'grain', 'pumpkin'].find(c => c && stashCount(home, c) >= 2);
      if (crop && resow(state, col, crop, (id, n) => stashTake(home, id, n)).ok) changed.push(col);
    } else if (!w.ripe) weed(state, col);
  }
  for (const b of state.built) {
    const col = map.get(b.q, b.r);
    const g = col?.feature;
    if (!g || !near(col)) continue;
    if (b.item === 'coop') {
      if (g.eggs) g.eggs -= put('egg', g.eggs);
      if (g.feed < 2 && stashTake(home, 'grain', 1)) g.feed += 1;
    }
    if (b.item === 'hive' && g.honey) g.honey -= put('honey', g.honey);
    if (b.item === 'net_set' && g.fish) g.fish -= put('fish', g.fish);
    if (['hearth', 'brick_furnace'].includes(b.item) && g.fuelUntil - worldClock(state) < TURNS_PER_DAY && stashTake(home, 'log', 1)) g.fuelUntil += T.logTurns;
  }
  if (brought) events.push({ type: 'handBrought', q: home.q, r: home.r, n: brought });
}

// ------------------------------------------------------- taking and feeding

/** Eggs, honey, fish: what is waiting in a thing you set up. */
export const WAITING = { coop: ['eggs', 'egg', 'Collect the Eggs'], hive: ['honey', 'honey', 'Take the Honey'], net_set: ['fish', 'fish', 'Empty the Net'] };
export function waitingIn(col) {
  const w = WAITING[col?.feature?.item];
  const n = w ? col.feature[w[0]] || 0 : 0;
  return n ? { id: w[1], qty: n, label: w[2] } : null;
}
export function takeWaiting(state, col) {
  const w = waitingIn(col);
  if (!w) return { ok: false, message: 'Nothing yet.' };
  const got = addItem(state, w.id, w.qty);
  if (!got) return { ok: false, message: 'Your pack is full.' };
  col.feature[WAITING[col.feature.item][0]] -= got;
  return { ok: true, gained: [{ id: w.id, qty: got }], message: `+ ${got} ${itemName(w.id)}` };
}
/** Grain for the hens: a day's worth each, a week at most. */
export function feedHens(state, col, n = 4) {
  const f = col?.feature;
  if (f?.item !== 'coop') return { ok: false, message: '' };
  const room = 7 - (f.feed || 0);
  const have = countItem(state, 'grain') - lentCount(state, 'grain');
  const put = Math.min(room, have, n);
  if (room <= 0) return { ok: false, message: "They've got plenty already." };
  if (put <= 0) return { ok: false, message: 'You need grain to feed them.' };
  removeItem(state, 'grain', put);
  f.feed = (f.feed || 0) + put;
  return { ok: true, message: put === 1 ? "The hens are fed." : `The hens have enough grain for ${put} day${put > 1 ? 's' : ''}.` };
}
