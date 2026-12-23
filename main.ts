// Hourly Solana momentum rotation bot (bars-replay/v1).
//
// Idea, measured on the dev window with rolling cold-start 72h slices
// plus a return-mirrored copy of the same window (so the parameters are
// not tuned to one downtrend):
//   * Bar 0: buy the whole 7-symbol basket equally. The final window
//     starts cold, so waiting for a signal would hand the buy-and-hold
//     baseline a head start in any opening rally.
//   * Every REBAL_H hours, rank symbols by MOM_H-hour momentum and
//     rotate into the TOP_N strongest at equal capped weight, dropping
//     the rest. Hourly crypto momentum is noisy: rotating more often
//     than every 12h churned fees and whipsawed in every backtest.
//   * When the median symbol's momentum is negative the tape is in a
//     broad downtrend; the defensive leg (below) decides exposure then.
// Orders decided on bar k fill at bar k+1's open. A sell's proceeds
// cannot fund a buy in the same reply, so each rotation is two steps:
// sell the excess on the rebalance bar, buy the deficit on the next.

import { runBars, type OrderInput } from './vendor/makefun-bars.ts';

const MOM_H = 12; // momentum lookback, hours
const REBAL_H = 12; // hours between rotations (6h churned: dev -1136, fees $112)
const TOP_N = 4; // symbols held after a rotation (top4 beat top3 on dev slices and the mirrored window)
const TARGET_W = 0.25; // weight per held symbol (the cap is 25%)
const DEF_N = 2; // defensive picks when the median momentum is < 0
const DEF_W = 0; // defensive weight per pick: 0 = sit in cash while median momentum < 0 (beat 0.15 on slices)
const MIN_TRADE_USD = 20; // skip dust rebalances; fees are 10bps + slip
const MAX_SLIP_BPS = 300;

const closes = new Map<string, number[]>();
let pendingTarget: Map<string, number> | null = null;

function priceOf(state: any, symbol: string): number {
  const bar = state.latest.get(symbol);
  const meta = state.symbols.get(symbol);
  if (!bar || !meta) return 0;
  return Number(BigInt(bar.c)) / 10 ** meta.price_scale;
}

function weightOf(state: any, symbol: string): number {
  const pos = state.positions.get(symbol);
  if (!pos || state.equity === 0n) return 0;
  return Number(state.value(symbol, pos.qty)) / Number(state.equity);
}

function sellExcess(state: any, target: Map<string, number>): OrderInput[] {
  const orders: OrderInput[] = [];
  for (const symbol of state.symbols.keys()) {
    const pos = state.positions.get(symbol);
    if (!pos || pos.qty === 0n) continue;
    const excessW = weightOf(state, symbol) - (target.get(symbol) ?? 0);
    const excessUsd = (excessW * Number(state.equity)) / 1e6;
    if (excessUsd < MIN_TRADE_USD) continue;
    // Sell the excess fraction of the position (all of it when the
    // target is zero), in the symbol's qty units.
    const heldW = weightOf(state, symbol);
    const frac = heldW > 0 ? Math.min(1, excessW / heldW) : 1;
    const qty = frac >= 0.999 ? pos.qty : (pos.qty * BigInt(Math.floor(frac * 1e6))) / 1000000n;
    if (qty > 0n) orders.push({ side: 'sell', symbol, qty, max_slippage_bps: MAX_SLIP_BPS });
  }
  return orders;
}

function buyDeficit(state: any, target: Map<string, number>): OrderInput[] {
  const orders: OrderInput[] = [];
  let cash = state.cash;
  for (const [symbol, w] of target) {
    const deficitW = w - weightOf(state, symbol);
    const deficitUsd = (deficitW * Number(state.equity)) / 1e6;
    if (deficitUsd < MIN_TRADE_USD) continue;
    let notional = BigInt(Math.floor(deficitW * Number(state.equity)));
    const room = state.weightRoom(symbol);
    if (notional > room) notional = room;
    const spendable = (cash * 99n) / 100n;
    if (notional > spendable) notional = spendable;
    if (notional < 1000000n) continue; // harness minimum: 1 USDC
    orders.push({ side: 'buy', symbol, notional_quote_units: notional, max_slippage_bps: MAX_SLIP_BPS });
    cash -= notional;
  }
  return orders;
}

function rotationTarget(state: any): Map<string, number> {
  const scores: Array<[string, number]> = [];
  for (const symbol of state.symbols.keys()) {
    const hist = closes.get(symbol) ?? [];
    const h = Math.min(MOM_H, hist.length - 1);
    if (h < 4) continue;
    scores.push([symbol, hist[hist.length - 1] / hist[hist.length - 1 - h] - 1]);
  }
  const target = new Map<string, number>();
  if (scores.length === 0) return target;
  scores.sort((a, b) => b[1] - a[1]);
  const median = scores[Math.floor(scores.length / 2)][1];
  if (median < 0) {
    // Broad downtrend: shrink to the least-bad names, or to cash.
    for (const [symbol, score] of scores.slice(0, DEF_N)) {
      if (score > -0.02 && DEF_W > 0) target.set(symbol, DEF_W);
    }
  } else {
    for (const [symbol] of scores.slice(0, TOP_N)) target.set(symbol, TARGET_W);
  }
  return target;
}

await runBars({
  onBatch(state, batch) {
    for (const bar of batch.bars) {
      const hist = closes.get(bar.symbol) ?? [];
      hist.push(priceOf(state, bar.symbol));
      closes.set(bar.symbol, hist);
    }
    if (state.warmingUp) return [];
    const seq = state.seq - state.warmupBars;
    if (seq === 0) {
      // Cold start: equal-weight basket, like the baseline, minus a
      // small cash buffer so every buy clears.
      const symbols = [...state.symbols.keys()];
      const each = (state.cash * 99n) / 100n / BigInt(symbols.length);
      return symbols.map((symbol) => ({
        side: 'buy' as const,
        symbol,
        notional_quote_units: each,
        max_slippage_bps: MAX_SLIP_BPS,
      }));
    }
    if (pendingTarget) {
      const target = pendingTarget;
      pendingTarget = null;
      return buyDeficit(state, target);
    }
    if (seq >= REBAL_H && seq % REBAL_H === 0) {
      const target = rotationTarget(state);
      pendingTarget = target;
      return sellExcess(state, target);
    }
    return [];
  },
});
