// nights.mjs: what the nights of the moon do to somebody who plays a whole game.
//   node tools/nights.mjs [worlds] [path] [days]
import { generateWorld } from '../src/world/worldgen.js';
import { Rng } from '../src/core/rng.js';
import { Sim } from '../src/game/sim.js';
import { Bot } from './bot/bot.mjs';
import { moonOf, MOON_DAYS } from '../src/game/state.js';
const [n = 8, path = 'wild', days = 45] = process.argv.slice(2);
const N = Array.from({ length: MOON_DAYS }, () => ({ nights: 0, out: 0, robbed: 0, woke: 0 }));
let kept = 0, lost = 0, hurt = 0, gold = 0, goods = 0, dead = 0; const mindAt = {};
for (let i = 0; i < Number(n); i++) {
  const sim = new Sim({ map: generateWorld({ seed: `game${i}` }), rng: new Rng(`game${i}:${path}`) });
  const over = sim.nightOver.bind(sim); let fighting = false;
  sim.nightOver = r => {
    const d = N[moonOf(sim.state).day - 1 - (r.woken ? 0 : 1)] || N[MOON_DAYS - 1];
    d.nights += 1; if (r.ctx.thief > 0) d.out += 1;
    const m = sim.state.skills.mind.level;
    if (r.stolen) { d.robbed += 1; gold += r.stolen.stolen.gold; goods += r.stolen.stolen.items.length; (mindAt[m] ||= [0, 0])[0] += 1; }
    if (['bandit', 'thief'].includes(r.woken)) { d.woke += 1; fighting = sim.state.hp; (mindAt[m] ||= [0, 0])[1] += 1; }
    return over(r);
  };
  const emit = sim.emit.bind(sim);
  sim.emit = e => {
    if (fighting && e.type === 'gotAway') { if (e.loot?.gold || e.loot?.items?.length) lost += 1; else kept += 1; hurt += fighting - sim.state.hp; fighting = false; }
    if (fighting && e.type === 'fell' && e.unit.kind === 'bandit') { kept += 1; hurt += fighting - sim.state.hp; fighting = false; }
    if (fighting && e.type === 'fellDown') { dead += 1; fighting = false; }
    return emit(e);
  };
  new Bot(sim, { path, ways: ['axe', 'knife', 'hammer'] }).play({ days: Number(days) });
}
N.forEach((d, i) => console.log(`night ${i + 1}: ${d.nights} nights, ${d.out} outside with a thief about, robbed asleep ${d.robbed}, woke ${d.woke}`));
console.log(`woke: kept it ${kept}, lost it ${lost}, fell ${dead}; hearts it cost ${hurt}; taken asleep: ${gold} coin, ${goods} piles; by Mind [robbed, woke]`, JSON.stringify(mindAt));
