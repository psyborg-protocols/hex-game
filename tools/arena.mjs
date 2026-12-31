// arena.mjs — one fight at a time, over and over, on real ground.
//   node tools/arena.mjs [fights] [part/parts] [think|swing]
import { generateWorld } from '../src/world/worldgen.js';
import { distance, neighbors } from '../src/world/hexgrid.js';
import { isWater } from '../src/world/tileset.js';
import { Rng } from '../src/core/rng.js';
import { Sim } from '../src/game/sim.js';
import { addItem } from '../src/game/inventory.js';
import { makeUnit, standingRoom, campsLeft, hostiles, GARRISON, HOLD } from '../src/game/raiders.js';
import { makeAnimal } from '../src/game/animals.js';
import * as fight from '../src/game/fight.js';
import { fightOn } from './bot/fighter.mjs';
import { maxHp } from '../src/game/gear.js';

const N = Number(process.argv[2] || 40);
const [PART, PARTS] = (process.argv[3] || '0/1').split('/').map(Number);
const MODES = process.argv[4] === 'swing' ? [0] : process.argv[4] === 'think' ? [1] : [1, 0];
const maps = Array.from({ length: 6 }, (_, i) => JSON.stringify(generateWorld({ seed: `arena${i}` }).toJSON()));
const { WorldMap } = await import('../src/world/mapformat.js');

const LOADOUTS = {
  'bare hands': { items: {}, mind: 0, levels: 0 },
  'staff': { items: { staff: 1 }, mind: 1, levels: 3 },
  'flint knife': { items: { stone_knife: 1, stone: 4 }, mind: 1, levels: 3 },
  'spear': { items: { spear: 1, stone: 4 }, mind: 1, levels: 5 },
  'stone axe': { items: { stone_axe: 1, stone: 4 }, mind: 1, levels: 5 },
  'stone hammer': { items: { stone_hammer: 1, stone: 4 }, mind: 1, levels: 5 },
  'spear, bow, hide': { items: { spear: 1, bow: 1, hide_armor: 1, salve: 2 }, mind: 2, levels: 10 },
  'axe, shield, hide': { items: { stone_axe: 2, shield: 1, hide_armor: 1, salve: 2 }, mind: 2, levels: 10 },
  'sword, shield, mail': { items: { sword: 1, shield: 1, iron_mail: 1, salve: 2 }, mind: 3, levels: 16 },
  'iron axe, mail': { items: { iron_axe: 1, iron_mail: 1, salve: 2 }, mind: 3, levels: 16 },
};
const FOES = {
  '1 raider': ['raider'], '2 raiders': ['raider', 'raider'], '3 raiders': ['raider', 'raider', 'raider'],
  'camp': GARRISON, 'late raid': ['brute', 'raider', 'raider', 'raider', 'slinger', 'slinger'],
  'hold': HOLD, 'boar': ['boar'], '2 dogs': ['wild_dog', 'wild_dog'], 'bear': ['bear'],
};

function one(load, foes, n, skill) {
  const map = WorldMap.fromJSON(JSON.parse(maps[n % maps.length]));
  const rng = new Rng(`f${n}`);
  const sim = new Sim({ map, rng });
  sim.state.units = []; sim.state.animals = [];
  const cells = rng.shuffle([...map]).filter(c => !isWater(c.terrain) && !c.feature && neighbors(c.q, c.r).filter(x => map.get(x.q, x.r) && !isWater(map.get(x.q, x.r).terrain) && Math.abs(map.get(x.q, x.r).h - c.h) <= 1).length >= 4);
  const at = cells[0];
  sim.player.q = at.q; sim.player.r = at.r;
  sim.state.turn = 5;
  for (const [id, k] of Object.entries(load.items)) addItem(sim.state, id, k);
  sim.state.skills.mind.level = load.mind;
  let left = load.levels - load.mind;
  for (const s of ['woodcrafting', 'homesteading', 'forging', 'stoneworking']) { const k = Math.min(5, Math.ceil(left / 2)); sim.state.skills[s].level = Math.max(0, k); left -= k; }
  sim.state.hp = maxHp(sim.state);
  const from = cells.filter(c => distance(c.q, c.r, at.q, at.r) === 4 || distance(c.q, c.r, at.q, at.r) === 3)[0] || cells[1];
  const spots = standingRoom(map, from, foes.length);
  foes.forEach((k, i) => {
    if (['boar', 'wild_dog', 'bear'].includes(k)) makeAnimal(sim.state, k, spots[i], { angry: true });
    else sim.state.units.push(makeUnit(k, 'raider', spots[i], { mode: 'guard', home: { q: from.q, r: from.r } }, sim.state));
  });
  const all = [...hostiles(sim.state), ...sim.state.animals];
  fight.engage(sim.world, sim.state, sim.player, all);
  const hp0 = sim.state.hp;
  const r = fightOn(sim, skill);
  const won = !r.died && ![...hostiles(sim.state), ...sim.state.animals].length;
  return { won, died: r.died, beats: r.beats, lost: hp0 - sim.state.hp };
}

for (const skill of MODES) {
  if (!PART) console.log(skill ? '\nsomebody who thinks (won% / died%, beats, health lost when won)' : '\nsomebody who only swings');
  if (!PART) console.log(''.padEnd(22) + Object.keys(FOES).map(f => f.padStart(16)).join(''));
  for (const [name, load] of Object.entries(LOADOUTS).filter((_, i) => i % PARTS === PART)) {
    const row = Object.values(FOES).map(f => {
      const res = Array.from({ length: N }, (_, i) => one(load, f, i, skill));
      const w = res.filter(r => r.won);
      const avg = k => (w.reduce((n, r) => n + r[k], 0) / Math.max(1, w.length));
      return `${Math.round(100 * w.length / N)}/${Math.round(100 * res.filter(r => r.died).length / N)} ${avg('beats').toFixed(0)}b ${avg('lost').toFixed(1)}`.padStart(16);
    });
    console.log(name.padEnd(22) + row.join(''));
  }
}
void campsLeft;
