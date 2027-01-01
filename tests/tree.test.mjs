// The skill tree: everything you can learn is on it, it says what the workshop says,
// and nothing lies on top of anything else.
import { existsSync } from 'node:fs';
import { test, ok, eq, run } from './_harness.mjs';
import { RECIPES } from '../data/game_data.js';
import { CLEAR, SAYS } from '../data/words.js';
import { ITEMS } from '../data/game_data.js';
import { createState, SKILLS } from '../src/game/state.js';
import { NODES, NODE, standing, hidden, howFar, layout, links, feeds, leadsTo, otherSkills } from '../src/game/tree.js';

const at = levels => { const s = createState(); for (const [k, l] of Object.entries(levels)) s.skills[k].level = l; return s; };

// Recipes told inside another node: the other fish, the other cord, tying a head on, the other hive.
const TOLD = { cook_fish: 'cook_meat', cord_hide: 'cord_reed', haft_axe: 'stone_axe', hive_wild: 'catch_swarm' };
test('every recipe is on the tree, in its own branch and at its own level', () => {
  for (const r of Object.values(RECIPES)) {
    const n = NODE[TOLD[r.id] || r.id];
    ok(n, `${r.id} is not on the tree`);
    if (TOLD[r.id] || r.id === 'wood_tongs' || r.id === 'smelt') continue;      // those two have a back door, told in words
    eq([n.skill, n.level], [r.skill, r.level], r.id);
  }
});
test('every ability has a picture of its own, a name, and two things to say', () => {
  const seen = {};
  for (const n of NODES) {
    ok(existsSync(new URL(`../${n.icon}`, import.meta.url)), `${n.id}: no ${n.icon}`);
    ok(!seen[n.icon], `${n.id} wears the same picture as ${seen[n.icon]}`); seen[n.icon] = n.id;
    ok(n.name && n.name !== n.id, n.id);
    ok(n.does.length > 15 && n.how.length > 15, `${n.id} is short of words`);
  }
});
test('each grows out of something before it, and the lines all go somewhere', () => {
  for (const n of NODES) {
    for (const f of n.from) ok(NODE[f] && NODE[f].level <= n.level, `${n.id} from ${f}`);
    for (const f of [...feeds(n), ...leadsTo(n)]) ok(NODE[f], `${n.id}: ${f}`);
  }
  ok(otherSkills(NODE.fire_setting).some(([s]) => s === 'mind') && otherSkills(NODE.shrine).some(([s]) => s === 'mind'));
});
test('what is further on is a shape, until you have seen one', () => {
  const s = at({ woodcrafting: 1 });
  eq(standing(s, NODE.basket), 'done'); eq(standing(s, NODE.split_planks), 'next'); eq(standing(s, NODE.boat), 'far');
  ok(hidden(s, NODE.boat) && !hidden(s, NODE.split_planks));
  s.seen.boat = 1; ok(!hidden(s, NODE.boat), 'the fishers have one on their stall');
});
test('it says what you still need: another skill, a way, or practice and new things', () => {
  let s = at({ homesteading: 2 });
  eq(standing(s, NODE.fire_setting), 'waiting'); ok(/Mind 2 \(you are at 0\)/.test(howFar(s, NODE.fire_setting)));
  ok(/don't know how/.test(howFar(s, NODE.stone_axe)));
  s = at({ woodcrafting: 1 }); s.works = { woodcrafting: { cord_reed: 2 } }; s.skills.woodcrafting.xp = 99;
  ok(/Opens at Wood Crafting 2\. You've had all the practice you need\. Now make one new thing/.test(howFar(s, NODE.split_planks)), howFar(s, NODE.split_planks));
});
test('nothing lies on top of anything else, on a computer or a phone', () => {
  for (const [skills, o, size] of [[SKILLS, { cell: 45, row: 52 }, 40], ...SKILLS.map(s => [[s], { cell: 84, row: 82, gap: 0, top: 12 }, 52])]) {
    const L = layout(skills, o), here = NODES.filter(n => skills.includes(n.skill));
    for (const a of here) {
      ok(L.at[a.id].x - size / 2 >= 0 && L.at[a.id].x + size / 2 <= L.width && L.at[a.id].y + size / 2 <= L.height, a.id);
      for (const b of here) if (a !== b) ok(Math.abs(L.at[a.id].x - L.at[b.id].x) >= size || Math.abs(L.at[a.id].y - L.at[b.id].y) >= size, `${a.id} on ${b.id}`);
    }
    for (const s of skills) for (const [f, t] of links(s)) if (f) ok(L.at[f].y < L.at[t].y, `${f} is not above ${t}`);
  }
});
test('everything has both its voices, and nobody dresses a stone', () => {
  for (const i of Object.values(ITEMS)) { ok(SAYS[i.id], `the Wanderer has nothing to say of ${i.id}`); ok(CLEAR[i.id] || ['tent_set', 'cart_set'].includes(i.id) || Object.values(RECIPES).some(r => i.id in r.output && CLEAR[r.id]), `nothing clear on ${i.id}`); }
  for (const r of Object.values(RECIPES)) ok(CLEAR[r.id] || CLEAR[Object.keys(r.output)[0]], r.id);
  const all = [...Object.values(CLEAR), ...NODES.flatMap(n => [n.does, n.how, n.name])].join(' ');
  ok(!/\b(dress(ed)?|haft|beat)\b/i.test(all), all.match(/.{20}\b(dress(ed)?|haft|beat)\b.{20}/i)?.[0]);
});
run('skill tree');
