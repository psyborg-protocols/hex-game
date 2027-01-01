// coop.mjs — whole games played together by nobody: each bot in a thread of its
// own, with its own copy of the world, and only messages between them.
//   node tools/coop.mjs [players] [days] [seed] [lag ms] [village|wild] [trace|race]
// Says how each of them did, and whether they all ended in the same world.
import { Worker, isMainThread, parentPort, workerData, receiveMessageOnPort, MessageChannel } from 'node:worker_threads';
import { createHash } from 'node:crypto';
import { generateWorld } from '../src/world/worldgen.js';
import { Rng } from '../src/core/rng.js';
import { Sim } from '../src/game/sim.js';
import { Party, stepInto } from '../src/game/party.js';
import { sharedSlice } from '../src/game/shared.js';
import { Bot } from './bot/bot.mjs';
import { dayOf } from '../src/game/state.js';

const WAYS = [['axe', 'hammer', 'knife'], ['knife', 'axe', 'hammer'], ['hammer', 'axe', 'knife'], ['axe', 'knife', 'hammer']];

if (isMainThread) {
  const [players = 2, days = 20, seed = 'coop1', lag = 0, path = 'village', flag = ''] = process.argv.slice(2);
  const n = Number(players);
  const ports = [];
  const workers = [];
  const results = [];
  let snaps = 0;
  // Each pair keeps its order, as a data channel does.
  const lines = new Map();
  const send = (from, to, m) => {
    if (!+lag) return ports[to].postMessage(m);
    const k = `${from}>${to}`;
    const line = lines.get(k) || lines.set(k, { q: [], busy: false }).get(k);
    line.q.push({ m, at: Date.now() + +lag * (0.6 + 0.8 * Math.random()) });
    const next = () => {
      if (!line.q.length) { line.busy = false; return; }
      line.busy = true;
      const wait = line.q[0].at - Date.now();
      if (wait > 0) { setTimeout(next, wait); return; }
      ports[to].postMessage(line.q.shift().m);
      next();
    };
    if (!line.busy) next();
    return undefined;
  };
  let bytes = 0, count = 0;
  for (let i = 0; i < n; i++) {
    const { port1, port2 } = new MessageChannel();
    ports[i] = port1;
    const w = new Worker(new URL(import.meta.url), { workerData: { i, n, days: +days, seed, path, flag, port: port2 }, transferList: [port2] });
    workers.push(w);
    w.on('error', e => { console.log('ERROR', i, e.stack); process.exitCode = 1; });
    port1.on('message', m => {
      if (m.sys === 'result') { results[i] = m; if (results.filter(Boolean).length === n) finish(); return; }
      if (m.sys === 'snap') { snaps++; ports[m.to].postMessage({ sys: 'snap', snap: m.snap }); return; }
      if (m.sys === 'log') { console.log(`[${i}] ${m.text}`); return; }
      bytes += JSON.stringify(m.m).length; count++;
      send(i, m.to, { sys: 'm', m: m.m });
    });
  }
  const t0 = Date.now();
  const finish = () => {
    for (const r of results) console.log(JSON.stringify(r.stats));
    const same = results.every(r => r.hash === results[0].hash);
    console.log(JSON.stringify({ seed, players: n, same, seconds: Math.round((Date.now() - t0) / 1000), messages: count, kB: Math.round(bytes / 1024) }));
    if (!same) { process.exitCode = 1; const a = JSON.parse(results[0].world); for (let i = 1; i < n; i++) { const b = JSON.parse(results[i].world); for (const k of Object.keys(a)) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) { const d = Object.keys(a[k] || {}).filter(x => JSON.stringify(a[k][x]) !== JSON.stringify(b[k]?.[x])).slice(0, 4); console.log('differs', i, k, d.map(x => `${JSON.stringify(a[k][x])?.slice(0, 200)} / ${JSON.stringify(b[k]?.[x])?.slice(0, 200)}`).join('\n   ')); } } }
    for (const w of workers) w.terminate();
  };
} else {
  const { i, n, days, seed, path, flag, port } = workerData;
  const naps = new Int32Array(new SharedArrayBuffer(4));
  const nap = ms => Atomics.wait(naps, 0, 0, ms);
  const log = text => port.postMessage({ sys: 'log', text });
  const ids = Array.from({ length: n }, (_, k) => `p${k}`);
  const wayOf = id => +id.slice(1);
  const inbox = [];
  const poll = () => { let m; while ((m = receiveMessageOnPort(port))) inbox.push(m.message); };
  let sim, party, guestsUp = 0;
  const link = { send: (id, m) => port.postMessage({ sys: 'm', to: wayOf(id), m }) };
  const card = k => ({ id: ids[k], name: `Bot${k}`, color: 'moss', seat: k });
  const mk = (map, state, player, sd) => {
    sim = new Sim({ map, seed: sd, state, player, rng: new Rng(`${seed}:${i}`) });
    party = new Party({ sim, me: card(i), hostId: ids[0], dawn: 0, link, mode: flag === 'race' ? 'race' : 'coop' });
    for (let k = 0; k < n; k++) if (k !== i) party.add(card(k));
  };
  if (i === 0) {
    mk(generateWorld({ seed }), null, null, seed);
    for (let k = 1; k < n; k++) port.postMessage({ sys: 'snap', to: k, snap: JSON.parse(JSON.stringify(party.snapshot(ids[k]))) });
  } else {
    let snap = null;
    while (!snap) { poll(); const at = inbox.findIndex(m => m.sys === 'snap'); if (at >= 0) snap = inbox.splice(at, 1)[0].snap; else nap(5); }
    const w = stepInto(snap);
    mk(w.map, w.state, w.player, w.seed);
  }
  void guestsUp;
  const stats = { rounds: 0, shared: 0, downs: 0, helped: 0, waits: 0, fights: 0, joined: 0, falls: 0, slow: 0 };
  let asleepNight = null;
  /** Hear what has come, and say what is new. */
  const pump = () => {
    poll();
    while (inbox.length) { const m = inbox.shift(); if (m.sys === 'm') party.receive(m.m); }
    party.tick();
    party.sayWhere();
    watch(sim.events);
    party.publish(sim.drain());
  };
  const watch = evs => { for (const e of evs) { if (e.type === 'fight') { stats.fights++; if (e.with) stats.joined++; } if (e.type === 'gotUp' && e.who === ids[i]) stats.helped++; if (e.type === 'helped' && e.by === ids[i]) stats.helped++; if (e.type === 'down' && e.who === ids[i]) stats.downs++; if (e.type === 'slow') stats.slow++; if (e.type === 'fellDown' && !e.other) { stats.falls++; fell = !e.early; } } };
  let fell = false;
  const until = (test, what) => { let k = 0; const t = Date.now(); while (!test()) { pump(); if (test()) break; nap(k++ < 50 ? 1 : 5); if (Date.now() - t > 60000) { log(`STUCK ${what} turn ${sim.state.turn} prog ${sim.state.turnProgress.toFixed(2)} doing ${party.doing} dawn ${party.dawn} fight ${JSON.stringify(sim.state.fight)} pending ${JSON.stringify(party.pending)} joining ${party.joining} others ${JSON.stringify(Object.values(party.cards).map(p => [p.id, p.turn, p.doing, p.away, p.down, p.fight]))} raid ${sim.state.raid?.stage}`); throw new Error(`stuck ${what}`); } } };
  const sleepNow = passed => { const n0 = sim.lieDown(passed); if (!n0.ok) return n0; let s; do { s = n0.step(); if (s.waiting) until(() => party.mayPass(sim.state), 'dawn'); } while (!s.done); const r = sim.nightOver(s.result); pump(); if (fell) { fell = false; sleepNow(true); } return r; };
  void asleepNight;
  const ready = () => { pump(); if (fell) { fell = false; sleepNow(true); } if (party.held && !sim.state.fight) { stats.waits++; until(() => !party.held || sim.state.fight, 'held'); } if (sim.state.turn >= party.last() && !sim.asleep && !sim.state.fight && sim.state.turnProgress < 1 && !party.held && flagPass) { flagPass = false; sleepNow(true); } };
  let flagPass = false;
  // The bot calls the game as if it were alone; here is where it waits.
  for (const v of ['wait', 'arrive', 'harvest', 'craft', 'build', 'workField', 'sowHere', 'mendPlace', 'enterPlace', 'favour', 'lesson', 'heal', 'hunt', 'burn', 'feedFire', 'mend', 'takeWaiting', 'feedHens', 'sharpen', 'sit', 'takeFerry', 'startShift', 'shiftTurn', 'pickUpHere', 'buy', 'sell', 'surprise']) {
    const was = sim[v].bind(sim);
    sim[v] = (...a) => { ready(); const r = was(...a); for (const e of sim.events) if (e.type === 'passOut') flagPass = true; pump(); if (fell) { fell = false; sleepNow(true); } return r; };
  }
  sim.sleepThrough = passed => { ready(); return sleepNow(passed); };
  sim.act = a => {
    const f0 = sim.state.fight;
    if (sim.state.down || party.acted) { until(() => !sim.state.fight || (!sim.state.down && !party.acted), 'round'); return { ok: true }; }
    if (f0?.members.length > 1) stats.shared++;
    stats.rounds++;
    const help = sim.fightOptions().find(o => o.do === 'help');
    const r = party.act(help && sim.state.hp > 3 ? help : a);
    pump();
    until(() => !sim.state.fight || (!sim.state.down && !party.acted), 'round');
    if (fell) { fell = false; sleepNow(true); }
    return r;
  };
  const early = [];
  party.onSay = m => { if (m.t === 'fin') early.push(m.from); };
  const bot = new Bot(sim, { path, ways: WAYS[i % 4] });
  let lastDay = 0;
  const trace = flag === 'trace' ? b => { const d = dayOf(b.s); if (d.day !== lastDay) { lastDay = d.day; log(`day ${d.day} hp${b.s.hp} (${b.p.q},${b.p.r}) ${b.doing} lv${Object.values(b.s.skills).map(x => x.level).join('')} units ${b.s.units.length} raid ${b.s.raid?.stage}`); } } : null;
  let r;
  try { r = bot.play({ days, trace }); } catch (e) { r = { error: e.stack.split('\n').slice(0, 7).join(' | '), day: bot.day, doing: bot.doing }; }
  // Let the last of it arrive: nobody stops listening before everybody has finished.
  const fin = new Set([ids[i]]);
  party.onSay = m => { if (m.t === 'fin') fin.add(m.from); };
  for (const m of early) fin.add(m);
  party.skipped.add(ids[i]);
  let doneAt = Date.now(), all = 0;
  party.emit({ t: 'fin' });
  while (!all || Date.now() - all < 1500) { pump(); nap(5); if (fin.size === n && !all) all = Date.now(); if (Date.now() - doneAt > 90000) { log('nobody else finished'); break; } }
  const world = JSON.stringify({ cols: Object.fromEntries([...sim.map].map(c => [`${c.q},${c.r}`, JSON.stringify({ h: c.h, t: c.terrain, f: c.feature, s: c.sprite, c: c.cracked })]).sort()), ...Object.fromEntries(Object.entries(sharedSlice(sim.state, party.mode)).map(([k, v]) => [k, Array.isArray(v) ? Object.fromEntries(v.map((x, j) => [x.id ?? (x.item ? `${x.item}${x.q},${x.r}` : j), x]).sort()) : v])) });
  port.postMessage({ sys: 'result', stats: { who: ids[i], ...stats, ...r }, hash: createHash('md5').update(JSON.stringify(sortKeys(JSON.parse(world)))).digest('hex'), world: JSON.stringify(sortKeys(JSON.parse(world))) });
}
function sortKeys(v) { return v && typeof v === 'object' ? (Array.isArray(v) ? v.map(sortKeys) : Object.fromEntries(Object.keys(v).sort().map(k => [k, sortKeys(v[k])]))) : v; }
