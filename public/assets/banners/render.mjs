// Edit the self-contained .html.template files, then run: node public/assets/banners/render.mjs
// Fonts, wordmark and portrait are embedded, independent of unpublished site changes.
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
const out = new URL('./', import.meta.url);
const specs = [
  {name: 'github-hero', width: 1600, height: 640},
  {name: 'github-skills', width: 1600, height: 520},
  {name: 'linkedin-featured', width: 1200, height: 627},
];
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true,
});
try {
  for (const spec of specs) {
    const page = await browser.newPage({viewport: {width: spec.width, height: spec.height}, deviceScaleFactor: 1});
    await page.setContent(await readFile(new URL(`${spec.name}.html.template`, out), 'utf8'));
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(image => image.decode()));
    });
    const overflow = await page.locator('.copy,.roles,.column,.footer,.wordmark').evaluateAll(elements =>
      elements.filter(element => {
        const rect = element.getBoundingClientRect();
        return rect.right > innerWidth || rect.bottom > innerHeight || element.scrollWidth > element.clientWidth + 1;
      }).map(element => element.className));
    if (overflow.length) throw new Error(`${spec.name}: overflow in ${overflow}`);
    await page.screenshot({path: fileURLToPath(new URL(`${spec.name}.png`, out))});
    console.log(`${spec.name}: ${spec.width} × ${spec.height}; fonts, images and bounds OK`);
    await page.close();
  }
} finally {
  await browser.close();
}
