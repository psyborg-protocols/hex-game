// fight_view.js
// A fight, as you see it.
//
// Red ground is where a blow is about to land. Under your own feet and round
// you, each hex you could step to says what it would cost to be standing there
// when it does. Over each of them within reach, what you would do to it. That
// is all there is to know, and it is all on the ground: a tap does the thing.
//
// fight.js decides everything; this only draws `intent` and reads options().

import { tileCenter, traceTopFace, distance } from '../world/hexgrid.js';
import { foes, reads } from '../game/fight.js';
import { unitPos } from '../render/units.js';
import { ITEMS, itemName } from '../game/state.js';
import { weaponsCarried, weaponOf } from '../game/gear.js';
import { countItem } from '../game/inventory.js';
import { isDull, KNIFE } from '../game/ways.js';
import { KINDS } from '../game/raiders.js';

const RED = [222, 62, 74], AMBER = [240, 176, 74], PALE = [236, 230, 210], GREEN = [146, 206, 120];
const rgba = (c, a) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
const topOf = (map, q, r) => tileCenter(q, r, Math.max(0, map.surfaceAt(q, r)));

function face(ctx, map, c, fill, stroke, dash = null) {
  const { cx, cy } = topOf(map, c.q, c.r);
  traceTopFace(ctx, cx, cy);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.save(); if (dash) ctx.setLineDash(dash); ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); ctx.restore(); }
}

/** What each of them is about to do, on the ground. Drawn at world scale. */
export function drawIntents(ctx, g) {
  const { map, state } = g;
  const t = performance.now();
  const beat = 0.5 + 0.5 * Math.sin(t / 190);
  // Every hex something lands on, once, however many blows are aimed at it.
  const cells = new Map();
  for (const u of foes(state)) {
    const i = u.intent;
    if (!i || !i.dmg || !reads(state, u)) continue;
    for (const c of i.cells) {
      const k = `${c.q},${c.r}`;
      const was = cells.get(k);
      cells.set(k, { q: c.q, r: c.r, heavy: was?.heavy || !!i.heavy, sure: was?.sure || i.kind !== 'cover', n: (was?.n || 0) + 1 });
    }
  }
  for (const c of cells.values()) {
    if (!map.get(c.q, c.r)) continue;
    const a = c.sure ? 0.30 + beat * 0.16 + (c.heavy ? 0.12 : 0) : 0.14;
    face(ctx, map, c, rgba(RED, a), rgba(RED, c.sure ? 0.95 : 0.5), c.sure ? null : [2, 2]);
  }
  // From whom: a line along the ground, so three red hexes and three raiders sort themselves out.
  for (const u of foes(state)) {
    const i = u.intent;
    if (!i || !reads(state, u)) continue;
    const from = unitPos(map, u);
    const far = i.dmg ? i.cells[i.cells.length - 1] : i.path?.[0];
    if (!far || u.leg) continue;
    const { cx, cy } = topOf(map, far.q, far.r);
    ctx.save();
    ctx.setLineDash(i.dmg ? [2, 1] : [1, 3]);
    ctx.lineDashOffset = -(t / 90) % 6;
    ctx.strokeStyle = i.dmg ? rgba(RED, 0.9) : rgba(PALE, 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(Math.round(from.x), Math.round(from.y) - 3);
    ctx.lineTo(Math.round(cx), Math.round(cy) - (i.kind === 'throw' ? 2 : 1));
    ctx.stroke();
    ctx.restore();
  }
  if (g.acting) return;
  // Where you could step, lightly: only the ones nothing is about to hit.
  for (const o of g.options) {
    if (o.do !== 'step' || cells.has(`${o.q},${o.r}`)) continue;
    face(ctx, map, o, null, rgba(o.risk === 0 ? GREEN : o.risk < 0 ? AMBER : RED, 0.55));
  }
}

// ------------------------------------------------------------- the numbers

/** A number on a dark disc, crisp at any zoom. */
function badge(ctx, x, y, text, colour, size, ring = null) {
  ctx.font = `700 ${Math.round(size)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = Math.max(size * 1.25, ctx.measureText(text).width + size * 0.6);
  const h = size * 1.25;
  ctx.fillStyle = 'rgba(16, 12, 18, 0.82)';
  ctx.beginPath();
  const r = h / 2;
  ctx.moveTo(x - w / 2 + r, y - r);
  ctx.arcTo(x + w / 2, y - r, x + w / 2, y + r, r);
  ctx.arcTo(x + w / 2, y + r, x - w / 2, y + r, r);
  ctx.arcTo(x - w / 2, y + r, x - w / 2, y - r, r);
  ctx.arcTo(x - w / 2, y - r, x + w / 2, y - r, r);
  ctx.closePath();
  ctx.fill();
  if (ring) { ctx.strokeStyle = ring; ctx.lineWidth = Math.max(1, size / 9); ctx.stroke(); }
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y + size * 0.05);
}

/** What a step costs, what a blow does, who is open and who you cannot read. Drawn at screen scale. */
export function drawForecast(ctx, cam, g) {
  const { map, state, player } = g;
  // A finger-sized number on a phone, never a giant one on a desk.
  const px = g.pixel;
  const size = Math.max(11 * px, Math.min(15 * px, cam.scale * 4.4));
  const on = (q, r, lift = 0) => { const c = topOf(map, q, r); return cam.worldToScreen(c.cx, c.cy - lift); };
  ctx.save();

  for (const u of foes(state)) {
    const p0 = unitPos(map, u);
    const tall = { warlord: 31, brute: 29, bear: 30, deer: 34, boar: 22, wild_dog: 22 }[u.kind] || 27;
    const p = cam.worldToScreen(p0.x, p0.y - tall);
    const strike = !g.acting && g.options.find(o => o.id === u.id && o.do === (g.aim === 'throw' ? 'throw' : 'strike'))
      || !g.acting && g.options.find(o => o.id === u.id && (o.do === 'shoot' || o.do === 'throw'));
    if (strike) badge(ctx, p.x, p.y, strike.kills ? `${strike.dmg} \u2020` : String(strike.dmg), strike.kills ? '#ffe7a8' : '#f0e6d2', size, strike.kills ? '#e8bc52' : 'rgba(217, 180, 91, 0.7)');
    const word = u.open || u.intent?.dazed ? 'open' : !reads(state, u) && u.intent && !['move', 'circle'].includes(u.intent.kind) ? '?' : u.intent?.kind === 'call' ? '!' : null;
    if (word) badge(ctx, p.x, p.y - (strike ? size * 1.45 : 0), word, word === 'open' ? '#a9e08a' : '#f0b04a', size * 0.92);
  }
  if (!g.acting) {
    for (const o of g.options) {
      if (o.do !== 'step' || o.risk === 0) continue;
      const p = on(o.q, o.r, -3);
      badge(ctx, p.x, p.y, o.risk < 0 ? '?' : `\u2212${o.risk}`, o.risk < 0 ? '#f0b04a' : '#ff9aa2', size * 0.92);
    }
    // Under your own feet: what standing still would cost.
    const stay = g.options.find(o => o.do === 'wait');
    if (stay && stay.risk) {
      const p = cam.worldToScreen(player.pos.x, player.pos.y + 7);
      badge(ctx, p.x, p.y, stay.risk < 0 ? '?' : `\u2212${stay.risk}`, stay.risk < 0 ? '#f0b04a' : '#ff6b76', size, 'rgba(222, 62, 74, 0.8)');
    }
  }
  ctx.restore();
}

// --------------------------------------------------------------- the bar

const WEAPON_WORDS = {
  bone_knife: 'Deadly right after a miss', stone_axe: 'Hits hard, but it can break', stone_hammer: 'Staggers them', iron_hammer: 'Staggers them, and hits hard', iron_axe: 'Hits hardest',
  pickaxe: 'Goes through armour', staff: 'Pushes them back', spear: 'Reaches 2 hexes', bow: 'Shoots 2 to 4 hexes', yew_bow: 'Shoots 2 to 6 hexes', sword: 'Hits back when you guard',
};

/** The row along the bottom in a fight: your weapons, then what you can do that is not a tap on the ground. */
export function fightBar(sim, options, aim) {
  const { state } = sim;
  const out = [];
  const hand = weaponOf(state);
  const all = weaponsCarried(state);
  if (all.length > 1 || (all.length && !hand.id)) {
    for (const id of all) out.push({ id: `w:${id}`, group: 'weapon', weapon: id, icon: ITEMS[id].icon, title: `${itemName(id)}. ${id === KNIFE && isDull(state) ? 'Blunt. Sharpen it with a stone' : WEAPON_WORDS[id] || ''}`, dull: id === KNIFE && isDull(state), label: itemName(id), on: id === hand.id });
  }
  for (const o of options.filter(x => x.do === 'help')) out.push({ id: `help:${o.who}`, act: 'help', who: o.who, icon: 'icons/hud/hand.svg', label: 'Help Them Up', risk: o.risk < 0 ? '?' : o.risk ? `\u2212${o.risk}` : '', title: 'Help your friend back on their feet. It is your move for this round.' });
  const guard = options.find(o => o.do === 'guard');
  const wait = options.find(o => o.do === 'wait');
  const risk = o => (o?.risk < 0 ? '?' : o?.risk ? `\u2212${o.risk}` : '');
  out.push({ id: 'guard', act: 'guard', icon: 'icons/shield.svg', label: 'Guard', risk: risk(guard), title: 'Guard: every hit on you does 1 less. With a shield, the first hit does nothing.' });
  if (countItem(state, 'stone')) {
    const can = options.some(o => o.do === 'throw');
    out.push({ id: 'throw', act: 'throw', icon: 'icons/stone.svg', label: 'Throw', count: countItem(state, 'stone'), on: aim === 'throw', disabled: !can, title: 'Throw a stone at something 2 or 3 hexes away.' });
  }
  out.push({ id: 'wait', act: 'wait', icon: 'icons/hud/hourglass.svg', label: 'Wait', risk: risk(wait), title: 'Stay where you are and do nothing.' });
  return out;
}

/** What a tap on a hex means in a fight: { do, id?, q?, r? }, or { say } when it means nothing. */
export function tapInFight(g, hex) {
  const { state, player, map, options, aim } = g;
  const at = o => o.q === hex.q && o.r === hex.r;
  if (hex.q === player.q && hex.r === player.r) return { do: 'guard' };
  const friend = options.find(o => o.do === 'help' && at(o));
  if (friend) return { do: 'help', who: friend.who };
  const foe = foes(state).find(at);
  if (foe) {
    const mine = options.filter(o => o.id === foe.id);
    const pick = (aim === 'throw' && mine.find(o => o.do === 'throw')) || mine.find(o => o.do === 'strike' || o.do === 'shoot') || mine.find(o => o.do === 'throw');
    if (pick) return { do: pick.do, id: foe.id };
    const w = weaponOf(state);
    if (w.reload && state.reload > 0) return { say: "Your next arrow isn't ready yet." };
    // Out of reach: towards it, one step.
    return stepToward(g, hex) || { say: "You can't reach it from here." };
  }
  const step = options.find(o => o.do === 'step' && at(o));
  if (step) return { do: 'step', q: hex.q, r: hex.r };
  if (distance(hex.q, hex.r, player.q, player.r) === 1) return { say: "You can't step there." };
  return map.get(hex.q, hex.r) ? stepToward(g, hex) || { say: "You can't get there from here." } : null;
}

/** One step the way of a hex further off: of those that get you nearer, the one that costs least. */
function stepToward(g, hex) {
  const { player, options } = g;
  const d0 = distance(hex.q, hex.r, player.q, player.r);
  const steps = options.filter(o => o.do === 'step')
    .map(o => ({ ...o, d: distance(o.q, o.r, hex.q, hex.r), cost: o.risk < 0 ? 2 : o.risk }))
    .filter(o => o.d < d0)
    .sort((a, b) => a.d - b.d || a.cost - b.cost);
  return steps[0] ? { do: 'step', q: steps[0].q, r: steps[0].r } : null;
}

export const foeName = kind => KINDS[kind]?.name || 'Something';
