// bundle.mjs — the whole game as one page that needs nothing else.
//   node tools/bundle.mjs <out.html>
//
// The only tool here that wants a package: esbuild, to put the modules in one
// script. It is looked for wherever node finds it, or at $ESBUILD.
//
// Pictures travel as text and are handed out as data: URIs when an <img> or an
// Image() asks for them by path, so nothing in src/ knows it has been bundled,
// and a canvas may read back what it has drawn (masks.js does).

import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || join(root, 'dist', 'index.html');
const esbuild = await import(process.env.ESBUILD || 'esbuild');
const read = p => readFileSync(join(root, p), 'utf8');

const js = (await (esbuild.build || esbuild.default.build)({
  entryPoints: [join(root, 'src/main.js')], bundle: true, format: 'iife', write: false, charset: 'utf8', target: 'safari15', legalComments: 'none',
})).outputFiles[0].text;

const pictures = {}, tables = {};
(function gather(dir) {
  for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) gather(p);
    else if (extname(p) === '.svg') pictures[p] = read(p).replace(/>\s+</g, '><').trim();
    else if (extname(p) === '.png') pictures[p] = readFileSync(join(root, p)).toString('base64');
    else if (extname(p) === '.json') tables[p] = JSON.parse(read(p));
  }
})('icons');
for (const d of ['new_tiles', 'decor']) for (const n of readdirSync(join(root, d))) {
  if (n.endsWith('.png')) pictures[`${d}/${n}`] = readFileSync(join(root, d, n)).toString('base64');
  if (n.endsWith('.json')) tables[`${d}/${n}`] = JSON.parse(read(`${d}/${n}`));
}

const font = w => { try { return readFileSync(join(process.env.CINZEL || '', `cinzel-latin-${w}-normal.woff2`)).toString('base64'); } catch { return null; } };
const faces = [400, 700].map(w => [w, font(w)]).filter(f => f[1])
  .map(([w, b]) => `@font-face{font-family:Cinzel;font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${b}) format('woff2')}`).join('\n');
const css = faces + '\n' + read('src/ui/ui.css').replace(/@import url\([^)]*\);/, '')
  .replace(/url\((?:\.\.\/)*(icons\/[^)]+\.svg)\)/g, (_, p) => `url("data:image/svg+xml,${encodeURIComponent(pictures[p])}")`);

const shim = `
(() => {
  const P = JSON.parse(document.getElementById('pictures').textContent), T = JSON.parse(document.getElementById('tables').textContent);
  const made = {};
  const uri = p => made[p] ||= P[p] == null ? p : p.endsWith('.svg') ? 'data:image/svg+xml,' + encodeURIComponent(P[p]) : 'data:image/png;base64,' + P[p];
  const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  Object.defineProperty(HTMLImageElement.prototype, 'src', { configurable: true, enumerable: true, get() { return src.get.call(this); }, set(v) { src.set.call(this, uri(String(v))); } });
  const html = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  Object.defineProperty(Element.prototype, 'innerHTML', { configurable: true, enumerable: true, get() { return html.get.call(this); }, set(v) { html.set.call(this, String(v).replace(/(<img\\b[^>]*?\\ssrc=")((?:icons|new_tiles|decor)\\/[^"]+)"/g, (_, a, p) => a + uri(p) + '"')); } });
  const net = globalThis.fetch;
  globalThis.fetch = (u, ...a) => (T[u] ? Promise.resolve({ ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(T[u])) }) : net(u, ...a));
})();`;

const safe = s => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
const data = o => JSON.stringify(o).replace(/</g, '\\u003c');
const about = 'A 2.5D hex survival game drawn in pixel art, played in the page. You wake beside a dead campfire in a quiet valley: gather, make your first tools, farm, build a home, trade with villages, read the land, and cross the river to the raiders\' camps. Tap the land to walk and tap what you find to use it. Fights are turn by turn on the hexes, with no dice.';
const body = read('index.html').match(/<body>([\s\S]*)<\/body>/)[1].replace(/<script[\s\S]*?<\/script>/g, '').replace(/<!--[\s\S]*?-->/g, '').trim();

const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Across the River: next update</title>
<meta name="claude:search" content="${about}">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">
<style>
${css}
</style>
</head>
<body>
${body}
<script type="application/json" id="pictures">${data(pictures)}</script>
<script type="application/json" id="tables">${data(tables)}</script>
<script>${safe(shim)}</script>
<script>
${safe(js)}
</script>
</body>
</html>
`;
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, page);
console.log(`${out}: ${(Buffer.byteLength(page) / 1024).toFixed(0)} KB, ${Object.keys(pictures).length} pictures${faces ? '' : ', no title font'}`);
