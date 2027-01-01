// animals.js
// What else lives here. Each kind wants a different approach, and a different
// answer when it comes to you:
//
//   rabbit   everywhere there is grass (nodes.js): a snare, or a bow
//   deer     at the wood's edge. It bolts if you come over open ground; come at it
//            through the trees, or shoot. The one that gives hides by the armful.
//   boar     deep in the woods by day, in your fields by night. A fence, a fire, a
//            dog or somebody at home keeps it off.
//   dogs     the woods at night, and your hens. They keep off from fire. With
//            Mind 2 you can feed one, and it may follow you home.
//   bear     one, in its cave. Fight it, or light a fire at the mouth and wait.
//
// They go by turns like everyone else; when one of them comes for you it is a
// fight (fight.js), except deer, which only ever leave.

import { neighbors, distance } from '../world/hexgrid.js';
import { isWater } from '../world/tileset.js';
import { canStep, findPath } from '../world/pathfinding.js';
import { isNight, worldClock, dayOf } from './state.js';
import { KINDS, newId, alive, occupied, moved } from './raiders.js';
import { destroyStructure } from './build.js';
import { fieldsOf, guarded } from './farm.js';
import { CROPS } from '../../data/game_data.js';
import { isLitFire, fireWithin } from './fires.js';
import { finishPlace } from './places.js';

const WOODS = new Set(['oak_wood', 'pine_wood', 'forest_floor', 'pine_floor']);
const wooded = col => !!col && WOODS.has(col.terrain);
const dry = col => !!col && !isWater(col.terrain);
const key = (q, r) => `${q},${r}`;

export function makeAnimal(state, kind, at, extra = {}) {
  const k = KINDS[kind];
  const a = { id: newId(state), kind, faction: 'beast', q: at.q, r: at.r, hp: k.hp, maxHp: k.hp, facing: 1, mode: 'roam', ...extra };
  (state.animals ||= []).push(a);
  return a;
}

const DEER = 6;
const BOAR = 3;

/** Who lives in this world when you arrive in it. */
export function populate(map, state, rng) {
  state.animals = [];
  const cells = rng.shuffle([...map]);
  const far = (c, n) => !map.spawn || distance(c.q, c.r, map.spawn.q, map.spawn.r) >= n;
  const put = (kind, n, test) => {
    for (const c of cells) {
      if (n <= 0) break;
      if (!test(c) || state.animals.some(a => a.kind === kind && distance(a.q, a.r, c.q, c.r) < 6)) continue;
      makeAnimal(state, kind, c, { home: { q: c.q, r: c.r } });
      n--;
    }
  };
  put('deer', DEER, c => isEdge(map, c) && far(c, 4));
  put('boar', BOAR, c => wooded(c) && neighbors(c.q, c.r).filter(n => wooded(map.get(n.q, n.r))).length >= 5 && far(c, 7));
  for (const c of cells) if (c.feature?.type === 'place' && c.feature.place === 'bear_cave') {
    const at = neighbors(c.q, c.r).map(n => map.get(n.q, n.r)).find(n => dry(n) && Math.abs(n.h - c.h) <= 1) || c;
    makeAnimal(state, 'bear', at, { mode: 'den', home: { q: c.q, r: c.r } });
  }
}
const isEdge = (map, c) => dry(c) && !c.feature?.wall && c.terrain !== 'path' && neighbors(c.q, c.r).some(n => wooded(map.get(n.q, n.r)))
  && neighbors(c.q, c.r).some(n => ['meadow', 'grass', 'steppes'].includes(map.get(n.q, n.r)?.terrain));

const walkTo = (map, a, goal, n, state) => {
  const path = findPath(map, a, goal, { raider: true, limit: 1500 });
  const out = [];
  const taken = occupied(state);
  for (const c of (path || []).slice(1, n + 1)) {
    if (map.get(c.q, c.r)?.feature?.wall) break;
    if (!taken.has(key(c.q, c.r))) { a.facing = c.q >= a.q ? 1 : -1; a.q = c.q; a.r = c.r; out.push({ q: c.q, r: c.r }); }
    else break;
  }
  return out;
};

const ambles = (map, a, rng, test) => {
  const opts = neighbors(a.q, a.r).filter(n => canStep(map, a, n) && test(map.get(n.q, n.r)) && !map.get(n.q, n.r).feature?.wall);
  if (!opts.length) return [];
  const c = opts[Math.floor(rng.next() * opts.length)];
  if (c.q !== a.q) a.facing = c.q > a.q ? 1 : -1;
  a.q = c.q; a.r = c.r;
  return [{ q: c.q, r: c.r }];
};

// ---------------------------------------------------------------- the deer

/** Is there cover where you stand? Then a deer will let you come. */
export const hiddenFrom = (map, at) => wooded(map.get(at.q, at.r)) && map.get(at.q, at.r)?.feature?.type === 'trees';

/** You moved: any deer that saw it is off. */
export function startle(world, state, player, events) {
  const { map } = world;
  for (const a of state.animals || []) {
    if (a.kind !== 'deer' || !alive(a)) continue;
    const d = distance(a.q, a.r, player.q, player.r);
    if (d > 2 || (d >= 1 && hiddenFrom(map, player))) continue;
    // Away, as far as it can get in one go.
    const path = [];
    for (let i = 0; i < 5; i++) {
      const next = neighbors(a.q, a.r).filter(n => canStep(map, a, n, { raider: true }) && dry(map.get(n.q, n.r)))
        .sort((x, y) => distance(y.q, y.r, player.q, player.r) - distance(x.q, x.r, player.q, player.r))[0];
      if (!next || distance(next.q, next.r, player.q, player.r) < distance(a.q, a.r, player.q, player.r)) break;
      if (next.q !== a.q) a.facing = next.q > a.q ? 1 : -1;
      a.q = next.q; a.r = next.r;
      path.push({ q: next.q, r: next.r });
    }
    moved(events, a, path);
    if (path.length) events.push({ type: 'bolted', id: a.id });
  }
}

export const deerNear = (state, at, n) => (state.animals || []).filter(a => a.kind === 'deer' && alive(a) && distance(a.q, a.r, at.q, at.r) <= n);

// ------------------------------------------------------------- each turn

/** A turn of the wild things that are not at your throat. */
export function stepAnimals(world, state, player, events, rng, { stop = () => false, sleeping = false, mine = () => true, rounds = true } = {}) {
  const { map } = world;
  const night = isNight(state);
  const turnInDay = dayOf(state).turnInDay;
  if (rounds && turnInDay === 13) nightVisitors(map, state, events, rng);
  if (night && !sleeping) prowlers(map, state, player, events, rng);

  for (const a of [...state.animals]) {
    if (!alive(a) || a.engaged || !mine(a)) continue;
    if (a.kind === 'deer') { if (rng.next() < 0.35) moved(events, a, ambles(map, a, rng, c => isEdge(map, c) || wooded(c))); continue; }
    if (a.kind === 'bear') { smokeOut(world, state, a, events); continue; }
    if (a.leaving || (!night && a.kind === 'wild_dog')) { a.hp = 0; a.gone = true; continue; }
    if (a.target) { toTheFarm(world, state, a, events, rng, stop); continue; }
    if (a.kind === 'boar') {
      if (rng.next() < 0.3) moved(events, a, ambles(map, a, rng, wooded));
      continue;
    }
    // Wild dogs come on, but not to a fire.
    const d = distance(a.q, a.r, player.q, player.r);
    if (sleeping || stop(a) || d > 12) continue;
    if (fireWithin(map, state, player, 2)) { if (d <= 3) moved(events, a, ambles(map, a, rng, c => dry(c) && distance(c.q, c.r, player.q, player.r) > 3)); a.wary = (a.wary || 0) + 1; if (a.wary > 5) a.leaving = true; continue; }
    moved(events, a, walkTo(map, a, player, 4, state).slice(0, 4));
  }
  state.animals = state.animals.filter(alive);
  // The woods fill up again, slowly.
  if (rounds && turnInDay === 0) {
    for (const [kind, most] of [['deer', DEER], ['boar', BOAR]]) {
      if (state.animals.filter(a => a.kind === kind).length >= most || rng.next() > 0.5) continue;
      const cells = [...map].filter(c => (kind === 'deer' ? isEdge(map, c) : wooded(c)) && dry(c) && distance(c.q, c.r, player.q, player.r) > 10);
      if (cells.length) { const c = cells[Math.floor(rng.next() * cells.length)]; makeAnimal(state, kind, c, { home: { q: c.q, r: c.r } }); }
    }
  }
}

/** At dusk it is settled who will come to the farm tonight. */
function nightVisitors(map, state, events, rng) {
  const crops = fieldsOf(map, state).filter(c => c.feature.crop);
  if (crops.length) {
    const lure = crops.reduce((n, c) => n + (CROPS[c.feature.crop].lure ? 0.14 : 0.04), 0.06);
    if (rng.next() < Math.min(0.6, lure)) comeFor(map, state, 'boar', crops[Math.floor(rng.next() * crops.length)], rng, events);
  }
  const coops = state.built.filter(b => b.item === 'coop').map(b => map.get(b.q, b.r)).filter(Boolean);
  if (coops.length && rng.next() < 0.22) comeFor(map, state, 'wild_dog', coops[Math.floor(rng.next() * coops.length)], rng, events);
}

function comeFor(map, state, kind, target, rng, events) {
  const guard = guarded(map, state, target);
  const from = [...map].filter(c => wooded(c) && dry(c) && !c.feature?.wall && distance(c.q, c.r, target.q, target.r) >= 4 && distance(c.q, c.r, target.q, target.r) <= 8);
  if (!from.length) return;
  if (guard) { events.push({ type: 'keptOff', kind, by: guard, q: target.q, r: target.r }); return; }
  const at = from[Math.floor(rng.next() * from.length)];
  makeAnimal(state, kind, at, { target: { q: target.q, r: target.r }, until: worldClock(state) + 11 });
}

function toTheFarm(world, state, a, events, rng, stop) {
  const { map } = world;
  const t = map.get(a.target.q, a.target.r);
  const there = t?.feature && (a.kind === 'boar' ? t.feature.type === 'field' && t.feature.crop : t.feature.item === 'coop');
  if (!there || worldClock(state) > a.until) { a.target = null; a.leaving = true; return; }
  if (guarded(map, state, t)) { a.target = null; a.leaving = true; events.push({ type: 'keptOff', kind: a.kind, by: guarded(map, state, t), q: t.q, r: t.r }); return; }
  if (distance(a.q, a.r, t.q, t.r) > 1) { if (!stop(a)) moved(events, a, walkTo(map, a, t, 4, state)); return; }
  if (a.kind === 'boar') {
    t.feature.crop = null;
    t.feature.ripe = false;
    t.sprite = 'Tiles_FarmingBase';
    t.frame = 0;
    a.target = null;
    a.leaving = true;
    events.push({ type: 'rooted', q: t.q, r: t.r });
  } else {
    // Hens: two bad turns and there are none.
    t.feature.hp -= 2;
    events.push({ type: 'ransack', id: a.id, q: t.q, r: t.r });
    if (t.feature.hp <= 0) {
      destroyStructure(world, state, t);
      a.target = null;
      a.leaving = true;
      events.push({ type: 'destroyed', item: 'coop', q: t.q, r: t.r, loot: [], by: 'dogs' });
    }
  }
  void rng;
}

/** Out in the dark with no fire, near trees: something has noticed. */
function prowlers(map, state, player, events, rng) {
  if (state.fight || state.animals.some(a => a.kind === 'wild_dog')) return;
  if (state.dogsOn === dayOf(state).day) return;
  if (fireWithin(map, state, player, 4)) return;
  if ([...neighborhood(map, player, 1)].some(c => c.feature?.type === 'village' || c.feature?.home)) return;
  const trees = [...neighborhood(map, player, 6)].filter(c => wooded(c) && distance(c.q, c.r, player.q, player.r) >= 4);
  if (trees.length < 4 || rng.next() > 0.16) return;
  state.dogsOn = dayOf(state).day;
  const n = dayOf(state).day <= 3 ? 1 : 2;
  for (let i = 0; i < n; i++) makeAnimal(state, 'wild_dog', trees[Math.floor(rng.next() * trees.length)], {});
  events.push({ type: 'howl' });
}

function* neighborhood(map, at, n) {
  for (let q = at.q - n; q <= at.q + n; q++) for (let r = at.r - n - 1; r <= at.r + n + 1; r++) {
    const c = map.get(q, r);
    if (c && distance(q, r, at.q, at.r) <= n) yield c;
  }
}

/** Dogs at your bedside: called when a night outdoors goes wrong. */
export function ambush(map, state, player, rng) {
  const spots = neighbors(player.q, player.r).filter(n => dry(map.get(n.q, n.r)) && canStep(map, n, player, { raider: true }) && !occupied(state).has(key(n.q, n.r)));
  const n = Math.min(spots.length, dayOf(state).day <= 3 ? 1 : 2);
  const out = [];
  for (let i = 0; i < n; i++) out.push(makeAnimal(state, 'wild_dog', spots.splice(Math.floor(rng.next() * spots.length), 1)[0], {}));
  return out;
}

/** A fire at the mouth of the cave, and nothing for it but to wait. */
function smokeOut(world, state, bear, events) {
  const { map } = world;
  const cave = bear.home && map.get(bear.home.q, bear.home.r);
  if (cave?.feature?.place !== 'bear_cave' || cave.feature.done) return;
  const fire = neighbors(cave.q, cave.r).map(n => map.get(n.q, n.r)).find(c => isLitFire(state, c));
  bear.smoke = fire ? (bear.smoke || 0) + 1 : 0;
  if (bear.smoke < 3) return;
  bear.hp = 0;
  bear.gone = true;
  events.push({ type: 'smokedOut', q: cave.q, r: cave.r, place: finishPlace(world, state, cave) });
}
