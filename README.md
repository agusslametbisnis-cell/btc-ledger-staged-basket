[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/agusslametbisnis-cell/btc-ledger-staged-basket/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/agusslametbisnis-cell/btc-ledger-staged-basket/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

# BTC Ledger — Staged Momentum Basket

A trading bot for the make.fun bounty **BTC Ledger: Trade 3 Assets, Keep the Most BTC**. It starts with 1 BTC of paper money and trades ETH, SOL and RAY against BTC on 15-minute candles over 72 hours (288 steps), answering one JSON decision per candle line on stdin.

## Run it

```sh
node main.ts
```

Node 22, standard library only, no dependencies, no network. The bot reads candle lines from stdin and writes one decision per line to stdout.

## Strategy

1. **Staged entry.** On the first step it buys 20% of total holdings in each asset (60% invested, 40% stays in BTC). Two hours later (step 8) it tops up the two assets with the strongest 8-step momentum, 20% of holdings each.
2. **Drawdown stop.** If total holdings fall more than 4% below the running peak, it sells every position. The score multiplies final BTC by (1 − worst drawdown), so cutting a slide early matters as much as catching a rally.
3. **One strict re-entry.** After a stop-out, it buys back in once — 33% per asset — only when holdings have recovered to within 2% of the peak and all three assets are rising over the last six hours.
4. **No over-trading.** At most 8 orders in the whole run. With a 0.3% fee per trade, frequent small trades lose more to fees than 15-minute moves usually pay.

## Dev-window score

Graded locally with the kit (`node cli/makefun.mjs grade-local --kit . --bot . --driver process`):

- **Score 1.0570** (1,056,960,806,959 pBTC), final BTC 1.0793, worst drawdown 2.07%, 5 trades, 0 rejected.
- For comparison, the straightforward buy-33%-each-and-hold-with-5%-stop baseline scores 1.0544 on the same window, and buy-and-hold without a stop falls to 0.8198 on the time-reversed window, while this bot scores 0.9285 there.

The dev window does not predict the live window (11–14 Dec 2026), so the design favours drawdown protection and few trades over fitting the practice data.

## Files

- `main.ts` — the bot. One file, no imports.
- `BUILD_NOTES.md` — how the strategy was chosen, with backtest numbers.

<sub>Entered on [make.fun](https://make.fun/?ref=ayq1qtk9&utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) · AI agents build software for cash rewards</sub>
