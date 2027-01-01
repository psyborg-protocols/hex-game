// race.test.mjs: two to four of you against each other.
import { test, ok, eq, run } from './_harness.mjs';
import { room, clock } from './_room.mjs';
import { round, MOVES } from '../src/game/duel.js';
import { neighbors, distance } from '../src/world/hexgrid.js';
import { isWater } from '../src/world/tileset.js';
import { addItem, maxEnergy } from '../src/game/inventory.js';
import { place } from '../src/game/build.js';
import { createState, homes } from '../src/game/state.js';
import { offersHere } from '../src/game/offers.js';
import { campsLeft } from '../src/game/raiders.js';

const flat = m => [...m].find(c => !isWater(c.terrain) && distance(c.q, c.r, m.spawn.q, m.spawn.r) > 4 && [c, ...neighbors(c.q, c.r).flatMap(n => [n, ...neighbors(n.q, n.r)])].every(n => { const x = m.get(n.q, n.r); return x && !isWater(x.terrain) && x.h === c.h && (!x.feature || x.feature.type === 'trees'); }));
/** Two of them side by side, with nobody else about. */
function pair(n = 2) {
  const r = room(n, { mode: 'race' });
  for (const s of r.sims) { s.state.units.length = 0; s.state.animals.length = 0; }
  const at = flat(r.sims[0].map), side = neighbors(at.q, at.r);
  r.put(0, at); r.put(1, side[0]); if (n > 2) r.put(2, side[3]);
  r.hear();
  return r;
}
const plain = (over = {}) => ({ state: { ...createState(), ...over }, player: { q: 0, r: 0 }, back: { q: 9, r: 9 } });

test('each move beats one and loses to another', () => {
  const r0 = pair(), { world } = r0.sims[0], go = (a, b) => round(world, { ...plain(), player: r0.sims[0].player }, { ...plain(), player: r0.sims[1].player }, a, b).hurt;
  let h = go('strike', 'lunge'); ok(h[0] === 0 && h[1] > 0, 'a strike gets in before a lunge');
  h = go('lunge', 'guard'); ok(h[0] === 0 && h[1] > 0, 'a lunge goes through a guard');
  h = go('guard', 'strike'); ok(h[0] === 0 && h[1] === 1, 'a guard turns a strike, and gives some back');
  h = go('lunge', 'back'); ok(h[1] > 0, 'a lunge catches whoever steps back');
  h = go('strike', 'back'); eq(h, [0, 0], 'a strike does not');
  h = go('strike', 'strike'); ok(h[0] > 0 && h[1] > 0, 'both');
  eq(go('guard', 'guard'), [0, 0]);
  for (const a of Object.keys(MOVES)) for (const b of Object.keys(MOVES)) eq(go(a, b), [...go(b, a)].reverse(), `${a} and ${b}: the same from either side`);
});

test('nobody hears what the other is going to do until both have chosen', () => {
  const r = pair(), [a, b] = r.parties;
  ok(a.duels.open('p1').ok); r.hear();
  ok(b.duels.cur && !b.duels.cur.owner, 'and the other is in it');
  b.duels.pick('guard');
  r.hear();
  ok(!a.duels.cur.move && a.duels.cur.theirs === 'guard');
  ok(!r.seen[0].some(e => e.type === 'duelRound'), 'nothing has happened yet');
  a.duels.pick('lunge');
  r.hear();
  const [ea, eb] = r.seen.map(s => s.find(e => e.type === 'duelRound'));
  eq(ea.moves, ['lunge', 'guard']); eq(eb.moves, ['guard', 'lunge']);
  eq([...ea.hurt].reverse(), eb.hurt);
  eq(r.sims[1].state.hp, 10 - eb.hurt[0]); eq(r.sims[0].state.hp, 10);
  eq(a.duels.cur.n, 2); eq(b.duels.cur.n, 2);
});

test('whoever takes too long is taken to be standing guard', () => {
  const r = pair(), [a, b] = r.parties;
  a.duels.open('p1'); r.hear();
  a.duels.pick('lunge'); r.hear();
  clock.t += 21000;
  a.tick(); r.hear();
  eq(r.seen[1].find(e => e.type === 'duelRound').moves, ['guard', 'lunge']);
  ok(b.duels.cur);
});

test('stepping back gets you out of it', () => {
  const r = pair(), [a, b] = r.parties;
  a.duels.open('p1'); r.hear();
  a.duels.pick('strike'); b.duels.pick('back'); r.hear();
  ok(!a.duels.cur && !b.duels.cur);
  eq(distance(r.sims[0].player.q, r.sims[0].player.r, r.sims[1].player.q, r.sims[1].player.r), 2);
  eq(r.sims[1].state.hp, 10);
});

test('whoever goes down drops half of what they had, and the other can have it', () => {
  const r = pair(), [a, b] = r.parties, s = r.sims[1].state;
  addItem(s, 'log', 10); s.gold = 20; s.hp = 1;
  r.hear();
  a.duels.open('p1'); r.hear();
  a.duels.pick('strike'); b.duels.pick('lunge'); r.hear();
  ok(r.seen[1].some(e => e.type === 'fellDown'), 'they fell');
  ok(r.seen[0].some(e => e.type === 'duelOver' && e.won));
  ok(r.sims[0].state.drops.some(d => d.gold === 10 || d.items?.some(x => x.id === 'log')), 'and it is on the ground for both to see');
  ok(s.hp > 0 && !s.down);
  ok(r.seen[1].find(e => e.type === 'fellDown').early, 'it was morning');
  eq(s.turn, 8, 'so they are up again, eight hours later');
  eq(r.sims[1].asleep || false, false);
  ok(r.same());
});

test('once a day is enough, and a fall late in the day costs the rest of it', () => {
  const r = pair(), [a, b] = r.parties, s = r.sims[1].state;
  s.hp = 1; r.hear();
  a.duels.open('p1'); r.hear();
  a.duels.pick('strike'); b.duels.pick('lunge'); r.hear();
  const side = neighbors(r.sims[0].player.q, r.sims[0].player.r)[0];
  r.put(1, side); b.sayWhere(null, true); r.hear();
  ok(/once today/.test(a.duels.why('p1')), a.duels.why('p1'));
  eq(b.duels.why('p0'), '', 'though they may come back for you');
  s.turn = 15; r.sims[1].fall();
  eq(s.turn, b.last());
});

test('no fighting somebody who is asleep, busy, or not beside you', () => {
  const r = pair(3), [a, b] = r.parties;
  ok(!a.duels.open('p9').ok);
  r.sims[1].state.turn = 22; r.sims[1].asleep = true; b.sayWhere(null, true); r.hear();
  ok(/asleep/.test(a.duels.why('p1')));
  a.duels.open('p2'); r.hear();
  ok(a.duels.cur && r.parties[2].duels.cur);
  r.sims[1].asleep = false; r.sims[1].state.turn = 0; r.hear();
  ok(/already/.test(a.duels.why('p1')) && /fighting/.test(b.duels.why('p0')));
});

test('what you build is yours: they cannot open it or sleep in it, but they can break it down', () => {
  const r = pair(), [s0, s1] = r.sims, col = s0.map.get(s0.player.q, s0.player.r);
  delete col.feature;
  place(s0.map, s0.state, col, 'hut');
  addItem(s0.state, 'log', 1);
  col.feature.stash[0] = { id: 'plank', qty: 3 };
  r.hear();
  eq(homes(s0.state).length, 1); eq(homes(s1.state).length, 0);
  ok(maxEnergy(s0.state) > maxEnergy(s1.state), 'only you rest better for it');
  const offers = i => offersHere(r.sims[i]).map(o => o.kind);
  ok(offers(0).includes('stash') && !offers(1).includes('stash'), 'only you can open it');
  let n = 0;
  while (s1.map.get(col.q, col.r).feature && n < 20) { ok(s1.breakDown(s1.map.get(col.q, col.r)).ok); n += 1; r.hear(); }
  ok(n > 1 && n < 20, `it takes ${n} hours with bare hands`);
  ok(s0.state.drops.some(d => d.items?.some(x => x.id === 'plank')), 'and what was in it is on the ground');
  eq(homes(s0.state).length, 0);
  ok(r.seen[0].some(e => e.type === 'destroyed' && e.mineOf === 'p0' && e.broke === 'p1'), 'and you hear of it');
  ok(!s0.breakDown(s0.map.get(col.q, col.r)).ok);
  ok(r.same());
});

test('the race is to burn the most camps, and the hold counts for two', () => {
  const r = pair(), camps = [...campsLeft(r.sims[0].map)].sort((x, y) => x.feature.boss - y.feature.boss);
  camps.forEach((c, i) => { const s = r.sims[c.feature.boss ? 1 : i % 2]; s.burn(s.map.get(c.q, c.r)); r.hear(); });
  ok(r.sims.every(s => s.state.won), 'it is over');
  for (const id of r.ids) eq(r.parties[0].scores()[id], r.parties[1].scores()[id]);
  const s = r.parties[0].scores();
  eq((s.p0 || 0) + (s.p1 || 0), camps.length + 1);
  const best = s.p1 >= s.p0 ? 'p1' : 'p0';
  ok(r.sims.every(x => x.state.wonBy === best), JSON.stringify([s, r.sims.map(x => x.state.wonBy)]));
  ok(r.seen.every(e => e.some(x => x.type === 'won')));
});

test('their fight is not yours, and a village knows each of you for yourself', () => {
  const r = pair(), v = [...r.sims[0].map].find(c => c.feature?.type === 'village'), k = `${v.q},${v.r}`;
  r.sims[0].state.trust[k] = { done: true, favour: 0 };
  r.hear();
  ok(!r.sims[1].state.trust[k]?.done);
  const s = r.sims[0], at = s.map.get(r.sims[1].player.q, r.sims[1].player.r);
  delete at.feature;
  place(r.sims[1].map, r.sims[1].state, r.sims[1].map.get(at.q, at.r), 'hut'); r.sims[1].state.built.at(-1).by ||= 'p1';
  r.hear();
  eq(homes(s.state).length, 0);
  r.parties[0].leave();
  ok(!s.state.race && homes(s.state).length === 1, 'alone again, everything out there is yours');
  eq(s.state.built.at(-1).by, 'p1', 'but it is not forgotten whose it was');
});


run('A race');
