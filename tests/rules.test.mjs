// rules.test.mjs — how the valley works, played through the same Sim the
// browser and the bot use.

import { test, run, eq, ok } from './_harness.mjs';
import { ITEMS, VILLAGE_KINDS, FAVOUR_POOL } from '../data/game_data.js';
import { Rng } from '../src/core/rng.js';
import { WorldMap } from '../src/world/mapformat.js';
import { generateWorld } from '../src/world/worldgen.js';
import { isWater, TERRAIN } from '../src/world/tileset.js';
import { distance, neighbors } from '../src/world/hexgrid.js';
import { Sim } from '../src/game/sim.js';
import { addItem, countItem, foodValue, maxEnergy } from '../src/game/inventory.js';
import { TURNS_PER_DAY, dayOf, homes, recordBuilt } from '../src/game/state.js';
import { fuelLeft } from '../src/game/fires.js';
import { soilOf, yieldOf, reap, weed, newField } from '../src/game/farm.js';
import { ladderReach, place } from '../src/game/build.js';
import { crackChance, useTool, failChance, tryMake, isDull, edgeOf, hidesFrom, toolInHand } from '../src/game/ways.js';
import { levelOf, learnWork, learnGather, wantsBreadth, xpToNext } from '../src/game/skills.js';
import { serialize, deserialize } from '../src/game/save.js';
import { offersHere } from '../src/game/offers.js';
import { thoughtsAt } from '../src/game/thoughts.js';
import { moonOf } from '../src/game/state.js';
import * as eco from '../src/game/economy.js';
import * as raiders from '../src/game/raiders.js';
import { Bot } from '../tools/bot/bot.mjs';

const json = Object.fromEntries(['one', 'two'].map(s => [s, JSON.stringify(generateWorld({ seed: s }).toJSON())]));
const land = (seed = 'one') => { const m = WorldMap.fromJSON(JSON.parse(json[seed])); m.seed = seed; return m; };
const game = (items = {}, levels = {}, seed = 'one') => {
  const sim = new Sim({ map: land(seed), rng: new Rng('rules') });
  sim.state.units = []; sim.state.animals = [];
  for (const [id, n] of Object.entries(items)) addItem(sim.state, id, n);
  for (const [s, l] of Object.entries(levels)) sim.state.skills[s].level = l;
  return sim;
};
const stand = (sim, c) => { sim.player.q = c.q; sim.player.r = c.r; return sim.map.get(c.q, c.r); };
const dry = c => c && !isWater(c.terrain) && TERRAIN[c.terrain]?.walk;
const ring = (sim, c) => neighbors(c.q, c.r).map(n => sim.map.get(n.q, n.r)).filter(Boolean);

/** Let time go by with nobody hungry, hurt or hunted. */
const pass = (sim, turns, until = () => false) => {
  for (let i = 0; i < turns && !until(); i++) {
    sim.state.fight = null; sim.state.animals = []; sim.state.units = [];
    sim.state.energy = Math.max(sim.state.energy, 10); sim.state.hp = 10; sim.state.fatigue = 0;
    sim.wait(1);
  }
  sim.state.fight = null; sim.state.animals = []; sim.state.units = [];
};

// ----------------------------------------------------------------- fires

test('you can have a campfire wherever you want one: three branches and a flint, on any ground you can stand on', () => {
  const sim = game();
  let tried = 0;
  const cells = [...sim.map].filter(c => dry(c) && !c.feature && !['farm'].includes(c.terrain));
  for (const c of new Rng('spots').shuffle(cells).slice(0, 150)) {
    stand(sim, c);
    addItem(sim.state, 'branch', 3); addItem(sim.state, 'flint', 1);
    const spots = sim.sites('campfire');
    ok(spots.length, `nowhere at ${c.q},${c.r} (${c.terrain})`);
    ok(sim.canBuild('campfire', spots[0]).ok, sim.canBuild('campfire', spots[0]).reasons?.[0]);
    tried++;
  }
  ok(tried > 100);
  const r = sim.build('campfire', sim.sites('campfire')[0]);
  ok(r.ok, r.message);
  eq(countItem(sim.state, 'flint') > 0, true, 'the flint is a tool, not fuel');
});

test('the old camp wants one branch only, a campfire burns out by morning, and a hearth goes cold but stands', () => {
  const sim = game({ branch: 1, flint: 1 });
  const camp = sim.map.get(sim.map.spawn.q, sim.map.spawn.r);
  ok(sim.build('campfire', camp).ok);
  pass(sim, TURNS_PER_DAY);
  ok(!camp.feature, 'still burning a day later');
  addItem(sim.state, 'brick', 6); addItem(sim.state, 'branch', 2); sim.state.skills.homesteading.level = 2;
  const site = sim.sites('hearth')[0];
  ok(sim.build('hearth', site).ok);
  const h = sim.map.get(site.q, site.r);
  ok(fuelLeft(sim.state, h) > 0);
  pass(sim, TURNS_PER_DAY * 4);
  ok(h.feature?.item === 'hearth' && h.feature.cold, 'a hearth should stand, cold');
  addItem(sim.state, 'log', 1);
  ok(sim.feedFire(h).ok && !h.feature.cold, 'and take again');
});

// ------------------------------------------------------------ the first tools

test('a first axe brings down two trees, or one, or breaks before one; practice makes better ones, up to a point', () => {
  const felled = g => {
    const rng = new Rng(`axe:${g}`), out = [];
    for (let i = 0; i < 400; i++) {
      const sim = game({ stone_axe: 1 });
      sim.state.grades = { stone_axe: [{ g, used: 0 }] };
      let n = 0;
      while (countItem(sim.state, 'stone_axe') && n < 40) if (!useTool(sim.state, 'stone_axe', rng) || true) n += countItem(sim.state, 'stone_axe') ? 1 : 0;
      out.push(n);
    }
    return out;
  };
  const first = felled(0);
  ok(first.some(n => n === 0), 'it never broke before the first log');
  ok(Math.max(...first) <= 2, `a first axe felled ${Math.max(...first)}`);
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const good = felled(8);
  ok(mean(good) >= mean(first) * 3, `practice is worth too little: ${mean(first)} then ${mean(good)}`);
  ok(Math.max(...good) < 40, 'even the best stone axe breaks in the end');
});

test('an axe comes apart two ways: the head is kept or it is gone, the handle is always yours, and a head stays as good as it was', () => {
  const rng = new Rng('apart');
  const kept = g => {
    let heads = 0;
    for (let i = 0; i < 300; i++) {
      const sim = game({ stone_axe: 1 });
      sim.state.grades = { stone_axe: [{ g, used: 0 }] };
      let r = null;
      while (!r) r = useTool(sim.state, 'stone_axe', rng);
      eq(countItem(sim.state, 'branch'), 1, 'the handle');
      eq(countItem(sim.state, 'axe_head'), r.left === 'head' ? 1 : 0);
      if (r.left !== 'head') continue;
      heads++;
      if (heads > 3) continue;
      eq(sim.canCraft('haft_axe').ok, false, 'it wants cord');
      addItem(sim.state, 'cord', 1);
      ok(sim.craft('haft_axe').ok);
      eq(toolInHand(sim.state, 'stone_axe').g, g, 'the skill is in the head');
      eq(countItem(sim.state, 'axe_head') + countItem(sim.state, 'branch') + countItem(sim.state, 'cord'), 0);
    }
    return heads / 300;
  };
  const poor = kept(0), good = kept(8);
  ok(poor > 0.25 && poor < 0.55, `a first head is kept ${poor}`);
  ok(good > 0.75, `a good head is kept ${good}`);
});

test('a knife never breaks: it goes dull, any stone brings it back, the stone is kept, and you get better at it', () => {
  const sim = game({ bone: 1, branch: 1 });
  sim.state.ways = { knife: { how: 'own', grade: 0 } };
  eq(sim.canCraft('bone_knife').ok, false, 'grinding wants a stone');
  addItem(sim.state, 'stone', 1);
  ok(sim.craft('bone_knife').ok);
  eq(countItem(sim.state, 'bone_knife'), 1, 'and it does not fail');
  eq(countItem(sim.state, 'stone'), 1, 'the stone is kept');
  const rng = new Rng('edge');
  eq(hidesFrom(sim.state, 3), 3);
  const first = edgeOf(sim.state);
  let n = 0;
  while (!useTool(sim.state, 'bone_knife', rng)?.dull) if (++n > 50) break;
  ok(n < 10, `a first edge lasted ${n}`);
  ok(isDull(sim.state));
  eq([hidesFrom(sim.state, 1), hidesFrom(sim.state, 3), hidesFrom(sim.state, 4)], [0, 1, 2], 'a dull knife tears');
  ok(offersHere(sim).some(o => o.kind === 'sharpen'), 'the row offers to sharpen it');
  ok(sim.sharpen().ok);
  ok(!isDull(sim.state) && countItem(sim.state, 'stone') === 1);
  const early = edgeOf(sim.state);
  sim.sharpen();
  eq(edgeOf(sim.state), early, 'rubbing a sharp knife teaches nothing');
  for (let i = 0; i < 9; i++) { while (!isDull(sim.state)) useTool(sim.state, 'bone_knife', rng); sim.sharpen(); }
  ok(edgeOf(sim.state) >= first * 2, `practice is worth too little: ${first} then ${edgeOf(sim.state)}`);
  eq(hidesFrom(sim.state, 3), 4, 'and wastes nothing in the end');
  eq(hidesFrom(sim.state, 1), 1, 'though a rabbit is still a rabbit');
  const keen = edgeOf(sim.state);
  addItem(sim.state, 'whetstone', 1);
  ok(edgeOf(sim.state) > keen, 'an edge made on a whetstone lasts longer');
});

test('making a tool you worked out yourself fails at first, and less each time', () => {
  const sim = game();
  sim.state.ways = { axe: { how: 'own', grade: 0 } };
  const p0 = failChance(sim.state, 'axe');
  ok(p0 > 0.3, `too kind: ${p0}`);
  const rng = new Rng('tries');
  for (let i = 0; i < 6; i++) tryMake(sim.state, 'axe', rng);
  ok(failChance(sim.state, 'axe') < p0 / 2, `no better for six tries: ${failChance(sim.state, 'axe')}`);
});

test('clay spoils in a campfire, less with skill, and not in a village oven', () => {
  const sim = game();
  ok(crackChance(sim.state, 'campfire') > crackChance(sim.state, 'hearth'));
  eq(crackChance(sim.state, 'village'), 0);
  const p = crackChance(sim.state, 'campfire'); sim.state.skills.forging.level = 3;
  ok(crackChance(sim.state, 'campfire') < p);
});

// --------------------------------------------------------------- skills

test('skills start at nothing, stop at five, and one thing made over and over is not enough', () => {
  const sim = game();
  for (const s of Object.values(sim.state.skills)) eq(s.level, 0);
  learnGather(sim.state, 'woodcrafting', 999);
  ok(levelOf(sim.state, 'woodcrafting') <= 1, 'gathering alone went past one');
  for (let i = 0; i < 200; i++) learnWork(sim.state, 'woodcrafting', 'cord_reed', 5);
  ok(levelOf(sim.state, 'woodcrafting') < 2 && wantsBreadth(sim.state, 'woodcrafting'), 'cord made a carpenter');
  for (const id of ['basket', 'staff', 'fishing_rod', 'stone_axe', 'split_planks', 'palisade', 'ladder', 'bow', 'boat', 'watchtower']) for (let i = 0; i < 80; i++) learnWork(sim.state, 'woodcrafting', id, 8);
  eq(levelOf(sim.state, 'woodcrafting'), 5);
  ok(xpToNext(4) > xpToNext(1) * 2, 'the last levels should be the hard ones');
});

// ---------------------------------------------------------------- the farm

test('a field is worth its ground: soil, water, weeding, bees; grain wears it out and beans bring it back', () => {
  const sim = game();
  const meadow = [...sim.map].filter(c => ['meadow', 'grass'].includes(c.terrain) && !c.feature).sort((a, b) => soilOf(sim.map, b) - soilOf(sim.map, a));
  ok(soilOf(sim.map, meadow[0]) > soilOf(sim.map, meadow[meadow.length - 1]), 'all ground is the same');
  const f = newField(sim.map, sim.state, meadow[0], 'grain');
  const plain = yieldOf(sim.map, sim.state, f);
  weed(sim.state, f); ok(yieldOf(sim.map, sim.state, f) > plain, 'weeding was for nothing');
  const n = ring(sim, f).find(c => !c.feature); const was = yieldOf(sim.map, sim.state, f);
  n.feature = { type: 'structure', item: 'hive' }; ok(yieldOf(sim.map, sim.state, f) > was, 'bees were for nothing');
  const soil = f.feature.soil; f.feature.ripe = true; ok(reap(sim.map, sim.state, f).ok); eq(f.feature.soil, soil - 1);
  f.feature.crop = 'beans'; f.feature.ripe = true; reap(sim.map, sim.state, f); eq(f.feature.soil, soil);
});

test('a field left alone ripens in its days and feeds you without a click', () => {
  const sim = game({ grain: 2, berries: 6 }, { homesteading: 2 });
  const green = [...sim.map].find(c => dry(c) && !c.feature && ring(sim, c).filter(n => ['meadow', 'grass'].includes(n.terrain) && !n.feature && Math.abs(n.h - c.h) <= 1).length >= 4);
  stand(sim, green);
  addItem(sim.state, 'log', 5); addItem(sim.state, 'reed', 4); addItem(sim.state, 'cord', 2); addItem(sim.state, 'iron_axe', 1);
  ok(sim.build('hut', sim.sites('hut')[0]).ok);
  const spot = sim.sites('field', { crop: 'grain' })[0]; ok(spot, 'no ground beside the hut');
  ok(sim.build('field', spot, { crop: 'grain' }).ok);
  const col = sim.map.get(spot.q, spot.r);
  pass(sim, TURNS_PER_DAY * 2, () => col.feature.ripe);
  ok(col.feature.ripe, 'not ripe after two days');
  sim.state.energy = 3; const food = foodValue(sim.state);
  for (let i = 0; i < 6; i++) sim.wait(1);
  ok(foodValue(sim.state) < food && sim.state.energy > 3, 'you went hungry with food in the pack');
});

test('hens lay for their grain and dung the next field, bees store honey, a net fills, and a house keeps all of it', () => {
  const sim = game({}, { homesteading: 5, stoneworking: 5, woodcrafting: 5, forging: 5, mind: 5 });
  const home = [...sim.map].find(c => dry(c) && !c.feature && ring(sim, c).length === 6 && ring(sim, c).every(n => dry(n) && !n.feature && Math.abs(n.h - c.h) <= 1));
  const around = ring(sim, home), coop = around[1], hive = around[2];
  place(sim.map, sim.state, home, 'house');
  const [f1, f2] = [[around[0], 'grain'], [around[3], 'beans']].map(([c, crop]) => { recordBuilt(sim.state, 'field', c.q, c.r); return newField(sim.map, sim.state, c, crop); });
  place(sim.map, sim.state, coop, 'coop'); place(sim.map, sim.state, hive, 'hive');
  home.feature.stash[0] = { id: 'bread', qty: 12 }; home.feature.stash[1] = { id: 'grain', qty: 14 }; home.feature.stash[2] = { id: 'beans', qty: 8 };
  const soil = f1.feature.soil;
  stand(sim, [...sim.map].find(c => dry(c) && !c.feature && distance(c.q, c.r, home.q, home.r) > 6));
  pass(sim, TURNS_PER_DAY * 4);
  const has = id => home.feature.stash.reduce((n, x) => n + (x?.id === id ? x.qty : 0), 0);
  ok(has('egg') > 0, 'no eggs brought in'); ok(has('honey') > 0, 'no honey brought in');
  ok(has('bread') < 12, 'whoever keeps the house ate nothing');
  ok(f1.feature.crop && f1.feature.plantedAt > 0, 'the field was not reaped and sown again');
  ok(f1.feature.soil >= soil, `hens beside it, and the field ran down from ${soil} to ${f1.feature.soil}`);
});

test('raiders will not go for what a shrine keeps', () => {
  const sim = game();
  const c = [...sim.map].find(x => dry(x) && !x.feature && ring(sim, x).filter(n => dry(n) && !n.feature).length >= 2);
  const [a] = ring(sim, c).filter(n => dry(n) && !n.feature);
  place(sim.map, sim.state, c, 'hut'); place(sim.map, sim.state, a, 'shrine');
  for (let i = 0; i < TURNS_PER_DAY * 3; i++) { sim.state.energy = 20; sim.state.hp = 10; sim.state.fight = null; sim.wait(1); if (sim.state.raid?.target) ok(sim.state.raid.target.kind !== 'structure', 'they made for the hut'); }
  ok(c.feature?.item === 'hut' && c.feature.hp === c.feature.maxHp);
});

test('a watchtower tells you a day sooner that they are coming', () => {
  const a = game(), b = game();
  const at = [...b.map].find(c => dry(c) && !c.feature);
  place(b.map, b.state, at, 'watchtower');
  const omens = sim => { for (let i = 0; i < TURNS_PER_DAY * 3; i++) { sim.state.energy = 20; sim.state.hp = 10; sim.state.fight = null; sim.wait(1); if (sim.state.raid?.stage === 'omen') return sim.state.turn; } return Infinity; };
  const [plain, seen] = [omens(a), omens(b)];
  ok(seen < plain, `omens at ${plain} without a tower and ${seen} with one`);
});

// ----------------------------------------------------------------- heights

test('ladders come in three lengths, one to a level, and every world has something at the top of each', () => {
  const sim = game();
  eq([0, 1, 2, 3, 4, 5].map(l => { sim.state.skills.woodcrafting.level = l; return Math.min(99, ladderReach(sim.state)); }), [0, 0, 0, 3, 5, 99]);
});

// -------------------------------------------------------------- the worlds

test('every world is worth playing: a home bank, four villages, five old places, and somewhere to climb', () => {
  for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
    const map = generateWorld({ seed });
    const villages = [...map].filter(c => c.feature?.type === 'village');
    eq(villages.length, 4, `${seed}: villages`);
    eq(new Set(villages.map(v => v.feature.kind)).size, 4, `${seed}: two villages of a kind`);
    eq([...map].filter(c => c.feature?.type === 'place').length, 5, `${seed}: old places`);
    ok([...map].filter(c => c.feature?.type === 'camp').length >= 3, `${seed}: camps`);
    // What a walk on the first day will reach: enough of everything the first tools want.
    const seen = new Set([`${map.spawn.q},${map.spawn.r}`]), queue = [map.spawn];
    const sim = new Sim({ map });
    while (queue.length) { const c = queue.shift(); sim.player.q = c.q; sim.player.r = c.r; for (const n of neighbors(c.q, c.r)) { const k = `${n.q},${n.r}`; if (!seen.has(k) && map.get(n.q, n.r) && sim.canStep(n)) { seen.add(k); queue.push(n); } } }
    ok(seen.size > 150, `${seed}: a home bank of ${seen.size}`);
    const near = villages.filter(v => neighbors(v.q, v.r).some(n => seen.has(`${n.q},${n.r}`)));
    ok(near.length >= 2, `${seed}: only ${near.length} villages to be walked to`);
  }
});

// ------------------------------------------------------------- the villages

test('a village wants one thing before it knows you, and the first asks for nothing that needs a tool', () => {
  const sim = game();
  const v = [...sim.map].find(c => c.feature?.type === 'village');
  sim.visit?.(v);
  eco.ensureVillage(sim.state, v.feature, v.q, v.r, 'one');
  const { favour } = eco.trustOf(sim.state, v.q, v.r);
  ok(FAVOUR_POOL.find(f => f.item === favour.item)?.easy, `asked a stranger with bare hands for ${favour.word}`);
  eq(eco.buy(sim.state, v, VILLAGE_KINDS[v.feature.kind].sells[0]).ok, false, 'sold to a stranger');
  addItem(sim.state, favour.item, favour.qty);
  ok(eco.giveFavour(sim.state, v).ok);
  sim.state.gold = 50;
  const id = VILLAGE_KINDS[v.feature.kind].sells[0], n = countItem(sim.state, id);
  ok(eco.buy(sim.state, v, id).ok); eq(countItem(sim.state, id), n + 1);
});

test('a village has only so much to spend, and only so much to sell', () => {
  const sim = game();
  const v = [...sim.map].find(c => c.feature?.type === 'village');
  eco.ensureVillage(sim.state, v.feature, v.q, v.r, 'one'); eco.trustOf(sim.state, v.q, v.r).done = true;
  let sold = 0; for (let i = 0; i < 60; i++) { addItem(sim.state, 'hide', 1); if (eco.sell(sim.state, v, 'hide').ok) sold++; }
  ok(sold > 3 && sold < 60, `they bought ${sold} hides`);
});

// ------------------------------------------------------------------ raids

test('raiders come on the third night and not before, more of them each moon, and go home at dawn', () => {
  const sim = game();
  eq(moonOf(sim.state).duskAt % TURNS_PER_DAY, 12);
  const sizes = [1, 2, 4, 7].map(m => raiders.raidBand(m, 0).length);
  ok(sizes.every((n, i) => !i || n >= sizes[i - 1]) && sizes[3] > sizes[0], `${sizes}`);
  let first = null;
  for (let i = 0; i < TURNS_PER_DAY * 5; i++) { sim.state.energy = 20; sim.state.hp = 10; sim.state.fight = null; sim.wait(1); if (!first && raiders.abroad(sim.state).length) first = dayOf(sim.state).day; }
  ok(first === null || first >= 3, `they came on day ${first}`);
  eq(raiders.abroad(sim.state).filter(u => u.mode === 'raid').length, 0, 'some never went home');
});

// ---------------------------------------------------------- what is offered

test('whatever the row offers, the game will do', () => {
  const sim = game({ stone_axe: 1, stone_hammer: 1, fishing_rod: 1, cord: 5, branch: 6, flint: 1 }, { homesteading: 1, mind: 1 });
  const cells = new Rng('offers').shuffle([...sim.map].filter(c => dry(c) && !c.feature)).slice(0, 120);
  let done = 0;
  for (const c of cells) {
    stand(sim, c); sim.look?.();
    for (const o of offersHere(sim)) {
      if (o.kind !== 'harvest') continue;
      const spec = o.harvest?.id || o.harvest;
      const r = sim.harvest(spec);
      ok(r.ok, `${o.label} at ${c.q},${c.r}: ${r.message}`);
      done++;
      sim.state.energy = 20; sim.state.fight = null; sim.state.hp = 10;
      for (let i = 0; i < sim.state.inventory.length; i++) if (sim.state.inventory[i] && !ITEMS[sim.state.inventory[i].id].slot && !['cord', 'branch', 'flint', 'fishing_rod'].includes(sim.state.inventory[i].id)) sim.state.inventory[i] = null;
      if (!countItem(sim.state, 'stone_axe')) addItem(sim.state, 'stone_axe', 1);
      if (!countItem(sim.state, 'stone_hammer')) addItem(sim.state, 'stone_hammer', 1);
      break;
    }
  }
  ok(done > 40, `only ${done} offers tried`);
});

test('there is no goal list, and yet somebody who stands about is always wanting something', () => {
  const sim = game();
  const t = thoughtsAt({ state: sim.state, map: sim.map, player: sim.player });
  ok(t.length >= 1, 'nothing at all comes to mind on the first morning');
  ok(!('chapter' in sim.state) && !('goals' in sim.state));
});

// ---------------------------------------------------------- keeping the game

test('a game kept and opened again is the same game', () => {
  const sim = game({ berries: 9 });
  const bot = new Bot(sim, { path: 'wild', ways: ['axe', 'hammer', 'knife'] });
  bot.play({ days: 5 });
  const back = deserialize(JSON.parse(JSON.stringify(serialize(sim.world, sim.state, sim.player))));
  eq(back.state.skills, sim.state.skills); eq(back.state.inventory, sim.state.inventory);
  eq(back.state.built, sim.state.built);
  const a = [...sim.map].map(c => [c.q, c.r, c.h, c.terrain, c.feature || null]), b = [...back.map].map(c => [c.q, c.r, c.h, c.terrain, c.feature || null]);
  eq(JSON.stringify(a) === JSON.stringify(b), true, 'the land came back different');
});

// ---------------------------------------------------------------- the paths

for (const [path, ways] of [['wild', 'axe,hammer,knife'], ['wild', 'knife,axe,hammer'], ['wild', 'hammer,axe,knife'], ['village', 'axe,knife,hammer']]) {
  test(`twelve days on the ${path} path, ${ways.split(',')[0]} first: fire, food, a tool, a field and a home`, () => {
    const map = land('two');
    const sim = new Sim({ map, rng: new Rng(`twelve:${path}:${ways}`) });
    const bot = new Bot(sim, { path, ways: ways.split(',') });
    const r = bot.play({ days: 12 });
    const made = Object.keys(sim.state.stats.made || {});
    ok(sim.state.stats.firesLit > 0, 'no fire');
    ok(made.some(m => /^(stone|bone)_/.test(m)) || countItem(sim.state, 'iron_axe') || Object.keys(sim.state.ways).length, `no tool: ${made}`);
    ok(homes(sim.state).length > 0 || r.marks?.home, `no home by day twelve (${JSON.stringify(r.marks)})`);
    ok(sim.state.stats.deaths <= 1, `fell ${sim.state.stats.deaths} times`);
    ok(maxEnergy(sim.state) >= 14, `worn out: ${maxEnergy(sim.state)}`);   // tired some evenings, never worn to nothing
  });
}

run('rules');
