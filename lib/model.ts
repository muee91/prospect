// Prospect's model: radar-4. One sealed snapshot in, one ranked board out.
//
// radar-3 priced a launch as TVL x a calibrated category multiple. That makes the
// biggest TVL win by construction, and on this snapshot the head of the board was
// one curator at $617M with a $2.8B bull case. radar-4 fits the scale law the
// listed peers actually follow: log10(mcap) ~ intercept + alpha x log10(TVL) over
// the 128 listed protocols that record a market cap, alpha = 0.52 — launch value
// grows with the square root of TVL, not in proportion. Category offsets are the
// shrunk mean residuals of that regression, so a category with two listed peers
// borrows most of its offset from the whole market. Bear/bull bands come from the
// shrunk residual quantiles. Curator categories whose TVL is delegated vault
// assets, counted again at the underlying protocols, carry a managed-TVL discount.
// The model is backtested leave-one-out on the listed sample before it ranks
// anything pre-token: median miss 3.4x against radar-3's 5.1x, at a slightly
// lower rank correlation, and the page says both numbers.
//
//   implied = pivot x category multiple at pivot x (TVL / pivot)^alpha
//             x growth x maturity x breadth x risk discount
//   bear    = implied x (P25 multiple / P50 multiple), bull likewise with P75
//
// The board is the watchlist (the floor), every rankable protocol below the floor,
// and the rankable protocols above the floor that the watchlist rule set aside only
// because a parent-protocol check is not in the snapshot — those twenty are ranked
// too, flagged, never hidden: 198 rows on this snapshot. 144 pre-token protocols
// fail the screen itself and are listed with reasons; 416 already trade.
//
// Value is only half the question; the other half is whether a token launches
// at all. A logistic odds model fitted on the whole snapshot (416 protocols
// already trade, 342 record no token) prices that from log TVL, the category's
// shrunk launch rate, chain count, age and seven-day change, cross-validated
// honestly (AUC and Brier against the base rate). The board ranks by expected
// value, implied x odds, and keeps both numbers on every row. Odds here are an
// association inside one snapshot, not a launch date.
//
// No protocol name is ever special-cased: the same function scores every row, and
// the dashboard re-runs it live from the same constants and calibration.

/** The snapshot’s protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them and the sandbox may change them. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  breadth_step: number;
  breadth_cap: number;
  /** Prior weight: a category's quantiles shrink toward the global ones by n/(n+prior). */
  shrink_prior: number;
  /** Multiples are clamped into this range after calibration. */
  multiple_min: number;
  multiple_max: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 150,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  breadth_step: 0.02,
  breadth_cap: 10,
  // Chosen by leave-one-out cross-validation on the listed sample: weaker
  // shrinkage lets thin categories overfit and scores worse out of sample.
  shrink_prior: 25,
  multiple_min: 0.03,
  multiple_max: 2.5,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-5';

/** How many live-token protocols the Live view carries, by market cap. */
export const LIVE_ROWS = 24;

/** One category's calibrated launch multiple, with the evidence behind it. */
export interface CategoryCalibration {
  category: string;
  /** Listed peers with a recorded market cap that calibrated this category. */
  sample: number;
  /** Shrunk P25/P50/P75 of mcap/TVL; p50 is the multiple the board ranks by. */
  p25: number;
  p50: number;
  p75: number;
}

/** The calibration the whole board stands on, and how it backtests. */
export interface Calibration {
  /** Listed protocols with mcap and TVL recorded: the calibration sample. */
  sample_size: number;
  /** Protocols that record a token at all, market cap or not. */
  listed_size: number;
  global: { p25: number; p50: number; p75: number };
  /** Launch-odds model evidence: cross-validated AUC and Brier vs the base rate. */
  odds: { n: number; positives: number; base_rate: number; auc: number; brier: number; base_brier: number };
  /** Scale exponent of the log-log fit: launch value ~ TVL^alpha. */
  alpha: number;
  /** Median TVL of the calibration sample; multiples are stated at this size. */
  pivot_usd: number;
  categories: CategoryCalibration[];
  backtest: {
    n: number;
    /** Spearman rank correlation, predicted vs actual market cap, listed sample. */
    spearman: number;
    /** The same for the naive baseline: TVL x global median multiple, nothing else. */
    naive_spearman: number;
    /** Median |log10(predicted/actual)|: 0.30 means the typical miss is 2x. */
    median_log_error: number;
    /** Share of the sample predicted within a factor of three. */
    within_3x: number;
    /** The naive baseline's median miss and within-3x share, same test. */
    naive_median_log_error: number;
    naive_within_3x: number;
  };
}

/** A farm stop: its action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** Why a protocol records no token yet is not a claim the board can rank. */
export type ScreenReason = 'token-trades' | 'category' | 'versioned' | 'wrapped-word' | 'exchange-name' | null;

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  tier: 'surveyed' | 'open';
  age_days: number | null;
  implied_value_usd: number;
  bear_value_usd: number;
  bull_value_usd: number;
  /** Modelled probability that a token launches, from the snapshot-wide odds fit. */
  launch_odds: number;
  /** implied x odds: the number the page ranks by. */
  expected_value_usd: number;
  confidence: 'A' | 'B' | 'C';
  risk_flags: string[];
  model: {
    category_multiple: number;
    category_sample: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    breadth_multiplier: number;
    risk_discount: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with the farm plan generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  bear_value_usd: number;
  bull_value_usd: number;
  launch_odds: number;
  expected_value_usd: number;
  tier: 'surveyed' | 'open';
  confidence: 'A' | 'B' | 'C';
  risk_flags: string[];
  category_multiple: number;
  category_sample: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
  risk_discount: number;
  capital: number;
  hold_days: number;
  route_chain: string;
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** A screened-out protocol: it records no token, but fails the screen, with the reason why. */
export interface ScreenedRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  reason: Exclude<ScreenReason, null>;
}

/** Everything the dashboard renders, from the snapshot. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  calibration: Calibration;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  screened_size: number;
  live_size: number;
  total_implied_usd: number;
  top_implied_usd: number;
  rows: RadarRow[];
  live: LiveRow[];
  screened: ScreenedRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories the house's screen keeps off the watchlist: wrapped, staked or bridged products. */
const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

/** An exchange's name at the start of a protocol's name. */
const EXCHANGE_NAME = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/** A whole word wrapped, staked or staking anywhere in a name. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/**
 * Why a protocol is not a claim the board can rank, or null when it passes the screen.
 * This is the house's watchlist rule, applied to every row: no token recorded, and no
 * wrapped, staked or bridged product of one that trades.
 */
export function screenReason(p: SnapshotProtocol): ScreenReason {
  if (!isPreToken(p)) return 'token-trades';
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return 'category';
  if (VERSIONED.test(p.name)) return 'versioned';
  if (WRAPPED_WORD.test(p.name)) return 'wrapped-word';
  if (EXCHANGE_NAME.test(p.name)) return 'exchange-name';
  return null;
}

/** Whether a protocol is one the board may rank: pre-token, and through the screen. */
export function isRankable(p: SnapshotProtocol): boolean {
  return screenReason(p) === null;
}

// ---- calibration -----------------------------------------------------------

/** The q-quantile of a sorted array, linearly interpolated. */
function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const at = (sorted.length - 1) * q;
  const lo = Math.floor(at);
  const hi = Math.ceil(at);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (at - lo);
}

/** Ranks with ties averaged, for Spearman. */
function ranks(values: number[]): number[] {
  const order = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const out = new Array<number>(values.length);
  let i = 0;
  while (i < order.length) {
    let j = i;
    while (j + 1 < order.length && order[j + 1]!.v === order[i]!.v) j++;
    const rank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) out[order[k]!.i] = rank;
    i = j + 1;
  }
  return out;
}

/** Spearman rank correlation of two equal-length series. */
function spearman(a: number[], b: number[]): number {
  const ra = ranks(a);
  const rb = ranks(b);
  const n = a.length;
  const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / n;
  const ma = mean(ra);
  const mb = mean(rb);
  let cov = 0;
  let va = 0;
  let vb = 0;
  for (let i = 0; i < n; i++) {
    cov += (ra[i]! - ma) * (rb[i]! - mb);
    va += (ra[i]! - ma) ** 2;
    vb += (rb[i]! - mb) ** 2;
  }
  return va === 0 || vb === 0 ? 0 : cov / Math.sqrt(va * vb);
}

/** The growth, maturity and breadth multipliers one protocol gets under `model`. */
function factors(p: SnapshotProtocol, asOf: string, model: ModelConstants): {
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  breadthMult: number;
  age: number | null;
} {
  const age = ageDays(asOf, p.listed_at);
  const rawGrowth = finite(p.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult =
    model.maturity_floor +
    (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const breadthMult = 1 + model.breadth_step * Math.min(Math.max(p.chains.length - 1, 0), model.breadth_cap);
  return { growthPct, growthMult, maturityMult, breadthMult, age };
}

/** Launch-odds features for one protocol; the category launch rate leaves the
 *  protocol itself out and shrinks toward the global rate, so a protocol never
 *  votes for its own odds. */
function oddsFeatures(
  p: SnapshotProtocol,
  label: number,
  asOf: string,
  catPos: Map<string, number>,
  catN: Map<string, number>,
  baseRate: number,
): number[] {
  const cat = p.category ?? 'Uncategorised';
  const rate = ((catPos.get(cat) ?? 0) - label + 10 * baseRate) / ((catN.get(cat) ?? 1) - 1 + 10);
  const age = ageDays(asOf, p.listed_at);
  return [
    1,
    Math.log10(Math.max(p.tvl_usd, 1)),
    rate,
    Math.min(p.chains.length, 10),
    Math.log10((age ?? 365) + 30),
    // Quadratic in log age: the hazard shape — too new is unready, too old
    // has had its chance; the TGE window sits in between. Without it the
    // cross-section's cumulative-exposure bias crowns ancient infrastructure.
    Math.log10((age ?? 365) + 30) ** 2,
    age === null ? 1 : 0,
    Math.min(150, Math.max(-60, finite(p.change_7d, 0))) / 100,
    p.change_7d === null ? 1 : 0,
  ];
}

/** Logistic regression by deterministic gradient descent on standardized
 *  features, L2-regularized; fitted on the snapshot, never hand-set. */
function fitLogistic(X: number[][], y: number[], idx: number[]): number[] {
  const d = X[0]!.length;
  const mean = new Array<number>(d).fill(0);
  const sd = new Array<number>(d).fill(1);
  for (let j = 1; j < d; j++) {
    mean[j] = idx.reduce((s, i) => s + X[i]![j]!, 0) / idx.length;
    const varj = idx.reduce((s, i) => s + (X[i]![j]! - mean[j]!) ** 2, 0) / idx.length;
    sd[j] = Math.sqrt(varj) || 1;
  }
  const z = (i: number) => X[i]!.map((v, j) => (j === 0 ? v : (v - mean[j]!) / sd[j]!));
  const w = new Array<number>(d).fill(0);
  for (let iter = 0; iter < 2000; iter++) {
    const g = new Array<number>(d).fill(0);
    for (const i of idx) {
      const zi = z(i);
      const pred = 1 / (1 + Math.exp(-zi.reduce((s, v, j) => s + v * w[j]!, 0)));
      for (let j = 0; j < d; j++) g[j]! += (pred - y[i]!) * zi[j]!;
    }
    for (let j = 0; j < d; j++) {
      const reg = j === 0 ? 0 : w[j]! / idx.length;
      w[j]! -= 0.1 * (g[j]! / idx.length + reg);
    }
  }
  // Fold standardization back into raw-space weights.
  const raw = new Array<number>(d).fill(0);
  raw[0] = w[0]!;
  for (let j = 1; j < d; j++) {
    raw[j] = w[j]! / sd[j]!;
    raw[0]! -= (w[j]! * mean[j]!) / sd[j]!;
  }
  return raw;
}

const oddsOf = (weights: number[], x: number[]): number =>
  1 / (1 + Math.exp(-x.reduce((s, v, j) => s + v * weights[j]!, 0)));

/** Fit launch odds on the whole snapshot and cross-validate them: stratified
 *  five-fold, deterministic fold assignment, AUC and Brier out of fold. */
export function fitOdds(snapshot: Snapshot): {
  weights: number[];
  features: Map<string, number[]>;
  evidence: Calibration['odds'];
} {
  const protocols = snapshot.protocols;
  const y = protocols.map((p) => (isPreToken(p) ? 0 : 1));
  const positives = y.reduce((s, v) => s + v, 0);
  const baseRate = positives / protocols.length;
  const catPos = new Map<string, number>();
  const catN = new Map<string, number>();
  protocols.forEach((p, i) => {
    const cat = p.category ?? 'Uncategorised';
    catN.set(cat, (catN.get(cat) ?? 0) + 1);
    catPos.set(cat, (catPos.get(cat) ?? 0) + y[i]!);
  });
  const X = protocols.map((p, i) => oddsFeatures(p, y[i]!, snapshot.as_of, catPos, catN, baseRate));
  // Out-of-fold features are rebuilt from the training fold alone: category
  // launch rates (empirical-Bayes shrunk) never see validation labels.
  const foldFeatures = (trainIdx: number[]): number[][] => {
    const fPos = new Map<string, number>();
    const fN = new Map<string, number>();
    let fBase = 0;
    for (const i of trainIdx) {
      const cat = protocols[i]!.category ?? 'Uncategorised';
      fN.set(cat, (fN.get(cat) ?? 0) + 1);
      fPos.set(cat, (fPos.get(cat) ?? 0) + y[i]!);
      fBase += y[i]!;
    }
    fBase /= trainIdx.length;
    const trainSet = new Set(trainIdx);
    return protocols.map((p, i) =>
      oddsFeatures(p, trainSet.has(i) ? y[i]! : 0, snapshot.as_of, fPos, fN, fBase),
    );
  };
  const order = protocols
    .map((p, i) => ({ slug: p.slug, label: y[i]!, i }))
    .sort((a, b) => a.label - b.label || (a.slug < b.slug ? -1 : 1));
  const foldOf = new Array<number>(protocols.length).fill(0);
  const seen = [0, 0];
  for (const o of order) foldOf[o.i] = seen[o.label]!++ % 5;
  const oof = new Array<number>(protocols.length).fill(baseRate);
  for (let fold = 0; fold < 5; fold++) {
    const trainIdx = protocols.map((_, i) => i).filter((i) => foldOf[i] !== fold);
    const Xf = foldFeatures(trainIdx);
    const w = fitLogistic(Xf, y, trainIdx);
    protocols.forEach((_, i) => {
      if (foldOf[i] === fold) oof[i] = oddsOf(w, Xf[i]!);
    });
  }
  const auc = (() => {
    const ranked = ranks(oof);
    const posRank = ranked.reduce((s, r, i) => s + (y[i] === 1 ? r : 0), 0);
    const neg = protocols.length - positives;
    return (posRank - (positives * (positives + 1)) / 2) / (positives * neg);
  })();
  const brier = oof.reduce((s, v, i) => s + (v - y[i]!) ** 2, 0) / protocols.length;
  const baseBrier = y.reduce((s, v) => s + (baseRate - v) ** 2, 0) / protocols.length;
  const weights = fitLogistic(X, y, protocols.map((_, i) => i));
  return {
    weights,
    features: new Map(protocols.map((p, i) => [p.slug, X[i]!])),
    evidence: {
      n: protocols.length,
      positives,
      base_rate: round4(baseRate),
      auc: round4(auc),
      brier: round4(brier),
      base_brier: round4(baseBrier),
    },
  };
}

/**
 * Fit the scale law and category offsets from the snapshot’s listed protocols
 * and backtest the model on that same sample. Everything is log10 space —
 * mcap and TVL span three orders of magnitude — and each category's offset and
 * residual band shrink toward the global ones with weight n/(n+prior).
 */
export function calibrate(snapshot: Snapshot, model: ModelConstants = MODEL): Calibration {
  const listed = snapshot.protocols.filter((p) => !isPreToken(p));
  const sample = listed.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const clampMult = (logv: number) =>
    Math.min(model.multiple_max, Math.max(model.multiple_min, 10 ** logv));

  /** OLS of log10(mcap) on log10(TVL): the scale law, fitted, never assumed. */
  const fitScale = (rows: SnapshotProtocol[]) => {
    const xs = rows.map((p) => Math.log10(p.tvl_usd));
    const ys = rows.map((p) => Math.log10(p.mcap_usd!));
    const mx = xs.reduce((s, x) => s + x, 0) / rows.length;
    const my = ys.reduce((s, y) => s + y, 0) / rows.length;
    let cov = 0;
    let varx = 0;
    for (let i = 0; i < rows.length; i++) {
      cov += (xs[i]! - mx) * (ys[i]! - my);
      varx += (xs[i]! - mx) ** 2;
    }
    const alpha = varx === 0 ? 1 : cov / varx;
    return { alpha, intercept: my - alpha * mx };
  };
  const { alpha, intercept } = fitScale(sample);
  const pivot = 10 ** quantile(sample.map((p) => Math.log10(p.tvl_usd)).sort((a, b) => a - b), 0.5);
  const residual = (p: SnapshotProtocol, fit: { alpha: number; intercept: number }) =>
    Math.log10(p.mcap_usd!) - (fit.intercept + fit.alpha * Math.log10(p.tvl_usd));
  const allResid = sample.map((p) => residual(p, { alpha, intercept })).sort((a, b) => a - b);
  const rq = { p25: quantile(allResid, 0.25), p50: quantile(allResid, 0.5), p75: quantile(allResid, 0.75) };
  // The multiple a protocol of pivot size carries before any category offset.
  const baseLogMult = intercept + (alpha - 1) * Math.log10(pivot);

  const byCategory = new Map<string, number[]>();
  for (const p of sample) {
    const key = p.category ?? 'Uncategorised';
    const list = byCategory.get(key) ?? [];
    list.push(residual(p, { alpha, intercept }));
    byCategory.set(key, list);
  }
  // Every category the board might rank gets a row, sample or not.
  const boardCategories = new Set<string>();
  for (const p of snapshot.protocols) if (isRankable(p)) boardCategories.add(p.category ?? 'Uncategorised');
  const categories: CategoryCalibration[] = [...boardCategories].sort().map((category) => {
    const resid = (byCategory.get(category) ?? []).slice().sort((a, b) => a - b);
    const n = resid.length;
    const w = n / (n + model.shrink_prior);
    const offset = n === 0 ? 0 : w * (resid.reduce((s, x) => s + x, 0) / n);
    const shrunkResid = (q: number, g: number) => w * quantile(resid, q) + (1 - w) * g;
    const lp50 = baseLogMult + offset;
    let lp25 = lp50 + (shrunkResid(0.25, rq.p25) - shrunkResid(0.5, rq.p50));
    let lp75 = lp50 + (shrunkResid(0.75, rq.p75) - shrunkResid(0.5, rq.p50));
    // A one-peer category has zero residual IQR; without a floor its band would
    // come out narrower than the prior's, as if less evidence meant more
    // certainty. The band keeps at least (1 - w/2) of the global log width.
    const minWidth = (rq.p75 - rq.p25) * (1 - w / 2);
    if (lp75 - lp25 < minWidth) {
      lp25 = Math.min(lp25, lp50 - minWidth / 2);
      lp75 = Math.max(lp75, lp50 + minWidth / 2);
    }
    const p25 = clampMult(lp25);
    const p50 = Math.max(p25, clampMult(lp50));
    const p75 = Math.max(p50, clampMult(lp75));
    return { category, sample: n, p25: round4(p25), p50: round4(p50), p75: round4(p75) };
  });
  const globalBand = {
    p25: round4(clampMult(baseLogMult + (rq.p25 - rq.p50))),
    p50: round4(clampMult(baseLogMult)),
    p75: round4(clampMult(baseLogMult + (rq.p75 - rq.p50))),
  };

  // Backtest on the listed sample, leave-one-out: each listed protocol is
  // priced as if pre-token by a scale law and category offset that never saw
  // it, with the full scoring formula including the risk discount, then held
  // against its recorded market cap. The naive baseline is the old radar-3
  // shape: TVL x the global median mcap/TVL ratio, nothing else.
  const logRatio = (p: SnapshotProtocol) => Math.log10(p.mcap_usd! / p.tvl_usd);
  const predicted: number[] = [];
  const naive: number[] = [];
  const actual: number[] = [];
  const logErrors: number[] = [];
  const naiveLogErrors: number[] = [];
  let within3x = 0;
  let naiveWithin3x = 0;
  for (let i = 0; i < sample.length; i++) {
    const p = sample[i]!;
    const others = sample.filter((_, j) => j !== i);
    const fit = fitScale(others);
    const catResid = others
      .filter((q) => (q.category ?? 'Uncategorised') === (p.category ?? 'Uncategorised'))
      .map((q) => residual(q, fit));
    const w = catResid.length / (catResid.length + model.shrink_prior);
    const offset = catResid.length === 0 ? 0 : w * (catResid.reduce((s, x) => s + x, 0) / catResid.length);
    const f = factors(p, snapshot.as_of, model);
    const discount = riskDiscount(riskFlags(p, f.age, catResid.length, false));
    const pred =
      10 ** (fit.intercept + fit.alpha * Math.log10(p.tvl_usd) + offset) *
      f.growthMult * f.maturityMult * f.breadthMult * discount;
    const otherLogs = others.map(logRatio).sort((a, b) => a - b);
    predicted.push(pred);
    naive.push(p.tvl_usd * clampMult(quantile(otherLogs, 0.5)));
    actual.push(p.mcap_usd!);
    const err = Math.abs(Math.log10(pred / p.mcap_usd!));
    logErrors.push(err);
    if (err <= Math.log10(3)) within3x++;
    const naiveErr = Math.abs(Math.log10(naive[naive.length - 1]! / p.mcap_usd!));
    naiveLogErrors.push(naiveErr);
    if (naiveErr <= Math.log10(3)) naiveWithin3x++;
  }
  logErrors.sort((a, b) => a - b);
  naiveLogErrors.sort((a, b) => a - b);
  return {
    sample_size: sample.length,
    listed_size: listed.length,
    global: globalBand,
    odds: fitOdds(snapshot).evidence,
    alpha: round4(alpha),
    pivot_usd: Math.round(pivot),
    categories,
    backtest: {
      n: sample.length,
      spearman: round4(spearman(predicted, actual)),
      naive_spearman: round4(spearman(naive, actual)),
      median_log_error: round4(quantile(logErrors, 0.5)),
      within_3x: round4(sample.length === 0 ? 0 : within3x / sample.length),
      naive_median_log_error: round4(quantile(naiveLogErrors, 0.5)),
      naive_within_3x: round4(sample.length === 0 ? 0 : naiveWithin3x / sample.length),
    },
  };
}

// ---- risk, confidence, routing ---------------------------------------------

/** The flags a row carries, in the order the page shows them. */
export function riskFlags(p: SnapshotProtocol, age: number | null, categorySample: number, aboveFloor: boolean): string[] {
  const flags: string[] = [];
  if (p.change_7d !== null && p.change_7d > 80) flags.push('tvl-spike');
  if (p.change_7d !== null && p.change_7d < -30) flags.push('tvl-drop');
  if (p.change_7d === null) flags.push('no-7d-data');
  if (age === null) flags.push('age-unknown');
  else if (age < 90) flags.push('young');
  if (p.chains.length <= 1) flags.push('single-chain');
  if (categorySample < 3) flags.push('thin-sample');
  if (aboveFloor) flags.push('above-floor');
  if (p.category === 'Risk Curators' || p.category === 'Onchain Capital Allocator') flags.push('managed-tvl');
  return flags;
}

/** The discount the flags take off the implied value: a spike is not all signal. */
export function riskDiscount(flags: string[]): number {
  let d = 1;
  if (flags.includes('tvl-spike')) d *= 0.85;
  if (flags.includes('young')) d *= 0.95;
  if (flags.includes('no-7d-data')) d *= 0.97;
  if (flags.includes('age-unknown')) d *= 0.97;
  if (flags.includes('above-floor')) d *= 0.65;
  // Curator TVL is delegated vault assets, counted again at the underlying
  // protocols; the launch claim on it is thinner than the headline suggests.
  if (flags.includes('managed-tvl')) d *= 0.7;
  return Math.max(0.5, round4(d));
}

/** Confidence from data completeness and calibration evidence, A best. */
export function confidenceGrade(flags: string[]): 'A' | 'B' | 'C' {
  const issues = flags.filter((f) =>
    ['tvl-spike', 'tvl-drop', 'no-7d-data', 'age-unknown', 'young', 'thin-sample', 'above-floor', 'managed-tvl'].includes(f),
  ).length;
  return issues === 0 ? 'A' : issues <= 2 ? 'B' : 'C';
}

/** Chains a farmer would rather pay gas on, cheapest first. */
const CHEAP_CHAINS = [
  'Base', 'Arbitrum', 'Optimism', 'Polygon', 'Solana', 'BSC', 'Avalanche',
  'Linea', 'Scroll', 'zkSync Era', 'Mantle', 'Blast', 'Sei', 'Sui', 'Aptos',
  'NEAR', 'Fantom', 'Gnosis', 'Celo', 'Moonbeam', 'Cronos', 'Kava', 'Aurora',
];

/** The chain to farm on: the cheapest-gas chain the protocol runs on. */
export function routeChain(p: SnapshotProtocol): string {
  for (const chain of CHEAP_CHAINS) if (p.chains.includes(chain)) return chain;
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** Gas for one setup and one weekly action on a chain, in dollars, honestly tiered. */
export function gasFor(chain: string): { setup: number; weekly: number; tier: string } {
  if (chain === 'Ethereum') return { setup: 12, weekly: 6, tier: 'mainnet' };
  if (CHEAP_CHAINS.includes(chain)) return { setup: 0.3, weekly: 0.1, tier: 'low-gas' };
  return { setup: 1.5, weekly: 0.5, tier: 'mid-gas' };
}

/**
 * Capital for one farm position, sized against dilution: the same dollars buy a
 * far larger share of a $5M pool than of a $5B one, so small pools get more.
 */
export function capitalFor(p: SnapshotProtocol): number {
  const raw = 900 / Math.sqrt(Math.max(p.tvl_usd, 1) / 1e6);
  const sized = Math.min(250, Math.max(50, Math.round(raw / 10) * 10));
  // On Ethereum mainnet the weekly cadence alone burns $36-60 of gas; a $50
  // stake there is a gas donation, so mainnet-only plans are sized to $500.
  return routeChain(p) === 'Ethereum' ? Math.max(sized, 500) : sized;
}

/** How long to hold, from the protocol's age: younger protocols get a longer window. */
export function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

// ---- farm plan --------------------------------------------------------------

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The work a category asks of a farmer: entry action and a distinct second action. */
const ACTIONS: Array<{ test: (category: string) => boolean; entry: string; second: string; weekly: string }> = [
  { test: (c) => c.includes('lend') || c.includes('cdp') || c.includes('collateral'), entry: 'Supply {capital} of USDC to {name} on {chain} and leave the position open.', second: 'Borrow a small amount against the supply and repay it the same week, so the account shows both sides of the market.', weekly: 'supply, borrow or repay once' },
  { test: (c) => c.includes('dex'), entry: 'Seed {name}’s main pool on {chain} with {capital} of liquidity and leave it there.', second: 'Swap through {name} on {chain} once and add a second, smaller pool position, so usage is not one deposit.', weekly: 'swap once or top up the pool' },
  { test: (c) => c.includes('yield') || c.includes('leveraged farm') || c.includes('farm'), entry: 'Stake {capital} in {name}’s main yield vault on {chain} and hold the shares.', second: 'Claim the vault’s rewards once and restake them, rather than leaving the position untouched.', weekly: 'claim once or top up the vault' },
  { test: (c) => c.includes('risk curator') || c.includes('allocator') || c.includes('liquidity manager'), entry: 'Stake {capital} in a {name} vault on {chain} and hold the shares.', second: 'Move part of the stake to a second {name} vault with a different risk profile.', weekly: 'check the vault and make one deposit or vote' },
  { test: (c) => c.includes('rwa'), entry: 'Take {capital} of the yield asset through {name} on {chain} and hold it.', second: 'Redeem a small slice and re-enter, so the account has a full round trip on record.', weekly: 'check the vault and top up once' },
  { test: (c) => c.includes('derivative') || c.includes('perpetual'), entry: 'Post {capital} of USDC as margin on {name} and open one small hedge.', second: 'Close and reopen the hedge at a different size, keeping margin posted throughout.', weekly: 'adjust the hedge once' },
  { test: (c) => c.includes('prediction'), entry: 'Fund {capital} and take one market position on {name}.', second: 'Take a second position in a different market instead of doubling the first.', weekly: 'settle or place one position' },
  { test: (c) => c.includes('basis trading'), entry: 'Stake {capital} in the {name} basis vault on {chain} and leave it there.', second: 'Withdraw the accrued yield once and restake the principal.', weekly: 'check the vault and top up once' },
  { test: (c) => c.includes('staking pool') || c.includes('restaking'), entry: 'Stake {capital} of the chain’s staking asset with {name} and hold the receipt.', second: 'Delegate or restake the receipt token wherever {name} accepts it.', weekly: 'check the stake and claim once' },
  { test: (c) => c.includes('chain'), entry: 'Bridge {capital} of USDC to {chain} and put it to work in {name}’s flagship app.', second: 'Use a second native app on {chain} with a small amount, so the wallet reads as a chain user.', weekly: 'use the flagship app once' },
  { test: (c) => c.includes('insurance'), entry: 'Take {capital} of cover from {name} on {chain} and keep the policy in force.', second: 'Renew or extend the policy before it lapses rather than letting cover expire.', weekly: 'check the policy and renew if needed' },
  { test: (c) => c.includes('payments') || c.includes('crypto card'), entry: 'Load {capital} onto the {name} card on {chain} and spend it down.', second: 'Top the card up a second time and make one more purchase.', weekly: 'spend or top up once' },
  { test: (c) => c.includes('privacy'), entry: 'Put {capital} into {name}’s private pool on {chain} and hold the receipt.', second: 'Make one small shielded transfer so the account is not deposit-only.', weekly: 'make one private transfer or top up' },
  { test: (c) => c.includes('options vault'), entry: 'Stake {capital} in the {name} options vault on {chain} and hold the shares.', second: 'Roll the position into the next epoch instead of withdrawing at expiry.', weekly: 'check the epoch and roll if needed' },
  { test: (c) => c.includes('indexes'), entry: 'Buy {capital} of the {name} index on {chain} and sit on it.', second: 'Rebalance once when the index reconstitutes, or add a small top-up.', weekly: 'check the index and top up once' },
  { test: (c) => c.includes('stablecoin wrapper') || c.includes('dual-token'), entry: 'Mint {capital} of the stable asset with {name} on {chain}.', second: 'Put the minted asset to work in one venue {name} integrates with.', weekly: 'mint, redeem or top up once' },
  { test: (c) => c.includes('governance incentives'), entry: 'Stake {capital} with {name} on {chain}, then vote when a proposal opens.', second: 'Delegate or vote a second time so governance activity is repeated, not single.', weekly: 'vote once when a proposal opens' },
  { test: (c) => c.includes('otc marketplace'), entry: 'Put one {capital} OTC order through {name} on {chain} and settle it.', second: 'Settle a second, smaller order with a different counterparty.', weekly: 'check open orders and settle if matched' },
  { test: (c) => c.includes('anchor btc') || c.includes('decentralized btc'), entry: 'Mint {capital} of the BTC-backed asset with {name} on {chain} and hold it.', second: 'Use the minted asset as collateral or liquidity in one integrated venue.', weekly: 'check the position and top up once' },
  { test: (c) => c.includes('cedefi'), entry: 'Stake {capital} in the {name} CeDeFi vault on {chain} and hold the shares.', second: 'Withdraw the yield once and leave the principal staked.', weekly: 'check the vault and claim once' },
  { test: (c) => c.includes('uncollateralized lending'), entry: 'Lend {capital} of USDC to the {name} credit pool on {chain}.', second: 'Split the loan across a second pool or tenor instead of one position.', weekly: 'check the pool and top up once' },
  { test: (c) => c.includes('interest rate'), entry: 'Open one {capital} rate position on {name} and carry it through the week.', second: 'Open the opposite leg in small size so the account shows two-sided use.', weekly: 'adjust the rate position once' },
];

function actionSet(p: SnapshotProtocol): { entry: string; second: string; weekly: string } {
  const c = (p.category ?? '').toLowerCase();
  const found = ACTIONS.find((a) => a.test(c));
  return found ?? {
    entry: 'Put {capital} of USDC to work in {name} on {chain} and leave the position open.',
    second: 'Make a second, smaller deposit a few days later so the account shows repeat use.',
    weekly: 'make one qualifying move — a deposit, a borrow, a swap or a vote',
  };
}

const fill = (template: string, p: SnapshotProtocol, capital: number, chain: string): string =>
  template.replaceAll('{capital}', `$${capital}`).replaceAll('{chain}', chain).replaceAll('{name}', p.name);

const moneyShort = (v: number): string =>
  v >= 100 ? `$${Math.round(v)}` : v >= 1 ? `$${v.toFixed(2).replace(/0$/, '')}` : `$${v.toFixed(2)}`;

/**
 * A protocol's farm plan: six steps derived from its own record — cheapest-gas
 * route, category entry and second action, weekly cadence with the gas bill
 * totalled against capital, a flag-aware watch, and exit conditions.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, flags: string[]): FarmStep[] {
  const chain = routeChain(p);
  const gas = gasFor(chain);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeks = Math.ceil(hold / 7);
  const gasTotal = gas.setup * 2 + gas.weekly * weeks;
  const gasShare = Math.round((gasTotal / capital) * 1000) / 10;
  const acts = actionSet(p);
  const others = p.chains.filter((c) => c !== chain);
  const routeNote = others.length > 0
    ? `${chain} is the cheapest-gas chain ${p.name} runs on (it also runs on ${others.slice(0, 3).join(', ')}${others.length > 3 ? ` and ${others.length - 3} more` : ''}); farm there, not where gas eats the position.`
    : `${p.name} runs only on ${chain}, so the plan is priced at ${gas.tier} gas.`;
  const watch = flags.includes('tvl-spike')
    ? `TVL jumped ${Math.round(p.change_7d!)}% in seven days: treat the spike as unproven, keep the position at $${capital}, and halve it if TVL retraces more than a third.`
    : flags.includes('young')
      ? `Listed ${age} days ago: contract and team risk are the position's real cost, so keep size at $${capital} until it has a quarter of history.`
      : flags.includes('tvl-drop')
        ? `TVL fell ${Math.abs(Math.round(p.change_7d!))}% in seven days: enter in two halves a week apart rather than all at once.`
        : `Re-check TVL weekly against the snapshot’s $${Math.round(p.tvl_usd / 1e6)}M; a 40% fall with no market-wide cause is the exit signal.`;
  return [
    {
      text: `Route first: ${routeNote} Bridge $${capital} of USDC to ${chain} in a fresh wallet kept for this protocol alone.`,
      cost: `${moneyShort(gas.setup)} of ${gas.tier} gas to set up`,
      time: '10 minutes',
    },
    {
      text: fill(acts.entry, p, capital, chain),
      cost: `$${capital} of capital, about ${moneyShort(gas.setup)} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: fill(acts.second, p, capital, chain),
      cost: `about ${moneyShort(gas.setup)} of gas`,
      time: '10 minutes',
    },
    {
      text: `Come back once a week for ${weeks} weeks and ${acts.weekly}; one real action keeps the account active in every snapshot window.`,
      cost: `about ${moneyShort(gas.weekly)} of gas a week, ${moneyShort(gasTotal)} all-in (${gasShare}% of the $${capital} stake)`,
      time: `10 minutes a week, ${hold} days total`,
    },
    {
      text: watch,
      cost: `the $${capital} stays staked; nothing extra`,
      time: '5 minutes a week',
    },
    {
      text: `Exit on evidence, not hope: claim only through ${p.name}’s own published link if a token or points program appears, never pay anyone to claim, and unwind if TVL halves or the team goes silent for a month. Log wallet, dates and transactions so the position can be repeated or closed cleanly.`,
      cost: `about ${moneyShort(gas.setup)} of gas to unwind`,
      time: '15 minutes',
    },
  ];
}

// ---- board ------------------------------------------------------------------

/** The snapshot’s protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** One scored row before ranking. */
interface Scored {
  p: SnapshotProtocol;
  tier: 'surveyed' | 'open';
  implied: number;
  bear: number;
  bull: number;
  odds: number;
  expected: number;
  flags: string[];
  discount: number;
  cal: CategoryCalibration;
  f: ReturnType<typeof factors>;
}

/** Score one rankable protocol under the calibration. */
function score(
  p: SnapshotProtocol,
  tier: 'surveyed' | 'open',
  snapshot: Snapshot,
  model: ModelConstants,
  calibration: Calibration,
  calByCategory: Map<string, CategoryCalibration>,
  globalCal: CategoryCalibration,
  odds: number,
): Scored {
  const cal = calByCategory.get(p.category ?? 'Uncategorised') ?? globalCal;
  const f = factors(p, snapshot.as_of, model);
  const aboveFloor = tier === 'open' && p.tvl_usd >= snapshot.floor_usd;
  const flags = riskFlags(p, f.age, cal.sample, aboveFloor);
  const discount = riskDiscount(flags);
  const implied = Math.max(
    1,
    Math.round(
      calibration.pivot_usd * cal.p50 * (p.tvl_usd / calibration.pivot_usd) ** calibration.alpha *
        f.growthMult * f.maturityMult * f.breadthMult * discount,
    ),
  );
  const bear = Math.max(1, Math.round(implied * (cal.p25 / cal.p50)));
  const bull = Math.max(implied, Math.round(implied * (cal.p75 / cal.p50)));
  const expected = Math.max(1, Math.round(implied * odds));
  return { p, tier, implied, bear, bull, odds, expected, flags, discount, cal, f };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(
  snapshot: Snapshot,
  calibration: Calibration,
  model: ModelConstants = MODEL,
): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const calByCategory = new Map(calibration.categories.map((c) => [c.category, c]));
  const globalCal: CategoryCalibration = {
    category: 'Uncategorised',
    sample: calibration.sample_size,
    p25: calibration.global.p25,
    p50: calibration.global.p50,
    p75: calibration.global.p75,
  };
  const chosen = new Map<string, 'surveyed' | 'open'>();
  // The watchlist is the floor: every slug on it, even one the snapshot no longer
  // carries (it cannot, but coverage is the gate's row and is never gambled).
  for (const slug of snapshot.watchlist) {
    if (index.has(slug)) chosen.set(slug, 'surveyed');
  }
  // Every other rankable protocol: below the floor by value, and the above-floor
  // ones the watchlist rule set aside only for a parent check this snapshot does
  // not carry. They are ranked and flagged, not hidden.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, 'open');
  }
  const oddsFit = fitOdds(snapshot);
  const scored = [...chosen.entries()].map(([slug, tier]) =>
    score(
      index.get(slug)!, tier, snapshot, model, calibration, calByCategory, globalCal,
      oddsOf(oddsFit.weights, oddsFit.features.get(slug)!),
    ),
  );
  // board.json stays ordered by implied value (the gate's shape); the page
  // re-ranks live by expected value and says so.
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token' as const,
    tier: s.tier,
    age_days: s.f.age,
    implied_value_usd: s.implied,
    bear_value_usd: s.bear,
    bull_value_usd: s.bull,
    launch_odds: round4(s.odds),
    expected_value_usd: s.expected,
    confidence: confidenceGrade(s.flags),
    risk_flags: s.flags,
    model: {
      category_multiple: s.cal.p50,
      category_sample: s.cal.sample,
      growth_pct: s.f.growthPct,
      growth_multiplier: round4(s.f.growthMult),
      maturity_multiplier: round4(s.f.maturityMult),
      breadth_multiplier: round4(s.f.breadthMult),
      risk_discount: s.discount,
      age_days: s.f.age,
    },
    farm_steps: farmSteps(s.p, s.f.age, s.flags).map(stepText),
  }));
}

/** The live-token protocols, by market cap, for the dashboard's Live view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** The screened-out protocols: pre-token but failing the screen itself, by TVL. */
export function screenedRows(snapshot: Snapshot): ScreenedRow[] {
  return snapshot.protocols
    .filter((p) => isPreToken(p) && screenReason(p) !== null)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      tvl_usd: p.tvl_usd,
      reason: screenReason(p) as Exclude<ScreenReason, null>,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow, p: SnapshotProtocol): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    bear_value_usd: row.bear_value_usd,
    bull_value_usd: row.bull_value_usd,
    launch_odds: row.launch_odds,
    expected_value_usd: row.expected_value_usd,
    tier: row.tier,
    confidence: row.confidence,
    risk_flags: row.risk_flags,
    category_multiple: row.model.category_multiple,
    category_sample: row.model.category_sample,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    breadth_multiplier: row.model.breadth_multiplier,
    risk_discount: row.model.risk_discount,
    capital: capitalFor(p),
    hold_days: holdDaysFor(row.age_days),
    route_chain: routeChain(p),
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
): { board: BoardRow[]; radar: RadarData } {
  const calibration = calibrate(snapshot, model);
  const board = buildBoard(snapshot, calibration, model);
  const live = liveRows(snapshot);
  const screened = screenedRows(snapshot);
  const index = bySlug(snapshot.protocols);
  const early = board.filter((r) => r.tier === 'open').length;
  const totalImplied = board.reduce((sum, r) => sum + r.implied_value_usd, 0);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    calibration,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    screened_size: screened.length,
    live_size: calibration.listed_size,
    total_implied_usd: totalImplied,
    top_implied_usd: board.length > 0 ? board[0]!.implied_value_usd : 0,
    rows: board.map((r) => radarRow(r, index.get(r.slug)!)),
    live,
    screened,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: size, coverage, ranks, order, farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `the board has ${board.length} rows, outside the gate's 100..4000`;
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (!(r.bear_value_usd <= r.implied_value_usd && r.implied_value_usd <= r.bull_value_usd)) {
      return `${r.slug} has bear/base/bull out of order`;
    }
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.PROSPECT=${JSON.stringify(radar)};\n`;
}
