// levels.mjs: the day each skill usually reaches each level, over many simulated games.
//   cat run1.txt run2.txt | node tools/levels.mjs
import { readFileSync } from 'node:fs';
const games = readFileSync(0, 'utf8').split('\n').filter(l => l.startsWith('{')).map(l => JSON.parse(l));
const mid = a => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
console.log(`${games.length} games: the middle day, and how many got there`);
for (const s of ['mind', 'woodcrafting', 'stoneworking', 'homesteading', 'forging']) {
  console.log(s.padEnd(13), [1, 2, 3, 4, 5].map(l => { const d = games.map(g => g.marks[`${s} ${l}`]).filter(x => x != null); return `${l}: ${d.length ? `d${mid(d)}` : '-'} (${d.length})`.padEnd(16); }).join(' '));
}
