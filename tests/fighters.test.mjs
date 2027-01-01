// fighters.test.mjs — those who come to help: orders, time, pay, and a fight without you.

import { test, run, eq, ok } from './_harness.mjs';
import { Rng } from '../src/core/rng.js';
import { WorldMap } from '../src/world/mapformat.js';
import { generateWorld } from '../src/world/worldgen.js';
import { isWater, TERRAIN } from '../src/world/tileset.js';
import { distance, neighbors } from '../src/world/hexgrid.js';
import { Sim } from '../src/game/sim.js';
import { addItem, countItem, foodToGive } from '../src/game/inventory.js';
import { TURNS_PER_DAY, worldClock } from '../src/game/state.js';
import { place } from '../src/game/build.js';
import * as raiders from '../src/game/raiders.js';
import { fighters, following, companies, extendOffer, timeWords, GUARD_RANGE, MOST_EXTRA, hoursLeft } from '../src/game/fighters.js';

const json = JSON.stringify(generateWorld({ seed: 'one' }).toJSON());
const dry = c => c && !isWater(c.terrain) && TERRAIN[c.terrain]?.walk && !c.feature;
const game = (n = 6, items = {}) => {
  const map = WorldMap.fromJSON(JSON.parse(json)); map.seed = 'one';
  const sim = new Sim({ map, rng: new Rng('f') });
  sim.state.units = []; sim.state.animals = [];
  // A bit of level ground, with level ground round it.
  const at = [...map.columns.values()].filter(c => dry(c) && neighbors(c.q, c.r).every(x => { const t = map.get(x.q, x.r); return dry(t) && Math.abs(t.h - c.h) <= 1; })).sort((a, b) => distance(a.q, a.r, map.spawn.q, map.spawn.r) - distance(b.q, b.r, map.spawn.q, map.spawn.r))[0];
  sim.player.q = at.q; sim.player.r = at.r;
  raiders.muster(sim.world, sim.state, sim.player, n, 2);
  for (const [id, k] of Object.entries(items)) addItem(sim.state, id, k);
  return sim;
};
const hours = (sim, n, at = sim.player) => { const ev = []; for (let i = 0; i < n; i++) { sim.state.turn += 1; raiders.stepRaiders(sim.world, sim.state, at, ev, sim.rng); } return ev; };
const faraway = sim => [...sim.map.columns.values()].find(c => dry(c) && distance(c.q, c.r, sim.player.q, sim.player.r) > 20);

test('some can hold a place while the rest walk with you, and you have to be near to call them back', () => {
  const sim = game(6), home = { q: sim.player.q, r: sim.player.r };
  eq(sim.station(4).n, 4);
  eq(companies(sim.state, sim.player).map(c => [!!c.post, c.who.length]), [[false, 2], [true, 4]]);
  const far = faraway(sim); sim.player.q = far.q; sim.player.r = far.r;
  hours(sim, 20);
  ok(fighters(sim.state).filter(u => u.post).every(u => distance(u.q, u.r, home.q, home.r) <= 2), 'they stay where you put them');
  ok(!sim.recall(home).ok, 'too far to hear you');
  sim.player.q = home.q; sim.player.r = home.r;
  ok(sim.recall(home).ok && following(sim.state).length === 6);
});

test('food or gold buys another day, dearer each time, three at the most; and a meal mends them', () => {
  const sim = game(4, { bread: 30, berries: 20 }), s = sim.state; s.gold = 100;
  const who = fighters(s), until = who[0].until, price = [];
  for (const u of who) u.hp = 2;
  for (let i = 0; i < MOST_EXTRA; i++) { const o = extendOffer(s, who); price.push(o.gold); ok(sim.extendStay(who, i === 1 ? 'food' : 'gold').ok); }
  ok(price[0] < price[1] && price[1] < price[2], price.join());
  eq(who[0].until, until + MOST_EXTRA * TURNS_PER_DAY);
  eq(who[0].hp, who[0].maxHp);
  eq(s.gold, 100 - price[0] - price[2]);
  ok(countItem(s, 'berries') < 20, 'the plain food goes first');
  ok(!sim.extendStay(who, 'gold').ok, 'and then they have their own fields to see to');
  eq(foodToGive(s, 9999), null);
});

test('they say when they are about to go, go when their time is up, and never in the middle of a fight', () => {
  const sim = game(3), s = sim.state;
  eq(hoursLeft(s), 2 * TURNS_PER_DAY);
  sim.station();
  const ev = hours(sim, 2 * TURNS_PER_DAY - 3);
  eq(ev.filter(e => e.type === 'fighterSoon').length, 3);
  const c = [...sim.map.columns.values()].find(x => dry(x) && distance(x.q, x.r, sim.player.q, sim.player.r) === 2);
  const foe = raiders.makeUnit('brute', 'raider', c, { mode: 'raid', target: null, hp: 60, maxHp: 60, home: null }, s); s.units.push(foe);
  for (const u of fighters(s)) { u.hp = u.maxHp = 90; }
  foe.target = { kind: 'structure', q: sim.player.q, r: sim.player.r }; place(sim.map, s, sim.map.get(sim.player.q, sim.player.r), 'hut');
  hours(sim, 6);
  ok(raiders.alive(foe) && fighters(s).length === 3, 'still there, past their time');
  foe.hp = 0; raiders.sweepUnits(s);
  hours(sim, 1);
  eq(fighters(s).length, 0);
  eq([timeWords(28), timeWords(5), timeWords(48), timeWords(0)], ['1 day 4 hours', '5 hours', '2 days', 'less than an hour']);
});

test('at their place they meet raiders without you, cost them their lives, and lose their own; eight are worth more than four', () => {
  const night = n => {
    let down = 0, left = 0;
    for (let i = 0; i < 6; i++) {
      const sim = game(0), s = sim.state; sim.rng = new Rng(`n${i}`);
      s.turn = 9 * TURNS_PER_DAY + 12;       // the last night of the second moon
      const home = sim.map.get(sim.player.q, sim.player.r); place(sim.map, s, home, 'hut');
      raiders.muster(sim.world, s, home, n, 9); sim.station();
      const from = [...sim.map.columns.values()].filter(c => dry(c) && distance(c.q, c.r, home.q, home.r) === 6)[i];
      const spots = raiders.standingRoom(sim.map, from, 4);
      raiders.raidBand(2).forEach((k, j) => s.units.push(raiders.makeUnit(k, 'raider', spots[j], { mode: 'raid', target: { kind: 'structure', q: home.q, r: home.r } }, s)));
      s.raid = { moon: 2, stage: 'night', band: [], felled: 0, lost: 0 };
      const ev = hours(sim, 9, faraway(sim));
      down += ev.filter(e => e.type === 'fell' && e.unit.faction === 'raider').length; left += fighters(s).length;
    }
    return { down, left };
  };
  const four = night(4), eight = night(8);
  ok(eight.down > four.down && four.down > 2, JSON.stringify({ four, eight }));
  ok(eight.left < 8 * 6, 'and it is not for nothing');
});

test('they leave the camps alone: no army of villagers goes and burns one while you sit at home', () => {
  const sim = game(0), s = sim.state;
  const camp = raiders.campsLeft(sim.map)[0];
  raiders.garrisonCamps(sim.map, s);
  const guards = raiders.guardsAt(s, camp);
  const at = raiders.standingRoom(sim.map, camp, 9).pop();
  sim.player.q = at.q; sim.player.r = at.r;
  raiders.muster(sim.world, s, at, 6, 2); sim.station();
  hours(sim, 12, faraway(sim));
  eq(raiders.guardsAt(s, camp), guards);
  ok(GUARD_RANGE >= 3);
});

run('fighters');
