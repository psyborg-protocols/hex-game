// sim.js
// The whole game with nobody looking at it.
//
// Every rule can be reached from here, and nothing here touches a screen: the
// browser (main.js) and the headless player (tools/play.mjs) both play through
// this one object, so what the simulated games prove is what you play. A verb
// returns { ok, message, ... }; whatever happened besides is queued as events,
// taken with drain().

import { Rng } from '../core/rng.js';
import { neighbors, distance } from '../world/hexgrid.js';
import { findPath, canStep, walkEffort, isBridged } from '../world/pathfinding.js';
import { isWater } from '../world/tileset.js';
import { farBank } from '../world/banks.js';
import { createState, worldClock, dayOf, isFree, homes, isMine, theirsAt, TURNS_PER_DAY, DAY_TURNS, itemName, ITEMS } from './state.js';
import { destroyStructure } from './build.js';
import { countItem, removeItem, addItem, walkOneStep, spend, canSpend, maxEnergy, lentCount } from './inventory.js';
import { maxHp, weaponOf } from './gear.js';
import { levelOf, learnGather, learnWork, firstTime } from './skills.js';
import * as actions from './actions.js';
import * as farm from './farm.js';
import { checkRecipe, craft } from './crafting.js';
import { harvestsHere, scenicOf, isMeditated } from './discovery.js';
import { HIDDEN } from './discovery.js';
import * as mind from './mind.js';
import * as eco from './economy.js';
import * as jobs from './jobs.js';
import * as raiders from './raiders.js';
import * as fighters from './fighters.js';
import * as fight from './fight.js';
import * as animals from './animals.js';
import * as places from './places.js';
import * as sleep from './sleep.js';
import * as bandit from './bandit.js';
import * as ways from './ways.js';
import { catchSwarm } from './swarm.js';
import { walkOptsOf, leaveCart, takeCart, cartNear, cartNews } from './cart.js';
import { KNIFE, hidesFrom, readyKnife, useTool, grindstone, isDull } from './ways.js';
import { TUNING } from './tuning.js';
import { note, answer } from './journal.js';
import { addDrop, dropAt, pickUp } from './drops.js';
import { spendMoveStep, spendAction, addTurnProgress, advanceTurn } from './turns.js';
import { wantsLook } from './explorer.js';

const no = message => ({ ok: false, message });
/** Two turns of light left: time enough to find a door. */
const DUSK_SIGN = DAY_TURNS - 2;

export class Sim {
  constructor({ map, seed = map.seed, state = null, player = null, rng = null, free = false }) {
    this.world = { map, seed };
    this.map = map;
    this.rng = rng || new Rng(`${seed}:play:${Math.random()}`);
    this.state = state || createState({ free });
    this.player = player || { q: map.spawn.q, r: map.spawn.r };
    this.events = [];
    this.shift = null;
    if (!state) {
      raiders.garrisonCamps(map, this.state);
      animals.populate(map, this.state, new Rng(`${seed}:beasts`));
    }
  }

  emit(e) { this.events.push(e); }
  drain() { const e = this.events; this.events = []; return e; }
  get at() { return this.player; }
  col(at = this.player) { return this.map.get(at.q, at.r); }
  near(n, test) { return [...actions.neighborsWithin(this.map, this.player, n)].filter(test); }

  // ------------------------------------------------------------------ time

  turnCtx() {
    const { world, state, player } = this;
    return { rng: this.rng, stop: u => distance(u.q, u.r, player.q, player.r) <= fight.noticeRange(world, state, player, u) };
  }

  /** Levels earned in passing, and everything done for the first time. */
  flushTaught() {
    for (const t of this.state.taught?.splice(0) || []) {
      if (t.first) this.emit({ type: 'mind', moments: [{ kind: 'first', title: t.first, xp: t.xp }], levels: t.levels });
      else this.learned(t.skill, t.levels);
    }
  }

  /** Whatever a run of turns brought. Returns true if you should stop what you were at. */
  settle(turns) {
    this.flushTaught();
    let halt = false;
    for (const t of turns) {
      this.emit({ type: 'turn', ...t, events: undefined });
      for (const e of t.events) this.happened(e);
      // The last of the light: is anybody about?
      if (dayOf(this.state).turnInDay === DUSK_SIGN && t.turn) {
        const e = bandit.signAtDusk(this.map, this.state, this.player);
        if (e) this.emit(e);
        const sc = sleep.sleepContext(this.map, this.state, this.player);
        const high = this.map.surfaceAt(this.player.q, this.player.r) >= 5, far = farBank(this.map, this.player);
        if (sc.chill && (high || (far && !this.state.toldFar))) { if (!high) this.state.toldFar = 1; this.emit({ type: 'chill', high, far }); }
      }
      if (t.passOut) { this.emit({ type: 'passOut' }); halt = true; }
      if (t.warn || t.fatigued) halt = true;
    }
    if (this.state.hp <= 0 && !this.fallen) { this.fall(); return true; }
    return this.watch() || halt;
  }

  /** An event of the world's, on its way to whoever is looking. */
  happened(e) {
    const { state } = this;
    if (e.type === 'fell') this.felled(e);
    if (e.type === 'gotAway') this.gotAway(e);
    if (e.type === 'omen') note(state, `moon:${state.raid.moon}`, "There are fires all along the far bank. They're coming tonight.");
    if (e.type === 'held') answer(state, `moon:${e.moon}`, e.lost ? "They came, and they did some damage, but I'm still here." : 'They came, and they got nothing.');
    if (e.type === 'dawn') answer(state, `moon:${e.moon}`, e.lost ? 'They burned what they could, and they left when it got light.' : 'They went home with nothing.');
    if (e.type === 'smokedOut') this.emit({ type: 'place', ...e.place });
    this.emit(e);
  }

  /** Has anything seen you? Then it is a fight. */
  watch() {
    const { world, state, player } = this;
    // With friends, whoever settles the fight sees to who joins it.
    if (world.party && (state.fight || this.asleep)) return !!state.fight;
    const seen = fight.noticing(world, state, player);
    if (!seen.length) return !!state.fight || !!world.party?.joinNear();
    for (const e of fight.engage(world, state, player, seen)) this.emit(e);
    return true;
  }

  passMove(share = 1) { return this.settle(spendMoveStep(this.world, this.state, this.player, this.turnCtx(), share)) || !!this.world.party?.held; }
  passAction(cost = 1) { return this.settle(spendAction(this.world, this.state, this.player, cost, this.turnCtx())); }
  /** With friends: the hour I was held back from may come now (party.js). */
  passHeld() { if (this.state.turnProgress >= 1) this.settle(addTurnProgress(this.world, this.state, this.player, 0, this.turnCtx())); }
  /** With friends: morning came while I was nowhere near done. I slept where I was, and no harm came of it. */
  overtaken(last) {
    const { state, world, player } = this;
    state.turn = Math.max(state.turn, last);
    state.turnProgress = 0;
    state.sleptNight = dayOf(state).day;
    const t = advanceTurn(world, state, player, { sleeping: true, rng: this.rng });
    state.energy = Math.max(state.energy, Math.round(maxEnergy(state) * 0.8));
    this.emit({ type: 'overtaken' });
    this.settle([t]);
  }
  /** With friends: what happened where somebody else was. */
  others(events, from) {
    const { state } = this;
    for (const e of events) {
      e.other = from;
      if (['omen', 'held', 'dawn'].includes(e.type)) { if (e.type !== 'omen' && !e.lost) state.stats.nightsHeld = (state.stats.nightsHeld || 0) + 1; this.happened(e); continue; }
      if (e.type === 'place' && this.world.party?.mode !== 'race') e.mine = places.alsoMine(this.world, state, e.place);
      if (e.type === 'campBurned') answer(state, `camp:${e.q},${e.r}`, 'We burned it down.');
      this.emit(e);
    }
  }
  /** Pass a turn, or several, until something happens. It rests you (restGain in turns.js). */
  wait(n = 1) {
    for (let i = 0; i < n; i++) if (this.settle(addTurnProgress(this.world, this.state, this.player, 1, { ...this.turnCtx(), resting: true }))) return { ok: true, stopped: true };
    return { ok: true };
  }

  // -------------------------------------------------------------- walking

  walkOpts() { return walkOptsOf(this.state, this.map, this.player); }
  path(to, limit = 6000) { return findPath(this.map, this.player, to, { ...this.walkOpts(), limit }); }
  canStep(to) { return canStep(this.map, this.player, to, this.walkOpts()); }

  /**
   * You have come to a hex (the browser walks the figure there; the bot just
   * says so). Returns true if you should stop walking.
   */
  arrive(q, r) {
    const { state, map, world, player } = this;
    player.q = q; player.r = r;
    const col = map.get(q, r);
    const onRoad = col?.terrain === 'path';
    if (col && (isWater(col.terrain) || isBridged(map, player))) { state.stats.crossed = 1; firstTime(state, 'crossed', isWater(col.terrain) && !isBridged(map, player) ? 'On the water' : 'Across'); }
    const today = dayOf(state).day;
    if (state.strides?.day !== today) state.strides = { day: today, n: 0 };
    if (col && !isWater(col.terrain)) state.strides.n += 1;
    const { exhausted } = walkOneStep(state, { cartOnRoad: onRoad && state.worn.pack === 'cart', effort: walkEffort(col) });
    const m = mind.onStep(world, state, player);
    if (m.moments.length || m.levels.length) this.emit({ type: 'mind', ...m });
    const before = this.events.length;
    animals.startle(world, state, player, this.events);
    let halt = this.events.length > before && this.events.some((e, i) => i >= before && e.type === 'bolted');
    for (const e of places.notice(world, state, player)) this.emit({ type: 'seen', entry: e });
    const pile = dropAt(state, q, r);
    if (pile) { const got = pickUp(state, pile.id); if (got && (got.got.length || got.gold)) this.emit({ type: 'loot', ...got, q, r }); }
    halt = this.passMove(onRoad ? 0.75 : 1) || halt;
    if (exhausted && !state.toldTired) { this.emit({ type: 'exhausted' }); state.toldTired = worldClock(state); }
    if (!exhausted) state.toldTired = 0;
    return halt || !!state.fight;
  }

  /** What was left lying where you stand, because your pack was full. */
  pickUpHere() {
    const pile = dropAt(this.state, this.player.q, this.player.r);
    const got = pile && pickUp(this.state, pile.id);
    if (!got) return no('');
    if (!got.got.length && !got.gold) return no('Your pack is full.');
    this.emit({ type: 'loot', ...got, q: this.player.q, r: this.player.r });
    return { ok: true };
  }

  /** Walk a way, a hex at a time. For the headless player. */
  walkTo(to, { limit = 6000, near = 0 } = {}) {
    if (distance(this.player.q, this.player.r, to.q, to.r) <= near) return { ok: true };
    const p = this.path(to, limit);
    if (!p) return no("There's no way there on foot.");
    for (const c of p.slice(1, near ? p.length - near : undefined)) {
      if (this.state.fight) return { ok: false, stopped: true };
      if (!this.canStep(c)) return { ok: false, stopped: true };
      if (this.arrive(c.q, c.r)) return { ok: this.player.q === to.q && this.player.r === to.r, stopped: true };
    }
    return { ok: true };
  }

  // -------------------------------------------------------------- looking

  canLook() { return wantsLook(this.state, this.player.q, this.player.r); }
  /** You have stood still long enough to look the place over. */
  look() {
    const res = mind.onExplored(this.world, this.state, this.player);
    if (res.found) this.emit({ type: 'explored', q: this.player.q, r: this.player.r, ...res });
    for (const e of places.notice(this.world, this.state, this.player)) this.emit({ type: 'seen', entry: e });
    return { ok: !!res.found, ...res };
  }
  scenicHere() {
    const s = scenicOf(this.map, this.col());
    return s.tier && !isMeditated(this.state, this.player.q, this.player.r) ? s : null;
  }
  /** Sit, and let it settle. */
  sit() {
    const res = mind.onMeditated(this.world, this.state, this.player);
    if (!res.meditated) return no('');
    this.emit({ type: 'mind', ...res });
    this.passAction(1);
    return { ok: true, ...res };
  }
  /** Is there rock underfoot you could read, and have not today? */
  canProspect() {
    const { q, r } = this.player;
    return levelOf(this.state, 'mind') >= 3 && ['stony', 'steppes'].includes(this.col()?.terrain) && canSpend(this.state, 1)
      && this.state.mind.prospected?.[`${q},${r}`] !== dayOf(this.state).day;
  }
  prospect() {
    const res = actions.prospect(this.world, this.state, this.player, distance);
    if (res.ok) this.passAction(1);
    return res;
  }

  // ------------------------------------------------------------- gathering

  harvests() { return harvestsHere(this.map, this.state, this.player); }
  harvest(id) {
    if (this.state.fight) return no('Not now.');
    const { q, r } = this.player;
    const res = actions.harvest(this.world, this.state, this.player, id, this.rng);
    if (!res.ok) return res;
    if (id in HIDDEN) this.learned('mind', mind.onFind(this.state, q, r, id));
    this.after(res);
    this.passAction(1);
    return res;
  }
  /** Smoke them, and shake them into the skep (swarm.js). */
  catchSwarm() {
    if (this.state.fight) return no('Not now.');
    const res = catchSwarm(this.world, this.state, this.player, this.rng);
    if (!res.ok) return res;
    this.after({ ...res, stung: 0 });
    this.passAction(2);
    return res;
  }
  /** Put the edge back on the knife. The stone is still a stone. */
  sharpen() {
    if (this.state.fight) return no('Not now.');
    const on = grindstone(this.state);
    if (!countItem(this.state, KNIFE) || !on) return no('You need a stone to sharpen it with.');
    spend(this.state, TUNING.sharpenCost);
    ways.sharpen(this.state);
    this.passAction(0.5);
    return { ok: true, message: on === 'whetstone' ? "That's much better. It's properly sharp again." : "It takes longer with just a stone, but it's sharp again." };
  }
  shake() {
    const res = actions.shakeTree(this.world, this.state, this.player);
    if (res.ok) this.passAction(0.5);
    return res;
  }
  /** Art to pick again, levels to say, tools that broke. */
  after(res) {
    if (res.changed?.length) this.emit({ type: 'art', columns: res.changed });
    if (res.column) this.emit({ type: 'built', q: res.column.q, r: res.column.r });
    for (const b of res.broke || []) if (/_axe$/.test(b.broke || b)) this.state.stats.axesBroken = (this.state.stats.axesBroken || 0) + 1;
    for (const b of res.broke || []) this.emit(b.broke ? { type: 'broke', item: b.broke, left: b.left } : { type: 'broke', item: b });
    if (res.dulled) this.emit({ type: 'dulled', item: KNIFE });
    this.learned(res.skill, res.levels);
    if (res.stung) this.emit({ type: 'stung', dmg: res.stung });
  }
  learned(skill, levels) {
    if (!levels?.length) return;
    // Better not said than said without a name.
    if (!skill) { console.warn('a level with no skill'); return; }
    this.emit({ type: 'levels', skill, levels });
  }

  // -------------------------------------------------------------- making

  villageHere() {
    const col = [this.player, ...neighbors(this.player.q, this.player.r)].map(c => this.map.get(c.q, c.r)).find(c => c?.feature?.type === 'village');
    return col || null;
  }
  ctx() { return { at: this.player, distance, village: eco.villageContext(this.state, this.villageHere()) }; }
  canCraft(id) { return checkRecipe(this.state, id, this.ctx()); }
  craft(id) {
    if (this.state.fight) return no('Not now.');
    const res = craft(this.state, id, this.ctx(), null, this.rng);
    if (!res.ok) return { ...res, message: res.reasons[0] };
    for (const b of res.broke) this.emit({ type: 'broke', item: b });
    if (res.dulled) this.emit({ type: 'dulled', item: KNIFE });
    this.learned(res.recipe.skill, res.levelsGained);
    if (res.effect === 'feast') this.feast();
    this.passAction(res.recipe.level >= 3 ? 2 : 1);
    return res;
  }
  /** Those who came to help: where they stand, and for how long (fighters.js). */
  station(n) {
    const k = fighters.station(this.state, this.player, n);
    const all = !fighters.following(this.state).length;
    return k ? { ok: true, n: k, message: !all ? `${k === 1 ? 'One' : 'Some'} of you stay here. The rest, with me.` : k === 1 ? 'Stay here. I\'ll be back for you.' : "Stay here, all of you. I'll be back." } : no("There's nobody near enough to hear me.");
  }
  recall(post) { const k = fighters.recall(this.state, this.player, post); return k ? { ok: true, n: k, message: 'Come on. You\'re with me.' } : no("They're too far away to hear me."); }
  extendStay(who, how) { return fighters.extend(this.state, this.player, who, how); }
  feast() {
    const who = eco.trustingVillages(this.map, this.state);
    const n = raiders.muster(this.world, this.state, this.player, Math.min(8, 2 + who.length * 2), 2);
    this.state.hp = maxHp(this.state);
    this.state.energy = maxEnergy(this.state);
    this.emit({ type: 'feast', n });
    answer(this.state, 'feast', 'They all came. I had to borrow plates.');
  }

  sites(id, opts) { return actions.placementSpots(this.world, this.state, this.player, id, opts); }
  canBuild(id, target, opts) { return actions.checkBuild(this.world, this.state, this.player, id, target, this.ctx(), opts); }
  build(id, target, opts = {}) {
    if (this.state.fight) return no('Not now.');
    const res = actions.build(this.world, this.state, this.player, id, target, this.ctx(), { ...opts, rng: this.rng });
    if (!res.ok) return res;
    res.skill = undefined;
    this.after({ ...res, levels: null });
    this.learned(actions.build && RECIPE_SKILL(id), res.levels);
    if (id === 'campfire') this.signal();
    this.passAction(id === 'house' ? 6 : id === 'hut' || id === 'bridge' ? 3 : 1);
    return res;
  }
  /** Smoke near a camp, and those who trust you watching for it. */
  signal() {
    const n = raiders.answerSignal(this.world, this.state, this.player, eco.trustingVillages(this.map, this.state));
    if (n) this.emit({ type: 'signal', n });
    return n;
  }
  pitchTent(target) { return this.simple(actions.pitchTent(this.world, this.state, this.player, target)); }
  /** Stand the cart here, with what is in it, or take hold of it again. */
  leaveCart() { return this.state.fight ? no('Not now.') : this.simple(leaveCart(this.world, this.state, this.player), 0.5); }
  takeCart(col) {
    if (this.state.fight) return no('Not now.');
    const news = cartNews(col || cartNear(this.map, this.player));
    if (news) this.emit({ type: 'cartRobbed', ...news });
    return this.simple(takeCart(this.world, this.state, this.player, col), 0.5);
  }
  /** Look in it. What is missing is told then. */
  openCart(col) { const news = cartNews(col); if (news) this.emit({ type: 'cartRobbed', ...news }); }
  packTent(col) { return this.simple(actions.packTent(this.world, this.state, col)); }
  mend(col) { return this.simple(actions.mend(this.state, col)); }
  lime(col) { return this.simple(actions.limeWall(this.state, col)); }
  feedFire(col) { return this.simple(actions.feedFire(this.world, this.state, col), 0.5); }
  simple(res, cost = 1) {
    if (!res.ok) return res;
    this.after(res);
    this.passAction(cost);
    return res;
  }

  // -------------------------------------------------------------- the farm

  fieldHere() { return this.col()?.feature?.type === 'field' ? farm.fieldWork(this.map, this.state, this.col()) : null; }
  workField() {
    const res = actions.workField(this.world, this.state, this.player);
    if (!res.ok) return res;
    this.after(res);
    this.passAction(1);
    return res;
  }
  /** Would this crop take, in the field you stand on? */
  canSow(crop) { return crop !== 'herb' || actions.isShady(this.map, this.col()); }
  sowHere(crop) {
    const col = this.col();
    if (!this.canSow(crop)) return no('Herbs only grow in the shade, beside trees or water.');
    const res = farm.resow(this.state, col, crop);
    if (!res.ok) return res;
    firstTime(this.state, `crop:${crop}`, `The first ${crop}`);
    this.learned('homesteading', learnWork(this.state, 'homesteading', 'field', 3));
    this.emit({ type: 'art', columns: [col] });
    this.passAction(1);
    return res;
  }
  takeWaiting(col) { return this.simple(farm.takeWaiting(this.state, col), 0.5); }
  feedHens(col, n) { return this.simple(farm.feedHens(this.state, col, n), 0.5); }

  // ------------------------------------------------------------ old places

  placeHere() { return places.placeNear(this.map, this.player); }
  mendPlace(col, index) {
    const w = places.placeWays(this.state, col)[index];
    const res = places.mendPlace(this.world, this.state, col, index);
    if (!res.ok) return res;
    this.learned(w.skill, res.levels);
    this.learned('mind', res.mindLevels);
    this.emit({ type: 'place', ...res });
    this.passAction(3);
    return res;
  }
  /** The stones, and the garden: you only have to get there. */
  enterPlace(col) {
    const p = places.placeOf(col);
    if (!p || p.feature.done || p.ways || p.id === 'bear_cave') return no('');
    if (distance(col.q, col.r, this.player.q, this.player.r) > 0 && p.id === 'standing_stones') return no('');
    const res = places.finishPlace(this.world, this.state, col);
    this.learned('mind', res.mindLevels);
    this.emit({ type: 'place', ...res });
    this.passAction(2);
    return res;
  }

  // -------------------------------------------------------------- villages

  visit(col = this.villageHere()) {
    if (!col) return null;
    eco.ensureVillage(this.state, col.feature, col.q, col.r, this.world.seed);
    for (const id of jobs.confiscate(this.state, col)) this.emit({ type: 'taken', item: id });
    const t = eco.trustOf(this.state, col.q, col.r);
    t.visits = (t.visits || 0) + 1;
    return t;
  }
  favour(col) {
    const res = eco.giveFavour(this.state, col);
    if (!res.ok) return res;
    const m = mind.onTrust(this.world, this.state, col);
    this.emit({ type: 'mind', ...m });
    const only = eco.kindOf(col.feature).only;
    note(this.state, `only:${only}`, ONLY_WORDS[only] || `They sell ${itemName(only).toLowerCase()} at ${col.feature.name}. I haven't seen that anywhere else.`, { q: col.q, r: col.r });
    this.passAction(1);
    return res;
  }
  buy(col, id) {
    const res = eco.buy(this.state, col, id);
    if (res.ok && ITEMS[id]?.only) answer(this.state, `only:${id}`, "I've got my own now.");
    return res;
  }
  sell(col, id) { return eco.sell(this.state, col, id); }
  hire(col, id) { return eco.hire(this.state, col, id); }
  giveBack(col) { return eco.returnHired(this.state, col); }
  lesson(col) {
    const res = eco.takeLesson(this.state, col);
    if (res.ok) this.passAction(3);
    return res;
  }
  /** Put a salve on, out of a fight. In one it goes on by itself when it is that or fall (fight.js). */
  useSalve() {
    const { state } = this, healed = Math.min(ITEMS.salve.heal, maxHp(state) - state.hp);
    if (state.fight || state.hp <= 0 || !countItem(state, 'salve')) return no('Not now.');
    if (healed <= 0) return no("I'm not hurt, so I'd only be wasting it.");
    if (!isFree(state)) removeItem(state, 'salve', 1);
    state.hp += healed;
    return { ok: true, healed, message: "It stings, but that's already better." };
  }
  heal(col) { return this.simple(eco.beHealed(this.state, col)); }

  startShift(col) {
    const res = jobs.startShift(this.state, col);
    if (res.ok) this.shift = { ...res.shift, col };
    return res;
  }
  /** A turn at the bench. Returns true when the shift is over, one way or the other. */
  shiftTurn() {
    const s = this.shift;
    if (!s) return true;
    const halt = this.settle(addTurnProgress(this.world, this.state, this.player, 1, this.turnCtx()));
    s.done += 1;
    spend(this.state, 0.5);
    return s.done >= s.turns || (halt && !!this.state.fight);
  }
  endShift() {
    const s = this.shift;
    this.shift = null;
    const res = jobs.endShift(this.state, s.col, s, () => this.rng.next());
    this.learned(s.job.skill, res.levels);
    return res;
  }
  handIn(col) {
    const res = jobs.handIn(this.state, col);
    if (res.ok) this.learned(jobs.jobOf(col.feature)?.skill, res.levels);
    return res;
  }

  /** The ferry: { to, price } from the fishers, or back again from where it left you. */
  ferry() {
    const v = this.villageHere();
    const f = this.state.ferry;
    if (f && distance(f.far.q, f.far.r, this.player.q, this.player.r) <= 2) return { to: f.back, price: 3, back: true };
    if (!v || !eco.ferryPrice(v) || !eco.isTrusted(this.state, v.q, v.r) || eco.isRaided(this.state, v.q, v.r)) return null;
    const far = ferryLanding(this.map, v);
    return far ? { to: far, price: eco.ferryPrice(v), from: { q: this.player.q, r: this.player.r } } : null;
  }
  takeFerry() {
    const f = this.ferry();
    if (!f) return no('');
    if (!isFree(this.state) && this.state.gold < f.price) return no("I can't afford the crossing.");
    if (!isFree(this.state)) this.state.gold -= f.price;
    if (!f.back) this.state.ferry = { far: f.to, back: { q: this.player.q, r: this.player.r } };
    this.player.q = f.to.q; this.player.r = f.to.r;
    this.emit({ type: 'ferried', q: f.to.q, r: f.to.r });
    firstTime(this.state, 'crossed', 'On the water');
    this.settle(addTurnProgress(this.world, this.state, this.player, 1, this.turnCtx()));
    return { ok: true, message: f.back ? 'They took me back across.' : "They took me across, and they said they'd keep an eye out for me." };
  }

  // --------------------------------------------------------------- stranded
  //
  // Whatever you have got yourself into, there is a way back to where you began:
  // the current sets towards your own bank, and no rock is so sheer you cannot
  // scramble out of what you jumped down into. It hurts, and it only goes home.

  /** Cut off from the old camp on foot? { how, to } or null. */
  wayBack() {
    const { map, player } = this;
    const key = `${map.shape}:${player.q},${player.r}:${countItem(this.state, 'boat') > 0}`;
    if (this.backKey === key) return this.back;
    this.backKey = key;
    this.back = null;
    const start = map.spawn;
    const seen = new Set([`${start.q},${start.r}`]);
    const queue = [start];
    for (const c of queue) for (const n of neighbors(c.q, c.r)) {
      const k = `${n.q},${n.r}`;
      // Backwards: what you could walk home from.
      if (seen.has(k) || !canStep(map, n, c, this.walkOpts())) continue;
      seen.add(k);
      queue.push({ q: n.q, r: n.r });
    }
    if (seen.has(`${player.q},${player.r}`)) return null;
    let best = null;
    for (const c of queue) {
      const col = map.get(c.q, c.r);
      if (!col || isWater(col.terrain) || col.feature?.type === 'village' || col.feature?.wall) continue;
      const d = distance(c.q, c.r, player.q, player.r);
      if (!best || d < best.d) best = { q: c.q, r: c.r, d };
    }
    if (!best) return null;
    const wet = neighbors(player.q, player.r).some(n => isWater(map.get(n.q, n.r)?.terrain));
    const flood = [{ q: player.q, r: player.r }];
    const near = new Set([`${player.q},${player.r}`]);
    for (const c of flood) { if (flood.length > 60) break; for (const n of neighbors(c.q, c.r)) if (!near.has(`${n.q},${n.r}`) && canStep(map, c, n, this.walkOpts())) { near.add(`${n.q},${n.r}`); flood.push({ q: n.q, r: n.r }); } }
    // On open ground across the river you have to come down to the water first.
    if (!wet && flood.length > 60) return null;
    this.back = { how: wet ? 'swim' : 'scramble', to: { q: best.q, r: best.r }, d: best.d };
    return this.back;
  }
  takeWayBack() {
    const w = this.wayBack();
    if (!w || this.state.fight) return no('');
    if (!isFree(this.state)) {
      this.state.hp = Math.max(1, this.state.hp - (w.how === 'swim' ? 3 : 2));
      this.state.energy = Math.min(this.state.energy, w.how === 'swim' ? 2 : 6);
    }
    this.player.q = w.to.q; this.player.r = w.to.r;
    this.emit({ type: 'ferried', q: w.to.q, r: w.to.r, how: w.how });
    this.settle(addTurnProgress(this.world, this.state, this.player, 2, this.turnCtx()));
    return { ok: true, message: w.how === 'swim' ? "I made it back across, mostly because the current was going my way. I'm freezing." : "I climbed out, but I've scraped my hands to pieces. I don't want to do that again." };
  }

  // ---------------------------------------------------------------- hunting

  /** Deer you could take from here: { id, how } or []. */
  quarry() {
    const w = weaponOf(this.state);
    return animals.deerNear(this.state, this.player, w.ranged ? w.ranged[1] : w.reach || 1)
      .filter(d => (w.ranged ? distance(d.q, d.r, this.player.q, this.player.r) >= 1 && fight.clearShot(this.map, this.player, d) : w.id && fight.inReach(this.world, this.player, d, w)))
      .map(d => ({ id: d.id, q: d.q, r: d.r, how: w.ranged ? 'shoot' : 'strike' }));
  }
  hunt(id) {
    const d = this.quarry().find(x => x.id === id);
    const deer = d && this.state.animals.find(a => a.id === id);
    if (!deer) return no("It's gone.");
    spend(this.state, 0.5);
    deer.hp -= weaponOf(this.state).open ?? weaponOf(this.state).dmg + 1;
    const killed = deer.hp <= 0;
    if (killed) this.felled({ unit: deer, by: 'you' });
    else animals.startle(this.world, this.state, deer, this.events);
    this.state.animals = this.state.animals.filter(raiders.alive);
    this.learned('homesteading', learnGather(this.state, 'homesteading', 3));
    this.passAction(1);
    return { ok: true, killed, message: killed ? 'A clean end.' : 'I hit it, but it ran off.' };
  }
  /** Hold out something to a wild dog. */
  feedDog(id) {
    const dog = this.state.animals.find(a => a.id === id);
    if (!dog || !fight.canFeed(this.state, this.player, dog)) return no('');
    const food = fight.DOG_LIKES.find(x => countItem(this.state, x) > lentCount(this.state, x));
    removeItem(this.state, food, 1);
    const won = this.rng.next() < 0.55 + 0.2 * (levelOf(this.state, 'mind') - 2);
    if (won) {
      this.state.animals = this.state.animals.filter(a => a.kind !== 'wild_dog');
      if (this.state.fight && !fight.foes(this.state).length) fight.endFight(this.state);
      addItem(this.state, 'dog', 1);
      firstTime(this.state, 'dog', 'A dog of my own');
      this.emit({ type: 'tamed' });
      note(this.state, 'dog', `It took the ${itemName(food).toLowerCase()} right out of my hand, and it's been following me ever since.`, { done: true });
    } else if (this.state.fight) { const r = fight.beat(this.world, this.state, this.player, { do: 'wait' }, this.rng); this.fought(r); }
    return { ok: true, won, message: won ? "It ate out of my hand, and now it won't leave. I think I've got a dog." : 'It grabbed the food and backed away growling. I could try again.' };
  }

  // ------------------------------------------------------------------ fights

  fightOptions() { return this.state.fight ? fight.options(this.world, this.state, this.player) : []; }
  act(a) {
    if (this.world.party) return this.world.party.act(a);
    const res = fight.beat(this.world, this.state, this.player, a, this.rng);
    if (!res.ok) return res;
    this.fought(res);
    return res;
  }
  fought(res) {
    const { party } = this.world;
    for (const e of res.events) {
      // With friends, what somebody did is theirs to see to: the loot, and what they learnt by it.
      const mine = !party || (e.who ? e.who === this.state.me : !res.remote);
      if (!mine) { this.emit(e); continue; }
      if (e.type === 'fell') this.felled(e);
      if (e.type === 'gotAway') this.gotAway(e);
      // Two of these, in no more than a shirt, and you start to think about it (thoughts.js).
      if (e.type === 'fightOver' && this.state.hp <= maxHp(this.state) * 0.4) this.state.stats.mauled = (this.state.stats.mauled || 0) + 1;
      if (e.type === 'letGo') addDrop(this.state, e.q, e.r, { gold: e.gold, items: e.items });
      this.emit(e);
    }
    // Down, but a friend is still up: that is not the end of it (party.js).
    if (party ? res.fell || (this.state.hp <= 0 && !(this.state.fight?.members.length > 1)) : this.state.hp <= 0) { this.fall(); return; }
    if (res.turn && !this.state.down && (!party || party.mayPass(this.state))) this.settle([advanceTurn(this.world, this.state, this.player, this.turnCtx())]);
  }
  /** Strike first, at somebody who has not seen you. */
  surprise(id, how = 'strike') {
    const { world, state, player } = this;
    const u = [...raiders.hostiles(state), ...state.animals].find(x => x.id === id);
    if (!u || state.fight) return no('');
    const w = how === 'throw' ? fight.THROW : weaponOf(state);
    if (!fight.inReach(world, player, u, w)) return no('Too far.');
    if (u.kind === 'boar') u.angry = true;
    const mates = u.home ? raiders.hostiles(state).filter(x => x.mode === u.mode && distance(x.q, x.r, u.q, u.r) <= 4) : [u];
    for (const e of fight.engage(world, state, player, mates.includes(u) ? mates : [u, ...mates], { surprise: true })) this.emit(e);
    return this.act({ do: how, id });
  }
  /** Who you could strike first from here: { id, how }. */
  unaware() {
    if (this.state.fight) return [];
    const { world, state, player } = this;
    const w = weaponOf(state);
    const out = [];
    for (const u of [...raiders.hostiles(state), ...state.animals.filter(a => a.kind !== 'deer')]) {
      if (u.engaged || distance(u.q, u.r, player.q, player.r) > 6) continue;
      if (fight.inReach(world, player, u, w)) out.push({ id: u.id, q: u.q, r: u.r, kind: u.kind, how: w.ranged ? 'shoot' : 'strike' });
      else if (countItem(state, 'stone') && fight.inReach(world, player, u, fight.THROW)) out.push({ id: u.id, q: u.q, r: u.r, kind: u.kind, how: 'throw' });
    }
    return out;
  }

  /** The thief is away. If he still had your things, they have gone to his camp. */
  gotAway(e) {
    const u = e.unit, camp = u.home && this.map.get(u.home.q, u.home.r);
    e.loot = { gold: u.purse || 0, items: u.carry || [] };
    if (camp && (e.loot.gold || e.loot.items.length)) bandit.gone(this.state, e.loot, { q: u.home.q, r: u.home.r, name: camp.feature?.name });
  }

  /** Something fell: what it leaves lies where it fell. */
  felled(e) {
    const u = e.unit;
    if (u.faction === 'ally') return;
    if (u.faction === 'raider') this.state.stats.kills += 1;
    if (e.by === 'you') firstTime(this.state, `beat:${u.kind}`, `The first ${raiders.KINDS[u.kind].name.toLowerCase()}`);
    let skinned = false, short = '';
    const loot = raiders.spoilsOf(u, this.rng, n => {
      readyKnife(this.state);
      const got = hidesFrom(this.state, n);
      skinned ||= got > 0;
      if (got < n) short = countItem(this.state, KNIFE) ? 'dullKnife' : 'noKnife';
      return got;
    });
    // The moment to hear about a knife is when a good hide is lying there.
    if (short && !isFree(this.state)) this.emit({ type: 'noHide', why: short });
    if (skinned && useTool(this.state, KNIFE, this.rng)?.dull) this.emit({ type: 'dulled', item: KNIFE });
    const at = this.map.get(u.q, u.r) && !isWater(this.map.get(u.q, u.r).terrain) || isBridged(this.map, u) ? u : this.player;
    addDrop(this.state, at.q, at.r, loot);
    e.loot = loot;
    if (u.kind === 'bear') {
      const cave = u.home && this.map.get(u.home.q, u.home.r);
      if (cave?.feature?.place === 'bear_cave') this.emit({ type: 'place', ...places.finishPlace(this.world, this.state, cave) });
    }
  }

  campHere() {
    const col = [this.player, ...neighbors(this.player.q, this.player.r)].map(c => this.map.get(c.q, c.r)).find(c => c?.feature?.type === 'camp' && !c.feature.burned);
    return col && !raiders.guardsAt(this.state, col) ? col : null;
  }
  burn(col = this.campHere()) {
    if (!col || this.state.fight) return no('');
    const { gold } = raiders.burnCamp(this.state, col);
    answer(this.state, `camp:${col.q},${col.r}`, col.feature.boss ? 'I burned the whole place down, and there was nobody left to stop me.' : 'I burned it down.');
    const back = bandit.recover(this.map, this.state, col);
    if (back) { addDrop(this.state, this.player.q, this.player.r, back); this.emit({ type: 'recovered', ...back }); this.pickUpHere(); }
    this.emit({ type: 'campBurned', q: col.q, r: col.r, name: col.feature.name, boss: col.feature.boss, gold });
    if (!raiders.campsLeft(this.map).length && !this.state.won) {
      this.state.won = true;
      this.state.wonOn = dayOf(this.state).day;
      if (this.state.race) this.state.wonBy = this.world.party.winner();
      this.emit({ type: 'won' });
    }
    this.passAction(2);
    return { ok: true, gold };
  }

  /** In a race: somebody else's, and in my way. An hour's work at it, and what was in it is on the ground. */
  breakDown(col) {
    const theirs = theirsAt(this.state, col);
    if (!theirs || this.state.fight || distance(col.q, col.r, this.player.q, this.player.r) > 1) return no('');
    const f = col.feature, heavy = ['iron_axe', 'iron_hammer', 'stone_axe', 'stone_hammer', 'pickaxe'].some(id => countItem(this.state, id) > 0);
    f.hp = (f.hp ?? 4) - (heavy ? 5 : 2);
    this.emit({ type: 'ransack', q: col.q, r: col.r });
    let down = null;
    if (f.hp <= 0) {
      down = destroyStructure(this.world, this.state, col);
      if (down.loot.length) addDrop(this.state, col.q, col.r, { items: down.loot });
      this.emit({ type: 'destroyed', item: down.item, q: col.q, r: col.r, mineOf: theirs.by, broke: this.state.me });
    }
    this.passAction(3);
    return { ok: true, down: !!down };
  }

  // ----------------------------------------------------------------- nights

  canSleep() { return sleep.canSleep(this.map, this.state, this.player); }
  /** Lie down. The browser steps it a turn at a time; nightOver() settles what came of it. */
  lieDown(passedOut = false) {
    const n = (passedOut ? sleep.beginPassOut : sleep.beginSleep)(this.world, this.state, this.player, { rng: this.rng });
    this.asleep = n.ok;
    return n;
  }
  nightOver(result) {
    this.asleep = false;
    for (const e of result.events) this.happened(e);
    if (result.cold) this.state.stats.coldNights = (this.state.stats.coldNights || 0) + 1;
    if (result.changed.length) this.emit({ type: 'art', columns: result.changed });
    if (result.died) this.fall('cold');
    else if (result.dogs.length) for (const e of fight.engage(this.world, this.state, this.player, result.dogs)) this.emit(e);
    else if (result.stolen) this.emit({ type: 'robbed', ...result.stolen });
    else this.watch();
    return result;
  }
  sleepThrough(passedOut = false) {
    const n = this.lieDown(passedOut);
    return n.ok ? this.nightOver(sleep.finishNight(n)) : n;
  }

  /** Where you come to: the nearest place that is yours, or the old camp. */
  wakeSpot() {
    const mine = [...homes(this.state), ...this.state.built.filter(b => ['hearth', 'brick_furnace', 'shrine'].includes(b.item) && isMine(this.state, b))]
      .map(b => ({ b, d: distance(b.q, b.r, this.player.q, this.player.r) })).sort((x, y) => x.d - y.d);
    for (const { b } of mine) {
      const c = [b, ...neighbors(b.q, b.r)].map(n => this.map.get(n.q, n.r))
        .find(n => n && !isWater(n.terrain) && !['structure', 'village', 'camp', 'place'].includes(n.feature?.type));
      if (c) return { q: c.q, r: c.r, home: b.item };
    }
    return { q: this.map.spawn.q, r: this.map.spawn.r, home: null };
  }

  /**
   * You fell: half of what you carried lies where you did, and you wake the next
   * morning somewhere safe. With friends there is a day still going on, and it is
   * dull to lie there until they are done with it: fall early, and you are up again
   * COMES_ROUND hours later.
   */
  fall(why = 'blows') {
    if (this.fallen) return;
    this.fallen = true;
    const { state, player } = this;
    fight.endFight(state);
    state.down = false;
    const { party } = this.world;
    for (const a of state.animals) if (a.kind === 'wild_dog') a.leaving = true;
    const from = { q: player.q, r: player.r };
    const { lost, gold } = actions.penaltyOnDeath(state);
    const dry = !isWater(this.col()?.terrain) ? from : null;
    const spot = this.wakeSpot();
    if (dry) addDrop(state, from.q, from.r, { gold, items: lost });
    state.stats.deaths += 1;
    player.q = spot.q; player.r = spot.r;
    state.hp = Math.ceil(maxHp(state) / 2);
    const early = !!party && state.turn + COMES_ROUND <= party.dawn + DAY_TURNS;
    if (party) { state.turn = early ? state.turn + COMES_ROUND : party.last(); state.turnProgress = 0; }
    const left = party ? 0 : TURNS_PER_DAY - (dayOf(state).turnInDay);
    for (let i = 0; i < left; i++) {
      const t = advanceTurn(this.world, state, player, { sleeping: true, rng: this.rng });
      for (const e of t.events) this.happened(e);
      if (t.changed.length) this.emit({ type: 'art', columns: t.changed });
    }
    if (!early) state.sleptNight = dayOf(state).day - 1;
    state.fellOn = dayOf(state).day;
    state.hp = Math.max(state.hp, Math.ceil(maxHp(state) / 2));
    state.energy = Math.max(state.energy, Math.round(maxEnergy(state) * 0.6));
    if (dry && lost.length) note(state, `pack:${worldClock(state)}`, 'I dropped half of what I was carrying when I fell. It should still be there.', { q: from.q, r: from.r });
    this.emit({ type: 'fellDown', why, from, to: spot, lost, gold, early });
    this.fallen = false;
  }

  // --------------------------------------------------------------- insights

  insights() { return ways.insightsFree(this.state); }
  workOut(id) { return ways.workOut(this.state, id); }

  can(n) { return canSpend(this.state, n); }
}

/** With friends: how many hours a fall costs you, if it is early enough in the day. */
export const COMES_ROUND = 8;

const ONLY_WORDS = {
  hen: "They keep hens here. I haven't seen one since I got to this valley, and I really miss eggs.",
  yew_bow: "One of the woodcutters let me try a yew bow. I've never used anything like it.",
  lime: 'The masons have a white powder that sets as hard as rock. I asked how they make it, and they just smiled.',
  net: "The fishers have a net that they just leave in the water overnight. I've been standing there with a rod like an idiot.",
  skep: 'The herbalists keep bees in baskets, and they never seem to get stung.',
  bellows: "The smiths have a huge leather bellows. I've never seen a fire get that hot.",
};

import { RECIPES } from '../../data/game_data.js';
function RECIPE_SKILL(id) { return RECIPES[id]?.skill; }

/** Where the fishers put you ashore: dry ground across the river, nearest the village, that you could not have walked to. */
const landings = new WeakMap();
export function ferryLanding(map, village) {
  let by = landings.get(map);
  if (!by) landings.set(map, by = new Map());
  const k = `${village.q},${village.r}`;
  if (by.has(k)) return by.get(k);
  let best = null;
  for (const c of map) {
    if (c.feature?.type !== 'crossing') continue;
    for (const n of neighbors(c.q, c.r)) {
      const o = map.get(n.q, n.r);
      if (!o || isWater(o.terrain) || o.feature?.type === 'camp') continue;
      const d = distance(o.q, o.r, village.q, village.r);
      if (best && d >= best.d) continue;
      if (findPath(map, map.spawn, o, { limit: 6000 })) continue;
      best = { q: o.q, r: o.r, d };
    }
  }
  const out = best ? { q: best.q, r: best.r } : null;
  by.set(k, out);
  return out;
}
