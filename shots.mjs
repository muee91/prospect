// Prospect shots: four screenshots of the rendered page, 1440x900, JPEG.
// 1-overview: KPIs, calibration chart, scatter, top of the board.
// 2-detail: factor breakdown and farm plan for rank 1.
// 3-portfolio: Kelly-lite allocator with a compare tray loaded.
// 4-calibration: backtest evidence and the category multiple table.
// Usage: node shots.mjs [outDir] [shotsDir]   (defaults out/ screenshots/)
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/makefun/bf-build/node_modules/playwright');

const OUT = process.argv[2] || 'out';
const SHOTS = process.argv[3] || 'screenshots';
mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1024 }, deviceScaleFactor: 1 });
const base = `file://${process.cwd()}/${OUT}/dashboard/index.html`;

// 1 — overview: hero, KPIs, both charts, sandbox and the head of the board
await page.goto(base);
await page.waitForSelector('#rows tr[data-slug]');
await page.waitForTimeout(500);
await page.screenshot({ path: `${SHOTS}/1-overview.jpg`, type: 'jpeg', quality: 82 });

// 2 — detail for rank 1 (the ?s= query forces a full reload: a bare hash
// change is a same-document navigation and would not re-run the page)
await page.goto(`${base}?s=2#detail=steakhouse-financial`);
await page.waitForSelector('#detail:not([hidden])');
await page.waitForTimeout(500);
await page.evaluate(() => document.querySelector('#detail').scrollIntoView({ behavior: 'instant', block: 'start' }));
await page.waitForTimeout(300);
await page.screenshot({ path: `${SHOTS}/2-detail.jpg`, type: 'jpeg', quality: 82 });

// 3 — portfolio allocator with three protocols in the compare tray
await page.goto(`${base}?s=3#panel=portfolio&compare=steakhouse-financial,polymarket-international,usdd`);
await page.waitForSelector('#alloc-rows tr');
await page.waitForTimeout(500);
await page.evaluate(() => document.querySelector('#portfolio').scrollIntoView({ behavior: 'instant', block: 'start' }));
await page.waitForTimeout(300);
await page.screenshot({ path: `${SHOTS}/3-portfolio.jpg`, type: 'jpeg', quality: 82 });

// 4 — calibration and backtest evidence
await page.goto(`${base}?s=4#panel=calibration`);
await page.waitForSelector('#cal-rows tr');
await page.waitForTimeout(500);
await page.evaluate(() => document.querySelector('#calibration').scrollIntoView({ behavior: 'instant', block: 'start' }));
await page.waitForTimeout(300);
await page.screenshot({ path: `${SHOTS}/4-calibration.jpg`, type: 'jpeg', quality: 82 });

await browser.close();
console.log('shots: 1-overview.jpg, 2-detail.jpg, 3-portfolio.jpg, 4-calibration.jpg in', SHOTS);
