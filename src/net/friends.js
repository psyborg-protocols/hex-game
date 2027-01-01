// friends.js
// Playing with friends, as the running game sees it: opening a room or coming
// into one, the others walking about your world, and what becomes of it all when
// somebody's connection goes.
//
// The rules of sharing a world are game/party.js; the lines between browsers are
// room.js. This ties the two to the screen.
//
// If the host goes, the world does not: everybody has a copy. Whoever came in
// next opens it again under the next address, the others follow, and the only
// thing anybody sees is a line saying so.

import { Player } from '../game/player.js';
import { Party, stepInto } from '../game/party.js';
import { personalSlice } from '../game/shared.js';
import { Sim } from '../game/sim.js';
import { dayOf, TURNS_PER_DAY } from '../game/state.js';
import { cloakColor } from '../render/player_sprite.js';
import { distance } from '../world/hexgrid.js';
import { openPeer, roomCode, peerIdFor, badLine, routeOf } from './transport.js';
import { HostRoom, GuestRoom, COLOR_IDS } from './room.js';
import { PlayerTrade, TradeReferee } from './trade.js';

const ID_KEY = 'hexquest.playerId', TAB_KEY = 'hexquest.tabPlayerId', NAME_KEY = 'hexquest.name';
const PERSONAL_MS = 20000;
/** How long a host who went without a goodbye is waited for, and how long each guest in turn has to open the world again. */
const HOLD = 9000, TURN = 9000;
const pause = ms => new Promise(r => setTimeout(r, ms));
/** How many times a world may pass from one host to the next before somebody has to send a new link. */
const MOST_MOVES = 5;

const keep = store => ({
  get(k) { try { return globalThis[store].getItem(k); } catch { return null; } },
  set(k, v) { try { globalThis[store].setItem(k, v); } catch { /* private: fine */ } },
  drop(k) { try { globalThis[store].removeItem(k); } catch { /* private: fine */ } },
});
const local = keep('localStorage'), tab = keep('sessionStorage');
const query = () => new URLSearchParams(globalThis.location?.search || '');

// ------------------------------------------------------------ who you are

let mine = null;
const freshId = () => `p-${Math.random().toString(36).slice(2, 10)}`;
/** The same in every room, so that a host knows you when you come back. A second tab is a second person. */
export function myId() {
  const asked = query().get('me');
  if (asked) return `p-${asked}`;
  const t = tab.get(TAB_KEY);
  if (t) return t;
  const id = local.get(ID_KEY) || mine || freshId();
  local.set(ID_KEY, id);
  mine = id;
  return id;
}
function anotherMe() { mine = freshId(); tab.set(TAB_KEY, mine); return mine; }
export const myName = () => query().get('me') || local.get(NAME_KEY) || '';
export const rememberName = name => local.set(NAME_KEY, name);

/** `?lag=200&drop=30`: a bad line on purpose, to see how the game stands it. */
const line = peer => badLine(peer, { lag: +query().get('lag') || 0, drop: +query().get('drop') || 0 });

/** The address a world moves to when its host has gone. */
const codeAt = (code, move) => (move ? `${code}-${move + 1}` : code);
export const linkFor = code => `${location.origin}${location.pathname}?join=${code}`;

/** This tab is in a room: loading the page again goes straight back in. */
const IN_KEY = () => `hexquest.in:${myId()}`;
export const wasIn = () => { try { return JSON.parse(tab.get(IN_KEY())); } catch { return null; } };
export const forgetIn = () => tab.drop(IN_KEY());
/** The link that brought me here is used up. */
function stayOut() { const u = new URL(location.href); if (u.searchParams.has('join')) { u.searchParams.delete('join'); history.replaceState(null, '', u); } }

/** My colour if it is free, or else any that is. */
export async function claimAny({ session, hello }, color) {
  let taken = hello.taken;
  for (;;) {
    const c = taken.includes(color) ? COLOR_IDS.find(x => !taken.includes(x)) : color;
    try { return await session.claim(c); } catch (e) { if (!e?.refused) throw e; taken = e.taken; }
  }
}

/**
 * Find a room by its code, or where it has moved to since. Resolves with
 * { session, hello, code, move }.
 *
 * All the addresses at once: it takes the go-between five seconds to say that
 * there is nobody at one of them, and a call waits there that long in case
 * somebody turns up.
 */
export async function knock(code, name, { moves = MOST_MOVES, from = 0, skip = -1, instead = false, timeout = 9000 } = {}) {
  const [base, n] = code.split('-');
  const peer = line(await openPeer());
  const doors = [];
  for (let move = Math.max(from, n ? +n - 1 : 0); move < moves; move++) if (move !== skip) doors.push({ move, session: new GuestRoom({ peer, hostId: peerIdFor(codeAt(base, move)), me: { id: myId(), name } }) });
  const leave = ({ session }) => { session.over = true; clearInterval(session.clock); session.conn?.close(); };
  const open = [];
  let said = null, last = null;
  await new Promise(done => {
    let waiting = doors.length, soon = null;
    // Somebody at one door. If there is somebody at another as well, they will say so directly.
    const heard = () => { if (!waiting) done(); else soon ||= setTimeout(done, 250); };
    peer.on('error', e => { for (const d of doors) if (`${e?.message}`.endsWith(d.session.hostId)) d.missing?.(e); });
    for (const d of doors) {
      Promise.race([d.session.connect({ timeout, instead }), new Promise((_, no) => { d.missing = no; })]).then(
        hello => { waiting -= 1; d.hello = hello; open.push(d); heard(); },
        e => { waiting -= 1; if (e.twice || /full/.test(e.message || '')) { said = e; heard(); } else { last = e; if (!waiting) done(); } },
      );
    }
    if (!doors.length) done();
  });
  // Where the most of you are; and of two the same, the later one.
  const best = open.sort((x, y) => y.hello.roster.length - x.hello.roster.length || y.move - x.move)[0];
  for (const d of doors) if (d !== best) leave(d);
  if (best) return { session: best.session, hello: best.hello, code: base, move: best.move };
  peer.destroy();
  if (said?.twice && !tab.get(TAB_KEY) && !query().get('me')) { anotherMe(); return knock(code, name, { moves, from, skip, instead, timeout }); }
  throw said || Object.assign(new Error('There\u2019s nobody at that address just now. Ask your friend if their game is open.'), { cause: last });
}

// ------------------------------------------------------------- the others

/** Somebody else on your screen: a traveller who does what they say they are doing. */
export class Other extends Player {
  constructor(map, card) { super(map, { q: card.q || 0, r: card.r || 0 }); this.card = card; this.seq = null; }
  show(p, look) {
    this.card = p;
    if (!look) return;
    const jump = !look.leg && distance(this.q, this.r, p.q, p.r) > 2;
    if (!this.leg?.beat || jump) { this.q = p.q; this.r = p.r; this.leg = look.leg ? { ...look.leg } : null; }
    this.path = (look.path || []).map(s => ({ q: s.q, r: s.r }));
    this.dir = look.dir || 'side';
    this.dir6 = look.dir6 || this.dir6;
    this.facing = look.facing || 1;
    this.seated = !!look.seated || !!p.down;
    this.equipped = look.gear || null;
    if (p.doing === 'asleep') this.sleepUntil = Infinity; else if (this.sleepUntil === Infinity) this.sleepUntil = this.animTime;
    if (look.act && look.act.at !== this.seq) { this.seq = look.act.at; this.triggerAction(look.act.kind, look.act.for || 0.55); }
    if (look.mood && look.mood.at !== this.moodAt) { this.moodAt = look.mood.at; this.playEmote(look.mood.kind); }
  }
}

// --------------------------------------------------------------- the room

export class Friends {
  /** @param g  the running game (main.js) */
  constructor(g) {
    this.g = g;
    this.room = null;
    this.party = null;
    this.code = null;
    this.move = 0;
    this.others = new Map();
    this.tags = new Map();
    /** Host: what everybody had, for when they come back: { id: { state, at, name, color, seat } }. */
    this.kept = {};
    this.trade = null;
    this.referee = new TradeReferee();
    this.beat = 0;
    this.toldAt = 0;
  }
  get active() { return !!this.party; }
  get isHost() { return !!this.room && this.room.role === 'host'; }
  get mode() { return this.party?.mode || null; }
  get roster() { return this.room?.roster || []; }
  get link() { return this.code ? linkFor(codeAt(this.code, this.move)) : null; }
  get me() { return this.party?.me || myId(); }
  taken() { return this.roster.filter(p => p.id !== this.me).map(p => p.color); }
  nameOf(id) { return this.roster.find(p => p.id === id)?.name || this.party?.cards[id]?.name || 'Somebody'; }

  // ------------------------------------------------------- opening a room

  /** Open this world to friends. Resolves with the link to send them. */
  async host({ mode = 'coop', name, color, code = null, move = 0, kept = null, seat = 0 }) {
    const { sim, state } = this.g;
    while (code && (sim.asleep || state.fight) && !this.g.over) await pause(400);
    if (sim.asleep || state.fight) throw new Error(state.fight ? 'Not in the middle of a fight. Try again when it\u2019s over.' : 'Not while I\u2019m asleep. Try again in the morning.');
    let peer = null;
    // The go-between can take a moment to notice that the page which had this address has gone.
    for (let k = 0; code && !peer && k < 5; k++) { if (k) await pause(900); try { peer = await openPeer(codeAt(code, move)); } catch { peer = null; } }
    if (!peer) { code = roomCode(); move = 0; peer = await openPeer(code); }
    Object.assign(this, { code, move, kept: kept || {} });
    rememberName(name);
    state.playerColor = color;
    this.start(new HostRoom({ peer: line(peer), mode, me: { id: myId(), name, color, seat }, known: this.kept, snapshot: id => this.party.snapshot(id, this.kept[id]) }), { mode, hostId: myId(), dawn: Math.floor((state.turn || 0) / TURNS_PER_DAY) * TURNS_PER_DAY, seat });
    return this.link;
  }

  /** You have been let in (ui/join_screen.js), and the game is running on what the host sent. */
  enter({ session, welcome, code, move = 0 }) {
    Object.assign(this, { code, move });
    this.g.state.playerColor = welcome.you.color;
    this.start(session, { mode: welcome.mode, hostId: welcome.roster.find(p => p.host).id, dawn: welcome.snapshot.dawn, seat: welcome.you.seat });
    for (const p of welcome.roster) if (p.id !== this.me) this.meet(p);
    session.listen();
    this.sendPersonal();
  }

  start(room, { mode, hostId, dawn, seat }) {
    const { g } = this;
    this.room = room;
    const card = { id: myId(), name: room.meCard?.name || myName() || 'Wanderer', color: g.state.playerColor, seat };
    this.party = new Party({ sim: g.sim, me: card, hostId, mode, dawn, link: room });
    this.party.onCard = (p, look) => this.others.get(p.id)?.show(p, look);
    this.party.onPersonal = (id, m) => { this.kept[id] = { ...this.kept[id], state: m.state, at: m.at }; };
    this.party.onSay = m => this.onSay(m);
    this.party.cutOff = () => !!this.cutOff && Date.now() - this.cutOff > 4000;
    // Whatever is told on this screen, the others see their part of.
    g.sim.drain = () => { const e = Sim.prototype.drain.call(g.sim); this.party?.publish(e); return e; };
    room.on('message', (from, m) => { m.from = from === undefined ? m.from : this.isHost ? from : m.from; this.party?.receive(m); });
    room.on('roster', () => this.onRoster());
    room.on('shaky', id => this.shaky(id || hostId, true));
    room.on('steady', id => this.shaky(id || hostId, false));
    if (room.role === 'host') {
      room.on('join', c => { this.kept[c.id] = { ...this.kept[c.id], name: c.name, color: c.color, seat: c.seat }; this.meet(c); g.game.ui.murmur(`${c.name} is here.`, { tone: 'good', ms: 4600 }); });
      room.on('leave', id => this.part(id));
    } else room.on('over', why => this.hostGone(why));
    this.onRoster();
    g.game.syncPlayerGear();
    tab.set(IN_KEY(), JSON.stringify({ role: room.role, code: this.code, move: this.move, name: card.name, color: card.color }));
    // A tab nobody is looking at draws nothing, but the others are still playing.
    clearInterval(this.clock);
    this.workedAt = Date.now();
    this.clock = setInterval(() => { if (Date.now() - this.workedAt > 800) this.work(); }, 500);
  }

  meet(card) {
    const p = this.party.add(card);
    if (card.q === undefined && !p.heard) { p.q = this.g.player.q; p.r = this.g.player.r; }
    const o = this.others.get(card.id) || new Other(this.g.map, p);
    o.card = p;
    o.equipped ||= { cloak: true, color: card.color };
    p.shaky = false;
    this.others.set(card.id, o);
    this.tag(card);
    this.tags.get(card.id)?.el.classList.remove('shaky');
  }
  part(id, quiet = false) {
    const name = this.nameOf(id);
    this.party?.gone(id);
    this.others.delete(id);
    const t = this.tags.get(id);
    if (t) { t.el.remove(); this.g.game.ui.anchors = this.g.game.ui.anchors.filter(a => a !== t); this.tags.delete(id); }
    if (this.trade?.them === id) this.endTrade('they left');
    if (!quiet) this.g.game.ui.notify(`${name} has left.`, 4200);
  }
  onRoster() {
    const { party, room, g } = this;
    if (!party || !room) return;
    const here = new Set(room.roster.map(p => p.id));
    for (const id of [...this.others.keys()]) if (!here.has(id)) this.part(id);
    for (const p of room.roster) {
      if (p.id === this.me) { if (g.state.playerColor !== p.color) { g.state.playerColor = p.color; g.game.syncPlayerGear(); } continue; }
      if (!this.others.has(p.id)) { this.meet(p); if (!this.isHost && party.sim.state.time > 3) g.game.ui.murmur(`${p.name} is here.`, { tone: 'good', ms: 4600 }); } else { Object.assign(party.cards[p.id], p); this.tag(p); }
    }
    g.game.ui.updateHud();
    if (['friends', 'menu'].includes(g.game.ui.openPanelName)) g.game.ui.refreshPanel();
  }

  /** A name over somebody's head, in their colour. */
  tag(card) {
    if (typeof document === 'undefined') return;
    const { ui } = this.g.game;
    let t = this.tags.get(card.id);
    if (!t) {
      const el = document.createElement('div');
      el.className = 'nametag';
      ui.worldspace.appendChild(el);
      t = { el, pos: () => { const p = this.others.get(card.id)?.pos || { x: 0, y: 0 }; return { x: p.x, y: p.y + 2 }; } };
      ui.anchors.push(t);
      this.tags.set(card.id, t);
    }
    const c = cloakColor(card.color).cloak;
    t.el.textContent = card.name;
    t.el.style.setProperty('--tag', c.l);
    t.el.style.setProperty('--tag-edge', c.o);
    t.w = t.h = 0;
  }
  shaky(id, is) {
    const p = this.party?.cards[id];
    if (p) p.shaky = is;
    this.tags.get(id)?.el.classList.toggle('shaky', is);
    if (!this.isHost) this.cutOff = is ? Date.now() : 0;
    this.g.game.ui.updateHud();
  }

  // ------------------------------------------------------- the host is gone

  async hostGone(why) {
    const { party, room, g } = this;
    if (!party || this.leaving) return;
    const name = this.nameOf(party.hostId), old = party.hostId;
    const guests = room.roster.filter(p => !p.host).sort((a, b) => a.seat - b.seat), mine = Math.max(0, guests.findIndex(p => p.id === this.me));
    this.moving = true;
    this.cutOff ||= Date.now();
    const closed = why === 'closed';
    if (why !== 'lost') g.game.ui.notify(closed ? `${name} has left the game.` : why === 'brb' ? `${name}'s page has closed. I'll wait a moment in case they come back.` : `The connection to ${name} is gone.`, 5200, 'bad');
    // Unless they said goodbye, they may be back: try the old door first. (Lost without a word,
    // and they have been tried for long enough already: room.js.) After that the
    // world is opened again by whoever came in next, and the others look for it there.
    const from = closed ? this.move + 1 : this.move;
    const mineAt = Date.now() + (why === 'lost' ? 30000 : closed || why === 'gone' ? 0 : HOLD) + mine * TURN;
    // One long call and not many short ones: it waits at their door until they have opened it.
    while (this.moving && Date.now() < mineAt) {
      try { await this.follow(from, from + 2, Math.max(1500, mineAt - Date.now())); return; } catch { await pause(300); }
    }
    if (this.moving && await this.takeOver(old)) return;
    // Somebody else has opened it in the meantime.
    for (const until = Date.now() + TURN; this.moving && Date.now() < until;) { try { await this.follow(from); return; } catch { await pause(700); } }
    if (this.moving) this.alone('Nobody else can be reached. I can go on alone in this world, and everything in it is as it was.');
  }
  /** The world goes on from here. */
  async takeOver(old) {
    const { party, g, room } = this;
    const move = this.move + 1, { name, seat, color } = party.card;
    let peer;
    try { peer = await openPeer(codeAt(this.code, move)); } catch { return false; }
    if (!this.moving) { peer.destroy(); return false; }
    const known = Object.fromEntries(room.roster.map(p => [p.id, { ...this.kept[p.id], name: p.name, color: p.color, seat: p.seat }]));
    room.close();
    const r = new HostRoom({ peer: line(peer), mode: party.mode, me: { id: this.me, name, color: color || g.state.playerColor, seat }, known, snapshot: id => this.party.snapshot(id, this.kept[id]) });
    for (const id of [...this.others.keys()]) this.part(id, true);
    Object.assign(this, { room: null, move, kept: known, moving: false, cutOff: 0 });
    party.gone(old);
    const { mode, dawn } = party;
    party.leave();
    this.party = null;
    this.start(r, { mode, hostId: this.me, dawn, seat });
    if (Object.keys(known).length > 2) g.game.ui.notify('The world has moved to this browser. The others are coming back in.', 6000);
    g.game.save?.(true);
    return true;
  }
  /** Go after the world to wherever it is now. */
  async follow(from, moves = from + 2, timeout = 5000) {
    const { party } = this;
    const found = await knock(this.code, party.card.name, { from, moves, instead: true, timeout });
    if (!this.moving) { found.session.close(); return; }
    await this.goTo(found);
  }
  async goTo(found) {
    const { party, g } = this;
    const welcome = await claimAny(found, g.state.playerColor);
    if (!this.party) { found.session.close(); return; }
    // I know better than they do what I had on me.
    const snap = { ...welcome.snapshot, personal: JSON.parse(JSON.stringify(personalSlice(g.state, party.mode))), at: { q: g.player.q, r: g.player.r } };
    this.moving = false;
    this.leaving = true;
    g.game.restart({ restored: stepInto(snap), room: { ...found, welcome: { ...welcome, snapshot: snap } } });
  }
  /**
   * A host with nobody left. Perhaps they have all gone; or I was the one who was
   * away (a phone asleep in a pocket), and the world has moved on without me.
   * Then I go after it, as a guest.
   */
  async lookAround() {
    if (this.looking) return;
    this.looking = true;
    try {
      const { move } = this, found = await knock(this.code, this.party.card.name, { from: Math.max(0, move - 1), moves: move + 3, skip: move, instead: true, timeout: 7000 });
      if (this.party && this.isHost && this.roster.length < 2 && (found.move > move || found.hello.roster.length > 1)) await this.goTo(found); else found.session.close();
    } catch { /* then it is mine */ } finally { this.looking = false; }
  }
  alone(text) {
    this.leave();
    this.g.game.save();
    this.g.game.ui.openPanel('message', { title: 'On my own again', html: `<p>${text}</p>`, buttons: [{ label: 'Carry on' }] });
  }

  /** Leave the room, or close it. The world stays with you. */
  leave() {
    if (!this.party) return;
    if (!this.leaving) { forgetIn(); stayOut(); }
    this.leaving = true;
    this.moving = false;
    clearInterval(this.clock);
    if (!this.isHost) this.sendPersonal();
    const { room, party, g } = this;
    for (const t of this.tags.values()) { t.el.remove(); g.game.ui.anchors = g.game.ui.anchors.filter(a => a !== t); }
    this.tags.clear();
    this.others.clear();
    party.leave();
    delete g.sim.drain;
    room?.close();
    Object.assign(this, { party: null, room: null, code: null, move: 0, trade: null, leaving: false, cutOff: 0 });
    g.game.syncPlayerGear();
  }

  // ------------------------------------------------------------ every frame

  look() {
    const { player } = this.g;
    const a = player.actionAnim, m = player.emote;
    return {
      leg: player.leg && !player.leg.beat ? { from: player.leg.from, to: player.leg.to, t: +player.leg.t.toFixed(2), duration: player.leg.duration } : null,
      path: player.path.slice(0, 6).map(s => ({ q: s.q, r: s.r })),
      dir: player.dir, dir6: player.dir6, facing: player.facing, seated: !!player.seated,
      act: a ? { kind: a.kind, at: +a.start.toFixed(2), for: +(a.until - a.start).toFixed(2) } : null,
      mood: m && player.animTime < m.until ? { kind: m.kind, at: +m.start.toFixed(2) } : null,
      gear: player.equipped,
    };
  }
  /** What everybody else is doing, and what I am. */
  tick(dt) {
    const { party, g } = this;
    if (!party) return;
    for (const o of this.others.values()) o.update(dt);
    this.beat += dt;
    if (this.beat >= 0.1) { this.beat = 0; this.work(); }
  }
  work() {
    const { party, g } = this;
    this.workedAt = Date.now();
    if (party) {
      party.tick();
      party.sayWhere(this.look());
      if (!this.isHost && Date.now() - this.toldAt > PERSONAL_MS) this.sendPersonal();
      const t = this.trade;
      if (t?.status === 'open') { const o = party.cards[t.them]; if (!o || o.away || distance(o.q, o.r, g.player.q, g.player.r) > 2) this.endTrade('we got too far apart'); }
      if (!this.isHost || this.roster.length > 1) this.lonely = 0;
      else if (Object.keys(party.cards).length) {
        this.lonely ||= Date.now();
        const since = Date.now() - this.lonely;
        if (since < 90000 && since > 1000 && Date.now() - (this.lookedAt || 0) > 6000) { this.lookedAt = Date.now(); this.lookAround(); }
      }
    }
  }
  /** The page is closing, or loading again. */
  brb() {
    if (!this.party) return;
    if (!this.isHost) this.sendPersonal();
    this.room?.brb();
    const was = wasIn();
    if (was) tab.set(IN_KEY(), JSON.stringify({ ...was, left: Date.now() }));
  }
  /** How each of my lines runs, for whoever is looking for what is wrong with one: [[name, 'direct' | 'relay' | 'tab' | '']...]. */
  async routes() {
    const { room } = this, lines = !room ? [] : this.isHost ? [...room.players.values()].filter(p => p.line).map(p => [p.name, p.line.conn]) : [[this.nameOf(this.party.hostId), room.line?.conn]];
    return Promise.all(lines.map(async ([name, conn]) => [name, await routeOf(conn).catch(() => '')]));
  }
  /** Something the page did that the rules do not see. */
  touched() { if (this.party) this.party.touched = Date.now(); }
  sendPersonal() { if (!this.party || this.isHost || !this.room) return; this.toldAt = Date.now(); this.party.tell(this.party.hostId, this.party.personal()); }
  /** What a kept game needs, to open the room again. */
  save() { const { party } = this; return { role: this.room.role, me: this.me, mode: this.mode, code: this.code, move: this.move, name: party.card.name, color: this.g.state.playerColor, seat: party.card.seat, kept: this.isHost ? this.kept : null, friends: [...new Set([...this.roster.map(p => p.id), ...Object.keys(this.kept)])].filter(id => id !== this.me).map(id => this.kept[id]?.name || this.nameOf(id)) }; }

  recolor(color) {
    if (this.taken().includes(color)) return false;
    if (this.isHost) this.room.recolor(this.me, color); else this.party.tell(this.party.hostId, { t: 'recolor', color });
    return true;
  }

  onSay(m) {
    if (m.t === 'recolor' && this.isHost) this.room.recolor(m.from, m.color);
    if (m.t === 'bye' && this.isHost) this.room.leave(m.from);
    if (m.t === 'trade') this.onTrade(m);
  }

  /** For the corner of the screen: everybody, and how far through their day they are. */
  rows() {
    const { party } = this;
    if (!party) return [];
    const say = (turn, doing, p) => (p?.shaky ? 'connecting\u2026' : doing === 'asleep' ? 'asleep' : doing === 'done' ? 'waiting' : clockWords(turn));
    const scores = this.mode === 'race' ? party.scores() : null;
    return this.roster.map(p => { const me = p.id === this.me, c = party.cards[p.id]; return { id: p.id, name: me ? `${p.name} (you)` : p.name, color: cloakColor(p.color), when: me ? say(this.g.state.turn, party.doing) : say(c?.turn || 0, c?.doing, c), resting: me ? party.doing !== 'up' : c?.doing !== 'up', hp: me ? null : c ? c.hp / Math.max(1, c.maxHp) : 1, down: !!c?.down, score: scores ? scores[p.id] || 0 : null }; });
  }

  // --------------------------------------------------------------- trading

  /** Somebody beside you whom you could trade with. */
  beside() { const { party, g } = this; return party && !this.cutOff ? party.present.filter(p => !p.shaky && distance(p.q, p.r, g.player.q, g.player.r) <= 1 && p.doing !== 'asleep' && !p.down && !(p.fight < 0)) : []; }
  toTrade(id, m) { this.party.tell(id, { t: 'trade', ...m }); }
  openTrade(withId) {
    if (['open', 'ready'].includes(this.trade?.status)) return;
    const id = `${this.me}:${Date.now()}`;
    this.trade = new PlayerTrade({ id, me: this.me, them: withId });
    this.toTrade(withId, { id, op: 'open' });
    this.g.game.ui.openPanel('swap');
  }
  tradeOffer(items, gold) { const tr = this.trade; if (!['open', 'ready'].includes(tr?.status)) return; this.toTrade(tr.them, { id: tr.id, ...tr.setMine(items, gold) }); this.tradeChanged(); }
  tradeAccept() { const tr = this.trade; if (tr?.status !== 'open') return; this.toTrade(tr.them, { id: tr.id, ...tr.accept() }); if (tr.both) this.tradeReady(); this.tradeChanged(); }
  /** Both have said yes: the host hears from each that they still can, and tells both to go ahead. */
  tradeReady() { const tr = this.trade, res = tr.check(this.g.state); tr.status = 'ready'; this.toTrade(this.party.hostId, { id: tr.id, op: 'ready', ok: res.ok, reason: res.reason, both: [tr.me, tr.them] }); }
  endTrade(why = '') { const tr = this.trade; if (!['open', 'ready'].includes(tr?.status)) return; tr.status = 'cancelled'; tr.note = why; this.toTrade(tr.them, { id: tr.id, op: 'cancel', reason: why }); this.tradeChanged(); }
  tradeChanged() { const { ui } = this.g.game; if (ui.openPanelName === 'swap') ui.refreshPanel(); }
  onTrade(m) {
    const { ui } = this.g.game, { from } = m;
    if (m.op === 'ready' && this.isHost) {
      const v = this.referee.onReady(m.id, from, m);
      if (v) for (const p of m.both || []) this.toTrade(p, { id: m.id, op: v.verdict === 'commit' ? 'commit' : 'cancel', reason: v.reason });
      return;
    }
    if (m.op === 'open') {
      if (['open', 'ready'].includes(this.trade?.status) || this.g.state.fight || this.g.sim.asleep) { this.toTrade(from, { id: m.id, op: 'cancel', reason: 'they\u2019re busy' }); return; }
      this.trade = new PlayerTrade({ id: m.id, me: this.me, them: from });
      if (ui.openPanelName) ui.murmur(`${this.nameOf(from)} wants to trade.`, { ms: 5000 }); else ui.openPanel('swap');
      return;
    }
    const tr = this.trade;
    if (!tr || tr.id !== m.id) return;
    if (m.op === 'offer') tr.onOffer(m);
    if (m.op === 'accept') { tr.onAccept(m); if (tr.both && tr.status === 'open') this.tradeReady(); }
    if (m.op === 'cancel') { tr.status = 'cancelled'; tr.note = m.reason || ''; }
    if (m.op === 'commit') { const got = tr.execute(this.g.state); ui.murmur(got.length ? `We traded. I got ${got.join(', ')}.` : 'We traded.', { tone: 'good', ms: 5000 }); this.g.game.afterChange(); }
    this.tradeChanged();
  }
}

/** "morning", "afternoon": roughly where somebody is in their day. */
export function clockWords(turn) {
  const t = dayOf({ turn }).turnInDay;
  return t < 4 ? 'morning' : t < 8 ? 'midday' : t < 12 ? 'afternoon' : t < 15 ? 'evening' : t < 21 ? 'night' : 'before dawn';
}
