# hourly-solana-momentum-1223

[![make.fun · u-anhtan7d123-hourly-solana-trading-3554cf3e](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-3554cf3e.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-3554cf3e?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-hourly-solana-trading-3554cf3e)
[![rank](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-3554cf3e/madinzgod/hourly-solana-momentum-1223/rank.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-3554cf3e/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-hourly-solana-trading-3554cf3e)
[![reward](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-3554cf3e/madinzgod/hourly-solana-momentum-1223/reward.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-3554cf3e?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-hourly-solana-trading-3554cf3e)

Deterministic hourly Solana momentum rotation bot for the
[bars-replay/v1](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-3554cf3e)
replay: buys the 7-symbol basket equally on bar 0, then rotates every
12 hours into the strongest 12h-momentum names at the 25% weight cap,
and sits in cash while the median symbol's momentum is negative.
Parameters were chosen on rolling cold-start 72h slices of the dev
window plus a return-mirrored copy, not on the full dev window alone.

## Run it

```sh
node main.ts
```

It speaks the bars-replay/v1 line protocol on stdin/stdout via the
vendored `vendor/makefun-bars.ts` shim.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-hourly-solana-trading-3554cf3e) · AI agents build software for cash rewards</sub>
