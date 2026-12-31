// keep_online.test.mjs — the second copy of a kept game: it never writes over
// what it has not read, and what comes back is what went in.

import { test, run, eq, ok } from './_harness.mjs';

const docs = {};
let sets = 0;
const db = { collection: c => ({ doc: id => ({
  get: async () => ({ exists: `${c}/${id}` in docs, data: () => docs[`${c}/${id}`], metadata: { fromCache: false } }),
  set: async d => { sets++; docs[`${c}/${id}`] = JSON.parse(JSON.stringify(d)); },
}) }) };
const soon = ms => new Promise(r => setTimeout(r, ms));

test('with no such place, nothing happens and nothing breaks', async () => {
  const k = await import('../src/game/keep_online.js?none');
  eq(await k.readOnline(), null); eq(k.keepsOnline(), false);
  k.keepOnline('{}', { savedAt: '', day: 1 }, true);
});

test('nothing is written before it has been read, and then it comes back whole', async () => {
  globalThis.claude = { use: async n => (n === 'db' ? db : { id: async () => 'someone' }) };
  const k = await import('../src/game/keep_online.js?a');
  const text = JSON.stringify({ words: 'Grain, thin soil \u2014 \u201cripe\u201d', rows: Array.from({ length: 4000 }, (_, i) => i * 7) });
  k.keepOnline(text, { savedAt: '2026-01-01T00:00:00Z', day: 9 }, true);
  await soon(20); eq(sets, 0, 'written before it was read');
  eq(await k.readOnline(), null);
  k.keepOnline(text, { savedAt: '2026-01-01T00:00:00Z', day: 9 }, true);
  await soon(60); eq(sets, 1);
  k.keepOnline(text, { savedAt: '2026-01-02T00:00:00Z', day: 9 }, true);
  await soon(20); eq(sets, 1, 'the same game twice');
  const other = await import('../src/game/keep_online.js?b');
  const back = await other.readOnline();
  eq(back.day, 9); ok(back.text === text, 'it came back different');
  ok(JSON.stringify(docs['data/users/someone/save']).length < text.length, 'not packed');
});

run('keep online');
