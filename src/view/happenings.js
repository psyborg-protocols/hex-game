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
import { tileCenter } from '../world/hexgrid.js';
import { answer } from '../game/journal.js';
import { SAID } from '../../data/words.js';

const BEDTIME = {
  midnight: ['Midnight is close. If I do not sleep now, I will feel it all tomorrow.', ''],
  small_hours: ['My eyes are heavy. Any later, and tomorrow is lost.', 'bad'],
  pass_out: ['I can barely stand. I will drop where I am.', 'bad'],
};
const THEIR_BEAT = 210;     // ms after you act that they do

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
      switch (e.type) {
        // --------------------------------------------------- the clock
        case 'turn': {
          if (e.changed?.length) rebuilt = true;
          if (quiet) break;
          if (e.becameNight) say(state.stats.firesLit ? 'Night falls over the valley.' : 'Night falls over the valley. I want a fire.', { ms: 4600 });
          else if (e.becameDawn) say('Dawn breaks across the valley.', { tone: 'good', ms: 4200 });
          if (e.fatigued === 1) say(e.brokenSleep ? 'My sleep was broken, and I never went back to it. Tomorrow I will feel it.' : 'Midnight passes, and I am still awake. Tomorrow I will feel it.', { tone: 'bad', ms: 5600 });
          else if (e.fatigued === 2) say('The small hours. Tomorrow I will be worn to the bone.', { tone: 'bad', ms: 5600 });
          else if (e.warn && BEDTIME[e.warn]) say(BEDTIME[e.warn][0], { tone: BEDTIME[e.warn][1], ms: 5200 });
          break;
        }
        case 'passOut': g.passOut = true; break;
        case 'exhausted': say('My legs are like stone. I need to eat, or stop.', { tone: 'bad', ms: 4600 }); break;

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
        case 'shrine': levels('mind', e.levels); if (e.finds && !quiet) say('The shrine kept watch. There is more in the ground round it than I had seen.', { ms: 5200 }); break;

        // ------------------------------------------------------ your things
        case 'broke': later(wait, () => { say(e.left === 'head' ? 'The binding gives way. I still have the head, and the handle.' : e.left === 'handle' ? 'The head flies off, and I do not see where. I still have the handle.' : `The ${itemName(e.item).toLowerCase()} comes apart in my hands.`, { tone: 'bad', ms: 5200 }); chime('tick', 0.06); }); break;
        case 'dulled': later(wait, () => say(countItem(state, 'stone') || countItem(state, 'whetstone') ? 'The knife has gone dull. I should put an edge on it.' : 'The knife has gone dull. Any stone would put the edge back.', { ms: 5200 })); break;
        case 'stung': float(me, `\u2212${e.dmg} stung!`, 'bad'); say('No smoke, and they knew it. Next time, a fire first.', { ms: 5200 }); break;
        case 'loot': {
          const text = lootText(e);
          if (text) { float(me, `+ ${text}`, 'gain', 2200); chime(e.gold ? 'gold' : 'copper', 0.05); g.thinkOf((e.got || []).map(x => x.id)); }
          if (e.left?.length) game.ui.notify(`Your pack is full. Left on the ground: ${lootText({ items: e.left })}.`, 3600);
          break;
        }
        case 'tamed': chime('gold'); float(me, '+ Dog', 'gain', 2400); break;
        case 'taken': {
          const job = jobOf(g.sim.villageHere()?.feature);
          say(`They take back the ${itemName(e.item).toLowerCase()} they lent. ${job ? milestoneLine(job, 'taken', { items: [e.item] }) : ''}`, { tone: 'bad', ms: 7000 });
          break;
        }
        case 'errandLapsed': {
          const job = jobOf({ type: 'village', kind: e.errand.kind });
          say(`I let ${job ? `the ${job.master} of ` : ''}${e.errand.name} down. ${job ? milestoneLine(job, 'fired') : ''}`, { tone: 'bad', ms: 7000 });
          break;
        }
        case 'hireLapsed': say(`Somebody came from ${e.hired.name} for the ${itemName(e.hired.id).toLowerCase()}. They will not hire to me for a while.`, { tone: 'bad', ms: 6600 }); break;
        case 'feast': chime('gold'); say(`They all came. ${e.n} of them are staying for two days. They can come with me, or I can ask them to hold a place.`, { tone: 'good', ms: 9000 }); break;
        case 'signal': say(`${e.n === 1 ? 'One of the villagers' : `${e.n} villagers`} saw the smoke and came to help. They'll stay until this time tomorrow.`, { tone: 'good', ms: 7000 }); chime('village'); break;
        case 'place': placeDone(e); rebuilt = true; break;
        case 'ferried': movers.settle(); g.follow = true; player.leg = null; break;

        // ------------------------------------------------------- the farm
        case 'crows': if (!quiet || e === events.find(x => x.type === 'crows')) say('Crows, in the field. They had some of it.', { tone: 'bad', ms: 4600 }); rebuilt = true; break;
        case 'rooted': say('Something has been in the field, with a snout.', { tone: 'bad', ms: 5000 }); rebuilt = true; break;
        case 'keptOff': say({ dogs: 'The dogs came for the hens, and thought better of it.', wild_dog: 'The dogs came for the hens, and thought better of it.', boar: 'A boar came for the field, and thought better of it.' }[e.kind] || 'Something came in the night, and thought better of it.', { tone: 'good', ms: 5000 }); break;
        case 'handHungry': say('There was nothing in the house to give them for their dinner. They did no work today.', { tone: 'bad', ms: 5600 }); break;
        case 'handBrought': say('They have been round the farm already. It is all in the house.', { tone: 'good', ms: 4600 }); rebuilt = true; break;

        // -------------------------------------------------- the wild things
        case 'howl': say('Dogs, somewhere in the dark. They will not come to a fire.', { tone: 'bad', ms: 5200 }); chime('raid', 0.05); break;
        case 'bolted': if (!g.toldBolt) { g.toldBolt = 1; say('It saw me, and it is gone. Trees between us, next time.', { ms: 5000 }); } break;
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
        case 'fightOver': later(320, () => { if (state.hp > 0 && !events.some(x => x.type === 'gotAway')) say(g.fought?.beasts ? 'It is quiet again.' : 'That is the last of them.', { tone: 'good', ms: 3800 }); }); break;
        case 'down': break;
        // Those who came to help, when it is not my fight.
        case 'clash': { const u = unitOf(e.id); if (u && !quiet) { u.hitAt = performance.now(); float(overUnit(u), `\u2212${e.dmg}`, u.faction === 'ally' ? 'bad' : 'blow', 900); } break; }
        case 'fighterSoon': if (e === events.find(x => x.type === 'fighterSoon')) say("The fighters will be going home soon. If I want them longer I'll have to feed them, or pay them.", { ms: 7000 }); break;
        case 'fighterLeft': if (e === events.find(x => x.type === 'fighterLeft')) say('The fighters have gone home.', { ms: 5000 }); break;
        case 'noHide': g.thinkAgain(e.why, 3, SAID[e.why], 7000); break;

        // ---------------------------------------------------- moon and river
        case 'omen': {
          const what = !e.target ? '' : e.target.kind === 'village' ? 'They are looking at a village.' : 'They are looking at what I built.';
          game.ui.ping({ kind: 'raid', title: `Fires at ${e.from.name}` });
          say(`${e.tower ? 'From the tower: fires at' : 'Smoke over'} ${e.from.name}. ${e.size === 1 ? 'One' : e.size} of them, by the look of it. ${what}`, { tone: 'bad', ms: 9000 });
          game.ui.nudge('journal');
          break;
        }
        case 'prowl':
          say(e.first ? 'Footprints, and they are not mine. Somebody has come over the river ahead of the raid. I would sooner sleep behind a door tonight.'
            : e.night >= 4 ? 'Two lights, on my side of the river. They are getting bolder. Tonight I want a door.' : 'A light, on my side of the river, and it moves. There are thieves about tonight.', { tone: 'bad', ms: 8000 });
          break;
        case 'chill': say(e.high ? 'The wind has nothing to stop it up here. A night in the open would go right through me. I want a fire, or lower ground.' : 'The cold comes up out of the ground on this side of the river. I would want a fire tonight.', { tone: 'bad', ms: 8000 }); break;
        case 'robbed': chime('copper', 0.05); game.ui.nudge('journal'); g.think('robbed', 'Tracks, going down to the river. I know whose camp has my things. A clearer head would have woken.', 9000); break;
        case 'cartRobbed': chime('copper', 0.05); game.ui.nudge('journal'); say(`Somebody's been through the cart. There's ${lootWords(e)} missing, and the tracks go down to the river.`, { tone: 'bad', ms: 8000 }); break;
        case 'letGo': later(160, () => { float(over(e.q, e.r), 'drops it, and runs', 'gain', 2200); }); break;
        case 'gotAway':
          if (e.loot?.gold || e.loot?.items?.length) { later(200, () => say(`He is away into the dark with ${lootWords(e.loot)}. I know whose camp that is.`, { tone: 'bad', ms: 7000 })); game.ui.nudge('journal'); }
          else if (!quiet) later(200, () => say('He is away into the dark, with nothing.', { tone: 'good', ms: 4600 }));
          break;
        case 'recovered': say(`Mine, in among the rest of it: ${lootWords(e)}.`, { tone: 'good', ms: 7000 }); break;
        case 'raid': chime('raid'); say(`They are over the river. ${e.size} of them.`, { tone: 'bad', ms: 6000 }); break;
        case 'held':
        case 'dawn': {
          const felled = e.felled ? ` ${e.felled} of them will not be going home.` : '';
          game.ui.ping({ kind: e.lost ? 'raid' : 'victory', title: e.lost ? 'They have gone, and it cost me' : `They have gone, with nothing.${felled}` });
          if (e.lost) say(`They have gone.${felled} What they burned, I can build again.`, { tone: 'bad', ms: 7000 });
          break;
        }
        case 'destroyed': {
          rebuilt = true;
          const mine = `The ${itemName(e.item).toLowerCase()} is down`;
          say(e.by === 'dogs' ? 'The dogs got into the coop. There is nothing left but feathers.' : `${mine}${e.loot?.length ? ', and what was in it is on their backs' : ''}.`, { tone: 'bad', ms: 6000 });
          break;
        }
        case 'ransack': g.shaken.set(`${e.q},${e.r}`, performance.now()); break;
        case 'villageRaided': say(`${e.name} has been raided. It will be a day before they open again.`, { tone: 'bad', ms: 6000 }); break;
        case 'fireOut': rebuilt = true; if (!quiet) say(e.camp ? 'The campfire has burned down to ashes.' : 'The hearth has gone cold.', { ms: 4600 }); break;
        case 'cracked': rebuilt = true; say(e.ore ? 'The rock has split in the night. There is iron in the crack.' : 'The rock has split in the night. The stone will lift straight out.', { tone: 'good', ms: 6000 }); break;
        case 'smokedOut': say('The smoke has reached the cave, and something is coming out of it.', { tone: 'good', ms: 5600 }); break;
        case 'campBurned': rebuilt = true; chime('gold'); float(me, `+${e.gold} gold`, 'gain', 2400); say(`${e.name} burns.`, { tone: 'good', ms: 6400 }); break;
        case 'won': g.won = true; break;
        case 'fellDown': g.down = e; break;
        default:
      }
    }
    if (rebuilt) g.rebuild();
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
    if (finds.length) say(`${found.first ? '' : 'I missed this, the first time. '}${finds.join(' ')}`, { ms: 4600 });
    if (found.oreSign) say('The rock is rusty round here. There is iron somewhere close.', { ms: 5200 });
    const n = found.revealed?.length || 0;
    if (n >= 6) { state.thoughts.high_ground = 1; g.think('vista', 'From up here the land opens out below me.'); }
    if (found.tier > 0 && found.first) { if (!g.think('sit', 'A beautiful place. I could sit here a while, and let my thoughts settle. (Tap yourself to sit.)')) say('This looks like a good place to sit down.', { ms: 4600 }); }
    for (const m of e.moments || []) game.ui.ping(m);
    levels('mind', e.levels);
  }

  function startFight(e) {
    g.fought = { beasts: (e.foes || []).every(id => !['raider', 'ally'].includes(unitOf(id)?.faction)) };
    g.follow = true;
    player.stop();
    player.seated = false;
    if (!e.surprise) chime('raid', 0.06);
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
      else if (e.by === 'tower') say(`The watchtower felled a ${u.kind}.`, { tone: 'good', ms: 4200 });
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
