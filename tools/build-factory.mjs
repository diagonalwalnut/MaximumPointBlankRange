// Builds data/factory.json: box speeds from tools/factory-rows.txt, coefficients from the bullet library.
import {readFileSync, writeFileSync} from 'node:fs';

const at = p => new URL(p, import.meta.url);
const lib = JSON.parse(readFileSync(at('../data/bullets.json'))).bullets.filter(b => b.maker === 'Hornady');
// Bullets the library lacks, from https://www.hornady.com/bc. It lists no .224 80 grain ELD-X; the app's
// check against Hornady's published .22 Creedmoor table uses 0.244 for it, the same as the ELD Match.
const EXTRA = {'.224|80|ELD-X': {g7: 0.244}, '.224|80|ELD Match': {g7: 0.244}, '.243|90|ELD-X': {g7: 0.206}, '.243|103|ELD-X': {g7: 0.258}};
// Loads whose coefficient could not be confirmed are left out and listed when this runs.

const loads = [], missing = [];
for (const line of readFileSync(at('factory-rows.txt'), 'utf8').split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [cartridge, dia, weight, bullet, mv, barrel, item, from] = line.split('|');
  const found = lib.filter(b => b.diameter_in === +dia && b.weight_gr === +weight && b.name === bullet);
  const bc = found[0]?.bc ?? EXTRA[`${dia}|${weight}|${bullet}`];
  if (!bc) { missing.push(line); continue; }
  loads.push({
    id: `hornady-${item || `${cartridge}-${weight}`.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    maker: 'Hornady', cartridge, diameter_in: +dia, weight_gr: +weight, bullet, mv: +mv,
    ...(barrel && {barrel_in: +barrel}), ...(item && {item}),
    model: bc.g7 ? 'G7' : 'G1', bc: bc.g7 ?? bc.g1, source: from === 'page' ? 'page' : 'chart',
  });
}
if (missing.length) console.log(`left out, no coefficient:\n${missing.join('\n')}`);
writeFileSync(at('../data/factory.json'), JSON.stringify({checked: '2026-12-25', loads}, null, 0) + '\n');
console.log(loads.length, 'loads');
