// Build a single self-contained HTML file (fonts, CSS, JS inlined).
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
const FONTS = [
  ['Cinzel Decorative', 'cinzel-decorative/files/cinzel-decorative-latin-700-normal.woff2', 700, 'normal'],
  ['Cinzel Decorative', 'cinzel-decorative/files/cinzel-decorative-latin-900-normal.woff2', 900, 'normal'],
  ['Cinzel', 'cinzel/files/cinzel-latin-500-normal.woff2', 500, 'normal'],
  ['Cinzel', 'cinzel/files/cinzel-latin-700-normal.woff2', 700, 'normal'],
  ['IM Fell English', 'im-fell-english/files/im-fell-english-latin-400-normal.woff2', 400, 'normal'],
  ['IM Fell English', 'im-fell-english/files/im-fell-english-latin-400-italic.woff2', 400, 'italic'],
  ['IM Fell English SC', 'im-fell-english-sc/files/im-fell-english-sc-latin-400-normal.woff2', 400, 'normal'],
  ['UnifrakturMaguntia', 'unifrakturmaguntia/files/unifrakturmaguntia-latin-400-normal.woff2', 400, 'normal'],
];
export function fontCSS() {
  return FONTS.map(([fam, file, w, st]) => `@font-face{font-family:'${fam}';font-weight:${w};font-style:${st};font-display:block;src:url(data:font/woff2;base64,${fs.readFileSync(path.join('node_modules/@fontsource', file)).toString('base64')}) format('woff2')}`).join('\n');
}
export function css() {
  const dir = 'src/styles';
  const order = ['base.css', ...fs.readdirSync(dir).filter((f) => f.endsWith('.css') && f !== 'base.css').sort()];
  return order.map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
}
export async function buildHTML(entry, { minify = true, title = 'Lanternfall' } = {}) {
  const r = await build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', minify, target: ['es2020', 'safari15'], legalComments: 'none' });
  const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="theme-color" content="#0b0806">
<title>${title}</title>
<style>${fontCSS()}\n${css()}</style></head>
<body><div id="stage"><div id="app"></div></div><script type="module">${js}</script></body></html>`;
}
if (process.argv[1] && process.argv[1].endsWith('build.mjs')) {
  const out = process.argv[2] || 'dist/index.html';
  const html = await buildHTML('src/main.js', { minify: !process.argv.includes('--dev') });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  console.log(out, (html.length / 1024).toFixed(0) + 'KB');
}
