// happenings.js
// What the rules say happened, made into something you see and hear.
//
// sim.js hands over a list of events (drain()). Each is said once, in the
// quietest form that still says it: a figure walks, a number rises, a line
// murmurs. In a fight they are spread over a third of a second, you first and
// then them, so one beat reads as one.

import { lootWords } from '../game/bandit.js';
import { itemName, ITEMS, isNight } from '../game/state.js';
import { lootText } from '../game/drops.js';
import { skillName } from '../game/skills.js';
import { countItem } from '../game/inventory.js';
import { jobOf, milestoneLine } from '../game/jobs.js';
import { chime } from '../ui/chime.js';
import { FIND_WORDS } from '../game/thoughts.js';
import { unitPos } from '../render/units.js';
import { tileCenter, distance } from '../world/hexgrid.js';
import { PLACES } from '../../data/game_data.js';
import { MOVES } from '../game/duel.js';
import { answer } from '../game/journal.js';
import { SAID } from '../../data/words.js';

const BEDTIME = {
  midnight: ["It's nearly midnight. If I don't sleep now I'll be tired all day tomorrow.", ''],
  small_hours: ["I can hardly keep my eyes open. If I stay up any longer I won't be good for anything tomorrow.", 'bad'],
  pass_out: ["I can barely stand. I'm going to fall asleep right here.", 'bad'],
};
const THEIR_BEAT = 210;     // ms after you act that they do
/** With friends: what is the same news for all of you, whoever's browser it happened in. */
const OURS = new Set(['omen', 'raid', 'held', 'dawn', 'villageRaided', 'destroyed', 'ransack', 'rooted', 'crows', 'keptOff', 'handBrought', 'handHungry', 'fireOut', 'moved', 'arrow', 'fighterLeft']);
/** And only if you are there to see it. */
const FAR_OFF = new Set(['fireOut', 'ransack']);

export function happenings(g) {
  const { state, map, player, game, fx, pings, movers } = g;
  const say = (text, opts) => game.ui.murmur(text, opts);
  const float = (pos, text, cls, ms) => game.ui.floatText(pos, text, cls, ms);
  const me = () => player.pos;
  const over = (q, r) => () => { const c = tileCenter(q, r, Math.max(0, map.surfaceAt(q, r))); return { x: c.cx, y: c.cy }; };
  const unitOf = id => [...state.units, ...state.animals].find(u => u.id === id) || g.fallen.find(f => f.unit.id === id)?.unit;
  const overUnit = u => () => { const p = unitPos(map, u); return { x: p.x, y: p.y - 13 }; };

  function levels(skill, list) {
    for (const l of list || []) game.ui.ping({ kind: 'level', skill, level: l });
    if (list?.length) { game.ui.nudge('crafting'); game.ui.nudge('skills'); }
  }

  /** `quiet`: a night went by, or you fell; nobody walks through all of that. */
  function tell(events, { quiet = false } = {}) {
    let rebuilt = false;
    const inFight = !!state.fight || events.some(e => ['hit', 'hurt', 'miss', 'fightOver', 'fight'].includes(e.type));
    const later = (ms, fn) => (quiet || !inFight ? fn() : g.after(ms, fn));
    let theirs = false;          // have we come to what they do, yet?
    for (const e of events) {
      const wait = theirs ? THEIR_BEAT : 0;
      // Somebody else's doing, or something done to them.
      if ((e.other && !OURS.has(e.type)) || (e.who && state.me && e.who !== state.me)) { rebuilt = friends(e, later, quiet) || rebuilt; if (['hurt', 'miss'].includes(e.type)) theirs = true; continue; }
      if (e.other && FAR_OFF.has(e.type) && distance(e.q, e.r, player.q, player.r) > 8) { rebuilt = true; continue; }
      switch (e.type) {
        // --------------------------------------------------- the clock
        case 'turn': {
          if (e.changed?.length) rebuilt = true;
          if (quiet) break;
          if (e.becameNight) say(state.stats.firesLit ? 'Night falls over the valley.' : "It's getting dark, and I don't have a fire.", { ms: 4600 });
          else if (e.becameDawn) say('Dawn breaks across the valley.', { tone: 'good', ms: 4200 });
          if (e.fatigued === 1) say(e.brokenSleep ? "I never got back to sleep after that. I'm going to be tired tomorrow." : "It's past midnight and I'm still up. I'm going to be tired tomorrow.", { tone: 'bad', ms: 5600 });
          else if (e.fatigued === 2) say("I've been up most of the night. I'm going to be exhausted tomorrow.", { tone: 'bad', ms: 5600 });
          else if (e.warn && BEDTIME[e.warn]) say(BEDTIME[e.warn][0], { tone: BEDTIME[e.warn][1], ms: 5200 });
          break;
        }
        case 'passOut': g.passOut = true; break;
        case 'exhausted': say('My legs are so heavy. I need to eat something, or stop for a while.', { tone: 'bad', ms: 4600 }); break;

        // --------------------------------------------- mind, and the land
        case 'mind':
          mark(e.revealed);
          for (const m of e.moments || []) game.ui.ping(m);
          levels('mind', e.levels);
          break;
        case 'explored': explored(e); break;
        case 'seen':
          say(e.entry.text, { tone: 'thought', ms: 7000 });
          game.ui.nudge('journal');
          chime('village', 0.05);
          break;
        case 'art': rebuilt = true; break;
        case 'built': rebuilt = true; break;
        case 'levels': levels(e.skill, e.levels); break;
        case 'shrine': levels('mind', e.levels); if (e.finds && !quiet) say('I noticed a few more things in the ground around the shrine this morning.', { ms: 5200 }); break;

        // ------------------------------------------------------ your things
        case 'broke': later(wait, () => { say(e.left === 'head' ? "The cord came apart, but I've still got the head and the handle." : e.left === 'handle' ? "The head flew off and I can't find it. At least I've got the handle." : `The ${itemName(e.item).toLowerCase()} just came apart in my hands.`, { tone: 'bad', ms: 5200 }); chime('tick', 0.06); }); break;
        case 'dulled': later(wait, () => say(countItem(state, 'stone') || countItem(state, 'whetstone') ? "My knife's gone blunt. I've got a stone I can sharpen it on." : "My knife's gone blunt. I need a stone to sharpen it on.", { ms: 5200 })); break;
        case 'stung': float(me, `\u2212${e.dmg} stung!`, 'bad'); say("They stung me all over. Next time I'm lighting a fire first.", { ms: 5200 }); break;
        case 'loot': {
          const text = lootText(e);
          if (text) { float(me, `+ ${text}`, 'gain', 2200); chime(e.gold ? 'gold' : 'copper', 0.05); g.thinkOf((e.got || []).map(x => x.id)); }
          if (e.left?.length) game.ui.notify(`Your pack is full. Left on the ground: ${lootText({ items: e.left })}.`, 3600);
          break;
        }
        case 'tamed': chime('gold'); float(me, '+ Dog', 'gain', 2400); break;
        case 'taken': {
          const job = jobOf(g.sim.villageHere()?.feature);
          say(`They've taken back the ${itemName(e.item).toLowerCase()} they lent me. ${job ? milestoneLine(job, 'taken', { items: [e.item] }) : ''}`, { tone: 'bad', ms: 7000 });
          break;
        }
        case 'errandLapsed': {
          const job = jobOf({ type: 'village', kind: e.errand.kind });
          say(`I let ${job ? `the ${job.master} of ` : ''}${e.errand.name} down. ${job ? milestoneLine(job, 'fired') : ''}`, { tone: 'bad', ms: 7000 });
          break;
        }
        case 'hireLapsed': say(`Someone came from ${e.hired.name} to take the ${itemName(e.hired.id).toLowerCase()} back. They won't hire anything to me for a while.`, { tone: 'bad', ms: 6600 }); break;
        case 'feast': chime('gold'); say(`They all came. ${e.n} of them are staying for two days. They can come with me, or I can ask them to hold a place.`, { tone: 'good', ms: 9000 }); break;
        case 'signal': say(`${e.n === 1 ? 'One of the villagers' : `${e.n} villagers`} saw the smoke and came to help. They'll stay until this time tomorrow.`, { tone: 'good', ms: 7000 }); chime('village'); break;
        case 'place': placeDone(e); rebuilt = true; break;
        case 'ferried': movers.settle(); g.follow = true; player.leg = null; break;

        // ------------------------------------------------------- the farm
        case 'crows': if (!quiet || e === events.find(x => x.type === 'crows')) say('Crows got into the field and ate some of it.', { tone: 'bad', ms: 4600 }); rebuilt = true; break;
        case 'rooted': say("Something's been digging in the field. I think it was a boar.", { tone: 'bad', ms: 5000 }); rebuilt = true; break;
        case 'keptOff': say({ dogs: 'Wild dogs came for the hens last night, but something scared them off.', wild_dog: 'Wild dogs came for the hens last night, but something scared them off.', boar: 'A boar came for the field last night, but something scared it off.' }[e.kind] || 'Something came sniffing around last night, but it got scared off.', { tone: 'good', ms: 5000 }); break;
        case 'handHungry': say('There was no food in the house for my helper, so nothing got done on the farm today.', { tone: 'bad', ms: 5600 }); break;
        case 'handBrought': say("My helper's already been around the farm. Everything's in the house.", { tone: 'good', ms: 4600 }); rebuilt = true; break;

        // -------------------------------------------------- the wild things
        case 'howl': say("I can hear dogs out there somewhere. They won't come near a fire.", { tone: 'bad', ms: 5200 }); chime('raid', 0.05); break;
        case 'bolted': if (!g.toldBolt) { g.toldBolt = 1; say("It saw me and ran. I'll try to keep some trees between us next time.", { ms: 5000 }); } break;
        case 'moved': {
          const u = unitOf(e.id);
          if (!u || quiet) break;
          const go = () => movers.go(u, e.path, inFight ? (e.fast ? 0.07 : 0.16) : 0.13);
          if (inFight) { theirs = theirs || u.faction !== 'ally'; later(theirs ? THEIR_BEAT : 0, go); } else go();
          break;
        }

        // ------------------------------------------------------ the fights
        case 'fight': startFight(e); break;
        case 'joined': { const u = unitOf(e.id); if (u) float(overUnit(u), '!', 'bad', 1200); break; }
        case 'left': break;
        case 'step': player.beatStep(e.from, e.to); break;
        case 'hit': {
          const u = unitOf(e.id);
          if (!u) break;
          const mine = !e.by || e.by === 'you';
          const answered = ['riposte', 'brace'].includes(e.how);     // it came to you
          if (mine && !answered) player.faceToward(u.q, u.r);
          later(answered ? THEIR_BEAT + 60 : mine ? 90 : wait + 60, () => {
            u.hitAt = performance.now();
            float(overUnit(u), e.dmg ? `\u2212${e.dmg}` : 'no use', e.dmg ? 'blow' : 'dim', 1100);
            chime(e.dmg >= 4 ? 'copper' : 'tick', 0.05);
          });
          break;
        }
        case 'arrow': { const u = unitOf(e.id); if (u) { g.shots.push({ from: e.from, to: { q: u.q, r: u.r }, at: performance.now(), arrow: true }); u.hitAt = performance.now(); } break; }
        case 'stun': { const u = unitOf(e.id); if (u) later(120, () => float(overUnit(u), 'staggered', 'gain', 1100)); break; }
        case 'miss': {
          theirs = true;
          const u = unitOf(e.id);
          if (u) later(THEIR_BEAT, () => { swing(u, e.cells?.[0]); float(overUnit(u), 'misses', 'gain', 1100); });
          break;
        }
        case 'stone': {
          theirs = true;
          const s = { from: e.from, to: e.to };
          later(THEIR_BEAT, () => g.shots.push({ ...s, at: performance.now(), stone: true }));
          break;
        }
        case 'hurt': {
          theirs = true;
          const u = unitOf(e.id);
          later(THEIR_BEAT + 40, () => {
            if (u) swing(u, player);
            float(me, e.dmg ? `\u2212${e.dmg}` : e.blocked ? 'blocked' : 'no harm', e.dmg ? 'bad' : 'gain', 1200);
            if (e.dmg) { player.playEmote('hurt'); g.shake = performance.now(); chime('tick', 0.05); } else chime('copper', 0.04);
          });
          break;
        }
        case 'allyHurt': { const u = unitOf(e.id); if (u) later(wait, () => { u.hitAt = performance.now(); float(overUnit(u), `\u2212${e.dmg}`, 'bad', 900); }); break; }
        case 'pushed': { const u = unitOf(e.id); if (u) movers.go(u, [e.to], 0.09); if (e.drop >= 2 && u) later(160, () => float(overUnit(u), 'down it goes', 'gain', 1200)); break; }
        case 'splash': { const u = unitOf(e.id); if (u) later(170, () => float(overUnit(u), 'in the water', 'gain', 1300)); break; }
        case 'call': { theirs = true; const u = unitOf(e.id); if (u) later(THEIR_BEAT, () => { float(overUnit(u), 'He calls', 'bad', 1600); chime('raid', 0.05); }); break; }
        case 'salve': later(260, () => { float(me, '+5 salve', 'heal', 1500); }); break;
        case 'fell': fell(e, later, wait); break;
        case 'fightOver': later(320, () => { if (state.hp > 0 && !events.some(x => x.type === 'gotAway')) say(g.fought?.beasts ? "It's quiet again." : "That's the last of them.", { tone: 'good', ms: 3800 }); }); break;
        case 'down': if (state.party && Object.values(state.party).some(p => !p.away && p.fight === state.fight?.id)) later(THEIR_BEAT + 300, () => { player.seated = true; say("I'm down. I can't get up without help.", { tone: 'bad', ms: 6000 }); }); break;
        case 'helped': case 'gotUp': player.seated = false; say(e.type === 'helped' ? `${game.mp.nameOf(e.by)} helped me up.` : "We won, and I'm back on my feet. Only just.", { tone: 'good', ms: 5200 }); break;
        case 'slow': say("I took too long, so I just stood my guard.", { ms: 3600 }); break;
        case 'outOfIt': say("I got clear of them.", { ms: 3600 }); break;
        case 'morning': movers.settle(); break;
        case 'overtaken': say("I must have dozed off where I was. It's morning, and the others were up before me.", { ms: 6400 }); break;
        case 'say': game.ui.notify(e.text, 3600, 'bad'); break;
        case 'duel': {
          const o = game.mp.others.get(e.with), name = game.mp.nameOf(e.with);
          player.stop(); player.seated = false;
          if (o) player.faceToward(o.q, o.r);
          chime('raid', 0.05);
          say(e.began ? `I'm going for ${name}.` : `${name} is coming at me!`, { tone: e.began ? undefined : 'bad', ms: 4200 });
          break;
        }
        case 'duelRound': {
          const o = game.mp.others.get(e.with), them = () => o?.pos || me();
          float(me, MOVES[e.moves[0]].name, 'dim', 1100);
          float(them, MOVES[e.moves[1]].name, 'dim', 1100);
          if (o) { o.faceToward(player.q, player.r); if (['strike', 'lunge'].includes(e.moves[1])) o.triggerAction('attack', 0.3); }
          later(320, () => {
            if (e.hurt[0]) { float(me, `\u2212${e.hurt[0]}`, 'bad', 1300); player.playEmote('hurt'); }
            if (e.hurt[1]) { float(them, `\u2212${e.hurt[1]}`, 'gain', 1300); o?.playEmote('hurt'); }
          });
          break;
        }
        case 'duelOver': {
          const name = game.mp.nameOf(e.with);
          if (e.why === 'apart') later(500, () => say(e.by === 'me' ? `I got away from ${name}.` : `${name} got away.`, { ms: 4200 }));
          else if (e.why === 'busy') say(`${name} is busy with something else.`, { ms: 3600 });
          else if (e.why === 'gone') say(`${name} isn't there any more.`, { ms: 3600 });
          else if (e.won) later(500, () => say(`${name} is down. Half of what they had is on the ground.`, { tone: 'good', ms: 6000 }));
          break;
        }
        // Those who came to help, when it is not my fight.
        case 'clash': { const u = unitOf(e.id); if (u && !quiet) { u.hitAt = performance.now(); float(overUnit(u), `\u2212${e.dmg}`, u.faction === 'ally' ? 'bad' : 'blow', 900); } break; }
        case 'fighterSoon': if (e === events.find(x => x.type === 'fighterSoon')) say("The fighters will be going home soon. If I want them longer I'll have to feed them, or pay them.", { ms: 7000 }); break;
        case 'fighterLeft': if (e === events.find(x => x.type === 'fighterLeft')) say('The fighters have gone home.', { ms: 5000 }); break;
        case 'noHide': g.thinkAgain(e.why, 3, SAID[e.why], 7000); break;

        // ---------------------------------------------------- moon and river
        case 'omen': {
          const what = !e.target ? '' : e.target.kind === 'village' ? "I think they're going for one of the villages." : "I think they're coming for something I built.";
          game.ui.ping({ kind: 'raid', title: `Fires at ${e.from.name}` });
          say(`${e.tower ? 'From the tower I can see fires at' : "There's smoke over"} ${e.from.name}. It looks like there ${e.size === 1 ? "is only one of them" : `are ${e.size} of them`}. ${what}`, { tone: 'bad', ms: 9000 });
          game.ui.nudge('journal');
          break;
        }
        case 'prowl':
          say(e.first ? "There are footprints here, and they aren't mine. Someone's come over the river ahead of the raid. I'd feel a lot better sleeping behind a door tonight."
            : e.night >= 4 ? "I can see two lights on my side of the river now. They're getting bolder. I really don't want to sleep outside tonight." : "There's a light moving around on my side of the river. I think there are thieves about tonight.", { tone: 'bad', ms: 8000 });
          break;
        case 'chill': say(e.high ? "It's so windy up here. I'd freeze if I slept out in the open. I need a fire, or I need to get lower down." : "It gets colder on this side of the river. I'll want a fire tonight.", { tone: 'bad', ms: 8000 }); break;
        case 'robbed': chime('copper', 0.05); game.ui.nudge('journal'); g.think('robbed', "The tracks go down to the river, so I know whose camp my things are in. I think I'd have woken up if my head were clearer.", 9000); break;
        case 'cartRobbed': chime('copper', 0.05); game.ui.nudge('journal'); say(`Someone's been through the cart. They took ${lootWords(e)}, and the tracks go down to the river.`, { tone: 'bad', ms: 8000 }); break;
        case 'letGo': later(160, () => { float(over(e.q, e.r), 'drops it and runs', 'gain', 2200); }); break;
        case 'gotAway':
          if (e.loot?.gold || e.loot?.items?.length) { later(200, () => say(`He got away with ${lootWords(e.loot)}, but I know which camp he came from.`, { tone: 'bad', ms: 7000 })); game.ui.nudge('journal'); }
          else if (!quiet) later(200, () => say('He ran off, and he got nothing.', { tone: 'good', ms: 4600 }));
          break;
        case 'recovered': say(`I found my things in there: ${lootWords(e)}.`, { tone: 'good', ms: 7000 }); break;
        case 'raid': chime('raid'); say(`They're across the river. ${e.size === 1 ? "There's just one of them." : `There are ${e.size} of them.`}`, { tone: 'bad', ms: 6000 }); break;
        case 'held':
        case 'dawn': {
          const felled = e.felled ? ` ${e.felled} of them didn't make it home.` : '';
          game.ui.ping({ kind: e.lost ? 'raid' : 'victory', title: e.lost ? "They've gone, but they did some damage" : `They've gone, and they got nothing.${felled}` });
          if (e.lost) say(`They've gone.${felled} I can build what they burned again.`, { tone: 'bad', ms: 7000 });
          break;
        }
        case 'destroyed': {
          rebuilt = true;
          if (e.broke) { const theirs = game.mp.nameOf(e.mineOf), what = itemName(e.item).toLowerCase(); if (e.broke === state.me) say(`${theirs}'s ${what} is down.`, { tone: 'good', ms: 5000 }); else if (e.mineOf === state.me) say(`${game.mp.nameOf(e.broke)} has broken down my ${what}.`, { tone: 'bad', ms: 7000 }); break; }
          const mine = `The ${itemName(e.item).toLowerCase()} is down`;
          say(e.by === 'dogs' ? 'The dogs got into the coop, and all the hens are gone.' : `${mine}${e.loot?.length ? ", and they've taken everything that was in it" : ''}.`, { tone: 'bad', ms: 6000 });
          break;
        }
        case 'ransack': g.shaken.set(`${e.q},${e.r}`, performance.now()); break;
        case 'villageRaided': say(`${e.name} has been raided. They'll be closed for a day.`, { tone: 'bad', ms: 6000 }); break;
        case 'fireOut': rebuilt = true; if (!quiet) say(e.camp ? 'The campfire has burned down to ashes.' : 'The hearth has gone cold.', { ms: 4600 }); break;
        case 'cracked': rebuilt = true; say(e.ore ? "The rock split in the night, and there's iron in it." : 'The rock split in the night. I can just lift the stone out.', { tone: 'good', ms: 6000 }); break;
        case 'smokedOut': say("The smoke's got into the cave, and something's coming out.", { tone: 'good', ms: 5600 }); break;
        case 'campBurned': rebuilt = true; chime('gold'); float(me, `+${e.gold} gold`, 'gain', 2400); say(`${e.name} burns.`, { tone: 'good', ms: 6400 }); break;
        case 'won': g.won = true; break;
        case 'fellDown': g.down = e; break;
        default:
      }
    }
    if (rebuilt) g.rebuild();
  }

  /** With friends: what they did, and what befell them. Returns whether the land looks different for it. */
  function friends(e, later, quiet) {
    const { mp } = game, id = e.who || e.other, who = mp.others.get(id), name = mp.nameOf(id);
    const over = () => who?.pos || me();
    const u = e.id != null ? unitOf(e.id) : null;
    switch (e.type) {
      case 'step': who?.beatStep(e.from, e.to); break;
      case 'hit':
        if (!u) break;
        if (who && e.by === 'you') { who.faceToward(u.q, u.r); if (!who.actionAnim) who.triggerAction(e.how === 'strike' ? 'attack' : 'forage', 0.3); }
        if (['shoot', 'throw'].includes(e.how) && e.from) g.shots.push({ from: e.from, to: { q: u.q, r: u.r }, at: performance.now(), [e.how === 'throw' ? 'stone' : 'arrow']: true });
        later(90, () => { u.hitAt = performance.now(); float(overUnit(u), e.dmg ? `\u2212${e.dmg}` : 'no use', 'dim', 1000); });
        break;
      case 'hurt': later(THEIR_BEAT + 40, () => { if (u && who) swing(u, who); float(over, e.dmg ? `\u2212${e.dmg}` : e.blocked ? 'blocked' : 'no harm', e.dmg ? 'bad' : 'gain', 1100); if (e.dmg) who?.playEmote('hurt'); }); break;
      case 'moved': if (u && !quiet) movers.go(u, e.path, 0.16); break;
      case 'miss': if (u) later(THEIR_BEAT, () => { swing(u, e.cells?.[0]); float(overUnit(u), 'misses', 'gain', 900); }); break;
      case 'stone': later(THEIR_BEAT, () => g.shots.push({ from: e.from, to: e.to, at: performance.now(), stone: true })); break;
      case 'pushed': if (u) movers.go(u, [e.to], 0.09); break;
      case 'allyHurt': case 'clash': if (u && !quiet) { u.hitAt = performance.now(); float(overUnit(u), `\u2212${e.dmg}`, 'dim', 900); } break;
      case 'salve': later(260, () => float(over, '+5 salve', 'heal', 1400)); break;
      case 'fell': later(120, () => { g.fallen.push({ unit: { ...e.unit }, at: performance.now() }); if (e.unit.kind === 'warlord') game.ui.ping({ kind: 'victory', title: 'The Warlord is down' }); }); break;
      case 'down': later(THEIR_BEAT + 200, () => { chime('raid', 0.05); say(`${name} is down. I can help them up if I get beside them.`, { tone: 'bad', ms: 6500 }); }); break;
      case 'helped': float(over, 'up again', 'gain', 1600); say(`${mp.nameOf(e.by)} helped ${name} up.`, { tone: 'good', ms: 3600 }); break;
      case 'gotUp': say(`${name} is back on their feet.`, { tone: 'good', ms: 4200 }); break;
      case 'came': chime('village', 0.05); say(`${name} is here. We can take them together.`, { tone: 'good', ms: 4200 }); break;
      case 'clear': say(`${name} got away from them.`, { ms: 3600 }); break;
      case 'slow': say(`${name} didn\u2019t move in time, and stood guard instead.`, { ms: 3200 }); break;
      case 'fellDown': say(`${name} has fallen. They\u2019ll be up again at home ${e.early ? 'later today' : 'in the morning'}.`, { tone: 'bad', ms: 6000 }); break;
      case 'place': say(`${name} has put ${PLACES[e.place] ? PLACES[e.place].name.replace(/^The /, 'the ') : 'an old place'} right again.`, { tone: 'good', ms: 7000 }); if (e.mine) { levels('mind', e.mine.levels); mark(e.mine.revealed); } return true;
      case 'campBurned': chime('gold'); say(`${name} has burned ${e.name}.`, { tone: 'good', ms: 6400 }); return true;
      case 'won': g.won = true; break;
      case 'feast': say(`${name} has laid a feast, and ${e.n} villagers came.`, { tone: 'good', ms: 6000 }); break;
      case 'signal': say(`${e.n === 1 ? 'One villager has' : `${e.n} villagers have`} come to help ${name}.`, { tone: 'good', ms: 5600 }); break;
      case 'cracked': case 'smokedOut': case 'art': return true;
      default:
    }
    return false;
  }

  /** A swing, for show: it leans at what it struck. */
  function swing(u, at) { if (at) u.facing = at.q >= u.q ? 1 : -1; u.swungAt = performance.now(); }

  function mark(cols) {
    if (!cols?.length) return;
    const now = performance.now();
    for (const c of cols) fx.found.set(`${c.q},${c.r}`, now);
    fx.version++;
  }

  function explored(e) {
    const { found } = e;
    const now = performance.now();
    fx.found.set(`${e.q},${e.r}`, now);
    mark(found.revealed);
    fx.version++;
    pings.add(e.q, e.r, found.first ? found.tier : 0, now);
    if (!found.tier || !found.first) chime('tick', 0.035);
    // On a second look, only what you had not seen.
    const ids = found.first ? found.resources : (found.fresh || []).map(f => f.id || f);
    const finds = (ids || []).map(id => FIND_WORDS[id]).filter(Boolean);
    if (finds.length) say(`${found.first ? '' : 'I missed this the first time. '}${finds.join(' ')}`, { ms: 4600 });
    if (found.oreSign) say("The rock's a rusty colour around here. There must be iron close by.", { ms: 5200 });
    const n = found.revealed?.length || 0;
    if (n >= 6) { state.thoughts.high_ground = 1; g.think('vista', 'I can see such a long way from up here.'); }
    if (found.tier > 0 && found.first) { if (!g.think('sit', "It's beautiful here. I could sit down and think for a while. (Tap yourself to sit.)")) say('This looks like a good place to sit down.', { ms: 4600 }); }
    for (const m of e.moments || []) game.ui.ping(m);
    levels('mind', e.levels);
  }

  function startFight(e) {
    g.fought = { beasts: (e.foes || []).every(id => !['raider', 'ally'].includes(unitOf(id)?.faction)) };
    g.follow = true;
    player.stop();
    player.seated = false;
    if (!e.surprise) chime('raid', 0.06);
    if (e.with) say(`${e.with} is fighting here, and now so am I.`, { ms: 4200 });
    game.ui.clearContext();
    g.closer?.();
  }

  function fell(e, later, wait) {
    const u = e.unit;
    later(e.by === 'you' ? 110 : wait + 60, () => {
      g.fallen.push({ unit: { ...u }, at: performance.now() });
      chime('copper', 0.05);
      if (u.faction === 'ally') { say('One of the villagers has fallen.', { tone: 'bad', ms: 4600 }); return; }
      const what = e.loot && (e.loot.gold || e.loot.items.length) ? 'dropped what it had' : '';
      if (what && u.faction === 'raider') float(over(u.q, u.r), what, 'dim', 1600);
      if (u.kind === 'warlord') { game.ui.ping({ kind: 'victory', title: 'The Warlord is down' }); answer(state, 'warlord', 'He is down.'); }
      else if (e.by === 'tower') say(`The watchtower got a ${u.kind}.`, { tone: 'good', ms: 4200 });
    });
  }

  function placeDone(e) {
    chime('gold');
    say(e.message, { tone: 'good', ms: 9000 });
    mark(e.revealed);
    if (e.gained?.length) float(me, `+ ${e.gained.map(x => `${x.qty} ${itemName(x.id)}`).join(', ')}`, 'gain', 2600);
    levels('mind', e.mindLevels);
    g.thinkOf((e.gained || []).map(x => x.id));
  }

  return { tell, levels, mark, isNight: () => isNight(state), itemIcon: id => ITEMS[id]?.icon, skillName };
}
