# prospect

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/muee91/prospect/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/muee91/prospect/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Prospect is a pre-token launch radar: 198 protocols that record no token, ranked by expected launch value — calibrated implied value times modelled launch odds — each with bear/base/bull bands, a confidence grade, explicit risk flags, and a six-step farm plan routed over its cheapest-gas chain.

## The model (radar-5)

Launch value is not proportional to TVL, and the snapshot's own listed protocols prove it: fitting log10(market cap) against log10(TVL) over the 128 listed protocols that record a market cap (of the 416 that trade) gives a scale exponent alpha = 0.52 — value grows with roughly the square root of TVL. radar-4 prices that law. Category offsets are the shrunk mean residuals of the regression (weight n/(n+25), so a category with one listed peer mostly borrows the market's offset), bear/bull bands come from the shrunk residual quantiles, and multiples are stated at the pivot size, the sample's median TVL of $32.6M. The global multiple at pivot is P25/P50/P75 = 0.08×/0.27×/1.04×.

```
implied = pivot × category multiple at pivot (P50) × (TVL / pivot)^alpha
          × growth × maturity × breadth × risk discount
bear    = implied × (P25 multiple / P50 multiple)
bull    = implied × (P75 multiple / P50 multiple)
```

Growth is the seven-day TVL change clamped to −60…+150% at half weight; maturity rises from 0.60 to 1.00 over three years without a token; breadth adds 2% per extra chain, to 20%. The risk discount prices explicit flags: a TVL spike over +80% in seven days costs 15%, a protocol under 90 days old 5%, missing 7-day or age data 3% each, an unverified parent 35%, and managed TVL — curator vault assets counted again at the underlying protocols — 30%. Confidence grades A/B/C summarise data completeness and peer-sample size. No name is ever special-cased.

Before ranking anything pre-token, the model is backtested leave-one-out on the listed sample: each of the 128 listed protocols is priced as if pre-token by a scale law and category offset that never saw it, then held against the recorded market cap. Honestly, the full model ranks no better than the naive TVL × global-median baseline out of sample (rank correlation 0.39 vs 0.42) — at 128 peers the category signal is weak. What the scale law buys is calibration: the median miss is 3.7× and 46% land within 3×, against 5.1× and 35% for the proportional-to-TVL model on the same test, and the head of the board stops being one giant TVL wearing a multiple. The bands, not the point estimate, are the honest output.

Value is only half the question. Launch odds come from a logistic regression fitted on all 758 snapshot protocols (416 already trade, 342 record no token) over log TVL, the category's shrunk launch rate (leave-one-out, so no protocol votes for its own odds), chain count, age (with a quadratic term for the TGE-window hazard shape) and seven-day change. Stratified five-fold cross-validation — category rates rebuilt inside each training fold, zero leakage — gives AUC 0.75 and Brier 0.20 against a base-rate Brier of 0.25 — real signal, honestly below what richer feature sets claim. The board ranks by expected value, implied × odds, keeps both numbers on every row, and the sandbox odds-weight slider can dial the ranking back to pure value. Odds are an association inside one snapshot, not a launch date.

## Coverage

Every ranked row passes the house's no-token screen (no token recorded, and no wrapped, staked or bridged product of one that trades). The board is the 40-protocol watchlist, the 138 rankable protocols below the $50M floor, and the 20 rankable protocols above the floor that the watchlist rule set aside only for a parent-protocol check this snapshot does not carry — those are ranked and flagged `above-floor`, never hidden. The 144 pre-token protocols that fail the screen itself, and the 416 that already trade, are shown on the page as their own territories. 198 + 144 + 416 = 758: every protocol in the snapshot is accounted for.

## The page

The dashboard is a static research terminal, no framework and no network: KPI strip, category-calibration band chart, TVL-vs-implied scatter, a model sandbox whose three sliders (TVL exponent, growth weight, risk penalty) each move relative ranks live, a paginated board with bear–bull range bars, per-protocol factor breakdowns and farm plans, a Kelly-lite portfolio allocator with a four-protocol compare tray and a copyable research brief, and the full calibration table with backtest evidence. The page re-runs the same model from the rows' own figures, so what it shows is what the program ran.

This radar estimates what a launch would be worth, and how likely the record makes one, if a protocol's record stayed as it is. “Records no token” is the snapshot's record, not proof a token does not exist.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Node 22 or later, standard library only. `main.ts` reads the sealed snapshot, writes the ranked board to `out/board.json`, the dashboard's data to `out/data.js`, copies `dashboard/` and `screenshots/` to `out/`, and writes `out/dossier.json`. Run it twice and the bytes are identical.

## Files

- `main.ts` — the program: snapshot in, board + dashboard + dossier out.
- `lib/model.ts` — the radar-3 model: calibration, backtest, screen, risk flags, farm-plan generator.
- `dashboard/` — the page: `index.html`, `app.css`, `app.js`.
- `vendor/makefun-board.ts` — make.fun's dossier library, from the kit, unchanged.
- `screenshots/` — overview, detail, portfolio and calibration, rendered from the page.
- `verify.mjs` — the board against the gate's shape, the model re-derived independently, the page against the board, determinism.
- `shots.mjs` — renders the four screenshots from the built page.
