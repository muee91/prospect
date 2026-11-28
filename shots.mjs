// Prospect shots: three screenshots of the rendered page, 1440x900, JPEG.
// 1-board: the claim map. 2-detail: the claim file for rank 1. 3-filtered: the map filtered.
// Usage: node shots.mjs [outDir] [shotsDir]   (defaults out/ screenshots/)
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/makefun/bf-build/node_modules/playwright');

const OUT = process.argv[2] || 'out';
const SHOTS = process.argv[3] || 'screenshots';
mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const base = `file://${process.cwd()}/${OUT}/dashboard/index.html`;

// 1 — the claim map
await page.goto(base);
await page.waitForSelector('#rows tr[data-slug]');
await page.waitForTimeout(400);
await page.screenshot({ path: `${SHOTS}/1-board.jpg`, type: 'jpeg', quality: 80 });

// 2 — the claim file for rank 1 (the ?s= query forces a full reload: a bare hash
// change is a same-document navigation and would not re-run the page)
await page.goto(`${base}?s=2#detail=steakhouse-financial`);
await page.waitForSelector('#detail:not([hidden])');
await page.waitForTimeout(400);
await page.evaluate(() => document.querySelector('#detail').scrollIntoView({ block: 'start' }));
await page.waitForTimeout(300);
await page.screenshot({ path: `${SHOTS}/2-detail.jpg`, type: 'jpeg', quality: 80 });

// 3 — the set-aside territory: the 164 screened-out protocols with their reasons,
// filtered to one reason so the filter and the count are seen to work. A different
// thing from the board shot entirely — the honesty story, not another slice of the table.
await page.goto(`${base}?s=3`);
await page.waitForSelector('#screened li');
await page.evaluate(() => {
  const sel = document.querySelector('#screened-reason');
  sel.value = 'category';
  sel.dispatchEvent(new Event('change'));
});
await page.waitForTimeout(400);
await page.evaluate(() => document.querySelector('#screened-box').scrollIntoView({ block: 'start' }));
await page.waitForTimeout(300);
await page.screenshot({ path: `${SHOTS}/3-filtered.jpg`, type: 'jpeg', quality: 80 });

await browser.close();
console.log('shots: 1-board.jpg, 2-detail.jpg, 3-filtered.jpg in', SHOTS);
