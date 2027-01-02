// ui.js
// The DOM chrome around the canvas, and the rule it is built to: it whispers.
//
// Nothing here announces itself. There are no banners, no boxes round the
// numbers, no list of instructions in the corner. What the game has to tell you
// it tells you once, quietly, as near to the thing it is about as it can get:
//
//   on the world    a place's name rises from the hex you found it on; what you
//                   gathered rises from your own head
//   as a murmur     one plain line, bottom left, that fades: what you learned,
//                   what you cannot do and why
//   in the corners  two thin bars and the moon. Point at them and they open, and
//                   say more by themselves only when it matters: a bar pulses
//                   when it is low
//   along the foot  what you can do where you stand; in a fight, what you can
//                   do that is not a tap on the ground
//
// Everything that can be asked is still answerable: point at a corner, open a
// panel. It just does not speak first.

import { TUNING } from '../game/tuning.js';
import {
  SKILLS, MAX_LEVEL, DAY_TURNS, NIGHT_TURNS, 
  dayOf, moonOf, MOON_DAYS, isFree, ACTIONS_PER_TURN, fatigueOf, FATIGUE, ITEMS, itemName,
} from '../game/state.js';
import { levelOf, progress, skillIcon, skillName } from '../game/skills.js';
import { opened } from '../game/tree.js';
import { foodValue, maxEnergy, restedMaxEnergy, capacity, usedSlots, dishToday } from '../game/inventory.js';
import { armourOf, weaponOf, maxHp } from '../game/gear.js';
import { maxMoveDistance, ensureTurnState } from '../game/turns.js';
import { errandShort, dueText } from '../game/jobs.js';
import { fighters, hoursLeft, timeWords } from '../game/fighters.js';
import { chime } from './chime.js';


/** Everybody in the world with you, and where they are in their day. */
function friendsLine(mp) {
  const rows = mp?.rows() || [];
  return rows.length ? `<div class="hud-roster">${rows.map(r => `<div class="who${r.resting ? ' waiting' : ''}"><i class="pip" style="--pip:${r.color.cloak.l};--pip-edge:${r.color.cloak.o}"></i><span>${escapeHtml(r.name)}</span><span class="dim">${r.down ? 'down!' : r.when}</span>${r.score != null ? `<b class="n" title="Points for camps burned">${r.score}</b>` : ''}</div>`).join('')}</div>` : '';
}

export class UI {
  constructor(game) {
    this.game = game;
    this.stage = document.getElementById('stage');
    this.hud = document.getElementById('hud');
    this.hudStats = document.getElementById('hud-stats');
    this.hudMore = document.getElementById('hud-more');
    this.hudAlerts = document.getElementById('hud-alerts');
    // The pack, docked bottom right; its tooltip floats free of it.
    this.packDock = document.getElementById('pack-dock');
    this.packTip = document.createElement('div');
    this.packTip.id = 'pack-tip';
    this.packTip.hidden = true;
    document.body.appendChild(this.packTip);
    this.packOpen = false;
    this.packDrawn = '';
    this.worldspace = document.getElementById('worldspace');
    this.murmurs = document.getElementById('murmurs');
    this.modalRoot = document.getElementById('modal-root');
    this.taskbar = document.getElementById('rail');
    this.actions = document.getElementById('actions');
    this.bar = document.getElementById('fight-bar');
    this.offers = [];
    this.touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

    this.held = [];           // moments that arrived while a panel was open
    this.alert = { text: '', tone: '' };

    this.anchors = [];        // { el, q, r } or { el, pos:()=>{x,y} }; see positionAnchors
    this.openPanelName = null;
    this.busy = null;

    this.buildTaskbar();
    this.wireCarousel();
    // The corners open on a pointer; on a touch screen there is no pointer to
    // rest on them, so a tap holds them open and a tap elsewhere lets go.
    this.hud.addEventListener('click', e => (e.target.closest?.('[data-fighters]') ? this.openPanel('fighters') : this.hud.classList.toggle('open')));
    document.getElementById('view').addEventListener('pointerdown', () => {
      this.hud.classList.remove('open');
    });

    this.modalRoot.addEventListener('pointerdown', e => {
      if (e.target === this.modalRoot && !this.sticky) this.closePanel();
    });
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && this.openPanelName) {
        e.handledByPanel = true;      // so the game does not read it as "open the menu"
        if (!this.sticky) this.closePanel();
      }
    }, { signal: game.signal });
  }

  get paused() { return !!this.openPanelName; }

  // ------------------------------------------------------------- taskbar

  /**
   * The menu buttons: a glyph each. A button keeps its name beside it until you
   * have opened it once — after that you know what it is, and it stops saying.
   */
  buildTaskbar() {
    this.taskbar.innerHTML = '';
    const opened = this.seen();

    this.eyeButton = document.createElement('button');
    this.eyeButton.className = 'eye';
    this.eyeButton.title = 'What you know of the land (E)';
    this.eyeButton.setAttribute('aria-label', 'What you know of the land');
    this.eyeButton.setAttribute('aria-pressed', 'false');
    this.eyeButton.innerHTML = RAIL_ICONS.eye;
    this.eyeButton.addEventListener('click', () => {
      this.eyeButton.blur();
      // On a small screen the eye is all there is: it opens the mind view and
      // the rest of the buttons together, and a tap anywhere else closes both.
      if (this.compact()) this.setRailOpen(!this.taskbar.classList.contains('open'));
      else this.game.toggleEye();
    });
    this.taskbar.appendChild(this.eyeButton);

    for (const [name, label, key] of TASKS) {
      const b = document.createElement('button');
      b.innerHTML = `${RAIL_ICONS[name]}<span class="lbl">${label}</span>`;
      b.title = `${label} (${key})`;
      b.setAttribute('aria-label', label);
      b.dataset.panel = name;
      b.classList.toggle('new', !opened[name]);
      b.addEventListener('click', () => {
        b.blur();
        if (this.compact()) this.setRailOpen(false);
        this.togglePanel(name);
      });
      this.taskbar.appendChild(b);
    }

    // A tap on the world closes the rail on a small screen, and is spent doing it.
    document.getElementById('view').addEventListener('pointerdown', () => {
      if (this.compact() && this.taskbar.classList.contains('open')) {
        this.setRailOpen(false);
        this.swallowTap = true;
      }
      // On a phone the pack covers the wheel, so a tap on the world puts it away.
      if (this.compact() && this.packOpen) {
        this.togglePack(false);
        this.swallowTap = true;
      }
      this.packTip.hidden = true;
    });
  }

  /** A phone, or anything without room for the whole rail. */
  compact() {
    return matchMedia('(max-width: 620px), (pointer: coarse) and (max-width: 1000px)').matches;
  }

  /** Small screens only: the eye opens the mind view and the buttons together. */
  setRailOpen(open) {
    this.taskbar.classList.toggle('open', open);
    this.game.setEye(open);
  }

  /** True once, if the last tap on the world only closed the rail. */
  takeSwallowedTap() {
    const was = !!this.swallowTap;
    this.swallowTap = false;
    return was;
  }

  /** Which panels you have opened, kept with the game so a reload remembers. */
  seen() {
    const s = this.game.state;
    s.ui ||= {};
    s.ui.opened ||= {};
    return s.ui.opened;
  }

  setEye(on) {
    this.eyeButton.classList.toggle('on', on);
    this.eyeButton.setAttribute('aria-pressed', String(on));
  }

  /** Let a taskbar button glow, so the player notices something new is possible. */
  nudge(panel, on = true) {
    this.taskbar.querySelector(`[data-panel="${panel}"]`)?.classList.toggle('nudge', on);
  }

  // -------------------------------------------------------------- moments

  /**
   * Something happened that is worth knowing: a find, a deed, a level, a goal,
   * a raid. Each kind is said in the quietest form that still says it.
   */
  ping(m) {
    if (this.openPanelName) { this.held.push(m); return; }
    const you = () => this.game.player.pos;

    switch (m.kind) {
      case 'scenic':
        // The place names itself, over the place.
        this.floatText(you, m.title, `place tier-${m.tier}`, 3200);
        chime(['tick', 'copper', 'silver', 'gold'][m.tier]);
        break;
      case 'village':
        this.floatText(you, m.title.replace(/^Arrived at /, ''), 'place', 2800);
        chime('village');
        break;
      case 'trade':
      case 'meditate':
        break;
      case 'summit':
        this.floatText(you, m.title, 'place', 3600);
        chime('gold');
        break;
      case 'first':
        // Something never done before: a little clearer.
        if (m.xp) this.floatText(you, '+ Mind', 'dim', 1500);
        break;
      case 'level':
        // What it opened, in the skill's own words. This is how you hear what you could do next.
        this.murmur(`${skillName(m.skill)} ${m.level}. You can now: ${opened(m.skill, m.level).join(', ')}.`, { tone: 'level', ms: 8200 });
        this.floatText(you, `${skillName(m.skill)} ${m.level}`, 'place', 2800);
        chime('achievement', 0.05);
        break;
      case 'raid':
        chime('raid');
        break;
      case 'victory':
        this.murmur([m.title, m.sub].filter(Boolean).join('. ').replace(/\.\./g, '.'), { tone: 'good', ms: 8000 });
        chime('gold');
        break;
      default:
        this.murmur(m.title, { ms: 5200 });
        chime('village');
    }
  }

  /**
   * A line, bottom left, that comes and goes. The whole of the game's running
   * commentary is these: at most four, plain text, no box.
   */
  murmur(text, { tone = '', ms = 3600 } = {}) {
    if (!text) return;
    // Said again while it is still up: let it linger rather than repeat.
    const same = [...this.murmurs.children].find(el => el.textContent === text && !el.classList.contains('gone'));
    if (same) { same.remove(); }
    const el = document.createElement('div');
    el.className = `murmur ${tone}`;
    el.style.setProperty('--life', `${ms}ms`);
    el.textContent = text;
    this.murmurs.appendChild(el);
    while (this.murmurs.children.length > 4) this.murmurs.firstChild.remove();
    setTimeout(() => el.remove(), ms);
  }

  /**
   * What is coming, or here: a line under the moon. `tone` is 'omens' or 'raid';
   * a raid also darkens the edges of the screen, which says "night, and not a
   * safe one" without a word.
   */
  setAlert(text, tone = '') {
    if (this.alert.text === text && this.alert.tone === tone) return;
    this.alert = { text: text || '', tone };
    this.stage.classList.toggle('raid-night', tone === 'raid');
    this.updateHud();
  }

  notify(message, ms = 3600, tone = '') {
    // With a panel open the murmurs are behind it, so the panel says it itself.
    const status = this.currentPanel?.status;
    if (status) {
      status.textContent = message;
      status.className = `modal-status on ${tone}`;
      clearTimeout(this.statusTimer);
      this.statusTimer = setTimeout(() => { status.className = 'modal-status'; }, Math.max(ms, 3200));
      return;
    }
    this.murmur(message, { tone, ms: Math.max(ms, 3600) });
  }

  // ------------------------------------------------------------------ HUD

  /**
   * The top-left corner: health, energy, the moon. Bars, not numbers. A bar
   * says more only when it has to — it pulses when it runs low — and the
   * numbers, gold, dice and skills are all there the moment you point at it.
   */
  updateHud() {
    const s = this.game.state;
    ensureTurnState(s);
    const hpMax = maxHp(s);
    const eMax = maxEnergy(s);
    const dInfo = dayOf(s);
    const moon = moonOf(s);
    const night = dInfo.isNight;
    const pct = (v, m) => Math.max(0, Math.min(100, Math.round((v / m) * 100)));
    const food = foodValue(s);
    const hurt = s.hp <= hpMax * 0.4;
    // Up past midnight: a share of max energy is gone until dusk, shown struck off the bar.
    const fatigue = FATIGUE[fatigueOf(s)];
    const tired = !!fatigue;
    const eFull = restedMaxEnergy(s);
    const lostPct = tired ? Math.round(((eFull - eMax) / eFull) * 100) : 0;
    const hungry = !isFree(s) && s.energy <= eMax * 0.4 && food === 0;
    // A raid that runs on into the morning is still a raid.
    const phase = s.raid?.stage === 'night' ? PHASE_NAMES.raid : moon.phase === 'fair' ? '' : PHASE_NAMES[moon.phase];
    const phaseLabel = night ? `Night ${dInfo.phaseTurn}/${NIGHT_TURNS}` : `Day ${dInfo.phaseTurn}/${DAY_TURNS}`;
    const moveMax = maxMoveDistance(s);

    this.hudStats.innerHTML = `
      <div class="hud-top">
        ${dial(dInfo, night, phaseLabel)}
        <div class="hud-bars">
          <div class="bar-row" title="Health">${hudIcon('heart')}<div class="vital hp${hurt ? ' low' : ''}"><i style="width:${pct(s.hp, hpMax)}%"></i></div></div>
          <div class="bar-row" title="Energy">${hudIcon('energy')}<div class="vital en${hungry ? ' low' : ''}${tired ? ' tired' : ''}"><i style="width:${pct(s.energy, eFull)}%"></i>${lostPct ? `<b class="lost" style="width:${lostPct}%"></b>` : ''}</div></div>
          ${moonPips(moon, s)}
        </div>
      </div>`;
    // What is coming, an errand, who is in the room: beside the bars, not under
    // them, so the corner never grows down onto the menus.
    this.hudAlerts.innerHTML = `
      ${this.alert.text ? `<div class="omen ${this.alert.tone}">${escapeHtml(this.alert.text)}</div>` : ''}
      ${fightersLine(s)}${errandLine(s)}${hiredLine(s)}${friendsLine(this.game.mp)}`;

    const stat = (img, value, title) => `<span class="stat" title="${title}">${img}<b>${value}</b></span>`;
    this.hudMore.innerHTML = `
      <div class="stats">
        ${stat(hudIcon('heart'), `${Math.max(0, s.hp)}/${hpMax}`, 'Health')}
        ${stat(hudIcon('energy'), `${Math.floor(s.energy)}/${eMax}`, 'Energy')}
        ${tired ? stat(hudIcon('tired'), `${eMax}/${eFull}`, `${fatigue.name} from staying up: less energy until nightfall`) : ''}
        ${stat(itemIcon('berries'), food, 'Food in your pack')}
        ${stat(itemIcon('gold'), s.gold, 'Gold')}
        ${stat(itemIcon('basket'), `${usedSlots(s)}/${capacity(s)}`, 'Pack slots')}
        ${stat(itemIcon('boots'), moveMax, 'Hexes walked in a turn')}
        ${stat(hudIcon('hand'), ACTIONS_PER_TURN, 'Things done in a turn')}
        ${stat(itemIcon('sword'), `${weaponOf(s).dmg}<small>/${weaponOf(s).open}</small>`, `The damage you do with ${weaponOf(s).id ? `the ${itemName(weaponOf(s).id).toLowerCase()}` : 'your fists'}, and against an enemy who has just missed`)}
        ${armourOf(s) ? stat(itemIcon('hide_armor'), `\u2212${armourOf(s)}`, 'Taken off every hit you take') : ''}
        ${dishToday(s) ? stat(itemIcon('stew'), escapeHtml(dishToday(s).name), "Today's first dish") : ''}
        ${stat(hudIcon('moon'), moon.moon, `Moon ${moon.moon}, day ${moon.day} of ${MOON_DAYS}${phase ? `: ${phase}` : ''}`)}
      </div>
      <div class="skills">${SKILLS.map(skill => {
        const level = levelOf(s, skill);
        const p = level >= MAX_LEVEL ? 100 : Math.round(progress(s, skill) * 100);
        return `<div class="skill"><img src="${skillIcon(skill)}" alt=""><span>${skillName(skill)}</span><b>${level}</b>
          <div class="xp"><i style="width:${p}%"></i></div></div>`;
      }).join('')}</div>
      ${s.free ? '<div class="free">free resources: nothing costs anything</div>' : ''}`;

    this.refreshPack();
  }

  // ---------------------------------------------------------- on the world

  /** A timed action: a thin bar over your head. Resolves when it is done. */
  showProgress(label, ms, at) {
    if (this.busy) return Promise.resolve(false);
    const el = document.createElement('div');
    el.className = 'progress';
    el.setAttribute('aria-label', label);
    el.innerHTML = '<i></i>';
    this.worldspace.appendChild(el);
    const anchor = { el, q: at.q, r: at.r };
    this.anchors.push(anchor);
    this.busy = anchor;

    el.firstChild.style.transition = `width ${ms}ms linear`;
    requestAnimationFrame(() => { el.firstChild.style.width = '100%'; });

    return new Promise(resolve => {
      setTimeout(() => {
        el.remove();
        this.anchors = this.anchors.filter(a => a !== anchor);
        this.busy = null;
        resolve(true);
      }, ms);
    });
  }

  /** A word or number rising off something: "+2 log", the name of a place. */
  floatText(pos, text, cls = '', ms = 1500) {
    const el = document.createElement('div');
    el.className = `float ${cls}`;
    el.style.setProperty('--life', `${ms}ms`);
    el.textContent = text;
    this.worldspace.appendChild(el);
    const anchor = { el, pos };
    this.anchors.push(anchor);
    setTimeout(() => { el.remove(); this.anchors = this.anchors.filter(a => a !== anchor); }, ms);
  }

  // ------------------------------------------------------- context buttons

  /**
   * What this hex offers, as a row of words over the taskbar. Docked rather
   * than floated over the pawn: a column of six above your head covered the
   * ground you were looking at and anything else that had to appear there.
   */
  setContext(offers, at, onPick) {
    this.clearContext();
    if (this.busy || this.openPanelName) return;
    // Playing by right-click: no wheel along the bottom.
    if (this.game.controls?.() === 'rightclick') return;
    this.offers = offers.slice(0, 12);
    this.contextPick = onPick;
    // Keep what you had chosen if it is still on offer; otherwise the first
    // thing that matters, otherwise the first thing.
    const kept = this.offers.findIndex(o => o.id === this.selectedId);
    const important = this.offers.findIndex(o => o.important);
    this.select(kept >= 0 ? kept : Math.max(0, important));
  }

  /**
   * How far the wheel shows to each side of the middle. It wraps, so an offer
   * can show more than once: with two you see B · A · B, never a gap.
   */
  wheelReach() {
    const n = this.offers.length;
    return n < 2 ? 0 : Math.min(3, n - 1);
  }

  /**
   * Lay the wheel out around offer `i`: a slot for every place from -reach to
   * +reach, plus one more each side kept clear, so a spin always has something
   * sliding in from the edge. Then centre the middle slot without animating.
   */
  select(i) {
    const n = this.offers.length;
    this.spinning = null;
    if (!n) return;
    this.selected = ((i % n) + n) % n;
    this.selectedId = this.offers[this.selected].id;
    const reach = this.wheelReach();
    const edge = n > 1 ? reach + 1 : 0;

    const track = document.createElement('div');
    track.className = 'track';
    for (let k = -edge; k <= edge; k++) {
      const offer = this.offers[(((this.selected + k) % n) + n) % n];
      const b = document.createElement('button');
      b.className = `context-button${offer.important ? ' important' : ''}`;
      b.dataset.k = String(k);
      b.innerHTML = `${offer.icon ? `<img class="px" src="${offer.icon}" alt="">` : ''}<span>${escapeHtml(offer.label)}</span>${costTag(offer.cost)}${gainTag(offer)}`;
      b.addEventListener('click', e => {
        e.stopPropagation();
        b.blur();
        if (this.spun) return;          // the end of a swipe, not a tap
        const at = Number(b.dataset.k);
        if (at) this.spin(at);
        this.selectedId = offer.id;     // pressed from the side, it is the one in the middle next time
        this.contextPick?.(offer);
      });
      track.appendChild(b);
    }
    this.actions.replaceChildren(track);
    this.actions.classList.toggle('single', n === 1);
    this.lightWheel(0);
    this.centreOn(0, false);
  }

  /** Light the slot at place `k` as the middle; fade the rest by how far they are from it. */
  lightWheel(k) {
    const reach = this.wheelReach();
    for (const b of this.actions.querySelectorAll('.context-button')) {
      const d = Math.abs(Number(b.dataset.k) - k);
      b.classList.toggle('sel', d === 0);
      b.style.opacity = d === 0 ? '' : d > reach ? '0' : String([1, 0.78, 0.52, 0.3][d] ?? 0.3);
      b.tabIndex = d === 0 ? 0 : -1;
    }
  }

  /** Slide (or set) the track so the slot at place `k` sits in the middle of the bar. */
  centreOn(k, animate = true) {
    const track = this.actions.querySelector('.track');
    const el = track?.querySelector(`[data-k="${k}"]`);
    if (!el) return;
    track.style.transition = animate ? '' : 'none';
    track.style.transform = `translateX(${this.actions.clientWidth / 2 - (el.offsetLeft + el.offsetWidth / 2)}px)`;
    if (!animate) { void track.offsetWidth; track.style.transition = ''; }
  }

  /**
   * Spin the wheel by `step` places. The track slides to the new middle, then
   * is quietly laid out again around it; what you see does not move when it
   * is, so it feels like one endless wheel. False when there is nothing to spin.
   */
  spin(step) {
    const n = this.offers.length;
    if (n < 2 || !step) return false;
    if (this.spinning) this.finishSpin();           // a fast wheel: land the last one first
    const reach = this.wheelReach();
    const k = Math.max(-reach, Math.min(reach, step));
    this.lightWheel(k);
    this.centreOn(k, true);
    const target = this.selected + k;
    this.spinning = { target, timer: setTimeout(() => this.finishSpin(), 200) };
    chime('tick', 0.02);
    return true;
  }

  finishSpin() {
    if (!this.spinning) return;
    clearTimeout(this.spinning.timer);
    const { target } = this.spinning;
    this.spinning = null;
    this.select(target);
  }

  /** Space: do whatever is in the middle. */
  actSelected() {
    this.finishSpin();
    const offer = this.offers[this.selected];
    if (!offer || !this.contextPick) return false;
    this.contextPick(offer);
    return true;
  }

  /**
   * A plain row of buttons in place of the wheel, for when what you can do does
   * not change with where you stand: a fight, choosing where to build.
   * @param list [{ id, icon?, label?, risk?, count?, on?, disabled?, group?, title? } | { id, say }]
   */
  setBar(list, onPress = b => b.run?.()) {
    const sig = list ? JSON.stringify(list) : '';
    this.barPress = onPress;
    this.barList = list || [];
    if (sig === this.barSig) return;
    this.barSig = sig;
    this.bar.hidden = !list?.length;
    this.bar.innerHTML = (list || []).map((b, i) => (b.say != null
      ? `<span class="bar-say">${escapeHtml(b.say)}</span>`
      : `<button type="button" class="bar-button${b.on ? ' on' : ''}${b.group ? ` ${b.group}` : ''}" data-i="${i}" ${b.disabled ? 'disabled' : ''}
          title="${escapeHtml(b.title || b.label || '')}" aria-label="${escapeHtml(b.label || '')}">
          ${b.icon ? `<img class="px" src="${b.icon}" alt="">` : ''}${b.group === 'weapon' ? '' : `<span>${escapeHtml(b.label || '')}</span>`}
          ${b.count ? `<i class="n">${b.count}</i>` : ''}${b.risk ? `<i class="risk">${escapeHtml(b.risk)}</i>` : ''}</button>`)).join('');
    for (const el of this.bar.querySelectorAll('[data-i]')) {
      el.addEventListener('click', e => { e.stopPropagation(); el.blur(); this.barPress?.(this.barList[Number(el.dataset.i)]); });
    }
  }

  /** The screen goes dark, and comes back: a fall, a crossing. */
  blackout() {
    const el = document.createElement('div');
    el.className = 'blackout';
    this.stage.appendChild(el);
    setTimeout(() => el.remove(), 1500);
  }

  clearContext() {
    if (this.spinning) clearTimeout(this.spinning.timer);
    this.spinning = null;
    this.actions.innerHTML = '';
    this.offers = [];
  }

  /**
   * The bar spins under a mouse wheel and a sideways swipe. Wired once: the
   * bar's buttons come and go, the bar itself stays.
   */
  wireCarousel() {
    let wheel = 0;
    let wheelAt = 0;
    this.spinWheel = e => {
      const now = performance.now();
      if (now - wheelAt > 250) wheel = 0;
      wheelAt = now;
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      // A notch of a mouse wheel is one step, however big its delta; a
      // trackpad's trickle adds up to one.
      const NOTCH = 40;
      wheel = Math.abs(delta) >= NOTCH ? delta : wheel + delta;
      if (Math.abs(wheel) < NOTCH) return false;
      const step = Math.sign(wheel);
      wheel = 0;
      return this.spin(step);
    };
    this.actions.addEventListener('wheel', e => {
      e.preventDefault();
      if (!e.ctrlKey) this.spinWheel(e);
    }, { passive: false });

    let drag = null;
    this.actions.addEventListener('pointerdown', e => {
      drag = { x: e.clientX, step: 0 };
      this.spun = false;
    });
    this.actions.addEventListener('pointermove', e => {
      if (!drag) return;
      const STEP = 44;
      const step = Math.trunc((drag.x - e.clientX) / STEP);
      if (step !== drag.step) {
        this.spin(step - drag.step);
        drag.step = step;
        this.spun = true;
      }
    });
    const end = () => { drag = null; setTimeout(() => { this.spun = false; }, 0); };
    this.actions.addEventListener('pointerup', end);
    this.actions.addEventListener('pointercancel', end);
    this.actions.addEventListener('pointerleave', () => { drag = null; });
    window.addEventListener('resize', () => { if (this.offers.length) this.select(this.selected); }, { signal: this.game.signal });
  }

  /**
   * Put everything anchored to the world where its hex or figure is on screen.
   *
   * Two rules keep them readable. They sit a fixed distance above the figure in
   * *world* pixels, so they clear its head at any zoom rather than only at the
   * default one. And no two may overlap: a later one that would land on an
   * earlier one is moved up to sit above it, so the dice from a fight, the
   * "+2 log" from the tree you were felling and the bar for the next swing
   * stack instead of piling into one unreadable smear.
   */
  positionAnchors(camera, map, dpr) {
    const head = (26 * camera.scale) / dpr;
    const placed = [];
    for (const a of this.anchors) {
      let wx, wy;
      if (a.pos) { const p = a.pos(); wx = p.x; wy = p.y; }
      else {
        const h = Math.max(0, map.surfaceAt(a.q, a.r));
        const c = this.game.tileCenter(a.q, a.r, h);
        wx = c.cx; wy = c.cy;
      }
      const p = camera.worldToScreen(wx, wy);
      const rise = a.born ? Math.min(14, (performance.now() - a.born) / 60) : 0;
      const x = p.x / dpr;
      let y = p.y / dpr - head - rise;
      const w = (a.w ||= a.el.offsetWidth || 60);
      const h = (a.h ||= a.el.offsetHeight || 20);
      for (let pass = 0; pass < 4; pass++) {
        const hit = placed.find(b => Math.abs(b.x - x) < (b.w + w) / 2 && y - h < b.y && y > b.y - b.h);
        if (!hit) break;
        y = hit.y - hit.h - 3;
      }
      placed.push({ x, y, w, h });
      a.el.style.left = `${x}px`;
      a.el.style.top = `${y}px`;
    }
  }

  /** A small menu at the pointer: [{ label, run, bad? }]. Any other click closes it. */
  showMenu(x, y, items) {
    document.querySelector('.ctx-menu')?.remove();
    const el = document.createElement('div');
    el.className = 'ctx-menu';
    el.setAttribute('role', 'menu');
    el.innerHTML = items.map((it, i) => `<button type="button" role="menuitem" class="${it.bad ? 'bad' : ''}" data-i="${i}" ${it.disabled ? 'disabled' : ''}${it.title ? ` title="${escapeHtml(it.title)}"` : ''}>${escapeHtml(it.label)}${costTag(it.cost)}${it.disabled && it.title ? `<span class="why">${escapeHtml(it.title)}</span>` : ''}</button>`).join('');
    document.body.appendChild(el);
    const w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = `${Math.min(x, innerWidth - w - 8)}px`;
    el.style.top = `${Math.min(y, innerHeight - h - 8)}px`;
    const close = () => { el.remove(); removeEventListener('pointerdown', away, true); removeEventListener('keydown', esc, true); };
    const away = e => { if (!el.contains(e.target)) close(); };
    const esc = e => { if (e.key === 'Escape') close(); };
    for (const b of el.querySelectorAll('button')) b.addEventListener('click', () => { close(); items[+b.dataset.i].run?.(); });
    setTimeout(() => { addEventListener('pointerdown', away, true); addEventListener('keydown', esc, true); });
    el.querySelector('button:not([disabled])')?.focus();
  }

  // -------------------------------------------------------------- panels

  togglePanel(name) {
    if (name === 'inventory') return this.togglePack();
    if (this.openPanelName === name) this.closePanel();
    else this.openPanel(name);
  }

  // ------------------------------------------------------- village cards

  /**
   * Open what a village sign opens, as a small card beside the sign (or rising
   * from the bottom on a phone). `at` is the sign's place on screen, in CSS px.
   * The market's card opens the pack beside it, which then sells what you click.
   */
  openVillageCard(id, col, at) {
    const def = this.game.villageCards?.[id];
    if (!def) return;
    if (!this.villageCardEl) {
      this.villageCardEl = document.createElement('section');
      this.villageCardEl.id = 'village-card';
      this.villageCardEl.setAttribute('role', 'dialog');
      document.getElementById('stage').appendChild(this.villageCardEl);
    }
    const prev = this.villageCard;
    if (prev?.id === id) return this.closeVillageCard();
    const packWasOpen = prev ? prev.packWasOpen : this.packOpen;
    this.villageCard = { id, col, def, at, packWasOpen };
    // The pack opens beside the market, and goes back as it was when you move on.
    if (def.sells) this.togglePack(true);
    else if (prev?.def.sells && !packWasOpen) this.togglePack(false);
    this.refreshVillageCard(true);
  }

  refreshVillageCard(place = false) {
    const card = this.villageCard;
    if (!card) return;
    const el = this.villageCardEl;
    el.innerHTML = `<header><h3>${escapeHtml(card.def.title(this.game, card.col))}</h3>
        <button type="button" class="close" aria-label="Close">&times;</button></header>
      <div class="card-body">${card.def.render(this.game, card.col)}</div>`;
    el.querySelector('.close').addEventListener('click', () => this.closeVillageCard());
    card.def.bind?.(this.game, el, card.col);
    el.hidden = false;
    this.stage.classList.add('has-card');
    if (place) this.placeVillageCard();
    this.refreshPack(true);
  }

  /** Beside its sign, kept on screen; the CSS takes over on a phone. */
  placeVillageCard() {
    const card = this.villageCard;
    const el = this.villageCardEl;
    if (!card || this.compact()) { el.style.left = el.style.top = ''; return; }
    const r = el.getBoundingClientRect();
    const stage = document.getElementById('stage').getBoundingClientRect();
    let x = card.at.x + 34;
    if (x + r.width > stage.width - 12) x = card.at.x - r.width - 34;
    const y = Math.max(12, Math.min(stage.height - r.height - 90, card.at.y - 20));
    el.style.left = `${Math.round(Math.max(12, x))}px`;
    el.style.top = `${Math.round(y)}px`;
  }

  closeVillageCard() {
    const card = this.villageCard;
    if (!card) return;
    this.villageCard = null;
    this.villageCardEl.hidden = true;
    this.stage.classList.remove('has-card');
    if (card.def.sells && !card.packWasOpen) this.togglePack(false);
    else this.refreshPack(true);
  }

  /** The market's village while its card is open: the pack sells there. */
  get sellingAt() { return this.villageCard?.def.sells ? this.villageCard.col : null; }

  // ---------------------------------------------------------------- pack

  /**
   * Open or close the docked pack. It is not a panel: the game runs on while
   * it is open, and the map still takes your clicks.
   */
  togglePack(open = !this.packOpen) {
    this.packOpen = open;
    this.packDock.hidden = !open;
    this.packTip.hidden = true;
    this.movingFrom = null;
    const button = this.taskbar.querySelector('[data-panel="inventory"]');
    button?.classList.toggle('on', open);
    if (open) {
      this.nudge('inventory', false);
      const opened = this.seen();
      if (!opened.inventory) { opened.inventory = 1; button?.classList.remove('new'); }
    }
    this.refreshPack(true);
  }

  /** Draw the pack again, but only when what is in it has changed (or `force`). */
  refreshPack(force = false) {
    if (!this.packOpen || this.dragging) return;
    const dock = this.game.packDock;
    if (!dock) return;
    const sig = dock.signature(this.game.state, this.game);
    if (!force && sig === this.packDrawn) return;
    this.packDrawn = sig;
    this.packTip.hidden = true;
    this.packDock.innerHTML = dock.render(this.game);
    dock.bind(this.game, this.packDock);
  }

  openPanel(name, props = {}) {
    if (name === 'inventory') return this.togglePack(true);
    if (this.sticky) return;
    const panel = this.game.panels[name];
    if (!panel) return;
    this.openPanelName = name;
    this.modalRoot.innerHTML = '';
    this.clearContext();
    this.nudge(name, false);

    // Opened once, a button no longer needs its name beside it.
    const opened = this.seen();
    if (!opened[name]) {
      opened[name] = 1;
      this.taskbar.querySelector(`[data-panel="${name}"]`)?.classList.remove('new');
    }

    const modal = document.createElement('div');
    modal.className = `modal ${panel.wide ? 'wide' : ''} ${panel.frame ? `frame-${panel.frame}` : ''}`;
    modal.innerHTML = `<header><h2>${panel.title(props, this.game)}</h2>
      ${props.sticky ? '' : '<button class="close" aria-label="Close">&times;</button>'}</header>
      <div class="modal-body"></div>
      <footer class="modal-status" role="status"></footer>`;
    modal.querySelector('.close')?.addEventListener('click', () => this.closePanel());
    this.modalRoot.appendChild(modal);
    this.sticky = !!props.sticky;

    this.currentPanel = { name, panel, props, body: modal.querySelector('.modal-body'), status: modal.querySelector('.modal-status') };
    this.refreshPanel();
  }

  refreshPanel() {
    this.refreshVillageCard();
    if (!this.currentPanel) return;
    const { panel, props, body } = this.currentPanel;
    const scroll = body.scrollTop;
    body.innerHTML = panel.render(this.game, props);
    panel.bind?.(this.game, body, props);
    body.scrollTop = scroll;
    this.updateHud();
  }

  closePanel() {
    this.modalRoot.innerHTML = '';
    this.openPanelName = null;
    this.currentPanel = null;
    this.sticky = false;
    this.game.onPanelClosed?.();
    // What happened while the panel was up, said now that it can be seen.
    const held = this.held;
    this.held = [];
    for (const m of held) this.ping(m);
  }
}

const TASKS = [
  ['inventory', 'Pack', 'I'],
  ['crafting', 'Craft', 'C'],
  ['build', 'Build', 'B'],
  ['skills', 'Skills', 'K'],
  ['journal', "What I've seen", 'J'],
  ['menu', 'Game', 'Esc'],
];

const PHASE_NAMES = { fair: 'fair days', omens: 'omens', raid: 'raid night' };

const hudIcon = name => `<img class="px" src="icons/hud/${name}.svg" alt="">`;
const itemIcon = name => `<img class="px" src="icons/${name}.svg" alt="">`;

/** The day's colour at turn `i` of 12: pale morning blue to gold; the night, dark to moonlight. */
function turnColour(i, n, night) {
  const t = n > 1 ? i / (n - 1) : 0;
  const [a, b] = night ? [[58, 68, 102], [238, 241, 255]] : [[221, 233, 247], [242, 179, 61]];
  const c = a.map((v, k) => Math.round(v + (b[k] - v) * t));
  return `rgb(${c.join(',')})`;
}

/**
 * The clock: the sun (or the moon) with a ring of twelve beads round it, one
 * for each turn of the day (or night), lit as the turns go by.
 */
function dial(dInfo, night, label) {
  const n = night ? NIGHT_TURNS : DAY_TURNS;
  const now = Math.max(1, Math.min(n, dInfo.phaseTurn));
  const beads = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const x = 50 + Math.cos(a) * 42;
    const y = 50 + Math.sin(a) * 42;
    const state = i + 1 < now ? 'past' : i + 1 === now ? 'now' : 'ahead';
    return `<i class="bead ${state}" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;--c:${turnColour(i, n, night)}"></i>`;
  }).join('');
  return `<div class="dial${night ? ' night' : ''}" title="${label}" role="img" aria-label="${label}">${beads}${hudIcon(night ? 'moon' : 'sun')}</div>`;
}

/** The moon's days as beads: the nights with a thief in them ringed in amber, the last one red when the raid is coming. */
function moonPips(moon, s) {
  const raid = s.raid?.stage === 'night' || moon.phase === 'raid';
  return `<div class="moon-pips" title="Day ${moon.day} of ${MOON_DAYS} of the moon">${Array.from({ length: MOON_DAYS }, (_, i) => {
    const d = i + 1;
    const last = d === MOON_DAYS;
    const cls = [d < moon.day ? 'past' : d === moon.day ? 'now' : 'ahead', last ? 'last' : TUNING.banditNights[i] && !s.won ? 'thieves' : '',
      last && moon.phase === 'omens' ? 'omens' : '', last && raid ? 'raid' : ''].filter(Boolean).join(' ');
    return `<i class="${cls}"></i>`;
  }).join('')}</div>`;
}

/** What a thing gives you, beside the action that gives it. */
function gainTag({ gain, of }) {
  return gain ? `<span class="coin gain"><b>+${gain}</b><img class="px" src="icons/hud/${of}.svg" alt="${of}"></span>` : '';
}

/** A price as a coin and its number, beside an action that costs something. */
function costTag(cost) {
  return cost ? `<span class="coin"><img class="px" src="icons/gold.svg" alt="gold"><b>${cost}</b></span>` : '';
}

/** The errand a master sent you on, and how long you have left: "Ashford: (log) 4 ✓ · tomorrow, around midday". */
function errandLine(s) {
  const e = s.jobs?.errand;
  if (!e) return '';
  const left = Math.max(0, e.due - Math.floor(s.turn || 0));
  const ready = !errandShort(s).length;
  const goods = Object.entries(e.bring).map(([id, n]) =>
    `<img class="px" src="${ITEMS[id]?.icon}" alt="${escapeHtml(itemName(id))}" title="${escapeHtml(itemName(id))}">${n}`).join(' ');
  return `<div class="omen errand${left <= 6 ? ' late' : ''}">${escapeHtml(e.name)}: ${goods}${ready ? ' &check;' : ''} &middot; ${escapeHtml(dueText(s, e.due))}</div>`;
}


/** Who came to help, and how long they have left. Tap it to tell them something. */
function fightersLine(s) {
  const who = fighters(s);
  if (!who.length) return '';
  const left = hoursLeft(s, who);
  return `<button type="button" class="omen fighters-line${left <= 6 ? ' late' : ''}" data-fighters title="Fighters. Tap to give them orders, or to keep them longer.">${hudIcon('fighter')}<span><b>${who.length}</b> ${who.length === 1 ? 'fighter' : 'fighters'}, ${who.some(u => u.until - Math.floor(s.turn || 0) > left + 1) ? `first one leaves in ${timeWords(left)}` : `${timeWords(left)} left`}</span></button>`;
}

/** Something hired by the day, and when it has to be back. */
function hiredLine(s) {
  return (s.hired || []).map(h => `<div class="omen errand${h.due - Math.floor(s.turn || 0) <= 6 ? ' late' : ''}">${escapeHtml(h.name)}: <img class="px" src="${ITEMS[h.id]?.icon}" alt="${escapeHtml(itemName(h.id))}"> back ${escapeHtml(dueText(s, h.due))}</div>`).join('');
}

/** The rail's buttons, in the game's own pixel art: the pack, the hammer, the cabin. */
const railIcon = src => `<img class="px" src="${src}" alt="">`;
const RAIL_ICONS = {
  eye: railIcon('icons/hud/eye.svg'),
  inventory: railIcon('icons/leather_pack.svg'),
  crafting: railIcon('icons/hammer.svg'),
  build: railIcon('icons/cabin.svg'),
  skills: railIcon('icons/insight.svg'),
  journal: railIcon('icons/journal.svg'),
  menu: railIcon('icons/hud/cog.svg'),
};

export const icon = (item, size = 24) =>
  `<img class="icon" src="${item?.icon || 'icons/stone.svg'}" alt="" width="${size}" height="${size}">`;

export const escapeHtml = s => String(s).replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const skillDots = (state, skill) => {
  const level = levelOf(state, skill);
  return Array.from({ length: MAX_LEVEL }, (_, i) =>
    `<i class="pip${i < level ? ' on' : ''}"></i>`).join('');
};
