// fighter.mjs — how the headless player fights: no foresight beyond this beat,
// about what somebody who has understood the rules would do. It only uses what
// the screen shows: foes it cannot read are taken to be aiming at it.
//
// `skill` 1 thinks; 0 is somebody who just swings, for comparison.

import { distance } from '../../src/world/hexgrid.js';
import * as fight from '../../src/game/fight.js';
import { KINDS } from '../../src/game/raiders.js';
import { weaponOf, weaponsCarried } from '../../src/game/gear.js';
import { equipFromPack, countItem } from '../../src/game/inventory.js';

const HARD = { warlord: 5, brute: 3, bear: 3, slinger: 2, boar: 2, raider: 1.5, wild_dog: 1 };

export function wield(state, id) {
  if (state.worn.hand === id) return true;
  const i = state.inventory.findIndex(s => s?.id === id);
  return i >= 0 && equipFromPack(state, i).ok;
}

/** The best thing to have in hand against these. */
export function chooseWeapon(sim) {
  const { state } = sim;
  const foes = fight.foes(state);
  if (!foes.length) return;
  const have = weaponsCarried(state);
  const armoured = foes.some(f => KINDS[f.kind].armour);
  const order = armoured
    ? ['sword', 'pickaxe', 'iron_axe', 'iron_hammer', 'stone_axe', 'spear', 'stone_hammer', 'stone_knife', 'staff']
    : ['sword', 'iron_axe', 'iron_hammer', 'spear', 'pickaxe', 'stone_axe', 'stone_hammer', 'stone_knife', 'staff'];
  const near = Math.min(...foes.map(f => distance(f.q, f.r, sim.player.q, sim.player.r)));
  const bow = ['yew_bow', 'bow'].find(b => have.includes(b));
  if (bow && near >= 2 && (state.fight?.reload || 0) === 0) { wield(state, bow); return; }
  const best = order.find(w => have.includes(w));
  if (best) wield(state, best);
}

export function fightBeat(sim, skill = 1) {
  const { state, world, player } = sim;
  chooseWeapon(sim);
  const opts = sim.fightOptions();
  if (!opts.length) return null;
  const foes = fight.foes(state);
  if (skill === 0) {
    const hit = opts.filter(o => ['strike', 'shoot'].includes(o.do)).sort((a, b) => b.dmg - a.dmg)[0];
    if (hit) return sim.act(hit);
    return sim.act(opts.filter(o => o.do === 'step').sort((a, b) => near(foes, a) - near(foes, b))[0] || { do: 'wait' });
  }
  const dog = foes.find(f => fight.canFeed(state, player, f));
  if (dog && countItem(state, 'dog') === 0) return sim.feedDog(dog.id);

  const w = weaponOf(state);
  const guess = at => foes.filter(f => f.intent && !fight.reads(state, f) && distance(f.q, f.r, at.q, at.r) <= (KINDS[f.kind].ranged ? 4 : 1))
    .reduce((n, f) => n + KINDS[f.kind].dmg * 0.6, 0);
  // Nobody circles for ever: the longer it goes on, the more it will take to end it.
  const patience = Math.max(0.35, 1 - state.fight.beat / 60);
  const onlyFar = foes.every(f => KINDS[f.kind].ranged);
  const caution = (state.hp <= 4 ? 3 : state.hp <= 7 ? 1.8 : 1.2) * (onlyFar && state.hp > 3 ? 0.4 : patience);
  let best = null;
  for (const o of opts) {
    const at = o.do === 'step' ? o : player;
    const risk = o.risk >= 0 ? o.risk : guess(at) + fight.threatsAt(state, at).filter(t => t.known).reduce((n, t) => n + t.dmg, 0);
    let s = -risk * caution;
    if (risk >= state.hp) s -= 100;
    const d = near(foes, at);
    const want = w.ranged ? 3 : w.reach || 1;
    if (!o.dmg) s -= Math.abs(d - want) * (0.4 + (1 - patience) * 0.8 + (onlyFar ? 0.6 : 0));
    if (o.dmg) {
      const f = foes.find(x => x.id === o.id);
      s += o.dmg * (HARD[f.kind] || 1) * 0.7 + (o.kills ? 2.5 : 0);
      if (o.do === 'throw' && countItem(state, 'stone') < 2) s -= 0.5;
      if (w.push && o.do === 'strike') s += 0.5;
    }
    if (o.do === 'step') {
      const h = fight.heightOf(world.map, o, true) - fight.heightOf(world.map, player, true);
      s += Math.max(-1, Math.min(1, h)) * 0.5;
      const crowd = foes.filter(f => distance(f.q, f.r, o.q, o.r) === 1 && !f.open).length;
      s -= Math.max(0, crowd - 1) * 0.8;
      if (foes.some(f => f.open && distance(f.q, f.r, o.q, o.r) <= (w.ranged ? 4 : w.reach || 1))) s += 0.4;
      s -= 0.3;
    }
    if (o.do === 'guard') {
      s -= 0.4;
      if (w.brace && foes.some(f => ['move', 'charge', 'lunge'].includes(f.intent?.kind) && fight.reads(state, f) && distance(f.q, f.r, player.q, player.r) <= (w.reach || 1) + 1)) s += 3;
      const close = fight.threatsAt(state, player).filter(t => t.known && t.kind !== 'throw');
      if (w.riposte && close.length) s += w.riposte;
      if (state.worn.offhand && close.filter(t => !t.heavy).length === 1) s += 1.2;
    }
    if (o.do === 'wait') s -= 0.6;
    if (!best || s > best.s) best = { s, o };
  }
  return sim.act(best.o);
}
const near = (foes, at) => Math.min(...foes.map(f => distance(f.q, f.r, at.q, at.r)));

export function fightOn(sim, skill = 1, limit = 150) {
  let n = 0;
  const deaths = sim.state.stats.deaths;
  while (sim.state.fight && n++ < limit && sim.state.stats.deaths === deaths) fightBeat(sim, skill);
  return { beats: n, died: sim.state.stats.deaths > deaths };
}
