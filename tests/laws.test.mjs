// laws.test.mjs — the design notes, held as law.
//
// Scarcity, redundancy, shortcuts, interdependence, significance, few
// archetypes. A new item, recipe or village that breaks one of these fails
// here, by name, before anyone has to notice it in play.

import { readFileSync, readdirSync } from 'node:fs';
import { test, run, eq, ok } from './_harness.mjs';
import { ITEMS, RECIPES, WAYS, DISHES, CROPS, VILLAGE_KINDS, VILLAGE_JOBS, PLACES, WORKS_FOR, ITEM_BASE_PRICES } from '../data/game_data.js';
import { HARVESTS } from '../src/game/harvests.js';
import { siteNotes } from '../src/game/build.js';
import { sellPrice, ensureVillage } from '../src/game/economy.js';
import { generateWorld } from '../src/world/worldgen.js';
import { Sim } from '../src/game/sim.js';

const all = Object.values(RECIPES);
const flat = xs => xs.flatMap(x => (Array.isArray(x) ? x : [x]));
const src = readdirSync(new URL('../src/game', import.meta.url)).filter(f => f.endsWith('.js') && f !== 'item_words.js' && f !== 'thoughts.js')
  .map(f => readFileSync(new URL(`../src/game/${f}`, import.meta.url), 'utf8')).join('\n');

/** Every way there is to come by a thing. */
function sources(id) {
  const out = [];
  for (const h of Object.values(HARVESTS)) {
    if (id in (h.yields || {})) out.push({ how: `harvest:${h.id}`, skill: h.skill, tool: h.tool ? h.tool.join('|') : '' });
    for (const [t, y] of Object.entries(h.bonus || {})) if (id in y && !(id in h.yields)) out.push({ how: `harvest:${h.id}+${t}`, skill: h.skill, tool: t });
  }
  if (['stone', 'ore'].includes(id)) out.push({ how: 'crack rock with fire', skill: 'homesteading', tool: '' });
  if (id === 'axe_head') out.push({ how: 'an axe that came apart', skill: 'woodcrafting', tool: 'stone_axe' });
  if (['meat', 'hide', 'bone'].includes(id)) out.push({ how: 'hunt', skill: 'homesteading', tool: '' });
  for (const r of all) if (id in r.output) out.push({ how: `make:${r.id}`, skill: r.skill, level: r.level, tool: JSON.stringify([r.tools || [], r.inputs]) });
  for (const c of Object.values(CROPS)) if (c.item === id) out.push({ how: 'farm', skill: 'homesteading', tool: '' });
  for (const [k, v] of Object.entries(VILLAGE_KINDS)) if (v.sells.includes(id)) out.push({ how: `buy:${k}`, skill: 'gold', tool: k });
  for (const [k, j] of Object.entries(VILLAGE_JOBS)) if (j.gift === id) out.push({ how: `gift:${k}`, skill: 'work', tool: k });
  for (const p of Object.values(PLACES)) if (id in (p.gives || {})) out.push({ how: `place:${p.name}`, skill: 'mind', tool: p.name });
  if (id === 'egg') out.push({ how: 'coop', skill: 'homesteading', tool: 'coop' });
  if (id === 'dog') out.push({ how: 'feed a wild dog', skill: 'mind', tool: '' });
  if (id === 'wild_skep') out.push({ how: 'catch a swarm', skill: 'homesteading', tool: 'skep_empty' });
  if (id === 'tent_set') out.push({ how: 'pitch the tent', skill: 'homesteading', tool: 'tent' });
  if (id === 'cart_set') out.push({ how: 'leave the cart', skill: 'woodcrafting', tool: 'cart' });
  return out;
}

/** Everything a thing is good for. */
function uses(id) {
  const out = [], it = ITEMS[id];
  for (const r of all) {
    if (id in r.inputs || id in (r.perRise || {}) || id in (r.perSpan || {})) out.push(`into ${r.id}`);
    if (Object.values(r.swaps || {}).some(a => a.includes(id))) out.push(`into ${r.id}`);
    if (flat(r.tools || []).includes(id)) out.push(`tool for ${r.id}`);
    if (r.on === id) out.push(`becomes ${r.id}`);
  }
  for (const h of Object.values(HARVESTS)) if (h.tool?.includes(id) || id in (h.bonus || {})) out.push(`tool for ${h.id}`);
  for (const p of Object.values(PLACES)) for (const w of p.ways || []) if (id in w.inputs) out.push(`mends ${p.name}`);
  if (it.food || it.heal) out.push('food');
  if (it.dish) out.push(`dish ${it.dish}`);
  if (it.seed) out.push('seed');
  if (it.weapon) out.push('weapon');
  for (const k of ['armor', 'slots', 'moveBonus', 'guard', 'don', 'home', 'wall', 'placeable']) if (it[k]) out.push(k);
  // What the rules themselves ask for by name.
  if (new RegExp(`['"]${id}['"]`).test(src)) out.push('a rule of its own');
  return [...new Set(out)];
}

// ------------------------------------------------------------ significance

test('everything can be come by, and everything is for something', () => {
  for (const id of Object.keys(ITEMS)) {
    ok(sources(id).length > 0, `${id}: nothing in the world gives it`);
    ok(uses(id).length > 0, `${id}: nothing in the world wants it`);
  }
});

test('only ore and ingots, no Kiln and no Workbench: few kinds, each with a job', () => {
  const ids = Object.keys(ITEMS);
  for (const gone of ['kiln', 'workbench', 'forge', 'iron_ore', 'copper_ore', 'pig_iron', 'steel', 'nails']) ok(!ids.includes(gone), `${gone} is back`);
  eq(ids.filter(i => /ore$/.test(i) && i !== 'ore').length, 0);
  eq(ids.filter(i => /ingot/.test(i)).length, 1);
  const stations = [...new Set(all.flatMap(r => flat(r.tools || [])).filter(t => ITEMS[t]?.kind === 'structure' && !ITEMS[t].home))].sort();
  eq(stations, ['brick_furnace', 'campfire', 'hearth', 'stone_furnace'], 'campfire, hearth, furnace, and nothing else');
});

test('nothing you eat ever has to be used: the best ready food goes first by itself', () => {
  ok(!/doEat\b/.test(src), 'an eating action is back');
});

// -------------------------------------------------------------- redundancy

test('no two routes to a thing are the same route', () => {
  for (const id of Object.keys(ITEMS)) {
    const seen = new Map();
    for (const s of sources(id)) {
      const key = JSON.stringify([s.skill, s.level ?? '', s.tool]);
      if (s.how.startsWith('harvest') || s.how === 'farm' || s.how === 'hunt') continue;
      ok(!seen.has(key), `${id}: "${s.how}" and "${seen.get(key)}" ask for just the same`);
      seen.set(key, s.how);
    }
  }
});

test('every gate has at least two keys, and they turn in different hands', () => {
  const kinds = id => new Set(sources(id).map(s => s.skill));
  for (const id of ['cord', 'plank', 'block', 'hearth', 'ingot', 'ore', 'stone', 'hide', 'boat', 'pickaxe', 'iron_axe', 'iron_tongs', 'iron_hammer', 'saw', 'sword', 'stone_axe', 'stone_hammer', 'bone_knife', 'shield', 'clay']) {
    ok(sources(id).length >= 2, `${id}: one way only (${sources(id).map(s => s.how)})`);
  }
  for (const id of ['hearth', 'plank', 'ore', 'stone', 'iron_tongs', 'boat']) ok(kinds(id).size >= 2, `${id}: every way leads through ${[...kinds(id)]}`);
  // The furnace: by brick through the house, or by block through the stone.
  ok(RECIPES.brick_furnace.skill !== RECIPES.stone_furnace.skill);
  // Every old place that needs mending can be mended by two different trades.
  for (const p of Object.values(PLACES)) if (p.ways) { eq(p.ways.length, 2, p.name); ok(p.ways[0].skill !== p.ways[1].skill, p.name); }
  // Over the river: ford it by boat, bridge it, mend the old one, or pay the ferry.
  ok(sources('boat').length && RECIPES.bridge && PLACES.old_bridge.ways.length === 2 && Object.values(VILLAGE_KINDS).some(v => v.ferry));
});

// ------------------------------------------------ shortcuts, and circles

test('tongs make tongs, and there is a way into the circle that is not tongs', () => {
  ok(flat(RECIPES.iron_tongs.tools).includes('iron_tongs') && flat(RECIPES.iron_tongs.tools).includes('wood_tongs'), 'tongs should make tongs');
  ok(flat(RECIPES.smelt.tools).includes('wood_tongs'));
  ok(flat(RECIPES.wood_tongs.needs).includes('green'), 'a woodworker who keeps house should get tongs out of green wood');
  ok(sources('iron_tongs').some(s => /buy|place/.test(s.how)), 'or find or buy a pair');
});

test('a house wants the farm, the wood, the stone and the forge at once', () => {
  const h = RECIPES.house;
  ok(h.skill === 'homesteading' && h.needs.includes('skill:stoneworking:3') && h.tools.includes('iron_hammer') && h.inputs.plank && h.inputs.block && h.on === 'hut');
});

/**
 * What a person could ever have, starting with nothing in an empty land, if
 * `ways` are the tool-ways they come to know. Amounts are left out; this asks
 * only whether there is a road.
 */
function reach({ ways, village = false, places = [] }) {
  const have = new Set(), lv = { woodcrafting: 0, stoneworking: 0, homesteading: 0, forging: 0, mind: 5 }, works = {};
  const has = t => (Array.isArray(t) ? t.some(has) : have.has(t));
  const need = n => (Array.isArray(n) ? n.some(need) : n === 'green' ? lv.woodcrafting >= 3 && lv.homesteading >= 2 : n.startsWith('skill:') ? lv[n.split(':')[1]] >= +n.split(':')[2] : n.startsWith('built:') ? have.has(n.slice(6)) : true);
  const work = (skill, id) => (works[skill] ||= new Set()).add(id);
  for (let i = 0; i < 40; i++) {
    const before = have.size + Object.values(lv).reduce((a, b) => a + b, 0);
    for (const h of Object.values(HARVESTS)) if (!h.tool || h.tool.some(t => have.has(t))) { Object.keys(h.yields).forEach(x => have.add(x)); for (const [t, y] of Object.entries(h.bonus || {})) if (have.has(t)) Object.keys(y).forEach(x => have.add(x)); }
    if (lv.homesteading >= 2 && have.has('campfire')) { have.add('ore'); have.add('stone'); }
    if (lv.homesteading >= 1) for (const c of Object.values(CROPS)) if (have.has(c.item)) work('homesteading', `sow:${c.id}`);
    if (have.has('tent')) have.add('tent_set');
    if (have.has('skep_empty')) have.add('wild_skep');
    if (have.has('cart')) have.add('cart_set');
    if (have.has('stone_axe')) have.add('axe_head');
    for (const r of all) {
      if (r.way && !ways.includes(r.way)) continue;
      if (lv[r.skill] < r.level || !(r.tools || []).every(has) || !(r.needs || []).every(need) || (r.on && !have.has(r.on))) continue;
      if (!Object.keys(r.inputs).every(id => have.has(id) || (r.swaps?.[id] || []).some(x => have.has(x)))) continue;
      Object.keys(r.output).forEach(x => have.add(x));
      work(r.skill, r.id);
    }
    if (village) for (const v of Object.values(VILLAGE_KINDS)) v.sells.forEach(x => have.add(x));
    for (const p of places) if (!PLACES[p].ways || PLACES[p].ways.some(w => lv[w.skill] >= w.level && Object.keys(w.inputs).every(x => have.has(x)))) Object.keys(PLACES[p].gives || {}).forEach(x => have.add(x));
    for (const s of ['woodcrafting', 'stoneworking', 'homesteading', 'forging']) while (lv[s] < 5 && (works[s]?.size || 0) >= WORKS_FOR[lv[s]]) lv[s]++;
    if (have.size + Object.values(lv).reduce((a, b) => a + b, 0) === before) break;
  }
  return { have, lv };
}

test('no first tool is a dead end: with any one of the three you can settle, and any two lead to iron and over the river', () => {
  for (const w of Object.keys(WAYS)) {
    const { have, lv } = reach({ ways: [w] });
    ok(have.has('campfire') && have.has('field') && have.has('meal'), `${w} alone: no fire, field or roast (${JSON.stringify(lv)})`);
    ok(have.has('hearth') || have.has('hut') || have.has('tent'), `${w} alone: no home`);
  }
  for (const pair of [['axe', 'hammer'], ['axe', 'knife'], ['hammer', 'knife']]) {
    const { have, lv } = reach({ ways: pair });
    ok(have.has('ingot'), `${pair}: never iron (${JSON.stringify(lv)})`);
  }
  for (const pair of [['axe', 'hammer'], ['axe', 'knife']]) ok(reach({ ways: pair }).have.has('boat'), `${pair}: no boat`);
});

test('an iron edge wants a whetstone, and there are three ways to one, none of them behind the hammer', () => {
  for (const id of ['iron_axe', 'sword']) ok(flat(RECIPES[id].tools).includes('whetstone'), `${id} has an edge`);
  for (const id of ['iron_hammer', 'iron_tongs', 'pickaxe', 'saw', 'iron_mail']) ok(!flat(RECIPES[id].tools).includes('whetstone'), `${id} has none`);
  ok(reach({ ways: [] }).have.has('whetstone'), 'you can rub one out yourself, knowing no Way at all');
  const kinds = Object.values(VILLAGE_KINDS);
  ok(kinds.some(v => v.hires?.whetstone), 'somebody lends one');
  ok(kinds.some(v => v.amenities.includes('whetstone')), 'somebody has one standing at the forge');
  ok(!kinds.some(v => v.sells.includes('whetstone')), 'nobody sells one');
});

test('the wild path reaches everything but what the villages keep for themselves', () => {
  const { have, lv } = reach({ ways: Object.keys(WAYS), places: Object.keys(PLACES) });
  eq(Object.values(lv), [5, 5, 5, 5, 5], 'every skill can be finished with no village');
  const kept = Object.keys(ITEMS).filter(id => !have.has(id)).sort();
  eq(kept, ['bellows', 'cloak', 'coop', 'dog', 'egg', 'hen', 'lime', 'net', 'net_set', 'skep', 'yew_bow'].sort());
});

test('a level is breadth as well as time: there is always enough that is new to make', () => {
  for (const s of ['woodcrafting', 'stoneworking', 'homesteading', 'forging']) for (let l = 1; l < 5; l++) {
    const n = all.filter(r => r.skill === s && r.level <= l).length + (s === 'homesteading' ? Object.keys(CROPS).length : 0);
    ok(n >= WORKS_FOR[l], `${s} ${l}: asks for ${WORKS_FOR[l]} different works and there are ${n}`);
  }
});

// ---------------------------------------------------------- interdependence

test('at least two other skills lead into every skill', () => {
  const skillOf = id => new Set(sources(id).map(s => s.skill).filter(s => !['gold', 'work'].includes(s)));
  for (const s of ['woodcrafting', 'stoneworking', 'homesteading', 'forging']) {
    const from = new Set();
    for (const r of all.filter(x => x.skill === s)) {
      for (const id of [...Object.keys(r.inputs), ...flat(r.tools || [])]) { const k = skillOf(id); if (!k.has(s)) for (const x of k) from.add(x); }
      for (const n of flat(r.needs || [])) if (n.startsWith('skill:')) from.add(n.split(':')[1]);
    }
    from.delete(s);
    ok(from.size >= 2, `${s}: only ${[...from]} lead into it`);
  }
});

// ------------------------------------------------- every piece its own

const beats = (a, b, keys) => keys.every(k => (a[k] || 0) >= (b[k] || 0));

test('no weapon makes another pointless, unless it was won much later', () => {
  const W = Object.values(ITEMS).filter(i => i.weapon);
  const face = i => ({ dmg: i.weapon.dmg, open: i.weapon.open ?? i.weapon.dmg + 1, reach: i.weapon.reach || 1, far: i.weapon.ranged?.[1] || 0, push: +!!i.weapon.push, stun: +!!i.weapon.stun, pierce: +!!i.weapon.pierce, riposte: i.weapon.riposte || 0, brace: i.weapon.brace || 0, walk: i.moveBonus || 0 });
  const iron = new Set(['iron_axe', 'iron_hammer', 'pickaxe', 'sword', 'yew_bow']);
  for (const a of W) for (const b of W) {
    if (a === b || iron.has(a.id) !== iron.has(b.id)) continue;
    const A = face(a), B = face(b);
    ok(!beats(A, B, Object.keys(A)) || JSON.stringify(A) === JSON.stringify(B), `${a.id} does all that ${b.id} does`);
  }
  const looks = new Set(W.map(i => JSON.stringify(face(i))));
  eq(looks.size, W.length, 'two weapons fight alike');
});

test('four dishes, four different days', () => {
  eq(new Set(Object.values(DISHES).map(d => Object.keys(d).filter(k => !['name', 'line'].includes(k)).join())).size, 4);
  for (const d of Object.keys(DISHES)) ok(Object.values(ITEMS).some(i => i.dish === d));
});

test('four crops, and none of them simply the best', () => {
  const c = Object.values(CROPS);
  ok(c.some(x => x.soil > 0) && c.some(x => x.soil < 0), 'something has to give back what something takes');
  eq(new Set(c.map(x => `${x.days}:${x.soil}:${x.base}:${!!x.shade}:${!!x.lure}`)).size, c.length);
});

test('every kind of village has one thing found nowhere else, and only the farmers have hens', () => {
  const only = Object.values(VILLAGE_KINDS).map(v => v.only);
  eq(new Set(only).size, Object.keys(VILLAGE_KINDS).length);
  for (const [k, v] of Object.entries(VILLAGE_KINDS)) {
    const from = sources(v.only).map(s => s.how).filter(h => !h.endsWith(`:${k}`));
    eq(from, [], `${v.only} can be had elsewhere`);
  }
  eq(VILLAGE_KINDS.farmers.only, 'hen');
});

test('where you build matters: the ground says something different about every structure', () => {
  // These are told by the words over the hex as you choose it...
  const told = ['field', 'campfire', 'watchtower', 'shrine', 'hive', 'coop', 'hut'];
  const map = generateWorld({ seed: 'places' });
  const sim = new Sim({ map });
  sim.state.skills.homesteading.level = 5; sim.state.skills.mind.level = 5;
  const farm = [...map].find(c => c.terrain === 'grass' && !c.feature); farm.terrain = 'farm'; farm.feature = { type: 'field', soil: 2 };
  for (const id of told) {
    const said = new Set([...map].map(c => siteNotes(sim.world, sim.state, id, c)));
    ok(said.size >= 2, `${id}: every hex says "${[...said][0]}"`);
  }
  // ...these by where they will go at all, or what they stand in the way of (rules.test.mjs).
  const bound = ['ladder', 'bridge', 'net_set', 'brick_furnace', 'house', 'hearth', 'stone_furnace', 'palisade', 'stone_wall'];
  for (const r of all.filter(x => x.category === 'build')) {
    const id = Object.keys(r.output)[0];
    ok(told.includes(id) || bound.includes(id), `${id}: nothing says where it is best`);
  }
});

// --------------------------------------------------------------- scarcity

test('nothing can be bought, worked and sold back at a profit', () => {
  // Real stalls, over many villages: prices differ a little from one to the next.
  const cheapest = {}, kinds = Object.keys(VILLAGE_KINDS);
  for (let i = 0; i < 60; i++) for (const kind of kinds) {
    const state = { trust: {}, prices: {} };
    ensureVillage(state, { type: 'village', kind, name: kind }, i, 0, `w${i}`);
    for (const [id, p] of Object.entries(state.prices[`${i},0`])) cheapest[id] = Math.min(cheapest[id] ?? Infinity, p);
  }
  const buy = id => cheapest[id] ?? Infinity;
  const dearest = id => Math.max(...kinds.map(kind => sellPrice({ kind }, id)));
  for (const id of Object.keys(cheapest)) ok(dearest(id) <= buy(id), `${id}: bought at ${buy(id)}, sold at ${dearest(id)}`);
  for (const r of all) {
    const cost = Object.entries(r.inputs).reduce((n, [i, q]) => n + q * Math.min(buy(i), ...(r.swaps?.[i] || []).map(buy)), 0);
    if (!Number.isFinite(cost) || r.category === 'build') continue;
    const back = Object.entries(r.output).reduce((n, [i, q]) => n + q * dearest(i), 0);
    ok(back <= cost, `${r.id}: ${cost} gold in, ${back} gold out`);
  }
});

test('every item has a picture', () => {
  const icons = new Set(readdirSync(new URL('../icons', import.meta.url)));
  for (const i of Object.values(ITEMS)) ok(icons.has(i.icon.replace('icons/', '')), `${i.id}: no ${i.icon}`);
});

run('laws');
