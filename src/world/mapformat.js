// mapformat.js
// One map format, two producers: the seeded generator and editor.html.
//
// The editor thinks in individual stacked tiles keyed "q,r,h"; the game thinks in
// columns — one terrain, one height, one surface sprite per (q, r). Both views
// are kept here so a hand-edited map opens in the game and a generated map opens
// in the editor.

import { columnKey, neighbors, neighbor as neighborAcross, EDGE_BITS, EDGE_ORDER } from './hexgrid.js';
import { TERRAIN, CROPS, SHEET_NAMES, variantFor, terrainOf, isWater } from './tileset.js';

export const MAP_VERSION = 2;

/** Sheet name -> terrain id, for reading maps the editor wrote. */
const SHEET_TO_TERRAIN = (() => {
  const m = new Map();
  for (const [id, t] of Object.entries(TERRAIN)) for (const s of t.sheets) m.set(s, id);
  // The autotiled sets name many sheets that the terrain table does not list.
  // Matched by name rather than enumerated, so the gap-filling junction and
  // shoreline sheets are picked up without this list having to track them.
  for (const s of SHEET_NAMES) {
    // Streams map to their own terrain, not to water. The editor's tile format
    // carries no terrain id, so a sheet lumped in with the lake sheets would
    // come back from a round-trip as a lake.
    if (s.startsWith('Tiles_Stream')) m.set(s, 'stream');
    else if (s.startsWith('Tiles_LakeSides')) m.set(s, 'water');
    else if (s.startsWith('Tiles_Path')) m.set(s, 'path');
  }
  // Both `water` and `river` draw this one, and the loop above lets whichever
  // comes last in TERRAIN win. Pin it: still water is the safer guess for a tile
  // that has lost its palette id.
  m.set('Tiles_LakeBase', 'water');
  for (const [id, c] of Object.entries(CROPS)) m.set(c.sheet, 'farm');
  return m;
})();

/** The editor's palette ids, for maps that carry them. */
const PALETTE_TO_TERRAIN = {
  Grass: 'grass', Decor: 'meadow', Farming: 'farm', Lake: 'water', Path: 'path',
  Steppes: 'steppes', Stony: 'stony', Forest: 'forest_floor', Pine: 'pine_floor', Flowing: 'river',
  Stream: 'stream',
};

/**
 * A world. Columns are the unit of gameplay: you stand on a column, mine a
 * column, build on a column.
 *
 *   column = { h, terrain, sprite, frame, feature? }
 *   h       top level, 0 = ground. A column of h=3 shows three walls of cliff.
 *   feature { type, ... } — trees, ore, a village, a crop; the things you act on.
 */
export class WorldMap {
  constructor({ seed = 'default', name = 'untitled' } = {}) {
    this.seed = seed;
    this.name = name;
    this.columns = new Map();     // "q,r" -> column
    this.structures = [];         // ladders, bridges — they span two columns
    this.spawn = { q: 0, r: 0 };
    this.bounds = null;           // cached {minQ,maxQ,minR,maxR}
    this.peak = null;             // cached tallest column
    // Bumped whenever a column or a structure changes, so anything cached
    // about the land's shape (what hides what, say) knows to start again.
    this.shape = 0;
  }

  // ------------------------------------------------------------ columns

  get(q, r) { return this.columns.get(columnKey(q, r)); }
  has(q, r) { return this.columns.has(columnKey(q, r)); }

  /** Height of a column, or -1 where there is nothing at all. */
  heightAt(q, r) {
    const c = this.columns.get(columnKey(q, r));
    return c ? c.h : -1;
  }

  terrainAt(q, r) {
    const c = this.columns.get(columnKey(q, r));
    return c ? c.terrain : null;
  }

  set(q, r, column) {
    this.columns.set(columnKey(q, r), { q, r, ...column });
    this.bounds = null;
    this.peak = null;
    this.shape++;
    return this.columns.get(columnKey(q, r));
  }

  /**
   * The tallest column, which is how far above its own ground line the map's art
   * can reach — the renderer needs it to know how far past the viewport to scan.
   *
   * Mining lowers `h` in place rather than through `set`, so this can be left
   * standing one level high. That is the safe direction: it costs a row of extra
   * scanning, where an under-estimate would clip a mountain off the screen.
   */
  peakHeight() {
    if (this.peak === null) {
      this.peak = 0;
      for (const c of this.columns.values()) if (c.h > this.peak) this.peak = c.h;
    }
    return this.peak;
  }

  /** Place terrain, choosing a sprite variant unless one is given. */
  place(q, r, terrain, h = 0, extra = {}) {
    const v = extra.sprite ? { sprite: extra.sprite, frame: extra.frame ?? 0 } : variantFor(terrain, q, r);
    return this.set(q, r, { h, terrain, ...v, ...extra });
  }

  delete(q, r) {
    this.bounds = null;
    this.peak = null;
    this.shape++;
    return this.columns.delete(columnKey(q, r));
  }

  *[Symbol.iterator]() { yield* this.columns.values(); }
  get size() { return this.columns.size; }

  extent() {
    if (this.bounds) return this.bounds;
    let minQ = Infinity, maxQ = -Infinity, minR = Infinity, maxR = -Infinity;
    for (const c of this.columns.values()) {
      if (c.q < minQ) minQ = c.q;
      if (c.q > maxQ) maxQ = c.q;
      if (c.r < minR) minR = c.r;
      if (c.r > maxR) maxR = c.r;
    }
    this.bounds = this.columns.size
      ? { minQ, maxQ, minR, maxR }
      : { minQ: 0, maxQ: 0, minR: 0, maxR: 0 };
    return this.bounds;
  }

  // ------------------------------------------------------------ masks

  /**
   * Edge mask for autotiling. `matches(column, q, r)` decides whether the
   * neighbour across an edge counts; a missing neighbour is passed as null.
   */
  edgeMask(q, r, matches) {
    let mask = 0;
    neighbors(q, r).forEach((n, i) => {
      if (matches(this.get(n.q, n.r), n.q, n.r)) mask |= (1 << i);
    });
    return mask;
  }

  /** Bits set on edges where this water tile meets land — what lake shores index on. */
  landMask(q, r) {
    return this.edgeMask(q, r, col => !col || !isWater(col.terrain));
  }

  /** Bits set on edges that continue a path. */
  pathMask(q, r) {
    return this.edgeMask(q, r, col => !!col && col.terrain === 'path');
  }

  /**
   * Bits set where the neighbour is also water — the inverse of landMask, and
   * what a stream autotiles from. A stream reads a pond or the river as a
   * continuation, so it runs into one rather than stopping at the shore.
   */
  waterMask(q, r) {
    return this.edgeMask(q, r, col => !!col && isWater(col.terrain));
  }

  // ------------------------------------------------------------ structures

  addStructure(s) { this.structures.push(s); this.decks = null; this.shape++; return s; }

  /**
   * The bridge deck over this column, if one spans it.
   *
   * A deck does not lie on the water: it rests on its lower bank, which is what
   * lets it meet the ground at both ends instead of running into the foot of a
   * cliff. So a bridged hex has two heights — the water's, and the one you walk
   * at — and everything that puts a figure on the map asks `surfaceAt`.
   *
   * @returns {{h:number, edge:number, structure:Object}|null}
   */
  bridgeAt(q, r) {
    if (!this.decks || this.decksFor !== this.structures) {
      this.decks = new Map();
      this.decksFor = this.structures;
      for (const s of this.structures) {
        if (s.type !== 'bridge' || !s.tiles?.length) continue;
        const h = s.h ?? this.deckHeight(s);
        for (const t of s.tiles) this.decks.set(columnKey(t.q, t.r), { h, edge: s.edge ?? 0, structure: s });
      }
    }
    return this.decks.get(columnKey(q, r)) || null;
  }

  /**
   * The height a bridge's deck sits at: its lower bank, and never under the
   * water it crosses. Worked out for bridges saved before decks carried one.
   */
  deckHeight(s) {
    const first = s.tiles[0], last = s.tiles[s.tiles.length - 1];
    let water = 0;
    for (const t of s.tiles) water = Math.max(water, this.heightAt(t.q, t.r));
    const banks = [];
    if (s.edge != null) {
      const a = neighborAcross(first.q, first.r, (s.edge + 3) % 6);
      const b = neighborAcross(last.q, last.r, s.edge);
      for (const n of [a, b]) {
        const col = this.get(n.q, n.r);
        if (col && !isWater(col.terrain)) banks.push(col.h);
      }
    }
    return Math.max(water, banks.length ? Math.min(...banks) : water);
  }

  /**
   * Does this world mark where raiders cross the river?
   *
   * A generated world does: a few crossings, and open water is closed to a war
   * band everywhere else, which is what gives a defence somewhere to stand. A
   * map without any — an older save, one drawn in the editor, a test's plain —
   * leaves the whole river open to them, as it always was.
   */
  hasCrossings() {
    if (this.crossings == null) {
      this.crossings = false;
      for (const c of this.columns.values()) {
        if (c.feature?.type === 'crossing') { this.crossings = true; break; }
      }
    }
    return this.crossings;
  }

  /** The height you stand at on a column: the deck if it is bridged, else the ground. */
  surfaceAt(q, r) {
    const deck = this.bridgeAt(q, r);
    return deck ? deck.h : this.heightAt(q, r);
  }

  structureAt(q, r) {
    return this.structures.find(s =>
      (s.from && s.from.q === q && s.from.r === r) ||
      (s.to && s.to.q === q && s.to.r === r) ||
      (s.q === q && s.r === r));
  }

  // ------------------------------------------------------------ serialise

  /**
   * The wire format. `tiles` is exactly the shape editor.js saves and loads —
   * one entry per stacked level — so an exported map opens in the editor.
   */
  toJSON() {
    const tiles = [];
    const columns = [];
    for (const c of this.columns.values()) {
      for (let h = 0; h <= c.h; h++) {
        // Only the top level shows its face; the ones below are buried, but the
        // editor expects a full stack, so they carry the same sprite.
        tiles.push([`${c.q},${c.r},${h}`, { id: paletteIdFor(c.terrain), sprite: c.sprite, frame: c.frame }]);
      }
      columns.push([columnKey(c.q, c.r), {
        h: c.h, terrain: c.terrain, sprite: c.sprite, frame: c.frame,
        ...(c.feature ? { feature: c.feature } : {}),
        ...(c.cracked ? { cracked: c.cracked } : {}),       // rock a fire has split (fires.js)
      }]);
    }
    return {
      version: MAP_VERSION,
      name: this.name,
      seed: this.seed,
      spawn: this.spawn,
      structures: this.structures,
      columns,
      tiles,
    };
  }

  static fromJSON(data) {
    const map = new WorldMap({ seed: data.seed, name: data.name });
    map.spawn = data.spawn || { q: 0, r: 0 };
    map.structures = data.structures || [];

    if (Array.isArray(data.columns)) {
      // A map this game wrote: the column view is authoritative.
      for (const [key, col] of data.columns) {
        const [q, r] = key.split(',').map(Number);
        map.set(q, r, col);
      }
      return map;
    }

    // A map the editor wrote: collapse each "q,r,h" stack into one column.
    const raw = Array.isArray(data) ? data : data.tiles;
    for (const [key, tile] of raw) {
      const [q, r, h] = key.split(',').map(Number);
      const existing = map.get(q, r);
      if (existing && existing.h >= h) continue;   // keep the topmost face
      map.set(q, r, {
        h,
        terrain: terrainForTile(tile),
        sprite: tile.sprite,
        frame: tile.frame ?? 0,
      });
    }
    return map;
  }
}

/** Best guess at what terrain an editor tile represents. */
export function terrainForTile(tile) {
  if (tile.terrain && TERRAIN[tile.terrain]) return tile.terrain;
  // The palette id is the brush the author actually chose, so it beats guessing
  // from the sheet. It has to: the river now draws deep water off Tiles_LakeBase
  // like a lake does, so the sheet name alone can no longer tell the two apart.
  const byPalette = PALETTE_TO_TERRAIN[tile.id];
  if (byPalette) return byPalette;
  const bySheet = SHEET_TO_TERRAIN.get(tile.sprite);
  if (bySheet) return bySheet;
  return 'grass';
}

/** The editor palette id a terrain belongs to, so round-tripping keeps its brush. */
export function paletteIdFor(terrain) {
  if (terrain === 'water') return 'Lake';
  if (terrain === 'path') return 'Path';
  const found = Object.entries(PALETTE_TO_TERRAIN).find(([, t]) => t === terrain);
  return found ? found[0] : terrain;
}

export { EDGE_BITS, EDGE_ORDER };
