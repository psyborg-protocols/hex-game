// party.js
// Two to four of you in one world.
//
// Everybody has their own hours. You play your day at your own pace, and so do
// they; the next morning comes when everyone has gone to sleep or dropped where
// they stood. One night in five is different: when a raid is due, you all come to
// nightfall together and nobody gets more than a couple of hours ahead until the
// raiders are gone, because they are coming for all of you at once.
//
// Your own browser plays you: nothing you do waits for the network. What you
// changed in the world goes out as a patch (shared.js). Who sees to the rest:
//
//   near you         beasts, raiders, guards and fighters act on the hours of
//                    whoever is nearest and still up, and in that browser
//   near nobody      on the slowest player's hours, in the host's browser
//   dawn, the moon   the host, once
//   a fight          whoever started it. Each round everybody in it does one
//                    thing, in any order, and then they answer (fight.js). Its
//                    hours come out of each fighter's own day
//
// This file knows no network: `link.send(id, message)` is somebody else's
// (src/net/), and tests play whole games through a function call.

import { distance } from '../world/hexgrid.js';
import { dayOf, TURNS_PER_DAY, MIDNIGHT, moonOf, createState } from './state.js';
import { maxEnergy } from './inventory.js';
import { WorldMap } from '../world/mapformat.js';
import { Shared, personalSlice, sharedSlice } from './shared.js';
import { tickSchedule, stepRaiders, campsLeft } from './raiders.js';
import { stepAnimals } from './animals.js';
import { cartsAtNight } from './cart.js';
import { burnFires } from './fires.js';
import { farmDawn } from './farm.js';
import { maxHp } from './gear.js';
import * as fight from './fight.js';
import { Duels } from './duel.js';

const LAST = TURNS_PER_DAY - 1;
/** How far ahead of the slowest of you the night of a raid lets you get. */
export const RAID_LEAD = 2;
/** Near enough that what is out there goes by your hours. */
const NEAR = 12;
/** Near enough to a friend's fight to be in it: this far from their foes, or this far from them. */
const JOIN = 3, BESIDE = 2;
/** How long the others wait for you in a fight before you are taken to be standing your guard. */
export const ROUND_MS = 20000;
/** Not a tap in this long, while everybody else has finished: they may go on without you. */
export const IDLE_MS = 60000;

/** What a fight has to know about you, when somebody else's browser settles it. */
const FIGHTING = ['hp', 'down', 'inventory', 'worn', 'grades', 'ways', 'skills', 'stance', 'reload', 'dish', 'foodPlan', 'hired', 'cloak', 'gold', 'free', 'fatigue', 'energy', 'turn', 'tongsUsed', 'jobs', 'mind'];
/** What the others should see of what happens. */
const PUBLIC = new Set(['moved', 'hit', 'hurt', 'allyHurt', 'miss', 'stone', 'arrow', 'stun', 'pushed', 'splash', 'call', 'fell', 'clash', 'ransack', 'destroyed', 'villageRaided', 'rooted', 'crows', 'keptOff', 'handBrought', 'handHungry', 'fireOut', 'cracked', 'smokedOut', 'campBurned', 'won', 'omen', 'raid', 'held', 'dawn', 'feast', 'signal', 'step', 'place', 'helped', 'down', 'fellDown', 'fighterLeft']);
/** What takes time, and so waits when your day is used up. */
const TAKES_TIME = ['wait', 'arrive', 'sit', 'prospect', 'harvest', 'catchSwarm', 'sharpen', 'shake', 'craft', 'build', 'pitchTent', 'leaveCart', 'takeCart', 'packTent', 'mend', 'lime', 'feedFire', 'workField', 'sowHere', 'takeWaiting', 'feedHens', 'mendPlace', 'enterPlace', 'favour', 'lesson', 'heal', 'startShift', 'takeFerry', 'takeWayBack', 'hunt', 'burn', 'breakDown'];

/** Out of a snapshot: the world as the host has it, and you in it. */
export function stepInto(snap) {
  const map = WorldMap.fromJSON(snap.map);
  const state = { ...createState({ free: snap.free }), ...(snap.personal || {}), ...snap.shared, fight: null };
  if (!snap.personal || state.turn < snap.dawn) {
    // Come in at this morning. Whoever has been away a while has slept and eaten somewhere.
    state.turn = snap.dawn;
    state.turnProgress = 0;
    state.hp = Math.max(1, state.hp);
    state.energy = Math.max(state.energy, Math.round(maxEnergy(state) * 0.8));
  }
  state.down = false;
  return { map, state, player: { ...snap.at }, seed: snap.seed };
}

const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

/** The state as somebody alone would have it, for a saved game: nobody in the middle of anything. */
export function aloneCopy(state) {
  const s = copy(state);
  if (!state.party) return s;
  for (const k of ['fights', 'busy', 'acted']) delete s[k];
  s.fight = null;
  s.hp = Math.max(1, s.hp);
  s.down = false;
  for (const u of [...s.units, ...s.animals]) { if (u.engaged) Object.assign(u, { engaged: false, intent: null, open: false }); delete u.leader; }
  return s;
}

export class Party {
  /**
   * @param o.sim     the game of whoever sits here
   * @param o.me      { id, name, color, seat }; seats number the things each browser makes, so no two share a name
   * @param o.hostId  who the host is
   * @param o.dawn    the hour today began
   * @param o.link    { send(id, message) }. A guest can only reach the host, who passes things on
   */
  constructor({ sim, me, hostId, mode = 'coop', dawn = 0, link, now = () => Date.now() }) {
    Object.assign(this, { sim, me: me.id, card: me, hostId, mode, dawn, link, now });
    const { state, world } = sim;
    this.cards = {};                        // the others, by id: who they are, where, and how their day is going
    this.shared = new Shared({ map: sim.map, state, mode });
    this.copies = new Map();                // others in a fight I am settling
    this.skipped = new Set();
    this.joining = null;
    this.pending = null;                    // what I chose, until the one settling the fight has heard it
    this.slow = state.turn;                 // host: how far the hours near nobody have got
    this.touched = now();
    this.lastAt = '';
    this.atSent = 0;
    const base = (me.seat || 0) * 1e6;
    for (const k of ['unitSeq', 'dropSeq', 'fightSeq']) state[k] = Math.max(state[k] || 0, base);
    // Not part of a saved game.
    for (const [k, v] of [['me', me.id], ['party', this.cards], ['race', mode === 'race']]) Object.defineProperty(state, k, { value: v, enumerable: false, configurable: true, writable: true });
    world.party = this;
    this.duels = mode === 'race' ? new Duels(this) : null;
    // What stood here before the race is the host's, who built it.
    if (mode === 'race' && this.isHost) for (const b of state.built) b.by ||= me.id;
    this.undo = [];
    for (const verb of TAKES_TIME) {
      const was = sim[verb];
      sim[verb] = (...a) => (this.held || this.cutOff() ? { ok: false, message: this.waitWords(), held: true } : was.apply(sim, a));
      this.undo.push(() => delete sim[verb]);
    }
    this.onCard = this.onPersonal = this.onSay = () => {};
    this.cutOff = () => false;              // have I lost the others? (net/friends.js)
  }

  get isHost() { return this.me === this.hostId; }
  get state() { return this.sim.state; }
  get player() { return this.sim.player; }

  /** On your own again, in the world as it is. */
  leave() {
    const { state, world } = this.sim;
    for (const f of this.undo) f();
    if (state.fight) { if (state.fight.owner === this.me && state.fight.members.length === 1) { delete state.fight.members; } else { this.letGo(state.fight.id); state.fight = null; } }
    if (state.down) { state.down = false; state.hp = Math.max(1, state.hp); }
    for (const f of Object.values(state.fights || {})) if (f.id !== state.fight?.id) this.letGo(f.id);
    for (const u of state.units) if (u.leader && u.leader !== this.me) u.leader = this.me;
    delete state.fights;
    delete state.busy;
    delete state.me;
    delete state.party;
    // Whose each house is stays written down, in case the race goes on another day.
    delete state.race;
    delete world.party;
    for (const u of state.units) delete u.leader;
  }
  /** Nobody is fighting these any more. */
  letGo(id) { for (const u of [...this.state.units, ...this.state.animals]) if (u.engaged === id) Object.assign(u, { engaged: false, intent: null, open: false }); delete this.state.fights?.[id]; }

  // ------------------------------------------------------------ messages

  emit(m) {
    if (this.isHost) { for (const p of Object.values(this.cards)) if (!p.away) this.link.send(p.id, { ...m, from: this.me }); } else this.link.send(this.hostId, { ...m, from: this.me });
  }
  tell(id, m) {
    if (id === this.me) return this.hear({ ...m, from: this.me });
    return this.link.send(this.isHost ? id : this.hostId, { ...m, from: this.me, to: id });
  }

  /** A message has come. `from` is who sent it in the first place. */
  receive(m) {
    if (this.isHost) {
      if (m.to && m.to !== this.me) { if (this.cards[m.to] && !this.cards[m.to].away) this.link.send(m.to, m); return; }
      // Ours first: what they are about to hear of theirs comes after it.
      if (m.t === 'patch') this.flush();
      if (!m.to && m.t !== 'personal') for (const p of Object.values(this.cards)) if (p.id !== m.from && !p.away) this.link.send(p.id, m);
      if (m.t === 'patch') this.link.send(m.from, { t: 'ack', n: m.n, from: this.me });
    }
    this.hear(m);
  }

  hear(m) {
    const { sim, state } = this;
    switch (m.t) {
      case 'at': return this.onAt(m);
      case 'patch': return this.onPatch(m);
      case 'ack': return this.shared.acked(m.n);
      case 'beat': return this.onBeat(m);
      case 'act': return this.onAct(m);
      case 'join': return this.onJoin(m);
      case 'no':
        if (this.joining === m.f) { this.joining = null; if (state.fight?.id === m.f) state.fight = null; }
        this.pending = null;
        if (m.message) sim.emit({ type: 'say', text: m.message });
        return undefined;
      case 'again': if (state.fight?.id === m.f) this.tell(m.from, { t: 'join', f: m.f, ...this.mySelf() }); return undefined;
      case 'dawn': return this.onDawn(m.turn);
      case 'without': this.skipped = new Set(m.ids); return undefined;
      case 'personal': return this.onPersonal(m.from, m);
      case 'duel': return this.duels?.on(m);
      default: return this.onSay(m);
    }
  }

  // --------------------------------------------------------------- who is who

  /** Somebody is here. */
  add(card) { this.cards[card.id] = { q: 0, r: 0, turn: this.dawn, doing: 'up', hp: 1, maxHp: 1, levels: 0, ...this.cards[card.id], ...card, away: false }; return this.cards[card.id]; }
  /** Somebody has gone. Their fights and their fighters are seen to by those who are left. */
  gone(id) {
    const p = this.cards[id];
    if (!p || p.away) return;
    p.away = true;
    this.skipped.delete(id);
    const { state } = this;
    for (const f of Object.values(state.fights || {})) {
      if (!f.members?.includes(id)) continue;
      const left = f.members.filter(x => x !== id && (x === this.me || !this.cards[x]?.away)).sort();
      if (f.owner === id) {
        // The next of them takes it on. Each of the others says again how they stand.
        if (!left.length) { if (this.isHost) { this.letGo(f.id); this.flush(); } continue; }
        this.pending = null;
        if (left[0] === this.me) { Object.assign(f, { owner: this.me, members: [this.me], acted: [], down: (f.down || []).filter(x => x === this.me) }); this.copies.clear(); state.fight = f; fight.planAll(this.sim.world, this.side(f)); this.flush(); } else if (left.includes(this.me)) { this.joining = f.id; this.tell(left[0], { t: 'join', f: f.id, ...this.mySelf() }); }
      } else if (f.owner === this.me) { this.drop(f, id); this.settleRound(f); }
    }
    if (this.isHost) for (const [k, who] of Object.entries(state.busy || {})) if (who === id) delete state.busy[k];
  }

  get present() { return Object.values(this.cards).filter(p => !p.away); }
  /** In a race: how many camps each of you has burned. The Warlord's counts for two. */
  scores() {
    const out = { [this.me]: 0 };
    for (const c of this.sim.map) if (c.feature?.type === 'camp' && c.feature.burned && c.feature.by) out[c.feature.by] = (out[c.feature.by] || 0) + (c.feature.boss ? 2 : 1);
    return out;
  }
  /** Who has it, at the end: the most camps, and if that is a tie, whoever burned the Warlord's. */
  winner() {
    const s = this.scores(), most = Math.max(...Object.values(s)), top = Object.keys(s).filter(id => s[id] === most);
    const hold = [...this.sim.map].find(c => c.feature?.boss && c.feature.by)?.feature.by;
    return top.length > 1 && top.includes(hold) ? hold : top[0];
  }
  nameOf(id) { return id === this.me ? 'You' : this.cards[id]?.name || 'Somebody'; }

  /** How my own day is going: 'up', 'asleep', or 'done' with it. */
  get doing() { return this.sim.asleep ? 'asleep' : this.held ? 'done' : 'up'; }
  get held() { return this.state.turnProgress >= 1 && !this.mayPass(this.state); }
  last() { return this.dawn + LAST; }
  isDone(p) { return this.skipped.has(p.id) || (p.turn >= this.last() && p.doing !== 'up'); }
  get meDone() { return this.skipped.has(this.me) || (this.state.turn >= this.last() && this.doing !== 'up'); }
  /** The others whose day is still going, and who are awake to see it. */
  get others() { return this.present.filter(p => !this.isDone(p) && p.doing !== 'asleep'); }

  at() {
    const { state, player } = this;
    return { q: player.q, r: player.r, turn: state.turn, doing: this.doing, hp: state.hp, maxHp: maxHp(state), down: !!state.down, fight: state.fight?.id || (this.duels?.cur ? -1 : 0), fell: state.fellOn === dayOf(state).day, hand: state.worn?.hand || null, levels: Object.values(state.skills).reduce((n, s) => n + s.level, 0), idle: this.now() - this.touched > IDLE_MS };
  }
  /** Say where I am, if it has changed or it is a while since I did. `look` is for the eye only (net/). */
  sayWhere(look = null, force = false) {
    const m = { t: 'at', ...this.at(), look };
    const j = JSON.stringify(m), t = this.now();
    if (!force && (t - this.atSent < 90 || (j === this.lastAt && t - this.atSent < 2000))) return;
    this.lastAt = j;
    this.atSent = t;
    this.emit(m);
  }
  onAt(m) {
    const p = this.cards[m.from];
    if (!p) return;
    const { t, from, look, ...now } = m;
    void t; void from;
    Object.assign(p, now, { heard: this.now() });
    // Back again, and there is some of the day left.
    if (this.isHost && this.skipped.has(p.id) && !p.idle && p.turn < this.last()) { this.skipped.delete(p.id); this.emit({ t: 'without', ids: [...this.skipped] }); }
    this.onCard(p, look);
  }

  // ------------------------------------------------------------------ hours

  /** Is a raid due tonight, or under way? */
  raidToday() {
    const { raid } = this.state, m = moonOf({ turn: this.dawn });
    return m.duskAt < this.dawn + TURNS_PER_DAY && campsLeft(this.sim.map).length && !(raid?.stage === 'done' && raid.moon === m.moon) ? m : null;
  }
  /** May your next hour come yet? */
  mayPass(state) {
    const next = state.turn + 1;
    if (next > this.last()) return false;
    const m = next > this.dawn + 12 ? this.raidToday() : null;
    if (!m) return true;
    const slow = Math.min(...this.others.map(p => p.turn));
    return next <= Math.max(m.duskAt, slow + RAID_LEAD);
  }
  /** Who the next hour is waiting for. */
  waitingFor() {
    const up = this.others;
    if (this.state.turn >= this.last()) return up;
    const slow = Math.min(...up.map(p => p.turn));
    return up.filter(p => p.turn === slow);
  }
  waitWords() {
    if (this.cutOff()) return "I've lost the others. I'm trying to find them again.";
    const who = this.waitingFor().map(p => p.name);
    const names = who.length > 1 ? `${who.slice(0, -1).join(', ')} and ${who.at(-1)}` : who[0] || 'the others';
    return this.state.turn >= this.last() ? `My day's over. I'm waiting for ${names} to finish theirs.` : this.state.turn === this.dawn + 12 ? `It's nearly dark, and they're coming tonight. I should wait for ${names}.` : `I shouldn't get too far ahead tonight. I'm waiting for ${names}.`;
  }

  /** Which of the things out there go by my hours: [for advanceTurn]. */
  mine(player) {
    const others = this.others;
    return u => {
      const lead = u.leader && !u.post && (u.leader === this.me || others.some(p => p.id === u.leader)) ? u.leader : null;
      if (lead) return lead === this.me;
      const d = distance(u.q, u.r, player.q, player.r);
      return d <= NEAR && !others.some(p => { const e = distance(u.q, u.r, p.q, p.r); return e < d || (e === d && p.id < this.me); });
    };
  }
  /** And which go by nobody's. */
  get far() {
    const up = [...this.others, ...(this.meDone || this.sim.asleep ? [] : [{ id: this.me, q: this.player.q, r: this.player.r }])];
    return u => !(u.leader && !u.post && up.some(p => p.id === u.leader)) && !up.some(p => distance(u.q, u.r, p.q, p.r) <= NEAR);
  }
  /** How near the nearest of you is. */
  closest(at) { return Math.min(distance(at.q, at.r, this.player.q, this.player.r), ...this.present.map(p => distance(at.q, at.r, p.q, p.r))); }
  leaderOf(u) { return !u.leader || u.leader === this.me ? this.player : this.cards[u.leader] && !this.cards[u.leader].away ? this.cards[u.leader] : null; }

  /** The rules, at another hour than mine. */
  atHour(turn, fn) {
    const { state } = this, was = state.turn, up = state.turnProgress;
    state.turn = turn;
    try { return fn(); } finally { state.turn = was; state.turnProgress = up; }
  }

  /** The host's share: the hours that pass near nobody, the moon, and the morning. */
  work() {
    if (!this.isHost || this.working) return;
    this.working = true;
    try {
      const { sim, state } = this, { world } = sim;
      const turns = [...this.present.filter(p => !this.skipped.has(p.id)).map(p => p.turn), state.turn];
      const up = [...this.others.map(p => p.turn), ...(this.meDone || sim.asleep ? [] : [state.turn])];
      const slow = up.length ? Math.min(...up) : this.last();
      // They come at night, and it is not night until it is for everybody.
      const m = this.raidToday();
      const lead = Math.min(m && slow < m.duskAt ? m.duskAt - 1 : this.last(), Math.max(...turns));
      if (lead !== this.lead || slow > this.slow || state.raid?.stage === 'night') {
        this.lead = lead;
        const ev = [];
        this.atHour(lead, () => tickSchedule(world, state, ev, sim.rng));
        this.bring(ev);
      }
      while (this.slow < slow) { this.slow += 1; this.farHour(this.slow); }
      if (this.meDone && this.present.every(p => this.isDone(p)) && !this.stillFighting()) this.morning();
      this.flush();
    } finally { this.working = false; }
  }
  /** Somebody who has wandered off is no reason to leave a fight standing. */
  stillFighting() { return Object.values(this.state.fights || {}).some(f => !f.over && f.members.some(id => !this.skipped.has(id))); }

  farHour(turn) {
    const { sim, state, player } = this, { world } = sim;
    const ev = [];
    const changed = this.atHour(turn, () => {
      const out = burnFires(world, state, ev);
      if (turn % TURNS_PER_DAY === MIDNIGHT) cartsAtNight(world, state, player, sim.rng);
      stepAnimals(world, state, player, ev, sim.rng, { sleeping: true, mine: this.far });
      stepRaiders(world, state, player, ev, sim.rng, undefined, { mine: this.far, schedule: false });
      return out;
    });
    this.bring(ev, changed);
  }

  morning() {
    const { sim, state, player } = this, { world } = sim;
    const turn = this.dawn + TURNS_PER_DAY, ev = [];
    const changed = this.atHour(turn, () => {
      const out = [...burnFires(world, state, ev), ...farmDawn(world, state, ev, sim.rng)];
      stepAnimals(world, state, player, ev, sim.rng, { sleeping: true, mine: () => true });
      stepRaiders(world, state, player, ev, sim.rng, undefined, { mine: () => true });
      return out;
    });
    this.bring(ev, changed);
    this.flush();
    this.emit({ t: 'dawn', turn });
    this.onDawn(turn);
  }

  onDawn(turn) {
    const { sim, state } = this;
    const held = this.held;
    const behind = !sim.asleep && !held;
    this.skipped.clear();
    this.dawn = turn;
    if (behind) sim.overtaken(turn - 1);
    this.slow = Math.max(this.slow, turn);
    this.lead = null;
    for (const p of Object.values(this.cards)) if (!p.away) Object.assign(p, { turn: Math.max(p.turn, turn), doing: 'up' });
    if (held) sim.passHeld();
    sim.emit({ type: 'morning', turn });
  }

  /** They have all finished, and somebody has put their phone down. */
  canGoOn() { const w = this.waitingFor(); return this.held && w.length > 0 && w.every(p => p.idle); }
  goOn() { const ids = [...new Set([...this.skipped, ...this.waitingFor().filter(p => p.idle).map(p => p.id)])]; if (this.isHost) { this.skipped = new Set(ids); this.emit({ t: 'without', ids }); this.work(); } else this.emit({ t: 'without', ids }); }

  // ------------------------------------------------------------- the world

  /** What the world did, told here and to the others. */
  bring(events, changed = []) {
    const { sim } = this;
    for (const e of events) sim.happened(e);
    if (changed.length) sim.emit({ type: 'art', columns: changed });
  }
  /** What happened here, on its way to my own screen: the others see their part of it too. */
  publish(events) {
    const ev = events.filter(e => PUBLIC.has(e.type) && !e.other && !e.sent).map(e => this.plain(e));
    this.flush(ev);
  }
  plain(e) {
    const { column, revealed, mindLevels, levels, changed, gained, lost, ...rest } = e;
    void column; void revealed; void mindLevels; void levels; void changed; void gained; void lost;
    return copy({ who: this.me, ...rest });
  }
  /** Send what I have changed. */
  flush(ev = []) {
    for (const [id, f] of Object.entries(this.state.fights)) if (f.over) delete this.state.fights[id];
    const d = this.shared.diff();
    // What the host says is so from the moment it says it.
    if (this.isHost) this.shared.mine.clear();
    if (!d && !ev.length) return;
    this.emit({ t: 'patch', n: this.shared.sent, d: d || [], ev });
  }
  onPatch(m) {
    const { state, sim } = this;
    const mineFight = state.fight?.owner === this.me ? state.fight : null;
    let yieldTo = 0;
    const res = this.shared.apply(m.d, (what, v) => {
      if (!/^(units|animals):/.test(what)) return false;
      const id = +what.split(':')[1], u = (what[0] === 'u' ? state.units : state.animals).find(x => x.id === id);
      if (!u || !mineFight || u.engaged !== mineFight.id) return false;
      // In my fight. Somebody else's fight may have a better claim to it; anything else is late news.
      if (v?.engaged && v.engaged < mineFight.id && v.engaged !== mineFight.id) { yieldTo = v.engaged; return false; }
      this.shared.again(what);
      return true;
    });
    if (yieldTo && mineFight) this.merge(mineFight, yieldTo);
    this.reconcile();
    if (res.cols.length || res.art) sim.emit({ type: 'art', columns: res.cols, other: m.from });
    if (m.ev?.length) sim.others(m.ev, m.from);
    this.changed = true;
  }

  // --------------------------------------------------------------- fights

  /** A fight of mine has begun. */
  opened(f) {
    Object.assign(f, { owner: this.me, members: [this.me], acted: [], down: [], since: 0 });
    this.copies.clear();
    this.pending = null;
    this.state.fights[f.id] = f;
  }
  /** Everyone in it, as fight.js wants them: the one whose browser this is first. */
  side(f) {
    const out = [{ state: this.state, player: this.player }];
    for (const id of f?.members || []) { const c = id !== this.me && this.copies.get(id); if (c) out.push(c); }
    return out;
  }
  ups(f) { return f.members.filter(id => !f.down.includes(id)); }

  mySelf() {
    const you = {};
    for (const k of FIGHTING) if (this.state[k] !== undefined) you[k] = copy(this.state[k]);
    return { you, q: this.player.q, r: this.player.r };
  }
  /** Somebody else, standing in my browser for as long as the fight lasts. */
  standIn(id, m) {
    const own = this.state, state = {};
    for (const k of Object.keys(own)) if (!FIGHTING.includes(k)) Object.defineProperty(state, k, { get: () => own[k], set: v => { own[k] = v; }, enumerable: false, configurable: true });
    Object.assign(state, copy(m.you));
    Object.defineProperty(state, 'stats', { value: {}, writable: true });
    Object.defineProperty(state, 'dog', { value: null, writable: true });
    Object.defineProperty(state, 'taught', { value: [], writable: true });
    Object.defineProperty(state, 'me', { value: id });
    Object.defineProperty(state, 'party', { get: () => ({ ...this.cards, [this.me]: { id: this.me, q: this.player.q, r: this.player.r } }) });
    const c = { state, player: { q: m.q, r: m.r }, was: {} };
    for (const k of FIGHTING) c.was[k] = JSON.stringify(state[k]);
    this.copies.set(id, c);
    const p = this.cards[id];
    if (p) Object.assign(p, { q: m.q, r: m.r });
    return c;
  }
  /** What the fight has done to somebody else, to send them. */
  news() {
    const you = {}, at = {};
    for (const [id, c] of this.copies) {
      const out = {};
      for (const k of FIGHTING) { const j = JSON.stringify(c.state[k]); if (j !== c.was[k]) { out[k] = copy(c.state[k]) ?? null; c.was[k] = j; } }
      you[id] = out;
      at[id] = { q: c.player.q, r: c.player.r };
      if (this.cards[id]) Object.assign(this.cards[id], at[id], { hp: c.state.hp });
    }
    return { you, at };
  }
  /** Show a part of a round to everybody, me first. */
  round(f, events, extra = {}) {
    const news = this.news();
    const ev = events.filter(e => e.type !== 'fight').map(e => this.plain({ who: undefined, ...e }));
    this.flush();
    this.emit({ t: 'beat', f: f.id, ev, ...news, ...extra });
    for (const e of events) e.sent = true;
    this.sim.fought({ ok: true, events, turn: !!extra.turn, fell: !!extra.fell });
    this.flush();
  }

  /** You do one thing. */
  act(a) {
    const { sim, state, player } = this, { world } = sim;
    const f = state.fight;
    if (!f) return { ok: false, events: [], message: '' };
    if (state.down) return { ok: false, events: [], message: 'I can\u2019t get up by myself.' };
    if (this.acted) return { ok: false, events: [], message: this.roundWords() };
    this.touched = this.now();
    if (f.owner !== this.me) {
      this.pending = { a, f: f.id };
      this.tell(f.owner, { t: 'act', f: f.id, a, ...this.mySelf() });
      return { ok: true, waiting: true, events: [] };
    }
    if (f.members.length === 1) {
      const r = fight.beat(world, state, player, a, sim.rng);
      if (r.ok) sim.fought(r);
      return r;
    }
    const r = fight.act(world, state, player, a, sim.rng);
    if (!r.ok) return r;
    this.did(f, this.me, r.events);
    return { ok: true, waiting: !!state.fight && f.acted.length > 0, events: r.events };
  }
  /** Have I done my one thing this round? */
  get acted() { const f = this.state.fight; return !!f && (!!this.pending || (f.acted || []).includes(this.me)); }
  roundWords() { const f = this.state.fight, who = f ? this.ups(f).filter(id => !f.acted.includes(id) && id !== this.me).map(id => this.nameOf(id)) : []; return who.length ? `Waiting for ${who.join(' and ')}.` : ''; }

  did(f, id, events) {
    f.acted.push(id);
    if (f.acted.length === 1) this.firstAct = this.now();
    this.round(f, events, { by: id });
    this.settleRound(f);
  }
  /** Has everybody done something? Then they answer. */
  settleRound(f) {
    const { sim, state } = this, { world } = sim;
    if (f.over || f.owner !== this.me || state.fight !== f) return;
    if (fight.foes(state).length && (!f.acted.length || this.ups(f).some(id => !f.acted.includes(id)))) return;
    const side = this.side(f);
    const r = fight.answer(world, f, side, sim.rng);
    f.acted = [];
    f.down = side.filter(m => m.state.down).map(m => m.state.me);
    const standing = side.some(m => m.state.hp > 0);
    if (f.over && standing) for (const m of side) if (m.state.down) { m.state.down = false; m.state.hp = Math.max(1, m.state.hp); r.events.push({ type: 'gotUp', who: m.state.me }); }
    if (f.over && !standing) for (const m of side) m.state.down = false;
    // Clear of every one of them, and out of it.
    if (!f.over) for (const m of side.slice(1)) if (!m.state.down && !fight.foes(state).some(u => distance(u.q, u.r, m.player.q, m.player.r) <= 7)) r.events.push({ type: 'clear', who: m.state.me });
    this.round(f, r.events, { turn: r.turn, answered: true, fell: !standing });
    for (const e of r.events) if (e.type === 'clear') this.drop(f, e.who);
    // I am the one who got away: the next of them has it now.
    if (!f.over && state.fight === f && f.members.length > 1 && !state.down && !fight.foes(state).some(u => distance(u.q, u.r, this.player.q, this.player.r) <= 7)) this.handOver(f);
    this.flush();
  }
  drop(f, id) { f.members = f.members.filter(x => x !== id); f.acted = f.acted.filter(x => x !== id); f.down = f.down.filter(x => x !== id); this.copies.delete(id); }
  handOver(f) {
    const next = this.ups(f).find(id => id !== this.me);
    if (!next) return;
    f.owner = next;
    this.drop(f, this.me);
    this.copies.clear();
    this.state.fight = null;
    this.flush();
  }
  /** Two fights over the same raider are one fight, and the older has it. */
  merge(f, into) {
    const { state } = this;
    for (const u of fight.foes(state)) { u.engaged = into; }
    f.over = true;
    delete state.fights[f.id];
    const g = state.fights[into];
    state.fight = g || null;
    this.copies.clear();
    this.pending = null;
    if (g) { this.joining = into; this.tell(g.owner, { t: 'join', f: into, ...this.mySelf() }); }
    this.flush();
  }

  /** A friend is fighting right beside me. */
  joinNear() {
    const { state, player, sim } = this;
    if (state.fight || sim.asleep || this.mode === 'race') return false;
    for (const f of Object.values(state.fights)) {
      if (f.over || f.owner === this.me || this.cards[f.owner]?.away) continue;
      const near = [...state.units, ...state.animals].filter(u => u.hp > 0 && u.engaged === f.id && distance(u.q, u.r, player.q, player.r) <= JOIN);
      // Their foes are on me, or my friend is right here.
      const beside = f.members.some(id => this.cards[id] && !this.cards[id].away && distance(this.cards[id].q, this.cards[id].r, player.q, player.r) <= BESIDE);
      if (!near.length && !beside) continue;
      state.fight = f;
      state.reload = 0;
      this.joining = f.id;
      this.pending = null;
      this.tell(f.owner, { t: 'join', f: f.id, ...this.mySelf() });
      sim.emit({ type: 'fight', foes: near.map(u => u.id), surprise: false, with: this.nameOf(f.owner), sent: true });
      return true;
    }
    return false;
  }
  onJoin(m) {
    const f = this.state.fights[m.f];
    if (!f || f.over || f.owner !== this.me) return this.tell(m.from, { t: 'no', f: m.f });
    this.standIn(m.from, m);
    if (!f.members.includes(m.from)) f.members.push(m.from);
    if (m.you.down && !f.down.includes(m.from)) f.down.push(m.from);
    return this.round(f, [{ type: 'came', who: m.from }]);
  }
  onAct(m) {
    const f = this.state.fights[m.f];
    if (!f || f.over || f.owner !== this.me || !f.members.includes(m.from)) return this.tell(m.from, { t: 'no', f: m.f });
    if (f.acted.includes(m.from)) return undefined;
    const c = this.standIn(m.from, m);
    const r = fight.act(this.sim.world, c.state, c.player, m.a, this.sim.rng);
    if (!r.ok) return this.tell(m.from, { t: 'no', message: r.message });
    return this.did(f, m.from, r.events);
  }
  helpUp(id) {
    const m = this.side(this.state.fight).find(x => x.state.me === id);
    if (!m) return false;
    m.state.hp = 3;
    m.state.down = false;
    this.state.fight.down = this.state.fight.down.filter(x => x !== id);
    // Up, and with this round's beat still to come, or already spent.
    return true;
  }
  /** A part of a round, settled in somebody else's browser. */
  onBeat(m) {
    const { sim, state, player } = this;
    const you = m.you?.[this.me];
    if (!you) { sim.others(m.ev, m.from); this.changed = true; return; }
    this.joining = null;
    if (m.by === this.me || m.answered) this.pending = null;
    for (const [k, v] of Object.entries(you)) state[k] = v === null ? undefined : v;
    if (you.hp != null && state.hp > 0 && !state.down) state.down = false;
    const at = m.at?.[this.me];
    if (at && (at.q !== player.q || at.r !== player.r)) { player.q = at.q; player.r = at.r; }
    for (const e of m.ev) e.sent = true;
    sim.fought({ ok: true, events: m.ev, turn: m.turn, fell: m.fell, remote: true });
    this.reconcile();
    this.changed = true;
  }
  /** My fight is the one the others know about. */
  reconcile() {
    const { state } = this, f = state.fight;
    if (f) {
      const now = state.fights[f.id];
      if (!now || now.over || (now.owner !== this.me && !now.members.includes(this.me) && this.joining !== f.id)) {
        state.fight = null;
        this.pending = null;
        if (state.down) { state.down = false; state.hp = Math.max(1, state.hp); }
        this.sim.emit({ type: 'outOfIt', sent: true });
      } else if (now !== f) state.fight = now;
      if (state.fight && !state.fight.acted.includes(this.me) && state.fight.owner === this.me && !this.copies.size && state.fight.members.length > 1) for (const id of state.fight.members) if (id !== this.me) this.cards[id]?.away && this.drop(state.fight, id);
    } else for (const g of Object.values(state.fights)) if (!g.over && g.members?.includes(this.me)) state.fight = g;
    // Handed a fight to settle, by somebody who got clear of it.
    const mine = state.fight;
    if (mine && mine.owner === this.me && mine.members.some(id => id !== this.me && !this.copies.has(id))) for (const id of mine.members) if (id !== this.me && !this.copies.has(id)) this.tell(id, { t: 'again', f: mine.id });
  }

  // ------------------------------------------------------------ every moment

  /** Call often: a tenth of a second is plenty. */
  tick() {
    const { state, sim } = this, t = this.now();
    this.work();
    // An hour I was held back from.
    if (state.turnProgress >= 1 && !sim.asleep && this.mayPass(state) && !state.fight) sim.passHeld();
    const f = state.fight;
    if (f && f.owner === this.me && f.acted.length && t - this.firstAct > ROUND_MS) {
      for (const id of this.ups(f).filter(x => !f.acted.includes(x))) {
        const m = this.side(f).find(x => x.state.me === id);
        if (!m) { this.drop(f, id); continue; }
        const r = fight.act(sim.world, m.state, m.player, { do: 'guard' }, sim.rng);
        f.acted.push(id);
        this.round(f, [{ type: 'slow', who: id }, ...r.events], { by: id });
      }
      this.settleRound(f);
    }
    if (!f && !sim.asleep && !state.down) this.joinNear();
    this.duels?.tick();
    this.flush();
  }

  // ---------------------------------------------------------- coming, going

  /** Everything somebody needs to step into this world. */
  snapshot(id, kept = null) {
    const { sim, state, player } = this;
    this.flush();
    return { seed: sim.world.seed, map: { ...sim.map.toJSON(), tiles: undefined }, shared: sharedSlice(state, this.mode), dawn: this.dawn, mode: this.mode, free: !!state.free, at: kept?.at || { q: player.q, r: player.r }, personal: kept?.state || null, heard: kept?.heard || 0 };
  }
  personal() { return { t: 'personal', state: personalSlice(this.state, this.mode), at: { q: this.player.q, r: this.player.r } }; }
}
