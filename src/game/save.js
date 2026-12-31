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
  return { map: WorldMap.fromJSON(data.map), state: data.state, player: data.player, seed: data.seed };
}

export const inText = (world, state, player) => JSON.stringify(serialize(world, state, player));
export const fromText = text => { try { return deserialize(JSON.parse(text)); } catch { return null; } };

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
