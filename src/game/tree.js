// tree.js — where you stand on the skill tree, and where everything on it goes.
//
// data/skill_tree.js says what there is. This says, for one player, what each of
// them is waiting for (in words), and lays the whole thing out: five branches
// reading down from their skill, a band for each level, a line from each ability
// to what it leads to. No drawing here, so the tests can hold all of it.

import { NODES, NODE, SKILL_TEXT } from '../../data/skill_tree.js';
import { RECIPES, ITEMS, WAYS } from '../../data/game_data.js';
import { SKILLS, MAX_LEVEL } from './state.js';
import { levelOf, skillName, progress, worksIn, worksForNext, knowsGreenWood } from './skills.js';
import { hasSeenItem } from './inventory.js';
import { insightsFree } from './ways.js';

export { NODES, NODE, SKILL_TEXT };

const INSIGHT = { insight_1: 1, insight_2: 2, insight_3: 3 };

/** The other skills it waits on: [[skill, level]], its own recipe's and any written on the node. */
export function otherSkills(node) {
  const out = [...(node.needs || [])];
  const r = RECIPES[node.recipe];
  for (const n of r?.needs || []) {
    for (const req of [].concat(n)) {
      const [kind, a, b] = req.split(':');
      // A need with a back door (green wood) is told in the words instead.
      if (kind === 'skill' && !Array.isArray(n) && a !== node.skill) out.push([a, +b]);
    }
  }
  return out;
}

/** What is used up, and the tools it takes (each a list of any-of): item ids. */
export function costOf(node) {
  const r = RECIPES[node.recipe];
  return {
    uses: node.uses || { ...(r?.inputs || {}), ...(r?.perRise || {}) },
    swaps: r?.swaps || {},
    tools: node.uses ? [] : (r?.tools || []).map(t => [].concat(t)),
    on: r?.on || null,
  };
}

const wayOf = node => RECIPES[node.recipe]?.way || null;

/**
 * done     you can do it
 * waiting  the level is there, and something else is not
 * next     the next level opens it
 * far      further on than that; `hidden` until you have seen one somewhere
 */
export function standing(state, node) {
  const level = levelOf(state, node.skill);
  if (level >= node.level) {
    if (node.id === 'wood_tongs') return 'done';
    const way = wayOf(node);
    if (way && !state.ways?.[way] && !state.free) return 'waiting';
    return otherSkills(node).every(([s, l]) => levelOf(state, s) >= l) ? 'done' : 'waiting';
  }
  if (node.id === 'smelt' && knowsGreenWood(state)) return 'done';
  if (node.id === 'wood_tongs' && levelOf(state, 'forging') >= 2 && levelOf(state, 'woodcrafting') >= 1) return 'done';
  return level + 1 === node.level ? 'next' : 'far';
}

/** Nothing is told of it but that it is there. */
export const hidden = (state, node) => standing(state, node) === 'far' && !(node.item && hasSeenItem(state, node.item)) && !state.free;

const list = a => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

/** What the next level of a skill still wants from you. */
export function towards(state, skill) {
  const level = levelOf(state, skill);
  if (level >= MAX_LEVEL) return '';
  const pct = Math.floor(progress(state, skill) * 100);
  if (skill === 'mind') return pct >= 100 ? '' : `You're ${pct}% of the way there.`;
  const want = worksForNext(level, skill), have = Math.min(want, worksIn(state, skill)), left = want - have;
  const things = n => (n === 1 ? 'one new thing' : `${n} new things`);
  if (left && pct >= 100) return `You've had all the practice you need. Now make ${things(left)} with this skill that you have never made before.`;
  if (left) return `You're ${pct}% of the way there in practice, and you also need to make ${things(left)} with this skill that you have never made before.`;
  return `You're ${pct}% of the way there. Keep at it.`;
}

/** One line on how you get to it from where you are now. */
export function howFar(state, node) {
  const is = standing(state, node), level = levelOf(state, node.skill), name = skillName(node.skill);
  if (is === 'done') return wayOf(node) ? 'You know how to make this.' : INSIGHT[node.id] ? (insightsFree(state) > 0 ? 'You have one of these to use.' : 'You have done this.') : 'You can do this.';
  if (is === 'waiting') {
    const way = wayOf(node);
    if (way && !state.ways?.[way]) return "You don't know how to make one yet.";
    return `You still need ${list(otherSkills(node).filter(([s, l]) => levelOf(state, s) < l).map(([s, l]) => `${skillName(s)} ${l} (you are at ${levelOf(state, s)})`))}.`;
  }
  if (is === 'next') return `Opens at ${name} ${node.level}. ${towards(state, node.skill)}`;
  return `Opens at ${name} ${node.level}. You are at ${level}.`;
}

/** What makes what: the abilities in other skills whose work goes into this one. */
const MADE_BY = {};
for (const n of NODES) if (n.recipe && n.item) (MADE_BY[n.item] ||= []).push(n.id);
MADE_BY.ore = ['read_rock'];
MADE_BY.skep_empty = ['weave_skep'];
const first = id => MADE_BY[id]?.[0] || null;

export function feeds(node) {
  const { uses, tools, on } = costOf(node);
  const out = new Set();
  for (const id of Object.keys(uses)) out.add(first(id));
  for (const slot of tools) if (slot.length === 1) out.add(first(slot[0]));
  if (on) out.add(first(on));
  out.delete(null); out.delete(undefined); out.delete(node.id);
  return [...out].filter(id => NODE[id].skill !== node.skill);
}
const LEADS = {};
for (const n of NODES) for (const f of [...n.from, ...feeds(n)]) (LEADS[f] ||= new Set()).add(n.id);
export const leadsTo = node => [...(LEADS[node.id] || [])];

// --------------------------------------------------------------- the layout

const WIDE = 4;     // abilities side by side in a branch

/** Each skill's abilities in rows: [level][row][node], parents always above their children. */
function rowsOf(skill) {
  const mine = NODES.filter(n => n.skill === skill);
  const rank = n => 1 + Math.max(-1, ...n.from.map(f => NODE[f]).filter(p => p && p.skill === skill && p.level === n.level).map(rank));
  const levels = [];
  for (let l = 0; l <= MAX_LEVEL; l++) {
    const here = mine.filter(n => n.level === l), rows = [];
    for (const n of here.slice().sort((a, b) => rank(a) - rank(b))) {
      const after = Math.max(-1, ...n.from.map(f => rows.findIndex(r => r.some(x => x.id === f))));
      let i = after + 1;
      while (rows[i]?.length >= WIDE) i++;
      (rows[i] ||= []).push(n);
    }
    levels.push(rows);
  }
  return levels;
}

/** The ways to put n things in WIDE places, in order. */
const places = n => { const out = []; const go = (at, got) => { if (got.length === n) return out.push(got); for (let i = at; i < WIDE; i++) go(i + 1, [...got, i]); }; go(0, []); return out; };

/**
 * Where everything goes, in px. `skills` are the branches to show, `cell` how far
 * apart the abilities are, `row` how far apart the rows, `gutter` the margin that
 * holds the level numbers, `gap` what lies between branches, `top` what is left for
 * the skill's own badge.
 */
export function layout(skills, { cell, row, gutter = 24, gap = 18, top = 74, bandGap = 10 } = {}) {
  const all = Object.fromEntries(skills.map(s => [s, rowsOf(s)]));
  const bands = [], at = {};
  let y = top;
  for (let l = 0; l <= MAX_LEVEL; l++) {
    const rows = Math.max(1, ...skills.map(s => all[s][l].length));
    bands.push({ level: l, y, h: rows * row });
    y += rows * row + bandGap;
  }
  const columns = skills.map((skill, c) => {
    const x0 = gutter + c * (WIDE * cell + gap);
    const slotOf = {};
    all[skill].forEach((rows, l) => rows.forEach((list, r) => {
      const pull = n => { const from = n.from.map(f => slotOf[f]).filter(v => v != null); return from.length ? from.reduce((a, b) => a + b, 0) / from.length : (WIDE - 1) / 2; };
      const order = list.map((n, i) => ({ n, i, p: pull(n) })).sort((a, b) => a.p - b.p || a.i - b.i);
      const best = places(order.length).map(p => ({ p, cost: p.reduce((s, v, i) => s + (v - order[i].p) ** 2, 0) })).sort((a, b) => a.cost - b.cost)[0].p;
      order.forEach((o, i) => {
        slotOf[o.n.id] = best[i];
        at[o.n.id] = { x: x0 + (best[i] + 0.5) * cell, y: bands[l].y + (r + 0.5) * row };
      });
    }));
    return { skill, x: x0, w: WIDE * cell, cx: x0 + WIDE * cell / 2 };
  });
  return { bands, columns, at, width: gutter + skills.length * (WIDE * cell + gap) - gap + 4, height: y };
}

/** The lines of a branch: [from id or null for the skill itself, to id]. */
export const links = skill => NODES.filter(n => n.skill === skill).flatMap(n => (n.from.length ? n.from.filter(f => NODE[f]?.skill === skill).map(f => [f, n.id]) : n.level === 0 ? [[null, n.id]] : []));

/** What a new level opened, by name: how you hear of it. */
export const opened = (skill, level) => NODES.filter(n => n.skill === skill && n.level === level).map(n => n.name);
export const wayIcon = id => WAYS[id]?.icon;
export const itemPicture = id => ITEMS[id]?.icon;
