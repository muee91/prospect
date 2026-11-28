# prospect

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/muee91/prospect/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/muee91/prospect/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Prospect is a pre-token claim map: 178 protocols that record no token, ranked by what a launch would be worth if each protocol's record stayed as it is — each with a six-stop work route to farm it.

## How a claim is surveyed

Implied value follows only from the sealed snapshot's own figures — TVL, seven-day growth, how long the protocol has run with no token, its category and its chains:

```
implied = TVL × category multiple × growth × maturity × breadth
```

Category multiples are the model's own assumption, stated on the page and retunable in the sandbox: chains 0.45, dexes 0.35, lending and CDPs 0.32, derivatives 0.30, curators and allocators 0.28, yield 0.25, RWA and basis trading 0.22, everything else 0.22. Growth is the seven-day TVL change clamped to −60…+150% at half weight; maturity rises from 0.60 to 1.00 over three years without a token; breadth adds 2% per extra chain, to 20%. No name is ever special-cased.

Every ranked row passes the house's no-token screen (no token recorded, and no wrapped, staked or bridged product of one that trades). The board is the 40-protocol watchlist plus the 138 rankable protocols below the $50M floor — 178 rows, not a round number, because 72 below-floor protocols fail the screen and are set aside with their reasons, never ranked. Another 164 protocols that record no token but fail the screen, and the 416 that already trade, are shown on the page as their own territories, never mixed into the ranking.

This radar does not predict whether or when a token launches. “Records no token” is the snapshot's record, not proof a token does not exist.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Node 22 or later, standard library only. `main.ts` reads the sealed snapshot, writes the ranked board to `out/board.json`, the dashboard's data to `out/data.js`, copies `dashboard/` and `screenshots/` to `out/`, and writes `out/dossier.json`. Run it twice and the bytes are identical.

## Files

- `main.ts` — the program: snapshot in, board + dashboard + dossier out.
- `lib/model.ts` — the radar-2 model, the screen, and the work-route generator.
- `dashboard/` — the page: `index.html`, `app.css`, `app.js`. The page re-runs the model from the rows' own figures, so the sandbox and the route it shows are the same ones the program ran.
- `vendor/makefun-board.ts` — make.fun's dossier library, from the kit, unchanged.
- `screenshots/` — the claim map, a claim file, and a filtered map, rendered from the page.

## Verify

```sh
node verify.mjs
```

Checks the board against the gate's shape (coverage, ranks, order, farm steps), the page against the board (rows, search, filters, detail, sandbox, no network), and that two runs of `main.ts` write identical bytes.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
