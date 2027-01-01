// scene.js
// What stands on the land: everything between the ground and the sky, as the
// renderer wants it, { q, r, draw }. The things that stay put are gathered once
// (features) and again when something is built or burns; what moves is asked for
// every frame.

import { BRIDGE_SHEET, bridgeFrame } from '../world/tileset.js';
import { tileCenter, neighbors, distance, GEOM } from '../world/hexgrid.js';
import { drawStructure, drawPlace, drawVillage, drawCamp, drawBridgeDeck, drawLadder, drawLadderTop, drawCrossing, drawBrokenBridge, hpBar } from '../render/structures.js';
import { drawCampfire } from '../render/resources.js';
import { drawCrop, drawWeeds, drawCrow } from '../render/farm_art.js';
import { drawWork, underLight } from '../render/works.js';
import { drawWall } from '../render/walls.js';
import { wallArms } from '../world/walls.js';
import { drawUnit, drawDog, dogPos } from '../render/units.js';
import { drawLootPile } from '../render/loot.js';
import { fuelLeft } from '../game/fires.js';
import { isRaided } from '../game/economy.js';
import { isKnown } from '../game/discovery.js';
import { TURNS_PER_DAY, dayOf } from '../game/state.js';
import { ensureDog } from '../game/dog.js';

const now = () => performance.now() / 1000;

/** `g` is the running game (main.js): map, state, player, res, fx, hover, village, movers. */
export function buildFeatures(g) {
  const { map, state, fx } = g;
  const out = [];
  const add = (q, r, draw, extra) => out.push({ q, r, draw, ...extra });
  const hot = col => !g.placing && g.hover?.q === col.q && g.hover?.r === col.r;

  const spawn = map.get(map.spawn.q, map.spawn.r);
  if (spawn && !spawn.feature) add(spawn.q, spawn.r, (ctx, cx, cy) => drawCampfire(ctx, Math.round(cx) - 5, Math.round(cy) + 3, fx.hover?.kind === 'campfire'));

  for (const col of map) {
    const f = col.feature;
    if (!f) continue;
    const at = draw => add(col.q, col.r, (ctx, cx, cy) => draw(ctx, Math.round(cx), Math.round(cy)));
    switch (f.type) {
      case 'village':
        at((ctx, x, y) => {
          // Walked into: the small sprite gives way as the close-up comes in.
          const a = g.village?.col === col ? 1 - g.village.fade : 1;
          if (a <= 0) return;
          ctx.save();
          ctx.globalAlpha = a;
          drawVillage(ctx, x, y, now(), f.kind, { raided: isRaided(state, col.q, col.r) });
          ctx.restore();
        });
        break;
      case 'camp': at((ctx, x, y) => drawCamp(ctx, x, y, now(), f)); break;
      case 'crossing': at((ctx, x, y) => drawCrossing(ctx, x, y, col.q, col.r, now())); break;
      case 'place':
        at((ctx, x, y) => underLight(g.res, col.h, () => drawPlace(ctx, x, y, f.place, now(), !!f.done)));
        if (f.span && !f.done) f.span.tiles.forEach((s, i, all) => {
          const { cx, cy } = tileCenter(s.q, s.r, f.span.h);
          const drop = Math.max(0, f.span.h - Math.max(0, map.heightAt(s.q, s.r))) * GEOM.wallHeight;
          add(s.q, s.r, ctx => underLight(g.res, f.span.h, () => drawBrokenBridge(ctx, f.span.edge, Math.round(cx), Math.round(cy), drop, { near: i === 0, far: i === all.length - 1 }, now())));
        });
        break;
      case 'ore':
        if (f.known && f.remaining > 0) at((ctx, x, y) => underLight(g.res, col.h, () => drawVein(ctx, x, y, fx.hover?.kind === 'ore' && fx.hover.q === col.q && fx.hover.r === col.r)));
        break;
      case 'field':
        at((ctx, x, y) => underLight(g.res, col.h, () => {
          if (f.crop) drawCrop(ctx, x, y, f.crop, f.stage || 0, now());
          if (f.crop && !f.ripe && (f.weeded || 0) < 2 && f.weededOn !== dayOf(state).day) drawWeeds(ctx, x, y);
          if (f.crop && (f.taken || 0) > 0 && !dayOf(state).isNight) drawCrow(ctx, x - 5, y + 1, now());
          if (f.hp < f.maxHp) hpBar(ctx, x, y - 8, f.hp / f.maxHp, '#d9b45b');
        }));
        break;
      case 'structure':
        if (f.item === 'ladder') break;             // drawn below, against the face it climbs
        if (f.item === 'campfire') {
          at((ctx, x, y) => {
            drawCampfire(ctx, x - 5, y + 3, hot(col), !f.cold, now());
            if (f.hp < f.maxHp) hpBar(ctx, x - 5, y - 6, f.hp / f.maxHp);
          });
          break;
        }
        if (f.wall) {
          const shape = wallArms(map, col);
          at((ctx, x, y) => { drawWall(ctx, x, y, f.item, shape, { lime: f.lime }); if (f.hp < f.maxHp) hpBar(ctx, x, y - 20, f.hp / f.maxHp, '#d9b45b'); });
          break;
        }
        at((ctx, x, y) => drawStructure(ctx, x, y, f.item, now(), f, {
          // A hearth's woodpile is the wood it has left; a coop's hens are its hens.
          ...(['hearth', 'brick_furnace'].includes(f.item) ? { logs: Math.ceil(fuelLeft(state, col) / (2 * TURNS_PER_DAY)) } : {}),
          ...(f.item === 'coop' ? { hens: f.hens ?? 2 } : {}),
          ...(f.item === 'cart_set' ? { full: f.stash.some(Boolean) } : {}),
        }));
        break;
      default:
    }
  }

  const deck = g.res.images[BRIDGE_SHEET];
  const centre = c => { const p = tileCenter(c.q, c.r, Math.max(0, map.heightAt(c.q, c.r))); return { x: Math.round(p.cx), y: Math.round(p.cy) }; };
  for (const s of map.structures) {
    if (s.type === 'ladder') {
      const edge = neighbors(s.from.q, s.from.r).findIndex(n => n.q === s.to.q && n.r === s.to.r);
      if (edge < 0) continue;
      // Towards us, the ladder stands on the foot hex; away, only its top shows over the lip.
      if (edge === 0 || edge === 1 || edge === 5) {
        add(s.from.q, s.from.r, ctx => drawLadder(ctx, centre(s.from), edge, Math.max(0, map.heightAt(s.to.q, s.to.r) - map.heightAt(s.from.q, s.from.r)) * GEOM.wallHeight));
      } else add(s.to.q, s.to.r, ctx => drawLadderTop(ctx, centre(s.to), (edge + 3) % 6));
    }
    if (s.type === 'bridge') {
      for (const t of s.tiles) {
        const at = map.bridgeAt(t.q, t.r);
        if (!at) continue;
        const { cx, cy } = tileCenter(t.q, t.r, at.h);
        const drop = Math.max(0, at.h - Math.max(0, map.heightAt(t.q, t.r))) * GEOM.wallHeight;
        add(t.q, t.r, ctx => drawBridgeDeck(ctx, deck, bridgeFrame(s.edge ?? 0), { x: cx, y: cy }, drop, now()), { h: at.h });
      }
    }
  }
  return out;
}

function drawVein(ctx, x, y, hot = false) {
  if (hot) {
    ctx.save();
    ctx.strokeStyle = '#fff5cf';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(x, y - 1, 11, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  drawWork(ctx, 'vein', x, y);
}

/** Raiders, militia and beasts still standing. A beast is seen where you know the ground, or are near it. */
export const livingUnits = g => [...(g.state.units || []), ...(g.state.animals || [])].filter(u => u.hp > 0);
const inSight = (g, u) => u.faction === 'raider' || u.faction === 'ally' || u.engaged || isKnown(g.state, u.q, u.r) || distance(u.q, u.r, g.player.q, g.player.r) <= 5;

export function unitEntities(g) {
  const at = performance.now();
  const out = [];
  for (const u of livingUnits(g)) {
    if (!inSight(g, u)) continue;
    const h = g.movers.hexOf(u);
    // A blow leans into it, there and back.
    const s = at - (u.swungAt || -1e9);
    const lean = s < 200 ? Math.round(Math.sin((s / 200) * Math.PI) * 4) * (u.facing || 1) : 0;
    out.push({ q: h.q, r: h.r, draw: ctx => { if (lean) { ctx.save(); ctx.translate(lean, 0); } drawUnit(ctx, g.map, u, at); if (lean) ctx.restore(); } });
  }
  // The fallen, going down.
  for (const f of g.fallen) {
    const t = (at - f.at) / 420;
    if (t >= 1) continue;
    out.push({ q: f.unit.q, r: f.unit.r, draw: ctx => { ctx.save(); ctx.globalAlpha = 1 - t; ctx.translate(0, Math.round(t * 5)); drawUnit(ctx, g.map, { ...f.unit, hp: f.unit.maxHp, engaged: false, leg: null }, at, true); ctx.restore(); } });
  }
  return out;
}

/** Everyone again, faintly, through whatever stands in front of them. */
export function drawGhosts(ctx, g) {
  const at = performance.now();
  ctx.save();
  ctx.globalAlpha = 0.38;
  for (const u of livingUnits(g)) if (inSight(g, u)) drawUnit(ctx, g.map, u, at, true);
  if (g.state.dog && ensureDog(g.map, g.state, g.player)) { const p = dogPos(g.map, g.state.dog); drawDog(ctx, p.x, p.y, dogOpts(g, g.state.dog)); }
  if (!g.village || g.village.fade <= 0.5) g.player.draw(ctx, true);
  ctx.restore();
}

const dogOpts = (g, d) => ({
  facing: d.facing, t: g.state.time, stance: d.stance, wag: d.wag,
  moving: !!d.leg || !!d.pacing, legT: d.leg ? d.leg.t : g.state.time * 1.6,
  attacking: g.state.time - (d.attackAt ?? -10) < 0.28,
});

export function dogEntity(g) {
  const d = ensureDog(g.map, g.state, g.player);
  if (!d) return [];
  const p = dogPos(g.map, d);
  return [{ q: d.q, r: d.r, draw: ctx => drawDog(ctx, p.x, p.y, dogOpts(g, d)) }];
}

export const lootEntities = g => (g.state.drops || []).filter(d => g.inView(d.q, d.r)).map(d => {
  const { cx, cy } = tileCenter(d.q, d.r, Math.max(0, g.map.surfaceAt(d.q, d.r)));
  return { q: d.q, r: d.r, draw: ctx => drawLootPile(ctx, cx, cy, now(), g.hover?.q === d.q && g.hover?.r === d.r) };
});

/** Stones and arrows in the air. `g.shots`: { from, to, at, stone?|arrow? }. */
export function drawShots(ctx, g) {
  const at = performance.now();
  for (const s of g.shots) {
    const t = (at - s.at) / 230;
    if (t < 0 || t >= 1) continue;
    const a = tileCenter(s.from.q, s.from.r, Math.max(0, g.map.surfaceAt(s.from.q, s.from.r)));
    const b = tileCenter(s.to.q, s.to.r, Math.max(0, g.map.surfaceAt(s.to.q, s.to.r)));
    const x = a.cx + (b.cx - a.cx) * t;
    const y = a.cy - 9 + (b.cy - a.cy) * t - Math.sin(t * Math.PI) * (s.arrow ? 5 : 11);
    if (s.arrow) {
      const l = Math.hypot(b.cx - a.cx, b.cy - a.cy) || 1;
      ctx.strokeStyle = '#1b1420'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - (b.cx - a.cx) / l * 7, y - (b.cy - a.cy) / l * 7); ctx.stroke();
      ctx.strokeStyle = '#d9b07a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - (b.cx - a.cx) / l * 6, y - (b.cy - a.cy) / l * 6); ctx.stroke();
    } else {
      ctx.fillStyle = '#1b1420'; ctx.fillRect(Math.round(x) - 2, Math.round(y) - 2, 4, 4);
      ctx.fillStyle = '#b8b3c4'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
    }
  }
  g.shots = g.shots.filter(s => at - s.at < 260);
  g.fallen = g.fallen.filter(f => at - f.at < 450);
}
