// Bundles src/ into the static files GitHub Pages serves from the repo root.
import * as esbuild from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const worklet = (await esbuild.build({ entryPoints: ['src/worklet.ts'], bundle: true, minify: true, write: false, target: 'es2020' })).outputFiles[0].text;
const js = standalone => esbuild.build({
  entryPoints: ['src/app.tsx'], bundle: true, minify: true, write: false, target: ['es2020', 'safari15'], jsx: 'transform',
  define: { __WORKLET__: JSON.stringify(worklet), __STANDALONE__: String(standalone), 'process.env.NODE_ENV': '"production"' },
}).then(r => r.outputFiles[0].text);
const css = (await esbuild.build({ entryPoints: ['src/style.css'], bundle: true, minify: true, write: false, loader: { '.woff': 'dataurl' } })).outputFiles[0].text;
const raw = await js(false), html = readFileSync('index.html', 'utf8');
// The emulator and firmware are cached apart from the app, under their own version.
const real = createHash('sha256'); for (const f of ['fm1_web.wasm', 'worklet.js', 'FM-1_015.fwsc']) real.update(readFileSync('fm1/' + f));
const realHash = real.digest('hex').slice(0, 10);
const hash = createHash('sha256').update(raw + realHash + css + html + readFileSync('manifest.webmanifest')).digest('hex').slice(0, 10);
const stamp = t => t.replaceAll('@@REAL@@', realHash).replace('@@VERSION@@', hash).replace('@@BUILT@@', new Date().toLocaleString('en-AU', { timeZone: 'Australia/Melbourne', dateStyle: 'medium', timeStyle: 'short' }));
const app = stamp(raw);
writeFileSync('app.js', app); writeFileSync('style.css', css); writeFileSync('version.json', JSON.stringify({ version: hash }));
writeFileSync('sw.js', readFileSync('src/sw.js', 'utf8').replaceAll('__HASH__', hash));
const ENDJS = (await js(true)).replace(/<\/script/gi, '<\\/script');
// Everything in one file, as a backup that needs no server.
const one = html.replace(/<link rel="(manifest|icon|apple-touch-icon)".*\n/g, '').replace('<link rel="stylesheet" href="./style.css">', () => `<style>${css}</style>`)
  .replace('<script src="./app.js"></script>', '').replace('</body>', () => `<script>${ENDJS}</script></body>`);
writeFileSync('fm1-lab-single-file.html', one);
console.log(`Built ${hash}: app.js ${(app.length / 1024).toFixed(0)} KB`);
