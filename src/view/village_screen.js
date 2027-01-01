// village_screen.js
// Walking into a village.
//
// A village that trusts you eases the camera down onto it, in whole steps so
// the land stays crisp, and is drawn again at a finer grain
// (render/village_view.js). Its parts carry wooden signs that open small cards
// (ui/village_cards.js). Esc, the Leave sign, or a tap away from it steps back.

import { drawVillageView, villageParts, DENSITY } from '../render/village_view.js';
import { tileCenter, pointInHex, GEOM } from '../world/hexgrid.js';
import { pixelScale } from '../core/camera.js';
import { jobOf } from '../game/jobs.js';
import { isRaided } from '../game/economy.js';
import { sleepContext } from '../game/sleep.js';
import { sleepLabel } from '../game/offers.js';
import { isNight, isFree } from '../game/state.js';

const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** `g` is the running game; it owns g.village, which is null when you are not in one. */
export function villageScreen(g) {
  const { map, state, player, camera, renderer, canvas, game } = g;
  const stage = document.getElementById('stage');

  /** A zoom that frames the village: a multiple of DENSITY, so its art lands on whole pixels. */
  const zoomFor = () => {
    const k = Math.floor(Math.min(canvas.width * 0.9 / 75, canvas.height * 0.74 / 75));
    return DENSITY * Math.max(3, Math.min(11, k));
  };
  const centre = () => {
    const c = g.village.col;
    const t = tileCenter(c.q, c.r, Math.max(0, map.surfaceAt(c.q, c.r)));
    return { x: t.cx, y: t.cy - 6 };
  };
  const cameraCentre = () => ({ x: camera.x + camera.viewW / 2, y: camera.y + camera.viewH / 2 });

  /** The zoom eases to `to` and the view to `target()`, in-between scales allowed for the length of it. */
  function glide(to, target, ms) {
    g.village.glide = { from: camera.scale, to, c0: cameraCentre(), target, at: performance.now(), ms };
    camera.subpixel = true;
  }

  function enter(col, open = null) {
    if (g.village) return;
    const job = jobOf(col.feature);
    g.village = { col, parts: villageParts(col.feature.kind, job?.name || null), back: camera.scale, follow: g.follow, fade: 0, hover: null, openOnArrive: open };
    g.follow = false;
    game.ui.closePanel();
    game.ui.packTip.hidden = true;
    glide(zoomFor(), centre, 650);
    buildSigns();
    game.refreshContext();
  }

  /** Step back out to the map. `now` skips the glide (going to sleep, say). */
  function leave(now = false) {
    const v = g.village;
    if (!v || v.leaving) return;
    game.ui.closeVillageCard();
    v.signs?.remove();
    v.signs = null;
    v.leaving = true;
    glide(v.back, () => player.pos, now ? 0 : 520);
  }

  /** Each frame: carry the glide on, or hold the view on the village. */
  function step(now) {
    const v = g.village;
    const gl = v.glide;
    if (gl) {
      const p = gl.ms ? Math.min(1, (now - gl.at) / gl.ms) : 1;
      const e = ease(p);
      const c1 = gl.target();
      camera.scale = p >= 1 ? gl.to : gl.from * (gl.to / gl.from) ** e;
      renderer.resize(camera);
      camera.centerOn(gl.c0.x + (c1.x - gl.c0.x) * e, gl.c0.y + (c1.y - gl.c0.y) * e);
      v.fade = v.leaving ? 1 - e : e;
      if (p >= 1) {
        v.glide = null;
        camera.subpixel = false;
        if (v.leaving) {
          g.follow = true;
          g.village = null;
          game.refreshContext();
          return;
        }
      }
    } else {
      const c = centre();
      camera.centerOn(c.x, c.y);
    }
    if (v.signs) placeSigns();
    // Came in to trade: once the view has settled, the stall opens by itself.
    if (v.openOnArrive && !v.glide && v.signs) {
      const id = v.openOnArrive;
      v.openOnArrive = null;
      v.signs.querySelector(`[data-id="${id}"]`)?.click();
    }
  }

  /** The village up close, faded in over the small sprite, drawn after the world's upscale. */
  const layer = now => (ctx, cam) => {
    const v = g.village;
    if (!v || v.fade <= 0) return;
    const c = centre();
    const o = cam.worldToScreen(c.x, c.y + 6);
    ctx.save();
    ctx.globalAlpha = v.fade;
    drawVillageView(ctx, o, cam.scale / DENSITY, v.col.feature.kind, now / 1000, { parts: v.parts, hover: v.hover, raided: isRaided(state, v.col.q, v.col.r) });
    ctx.restore();
  };

  /** The signs: one for each part you can use, and Leave. HTML, so they stay crisp and easy to press. */
  function buildSigns() {
    const v = g.village;
    const box = document.createElement('div');
    box.id = 'village-signs';
    const add = (id, label, part) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `vsign${id === 'leave' ? ' leave' : ''}`;
      b.textContent = label;
      b.dataset.id = id;
      b.addEventListener('pointerenter', () => { v.hover = id; });
      b.addEventListener('pointerleave', () => { if (v.hover === id) v.hover = null; });
      b.addEventListener('click', e => {
        e.stopPropagation();
        if (id === 'leave') return leave();
        const r = b.getBoundingClientRect();
        const s = stage.getBoundingClientRect();
        game.ui.openVillageCard(id, v.col, { x: r.left - s.left + r.width / 2, y: r.top - s.top });
      });
      b._part = part;
      box.appendChild(b);
    };
    for (const p of v.parts) if (p.id && p.label) add(p.id, p.label, p);
    add('leave', 'Leave', { sign: [-30, 30] });
    stage.appendChild(box);
    v.signs = box;
  }

  function placeSigns() {
    const v = g.village;
    const c = centre();
    const d = pixelScale();
    v.signs.classList.toggle('shown', !v.glide && !v.leaving);
    const size = Math.max(0.6, Math.min(1, camera.scale / DENSITY / 6));
    for (const b of v.signs.children) {
      const [ax, ay] = b._part.sign;
      const p = camera.worldToScreen(c.x + ax / DENSITY, c.y + 6 + ay / DENSITY);
      b.style.transform = `translate(${Math.round(p.x / d)}px, ${Math.round(p.y / d)}px) translate(-50%, -100%) scale(${size.toFixed(2)})`;
    }
  }

  /** A click: anywhere off its own hex steps back out; on it, the signs do the work. */
  function click(hex, w) {
    const v = g.village;
    if (v.leaving || v.glide) return;
    const col = v.col;
    const { cx, cy } = tileCenter(col.q, col.r, Math.max(0, map.surfaceAt(col.q, col.r)));
    const onHex = (hex && hex.q === col.q && hex.r === col.r) || pointInHex(w.x, w.y, cx, cy);
    const onRoofs = Math.abs(w.x - cx) <= GEOM.frameWidth / 2 - 2 && w.y < cy && w.y >= cy - GEOM.frameWidth * 0.8;
    if (game.ui.villageCard) game.ui.closeVillageCard();
    else if (!onHex && !onRoofs) leave();
  }

  /** The row, in the village: each part, and the way out. */
  function offers() {
    const v = g.village;
    const col = v.col;
    const job = jobOf(col.feature);
    const open = id => () => {
      const b = v.signs?.querySelector(`[data-id="${id}"]`);
      if (b) b.click(); else game.ui.openVillageCard(id, col, { x: innerWidth / 2, y: innerHeight / 2 });
    };
    const out = [{ id: 'v-market', label: 'Market', icon: 'icons/market_stall.svg', run: open('market'), important: true }];
    if (job) out.push({ id: 'v-work', label: job.name, icon: 'icons/hud/hand.svg', run: open('work') });
    if (v.parts.some(p => p.id === 'inn')) {
      const sc = sleepContext(map, state, player);
      const bed = isNight(state) && !sc.raiders;
      out.push({ id: 'v-inn', label: bed ? sleepLabel(sc) : 'Inn', cost: bed && !isFree(state) ? sc.cost : 0, icon: 'icons/hud/tired.svg', important: bed, run: bed ? () => game.doVillageBed() : open('inn') });
    }
    out.push({ id: 'v-board', label: 'Notice Board', icon: 'icons/journal.svg', run: open('board') });
    out.push({ id: 'v-leave', label: 'Leave', icon: 'icons/hud/eye.svg', run: () => leave() });
    return out;
  }

  /** The screen changed size: frame it again. */
  function resize() {
    if (!g.village || g.village.glide || g.village.leaving) return;
    camera.scale = zoomFor();
    renderer.resize(camera);
  }

  return { enter, leave, step, layer, click, offers, resize };
}
