// Redraws every app icon from icons/icon.svg. Needs Playwright: node tools/icons.mjs [folder for the Google Play icon]
import {createRequire} from 'node:module';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const {chromium} = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)('playwright');
const root = fileURLToPath(new URL('../', import.meta.url)), res = root + 'android/app/src/main/res/';
const icon = readFileSync(root + 'icons/icon.svg', 'utf8');
const bare = icon.replace(/<path id="field".*\n/, '');
const clip = (svg, shape) => svg.replace('<g id="mark">', `<g clip-path="url(#edge)">$&`).replace('</svg>', '</g></svg>')
  .replace(/<path id="field"[^>]*>/, f => f.replace('<path', '<path clip-path="url(#edge)"')).replace('</defs>', `<clipPath id="edge">${shape}</clipPath></defs>`);
const circle = '<circle cx="256" cy="256" r="256"/>', square = '<rect width="512" height="512" rx="96"/>';
// Android masks adaptive icons: 72 of 108 units show at most, so the 512 unit mark sits in a 768 unit layer.
const layer = svg => svg.replace('viewBox="0 0 512 512"', 'viewBox="-128 -128 768 768"');

const browser = await chromium.launch(), page = await browser.newPage();
async function draw(file, px, svg, transparent = true) {
  await page.setViewportSize({width: px, height: px});
  await page.setContent(`<body style="margin:0">${svg.replace('<svg ', `<svg width="${px}" height="${px}" style="display:block" `)}`);
  writeFileSync(file, await page.screenshot({omitBackground: transparent}));
}
const mono = layer(bare).replace('</svg>', '<style>#mark path{fill:#000}</style></svg>');
for (const [density, scale] of Object.entries({mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4})) {
  const dir = `${res}mipmap-${density}/`;
  await draw(dir + 'ic_launcher_foreground.png', 108 * scale, layer(bare));
  await draw(dir + 'ic_launcher_monochrome.png', 108 * scale, mono);
  await draw(dir + 'ic_launcher.png', 48 * scale, clip(icon, square));
  await draw(dir + 'ic_launcher_round.png', 48 * scale, clip(icon, circle));
}
mkdirSync(res + 'drawable-xxxhdpi', {recursive: true});
await draw(res + 'drawable-xxxhdpi/splash_icon.png', 1152, layer(clip(bare, circle)));
for (const [name, px] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) await draw(`${root}icons/${name}.png`, px, icon, false);
if (process.argv[2]) await draw(process.argv[2] + '/play-icon-512.png', 512, icon);
await browser.close();
