// cart.test.mjs — a cart goes where there is ground to roll on, and can be left.

import { test, run, eq, ok } from './_harness.mjs';
import { Rng } from '../src/core/rng.js';
import { WorldMap } from '../src/world/mapformat.js';
import { generateWorld } from '../src/world/worldgen.js';
import { isWater, TERRAIN } from '../src/world/tileset.js';
import { canStep, findPath } from '../src/world/pathfinding.js';
import { neighbors, distance } from '../src/world/hexgrid.js';
import { Sim } from '../src/game/sim.js';
import { addItem, countItem, capacity, usedSlots, moveSlot } from '../src/game/inventory.js';
import { leaveCart, takeCart, cartNear, cartExposed, cartsAtNight, cartStops } from '../src/game/cart.js';
import { unreachable } from '../src/game/thoughts.js';
import { offersHere } from '../src/game/offers.js';
import { place } from '../src/game/build.js';
import { returnHired, checkHired } from '../src/game/economy.js';
import { TURNS_PER_DAY, MIDNIGHT, BASE_SLOTS } from '../src/game/state.js';
import { serialize, deserialize } from '../src/game/save.js';

const json = JSON.stringify(generateWorld({ seed: 'one' }).toJSON());
const game = (items = {}) => {
  const map = WorldMap.fromJSON(JSON.parse(json)); map.seed = 'one';
  const sim = new Sim({ map, rng: new Rng('cart') });
  sim.state.units = []; sim.state.animals = [];
  addItem(sim.state, 'cart', 1); sim.state.worn.pack = 'cart'; sim.state.inventory[sim.state.inventory.findIndex(s => s?.id === 'cart')] = null;
  for (const [id, n] of Object.entries(items)) addItem(sim.state, id, n);
  return sim;
};
const dry = c => c && !isWater(c.terrain) && TERRAIN[c.terrain]?.walk && !c.feature;
const stand = (sim, c) => { sim.player.q = c.q; sim.player.r = c.r; return c; };
const bag = s => { const o = {}; for (const x of s) if (x) o[x.id] = (o[x.id] || 0) + x.qty; return o; };

test('a ladder takes you up, and not the cart; a boat takes you over, and not the cart', () => {
  const sim = game();
  const foot = [...sim.map.columns.values()].find(c => dry(c) && neighbors(c.q, c.r).some(n => { const t = sim.map.get(n.q, n.r); return dry(t) && t.h - c.h >= 3; }));
  const top = neighbors(foot.q, foot.r).map(n => sim.map.get(n.q, n.r)).find(t => dry(t) && t.h - foot.h >= 3);
  sim.map.structures.push({ type: 'ladder', from: { q: foot.q, r: foot.r }, to: { q: top.q, r: top.r } });
  ok(canStep(sim.map, foot, top, {}), 'you can climb');
  ok(!canStep(sim.map, foot, top, sim.walkOpts()) && !canStep(sim.map, top, foot, sim.walkOpts()), 'the cart cannot');
  stand(sim, foot);
  ok(cartStops(sim.map, sim.state, foot) && offersHere(sim).some(o => o.kind === 'leaveCart'), 'so you are offered to leave it there');
  ok(unreachable(sim.state, sim.map, sim.player, top).cart, 'and told why');
  const shore = [...sim.map.columns.values()].find(c => dry(c) && neighbors(c.q, c.r).some(n => { const t = sim.map.get(n.q, n.r); return t?.terrain === 'river' && Math.abs(t.h - c.h) <= 1; }));
  const river = neighbors(shore.q, shore.r).map(n => sim.map.get(n.q, n.r)).find(t => t?.terrain === 'river' && Math.abs(t.h - shore.h) <= 1);
  addItem(sim.state, 'boat', 1); stand(sim, shore);
  ok(!sim.canStep(river), 'no cart in a boat');
  eq(leaveCart(sim.world, sim.state, sim.player).ok, true);
  ok(sim.canStep(river) && canStep(sim.map, foot, top, sim.walkOpts()), 'without it you go where you like');
});

test('what is in it stays in it, and comes back with it, wherever you left it', () => {
  const sim = game({ berry: 12, log: 60, stone: 80, branch: 60, hide: 20, clay: 60, ore: 60, plank: 60, flint: 30 });
  const s = sim.state, before = bag(s.inventory);
  ok(usedSlots(s) > BASE_SLOTS, `more than you could carry (${usedSlots(s)})`);
  const res = sim.leaveCart();
  ok(res.ok && s.worn.pack !== 'cart' && !countItem(s, 'cart'));
  const col = cartNear(sim.map, sim.player);
  eq(col.feature.item, 'cart_set');
  ok(distance(col.q, col.r, sim.player.q, sim.player.r) <= 1 && usedSlots(s) <= capacity(s));
  eq(bag([...s.inventory, ...col.feature.stash]), before, 'nothing is lost');
  ok(s.journal.some(e => e.key === 'cart' || /left my cart/.test(e.text)), 'and you have written down where');
  const back = WorldMap.fromJSON(JSON.parse(JSON.stringify(sim.map.toJSON())));
  eq(bag(back.get(col.q, col.r).feature.stash), bag(col.feature.stash), 'it is saved with the world');
  ok(sim.takeCart(col).ok && s.worn.pack === 'cart' && !col.feature);
  eq(bag(s.inventory), before);
});

test('you can put on a basket meanwhile, and a pack that has grown too full is told so', () => {
  const sim = game({ basket: 1, stone: 90 });
  const s = sim.state;
  sim.leaveCart();
  eq(s.worn.pack, 'basket', 'the basket you had goes on by itself');
  const col = cartNear(sim.map, sim.player);
  for (let i = 0; i < capacity(s); i++) s.inventory[i] ||= { id: i < 4 ? 'berry' : 'log', qty: 1 };
  for (let i = 0; i < col.feature.stash.length; i++) col.feature.stash[i] ||= { id: 'clay', qty: 1 };
  const r = takeCart(sim.world, s, sim.player, col);
  ok(!r.ok && /put down/.test(r.message) && col.feature, r.message);
});

test('a hired cart can wait for you too, but they want it back, and come for it in the end', () => {
  const sim = game({ log: 60, stone: 80, branch: 60, hide: 20, clay: 60, ore: 60, plank: 60, flint: 30 }), s = sim.state;
  s.hired = [{ id: 'cart', village: '0,0', name: 'Oakham', due: 30, price: 4 }];
  ok(sim.leaveCart().ok);
  const col = cartNear(sim.map, sim.player), held = bag(col.feature.stash);
  ok(!returnHired(s, { q: 0, r: 0 }).ok && s.hired.length === 1, 'you cannot give back what is not with you');
  s.turn = 30 + 2 * TURNS_PER_DAY + 1;
  eq(checkHired(s, sim.map).length, 1);
  ok(!col.feature && !s.built.some(b => b.item === 'cart_set'));
  eq(bag(s.drops[0].items), held, 'what was in it is on the ground');
});

test('left in the open it may be robbed, from the third night; by your door, or with you beside it, it is safe', () => {
  const robbed = (fn = () => {}, night = 4) => { let n = 0; for (let i = 0; i < 40; i++) { const sim = game({ log: 60, stone: 80, branch: 60, hide: 20, clay: 60, ore: 60, plank: 60, flint: 30 }); sim.leaveCart(); const col = cartNear(sim.map, sim.player); sim.state.turn = (night - 1) * TURNS_PER_DAY + MIDNIGHT; const far = [...sim.map.columns.values()].find(c => dry(c) && distance(c.q, c.r, col.q, col.r) > 12); stand(sim, far); fn(sim, col); cartsAtNight(sim.world, sim.state, sim.player, new Rng(`n${i}`)); if (col.feature.robbed) { n++; eq(sim.state.stolen.length, 1); ok(!sim.state.journal.some(e => /robbed/i.test(e.text)), 'you do not know of it until you are back'); } } return n; };
  const open = robbed();
  ok(open > 4 && open < 30, `${open} of 40`);
  eq(robbed(() => {}, 1), 0);
  eq(robbed((sim, col) => stand(sim, col)), 0);
  eq(robbed((sim, col) => { const at = neighbors(col.q, col.r).map(n => sim.map.get(n.q, n.r)).find(dry); place(sim.map, sim.state, at, 'hut'); ok(!cartExposed(sim.state, col)); }), 0);
});

run('cart');
