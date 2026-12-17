/**
 * Build the click-and-run single-file edition of The Drowned Almanac.
 *
 * Takes the production build in dist/ and inlines the stylesheet, module script
 * and every font (as base64 data URIs) into one self-contained HTML file that
 * works offline straight from file:// — no server, no network, no install.
 *
 * Run automatically as part of `npm run build`, or on its own with `npm run standalone`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const assets = path.join(dist, 'assets');
const OUT_NAME = 'The Drowned Almanac.html';

const fail = (msg) => {
  console.error(`[standalone] ${msg}`);
  process.exit(1);
};

if (!fs.existsSync(path.join(dist, 'index.html'))) {
  fail('dist/index.html not found — run `vite build` first.');
}

let html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');

/* ------------------------------------------------------------------ */
/*  1. Extract and inline the module script                            */
/* ------------------------------------------------------------------ */

let jsCode = '';
html = html.replace(/<script\b[^>]*\bsrc=["']([^"']+\.js)["'][^>]*>\s*<\/script>\s*/g, (_tag, rel) => {
  const file = path.resolve(dist, rel.replace(/^\.?\//, ''));
  if (!fs.existsSync(file)) fail(`script not found: ${rel}`);
  jsCode = fs.readFileSync(file, 'utf8');
  return '';
});
if (!jsCode) fail('no bundled script found in dist/index.html');
if (/\bimport\s*[({"'`]/.test(jsCode) && /(^|[;}\n])\s*import\s*[({"'`]/.test(jsCode)) {
  fail('bundle unexpectedly contains an import statement; cannot inline as a classic module.');
}
jsCode = jsCode.replace(/<\/script/gi, '<\\/script');

/* ------------------------------------------------------------------ */
/*  2. Extract and inline the stylesheet + fonts                       */
/* ------------------------------------------------------------------ */

let cssCode = '';
let cssPath = '';
html = html.replace(/<link\b[^>]*>/g, (tag) => {
  if (!/\brel=["']stylesheet["']/.test(tag)) {
    // Module preload hints are pointless once the script is inline.
    return /\brel=["']modulepreload["']/.test(tag) ? '' : tag;
  }
  const m = tag.match(/\bhref=["']([^"']+\.css)["']/);
  if (!m) return tag;
  const file = path.resolve(dist, m[1].replace(/^\.?\//, ''));
  if (!fs.existsSync(file)) fail(`stylesheet not found: ${m[1]}`);
  cssPath = path.dirname(file);
  cssCode = fs.readFileSync(file, 'utf8');
  return '';
});
if (!cssCode) fail('no stylesheet found in dist/index.html');

const dataUriCache = new Map();
const mimeFor = (file) => {
  if (file.endsWith('.woff2')) return 'font/woff2';
  if (file.endsWith('.woff')) return 'font/woff';
  if (file.endsWith('.ttf')) return 'font/ttf';
  if (file.endsWith('.otf')) return 'font/otf';
  return 'application/octet-stream';
};
const inlinedFonts = [];
cssCode = cssCode.replace(/url\(\s*(["']?)([^)"']+?\.(?:woff2?|ttf|otf))(?:\?[^)"']*)?\1\s*\)/g, (_m, _q, rawRef) => {
  if (/^(data:|https?:)/i.test(rawRef)) return _m;
  const file = path.resolve(cssPath, rawRef);
  if (!fs.existsSync(file)) fail(`font referenced by CSS not found: ${rawRef}`);
  let uri = dataUriCache.get(file);
  if (!uri) {
    const buf = fs.readFileSync(file);
    uri = `data:${mimeFor(file)};base64,${buf.toString('base64')}`;
    dataUriCache.set(file, uri);
    inlinedFonts.push({ name: path.basename(file), bytes: buf.length });
  }
  return `url("${uri}")`;
});

if (/url\(\s*(["']?)(?!["']?data:)/i.test(cssCode)) {
  fail('stylesheet still references an external URL after inlining.');
}
cssCode = cssCode.replace(/<\/style/gi, '<\\/style');

/* ------------------------------------------------------------------ */
/*  3. Compose the single file                                         */
/* ------------------------------------------------------------------ */

// NOTE: function replacers are required here. Minified JS can contain `$&`,
// `$'` or `` $` ``, which a replacement *string* would silently expand into the
// matched markup (this once inserted a stray `</body>` inside the bundle).
html = html.replace('</head>', () => `    <style>\n${cssCode}\n    </style>\n  </head>`);
if (!html.includes('<style>')) fail('could not inject inline stylesheet.');
html = html.replace('</body>', () => `    <script type="module">\n${jsCode}\n    </script>\n  </body>`);
if (!html.includes('<script type="module">')) fail('could not inject inline module script.');

const banner = `<!--
  The Drowned Almanac — single-file offline edition.
  Everything (art, code, fonts, sound) is inside this one file. Double-click to play.
  Generated ${new Date().toISOString().slice(0, 10)} from the production build.
-->`;
html = `<!doctype html>\n${banner}\n${html.replace(/^<!doctype html>\s*/i, '')}`;

const rootOut = path.join(root, OUT_NAME);
const distOut = path.join(dist, OUT_NAME);
for (const out of [rootOut, distOut]) {
  fs.writeFileSync(out, html, 'utf8');
  const kb = (fs.statSync(out).size / 1024).toFixed(0);
  console.log(`[standalone] wrote ${path.relative(root, out)} (${kb} kB)`);
}
console.log(
  `[standalone] inlined ${inlinedFonts.length} font files (${(inlinedFonts.reduce((n, f) => n + f.bytes, 0) / 1024).toFixed(0)} kB before base64), one stylesheet and one script.`,
);
