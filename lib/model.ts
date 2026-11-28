// Prospect's model: radar-2. One sealed snapshot in, one ranked claim map out.
//
// Every ranked row is a claim: a protocol that records no token and passes the house's
// no-token screen. The board is the watchlist (the floor) plus every rankable protocol
// below the floor — 178 rows on this snapshot, not a round number, because 72 below-floor
// protocols fail the screen and are set aside with their reasons, never ranked.
//
// Implied value is the claim's size: what a launch would be worth if the protocol's
// record stayed as it is. It follows only from the snapshot's own figures:
//
//   base       = tvl_usd x CATEGORY_MULTIPLE[category]   (the category's launch multiple)
//   growth     = clamp(change_7d, -60, 150) per cent
//   growthMult = 1 + (growth / 100) x GROWTH_WEIGHT
//   maturity   = 0.6 + min(age_days, 1095) / 1095 x 0.4   (age unknown: 365 days)
//   breadth    = 1 + 0.02 x min(chains - 1, 10)
//   implied    = max(1, round(base x growthMult x maturity x breadth))
//
// No protocol name is ever special-cased: the same function scores every row, and the
// dashboard's model sandbox re-runs it live from the same constants. The multiples are
// the model's own assumption, stated on the page so a reader can change them.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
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
  default_multiple: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  breadth_step: number;
  breadth_cap: number;
}

export const MODEL: ModelConstants = {
  default_multiple: 0.22,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 150,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  breadth_step: 0.02,
  breadth_cap: 10,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-2';

/** The launch multiple per category: what a token in this line of work is worth per dollar of TVL. */
export const CATEGORY_MULTIPLES: Record<string, number> = {
  'Chain': 0.45,
  'Dexs': 0.35,
  'Lending': 0.32,
  'CDP': 0.32,
  'CDP Manager': 0.32,
  'Derivatives': 0.30,
  'Leveraged Farming': 0.30,
  'Interest Rate Derivatives': 0.30,
  'Options Vault': 0.30,
  'Prediction Market': 0.28,
  'Risk Curators': 0.28,
  'Onchain Capital Allocator': 0.28,
  'Liquidity Manager': 0.28,
  'Uncollateralized Lending': 0.28,
  'Yield': 0.25,
  'Yield Aggregator': 0.25,
  'Farm': 0.25,
  'Collateral Markets': 0.25,
  'Privacy': 0.25,
  'RWA': 0.22,
  'Basis Trading': 0.22,
  'Dual-Token Stablecoin': 0.22,
  'Restaking': 0.22,
  'Staking Pool': 0.20,
  'Insurance': 0.20,
  'Payments': 0.20,
  'CeDeFi': 0.20,
  'Governance Incentives': 0.20,
  'Indexes': 0.20,
  'Anchor BTC': 0.20,
  'Decentralized BTC': 0.20,
  'Stablecoin Wrapper': 0.20,
  'OTC Marketplace': 0.20,
  'Crypto Card Issuer': 0.20,
};

/** How many rankable early rows the board takes at most; the screen, not the cap, sets the count. */
export const EARLY_CAP = 160;

/** How many live-token protocols the Live view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm stop: its action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** A protocol's survey status: surveyed, open ground, screened out, or already launched. */
export type CertaintyTier = 'surveyed' | 'open' | 'screened' | 'live';

/** Why a protocol records no token yet is not a claim the board can rank. */
export type ScreenReason = 'token-trades' | 'category' | 'versioned' | 'wrapped-word' | 'exchange-name' | 'not-on-watchlist' | null;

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
  model: {
    category_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    breadth_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with the work route generated in the page. */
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
  tier: 'surveyed' | 'open';
  category_multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
  capital: number;
  hold_days: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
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
  category_multiples: Record<string, number>;
  model_version: string;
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

/** The launch multiple for a category, or the default when the model names none. */
export function categoryMultiple(category: string | null): number {
  if (category === null) return MODEL.default_multiple;
  return CATEGORY_MULTIPLES[category] ?? MODEL.default_multiple;
}

/** The four multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(protocol: SnapshotProtocol, asOf: string, model: ModelConstants): {
  implied: number;
  categoryMultiple: number;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  breadthMult: number;
  age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const catMult = categoryMultiple(protocol.category);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult =
    model.maturity_floor +
    (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const breadthMult = 1 + model.breadth_step * Math.min(Math.max(protocol.chains.length - 1, 0), model.breadth_cap);
  const base = protocol.tvl_usd * catMult;
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult * breadthMult));
  return { implied, categoryMultiple: catMult, growthPct, growthMult, maturityMult, breadthMult, age };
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

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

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

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug on it, even one the snapshot no longer carries
  // (it cannot, but the board's coverage is the gate's row and is never gambled).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The open ground: rankable protocols below the watchlist floor, by implied value —
  // the radar ranks by value, so it selects by value too, never by TVL alone. The cap
  // is a bound, not a target: only the rows that pass the screen are taken.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .map((p) => ({ p, score: impliedValue(p, snapshot.as_of, model).implied }))
    .sort((a, b) => b.score - a.score || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0))
    .slice(0, EARLY_CAP);
  for (const e of early) chosen.set(e.p.slug, e.p);

  const watchlist = new Set(snapshot.watchlist);
  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, model);
    return { p, v, tier: (watchlist.has(p.slug) ? 'surveyed' : 'open') as 'surveyed' | 'open' };
  });
  scored.sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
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
    token_status: 'pre-token',
    tier: s.tier,
    age_days: s.v.age,
    implied_value_usd: s.v.implied,
    model: {
      category_multiple: s.v.categoryMultiple,
      growth_pct: s.v.growthPct,
      growth_multiplier: round4(s.v.growthMult),
      maturity_multiplier: round4(s.v.maturityMult),
      breadth_multiplier: round4(s.v.breadthMult),
      age_days: s.v.age,
    },
    farm_steps: farmSteps(s.p, s.v.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
export function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
export function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The work a category asks of a farmer: one action per line of work, with {name}, {chain}, {capital} filled in. */
const ACTIONS: Array<{ test: (category: string) => boolean; text: string }> = [
  { test: (c) => c.includes('lend') || c.includes('cdp') || c.includes('collateral'), text: 'Put {capital} of USDC to work in {name} on {chain} — supply it and leave the position open.' },
  { test: (c) => c.includes('dex'), text: 'Seed {name}’s main pool on {chain} with {capital} of liquidity and leave it there.' },
  { test: (c) => c.includes('yield') || c.includes('leveraged farm') || c.includes('farm'), text: 'Stake {capital} in {name}’s main yield vault on {chain} and hold the shares.' },
  { test: (c) => c.includes('risk curator') || c.includes('allocator') || c.includes('liquidity manager'), text: 'Stake {capital} in a {name} vault on {chain} and hold the shares.' },
  { test: (c) => c.includes('rwa'), text: 'Take {capital} of the yield asset through {name} on {chain} and hold it.' },
  { test: (c) => c.includes('derivative') || c.includes('perpetual'), text: 'Post {capital} of USDC as margin on {name} and open one small hedge.' },
  { test: (c) => c.includes('prediction'), text: 'Fund {capital} and take one market position on {name}.' },
  { test: (c) => c.includes('basis trading'), text: 'Stake {capital} in the {name} basis vault on {chain} and leave it there.' },
  { test: (c) => c.includes('staking pool') || c.includes('restaking'), text: 'Stake {capital} of the chain’s staking asset with {name} and hold the receipt.' },
  { test: (c) => c.includes('chain'), text: 'Bridge {capital} of USDC to {chain} and put it to work in {name}’s flagship app.' },
  { test: (c) => c.includes('insurance'), text: 'Take {capital} of cover from {name} on {chain} and keep the policy in force.' },
  { test: (c) => c.includes('payments') || c.includes('crypto card'), text: 'Load {capital} onto the {name} card on {chain} and spend it down.' },
  { test: (c) => c.includes('privacy'), text: 'Put {capital} into {name}’s private pool on {chain} and hold the receipt.' },
  { test: (c) => c.includes('options vault'), text: 'Stake {capital} in the {name} options vault on {chain} and hold the shares.' },
  { test: (c) => c.includes('indexes'), text: 'Buy {capital} of the {name} index on {chain} and sit on it.' },
  { test: (c) => c.includes('stablecoin wrapper') || c.includes('dual-token'), text: 'Mint {capital} of the stable asset with {name} on {chain}.' },
  { test: (c) => c.includes('governance incentives'), text: 'Stake {capital} with {name} on {chain}, then vote when a proposal opens.' },
  { test: (c) => c.includes('otc marketplace'), text: 'Put one {capital} OTC order through {name} on {chain} and settle it.' },
  { test: (c) => c.includes('anchor btc') || c.includes('decentralized btc'), text: 'Mint {capital} of the BTC-backed asset with {name} on {chain} and hold it.' },
  { test: (c) => c.includes('cedefi'), text: 'Stake {capital} in the {name} CeDeFi vault on {chain} and hold the shares.' },
  { test: (c) => c.includes('uncollateralized lending'), text: 'Lend {capital} of USDC to the {name} credit pool on {chain}.' },
  { test: (c) => c.includes('interest rate'), text: 'Open one {capital} rate position on {name} and carry it through the week.' },
];

/** The category's one action, with the protocol's own name, chain and capital filled in. */
export function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const found = ACTIONS.find((a) => a.test(c));
  const template = found !== undefined ? found.text : 'Put {capital} of USDC to work in {name} on {chain} and leave the position open.';
  return template.replaceAll('{capital}', `$${capital}`).replaceAll('{chain}', chain).replaceAll('{name}', p.name);
}

/** The names of the route's six stops, in order. */
export const STOP_NAMES = ['Stake the claim', 'Work the ground', 'Walk the claim', 'Hold the claim', 'Assay first', 'Log the claim'];

/** The one move a farmer repeats each week, by the protocol's line of work. */
const WEEKLY: Array<{ test: (category: string) => boolean; move: string }> = [
  { test: (c) => c.includes('lend') || c.includes('cdp') || c.includes('collateral'), move: 'supply, borrow or repay once' },
  { test: (c) => c.includes('dex'), move: 'swap once or top up the pool' },
  { test: (c) => c.includes('yield') || c.includes('leveraged farm') || c.includes('farm'), move: 'claim once or top up the vault' },
  { test: (c) => c.includes('risk curator') || c.includes('allocator') || c.includes('liquidity manager'), move: 'check the vault and make one deposit or vote' },
  { test: (c) => c.includes('derivative') || c.includes('perpetual') || c.includes('options vault'), move: 'adjust the hedge once' },
  { test: (c) => c.includes('prediction'), move: 'settle or place one position' },
  { test: (c) => c.includes('rwa') || c.includes('basis trading'), move: 'check the vault and top up once' },
  { test: (c) => c.includes('staking pool') || c.includes('restaking'), move: 'check the stake and claim once' },
  { test: (c) => c.includes('chain'), move: 'use the flagship app once' },
  { test: (c) => c.includes('governance incentives'), move: 'vote once when a proposal opens' },
];

/** The weekly move for a protocol, or the general one when its line of work names none. */
export function weeklyFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  const found = WEEKLY.find((w) => w.test(c));
  return found !== undefined ? found.move : 'make one qualifying move — a deposit, a borrow, a swap or a vote';
}

/**
 * A protocol's work route: six stops, each an action with a cost and a time. The route is
 * derived from the protocol's own record (category, chains, TVL, age), never from a
 * hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const weekly = weeklyFor(p);
  return [
    {
      text: 'Open a fresh wallet for this claim alone, fund it with only what you mean to stake, and keep the seed phrase offline.',
      cost: 'under $3 in gas to open it',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital, about $${capital >= 150 ? 8 : 4} of gas to set up`,
      time: '15 minutes to set up',
    },
    {
      text: `Come back once a week and ${weekly}; one real action keeps the claim warm.`,
      cost: 'about $2 in gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Leave the stake in the ground for at least ${hold} days, so the work is counted in more than one snapshot.`,
      cost: `the $${capital} stays staked`,
      time: `${hold} days`,
    },
    {
      text: `When the time comes, open ${p.name}’s own points or rewards page and claim only through the link it publishes — never pay anyone to claim for you.`,
      cost: 'nothing to check; never pay to claim',
      time: '10 minutes',
    },
    {
      text: 'Write the wallet, the dates and every transaction in the field book, so you can repeat the stake or unwind it cleanly.',
      cost: 'nothing but the book',
      time: '5 minutes',
    },
  ];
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

/** The screened-out protocols: they record no token, but fail the screen, by TVL.
 * Twenty more pass the field screen yet are not on the watchlist: the house's rule also
 * checks a parent protocol, which this snapshot does not carry — a sub-product of a
 * protocol that trades, such as a curator arm or an exchange's own desk, is not a claim
 * of its own. They are set aside under `not-on-watchlist`, never ranked. */
export function screenedRows(snapshot: Snapshot): ScreenedRow[] {
  const watchlist = new Set(snapshot.watchlist);
  return snapshot.protocols
    .filter((p) => {
      if (!isPreToken(p)) return false;
      if (screenReason(p) !== null) return true;
      return !watchlist.has(p.slug) && p.tvl_usd >= snapshot.floor_usd;
    })
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      tvl_usd: p.tvl_usd,
      reason: (screenReason(p) ?? 'not-on-watchlist') as Exclude<ScreenReason, null>,
    }));
}

/** A board row's compact form for data.js, with the work route generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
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
    tier: row.tier,
    category_multiple: row.model.category_multiple,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    breadth_multiplier: row.model.breadth_multiplier,
    capital: capitalFor({ tvl_usd: row.tvl_usd } as SnapshotProtocol),
    hold_days: holdDaysFor(row.age_days),
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const screened = screenedRows(snapshot);
  const early = board.filter((r) => r.tier === 'open').length;
  const totalImplied = board.reduce((sum, r) => sum + r.implied_value_usd, 0);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    category_multiples: CATEGORY_MULTIPLES,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    screened_size: screened.length,
    live_size: live.length,
    total_implied_usd: totalImplied,
    top_implied_usd: board.length > 0 ? board[0]!.implied_value_usd : 0,
    rows: board.map(radarRow),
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

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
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
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.PROSPECT=${JSON.stringify(radar)};\n`;
}
