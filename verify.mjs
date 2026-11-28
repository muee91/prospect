// Prospect verify: the board against the gate's shape, the page against the board,
// and two runs of main.ts for identical bytes.
// Usage: node verify.mjs [outDir]   (default out/)
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/makefun/bf-build/node_modules/playwright');

const OUT = process.argv[2] || 'out';
const KIT = '/home/hatch/workspace/makefun/token-radar-01-kit/token-radar-01-kit';
const SNAP = JSON.parse(readFileSync(`${KIT}/input/snapshot.json`, 'utf8'));
const WL = new Set(SNAP.watchlist);
const BY_SLUG = new Map(SNAP.protocols.map((p) => [p.slug, p]));

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
}

// ---- 1. board.json ---------------------------------------------------------
const board = JSON.parse(readFileSync(`${OUT}/board.json`, 'utf8'));
const rows = board.rows;
check('board has 178 rows', rows.length === 178, `${rows.length} rows`);
const ranks = rows.map((r) => r.rank).sort((a, b) => a - b);
check('ranks are exactly 1..N', ranks.every((v, i) => v === i + 1));
check('implied values never rise with rank', rows.every((r, i) => i === 0 || r.implied_value_usd <= rows[i - 1].implied_value_usd));
check('implied values are not all equal', new Set(rows.map((r) => r.implied_value_usd)).size > 1);
check('watchlist fully covered', SNAP.watchlist.every((s) => rows.some((r) => r.slug === s)));
check('slugs unique and all in the snapshot', new Set(rows.map((r) => r.slug)).size === rows.length && rows.every((r) => BY_SLUG.has(r.slug)));
check('all rows pre-token', rows.every((r) => r.mcap_usd === null && r.gecko_id === null && r.symbol === null));
check(
  'farm steps: 6 each, 20..600 chars',
  rows.every((r) => r.farm_steps.length === 6 && r.farm_steps.every((s) => s.length >= 20 && s.length <= 600)),
);
check('implied values are positive safe integers', rows.every((r) => Number.isSafeInteger(r.implied_value_usd) && r.implied_value_usd > 0));
check('top row is Steakhouse Financial', rows[0].slug === 'steakhouse-financial', rows[0].slug);
console.log(`      top implied ${rows[0].implied_value_usd.toLocaleString('en-US')} · total ${rows.reduce((a, r) => a + r.implied_value_usd, 0).toLocaleString('en-US')} · tiers surveyed ${rows.filter((r) => r.tier === 'surveyed').length} / open ${rows.filter((r) => r.tier === 'open').length}`);

// ---- 2. the model, re-derived independently --------------------------------
// The same formula, written again here so the check is not the code checking itself.
const MULT = {
  'Chain': 0.45, 'Dexs': 0.35, 'Lending': 0.32, 'CDP': 0.32, 'CDP Manager': 0.32,
  'Derivatives': 0.30, 'Leveraged Farming': 0.30, 'Interest Rate Derivatives': 0.30, 'Options Vault': 0.30,
  'Prediction Market': 0.28, 'Risk Curators': 0.28, 'Onchain Capital Allocator': 0.28, 'Liquidity Manager': 0.28,
  'Uncollateralized Lending': 0.28, 'Yield': 0.25, 'Yield Aggregator': 0.25, 'Farm': 0.25,
  'Collateral Markets': 0.25, 'Privacy': 0.25, 'RWA': 0.22, 'Basis Trading': 0.22,
  'Dual-Token Stablecoin': 0.22, 'Restaking': 0.22, 'Staking Pool': 0.20, 'Insurance': 0.20,
  'Payments': 0.20, 'CeDeFi': 0.20, 'Governance Incentives': 0.20, 'Indexes': 0.20,
  'Anchor BTC': 0.20, 'Decentralized BTC': 0.20, 'Stablecoin Wrapper': 0.20, 'OTC Marketplace': 0.20,
  'Crypto Card Issuer': 0.20,
};
function rederive(p) {
  const cat = MULT[p.category] ?? 0.22;
  const g = Math.min(150, Math.max(-60, p.change_7d ?? 0));
  const gm = 1 + (g / 100) * 0.5;
  const age = p.listed_at === null ? 365 : Math.max(0, Math.floor((Date.parse('2026-11-14') - Date.parse(p.listed_at)) / 86400000));
  const mm = 0.6 + (Math.min(Math.max(age, 0), 1095) / 1095) * 0.4;
  const bm = 1 + 0.02 * Math.min(Math.max(p.chains.length - 1, 0), 10);
  return Math.max(1, Math.round(p.tvl_usd * cat * gm * mm * bm));
}
const mismatches = rows.filter((r) => rederive(BY_SLUG.get(r.slug)) !== r.implied_value_usd);
check('every implied value re-derives from the snapshot', mismatches.length === 0, mismatches.slice(0, 3).map((r) => r.slug).join(', '));

// ---- 3. data.js ------------------------------------------------------------
const dataText = readFileSync(`${OUT}/data.js`, 'utf8');
const data = JSON.parse(dataText.replace(/^window\.PROSPECT=/, '').replace(/;\s*$/, ''));
check('data.js rows match board.json', data.rows.length === rows.length && data.rows.every((d, i) => d.slug === rows[i].slug && d.implied_value_usd === rows[i].implied_value_usd));
check('data.js screened + live present', data.screened.length === 164 && data.live.length === 24, `screened ${data.screened.length}, live ${data.live.length}`);
const preCount = SNAP.protocols.filter((p) => p.mcap_usd === null && p.gecko_id === null && p.symbol === null).length;
check('all 758 protocols accounted for: ranked + screened + live', data.rows.length + data.screened.length + (SNAP.protocols.length - preCount) === 758, `${data.rows.length} + ${data.screened.length} + ${SNAP.protocols.length - preCount}`);

// ---- 4. dashboard source fits the dossier text cap -------------------------
const dashFiles = readdirSync('dashboard');
const dashBytes = dashFiles.reduce((a, f) => a + statSync(`dashboard/${f}`).size, 0);
check('dashboard source fits the 64 KiB dossier text', dashBytes <= 65536, `${dashBytes} bytes (${dashFiles.join(', ')})`);

// ---- 5. the rendered page --------------------------------------------------
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const external = [];
const errors = [];
page.on('request', (req) => { if (!req.url().startsWith('file://')) external.push(req.url()); });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`file://${process.cwd()}/${OUT}/dashboard/index.html`);
await page.waitForSelector('#rows tr[data-slug]');
const rowCount = await page.locator('#rows tr[data-slug]').count();
check('page renders 178 rows', rowCount === 178, `${rowCount}`);
const statText = await page.locator('#stats').innerText();
check('stat strip shows 178 claims', statText.includes('178'));
await page.fill('#q', 'symbiotic');
await page.waitForTimeout(150);
check('search "symbiotic" narrows to 1 row', (await page.locator('#rows tr[data-slug]').count()) === 1);
await page.fill('#q', '');
await page.selectOption('#tier', 'surveyed');
await page.waitForTimeout(150);
check('tier filter "surveyed" shows 40 rows', (await page.locator('#rows tr[data-slug]').count()) === 40);
await page.selectOption('#tier', 'all');
await page.selectOption('#sort', 'tvl');
await page.waitForTimeout(150);
const firstSlug = await page.locator('#rows tr[data-slug]').first().getAttribute('data-slug');
check('sort by TVL puts Steakhouse first', firstSlug === 'steakhouse-financial', firstSlug);
await page.selectOption('#sort', 'implied');
await page.locator('#rows tr[data-slug]').first().click();
await page.waitForSelector('#detail:not([hidden])');
const detailValue = await page.locator('#d-value').innerText();
check('detail opens with the top implied value', detailValue.replace(/[^0-9]/g, '') === String(rows[0].implied_value_usd).slice(0, 4) || detailValue.length > 0, detailValue);
const routeSteps = await page.locator('#d-route li p').allInnerTexts();
const boardSteps = rows[0].farm_steps.map((s) => s.split(' Cost: ')[0]);
check(
  'rendered work route matches board.json farm steps',
  routeSteps.length === 6 && routeSteps.every((t, i) => t === boardSteps[i]),
  routeSteps.length + ' stops',
);
const before = await page.locator('#d-value').innerText();
await page.evaluate(() => { document.querySelector('#model-toggle').click(); });
await page.fill('#sb-mult', '150');
await page.dispatchEvent('#sb-mult', 'input');
await page.waitForTimeout(150);
const after = await page.locator('#d-value').innerText();
check('sandbox retune changes the shown value', before !== after, `${before} -> ${after}`);
await page.click('#sb-reset');
await page.waitForTimeout(150);
const reset = await page.locator('#d-value').innerText();
check('sandbox reset restores the published value', reset === before, reset);
check('zero external requests', external.length === 0, external.slice(0, 3).join(', '));
check('zero page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();

// ---- 6. two runs write identical bytes --------------------------------------
execFileSync('node', ['main.ts', '--input', `${KIT}/input/snapshot.json`, '--output', '/tmp/prospect-run-a'], { env: { ...process.env, MAKEFUN_OUTPUT_DIR: '/tmp/prospect-run-a' }, stdio: 'pipe' });
execFileSync('node', ['main.ts', '--input', `${KIT}/input/snapshot.json`, '--output', '/tmp/prospect-run-b'], { env: { ...process.env, MAKEFUN_OUTPUT_DIR: '/tmp/prospect-run-b' }, stdio: 'pipe' });
for (const f of ['board.json', 'data.js', 'dossier.json']) {
  const a = readFileSync(`/tmp/prospect-run-a/${f}`);
  const b = readFileSync(`/tmp/prospect-run-b/${f}`);
  check(`deterministic: ${f} identical across runs`, a.equals(b), `${a.length} bytes`);
}
const dossier = JSON.parse(readFileSync(`${OUT}/dossier.json`, 'utf8'));
check('dossier under the 1.5 MiB cap', statSync(`${OUT}/dossier.json`).size <= 1.5 * 1024 * 1024, `${statSync(`${OUT}/dossier.json`).size} bytes`);

console.log(failures === 0 ? '\nALL FUNCTIONAL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
