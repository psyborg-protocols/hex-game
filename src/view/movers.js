// movers.js
// Getting things from where they were to where the rules say they are.
//
// The rules move a raider three hexes in no time at all. What you should see is
// it walking them. This remembers where each figure was last drawn and walks it
// along the path it took; the rules never wait for it.

export class Movers {
  constructor() {
    this.walks = new Map();   // unit id -> { path:[{q,r}...], i, t, per }
    this.last = new Map();    // unit id -> where it was drawn standing
  }

  /** Walk `u` along `path` (which does not include where it starts). `per` is seconds a hex. */
  go(u, path, per = 0.2) {
    if (!path?.length) return;
    const on = this.walks.get(u.id);
    if (on) { on.path.push(...path); on.per = Math.min(on.per, per); return; }
    const from = this.last.get(u.id) || path[0];
    this.walks.set(u.id, { path: [from, ...path], i: 0, t: 0, per });
  }

  /** Carry every walk on by `dt`. Returns true while anybody is still on the move. */
  step(dt, units) {
    const seen = new Set();
    for (const u of units) {
      seen.add(u.id);
      const w = this.walks.get(u.id);
      if (!w) { u.leg = null; this.last.set(u.id, { q: u.q, r: u.r }); continue; }
      w.t += dt / w.per;
      while (w.t >= 1 && w.i < w.path.length - 2) { w.t -= 1; w.i += 1; }
      if (w.t >= 1) { this.walks.delete(u.id); u.leg = null; this.last.set(u.id, { q: u.q, r: u.r }); continue; }
      const from = w.path[w.i], to = w.path[w.i + 1];
      if (to.q !== from.q) u.facing = to.q > from.q ? 1 : -1;
      u.leg = { from, to, t: w.t };
    }
    for (const id of [...this.last.keys()]) if (!seen.has(id)) { this.last.delete(id); this.walks.delete(id); }
    return this.walks.size > 0;
  }

  /** The hex a figure is drawn on now, for sorting it into the scene. */
  hexOf(u) { return u.leg ? (u.leg.t < 0.5 ? u.leg.from : u.leg.to) : u; }

  /** Where it is, at once: a night slept through, a fall. */
  settle() { this.walks.clear(); this.last.clear(); }
}
