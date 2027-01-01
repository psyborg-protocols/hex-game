// _room.mjs — several players in one process: each with its own copy of the
// world, and messages that arrive in order, when you say so.
import { generateWorld } from '../src/world/worldgen.js';
import { Rng } from '../src/core/rng.js';
import { Sim } from '../src/game/sim.js';
import { Party, stepInto } from '../src/game/party.js';
import { sharedSlice } from '../src/game/shared.js';

export const clock = { t: 1000 };
const sorted = v => (v && typeof v === 'object' ? (Array.isArray(v) ? v.map(sorted) : Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])]))) : v);

export function room(n, { seed = 'party', mode = 'coop', map = null } = {}) {
  const ids = Array.from({ length: n }, (_, i) => `p${i}`);
  const lines = new Map();
  const r = { ids, sims: [], parties: [], cut: new Set(), lines };
  const link = i => ({ send: (id, m) => { if (r.cut.has(ids[i]) || r.cut.has(id)) return; const k = `${ids[i]}>${id}`; (lines.get(k) || lines.set(k, []).get(k)).push(JSON.parse(JSON.stringify(m))); } });
  const card = i => ({ id: ids[i], name: `P${i}`, color: 'moss', seat: i });
  r.card = card;
  r.join = (i, snap = null) => {
    const w = snap ? stepInto(snap) : { map: map || generateWorld({ seed }), state: null, player: null, seed };
    const sim = new Sim({ ...w, rng: new Rng(`${seed}:${i}`) });
    const party = new Party({ sim, me: card(i), hostId: ids[0], mode, dawn: snap?.dawn || 0, link: link(i), now: () => clock.t });
    r.sims[i] = sim; r.parties[i] = party;
    for (let k = 0; k < n; k++) if (k !== i && r.parties[k]) { party.add(card(k)); r.parties[k].add(card(i)); }
    return sim;
  };
  r.join(0);
  for (let i = 1; i < n; i++) { r.join(i, JSON.parse(JSON.stringify(r.parties[0].snapshot(ids[i])))); }
  /** Everything said so far is heard, and everything said because of it. */
  r.hear = (times = 12) => {
    r.parties.forEach((p, i) => { p.sayWhere(null, true); p.publish(r.keep(i)); });
    for (let t = 0; t < times; t++) {
      let any = false;
      for (const [k, q] of lines) { const to = ids.indexOf(k.split('>')[1]); while (q.length) { any = true; r.parties[to].receive(q.shift()); } }
      r.parties.forEach((p, i) => { if (!p.quit) { p.tick(); p.sayWhere(null, true); p.publish(r.keep(i)); } });
      if (!any && t > 2) break;
    }
  };
  r.seen = ids.map(() => []);
  r.keep = i => { const e = r.sims[i].drain(); r.seen[i].push(...e); return e; };
  r.worlds = () => r.sims.map(s => JSON.stringify(sorted({ cols: Object.fromEntries([...s.map].map(c => [`${c.q},${c.r}`, { h: c.h, t: c.terrain, f: c.feature, c: c.cracked }])), ...Object.fromEntries(Object.entries(sharedSlice(s.state, mode)).map(([k, v]) => [k, Array.isArray(v) ? Object.fromEntries(v.map((x, j) => [x.id ?? (x.item ? `${x.item}${x.q},${x.r}` : j), x])) : v])) })));
  r.same = () => { const w = r.worlds(); return w.every(x => x === w[0]); };
  /** Put somebody somewhere. */
  r.put = (i, at) => { r.sims[i].player.q = at.q; r.sims[i].player.r = at.r; };
  return r;
}
