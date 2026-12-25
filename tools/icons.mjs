// Redraws the Android launcher icons from the app's mark. Needs Playwright: node tools/icons.mjs
import {createRequire} from 'node:module';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const {chromium} = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)('playwright');
const res = fileURLToPath(new URL('../android/app/src/main/res/', import.meta.url));
const mark = `<path d="M72 336C190 128 312 110 440 336" fill="none" stroke="#17130f" stroke-width="30" stroke-linecap="round"/>
  <path d="M40 256h432" stroke="#17130f" stroke-width="8" stroke-dasharray="14 22"/><circle cx="440" cy="336" r="30" fill="#17130f"/>`;
// Android masks adaptive icons: only the middle 66 of 108 units are sure to show.
const art = {
  ic_launcher_foreground: [108, `<svg viewBox="-128 -128 768 768">${mark}</svg>`],
  ic_launcher: [48, `<svg viewBox="0 0 512 512"><rect width="512" height="512" rx="96" fill="#ff6b1a"/>${mark}</svg>`],
  ic_launcher_round: [48, `<svg viewBox="-32 -32 576 576"><circle cx="256" cy="256" r="288" fill="#ff6b1a"/>${mark}</svg>`],
};
const browser = await chromium.launch(), page = await browser.newPage();
for (const [density, scale] of Object.entries({mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4})) {
  for (const [name, [dp, svg]] of Object.entries(art)) {
    const px = Math.round(dp * scale);
    await page.setViewportSize({width: px, height: px});
    await page.setContent(`<body style="margin:0">${svg.replace('<svg ', `<svg width="${px}" height="${px}" style="display:block" `)}`);
    writeFileSync(`${res}mipmap-${density}/${name}.png`, await page.screenshot({omitBackground: true}));
  }
}
await browser.close();
