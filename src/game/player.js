// player.js
// Where the player is, where they are walking, and the hooded traveller who
// stands in for them (render/player_sprite.js): which of the six ways they face,
// what they are doing, and the moods that play over it (eating, a hit, a cheer,
// falling, a night's sleep).

import { tileCenter } from '../world/hexgrid.js';
import { isWater } from '../world/tileset.js';
import { isBridged } from '../world/pathfinding.js';
import { drawPawn, dirToward } from '../render/player_sprite.js';

export { drawPawn };
export const WALK_TILES_PER_SEC = 3.2;

/** How long each mood plays. A fall holds until they get up. */
const EMOTE_SECONDS = { hurt: 0.45, eat: 1.1, cheer: 1.3, wave: 1.2, die: Infinity };
const FALL_SECONDS = 1.4;

const ease = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export class Player {
  constructor(map, at) {
    this.map = map;
    this.q = at.q;
    this.r = at.r;
    this.path = [];        // remaining columns, current tile first
    this.leg = null;       // { from, to, t, duration }
    this.facing = 1;       // +1 right, -1 left (when dir === 'side')
    this.dir = 'side';     // 'side' | 'up' | 'down' (the old four ways; still sent to friends)
    this.dir6 = 's';       // which of the hex grid's six ways the traveller faces
    this.emote = null;     // a mood playing over everything: { kind, start, until }
    this.sleepUntil = -1;  // animTime until which they lie asleep
    this.walkPhase = 0;    // continuous locomotion phase [0, 1) across multi-hex walks
    this.seated = false;   // resting beside the cold campfire at start
    this.animTime = 0;     // accumulated animation clock (seconds)
    this.actionAnim = null;// { kind, start, until }
    this.equipped = null;  // 6-slot snapshot { head, hand, offhand, body, feet, pack, chopTool, mineTool }
    this.onArrive = null;
    this.onStep = null;    // called with (q, r) each time a tile is reached
    this.speedAt = null;   // (from, to) => speed multiplier for that step
  }

  /**
   * Face toward a hex. `dir`/`facing` keep the old four ways; `dir6` is which of
   * the six it lies on screen. On a walk, face a step further down the road than
   * the very next hex, and hold the heading until a turn is clear: a route across
   * hexes zig-zags, and the next hex alone would turn the figure every step.
   */
  faceToward(q, r) {
    if (q === this.q && r === this.r) return;
    if (q === this.q) {
      this.dir = r < this.r ? 'up' : 'down';
    } else {
      this.dir = 'side';
      this.facing = q > this.q ? 1 : -1;
    }
    const ahead = this.path?.length ? this.path[Math.min(1, this.path.length - 1)] : { q, r };
    const a = tileCenter(this.q, this.r, 0);
    const b = tileCenter(ahead.q, ahead.r, 0);
    // Mid-walk, hold the heading (the last step harder); setting off or turning
    // to work at something, face it squarely.
    const stick = this.leg ? (this.path?.length ? 20 : 30) : 0;
    this.dir6 = dirToward(b.cx - a.cx, b.cy - a.cy, this.dir6, stick);
  }

  /** Play a mood over whatever they are doing: 'eat' | 'wave' | 'cheer' | 'hurt' | 'die'. */
  playEmote(kind, durationSec = EMOTE_SECONDS[kind] || 1) {
    this.emote = { kind, start: this.animTime, until: this.animTime + durationSec };
  }

  /** Lie down asleep for a few seconds (a night passes in a moment; this shows it). */
  showSleep(seconds = 3.5) {
    this.emote = null;
    this.sleepUntil = this.animTime + seconds;
  }

  /** On a ladder they face the cliff: the way they go up it, or back toward it going down. */
  get climbDir() {
    const { from, to } = this.leg;
    const a = tileCenter(from.q, from.r, 0);
    const b = tileCenter(to.q, to.r, 0);
    const k = this.map.surfaceAt(to.q, to.r) < this.map.surfaceAt(from.q, from.r) ? -1 : 1;
    return dirToward(k * (b.cx - a.cx), k * (b.cy - a.cy));
  }

  get h() { return Math.max(0, this.map.surfaceAt(this.q, this.r)); }
  get moving() { return !!this.leg; }

  /** Trigger a brief character action animation ('chop' | 'mine' | 'forage' | 'attack' | 'build'). */
  triggerAction(kind, durationSec = 0.55) {
    this.seated = false;
    this.actionAnim = {
      kind,
      start: this.animTime,
      until: this.animTime + durationSec,
    };
  }

  /** Whether the player is currently floating on unbridged water. */
  get onWater() {
    if (!this.map) return false;
    const col = this.map.get(this.q, this.r);
    return !!col && isWater(col.terrain) && !isBridged(this.map, { q: this.q, r: this.r });
  }

  /** Whether the current leg is climbing or descending a ladder cliff. */
  get climbing() {
    if (!this.leg || !this.map) return false;
    const ah = Math.max(0, this.map.surfaceAt(this.leg.from.q, this.leg.from.r));
    const bh = Math.max(0, this.map.surfaceAt(this.leg.to.q, this.leg.to.r));
    return Math.abs(bh - ah) >= 2;
  }

  /** Centre of the tile the player is standing on, ignoring any leg in progress. */
  get restingPos() {
    return tileCenter(this.q, this.r, this.h);
  }

  /**
   * Interpolated screen position with per-tile quadratic easing across every
   * step, hopping only when stepping up/down elevation or climbing ladders.
   */
  get pos() {
    if (!this.leg) {
      const { cx, cy } = this.restingPos;
      return { x: cx, y: cy };
    }
    const { from, to, t } = this.leg;
    const ah = Math.max(0, this.map.surfaceAt(from.q, from.r));
    const bh = Math.max(0, this.map.surfaceAt(to.q, to.r));
    const a = tileCenter(from.q, from.r, ah);
    const b = tileCenter(to.q, to.r, bh);
    const clampedT = Math.min(1, t);
    const e = ease(clampedT);
    const hop = this.climbing
      ? Math.sin(clampedT * Math.PI) * 1
      : (ah !== bh ? Math.sin(clampedT * Math.PI) * 1.5 : 0);
    return {
      x: a.cx + (b.cx - a.cx) * e,
      y: a.cy + (b.cy - a.cy) * e - hop,
    };
  }

  /** Start walking a route. Pass the array findPath returned. */
  follow(path, onArrive = null) {
    this.seated = false;
    if (!path || path.length < 2) {
      this.path = [];
      this.leg = null;
      this.walkPhase = 0;
      if (onArrive) onArrive();
      return;
    }
    this.path = path.slice(1);
    this.onArrive = onArrive;
    this.beginLeg();
  }

  /** One step in a fight: the rules have already put you there, this only shows it. */
  beatStep(from, to) {
    this.seated = false;
    this.path = [];
    this.onArrive = null;
    if (to.q !== from.q) { this.dir = 'side'; this.facing = to.q > from.q ? 1 : -1; } else this.dir = to.r < from.r ? 'up' : 'down';
    const a = tileCenter(from.q, from.r, 0), b = tileCenter(to.q, to.r, 0);
    this.dir6 = dirToward(b.cx - a.cx, b.cy - a.cy, this.dir6, 0);
    this.leg = { from: { q: from.q, r: from.r }, to: { q: to.q, r: to.r }, t: 0, duration: 0.2, beat: true };
  }

  stop() {
    this.path = [];
    this.leg = null;
    this.walkPhase = 0;
    this.onArrive = null;
  }

  beginLeg() {
    const next = this.path.shift();
    if (!next) {
      this.leg = null;
      this.walkPhase = 0;
      const done = this.onArrive;
      this.onArrive = null;
      if (done) done();
      return;
    }
    const from = { q: this.q, r: this.r };
    this.faceToward(next.q, next.r);
    const mult = this.speedAt ? this.speedAt(from, next) : 1;
    this.leg = { from, to: next, t: 0, duration: 1 / (WALK_TILES_PER_SEC * mult) };
  }

  update(dt) {
    this.animTime += dt;
    if (this.actionAnim && this.animTime >= this.actionAnim.until) {
      this.actionAnim = null;
    }
    if (!this.leg) {
      this.walkPhase = 0;
      return;
    }
    this.walkPhase = (this.walkPhase + dt * 2.2) % 1;
    this.leg.t += dt / this.leg.duration;

    // Hand the depth sorter the tile the pawn visually belongs to.
    if (this.leg.t >= 0.5 && !this.leg.beat) {
      this.q = this.leg.to.q;
      this.r = this.leg.to.r;
    }

    if (this.leg.beat) { if (this.leg.t >= 1) this.leg = null; return; }
    if (this.leg.t >= 1) {
      this.q = this.leg.to.q;
      this.r = this.leg.to.r;
      if (this.onStep) this.onStep(this.q, this.r);
      this.beginLeg();
    }
  }

  /**
   * Is the world point (wx, wy) on the figure as drawn right now? The pawn is
   * drawn into a small canvas of its own and the pixel is read back, so the
   * test fits every pose: a click a pixel past the hood goes to whatever is
   * behind it, and a click on the hood counts even where it overhangs the hex
   * behind. `slop` forgives a pixel or two; the ground shadow does not count.
   */
  hitTest(wx, wy, slop = 1) {
    if (typeof document === 'undefined') return false;
    const W = 48, H = 56, ox = 24, oy = 40;
    const { x, y } = this.pos;
    const bx = Math.round(x), by = Math.round(y);
    const px = Math.round(wx) - bx + ox, py = Math.round(wy) - by + oy;
    if (px < slop || py < slop || px >= W - slop || py >= H - slop) return false;
    this.hitCanvas ||= Object.assign(document.createElement('canvas'), { width: W, height: H });
    const ctx = this.hitCanvas.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.translate(ox - bx, oy - by);
    this.draw(ctx);
    ctx.restore();
    let d;
    // With pictures from elsewhere nobody may look at the pixels: near enough the figure will do.
    try { d = ctx.getImageData(px - slop, py - slop, slop * 2 + 1, slop * 2 + 1).data; } catch { return Math.abs(px - ox) <= 7 && py >= oy - 20 && py <= oy + 2; }
    for (let i = 3; i < d.length; i += 4) if (d[i] > 140) return true;
    return false;
  }

  /**
   * The renderer hands us the centre of our own tile; we ignore it and use the
   * interpolated position, so the pawn moves smoothly while still sorting by
   * whole tiles.
   */
  draw(ctx, ghost = false) {
    const { x, y } = this.pos;
    const t = this.animTime;
    let action = null;
    if (this.actionAnim) {
      const dur = Math.max(0.01, this.actionAnim.until - this.actionAnim.start);
      action = {
        kind: this.actionAnim.kind,
        p: Math.min(1, Math.max(0, (t - this.actionAnim.start) / dur)),
      };
    }
    let emote = null;
    if (this.emote && t < this.emote.until) {
      const dur = this.emote.kind === 'die' ? FALL_SECONDS : this.emote.until - this.emote.start;
      emote = { kind: this.emote.kind, p: Math.min(1, (t - this.emote.start) / dur) };
    }
    const climbing = this.climbing;
    drawPawn(ctx, Math.round(x), Math.round(y), this.facing, ghost, {
      t,
      dir: this.dir,
      dir6: climbing ? this.climbDir : this.dir6,
      moving: this.moving,
      legT: this.leg ? this.leg.t : 0,
      walkPhase: this.walkPhase,
      climbing,
      boat: this.onWater,
      seated: this.seated && !this.moving && !action,
      sleeping: this.sleepUntil > t && !this.moving,
      action,
      emote,
      equipped: this.equipped,
    });
  }
}

