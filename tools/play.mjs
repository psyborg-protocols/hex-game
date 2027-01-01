// play.mjs — whole games, played by nobody (tools/bot/bot.mjs), over many worlds.
//   node tools/play.mjs [worlds] [path] [ways] [part/parts] [days]
//   node tools/play.mjs 1 wild axe,hammer,knife 0/1 45 trace
import { generateWorld } from '../src/world/worldgen.js';
import { Rng } from '../src/core/rng.js';
import { Sim } from '../src/game/sim.js';
import { Bot } from './bot/bot.mjs';
import { dayOf } from '../src/game/state.js';
import { foodValue } from '../src/game/inventory.js';

const [n = 4, path = 'wild', ways = 'axe,hammer,knife', part = '0/1', days = 45, flag = ''] = process.argv.slice(2);
const [P, PS] = part.split('/').map(Number);
for (let i = 0; i < Number(n); i++) {
  if (i % PS !== P) continue;
  const seed = flag.startsWith('seed=') ? flag.slice(5) : `game${i}`;
  const map = generateWorld({ seed });
  const sim = new Sim({ map, rng: new Rng(`${seed}:${path}:${ways}`) });
  const bot = new Bot(sim, { path, ways: ways.split(',') });
  const t = Date.now();
  let lastDay = 0;
  const trace = flag === 'trace' ? b => { const d = dayOf(b.s); if (b.doing !== b.was || d.day !== lastDay) { b.was = b.doing; lastDay = d.day; console.log(`d${d.day}.${d.turnInDay} hp${b.s.hp} e${b.s.energy.toFixed(0)} food${foodValue(b.s)} g${b.s.gold} (${b.p.q},${b.p.r}) ${b.s.fight ? 'FIGHT' : b.doing} | ${b.s.inventory.filter(Boolean).map(x => x.id + x.qty).join(' ')} | ${Object.values(b.s.skills).map(x => x.level).join('')} ${b.lastFail || ''}`); } } : null;
  let r;
  try { r = bot.play({ days: Number(days), trace }); } catch (e) { console.log(JSON.stringify({ seed, path, ways, error: e.stack.split('\n').slice(0, 6).join(' | '), day: bot.day, doing: bot.doing })); continue; }
  console.log(JSON.stringify({ seed, path, ways, ms: Date.now() - t, ...r }));
}
