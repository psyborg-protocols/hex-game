// playtest.js
// Pieces for the map editor, and the game a play test starts from.
//
// The editor paints terrain; with these you can also put down what a test needs:
// where the Wanderer starts, raiders, beasts, buildings, villages, the old places,
// trees, ore, loot. "Play test" hands the map and the pieces to the game
// (index.html?playtest=1) through localStorage, and the game starts on them.
//
// What stands on the ground is a column's feature, made by the same code the game
// builds with, so it saves with the map. What lives in the game's state (units,
// beasts, loot) is kept in a `pieces` list beside it:
//   { units: [{ kind, q, r, raiding? }], animals: [{ kind, q, r }], drops: [{ q, r, gold, items }] }

import { ITEMS, SKILLS, MAX_LEVEL, createState, itemName, recordBuilt, moonOf, TURNS_PER_DAY, DAY_TURNS } from './state.js';
import { PLACES, CROPS, VILLAGE_KINDS } from '../../data/game_data.js';
import { KINDS, makeUnit, garrisonCamps, campsLeft } from './raiders.js';
import { makeAnimal } from './animals.js';
import { addDrop } from './drops.js';
import { newField, ripen } from './farm.js';
import { fireFeature } from './fires.js';
import { place } from './build.js';
import { WorldMap } from '../world/mapformat.js';
import { distance, neighbors } from '../world/hexgrid.js';
import { isWater } from '../world/tileset.js';

export const PLAYTEST_KEY = 'hexquest.next.playtest';

// A bridge, and the old one, need a whole river to lie across; everything else stands on one hex.
const STRUCTURES = Object.values(ITEMS).filter(i => i.kind === 'structure' && !['field', 'bridge'].includes(i.id)).map(i => i.id);
const FIRES = ['campfire', 'hearth', 'brick_furnace', 'stone_furnace'];
const WARES = { farmers: 'Farmers', woodcutters: 'Woodcutters', masons: 'Masons', fishers: 'Fishers', herbalists: 'Herbalists', smiths: 'Smiths' };

/** Everything the editor can put down, by group. */
export const PIECES = [
  { group: 'Wanderer', id: 'player', name: 'Wanderer starts here' },

  ...['raider', 'slinger', 'brute', 'warlord'].map(kind => ({ group: 'Raiders', id: kind, name: KINDS[kind].name, unit: kind, note: 'stands guard where you put them, and comes for you when you get close' })),
  { group: 'Raiders', id: 'raiding', name: 'Raider on a raid', unit: 'raider', raiding: true, note: 'goes for your buildings, or a village' },
  { group: 'Raiders', id: 'militia', name: 'Fighter of yours', unit: 'militia', note: 'follows you for two days' },

  ...['deer', 'boar', 'wild_dog', 'bear'].map(kind => ({ group: 'Animals', id: kind, name: KINDS[kind].name, animal: kind })),

  ...STRUCTURES.map(item => ({ group: 'Buildings', id: item, name: itemName(item), structure: item, ...(item === 'ladder' ? { note: 'put it at the foot of a cliff' } : {}) })),
  { group: 'Buildings', id: 'field', name: 'Field, just sown', field: 'grain' },
  ...Object.keys(CROPS).map(crop => ({ group: 'Buildings', id: `ripe_${crop}`, name: `Ripe ${CROPS[crop].name?.toLowerCase() || crop}`, field: crop, ripe: true })),

  ...Object.keys(VILLAGE_KINDS).map(kind => ({ group: 'Villages and camps', id: `village_${kind}`, name: WARES[kind] || kind, village: kind })),
  { group: 'Villages and camps', id: 'camp', name: 'Raider camp', camp: { boss: false }, note: 'comes with its guards' },
  { group: 'Villages and camps', id: 'hold', name: "Warlord's hold", camp: { boss: true }, note: 'comes with its guards' },

  ...Object.keys(PLACES).filter(id => id !== 'old_bridge').map(id => ({ group: 'Old places', id, name: PLACES[id].name, place: id, ...(['old_mine', 'bear_cave'].includes(id) ? { note: 'looks right at the foot of a cliff that faces you' } : {}) })),

  { group: 'On the ground', id: 'oak', name: 'Oak trees', trees: 'oak' },
  { group: 'On the ground', id: 'pine', name: 'Pine trees', trees: 'pine' },
  { group: 'On the ground', id: 'ore', name: 'Ore vein', ore: true },
  { group: 'On the ground', id: 'loot', name: 'Loot', loot: true },

  { group: 'Remove', id: 'remove', name: 'Remove a piece', remove: true },
];

export const pieceById = id => PIECES.find(p => p.id === id) || null;
export const emptyPieces = () => ({ units: [], animals: [], drops: [] });
const LISTS = ['units', 'animals', 'drops'];
const at = (list, q, r) => list.findIndex(x => x.q === q && x.r === r);
const GROUND = new Set(['field', 'village', 'camp', 'trees', 'ore']);

/** Take whatever piece is on (q, r) off it: a unit, beast or loot first, else what stands there. */
export function removePiece(map, pieces, q, r) {
  for (const key of LISTS) {
    const i = at(pieces[key], q, r);
    if (i >= 0) { pieces[key].splice(i, 1); return true; }
  }
  const ladder = map.structures.findIndex(s => s.type === 'ladder' && ((s.from.q === q && s.from.r === r) || (s.to.q === q && s.to.r === r)));
  if (ladder >= 0) { map.structures.splice(ladder, 1); map.shape++; return true; }
  const col = map.get(q, r);
  if (!col?.feature) return false;
  const was = col.feature.type;
  delete col.feature;
  // A field, a village, a camp or a wood leaves plain ground behind.
  if (GROUND.has(was)) map.place(q, r, 'grass', col.h);
  return true;
}

/**
 * Put piece `id` on (q, r). Returns false when it cannot go there (no ground, or
 * water). One unit, beast or pile of loot to a hex; what stands there replaces
 * what stood there.
 */
export function placePiece(map, pieces, id, q, r) {
  const p = pieceById(id), col = map.get(q, r);
  if (!p || !col) return false;
  if (p.remove) return removePiece(map, pieces, q, r);
  const wet = isWater(col.terrain);
  if (wet && !p.loot && p.structure !== 'net_set') return false;
  if (p.id === 'player') { map.spawn = { q, r }; return true; }

  const put = (key, x) => { const i = at(pieces[key], q, r); if (i >= 0) pieces[key][i] = x; else pieces[key].push(x); return true; };
  if (p.unit) return put('units', { kind: p.unit, q, r, ...(p.raiding ? { raiding: true } : {}) });
  if (p.animal) return put('animals', { kind: p.animal, q, r });
  if (p.loot) return put('drops', { q, r, gold: 10, items: [{ id: 'hide', qty: 1 }, { id: 'log', qty: 2 }] });

  const ground = (terrain, feature) => { map.place(q, r, terrain, col.h); map.get(q, r).feature = feature; return true; };
  const scratch = createState();
  if (p.structure === 'ladder') {
    const up = neighbors(q, r).map(n => map.get(n.q, n.r)).filter(c => c && c.h - col.h >= 2).sort((a, b) => b.h - a.h)[0];
    if (!up) return false;
    map.structures = map.structures.filter(s => !(s.type === 'ladder' && s.from.q === q && s.from.r === r));
    map.addStructure({ type: 'ladder', from: { q, r }, to: { q: up.q, r: up.r } });
    return true;
  }
  // Fires burn for six days, so that they are still going on the night of a raid.
  if (FIRES.includes(p.structure)) { col.feature = fireFeature(scratch, p.structure, 6 * TURNS_PER_DAY); return true; }
  if (p.structure) { place(map, scratch, col, p.structure); return true; }
  if (p.field) {
    const c = newField(map, scratch, col, p.field);
    if (p.ripe) ripen(scratch, c);
    return true;
  }
  if (p.village) return ground('meadow', { type: 'village', name: `${WARES[p.village]}' Rest`, kind: p.village });
  if (p.camp) return ground('steppes', { type: 'camp', boss: p.camp.boss, name: p.camp.boss ? "The Warlord's Hold" : 'Test Camp', burned: false });
  if (p.place) { col.feature = { type: 'place', place: p.place, done: false }; return true; }
  if (p.trees) return ground(p.trees === 'pine' ? 'pine_floor' : 'forest_floor', { type: 'trees', kind: p.trees, remaining: 3 });
  if (p.ore) return ground('stony', { type: 'ore', remaining: 8, known: true });
  return false;
}

/** When the play test starts. The hours are counted from the first morning of a moon. */
export const START_TIMES = {
  morning: { name: 'The first morning', turn: () => 0 },
  dusk: { name: 'Nightfall', turn: () => DAY_TURNS },
  thief: { name: 'The third night, when thieves come', turn: () => 2 * TURNS_PER_DAY + DAY_TURNS },
  omens: { name: 'The day of a raid', turn: () => moonOf({ turn: 0 }).omensAt - 1 },
  raid: { name: 'The night of a raid', turn: () => moonOf({ turn: 0 }).duskAt - 1 },
};

/** What the editor hands the game. */
export const playtestData = (map, pieces, setup = {}) => ({ map: map.toJSON(), pieces, setup });

/** What a play test starts from: the editor's map with its pieces in it, in the shape of a loaded game. */
export function buildPlaytest(data) {
  const map = WorldMap.fromJSON(data.map);
  const pieces = { ...emptyPieces(), ...(data.pieces || {}) }, setup = data.setup || {};
  const state = createState({ gold: setup.gold ?? 10, free: !!setup.free });
  state.turn = START_TIMES[setup.start]?.turn() || 0;
  const level = Math.max(0, Math.min(MAX_LEVEL, Math.floor(setup.level || 0)));
  for (const s of SKILLS) state.skills[s].level = level;

  // What stands on the map was built by you.
  for (const col of map) {
    const f = col.feature;
    if (f?.type === 'structure' && f.item) { recordBuilt(state, f.item, col.q, col.r); if (f.fuelUntil) Object.assign(f, { litAt: state.turn, fuelUntil: state.turn + f.fuelUntil }); }
    else if (f?.type === 'field') {
      recordBuilt(state, 'field', col.q, col.r);
      if (f.ripe) ripen(state, col); else f.plantedAt = state.turn;
    }
  }
  for (const s of map.structures) if (s.type === 'ladder') recordBuilt(state, 'ladder', s.from.q, s.from.r);

  garrisonCamps(map, state);
  const camps = campsLeft(map), nearest = (list, u) => [...list].sort((a, b) => distance(a.q, a.r, u.q, u.r) - distance(b.q, b.r, u.q, u.r))[0] || null;
  for (const u of pieces.units) {
    if (u.kind === 'militia') { state.units.push(makeUnit('militia', 'ally', u, { mode: 'follow', until: state.turn + 2 * TURNS_PER_DAY }, state)); continue; }
    const goals = u.raiding ? [...state.built.map(b => ({ q: b.q, r: b.r })), ...[...map].filter(c => c.feature?.type === 'village').map(c => ({ q: c.q, r: c.r }))] : [];
    const target = nearest(goals, u), home = nearest(camps, u) || u;
    state.units.push(makeUnit(u.kind, 'raider', u, target ? { mode: 'raid', target, home: { q: home.q, r: home.r } } : { mode: 'guard', home: { q: u.q, r: u.r } }, state));
  }
  for (const a of pieces.animals) {
    const den = a.kind === 'bear' && [...map].find(c => c.feature?.place === 'bear_cave' && distance(c.q, c.r, a.q, a.r) <= 2);
    makeAnimal(state, a.kind, a, { home: den ? { q: den.q, r: den.r } : { q: a.q, r: a.r }, ...(den ? { mode: 'den' } : {}) });
  }
  for (const d of pieces.drops) addDrop(state, d.q, d.r, d);

  const spawn = map.get(map.spawn?.q, map.spawn?.r) || [...map][0];
  return { map, state, player: { q: spawn.q, r: spawn.r }, seed: `playtest:${Date.now()}` };
}
