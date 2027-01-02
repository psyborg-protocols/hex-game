// bot.mjs — a player who has read the rules, and nothing else.
//
// It plays the real game through sim.js, seeing only what a player could: ground
// it has walked past, finds it has looked for, places it has noticed. It has no
// script of moves; it has a list of things to want, in order, and works out how
// to come by each from what the world has (get). Two temperaments:
//
//   village   earns trust, works for wages, takes lessons, hires, buys
//   wild      never deals with anybody; works its Ways out, in the order given
//
// It is not clever. If it can win, so can you.

import { neighbors, distance } from '../../src/world/hexgrid.js';
import { isWater, TERRAIN } from '../../src/world/tileset.js';
import { canStep, walkEffort } from '../../src/world/pathfinding.js';
import { ITEMS, RECIPES, dayOf, isNight, moonOf, worldClock, homes, isBuilding } from '../../src/game/state.js';
import { addItem, removeItem, countItem, foodValue, maxEnergy, hasRoomFor, lentCount, freeSlots, equipFromPack, takeFromPack } from '../../src/game/inventory.js';
import { nodesAt, hasNode, snareSprung } from '../../src/game/nodes.js';
import { HARVESTS, nearbyOre } from '../../src/game/harvests.js';
import { levelOf, wantsBreadth, worksIn, worksForNext, xpToNext } from '../../src/game/skills.js';
import { maxHp, weaponsCarried } from '../../src/game/gear.js';
import { scenicOf, isMeditated, lookDepth } from '../../src/game/discovery.js';
import { wantsLook } from '../../src/game/explorer.js';
import { toolSlots, needGroups, meetsRequirement, outputOf, inputsFor } from '../../src/game/crafting.js';
import * as eco from '../../src/game/economy.js';
import * as jobs from '../../src/game/jobs.js';
import * as places from '../../src/game/places.js';
import * as raiders from '../../src/game/raiders.js';
import { insightsFree } from '../../src/game/ways.js';
import { isLitFire, fuelLeft } from '../../src/game/fires.js';
import { ladderReach, homeFor } from '../../src/game/build.js';
import { cropsToSow, fieldsOf, soilOf, waitingIn, stashAdd, stashTake, stashCount } from '../../src/game/farm.js';
import { fightBeat, wield } from './fighter.mjs';

const K = (q, r) => `${q},${r}`;
const INF = 1e9;
const HARV = {
  berries: ['forage'], grain: ['gather_grain'], beans: ['gather_beans'], herb: ['find_herb'], honey: ['take_honey'],
  log: ['fell_tree', 'take_log'], branch: ['gather_branch'], reed: ['cut_reeds'], clay: ['dig_clay'],
  stone: ['gather_stone', 'gather_cracked', 'quarry'], flint: ['gather_flint'], fish: ['fish'], ore: ['mine_ore', 'gather_cracked'],
};
const YIELD = { berries: 3, grain: 2, beans: 1.5, herb: 1.5, honey: 2.5, log: 1, branch: 2.5, reed: 2.5, clay: 2.5, stone: 2.5, flint: 1.5, fish: 1.5, ore: 1, bone: 1 };
const KEEP = { berries: 14, branch: 9, stone: 8, flint: 4, reed: 6, herb: 6, grain: 12, beans: 8, clay: 9, log: 6, honey: 3, fish: 4, bone: 3 };
const FOODS = ['berries', 'pumpkin', 'egg', 'meal', 'bread', 'stew'];

export class Bot {
  constructor(sim, { path = 'wild', ways = ['axe', 'hammer', 'knife'], skill = 1 } = {}) {
    Object.assign(this, { sim, style: path, wayOrder: ways, skill });
    this.seenHex = new Set();
    this.milestones = {};
    this.log = [];
    this.tries = {};
    this.lookAround();
  }
  get s() { return this.sim.state; }
  get p() { return this.sim.player; }
  get map() { return this.sim.map; }
  get day() { return dayOf(this.s).day; }
  have(id) { return countItem(this.s, id) - lentCount(this.s, id); }
  lvl(k) { return levelOf(this.s, k); }
  mark(id) { if (this.milestones[id] == null) this.milestones[id] = Math.round((worldClock(this.s) / 24 + 1) * 10) / 10; }

  /** What is in sight from here: a few hexes on the flat, a good way from a height. */
  lookAround() {
    const here = this.map.surfaceAt(this.p.q, this.p.r);
    const n = 5 + Math.min(4, Math.floor(here / 2));
    for (let q = this.p.q - n; q <= this.p.q + n; q++) for (let r = this.p.r - n - 1; r <= this.p.r + n + 1; r++) {
      if (distance(q, r, this.p.q, this.p.r) <= n && this.map.get(q, r)) this.seenHex.add(K(q, r));
    }
    for (const k in this.s.mind.known) this.seenHex.add(k);
  }
  seenCols() {
    const key = `${this.seenHex.size}:${this.map.shape}`;
    if (this.seenKey !== key) { this.seenKey = key; this.seenList = [...this.seenHex].map(k => { const [q, r] = k.split(',').map(Number); return this.map.get(q, r); }).filter(Boolean); }
    return this.seenList;
  }

  // -------------------------------------------------------- getting about

  /** Who can be walked to from where, worked out once for each shape of the ground. */
  links(boat) {
    const key = `${this.map.shape}:${boat}`;
    if (this.linkKey === key) return this.link;
    this.linkKey = key;
    this.cols = [...this.map];
    this.at ||= new Map(this.cols.map((c, i) => [K(c.q, c.r), i]));
    this.link = this.cols.map(c => {
      const out = [];
      for (const n of neighbors(c.q, c.r)) {
        const to = this.map.get(n.q, n.r);
        if (to && canStep(this.map, c, n, { boat })) out.push(this.at.get(K(n.q, n.r)), Math.max(1, Math.round(walkEffort(to) * 2)));
      }
      return out;
    });
    return this.link;
  }
  /** Walking cost from here to everywhere (in half hexes), keeping clear of camps unless told not to. */
  field() {
    const boat = countItem(this.s, 'boat') > 0;
    const foes = this.bold ? [] : raiders.hostiles(this.s);
    const key = `${this.p.q},${this.p.r},${this.map.shape},${boat},${foes.map(u => K(u.q, u.r)).join()}`;
    if (this.fieldKey === key) return this.dist;
    this.fieldKey = key;
    const link = this.links(boat);
    const shun = new Uint8Array(link.length);
    for (const u of foes) for (let q = u.q - 5; q <= u.q + 5; q++) for (let r = u.r - 6; r <= u.r + 6; r++) if (distance(q, r, u.q, u.r) <= 5) { const i = this.at.get(K(q, r)); if (i != null) shun[i] = 1; }
    const dist = new Int32Array(link.length).fill(INF);
    this.from = new Int32Array(link.length).fill(-1);
    const start = this.at.get(K(this.p.q, this.p.r));
    dist[start] = 0;
    const buckets = [[start]];
    for (let d = 0; d < buckets.length; d++) for (const i of buckets[d] || []) {
      if (dist[i] !== d) continue;
      const l = link[i];
      for (let j = 0; j < l.length; j += 2) {
        const to = l[j];
        if (shun[to] && !shun[i]) continue;
        const g = d + l[j + 1];
        if (g >= dist[to]) continue;
        dist[to] = g;
        this.from[to] = i;
        (buckets[g] ||= []).push(to);
      }
    }
    this.dist = dist;
    return dist;
  }
  far(c) { const i = this.at ? this.at.get(K(c.q, c.r)) : (this.field(), this.at.get(K(c.q, c.r))); const d = i == null ? INF : this.field()[i]; return d >= INF ? INF : d / 2; }
  /** The nearest hex beside `c` (or on it). */
  beside(c, on = true) {
    let best = null;
    for (const n of [...(on ? [c] : []), ...neighbors(c.q, c.r)]) { const d = this.far(n); if (d < INF && (!best || d < best.d)) best = { q: n.q, r: n.r, d }; }
    return best;
  }
  go(c) {
    if (this.far(c) >= INF) return false;
    const steps = [];
    const start = this.at.get(K(this.p.q, this.p.r));
    for (let i = this.at.get(K(c.q, c.r)); i !== start; i = this.from[i]) { if (i < 0) return false; steps.push(this.cols[i]); }
    steps.reverse();
    for (const { q, r } of steps) {
      if (this.s.fight || !this.sim.canStep({ q, r })) return true;
      const halt = this.sim.arrive(q, r);
      this.lookAround();
      this.pick();
      if (halt) return true;
      if (this.bedtime()) return true;
    }
    return true;
  }
  goThen(c, act) { return () => { if (this.p.q !== c.q || this.p.r !== c.r) { this.go(c); if (this.p.q !== c.q || this.p.r !== c.r) return true; } return this.s.fight || this.sleepy() ? true : act(); }; }

  /** Take what lies underfoot, if it is any use. */
  pick() {
    if (this.s.fight) return;
    const tired = this.s.energy < 2;
    if (this.sim.canLook()) this.sim.look();
    for (const n of nodesAt(this.map, this.s, this.map.get(this.p.q, this.p.r))) {
      if (!n.ready || this.s.fight) continue;
      const id = Object.keys(HARV).find(x => HARV[x].includes(n.harvest));
      if (n.harvest === 'open_cache') { this.sim.harvest('open_cache'); continue; }
      if (n.harvest === 'check_snare') { const sn = this.s.snares[K(this.p.q, this.p.r)]; if (sn && snareSprung(this.s, sn)) this.sim.harvest('check_snare'); continue; }
      if (!id || ['fell_tree', 'fish'].includes(n.harvest) || (n.harvest === 'take_honey' && this.s.hp < 6)) continue;
      if (this.have(id) >= (KEEP[id] || 4) || !hasRoomFor(this.s, id, 1) || (freeSlots(this.s) < 2 && !this.have(id))) continue;
      if (tired && !FOODS.includes(id)) continue;
      this.sim.harvest(n.harvest);
    }
  }

  // ------------------------------------------------------- working it out
  //
  // A plan is { cost, run }: about how many turns it would take in thirds, and
  // the next thing to do about it.

  nodes(harvest) {
    const key = `${worldClock(this.s)}:${this.seenHex.size}`;
    if (this.nodeKey !== key) {
      this.nodeKey = key;
      this.index = {};
      for (const col of this.seenCols()) for (const n of nodesAt(this.map, this.s, col)) if (n.ready) (this.index[n.harvest] ||= []).push({ q: n.q, r: n.r });
    }
    return (this.index[harvest] || []).filter(n => hasNode(this.map, this.s, this.map.get(n.q, n.r), harvest));
  }
  nearest(list) {
    let best = null;
    for (const c of list) { const d = this.far(c); if (d < INF && (!best || d < best.d)) best = { ...c, d }; }
    return best;
  }

  /** How to come by `n` of something. */
  get(id, n = 1, depth = 0, trail = []) {
    const short = n - (['tool', 'gear'].includes(ITEMS[id]?.kind) ? countItem(this.s, id) : this.have(id));
    if (short <= 0) return { cost: 0, run: null };
    if (depth > 7 || trail.includes(id)) return { cost: INF };
    const path = [...trail, id];
    const plans = [];
    for (const h of HARV[id] || []) plans.push(this.gather(id, h, short, depth, path));
    if (id === 'meat' || id === 'hide') plans.push(this.hunt(id, short, depth, path));
    for (const r of Object.values(RECIPES)) if (r.output[id] && r.category !== 'build') plans.push(this.make(r, Math.ceil(short / r.output[id]), depth, path));
    if (this.style === 'village') plans.push(this.buy(id, short, depth));
    if (this.style === 'village' && ['tool', 'gear'].includes(ITEMS[id].kind)) plans.push(this.hire(id));
    plans.push(this.fetch(id, short));
    let best = { cost: INF };
    for (const p of plans) if (p && p.cost < best.cost) best = p;
    return best;
  }

  /** From what was put by at home. */
  fetch(id, short) {
    const at = this.nearest(this.larders().filter(c => stashCount(c, id)).map(c => ({ ...this.beside(c), col: c })).filter(x => x.q != null));
    if (!at) return { cost: INF };
    const n = Math.min(short, stashCount(at.col, id));
    return { cost: at.d / 3 + 0.3 + (short - n) * 2, run: this.goThen(at, () => {
      if (!hasRoomFor(this.s, id, n)) this.makeRoom(2);
      if (!hasRoomFor(this.s, id, n) || !stashTake(at.col, id, n)) return this.did(null, 'fetch');
      addItem(this.s, id, n);
      return true;
    }) };
  }
  larders() { return homes(this.s).map(h => this.map.get(h.q, h.r)).filter(c => c?.feature?.stash); }
  gather(id, h, short, depth, trail) {
    const spec = HARVESTS[h];
    let extra = 0;
    if (spec.tool && !spec.tool.some(t => countItem(this.s, t))) {
      const t = this.cheapest(spec.tool, depth, trail);
      if (t.cost >= INF) return t;
      return { cost: t.cost + short * 2, run: t.run };
    }
    if (h === 'fell_tree' && !countItem(this.s, 'iron_axe')) extra = 2.5;
    let spots;
    if (h === 'quarry') spots = this.seenCols().filter(c => spec.where(c, this.map) && !isWater(c.terrain));
    else if (h === 'mine_ore') spots = this.seenCols().filter(c => !isWater(c.terrain) && nearbyOre(this.map, c));
    else if (h === 'gather_cracked') spots = this.nodes(h).filter(c => this.map.get(c.q, c.r).cracked?.[id]);
    else spots = this.nodes(h);
    const at = this.nearest(spots);
    if (!at) {
      if (['mine_ore', 'gather_cracked', 'quarry', 'fell_tree'].includes(h)) return { cost: INF };
      const e = this.explore();
      return { cost: 14 + short * 2 + e.cost, run: e.run };
    }
    const times = Math.ceil(short / YIELD[id]);
    return { cost: at.d / 3 + times * (1 + extra + (times > 1 ? 1.5 : 0)), run: this.goThen(at, () => this.did(this.sim.harvest(h), `h:${h}:${K(at.q, at.r)}`)) };
  }

  /** A verb that keeps failing is not tried for ever. */
  did(res, key) {
    if (res?.ok) { delete this.tries[key]; return true; }
    if (/room|full/i.test(res?.message || '') && !this.shedding) {
      // Room for this, so not by throwing this away, nor what it is made from.
      const [how, what] = key.split(':');
      const mine = new Set(how === 'h' ? Object.keys(HARVESTS[what]?.yields || {}) : [what, ...Object.keys(RECIPES[what]?.inputs || {})]);
      this.shedding = true; this.makeRoom(3, mine); this.shedding = false;
    }
    this.tries[key] = (this.tries[key] || 0) + 1;
    this.lastFail = `${key} ${res?.message}`;
    return false;
  }

  hunt(id, short, depth, trail) {
    if (id === 'hide' && !countItem(this.s, 'bone_knife')) {
      const k = this.get('bone_knife', 1, depth + 1, trail);
      return k.cost < INF ? { cost: k.cost + short * 5, run: k.run } : k;
    }
    // Anything in a snare already?
    const snares = Object.values(this.s.snares || {});
    const ready = this.nearest(snares.filter(x => snareSprung(this.s, x)));
    if (ready) return { cost: ready.d / 3 + 1 + short * 2, run: this.goThen(ready, () => this.did(this.sim.harvest('check_snare'), 'snare')) };
    const q = this.sim.quarry()[0];
    if (q) return { cost: 1, run: () => this.did(this.sim.hunt(q.id), 'deer') };
    const deer = this.s.animals.filter(a => a.kind === 'deer' && this.seenHex.has(K(a.q, a.r)));
    const plans = [];
    if (deer.length && weaponsCarried(this.s).some(w => w !== 'staff')) {
      // Come at it through the trees, or near enough to shoot.
      const bow = ['yew_bow', 'bow'].find(b => countItem(this.s, b));
      const range = bow ? 3 : countItem(this.s, 'spear') ? 2 : 1;
      const spots = [];
      for (const d of deer) for (const c of this.seenCols()) {
        const n = distance(c.q, c.r, d.q, d.r);
        if (n >= 1 && n <= range && (n > 2 || c.feature?.type === 'trees')) spots.push(c);
      }
      const at = this.nearest(spots);
      if (at) plans.push({ cost: at.d / 3 + 3 + short, run: this.goThen(at, () => {
        const w = bow || weaponsCarried(this.s).find(x => x !== 'staff');
        wield(this.s, w);
        const t = this.sim.quarry()[0];
        return t ? this.did(this.sim.hunt(t.id), 'deer') : true;
      }) });
    }
    if (snares.length < 4) {
      const cord = this.get('cord', 1, depth + 1, trail);
      const game = this.nearest(this.nodes('hunt'));
      if (cord.cost < INF) plans.push(cord.run ? { cost: cord.cost + 8 + short * 4, run: cord.run }
        : game ? { cost: game.d / 3 + 6 + short * 4, run: this.goThen(game, () => this.did(this.sim.harvest('hunt'), 'set')) }
          : { cost: 16 + short * 4, run: this.explore().run });
    }
    return plans.sort((a, b) => a.cost - b.cost)[0] || { cost: INF };
  }

  cheapest(ids, depth, trail) {
    let best = { cost: INF };
    for (const id of ids) {
      const p = isBuilding(id) ? this.station(id, depth + 1, trail) : this.get(id, 1, depth + 1, trail);
      if (p.cost < best.cost) best = { ...p, id };
    }
    return best;
  }

  /** Stand where this station is, or put one up. */
  station(id, depth, trail) {
    if (depth > 8 || trail.includes(id)) return { cost: INF };
    const ready = this.sim.ctx();
    if (ready.village?.trusted && ready.village.amenities.includes(id) && this.style === 'village') return { cost: 0, run: null };
    const mine = this.s.built.filter(b => b.item === id);
    if (mine.some(b => distance(b.q, b.r, this.p.q, this.p.r) <= 1)) return { cost: 0, run: null };
    const at = this.nearest(mine.map(b => this.beside(b)).filter(Boolean));
    const plans = [];
    if (at) plans.push({ cost: at.d / 3, run: () => { this.go(at); return true; } });
    if (this.style === 'village') {
      const v = this.nearest(this.villages(true).filter(c => eco.kindOf(c.feature).amenities.includes(id)).map(c => this.beside(c, false)).filter(Boolean));
      if (v) plans.push({ cost: v.d / 3 + 0.5, run: () => { this.go(v); return true; } });
    }
    if (id === 'campfire') plans.push(this.putUp('campfire', depth, trail));
    return plans.sort((a, b) => a.cost - b.cost)[0] || { cost: INF };
  }

  make(r, times, depth, trail) {
    if (r.skill && this.lvl(r.skill) < r.level) return { cost: INF };
    if (r.way && !this.s.ways[r.way]) {
      const w = this.learn(r.way);
      return w.cost < INF ? { cost: w.cost + 4, run: w.run } : w;
    }
    if (needGroups(r).some(g => !g.some(x => meetsRequirement(this.s, x)))) return { cost: INF };
    let cost = times;
    let next = null;
    const wants = inputsFor(this.s, r);
    for (const [id, q] of Object.entries(wants)) {
      const p = this.get(id, q * Math.min(times, 2), depth + 1, trail);
      if (p.cost >= INF) return p;
      cost += p.cost * Math.max(1, times / 2);
      if (p.run && !next) next = p.run;
    }
    if (r.fuel && this.have('log') < 2 && this.have('branch') < 8) {
      const p = this.get('branch', 8, depth + 1, trail);
      if (p.cost >= INF) return p;
      cost += p.cost;
      next ||= p.run;
    }
    for (const slot of toolSlots(r)) {
      const ids = slot.filter(x => !isBuilding(x));
      if (ids.some(x => countItem(this.s, x))) continue;
      const v = this.sim.ctx().village;
      if (v?.trusted && slot.some(x => v.amenities.includes(x))) continue;
      const p = this.cheapest(slot, depth, trail);
      if (p.cost >= INF) return p;
      cost += p.cost;
      if (p.run && !next) next = p.run;
    }
    if (r.way && this.s.ways[r.way].how === 'own') cost *= 1.4;
    return { cost, run: next || (() => this.did(this.sim.craft(r.id), `c:${r.id}`)) };
  }

  // ------------------------------------------------------------ building

  site(recipeId, opts = {}) {
    // Something near here that it would take, best first.
    const near = this.nearest(this.seenCols().filter(c => this.goodSite(recipeId, c, opts)).map(c => this.beside(c)).filter(Boolean));
    return near;
  }
  goodSite(id, c, opts) {
    if (!TERRAIN[c.terrain]?.walk || c.feature || c.terrain === 'path' || c.terrain === 'farm') return false;
    if (id === 'field') return homeFor(this.map, this.s, c) && soilOf(this.map, c) >= (opts.soil ?? 1);
    if (this.tries[`at:${id}:${K(c.q, c.r)}`] > 1) return false;
    if (opts.near) return distance(c.q, c.r, opts.near.q, opts.near.r) <= (opts.within ?? 2);
    return true;
  }
  /** Put a thing up, wherever it goes best. */
  putUp(recipeId, depth = 0, trail = [], opts = {}) {
    const r = RECIPES[recipeId];
    if (this.lvl(r.skill) < r.level) return { cost: INF };
    if (needGroups(r).some(g => !g.some(x => meetsRequirement(this.s, x)))) return { cost: INF };
    const path = [...trail, outputOf(r)];
    let cost = 1;
    let next = null;
    const old = recipeId === 'campfire' && distance(this.p.q, this.p.r, this.map.spawn.q, this.map.spawn.r) <= 2;
    const wants = old ? { branch: 1 } : { ...inputsFor(this.s, r), ...(opts.extra || {}) };
    if (opts.extra) for (const [k, n] of Object.entries(r.inputs || {})) wants[k] = n + (opts.extra[k] || 0);
    for (const [id, q] of Object.entries(wants)) {
      const p = this.get(id, q, depth + 1, path);
      if (p.cost >= INF) return p;
      cost += p.cost;
      next ||= p.run;
    }
    for (const slot of toolSlots(r)) {
      if (slot.some(x => !isBuilding(x) && countItem(this.s, x))) continue;
      const p = this.cheapest(slot, depth, path);
      if (p.cost >= INF) return p;
      cost += p.cost;
      next ||= p.run;
    }
    if (next) return { cost, run: next };
    const tryHere = () => {
      const spots = this.sim.sites(recipeId, { crop: opts.crop }).filter(c => !opts.at || (c.q === opts.at.q && c.r === opts.at.r));
      const pick = opts.best ? spots.sort((a, b) => opts.best(b) - opts.best(a))[0] : spots[0];
      if (!pick) return null;
      return this.did(this.sim.build(recipeId, pick, { crop: opts.crop }), `b:${recipeId}`);
    };
    if (r.on) {
      const b = this.nearest(this.s.built.filter(x => x.item === r.on).map(x => ({ ...this.beside(x), to: x })).filter(x => x.q != null));
      return b ? { cost: cost + b.d / 3, run: this.goThen(b, () => this.did(this.sim.build(recipeId, b.to), `b:${recipeId}`)) } : { cost: INF };
    }
    if (opts.stand) return { cost: cost + this.far(opts.stand) / 3, run: this.goThen(opts.stand, () => tryHere() ?? this.did(null, `site:${recipeId}`)) };
    if (!opts.near && this.sim.sites(recipeId, { crop: opts.crop }).length) return { cost, run: () => tryHere() };
    const s = this.site(recipeId, opts);
    return s ? { cost: cost + s.d / 3, run: this.goThen(s, () => tryHere() ?? (neighbors(s.q, s.r).concat(s).forEach(c => { const k = `at:${recipeId}:${K(c.q, c.r)}`; this.tries[k] = (this.tries[k] || 0) + 1; }), this.did(null, `site:${recipeId}`))) } : { cost: INF };
  }

  // ------------------------------------------------------------- learning

  learn(way) {
    if (this.s.ways[way]) return { cost: 0, run: null };
    if (insightsFree(this.s) > 0 && this.nextWay() === way) return { cost: 0.5, run: () => { this.sim.workOut(way); this.mark(`way:${way}`); return true; } };
    if (this.style === 'village') {
      const v = this.nearest(this.villages(true).filter(c => eco.kindOf(c.feature).teaches === way).map(c => ({ ...this.beside(c, false), col: c })).filter(x => x.q != null));
      if (v) {
        if (this.s.gold < 16) { const e = this.earn(16); return { cost: e.cost + 6, run: e.run }; }
        return { cost: v.d / 3 + 3, run: this.goThen(v, () => { const r = this.sim.lesson(v.col); if (r.ok) this.mark(`way:${way}`); return this.did(r, 'lesson'); }) };
      }
    }
    // Otherwise it wants Mind, and Mind wants walking.
    const lv = [1, 3, 5][this.s.insightsSpent || 0] || 9;
    if (lv > 5 || this.nextWay() !== way) return { cost: INF };
    const e = this.explore();
    return { cost: 10 + (lv - this.lvl('mind')) * 12, run: e.run };
  }
  nextWay() { return this.wayOrder.find(w => !this.s.ways[w]) || null; }

  /** Somewhere worth looking at next: near, high, or somewhere to sit. */
  explore() {
    let best = null;
    const here = this.field();
    const deep = lookDepth(this.s);
    for (let i = 0; i < here.length; i++) {
      if (here[i] >= INF) continue;
      const d = here[i] / 2;
      const col = this.cols[i];
      const { q, r } = col;
      const k = K(q, r);
      if (!col || isWater(col.terrain) || col.feature?.type === 'village') continue;
      const fresh = !(k in this.s.mind.explored);
      let worth = 0;
      if (fresh) worth = 1.4 + Math.min(4, Math.max(0, col.h - 3) * 0.45) + (this.s.mind.known[k] ? 0 : 0.6);
      else if (wantsLook(this.s, q, r) && deep - (this.s.mind.known[k] || 0) > 0.12) worth = 1;
      const sc = scenicOf(this.map, col);
      if (sc.tier && !isMeditated(this.s, q, r) && this.seenHex.has(k)) worth += sc.tier * 3;
      if (!worth || this.tries[`x:${k}`] > 1) continue;
      const score = worth / (d + 2.5);
      if (!best || score > best.score) best = { q, r, d, score };
    }
    if (!best) return { cost: INF, run: () => { this.sim.wait(1); return true; } };
    return { cost: best.d / 3 + 1, run: this.goThen(best, () => {
      const looked = this.sim.canLook() ? this.sim.look().ok : false;
      this.lookAround();
      const sat = this.sim.scenicHere() ? this.sim.sit().ok : false;
      if (!looked && !sat) this.tries[`x:${K(best.q, best.r)}`] = (this.tries[`x:${K(best.q, best.r)}`] || 0) + 1;
      this.pick();
      return true;
    }) };
  }

  /** The cheapest work that brings a skill on. */
  raise(skill, level) {
    if (this.lvl(skill) >= level) return { cost: 0, run: null };
    if (skill === 'mind') return this.explore();
    const lv = this.lvl(skill);
    const broad = wantsBreadth(this.s, skill) > 0 || worksIn(this.s, skill) < worksForNext(lv, skill);
    let best = { cost: INF };
    const short = Math.max(1, xpToNext(lv, skill) - this.s.skills[skill].xp);
    for (const r of Object.values(RECIPES)) {
      if (r.skill !== skill || r.level > lv || r.effect) continue;
      const out = outputOf(r);
      const done = this.s.works[skill]?.[out] || 0;
      if (wantsBreadth(this.s, skill) && done) continue;
      if (r.category === 'build' && !['campfire', 'hearth', 'palisade', 'stone_wall', 'stone_furnace', 'field', 'hut', 'coop', 'hive'].includes(out)) continue;
      if (['hut', 'stone_furnace'].includes(out) && done) continue;
      if (this.tries[`c:${r.id}`] > 3 || this.tries[`b:${r.id}`] > 3) continue;
      const p = r.category === 'build' ? (out === 'field' ? this.sowField() : this.putUp(r.id)) : this.make(r, 1, 1, [out]);
      if (p.cost >= INF) continue;
      const xp = r.xp * [1, 0.75, 0.55, 0.4, 0.3, 0.2][Math.min(5, done)];
      const score = (p.cost + 0.5) / Math.min(short, xp) / (broad && !done ? 1.8 : 1);
      if (!best.run || score < best.score) best = { cost: p.cost, score, run: p.run };
    }
    // Plain gathering brings a beginner on.
    if (lv <= 1) for (const [id, hs] of Object.entries(HARV)) for (const h of hs) {
      if (HARVESTS[h].skill !== skill || this.have(id) > 20) continue;
      const p = this.gather(id, h, 1, 2, [id]);
      if (p.cost >= INF || !p.run) continue;
      const score = (p.cost + 0.5) / HARVESTS[h].xp;
      if (!best.run || score < best.score) best = { cost: p.cost, score, run: p.run };
    }
    return best;
  }

  // ------------------------------------------------------------- villages

  villages(trusted = null) {
    return this.seenCols().filter(c => c.feature?.type === 'village'
      && (trusted == null || eco.isTrusted(this.s, c.q, c.r) === trusted) && !eco.isRaided(this.s, c.q, c.r));
  }
  /** Borrow it by the day. */
  hire(id) {
    if (countItem(this.s, id)) return { cost: 0, run: null };
    let best = { cost: INF };
    for (const c of this.villages(true)) {
      const o = eco.hireOffers(this.s, c).find(x => x.id === id);
      const at = o?.ok && this.beside(c, false);
      if (!at) continue;
      const cost = at.d / 3 + (o.fee ?? o.price ?? 4) * 0.9 + 2;
      if (cost < best.cost) best = { cost, run: this.goThen(at, () => { const r = this.sim.hire(c, id); if (r.ok) this.mark(`hired:${id}`); return this.did(r, `hire:${id}`); }) };
    }
    return best;
  }
  buy(id, n) {
    let best = { cost: INF };
    for (const c of this.villages(true)) {
      const price = eco.stockOf(this.s, c.q, c.r)[id];
      if (price == null || eco.stockLeft(this.s, c, id) <= 0) continue;
      const at = this.beside(c, false);
      if (!at) continue;
      const cost = at.d / 3 + price * n * 0.9;
      if (cost >= best.cost) continue;
      if (this.s.gold < price) { const e = this.earn(price * Math.min(n, 2)); best = { cost: cost + 2, run: e.run }; continue; }
      best = { cost, run: this.goThen(at, () => { let ok = false; for (let i = 0; i < n && this.sim.buy(c, id).ok; i++) ok = true; if (ok) this.mark(`bought:${id}`); return this.did({ ok }, `buy:${id}`); }) };
    }
    return best;
  }
  /** Come by some coin: work if there is work, sell what is going spare. */
  earn() {
    if (this.earning) return { cost: INF };
    this.earning = true;
    try { return this.earnSome(); } finally { this.earning = false; }
  }
  earnSome() {
    const spare = this.spare();
    const plans = [];
    for (const c of this.villages(true)) {
      const at = this.beside(c, false);
      if (!at) continue;
      const work = jobs.canWork(this.s, c);
      if (work.ok) plans.push({ cost: at.d / 3 + 10, run: this.goThen(at, () => { this.dealAt(c); return this.work(c); }) });
      const worth = spare.reduce((n, [id, k]) => n + eco.sellPrice(c.feature, id) * k, 0);
      if (worth >= 4 && eco.purseOf(this.s, c).left >= 3) plans.push({ cost: at.d / 3 + Math.max(1, 14 - worth), run: this.goThen(at, () => { const g = this.s.gold; this.dealAt(c); return this.did({ ok: this.s.gold > g }, 'sell'); }) });
    }
    const best = plans.sort((a, b) => a.cost - b.cost)[0];
    if (best) return best;
    // Nothing to sell and nobody hiring just now: gather what they will take.
    const goods = [['herb', 3], ['hide', 2], ['log', 3], ['clay', 6], ['flint', 4], ['grain', 8], ['berries', 14]];
    let g = { cost: INF };
    for (const [id, n] of goods) { const p = this.get(id, this.have(id) + n, 3, ['coin']); if (p.cost < g.cost) g = p; }
    return g.run ? { cost: g.cost + 10, run: g.run } : this.explore();
  }
  spare() {
    const keep = { ...KEEP, cord: 6, plank: 99, block: 99, ingot: 99, brick: 99, meat: 2, hide: 6, ore: 99, salve: 3, meal: 6, bread: 6, stew: 3, cake: 3, broth: 2, log: 6, berries: 8, grain: 6, herb: 4 };
    const out = [];
    for (const s of this.s.inventory) {
      if (!s || ITEMS[s.id].kind === 'gear' || ITEMS[s.id].kind === 'tool') continue;
      const n = this.have(s.id) - (keep[s.id] ?? 4);
      if (n > 0 && !out.some(x => x[0] === s.id)) out.push([s.id, n]);
    }
    // Loot you will never use: a third axe, a spare mail.
    for (const id of ['iron_mail', 'stone_axe', 'bone_knife', 'stone_hammer', 'ingot']) if (this.have(id) > (id === 'ingot' ? 6 : 2)) out.push([id, 1]);
    return out;
  }
  dealAt(c) {
    for (const h of eco.hiredFrom(this.s, c)) { void h; if (worldClock(this.s) > h.due - 8) this.sim.giveBack(c); }
    for (const [id, n] of this.spare()) for (let i = 0; i < n && this.sim.sell(c, id).ok; i++);
    if (jobs.ensureJobs(this.s).errand && !jobs.errandShort(this.s).length) this.sim.handIn(c);
    if (this.s.hp < maxHp(this.s) - 4 && eco.healOffer(this.s, c)?.ok) this.sim.heal(c);
  }
  work(c) {
    const r = this.sim.startShift(c);
    if (!r.ok) return this.did(r, 'work');
    while (!this.sim.shiftTurn());
    const out = this.sim.endShift();
    this.shifts = (this.shifts || 0) + 1;
    if (out.promoted) this.mark(`${out.promoted}:${out.job.id}`);
    if (out.gift) this.mark(`gift:${out.gift}`);
    return true;
  }
  /** Win somebody over: the nearest village that does not know you. */
  befriend(n = 1) {
    if (eco.trustingVillages(this.map, this.s).length >= n) return { cost: 0, run: null };
    const at = this.nearest(this.villages(false).map(c => ({ ...this.beside(c, false), col: c })).filter(x => x.q != null));
    if (!at) return this.explore();
    const t = eco.trustOf(this.s, at.col.q, at.col.r);
    if (!t) return { cost: at.d / 3, run: this.goThen(at, () => { this.sim.visit(at.col); return true; }) };
    const p = this.get(t.favour.item, t.favour.qty);
    if (p.run) return { cost: p.cost + at.d / 3, run: p.run };
    return { cost: at.d / 3, run: this.goThen(at, () => { this.sim.visit(at.col); const r = this.sim.favour(at.col); if (r.ok) this.mark(`trust:${eco.trustingVillages(this.map, this.s).length}`); return this.did(r, 'favour'); }) };
  }

  // -------------------------------------------------------------- the farm

  sowField() {
    const crops = cropsToSow(this.s);
    if (this.lvl('homesteading') < 1) return { cost: INF };
    // A bare field first.
    const bare = this.nearest(fieldsOf(this.map, this.s).filter(c => !c.feature.crop));
    const crop = bare ? this.cropFor(bare, crops) : crops.includes('grain') ? 'grain' : crops[0];
    if (!crop) { const p = this.get('grain', 2); return p.cost < INF ? { cost: p.cost + 2, run: p.run } : p; }
    if (bare) return { cost: bare.d / 3 + 1, run: this.goThen(bare, () => this.did(this.sim.sowHere(crop), 'sow')) };
    for (const soil of [2, 1]) {
      const s = this.nearest(this.seenCols().filter(c => this.goodSite('field', c, { soil }) && c.terrain !== 'stony'));
      if (s) return { cost: s.d / 3 + 1.5, run: this.goThen(s, () => this.did(this.sim.build('field', s, { crop: crop === 'herb' ? 'grain' : crop }), 'b:field')) };
    }
    return { cost: INF };
  }
  cropFor(col, crops) {
    const f = this.map.get(col.q, col.r).feature;
    if (f.soil <= 1 && crops.includes('beans')) return 'beans';
    return crops.find(c => c === 'grain') || crops.find(c => c !== 'herb') || crops[0];
  }
  farmRound() {
    const jobsToDo = [];
    for (const c of fieldsOf(this.map, this.s)) {
      if (c.feature.ripe) jobsToDo.push({ q: c.q, r: c.r, act: () => this.did(this.sim.workField(), 'reap') });
      else if (!c.feature.crop && cropsToSow(this.s).length) jobsToDo.push({ q: c.q, r: c.r, act: () => this.did(this.sim.sowHere(this.cropFor(c, cropsToSow(this.s))), 'sow') });
    }
    for (const b of this.s.built) {
      const c = this.map.get(b.q, b.r);
      if (waitingIn(c)?.qty >= 2) { const at = this.beside(c); if (at) jobsToDo.push({ q: at.q, r: at.r, act: () => this.did(this.sim.takeWaiting(c), 'eggs') }); }
      if (c?.feature?.item === 'coop' && c.feature.feed < 1 && this.have('grain') >= 3) { const at = this.beside(c); if (at) jobsToDo.push({ q: at.q, r: at.r, act: () => this.did(this.sim.feedHens(c, 3), 'hens') }); }
    }
    const at = this.nearest(jobsToDo);
    return at && at.d <= 14 ? { cost: at.d / 3, run: this.goThen(at, at.act) } : { cost: 0, run: null };
  }

  // ------------------------------------------------------------ the night

  bedtime() { return isNight(this.s) && dayOf(this.s).turnInDay >= 14; }
  sleepy() { return this.bedtime(); }
  night() {
    const { s } = this;
    if (!this.sim.canSleep().ok) {
      // Raiders about. Stand by the fire, or go and meet them.
      const close = raiders.abroad(s).map(u => ({ u, d: distance(u.q, u.r, this.p.q, this.p.r) })).sort((a, b) => a.d - b.d)[0];
      if (close && this.strength() >= raiders.abroad(s).length * 1.1 && close.d <= 7) { this.bold = true; const at = this.beside(close.u); if (at && at.d > 0) this.go(at); else this.sim.wait(1); this.bold = false; }
      else this.sim.wait(1);
      return;
    }
    const spot = this.bed();
    if (spot && (spot.q !== this.p.q || spot.r !== this.p.r) && spot.d <= 12) {
      this.goingToBed = true;
      const bt = this.bedtime; this.bedtime = () => false;
      this.go(spot);
      this.bedtime = bt;
      this.goingToBed = false;
      if (s.fight) return;
    }
    const ctx = this.sim.canSleep().ctx;
    if (!ctx.warm && this.have('branch') >= 3 && countItem(s, 'flint')) { const c = this.sim.sites('campfire').filter(x => x.q !== this.p.q || x.r !== this.p.r)[0]; if (c) { this.sim.build('campfire', c); this.mark('first fire'); } }
    this.cookWhatICan();
    if (s.fight) return;
    this.makeRoom();
    // Wood on the hearth for the night.
    for (const c of [this.map.get(this.p.q, this.p.r), ...neighbors(this.p.q, this.p.r).map(n => this.map.get(n.q, n.r))]) if (['hearth', 'brick_furnace'].includes(c?.feature?.item) && fuelLeft(s, c) < 14) this.sim.feedFire(c);
    if (this.sim.canSleep().ok) this.sim.sleepThrough(); else this.sim.wait(1);
  }
  bed() {
    const out = [];
    for (const h of homes(this.s)) { const at = this.beside(h, h.item !== 'cave'); if (at) out.push({ ...at, d: at.d - 6 }); }
    if (this.style === 'village' && this.s.gold >= 4) for (const c of this.villages(true)) { const at = this.beside(c, false); if (at) out.push(at); }
    for (const b of this.s.built.filter(x => ['campfire', 'hearth', 'brick_furnace'].includes(x.item))) { const at = this.beside(b, false); if (at) out.push({ ...at, d: at.d - 2 }); }
    out.sort((a, b) => a.d - b.d);
    return out[0] ? { ...out[0], d: Math.max(0, out[0].d), far: this.far(out[0]) } : null;
  }
  cookWhatICan() {
    for (const id of ['stew', 'bread', 'cake', 'cook_meat', 'cook_fish']) {
      let n = 0;
      while (!this.s.fight && n++ < 6 && this.sim.canCraft(id).ok) { if (id === 'cook_meat' && this.have('meat') <= 0) break; if (!this.sim.craft(id).ok) break; this.mark(id === 'stew' ? 'stew' : 'cooked'); }
    }
    if (this.sim.canCraft('salve').ok && this.have('salve') < 3) this.sim.craft('salve');
  }

  // ---------------------------------------------------------------- strength

  strength() {
    const { s } = this;
    const w = weaponsCarried(s);
    const has = id => w.includes(id);
    let n = 1;
    if (has('staff') || has('bone_knife')) n = 1.6;
    if (has('stone_axe') || has('stone_hammer') || has('pickaxe')) n = 2.2;
    if (has('spear')) n = 2.8;
    if (has('iron_axe') || has('iron_hammer')) n = 3.4;
    if (has('sword')) n = 4.2;
    if (has('bow') || has('yew_bow')) n += 1;
    if (s.worn.body === 'hide_armor') n += 0.8;
    if (s.worn.body === 'iron_mail') n += 2;
    if (s.worn.offhand) n += 0.6;
    n += countItem(s, 'salve') * 0.4 + (countItem(s, 'dog') ? 0.7 : 0) + raiders.hostiles(s).length * 0;
    n += (s.units.filter(u => u.faction === 'ally').length) * 0.8;
    return n * Math.min(1.2, s.hp / 11);
  }

  // -------------------------------------------------------------- crossing

  crossed() { return this.camps().some(c => this.farBold(c) < INF); }
  farBold(c) { this.bold = true; const at = this.beside(c, false); this.bold = false; this.fieldKey = null; return at?.d ?? INF; }
  camps() { return raiders.campsLeft(this.map); }

  cross() {
    const plans = [];
    const bridge = this.seenPlace('old_bridge');
    if (bridge) plans.push(this.mendPlan(bridge));
    if (this.style === 'village') {
      const f = this.villages(true).find(c => eco.ferryPrice(c));
      if (f && this.s.gold >= 6) { const at = this.beside(f, false); if (at) plans.push({ cost: at.d / 3 + 5, run: this.goThen(at, () => { const r = this.sim.takeFerry(); if (r.ok) this.mark('crossed'); return this.did(r, 'ferry'); }) }); }
      const b = this.villages(true).find(c => eco.hireOffers(this.s, c).some(o => o.id === 'boat' && o.ok));
      if (b) { const at = this.beside(b, false); if (at) plans.push({ cost: at.d / 3 + 7, run: this.goThen(at, () => this.did(this.sim.hire(b, 'boat'), 'hire')) }); }
    }
    plans.push(this.get('boat', 1));
    if (this.lvl('woodcrafting') < 4) { const p = this.raise('woodcrafting', 4); plans.push({ cost: p.cost + 40, run: p.run }); }
    if (bridge && this.lvl('stoneworking') < 3 && (this.s.ways.hammer || countItem(this.s, 'iron_hammer'))) { const p = this.raise('stoneworking', 3); plans.push({ cost: p.cost + 25, run: p.run }); }
    return plans.filter(p => p && p.cost < INF).sort((a, b) => a.cost - b.cost)[0] || { cost: INF };
  }

  seenPlace(id) { return this.s.mind.places[id] ? this.seenCols().find(c => c.feature?.type === 'place' && c.feature.place === id) || null : null; }
  mendPlan(col) {
    if (!col || col.feature.done) return { cost: INF };
    const at = this.beside(col);
    if (!at) return { cost: INF };
    let best = { cost: INF };
    for (const w of places.placeWays(this.s, col)) {
      if (this.lvl(w.skill) < w.level) continue;
      let cost = at.d / 3 + 3;
      let run = null;
      for (const [id, n] of Object.entries(w.inputs)) { const p = this.get(id, n); if (p.cost >= INF) { cost = INF; break; } cost += p.cost; run ||= p.run; }
      if (cost < best.cost) best = { cost, run: run || this.goThen(at, () => { const r = this.sim.mendPlace(col, w.index); if (r.ok) this.mark(col.feature.place); return this.did(r, `mend:${col.feature.place}`); }) };
    }
    return best;
  }
  /** Old places within our means, and heights with something on them. */
  opportunities() {
    const plans = [];
    for (const id of ['old_mine', 'cold_forge', 'old_tower']) {
      const p = this.mendPlan(this.seenPlace(id));
      if (p.cost < 45) plans.push(p);
    }
    for (const id of ['standing_stones', 'lost_garden']) {
      const col = this.seenPlace(id);
      if (!col || col.feature.done) continue;
      const d = this.far(col);
      if (d < INF) plans.push({ cost: d / 3, run: this.goThen(col, () => { const r = this.sim.enterPlace(col); if (r.ok) this.mark(id); return this.did(r, id); }) });
      else if (id === 'standing_stones') { const l = this.climb(col); if (l.cost < 40) plans.push(l); }
    }
    return plans.sort((a, b) => a.cost - b.cost)[0] || { cost: 0, run: null };
  }
  /** A ladder up to there. */
  climb(col) {
    const reach = ladderReach(this.s);
    if (!reach) return { cost: INF };
    // The nearest foot of that same height.
    const top = [col];
    const seen = new Set([K(col.q, col.r)]);
    for (const c of top) for (const n of neighbors(c.q, c.r)) { const o = this.map.get(n.q, n.r); if (o && !seen.has(K(n.q, n.r)) && Math.abs(o.h - c.h) <= 1 && top.length < 40) { seen.add(K(n.q, n.r)); top.push(o); } }
    let best = null;
    for (const t of top) for (const n of neighbors(t.q, t.r)) {
      const f = this.map.get(n.q, n.r);
      if (!f || seen.has(K(n.q, n.r)) || isWater(f.terrain)) continue;
      const rise = t.h - f.h;
      const d = this.far(f);
      if (rise < 2 || rise > reach || d >= INF) continue;
      const score = d / 3 + rise * 2;
      if (!best || score < best.score) best = { score, foot: f, top: t, rise };
    }
    if (!best) return { cost: INF };
    return this.putUp('ladder', 0, [], { extra: { plank: best.rise }, stand: { q: best.foot.q, r: best.foot.r }, at: { q: best.top.q, r: best.top.r } });
  }

  // ------------------------------------------------------------------- war

  war() {
    const camps = this.camps().map(c => ({ c, n: raiders.guardsAt(this.s, c), d: this.farBold(c), boss: c.feature.boss })).filter(x => x.d < INF);
    if (!camps.length) return this.cross();
    const ordered = camps.sort((a, b) => (a.boss ? 60 : 0) + a.n * 6 + a.d - ((b.boss ? 60 : 0) + b.n * 6 + b.d));
    const t = ordered[0];
    this.mark('crossed');
    const need = t.boss ? 6.8 : 1.2 + t.n * 0.75;
    if (this.strength() < need) return { cost: INF, weak: true };
    if (this.s.hp < maxHp(this.s) * 0.85) {
      // Hurt: a salve, or sleep. Close to them already, sit tight until it is dark; otherwise there is plenty to be getting on with.
      if (this.have('salve')) return { cost: 1, run: () => this.sim.useSalve().ok };
      return t.d < 14 ? { cost: 1, run: () => { this.layLow(); return true; } } : { cost: INF };
    }
    return { cost: t.d / 3, run: () => {
      this.bold = true;
      const at = this.beside(t.c, false);
      const bt = this.bedtime; this.bedtime = () => false;
      if (at && !this.s.fight) this.go(at);
      this.bedtime = bt;
      this.bold = false;
      const c = this.sim.campHere();
      if (c && !this.s.fight) { this.sim.burn(c); this.mark(`camp ${this.s.stats.campsBurned}`); }
      else if (!this.s.fight && at && at.d === 0) this.sim.wait(1);
      return true;
    } };
  }
  /** Badly hurt by day, with no salve: keep near a bed until it is dark enough to sleep. */
  layLow() {
    const h = this.bed();
    if (h && h.far > 0 && h.far < 12) return this.go(h);
    return this.sim.wait(1);
  }

  // --------------------------------------------------------------- wanting

  /** What it wants, in order. The first one it has not got and can see a way to. */
  wants() {
    const { s } = this;
    const tool = this.style === 'village';
    const fed = foodValue(s);
    const L = [];
    const add = (name, plan) => L.push({ name, plan });
    const homeless = !homes(s).length;
    if (fed < 7) add('eat', () => this.food());
    add('farm', () => this.farmRound());
    if (this.day <= 2 && (this.have('branch') < 3 || !countItem(s, 'flint'))) { add('branches', () => this.get('branch', 3)); add('flint', () => this.get('flint', 1)); }
    if (tool) add('trust', () => this.befriend(1));
    if (insightsFree(s) && this.nextWay()) add('insight', () => this.learn(this.nextWay()));
    add('home1', () => this.raise('homesteading', 1));
    if (!s.worn.pack) add('basket', () => this.lvl('woodcrafting') >= 1 ? this.get('basket', 1) : this.raise('woodcrafting', 1));
    if (!weaponsCarried(s).length && this.lvl('woodcrafting') >= 1) add('staff', () => this.get('staff', 1));
    if (fieldsOf(this.map, s).length < 2 && this.lvl('homesteading') >= 1) add('field', () => this.sowField());
    if (tool) add('trust2', () => this.befriend(Math.min(4, 1 + Math.floor(this.day / 3))));
    add('way1', () => this.learn(this.wayOrder[0]));
    for (const w of this.wayOrder) { const t = { axe: 'stone_axe', hammer: 'stone_hammer', knife: 'bone_knife' }[w]; if (s.ways[w] && !s.stats.made?.[t]) add(w, () => this.get(t, 1)); }
    if (fed < 16) add('eat more', () => this.food());
    if (this.lvl('woodcrafting') >= 1 && s.ways.knife) add('spear', () => this.get('spear', 1));
    if (tool && this.s.gold < 24 && this.villages(true).some(c => jobs.canWork(s, c).ok)) add('work', () => this.earn());
    if (homeless) add('roof', () => this.roof());
    if (this.have('ingot') >= 1 || this.have('ore') >= 3) add('iron', () => this.iron());
    add('stock', () => this.opportunities());
    if (fieldsOf(this.map, s).length < 4 && !homeless) add('fields', () => this.sowField());
    if (!s.built.some(b => ['hearth', 'brick_furnace'].includes(b.item))) add('hearth', () => this.hearth());
    if (tool) for (const id of ['shield', 'yew_bow', 'hen']) if (!countItem(s, id) && !(id === 'hen' && s.built.some(b => b.item === 'coop'))) add(`buy ${id}`, () => { const p = this.buy(id, 1); return p.cost < 60 ? p : null; });
    if (this.lvl('homesteading') >= 2 && this.have('hen') >= 2) add('coop', () => this.putUp('coop'));
    if (s.ways.knife) { if (this.lvl('homesteading') >= 2) add('boots', () => s.worn.feet ? null : this.get('boots', 1)); if (this.lvl('homesteading') >= 3) add('hide armour', () => s.worn.body ? null : this.get('hide_armor', 1)); }
    if (this.lvl('woodcrafting') >= 3) { add('bow', () => countItem(s, 'yew_bow') ? null : this.get('bow', 1)); add('shield', () => s.worn.offhand ? null : this.get('shield', 1)); }
    add('salves', () => this.lvl('mind') >= 2 ? this.get('salve', 2) : this.explore());
    add('war', () => this.war());
    add('iron', () => this.iron());
    add('skills', () => this.grow());
    add('explore', () => this.explore());
    return L;
  }

  food() {
    const plans = [];
    for (const id of ['berries', 'grain', 'beans', 'fish', 'meat']) { const p = this.get(id, this.have(id) + 3); if (p.cost < INF) plans.push({ ...p, cost: p.cost / (id === 'meat' ? 2 : 1) }); }
    // Raw meat in the pack and a fire not far off.
    if (this.have('meat') + this.have('fish') >= 3) { const f = this.station('campfire', 0, []); if (f.cost < 8) plans.push({ cost: f.cost, run: f.run || (() => { this.cookWhatICan(); return true; }) }); }
    if (this.lvl('homesteading') >= 2 && this.have('grain') >= 6) { const f = this.station('hearth', 0, []); if (f.cost < 10) plans.push({ cost: f.cost / 3, run: f.run || (() => { this.cookWhatICan(); return true; }) }); }
    if (this.style === 'village' && this.s.gold >= 8) plans.push(this.buy('bread', 2));
    return plans.sort((a, b) => a.cost - b.cost)[0] || this.explore();
  }
  roof() {
    const plans = [];
    if (this.lvl('homesteading') >= 2) plans.push(this.putUp('hut', 0, [], { best: c => this.homeWorth(c) }));
    if (this.lvl('homesteading') >= 1 && (this.s.ways.knife || countItem(this.s, 'bone_knife'))) {
      const t = this.get('tent', 1);
      plans.push(t.run ? t : { cost: 1, run: () => { const c = this.sim.near(1, x => TERRAIN[x.terrain]?.walk && !x.feature && x.terrain !== 'path').find(x => this.sim.pitchTent(x).ok); if (c) this.mark('tent'); return this.did({ ok: !!c }, 'tent'); } });
    }
    const cave = this.seenPlace('bear_cave');
    if (cave && !cave.feature.done && this.strength() > 2.5) { const at = this.beside(cave); if (at) plans.push({ cost: at.d / 3 + 6, run: () => { this.go(at); if (!this.s.fight) { const b = this.s.animals.find(a => a.kind === 'bear'); if (b) { const u = this.sim.unaware()[0]; if (u) this.sim.surprise(u.id, u.how); else this.sim.wait(1); } } return true; } }); }
    if (this.lvl('homesteading') < 2) { const p = this.raise('homesteading', 2); plans.push({ cost: p.cost + 25, run: p.run }); }
    return plans.filter(p => p.cost < INF).sort((a, b) => a.cost - b.cost)[0] || { cost: INF };
  }
  homeWorth(c) { let n = 0; for (const x of this.sim.near(3, () => true)) if (distance(x.q, x.r, c.q, c.r) <= 2) n += soilOf(this.map, x) >= 2 ? 1 : 0; return n; }
  hearth() {
    const near = homes(this.s)[0] || null;
    const plans = [];
    // One of mine gone cold wants wood, not a second hearth beside it.
    for (const c of [...this.map].filter(x => ['hearth', 'brick_furnace'].includes(x.feature?.item) && x.feature.cold)) {
      const at = this.beside(c, false), wood = this.have('log') ? { cost: 0 } : this.have('branch') >= 2 ? { cost: 0 } : this.get('branch', 2);
      if (at && wood.cost < INF) plans.push({ cost: at.d / 3 + wood.cost, run: () => (wood.run ? wood.run() : this.go(at) && this.sim.feedFire(c).ok) });
    }
    if (this.lvl('homesteading') >= 2) plans.push(this.putUp('hearth', 0, [], near && !this.tries['site:hearth'] ? { near } : {}));
    if (this.lvl('stoneworking') >= 2) plans.push(this.putUp('stone_hearth', 0, [], near && !this.tries['site:stone_hearth'] ? { near } : {}));
    if (!plans.some(p => p.cost < INF)) { const p = this.lvl('homesteading') < 2 ? this.raise('homesteading', 2) : this.lvl('forging') < 1 ? this.raise('forging', 1) : { cost: INF }; plans.push({ cost: p.cost + 15, run: p.run }); }
    return plans.filter(p => p.cost < INF).sort((a, b) => a.cost - b.cost)[0] || { cost: INF };
  }

  /** Iron: a furnace, tongs, ore, and what to make first. */
  iron() {
    const { s } = this;
    const plans = [];
    const next = ['iron_hammer', 'iron_axe', 'iron_tongs', 'pickaxe', 'sword', 'iron_mail'].find(id => !countItem(s, id));
    if (!next) return { cost: 0, run: null };
    const furnace = s.built.some(b => ['brick_furnace', 'stone_furnace'].includes(b.item)) || (this.style === 'village' && this.villages(true).some(c => c.feature.kind === 'smiths'));
    if (!furnace) {
      if (this.lvl('stoneworking') >= 2) plans.push(this.putUp('stone_furnace'));
      if (this.lvl('homesteading') >= 3 && this.lvl('forging') >= 1) plans.push(this.putUp('brick_furnace'));
      const f = this.mendPlan(this.seenPlace('cold_forge'));
      plans.push(f);
      if (!plans.some(p => p.cost < INF)) {
        const p = s.ways.hammer ? this.raise('stoneworking', 2) : this.lvl('forging') < 1 ? this.raise('forging', 1) : this.raise('homesteading', 3);
        plans.push({ cost: p.cost + 30, run: p.run });
      }
    } else {
      const p = this.get(next, 1);
      if (p.cost < INF) plans.push(p);
      else {
        const lv = RECIPES[next].level;
        if (this.have('ingot') < 2) { const o = this.get('ingot', 1); if (o.cost < INF) plans.push(o); }
        if (this.lvl('forging') < lv) { const r = this.raise('forging', lv); plans.push({ cost: r.cost + 10, run: r.run }); }
        if (!this.seenCols().some(c => nearbyOre(this.map, c)) && this.lvl('mind') < 3) { const e = this.explore(); plans.push({ cost: 20, run: e.run }); }
        const mine = this.mendPlan(this.seenPlace('old_mine'));
        plans.push(mine);
        plans.push(this.crack());
      }
    }
    // Reading the rock.
    if (this.lvl('mind') >= 3 && !this.seenCols().some(c => nearbyOre(this.map, c))) {
      const at = this.nearest(this.seenCols().filter(c => ['stony', 'steppes'].includes(c.terrain) && !(this.s.mind.prospected || {})[K(c.q, c.r)]
        && !Object.keys(this.s.mind.prospected || {}).some(k => { const [q, r] = k.split(',').map(Number); return distance(q, r, c.q, c.r) < 5; })));
      if (at) plans.push({ cost: at.d / 3 + 2, run: this.goThen(at, () => { const r = this.sim.prospect(); if (r.found?.length) this.mark('vein'); return this.did(r, 'prospect'); }) });
    }
    return plans.filter(p => p?.run && p.cost < INF).sort((a, b) => a.cost - b.cost)[0] || { cost: INF };
  }
  /** Fire against the rock: at a vein if one is known, else at any cliff. */
  crack() {
    if (this.lvl('homesteading') < 2 || this.lvl('mind') < 2) return { cost: INF };
    const veins = this.seenCols().filter(c => c.feature?.type === 'ore' && c.feature.known);
    const at = this.nearest(veins.flatMap(v => neighbors(v.q, v.r)).map(n => this.map.get(n.q, n.r)).filter(c => c && !isWater(c.terrain) && !c.feature && TERRAIN[c.terrain].walk));
    if (!at) return { cost: INF };
    const b = this.get('branch', 3);
    if (b.run) return { cost: b.cost + 10, run: b.run };
    const beside = this.beside(at);
    return { cost: at.d / 3 + 8, run: this.goThen(beside, () => this.did(this.sim.build('campfire', at), 'crack')) };
  }

  /** With nothing better to do, get better: whatever is nearest its next useful level. */
  grow() {
    const goal = [['homesteading', 2], ['woodcrafting', 3], ['forging', 1], ['homesteading', 3], ['stoneworking', 2], ['forging', 3], ['woodcrafting', 4], ['stoneworking', 3], ['forging', 4], ['homesteading', 4], ['woodcrafting', 5]];
    let best = { cost: INF };
    let n = 0;
    for (const [k, l] of goal) {
      if (this.lvl(k) >= l || n >= 3) continue;
      n++;
      const p = this.raise(k, l);
      if (p.run && p.cost < best.cost) best = p;
    }
    return best;
  }

  // ------------------------------------------------------------------ a move

  move() {
    const { sim, s } = this;
    sim.drain();
    if (s.fight) { fightBeat(sim, this.skill); return; }
    this.lookAround();
    const t = dayOf(s).turnInDay;
    if (this.bedtime()) { this.night(); return; }
    // Dusk: head for a bed, with a fire's worth of wood.
    if (t >= 12 && t < 14) { this.doing = 'dusk'; const b = this.bed(); if (b && b.d > 3 && b.d < 16) { this.go(b); return; } if (!b && this.have('branch') < 3) { const p = this.get('branch', 3); if (p.run && p.cost < 10) { p.run(); return; } } if (t >= 13) { this.night(); return; } }
    if (s.hp <= maxHp(s) * 0.45 && this.have('salve')) this.sim.useSalve();
    if (s.hp <= 3 && foodValue(s) > 4) { this.doing = 'laying low'; this.layLow(); return; }
    // Low, with little in the pack: sit down for a turn rather than eat the last of it.
    if (s.energy <= maxEnergy(s) * 0.4 && foodValue(s) < 6) { this.doing = 'resting'; this.mark('rested'); (this.rests = (this.rests || 0) + 1); sim.wait(1); return; }
    this.pick();
    if (s.fight) return;
    if (freeSlots(s) < 2) this.makeRoom();
    this.wearBest();
    // At a fire with something to cook: cook it.
    if (this.canCook() && ['cook_meat', 'cook_fish', 'bread', 'stew'].some(id => this.sim.canCraft(id).ok)) { this.cookWhatICan(); return; }
    // Worn out: what is eaten a bite at a time will not keep up with an axe. Cook, walk, or sit.
    if (s.energy < 4 && !s.fight) { const r = this.recover(); if (r) return; }
    // Cut off, with nothing to do on this side: go home the hard way.
    if (this.sim.wayBack() && s.hp > 5 && (this.explore().cost >= INF || foodValue(s) < 6 || this.strength() < 4)) { this.doing = 'way back'; if (this.sim.ferry()?.back) this.sim.takeFerry(); else { this.sim.takeWayBack(); this.mark('way back'); } return; }
    const beat0 = worldClock(s) + s.turnProgress;
    const list = this.wants();
    for (const { name, plan } of list) {
      if (this.sour?.[name] > worldClock(s)) continue;
      const w = plan();
      if (!w || w.cost >= INF || !w.run) continue;
      w.name = name;
      this.doing = w.name;
      const res = w.run();
      const moved = worldClock(s) + s.turnProgress !== beat0 || s.fight;
      if (res === false || !moved) { (this.sour ||= {})[w.name] = worldClock(s) + 6; if (moved) return; continue; }
      return;
    }
    this.doing = 'idle';
    sim.wait(1);
  }
  recover() {
    const { s } = this;
    this.doing = 'worn out';
    if (this.canCook()) { const f = this.station(s.built.some(b => ['hearth', 'brick_furnace'].includes(b.item)) && this.have('grain') >= 3 ? 'hearth' : 'campfire', 0, []); if (f.cost < 8) { if (f.run) f.run(); else this.cookWhatICan(); return true; } }
    if (this.farmRound().run && this.farmRound().cost < 3) return false;
    const x = this.explore();
    if (x.run && x.cost < 8 && this.lvl('mind') < 5) { x.run(); return true; }
    this.sim.wait(1);
    return true;
  }
  canCook() { return this.have('meat') + this.have('fish') > 0 || (this.lvl('homesteading') >= 2 && this.have('grain') >= 3 && this.s.built.some(b => ['hearth', 'brick_furnace'].includes(b.item))); }
  /** Put by at home what is not wanted today; anywhere else, leave the surplus lying. */
  makeRoom(want = 2, mine = new Set()) {
    const { s } = this;
    const home = this.larders().find(c => distance(c.q, c.r, this.p.q, this.p.r) <= 1);
    const iron = id => this.have(id) > 0;
    // Nobody without a basket throws reeds away.
    const bare = !s.worn.pack;
    if (bare) for (const id of ['reed', 'cord']) mine = new Set([...mine, id]);
    const most = {
      reed: 4, branch: 8, stone: 6, clay: 6, flint: 2, berries: 10, cord: 4, herb: 4, grain: 14, beans: 6, log: 5, fish: 3, meat: 3, honey: 2, hide: 4, pumpkin: 2, meal: 8, bread: 8, bone: this.lvl('homesteading') >= 3 ? 3 : 2, axe_head: iron('iron_axe') ? 0 : 1, whetstone: 1,
      stone_axe: iron('iron_axe') ? 0 : 2, stone_hammer: iron('iron_hammer') ? 0 : 1, bone_knife: 1, staff: iron('spear') || iron('bow') ? 0 : 1, wood_tongs: iron('iron_tongs') ? 0 : 1,
      basket: 0, fishing_rod: 1, egg: 6, pot: 1, iron_tongs: 1, iron_hammer: 1, iron_axe: 1, pickaxe: 1, spear: 1, bow: iron('yew_bow') ? 0 : 1, saw: 1, brick: 8, block: 6, plank: 6, salve: 4, cake: 2, ore: 6, ingot: 6,
    };
    const shed = (id, keep) => {
      for (let i = s.inventory.findIndex(x => x?.id === id); i >= 0 && this.have(id) > keep; i = s.inventory.findIndex(x => x?.id === id)) {
        const r = takeFromPack(s, i, Math.min(s.inventory[i].qty, this.have(id) - keep));
        if (!r.ok) break;
        if (home) stashAdd(home, r.id, r.qty);
      }
    };
    for (const id in most) if (this.have(id) > most[id] && !mine.has(id)) shed(id, most[id]);
    // Still full: whole kinds of thing. At home, all that is not for today; abroad, what can be had anywhere.
    const rest = home ? ['bone', 'axe_head', 'reed', 'clay', 'brick', 'block', 'plank', 'hide', 'ore', 'ingot', 'herb', 'log', 'saw', 'fishing_rod', 'pot', 'honey', 'beans', 'cord', 'stone'] : ['axe_head', 'fishing_rod', 'bone', 'reed', 'fish', 'pumpkin', 'beans', 'honey', 'berries', 'flint', 'clay', 'pot', 'brick', 'herb', 'ore', 'plank', 'block', 'hide', 'salve'];
    for (const id of rest) { if (freeSlots(s) >= (home ? 7 : want)) break; if (this.have(id) && !mine.has(id)) shed(id, 0); }
  }
  wearBest() {
    const { s } = this;
    // It has ladders to climb and a river to cross, and no head for where it left things: a cart is no use to it.
    if (countItem(s, 'cart') && !s.fight) this.sim.leaveCart();
    for (const [slot, order] of [['body', ['iron_mail', 'hide_armor']], ['feet', ['boots']], ['pack', ['basket']], ['offhand', ['shield']]]) {
      const best = order.find(id => countItem(s, id));
      if (best && s.worn[slot] !== best) { const i = s.inventory.findIndex(x => x?.id === best); if (i >= 0) equipFromPack(s, i); }
    }
    if (countItem(s, 'staff') && s.worn.hand !== 'staff' && !s.fight) wield(s, 'staff');
  }

  /** Play until it is won, or the days run out. */
  play({ days = 45, trace = null } = {}) {
    let stuck = 0;
    let last = -1;
    let moves = 0;
    while (!this.s.won && this.day <= days && moves++ < 60000) {
      const before = `${worldClock(this.s)}:${this.s.turnProgress}:${this.s.fight?.beat}`;
      const t0 = worldClock(this.s) + this.s.turnProgress;
      const night = this.bedtime();
      const fought = !!this.s.fight;
      this.doing = '';
      this.move();
      const what = fought ? 'fight' : night ? 'night' : this.doing || 'rest';
      (this.spent ||= {})[what] = (this.spent[what] || 0) + worldClock(this.s) + this.s.turnProgress - t0;
      this.watch();
      if (trace) trace(this);
      const after = `${worldClock(this.s)}:${this.s.turnProgress}:${this.s.fight?.beat}`;
      stuck = before === after ? stuck + 1 : 0;
      if (stuck > 5) { this.sim.wait(1); stuck = 0; this.stalls = (this.stalls || 0) + 1; }
      last = moves;
    }
    this.moves = last;
    if (this.s.won) this.mark('won');
    if (this.s.stats.robbed) this.mark('robbed');
    return this.report();
  }
  watch() {
    const { s } = this;
    for (const b of s.built) { if (b.item === 'campfire') this.mark('first fire'); if (['hut', 'tent_set', 'cave', 'house'].includes(b.item)) this.mark('home'); if (['stone_furnace', 'brick_furnace'].includes(b.item)) this.mark('furnace'); if (b.item === 'field') this.mark('field'); if (b.item === 'house') this.mark('house'); if (b.item === 'ladder') this.mark('ladder'); if (b.item === 'coop') this.mark('coop'); }
    for (const id of ['stone_axe', 'stone_hammer', 'bone_knife']) if (countItem(s, id)) this.mark('first tool');
    if (s.stats.made?.ingot) this.mark('ingot');
    if (countItem(s, 'iron_hammer') || countItem(s, 'iron_axe') || countItem(s, 'sword')) this.mark('iron');
    if (countItem(s, 'dog')) this.mark('dog');
    for (const [k, v] of Object.entries(s.skills)) for (let l = 1; l <= v.level; l++) this.mark(`${k} ${l}`);
  }
  report() {
    const { s } = this;
    return {
      won: s.won, day: this.day, deaths: s.stats.deaths, kills: s.stats.kills, camps: s.stats.campsBurned, stalls: this.stalls || 0, moves: this.moves,
      gold: s.gold, shifts: this.shifts || 0, skills: Object.fromEntries(Object.entries(s.skills).map(([k, v]) => [k, v.level])),
      ways: Object.keys(s.ways), marks: this.milestones, made: { ...(s.stats.made || {}) }, built: s.built.map(b => b.item), works: s.works, spent: this.spent, doing: this.doing, lastFail: this.lastFail,
    };
  }
}
void moonOf; void isLitFire; void lookDepth;
