// keep_online.js
// A second copy of the kept game, beside the page itself.
//
// Published as a page on claude.ai, the game can keep one document of its own
// for whoever is playing. A phone clears what a page keeps in it sooner than
// one would like; this is what is left when it does, and it is there on another
// device too. Anywhere else there is no such place, and none of this happens.

const WAIT = 10000;       // how long to wait for an answer before going on without
const EVERY = 60000;      // no oftener than this
const MOST = 240000;      // a document may be 256 KB

const timed = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('no answer')), ms))]);

let place = null;         // the document, once there is one
let heard = false;        // has it said what it holds? Nothing is written over it before that.
let busy = false, waiting = null, lastAt = -Infinity, lastText = '';

/** Where this player's game would be kept, or null. */
async function find() {
  const c = globalThis.claude;
  if (!c?.use) return null;
  const [db, user] = await Promise.all([c.use('db'), c.use('user')]);
  const id = await user?.id?.();
  return db && id ? db.collection(`data/users/${id}`).doc('save') : null;
}

// ------------------------------------------------------------- packing

async function through(stream, bytes) {
  const out = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}
async function pack(text) {
  if (typeof CompressionStream === 'undefined') return { text };
  const b = await through(new CompressionStream('gzip'), new TextEncoder().encode(text));
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return { gz: btoa(s) };
}
async function unpack(d) {
  if (typeof d?.text === 'string') return d.text;
  if (typeof d?.gz !== 'string') return null;
  const s = atob(d.gz), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return new TextDecoder().decode(await through(new DecompressionStream('gzip'), b));
}

// ----------------------------------------------------------------- use

/** What is kept there: { savedAt, day, text }, or null. */
export async function readOnline() {
  try {
    place = await timed(find(), WAIT * 3);
    if (!place) return null;
    const snap = await timed(place.get(), WAIT);
    if (snap.metadata?.fromCache && !snap.exists) return null;   // not an answer yet
    heard = true;
    if (!snap.exists) return null;
    const d = snap.data();
    const text = await unpack(d);
    return text ? { savedAt: String(d.savedAt || ''), day: Number(d.day) || 1, text } : null;
  } catch { return null; }
}

export const keepsOnline = () => !!place && heard;

/** Put a copy there. One at a time, the newest last, and never the same twice. */
export function keepOnline(text, { savedAt, day }, now = false) {
  if (!keepsOnline() || text === lastText) return;
  waiting = { text, savedAt, day };
  if (!busy && (now || performance.now() - lastAt > EVERY)) send();
}
async function send() {
  const it = waiting;
  if (!it) return;
  waiting = null; busy = true; lastAt = performance.now();
  try {
    const body = { savedAt: it.savedAt, day: it.day, ...await pack(it.text) };
    if ((body.gz || body.text).length < MOST) { await place.set(body); lastText = it.text; }
  } catch { /* the browser still has it */ }
  busy = false;
}
