# Build notes — BTC Ledger, Akun 4

## What was built

`main.ts`: a single-file Node 22 bot (no imports, no dependencies) that
speaks the `agent-fun/btc-ledger/v1` line protocol: one JSON candle per
line in, exactly one JSON decision per line out. All money math is exact
`BigInt` in pBTC, following RULES.txt (buy spends floor(E x N / 100),
fills at the next candle's open with a 0.3% fee; sells fill the same way).

## How the strategy was chosen

A local float simulator (`sim/sim.py`, kept outside this repo) replayed
the kit's practice dataset (Dec 1–4 2026, 288 steps) and the same window
time-reversed as a robustness check. It reproduced the reference baseline
exactly (buy 33% each at step 0 with a 5% stop: score 1.0544, final
1.0809, drawdown 2.45%) and the 100%-ETH cherry-pick (1.0689), which
validated the simulator.

Two lessons from the search:

- Every trade must be at least 20% of total holdings, so fine-grained
  DCA (e.g. 12.5% tranches) is impossible: those orders count as holds.
  The entry is therefore staged in two waves of 20% per asset.
- A re-entry rule that fires on any short momentum bounce whipsaws badly
  on the reversed window (83 trades, score 0.58). The shipped re-entry
  fires only once, only on a recovery to within 2% of the peak with all
  three assets rising over 24 steps, and never fired in either test window.

Final design: 20% per asset at step 0; top up the two strongest by
8-step momentum with 20% each at step 8; sell everything on a 4% fall
from the running peak; one strict re-entry as above.

## Scores

| Variant | Dev window | Reversed window |
| --- | --- | --- |
| Shipped bot (grade-local, exact) | **1.0570** | 0.9285 (sim) |
| Baseline: 33% each, 5% stop | 1.0544 | 0.8881 (sim) |
| Buy-and-hold, no stop | 1.0549 | 0.8198 (sim) |

Dev grade-local: score 1,056,960,806,959 pBTC, final 1,079,343,034,874
pBTC, drawdown 20,736 ppm, 5 trades (ETH 2, SOL 2, RAY 1), 0 rejected,
result_sha256 2d16f8e1d18f5ed97b1deb6b3321131f59e0abb227b8023a76ab12b5ca9595d2
(process driver, node v24.22.1 on this machine; the server grades on node 22).

## What was not done

- No 100%-single-asset entry: it scores 1.0689 on dev but is a
  cherry-pick with no robustness, so it was rejected.
- No timing rules that trade every candle: the fee (0.3% per trade)
  beats ordinary 15-minute moves, and every such variant tested below
  buy-and-hold on the dev window.
- The live window (Dec 11–14) is a different market regime; nothing
  here is fitted to it, and the dev score does not predict it.
