// Akun 4 — Staged Momentum Basket for BTC Ledger (make.fun).
//
// A bot that starts with 1 BTC of paper money and trades ETH, SOL and RAY
// against BTC on 15-minute candles, answering one JSON decision per candle
// line on stdin. It was written from the kit's RULES.txt and the practice
// dataset alone; no other entrant's code was read or copied.
//
// Idea, in three parts. First, the entry is staged, not all-in at the
// open: 20% of total holdings goes into each asset on the first step, and
// two hours later the two assets with the strongest 2-hour momentum get a
// second 20% each. Staging keeps 40% of the money in BTC while the window
// shows its first direction, and the top-up leans toward whatever is
// actually rising instead of splitting the money evenly and blindly.
//
// Second, the score multiplies the final BTC by one minus the worst
// drawdown, so a 4% fall from the running peak sells every position.
// Four percent is tight enough to cut a real slide early (on the reversed
// practice window it kept the score far above buy-and-hold) and loose
// enough not to fire on ordinary 15-minute noise in the dev window.
//
// Third, a stop-out is not the end: once, and only once, the bot buys
// back in when the damage has healed, total holdings back within 2% of
// the peak and all three assets rising over the last six hours. A dip
// that recovers is a buying chance, not a reason to sit in BTC while
// the rally leaves.
//
// Nothing here trades on a single candle's direction and nothing
// re-trades on every step: the whole run makes at most eight orders.
// With a 0.3% fee per trade, frequent small trades lose more to fees
// than 15-minute moves usually pay.
//
// The protocol (agent-fun/btc-ledger/v1), one JSON object per line each
// way and nothing else on either stream:
//   - In: {"asset":"ETH","t":<close ms>,"open":"…","high":"…","low":"…",
//     "close":"…","volume":"0"} — prices are decimal integer strings in
//     pBTC (10^-12 BTC) per whole unit; one line per asset per step in
//     the order ETH, SOL, RAY.
//   - Out: {"action":"hold"} | {"action":"buy","pct":N} |
//     {"action":"sell","pct":N}, N a whole number from 20 to 100.
//     Anything else counts as a hold.
//   - Read lines until stdin ends, then exit.
//
// All money math is exact BigInt in pBTC, following the rules: a buy of
// N spends floor(E x N / 100) and fills at the next candle's open as
// floor(floor(spend x 9970 / 10000) x 10^12 / open); a sell fills the
// same way, proceeds floor(value(qty, open) x 9970 / 10000). An order
// decided on the last step never fills, so the bot never orders there.

const STEP_MS = 15 * 60_000;
const FEE_NUM = 9970n;
const FEE_DEN = 10000n;
const SCALE = 1000000000000n; // 10^12 pBTC per BTC, and per whole asset unit
const ASSETS = ["ETH", "SOL", "RAY"] as const;
const HOLD = '{"action":"hold"}\n';

/** What the bot knows about one asset: its closes, its position, its pending order. */
interface AssetState {
  closes: bigint[];
  qty: bigint; // position, in 10^-12 units
  pending: { side: "buy" | "sell"; amount: bigint } | null;
  lastT: number; // close time of its previous line
  lines: number; // lines seen for this asset, so wave steps count per asset
}

const assets = new Map<string, AssetState>();
for (const a of ASSETS) {
  assets.set(a, { closes: [], qty: 0n, pending: null, lastT: 0, lines: 0 });
}

let btc = SCALE; // BTC balance, pBTC; starts at exactly 1 BTC
let pendingSpend = 0n; // pBTC promised to buys still waiting to fill
let peak = SCALE; // running peak of total holdings, pBTC
let stopped = false; // a stop-out has fired and no re-entry has happened yet
let reentered = false; // the one re-entry has been used
const reentryBought = new Set<string>();

/** Total holdings E: BTC balance plus every position at its latest close, no fee. */
function totalHoldings(): bigint {
  let e = btc;
  for (const s of assets.values()) {
    if (s.qty > 0n && s.closes.length > 0) {
      e += (s.qty * s.closes[s.closes.length - 1]) / SCALE;
    }
  }
  return e;
}

/** Fill this asset's pending order at its next candle's open. */
function fillPending(name: string, open: bigint): void {
  const s = assets.get(name)!;
  const p = s.pending;
  s.pending = null;
  if (p === null) return;
  if (p.side === "buy") {
    const qty = ((p.amount * FEE_NUM) / FEE_DEN) * SCALE / open;
    pendingSpend -= p.amount;
    if (qty > 0n) {
      s.qty += qty;
      btc -= p.amount;
    }
    // A buy whose quantity floors to 0 is rejected at the fill and takes no BTC.
  } else {
    const q = p.amount < s.qty ? p.amount : s.qty;
    if (q > 0n) {
      btc += ((q * open) / SCALE) * FEE_NUM / FEE_DEN;
      s.qty -= q;
    }
  }
}

/** Rank assets by their n-step return, strongest first, without floats. */
function strongestByMomentum(n: number): string[] {
  const scored: { name: string; now: bigint; old: bigint }[] = [];
  for (const name of ASSETS) {
    const s = assets.get(name)!;
    if (s.closes.length > n) {
      scored.push({ name, now: s.closes[s.closes.length - 1], old: s.closes[s.closes.length - 1 - n] });
    }
  }
  // a/b > c/d exactly when a*d > c*b, all values positive here.
  scored.sort((x, y) => {
    const left = x.now * y.old;
    const right = y.now * x.old;
    if (left > right) return -1;
    if (left < right) return 1;
    return 0;
  });
  return scored.map((s) => s.name);
}

/** Is every asset rising over the last n steps (using each asset's latest close)? */
function allRising(n: number): boolean {
  for (const s of assets.values()) {
    if (s.closes.length <= n) return false;
    if (s.closes[s.closes.length - 1] <= s.closes[s.closes.length - 1 - n]) return false;
  }
  return true;
}

/** Decide one buy of pct percent of total holdings for this asset, if the money is there. */
function tryBuy(name: string, pct: number): object {
  const s = assets.get(name)!;
  const e = totalHoldings();
  const spend = (e * BigInt(pct)) / 100n;
  if (spend <= 0n || spend > btc - pendingSpend) return { action: "hold" };
  s.pending = { side: "buy", amount: spend };
  pendingSpend += spend;
  return { action: "buy", pct };
}

/** Decide to sell this asset's whole position. */
function trySellAll(name: string): object {
  const s = assets.get(name)!;
  if (s.qty <= 0n) return { action: "hold" };
  s.pending = { side: "sell", amount: s.qty };
  return { action: "sell", pct: 100 };
}

/**
 * The decision for one candle line. Every line is answered, an unreadable
 * one with a hold, so the bot stays in lockstep whatever arrives.
 */
function decide(line: string): object {
  let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
  try {
    c = JSON.parse(line);
  } catch {
    return { action: "hold" };
  }
  if (c === null || typeof c !== "object") return { action: "hold" };
  const { asset, t, open, close } = c;
  if (
    typeof asset !== "string" ||
    !ASSETS.includes(asset as (typeof ASSETS)[number]) ||
    !Number.isSafeInteger(t) ||
    typeof open !== "string" ||
    typeof close !== "string" ||
    !/^[0-9]{1,20}$/.test(open) ||
    !/^[0-9]{1,20}$/.test(close)
  ) {
    return { action: "hold" };
  }
  const name = asset as string;
  const s = assets.get(name)!;
  const o = BigInt(open);
  const k = BigInt(close);

  // The order decided on this asset's previous line filled at this
  // candle's open only when this is the very next step; when the next
  // line is later the asset had no candle at the next step, so the
  // order was rejected and the promised spend is freed.
  if (s.pending !== null) {
    if (s.lastT !== 0 && (t as number) === s.lastT + STEP_MS) {
      fillPending(name, o);
    } else {
      if (s.pending.side === "buy") pendingSpend -= s.pending.amount;
      s.pending = null;
    }
  }
  s.lastT = t as number;
  s.closes.push(k);
  s.lines += 1;

  const e = totalHoldings();
  if (e > peak) peak = e;

  // Wave 1, first line of each asset: 20% of holdings into each.
  if (s.lines === 1) {
    return tryBuy(name, 20);
  }

  // The 4% drawdown stop: sell every position, once per slide.
  if (!stopped && e * 100n < peak * 96n) {
    stopped = true;
    return trySellAll(name);
  }

  // The one re-entry, after a stop: only when holdings have recovered
  // to within 2% of the peak and every asset is rising over the last
  // six hours (24 steps). Each asset buys on its own line of the step.
  if (stopped && !reentered) {
    if (e * 100n >= peak * 98n && allRising(24) && !reentryBought.has(name)) {
      reentryBought.add(name);
      if (reentryBought.size === ASSETS.length) {
        reentered = true;
        stopped = false;
      }
      return tryBuy(name, 33);
    }
    return { action: "hold" };
  }
  if (stopped) return { action: "hold" };

  // Wave 2, eight steps in (two hours): top up the two strongest
  // assets by 8-step momentum with 20% of holdings each.
  if (s.lines === 9) {
    const top = strongestByMomentum(8);
    if (top.slice(0, 2).includes(name)) return tryBuy(name, 20);
  }

  return { action: "hold" };
}

/**
 * Every line of stdin, split on "\n" alone and decoded as UTF-8; an
 * empty line is a line, and a last line with no newline is yielded too.
 * Each is answered before the next is read on.
 */
async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString("utf8");
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString("utf8");
}

for await (const line of stdinLines()) {
  const answer = line === "" ? HOLD : `${JSON.stringify(decide(line))}\n`;
  if (!process.stdout.write(answer)) {
    await new Promise<void>((resolve) => process.stdout.once("drain", resolve));
  }
}
