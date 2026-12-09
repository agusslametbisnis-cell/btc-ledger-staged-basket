# BTC Ledger — Strategy

Starting capital: 1 BTC (paper). Trade ETH, SOL, RAY against BTC on
15-minute candles for 72 hours (288 steps). Fee 0.3% per trade.
Score = Final BTC × (1 − worst drawdown).

## Rules

1. **Staged entry, not all-in on candle 1.** Buy 20% of total holdings
   into each of ETH, SOL and RAY at step 0 (60% invested, 40% kept in
   BTC), so the first candle does not decide the whole entry.
2. **Momentum top-up.** At step 8, add 20% more into the two assets
   with the strongest 8-step momentum. Weights follow relative
   strength instead of equal thirds.
3. **Stop.** Sell everything back to BTC if total holdings fall more
   than 4% from their peak. This caps the drawdown, which the score
   punishes as hard as it rewards gains.
4. **One strict re-entry.** After a stop-out, re-enter once only if
   holdings have recovered to at least 98% of the peak and all three
   assets are rising on a 24-step window — so a recovery rally is not
   missed, but whipsaws are not chased.
5. **Trade little.** At most 8 orders. The 0.3% fee is larger than a
   typical 15-minute move, so every active timing rule tested scored
   below buy-and-hold on the dev window; this bot only trades on
   entry, one top-up, a stop, and at most one re-entry.
6. **Exact arithmetic.** All calculations use BigInt, no floats.

## Dev result (grade-local, --driver process)

Score **1.0570** (final BTC 1.0793, drawdown 2.07%, 5 trades,
0 rejected) — above Ketua's baseline 1.0544. On the reversed
dev window the bot scored 0.9285 vs the baseline's 0.8881,
so the edge is not a one-window fluke.
