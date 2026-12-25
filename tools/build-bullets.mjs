// Builds data/bullets.json, the bullet library that ships inside the app.
//   node tools/build-bullets.mjs <ballistics-bullets checkout> <ammolytics/projectiles checkout>
// The first source is the main list (CC BY-SA 4.0). The second fills in Sierra rifle bullets (MIT).
import {execFileSync} from 'node:child_process';
import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const [main, sierra] = process.argv.slice(2);
if (!main || !sierra) throw new Error('usage: node tools/build-bullets.mjs <ballistics-bullets> <projectiles>');
const git = (dir, ...a) => execFileSync('git', ['-C', dir, 'log', '-1', ...a], {encoding: 'utf8'}).trim();

const bullets = [];
for (const f of readdirSync(join(main, 'bullets')).filter(f => f.endsWith('.json')).sort()) {
  const d = JSON.parse(readFileSync(join(main, 'bullets', f), 'utf8'));
  for (const {id, name, diameter_in, weight_gr, bc} of d.bullets) bullets.push({maker: d.maker, id, name, diameter_in, weight_gr, bc});
}

function csv(text) {
  const rows = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); }
    else cell += c;
  }
  if (cell) rows.at(-1).push(cell);
  const [head, ...body] = rows.filter(r => r.length > 1);
  return body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

const word = s => s.toLowerCase().replace(/[^a-z]/g, '');
const have = bullets.filter(b => b.maker === 'Sierra');
for (const r of csv(readFileSync(join(sierra, 'data/sierra.csv'), 'utf8'))) {
  if (r.type !== 'rifle') continue;
  const diameter_in = Number(r.diameter_in), weight_gr = Number(r.weight_gr);
  if (have.some(b => b.diameter_in === diameter_in && b.weight_gr === weight_gr && word(b.name).includes(word(r.product_name)))) continue;
  // Sierra gives a G1 number for each speed range: [lowest speed, number].
  const bands = [...r.bc_fn.matchAll(/"(\.\d+)"\s*:\s*\[\s*(\d+)\s*,\s*(\d+|null)\s*\]/g)]
    .map(([, bc, a, b]) => [b === 'null' ? Number(a) : Math.min(a, b), Number(bc)])
    .sort((a, b) => b[0] - a[0]);
  const flat = Number(r.bc_g1) || bands[0]?.[1];
  if (!flat) continue;
  const shape = (r.name.split(/ gr\.? /)[1] ?? '').replace(r.product_name, '').trim();
  bullets.push({
    maker: 'Sierra', id: `sierra-${r.sku.toLowerCase()}`, name: `${r.product_name} ${shape}`.trim(),
    diameter_in, weight_gr, bc: {g1: flat}, ...(bands.length > 1 && {g1_by_speed: bands}), extra: true,
  });
}

// Two starting loads use bullets neither list has. Numbers are the ones in js/presets.js.
for (const [id, diameter_in, weight_gr, g7] of [['hornady-eld-x-243-90', 0.243, 90, 0.206], ['hornady-eld-x-224-80', 0.224, 80, 0.244]]) {
  if (!bullets.some(b => b.id === id)) bullets.push({maker: 'Hornady', id, name: 'ELD-X', diameter_in, weight_gr, bc: {g7}, extra: true});
}

bullets.sort((a, b) => a.diameter_in - b.diameter_in || a.maker.localeCompare(b.maker) || a.weight_gr - b.weight_gr || a.name.localeCompare(b.name));
const version = Number(git(main, '--format=%ct'));
writeFileSync(new URL('../data/bullets.json', import.meta.url), JSON.stringify({
  format: 1, version, commit: git(main, '--format=%h'),
  license: 'CC-BY-SA-4.0, https://github.com/krzysztofgw-pl/ballistics-bullets',
  bullets,
}));
console.log(bullets.length, 'bullets,', bullets.filter(b => b.extra).length, 'added here, version', version);
