// shared.js
// One world in several browsers: what is everybody's, and keeping it the same.
//
// With friends, every browser plays its own player with its own copy of the
// world, so nothing you do waits for the network. What changed in the world is
// sent on as a patch: the columns, and the parts of `state` below. The rest of
// `state` is yours: your pack, your skills, your hour of the day.
//
// The host passes patches on in the order they reach it, and that order is the
// truth. So that everybody ends with the same world, a change of your own that
// the host has not seen yet is not overwritten by an older one of somebody
// else's: theirs is skipped, and yours, arriving after it, wins everywhere.

/** Lists of things with a name of their own. */
const LISTS = {
  units: u => u.id,
  animals: a => a.id,
  drops: d => d.id,
  built: b => `${b.item}@${b.q},${b.r}`,
};
/** Books of things, a line at a time: what is picked, what a village has left, who is in which fight. */
const BOOKS = ['picked', 'taken', 'snares', 'raidedUntil', 'prices', 'purses', 'stock', 'fights', 'busy'];
/** Single facts. */
const FACTS = ['raid', 'stolen', 'signalled', 'won', 'wonOn', 'wonBy', 'thiefOn', 'free'];

/** In a race, what the villages think of you is your own affair. */
export const booksOf = mode => (mode === 'race' ? BOOKS : [...BOOKS, 'trust']);
export const sharedKeys = mode => [...Object.keys(LISTS), ...booksOf(mode), ...FACTS];

/** What only the screen needs (view/movers.js, view/happenings.js). It stays here. */
const SCREEN = new Set(['leg', 'hitAt', 'swungAt']);
const text = v => JSON.stringify(v, (k, x) => (SCREEN.has(k) ? undefined : x)) ?? 'null';
const colText = c => text({ h: c.h, terrain: c.terrain, sprite: c.sprite, frame: c.frame, ...(c.feature ? { feature: c.feature } : {}), ...(c.cracked ? { cracked: c.cracked } : {}) });

/** The shared part of a state, whole, for somebody who has just come. */
export function sharedSlice(state, mode) {
  const out = {};
  for (const k of sharedKeys(mode)) if (state[k] !== undefined) out[k] = JSON.parse(text(state[k]));
  return out;
}
/** One player's own part. */
export function personalSlice(state, mode) {
  const shared = new Set(sharedKeys(mode)), out = {};
  for (const [k, v] of Object.entries(state)) if (!shared.has(k) && k !== 'fight') out[k] = JSON.parse(text(v));
  return out;
}

/** Make `to` say what `from` says, and stay the same object: a panel may be looking at it. */
function become(to, from) {
  for (const k of Object.keys(to)) if (!(k in from) && !SCREEN.has(k)) delete to[k];
  for (const [k, v] of Object.entries(from)) {
    const was = to[k];
    if (v && was && typeof v === 'object' && typeof was === 'object' && Array.isArray(v) === Array.isArray(was)) {
      if (Array.isArray(v)) { was.length = v.length; v.forEach((x, i) => { const w = was[i]; if (x && w && typeof x === 'object' && typeof w === 'object' && !Array.isArray(x)) become(w, x); else was[i] = x; }); } else become(was, v);
    } else to[k] = v;
  }
  return to;
}

export class Shared {
  constructor({ map, state, mode = 'coop' }) {
    Object.assign(this, { map, state, mode });
    this.books = booksOf(mode);
    for (const k of this.books) state[k] ||= {};
    this.sent = 0;              // the last patch of ours that went out
    this.heard = 0;             // and the last one the host has passed on
    this.mine = new Map();      // what -> the patch of ours it last changed in
    this.rebase();
  }

  /** The world as it is now is what everybody has. */
  rebase() {
    const { map, state } = this;
    this.was = new Map();
    for (const c of map) this.was.set(`c:${c.q},${c.r}`, colText(c));
    for (const [list, id] of Object.entries(LISTS)) for (const x of state[list] || []) this.was.set(`${list}:${id(x)}`, text(x));
    for (const b of this.books) for (const [k, v] of Object.entries(state[b] || {})) this.was.set(`${b}:${k}`, text(v));
    for (const f of FACTS) this.was.set(`f:${f}`, text(state[f] ?? null));
    this.was.set('s:', text(map.structures));
    this.cols = new Set([...map].map(c => `${c.q},${c.r}`));
  }

  /** What is different since last time: [[what, value | null]...], or null when nothing is. */
  diff() {
    const { map, state, was } = this;
    const out = [], seen = new Set();
    const look = (k, j, v) => { seen.add(k); if (was.get(k) !== j) { was.set(k, j); out.push([k, JSON.parse(j)]); } void v; };
    for (const c of map) look(`c:${c.q},${c.r}`, colText(c));
    for (const [list, id] of Object.entries(LISTS)) for (const x of state[list] || []) look(`${list}:${id(x)}`, text(x));
    for (const b of this.books) for (const [k, v] of Object.entries(state[b] || {})) if (v !== undefined) look(`${b}:${k}`, text(v));
    for (const f of FACTS) look(`f:${f}`, text(state[f] ?? null));
    look('s:', text(map.structures));
    for (const k of was.keys()) if (!seen.has(k)) { was.delete(k); out.push([k, null]); }
    if (!out.length) return null;
    this.sent += 1;
    for (const [k] of out) this.mine.set(k, this.sent);
    return out;
  }

  /** The host has passed on everything of ours up to `n`. */
  acked(n) {
    this.heard = Math.max(this.heard, n);
    for (const [k, v] of this.mine) if (v <= this.heard) this.mine.delete(k);
  }

  /** Forget what we last said about a thing, so that it is said again. */
  again(what) { this.was.set(what, '?'); }

  /**
   * Somebody else's changes. `keep(what, value)` may refuse one.
   * @returns {{ cols: object[], what: string[] }} the columns that changed, and everything that did
   */
  apply(patch, keep = () => false) {
    const { map, state, was } = this;
    const res = { cols: [], what: [], art: false };
    for (const [what, value] of patch) {
      if (this.mine.has(what) || keep(what, value)) continue;
      const i = what.indexOf(':'), kind = what.slice(0, i), key = what.slice(i + 1);
      const j = value === null && kind !== 'f' ? null : text(value);
      if (was.get(what) === (j ?? undefined)) continue;
      res.what.push(what);
      if (j === null) was.delete(what); else was.set(what, j);
      if (kind === 'c') {
        const [q, r] = key.split(',').map(Number);
        const col = map.get(q, r);
        if (!col) { if (value) res.cols.push(map.set(q, r, value)); continue; }
        if (!value) { map.delete(q, r); continue; }
        const f = col.feature, same = f && value.feature && f.type === value.feature.type && f.item === value.feature.item;
        if (col.h !== value.h || col.terrain !== value.terrain || !same) { map.shape++; map.peak = null; res.art = true; }
        Object.assign(col, { h: value.h, terrain: value.terrain, sprite: value.sprite, frame: value.frame });
        if (!value.feature) delete col.feature; else if (same) become(f, value.feature); else col.feature = value.feature;
        if (value.cracked) col.cracked = value.cracked; else delete col.cracked;
        res.cols.push(col);
      } else if (kind === 's') {
        map.structures = value; map.decks = null; map.shape++; res.art = true;
      } else if (kind === 'f') state[key] = value ?? undefined;
      else if (LISTS[kind]) {
        const list = (state[kind] ||= []), at = list.findIndex(x => String(LISTS[kind](x)) === key);
        if (value === null) { if (at >= 0) state[kind] = list.filter((_, n) => n !== at); } else if (at >= 0) become(list[at], value); else list.push(value);
      } else {
        const book = (state[kind] ||= {});
        if (value === null) delete book[key];
        else if (book[key] && typeof value === 'object' && typeof book[key] === 'object' && !Array.isArray(value)) become(book[key], value);
        else book[key] = value;
      }
    }
    return res;
  }
}
