// The room: who comes in, and lines that hold (src/net/room.js).
import { test, eq, ok, run } from './_harness.mjs';
import { LoopbackHub, badLine } from '../src/net/transport.js';
import { HostRoom, GuestRoom, COLOR_IDS } from '../src/net/room.js';

const [RED, A, B, ...MORE] = COLOR_IDS;

const wait = ms => new Promise(r => setTimeout(r, ms));
const till = async (fn, ms = 4000) => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('waited too long'); await wait(5); } };
const world = { hello: 'world' };
async function open(hub = new LoopbackHub(), opts = {}) {
  const host = new HostRoom({ peer: hub.peer('room'), mode: 'coop', me: { id: 'h', name: 'Host', color: RED, seat: 0 }, snapshot: () => world, ...opts });
  return { hub, host };
}
async function come(hub, id, color, bad = null) {
  const peer = bad ? badLine(hub.peer(), bad) : hub.peer();
  const g = new GuestRoom({ peer, hostId: 'room', me: { id, name: id } });
  const hello = await g.connect();
  const welcome = await g.claim(color);
  return { g, hello, welcome };
}
const shut = (...rooms) => { for (const r of rooms) { clearInterval(r.clock); r.over = true; } };

test('a friend comes in, with a colour nobody else has', async () => {
  const { hub, host } = await open();
  const { g, hello, welcome } = await come(hub, 'a', A);
  eq(hello.taken, [RED]); eq(welcome.snapshot, world); eq(welcome.you.seat, 1);
  eq(host.roster.map(p => p.id), ['h', 'a']);
  const b = new GuestRoom({ peer: hub.peer(), hostId: 'room', me: { id: 'b', name: 'b' } });
  eq((await b.connect()).taken, [RED, A]);
  let no = null; try { await b.claim(A); } catch (e) { no = e; }
  ok(no.refused);
  eq((await b.claim(B)).you.seat, 2);
  shut(host, g, b);
});

test('four, and no more; and a tab is not two people', async () => {
  const { hub, host } = await open();
  const free = [A, B, ...MORE];
  const gs = [];
  for (let i = 0; i < 3; i++) gs.push((await come(hub, `g${i}`, free[i])).g);
  let no = null; try { await come(hub, 'x', free[4]); } catch (e) { no = e; }
  ok(/full/.test(no.message));
  no = null; try { await come(hub, 'g0', free[4]); } catch (e) { no = e; }
  ok(no.twice);
  shut(host, ...gs);
});

test('everything said arrives once and in order, over a line that keeps breaking', async () => {
  const { hub, host } = await open();
  const got = [], back = [];
  host.on('message', (id, m) => got.push(m.k));
  const { g } = await come(hub, 'a', A, { lag: 12, drop: 0.25 });
  g.on('message', (from, m) => back.push(m.k));
  let breaks = 0;
  g.on('shaky', () => breaks++);
  g.listen();
  for (let k = 1; k <= 300; k++) { g.send('h', { t: 'x', k }); host.send('a', { t: 'y', k }); if (k % 5 === 0) await wait(8); }
  await till(() => got.length >= 300 && back.length >= 300, 15000);
  eq(got, Array.from({ length: 300 }, (_, i) => i + 1)); eq(back, got);
  ok(breaks > 0, `it did break (${breaks})`);
  shut(host, g);
});

test('what happened while somebody was stepping in is waiting for them', async () => {
  const { hub, host } = await open();
  host.on('join', c => host.send(c.id, { t: 'z', k: 1 }));
  const { g } = await come(hub, 'a', A);
  host.send('a', { t: 'z', k: 2 });
  await wait(20);
  const heard = [];
  g.on('message', (f, m) => heard.push(m.k));
  g.listen();
  await wait(20);
  eq(heard, [1, 2]);
  shut(host, g);
});

test('the host closes the room, and everybody is told', async () => {
  const { hub, host } = await open();
  const { g } = await come(hub, 'a', A);
  let why = '';
  g.on('over', w => { why = w; });
  g.listen();
  host.close();
  await till(() => why);
  eq(why, 'closed');
  shut(host, g);
});

run('the room');
