// Copies the app's files into www/, the folder that goes inside the Android app.
import {build} from 'esbuild';
import {cpSync, readFileSync, rmSync, writeFileSync, mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = `${root}www/`;
rmSync(out, {recursive: true, force: true});
mkdirSync(`${out}data`, {recursive: true});
for (const f of ['styles.css', 'js', 'vendor', 'fonts', 'data/bullets.json', 'data/factory.json', 'data/LICENSE.md', 'icons/icon.svg']) cpSync(root + f, out + f, {recursive: true});
await build({entryPoints: [`${root}native/bridge.js`], bundle: true, format: 'iife', minify: true, outfile: `${out}bridge.js`});
// The bridge has to run before the app, and the app has no use for a web manifest or a second offline copy.
const html = readFileSync(`${root}index.html`, 'utf8')
  .replace(/<link rel="(manifest|apple-touch-icon)"[^>]*>\n/g, '')
  .replace('<script type="module" src="js/app.js">', '<script src="bridge.js"></script>\n<script type="module" src="js/app.js">');
writeFileSync(`${out}index.html`, html);
