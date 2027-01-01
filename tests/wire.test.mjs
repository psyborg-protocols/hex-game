// wire.test.mjs: what goes over the line comes out the same, and a room is found wherever it has moved to.
import vm from 'node:vm';
import { test, ok, eq, run } from './_harness.mjs';
import { inText, openPeer, pack, unpack } from '../src/net/transport.js';
import { HostRoom } from '../src/net/room.js';

globalThis.location = { search: '?line=tab&me=somebody', href: 'http://here/' };
const { knock } = await import('../src/net/friends.js');

const sleep = ms => new Promise(r => setTimeout(r, ms));

test('an object made by another page goes through like any other', () => {
  // The library the browsers talk through takes only what its own page has made.
  const sent = [], raw = { open: true, on() {}, send(m) { if (typeof m === 'object' && m.constructor !== Object) throw new Error('not yet supported'); sent.push(m); }, close() {} };
  const conn = inText({ connect: () => raw, on() {} }).connect('x');
  conn.send({ n: 1, m: vm.runInNewContext('({ q: 3, r: -41, leg: { to: { q: 4, r: -41 } }, half: 0.1, none: undefined })') });
  eq(JSON.parse(sent[0]), { n: 1, m: { q: 3, r: -41, leg: { to: { q: 4, r: -41 } }, half: 0.1 } });
});

test('a world survives being packed, and is text on the way', async () => {
  const world = { seed: 'a', list: Array.from({ length: 20000 }, (_, i) => `${i}\u2019`) }, p = await pack(world);
  eq(JSON.parse(JSON.stringify(p)), p);
  eq(await unpack(JSON.parse(JSON.stringify(p))), world);
});

const host = async (id, at) => new HostRoom({ peer: await openPeer(at), mode: 'coop', me: { id, name: id, color: 'crimson', seat: 0 }, snapshot: async () => ({}) });

test('the world has moved, and nobody is at the old address: it is found there without waiting to hear so', async () => {
  const b = await host('ben', 'wander-2'), t = Date.now();
  const found = await knock('wander', 'Cleo');
  eq(found.move, 1);
  ok(Date.now() - t < 1500, `${Date.now() - t} ms`);
  found.session.close(); b.close();
});

test('somebody knocks while the page is still loading, and is let in when it has', async () => {
  const going = knock('slow', 'Cleo', { from: 0, moves: 2, timeout: 6000 });
  await sleep(1200);
  const a = await host('ada', 'slow'), found = await going;
  eq(found.move, 0);
  found.session.close(); a.close();
});

test('nobody anywhere: you are told, and it does not take for ever', async () => {
  const t = Date.now();
  let said = '';
  try { await knock('nobody', 'Cleo', { from: 0, moves: 3, timeout: 7000 }); } catch (e) { said = e.message; }
  ok(/nobody at that address/.test(said), said);
  ok(Date.now() - t < 6500, `${Date.now() - t} ms`);
});
run('The line');
