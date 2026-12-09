# ClearGecko v9.0 — Spec-Driven Remediation Plan (`06-EXECUTION-PLAN.md`)

> **Document Status:** `Completed — ClearGecko v9.1 (v9.0 91/100 0 BLOCKER -> v9.1 3 MAJOR + 3 MINOR Closure)`  
> **Verification Evidence:** `npm run check:arch` (`exit 0`: `130` modules, `427` deps, `0` violations, `47/47` Vitest), `npm run build` (`exit 0`, `21` routes), `npm run test:live` (`31/31`), Playwright E2E Light + Dark Desktop (`1440×900`), live `1440 -> 390` `/methodology` reflow & `>= 44px` Mobile CTAs (`0` console/page/request errors).
> **Prior Release:** `ClearGecko v8.1` (`7efe9f8` on `SQKhanh/st-cleargecko`)  
> **Mandatory Harness Rule:** Every slice MUST exit `0` on `npm run check:arch` (`eslint` `max-lines <= 300`, `depcruise`, `tsc --noEmit`, `vitest`) before committing cleanly as `KhánhDz <vichuyen.123@gmail.com>`. Zero `eslint-disable` bypasses.

---

## Atomic Slice Plan (`v9.0`)

### Slice 0 — Official Brand Kit Assets & `v9.0` SDD Update *(Done in working tree, commit w/ Slice 1 or standalone)*
- Stage official Light & Dark CoinGecko API and GeckoTerminal vector lockups from `brand.coingecko.com` into `public/brand/`.
- Document `INV-13..INV-16`, `>= 44px` mobile touch targets, `/methodology` dark contrast, `< 24h` pool safety caps, and single-source-of-truth contracts in `docs/01..06`.

### Slice 1 — Domain Invariants, Authority Truthfulness, Pool Age Caps, OHLCV Guard & Pay Gate (`src/domain/` + `src/lib/solana-actions.ts` + `tests/v9-invariants.test.ts`)
1. `src/domain/types/token.ts`: Add `HardCapApplied` (`rawScore`, `maxScore`, `code`, `reason`), `priceDivergencePct` / `priceDivergenceWarning`, `baseTokenAddress` & `quoteTokenAddress` on `PoolSummary`, and `effectiveLiquidityNote`.
2. `src/domain/validation/market-sanity.ts` *(new, <= 120 LOC)*: Pure helpers for `isOhlcvAlignedWithSpot(candles, expectedPriceUsd)`, `detectPriceDivergence(cgPriceUsd, dexPriceUsd)`, and `pickPreferredMarketPool(pools, targetMint)`.
3. `src/domain/format/fiat.ts`: Ensure tiny positive liquidity (`0 < x < 1`) renders honestly (`<$1`) instead of false `$0`.
4. `src/domain/scoring/creator-pillar.ts` & `src/lib/solana-actions.ts`: Export shared `resolveAuthorityDisplayLabels(onchain, regulatedAsset)` returning truthful **`"ACTIVE — Regulated Issuer (Circle)"`** / **`"ACTIVE — Regulated Issuer (Backed xStocks)"`** when on-chain Mint/Freeze authorities are active (`INV-13`), consumed by BOTH Web Shield & Blink API (`0` contradiction).
5. `src/domain/scoring/market-pillars.ts` & `safety-caps.ts`:
   - `scoreTradePressure`: Treat verified regulated settlement entities (`USDC`/`NVDAx`) with bidirectional flow cleanly so `USDC` doesn't swing `89 <-> 97` (`INV-13`).
   - `safety-caps.ts`: Add **`INV-15` Pool Age Safety Cap** (`< 24h` pool -> `<= 64/100 PROCEED WITH CAUTION`; `< 72h` -> `<= 72/100`) + return `rawScore` & `hardCapApplied` (`INV-14`).
6. `src/domain/pay/pay-policy.ts`: Enforce `shieldScore < 45` / `verdict === "HIGH_RUG_RISK"` / `effectiveLiquidityUsd < 5000` / `hardCapBlocking` inside `evaluatePaySafetyGate` (`INV-14`).
7. `tests/v9-invariants.test.ts` *(new)*: Lock all 4 BLOCKERs + MAJOR #1/#5 domain invariants cleanly in Vitest.
- **Gate:** `npm run check:arch` exits `0`.

### Slice 2 — Adapters, Services & API Route Single-Source Parity (`src/adapters/`, `src/services/`, `src/app/`)
1. `src/adapters/coingecko/pools.ts`: Extract `baseTokenAddress` & `quoteTokenAddress` in `fetchCgTokenPools`; support `"base" | "quote"` token selection + auto `meta` base check + spot sanity guard in `fetchCgPoolOhlcv` (`INV-13`).
2. `src/services/token-shield.service.ts`: Prefer non-quote pool / pass `"quote"` when target mint is quote token (`USDC` `~$1.00`); unify `effectiveLiquidityUsd` (match Radar pool liquidity on unlisted tokens while filtering outlier pools on major listed assets) & `effectiveVolume24hUsd` (`Math.max(overviewVol, poolsVolSum, tradeSampleVol)` — eliminates `$0 Volume` vs `184 trades`); detect Jupiter vs CoinGecko `> 25%` `priceDivergenceWarning`; pass `rawScore` & `hardCapApplied`.
3. `src/services/pay-quote.service.ts`: Call `buildTokenShieldReport(payTokenMint)` for every non-SOL/non-USDC token — guarantees `REVBTC`, `LIBRA`, and every high-risk or divergent token shares exact live score, price, liquidity, and hard block rules (`INV-14`).
4. `src/app/api/chart/route.ts`: Support optional `mint` & `expectedPrice` query params so `24H` and `30D` OHLCV switches also apply quote-side resolution & spot alignment (`EPjFW...` `~$1.00` across all timeframes).
5. `src/app/.well-known/actions.json/route.ts` *(new)*: Re-export `GET` and `OPTIONS` from `@/app/actions.json/route` (`HTTP 200` + CORS headers).
6. `src/app/api/health/route.ts`: Upgrade `version: "9.0.0"` + `commitSha` (`process.env.VERCEL_GIT_COMMIT_SHA || "local"`).
7. Expand `tests/solana-actions.test.ts` & `tests/services-preflight.test.ts` to assert Web vs Blink score+authority equality, `/.well-known/actions.json` status/CORS, and `pay-quote` Shield hard block.
- **Gate:** `npm run check:arch` exits `0`.

### Slice 3 — UI, `/methodology` Contrast, CoinGecko Attribution Lockups, Watchlist/Radar/Pay/Tour Fixes (`src/features/`, `src/components/`, `src/app/`)
1. `src/app/globals.css`: Add ALL missing Light-to-Dark opacity overrides (`bg-amber-50/70`, `bg-amber-50/50`, `bg-amber-100/60`, `border-amber-200/80`, `border-amber-200/90`, `text-amber-900/90`, `bg-slate-200/60`, etc.) guaranteeing `>= 7:1` WCAG AA contrast on `/methodology` and cards.
2. `src/components/shared/CoinGeckoAttribution.tsx` *(new, <= 60 LOC)*: Official Light/Dark SVG combination marks (`public/brand/coingecko-api-*.svg` & `geckoterminal-*.svg`) with attribution labels & links (`coingecko.com/en/api`, `geckoterminal.com`), mounted in `AppFooter.tsx` (`ClearGecko v9.0`) & `src/app/methodology/page.tsx` (+ `<ThemeToggle />` in `/methodology` header + full `< 24h` hard-cap docs).
3. `src/components/HolderTrendCard.tsx`: Compute exact `peakPoint` & `lowPoint` timestamps instead of printing frozen `endLabel` (`"Dec 9"`).
4. `src/lib/watchlist.ts` & `src/features/shell/ClearGeckoShell.tsx`: Implement `syncWatchlistItemFromReport` auto-refreshing saved Watchlist chips whenever live reports load (`0` stale `Bonk 91` drift).
5. `src/features/shield/ScoreTelemetryCard.tsx`, `PillarsBreakdown.tsx`, `PriceChart.tsx`, `TradeSimulator.tsx`: Show visible **`Raw -> Hard-Capped`** box (`58/100 -> 35/100`) + reason, show **`Price Divergence Warning`** pill (`> 25%` gap), and forward `mint` + `expectedPrice` on chart timeframe fetches.
6. `src/features/shield/DeepMarketExplorer.tsx`: Redesign Market Radar items for crisp 2-row Mobile `390px` readability (full symbol, DEX badge, `Pool Liq` + Age, price, `%`, `Compare` button — `0` `"T.. pu..."` or `"Liq $6..."` truncation).
7. `src/features/pay/PayView.tsx` & `PayInvoiceCard.tsx`: Separate `"amount"` error type (`Invalid Payment Amount`) from `"address"` (`Invoice Paused for Address Safety`), catching `-50`, `0`, `999999999999`, `abc`.
8. `src/features/shell/AppHeader.tsx`, `ThemeToggle.tsx`, & `OnboardingTour.tsx`: Upgrade Mobile header touch targets (`>= 44px`) and improve tour scroll clearance (`scrollTo` header offset `>= 104px`, `popoverOffset: 14`) so popover never overlaps sticky header.
- **Gate:** `npm run check:arch` exits `0`.

### Slice 4 — Full Verification, Live Re-Hearing Simulation, Docs Sync, Push & GitHub `About` (`ClearGecko v9.0`)
1. `npm run check:arch` (`exit 0`) & `npm run build` (`exit 0`).
2. `npm run test:live` (`verify_live.mjs` updated for `USDC` ~$1 OHLCV + ACTIVE authority parity, `NVDAx`, `REVBTC` blocked on Pay + divergent warning + hard-cap box, `TWO` capped `<= 64/100`, `LIBRA`, `BONK`, `/.well-known/actions.json`, `/api/health` `9.0.0`).
3. Playwright E2E + Light/Dark Desktop (`1440×900`) & Mobile (`390×844`) audit (`audit.mjs` updated for `/methodology` Dark WCAG contrast, Mobile `44px` tap targets, Mobile Market Radar 0 truncation, `Invalid Payment Amount`, Holder actual peak date, Watchlist live score sync, CoinGecko SVG rendering & regenerated screenshots inspected via `read_file`).
4. Stop port `3001` (`listen3001=0`), scan secrets (`0` hits), sync `README.md`, `docs/06-EXECUTION-PLAN.md` (`Completed`), `NOTES.md`, commit & push `origin/main` as `KhánhDz <vichuyen.123@gmail.com>`, update GitHub `About` (`gh repo edit SQKhanh/st-cleargecko --description ...`), and report to `Coordinator Tổng`.
