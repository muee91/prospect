# prospect

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/muee91/prospect/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/muee91/prospect/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Prospect is a pre-token launch radar: 198 protocols that record no token, ranked by calibrated implied launch value — each with bear/base/bull bands, a confidence grade, explicit risk flags, and a six-step farm plan routed over its cheapest-gas chain.

## The model (radar-3)

Category multiples are not assumed. The snapshot's own listed protocols that record a market cap (128 of the 416 that trade) give an empirical mcap/TVL distribution per category; quantiles are computed in log space and shrunk toward the global distribution with weight n/(n+25) — the prior is chosen by leave-one-out cross-validation, because weaker shrinkage lets thin categories overfit and scores worse out of sample. Global P25/P50/P75 = 0.05×/0.21×/1.05×.

```
implied = TVL × category multiple (shrunk P50) × growth × maturity × breadth × risk discount
bear    = implied × (shrunk P25 / shrunk P50)
bull    = implied × (shrunk P75 / shrunk P50)
```

Growth is the seven-day TVL change clamped to −60…+150% at half weight; maturity rises from 0.60 to 1.00 over three years without a token; breadth adds 2% per extra chain, to 20%. The risk discount prices explicit flags: a TVL spike over +80% in seven days costs 15%, a protocol under 90 days old 5%, missing 7-day or age data 3% each. Confidence grades A/B/C summarise data completeness and peer-sample size. No name is ever special-cased.

Before ranking anything pre-token, the model is backtested leave-one-out on the listed sample: each of the 128 listed protocols is priced as if pre-token by a calibration that never saw it, then held against the recorded market cap. Honestly, at 128 peers the category signal is weak and the full model only matches the naive TVL × global-median baseline out of sample (rank correlation 0.42 vs 0.42); the median miss is 5.1× and 35% land within 3×. What calibration adds is structure — bear–bull bands, confidence grades, risk flags — and the bands, not the point estimate, are the honest output. The 20 above-floor protocols carry a 0.65 risk discount for their unverified parent.

## Coverage

Every ranked row passes the house's no-token screen (no token recorded, and no wrapped, staked or bridged product of one that trades). The board is the 40-protocol watchlist, the 138 rankable protocols below the $50M floor, and the 20 rankable protocols above the floor that the watchlist rule set aside only for a parent-protocol check this snapshot does not carry — those are ranked and flagged `above-floor`, never hidden. The 144 pre-token protocols that fail the screen itself, and the 416 that already trade, are shown on the page as their own territories. 198 + 144 + 416 = 758: every protocol in the snapshot is accounted for.

## The page

The dashboard is a static research terminal, no framework and no network: KPI strip, category-calibration band chart, TVL-vs-implied scatter, a model sandbox whose three sliders (TVL exponent, growth weight, risk penalty) each move relative ranks live, a paginated board with bear–bull range bars, per-protocol factor breakdowns and farm plans, a Kelly-lite portfolio allocator with a four-protocol compare tray and a copyable research brief, and the full calibration table with backtest evidence. The page re-runs the same model from the rows' own figures, so what it shows is what the program ran.

This radar estimates what a launch would be worth if a protocol's record stayed as it is; it does not predict whether or when a token launches. “Records no token” is the snapshot's record, not proof a token does not exist.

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
