// save.js
// Keeping a game.
//
// The world is saved whole rather than made again from its seed, because it is no
// longer the world the seed produced: woods have been felled, rock split, fields
// turned, structures put up. The seed is kept anyway, so a save says which world
// it came from.
//
// The page this prototype lives on may not let it keep anything. Then the game
// goes on without: everything here fails quietly, and says so when it is asked.

import { WorldMap } from '../world/mapformat.js';
import { rockFace, cutFace, uncut, walkFrom } from '../world/rockface.js';
import { distance } from '../world/hexgrid.js';
import { isWater } from '../world/tileset.js';
import { moonOf } from './state.js';

export const SAVE_VERSION = 3;
/** Not the released game's key: the two can sit side by side in one browser. */
export const SAVE_KEY = 'hexquest.next.save';

export function serialize(world, state, player) {
  return {
    version: SAVE_VERSION,
    savedAt: new Date().toISOString(),
    seed: world.seed,
    // Columns only: `tiles` is there for the map editor, and doubles the size.
    map: { ...world.map.toJSON(), tiles: undefined },
    state,
    player: { q: player.q, r: player.r },
  };
}

export function deserialize(data) {
  if (!data || data.version !== SAVE_VERSION) throw new Error(`unreadable save (version ${data?.version ?? 'none'})`);
  const map = WorldMap.fromJSON(data.map);
  settle(map, data.player);
  // Games kept when a moon was three days long: count the raids afresh, by the new one.
  const raid = data.state.raid, moon = moonOf(data.state).moon;
  if (raid && raid.moon > moon) { data.state.raid = { moon, stage: 'idle', from: null, target: null, band: [], startAt: null, route: null, routeAt: 0, felled: 0, lost: 0 }; data.state.signalled = null; for (const u of data.state.units || []) if (u.mode === 'raid') { u.mode = 'return'; u.target = null; } }
  return { map, state: data.state, player: data.player, seed: data.seed };
}

/**
 * Worlds made before the mine and the cave went into the cliffs. Give each a rock
 * face where it stands, if that shuts nobody in; or move it to one, if nobody has
 * been there yet. A mine somebody has opened in the open stays where it is.
 */
function settle(map, player) {
  for (const col of [...map]) {
    const f = col.feature;
    // Beans and herbs used to borrow the tomato and cabbage sheets.
    if (f?.type === 'field' && ['beans', 'herb'].includes(f.crop) && col.sprite !== 'Tiles_FarmingBase') Object.assign(col, { sprite: 'Tiles_FarmingBase', frame: Math.abs(col.q * 7 + col.r * 13) % 3 });
    if (f?.type !== 'place' || !['old_mine', 'bear_cave'].includes(f.place) || rockFace(map, col) >= 4) continue;
    if (cutSafely(map, col, player) || f.done) continue;
    const to = [...map].filter(c => (!c.feature || c.feature.type === 'trees') && !isWater(c.terrain) && c.terrain !== 'path' && distance(c.q, c.r, player.q, player.r) > 3 && rockFace(map, c) >= 4)
      .sort((a, b) => distance(a.q, a.r, col.q, col.r) - distance(b.q, b.r, col.q, col.r)).slice(0, 30).find(c => cutSafely(map, c, player));
    if (!to) continue;
    delete col.feature;
    map.get(to.q, to.r).feature = f;
  }
}
function cutSafely(map, col, player) {
  const before = walkFrom(map, player), here = `${col.q},${col.r}`;
  if (!before.has(here)) return false;
  const was = cutFace(map, col);
  if (!was) return false;
  const after = walkFrom(map, player), cut = new Set(was.map(o => `${o.q},${o.r}`));
  if (!cut.has(`${player.q},${player.r}`) && [...before].every(k => after.has(k) || cut.has(k))) return true;
  uncut(map, was);
  return false;
}

export const inText = (world, state, player) => JSON.stringify(serialize(world, state, player));
/** Games kept before the knife was bone still say flint; it is the same knife. */
export const fromText = text => { try { return deserialize(JSON.parse(text.replaceAll('"stone_knife"', '"bone_knife"'))); } catch { return null; } };

export function saveLocal(text) {
  try { localStorage.setItem(SAVE_KEY, text); return true; } catch { return false; }
}

export function loadLocal() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? fromText(raw) : null;
  } catch { return null; }
}

/** What the kept game is, for the menu to say: { savedAt, day }. */
export function localInfo() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    return d.version === SAVE_VERSION ? { savedAt: d.savedAt, day: Math.floor((d.state.turn || 0) / 24) + 1, seed: d.seed } : null;
  } catch { return null; }
}

/** Can this browser keep anything at all? */
export function canKeep() {
  try { localStorage.setItem(`${SAVE_KEY}.try`, '1'); localStorage.removeItem(`${SAVE_KEY}.try`); return true; } catch { return false; }
}

// ------------------------------------------------------- a world with friends

/**
 * Worlds with friends in them are kept apart, so that neither ever writes over
 * the one you play alone: `room`, the one you opened, with what everybody had;
 * and `left`, a copy of the last one you were a guest in.
 */
const SLOTS = { room: 'hexquest.next.room', left: 'hexquest.next.left' };
export function saveRoom(slot, world, state, player, room) {
  try { localStorage.setItem(SLOTS[slot], JSON.stringify({ ...serialize(world, state, player), room })); return true; } catch { return false; }
}
export function loadRoom(slot) {
  try {
    const d = JSON.parse(localStorage.getItem(SLOTS[slot]));
    return d ? { ...deserialize(d), room: d.room } : null;
  } catch { return null; }
}
export function roomInfo(slot) {
  try {
    const d = JSON.parse(localStorage.getItem(SLOTS[slot]));
    return d?.version === SAVE_VERSION && d.room ? { slot, savedAt: d.savedAt, day: Math.floor((d.state.turn || 0) / 24) + 1, friends: d.room.friends || [] } : null;
  } catch { return null; }
}

// -------------------------------------------------------------------- files

/** The game as a file of its own, to keep or to take to another device. */
export function downloadSave(world, state, player) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([inText(world, state, player)], { type: 'application/json' }));
  a.download = `across-the-river-day-${Math.floor((state.turn || 0) / 24) + 1}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export async function readSaveFile(file) {
  const text = await file.text();
  const d = JSON.parse(text);
  if (d && d.version !== SAVE_VERSION && d.state) return { old: 'That game was saved by an older version, and the rules have changed too much since to carry it on.' };
  const kept = fromText(text);
  if (!kept) throw new Error('not a game');
  return kept;
}

// --------------------------------------------------------------- the editor

/** Where the map editor leaves a map to be walked about in. */
export const PLAYTEST_KEY = 'hexquest.next.playtest';
export function loadPlaytest() {
  try {
    const d = JSON.parse(localStorage.getItem(PLAYTEST_KEY));
    return d ? fromEditor(d) : null;
  } catch { return null; }
}
/** A map from the editor, with what was put on it, as a game about to begin. */
export function fromEditor(d) {
  const map = WorldMap.fromJSON(d);
  return { map, state: null, player: d.spawn ? { ...d.spawn } : { ...map.spawn }, seed: d.seed || 'map', fresh: true };
}
