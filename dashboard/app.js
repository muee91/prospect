// Prospect's page: the claim map, the claim file, the model sandbox.
//
// The model below mirrors lib/model.ts: the same constants, the same formula, the same
// work route. The board the reader sees is re-scored here from the rows' own figures, so
// the sandbox retunes the same model the program ran — never a second model. Change a
// slider and the board re-ranks live; that is the point: a model is a function, not a list.
(function () {
  'use strict';
  const D = window.PROSPECT;
  const $ = (id) => document.getElementById(id);
  const M = D.model;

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

  /** $2.75B, $771.11M — two decimals, so the survey arithmetic reads true. */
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

  /** The four multipliers and the implied value, from a row's own figures. */
  function scoreRow(r, mult, gw) {
    const cat = (D.category_multiples[r.category] ?? M.default_multiple) * mult;
    const g = Math.min(M.growth_cap, Math.max(M.growth_floor, r.change_7d === null ? 0 : r.change_7d));
    const gm = 1 + (g / 100) * gw;
    const age = r.age_days === null ? M.unknown_age_days : r.age_days;
    const mm = M.maturity_floor + (Math.min(Math.max(age, 0), M.maturity_days) / M.maturity_days) * M.maturity_range;
    const bm = 1 + M.breadth_step * Math.min(Math.max(r.chains.length - 1, 0), M.breadth_cap);
    return { implied: Math.max(1, Math.round(r.tvl_usd * cat * gm * mm * bm)), cat, gm, mm, bm, g };
  }

  /** How much capital one farm position needs, from the protocol's own TVL. */
  function capitalFor(tvl) {
    if (tvl >= 5e9) return 250;
    if (tvl >= 1e9) return 150;
    if (tvl >= 1e8) return 100;
    return 50;
  }

  /** How long to hold, from the protocol's age. */
  function holdDaysFor(age) {
    if (age === null) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }

  /** The work a category asks of a farmer — the same table as lib/model.ts. */
  const ACTIONS = [
    [(c) => c.includes('lend') || c.includes('cdp') || c.includes('collateral'), 'Put {capital} of USDC to work in {name} on {chain} — supply it and leave the position open.'],
    [(c) => c.includes('dex'), 'Seed {name}’s main pool on {chain} with {capital} of liquidity and leave it there.'],
    [(c) => c.includes('yield') || c.includes('leveraged farm') || c.includes('farm'), 'Stake {capital} in {name}’s main yield vault on {chain} and hold the shares.'],
    [(c) => c.includes('risk curator') || c.includes('allocator') || c.includes('liquidity manager'), 'Stake {capital} in a {name} vault on {chain} and hold the shares.'],
    [(c) => c.includes('rwa'), 'Take {capital} of the yield asset through {name} on {chain} and hold it.'],
    [(c) => c.includes('derivative') || c.includes('perpetual'), 'Post {capital} of USDC as margin on {name} and open one small hedge.'],
    [(c) => c.includes('prediction'), 'Fund {capital} and take one market position on {name}.'],
    [(c) => c.includes('basis trading'), 'Stake {capital} in the {name} basis vault on {chain} and leave it there.'],
    [(c) => c.includes('staking pool') || c.includes('restaking'), 'Stake {capital} of the chain’s staking asset with {name} and hold the receipt.'],
    [(c) => c.includes('chain'), 'Bridge {capital} of USDC to {chain} and put it to work in {name}’s flagship app.'],
    [(c) => c.includes('insurance'), 'Take {capital} of cover from {name} on {chain} and keep the policy in force.'],
    [(c) => c.includes('payments') || c.includes('crypto card'), 'Load {capital} onto the {name} card on {chain} and spend it down.'],
    [(c) => c.includes('privacy'), 'Put {capital} into {name}’s private pool on {chain} and hold the receipt.'],
    [(c) => c.includes('options vault'), 'Stake {capital} in the {name} options vault on {chain} and hold the shares.'],
    [(c) => c.includes('indexes'), 'Buy {capital} of the {name} index on {chain} and sit on it.'],
    [(c) => c.includes('stablecoin wrapper') || c.includes('dual-token'), 'Mint {capital} of the stable asset with {name} on {chain}.'],
    [(c) => c.includes('governance incentives'), 'Stake {capital} with {name} on {chain}, then vote when a proposal opens.'],
    [(c) => c.includes('otc marketplace'), 'Put one {capital} OTC order through {name} on {chain} and settle it.'],
    [(c) => c.includes('anchor btc') || c.includes('decentralized btc'), 'Mint {capital} of the BTC-backed asset with {name} on {chain} and hold it.'],
    [(c) => c.includes('cedefi'), 'Stake {capital} in the {name} CeDeFi vault on {chain} and hold the shares.'],
    [(c) => c.includes('uncollateralized lending'), 'Lend {capital} of USDC to the {name} credit pool on {chain}.'],
    [(c) => c.includes('interest rate'), 'Open one {capital} rate position on {name} and carry it through the week.'],
  ];

  /** The category's one action, with the protocol's own name, chain and capital filled in. */
  function actionFor(r) {
    const c = (r.category || '').toLowerCase();
    const found = ACTIONS.find((a) => a[0](c));
    const template = found ? found[1] : 'Put {capital} of USDC to work in {name} on {chain} and leave the position open.';
    const chain = r.chains.length > 0 ? r.chains[0] : 'its main chain';
    return template.split('{capital}').join('$' + capitalFor(r.tvl_usd)).split('{chain}').join(chain).split('{name}').join(r.name);
  }

  /** The names of the route's six stops, in order. */
  const STOP_NAMES = ['Stake the claim', 'Work the ground', 'Walk the claim', 'Hold the claim', 'Assay first', 'Log the claim'];

  /** The one move a farmer repeats each week, by the protocol's line of work. */
  const WEEKLY = [
    [(c) => c.includes('lend') || c.includes('cdp') || c.includes('collateral'), 'supply, borrow or repay once'],
    [(c) => c.includes('dex'), 'swap once or top up the pool'],
    [(c) => c.includes('yield') || c.includes('leveraged farm') || c.includes('farm'), 'claim once or top up the vault'],
    [(c) => c.includes('risk curator') || c.includes('allocator') || c.includes('liquidity manager'), 'check the vault and make one deposit or vote'],
    [(c) => c.includes('derivative') || c.includes('perpetual') || c.includes('options vault'), 'adjust the hedge once'],
    [(c) => c.includes('prediction'), 'settle or place one position'],
    [(c) => c.includes('rwa') || c.includes('basis trading'), 'check the vault and top up once'],
    [(c) => c.includes('staking pool') || c.includes('restaking'), 'check the stake and claim once'],
    [(c) => c.includes('chain'), 'use the flagship app once'],
    [(c) => c.includes('governance incentives'), 'vote once when a proposal opens'],
  ];

  /** The weekly move for a protocol, or the general one when its line of work names none. */
  function weeklyFor(r) {
    const c = (r.category || '').toLowerCase();
    const found = WEEKLY.find((w) => w[0](c));
    return found ? found[1] : 'make one qualifying move — a deposit, a borrow, a swap or a vote';
  }

  /** A protocol's work route: six stops, each an action with a cost and a time. */
  function farmSteps(r) {
    const capital = capitalFor(r.tvl_usd);
    const hold = holdDaysFor(r.age_days);
    const weekly = weeklyFor(r);
    return [
      { text: 'Open a fresh wallet for this claim alone, fund it with only what you mean to stake, and keep the seed phrase offline.', cost: 'under $3 in gas to open it', time: '5 minutes' },
      { text: actionFor(r), cost: '$' + capital + ' of capital, about $' + (capital >= 150 ? 8 : 4) + ' of gas to set up', time: '15 minutes to set up' },
      { text: 'Come back once a week and ' + weekly + '; one real action keeps the claim warm.', cost: 'about $2 in gas a week', time: '10 minutes a week' },
      { text: 'Leave the stake in the ground for at least ' + hold + ' days, so the work is counted in more than one snapshot.', cost: 'the $' + capital + ' stays staked', time: hold + ' days' },
      { text: 'When the time comes, open ' + r.name + '’s own points or rewards page and claim only through the link it publishes — never pay anyone to claim for you.', cost: 'nothing to check; never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in the field book, so you can repeat the stake or unwind it cleanly.', cost: 'nothing but the book', time: '5 minutes' },
    ];
  }

  // ---- state ---------------------------------------------------------------
  let mult = 1;
  let gw = M.growth_weight;
  let selected = null;

  /** Rows with a live implied value under the sandbox settings, ranked. */
  function liveRows() {
    const scored = D.rows.map((r) => {
      const s = scoreRow(r, mult, gw);
      return { r, implied: s.implied, s };
    });
    scored.sort((a, b) => b.implied - a.implied || (a.r.slug < b.r.slug ? -1 : a.r.slug > b.r.slug ? 1 : 0));
    scored.forEach((x, i) => { x.rank = i + 1; });
    return scored;
  }

  /** The current filters. */
  function filters() {
    return {
      q: $('q').value.trim().toLowerCase(),
      tier: $('tier').value,
      cat: $('cat').value,
      chain: $('chain').value,
      sort: $('sort').value,
    };
  }

  /** Rows after filters and sort. */
  function visibleRows() {
    const f = filters();
    let list = liveRows().filter((x) => {
      if (f.tier !== 'all' && x.r.tier !== f.tier) return false;
      if (f.cat !== 'all' && (x.r.category || '') !== f.cat) return false;
      if (f.chain !== 'all' && !x.r.chains.includes(f.chain)) return false;
      if (f.q) {
        const hay = (x.r.name + ' ' + (x.r.category || '') + ' ' + x.r.chains.join(' ')).toLowerCase();
        if (!hay.includes(f.q)) return false;
      }
      return true;
    });
    if (f.sort === 'tvl') list.sort((a, b) => b.r.tvl_usd - a.r.tvl_usd);
    else if (f.sort === 'growth') list.sort((a, b) => (b.r.change_7d ?? -1e9) - (a.r.change_7d ?? -1e9));
    else if (f.sort === 'age') list.sort((a, b) => (b.r.age_days ?? -1) - (a.r.age_days ?? -1));
    else if (f.sort === 'name') list.sort((a, b) => (a.r.name < b.r.name ? -1 : 1));
    return list;
  }

  // ---- render --------------------------------------------------------------
  function renderMeta() {
    $('meta-snapshot').textContent = 'Snapshot ' + D.as_of;
    $('meta-model').textContent = D.model_version + ' model';
    $('foot-source').textContent = D.source;
    $('foot-asof').textContent = D.as_of;
    $('foot-model').textContent = D.model_version;
    $('hero-count').textContent = D.board_size;
  }

  function renderStats() {
    const top = Math.max.apply(null, D.rows.map((r) => r.implied_value_usd));
    const covered = D.rows.filter((r) => r.tier === 'surveyed').length;
    const stats = [
      [D.board_size, 'claims ranked'],
      [covered + '/' + D.watchlist_size, 'watchlist covered'],
      [D.early_size, 'open ground'],
      [money(D.total_implied_usd), 'total implied value', true],
      [money(top), 'largest claim', true],
      [D.screened_size, 'set aside'],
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
    const top = list.reduce((m, x) => Math.max(m, x.implied), 1);
    $('count').textContent = list.length + ' of ' + D.board_size + ' claims';
    if (list.length === 0) {
      $('rows').innerHTML = '<tr><td colspan="7"><div class="empty">No claims match — clear a filter.</div></td></tr>';
      return;
    }
    $('rows').innerHTML = list.map((x) => {
      const r = x.r;
      const chains = r.chains.slice(0, 2).join(', ') + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '');
      const pct = Math.max(2, Math.round((x.implied / top) * 100));
      return '<tr data-slug="' + esc(r.slug) + '"' + (selected === r.slug ? ' class="sel"' : '') + '>' +
        '<td class="c-rank">' + x.rank + '</td>' +
        '<td class="c-name"><b>' + esc(r.name) + '</b><span>' + esc(r.category || 'Uncategorised') + ' on ' + esc(chains || '—') + '</span></td>' +
        '<td class="c-num">' + money(r.tvl_usd) + '</td>' +
        '<td class="c-num">' + pctFmt(r.change_7d) + '</td>' +
        '<td class="c-num">' + ageFmt(r.age_days) + '</td>' +
        '<td class="c-val"><span class="valbar"><span class="track"><span class="fill" style="width:' + pct + '%"></span></span><b>' + money(x.implied) + '</b></span></td>' +
        '<td><span class="pill ' + r.tier + '">' + (r.tier === 'surveyed' ? 'Surveyed' : 'Open ground') + '</span></td>' +
        '</tr>';
    }).join('');
    document.querySelectorAll('#rows tr[data-slug]').forEach((tr) => {
      tr.addEventListener('click', () => openDetail(tr.getAttribute('data-slug'), true));
    });
  }

  function renderDetail(slug) {
    const found = liveRows().find((x) => x.r.slug === slug);
    if (!found) return;
    const r = found.r;
    const s = found.s;
    const base = r.tvl_usd * s.cat;
    selected = slug;
    $('d-kicker').textContent = 'Claim file · Rank ' + found.rank + ' · ' + (r.tier === 'surveyed' ? 'Surveyed — on the watchlist' : 'Open ground — below the $50M floor');
    $('d-name').textContent = r.name;
    $('d-sub').textContent = (r.category || 'Uncategorised') + ' · ' + chainShort(r.chains) + ' · TVL ' + money(r.tvl_usd) + ' · listed ' + (r.listed_at || 'unknown');
    $('d-value').textContent = money(found.implied);
    const factor = (label, val, note) => '<div class="factor"><span>' + label + '</span><b>' + val + '</b><small>' + note + '</small></div>';
    $('d-survey').innerHTML =
      factor('Ground', money2(base), 'TVL ' + money2(r.tvl_usd) + ' × ' + s.cat.toFixed(2)) +
      '<div class="op">×</div>' +
      factor('Grade', '×' + s.gm.toFixed(3), '7d ' + (r.change_7d === null ? 'unreported' : (r.change_7d > 0 ? '+' : '') + (Math.round(r.change_7d * 100) / 100) + '%')) +
      '<div class="op">×</div>' +
      factor('Maturity', '×' + s.mm.toFixed(4), ageFmt(r.age_days) + ' with no token') +
      '<div class="op">×</div>' +
      factor('Breadth', '×' + s.bm.toFixed(3), r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's')) +
      '<div class="op">=</div>' +
      factor('Implied value', money(found.implied), 'if it launched today');
    const steps = farmSteps(r);
    const capital = capitalFor(r.tvl_usd);
    $('d-route').innerHTML = steps.map((st, i) =>
      '<li><span class="node">' + (i + 1) + '</span><b>' + STOP_NAMES[i] + '</b><p>' + esc(st.text) + '</p><div class="meta">Cost: ' + esc(st.cost) + ' · Time: ' + esc(st.time) + '</div></li>'
    ).join('');
    $('d-facts').textContent = 'Route total: about $' + capital + ' of capital, ' + holdDaysFor(r.age_days) + ' days on the ground. ' +
      'Snapshot ' + D.as_of + ' · ' + D.source + '. “Records no token” is the snapshot’s record, not proof a token does not exist.';
    $('detail').hidden = false;
  }

  function openDetail(slug, scroll) {
    renderDetail(slug);
    renderBoard();
    try { history.replaceState(null, '', '#detail=' + slug); } catch (e) { /* hash only */ }
    if (scroll) $('detail').scrollIntoView({ behavior: 'instant', block: 'start' });
  }

  function renderLive() {
    $('live').innerHTML = D.live.slice(0, 12).map((p) =>
      '<li><span><b>' + esc(p.name) + '</b> <span>' + esc(p.category || '') + '</span></span><span class="m">' + money(p.mcap_usd || 0) + '</span></li>'
    ).join('') + '<li><span>Showing the 12 largest of ' + D.live_size + ' live-token protocols.</span><span></span></li>';
  }

  function renderScreened() {
    const reasons = {};
    D.screened.forEach((p) => { reasons[p.reason] = (reasons[p.reason] || 0) + 1; });
    const labels = { 'category': 'a bridged, staked or exchange product', 'versioned': 'a versioned pool', 'wrapped-word': 'a wrapped or staked name', 'exchange-name': 'an exchange’s own product', 'not-on-watchlist': 'not on the watchlist — the house also checks a parent protocol this snapshot does not carry' };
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

  // ---- sandbox -------------------------------------------------------------
  function applySandbox() {
    const changed = liveRows().filter((x) => {
      const orig = D.rows.find((r) => r.slug === x.r.slug);
      return orig && orig.implied_value_usd !== x.implied;
    }).length;
    $('sb-mult-v').textContent = mult.toFixed(2) + '×';
    $('sb-growth-v').textContent = gw.toFixed(2);
    $('sb-note').textContent = (mult === 1 && gw === M.growth_weight)
      ? 'At the published constants. Move a slider and the board re-ranks live.'
      : 'Retuned: multiple ' + mult.toFixed(2) + '×, growth weight ' + gw.toFixed(2) + ' — ' + changed + ' of ' + D.board_size + ' claims changed value. The submitted board.json uses the published constants.';
    renderBoard();
    if (selected) renderDetail(selected);
  }

  // ---- wire up -------------------------------------------------------------
  $('model-toggle').addEventListener('click', () => {
    const body = $('model-body');
    body.hidden = !body.hidden;
    $('model-caret').textContent = body.hidden ? '+' : '−';
  });
  $('sb-mult').addEventListener('input', (e) => { mult = Number(e.target.value) / 100; applySandbox(); });
  $('sb-growth').addEventListener('input', (e) => { gw = Number(e.target.value) / 100; applySandbox(); });
  $('sb-reset').addEventListener('click', () => {
    mult = 1; gw = M.growth_weight;
    $('sb-mult').value = 100; $('sb-growth').value = Math.round(gw * 100);
    applySandbox();
  });
  ['q', 'tier', 'cat', 'chain', 'sort'].forEach((id) => {
    $(id).addEventListener(id === 'q' ? 'input' : 'change', () => { renderBoard(); });
  });
  $('screened-reason').addEventListener('change', () => { renderScreened(); });

  /** Read #detail=slug, #tier=, #cat=, #chain=, #q=, #sort= from the address. */
  function applyHash() {
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get('tier')) $('tier').value = h.get('tier');
    if (h.get('cat')) $('cat').value = h.get('cat');
    if (h.get('chain')) $('chain').value = h.get('chain');
    if (h.get('q')) $('q').value = h.get('q');
    if (h.get('sort')) $('sort').value = h.get('sort');
    const slug = h.get('detail');
    if (slug) { renderDetail(slug); selected = slug; }
  }

  window.addEventListener('hashchange', () => { applyHash(); renderBoard(); });

  renderMeta();
  renderStats();
  renderOptions();
  applyHash();
  renderBoard();
  renderLive();
  renderScreened();
})();
