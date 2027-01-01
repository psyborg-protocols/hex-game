// room.js
// A room: one host, up to three guests, and lines between them that hold.
//
// Coming in:  guest -> hello {id, name}
//             host  -> colors {taken, mode, roster}            (or full, or twice)
//             guest -> claim {color}
//             host  -> welcome {you, mode, roster, snapshot}   (or refused)
// Colours are first come, first served, and the host says who was first.
//
// After that everything goes through a Line: each message has a number, and is
// kept until the other side says it has it. A browser that loses its connection
// for a moment (a lift, a tunnel, wifi to mobile) connects again, says how far it
// had got, and is sent the rest: nothing is lost, and nobody has to notice. If it
// is away for longer than PATIENCE the others go on without it, and it comes in
// again by the front door, with everything it had.

import { CLOAK_COLORS } from '../render/player_sprite.js';
import { pack, unpack, peerIdFor } from './transport.js';

export const MAX_PLAYERS = 4;
export const COLOR_IDS = CLOAK_COLORS.map(c => c.id);
/** How long a broken line is waited for. */
export const PATIENCE = 20000;
const BEAT = 1500;          // something is said at least this often
const SILENT = 6000;        // and when nothing has been heard for this long, the line is dead
const AGAIN = 1200;         // between tries to connect
const RINGS = 6000;         // and how long one of them may take
const BRB = 9000;           // for somebody whose page closed: they may only be loading it again
const NOBODY = 8000;        // there is nobody at the host's address, and has not been for this long

const now = () => Date.now();
const secret = () => Math.random().toString(36).slice(2, 12);

/** A conversation that outlives its connections. */
export class Line {
  constructor(hear, id = secret()) { Object.assign(this, { hear, id, out: [], said: 0, heard: 0, conn: null, heardAt: now(), saidAt: 0 }); }
  get up() { return !!this.conn; }
  send(m) {
    this.said += 1;
    this.out.push([this.said, m]);
    this.pass(this.said, m);
  }
  pass(n, m) { if (!this.conn) return; this.saidAt = now(); try { this.conn.send(m === undefined ? { a: this.heard } : { n, a: this.heard, m }); } catch (e) { console.warn('The line would not take this', e); this.conn = null; } }
  /** Nothing to say, but still here. */
  beat() { if (this.conn && now() - this.saidAt > BEAT) this.pass(); }
  /** On a new connection, whose other end has heard up to `got`. */
  attach(conn, got) {
    this.conn = conn;
    this.heardAt = now();
    this.out = this.out.filter(([n]) => n > got);
    for (const [n, m] of this.out) this.pass(n, m);
  }
  take(d) {
    this.heardAt = now();
    if (d.a) while (this.out.length && this.out[0][0] <= d.a) this.out.shift();
    if (d.n === undefined || d.n !== this.heard + 1) return;     // heard it before
    this.heard = d.n;
    this.hear(d.m);
  }
}

class Emitter {
  constructor() { this.handlers = {}; }
  on(ev, fn) { (this.handlers[ev] ||= []).push(fn); return this; }
  say(ev, ...a) { for (const h of [...(this.handlers[ev] || [])]) h(...a); }
}
const card = p => ({ id: p.id, name: p.name, color: p.color, seat: p.seat, host: !!p.host });

// ================================================================== host

export class HostRoom extends Emitter {
  /**
   * @param o.peer      an open peer (transport.js)
   * @param o.me        { id, name, color, seat }
   * @param o.snapshot  (id) => the world for somebody to step into
   * @param o.known     { id: { color, seat, name } }: who has been here before
   */
  constructor({ peer, mode, me, snapshot, known = {}, max = MAX_PLAYERS }) {
    super();
    Object.assign(this, { role: 'host', peer, mode, snapshot, known, max, me: me.id, meCard: me });
    this.players = new Map([[me.id, { ...me, seat: me.seat || 0, host: true, here: true }]]);
    this.coming = new Map();
    peer.on('connection', c => this.accept(c));
    this.clock = setInterval(() => this.watch(), 500);
  }
  get roster() { return [...this.players.values()].filter(p => p.here).map(card); }
  taken(but = null) { return [...this.players.values()].filter(p => p.here && p.id !== but).map(p => p.color); }
  seatFor(id) { const was = this.players.get(id)?.seat ?? this.known[id]?.seat; if (was != null) return was; const used = new Set([...this.players.values(), ...Object.values(this.known)].map(p => p.seat)); let n = 1; while (used.has(n)) n++; return n; }

  accept(conn) {
    conn.on('data', d => this.onData(conn, d));
    const gone = () => { this.coming.delete(conn); for (const p of this.players.values()) if (p.line?.conn === conn) { p.line.conn = null; p.lostAt = now(); this.say('shaky', p.id); } };
    conn.on('close', gone);
    conn.on('error', gone);
  }
  onData(conn, d) {
    if (!d || typeof d !== 'object') return;
    if (d.t === undefined) { for (const p of this.players.values()) if (p.line?.conn === conn) p.line.take(d); return; }
    if (d.t === 'hello') { this.hello(conn, d); return; }
    if (d.t === 'claim') this.claim(conn, d);
  }
  hello(conn, d) {
    const id = String(d.id || ''), p = this.players.get(id);
    // The same conversation, on a new connection.
    if (d.line) {
      if (p?.here && p.line?.id === d.line) { const old = p.line.conn; p.line.conn = null; if (old && old !== conn) old.close(); conn.send({ t: 'again', got: p.line.heard }); p.line.attach(conn, d.got || 0); this.say('steady', id); } else conn.send({ t: 'lost' });
      return;
    }
    if (p?.here && p.line?.up && now() - p.line.heardAt < SILENT && !d.instead) { conn.send({ t: 'twice' }); return; }
    if (!p?.here && this.roster.length >= this.max) { conn.send({ t: 'full', max: this.max }); return; }
    this.coming.set(conn, { id, name: String(d.name || 'Wanderer').slice(0, 20) });
    conn.send({ t: 'colors', taken: this.taken(id), mode: this.mode, roster: this.roster, before: p?.color || this.known[id]?.color || null });
  }
  async claim(conn, d) {
    const j = this.coming.get(conn);
    if (!j) return;
    const color = String(d.color);
    if (!COLOR_IDS.includes(color) || this.taken(j.id).includes(color)) { conn.send({ t: 'refused', color, taken: this.taken(j.id) }); return; }
    if (!this.players.get(j.id)?.here && this.roster.length >= this.max) { conn.send({ t: 'full', max: this.max }); return; }
    this.coming.delete(conn);
    if (this.players.get(j.id)?.here) this.leave(j.id);
    const p = { id: j.id, name: j.name, color, seat: this.seatFor(j.id), host: false, here: true };
    // What happens in the world from here on goes into the line, and is waiting for them when they have read the snapshot.
    const snap = this.snapshot(j.id);
    // Their page is closing. If it was only a reload, they are back in a moment.
    p.line = new Line(m => { if (m.t === 'brb') { p.line.conn = null; p.lostAt = now() - PATIENCE + BRB; this.say('shaky', p.id); } else this.say('message', p.id, m); });
    this.players.set(p.id, p);
    this.say('join', card(p));
    this.tellRoster(p.id);
    const snapshot = await pack(snap);
    conn.send({ t: 'welcome', you: card(p), mode: this.mode, roster: this.roster, snapshot, line: p.line.id });
    p.line.attach(conn, 0);
    this.say('roster', this.roster);
  }
  recolor(id, color) {
    const p = this.players.get(id);
    if (!p || !COLOR_IDS.includes(color) || this.taken(id).includes(color)) return false;
    p.color = color;
    this.tellRoster();
    this.say('roster', this.roster);
    return true;
  }
  tellRoster(but = null) { for (const p of this.players.values()) if (p.here && p.line && p.id !== but) p.line.send({ t: 'roster', roster: this.roster }); }
  send(id, m) { const p = this.players.get(id); if (p?.here && p.line) p.line.send(m); }

  /** Lines that have gone quiet, and people who have been gone too long. */
  watch() {
    // The go-between may have lost us; without it nobody new can find the room.
    if (this.peer.disconnected && !this.peer.destroyed && now() - (this.calledAt || 0) > 5000) { this.calledAt = now(); try { this.peer.reconnect?.(); } catch { /* next time */ } }
    for (const p of this.players.values()) {
      if (!p.here || !p.line) continue;
      p.line.beat();
      if (p.line.up && now() - p.line.heardAt > SILENT) { const c = p.line.conn; p.line.conn = null; p.lostAt = now(); c.close(); this.say('shaky', p.id); }
      if (!p.line.up && now() - (p.lostAt || p.line.heardAt) > PATIENCE) this.leave(p.id);
    }
  }
  /** Gone, for now or for good. */
  leave(id) {
    const p = this.players.get(id);
    if (!p?.here || p.host) return;
    p.here = false;
    p.line?.conn?.close();
    p.line = null;
    this.say('leave', id);
    this.tellRoster();
    this.say('roster', this.roster);
  }
  /** This page is closing, perhaps only to load again. There is time for one word. */
  brb() { for (const p of this.players.values()) p.line?.send({ t: 'brb' }); }
  close() {
    clearInterval(this.clock);
    for (const p of this.players.values()) p.line?.send({ t: 'closing' });
    setTimeout(() => this.peer.destroy(), 400);
  }
}

// ================================================================= guest

export class GuestRoom extends Emitter {
  constructor({ peer, hostId, me }) {
    super();
    Object.assign(this, { role: 'guest', peer, hostId, meCard: me, me: me.id, roster: [], mode: null, line: null, conn: null, over: false, nobody: 0 });
    peer.on('error', e => { if (/unavailable/i.test(`${e?.type}`) && `${e.message}`.endsWith(hostId) && this.line && !this.line.up) { this.nobody += 1; this.conn = null; } });
    this.clock = setInterval(() => this.watch(), 400);
  }
  /** Connect and say hello. Resolves with { taken, mode, roster, before }. */
  connect({ timeout = 15000, instead = false } = {}) {
    return new Promise((resolve, reject) => {
      const conn = this.dial();
      const timer = setTimeout(() => reject(new Error('Nobody answered. Check the link, and that your friend still has the game open.')), timeout);
      const fail = e => { clearTimeout(timer); reject(e); };
      conn.on('open', () => conn.send({ t: 'hello', id: this.me, name: this.meCard.name, instead }));
      conn.on('error', e => fail(e instanceof Error ? e : new Error(String(e?.message || e))));
      this.first = d => {
        if (d.t === 'colors') { clearTimeout(timer); this.mode = d.mode; this.roster = d.roster; resolve(d); }
        if (d.t === 'full') fail(new Error(`That game is full. ${d.max} can play at once.`));
        if (d.t === 'twice') fail(Object.assign(new Error('You are already in this game in another tab.'), { twice: true }));
      };
    });
  }
  dial() {
    const conn = this.peer.connect(this.hostId, { reliable: true });
    this.conn = conn;
    conn.on('data', d => { if (this.conn === conn) this.onData(conn, d); });
    const gone = () => { if (this.conn !== conn) return; this.conn = null; if (this.line?.conn === conn) { this.line.conn = null; this.lostAt ||= now(); this.say('shaky'); } };
    conn.on('close', gone);
    conn.on('error', gone);
    return conn;
  }
  /** Ask for a colour. Resolves with the welcome, its snapshot unpacked; or rejects with { refused, taken }. */
  claim(color) {
    return new Promise((resolve, reject) => {
      this.conn?.send({ t: 'claim', color });
      this.first = async d => {
        if (d.t === 'refused') { reject({ refused: true, color: d.color, taken: d.taken }); return; }
        if (d.t === 'full') { reject(new Error(`That game is full. ${d.max} can play at once.`)); return; }
        if (d.t !== 'welcome') return;
        this.mode = d.mode;
        this.roster = d.roster;
        // What comes before the world is unpacked waits until somebody is listening.
        this.early = [];
        this.line = new Line(m => (this.early ? this.early.push(m) : this.onMessage(m)), d.line);
        this.line.attach(this.conn, 0);
        this.first = null;
        resolve({ ...d, snapshot: await unpack(d.snapshot) });
      };
    });
  }
  /** The world is up: now tell me what has happened since. */
  listen() { const was = this.early || []; this.early = null; for (const m of was) this.onMessage(m); }

  onData(conn, d) {
    if (!d || typeof d !== 'object') return;
    if (d.t === undefined) { this.line?.take(d); return; }
    if (d.t === 'again') { this.line.attach(conn, d.got); this.lostAt = 0; this.nobody = 0; this.say('steady'); return; }
    if (d.t === 'lost') { this.finish('lost'); return; }
    this.first?.(d);
  }
  onMessage(m) {
    if (m.t === 'roster') { this.roster = m.roster; this.say('roster', m.roster); return; }
    if (m.t === 'closing') { this.finish('closed'); return; }
    if (m.t === 'brb') { this.finish('brb'); return; }
    this.say('message', m.from, m);
  }
  send(id, m) { void id; this.line?.send(m); }
  watch() {
    const { line } = this;
    if (!line || this.over) return;
    line.beat();
    if (line.up && now() - line.heardAt > SILENT) { const c = line.conn; line.conn = null; this.conn = null; this.lostAt = now(); c.close(); this.say('shaky'); }
    if (line.up) return;
    const lost = now() - (this.lostAt || line.heardAt);
    if (lost > PATIENCE || (lost > NOBODY && this.nobody > 1)) { this.finish('gone'); return; }
    // A call that is still ringing is left to ring: on a slow line it takes its time.
    if (now() - (this.triedAt || 0) < (this.conn ? RINGS : AGAIN)) return;
    const old = this.conn;
    this.conn = null;
    old?.close();
    this.triedAt = now();
    if (this.peer.disconnected && !this.peer.destroyed) this.peer.reconnect?.();
    const conn = this.dial();
    conn.on('open', () => { if (this.conn === conn) conn.send({ t: 'hello', id: this.me, line: line.id, got: line.heard }); });
  }
  finish(why) { if (this.over) return; this.over = true; clearInterval(this.clock); this.say('over', why); }
  brb() { this.line?.send({ t: 'brb' }); }
  close() { this.over = true; clearInterval(this.clock); this.line?.send({ t: 'bye' }); setTimeout(() => this.peer.destroy(), 300); }
}

export const hostIdFor = code => peerIdFor(code);
