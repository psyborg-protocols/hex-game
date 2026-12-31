// fight.test.mjs — what makes a fight a fight.
//
// The old one was settled by gear before it began and by dice after. These hold
// the new one to its word: no dice, what the ground says is what happens, and
// a person who looks beats one who only swings.

import { test, run, eq, ok } from './_harness.mjs';
import { ITEMS } from '../data/game_data.js';
import { Rng } from '../src/core/rng.js';
import { WorldMap } from '../src/world/mapformat.js';
import { generateWorld } from '../src/world/worldgen.js';
import { isWater } from '../src/world/tileset.js';
import { distance, neighbors } from '../src/world/hexgrid.js';
import { Sim } from '../src/game/sim.js';
import { addItem } from '../src/game/inventory.js';
import { maxHp } from '../src/game/gear.js';
import { makeUnit, standingRoom, GARRISON, HOLD, KINDS } from '../src/game/raiders.js';
import { makeAnimal } from '../src/game/animals.js';
import * as fight from '../src/game/fight.js';
import { fightOn, wield } from '../tools/bot/fighter.mjs';

const maps = [0, 1, 2].map(i => JSON.stringify(generateWorld({ seed: `ring${i}` }).toJSON()));
const fresh = n => WorldMap.fromJSON(JSON.parse(maps[n % maps.length]));

/** A fight about to begin, somewhere open. */
function ring(n, foes, { items = {}, mind = 0, levels = 0, apart = 3 } = {}) {
  const map = fresh(n), rng = new Rng(`ring:${n}`);
  const sim = new Sim({ map, rng });
  sim.state.units = []; sim.state.animals = [];
  sim.state.turn = 5;
  const open = rng.shuffle([...map]).filter(c => !isWater(c.terrain) && !c.feature
    && neighbors(c.q, c.r).every(x => { const o = map.get(x.q, x.r); return o && !isWater(o.terrain) && Math.abs(o.h - c.h) <= 1 && !['village', 'camp', 'place'].includes(o.feature?.type); }));
  const at = open[0];
  Object.assign(sim.player, { q: at.q, r: at.r });
  for (const [id, k] of Object.entries(items)) addItem(sim.state, id, k);
  const arm = Object.keys(items).find(id => ITEMS[id].weapon);
  if (arm) wield(sim.state, arm);
  sim.state.skills.mind.level = mind;
  for (const s of ['woodcrafting', 'homesteading', 'forging', 'stoneworking']) sim.state.skills[s].level = levels;
  sim.state.hp = maxHp(sim.state);
  const from = [...map].filter(c => distance(c.q, c.r, at.q, at.r) === apart && !isWater(c.terrain) && Math.abs(c.h - at.h) <= 1)[0] || open[1];
  (foes.length === 1 ? [from] : standingRoom(map, from, foes.length)).forEach((s, i) => {
    if (['boar', 'wild_dog', 'bear'].includes(foes[i])) makeAnimal(sim.state, foes[i], s, { angry: true });
    else sim.state.units.push(makeUnit(foes[i], 'raider', s, { mode: 'guard', home: { q: from.q, r: from.r } }, sim.state));
  });
  fight.engage(sim.world, sim.state, sim.player, [...sim.state.units, ...sim.state.animals]);
  return sim;
}
const wins = (n, foes, kit, skill) => { let w = 0; for (let i = 0; i < n; i++) if (!fightOn(ring(i, foes, kit), skill).died) w++; return w / n; };

test('there are no dice: the same fight fought the same way ends the same', () => {
  const once = () => { const s = ring(1, ['raider', 'raider', 'brute'], { items: { spear: 1 }, mind: 2 }); fightOn(s, 1); return [s.state.hp, s.state.fight, s.state.units.map(u => [u.kind, u.hp, u.q, u.r])]; };
  eq(once(), once());
});

test('what the ground says is what happens: the number on a hex is what standing there costs', () => {
  let looked = 0;
  for (let n = 0; n < 24; n++) {
    const kit = [{ items: { spear: 1 } }, { items: { stone_hammer: 1, shield: 1 } }, { items: { sword: 1, iron_mail: 1 }, levels: 4 }, { items: { staff: 1, stone: 5 } }][n % 4];
    const sim = ring(n, [['raider', 'raider'], ['brute', 'slinger'], ['raider', 'boar'], ['wild_dog', 'wild_dog'], ['bear'], ['warlord', 'raider']][n % 6], { ...kit, mind: 5 });
    const rng = new Rng(`any:${n}`);
    for (let b = 0; b < 25 && sim.state.fight; b++) {
      const opts = sim.fightOptions();
      const o = rng.pick(opts);
      ok(o.risk >= 0, 'with a clear mind everything can be read');
      const before = sim.state.hp, deaths = sim.state.stats.deaths;
      sim.act(o);
      if (sim.state.stats.deaths > deaths) { ok(o.risk >= before, `fell to a blow said to cost ${o.risk} with ${before} left`); break; }
      ok(before - sim.state.hp <= o.risk, `${o.do} was said to cost ${o.risk} and cost ${before - sim.state.hp}`);
      // A guard may cost less than it says: a sword or a spear can end the one who came.
      if (o.do === 'wait' || o.do === 'step') { eq(before - sim.state.hp, o.risk, `${o.do}: said ${o.risk}`); looked++; }
    }
  }
  ok(looked > 100, `only ${looked} beats looked at`);
});

test('a blow that finds nobody leaves them open, and an open foe takes more', () => {
  const sim = ring(0, ['raider'], { items: { stone_axe: 1 } });
  let seen = false;
  for (let i = 0; i < 60 && sim.state.fight && !seen; i++) {
    const u = sim.state.units[0];
    if (u.open) { seen = true; break; }
    const opts = sim.fightOptions();
    const danger = fight.threatsAt(sim.state, sim.player).length;
    sim.act(danger ? opts.filter(o => o.do === 'step' && o.risk === 0)[0] || { do: 'guard' } : { do: 'wait' });
  }
  ok(seen, 'it never missed');
  const u = sim.state.units[0], w = ITEMS.stone_axe.weapon;
  const flat = { ...u, open: false, dazed: 0 };
  ok(fight.gives(sim.world, sim.state, sim.player, u) > fight.gives(sim.world, sim.state, sim.player, flat), `${w.dmg} either way`);
});

test('each weapon does its own thing', () => {
  const beside = (kit, foe = 'raider', apart = 1) => ring(2, [foe], { ...kit, apart, mind: 5 });
  const hit = sim => { const o = sim.fightOptions().find(x => ['strike', 'shoot'].includes(x.do)); ok(o, 'nothing in reach'); sim.act(o); return sim.state.units[0]; };
  // The hammer: whatever it was about to do, it does not.
  let sim = beside({ items: { stone_hammer: 1 } }); sim.drain(); hit(sim); ok(sim.drain().some(e => e.type === 'stun'), 'a hammer staggers');
  // The staff: out of arm's reach.
  sim = beside({ items: { staff: 1 } }); const d0 = distance(sim.state.units[0].q, sim.state.units[0].r, sim.player.q, sim.player.r);
  const o = sim.fightOptions().find(x => x.do === 'strike'); sim.drain();
  sim.act(o); ok(d0 === 1 && sim.drain().some(e => e.type === 'pushed'), 'a staff pushes');
  // The spear: two hexes off.
  sim = beside({ items: { spear: 1 } }, 'raider', 2); ok(sim.fightOptions().some(x => x.do === 'strike'), 'a spear reaches two');
  // The bow: not at arm's length.
  sim = beside({ items: { bow: 1 } }); wield(sim.state, 'bow'); ok(!sim.fightOptions().some(x => x.do === 'shoot'), 'a bow wants room');
  // The pickaxe takes no notice of a brute's hide.
  const plain = beside({ items: { iron_hammer: 1 } }, 'brute'), pick = beside({ items: { pickaxe: 1 } }, 'brute');
  const dmg = s => s.fightOptions().find(x => x.do === 'strike').dmg;
  ok(dmg(pick) === dmg(plain) + KINDS.brute.armour, 'a pickaxe goes through armour');
});

test('higher ground is worth one either way', () => {
  const sim = ring(0, ['raider'], { items: { spear: 1 }, mind: 5 });
  const u = sim.state.units[0], here = sim.map.get(sim.player.q, sim.player.r), there = sim.map.get(u.q, u.r);
  there.h = here.h;
  const level = fight.gives(sim.world, sim.state, sim.player, u), hurt = fight.takes(sim.world, sim.state, sim.player, u, { dmg: 3 });
  here.h += 1;
  eq(fight.gives(sim.world, sim.state, sim.player, u), level + 1);
  eq(fight.takes(sim.world, sim.state, sim.player, u, { dmg: 3 }), hurt - 1);
});

test('you can walk away: nothing on two legs is faster than you, and a fight you leave ends', () => {
  let left = 0;
  for (let n = 0; n < 6; n++) {
    const sim = ring(n, ['raider'], { mind: 5, apart: 3 });
    for (let i = 0; i < 60 && sim.state.fight; i++) {
      const u = sim.state.units[0];
      const s = sim.fightOptions().filter(o => o.do === 'step').sort((a, b) => a.risk - b.risk || distance(b.q, b.r, u.q, u.r) - distance(a.q, a.r, u.q, u.r))[0];
      sim.act(s || { do: 'guard' });
    }
    if (!sim.state.fight && sim.state.stats.deaths === 0) left++;
  }
  ok(left >= 5, `got away ${left} times in 6`);
});

test('looking beats swinging: bare hands that watch the ground beat two raiders, and good iron that does not watch falls at the hold', () => {
  const think = wins(24, ['raider', 'raider'], {}, 1), swing = wins(24, ['raider', 'raider'], {}, 0);
  ok(think >= 0.85, `bare hands, watching: ${think}`);
  ok(swing <= think - 0.3, `only swinging did nearly as well: ${swing} against ${think}`);
  const best = { items: { sword: 1, shield: 1, iron_mail: 1, salve: 2 }, mind: 3, levels: 4 };
  const t = wins(16, HOLD, best, 1), s = wins(16, HOLD, best, 0);
  ok(t >= 0.7, `the hold, in the best there is, watching: ${t}`);
  ok(s <= t - 0.25, `the hold by swinging: ${s} against ${t}`);
});

test('gear still counts: the same head does better at a camp with a spear and hide than with nothing', () => {
  const bare = wins(24, GARRISON, {}, 1), armed = wins(24, GARRISON, { items: { spear: 1, bow: 1, hide_armor: 1, salve: 2 }, mind: 2, levels: 2 }, 1);
  ok(armed >= bare, `${armed} against ${bare}`);
  ok(armed >= 0.8, `a camp, properly set up: ${armed}`);
});

run('fight');
