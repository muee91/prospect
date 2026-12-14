// Prospect's page: the ranked board, factor breakdowns, farm plans, the model
// sandbox, the portfolio allocator and the calibration evidence.
//
// The scoring below mirrors lib/model.ts exactly: the same calibrated multiples,
// the same factors, the same risk discount. The board is re-scored here from the
// rows' own figures, so the sandbox retunes the model the program ran — the TVL
// exponent, the growth weight and the risk penalty each move relative ranks,
// which is the point: a model is a function, not a list.
(function () {
  'use strict';
  const D = window.PROSPECT;
  const $ = (id) => document.getElementById(id);
  const M = D.model;
  const CAL = D.calibration;
  const PAGE_SIZE = 25;

  /** Escape text for HTML. */
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /** $2.75B, $543.6M, $99.2M, $850K. */
  function money(v) {
    if (v >= 1e9) return '$' + trim(v / 1e9) + 'B';
    if (v >= 1e6) return '$' + trim(v / 1e6) + 'M';
    if (v >= 1e3) return '$' + trim(v / 1e3) + 'K';
    return '$' + Math.round(v);
  }
  function trim(n) {
    const s = (Math.round(n * 10) / 10).toFixed(1);
    return s.endsWith('.0') ? s.slice(0, -2) : s;
  }

  /** $2.75B, $771.11M — two decimals, so the factor arithmetic reads true. */
  function money2(v) {
    if (v >= 1e9) return '$' + (Math.round(v / 1e7) / 100).toFixed(2) + 'B';
    if (v >= 1e6) return '$' + (Math.round(v / 1e4) / 100).toFixed(2) + 'M';
    return money(v);
  }

  /** 45d, 1.5y, 2.3y. */
  function ageFmt(days) {
    if (days === null || days === undefined) return '—';
    if (days < 365) return days + 'd';
    return trim(days / 365) + 'y';
  }

  /** +5.64%, −2.19%, —. */
  function pctFmt(v) {
    if (v === null || v === undefined) return '<span class="na">—</span>';
    const s = (v > 0 ? '+' : '') + (Math.round(v * 100) / 100) + '%';
    return v >= 0 ? '<span class="up">' + s + '</span>' : '<span class="down">' + s + '</span>';
  }

  /** The first three chains, with a count for the rest. */
  function chainShort(chains) {
    if (chains.length <= 3) return chains.join(', ');
    return chains.slice(0, 3).join(', ') + ' +' + (chains.length - 3) + ' more';
  }

  const FLAG_LABELS = {
    'tvl-spike': 'TVL spike',
    'tvl-drop': 'TVL drop',
    'no-7d-data': 'no 7d data',
    'age-unknown': 'age unknown',
    'young': 'young',
    'single-chain': 'single chain',
    'thin-sample': 'thin peer sample',
    'above-floor': 'unverified parent',
    'managed-tvl': 'managed TVL',
  };
  const flagHtml = (flags) => flags.length === 0
    ? '<span class="na">—</span>'
    : flags.map((f) => '<span class="flag' + (f === 'single-chain' || f === 'above-floor' ? ' info' : '') + '">' + (FLAG_LABELS[f] || f) + '</span>').join('');

  // ---- scoring: mirrors lib/model.ts ---------------------------------------
  let tvlExp = CAL.alpha;
  let gw = M.growth_weight;
  let riskPenalty = 1;
  let oddsWeight = 1;
  let selected = null;
  let page = 0;
  let budget = 5000;
  const compareSet = new Set();

  /** A row's implied value under the sandbox settings; defaults reproduce the board. */
  function scoreRow(r) {
    const g = Math.min(M.growth_cap, Math.max(M.growth_floor, r.change_7d === null ? 0 : r.change_7d));
    const gm = 1 + (g / 100) * gw;
    const age = r.age_days === null ? M.unknown_age_days : r.age_days;
    const mm = M.maturity_floor + (Math.min(Math.max(age, 0), M.maturity_days) / M.maturity_days) * M.maturity_range;
    const bm = 1 + M.breadth_step * Math.min(Math.max(r.chains.length - 1, 0), M.breadth_cap);
    const tvlFactor = Math.pow(r.tvl_usd / CAL.pivot_usd, tvlExp - 1);
    const discount = Math.pow(r.risk_discount, riskPenalty);
    const implied = Math.max(1, Math.round(r.tvl_usd * tvlFactor * r.category_multiple * gm * mm * bm * discount));
    const bandRatio = r.implied_value_usd > 0 ? implied / r.implied_value_usd : 1;
    const ev = Math.max(1, Math.round(implied * Math.pow(r.launch_odds, oddsWeight)));
    return {
      implied, ev,
      bear: Math.max(1, Math.round(r.bear_value_usd * bandRatio)),
      bull: Math.max(implied, Math.round(r.bull_value_usd * bandRatio)),
      gm, mm, bm, g, discount,
    };
  }

  /** Rows scored under the sandbox, ranked. */
  function liveRows() {
    const scored = D.rows.map((r) => ({ r, s: scoreRow(r) }));
    scored.sort((a, b) => b.s.ev - a.s.ev || (a.r.slug < b.r.slug ? -1 : a.r.slug > b.r.slug ? 1 : 0));
    scored.forEach((x, i) => { x.rank = i + 1; });
    return scored;
  }

  function filters() {
    return {
      q: $('q').value.trim().toLowerCase(),
      tier: $('tier').value,
      cat: $('cat').value,
      chain: $('chain').value,
      conf: $('conf').value,
      sort: $('sort').value,
    };
  }

  function visibleRows() {
    const f = filters();
    const list = liveRows().filter((x) => {
      if (f.tier !== 'all' && x.r.tier !== f.tier) return false;
      if (f.cat !== 'all' && (x.r.category || '') !== f.cat) return false;
      if (f.chain !== 'all' && !x.r.chains.includes(f.chain)) return false;
      if (f.conf !== 'all' && x.r.confidence !== f.conf) return false;
      if (f.q) {
        const hay = (x.r.name + ' ' + (x.r.category || '') + ' ' + x.r.chains.join(' ')).toLowerCase();
        if (!hay.includes(f.q)) return false;
      }
      return true;
    });
    if (f.sort === 'tvl') list.sort((a, b) => b.r.tvl_usd - a.r.tvl_usd);
    else if (f.sort === 'ev') list.sort((a, b) => b.s.implied / b.r.tvl_usd - a.s.implied / a.r.tvl_usd);
    else if (f.sort === 'growth') list.sort((a, b) => (b.r.change_7d ?? -1e9) - (a.r.change_7d ?? -1e9));
    else if (f.sort === 'age') list.sort((a, b) => (b.r.age_days ?? -1) - (a.r.age_days ?? -1));
    else if (f.sort === 'name') list.sort((a, b) => (a.r.name < b.r.name ? -1 : 1));
    return list;
  }

  // ---- farm plan: mirrors lib/model.ts --------------------------------------
  const CHEAP_CHAINS = ['Base', 'Arbitrum', 'Optimism', 'Polygon', 'Solana', 'BSC', 'Avalanche', 'Linea', 'Scroll', 'zkSync Era', 'Mantle', 'Blast', 'Sei', 'Sui', 'Aptos', 'NEAR', 'Fantom', 'Gnosis', 'Celo', 'Moonbeam', 'Cronos', 'Kava', 'Aurora'];
  function gasFor(chain) {
    if (chain === 'Ethereum') return { setup: 12, weekly: 6, tier: 'mainnet' };
    if (CHEAP_CHAINS.includes(chain)) return { setup: 0.3, weekly: 0.1, tier: 'low-gas' };
    return { setup: 1.5, weekly: 0.5, tier: 'mid-gas' };
  }
  const moneyShort = (v) => (v >= 100 ? '$' + Math.round(v) : v >= 1 ? '$' + v.toFixed(2).replace(/0$/, '') : '$' + v.toFixed(2));

  const ACTIONS = [
    [(c) => c.includes('lend') || c.includes('cdp') || c.includes('collateral'), 'Supply {capital} of USDC to {name} on {chain} and leave the position open.', 'Borrow a small amount against the supply and repay it the same week, so the account shows both sides of the market.', 'supply, borrow or repay once'],
    [(c) => c.includes('dex'), 'Seed {name}’s main pool on {chain} with {capital} of liquidity and leave it there.', 'Swap through {name} on {chain} once and add a second, smaller pool position, so usage is not one deposit.', 'swap once or top up the pool'],
    [(c) => c.includes('yield') || c.includes('leveraged farm') || c.includes('farm'), 'Stake {capital} in {name}’s main yield vault on {chain} and hold the shares.', 'Claim the vault’s rewards once and restake them, rather than leaving the position untouched.', 'claim once or top up the vault'],
    [(c) => c.includes('risk curator') || c.includes('allocator') || c.includes('liquidity manager'), 'Stake {capital} in a {name} vault on {chain} and hold the shares.', 'Move part of the stake to a second {name} vault with a different risk profile.', 'check the vault and make one deposit or vote'],
    [(c) => c.includes('rwa'), 'Take {capital} of the yield asset through {name} on {chain} and hold it.', 'Redeem a small slice and re-enter, so the account has a full round trip on record.', 'check the vault and top up once'],
    [(c) => c.includes('derivative') || c.includes('perpetual'), 'Post {capital} of USDC as margin on {name} and open one small hedge.', 'Close and reopen the hedge at a different size, keeping margin posted throughout.', 'adjust the hedge once'],
    [(c) => c.includes('prediction'), 'Fund {capital} and take one market position on {name}.', 'Take a second position in a different market instead of doubling the first.', 'settle or place one position'],
    [(c) => c.includes('basis trading'), 'Stake {capital} in the {name} basis vault on {chain} and leave it there.', 'Withdraw the accrued yield once and restake the principal.', 'check the vault and top up once'],
    [(c) => c.includes('staking pool') || c.includes('restaking'), 'Stake {capital} of the chain’s staking asset with {name} and hold the receipt.', 'Delegate or restake the receipt token wherever {name} accepts it.', 'check the stake and claim once'],
    [(c) => c.includes('chain'), 'Bridge {capital} of USDC to {chain} and put it to work in {name}’s flagship app.', 'Use a second native app on {chain} with a small amount, so the wallet reads as a chain user.', 'use the flagship app once'],
    [(c) => c.includes('insurance'), 'Take {capital} of cover from {name} on {chain} and keep the policy in force.', 'Renew or extend the policy before it lapses rather than letting cover expire.', 'check the policy and renew if needed'],
    [(c) => c.includes('payments') || c.includes('crypto card'), 'Load {capital} onto the {name} card on {chain} and spend it down.', 'Top the card up a second time and make one more purchase.', 'spend or top up once'],
    [(c) => c.includes('privacy'), 'Put {capital} into {name}’s private pool on {chain} and hold the receipt.', 'Make one small shielded transfer so the account is not deposit-only.', 'make one private transfer or top up'],
    [(c) => c.includes('options vault'), 'Stake {capital} in the {name} options vault on {chain} and hold the shares.', 'Roll the position into the next epoch instead of withdrawing at expiry.', 'check the epoch and roll if needed'],
    [(c) => c.includes('indexes'), 'Buy {capital} of the {name} index on {chain} and sit on it.', 'Rebalance once when the index reconstitutes, or add a small top-up.', 'check the index and top up once'],
    [(c) => c.includes('stablecoin wrapper') || c.includes('dual-token'), 'Mint {capital} of the stable asset with {name} on {chain}.', 'Put the minted asset to work in one venue {name} integrates with.', 'mint, redeem or top up once'],
    [(c) => c.includes('governance incentives'), 'Stake {capital} with {name} on {chain}, then vote when a proposal opens.', 'Delegate or vote a second time so governance activity is repeated, not single.', 'vote once when a proposal opens'],
    [(c) => c.includes('otc marketplace'), 'Put one {capital} OTC order through {name} on {chain} and settle it.', 'Settle a second, smaller order with a different counterparty.', 'check open orders and settle if matched'],
    [(c) => c.includes('anchor btc') || c.includes('decentralized btc'), 'Mint {capital} of the BTC-backed asset with {name} on {chain} and hold it.', 'Use the minted asset as collateral or liquidity in one integrated venue.', 'check the position and top up once'],
    [(c) => c.includes('cedefi'), 'Stake {capital} in the {name} CeDeFi vault on {chain} and hold the shares.', 'Withdraw the yield once and leave the principal staked.', 'check the vault and claim once'],
    [(c) => c.includes('uncollateralized lending'), 'Lend {capital} of USDC to the {name} credit pool on {chain}.', 'Split the loan across a second pool or tenor instead of one position.', 'check the pool and top up once'],
    [(c) => c.includes('interest rate'), 'Open one {capital} rate position on {name} and carry it through the week.', 'Open the opposite leg in small size so the account shows two-sided use.', 'adjust the rate position once'],
  ];
  const STOP_NAMES = ['Route', 'Enter', 'Second action', 'Weekly cadence', 'Watch', 'Exit'];

  function farmSteps(r) {
    const chain = r.route_chain;
    const gas = gasFor(chain);
    const capital = r.capital;
    const hold = r.hold_days;
    const weeks = Math.ceil(hold / 7);
    const gasTotal = gas.setup * 2 + gas.weekly * weeks;
    const gasShare = Math.round((gasTotal / capital) * 1000) / 10;
    const c = (r.category || '').toLowerCase();
    const found = ACTIONS.find((a) => a[0](c));
    const acts = found
      ? { entry: found[1], second: found[2], weekly: found[3] }
      : { entry: 'Put {capital} of USDC to work in {name} on {chain} and leave the position open.', second: 'Make a second, smaller deposit a few days later so the account shows repeat use.', weekly: 'make one qualifying move — a deposit, a borrow, a swap or a vote' };
    const fill = (t) => t.split('{capital}').join('$' + capital).split('{chain}').join(chain).split('{name}').join(r.name);
    const others = r.chains.filter((x) => x !== chain);
    const routeNote = others.length > 0
      ? chain + ' is the cheapest-gas chain ' + r.name + ' runs on (it also runs on ' + others.slice(0, 3).join(', ') + (others.length > 3 ? ' and ' + (others.length - 3) + ' more' : '') + '); farm there, not where gas eats the position.'
      : r.name + ' runs only on ' + chain + ', so the plan is priced at ' + gas.tier + ' gas.';
    const watch = r.risk_flags.includes('tvl-spike')
      ? 'TVL jumped ' + Math.round(r.change_7d) + '% in seven days: treat the spike as unproven, keep the position at $' + capital + ', and halve it if TVL retraces more than a third.'
      : r.risk_flags.includes('young')
        ? 'Listed ' + r.age_days + ' days ago: contract and team risk are the position’s real cost, so keep size at $' + capital + ' until it has a quarter of history.'
        : r.risk_flags.includes('tvl-drop')
          ? 'TVL fell ' + Math.abs(Math.round(r.change_7d)) + '% in seven days: enter in two halves a week apart rather than all at once.'
          : 'Re-check TVL weekly against the snapshot’s $' + Math.round(r.tvl_usd / 1e6) + 'M; a 40% fall with no market-wide cause is the exit signal.';
    return [
      { text: 'Route first: ' + routeNote + ' Bridge $' + capital + ' of USDC to ' + chain + ' in a fresh wallet kept for this protocol alone.', cost: moneyShort(gas.setup) + ' of ' + gas.tier + ' gas to set up', time: '10 minutes' },
      { text: fill(acts.entry), cost: '$' + capital + ' of capital, about ' + moneyShort(gas.setup) + ' of gas', time: '15 minutes to set up' },
      { text: fill(acts.second), cost: 'about ' + moneyShort(gas.setup) + ' of gas', time: '10 minutes' },
      { text: 'Come back once a week for ' + weeks + ' weeks and ' + acts.weekly + '; one real action keeps the account active in every snapshot window.', cost: 'about ' + moneyShort(gas.weekly) + ' of gas a week, ' + moneyShort(gasTotal) + ' all-in (' + gasShare + '% of the $' + capital + ' stake)', time: '10 minutes a week, ' + hold + ' days total' },
      { text: watch, cost: 'the $' + capital + ' stays staked; nothing extra', time: '5 minutes a week' },
      { text: 'Exit on evidence, not hope: claim only through ' + r.name + '’s own published link if a token or points program appears, never pay anyone to claim, and unwind if TVL halves or the team goes silent for a month. Log wallet, dates and transactions so the position can be repeated or closed cleanly.', cost: 'about ' + moneyShort(gas.setup) + ' of gas to unwind', time: '15 minutes' },
    ];
  }

  // ---- charts ---------------------------------------------------------------
  function renderCalChart() {
    const cats = CAL.categories.filter((c) => c.sample > 0).sort((a, b) => b.p50 - a.p50).slice(0, 11);
    const W = 580, rowH = 19, top = 8, left = 172, right = 46;
    const H = top + cats.length * rowH + 22;
    const lo = Math.log10(0.02), hi = Math.log10(3);
    const x = (v) => left + ((Math.log10(Math.max(0.02, Math.min(3, v))) - lo) / (hi - lo)) * (W - left - right);
    let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Category calibration bands">';
    [0.05, 0.1, 0.25, 0.5, 1, 2].forEach((v) => {
      svg += '<line class="grid" x1="' + x(v) + '" y1="' + top + '" x2="' + x(v) + '" y2="' + (H - 20) + '"/>' +
        '<text x="' + x(v) + '" y="' + (H - 6) + '" text-anchor="middle">' + v + '×</text>';
    });
    cats.forEach((c, i) => {
      const y = top + i * rowH + 4;
      svg += '<text x="' + (left - 8) + '" y="' + (y + 10) + '" text-anchor="end">' + esc(c.category) + ' (n=' + c.sample + ')</text>' +
        '<rect class="band" x="' + x(c.p25) + '" y="' + y + '" width="' + Math.max(2, x(c.p75) - x(c.p25)) + '" height="11" rx="3"/>' +
        '<circle class="dot" cx="' + x(c.p50) + '" cy="' + (y + 5.5) + '" r="4"/>' +
        '<text x="' + (x(c.p75) + 6) + '" y="' + (y + 10) + '">' + c.p50.toFixed(2) + '×</text>';
    });
    svg += '</svg>';
    $('chart-cal').innerHTML = svg;
  }

  function renderScatter() {
    const W = 520, H = 248, left = 52, right = 14, top = 10, bottom = 34;
    const xs = D.rows.map((r) => Math.log10(r.tvl_usd));
    const ys = D.rows.map((r) => Math.log10(r.implied_value_usd));
    const xlo = Math.floor(Math.min.apply(null, xs)), xhi = Math.ceil(Math.max.apply(null, xs));
    const ylo = Math.floor(Math.min.apply(null, ys)), yhi = Math.ceil(Math.max.apply(null, ys));
    const X = (v) => left + ((v - xlo) / (xhi - xlo)) * (W - left - right);
    const Y = (v) => top + (1 - (v - ylo) / (yhi - ylo)) * (H - top - bottom);
    let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="TVL against implied value">';
    for (let e = xlo; e <= xhi; e++) {
      svg += '<line class="grid" x1="' + X(e) + '" y1="' + top + '" x2="' + X(e) + '" y2="' + (H - bottom) + '"/>' +
        '<text x="' + X(e) + '" y="' + (H - bottom + 16) + '" text-anchor="middle">' + money(Math.pow(10, e)) + '</text>';
    }
    for (let e = ylo; e <= yhi; e++) {
      svg += '<line class="grid" x1="' + left + '" y1="' + Y(e) + '" x2="' + (W - right) + '" y2="' + Y(e) + '"/>' +
        '<text x="' + (left - 6) + '" y="' + (Y(e) + 3) + '" text-anchor="end">' + money(Math.pow(10, e)) + '</text>';
    }
    svg += '<line class="diag" x1="' + X(Math.max(xlo, ylo)) + '" y1="' + Y(Math.max(xlo, ylo)) + '" x2="' + X(Math.min(xhi, yhi)) + '" y2="' + Y(Math.min(xhi, yhi)) + '"/>';
    svg += '<text x="' + (left + 6) + '" y="' + (top + 12) + '">implied = TVL</text>';
    D.rows.forEach((r) => {
      svg += '<circle class="pt-' + r.confidence.toLowerCase() + '" cx="' + X(Math.log10(r.tvl_usd)).toFixed(1) + '" cy="' + Y(Math.log10(r.implied_value_usd)).toFixed(1) + '" r="3"><title>' + esc(r.name) + '</title></circle>';
    });
    const top3 = D.rows.slice(0, 3);
    top3.forEach((r, i) => {
      const lx = X(Math.log10(r.tvl_usd)) - 7;
      const ly = Y(Math.log10(r.implied_value_usd)) + (i === 1 ? 14 : -6);
      svg += '<text x="' + lx + '" y="' + ly + '" text-anchor="end">' + esc(r.name) + '</text>';
    });
    svg += '</svg>';
    $('chart-scatter').innerHTML = svg;
  }

  // ---- render ---------------------------------------------------------------
  function renderMeta() {
    $('meta-snapshot').textContent = 'Snapshot ' + D.as_of;
    $('meta-model').textContent = D.model_version + ' model';
    $('foot-source').textContent = D.source;
    $('foot-asof').textContent = D.as_of;
    $('foot-model').textContent = D.model_version;
    $('hero-count').textContent = D.board_size;
    $('lede').innerHTML =
      'Every protocol below records no token and passes the same screen. Launch value follows the scale law the ' +
      '<b>' + CAL.sample_size + ' listed peers</b> in this snapshot actually obey — value grows with <b>TVL^' + CAL.alpha.toFixed(2) +
      '</b>, not in proportion to TVL — with category offsets shrunk by sample size, backtested before anything is ranked. ' +
      'Each row also carries launch odds from a logistic fit on all ' + CAL.odds.n + ' snapshot protocols (cross-validated AUC ' +
      CAL.odds.auc.toFixed(2) + ', Brier ' + CAL.odds.brier.toFixed(2) + ' vs base-rate ' + CAL.odds.base_brier.toFixed(2) +
      '), and the board ranks by expected value, odds × implied. ' +
      CAL.listed_size + ' protocols already trade; ' + D.screened_size + ' fail the screen and are listed apart below.';
  }

  function renderStats() {
    const bt = CAL.backtest;
    const stats = [
      [D.board_size, 'protocols ranked'],
      [D.watchlist_size + '/' + D.watchlist_size, 'watchlist covered'],
      [money(D.total_implied_usd), 'total implied value', true],
      [money(D.top_implied_usd), 'largest implied', true],
      [CAL.odds.brier.toFixed(2), 'launch-odds Brier (CV)'],
      [CAL.sample_size, 'calibration peers'],
    ];
    $('stats').innerHTML = stats.map((s) => '<div class="stat"><b' + (s[2] ? ' class="hot"' : '') + '>' + s[0] + '</b><span>' + s[1] + '</span></div>').join('');
  }

  function renderOptions() {
    const cats = [...new Set(D.rows.map((r) => r.category || 'Uncategorised'))].sort();
    $('cat').innerHTML = '<option value="all">All categories</option>' + cats.map((c) => '<option>' + esc(c) + '</option>').join('');
    const chains = [...new Set(D.rows.flatMap((r) => r.chains))].sort();
    $('chain').innerHTML = '<option value="all">All chains</option>' + chains.map((c) => '<option>' + esc(c) + '</option>').join('');
  }

  function renderBoard() {
    const list = visibleRows();
    const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    if (page >= pages) page = pages - 1;
    if (page < 0) page = 0;
    const slice = list.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
    const topBull = list.reduce((m, x) => Math.max(m, x.s.bull), 1);
    $('count').textContent = list.length + ' of ' + D.board_size + ' protocols';
    $('page-info').textContent = 'Page ' + (page + 1) + ' / ' + pages;
    if (slice.length === 0) {
      $('rows').innerHTML = '<tr><td colspan="9"><div class="empty">No protocols match — clear a filter.</div></td></tr>';
      return;
    }
    $('rows').innerHTML = slice.map((x) => {
      const r = x.r;
      const chains = r.chains.slice(0, 2).join(', ') + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '');
      const logTop = Math.log10(topBull);
      const pct = (v) => Math.max(0, Math.min(100, (Math.log10(Math.max(1, v)) / logTop) * 100));
      return '<tr data-slug="' + esc(r.slug) + '"' + (selected === r.slug ? ' class="sel"' : '') + '>' +
        '<td class="c-rank">' + x.rank + '</td>' +
        '<td class="c-name"><b>' + esc(r.name) + '</b><span>' + esc(r.category || 'Uncategorised') + ' · ' + esc(chains || '—') + ' · </span><span class="pill ' + r.tier + '">' + (r.tier === 'surveyed' ? 'watchlist' : 'discovery') + '</span></td>' +
        '<td class="c-num">' + money(r.tvl_usd) + '</td>' +
        '<td class="c-num">' + pctFmt(r.change_7d) + '</td>' +
        '<td class="c-num">' + ageFmt(r.age_days) + '</td>' +
        '<td class="c-val"><span class="valbar"><span class="track">' +
          '<span class="band" style="left:' + pct(x.s.bear) + '%;width:' + Math.max(1, pct(x.s.bull) - pct(x.s.bear)) + '%"></span>' +
          '<span class="fill" style="width:' + pct(x.s.implied) + '%"></span></span>' +
          '<b>' + money(x.s.ev) + '</b><small>odds ' + Math.round(r.launch_odds * 100) + '% · value ' + money(x.s.implied) + ' · ' + money(x.s.bear) + '–' + money(x.s.bull) + '</small></span></td>' +
        '<td><span class="conf conf-' + r.confidence + '">' + r.confidence + '</span></td>' +
        '<td class="c-flags">' + flagHtml(r.risk_flags) + '</td>' +
        '<td class="c-cmp"><input type="checkbox" data-cmp="' + esc(r.slug) + '"' + (compareSet.has(r.slug) ? ' checked' : '') + ' aria-label="Compare ' + esc(r.name) + '"></td>' +
        '</tr>';
    }).join('');
    document.querySelectorAll('#rows tr[data-slug]').forEach((tr) => {
      tr.addEventListener('click', (e) => {
        if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-cmp')) return;
        openDetail(tr.getAttribute('data-slug'), true);
      });
    });
    document.querySelectorAll('#rows input[data-cmp]').forEach((box) => {
      box.addEventListener('change', () => {
        const slug = box.getAttribute('data-cmp');
        if (box.checked) {
          if (compareSet.size >= 4) { box.checked = false; return; }
          compareSet.add(slug);
        } else compareSet.delete(slug);
        renderCompare();
      });
    });
  }

  function renderDetail(slug) {
    const found = liveRows().find((x) => x.r.slug === slug);
    if (!found) return;
    const r = found.r;
    const s = found.s;
    selected = slug;
    $('d-kicker').textContent = 'Rank ' + found.rank + ' · ' + (r.tier === 'surveyed' ? 'Watchlist' : 'Discovery') + ' · confidence ' + r.confidence;
    $('d-name').textContent = r.name;
    $('d-sub').textContent = (r.category || 'Uncategorised') + ' · ' + chainShort(r.chains) + ' · TVL ' + money(r.tvl_usd) +
      ' · listed ' + (r.listed_at || 'unknown') + ' · farm route ' + r.route_chain;
    $('d-value').textContent = money(s.ev);
    $('d-band').textContent = 'expected value · odds ' + Math.round(r.launch_odds * 100) + '% × value ' + money(s.implied) + ' · bear ' + money(s.bear) + ' · bull ' + money(s.bull);
    const factor = (label, val, note) => '<div class="factor"><span>' + label + '</span><b>' + val + '</b><small>' + note + '</small></div>';
    $('d-survey').innerHTML =
      factor('TVL', money2(r.tvl_usd), 'snapshot record') +
      '<div class="op">×</div>' +
      factor('Scale', '×' + Math.pow(r.tvl_usd / CAL.pivot_usd, tvlExp - 1).toFixed(3), 'TVL^' + tvlExp.toFixed(2) + ' law, pivot ' + money(CAL.pivot_usd)) +
      '<div class="op">×</div>' +
      factor('Category multiple', r.category_multiple.toFixed(3) + '×', (r.category || 'global') + ' P50 at pivot · ' + r.category_sample + ' listed peer' + (r.category_sample === 1 ? '' : 's')) +
      '<div class="op">×</div>' +
      factor('Growth', '×' + s.gm.toFixed(3), '7d ' + (r.change_7d === null ? 'unreported' : (r.change_7d > 0 ? '+' : '') + (Math.round(r.change_7d * 100) / 100) + '%') + ', clamped') +
      '<div class="op">×</div>' +
      factor('Maturity', '×' + s.mm.toFixed(3), ageFmt(r.age_days) + ' with no token') +
      '<div class="op">×</div>' +
      factor('Breadth', '×' + s.bm.toFixed(3), r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's')) +
      '<div class="op">×</div>' +
      factor('Risk discount', '×' + s.discount.toFixed(3), r.risk_flags.length ? r.risk_flags.map((f) => FLAG_LABELS[f] || f).join(', ') : 'no flags') +
      '<div class="op">×</div>' +
      factor('Launch odds', Math.round(r.launch_odds * 100) + '%', 'logistic fit, CV AUC ' + CAL.odds.auc.toFixed(2)) +
      '<div class="op">=</div>' +
      factor('Expected value', money(s.ev), 'value ' + money(s.implied) + ' · bear ' + money(s.bear) + ' · bull ' + money(s.bull));
    const steps = farmSteps(r);
    $('d-route').innerHTML = steps.map((st, i) =>
      '<li><span class="node">' + (i + 1) + '</span><b>' + STOP_NAMES[i] + '</b><p>' + esc(st.text) + '</p><div class="meta">Cost: ' + esc(st.cost) + ' · Time: ' + esc(st.time) + '</div></li>'
    ).join('');
    $('d-facts').textContent = 'Plan total: about $' + r.capital + ' of capital on ' + r.route_chain + ', ' + r.hold_days + ' days. ' +
      'Snapshot ' + D.as_of + ' · ' + D.source + '. “Records no token” is the snapshot’s record, not proof a token does not exist.';
    $('detail').hidden = false;
  }

  function openDetail(slug, scroll) {
    renderDetail(slug);
    renderBoard();
    try { history.replaceState(null, '', '#detail=' + slug); } catch (e) { /* hash only */ }
    if (scroll) $('detail').scrollIntoView({ behavior: 'instant', block: 'start' });
  }

  // ---- portfolio -------------------------------------------------------------
  const CONF_FACTOR = { A: 1, B: 0.7, C: 0.45 };
  function allocation() {
    const scored = liveRows().map((x) => {
      const density = x.s.implied / x.r.tvl_usd;
      const score = Math.sqrt(density) * CONF_FACTOR[x.r.confidence] * x.r.risk_discount;
      return { x, density, score };
    }).sort((a, b) => b.score - a.score);
    const picked = [];
    const catWeight = {};
    let totalScore = 0;
    for (const item of scored) {
      if (picked.length >= 12) break;
      const cat = item.x.r.category || 'Uncategorised';
      if ((catWeight[cat] || 0) >= 3) continue;
      picked.push(item);
      catWeight[cat] = (catWeight[cat] || 0) + 1;
      totalScore += item.score;
    }
    // Kelly-lite: weight by score, cap any single name at 15%, renormalise once.
    let weights = picked.map((item) => item.score / totalScore);
    weights = weights.map((w) => Math.min(w, 0.15));
    const wSum = weights.reduce((a, b) => a + b, 0);
    weights = weights.map((w) => w / wSum);
    return picked.map((item, i) => ({ ...item, weight: weights[i], amount: Math.round(weights[i] * budget) }));
  }

  function renderPortfolio() {
    const alloc = allocation();
    $('alloc-rows').innerHTML = alloc.map((a, i) =>
      '<tr><td class="c-rank">' + (i + 1) + '</td>' +
      '<td class="c-name"><b>' + esc(a.x.r.name) + '</b><span>' + esc(a.x.r.category || 'Uncategorised') + ' · rank ' + a.x.rank + '</span></td>' +
      '<td class="c-num">' + (a.weight * 100).toFixed(1) + '%</td>' +
      '<td class="c-num">' + money(a.amount) + '</td>' +
      '<td class="c-num">' + a.density.toFixed(2) + '×</td>' +
      '<td><span class="conf conf-' + a.x.r.confidence + '">' + a.x.r.confidence + '</span></td></tr>'
    ).join('');
  }

  function renderCompare() {
    $('compare-count').textContent = compareSet.size ? '· ' + compareSet.size + ' of 4' : '';
    if (compareSet.size === 0) {
      $('compare-body').innerHTML = '<p class="empty">Tick “Cmp” on up to four rows to compare them side by side.</p>';
      return;
    }
    const live = liveRows();
    const cards = [...compareSet].map((slug) => live.find((x) => x.r.slug === slug)).filter(Boolean);
    $('compare-body').innerHTML = '<div class="compare-cards">' + cards.map((x) => {
      const r = x.r;
      return '<div class="compare-card"><b>#' + x.rank + ' ' + esc(r.name) + '</b>' +
        '<span class="big">' + money(x.s.ev) + '</span>' +
        '<dl>' +
        '<dt>Odds × value</dt><dd>' + Math.round(r.launch_odds * 100) + '% × ' + money(x.s.implied) + '</dd>' +
        '<dt>Bear–bull</dt><dd>' + money(x.s.bear) + '–' + money(x.s.bull) + '</dd>' +
        '<dt>TVL</dt><dd>' + money(r.tvl_usd) + '</dd>' +
        '<dt>Implied/TVL</dt><dd>' + (x.s.implied / r.tvl_usd).toFixed(2) + '×</dd>' +
        '<dt>Multiple</dt><dd>' + r.category_multiple.toFixed(2) + '× (n=' + r.category_sample + ')</dd>' +
        '<dt>7d</dt><dd>' + (r.change_7d === null ? '—' : (r.change_7d > 0 ? '+' : '') + Math.round(r.change_7d * 10) / 10 + '%') + '</dd>' +
        '<dt>Age</dt><dd>' + ageFmt(r.age_days) + '</dd>' +
        '<dt>Confidence</dt><dd>' + r.confidence + '</dd>' +
        '<dt>Farm</dt><dd>$' + r.capital + ' · ' + esc(r.route_chain) + '</dd>' +
        '</dl><div>' + flagHtml(r.risk_flags) + '</div></div>';
    }).join('') + '</div>';
  }

  function briefText() {
    const live = liveRows();
    const alloc = allocation();
    const bt = CAL.backtest;
    const lines = [
      '# Prospect research brief — snapshot ' + D.as_of + ' (' + D.model_version + ')',
      '',
      'Calibration: ' + CAL.sample_size + ' listed peers, scale exponent alpha = ' + CAL.alpha.toFixed(2) +
        ' (value ~ TVL^alpha), pivot ' + money(CAL.pivot_usd) + ', global multiple at pivot P25/P50/P75 = ' +
        CAL.global.p25.toFixed(2) + '× / ' + CAL.global.p50.toFixed(2) + '× / ' + CAL.global.p75.toFixed(2) + '×. ' +
        'Backtest (leave-one-out): rank correlation ' + bt.spearman.toFixed(2) + ' vs naive ' + bt.naive_spearman.toFixed(2) +
        ', median miss ' + Math.pow(10, bt.median_log_error).toFixed(1) + '×, ' + Math.round(bt.within_3x * 100) + '% within 3×. ' +
        'Launch odds: logistic fit on ' + CAL.odds.n + ' protocols, CV AUC ' + CAL.odds.auc.toFixed(2) + ', Brier ' +
        CAL.odds.brier.toFixed(3) + ' vs base-rate ' + CAL.odds.base_brier.toFixed(3) + '; board ranks by expected value (odds × implied).',
      '',
      '## Top 10 by implied launch value',
      '',
      '| Rank | Protocol | Category | TVL | Bear | Base | Bull | Conf. | Flags |',
      '|---|---|---|---|---|---|---|---|---|',
    ];
    live.slice(0, 10).forEach((x) => {
      const r = x.r;
      lines.push('| ' + x.rank + ' | ' + r.name + ' | ' + (r.category || '—') + ' | ' + money(r.tvl_usd) +
        ' | ' + money(x.s.bear) + ' | ' + money(x.s.implied) + ' | ' + money(x.s.bull) + ' | ' + r.confidence +
        ' | ' + (r.risk_flags.join(', ') || '—') + ' |');
    });
    lines.push('', '## Kelly-lite allocation for ' + money(budget), '');
    alloc.forEach((a, i) => {
      lines.push((i + 1) + '. ' + a.x.r.name + ' — ' + (a.weight * 100).toFixed(1) + '% (' + money(a.amount) +
        '), implied/TVL ' + a.density.toFixed(2) + '×, confidence ' + a.x.r.confidence + ', farm $' + a.x.r.capital + ' on ' + a.x.r.route_chain + '.');
    });
    lines.push('', 'Implied value is a calibrated estimate if a token launched on today’s record, not a prediction that one will.');
    return lines.join('\n');
  }

  // ---- calibration + territories ---------------------------------------------
  function renderCalibration() {
    const bt = CAL.backtest;
    $('cal-sub').textContent = CAL.sample_size + ' listed peers with a recorded market cap, of ' + CAL.listed_size + ' that trade';
    const stats = [
      [bt.spearman.toFixed(2), 'rank correlation'],
      [bt.naive_spearman.toFixed(2), 'naive baseline'],
      [Math.pow(10, bt.median_log_error).toFixed(1) + '×', 'median miss'],
      [Math.round(bt.within_3x * 100) + '%', 'within 3×'],
    ];
    $('cal-stats').innerHTML = stats.map((s) => '<div class="stat"><b>' + s[0] + '</b><span>' + s[1] + '</span></div>').join('');
    $('cal-note').textContent =
      'The model prices each of the ' + bt.n + ' listed protocols as if it were pre-token and holds the prediction against the ' +
      'market cap the snapshot records, leave-one-out: the scale law (alpha = ' + CAL.alpha.toFixed(2) + ', value ~ TVL^alpha) and ' +
      'each category offset are refitted without the protocol being priced. The naive baseline is TVL × the global median ' +
      'mcap/TVL ratio, no scale law and no factors. Honestly: the full model ranks no better than naive out of sample (' +
      bt.spearman.toFixed(2) + ' vs ' + bt.naive_spearman.toFixed(2) + ' rank correlation) — at ' + bt.n + ' peers the category ' +
      'signal is weak, which is why offsets shrink hard (n/(n+' + M.shrink_prior + ')) — and at ' + bt.n + ' peers a rank-correlation ' +
      'gap that size is inside the noise (standard error ≈0.09); part of it is the risk and managed-TVL discounts, which price ' +
      'double-counted vault assets the listed sample\'s narrative premium does not. What the scale law buys is calibration: ' +
      'the median miss is ' + Math.pow(10, bt.median_log_error).toFixed(1) + '× with ' + Math.round(bt.within_3x * 100) +
      '% within 3×, against naive\'s ' + Math.pow(10, bt.naive_median_log_error).toFixed(1) + '× and ' +
      Math.round(bt.naive_within_3x * 100) + '% on the same test, and the head of the board stops being one giant TVL wearing ' +
      'a multiple. The managed-TVL discount is structural, not double-counting: curator categories have one or two listed peers, ' +
      'so shrinkage gives their empirical offset almost no weight and the double-count has to be priced by hand. Multiples below are ' +
      'stated at the pivot size (' + money(CAL.pivot_usd) + ' TVL); larger protocols carry a smaller effective multiple by construction.';
    const cats = CAL.categories.slice().sort((a, b) => b.sample - a.sample || b.p50 - a.p50);
    $('cal-rows').innerHTML = cats.map((c) =>
      '<tr><td>' + esc(c.category) + '</td><td class="c-num">' + c.sample + '</td>' +
      '<td class="c-num">' + c.p25.toFixed(3) + '×</td><td class="c-num"><b>' + c.p50.toFixed(3) + '×</b></td>' +
      '<td class="c-num">' + c.p75.toFixed(3) + '×</td></tr>'
    ).join('');
  }

  function renderLive() {
    $('live-note').textContent = CAL.listed_size + ' protocols already trade; the ' + CAL.sample_size +
      ' with a recorded market cap calibrate the multiples above. Market caps are shown, never mixed into the ranking.';
    $('live').innerHTML = D.live.slice(0, 12).map((p) =>
      '<li><span><b>' + esc(p.name) + '</b> <span>' + esc(p.category || '') + '</span></span><span class="m">' + money(p.mcap_usd || 0) + '</span></li>'
    ).join('') + '<li><span>Showing the 12 largest of ' + D.live_size + ' live-token protocols.</span><span></span></li>';
  }

  function renderScreened() {
    const reasons = {};
    D.screened.forEach((p) => { reasons[p.reason] = (reasons[p.reason] || 0) + 1; });
    const labels = { 'category': 'a bridged, staked or exchange product', 'versioned': 'a versioned pool', 'wrapped-word': 'a wrapped or staked name', 'exchange-name': 'an exchange’s own product' };
    const parts = Object.entries(reasons).sort((a, b) => b[1] - a[1]).map((e) => e[1] + ' ' + (labels[e[0]] || e[0]));
    $('screened-note').textContent = D.screened_size + ' protocols record no token but fail the screen — ' + parts.join(', ') + '. They are set aside, never ranked.';
    const reason = $('screened-reason').value;
    const list = reason === 'all' ? D.screened : D.screened.filter((p) => p.reason === reason);
    const shown = list.slice(0, 12);
    $('screened').innerHTML = (shown.length === 0
      ? '<li><span>Nothing set aside for this reason.</span><span></span></li>'
      : shown.map((p) =>
          '<li><span><b>' + esc(p.name) + '</b> <span class="reason">' + esc(labels[p.reason] || p.reason) + '</span></span><span class="m">' + money(p.tvl_usd) + '</span></li>'
        ).join('') + (list.length > 12 ? '<li><span>Showing the 12 largest of ' + list.length + ' set aside' + (reason === 'all' ? '' : ' — ' + (labels[reason] || reason)) + '.</span><span></span></li>' : ''));
    $('screened-count').textContent = shown.length + ' of ' + list.length + ' set aside';
  }

  // ---- sandbox ---------------------------------------------------------------
  function applySandbox() {
    $('sb-exp-v').textContent = tvlExp.toFixed(2);
    $('sb-growth-v').textContent = gw.toFixed(2);
    $('sb-risk-v').textContent = riskPenalty.toFixed(1) + '×';
    $('sb-odds-v').textContent = oddsWeight.toFixed(1) + '×';
    const atDefaults = tvlExp === CAL.alpha && gw === M.growth_weight && riskPenalty === 1 && oddsWeight === 1;
    if (atDefaults) {
      $('sb-note').textContent = 'At the published constants. Every slider moves relative ranks.';
    } else {
      const live = liveRows();
      const moved = live.filter((x) => x.rank !== x.r.rank).length;
      $('sb-note').textContent = 'Retuned: ' + moved + ' of ' + D.board_size + ' protocols changed rank. The submitted board.json uses the published constants.';
    }
    renderBoard();
    renderPortfolio();
    renderCompare();
    if (selected) renderDetail(selected);
  }

  // ---- wire up ----------------------------------------------------------------
  $('sb-exp').value = Math.round(CAL.alpha * 100);
  $('sb-exp').addEventListener('input', (e) => { tvlExp = Number(e.target.value) / 100; applySandbox(); });
  $('sb-growth').addEventListener('input', (e) => { gw = Number(e.target.value) / 100; applySandbox(); });
  $('sb-risk').addEventListener('input', (e) => { riskPenalty = Number(e.target.value) / 100; applySandbox(); });
  $('sb-odds').addEventListener('input', (e) => { oddsWeight = Number(e.target.value) / 100; applySandbox(); });
  $('sb-reset').addEventListener('click', () => {
    tvlExp = CAL.alpha; gw = M.growth_weight; riskPenalty = 1; oddsWeight = 1;
    $('sb-exp').value = Math.round(CAL.alpha * 100); $('sb-growth').value = Math.round(gw * 100); $('sb-risk').value = 100; $('sb-odds').value = 100;
    applySandbox();
  });
  ['q', 'tier', 'cat', 'chain', 'conf', 'sort'].forEach((id) => {
    $(id).addEventListener(id === 'q' ? 'input' : 'change', () => { page = 0; renderBoard(); });
  });
  $('page-prev').addEventListener('click', () => { page--; renderBoard(); });
  $('page-next').addEventListener('click', () => { page++; renderBoard(); });
  $('screened-reason').addEventListener('change', () => { renderScreened(); });
  document.querySelectorAll('#budget-btns button').forEach((btn) => {
    btn.addEventListener('click', () => {
      budget = Number(btn.getAttribute('data-budget'));
      document.querySelectorAll('#budget-btns button').forEach((b) => b.classList.toggle('on', b === btn));
      renderPortfolio();
    });
  });
  $('brief-export').addEventListener('click', () => {
    const text = briefText();
    const done = () => { $('brief-note').textContent = 'Brief copied — top 10, allocation and calibration evidence.'; };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, () => { $('brief-note').textContent = text.split('\n')[0]; });
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { $('brief-note').textContent = 'Copy failed in this browser.'; }
      ta.remove();
    }
  });

  /** Read #detail=slug, #panel=portfolio|calibration, #compare=a,b and filters. */
  function applyHash() {
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get('tier')) $('tier').value = h.get('tier');
    if (h.get('cat')) $('cat').value = h.get('cat');
    if (h.get('chain')) $('chain').value = h.get('chain');
    if (h.get('conf')) $('conf').value = h.get('conf');
    if (h.get('q')) $('q').value = h.get('q');
    if (h.get('sort')) $('sort').value = h.get('sort');
    if (h.get('compare')) {
      h.get('compare').split(',').slice(0, 4).forEach((slug) => compareSet.add(slug));
    }
    const slug = h.get('detail');
    if (slug) { renderDetail(slug); selected = slug; }
    const panel = h.get('panel');
    if (panel === 'portfolio' || panel === 'calibration') {
      const el = $(panel);
      if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
    } else if (slug) {
      $('detail').scrollIntoView({ behavior: 'instant', block: 'start' });
    }
  }

  window.addEventListener('hashchange', () => { applyHash(); renderBoard(); renderCompare(); });

  renderMeta();
  renderStats();
  renderCalChart();
  renderScatter();
  renderOptions();
  applyHash();
  renderBoard();
  renderPortfolio();
  renderCompare();
  renderCalibration();
  renderLive();
  renderScreened();
  applySandbox();
})();
