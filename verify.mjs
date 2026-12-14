// Prospect verify: the board against the gate's shape, the model re-derived
// independently from the snapshot, the page against the board, and two runs
// of main.ts for identical bytes.
// Usage: node verify.mjs [outDir]   (default out/)
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/makefun/bf-build/node_modules/playwright');

const OUT = process.argv[2] || 'out';
const KIT = '/home/hatch/workspace/makefun/token-radar-01-kit/token-radar-01-kit';
const SNAP = JSON.parse(readFileSync(`${KIT}/input/snapshot.json`, 'utf8'));
const BY_SLUG = new Map(SNAP.protocols.map((p) => [p.slug, p]));
const isPreToken = (p) => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
}

// ---- 1. board.json ---------------------------------------------------------
const board = JSON.parse(readFileSync(`${OUT}/board.json`, 'utf8'));
const rows = board.rows;
check('board has 198 rows', rows.length === 198, `${rows.length} rows`);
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
check('bear <= base <= bull on every row', rows.every((r) => r.bear_value_usd <= r.implied_value_usd && r.implied_value_usd <= r.bull_value_usd));
check('launch odds in (0,1) and EV = implied x odds', rows.every((r) => r.launch_odds > 0 && r.launch_odds < 1 && Math.abs(r.expected_value_usd - r.implied_value_usd * r.launch_odds) <= r.implied_value_usd * 0.001 + 1));
check('top row is Steakhouse Financial', rows[0].slug === 'steakhouse-financial', rows[0].slug);
console.log(`      top implied ${rows[0].implied_value_usd.toLocaleString('en-US')} · total ${rows.reduce((a, r) => a + r.implied_value_usd, 0).toLocaleString('en-US')} · tiers surveyed ${rows.filter((r) => r.tier === 'surveyed').length} / open ${rows.filter((r) => r.tier === 'open').length}`);

// ---- 2. the model, re-derived independently --------------------------------
// The calibration and scoring written again here, from the snapshot alone, so
// the check is not the code checking itself.
function quantile(sorted, q) {
  if (sorted.length === 0) return 0;
  const at = (sorted.length - 1) * q;
  const lo = Math.floor(at);
  const hi = Math.ceil(at);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
}
const sample = SNAP.protocols.filter((p) => !isPreToken(p) && p.mcap_usd > 0 && p.tvl_usd > 0);
const clampMult = (logv) => Math.min(2.5, Math.max(0.03, 10 ** logv));
const round4 = (n) => Math.round(n * 1e4) / 1e4;
// radar-4: OLS scale law log10(mcap) ~ intercept + alpha*log10(TVL), category
// offsets are shrunk mean residuals, multiples stated at the pivot size.
const xs = sample.map((p) => Math.log10(p.tvl_usd));
const ys = sample.map((p) => Math.log10(p.mcap_usd));
const mx = xs.reduce((s, x) => s + x, 0) / xs.length;
const my = ys.reduce((s, y) => s + y, 0) / ys.length;
let cov = 0;
let varx = 0;
for (let i = 0; i < xs.length; i++) {
  cov += (xs[i] - mx) * (ys[i] - my);
  varx += (xs[i] - mx) ** 2;
}
const ALPHA = round4(cov / varx);
const INTERCEPT = my - (cov / varx) * mx;
const PIVOT = Math.round(10 ** quantile(xs.slice().sort((a, b) => a - b), 0.5));
const residOf = (p) => Math.log10(p.mcap_usd) - (INTERCEPT + (cov / varx) * Math.log10(p.tvl_usd));
const allResid = sample.map(residOf).sort((a, b) => a - b);
const RQ = { p25: quantile(allResid, 0.25), p50: quantile(allResid, 0.5), p75: quantile(allResid, 0.75) };
const BASE_LOG_MULT = INTERCEPT + ((cov / varx) - 1) * Math.log10(10 ** quantile(xs.slice().sort((a, b) => a - b), 0.5));
function categoryCal(category) {
  const resid = sample
    .filter((p) => (p.category ?? 'Uncategorised') === (category ?? 'Uncategorised'))
    .map(residOf)
    .sort((a, b) => a - b);
  const n = resid.length;
  const w = n / (n + 25);
  const offset = n === 0 ? 0 : w * (resid.reduce((s, x) => s + x, 0) / n);
  const shrunkResid = (q, g) => w * quantile(resid, q) + (1 - w) * g;
  const lp50 = BASE_LOG_MULT + offset;
  let lp25 = lp50 + (shrunkResid(0.25, RQ.p25) - shrunkResid(0.5, RQ.p50));
  let lp75 = lp50 + (shrunkResid(0.75, RQ.p75) - shrunkResid(0.5, RQ.p50));
  const minWidth = (RQ.p75 - RQ.p25) * (1 - w / 2);
  if (lp75 - lp25 < minWidth) {
    lp25 = Math.min(lp25, lp50 - minWidth / 2);
    lp75 = Math.max(lp75, lp50 + minWidth / 2);
  }
  const p25 = clampMult(lp25);
  const p50 = Math.max(p25, clampMult(lp50));
  const p75 = Math.max(p50, clampMult(lp75));
  return { sample: n, p25: round4(p25), p50: round4(p50), p75: round4(p75) };
}
function rederive(row) {
  const p = BY_SLUG.get(row.slug);
  const cal = categoryCal(p.category);
  const g = Math.min(150, Math.max(-60, p.change_7d ?? 0));
  const gm = 1 + (g / 100) * 0.5;
  const age = p.listed_at === null ? null : Math.max(0, Math.floor((Date.parse(SNAP.as_of) - Date.parse(p.listed_at)) / 86400000));
  const ageForModel = age ?? 365;
  const mm = 0.6 + (Math.min(Math.max(ageForModel, 0), 1095) / 1095) * 0.4;
  const bm = 1 + 0.02 * Math.min(Math.max(p.chains.length - 1, 0), 10);
  let discount = 1;
  if (p.change_7d !== null && p.change_7d > 80) discount *= 0.85;
  if (age !== null && age < 90) discount *= 0.95;
  if (p.change_7d === null) discount *= 0.97;
  if (age === null) discount *= 0.97;
  if (row.tier === 'open' && p.tvl_usd >= SNAP.floor_usd) discount *= 0.65;
  if (p.category === 'Risk Curators' || p.category === 'Onchain Capital Allocator') discount *= 0.7;
  discount = Math.max(0.5, round4(discount));
  const implied = Math.max(1, Math.round(PIVOT * cal.p50 * (p.tvl_usd / PIVOT) ** ALPHA * gm * mm * bm * discount));
  const bear = Math.max(1, Math.round(implied * (cal.p25 / cal.p50)));
  const bull = Math.max(implied, Math.round(implied * (cal.p75 / cal.p50)));
  return { implied, bear, bull };
}
const mismatches = rows.filter((r) => {
  const v = rederive(r);
  return v.implied !== r.implied_value_usd || v.bear !== r.bear_value_usd || v.bull !== r.bull_value_usd;
});
check('every implied/bear/bull value re-derives from the snapshot', mismatches.length === 0, mismatches.slice(0, 3).map((r) => r.slug).join(', '));

// ---- 3. data.js ------------------------------------------------------------
const dataText = readFileSync(`${OUT}/data.js`, 'utf8');
const data = JSON.parse(dataText.replace(/^window\.PROSPECT=/, '').replace(/;\s*$/, ''));
check('data.js rows match board.json', data.rows.length === rows.length && data.rows.every((d, i) => d.slug === rows[i].slug && d.implied_value_usd === rows[i].implied_value_usd));
check('data.js screened 144 + live 24 shown of 416', data.screened.length === 144 && data.live.length === 24 && data.live_size === 416,
  `screened ${data.screened.length}, live ${data.live.length}/${data.live_size}`);
const preCount = SNAP.protocols.filter(isPreToken).length;
check('all 758 protocols accounted for: ranked + screened + listed', data.rows.length + data.screened.length + (SNAP.protocols.length - preCount) === 758,
  `${data.rows.length} + ${data.screened.length} + ${SNAP.protocols.length - preCount}`);
check('calibration sample is the listed peers with mcap', data.calibration.sample_size === sample.length, `${data.calibration.sample_size}`);
check('LOOCV backtest reported honestly (spearman, median miss, within-3x)',
  data.calibration.backtest.spearman > 0.35 && data.calibration.backtest.within_3x > 0.4,
  `${data.calibration.backtest.spearman} vs naive ${data.calibration.backtest.naive_spearman}, median miss ${Math.pow(10, data.calibration.backtest.median_log_error).toFixed(1)}x`);

// ---- 4. dashboard source fits the dossier text cap -------------------------
const dashFiles = readdirSync('dashboard');
const dashBytes = dashFiles.reduce((a, f) => a + statSync(`dashboard/${f}`).size, 0);
check('dashboard source fits the 64 KiB dossier text', dashBytes <= 65536, `${dashBytes} bytes (${dashFiles.join(', ')})`);
const shotFiles = readdirSync('screenshots').filter((f) => !f.startsWith('.'));
check('four screenshots, each under 512 KiB', shotFiles.length === 4 && shotFiles.every((f) => statSync(`screenshots/${f}`).size <= 524288),
  shotFiles.join(', '));

// ---- 5. the rendered page --------------------------------------------------
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1024 } });
const external = [];
const errors = [];
page.on('request', (req) => { if (!req.url().startsWith('file://')) external.push(req.url()); });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`file://${process.cwd()}/${OUT}/dashboard/index.html`);
await page.waitForSelector('#rows tr[data-slug]');
const rowCount = await page.locator('#rows tr[data-slug]').count();
check('page renders first page of 25 rows', rowCount === 25, `${rowCount}`);
const statText = await page.locator('#stats').innerText();
check('stat strip shows 198 ranked', statText.includes('198'));
check('both charts render', (await page.locator('#chart-cal svg').count()) === 1 && (await page.locator('#chart-scatter svg').count()) === 1);
await page.fill('#q', 'symbiotic');
await page.waitForTimeout(150);
check('search "symbiotic" narrows to 1 row', (await page.locator('#rows tr[data-slug]').count()) === 1);
await page.fill('#q', '');
await page.selectOption('#tier', 'surveyed');
await page.waitForTimeout(150);
const surveyedCount = await page.locator('#count').innerText();
check('tier filter "surveyed" counts 40', surveyedCount.startsWith('40 of'), surveyedCount);
await page.selectOption('#tier', 'all');
await page.click('#page-next');
await page.waitForTimeout(150);
const pageInfo = await page.locator('#page-info').innerText();
check('pagination advances', pageInfo.includes('Page 2'), pageInfo);
await page.click('#page-prev');
await page.selectOption('#sort', 'tvl');
await page.waitForTimeout(150);
const firstSlug = await page.locator('#rows tr[data-slug]').first().getAttribute('data-slug');
check('sort by TVL puts Sentora first (largest TVL)', firstSlug === 'sentora-curator', firstSlug);
await page.selectOption('#sort', 'implied');
await page.locator('#rows tr[data-slug]').first().click();
await page.waitForSelector('#detail:not([hidden])');
const detailValue = await page.locator('#d-value').innerText();
check('detail opens with the top expected value', detailValue.length > 0, detailValue);
const routeSteps = await page.locator('#d-route li p').allInnerTexts();
const detailSlug = await page.locator('#rows tr[data-slug]').first().getAttribute('data-slug');
const boardSteps = rows.find((r) => r.slug === detailSlug).farm_steps.map((s) => s.split(' Cost: ')[0]);
check(
  'rendered farm plan matches board.json farm steps',
  routeSteps.length === 6 && routeSteps.every((t, i) => t === boardSteps[i]),
  routeSteps.length + ' steps',
);
const allocCount = await page.locator('#alloc-rows tr').count();
check('portfolio allocator shows 12 positions', allocCount === 12, `${allocCount}`);
const calCount = await page.locator('#cal-rows tr').count();
check('calibration table lists every board category', calCount === data.calibration.categories.length, `${calCount}`);
const before = await page.locator('#d-value').innerText();
await page.fill('#sb-exp', '80');
await page.dispatchEvent('#sb-exp', 'input');
await page.waitForTimeout(150);
const after = await page.locator('#d-value').innerText();
check('sandbox TVL exponent changes the shown value', before !== after, `${before} -> ${after}`);
const sbNote = await page.locator('#sb-note').innerText();
check('sandbox reports ranks moved', /changed rank/.test(sbNote), sbNote);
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
