// Two to four of you in one world (src/game/party.js, shared.js).
import { test, eq, ok, run } from './_harness.mjs';
import { room, clock } from './_room.mjs';
import { ROUND_MS } from '../src/game/party.js';
import { makeUnit, campsLeft } from '../src/game/raiders.js';
import { neighbors, distance } from '../src/world/hexgrid.js';
import { isWater } from '../src/world/tileset.js';
import { addItem, countItem } from '../src/game/inventory.js';
import { place } from '../src/game/build.js';
import { foes } from '../src/game/fight.js';
import { fightBeat } from '../tools/bot/fighter.mjs';
import { isNight, dayOf } from '../src/game/state.js';

/** A flat, open patch: the middle of it and the six round it. */
const open = map => [...map].find(c => [c, ...neighbors(c.q, c.r).flatMap(n => [n, ...neighbors(n.q, n.r)])].every(n => { const o = map.get(n.q, n.r); return o && !isWater(o.terrain) && o.h === c.h && (!o.feature || o.feature.type === 'trees'); }));
const clear = (r) => { for (const s of r.sims) { s.state.units.length = 0; s.state.animals.length = 0; } r.hear(); };
/** Nobody else on the map, and a raider for each given hex. */
function foesAt(r, i, at, kind = 'raider') {
  const s = r.sims[i];
  const out = at.map(a => { const u = makeUnit(kind, 'raider', a, { mode: 'raid' }, s.state); s.state.units.push(u); return u.id; });
  r.hear();
  return out;
}
const night = s => { const n = s.lieDown(s.state.turn % 24 === 23); if (!n.ok) throw new Error(n.message); let x; do x = n.step(); while (!x.done && !x.waiting); return { n, x }; };
const sleepOn = (s, n) => { let x; do x = n.step(); while (!x.done && !x.waiting); if (x.done) s.nightOver(x.result); return x; };

test('what one of you builds, fells and drops is there for all', () => {
  const r = room(3);
  const at = open(r.sims[1].map);
  const col = r.sims[1].map.get(at.q, at.r);
  delete col.feature;
  place(r.sims[1].map, r.sims[1].state, col, 'hut');
  r.sims[2].state.picked['1,1:berries'] = 40;
  r.hear();
  for (const s of r.sims) { eq(s.map.get(at.q, at.r).feature.item, 'hut'); ok(s.state.built.some(b => b.item === 'hut')); eq(s.state.picked['1,1:berries'], 40); }
  ok(r.same());
});

test('two of you changing the same thing at once end with the same thing', () => {
  const r = room(3);
  for (let k = 0; k < 30; k++) {
    r.sims[k % 3].state.stock.x = { left: k };
    r.sims[(k + 1) % 3].state.stock.x = { left: 100 + k };
    r.parties[k % 3].flush(); r.parties[(k + 1) % 3].flush();
    if (k % 4 === 0) r.hear();
  }
  r.hear();
  ok(r.same());
});

test('your pack, skills and hour of the day stay your own', () => {
  const r = room(2);
  r.sims[0].wait(5);
  addItem(r.sims[0].state, 'hide', 3);
  r.hear();
  eq(r.sims[0].state.turn, 5); eq(r.sims[1].state.turn, 0);
  eq(countItem(r.sims[1].state, 'hide'), 0);
  eq(r.parties[1].cards.p0.turn, 5);
});

test('you can play to the end of your day, and morning waits for the last of you', () => {
  const r = room(3);
  clear(r);
  for (let i = 0; i < 13; i++) r.sims[0].wait(1);
  ok(isNight(r.sims[0].state)); ok(!isNight(r.sims[1].state));
  const a = night(r.sims[0]);
  ok(a.x.waiting); eq(r.sims[0].state.turn, 23); eq(r.parties[0].doing, 'asleep');
  r.hear();
  eq(r.sims[0].state.turn, 23);
  // Somebody who never sleeps drops in the last hour, like anybody.
  for (let i = 0; i < 23; i++) r.sims[1].wait(1);
  ok(r.sims[1].events.some(e => e.type === 'passOut'));
  const b = night(r.sims[1]);
  ok(b.x.waiting);
  for (let i = 0; i < 14; i++) r.sims[2].wait(1);
  r.hear();
  ok(sleepOn(r.sims[0], a.n).waiting, 'two asleep and one still up');
  const c = night(r.sims[2]);
  r.hear();
  for (const [i, x] of [[0, a], [1, b], [2, c]]) { ok(sleepOn(r.sims[i], x.n).done); eq(r.sims[i].state.turn, 24); eq(dayOf(r.sims[i].state).day, 2); }
  r.hear();
  ok(r.same());
});

test('the farm has one morning, however many of you there are', () => {
  const r = room(3);
  clear(r);
  const at = open(r.sims[0].map), col = r.sims[0].map.get(at.q, at.r);
  delete col.feature;
  place(r.sims[0].map, r.sims[0].state, col, 'net_set');
  const hut = r.sims[0].map.get(neighbors(at.q, at.r)[0].q, neighbors(at.q, at.r)[0].r);
  delete hut.feature;
  place(r.sims[0].map, r.sims[0].state, hut, 'hut');
  r.sims.forEach((s, i) => r.put(i, at));
  r.hear();
  const nights = r.sims.map(s => { s.state.turn = 14; return night(s).n; });
  r.hear();
  r.sims.forEach((s, i) => { const x = sleepOn(s, nights[i]); ok(x.done, `${i}: ${s.state.turn} ${r.parties.map(p => `${p.doing}${p.state.turn}/${p.dawn}`)} ${s.state.sleptNight}`); });
  r.hear();
  for (const s of r.sims) { eq(s.map.get(at.q, at.r).feature.fish, 2); }
});

test('when your day is used up nothing that takes time can be done, and you are told who you wait for', () => {
  const r = room(2);
  clear(r);
  const s = r.sims[0];
  s.state.dish = { id: 'broth', day: 1 };
  s.state.turn = 23; s.state.turnProgress = 0;
  s.wait(1);
  ok(r.parties[0].held);
  const w = s.wait(1);
  ok(!w.ok && /P1/.test(w.message), w.message);
});

test('a raid is met together: nobody gets past nightfall alone, nor far ahead after it', () => {
  const r = room(2);
  for (const s of r.sims) { s.state.turn = 96; }
  for (const p of r.parties) { p.dawn = 96; p.slow = 96; for (const c of Object.values(p.cards)) c.turn = 96; }
  for (const s of r.sims) for (const c of [...s.map]) if (c.feature?.type === 'camp') void c;
  r.hear();
  r.sims[0].wait(12);
  r.hear();
  eq(r.sims[0].state.turn, 108);
  r.sims[0].wait(1);
  eq(r.sims[0].state.turn, 108, 'held at nightfall'); ok(r.parties[0].held);
  eq(r.sims[0].state.raid.stage, 'omen');
  r.sims[1].wait(12);
  r.hear();
  ok(r.sims[0].state.turn >= 109, 'and on, now that the other is there');
  for (let i = 0; i < 6; i++) r.sims[0].wait(1);
  ok(r.sims[0].state.turn <= r.sims[1].state.turn + 2);
  r.hear();
  ok(r.sims.every(s => s.state.raid.stage === 'night'), 'and they have come');
  eq(r.sims[0].state.raid.band.length, r.sims[1].state.raid.band.length);
  ok(r.same());
});

test('a fight: each of you does one thing, and then they answer', () => {
  const r = room(2);
  clear(r);
  const at = open(r.sims[0].map), ring = neighbors(at.q, at.r);
  for (const s of r.sims) for (const n of [at, ...ring, ...ring.flatMap(x => neighbors(x.q, x.r))]) delete s.map.get(n.q, n.r).feature;
  r.put(0, ring[0]); r.put(1, ring[2]);
  foesAt(r, 0, [at, ring[4]], 'brute');
  ok(r.sims[0].watch()); r.hear();
  const f = r.sims[0].state.fight;
  eq(r.sims[1].state.fight?.id, f.id, 'the friend beside you is in it too');
  eq(f.members.length, 2);
  const hp = r.sims.map(s => s.state.hp), beats = f.beat;
  const a = r.parties[0].act({ do: 'guard' });
  ok(a.ok); eq(r.sims[0].state.fight.beat, beats, 'nobody has answered yet');
  ok(!r.parties[0].act({ do: 'guard' }).ok, 'once each');
  r.hear();
  const target = foes(r.sims[1].state)[0];
  const o = r.sims[1].fightOptions().find(x => ['strike', 'throw'].includes(x.do)) || { do: 'guard' };
  void target; void hp;
  ok(r.parties[1].act(o).ok);
  r.hear();
  eq(r.sims[0].state.fight.beat, beats + 1);
  eq(r.sims[0].state.fight.acted.length, 0);
  ok(r.same());
  // And its hours come out of both your days.
  const turns = r.sims.map(s => s.state.turn);
  for (let k = 0; k < 6 && r.sims[0].state.fight; k++) { for (const p of r.parties) p.act({ do: 'guard' }); for (const s of r.sims) s.state.hp = 10; r.hear(); }
  if (r.sims[0].state.fight) r.sims.forEach((s, i) => ok(s.state.turn > turns[i], 'an hour went by'));
});

/** Two of you with a brute between you, and one of you about to go down. */
function brawl(hp1 = 1, kind = 'brute') {
  const r = room(2, { seed: 'brawl' });
  clear(r);
  const at = open(r.sims[0].map), ring = neighbors(at.q, at.r);
  for (const s of r.sims) for (const n of [at, ...ring, ...ring.flatMap(x => neighbors(x.q, x.r))]) delete s.map.get(n.q, n.r).feature;
  r.put(0, ring[0]); r.put(1, ring[1]);
  foesAt(r, 0, [at], kind);
  r.sims[0].watch(); r.hear();
  r.sims[1].state.hp = hp1;
  r.at = at; r.ring = ring;
  return r;
}
const roundTill = (r, done, max = 12) => { for (let k = 0; k < max && !done(); k++) { r.parties.forEach((p, i) => { if (!r.sims[i].state.down && r.sims[i].state.fight) p.act({ do: 'wait' }); }); r.hear(); } };

test('down is not done for: a friend can help you up', () => {
  const r = brawl();
  // Everything it does lands on the weaker of you.
  roundTill(r, () => { const u = r.sims[0].state.units[0]; if (u?.intent && !r.sims[1].state.down) { u.intent = { kind: 'strike', cells: [{ q: r.sims[1].player.q, r: r.sims[1].player.r }], dmg: 3 }; } r.sims[0].state.hp = 10; return r.sims[1].state.down; });
  ok(r.sims[1].state.down, 'down'); eq(r.sims[1].state.stats.deaths, 0); ok(r.sims[1].state.fight, 'and still in it');
  eq(r.sims[0].state.fight.down, ['p1']);
  const o = r.sims[0].fightOptions().find(x => x.do === 'help');
  ok(o, 'a hand up is one of your choices');
  r.parties[0].act(o);
  r.hear();
  ok(!r.sims[1].state.down); ok(r.sims[1].state.hp > 0);
});

test('win it, and whoever is down gets up again', () => {
  const r = brawl();
  roundTill(r, () => { const u = r.sims[0].state.units[0]; if (u) u.intent = { kind: 'strike', cells: [{ q: r.sims[1].player.q, r: r.sims[1].player.r }], dmg: 3 }; r.sims[0].state.hp = 10; return r.sims[1].state.down; });
  r.sims[0].state.units[0].hp = 1;
  addItem(r.sims[0].state, 'spear', 1);
  for (let k = 0; k < 6 && r.sims[0].state.fight; k++) { r.sims[0].state.hp = 10; const o = r.sims[0].fightOptions().find(x => x.do === 'strike') || { do: 'wait' }; r.parties[0].act(o); r.hear(); }
  ok(!r.sims[0].state.fight, 'won'); ok(!r.sims[1].state.fight);
  ok(!r.sims[1].state.down); ok(r.sims[1].state.hp >= 1); eq(r.sims[1].state.stats.deaths, 0);
  ok(r.same());
});

for (const late of [false, true]) test(late ? 'both down in the afternoon: you wake at home, and your day is over' : 'both down in the morning: you are up again at home eight hours later', () => {
  const r = brawl();
  if (late) r.sims.forEach(s => { s.state.turn = 14; });
  for (let k = 0; k < 10 && r.sims[0].state.fight; k++) {
    const u = r.sims[0].state.units[0];
    r.sims[0].state.hp = Math.min(1, r.sims[0].state.hp);
    u.intent = { kind: 'strike', cells: r.sims.map(s => ({ q: s.player.q, r: s.player.r })), dmg: 4 };
    r.parties.forEach((p, i) => { if (!r.sims[i].state.down) p.act({ do: 'wait' }); });
    r.hear();
  }
  for (const s of r.sims) { eq(s.state.stats.deaths, 1); ok(s.state.hp > 0); ok(!s.state.fight); ok(!s.state.down); eq(s.state.turn, late ? 23 : 8); }
  ok(!r.sims[0].state.units[0]?.engaged, `and nobody is fighting it: ${JSON.stringify(r.sims[0].state.units[0])}`);
  if (!late) return;
  const n = r.sims.map(s => night(s).n);
  r.hear();
  r.sims.forEach((s, i) => { ok(sleepOn(s, n[i]).done); eq(s.state.turn, 24); });
});

test('whoever keeps the others waiting stands their guard', () => {
  const r = brawl(10);
  const beat = r.sims[0].state.fight.beat;
  r.parties[0].act({ do: 'guard' }); r.hear();
  eq(r.sims[0].state.fight.beat, beat);
  clock.t += ROUND_MS + 1000;
  r.hear();
  eq(r.sims[0].state.fight.beat, beat + 1);
  // The one settling it can be the slow one as well.
  r.parties[1].act({ do: 'guard' }); r.hear();
  clock.t += ROUND_MS + 1000;
  r.hear();
  eq(r.sims[1].state.fight.beat, beat + 2);
});

test('somebody drops out of a fight, and the rest of you go on with it', () => {
  for (const gone of [0, 1]) {
    const r = brawl(10);
    const stays = 1 - gone;
    // The host is the one everybody talks through: here the other way about, only the fight's owner goes.
    r.cut.add(`p${gone}`);
    r.parties[gone].quit = true;
    if (gone === 0) { r.parties[1].hostId = 'p1'; r.parties[1].gone('p0'); } else r.parties[0].gone('p1');
    r.hear();
    const s = r.sims[stays];
    ok(s.state.fight, 'still fighting'); eq(s.state.fight.owner, `p${stays}`); eq(s.state.fight.members, [`p${stays}`]);
    const b = s.state.fight.beat;
    ok(r.parties[stays].act({ do: 'guard' }).ok);
    ok(!s.state.fight || s.state.fight.beat === b + 1);
  }
});

test('two fights over the same raider become one', () => {
  const r = room(2, { seed: 'brawl' });
  clear(r);
  const at = open(r.sims[0].map), ring = neighbors(at.q, at.r);
  for (const s of r.sims) for (const n of [at, ...ring, ...ring.flatMap(x => neighbors(x.q, x.r))]) delete s.map.get(n.q, n.r).feature;
  r.put(0, ring[0]); r.put(1, ring[3]);
  foesAt(r, 0, [at]);
  for (const s of r.sims) s.watch();
  ok(r.sims[0].state.fight.id !== r.sims[1].state.fight.id);
  r.hear();
  eq(r.sims[0].state.fight.id, r.sims[1].state.fight.id);
  eq(r.sims[0].state.fight.members.slice().sort(), ['p0', 'p1']);
  eq(Object.keys(r.sims[1].state.fights).length, 1);
  ok(r.same());
});

test('a camp taken by three bots, to the end, and the same world for all', () => {
  const r = room(3, { seed: 'camp' });
  const camp = campsLeft(r.sims[0].map).find(c => !c.feature.boss);
  for (const s of r.sims) { addItem(s.state, 'spear', 1); s.state.hp = 10; }
  const guard = r.sims[0].state.units.find(u => u.home?.q === camp.q && u.home?.r === camp.r);
  const near = [...r.sims[0].map].filter(c => { if (distance(c.q, c.r, camp.q, camp.r) !== 5 || isWater(c.terrain) || c.feature) return false; r.put(0, c); return (r.sims[0].path(guard)?.length || 99) < 12; });
  r.sims.forEach((s, i) => r.put(i, near[i % near.length]));
  r.hear();
  let fought = 0, rounds = 0;
  for (let k = 0; k < 400; k++) {
    r.sims.forEach((s, i) => {
      if (s.state.fight) { if (!s.state.down && !r.parties[i].acted) { rounds++; if (s.state.fight.members.length > 1) fought++; fightBeat(s); } return; }
      if (s.state.turn >= 23 || r.parties[i].held) return;
      const g = s.state.units.filter(u => u.home?.q === camp.q && u.home?.r === camp.r && u.mode === 'guard').sort((a, b) => distance(a.q, a.r, s.player.q, s.player.r) - distance(b.q, b.r, s.player.q, s.player.r))[0];
      if (!g) return;
      const p = s.path(g); if (p?.[1] && s.canStep(p[1]) && p.length > 2) s.arrive(p[1].q, p[1].r);
    });
    r.hear();
    if (r.sims.every(s => s.state.turn >= 23 || !s.state.units.some(u => u.home?.q === camp.q && u.home?.r === camp.r))) break;
  }
  ok(fought > 10, `fought together: ${fought} of ${rounds}`);
  ok(r.same(), 'the same world');
});

run('two to four of you');
