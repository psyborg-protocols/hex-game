// offers.js
// What you can do from where you are standing.
//
// The game does not open a menu of verbs; it offers the few that this hex
// affords, as a row of buttons along the bottom. Everything here is something
// the rules (sim.js) would let you do now: an offer never leads to a refusal,
// so what is not on the row is not possible yet, and the thing itself, when you
// click it, says why.
//
// Pure: a list of { id, kind, label, icon, important?, cost?, ... }. What each
// one does when it is pressed is main.js's business.

import { neighbors } from '../world/hexgrid.js';
import { isTrusted, isRaided } from './economy.js';
import { waitingIn, cropsToSow } from './farm.js';
import { isFire, isLitFire, isOldCamp, feedable } from './fires.js';
import { mendCost } from './build.js';
import { cartStops } from './cart.js';
import { nestHere, beesHome, swarmWants } from './swarm.js';
import { countItem, foodValue, maxEnergy } from './inventory.js';
import { maxHp } from './gear.js';
import { ITEMS, itemName, isNight, isFree, theirsAt } from './state.js';
import { restGain } from './turns.js';
import { sleepContext } from './sleep.js';
import { abroad } from './raiders.js';
import { canFeed } from './fight.js';
import { isDull, grindstone, KNIFE } from './ways.js';
import { isExplored } from './discovery.js';
import { HARVESTS } from './harvests.js';
import { snareCaught } from './nodes.js';
import { CROP_KINDS } from './farm.js';

const hud = name => `icons/hud/${name}.svg`;
const pic = id => ITEMS[id]?.icon;

/** The sleep action, named for where you would sleep: the one wording, in a village or out. */
export function sleepLabel(sc) {
  // Somebody is about tonight, and there is no door here.
  return sc.thief > 0 ? 'Risk Sleeping Here' : bedWords(sc);
}
/** From here up it is a different sort of cold, and the button says so. */
const BITTER = 0.13;
function bedWords(sc) {
  if (sc.inVillage) return `Sleep at ${sc.village.feature.name}`;
  const fire = sc.nearFire ? ' by the fire' : '';
  switch (sc.roof) {
    case 'house': return 'Sleep in the House';
    case 'hut': return 'Sleep in the Hut';
    case 'cave': return 'Sleep in the Cave';
    case 'tent_set': return 'Sleep in the Tent';
    default: return sc.nearFire ? `Sleep${fire}` : sc.warm ? 'Sleep Outdoors' : sc.chill >= BITTER ? 'Sleep in the Bitter Cold' : 'Sleep in the Cold';
  }
}

const BURNABLE = ['stone_furnace', 'brick_furnace'];

/** Everything on offer to the player of this game, the things that matter first. */
export function offersHere(sim) {
  const { map, state, player } = sim;
  if (state.fight) return [];
  const out = [];
  const add = (kind, label, icon, extra = {}) => out.push({ id: extra.id || kind, kind, label, icon, ...extra });
  const cols = [player, ...neighbors(player.q, player.r)].map(c => map.get(c.q, c.r)).filter(Boolean);
  const here = cols[0];
  const night = isNight(state);

  // Stuck somewhere you cannot walk home from.
  const back = sim.wayBack();
  if (back) add('wayBack', back.how === 'swim' ? 'Swim for Home' : 'Scramble Out', hud('heart'), { important: true, how: back.how });

  // Someone who has not seen you.
  for (const u of sim.unaware()) {
    add('surprise', `${u.how === 'throw' ? 'Throw a Stone' : u.how === 'shoot' ? 'Shoot First' : 'Strike First'}`, u.how === 'throw' ? pic('stone') : pic('sword'),
      { id: `surprise:${u.id}`, unit: u.id, how: u.how, q: u.q, r: u.r, important: u.kind !== 'boar' && u.kind !== 'bear' });
  }
  for (const d of sim.quarry()) add('hunt', d.how === 'shoot' ? 'Shoot the Deer' : 'Take the Deer', pic('meat'), { id: `hunt:${d.id}`, unit: d.id, q: d.q, r: d.r, important: true });
  for (const a of state.animals) if (a.hp > 0 && canFeed(state, player, a)) { add('feedDog', 'Hold Out Some Food', pic('meat'), { unit: a.id, q: a.q, r: a.r, important: true }); break; }

  if (countItem(state, KNIFE) && isDull(state) && grindstone(state)) add('sharpen', 'Sharpen the Knife', pic(KNIFE));

  if (sim.canCraft('haft_axe').ok) add('haft', 'Tie the Axe Head On', pic('axe_head'), { important: true });

  // A thing worked out in your head, waiting for you to say which.
  if (sim.insights()) add('insight', 'Work Something Out', 'icons/insight.svg', { important: true });

  // The places first.
  const village = cols.find(c => c.feature?.type === 'village');
  if (village) {
    const trusted = isTrusted(state, village.q, village.r);
    if (trusted && !isRaided(state, village.q, village.r)) add('trade', `Trade at ${village.feature.name}`, 'icons/market_stall.svg', { col: village });
    add('visit', `Visit ${village.feature.name}`, hud('eye'), { col: village, important: !trusted });
  }
  const ferry = sim.ferry();
  if (ferry) add('ferry', ferry.back ? 'Signal the Ferry Home' : 'Take the Ferry Over', pic('boat'), { cost: isFree(state) ? 0 : ferry.price });
  const camp = sim.campHere();
  if (camp) add('burn', `Burn ${camp.feature.name}`, hud('flame'), { col: camp, important: true });

  const place = sim.placeHere();
  if (place && !place.feature.done && place.id !== 'bear_cave') {
    if (place.ways) add('mendPlace', place.name.replace(/^The /, 'Look at the '), 'icons/hammer.svg', { col: place.col, important: true });
    else if (place.id === 'lost_garden' || (place.col.q === player.q && place.col.r === player.r)) {
      add('enterPlace', place.id === 'standing_stones' ? 'Sit Among the Stones' : 'Look Round the Garden', hud('eye'), { col: place.col, important: true });
    }
  }

  // The farm.
  const work = sim.fieldHere();
  if (work && work.do !== 'sow') add('workField', work.label, work.do === 'reap' ? pic(CROP_KINDS[here.feature.crop].item) : hud('hand'), { do: work.do, important: work.do === 'reap' });
  if (work?.do === 'sow') for (const crop of cropsToSow(state)) if (sim.canSow?.(crop) !== false) add('sow', `Sow ${CROP_KINDS[crop].name}`, pic(crop), { id: `sow:${crop}`, crop, important: true });
  for (const c of cols) {
    const w = waitingIn(c);
    if (w) add('takeWaiting', w.label, pic(w.id), { id: `take:${c.q},${c.r}`, col: c, important: true });
    if (c.feature?.item === 'coop' && (c.feature.feed || 0) < 4 && countItem(state, 'grain')) add('feedHens', 'Feed the Hens', pic('grain'), { id: `hens:${c.q},${c.r}`, col: c, important: !(c.feature.feed > 0) });
  }

  // Home, and the fires.
  const cart = cols.find(c => c.feature?.item === 'cart_set' && !theirsAt(state, c));
  if (cart) { add('takeCart', 'Take the Cart', pic('cart'), { col: cart }); add('openCart', 'Open the Cart', 'icons/chest.svg', { col: cart }); }
  if (cartStops(map, state, player)) add('leaveCart', 'Leave the Cart', pic('cart'));
  const home = cols.find(c => c.feature?.stash && c.feature.item !== 'cart_set' && !theirsAt(state, c));
  if (home) add('stash', { house: 'Open the House', hut: 'Open the Hut', tent_set: 'Open the Tent' }[home.feature.item] || 'Open the Cave', 'icons/chest.svg', { col: home });
  const fire = cols.find(c => isLitFire(state, c));
  const forge = cols.find(c => BURNABLE.includes(c.feature?.item) || (c.feature?.place === 'cold_forge' && c.feature.done));
  if (fire && fire.feature.item !== 'brick_furnace') add('cook', fire.feature.item === 'campfire' ? 'Roast Something' : 'Cook and Bake', pic('stew'));
  if (forge) add('forge', 'Smelt and Forge', pic('ingot'));
  for (const c of cols) {
    if (!isFire(c.feature)) continue;
    if (!feedable(state, c)) continue;
    const many = cols.filter(x => isFire(x.feature) && feedable(state, x)).length > 1;
    add('feedFire', c.feature.cold ? (many ? `Light the ${c.feature.name} Again` : 'Light It Again') : many ? `Wood on the ${c.feature.name}` : 'Add Wood', pic('log'), { id: `feed:${c.q},${c.r}`, col: c, important: !!c.feature.cold });
  }
  const old = cols.find(c => isOldCamp(map, c) && !c.feature);
  if (old && sim.canBuild('campfire', old).ok) add('light', 'Light the Campfire', pic('campfire'), { col: old, important: true });
  else if (!fire && !old && !village) {
    const at = sim.sites('campfire').find(c => sim.canBuild('campfire', c).ok);
    if (at) add('campfire', 'Make a Campfire', pic('campfire'), {});
  }
  for (const c of cols) {
    const id = mendCost(c);
    if (id && !theirsAt(state, c) && (isFree(state) || countItem(state, id) || (id === 'brick' && countItem(state, 'block')))) add('mend', `Mend the ${itemName(c.feature.item)}`, pic(id), { id: `mend:${c.q},${c.r}`, col: c });
    if (countItem(state, 'lime') && !c.feature?.lime && ['stone_wall', 'stone_furnace', 'house', 'shrine'].includes(c.feature?.item)) add('lime', `Lime the ${itemName(c.feature.item)}`, pic('lime'), { id: `lime:${c.q},${c.r}`, col: c });
    if (c.feature?.item === 'tent_set' && !theirsAt(state, c) && !(c.feature.stash || []).some(Boolean)) add('packTent', 'Roll Up the Tent', pic('tent'), { col: c });
  }

  if (countItem(state, 'skep_empty') && nestHere(map, state, player)) add('catchSwarm', beesHome(state) ? 'Catch the Swarm' : 'Catch the Swarm Now', pic('skep_empty'), { important: beesHome(state) && !swarmWants(map, state, player) });

  // What the ground gives, once you have stood and looked: so a rock does not
  // turn up a moment before the berries do.
  if (isExplored(state, player.q, player.r)) {
    for (const h of sim.harvests()) {
      if (!h.ok) continue;
      const gives = Object.keys(HARVESTS[h.spec.id]?.yields || {})[0];
      const icon = { hunt: 'icons/abilities/snare.svg', check_snare: 'icons/rabbit_face.svg', open_cache: 'icons/chest.svg', gather_cracked: pic('stone') }[h.spec.id] || pic(gives);
      const snare = h.spec.id === 'check_snare' && state.snares[`${player.q},${player.r}`];
      if (snare) { const got = snareCaught(state, snare); add('harvest', got ? 'Take the Rabbit' : 'Take Back the Cord', got ? icon : pic('cord'), { id: h.spec.id, harvest: h.spec.id, important: true }); continue; }
      add('harvest', h.spec.name, icon, { id: h.spec.id, harvest: h.spec.id });
    }
    if (sim.canProspect()) add('prospect', 'Read the Rock', pic('ore'));
  }
  if (!sim.canLook() && sim.scenicHere()) add('sit', 'Sit a While', hud('eye'));

  // Rest, and the night.
  const up = night || abroad(state).length > 0;
  const gain = restGain(sim.world, state, player);
  if (countItem(state, 'salve') && state.hp <= maxHp(state) - ITEMS.salve.heal) add('salve', 'Put On a Salve', pic('salve'), { gain: ITEMS.salve.heal, of: 'heart', important: state.hp <= maxHp(state) * 0.5 });
  const sc = sleepContext(map, state, player);
  if (night && !sc.raiders) add('sleep', sleepLabel(sc), hud('tired'), { cost: isFree(state) ? 0 : sc.canAfford ? sc.cost : 0, important: true });
  // Passing a turn is resting. By day it is only offered once you could do with it.
  if (gain >= 1 && (up || state.energy <= maxEnergy(state) / 2)) add('rest', 'Rest a Turn', hud('hourglass'), { gain: Math.floor(gain), of: 'energy', important: !up && state.energy < 2 && !foodValue(state) });
  else if (up) add('wait', 'Wait a Turn', hud('hourglass'));
  return out;
}
