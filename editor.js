// editor.js — the map editor.
//
// It shares the game's lattice, tileset and column renderer rather than keeping
// its own copies, so what you author here is exactly what the game draws: same
// hex geometry, same autotile fallbacks, same cliff faces, same buildings. Maps
// round-trip through the same format the generator writes, and it opens a saved
// game too, to see its map.
//
// Controls
//   left drag           paint the selected terrain
//   shift + left        raise the column a level
//   right drag          lower the column a level, and away at zero
//   middle drag / alt  pan
//   wheel               zoom, whole steps only
//
// Pieces (src/game/playtest.js): pick one and left-click to put it down,
// right-click to take pieces away. "Play test" opens the game on this map.

import { loadTileset, TERRAIN, variantFor } from './src/world/tileset.js';
import { drawColumn } from './src/render/columns.js';
import { WorldMap } from './src/world/mapformat.js';
import { pixelScale } from './src/core/camera.js';
import { generateWorld, resolveAutotiles } from './src/world/worldgen.js';
import { GEOM, tileCenter, columnBaseY, pickHex, traceTopFace, neighbors } from './src/world/hexgrid.js';
import { loadDecor, drawColumnDecor } from './src/render/decor.js';
import { loadWorks } from './src/render/works.js';
import { makeMasks } from './src/render/masks.js';
import { drawUnit } from './src/render/units.js';
import { drawPawn } from './src/render/player_sprite.js';
import { drawLootPile } from './src/render/loot.js';
import { buildFeatures } from './src/view/scene.js';
import { createState } from './src/game/state.js';
import { KINDS } from './src/game/raiders.js';
import { fromText } from './src/game/save.js';
import { PIECES, placePiece, removePiece, emptyPieces, START_TIMES, PLAYTEST_KEY, playtestData } from './src/game/playtest.js';

const canvas = document.getElementById('view');
const ctx = canvas.getContext('2d');

const ZOOM_STEPS = [1, 2, 3, 4, 6, 8];

const view = { x: -80, y: -80, scale: 3 };
const input = { painting: false, erasing: false, panning: false, last: null, lastHex: null };

let res = null;
let map = new WorldMap({ name: 'untitled' });
let selected = 'grass';
/** A test piece to drop in, or null while painting terrain. */
let piece = null;
let pieces = emptyPieces();
const setup = { start: 'morning', gold: 10, level: 0, free: false };
/** What the features look like: rebuilt whenever something is put down or taken away. */
let features = new Map();
let hover = null;

// ---------------------------------------------------------------- palette

/** Everything you can paint: the terrains, plus a plain height brush. */
const BRUSHES = [
  ...Object.entries(TERRAIN).map(([id, t]) => ({ id, name: t.name })),
];

function buildPalette() {
  const root = document.getElementById('palette');
  root.innerHTML = '';
  for (const brush of BRUSHES) {
    const el = document.createElement('div');
    el.className = 'palette-item' + (brush.id === selected ? ' selected' : '');
    el.innerHTML = `<div class="palette-icon"></div><span>${brush.name}</span>`;

    // Show the terrain's own first frame as the swatch; the crop is in the CSS.
    const sheet = TERRAIN[brush.id].sheets[0];
    el.querySelector('.palette-icon').style.backgroundImage = `url(new_tiles/${sheet}.png)`;

    el.addEventListener('click', () => {
      selected = brush.id;
      piece = null;
      markSelected();
    });
    el.dataset.terrain = brush.id;
    root.appendChild(el);
  }
}

/** Show which brush is live: one terrain or one piece. */
function markSelected() {
  for (const el of document.querySelectorAll('#palette .palette-item')) {
    el.classList.toggle('selected', !piece && el.dataset.terrain === selected);
  }
  for (const el of document.querySelectorAll('#pieces .piece')) {
    el.classList.toggle('selected', el.dataset.piece === piece);
  }
}

/** A piece's own look, for its button: put down on a scrap of ground, and drawn as the game would. */
function drawPieceIcon(ctx, p) {
  const scrap = new WorldMap({ name: 'scrap' }), x = 20, y = 30;
  scrap.spawn = { q: 99, r: 99 };     // no old campfire under everything
  scrap.place(0, 0, p.structure === 'net_set' ? 'water' : 'grass', 0);
  if (p.structure === 'ladder') scrap.place(0, -1, 'grass', 3);
  const own = emptyPieces();
  if (p.remove) { ctx.strokeStyle = '#e05a5a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(12, 12); ctx.lineTo(28, 28); ctx.moveTo(28, 12); ctx.lineTo(12, 28); ctx.stroke(); return; }
  if (p.id === 'player') { drawPawn(ctx, x, y, 1, false, { t: 0, equipped: { cloak: true, color: 'crimson' } }); return; }
  placePiece(scrap, own, p.id, 0, 0);
  const { cx, cy } = tileCenter(0, 0, 0);
  ctx.save();
  ctx.translate(x - Math.round(cx), y - Math.round(cy));
  if (p.structure === 'ladder') ctx.translate(0, 4);
  else if (p.trees || p.field || p.ore || p.village || p.camp) { resolveAutotiles(scrap, res.resolvers); const c = scrap.get(0, 0); drawColumn(ctx, res, c); drawColumnDecor(ctx, res, c); }
  for (const f of featuresOf(scrap)) f.draw(ctx, cx, cy);
  for (const u of [...own.units, ...own.animals]) drawUnit(ctx, scrap, asUnit(u), 0);
  if (own.drops.length) drawLootPile(ctx, cx, cy, 0);
  ctx.restore();
}
const asUnit = u => ({ hp: 1, maxHp: 1, facing: 1, faction: u.kind === 'militia' ? 'ally' : KINDS[u.kind].beast ? 'beast' : 'raider', ...u });

/** Everything that stands on a map, as the game draws it. */
function featuresOf(m) {
  return buildFeatures({ map: m, state: createState(), fx: {}, res, hover: null, placing: null, village: null });
}
function rebuild() {
  features = new Map();
  for (const f of featuresOf(map)) { const k = `${f.q},${f.r}`; if (!features.has(k)) features.set(k, []); features.get(k).push(f); }
}

function buildPieces() {
  const root = document.getElementById('pieces');
  root.innerHTML = '';
  let grid = null;
  let group = null;
  for (const p of PIECES) {
    if (p.group !== group) {
      group = p.group;
      const h = document.createElement('p');
      h.className = 'piece-group';
      h.textContent = group;
      root.appendChild(h);
      grid = document.createElement('div');
      grid.className = 'piece-grid';
      root.appendChild(grid);
    }
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'piece';
    el.dataset.piece = p.id;
    el.title = p.note ? `${p.name}: ${p.note}` : p.name;
    const icon = document.createElement('canvas');
    icon.width = 40;
    icon.height = 40;
    const ictx = icon.getContext('2d');
    ictx.imageSmoothingEnabled = false;
    try { drawPieceIcon(ictx, p); } catch (err) { console.warn('icon', p.id, err); }
    el.append(icon, Object.assign(document.createElement('span'), { textContent: p.name }));
    el.addEventListener('click', () => { piece = p.id; markSelected(); });
    grid.appendChild(el);
  }
}

function buildSetup() {
  const start = document.getElementById('setup-start');
  start.innerHTML = Object.entries(START_TIMES).map(([id, s]) => `<option value="${id}">${s.name}</option>`).join('');
  start.value = setup.start;
  start.addEventListener('change', () => { setup.start = start.value; });
  const gold = document.getElementById('setup-gold');
  gold.value = setup.gold;
  gold.addEventListener('change', () => { setup.gold = Math.max(0, Math.floor(+gold.value || 0)); });
  const level = document.getElementById('setup-level');
  level.value = setup.level;
  level.addEventListener('change', () => { setup.level = Math.max(0, Math.min(5, Math.floor(+level.value || 0))); });
  const free = document.getElementById('setup-free');
  free.checked = setup.free;
  free.addEventListener('change', () => { setup.free = free.checked; });
  document.getElementById('btn-play').addEventListener('click', playTest);
}

/** Hand this map and its pieces to the game, in a new tab. */
function playTest() {
  if (!map.get(map.spawn?.q, map.spawn?.r)) {
    alert('Put the Wanderer down first: pick "Wanderer starts here" and click a hex.');
    return;
  }
  try {
    localStorage.setItem(PLAYTEST_KEY, JSON.stringify(playtestData(map, pieces, setup)));
  } catch (err) {
    alert(`Could not hand the map to the game: ${err.message}`);
    return;
  }
  window.open('index.html?playtest=1', '_blank');
}

// ------------------------------------------------------------------ edits

const heightAt = (q, r) => map.heightAt(q, r);

function paint(q, r) {
  const existing = map.get(q, r);
  const h = existing ? existing.h : groundLevelNear(q, r);
  map.place(q, r, selected, h);
  retileAround(q, r);
}

/** A new column starts level with whatever it is next to, not at zero. */
function groundLevelNear(q, r) {
  const heights = neighbors(q, r).map(n => map.heightAt(n.q, n.r)).filter(h => h >= 0);
  if (!heights.length) return 0;
  return Math.round(heights.reduce((a, b) => a + b, 0) / heights.length);
}

function raise(q, r) {
  const col = map.get(q, r);
  if (!col) return paint(q, r);
  col.h = Math.min(20, col.h + 1);
}

function lower(q, r) {
  const col = map.get(q, r);
  if (!col) return;
  if (col.h <= 0) {
    map.delete(q, r);
    retileAround(q, r);
    return;
  }
  col.h--;
}

/** Re-resolve the autotiled sets around an edit; a shoreline is not local. */
function retileAround(q, r) {
  const touched = [{ q, r }, ...neighbors(q, r)];
  for (const t of touched) {
    const col = map.get(t.q, t.r);
    if (!col) continue;
    if (col.terrain === 'water') {
      const hit = res.resolvers.lake(map.landMask(col.q, col.r), col.q, col.r);
      col.sprite = hit.sprite;
      col.frame = hit.frame;
    } else if (col.terrain === 'path') {
      const hit = res.resolvers.path(map.pathMask(col.q, col.r));
      col.sprite = hit.sprite;
      col.frame = hit.frame;
    } else if (col.terrain === 'stream') {
      const hit = res.resolvers.stream(map.waterMask(col.q, col.r));
      col.sprite = hit.sprite;
      col.frame = hit.frame;
    } else if (col.terrain === 'river') {
      const hit = res.resolvers.river(map.landMask(col.q, col.r), col.q, col.r);
      col.sprite = hit.sprite;
      col.frame = hit.frame;
    } else {
      const v = variantFor(col.terrain, col.q, col.r);
      col.sprite = v.sprite;
      col.frame = v.frame;
    }
  }
}

// ----------------------------------------------------------------- render

function resize() {
  const box = document.getElementById('canvas-container');
  const dpr = pixelScale();
  canvas.width = Math.round(box.clientWidth * dpr);
  canvas.height = Math.round(box.clientHeight * dpr);
  ctx.imageSmoothingEnabled = false;
}

function render() {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#171a21';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.scale(view.scale, view.scale);
  ctx.translate(-Math.round(view.x), -Math.round(view.y));

  // Back to front, exactly as the game does it.
  const columns = [...map].sort((a, b) =>
    (columnBaseY(a.q, a.r) - columnBaseY(b.q, b.r)) || (a.q - b.q));
  const at = performance.now(), t = at / 1000;
  const on = new Map();
  for (const u of [...pieces.units, ...pieces.animals]) on.set(`${u.q},${u.r}`, u);
  const drops = new Set(pieces.drops.map(d => `${d.q},${d.r}`));
  for (const col of columns) {
    drawColumn(ctx, res, col);
    drawColumnDecor(ctx, res, col);
    const { cx, cy } = tileCenter(col.q, col.r, Math.max(0, col.h));
    const x = Math.round(cx), y = Math.round(cy), k = `${col.q},${col.r}`;
    for (const f of features.get(k) || []) f.draw(ctx, cx, cy);
    if (drops.has(k)) drawLootPile(ctx, x, y, t);
    const u = on.get(k);
    if (u) { drawUnit(ctx, map, asUnit(u), at); if (u.raiding) { ctx.fillStyle = '#e05a5a'; ctx.fillRect(x + 4, y - 20, 2, 2); } }
    if (map.spawn && map.spawn.q === col.q && map.spawn.r === col.r) drawPawn(ctx, x, y, 1, false, { t, equipped: { cloak: true, color: 'crimson' } });
  }

  if (hover) {
    const { cx, cy } = tileCenter(hover.q, hover.r, Math.max(0, hover.h));
    traceTopFace(ctx, cx, cy);
    ctx.fillStyle = 'rgba(255, 248, 220, 0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 248, 220, 0.85)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  ctx.restore();

  const info = document.getElementById('info');
  if (info) {
    const what = hover && [
      map.get(hover.q, hover.r)?.feature?.name || map.get(hover.q, hover.r)?.feature?.type,
      ...['units', 'animals', 'drops'].map(key => pieces[key].find(x => x.q === hover.q && x.r === hover.r))
        .filter(Boolean).map(x => (x.kind ? KINDS[x.kind].name.toLowerCase() : 'loot')),
    ].filter(Boolean).join(', ');
    info.textContent = hover
      ? `${hover.q}, ${hover.r} · height ${Math.max(0, hover.h)} · ${map.terrainAt(hover.q, hover.r) || 'empty'}${what ? ` · ${what}` : ''}`
      : `${map.size} columns`;
  }

  requestAnimationFrame(render);
}

// ------------------------------------------------------------------ input

const toWorld = e => {
  const rect = canvas.getBoundingClientRect();
  const dpr = pixelScale();
  return {
    x: (e.clientX - rect.left) * dpr / view.scale + view.x,
    y: (e.clientY - rect.top) * dpr / view.scale + view.y,
  };
};

function hexUnder(e) {
  const w = toWorld(e);
  const hit = pickHex(w.x, w.y, heightAt);
  if (hit) return hit;
  // Off the edge of what exists: fall back to the flat lattice so you can
  // paint into empty space.
  const q = Math.round((w.x - GEOM.frameWidth / 2) / GEOM.stepX);
  const r = Math.round((w.y - (q & 1 ? GEOM.oddColumnOffsetY : 0)
    - GEOM.topFaceTop - GEOM.topFaceHeight / 2) / GEOM.stepY);
  return { q, r, h: -1 };
}

function applyStroke(hex, e) {
  const key = `${hex.q},${hex.r}`;
  if (input.lastHex === key) return;
  input.lastHex = key;
  stroke(hex, e);
  rebuild();
}
function stroke(hex, e) {
  if (piece) {
    if (input.erasing) removePiece(map, pieces, hex.q, hex.r);
    else if (placePiece(map, pieces, piece, hex.q, hex.r)) retileAround(hex.q, hex.r);
    return;
  }
  if (input.erasing) lower(hex.q, hex.r);
  else if (e.shiftKey) raise(hex.q, hex.r);
  else paint(hex.q, hex.r);
}

function setupInput() {
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    input.last = { x: e.clientX, y: e.clientY };
    if (e.button === 1 || e.altKey) { input.panning = true; return; }
    input.painting = e.button === 0;
    input.erasing = e.button === 2;
    input.lastHex = null;
    hover = hexUnder(e);
    applyStroke(hover, e);
  });

  window.addEventListener('pointermove', e => {
    if (input.panning && input.last) {
      const dpr = pixelScale();
      view.x -= (e.clientX - input.last.x) * dpr / view.scale;
      view.y -= (e.clientY - input.last.y) * dpr / view.scale;
      input.last = { x: e.clientX, y: e.clientY };
      return;
    }
    hover = hexUnder(e);
    if (input.painting || input.erasing) applyStroke(hover, e);
  });

  window.addEventListener('pointerup', () => {
    input.painting = input.erasing = input.panning = false;
    input.lastHex = null;
  });

  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const i = ZOOM_STEPS.indexOf(view.scale);
    const next = ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, i + (e.deltaY > 0 ? -1 : 1)))];
    if (next === view.scale) return;
    const before = toWorld(e);
    view.scale = next;
    const after = toWorld(e);
    view.x += before.x - after.x;
    view.y += before.y - after.y;
  }, { passive: false });

  document.getElementById('btn-save').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ ...map.toJSON(), pieces, setup })], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${map.name || 'map'}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  document.getElementById('btn-grow').addEventListener('click', grow);
  document.getElementById('btn-load').addEventListener('click', () =>
    document.getElementById('file-load').click());

  document.getElementById('file-load').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try { open(ev.target.result); } catch (err) { alert(`That file can't be opened as a map: ${err.message}`); }
    };
    reader.readAsText(file);
    e.target.value = '';
  });
}

// ------------------------------------------------------------------ files

/** A map this editor saved, or the map of a saved game with its raiders and beasts where they stood. */
function open(text) {
  const data = JSON.parse(text);
  if (data.state) {
    const kept = fromText(text);
    if (!kept) throw new Error('it was saved by another version');
    map = kept.map;
    map.spawn = { q: kept.player.q, r: kept.player.r };
    pieces = {
      units: kept.state.units.map(u => ({ kind: u.kind === 'bandit' ? 'raider' : u.kind, q: u.q, r: u.r, ...(u.mode === 'raid' ? { raiding: true } : {}) })).filter(u => map.get(u.q, u.r)?.feature?.type !== 'camp'),
      animals: kept.state.animals.map(a => ({ kind: a.kind, q: a.q, r: a.r })),
      drops: (kept.state.drops || []).map(d => ({ q: d.q, r: d.r, gold: d.gold, items: d.items })),
    };
    // The guards at a camp come with the camp.
    const camps = [...map].filter(c => c.feature?.type === 'camp' && !c.feature.burned);
    pieces.units = pieces.units.filter(u => u.raiding || u.kind === 'militia' || !camps.some(c => Math.abs(c.q - u.q) < 3 && Math.abs(c.r - u.r) < 3));
  } else {
    map = WorldMap.fromJSON(data);
    pieces = { ...emptyPieces(), ...(data.pieces || {}) };
    if (data.setup) Object.assign(setup, data.setup);
    buildSetup();
  }
  resolveAutotiles(map, res.resolvers);
  rebuild();
  lookAt(map.spawn);
}
function lookAt({ q, r }) {
  const { cx, cy } = tileCenter(q, r, Math.max(0, map.heightAt(q, r)));
  view.x = cx - canvas.width / view.scale / 2;
  view.y = cy - canvas.height / view.scale / 2;
}
/** A whole world, as the game would make it, to change as you like. */
function grow() {
  const seed = prompt('A word to grow the world from. The same word gives the same world.', Math.random().toString(36).slice(2, 7));
  if (!seed) return;
  map = generateWorld({ seed, resolvers: res.resolvers });
  map.name = seed;
  for (const col of map) if (col.feature?.type === 'ore') col.feature.known = true;
  pieces = emptyPieces();
  rebuild();
  lookAt(map.spawn);
}

// ------------------------------------------------------------------- boot

async function init() {
  const [tileset, decor] = await Promise.all([loadTileset(), loadDecor(), loadWorks()]);
  res = { images: tileset.images, resolvers: tileset.resolvers, index: tileset.index, decor };
  res.masks = makeMasks(res);

  // Start with a small patch so there is something to paint onto.
  const startW = 10;
  const startD = 8;
  for (let q = 0; q < startW; q++) for (let r = 0; r < startD; r++) map.place(q, r, 'grass', 0);

  buildPalette();
  buildPieces();
  buildSetup();
  // The Wanderer starts in the middle of the patch.
  map.spawn = { q: Math.floor(startW / 2), r: Math.floor(startD / 2) };
  rebuild();
  resize();
  // Open looking at the patch rather than at empty space beside it.
  view.x = (startW * GEOM.stepX - canvas.width / view.scale) / 2;
  view.y = (startD * GEOM.stepY - canvas.height / view.scale) / 2;
  window.addEventListener('resize', resize);
  setupInput();
  requestAnimationFrame(render);

  window.editor = { get map() { return map; }, get pieces() { return pieces; }, setup, view, res, open };
}

init().catch(err => {
  console.error(err);
  document.getElementById('palette').textContent = `failed to load: ${err.message}`;
});
