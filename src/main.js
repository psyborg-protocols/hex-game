// main.js — the screen, the frame loop, and your hands.
//
// The game itself is src/game/sim.js and knows nothing of any of this. Here a
// click becomes one of its verbs, what it says happened is told
// (view/happenings.js), and the land is drawn. The page can start a game over
// without being loaded again: start() makes one and hands back how to stop it.

import { loadTileset, isWater, variantFor } from './world/tileset.js';
import { loadDecor, BAKED_SHEETS } from './render/decor.js';
import { loadWorks } from './render/works.js';
import { generateWorld } from './world/worldgen.js';
import { findPath, isBridged } from './world/pathfinding.js';
import { pickHex, pointInHex, tileCenter, traceTopFace, distance, neighbors, columnBaseY, GEOM } from './world/hexgrid.js';
import { Renderer } from './render/renderer.js';
import { makeMasks } from './render/masks.js';
import { createFx, drawColumnNodes, frighten, SHAKE_MS } from './render/resources.js';
import { drawExploreCharge, drawMeditationGlow, Pings, loadResourceIcons, drawResourceIcons, drawScenicRings } from './render/discovery_fx.js';
import { hpBar } from './render/structures.js';
import { unitPos } from './render/units.js';
import { Camera, pixelScale } from './core/camera.js';


import { Player } from './game/player.js';
import { Sim } from './game/sim.js';
import { offersHere, sleepLabel } from './game/offers.js';
import { thoughtsAt, unreachable, nextTime } from './game/thoughts.js';
import { wallWays, wallArms } from './world/walls.js';
import { drawWall } from './render/walls.js';
import { itemWords, counted } from './game/item_words.js';
import { DISHES } from '../data/game_data.js';
import { nextSaying, sayingLine } from './game/sayings.js';
import { note, answer } from './game/journal.js';
import { itemName, RECIPES, ITEMS, dayOf, moonOf, isNight, isFree, worldClock, theirsAt } from './game/state.js';
import { recomputeEnergy, countItem, foodValue, ensurePackLayout, takeFromPack, takeFromWorn, isWorn, equipFromPack } from './game/inventory.js';
import { craft, recipeKnown, outputOf } from './game/crafting.js';
import { ensureVillage, isTrusted, isRaided } from './game/economy.js';
import { ensureJobs, jobOf, milestoneLine, masterLine, RANK_NAMES, aTool, dueText, teaches } from './game/jobs.js';
import { siteNotes, tentSpots, refreshArt } from './game/build.js';
import { isFire, fuelLeft, campfireWants, branchesToLight, isOldCamp } from './game/fires.js';
import { CROP_KINDS, cropsToSow, fieldWork, waitingIn } from './game/farm.js';
import { harvestSpec, regrowText } from './game/harvests.js';
import { nodesAt, burrowSpot, SNARE_TURNS } from './game/nodes.js';
import { resolveClick } from './game/pick.js';
import { ensureMind, isKnown, isExplored, harvestsHere } from './game/discovery.js';
import { Explorer } from './game/explorer.js';
import { maxHp, playerGearSnapshot } from './game/gear.js';
import { hostiles, abroad, KINDS } from './game/raiders.js';
import { dropAt, addDrop } from './game/drops.js';
import { updateDog, ensureDog } from './game/dog.js';
import { sleepContext } from './game/sleep.js';
import { saveLocal, loadLocal, localInfo, inText, fromText, canKeep, saveRoom, loadRoom, downloadSave, readSaveFile, loadPlaytest } from './game/save.js';
import { readOnline, keepOnline, keepsOnline } from './game/keep_online.js';
import { levelOf } from './game/skills.js';

import { Movers } from './view/movers.js';
import { buildFeatures, unitEntities, dogEntity, lootEntities, drawGhosts, drawShots } from './view/scene.js';
import { drawIntents, drawForecast, fightBar, tapInFight } from './view/fight_view.js';
import { happenings } from './view/happenings.js';
import { villageScreen } from './view/village_screen.js';
import { labelFor, fireWords, fieldWords, structureWords } from './view/labels.js';
import { Friends, clockWords, knock, claimAny, wasIn, forgetIn, myId } from './net/friends.js';
import { joinScreen } from './ui/join_screen.js';
import { stepInto, aloneCopy } from './game/party.js';
import { MOVES } from './game/duel.js';
import { personalSlice } from './game/shared.js';

import { chime, updateMeditationHum, workSound } from './ui/chime.js';
import { UI, escapeHtml } from './ui/ui.js';
import { packDock } from './ui/panels/inventory.js';
import { craftingPanel } from './ui/panels/crafting.js';
import { skillsPanel } from './ui/panels/skills.js';
import { strangerPanel } from './ui/panels/trade.js';
import { buildPanel } from './ui/panels/build.js';
import { menuPanel } from './ui/panels/menu.js';
import { stashPanel } from './ui/panels/stash.js';
import { fightersPanel } from './ui/panels/fighters.js';
import { journalPanel } from './ui/panels/journal.js';
import { insightPanel } from './ui/panels/insight.js';
import { placePanel } from './ui/panels/place.js';
import { messagePanel, HOW_TO_PLAY, OPENING } from './ui/panels/message.js';
import { friendsPanel } from './ui/panels/friends.js';
import { swapPanel } from './ui/panels/swap.js';
import { VILLAGE_CARDS } from './ui/village_cards.js';

const CONTROLS_KEY = 'hexquest.next.controls';
/** What lies about on a hex that you would have to clear before you could sit there. */
const CLUTTER = new Set(['stone', 'branch', 'reeds', 'berries', 'grain', 'beans', 'herb', 'flint', 'clay', 'fallen']);
const NIGHT_TURN = 0.32, NIGHT_SETTLE = 0.7, REST_TURN = 0.4, SHIFT_TURN_MS = 900, BEAT_MS = 460;
const WORK_ANIM = { bakery: 'forage', inn: 'forage', carpenter: 'chop', mason: 'mine', smithy: 'build' };
const HARVEST_MS = { fell_tree: 1100, quarry: 1200, mine_ore: 1200, gather_cracked: 1000, take_log: 1000, open_cache: 1300, fish: 1300, shoot_rabbit: 700, hunt: 900 };

let controlsNow = null;
let assets = null;
let running = null;      // the game on screen: { stop() }
const STAGE = typeof document !== 'undefined' ? document.getElementById('stage')?.outerHTML : '';

async function loadAssets() {
  const [tileset, decor] = await Promise.all([loadTileset(), loadDecor(), loadWorks()]);
  const res = { images: tileset.images, decor, resolvers: tileset.resolvers, index: tileset.index };
  res.masks = makeMasks(res);
  return res;
}

/** What I had on me when I left this room, if this browser remembers it: the host may have heard of it a while before. */
function asILeft(room) {
  const mine = loadRoom('left'), { snapshot, mode } = room.welcome;
  if (mine?.room?.code === room.code && mine.room.me === myId() && (mine.state.turn || 0) >= (snapshot.personal?.turn || 0)) Object.assign(snapshot, { personal: personalSlice(mine.state, mode), at: { q: mine.player.q, r: mine.player.r } });
  return room;
}

/** Into a room this browser has been in before, by the same name and in the same colour. Null if nobody is there. */
async function goBack({ code, move: at = 0, name, color }, from = at, moves = 3, tries = 1) {
  if (!code) return null;
  for (let k = 0; k < tries; k++) {
    if (k) await new Promise(r => setTimeout(r, 1500));
    try {
      const found = await knock(code, name, { from, moves: from + moves, instead: true, timeout: 4000 });
      return asILeft({ ...found, welcome: await claimAny(found, color) });
    } catch { /* nobody there */ }
  }
  return null;
}

/** Leave this game for another: a new world, or the one you kept. */
function restart(opts) {
  running?.stop();
  for (const id of ['pack-tip', 'work-shift', 'village-signs']) document.getElementById(id)?.remove();
  document.querySelector('.ctx-menu')?.remove();
  const holder = document.createElement('div');
  holder.innerHTML = STAGE;
  document.getElementById('stage').replaceWith(holder.firstElementChild);
  running = start(assets, opts);
}

/** How many screen pixels to an art pixel, so that a hex is something a finger can hit (about 45 points across). */
const fingerScale = () => Math.max(2, Math.min(6, Math.round(pixelScale() * 1.6)));

/**
 * One game, from its first frame until stop().
 * @param opts {{ restored?, seed?, free?, room?, reopen? }}  `room`: a friend's world you have been let into;
 *             `reopen`: the one you were host of, to open again; `slot`: where this game is kept, if not as the one you play alone
 */
export function start(res, { restored = null, seed: wanted = null, free = false, room = null, reopen = null, slot = null } = {}) {
  const life = new AbortController();
  const { signal } = life;
  const canvas = document.getElementById('view');

  // -------------------------------------------------------------- the world

  const seed = restored?.seed || wanted || String(Date.now());
  const map = restored ? restored.map : generateWorld({ seed, resolvers: res.resolvers });
  for (const col of map) if (BAKED_SHEETS.has(col.sprite)) Object.assign(col, variantFor(col.terrain, col.q, col.r));
  const player = new Player(map, restored?.player || map.spawn);
  const sim = new Sim({ map, seed, state: restored?.state || null, player, free });
  const { state } = sim;
  sim.world.resolvers = res.resolvers;
  const world = sim.world;
  ensureMind(state);
  ensurePackLayout(state);
  ensureJobs(state);
  state.thoughts ||= {};
  recomputeEnergy(state);
  if (!restored) player.seated = true;

  // Close enough that a hex is something a finger can hit, far enough to see a fight round.
  const dpr = pixelScale();
  const camera = new Camera({ scale: Math.min(innerWidth, innerHeight) < 620 ? fingerScale() : dpr > 1 ? 4 : 3 });
  const renderer = new Renderer(canvas, res);
  renderer.resize(camera);
  camera.centerOn(player.restingPos.cx, player.restingPos.cy);

  /** Everything the views share. */
  const g = {
    res, map, state, player, sim, camera, renderer, canvas,
    fx: createFx(), pings: new Pings(), movers: new Movers(),
    features: [], fallen: [], shots: [], shaken: new Map(), options: [],
    hover: null, hoverWorld: null, hoverCliff: null, follow: true, preview: null, placing: null,
    village: null, aim: null, acting: false, pixel: pixelScale(), shake: -1e9,
    timers: [],
    after(ms, fn) { g.timers.push({ at: performance.now() + ms, fn }); },
    rebuild() { g.features = buildFeatures(g); },
  };
  let eye = false;
  let night = null;        // a night being slept through, a turn at a time
  let working = null;      // a shift at a village
  let resting = null;      // sitting by a fire until you are mended
  let shade = isNight(state) ? 0.36 : 0;
  let hudClock = 0;
  let thoughtClock = 0;
  let quietUntil = 0;
  let known = null;
  const explorer = new Explorer(map, state);
  const resourceIcons = loadResourceIcons();
  const me = () => player.pos;

  /** Say a thing the Wanderer thinks, once ever. Returns whether it was said. */
  g.think = (id, text, ms = 6000) => {
    if (!text || state.thoughts[id]) return false;
    state.thoughts[id] = dayOf(state).day || 1;
    game.ui.murmur(text, { ms, tone: 'thought' });
    quietUntil = performance.now() + ms;
    return true;
  };
  /** The same, but it may be said again another day, if it happens again. */
  g.thinkAgain = (id, most, text, ms) => { const turn = nextTime(state, id, most); return !!turn && g.think(turn, text, ms); };
  /** The first time you hold a thing, what you make of it. */
  g.thinkOf = (ids = []) => { for (const id of ids) if (ITEMS[id] && g.think(`item:${id}`, itemWords(state, id), 5600)) return true; return false; };

  /** Can you see this hex, or is taller ground standing in front of it? Kept until the land changes. */
  const seen = { map: new Map(), shape: -1, count: -1 };
  g.inView = (q, r) => {
    if (seen.shape !== map.shape || seen.count !== map.structures.length) { seen.map.clear(); seen.shape = map.shape; seen.count = map.structures.length; }
    const k = (q + 4096) * 8192 + (r + 4096);
    let v = seen.map.get(k);
    if (v === undefined) {
      const { cx, cy } = tileCenter(q, r, Math.max(0, map.surfaceAt(q, r)));
      const hit = pickHex(cx, cy, (a, b) => map.surfaceAt(a, b), 3, map.peakHeight());
      v = !!hit && hit.q === q && hit.r === r;
      seen.map.set(k, v);
    }
    return v;
  };

  /** Hands free: nothing under way that a click would interrupt. */
  const idle = () => !night && !working && !resting && !g.acting && !player.moving && !game.ui.busy;
  const syncPlayerGear = () => { player.equipped = playerGearSnapshot(state); };

  // ------------------------------------------------------------- after a verb

  /** Tell what happened, and bring the screen up to date. Every verb ends here. */
  function flush(opts) {
    const events = sim.drain();
    if (events.length) tell(events, opts);
    if (g.down) { const d = g.down; g.down = null; g.passOut = false; return showFall(d); }
    // Dropping where you stand waits until nobody is hitting you, if a friend is standing there too.
    if (g.passOut && !(game.mp.active && (state.fight || night))) { g.passOut = false; return beginNight(true); }
    if (g.won) { g.won = false; g.after(900, showVictory); }
    afterChange(opts);
  }

  function afterChange({ elsewhere = false } = {}) {
    syncPlayerGear();
    const now = { craft: 0, build: 0 };
    for (const r of Object.values(RECIPES)) if (recipeKnown(state, r)) now[r.category === 'build' ? 'build' : 'craft']++;
    if (known && now.craft > known.craft) game.ui.nudge('crafting');
    if (known && now.build > known.build) game.ui.nudge('build');
    known = now;
    // What a friend did is no reason to redraw the page you are reading, unless it is about that.
    if (!elsewhere || ['stash', 'fighters', 'swap'].includes(game.ui.openPanelName)) game.ui.refreshPanel();
    game.ui.updateHud();
    refreshContext();
  }

  /** Did it work? Say why not, or tell what came of it. */
  function did(res, { gain = null, tone = '' } = {}) {
    if (!res?.ok) { if (res?.message) game.ui.notify(res.message, 3600, 'bad'); flush(); return false; }
    if (gain) game.ui.floatText(me, gain, 'gain');
    else if (res.message) game.ui.murmur(res.message, { ms: 4600, tone });
    flush();
    return true;
  }

  // ---------------------------------------------------------------- the row

  function refreshContext() {
    const ui = game.ui;
    const { party } = game.mp;
    if (night || working || resting || player.moving || game.ui.busy) { ui.clearContext(); ui.setBar(resting ? restBar() : night?.waiting ? waitBar(party) : null); return; }
    if (state.fight && party && (state.down || party.acted)) {
      // Your one thing is done, or you are down: it is somebody else's move.
      ui.clearContext();
      g.options = [];
      ui.setBar([{ id: 'say', say: state.down ? "I'm down. Somebody has to help me up, or win this without me." : party.roundWords() || 'Waiting.' }]);
      return;
    }
    if (party?.duels?.cur) {
      // Two of us, both choosing. The bar is the same for both, and so is the clock.
      ui.clearContext();
      g.options = [];
      const { cur } = party.duels, name = game.mp.nameOf(cur.with), hand = party.cards[cur.with]?.hand;
      ui.setBar(cur.move ? [{ id: 'say', say: `Waiting to see what ${name} does.` }] : [
        { id: 'say', say: `${name}${hand ? `, with the ${itemName(hand).toLowerCase()}` : ''}:` },
        ...Object.entries(MOVES).map(([id, m]) => ({ id: `duel:${id}`, label: m.name, title: m.tip, icon: { strike: 'icons/sword.svg', lunge: 'icons/spear.svg', guard: 'icons/shield.svg', back: 'icons/hud/hand.svg' }[id], run: () => { player.triggerAction(id === 'strike' || id === 'lunge' ? 'attack' : 'forage', 0.3); party.duels.pick(id); refreshContext(); } })),
      ]);
      return;
    }
    if (state.fight) {
      ui.clearContext();
      g.options = sim.fightOptions();
      ui.setBar(ui.openPanelName ? null : fightBar(sim, g.options, g.aim), barPressed);
      return;
    }
    g.options = [];
    g.aim = null;
    if (g.placing) { ui.clearContext(); ui.setBar(placingBar(), barPressed); return; }
    if (party && (party.held || party.cutOff())) { ui.clearContext(); ui.setBar(waitBar(party)); return; }
    ui.setBar(null);
    if (g.village) { ui.setContext(village.offers(), player, o => o.run()); return; }
    const offers = offersHere(sim);
    for (const p of game.mp.beside()) {
      offers.push({ id: `swap:${p.id}`, kind: 'swap', who: p.id, label: `Trade with ${p.name}`, icon: 'icons/market_stall.svg' });
      if (party?.duels && !party.duels.why(p.id)) offers.push({ id: `duel:${p.id}`, kind: 'duel', who: p.id, label: `Fight ${p.name}`, icon: 'icons/hud/fighter.svg' });
    }
    if (state.race) for (const c of [player, ...neighbors(player.q, player.r)].map(n => map.get(n.q, n.r))) {
      const theirs = theirsAt(state, c);
      if (theirs && c.feature) offers.push({ id: `down:${c.q},${c.r}`, kind: 'breakDown', col: c, label: `Break Down ${game.mp.nameOf(theirs.by) === 'Somebody' ? 'the' : `${game.mp.nameOf(theirs.by)}'s`} ${itemName(theirs.item)}`, icon: 'icons/hammer.svg' });
    }
    if (!offers.length) { ui.clearContext(); return; }
    ui.setContext(offers, player, take);
  }

  /** Waiting for the others: who for, and what there is to do about it. */
  const waitBar = party => [
    { id: 'say', say: night ? `I'm asleep. Morning comes when ${list(party.waitingFor().map(p => `${p.name} (${clockWords(p.turn)})`))} ${party.waitingFor().length > 1 ? 'are' : 'is'} done for the day.` : party.waitWords() },
    ...(!night ? game.mp.beside().slice(0, 2).map(p => ({ id: `swap:${p.id}`, label: `Trade with ${p.name}`, icon: 'icons/market_stall.svg', run: () => game.mp.openTrade(p.id) })) : []),
    ...(party.waitingFor().length && party.waitingFor().every(p => p.idle) ? [{ id: 'goon', label: 'Go on without them', icon: 'icons/hud/hourglass.svg', run: () => party.goOn() }] : []),
  ];
  const list = names => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] || 'everybody else');

  /** Do what an offer says. One place for every kind in game/offers.js. */
  function take(o) {
    if (!idle()) return;
    const unit = o.unit != null && [...state.units, ...state.animals].find(u => u.id === o.unit);
    switch (o.kind) {
      case 'wayBack': return game.ui.openPanel('message', {
        title: o.how === 'swim' ? 'Swim for it' : 'Scramble out',
        html: `<p>${o.how === 'swim' ? "The current runs back towards your side of the river, so you'd make it. It's a long, cold swim, and you'd come out of it hurt and worn out." : "There are places to hold on to, so you can climb out. You'd get hurt doing it."}</p>`,
        buttons: [{ label: 'Do it', run: () => did(sim.takeWayBack(), { tone: 'bad' }) }, { label: 'Not yet' }],
      });
      case 'surprise': return strikeFirst(unit, o.how);
      case 'hunt': return hunt(o);
      case 'feedDog': player.faceToward(o.q, o.r); player.triggerAction('forage', 0.55); return did(sim.feedDog(o.unit));
      case 'haft': return timed('Binding it on', 800, 'build', () => game.doCraft('haft_axe'));
      case 'sharpen': return timed('Sharpening', 700, 'build', () => did(sim.sharpen(), { tone: 'good' }));
      case 'insight': return game.ui.openPanel('insight');
      case 'trade': return game.doTrade(o.col, { open: 'market' });
      case 'visit': return game.doTrade(o.col);
      case 'ferry': return game.doFerry();
      case 'burn': return game.doBurn(o.col);
      case 'mendPlace': return game.ui.openPanel('place', { col: o.col });
      case 'enterPlace': player.seated = o.col.feature.place === 'standing_stones'; return did(sim.enterPlace(o.col));
      case 'workField': return timed(o.do === 'reap' ? 'Reaping' : 'Weeding', 800, 'forage', () => { const r = sim.workField(); if (did(r, { gain: o.do === 'reap' ? r.message : null })) g.thinkOf((r.gained || []).map(x => x.id)); });
      case 'sow': return timed('Sowing', 700, 'forage', () => did(sim.sowHere(o.crop), { tone: 'good' }));
      case 'takeWaiting': return timed('Gathering', 500, 'forage', () => { const r = sim.takeWaiting(o.col); did(r, { gain: r.message }); g.thinkOf((r.gained || []).map(x => x.id)); });
      case 'feedHens': return timed('Scattering grain', 500, 'forage', () => did(sim.feedHens(o.col)));
      case 'stash': return game.openStash(o.col);
      case 'openCart': sim.openCart(o.col); flush(); return game.openStash(o.col);
      case 'takeCart': return timed('Taking hold of it', 400, 'build', () => did(sim.takeCart(o.col)));
      case 'leaveCart': return game.doLeaveCart();
      case 'cook': return game.ui.openPanel('crafting', { skill: 'ready' });
      case 'forge': return game.ui.openPanel('crafting', { skill: 'forging' });
      case 'feedFire': return game.doFeedFire(o.col);
      case 'light': return lightAt(o.col);
      case 'campfire': return game.beginPlacement('campfire');
      case 'mend': return timed('Mending', 800, 'build', () => did(sim.mend(o.col)));
      case 'lime': return timed('Pointing it', 900, 'build', () => did(sim.lime(o.col), { tone: 'good' }));
      case 'packTent': return timed('Rolling it up', 700, 'build', () => did(sim.packTent(o.col)));
      case 'catchSwarm': return timed('Smoking them out', 1600, 'forage', () => {
        const r = sim.catchSwarm();
        if (r.stung) game.ui.floatText(me, `\u2212${r.stung} stung!`, 'bad');
        if (did(r, { gain: r.caught ? r.message : null, tone: 'bad' }) && r.caught) { chime('gold'); g.thinkOf(['wild_skep']); }
      });
      case 'harvest': return doHarvest(o.harvest);
      case 'prospect': return game.doProspect();
      case 'sit': return sitHere();
      case 'rest': return beginRest();
      case 'sleep': return game.doSleep();
      case 'wait': return game.doWaitTurn();
      case 'swap': return game.mp.openTrade(o.who);
      case 'duel': return goFor(o.who);
      case 'breakDown': { const r = did(sim.breakDown(o.col)); player.triggerAction('chop', 0.5); return r; }
      default: return undefined;
    }
  }

  /** A short piece of work: the figure bends to it, a bar runs over its head, then it is done. */
  function timed(verb, ms, anim, then) {
    game.ui.clearContext();
    player.triggerAction(anim, ms / 1000);
    game.ui.showProgress(verb, ms, player).then(ok => { if (ok && !signal.aborted) then(); });
  }

  // --------------------------------------------------------------- a fight

  const tapBeat = a => {
    if (!state.fight || g.acting || game.ui.openPanelName || state.down || game.mp.party?.acted) return;
    const target = a.id != null && [...state.units, ...state.animals].find(u => u.id === a.id);
    if (target) player.faceToward(target.q, target.r);
    player.seated = false;
    if (a.do === 'strike' || a.do === 'shoot') player.triggerAction('attack', 0.32);
    if (a.do === 'throw') player.triggerAction('forage', 0.24);
    if (a.do === 'help') player.triggerAction('forage', 0.5);
    if (target && a.do !== 'strike') g.shots.push({ from: { q: player.q, r: player.r }, to: { q: target.q, r: target.r }, at: performance.now(), [a.do === 'throw' ? 'stone' : 'arrow']: true });
    const r = sim.act(a);
    if (!r.ok) { if (r.message) game.ui.notify(r.message, 2400, 'bad'); return; }
    g.aim = null;
    g.acting = true;
    g.after(BEAT_MS, () => { g.acting = false; refreshContext(); lessons(); });
    flush();
  };

  /** What the first fights teach, a line at a time, as each thing is in front of you. */
  function lessons() {
    if (!state.fight) return;
    const foes = [...state.units, ...state.animals].filter(u => u.engaged && u.hp > 0);
    if (g.think('fight_1', "They only move when you do. The red ground is where they're about to hit.", 9000)) return;
    if (foes.some(u => u.open) && g.think('fight_open', "It swung and missed. Hit it now, before it gets its balance back.", 6000)) return;
    if (foes.some(u => !u.open && u.intent?.dmg && !g.options.some(o => o.do === 'wait' && o.risk === 0)) && g.think('fight_step', "Step off the red ground and they'll hit nothing. The number on a hex is how badly you'd get hurt there.", 9000)) return;
    if (foes.some(u => map.surfaceAt(u.q, u.r) < map.surfaceAt(player.q, player.r)) && g.think('fight_high', "You're higher up than they are, so you hit harder, and they can't hit you as hard.", 7000)) return;
    if (foes.some(u => u.intent && KINDS[u.kind].reads > levelOf(state, 'mind')) && g.think('fight_unread', "You can't tell what that one's about to do. You need a higher Mind for that.", 7000)) return;
  }

  function strikeFirst(u, how) {
    if (!u) return;
    player.faceToward(u.q, u.r);
    player.triggerAction(how === 'strike' ? 'attack' : 'forage', 0.32);
    if (how !== 'strike') g.shots.push({ from: { q: player.q, r: player.r }, to: { q: u.q, r: u.r }, at: performance.now(), [how === 'throw' ? 'stone' : 'arrow']: true });
    const r = sim.surprise(u.id, how);
    if (!r.ok) { if (r.message) game.ui.notify(r.message); return; }
    g.acting = true;
    g.after(BEAT_MS, () => { g.acting = false; refreshContext(); lessons(); });
    flush();
  }
  function hunt(o) {
    player.faceToward(o.q, o.r);
    player.triggerAction('attack', 0.4);
    if (o.how === 'shoot') g.shots.push({ from: { q: player.q, r: player.r }, to: { q: o.q, r: o.r }, at: performance.now(), arrow: true });
    did(sim.hunt(o.id != null && typeof o.unit === 'number' ? o.unit : o.id), { tone: 'good' });
  }

  function barPressed(b) {
    if (b.run) return b.run();
    if (b.weapon) {
      const i = state.inventory.findIndex(s => s?.id === b.weapon);
      if (i >= 0) { equipFromPack(state, i); chime('tick', 0.03); }
      syncPlayerGear();
      refreshContext();
      return;
    }
    if (b.act === 'throw') {
      const at = g.options.filter(o => o.do === 'throw');
      if (at.length === 1) return tapBeat({ do: 'throw', id: at[0].id });
      g.aim = g.aim === 'throw' ? null : 'throw';
      if (g.aim) game.ui.murmur('Which one?', { ms: 2600 });
      refreshContext();
      return;
    }
    tapBeat({ do: b.act, ...(b.who ? { who: b.who } : {}) });
  }

  // ---------------------------------------------------------------- building

  function placingBar() {
    const p = g.placing;
    const spot = p.chosen;
    const words = spot ? p.words(spot) : p.hint;
    return [
      { id: 'say', say: words },
      ...(spot ? [{ id: 'put', label: 'Here', icon: ITEMS[p.item]?.icon, on: true, run: () => putDown(spot) }] : []),
      // A wall with a loose end can be turned before it goes up (R does the same).
      ...(spot && waysFor(spot).length > 1 ? [{ id: 'turn', label: 'Turn It', icon: 'icons/hud/turn.svg', run: turnWall }] : []),
      { id: 'no', label: 'Never mind', icon: 'icons/hud/hand.svg', run: () => { g.placing = null; refreshContext(); } },
    ];
  }

  /** The ways the wall in hand could run on this hex. Nothing else turns. */
  const waysFor = spot => (ITEMS[g.placing?.item]?.wall ? wallWays(map, map.get(spot.q, spot.r)) : []);
  function choose(spot) {
    if (g.placing.chosen !== spot) g.placing.turn = 0;
    g.placing.chosen = spot;
    refreshContext();
  }
  function turnWall() {
    const p = g.placing;
    if (!p?.chosen) return;
    const n = waysFor(p.chosen).length;
    if (n > 1) { p.turn = ((p.turn || 0) + 1) % n; refreshContext(); }
  }

  function putDown(spot) {
    const p = g.placing;
    if (!p) return;
    const ends = p.turn ? waysFor(spot)[p.turn] : undefined;
    const r = p.tent ? sim.pitchTent(spot) : sim.build(p.recipeId, spot, ends === undefined ? p.opts : { ...p.opts, ends });
    if (!r.ok) { game.ui.notify(r.message, 3600, 'bad'); return; }
    g.placing = null;
    player.triggerAction('build', 0.5);
    chime('copper', 0.06);
    const what = p.item;
    if (what === 'ladder') answer(state, 'heights', 'Up I went.');
    if (what === 'bridge') answer(state, 'river', 'I built a bridge over it.');
    did(r, { tone: 'good' });
    g.think(`built:${what}`, { campfire: "That's better. I can roast things on this and sleep next to it, and the animals won't come near.", hut: "I've got a door I can shut. Anything I leave in here is safe, unless they burn the place down.", tent_set: "It isn't much, but it's mine, and I can take it with me.", field: "I'll come back and weed it. It should be ready in a few days.", coop: "They'll need grain to eat, and I'd like to have a fire near them at night.", watchtower: "I'll see them coming a day early from up there, and it can shoot at them, too.", shrine: "It's so quiet here. I don't think the raiders will touch anything near it.", palisade: "They'll have to go around it, or break through.", hearth: 'Now I can bake bread and put a pot on, and I can wake up somewhere warm.' }[what], 6400);
  }

  /** Lit where the old fire was: one branch, a flint, no choosing. */
  function lightAt(col) {
    timed('Lighting it', 900, 'forage', () => {
      const r = sim.build('campfire', col);
      if (!r.ok) return did(r);
      chime('gold');
      game.ui.floatText(me, '+ Campfire lit', 'gain');
      did(r, { tone: 'good' });
    });
  }

  // --------------------------------------------------------------- gathering

  function doHarvest(id) {
    const spec = harvestSpec(id);
    const ms = HARVEST_MS[id] || 800;
    if (['hunt', 'check_snare', 'shoot_rabbit'].includes(id)) { player.dir = 'side'; player.facing = Math.sign(burrowSpot(map, map.get(player.q, player.r)).dx); }
    // It goes to ground as soon as you reach for it, and the loop goes up over the hole.
    if (id === 'hunt') g.fx.dive = { k: `${player.q},${player.r}`, at: performance.now() };
    timed(spec.verb, ms, id === 'fell_tree' ? 'chop' : ['quarry', 'mine_ore', 'gather_cracked'].includes(id) ? 'mine' : id === 'shoot_rabbit' ? 'attack' : 'forage', () => {
      const r = sim.harvest(id);
      if (!r.ok) return did(r);
      g.fx.version++;
      if (r.changed?.length) refreshArt(world, r.changed.filter(c => c.terrain !== 'farm'));
      if (r.gained?.length || r.gold) game.ui.floatText(me, r.message, 'gain');
      else game.ui.murmur(r.message, { ms: 4200 });
      g.thinkOf((r.gained || []).map(x => x.id));
      flush();
    });
  }

  const spentTwice = new Set();
  function spentWords(q, r, id) { const k = `${q},${r}:${id}`; const again = spentTwice.has(k); spentTwice.add(k); return regrowText(id, again); }

  /** Work the thing you clicked, once you are standing at it. */
  function workNode(node) {
    if (!idle() || state.fight) return;
    if (node.kind === 'campfire') {
      const old = map.get(node.q, node.r);
      const why = campfireWants(state, branchesToLight(map, old));
      if (why) { player.triggerAction('forage', 0.35); return game.ui.notify(why); }
      return lightAt(old);
    }
    if (node.kind === 'field') {
      const w = fieldWork(map, state, map.get(node.q, node.r));
      if (w?.do === 'sow') {
        const crops = cropsToSow(state).filter(c => sim.canSow(c));
        if (!crops.length) return game.ui.notify("There's nothing growing here. You need two of something to sow it.");
        if (crops.length === 1) return take({ kind: 'sow', crop: crops[0] });
        const p = screenOf(player.pos);
        return game.ui.showMenu(p.x, p.y, crops.map(c => ({ label: `Sow ${CROP_KINDS[c].name}`, title: CROP_KINDS[c].desc, run: () => take({ kind: 'sow', crop: c }) })));
      }
      return take({ kind: 'workField', do: w?.do || 'reap' });
    }
    if (node.kind === 'tree' && !isFree(state) && !countItem(state, 'stone_axe') && !countItem(state, 'iron_axe')) {
      g.fx.shake.set(`${node.q},${node.r}`, performance.now());
      player.triggerAction('chop', SHAKE_MS / 1000);
      chime('tick', 0.04);
      const r = sim.shake();
      if (r.gained?.length) { game.ui.floatText(me, '+ 1 Branch', 'gain'); g.thinkOf(['branch']); game.ui.notify("I shook a branch loose, but I'd need an axe to cut the tree down."); }
      else game.ui.notify('Nothing else is coming loose. I need an axe for this.');
      return flush();
    }
    if (node.kind === 'snare' && !node.ready) return game.ui.notify(SNARE_TURNS - (worldClock(state) - state.snares[`${node.q},${node.r}`].at) > 3 ? "Nothing yet. I'll give it half a day." : "Nothing yet. I'll give it a little longer.");
    const found = harvestsHere(map, state, player);
    const id = node.harvest === 'hunt' && found.find(h => h.spec.id === 'shoot_rabbit')?.ok ? 'shoot_rabbit' : node.harvest;
    const entry = found.find(h => h.spec.id === id);
    if (!entry?.ok) {
      player.triggerAction('forage', 0.35);
      return game.ui.notify(entry?.regrowing && entry.reasons.length === 1 ? spentWords(node.q, node.r, id) : entry?.reasons?.[0] || regrowText(id));
    }
    doHarvest(id);
  }

  // ------------------------------------------------------- sitting, resting

  const groundClear = col => !nodesAt(map, state, col).some(n => n.ready && !n.on && CLUTTER.has(n.kind));

  /** Sit where you are: on scenic ground you have looked over, let it settle. */
  function sitHere({ toggle = false } = {}) {
    if (!idle()) return;
    if (toggle && player.seated) { player.seated = false; refreshContext(); return; }
    const here = map.get(player.q, player.r);
    if (!groundClear(here)) return game.ui.murmur('There is too much lying about here to sit down.', { ms: 3400 });
    player.stop();
    player.seated = true;
    g.follow = true;
    g.preview = null;
    if (sim.scenicHere() && isExplored(state, player.q, player.r)) {
      explorer.startMeditation(player.q, player.r);
      game.ui.murmur("I'll just sit here for a while.", { ms: 3400 });
    }
    refreshContext();
  }

  const restBar = () => [{ id: 'say', say: 'Resting' }, { id: 'up', label: 'Get up', icon: 'icons/hud/hand.svg', run: endRest }];
  function beginRest() {
    player.stop();
    player.seated = true;
    resting = { wait: REST_TURN };
    refreshContext();
  }
  function endRest() { resting = null; refreshContext(); }
  function stepRest(dt) {
    resting.wait -= dt;
    if (resting.wait > 0) return;
    resting.wait += REST_TURN;
    const r = sim.wait(1);
    if (!r.ok || r.stopped || state.hp >= maxHp(state) || state.fight) resting = null;
    flush();
  }

  // ------------------------------------------------------------------ nights

  function beginNight(passedOut = false) {
    const begun = sim.lieDown(passedOut);
    if (!begun.ok) return game.ui.notify(begun.message, 3600, 'bad');
    player.stop();
    player.seated = true;
    player.showSleep(Infinity);
    night = { begun, wait: NIGHT_SETTLE, gold: 0 };
    refreshContext();
  }
  function stepNight(dt) {
    night.wait -= dt;
    if (night.wait > 0) return;
    night.wait += NIGHT_TURN;
    const { turn, done, result, waiting } = night.begun.step();
    if (!!waiting !== !!night.waiting || waiting) { night.waiting = waiting; refreshContext(); if (waiting) return; }
    if (turn?.changed?.length) g.rebuild();
    game.ui.updateHud();
    if (!done) return;
    night = null;
    player.sleepUntil = player.animTime + (result.woken || result.died ? 0 : 0.6);
    sim.nightOver(result);
    if (!result.died) {
      if (result.woken) chime('raid'); else chime('gold', 0.05);
      game.ui.murmur(result.message, { tone: result.woken || result.cold ? 'bad' : 'good', ms: 5200 });
      if (result.cold) game.ui.floatText(me, `\u2212${result.cold} cold`, 'bad');
      if (result.goldSpent) game.ui.floatText(me, `\u2212${result.goldSpent} gold`, 'dim');
      if (result.dish) game.ui.murmur(game.dishLine(result.dish), { tone: 'good', ms: 6000 });
    }
    g.movers.settle();
    flush({ quiet: true });
  }

  function showFall(d) {
    night = null; resting = null; g.acting = false; g.timers = []; g.options = [];
    g.movers.settle();
    stopWork(null);
    player.stop();
    player.emote = null;
    player.seated = true;
    g.follow = true;
    game.ui.blackout();
    chime('raid');
    camera.centerOn(player.restingPos.cx, player.restingPos.cy);
    g.rebuild();
    afterChange();
    const lost = [...(d.gold ? [`${d.gold} gold`] : []), ...d.lost.map(x => counted(x.qty, x.id, itemName(x.id)))].join(', ');
    const where = d.to.home ? `the ${itemName(d.to.home).toLowerCase()}` : 'the old campfire';
    game.ui.openPanel('message', {
      sticky: true,
      title: d.why === 'cold' ? 'I got too cold' : 'I fell',
      html: `<p class="lede">I woke up beside ${where}, and I don't remember how I got there.${d.early ? ' Most of the day has gone.' : ''}</p>
        <p>${lost ? `I dropped half of what I was carrying where I fell: ${lost}. I've still got my tools.` : "I've still got everything I was carrying."}</p>`,
      // With friends the day goes on without you, and late in it you sleep out what is left.
      buttons: [{ label: game.mp.active && !d.early ? 'Rest until morning' : 'Get up', run: () => { player.seated = false; if (game.mp.active && !d.early) beginNight(true); else refreshContext(); } }],
    });
  }

  function showVictory() {
    const trusted = Object.values(state.trust).filter(t => t.done).length;
    const { party } = game.mp, scores = state.race && party ? Object.entries(party.scores()).sort((a, b) => b[1] - a[1]) : null;
    const won = state.wonBy === party?.me;
    game.ui.openPanel('message', {
      title: scores ? (won ? 'I won' : `${game.mp.nameOf(state.wonBy)} has won`) : 'The valley is quiet',
      html: `<p class="lede">${scores ? "The last of the camps has burned, and nobody's left to come over the river tonight." : party ? "The last of their camps has burned. There's nobody left to come over the river tonight." : "I've burned the last of their camps. There's nobody left to come over the river tonight."}</p>
        ${scores ? `<ul class="roster">${scores.map(([id, n]) => `<li><b>${escapeHtml(id === party.me ? 'Me' : game.mp.nameOf(id))}</b><span class="dim">${n} ${n === 1 ? 'point' : 'points'} for camps burned</span></li>`).join('')}</ul>` : ''}
        <div class="stats">
          <div><b>${dayOf(state).day}</b><span>days</span></div>
          <div><b>${state.stats.kills}</b><span>raiders felled</span></div>
          <div><b>${state.stats.campsBurned}</b><span>camps burned</span></div>
          <div><b>${trusted}</b><span>villages that know me</span></div>
          <div><b>${Object.values(state.mind.places).filter(p => p === 'done').length}</b><span>old places opened</span></div>
          <div><b>${state.stats.deaths}</b><span>falls</span></div>
        </div>
        <p class="dim">You can stay and keep building for as long as you like.</p>`,
      buttons: [{ label: 'Stay a while' }, { label: 'A new valley', run: () => game.doNewWorld() }],
    });
  }

  // ------------------------------------------------------------ village work

  function workBanner(shift) {
    let el = document.getElementById('work-shift');
    if (!shift) { el?.remove(); return; }
    if (!el) {
      el = document.createElement('div');
      el.id = 'work-shift';
      el.setAttribute('role', 'status');
      el.innerHTML = '<span></span><span class="beads"></span><button type="button">Stop</button>';
      el.querySelector('button').addEventListener('click', () => stopWork('You down tools early.'));
      document.getElementById('stage').appendChild(el);
    }
    el.querySelector('span').textContent = `At the ${shift.job.name.toLowerCase()} in ${shift.name}`;
    el.querySelector('.beads').innerHTML = Array.from({ length: shift.turns }, (_, i) => `<i class="${i < shift.done ? 'on' : i === shift.done ? 'now' : ''}"></i>`).join('');
  }

  function startWork(col) {
    if (!idle()) return;
    const first = !(state.jobs?.places?.[`${col.q},${col.r}`]?.shifts);
    const s = sim.startShift(col);
    if (!s.ok) return game.ui.notify(s.reason || s.message, 3800, 'bad');
    game.ui.closePanel();
    game.ui.closeVillageCard();
    player.stop();
    player.seated = false;
    working = { col };
    const { job } = sim.shift;
    game.ui.murmur(first ? milestoneLine(job, 'first') : `I report to the ${job.master}.`, { ms: 5200 });
    game.ui.clearContext();
    workTurn();
  }
  function workTurn() {
    const s = sim.shift;
    if (!working || !s) return;
    const mine = working;
    workBanner(s);
    player.triggerAction(WORK_ANIM[s.job.id] || 'build', 0.6);
    workSound(s.job.id);
    g.after(SHIFT_TURN_MS, () => {
      if (working !== mine) return;
      const hp = state.hp;
      const over = sim.shiftTurn();
      if (state.fight || state.hp < hp || isRaided(state, mine.col.q, mine.col.r)) { stopWork('Raiders! Everyone runs for the walls.'); return flush(); }
      if (over) return finishWork();
      flush();
      if (working !== mine) return;
      const line = masterLine(s.job, s.turns, () => sim.rng.next());
      if (line) game.ui.murmur(`The ${s.job.master}: \u201c${line}\u201d`, { ms: 4200 });
      workTurn();
    });
  }
  /** Down tools before the end: paid for the turns you put in, nothing more. */
  function stopWork(reason) {
    if (!working) return;
    working = null;
    workBanner(null);
    const r = sim.endShift();
    if (r.gold) game.ui.floatText(me, `+${r.gold} gold`, 'gain');
    if (reason) game.ui.notify(`${reason}${r.gold ? ' You are paid for the time you put in.' : ''}`, 4200, 'bad');
    if (reason) flush();
  }
  function finishWork() {
    const { col } = working;
    working = null;
    workBanner(null);
    const { job } = sim.shift;
    const r = sim.endShift();
    chime('gold', 0.05);
    [`+${r.gold} gold`, ...(r.goods || []).map(x => `+${x.qty} ${itemName(x.id)}`)].forEach((t, i) => g.after(i * 420, () => game.ui.floatText(me, t, 'gain')));
    game.ui.murmur(`The work's finished, and the ${job.master} paid me${r.goods?.length ? ' and gave me something from the oven, too' : ''}.`, { tone: 'good', ms: 5200 });
    if (job.skill && !teaches(state, job)) g.think(`jobcap:${job.id}`, milestoneLine(job, 'capped'));
    jobRank(job, r);
    if (r.errand) game.ui.murmur(`An errand for ${col.feature.name}. ${milestoneLine(job, 'errand', { ...r.errand, when: dueText(state, r.errand.due) })}`, { ms: 9000 });
    flush();
    // The inn's evening ends in one of its beds, on the house.
    if (r.bed && !state.fight) game.doSleep();
  }
  /** Say so when time served earns a rank (and the gift with it). */
  function jobRank(job, r) {
    if (['apprentice', 'journeyman'].includes(r.promoted)) {
      game.ui.ping({ kind: 'victory', title: `${RANK_NAMES[r.promoted]} ${job.master}`, sub: milestoneLine(job, r.promoted, { gift: r.gift }) });
      if (r.gift) g.thinkOf([r.gift]);
    }
    if (r.giftWaiting) game.ui.notify(`The ${job.master} has ${aTool(r.giftWaiting)} for you, if you can make room to carry it.`, 5200);
  }

  // ------------------------------------------------------------- the game
  //
  // What the panels and cards may ask for.

  const game = {
    signal, state, world, map, player, camera, sim, tileCenter, syncPlayerGear, refreshContext,
    panels: {
      crafting: craftingPanel, skills: skillsPanel, stranger: strangerPanel, build: buildPanel, menu: menuPanel,
      stash: stashPanel, journal: journalPanel, insight: insightPanel, place: placePanel, message: messagePanel, fighters: fightersPanel,
      friends: friendsPanel, swap: swapPanel,
    },
    packDock, villageCards: VILLAGE_CARDS,

    craftingContext() {
      const v = sim.villageHere();
      if (v) ensureVillage(state, v.feature, v.q, v.r, seed);
      return sim.ctx();
    },
    doCraft(id) {
      if (RECIPES[id]?.category === 'build') return game.beginPlacement(id);
      const r = sim.craft(id);
      if (!r.ok) return game.ui.notify(r.message || r.reasons[0], 3600, 'bad');
      chime('tick', 0.05);
      if (r.failed === 'broke') game.ui.notify('It fell apart as I was tying it, but I think I can see what I did wrong.', 5200, 'bad');
      else if (r.failed === 'cracked') game.ui.notify('It cracked in the fire. I need to get better at this, or find a better fire.', 5200, 'bad');
      else {
        const made = r.produced.map(p => `${p.qty} ${itemName(p.id)}`).join(', ');
        if (made) { game.ui.notify(`+ ${made}`, 3200, 'gain'); player.triggerAction('build', 0.5); }
        g.thinkOf(r.produced.map(p => p.id));
      }
      flush();
    },

    /** Take a building out to where it will stand: lit hexes, a tap, and there it is. */
    beginPlacement(id, opts = {}) {
      const item = outputOf(RECIPES[id]);
      game.ui.closePanel();
      const spots = sim.sites(id, opts);
      if (!spots.length) {
        return game.ui.notify({
          ladder: "Stand next to a cliff that's too high to climb, and you can put a ladder up it.", bridge: 'A bridge wants the water\u2019s edge, and a far bank within nine hexes.',
          field: 'A field needs open ground near your home where things will grow.', net: 'A net goes across narrow water, with a bank on both sides.', house: 'A house is built where your hut is. Stand next to the hut first.',
          brick_furnace: 'A brick furnace is built where your hearth is. Stand next to the hearth first.',
        }[item] || 'No level, open ground here.', 4200);
      }
      g.placing = {
        recipeId: id, item, spots, opts, chosen: null, hint: `Where should the ${itemName(item).toLowerCase()} go?`,
        words: s => siteNotes(world, state, id, map.get(s.q, s.r) || s, opts.crop) || (item === 'ladder' ? `Up ${s.rise}` : item === 'bridge' ? `Across ${s.span.tiles.length}` : 'Here?'),
      };
      if (spots.length === 1) g.placing.chosen = spots[0];
      refreshContext();
    },
    beginPitch() {
      const spots = tentSpots(world, player);
      if (!spots.length) return game.ui.notify("There's no room for a tent here.");
      g.placing = { tent: true, item: 'tent_set', spots, chosen: null, hint: 'Where should the tent go?', words: s => siteNotes(world, state, 'hut', map.get(s.q, s.r)) || 'Here?' };
      refreshContext();
    },

    doProspect() {
      timed('Reading the rock', 1400, 'forage', () => {
        const r = sim.prospect();
        if (r.found?.length) chime('silver');
        did(r);
        g.rebuild();
      });
    },

    /** At a village: a stranger meets the elder; a friend walks in (`open`: the card to open on arrival). */
    doTrade(col, { open = null } = {}) {
      if (!idle()) return;
      const t = sim.visit(col);
      flush();
      player.playEmote('wave');
      if (isRaided(state, col.q, col.r)) return game.ui.notify('Raiders came through here last night and smashed up the stalls. They should be open again tomorrow.', 5200, 'bad');
      if (isTrusted(state, col.q, col.r)) return village.enter(col, open);
      game.ui.openPanel('stranger', { village: col, again: t.visits > 1 });
    },
    doFavour(col) {
      const r = sim.favour(col);
      if (!r.ok) return game.ui.notify(r.message, 3600, 'bad');
      chime('gold');
      game.ui.closePanel();
      game.ui.murmur('The elder looks over what I brought. \u201cThank you, we really needed this. Come and trade with us whenever you like, and there\u2019s a bed here if you ever need one.\u201d', { tone: 'good', ms: 7000 });
      flush();
      if (!state.fight) village.enter(col);
    },
    doBuy(col, id) {
      const r = sim.buy(col, id);
      if (!r.ok) game.ui.notify(r.message, 3000, 'bad');
      else { chime('tick', 0.03); g.thinkOf([id]); }
      flush();
    },
    doSell(col, id) {
      const r = sim.sell(col, id);
      if (!r.ok) game.ui.notify(r.message, 3600, 'bad');
      else game.ui.floatText(me, `+${r.price} gold`, 'gain');
      flush();
    },
    doWork: startWork,
    doHandIn(col) {
      const r = sim.handIn(col);
      if (!r.ok) return game.ui.notify(r.reason, 3600, 'bad');
      const job = jobOf(col.feature);
      chime('gold');
      game.ui.floatText(me, `+ ${[`${r.gold} gold`, ...r.thanks.map(t => `${t.qty} ${itemName(t.id)}`)].join(', ')}`, 'gain');
      game.ui.murmur(`${milestoneLine(job, 'handed')}${r.returned.length ? ` I gave back the ${r.returned.map(id => itemName(id).toLowerCase()).join(' and ')}.` : ''}`, { tone: 'good', ms: 6400 });
      jobRank(job, r);
      flush();
    },
    doLesson(col) { const r = sim.lesson(col); if (r.ok) chime('gold'); did(r, { tone: 'good' }); if (r.ok) game.ui.nudge('crafting'); },
    doHire(col, id) { did(sim.hire(col, id), { tone: 'good' }); },
    doGiveBack(col) { did(sim.giveBack(col)); },
    doHeal(col) { did(sim.heal(col), { tone: 'good' }); },
    doFerry() {
      village.leave(true);
      const r = sim.takeFerry();
      if (r.ok) { game.ui.blackout(); answer(state, 'river', 'The fishers took me across.'); }
      did(r, { tone: 'good' });
    },
    doBurn(col) {
      if (sim.campHere() !== col) return game.ui.notify("You can't burn it while there are still raiders around it.");
      timed('Torching the camp', 1600, 'forage', () => did(sim.burn(col)));
    },
    doMendPlace(col, i) {
      game.ui.closePanel();
      timed('Mending it', 1600, 'build', () => did({ ...sim.mendPlace(col, i), message: '' }));
    },
    doWorkOut(id) {
      const r = sim.workOut(id);
      if (!r.ok) return;
      game.ui.closePanel();
      chime('meditate', 0.07);
      game.ui.murmur(r.way.line, { tone: 'saying', ms: 7000 });
      g.after(2600, () => game.ui.murmur(`I know how to make ${r.way.name} now. The first few probably won't be very good.`, { tone: 'good', ms: 6400 }));
      game.ui.nudge('crafting');
      flush();
    },

    doSleep() {
      if (!idle() || state.fight) return;
      const c = sim.canSleep();
      if (!c.ok) return game.ui.notify(c.reason, 3600, 'bad');
      beginNight();
    },
    doVillageBed() {
      if (!isNight(state)) return game.ui.notify('Beds are for after nightfall.');
      village.leave(true);
      g.after(60, () => game.doSleep());
    },
    sleepLabel: () => sleepLabel(sleepContext(map, state, player)),
    doWaitTurn() { if (idle() && !state.fight) { sim.wait(1); flush(); } },

    doFeedFire(col) {
      const r = sim.feedFire(col);
      if (r.ok) { player.triggerAction('forage', 0.6); chime('tick', 0.05); }
      did(r);
    },
    fireNear() {
      return [player, ...neighbors(player.q, player.r)].map(c => map.get(c.q, c.r)).find(c => isFire(c?.feature)) || null;
    },
    fireWords: col => fireWords(fuelLeft(state, col)),
    dishLine: id => DISHES[ITEMS[id]?.dish]?.line || '',

    // The pack's own menus.
    doDropFromPack(index, qty = null) {
      const r = takeFromPack(state, index, qty);
      if (!r.ok) return game.ui.notify(r.reason, 3600, 'bad');
      addDrop(state, player.q, player.r, { items: [{ id: r.id, qty: r.qty }] });
      game.ui.notify(`I put down ${counted(r.qty, r.id, itemName(r.id))}.`, 2600);
      afterChange();
    },
    doStation(n) { did(sim.station(n)); },
    /** One of you at a time through a chest. */
    openStash(col) {
      const { party } = game.mp, k = `${col.q},${col.r}`, who = party && state.busy[k];
      if (who && who !== party.me && party.cards[who] && !party.cards[who].away) return game.ui.notify(`${party.nameOf(who)} is going through it. Wait a moment.`, 3200);
      if (party) { state.busy[k] = party.me; g.chest = k; party.flush(); }
      return game.ui.openPanel('stash', { col });
    },
    doRecall(post) { did(sim.recall(post)); },
    doExtendStay(who, how) { did(sim.extendStay(who, how), { tone: 'good' }); },
    doLeaveCart() { timed('Setting it down', 400, 'build', () => did(sim.leaveCart())); },
    doTossFromPack(index, qty = null) {
      const r = takeFromPack(state, index, qty);
      if (!r.ok) return game.ui.notify(r.reason, 3600, 'bad');
      afterChange();
    },
    doDropWorn(slot) {
      const r = takeFromWorn(state, slot);
      if (!r.ok) return game.ui.notify(r.reason, 3600, 'bad');
      addDrop(state, player.q, player.r, { items: [{ id: r.id, qty: 1 }] });
      afterChange();
    },

    toggleEye() { game.setEye(!eye); },
    setEye(on) { eye = !!on; game.ui.setEye(eye); },
    doSetColor(id) {
      if (game.mp.active) { if (!game.mp.recolor(id)) game.ui.notify('Somebody else has that colour.', 3200, 'bad'); return; }
      state.playerColor = id; syncPlayerGear(); game.ui.refreshPanel();
    },
    afterChange: () => afterChange(),
    restart,
    controls() {
      if (controlsNow) return controlsNow;
      try { controlsNow = localStorage.getItem(CONTROLS_KEY) === 'rightclick' ? 'rightclick' : 'wheel'; } catch { controlsNow = 'wheel'; }
      return controlsNow;
    },
    doSetControls(mode) {
      try { localStorage.setItem(CONTROLS_KEY, mode); } catch { /* this session only */ }
      controlsNow = mode;
      refreshContext();
      game.ui.refreshPanel();
    },
    doToggleFree() { state.free = !state.free; recomputeEnergy(state); afterChange(); },

    canKeep: () => canKeep() || keepsOnline(),
    keepsOnline,
    doSave() { game.ui.notify(save(true) ? 'Saved in this browser.' : "This browser won't let the game save."); game.ui.refreshPanel(); },
    /** A game of theirs from another day, or another device: do they want it? */
    offerKept(day, take) {
      if (!state.fight && !night && !working) {
        game.ui.closePanel();
        game.ui.openPanel('message', {
          title: 'Your saved game',
          html: `<p class="lede">You have a saved game from day ${day}. Do you want to carry on with it?</p>`,
          buttons: [{ label: 'Carry on', run: take }, { label: 'Keep playing this one' }],
        });
      }
    },
    doLoad() { const kept = loadLocal(); if (kept) restart({ restored: kept }); else game.ui.notify("There's no saved game here."); },
    doNewWorld(s) { restart({ seed: s || null }); },
    doLeaveFriends() { const host = game.mp.isHost; game.mp.leave(); if (host && slot) slot = 'room'; save(); game.ui.closePanel(); game.ui.notify(host ? 'The world is closed to friends again.' : "I'm on my own again."); afterChange(); },
    /** The world you were host of, opened to your friends again. */
    async doReopen(slot) {
      const kept = loadRoom(slot);
      if (!kept) return game.ui.notify("That game can't be found any more.", 3600, 'bad');
      // They may still be playing in it, in somebody else's browser.
      const was = kept.room, room = await goBack(was, was.role === 'host' ? was.move + 1 : was.move, 3);
      if (signal.aborted) return undefined;
      if (room) return restart({ restored: stepInto(room.welcome.snapshot), room });
      return restart({ restored: kept, slot, reopen: was.role === 'host' ? was : { ...was, code: null, move: 0, kept: null, seat: 0 } });
    },
    doDownload() { downloadSave(world, state, player); game.ui.notify('Saved to a file.'); },
    doOpenFile(file) { readSaveFile(file).then(kept => { if (kept.old) game.ui.notify(kept.old, 6000, 'bad'); else restart({ restored: kept }); }).catch(() => game.ui.notify("That file isn't a saved game.", 4200, 'bad')); },
    showHelp() { game.ui.openPanel('message', { title: 'How to play', html: HOW_TO_PLAY, buttons: [{ label: 'Back to the game' }] }); },
    showOpening() { game.ui.openPanel('message', { title: 'Across the River', html: OPENING, buttons: [{ label: 'Begin' }] }); },
    onPanelClosed() { if (g.chest) { if (state.busy) delete state.busy[g.chest]; g.chest = null; } refreshContext(); },
    isWorking: () => !!working,
  };
  g.game = game;
  game.mp = new Friends(g);
  game.ui = new UI(game);
  const { tell } = happenings(g);
  const village = villageScreen(g);
  syncPlayerGear();
  ensureDog(map, state, player);
  g.rebuild();

  // ---------------------------------------------------------------- walking

  const pathOpts = () => sim.walkOpts();
  player.speedAt = (from, to) => {
    const a = map.get(from.q, from.r), b = map.get(to.q, to.r);
    let m = 1;
    if (b && isWater(b.terrain) && !isBridged(map, to)) m *= 0.65;
    if (a?.terrain === 'path' && b?.terrain === 'path') m *= isWorn(state, 'cart') ? 1.6 : 1.15;
    if (state.energy <= 0 && foodValue(state) === 0 && !isFree(state)) m *= 0.55;
    return m;
  };
  player.onStep = () => {
    const halt = sim.arrive(player.q, player.r);
    if (halt) player.stop();
    const events = sim.drain();
    if (events.length) { tell(events); }
    if (g.down || g.passOut || g.won) return flush();
    game.ui.updateHud();
    if (halt || state.fight) { afterChange(); if (state.fight) { g.acting = true; g.after(260, () => { g.acting = false; refreshContext(); lessons(); }); } }
  };

  /** Set off along a route. */
  function go(route, then = refreshContext) {
    const { party } = game.mp;
    if (party?.duels?.cur) return refreshContext();
    if (party && (party.held || party.cutOff())) { game.ui.notify(party.waitWords(), 4200); return refreshContext(); }
    g.follow = true;
    g.preview = null;
    game.ui.clearContext();
    player.follow(route, then);
  }

  /** Walk to within `near` of a hex, then do `fn`. */
  function walkAnd(col, near, fn) {
    if (distance(player.q, player.r, col.q, col.r) <= near) { fn(); return; }
    let route = findPath(map, player, col, pathOpts());
    if (!route && near >= 1) {
      const round = neighbors(col.q, col.r).map(n => map.get(n.q, n.r)).filter(Boolean)
        .sort((a, b) => distance(a.q, a.r, player.q, player.r) - distance(b.q, b.r, player.q, player.r));
      for (const c of round) if ((route = findPath(map, player, c, pathOpts()))) break;
    } else if (route && near >= 1 && (['village', 'camp'].includes(col.feature?.type) || col.feature?.wall)) route = route.slice(0, -1);
    if (!route) return cannotReach(col);
    go(route, () => { refreshContext(); if (distance(player.q, player.r, col.q, col.r) <= near) fn(); });
  }
  function cannotReach(col) {
    const u = unreachable(state, map, player, col);
    game.ui.notify(u.text, 5200);
    if (!u.note) return;
    note(state, u.note, u.note === 'river' ? "I can't get across the river yet. There's more of everything on the other side, and that includes raiders." : "There's high ground here that I can't climb up to. I don't think anyone's been up there in years.", { q: col.q, r: col.r });
  }

  // ------------------------------------------------------- what is under a tap

  const worldAt = e => {
    const rect = canvas.getBoundingClientRect();
    const d = pixelScale();
    return camera.screenToWorld((e.clientX - rect.left) * d, (e.clientY - rect.top) * d);
  };
  const screenOf = p => { const rect = canvas.getBoundingClientRect(), d = pixelScale(), s = camera.worldToScreen(p.x, p.y); return { x: rect.left + s.x / d, y: rect.top + s.y / d }; };
  const hexAt = w => pickHex(w.x, w.y, (q, r) => map.surfaceAt(q, r), 3, map.peakHeight());

  /** A bridge is lit where its deck will be, not down on the water. */
  const spotHeight = (spot, t) => (spot.span ? spot.span.h : Math.max(0, t.h ?? map.heightAt(t.q, t.r)));

  /** The lit spot under the pointer, while placing: the highlights are what is on screen, so they are what is hit. */
  function spotAt(w) {
    const footH = Math.max(0, map.heightAt(player.q, player.r));
    let best = null;
    for (const spot of g.placing?.spots || []) {
      for (const t of spot.span ? spot.span.tiles : [spot]) {
        const h = spotHeight(spot, t);
        const { cx, cy } = tileCenter(t.q, t.r, h);
        const inTop = pointInHex(w.x, w.y, cx, cy);
        const footCy = !spot.span && h > footH ? tileCenter(t.q, t.r, footH).cy : cy;
        const onFace = !inTop && !spot.span && h > footH && Math.abs(w.x - cx) <= GEOM.frameWidth / 2
          && w.y >= cy - GEOM.topFaceHeight / 2 && w.y <= footCy + GEOM.topFaceHeight / 2;
        if (!inTop && !onFace) continue;
        const tier = inTop ? 0 : 1;
        const front = -columnBaseY(t.q, t.r);
        const d = inTop ? Math.hypot(w.x - cx, w.y - cy) : Math.abs(w.x - cx);
        if (!best || tier < best.tier || (tier === best.tier && (front < best.front || (front === best.front && d < best.d)))) best = { spot, tier, front, d };
      }
    }
    return best?.spot || null;
  }

  const swayOf = (col, now) => {
    const k = `${col.q},${col.r}`;
    const t0 = g.fx.shake.get(k);
    if (t0 == null) return 0;
    const t = now - t0;
    if (t >= SHAKE_MS) { g.fx.shake.delete(k); return 0; }
    return Math.round(Math.sin(t / 35) * 2 * (1 - t / SHAKE_MS));
  };

  function nodeAt(w, hex) {
    const now = performance.now();
    const node = resolveClick(w.x, w.y, map, state, hex, res.decor.index, res.masks, now / 1000, col => swayOf(col, now));
    if (node || !hex) return node;
    const col = map.get(hex.q, hex.r);
    if (col && isOldCamp(map, col) && !col.feature) {
      const { cx, cy } = tileCenter(col.q, col.r, col.h);
      if (Math.hypot(w.x - (cx - 5), w.y - (cy + 3)) <= 12) return { kind: 'campfire', q: col.q, r: col.r, dx: -5, dy: 3, ready: true };
    }
    return null;
  }

  /** Something alive under the pointer, by its body and not its hex. */
  function unitAt(w) {
    let best = null;
    for (const u of [...state.units, ...state.animals]) {
      if (u.hp <= 0) continue;
      const p = unitPos(map, u);
      const big = ['bear', 'brute', 'warlord', 'deer'].includes(u.kind);
      const d = Math.hypot((w.x - p.x) / (big ? 1.2 : 1), (w.y - (p.y - (big ? 9 : 6))) / 1.25);
      if (d <= 10 && (!best || d < best.d)) best = { u, d };
    }
    return best?.u || null;
  }

  /** In a race: go for somebody. */
  function goFor(id) {
    const o = game.mp.others.get(id), r = game.mp.party.duels.open(id);
    if (!r.ok) return game.ui.notify(r.message, 3600);
    if (o) player.faceToward(o.q, o.r);
    return flush();
  }

  /** Somebody else's traveller under the pointer. */
  const friendUnder = w => [...game.mp.others.values()].find(o => Math.hypot(w.x - o.pos.x, (w.y - (o.pos.y - 9)) / 1.4) <= 9) || null;
  function meetFriend(o) {
    const { id, name } = o.card;
    if (game.mp.beside().some(p => p.id === id)) { player.faceToward(o.q, o.r); return game.mp.openTrade(id); }
    if (distance(o.q, o.r, player.q, player.r) <= 1) return game.ui.murmur(o.card.doing === 'asleep' ? `${name} is asleep.` : `${name} is busy.`, { ms: 3000 });
    const at = map.get(o.q, o.r);
    return at && walkAnd(at, 1, () => { if (game.mp.beside().some(p => p.id === id)) { player.faceToward(o.q, o.r); player.playEmote('wave'); } });
  }

  /** The side of a cliff, two or more above a land neighbour: { face, feet, foot }. */
  function cliffAt(w, hex) {
    const face = hex && map.get(hex.q, hex.r);
    if (!face || isWater(face.terrain)) return null;
    const { cx, cy } = tileCenter(face.q, face.r, Math.max(0, face.h));
    if (pointInHex(w.x, w.y, cx, cy) || w.y <= cy) return null;
    const feet = neighbors(face.q, face.r).map(n => map.get(n.q, n.r)).filter(f => f && !isWater(f.terrain) && face.h - f.h >= 2)
      .sort((a, b) => distance(a.q, a.r, player.q, player.r) - distance(b.q, b.r, player.q, player.r));
    if (!feet.length) return null;
    const foot = feet.find(f => f.q === player.q && f.r === player.r) || feet[0];
    return { face, feet, foot };
  }

  function workCliff(cliff) {
    const at = () => cliff.feet.some(f => f.q === player.q && f.r === player.r);
    const work = () => {
      const h = harvestsHere(map, state, player);
      const id = h.find(x => x.spec.id === 'mine_ore')?.ok ? 'mine_ore' : 'quarry';
      const entry = h.find(x => x.spec.id === id);
      if (entry?.ok) return doHarvest(id);
      // Too high to climb is what a cliff is, until there is a hammer or a ladder in it.
      game.ui.notify(entry?.reasons?.[0] || unreachable(state, map, player, cliff.face).text, 4200);
      note(state, 'heights', "There's high ground here that I can't climb up to. I don't think anyone's been up there in years.", { q: cliff.face.q, r: cliff.face.r });
    };
    if (at()) return work();
    for (const f of cliff.feet) {
      const route = findPath(map, player, f, pathOpts());
      if (route) return go(route, () => { refreshContext(); if (at()) work(); });
    }
    cannotReach(cliff.face);
  }

  /** Going up to something alive. */
  function approach(u) {
    const d = distance(u.q, u.r, player.q, player.r);
    if (u.faction === 'ally') return game.ui.openPanel('fighters');
    if (u.kind === 'deer') {
      const q = sim.quarry().find(x => x.id === u.id);
      if (q) return hunt({ unit: u.id, q: u.q, r: u.r, how: q.how });
    }
    if (u.kind === 'wild_dog') { const o = offersHere(sim).find(x => x.kind === 'feedDog'); if (o) return take(o); }
    const s = sim.unaware().find(x => x.id === u.id);
    if (s) return strikeFirst(u, s.how);
    const round = neighbors(u.q, u.r).map(n => map.get(n.q, n.r)).filter(Boolean).sort((a, b) => distance(a.q, a.r, player.q, player.r) - distance(b.q, b.r, player.q, player.r));
    for (const c of round) { const route = d > 1 && findPath(map, player, c, pathOpts()); if (route) return go(route); }
    return undefined;
  }

  /** What a building does when you go up to it. */
  function useStructure(col) {
    const f = col.feature;
    if (f.item === 'cart_set') return take({ kind: 'openCart', col });
    if (f.stash) return game.openStash(col);
    if (isFire(f)) return f.cold ? game.doFeedFire(col) : game.ui.openPanel('crafting', { skill: f.item === 'brick_furnace' ? 'forging' : 'ready' });
    if (f.item === 'stone_furnace') return game.ui.openPanel('crafting', { skill: 'forging' });
    if (waitingIn(col)) return take({ kind: 'takeWaiting', col });
    if (f.item === 'coop' && (f.feed || 0) < 4 && countItem(state, 'grain')) return take({ kind: 'feedHens', col });
    if (f.hp < f.maxHp) { const o = offersHere(sim).find(x => x.kind === 'mend' && x.col === col); if (o) return take(o); }
    game.ui.murmur(structureWords(map, state, col), { ms: 4200 });
  }

  // ------------------------------------------------------------------ input

  const pointers = new Map();
  const drag = { active: false, moved: 0, pinch: 0 };
  let holdTimer = null;
  const on = (el, type, fn, opts = {}) => el.addEventListener(type, fn, { signal, ...opts });

  on(canvas, 'contextmenu', e => { e.preventDefault(); if (e.pointerType !== 'touch') openMenu(e); });
  on(canvas, 'pointerdown', e => {
    game.ui.touch = e.pointerType !== 'mouse';
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch { /* already gone */ }
    clearTimeout(holdTimer);
    if (pointers.size === 1) {
      Object.assign(drag, { active: true, moved: 0, pinch: 0 });
      if (game.ui.touch) { hoverAt(e); holdTimer = setTimeout(() => { if (drag.active && drag.moved < 8) { drag.moved = 99; openMenu(e); } }, 520); }
    } else drag.moved = 99;     // two fingers are never a tap
  });

  on(canvas, 'pointermove', e => {
    const p = pointers.get(e.pointerId);
    if (p && pointers.size === 1) {
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.moved > (game.ui.touch ? 9 : 4) && !g.village) { camera.panBy(-dx * pixelScale() / camera.scale, -dy * pixelScale() / camera.scale); g.follow = false; }
      p.x = e.clientX; p.y = e.clientY;
      return;
    }
    if (p) {
      // Two fingers: spread to come closer, pinch to stand back.
      p.x = e.clientX; p.y = e.clientY;
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (!drag.pinch) drag.pinch = d;
      else if (!g.village && (d > drag.pinch * 1.28 || d < drag.pinch / 1.28)) {
        const rect = canvas.getBoundingClientRect(), k = pixelScale();
        zoomBy(d > drag.pinch ? 1 : -1, ((a.x + b.x) / 2 - rect.left) * k, ((a.y + b.y) / 2 - rect.top) * k);
        drag.pinch = d;
      }
      return;
    }
    if (e.pointerType === 'mouse') hoverAt(e);
  });

  function hoverAt(e) {
    const w = worldAt(e);
    const hit = hexAt(w);
    const cliff = hit ? cliffAt(w, hit) : null;
    const moved = !hit !== !g.hover || (hit && g.hover && (hit.q !== g.hover.q || hit.r !== g.hover.r)) || !!cliff !== !!g.hoverCliff;
    g.hover = hit;
    g.hoverWorld = w;
    g.hoverUnit = unitAt(w);
    g.fx.hover = !g.placing && !state.fight ? nodeAt(w, hit) : null;
    if (moved) {
      g.hoverCliff = cliff;
      const aim = cliff ? cliff.foot : hit;
      g.preview = aim && !g.placing && !state.fight && !player.moving && !game.ui.touch ? findPath(map, player, aim, pathOpts()) : null;
    }
    if (g.placing && !game.ui.touch) { const s = spotAt(w); if (s && s !== g.placing.chosen) choose(s); }
    const col = hit && map.get(hit.q, hit.r);
    canvas.style.cursor = g.fx.hover || g.hoverUnit || cliff || ['village', 'structure', 'camp', 'place', 'field'].includes(col?.feature?.type) || (hit && dropAt(state, hit.q, hit.r)) ? 'pointer' : '';
  }
  on(canvas, 'pointerleave', () => { if (!drag.active) { g.hover = null; g.hoverUnit = null; g.hoverCliff = null; g.fx.hover = null; g.preview = null; } });

  const lift = e => { pointers.delete(e.pointerId); if (pointers.size < 2) drag.pinch = 0; if (!pointers.size) drag.active = false; clearTimeout(holdTimer); };
  on(canvas, 'pointercancel', lift);
  on(canvas, 'pointerup', e => {
    const wasDrag = drag.moved > (e.pointerType !== 'mouse' ? 9 : 4) || pointers.size > 1;
    lift(e);
    // On a small screen, a tap that only put the menus away does nothing else.
    if (game.ui.takeSwallowedTap()) return;
    if (wasDrag || e.button === 2) return;
    tap(worldAt(e));
  });

  /** A tap or a click on the world. */
  function tap(w) {
    if (game.ui.openPanelName) return;
    const hex = hexAt(w);
    if (g.village) return village.click(hex, w);
    if (working) return game.ui.notify("You're working. Press Stop if you want to leave early.");
    if (resting) return endRest();
    if (night || g.acting || game.ui.busy || game.mp.party?.duels?.cur) return;

    if (state.fight) {
      const u = unitAt(w);
      const a = tapInFight(g, u?.engaged ? u : hex || player);
      if (a?.say) return game.ui.notify(a.say, 2200);
      if (a) tapBeat(a);
      return;
    }
    if (g.placing) {
      const spot = spotAt(w);
      if (!spot) { g.placing = null; return refreshContext(); }
      if (game.ui.touch && g.placing.chosen !== spot) return choose(spot);
      return putDown(spot);
    }

    const u = unitAt(w);
    if (u) return approach(u);
    const friend = friendUnder(w);
    if (friend) return meetFriend(friend);
    if (!player.moving && player.hitTest(w.x, w.y)) return sitHere({ toggle: true });

    let target = hex;
    const node = nodeAt(w, hex);
    if (!target) { if (!node) return; target = { q: node.q, r: node.r }; }
    const col = map.get(target.q, target.r);
    const onIt = target.q === player.q && target.r === player.r;

    if (dropAt(state, target.q, target.r)) {
      if (onIt) return did(sim.pickUpHere());
      return walkAnd(col, 0, () => {});
    }
    if (node) return walkAnd(map.get(node.q, node.r), node.kind === 'campfire' ? 1 : node.kind === 'ore' ? 1 : 0, () => workNode(node));
    const cliff = cliffAt(w, target);
    if (cliff) return workCliff(cliff);

    const f = col?.feature;
    if (f?.type === 'village') return walkAnd(col, 1, () => game.doTrade(col));
    if (f?.type === 'camp' && !f.burned) return walkAnd(col, 1, () => game.doBurn(col));
    if (f?.type === 'place' && !f.done && f.place !== 'bear_cave') return walkAnd(col, f.place === 'standing_stones' ? 0 : 1, () => { const o = offersHere(sim).find(x => x.kind === 'mendPlace' || x.kind === 'enterPlace'); if (o) take(o); });
    if (f?.type === 'place' && f.done && f.stash) return walkAnd(col, 1, () => useStructure(col));
    if (f?.type === 'place' && f.done && f.place === 'cold_forge') return walkAnd(col, 1, () => game.ui.openPanel('crafting', { skill: 'forging' }));
    if (f?.type === 'structure' && f.item !== 'ladder' && !(onIt && f.item === 'palisade')) return walkAnd(col, 1, () => useStructure(col));
    if (f?.type === 'field') { game.ui.murmur(fieldWords(map, state, col), { ms: 5200 }); if (!onIt) return walkAnd(col, 0, () => {}); const o = sim.fieldHere(); if (o) return workNode({ kind: 'field', q: col.q, r: col.r }); return undefined; }

    if (onIt) {
      if (sim.scenicHere()) return sitHere();
      if (sim.canProspect()) return game.doProspect();
      return undefined;
    }
    const route = findPath(map, player, target, pathOpts());
    if (!route) return cannotReach(col);
    go(route);
  }

  /**
   * Right-click, or press and hold: on yourself, everything you can do here; on
   * a hex, everything it has, and what stands in the way of each thing.
   */
  function openMenu(e) {
    if (g.village || g.placing || state.fight || !idle() || game.ui.openPanelName) return;
    const w = worldAt(e);
    const hex = hexAt(w);
    const here = hex && hex.q === player.q && hex.r === player.r;
    const items = here || player.hitTest(w.x, w.y) ? selfMenu() : hex ? hexMenu(map.get(hex.q, hex.r)) : [];
    if (items.length) game.ui.showMenu(e.clientX, e.clientY, items);
  }
  const selfMenu = () => [
    ...offersHere(sim).map(o => ({ label: o.label, cost: o.cost, run: () => take(o) })),
    { label: player.seated ? 'Stand up' : 'Sit down', run: () => sitHere({ toggle: true }) },
    { label: 'Open the pack', run: () => game.ui.togglePack(true) },
  ];
  function hexMenu(col) {
    if (!col) return [];
    const items = [];
    const there = fn => () => walkAnd(col, 0, fn);
    if (isKnown(state, col.q, col.r)) {
      for (const h of harvestsHere(map, state, col)) {
        const why = h.regrowing ? regrowText(h.spec.id) : h.reasons[0];
        items.push({ label: h.spec.name, disabled: !h.ok, title: h.ok ? '' : why, run: there(() => doHarvest(h.spec.id)) });
      }
    }
    const word = labelFor(g, col);
    if (findPath(map, player, col, pathOpts())) items.push({ label: 'Walk here', run: () => { const route = findPath(map, player, col, pathOpts()); if (route) go(route); } });
    if (word) items.unshift({ label: word, disabled: true });
    return items;
  }

  // The mouse wheel turns the row; Ctrl and the wheel (a trackpad's pinch) zooms.
  let zoomWheel = 0;
  on(canvas, 'wheel', e => {
    e.preventDefault();
    if (!e.ctrlKey || g.village) { if (game.ui.offers.length > 1 && !game.ui.openPanelName) game.ui.spinWheel(e); return; }
    zoomWheel += e.deltaY;
    if (Math.abs(zoomWheel) < 30) return;
    const rect = canvas.getBoundingClientRect(), d = pixelScale();
    zoomBy(zoomWheel > 0 ? -1 : 1, (e.clientX - rect.left) * d, (e.clientY - rect.top) * d);
    zoomWheel = 0;
  }, { passive: false });
  /** A fight wants hexes a finger can hit. Closer than that is the player's own business. */
  g.closer = () => { while (game.ui.touch && !g.village && camera.scale < fingerScale() && camera.zoom(1, canvas.width / 2, canvas.height / 2, canvas.width, canvas.height)) renderer.resize(camera); };
  function zoomBy(dir, x = canvas.width / 2, y = canvas.height / 2) { if (camera.zoom(dir, x, y, canvas.width, canvas.height)) renderer.resize(camera); }

  on(window, 'resize', () => { renderer.resize(camera); village.resize(); });
  on(window, 'keydown', e => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) return;
    const ui = game.ui;
    if (e.key === 'Escape') {
      if (ui.villageCard) return ui.closeVillageCard();
      if (g.village && !ui.openPanelName) return village.leave();
      if (g.placing) { g.placing = null; return refreshContext(); }
      if (g.aim) { g.aim = null; return refreshContext(); }
      if (e.handledByPanel || ui.openPanelName) return undefined;
      return ui.openPanel('menu');
    }
    if (ui.sticky) return undefined;
    const freeHands = !ui.openPanelName && idle();
    const k = e.key.toLowerCase();
    if (state.fight && freeHands) {
      if (e.code === 'Space' || k === '.') { e.preventDefault(); if (!e.repeat) tapBeat({ do: 'wait' }); return undefined; }
      if (k === 'g') return tapBeat({ do: 'guard' });
      if (k === 't') return barPressed({ act: 'throw' });
      if (/^[1-9]$/.test(k)) { const b = fightBar(sim, g.options, g.aim).filter(x => x.weapon)[Number(k) - 1]; if (b) barPressed(b); return undefined; }
    }
    if (k === 'r' && g.placing?.chosen) { turnWall(); return undefined; }
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat && freeHands) { if (g.placing?.chosen) putDown(g.placing.chosen); else ui.actSelected(); } return undefined; }
    if (e.key === 'ArrowLeft' && freeHands) { e.preventDefault(); ui.spin(-1); }
    if (e.key === 'ArrowRight' && freeHands) { e.preventDefault(); ui.spin(1); }
    if (k === '+' || k === '=') zoomBy(1);
    if (k === '-' || k === '_') zoomBy(-1);
    if (k === 'e' && !e.repeat) game.toggleEye();
    if (k === 'f') g.follow = true;
    if (k === 'i') ui.togglePanel('inventory');
    if (k === 'c') ui.togglePanel('crafting');
    if (k === 'b') ui.togglePanel('build');
    if (k === 'k') ui.togglePanel('skills');
    if (k === 'j') ui.togglePanel('journal');
    if (k === 'z' && freeHands) game.doSleep();
    if (k === '.' && freeHands) game.doWaitTurn();
    return undefined;
  });

  // ---------------------------------------------------------------- drawing

  /** The one hex to light: where a click would act, which is not always the hex under the pointer. */
  function highlight() {
    if (g.placing || g.village || state.fight || (game.ui.touch && !player.moving && !drag.active)) return null;
    const n = g.fx.hover;
    if (n?.q != null) { const at = n.on || n; return { q: at.q, r: at.r, glow: n.kind === 'tree' }; }
    return g.hoverCliff ? g.hoverCliff.foot : g.hover;
  }

  function drawGround(ctx) {
    if (state.fight) drawIntents(ctx, g);
    if (g.placing) {
      const footH = Math.max(0, map.heightAt(player.q, player.r));
      for (const spot of g.placing.spots) {
        const sel = spot === g.placing.chosen;
        for (const t of spot.span ? spot.span.tiles : [spot]) {
          const h = spotHeight(spot, t);
          const { cx, cy } = tileCenter(t.q, t.r, h);
          traceTopFace(ctx, cx, cy);
          ctx.fillStyle = `rgba(217, 180, 91, ${sel ? 0.55 : 0.3})`;
          ctx.fill();
          ctx.strokeStyle = sel ? 'rgba(255, 244, 196, 1)' : 'rgba(255, 220, 130, 1)';
          ctx.lineWidth = 1;
          ctx.stroke();
          if (g.placing.item === 'ladder' && h > footH) {
            const base = tileCenter(t.q, t.r, footH);
            ctx.save(); ctx.setLineDash([3, 3]); traceTopFace(ctx, base.cx, base.cy); ctx.strokeStyle = 'rgba(217, 180, 91, 0.7)'; ctx.stroke(); ctx.restore();
          }
        }
      }
      // A wall is shown as it will stand, joined to what is beside it.
      const spot = g.placing.chosen, ways = spot ? waysFor(spot) : [];
      if (ways.length) {
        const { cx, cy } = tileCenter(spot.q, spot.r, spotHeight(spot, spot));
        ctx.save(); ctx.globalAlpha = 0.82;
        drawWall(ctx, cx, cy, g.placing.item, wallArms(map, map.get(spot.q, spot.r), ways[g.placing.turn || 0]));
        ctx.restore();
      }
      return;
    }
    drawRaidRoute(ctx);
    if (state.hp < maxHp(state) || state.fight) { const p = player.pos; hpBar(ctx, Math.round(p.x), Math.round(p.y) - 25, state.hp / maxHp(state), '#7ad15a'); }
    if (!g.preview || g.preview.length < 2) return;
    ctx.fillStyle = 'rgba(255, 248, 220, 0.5)';
    for (const s of g.preview.slice(1)) { const { cx, cy } = tileCenter(s.q, s.r, Math.max(0, map.surfaceAt(s.q, s.r))); ctx.fillRect(Math.round(cx) - 1, Math.round(cy) - 1, 2, 2); }
  }

  /** The raid that is coming: the way it will take, and what it is after. */
  function drawRaidRoute(ctx) {
    const raid = state.raid;
    if (!raid || !['omen', 'night'].includes(raid.stage)) return;
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 200);
    const at = s => { const c = tileCenter(s.q, s.r, Math.max(0, map.surfaceAt(s.q, s.r))); return [Math.round(c.cx), Math.round(c.cy)]; };
    if (raid.route?.length > 1) {
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.beginPath();
      raid.route.forEach((s, i) => (i ? ctx.lineTo(...at(s)) : ctx.moveTo(...at(s))));
      ctx.strokeStyle = 'rgba(24, 10, 14, 0.18)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.setLineDash([3, 5]); ctx.lineDashOffset = -(performance.now() / 140) % 8;
      ctx.strokeStyle = `rgba(196, 82, 92, ${0.34 + pulse * 0.14})`; ctx.lineWidth = 1; ctx.stroke();
      ctx.restore();
    }
    if (raid.target) {
      traceTopFace(ctx, ...at(raid.target));
      ctx.fillStyle = `rgba(196, 82, 92, ${0.08 + pulse * 0.06})`; ctx.fill();
      ctx.strokeStyle = `rgba(210, 90, 102, ${0.3 + pulse * 0.18})`; ctx.lineWidth = 1; ctx.stroke();
    }
  }

  const nightShade = ctx => { if (shade > 0.005) { ctx.fillStyle = `rgba(14, 18, 52, ${shade.toFixed(3)})`; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); } };
  /** Red at the edges for a moment, when something lands. */
  const hurtFlash = ctx => {
    const t = (performance.now() - g.shake) / 320;
    if (t < 0 || t >= 1) return;
    const { width: W, height: H } = ctx.canvas;
    const grad = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.62);
    grad.addColorStop(0, 'rgba(160, 30, 40, 0)');
    grad.addColorStop(1, `rgba(160, 30, 40, ${(0.5 * (1 - t)).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  };
  /** Arrows at the edge of the screen, at raiders out in your lands you cannot see. */
  const edgeArrows = (ctx, cam) => {
    const W = ctx.canvas.width, H = ctx.canvas.height, m = 26 * pixelScale();
    for (const u of hostiles(state)) {
      if (u.mode === 'guard') continue;
      const wp = unitPos(map, u), p = cam.worldToScreen(wp.x, wp.y);
      if (p.x > 0 && p.y > 0 && p.x < W && p.y < H) continue;
      const a = Math.atan2(p.y - H / 2, p.x - W / 2);
      const k = Math.min((W / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(a) || 1e-6));
      const s = 9 * pixelScale();
      ctx.save();
      ctx.translate(W / 2 + Math.cos(a) * k, H / 2 + Math.sin(a) * k);
      ctx.rotate(a);
      ctx.fillStyle = 'rgba(209, 89, 109, 0.92)'; ctx.strokeStyle = 'rgba(20, 10, 14, 0.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s, -s * 0.8); ctx.lineTo(-s * 0.4, 0); ctx.lineTo(-s, s * 0.8); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  };

  function updateAlert() {
    const raid = state.raid, m = moonOf(state), turn = worldClock(state), out = abroad(state).length;
    const turns = n => { const k = Math.max(0, Math.round(n)); return `${k} ${k === 1 ? 'turn' : 'turns'}`; };
    if (raid?.stage === 'night' && out) game.ui.setAlert(`${out} raider${out === 1 ? '' : 's'} on your side of the river`, 'raid');
    else if (raid?.stage === 'omen') game.ui.setAlert(`${raid.band.length} raider${raid.band.length === 1 ? '' : 's'} coming, ${turns((raid.startAt ?? m.duskAt) - turn)} from now`, 'omens');
    else if (out) game.ui.setAlert(`${out} still abroad`, 'omens');
    else game.ui.setAlert('');
  }

  // -------------------------------------------------------------- the clock

  let moodWas = null;
  /** The traveller's moods follow what happens to them, whatever caused it. */
  function moods() {
    const now = { energy: state.energy, levels: Object.values(state.skills).reduce((n, s) => n + s.level, 0) };
    if (moodWas) {
      if (now.levels > moodWas.levels) player.playEmote('cheer');
      else if (now.energy > moodWas.energy + 0.9 && !(player.sleepUntil > player.animTime) && !state.fight) player.playEmote('eat');
    }
    moodWas = now;
  }

  /** The others, and what their doings have changed here. Their world does not stop because I have a panel open. */
  let heardAt = 0;
  function withFriends(dt, now) {
    const { mp } = game;
    if (!mp.active) return;
    mp.tick(dt);
    if (!mp.active) return;
    if (night) stepNight(dt); else if (resting) stepRest(dt);
    const { party } = mp;
    if (!party || now - heardAt < 60) return;
    const d = party.duels?.cur;
    const words = `${d ? `${d.id}${d.n}${d.move}` : ''}|${party.held}|${party.cutOff()}|${state.fight?.id}|${state.fight?.acted}|${state.down}|${party.waitingFor().map(p => `${p.id}${p.idle}`)}|${mp.beside().map(p => p.id)}|${clockWords(Math.min(...party.others.map(p => p.turn), 999))}`;
    const waiting = sim.events.length || party.changed || words !== mp.words;
    if (!waiting) return;
    heardAt = now;
    mp.words = words;
    party.changed = false;
    const had = sim.events.length;
    flush({ elsewhere: !had });
  }

  const label = document.getElementById('hud-terrain');
  let last = performance.now();

  function tick(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    const live = !game.ui.paused;

    // Whatever was put off until its moment.
    if (g.timers.length) { const due = g.timers.filter(t => t.at <= now); if (due.length) { g.timers = g.timers.filter(t => t.at > now); for (const t of due) t.fn(); } }
    player.update(dt);
    frighten(g.fx, [player, ...Object.values(game.mp.party?.cards || {}).filter(c => !c.away)].map(c => `${c.q},${c.r}`), dt);
    withFriends(dt, now);
    moods();
    g.movers.step(dt, [...state.units, ...state.animals]);

    if (live) {
      state.time += dt;
      const t = dayOf(state).turnInDay;
      const want = t < 10 ? 0 : t === 10 ? 0.06 : t === 11 ? 0.17 : t <= 21 ? 0.36 : t === 22 ? 0.24 : 0.11;
      shade += (want - shade) * Math.min(1, dt * 4);
      updateDog({ map, state, player, boat: pathOpts().boat }, dt);
      if (!game.mp.active) { if (night) stepNight(dt); else if (resting) stepRest(dt); }
      hudClock += dt;
      if (hudClock > 0.25) { hudClock = 0; updateAlert(); }
      thoughtClock += dt;
      if (thoughtClock > 1.2) {
        thoughtClock = 0;
        if (now > quietUntil && !state.fight && idle() && !g.placing && !g.village) { const th = thoughtsAt(sim)[0]; if (th) g.think(th.id, th.text, 6400); }
      }
    }

    const calm = live && !g.placing && !state.fight && idle() && !g.village;
    if (explorer.update(dt, player, calm)) { sim.look(); flush(); }
    const sat = explorer.updateMeditation(dt, player, calm);
    updateMeditationHum(live && !!explorer.meditation, explorer.meditation ? explorer.meditation.t / explorer.meditation.duration : 0);
    if (sat) {
      const r = sim.sit();
      if (r.ok) {
        g.pings.add(sat.q, sat.r, sat.tier, now);
        chime('meditate', 0.07);
        game.ui.murmur(sayingLine(nextSaying(state, () => sim.rng.next())), { tone: 'saying', ms: 9000 });
        quietUntil = now + 9000;
        flush();
      }
    }

    if (g.village) village.step(now);
    else if (g.follow) { const p = player.pos; camera.moveTo(p.x, p.y + (state.fight || game.ui.compactPack ? 0 : 0)); }
    camera.update(dt);
    draw(now);
  }

  function draw(now) {
    g.pixel = pixelScale();
    g.fx.frozen = camera.scale <= 1;
    const charge = explorer.charge && g.inView(explorer.charge.q, explorer.charge.r) ? [{ q: explorer.charge.q, r: explorer.charge.r, draw: ctx => drawExploreCharge(ctx, map, explorer.charge, now) }] : [];
    const glow = explorer.meditation ? [{ q: explorer.meditation.q, r: explorer.meditation.r, draw: ctx => drawMeditationGlow(ctx, map, explorer.meditation, now) }] : [];
    renderer.render(map, camera, {
      hover: highlight(),
      entities: [...g.features, ...charge, ...glow, ...g.pings.entities(map, now, g.inView), ...lootEntities(g), ...unitEntities(g), ...dogEntity(g), ...(g.village?.fade > 0.5 ? [] : [...game.mp.others.values(), player])],
      overlays: [
        drawGround,
        ctx => g.pings.draw(ctx, map, now, g.inView),
        ...(eye ? [(ctx, cam) => drawScenicRings(ctx, map, state, cam.viewBounds(32), g.inView)] : []),
        ctx => drawGhosts(ctx, g),
        ctx => drawShots(ctx, g),
      ],
      screenOverlays: [
        ...(g.village ? [village.layer(now)] : []),
        nightShade,
        ...(eye ? [(ctx, cam) => drawResourceIcons(ctx, cam, map, state, resourceIcons, now, g.inView)] : []),
        ...(state.fight ? [(ctx, cam) => drawForecast(ctx, cam, g)] : []),
        edgeArrows,
        hurtFlash,
      ],
      dim: col => (isKnown(state, col.q, col.r) ? '' : eye ? 'dim' : 'dormant'),
      sway: col => swayOf(col, now),
      props: (ctx, col, mode) => drawColumnNodes(ctx, res, map, state, col, now, g.fx, mode),
    });
    game.ui.positionAnchors(camera, map, pixelScale());

    const col = g.hoverUnit ? map.get(g.hoverUnit.q, g.hoverUnit.r) : g.hover && map.get(g.hover.q, g.hover.r);
    const text = col && !g.village ? labelFor(g, col) : '';
    if (label.textContent !== text) label.textContent = text;
    const tone = col?.feature?.type === 'village' ? (isTrusted(state, col.q, col.r) ? 'friend' : 'stranger') : '';
    if ((label.dataset.tone || '') !== tone) label.dataset.tone = tone;
  }

  let raf = requestAnimationFrame(function frame(now) {
    if (signal.aborted) return;
    try { tick(now); } catch (err) { if (!game.broke) { game.broke = err; console.error(err); } }
    raf = requestAnimationFrame(frame);
  });

  // ---------------------------------------------------------------- keeping

  /** Never in the middle of a night, a shift or a fight: there is nothing sensible to come back to. */
  const save = (now = false) => {
    if (slot === 'none') return false;
    if (game.mp.active) {
      const { mp } = game, about = mp.save(), alone = aloneCopy(state);
      if (!mp.isHost) mp.sendPersonal();
      const ok = saveRoom(mp.isHost ? 'room' : 'left', world, alone, player, about);
      // The world I opened to them is the one I play alone, too.
      if (mp.isHost && !slot) saveLocal(inText(world, alone, player));
      return ok;
    }
    if (night || working || state.fight) return false;
    if (slot) return saveRoom(slot, world, state, player, loadRoom(slot)?.room || {});
    const text = inText(world, state, player);
    keepOnline(text, { savedAt: new Date().toISOString(), day: dayOf(state).day }, now);
    return saveLocal(text) || keepsOnline();
  };
  const clock = setInterval(save, 45000);
  on(document, 'visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
  on(window, 'pagehide', () => { if (game.mp.active) { save(); game.mp.brb(); } });
  // Brought back from the browser's memory: by now the others think I have gone.
  on(window, 'pageshow', e => { if (e.persisted && game.mp.active) location.reload(); });
  for (const type of ['pointerdown', 'keydown']) on(window, type, () => game.mp.touched());

  sim.look && refreshContext();
  flush();
  // In a friend's world first, and only then a look round: whatever is coming at me is theirs to know about too.
  if (room) { slot = 'left'; game.mp.enter(room); }
  if (!reopen) sim.watch() && flush();
  if (reopen) game.mp.host({ ...reopen, name: reopen.name || 'Wanderer' }).then(() => { sim.watch(); flush(); dropAtDawn(); if (!reopen.quiet) game.ui.openPanel('friends'); }).catch(e => game.ui.notify(`The room wouldn't open again. ${e.message}`, 5200, 'bad'));
  // Let in at the very end of a day already spent: it ends the way it was ending.
  if (room) dropAtDawn();
  function dropAtDawn() { if (state.turn >= game.mp.party.last() && !state.fight) setTimeout(() => { if (!signal.aborted && game.mp.party && !game.mp.party.mayPass(state) && !night) beginNight(true); }, 300); }
  const freshStart = !restored && !state.ui?.opened?.opening;
  if (freshStart) { ((state.ui ||= {}).opened ||= {}).opening = 1; setTimeout(() => { if (!signal.aborted) game.showOpening(); }, 0); }

  Object.assign(game, { g, renderer, tick, tap, take, save, flush, draw });
  window.game = game;
  return { game, stop() { g.over = true; game.mp.leave(); life.abort(); cancelAnimationFrame(raf); clearInterval(clock); updateMeditationHum(false); } };
}

export async function boot() {
  assets = await loadAssets();
  const here = loadLocal() && localInfo();
  const params = new URLSearchParams(location.search);
  // Loading the page again in the middle of a game with friends goes straight back into it.
  const was = wasIn();
  let sorry = '';
  if (was && (!params.get('join') || params.get('join').split('-')[0] === was.code)) {
    const hosting = was.role === 'host' ? loadRoom('room') : null;
    // My own world, and I have only just left it: nobody has had the time to take it on.
    const quick = hosting && Date.now() - (was.left || 0) < 6000;
    const back = quick ? null : await goBack(was, hosting ? was.move + 1 : was.move, hosting ? 1 : 3, hosting ? 1 : 4);
    if (back) { running = start(assets, { restored: stepInto(back.welcome.snapshot), room: back }); return running; }
    if (hosting?.room?.code === was.code) { running = start(assets, { restored: hosting, slot: localInfo()?.seed === hosting.seed ? null : 'room', reopen: { ...hosting.room, quiet: true } }); return running; }
    forgetIn();
    sorry = "That game with friends isn't open any more. There's a copy of it under Play with friends.";
  }
  // A friend's link: their world, if they let you in.
  const room = params.get('join') && !sorry ? await joinScreen(params.get('join')) : null;
  if (room) asILeft(room);
  if (room) { running = start(assets, { restored: stepInto(room.welcome.snapshot), room }); return running; }
  // The map editor's map, to walk about in.
  const tryOut = params.get('playtest') === '1' ? loadPlaytest() : null;
  if (tryOut) { running = start(assets, { restored: tryOut, slot: 'none' }); return running; }
  running = start(assets, { restored: here && !params.get('seed') ? loadLocal() : null, seed: params.get('seed'), free: params.get('free') === '1' });
  const first = running;
  if (sorry) first.game.ui.notify(sorry, 9000);
  // A game kept beside the page may be newer than this browser's, or all there is.
  readOnline().then(kept => {
    const newer = kept && (!here || Date.parse(kept.savedAt) > Date.parse(here.savedAt) + 30000);
    const restored = newer && fromText(kept.text);
    if (!restored || running !== first) return;
    first.game.offerKept(kept.day, () => restart({ restored }));
  });
  return running;
}

if (typeof document !== 'undefined' && document.getElementById('view') && !globalThis.HEX_NO_BOOT) {
  boot().catch(err => { console.error(err); document.getElementById('hud-stats').textContent = `The game could not start: ${err.message}`; });
}
