// walls.js — palisades and stone walls, drawn along the hexes they join.
//
// A wall is strung out along lines from the middle of its hex to the edges it
// reaches (world/walls.js), and painted from the back of the hex to the front, a
// step at a time. So one that runs away from us shows its top, one across us shows
// its face, and a corner, a junction or an end needs no picture of its own.

import { EDGE_AT } from '../world/walls.js';

const WOOD = { ink: '#1b1420', dark: '#3e2312', shade: '#5e381d', mid: '#8e5a32', lit: '#be8550', tip: '#e5c690', rope: '#e2c26b' };
const ROCK = { ink: '#1b1420', dark: '#423f4d', shade: '#615d6d', mid: '#8b8698', lit: '#b8b3c4', top: '#d2cfe0', moss: '#5f8f3a', mossLit: '#8db85a' };

const px = (ctx, c, x, y, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };

/** Every step of the wall, from the back to the front: {x, y, i: how far along its arm, e: which arm}. */
function steps(x, y, arms, flat, gap, links = []) {
  const lines = flat ? [[-12, 0], [12, 0]] : arms.map(e => EDGE_AT[e]);
  // Nothing is drawn past an edge it shares with the next wall: that wall goes on from there.
  const joined = lines.filter((l, k) => !flat && links.includes(arms[k]));
  const lo = Math.min(...joined.map(l => (l[0] < 0 ? x + l[0] : Infinity)), Infinity), hi = Math.max(...joined.map(l => (l[0] > 0 ? x + l[0] : -Infinity)), -Infinity);
  const ends = { lo: lo === Infinity ? -1e9 : lo, hi: hi === -Infinity ? 1e9 : hi };
  const out = [{ x, y, i: 0, e: -1, across: flat || lines.some(l => l[0]), ...ends }];
  lines.forEach(([dx, dy], e) => {
    const n = Math.max(Math.abs(dx), Math.abs(dy));
    for (let i = gap; i <= n; i += gap) out.push({ x: Math.round(x + dx * i / n), y: Math.round(y + dy * i / n), i, e, across: !!dx, ...ends });
  });
  return out.sort((a, b) => a.y - b.y || a.x - b.x);
}

/** A piece of wall at a step, cut off where the next wall takes over. */
const piece = (ctx, c, p, x, y, w, h) => { const a = Math.max(x, p.lo), b = Math.min(x + w, p.hi); if (b > a) px(ctx, c, a, y, b - a, h); };

const ground = (ctx, pts, w) => { for (const p of pts) px(ctx, 'rgba(20, 16, 30, 0.28)', p.x - w, p.y + 1, w * 2 + 2, 2); };

/** Sharpened logs, each one seen, lashed together along a rail. */
function palisade(ctx, x, y, arms, flat, links) {
  const pts = steps(x, y, arms, flat, 3, links);
  ground(ctx, pts, 2);
  const log = (lx, ly, tall, dark) => {
    const top = ly - tall;
    px(ctx, WOOD.ink, lx - 2, top + 2, 4, tall);
    px(ctx, WOOD.ink, lx - 1, top, 2, 2);
    px(ctx, WOOD.tip, lx - 1, top + 2, 2, 1); px(ctx, WOOD.tip, lx - 1, top + 1, 1, 1);
    px(ctx, dark ? WOOD.mid : WOOD.lit, lx - 1, top + 3, 1, tall - 2);
    px(ctx, dark ? WOOD.shade : WOOD.mid, lx, top + 3, 1, tall - 2);
  };
  pts.forEach((p, k) => {
    const tall = 11 + ((p.i * 7 + p.e * 3 + k) % 3 === 0 ? 1 : 0);
    // Running away from us it is two logs thick, or it would be a pole.
    if (!p.across) { log(p.x - 1, p.y - 1, tall, true); log(p.x + 2, p.y, tall - 1, k % 2 === 0); return; }
    log(p.x, p.y, tall, k % 2 === 1);
    // The rail across it, and a turn of cord round every other log.
    px(ctx, WOOD.shade, p.x - 2, p.y - 5, 4, 1); px(ctx, WOOD.dark, p.x - 2, p.y - 4, 4, 1);
    if (k % 2) px(ctx, WOOD.rope, p.x - 1, p.y - 5, 1, 2);
  });
}

/** Squared blocks in courses, with a walk along the top that you can stand on. */
function stoneWall(ctx, x, y, arms, flat, lime, links) {
  const pts = steps(x, y, arms, flat, 1, links), R = 3, H = 8;
  ground(ctx, pts, R);
  for (const p of pts) piece(ctx, ROCK.ink, p, p.x - R - 1, p.y - H - 4, R * 2 + 2, H + 6);
  const joint = lime ? ROCK.lit : ROCK.shade;
  for (const p of pts) {
    // The face below it, as far as it will be seen.
    for (let c = -R; c < R; c++) {
      const u = p.x + c - x + 64;
      for (let j = 0; j < H; j++) {
        const row = Math.floor(j / 3), seam = j % 3 === 2 || (u + row * 3) % 6 === 0;
        const tone = seam ? joint : (u + row * 3) % 6 === 1 || j % 3 === 0 ? ROCK.lit : ROCK.mid;
        piece(ctx, c >= R - 1 && !p.across ? ROCK.shade : tone, p, p.x + c, p.y - H + j + 1, 1, 1);
      }
    }
    piece(ctx, ROCK.dark, p, p.x - R, p.y + 1, R * 2, 1);
    // And the walk on top of it.
    piece(ctx, ROCK.top, p, p.x - R, p.y - H - 3, R * 2, 3);
    piece(ctx, ROCK.lit, p, p.x - R + 1, p.y - H - 2, R * 2 - 1, 2);
  }
  // Battlements, on the side away from us where it runs across and on both where it runs away.
  for (const p of pts) {
    if (p.i % 5 !== 2 && p.i % 5 !== 3) continue;
    const at = p.across ? [[0, -4]] : [[-R, -3], [R - 1, -3]];
    for (const [dx, dy] of at) { px(ctx, ROCK.dark, p.x + dx - 1, p.y - H + dy - 3, 3, 4); px(ctx, ROCK.top, p.x + dx, p.y - H + dy - 2, 1, 1); px(ctx, ROCK.mid, p.x + dx, p.y - H + dy - 1, 1, 2); }
  }
  for (const p of pts) if (p.i && p.i % 7 === 0) { px(ctx, ROCK.moss, p.x - 1, p.y + 1, 2, 1); px(ctx, ROCK.mossLit, p.x - 1, p.y, 1, 1); }
}

/** @param shape {arms, flat, links} from world/walls.js */
export function drawWall(ctx, x, y, item, { arms, flat, links = [] }, { lime = false } = {}) {
  if (item === 'palisade') palisade(ctx, Math.round(x), Math.round(y), arms, flat, links);
  else stoneWall(ctx, Math.round(x), Math.round(y), arms, flat, lime, links);
}
