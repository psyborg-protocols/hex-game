// renderer.js
// The whole world is drawn at 1x into an offscreen buffer and that buffer is
// upscaled once, by a whole number, with smoothing off. Every sprite then lands
// on the same pixel grid by construction and the layout maths stays in integers —
// the approach docs/new_tiles.md recommends over scaling each sprite as it is
// drawn.

import { GEOM, columnBaseY, tileCenter, traceTopFace } from '../world/hexgrid.js';
import { drawColumn } from './columns.js';
import { drawColumnDecor } from './decor.js';
import { pixelScale } from '../core/camera.js';

export class Renderer {
  constructor(canvas, res) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.res = res;

    this.buffer = document.createElement('canvas');
    this.bctx = this.buffer.getContext('2d');

    this.sky = '#171a21';
    this.drawables = [];   // reused every frame to keep the GC quiet
  }

  /** Size the backing store to the element, accounting for device pixel ratio. */
  resize(camera) {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = pixelScale();
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    camera.setViewport(w, h);
    this.buffer.width = camera.viewW;
    this.buffer.height = camera.viewH;
    this.bctx.imageSmoothingEnabled = false;
    this.ctx.imageSmoothingEnabled = false;
  }

  /**
   * @param {WorldMap} map
   * @param {Camera} camera
   * @param {{hover?:{q,r,glow?:boolean}, entities?:Array, overlays?:Array, screenOverlays?:Array, dim?:Function}} opts
   *   hover: the one hex to highlight — outlined, and with `glow` its trees lit up.
   *   entities: { q, r, h, draw(ctx, cx, cy) } — drawn interleaved with the
   *   columns by depth, so a player behind a tall hex is correctly hidden.
   *   dim: (column) => '' | 'dim' | 'dormant' — how to draw that column.
   *   sway: (column) => pixels — a wood being shaken.
   *   props: (ctx, column, mode) — draw what stands on a column, in depth order.
   *   screenOverlays: (ctx, camera) — drawn on the display canvas after the
   *   upscale, for anything that has to stay crisp.
   */
  render(map, camera, opts = {}) {
    const { hover = null, entities = [], overlays = [], screenOverlays = [], dim = null, sway = null, props = null } = opts;
    // At a zoom of one the buffer would only be copied across unchanged, so the
    // frame is drawn straight onto the screen instead.
    const direct = camera.scale === 1 && !camera.shiftX && !camera.shiftY;
    const b = direct ? this.ctx : this.bctx;

    b.fillStyle = this.sky;
    b.fillRect(0, 0, b.canvas.width, b.canvas.height);

    const ox = camera.originX;
    const oy = camera.originY;
    b.save();
    b.translate(-ox, -oy);

    const view = camera.viewBounds(GEOM.frameHeight);
    this.collect(map, view, entities);

    for (const d of this.drawables) {
      if (d.column) {
        const dark = dim ? dim(d.column) : false;
        const push = sway ? sway(d.column) : 0;
        // Every tree is a sprite stood on its tile (render/decor.js), so the
        // tile itself never sways — the trees on it do.
        const col = d.column;
        const hovered = hover && col.q === hover.q && col.r === hover.r;
        drawColumn(b, this.res, col, dark);
        // The outline is part of this column's depth slot, not a screen-wide
        // overlay: it lies on the tile's top face, so whatever stands on or
        // overhangs that face must be painted over it. Drawing it here means
        // the column's own trees (decor, next) and every tree in front of it
        // — which is what overhangs into it — cover the outline naturally.
        // That holds on every hex now that no tile has trees baked into it.
        if (hovered) this.drawHover(b, map, hover);
        // A hovered tree also lights up, so you can see which wood you are on.
        drawColumnDecor(b, this.res, col, dark, push, hovered && hover.glow ? 'glow' : null);
        if (props) props(b, col, dark);
      } else {
        d.entity.draw(b, d.cx, d.cy, this.res);
      }
    }

    for (const o of overlays) o(b, camera);

    b.restore();

    // One upscale of the finished frame.
    if (!direct) {
      this.ctx.drawImage(this.buffer,
        0, 0, this.buffer.width, this.buffer.height,
        -camera.shiftX, -camera.shiftY, this.buffer.width * camera.scale, this.buffer.height * camera.scale);
    }

    // Drawn at full resolution after the upscale: icons and text that would
    // turn to mush if they went through the 1x buffer.
    for (const o of screenOverlays) o(this.ctx, camera);
  }

  /**
   * Gather what is on screen, back to front.
   *
   * Sorting by the column's ground line is what makes the 2.5D read: each tile's
   * wall is meant to be covered by the tile in front of it, and trees overhang
   * the tiles behind. Entities sort by the same key as the column they stand on,
   * one layer later, so they sit on their own tile and behind the next row.
   */
  collect(map, view, entities) {
    const list = this.drawables;
    list.length = 0;

    // A column is drawn from `base - h*wallHeight` (its top face) down to
    // `base + frameHeight` (the foot of its lowest wall), so a tall one reaches
    // far above its own ground line — twenty levels is 160px, near seven rows.
    // The scan has to run that far past the bottom of the view or the mountains
    // get their tops sliced off as they come on screen.
    const reach = Math.ceil((map.peakHeight() * GEOM.wallHeight) / GEOM.stepY) + 1;
    const rLo = Math.floor((view.top - GEOM.frameHeight - GEOM.oddColumnOffsetY) / GEOM.stepY);
    const rHi = Math.ceil(view.bottom / GEOM.stepY) + reach;
    const qLo = Math.floor((view.left - GEOM.frameWidth) / GEOM.stepX) - 1;
    const qHi = Math.ceil(view.right / GEOM.stepX) + 1;

    for (let r = rLo; r <= rHi; r++) {
      for (let q = qLo; q <= qHi; q++) {
        const col = map.get(q, r);
        if (!col) continue;
        const base = columnBaseY(q, r);
        if (base - col.h * GEOM.wallHeight > view.bottom) continue;   // wholly below
        if (base + GEOM.frameHeight < view.top) continue;             // wholly above
        list.push({ y: base, x: q, layer: 0, column: col });
      }
    }

    for (const e of entities) {
      const h = e.h ?? map.surfaceAt(e.q, e.r);
      const { cx, cy } = tileCenter(e.q, e.r, Math.max(0, h));
      list.push({ y: columnBaseY(e.q, e.r), x: e.q, layer: 1, entity: e, cx, cy });
    }

    list.sort((a, b) => (a.y - b.y) || (a.x - b.x) || (a.layer - b.layer));
  }

  drawHover(ctx, map, hover) {
    const h = Math.max(0, map.surfaceAt(hover.q, hover.r));
    const { cx, cy } = tileCenter(hover.q, hover.r, h);
    traceTopFace(ctx, cx, cy);
    ctx.fillStyle = 'rgba(255, 248, 220, 0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 248, 220, 0.75)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}
