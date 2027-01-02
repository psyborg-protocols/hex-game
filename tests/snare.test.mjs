// snare.test.mjs — rabbits, where they live, and the loop over the door; and that a level
// you gain by gathering says which skill it was.

import { test, run, eq, ok } from './_harness.mjs';
import { Rng } from '../src/core/rng.js';
import { WorldMap } from '../src/world/mapformat.js';
import { generateWorld } from '../src/world/worldgen.js';
import { Sim } from '../src/game/sim.js';
import { addItem, countItem } from '../src/game/inventory.js';
import { HARVESTS, regrowText } from '../src/game/harvests.js';
import { nodesAt, burrowOn, burrowSpot, rabbitAt, nodeNear, snareSprung, SNARE_TURNS, BURROW_EMPTY } from '../src/game/nodes.js';
import { place } from '../src/game/build.js';
import { xpToNext } from '../src/game/skills.js';
import { opened } from '../src/game/tree.js';
import { offersHere } from '../src/game/offers.js';
import { thoughtsAt } from '../src/game/thoughts.js';
import { distance } from '../src/world/hexgrid.js';

const json = JSON.stringify(generateWorld({ seed: 'one' }).toJSON());
const game = (items = {}) => {
  const map = WorldMap.fromJSON(JSON.parse(json)); map.seed = 'one';
  const sim = new Sim({ map, rng: new Rng('snare') });
  sim.state.units = []; sim.state.animals = [];
  for (const [id, n] of Object.entries(items)) addItem(sim.state, id, n);
  for (const c of map) { sim.state.mind.known[`${c.q},${c.r}`] = 1; sim.state.mind.explored[`${c.q},${c.r}`] = 1; }
  return sim;
};
const stand = (sim, c) => { sim.player.q = c.q; sim.player.r = c.r; };
const dens = sim => [...sim.map].filter(c => nodesAt(sim.map, sim.state, c).some(n => n.kind === 'game' && n.ready));
const nodeOf = (sim, c, kind) => nodesAt(sim.map, sim.state, c).find(n => n.kind === kind);
const atDen = (items = { cord: 3 }) => { const sim = game(items), den = dens(sim)[0]; stand(sim, den); return { sim, den, k: `${den.q},${den.r}` }; };
const offer = sim => offersHere(sim).filter(o => o.kind === 'harvest' && /snare|rabbit|cord/i.test(o.label)).map(o => o.label);

test('every level gained by gathering names its skill, and something it opens', () => {
  const seen = new Set();
  for (const [id, spec] of Object.entries(HARVESTS)) {
    const sim = game({ cord: 4, stone_axe: 1, stone_hammer: 1, fishing_rod: 1, bow: 1 });
    const at = [...sim.map].find(c => { stand(sim, c); return sim.harvests().some(h => h.ok && h.spec.id === id); });
    if (!at) continue;
    stand(sim, at);
    for (let level = 0; level < 5; level++) {
      const s = sim.state.skills[spec.skill];
      s.level = level; s.xp = xpToNext(level, spec.skill) - 0.01; s.breadth = s.kinds = undefined;
      sim.state.energy = 20; sim.drain();
      if (!sim.harvest(id).ok) break;
      for (const e of sim.drain()) if (e.type === 'levels') {
        eq(!!sim.state.skills[e.skill], true, `${id} gave a level in ${e.skill}`);
        for (const l of e.levels) ok(opened(e.skill, l).length > 0, `${e.skill} ${l} opens nothing`);
        seen.add(id);
      }
    }
  }
  ok(seen.size >= 5, `levels from ${[...seen]}`);
});

test('no event ever says a level without its skill', () => {
  const sim = game(), { warn } = console;
  console.warn = () => {};
  sim.after({ ok: true, levels: [1] });
  console.warn = warn;
  eq(sim.drain().filter(x => x.type === 'levels'), []);
});

test('a burrow stays where it is, and there are some near where you wake in every world', () => {
  const sim = game();
  const before = dens(sim).map(c => `${c.q},${c.r}`);
  sim.state.turn += 500;
  eq(dens(sim).map(c => `${c.q},${c.r}`), before);
  for (let i = 0; i < 20; i++) {
    const map = generateWorld({ seed: `burrow${i}` }), near = [...map].filter(c => burrowOn(map, c) && distance(c.q, c.r, map.spawn.q, map.spawn.r) <= 9);
    ok(near.length >= 2, `world ${i} has ${near.length} near home`);
  }
});

test('the rabbit potters about, and goes and sits on its burrow when somebody comes', () => {
  const { sim, den } = atDen(), n = nodeOf(sim, den, 'game'), spot = burrowSpot(sim.map, den);
  const wander = new Set(); for (let t = 0; t < 12; t += 0.5) { const m = rabbitAt(den, n, t); wander.add(`${m.dx},${m.dy}`); }
  ok(wander.size > 4, 'it never moves');
  const a = rabbitAt(den, n, 3, 1), b = rabbitAt(den, n, 9, 1);
  eq([a.dx, a.dy, a.moving], [b.dx, b.dy, false]); eq(a.dx, spot.dx);
  eq(nodeNear(sim.map, sim.state, den, spot.dx, spot.dy - 2, 3)?.kind, 'game', 'its front door is not the rabbit');
});

test('a snare: set, left, and something in it; and nothing to press until there is', () => {
  const { sim, den, k } = atDen();
  eq(offer(sim), ['Set a Snare']);
  const cord = countItem(sim.state, 'cord');
  ok(sim.harvest('hunt').ok); eq(countItem(sim.state, 'cord'), cord - 1);
  sim.state.snares[k].lucky = true;
  eq(offer(sim), [], 'it offers to look before anything can have happened');
  eq(nodeOf(sim, den, 'snare').variant, 0); eq(nodeOf(sim, den, 'snare').ready, false); ok(!nodeOf(sim, den, 'game'), 'a rabbit beside its own snare');
  sim.state.turn += SNARE_TURNS;
  ok(snareSprung(sim.state, sim.state.snares[k])); eq(nodeOf(sim, den, 'snare').variant, 1); eq(offer(sim), ['Take the Rabbit']);
  const r = sim.harvest('check_snare');
  ok(r.ok && r.gained.some(g => g.id === 'meat') && r.gained.some(g => g.id === 'bone'), r.message);
  eq(nodeOf(sim, den, 'game').ready, false, 'another one, already'); eq(offer(sim), []);
  sim.state.turn += BURROW_EMPTY + 1;
  eq(nodeOf(sim, den, 'game').ready, true, 'nobody moved in');
});

test('one that got away: you can see it did, and you have the cord back', () => {
  const { sim, den, k } = atDen({ cord: 1 });
  sim.harvest('hunt'); sim.state.snares[k].lucky = false; sim.state.turn += SNARE_TURNS;
  eq(nodeOf(sim, den, 'snare').variant, 2); eq(offer(sim), ['Take Back the Cord']);
  ok(sim.harvest('check_snare').ok); eq(countItem(sim.state, 'cord'), 1);
});

test('you think of a snare with something in it, if it is not too far off', () => {
  const { sim, den, k } = atDen();
  sim.harvest('hunt'); sim.state.snares[k].lucky = true;
  const said = () => thoughtsAt({ state: sim.state, map: sim.map, player: sim.player }).some(t => t.id.startsWith('snare_'));
  const near = [...sim.map].find(c => distance(c.q, c.r, den.q, den.r) === 4), far = [...sim.map].find(c => distance(c.q, c.r, den.q, den.r) > 12);
  stand(sim, near); ok(!said(), 'before anything came');
  sim.state.turn += SNARE_TURNS; ok(said(), 'not a word'); stand(sim, far); ok(!said(), 'from the other end of the valley'); stand(sim, den); ok(!said(), 'while looking at it');
});

test('putting something up where a snare is takes up the snare', () => {
  const { sim, den, k } = atDen({ cord: 1 });
  sim.harvest('hunt'); eq(countItem(sim.state, 'cord'), 0);
  place(sim.map, sim.state, den, 'palisade');
  eq(sim.state.snares[k], undefined); eq(countItem(sim.state, 'cord'), 1);
});

test('taking one thing off a hex does not move the others', () => {
  const sim = game({ cord: 9 });
  let tried = 0;
  for (const c of sim.map) {
    const where = () => Object.fromEntries(nodesAt(sim.map, sim.state, c).filter(n => !['snare', 'game'].includes(n.kind)).map(n => [`${n.kind}${n.kind === 'stone' ? `${n.dx}` : ''}`, `${n.dx},${n.dy}`]));
    const before = where();
    if (Object.keys(before).length < 3 || c.feature) continue;
    stand(sim, c); sim.state.energy = 20; sim.state.inventory.fill(null); addItem(sim.state, 'cord', 2);
    for (const id of ['gather_stone', 'gather_branch', 'find_herb', 'gather_flint', 'hunt', 'take_log']) { sim.state.fight = null; sim.harvest(id); }
    const after = where();
    for (const [what, at] of Object.entries(after)) if (before[what]) eq(at, before[what], `${what} moved on ${c.q},${c.r}`);
    if (++tried > 60) break;
  }
  ok(tried > 20, `only ${tried} hexes`);
});

test('an empty burrow says so', () => { ok(/nobody home/i.test(regrowText('hunt'))); });

run('snare');
