// transport.js
// How browsers reach each other. Two transports with one shape (PeerJS's own):
//
//   peer.on('open', id)          this peer is reachable at `id`
//   peer.on('connection', conn)  someone connected to us (host side)
//   peer.connect(id) -> conn     connect to someone (guest side)
//   peer.destroy()
//   conn.on('open' | 'data' | 'close' | 'error', fn), conn.send(msg), conn.close(), conn.peer
//
// - PeerJS (WebRTC data channels; the public PeerJS broker only introduces the
//   browsers, then they talk directly). Loaded from a CDN the first time someone
//   plays with friends, so single-player never fetches it.
// - Loopback: an in-memory hub for tests, so a host and guests can run in one
//   Node process.
// - Tabs: pages of one browser talk through the browser itself (`?line=tab`), for
//   trying the whole game where direct connections are not allowed.

const PEERJS_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
/** Room ids are short and readable, prefixed so they don't collide with other PeerJS users. */
const ID_PREFIX = 'hexquest-';

let peerJsLoading = null;

/** Load the PeerJS library once. Resolves with its `Peer` class. */
export function loadPeerJs() {
  if (globalThis.Peer) return Promise.resolve(globalThis.Peer);
  if (peerJsLoading) return peerJsLoading;
  peerJsLoading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = PEERJS_URL;
    s.async = true;
    s.onload = () => (globalThis.Peer ? resolve(globalThis.Peer) : reject(new Error('PeerJS did not load')));
    s.onerror = () => { peerJsLoading = null; reject(new Error('Could not load PeerJS — are you online?')); };
    document.head.appendChild(s);
  });
  return peerJsLoading;
}

/** A short random room code: easy to read aloud, hard to guess. */
export function roomCode(rand = Math.random) {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += abc[Math.floor(rand() * abc.length)];
  return s;
}

export const peerIdFor = code => ID_PREFIX + code;
export const codeFromPeerId = id => (id?.startsWith(ID_PREFIX) ? id.slice(ID_PREFIX.length) : id);

/**
 * Open a PeerJS peer. Pass `code` to host under that room code; omit it to get
 * a random id (guests). Resolves once the broker has registered it.
 */
export async function openPeer(code = null) {
  if (new URLSearchParams(globalThis.location?.search || '').get('line') === 'tab') return inText(await openTabPeer(code));
  const Peer = await loadPeerJs();
  return new Promise((resolve, reject) => {
    const peer = code ? new Peer(peerIdFor(code)) : new Peer();
    const fail = err => { peer.destroy(); reject(err); };
    peer.once('open', () => { peer.off('error', fail); resolve(inText(peer)); });
    peer.once('error', fail);
  });
}

/**
 * Everything goes over the line as text. PeerJS has a packing of its own that
 * refuses some objects outright (one made by another page is enough), turns
 * what is undefined into null, and rounds the odd number; and what it refuses is
 * refused again every time it is said again, so the line never came back.
 * Text is the same thing at both ends, whatever it went through.
 */
export function inText(peer) {
  const wrap = conn => {
    const out = {
      raw: conn,
      get open() { return conn.open; },
      get peer() { return conn.peer; },
      on(ev, fn) { conn.on(ev, ev === 'data' ? t => { let m; try { m = JSON.parse(t); } catch { return; } fn(m); } : fn); return out; },
      send(m) { conn.send(JSON.stringify(m)); },
      close() { conn.close(); },
    };
    return out;
  };
  return {
    get id() { return peer.id; },
    get disconnected() { return peer.disconnected; },
    get destroyed() { return peer.destroyed; },
    on(ev, fn) { peer.on(ev, ev === 'connection' ? c => fn(wrap(c)) : fn); return this; },
    connect(id, opts) { return wrap(peer.connect(id, opts)); },
    reconnect() { peer.reconnect?.(); },
    destroy() { peer.destroy(); },
  };
}

/** How a line runs: 'direct', 'relay', 'tab' (one browser talking to itself), or '' when nobody can say. */
export async function routeOf(conn) {
  let c = conn;
  while (c?.raw) c = c.raw;
  if (c instanceof TabConn) return 'tab';
  const pc = c?.peerConnection;
  if (!pc?.getStats) return '';
  const all = new Map();
  (await pc.getStats()).forEach(s => all.set(s.id, s));
  const list = [...all.values()], chosen = list.find(s => s.type === 'transport' && s.selectedCandidatePairId)?.selectedCandidatePairId;
  const pair = all.get(chosen) || list.find(s => s.type === 'candidate-pair' && s.state === 'succeeded' && (s.nominated || s.selected));
  const kinds = pair ? [all.get(pair.localCandidateId)?.candidateType, all.get(pair.remoteCandidateId)?.candidateType] : [];
  return !pair ? '' : kinds.includes('relay') ? 'relay' : 'direct';
}

// ------------------------------------------------- pages of the same browser

class TabConn {
  constructor(peer, id, cid) { Object.assign(this, { owner: peer, peer: id, cid, open: false, handlers: {} }); }
  on(ev, fn) { (this.handlers[ev] ||= []).push(fn); return this; }
  tell(ev, ...a) { for (const h of this.handlers[ev] || []) h(...a); }
  send(m) { if (this.open) this.owner.post(this.peer, this.cid, 'data', m); }
  close(said = false) {
    if (!this.open) { this.owner.conns.delete(this.cid); return; }
    this.open = false;
    this.owner.conns.delete(this.cid);
    if (!said) this.owner.post(this.peer, this.cid, 'close');
    this.tell('close');
  }
}

class TabPeer {
  constructor(id) {
    Object.assign(this, { id, conns: new Map(), handlers: {}, destroyed: false, disconnected: false });
    this.air = new BroadcastChannel('hexquest-line');
    this.air.onmessage = e => this.hear(e.data);
  }
  on(ev, fn) { (this.handlers[ev] ||= []).push(fn); return this; }
  tell(ev, ...a) { for (const h of this.handlers[ev] || []) h(...a); }
  post(to, cid, kind, m) { if (!this.destroyed) this.air.postMessage({ to, from: this.id, cid, kind, m }); }
  hear({ to, from, cid, kind, m }) {
    if (to !== this.id || this.destroyed) return;
    const conn = this.conns.get(cid);
    if (kind === 'who') this.post(from, cid, 'me');
    else if (kind === 'hello' && !conn) {
      const c = new TabConn(this, from, cid);
      this.conns.set(cid, c);
      this.tell('connection', c);
      c.open = true;
      this.post(from, cid, 'open');
      setTimeout(() => c.tell('open'));
    } else if (kind === 'open' && conn) { conn.open = true; conn.tell('open'); }
    else if (kind === 'data') conn?.tell('data', m);
    else if (kind === 'close') conn?.close(true);
  }
  connect(id) {
    const c = new TabConn(this, id, Math.random().toString(36).slice(2));
    this.conns.set(c.cid, c);
    // As the go-between does it: a call to an address where there is nobody yet waits
    // there five seconds, and only then do you hear that there was nobody.
    const until = Date.now() + 5000;
    const call = () => {
      if (c.open || this.destroyed || !this.conns.has(c.cid)) return;
      if (Date.now() < until) { this.post(id, c.cid, 'hello'); setTimeout(call, 250); return; }
      this.conns.delete(c.cid);
      this.tell('error', Object.assign(new Error(`Could not connect to peer ${id}`), { type: 'peer-unavailable' }));
    };
    call();
    return c;
  }
  reconnect() {}
  destroy() { for (const c of [...this.conns.values()]) c.close(); this.destroyed = true; this.air.close(); }
}

async function openTabPeer(code) {
  if (!code) return new TabPeer(`tab-${Math.random().toString(36).slice(2)}`);
  // Is somebody already at this address?
  const ask = new BroadcastChannel('hexquest-line'), me = `ask-${Math.random()}`;
  const taken = await new Promise(done => {
    ask.onmessage = e => { if (e.data.to === me) done(true); };
    ask.postMessage({ to: peerIdFor(code), from: me, kind: 'who' });
    setTimeout(() => done(false), 250);
  }).finally(() => ask.close());
  if (taken) throw Object.assign(new Error(`ID "${peerIdFor(code)}" is taken`), { type: 'unavailable-id' });
  return new TabPeer(peerIdFor(code));
}

// ------------------------------------------------------------ loopback

/** A tiny event emitter with PeerJS's on/once/off/emit. */
class Emitter {
  constructor() { this.handlers = {}; }
  on(ev, fn) { (this.handlers[ev] ||= []).push(fn); return this; }
  once(ev, fn) {
    const w = (...a) => { this.off(ev, w); fn(...a); };
    return this.on(ev, w);
  }
  off(ev, fn) { this.handlers[ev] = (this.handlers[ev] || []).filter(h => h !== fn); return this; }
  emit(ev, ...a) { for (const h of [...(this.handlers[ev] || [])]) h(...a); }
}

class LoopConn extends Emitter {
  constructor(peerId) { super(); this.peer = peerId; this.other = null; this.open = false; }
  send(msg) {
    if (!this.open || !this.other) return;
    // As text, like the real one; delivered later, as a network would.
    const copy = JSON.parse(JSON.stringify(msg));
    const to = this.other;
    queueMicrotask(() => { if (to.open) to.emit('data', copy); });
  }
  close() {
    if (!this.open) return;
    this.open = false;
    const o = this.other;
    queueMicrotask(() => {
      this.emit('close');
      if (o?.open) { o.open = false; o.emit('close'); }
    });
  }
}

class LoopPeer extends Emitter {
  constructor(hub, id) { super(); this.hub = hub; this.id = id; this.conns = []; this.destroyed = false; }
  connect(id) {
    const mine = new LoopConn(id);
    const target = this.hub.peers.get(id);
    queueMicrotask(() => {
      if (!target || target.destroyed) { mine.emit('error', new Error(`No room ${id}`)); return; }
      const theirs = new LoopConn(this.id);
      mine.other = theirs;
      theirs.other = mine;
      mine.open = theirs.open = true;
      this.conns.push(mine);
      target.conns.push(theirs);
      target.emit('connection', theirs);
      queueMicrotask(() => { theirs.emit('open'); mine.emit('open'); });
    });
    return mine;
  }
  destroy() {
    this.destroyed = true;
    this.hub.peers.delete(this.id);
    for (const c of this.conns) c.close();
  }
}

/** An in-memory stand-in for the PeerJS broker: `hub.peer(id)` gives a connected peer. */
export class LoopbackHub {
  constructor() { this.peers = new Map(); this.n = 0; }
  peer(id = `guest-${++this.n}`) {
    const p = new LoopPeer(this, id);
    this.peers.set(id, p);
    queueMicrotask(() => p.emit('open', id));
    return p;
  }
}

// ------------------------------------------------------ a bad line, on purpose

/**
 * The same peer behind a bad line: everything takes `lag` ms more or less (but
 * never out of order), and about every `drop` seconds the line goes dead for a
 * moment. For trying the game as it is on a train: `?lag=200&drop=30`.
 */
export function badLine(peer, { lag = 0, drop = 0 } = {}) {
  if (!lag && !drop) return peer;
  let deadUntil = 0, closing = false;
  // What is on its way when the page closes still gets there.
  const flushes = [];
  globalThis.addEventListener?.('pagehide', () => { closing = true; for (const f of flushes) f(); }, { capture: true });
  const wrap = conn => {
    const out = { raw: conn, peer: conn.peer, handlers: {}, get open() { return conn.open; } };
    const line = (give) => {
      const q = [];
      let busy = false;
      const next = () => {
        if (!q.length) { busy = false; return; }
        busy = true;
        const wait = q[0].at - Date.now();
        if (wait > 0) { setTimeout(next, wait); return; }
        give(q.shift().m);
        next();
      };
      flushes.push(() => { while (q.length) give(q.shift().m); });
      return m => { if (closing) { give(m); return; } q.push({ m, at: Date.now() + lag * (0.6 + 0.8 * Math.random()) }); if (!busy) next(); };
    };
    const say = line(m => { try { conn.send(m); } catch { /* it went dead under us */ } });
    const hear = line(m => out.handlers.data?.forEach(h => h(m)));
    out.on = (ev, fn) => { (out.handlers[ev] ||= []).push(fn); if (ev !== 'data') conn.on(ev, fn); return out; };
    out.send = m => say(m);
    out.close = () => conn.close();
    conn.on('data', m => hear(m));
    if (drop) { const cut = () => { if (!conn.open) return; deadUntil = Date.now() + 500 + Math.random() * 2500; conn.close(); }; setTimeout(cut, drop * 1000 * (0.5 + Math.random())); }
    return out;
  };
  return {
    get id() { return peer.id; },
    on(ev, fn) { peer.on(ev, ev === 'connection' ? c => fn(wrap(c)) : fn); return this; },
    connect(id, opts) { const late = deadUntil - Date.now(); if (late <= 0) return wrap(peer.connect(id, opts)); const c = { handlers: {}, on(ev, fn) { (c.handlers[ev] ||= []).push(fn); return c; }, send() {}, close() {}, open: false }; setTimeout(() => c.handlers.error?.forEach(h => h(new Error('No line'))), 300); return c; },
    reconnect() { peer.reconnect?.(); }, get disconnected() { return peer.disconnected; }, get destroyed() { return peer.destroyed; },
    destroy() { peer.destroy(); },
  };
}

// ------------------------------------------------------------ packing

/**
 * Pack a big value (the world snapshot) for the wire: JSON, gzipped when the
 * browser can, so a ~210 KB map crosses as ~30 KB.
 */
export async function pack(value) {
  const json = JSON.stringify(value);
  if (typeof CompressionStream === 'undefined') return { json };
  const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { gz: btoa(s) };
}

export async function unpack(packed) {
  if (packed.json != null) return JSON.parse(packed.json);
  const bytes = Uint8Array.from(atob(packed.gz), c => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(stream).text());
}
