// duel.js
// Two of you, in a race, and only one of you can have it.
//
// The same rule as every other fight: nothing happens until you choose. But here
// the other one is choosing too, and neither of you sees what. When both have,
// it happens at once:
//
//   strike   quick. Gets in before a lunge. A guard turns most of it, and hits back
//   lunge    slow, and all your weight behind it. Goes through a guard, and
//            catches somebody stepping back
//   guard    good against a strike, no good against a lunge
//   back     away from a strike, and out of the fight if there is anywhere to go
//
// So each of them beats one and loses to another, and what you carry says how
// hard it lands. Whoever goes down falls, as they would to a raider.
//
// The browser of whoever began it settles each round. Each of you keeps your own
// hearts: the other only ever tells you what it cost you.

import { neighbors, distance } from '../world/hexgrid.js';
import { canStep } from '../world/pathfinding.js';
import { weaponOf, armourOf, hasShield } from './gear.js';
import { heightOf } from './fight.js';
import { walkOptsOf } from './cart.js';
import { itemName } from './state.js';

export const MOVES = {
  strike: { name: 'Strike', words: 'strikes', tip: 'Quick. Gets in before a lunge, but a guard turns it and hits back.' },
  lunge: { name: 'Lunge', words: 'lunges', tip: 'Slow. Goes through a guard and catches somebody stepping back, but a strike gets in first.' },
  guard: { name: 'Guard', words: 'guards', tip: 'Good against a strike, no good against a lunge.' },
  back: { name: 'Step Back', words: 'steps back', tip: 'Away from a strike, and out of the fight. A lunge will catch you.' },
};
/** How long you have to choose before you are taken to be standing your guard. */
export const THINK_MS = 20000;

const fists = w => (w.ranged ? { dmg: 1 } : w);

/** What one of you would take from the other, if it landed. Two hearts less the guard, if it is turned. */
function lands(world, from, to, extra = 0) {
  const { map } = world, w = fists(weaponOf(from.state));
  const up = heightOf(map, from.player) - heightOf(map, to.player);
  return Math.max(1, (w.dmg || 1) + extra + (up > 0 ? 1 : up < 0 ? -1 : 0) - (w.pierce ? 0 : armourOf(to.state)));
}

/** Somewhere to step back to: one hex, and further from them. */
export function wayBack(world, me, them, taken = () => false) {
  const { map } = world, here = map.get(me.q, me.r);
  return neighbors(me.q, me.r).map(n => map.get(n.q, n.r))
    .find(c => c && distance(c.q, c.r, them.q, them.r) > 1 && !taken(c) && !['village', 'camp'].includes(c.feature?.type) && canStep(map, here, c, { ...walkOptsOf(me.state, map, me), boat: false })) || null;
}

/** A round: both at once. `a` and `b` are { state, player, back } with `back` the hex they could step to. */
export function round(world, a, b, am, bm) {
  const take = (me, them, mine, theirs) => {
    if (theirs === 'strike') {
      if (mine === 'back' && me.back) return 0;
      const n = lands(world, them, me);
      if (mine === 'guard') return hasShield(me.state) ? 0 : Math.max(0, n - 2);
      return n;
    }
    // A lunge lands on anybody who was not quick enough to stop it.
    if (theirs === 'lunge') return mine === 'strike' ? 0 : lands(world, them, me, 1);
    // A guard that has turned a strike gives a little of it back.
    if (theirs === 'guard') return mine === 'strike' ? 1 : 0;
    return 0;
  };
  const hurt = [take(a, b, am, bm), take(b, a, bm, am)];
  const gone = (me, mine, theirs) => mine === 'back' && !!me.back && theirs !== 'lunge';
  return { hurt, apart: gone(a, am, bm) ? 'a' : gone(b, bm, am) ? 'b' : null };
}

/** The duels of one player, over the line to the others. Lives on a Party in a race. */
export class Duels {
  constructor(party) { this.party = party; this.cur = null; }

  /** Could I go for them now? A reason why not, or ''. */
  why(id) {
    const { state, sim } = this.party, p = this.party.cards[id];
    if (!p || p.away) return 'They aren\u2019t here.';
    if (this.cur || state.fight) return 'I\u2019m fighting already.';
    if (sim.asleep || this.party.held) return 'My day\u2019s over.';
    if (p.doing === 'asleep') return `${p.name} is asleep. I\u2019m not doing that.`;
    if (p.fight) return `${p.name} is fighting already.`;
    if (p.fell) return `${p.name} has been knocked down once today. That\u2019s enough.`;
    if (distance(p.q, p.r, this.party.player.q, this.party.player.r) !== 1) return `I have to be right beside ${p.name}.`;
    return '';
  }
  mine() {
    const { party } = this, them = this.cur && party.cards[this.cur.with], { state, player, sim } = party;
    const back = them ? wayBack(sim.world, { q: player.q, r: player.r, state }, them, c => party.present.some(p => p.q === c.q && p.r === c.r) || [...state.units, ...state.animals].some(u => u.hp > 0 && u.q === c.q && u.r === c.r)) : null;
    return { ...party.mySelf(), back: back && { q: back.q, r: back.r } };
  }
  side(m) { return { state: m.you, player: { q: m.q, r: m.r }, back: m.back }; }

  open(id) {
    const why = this.why(id);
    if (why) return { ok: false, message: why };
    const { party } = this;
    this.cur = { id: `${party.me}:${party.now()}`, with: id, owner: true, n: 1, move: null, theirs: null, at: party.now() };
    party.tell(id, { t: 'duel', op: 'open', d: this.cur.id });
    party.sim.emit({ type: 'duel', with: id, began: true });
    return { ok: true };
  }
  pick(move) {
    const { cur, party } = this;
    if (!cur || cur.move || !MOVES[move]) return { ok: false };
    party.touched = party.now();
    cur.move = move;
    if (!cur.owner) party.tell(cur.with, { t: 'duel', op: 'pick', d: cur.id, n: cur.n, move, ...this.mine() });
    this.settle();
    return { ok: true };
  }
  on(m) {
    const { party, cur } = this, { state, sim } = party;
    if (m.op === 'open') {
      if (cur || state.fight || sim.asleep || state.hp <= 0) return party.tell(m.from, { t: 'duel', op: 'no', d: m.d });
      this.cur = { id: m.d, with: m.from, owner: false, n: 1, move: null, theirs: null, at: party.now() };
      sim.emit({ type: 'duel', with: m.from, began: false });
      return party.tell(m.from, { t: 'duel', op: 'in', d: m.d, ...this.mine() });
    }
    if (!cur || cur.id !== m.d || cur.with !== m.from) return undefined;
    if (m.op === 'no') return this.end('busy');
    if (m.op === 'over') return this.end(m.why);
    if (m.op === 'in') { cur.them = m; return undefined; }
    if (m.op === 'pick' && cur.owner && m.n === cur.n) { cur.them = m; cur.theirs = m.move; return this.settle(); }
    if (m.op === 'done') return this.felt(m);
    return undefined;
  }
  /** Both have chosen: the one who began it says what came of it. */
  settle() {
    const { cur, party } = this;
    if (!cur?.owner || !cur.move || !cur.theirs || !cur.them) return;
    const a = this.side(this.mine()), b = this.side(cur.them), r = round(party.sim.world, a, b, cur.move, cur.theirs);
    const step = r.apart === 'a' ? a.back : r.apart === 'b' ? b.back : null;
    // The hurt is the other's own business: each says it of themselves.
    const out = { t: 'duel', op: 'done', d: cur.id, n: cur.n, moves: [cur.theirs, cur.move], hurt: [r.hurt[1], r.hurt[0]], left: [b.state.hp - r.hurt[1], a.state.hp - r.hurt[0]], apart: r.apart ? (r.apart === 'b' ? 'me' : 'them') : null, step: r.apart === 'b' ? step : null };
    party.tell(cur.with, out);
    this.felt({ moves: [...out.moves].reverse(), hurt: r.hurt, left: [...out.left].reverse(), apart: r.apart ? (r.apart === 'a' ? 'me' : 'them') : null, step: r.apart === 'a' ? step : null });
  }
  /** A round has happened to me: [mine, theirs] of everything. */
  felt(m) {
    const { cur, party } = this, { sim, state, player } = party;
    if (m.hurt[0]) state.hp = Math.max(0, state.hp - m.hurt[0]);
    sim.emit({ type: 'duelRound', with: cur.with, moves: m.moves, hurt: m.hurt });
    if (m.step) { player.q = m.step.q; player.r = m.step.r; }
    const over = m.apart ? 'apart' : m.left[0] <= 0 || m.left[1] <= 0 ? 'down' : null;
    if (over) {
      const id = cur.with;
      this.cur = null;
      sim.emit({ type: 'duelOver', with: id, why: over, won: m.left[1] <= 0 && m.left[0] > 0, by: m.apart });
      if (state.hp <= 0) sim.fall();
      return;
    }
    Object.assign(cur, { n: cur.n + 1, move: null, theirs: null, at: party.now() });
  }
  end(why) {
    const { cur, party } = this;
    if (!cur) return;
    this.cur = null;
    party.sim.emit({ type: 'duelOver', with: cur.with, why });
  }
  tick() {
    const { cur, party } = this;
    if (!cur) return;
    const p = party.cards[cur.with];
    if (!p || p.away || p.doing === 'asleep') { this.end('gone'); return; }
    if (!cur.owner || party.now() - cur.at < THINK_MS) return;
    if (!cur.them) { party.tell(cur.with, { t: 'duel', op: 'over', d: cur.id, why: 'gone' }); this.end('gone'); return; }
    cur.move ||= 'guard';
    cur.theirs ||= 'guard';
    this.settle();
  }
  /** What is in their hand, for the line that says who you are up against. */
  armed() { const id = this.cur?.them?.you?.worn?.hand || this.party.cards[this.cur?.with]?.hand; return id ? itemName(id) : null; }
}
