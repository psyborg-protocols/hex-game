// works.js
// Draws from decor/Works.png: what this update added that stands on the land.
// The pictures are painted by tools/build_art.mjs. What moves (a flame, smoke, a
// hen about its business) is still drawn over them, by whoever asks.

import { litImage } from './columns.js';

let sheet = null, white = null, lit = null;

export async function loadWorks(basePath = 'decor') {
  const index = await fetch(`${basePath}/works.json`).then(r => r.json());
  const image = await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('works: sheet failed to load'));
    img.src = `${basePath}/${index.image}`;
  });
  useWorks(image, index);
}
export function useWorks(image, index) { sheet = { image, sprites: index.sprites }; white = null; }
export const workBox = name => sheet?.sprites[name] || null;

/** Draw with the light of the ground it stands on, as the trees are; see litImage. */
export function underLight(res, level, fn, mode = '') {
  lit = sheet && litImage(res, 'works', sheet.image, level, mode);
  try { return fn(); } finally { lit = null; }
}

/** The same sheet with everything in it white, for a thing that has just been hit. */
function allWhite() {
  if (white) return white;
  white = document.createElement('canvas');
  white.width = sheet.image.width; white.height = sheet.image.height;
  const c = white.getContext('2d');
  c.drawImage(sheet.image, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, white.width, white.height);
  return white;
}

/** One sprite, its foot at (x, y). `flip` turns it to face left. */
export function drawWork(ctx, name, x, y, { flip = false, flash = false } = {}) {
  const b = sheet?.sprites[name];
  if (!b) return false;
  const img = flash ? allWhite() : lit || sheet.image;
  x = Math.round(x); y = Math.round(y);
  if (!flip) { ctx.drawImage(img, b.x, b.y, b.w, b.h, x - b.footX, y - b.footY, b.w, b.h); return true; }
  ctx.save();
  ctx.translate(x + 1, y);
  ctx.scale(-1, 1);
  ctx.drawImage(img, b.x, b.y, b.w, b.h, -b.footX, -b.footY, b.w, b.h);
  ctx.restore();
  return true;
}
