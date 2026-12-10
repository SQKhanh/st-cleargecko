# ClearGecko v13.1 — Flagship Above-the-Fold Canvas Overhaul & Zero-Slop Architecture (`06-EXECUTION-PLAN.md`)

> **Document Status:** `Completed — ClearGecko v13.1 (Built on Verified v13.0 efc3f3f — Jury Round #15 Remediations + 0 AI-Slop Tells)`  
> **Verification Evidence (`Post Final Edit`):** `kill_ai_slop_scan.mjs src` (`18 groups, 479 hits` -> `12 groups, 348 hits` -> **`0 groups, 0 hits`** across `150` source files, zero suppression comments), `npm run check:arch` (`exit 0`: `164` modules, `602` deps, `0` violations, `0` TS/ESLint `<= 300 LOC/file`, **`12/12` suites / `84/84` Vitest passed** incl. BONK revoked-memecoin `assetBadge === null` & `$0.47` compact fiat parity), `npm run build` (`exit 0`: `28` routes, `34.5 kB` CSP Middleware), `npm run test:live` (`exit 0`: **`40/40` live checks passed** incl. `v13.1.0` `/api/health`), Playwright Chromium Audits (`audit_v19_v12_2.mjs` + `audit_v18_wave2.mjs` + `audit_v21_v13_1_all4tabs.mjs`: `1440×900` Above-the-Fold `searchHeight=56px`, `chartBottom=744px <= 900`, `blinkBottom=661px <= 900`, interactive `lightweight-charts` `<canvas>` `694×240` w/ cross-width OHLCV scrub, 8-column `Market Radar` table, Dark Allocation `rgb(16, 185, 129)`, `320px` `255px` mobile search input, `23 <= 24` Shield `<main button>`s, JSON Receipt `13.1.0`, `48/48` header-rect & `0px` viewport overflow across `320..1440px` Light/Dark, `0` Console/Page/CSP errors).
> **Architectural & Domain Remediation Scope (`ClearGecko v13.1`):**
> 1. **Jury #15 Domain & Precision Fixes (`creator-pillar.ts`, `safety-caps.ts`, `market-pillars.ts`, `fiat.ts`, `TradeSimulator.tsx`):** Strictly gate `verifiedProtocolPool` behind `rawMintActive` so revoked memecoins (`BONK`) never display `"Verified Protocol / Staking Pool"`; align DEX trade order-count vs USD-volume wording cleanly; format sub-$1 compact volumes to `$0.47`/`<$0.01`; localize `TradeSimulator` verdict prose across all 9 fiat currencies (`VND`/`JPY`/`EUR`/`USD`).
> 2. **True Above-the-Fold 2-Column Command Stage & `lightweight-charts` `<canvas>` (`layout.tsx`, `globals.css`, `TokenSearchBar.tsx`, `ShieldView.tsx`, `VerdictHeroCard.tsx`, `ScoreTelemetryCard.tsx`, `SafeExecutionPanel.tsx`, `PriceChart.tsx`, `price-chart.math.ts`):** Compacted top search/samples toolbar (`56px`), integrated asymmetric `8/4` layout putting complete Verdict + live `lightweight-charts` Candlestick & Volume `<canvas>` + Telemetry + Actions comfortably inside `0..744px` on `1440×900`, and switched `Inter`/`Plus Jakarta` -> `DM_Sans` + flat `.cg-surface` / `.cg-tone-*` semantic tokens (`0` AI-slop tells).
> 3. **8-Column `Market Radar` Screener & Dark/Mobile UX Fixes (`DeepMarketExplorer.tsx`, `MarketRadarTable.tsx`, `AppHeader.tsx`, `WalletView.tsx`, `WalletDigestAndPnl.tsx` + all Pay/Swap/Modal views):** Eliminated 600px empty Radar row void via dense 8-column CoinGecko screener table (`Spot Price`, `24h %`, `24h Vol`, `Pool Liquidity`, `Age`, `Health Signal`, `Shield`/`Compare`); replaced brittle `[class*="bg-emerald-50"]` substring CSS rules with solid `.cg-bar-*` fills (`rgb(16, 185, 129)`); added Wallet rescan dimming opacity; centered mobile `<select>` & unclipped `320px` search input.

---

## Previous Milestone (`v13.0` `efc3f3f` — Archived Evidence)
> **Document Status:** `Completed — ClearGecko v13.0 (Editorial Production Design & Interactive HUD Overhaul)`
> **Verification Evidence (`efc3f3f`):** `kill_ai_slop_scan.mjs src` (`18 groups, 479 hits` -> `12 groups, 348 hits`), `npm run check:arch` (`exit 0`: `162` modules, `594` deps, `84/84` Vitest), `npm run build` (`28` routes), `npm run test:live` (`40/40`), `48/48` Playwright.

---

## Previous Milestone (`v12.2` `50d7eb9` — Archived Evidence)
> **Document Status:** `Completed — ClearGecko v12.2 (Built on Verified v12.1 00f638b, Bug Bounty #8 & Jury Round #13 Surgical Fixes)`  
> **Verification Evidence (`Post Final Edit`):** `npm run check:arch` (`exit 0`: `161` modules, `592` deps, `0` violations, `0` TS/ESLint `<= 300 LOC/file`, **`12/12` suites / `84/84` Vitest passed** incl. `<= 8.5s` Two-Sided 6s Jupiter hang test, ticker Compare, strict Pay deep-link zero-fallback, `totalRiskyCount` & pure negative-number CSV safety), `npm run build` (`exit 0`: `28` routes, `34.5 kB` CSP Middleware), `npm run test:live` (`exit 0`: **`40/40` live checks passed** incl. `/?compare=BONK,JUP`, `v12.2.0` health, `POST /api/swap/two-sided` & `GET /api/watchlist/drift`), Playwright Chromium Audits (`audit_v19_v12_2.mjs` + `audit_v18_wave2.mjs`: `/?compare=BONK,JUP`, `/?tab=pay&amt=-100&split=0&mint=FLUXB` -> `0` QR + Reset, `LIBRA` SwapPreviewModal rose Risk Warning + local VND fees + Flip Pair title update, `48/48` zero-overflow & `maxHeaderRight <= clientW` incl. `1280×800` Light/Dark, `320×568` `Connect Wallet` aria-label, `23 <= 24` Shield `<main button>`s, JSON Audit Receipt `12.2.0`, Watchlist `Check Drift`, Quick-Jump `Ctrl+K` / `/`, `0` console/page/CSP errors).
> **Surgical Scope (`ClearGecko v12.2`):**
> 1. `[HIGH] CG-V121-02`: Shared deadline `AbortSignal` (`<= 7.5s` route budget, `<= 2.5s` Jupiter cluster cap, `two-sided-swap.helper.ts`, `quote.ts`, `swap.ts`, `token-shield.helper.ts`, `token-shield.service.ts`).
> 2. `[MAJOR #1..#4]`: `AppHeader` `min-[1400px]` live pill (`1280×800` `0px` clip), `resolveMintOrCanonicalTicker` in `deep-link.ts` + `page.tsx`, strict Pay deep-link invalid-URL zero-QR lock + Reset (`usePayQuoteState.ts`, `PayView.tsx`), dynamic verdict badge & active output title in `SwapPreviewModal.tsx`.
> 3. `[MINOR #1..#2]`: `APP_VERSION = "12.2.0"` SSOT, `totalRiskyCount` in `weekly-digest.ts` + `WalletTaxSummaryCard.tsx`, pure signed decimal exemption in `escapeCsvCell`, mobile `320px` `Connect Wallet` aria-label, and localized ClearGecko fee / trade size buttons.

---

## Previous Milestone (`v12.0` Wave 1 `ef9ac73` — Archived Evidence)
> **Document Status:** `Completed — ClearGecko v12.0 (Wave 1 Production Release built on 99.0/100 v11.1.2 bb3ec69)`  
> **Verification Evidence (`Post Final Edit`):** `npm run check:arch` (`exit 0`: `149` modules, `528` deps, `0` violations, `0` TS/ESLint `<= 300 LOC/file`, **`11/11` suites / `80/80` Vitest passed**), `npm run build` (`exit 0`: `26` routes incl. `/api/pay/verify`, `34.5 kB` CSP Middleware), `npm run test:live` (`exit 0`: **`39/39` live checks passed** incl. Split-Bill `÷4`, `reference` URI & live `/api/pay/verify`), Playwright Wave 1 E2E & 6-Viewport Audit (`audit_v17_wave1.mjs`: `22 <= 24` Shield main buttons, `/?compare=BONK,JUP`, Pay Split `÷4` & `Verify`, `/?tab=pay` Deep-Link hydration, Weekly Digest Zero-History + Trader Gainer/Loser + CSV download, `Pay With This Token` row cross-flow, `48/48` zero-overflow checks across `320..1440px` Light/Dark, `0` console/page/CSP errors).

---

## Previous Milestone (`v11.1.2` / `v11.1` `9746d3e` -> `bb3ec69` — Archived Evidence)
> **Document Status:** `Completed — ClearGecko v11.1 (Zero-Defect Polish on Verified v11.0 9410917)`  
> **Verification Evidence (`Post Final Edit`):** `npm run check:arch` (`exit 0`: `137` modules, `467` deps, `0` violations, `0` tsc errors, `10/10` suites / `75/75` Vitest), `npm run build` (`exit 0`, `25` routes + `34.5 kB` CSP Middleware), `npm run test:live` (`exit 0`: `38/38` checks incl. `CG-V11-02` JSON `400` parent APIs & cold `/?mint=JUP` `<title>`), Playwright Multi-Viewport Audit (`48/48` checks `0px` overflow across `320×568`, `390×844`, `768×1024`, `1024×768`, `1280×800`, `1440×900` Light/Dark + `768×1024` `bodyW===768` + cold `JUP: 86/100 · ClearGecko` title + `Vote111...` `0px` green & `0.99998` bar, `0` console/page/CSP errors).

### Active `v11.1` Zero-Defect Polish (`CG-V11-01..02` + Viewport Parity)
1. **`[LOW] CG-V11-01` (`src/infra/cache-redis.ts`):** `deleteByPrefix` queues matching keys in `pendingDeleteKeys` BEFORE checking circuit breaker and deletes from queue ONLY after chunked (`100` keys/batch, `2,000ms` timeout) `POST /pipeline` `DEL` succeeds (`flushPendingDeletes()` + auto-flush on recovery; `writeFailureStreak >= 5` threshold prevents transient burst writes tripping 15s circuit prematurely). Proven `0` orphan keys across `1,600` burst keys + circuit-open recovery.
2. **`[LOW] CG-V11-02` (`src/app/page.tsx` + `/api/{shield,wallet,actions/shield,actions/quote}/route.ts`):** Export dynamic `generateMetadata` on `/` so cold `/?mint=...` and `/?tab=...` emit dynamic `<title>` on initial SSR HTML without interaction; add JSON `400` (`no-store`) handlers on missing-segment API paths via shared `jsonMissingApiParam()` in `src/infra/security.ts`.
3. **`[MINOR]` Multi-Viewport Polish (`AppFooter.tsx` + version `11.1.0`):** `sm:flex-wrap` footer alignment + `48/48` `0px` horizontal overflow across `320/390/768/1024/1280/1440`.

---

## Previous Milestone (`v11.0` `9410917` — Archived Evidence)
> **Document Status:** `Completed — ClearGecko v11.0 (Built on Verified v10.3 4770721)`  
> **Verification Evidence (`Post Final Edit`):** `npm run check:arch` (`exit 0`: `133` modules, `459` deps, `0` violations, `0` tsc errors, `10/10` suites / `73/73` Vitest), `npm run build` (`exit 0`, `21` routes + `34.5 kB` CSP Middleware), `npm run test:live` (`exit 0`: `37/37` checks incl. `INF`/`jupSOL`/`ORCA` `>= 75 SAFE_TO_SWAP`, `JPY`/`SGD`, tiny `cbBTC`), Playwright Chromium Multi-Viewport Audit (`1440×900` `header <= 68px` & `<= 24` main buttons & live `document.title` & `INF` `"Active Mint Authority (Verified Protocol / Staking Pool)"`, `1024×768` `8/8` tabs Light/Dark `Connect Wallet right <= 1024`, `320×568` iPhone SE `0px` horizontal overflow + `224×224` `1:1` square QR + `0.00000013 cbBTC` + `< $0.01 USD` + `cleargecko_currency` persistence, `Vote111...` `0px` green & `0.99998` normalized allocation bar, `0` console/page/CSP errors).

### Active `v11.0` Scope (16 Items Across `INV-26..INV-28`)
1. Verified Protocol / Staking Tokens (`INF`, `jupSOL`, `ORCA`, `bSOL`, `RAY`, `DRIFT`, `PYTH` + live `$250K+` CoinGecko heuristic).
2. Compound `<CANONICAL>-SOL` / `_V2` / `-2` / `.REAL` spoof quarantine (`13/13` cases `<= 20` & Pay blocked).
3. Normalized `Portfolio Safety Allocation` bar (`0px` on `0%`, `100.0%` total with `uninspectedPct`).
4. `<= 8,000ms` total RPC deadline (`2,800ms`/attempt), `/api/wallet/reclaim` & `/api/simulate` `503` parity, V8 JSON error scrub.
5. `tx-decoder.ts` `SPL MintTo` (`7, 14`) & `System AuthorizeNonceAccount` (`7`), `detectPriceDivergence` `>= 10%` (`< 1.1`).
6. Redis `0`-orphan `deleteByPrefix` (`50K` FIFO prefix index + chunked pipelined `DEL` + `500ms`/`15s` breaker) & `1x` pre-hydration singleflight.
7. `8`-decimal `cbBTC` Pay display + `< $0.01 USD`, `JPY`/`SGD` + `cleargecko_currency` `localStorage`, `1024×768` & `320×568` square QR responsiveness, live `document.title` + tab URL/highlight, crisp `ThemeToggle` SSR SVG, and `v11.0` doc sync.

---

## Previous Milestone (`v10.3` `4770721` — Archived Evidence)
> **Document Status:** `Completed — ClearGecko v10.3 (Built on Verified v10.2 db85343)`  
> **Verification Evidence (`Post Final Edit`):** `npm run check:arch` (`exit 0`: `131` modules, `451` deps, `0` violations, `0` tsc errors, `10/10` suites / `67/67` Vitest), `npm run build` (`exit 0`, `21` routes + `34.5 kB` CSP Middleware), `npm run test:live` (`exit 0`: `36/36` checks incl. `USDC ~$1.00`, `safest >= $100K`, `|change| <= 5000%`, `s-maxage=60`), Playwright Chromium E2E (`Desktop 1440×900` `53.0px` 1-row header, `21` cold / `23` watchlist-active `<main button>`s `<= 24`, `USDC $0.9991`, `0` anomalies, clean `EMPTY_WALLET` copy; `Mobile 390×844` Dark Mode `115.0px` header, `44.0px` tap targets, `0` console/page/CSP errors).
> **Atomic `v10.3` Scope:** `parseIncludedTokens` paired `quote_token_price_usd` fix (never attach SOL `$59+` price onto `USDC`), exclude `> 5000%` spike / young `< 48h` `pumpswap` anomalies from `Deep Liquidity`, clean `EMPTY_WALLET` copy without false liquidity claim, unified `>= 44px` tap targets on Wallet/Chart/Footer links, and `<= 24` `<main button>` ceiling including active Watchlist.

---

## Previous Milestone (`v10.2` `db85343` — Archived Evidence)
> **Previous Verification Evidence (`db85343`):** `npm run check:arch` (`exit 0`: `131` modules, `451` deps, `0` violations, `0` tsc errors, `10/10` suites / `66/66` Vitest), `npm run build` (`exit 0`, `21` routes + `34.5 kB` CSP Middleware), `npm run test:live` (`exit 0`: `36/36` checks + `s-maxage=60` `/api/discover` + `safest >= $100K`), Playwright Chromium E2E (`53.0px` Desktop header, `22` main buttons, `0` console/page/CSP errors).

---

## Previous Milestone (`v10.1` `9b1f5b6` — Archived Evidence)
> **Previous Verification Evidence (`9b1f5b6`):** `npm run check:arch` (`exit 0`: `131` modules, `451` deps, `0` violations, `0` tsc errors, `10/10` suites / `65/65` Vitest), `npm run build` (`exit 0`, `21` routes + `34.5 kB` CSP Middleware), `npm run test:live` (`exit 0`: `36/36` live checks), Playwright Chromium E2E Desktop & Mobile (`0` console/page/CSP errors).
> **Mandatory Harness Rule:** Every slice MUST exit `0` on `npm run check:arch` (`eslint` `max-lines <= 300`, `depcruise`, `tsc --noEmit`, `vitest`) before committing cleanly as `KhánhDz <vichuyen.123@gmail.com>`. Zero `eslint-disable` bypasses.

---

## Atomic Remediation Plan (`v10.1` — `INV-23..INV-25`)

### Slice 0 — Version Lock (`package.json` `10.1.0` + `docs/01..06`)
- Lock `10.1.0` & document `INV-23..INV-25` across specs before code changes.

### Slice 1 — Domain Anti-Spoof Punctuation, Fake `$650K` LP Lock & `BERN` Dual Caps + Tx OOB Fix (`INV-23`, `INV-24`)
1. `src/domain/validation/text.ts`: Strip all non-`[A-Z0-9]` inside `normalizeTickerForSpoofCheck` (`$USDC`, `USDC.`, `U.S.D.C`, `_USDC_` -> `USDC`).
2. `src/domain/scoring/spoof-quarantine.ts`: Remove `totalReserveUsd < 500_000` carveout; canonical ticker mismatch with `!coingeckoCoinId` ALWAYS triggers spoof quarantine.
3. `src/domain/scoring/safety-caps.ts`: Ensure `HIGH_TRANSFER_FEE` (`transferFeeBps >= 200`) and `HIGH_ROUND_TRIP_LOSS_10PCT` both emit cleanly in `hardCaps[]` on `BERN`.
4. `src/adapters/solana/tx-decoder.ts`: Remove `if (hasAlt)` bypass on out-of-bounds `programIdIndex`.

### Slice 2 — Fail-Closed RPC `401`/`403`, Upstash + Anti-Eviction Rate Limiter & Redis Stale L2 (`INV-24`)
1. `src/adapters/solana/rpc.ts`: Failover across mirrors on `401`/`403` and throw `SolanaRpcError(503)` when ALL endpoints fail.
2. `src/infra/security.ts` & `src/infra/rate-limit.ts`: Per-route-scope partitioned `BoundedMemoryRateLimiter` preserving active `429` buckets on eviction + distributed `UpstashRedisRateLimiter` + `X-RateLimit-Reset` on `200`/`429`.
3. `src/infra/cache.ts`: `UpstashRedisCacheStore` `stale:<key>` (15m TTL) recovery in `cachedFetch` + tracked prefix deletion.

### Slice 3 — Remove `src/lib/` Legacy Shims & Polish UI/UX (`INV-25`)
1. Move `solana-actions` -> `src/domain/actions/`, `watchlist` -> `src/domain/watchlist/`, `fetch-json` + `cards/*` -> `src/shared/`, delete all legacy `src/lib/` shims (`0` files remaining in `src/lib/`), update all API routes & tests.
2. `SpeechBriefButton.tsx`: Deterministic `[data-testid="speech-fallback-toast"]` on `!speechSynthesis` / empty `getVoices()` / `onerror` / `450ms` `onstart` timeout.
3. `AppHeader.tsx` + `ClearGeckoShell.tsx` + `ShieldView.tsx`: Promote `DeepMarketExplorer` to 4th Header tab `"Market Radar"`, trim initial `<main>` chrome so initial `Shield Check` `<main button>` count `<= 25`, reset invalid/`404` URL to `/` via `replaceState`, bump version strings to `10.1.0` / `v10.1`.

---

## Previous Milestone (`v10.0` `56f6f22` — Archived Evidence)
> **Previous Verification Evidence (`56f6f22`):** `npm run check:arch` (`exit 0`: `139` modules, `469` deps, `0` violations, `61/61` Vitest), `npm run build` (`exit 0`, `21` routes + `34.5 kB` CSP Middleware), `npm run test:live` (`36/36`), Playwright Chromium E2E (`0` console/page/CSP errors).

### Slice 0 — Version Lock & `v10.0` SDD Constitution (`package.json` + `docs/01..06`)
- Bump `package.json` `"version"` -> `"10.0.0"`.
- Formalize `INV-17..INV-22` covering exact 32-byte Base58, fail-closed RPC/mint verification, Unicode NFKC/Bidi spoof defense, strict CSP/host allowlist, CDN cache headers, isolated search LRU, Multi-RPC retry + graceful degradation, `USDS`/`cbBTC`/`wETH`/`PYUSD`/`BERN`/`EmptyWallet` domain parity, Track-1 Beginner Accordion UX, race-safe client fetching, and `CloseAccount` Revert Copy-Tx lock.

### Slice 1 — Domain Hardening, Security Validators & Truthful Scoring (`src/domain/*` + `tests/v10-hardening.test.ts`)
1. `src/domain/validation/solana-address.ts`: Pure 32-byte Base58 decoder in `isValidSolanaAddress` (blocks regex-matching malformed keys like `"2222...2222"`).
2. `src/domain/validation/text.ts`, `src/domain/scoring/spoof-quarantine.ts`, `src/domain/constants.ts`: NFKC + zero-width/Bidi stripping + Fullwidth/Math/Latin-Extended confusable mapping; add `NVDAX, TSLAX, SPYX, USDS, CBBTC, WETH, EURC, JITOSOL, MSOL` to `CANONICAL_PROTECTED_SYMBOLS`; add `USDS`, `EURC`, `cbBTC`, `wETH`, `JitoSOL`, `mSOL`, `JLP` to `REGULATED_ASSETS_BY_MINT`.
3. `src/domain/types/{token,wallet}.ts`: Add `hardCaps?: HardCapApplied[]`, `degradedSources?: string[]`, `EMPTY_WALLET` verdict (`hygieneScore: null`), `walletCoverage` metrics (`inspectedCount`, `totalCount`, `inspectedValuePct`, `uninspectedCount`).
4. `src/domain/scoring/{creator-pillar,market-pillars,safety-caps}.ts`: Surface ALL detected Token-2022 extensions (`8/8` on `PYUSD`); rename LP unknown fallback to `"Unverified / Not Reported"`; prevent false `INSIDER_OR_FROZEN <= 30` on verified deep CoinGecko blue-chips (`>= $250K` liq, `>= $500K` vol, `< 1%` exit loss); enforce high-fee exit caps (`roundTrip >= 5%` -> `<= 48`, `>= 10%` -> `<= 38 HIGH_RUG_RISK` for `BERN`); populate full `hardCaps[]` array.
5. `src/domain/pay/pay-policy.ts`: Enforce `fiatAmount >= 0.01`, reject `0` / scientific `1e+21` in `buildSolanaPayUri`, align `USDS`/`cbBTC`/`wETH`.

### Slice 2 — Infra Security/Cache/CSP & Resilient Multi-RPC/CG/Tx-Decoder (`src/infra/*`, `src/adapters/*`, `next.config.ts`)
1. `src/infra/security.ts`: Scrub `"Solana error #"`, `"TypeError"`, `"SyntaxError"`, `"Cannot read properties of"`; prioritize `x-vercel-forwarded-for` > `x-real-ip` > `x-forwarded-for`; add `limit`/`remaining` + rate-limit header helper; add `readJsonBodyWithLimit(req, 16384)`.
2. `src/infra/cache.ts` & `src/infra/telemetry.ts`: Isolate `searchCacheStore` (`500` entries) from `defaultCacheStore`; fix coalesced `inflightRequests` `staleServed` propagation.
3. `next.config.ts` & `src/app/layout.tsx`: Strict CSP (`0` console violations), move `no-store` off public read GET routes onto mutation routes.
4. `src/adapters/solana/rpc.ts`, `src/adapters/coingecko/client.ts`: Multi-RPC mirrors + bounded retry/backoff; fail-closed `isSolanaExecutableAccount` throwing `UpstreamVerificationError(503)` + rejecting `parsed.type === "mint"`.
5. `src/adapters/solana/tx-decoder.ts` & `src/services/tx-preflight.service.ts`: `<= 4096` input cap, `SystemProgram` (`0, 1, 2, 11`), SPL/Token-2022 (`3, 4, 6, 8, 9, 12`), out-of-bounds `programIdIndex`, `tokenDeltaUi` & inner instructions.

### Slice 3 — Services Fault Isolation & API Route Hardening (`src/services/*`, `src/app/api/*`, `tests/v10-api-fault-injection.test.ts`)
1. `src/services/token-shield.service.ts`: Resilient `Promise.allSettled` on non-critical branches -> `degradedSources[]` (`0` cascading 500s).
2. `src/services/pay-quote.service.ts`: Fail-closed RPC executable/mint guard (`503`), `!onchainSec.rpcVerified` fallback gating, atomic/scientific URI guards.
3. `src/services/wallet-audit.service.ts` & `wallet-holdings.helper.ts`: Fail closed (`503`) if BOTH RPC and CG fail; `"EMPTY_WALLET"` (`hygieneScore: null`); `top25` inspection + `walletCoverage`.
4. Harden all API routes: `@/lib/*` removal, `16KB` POST JSON schema validation, CDN `Cache-Control` headers on public GETs (`s-maxage`), strict `resolveOrigin` host allowlist on Blink API, `version: "10.0.0"` on `/api/health`, `Transfer Fee %` + `Round-Trip Loss %` in `solana-actions.ts`.

### Slice 4 — Beginner-First Accordion UX, Race-Safe Fetch & Reclaim Lock (`src/features/*`, `src/components/*`, `src/lib/fetch-json.ts`)
1. `src/lib/fetch-json.ts` + `AbortController` + monotonic request IDs across shell/chart/compare/pay/wallet/modal; `"Retry"` CTAs; clear stale `report` on `400`/`404`; sync search input on Radar pick.
2. Track-1 Beginner-First `ShieldView` Accordion (`data-testid="technical-details-toggle"`), clear `blinkPayloadPreview` on `mint` change, show ALL `hardCaps[]`, show `"Unverified / Not Reported"` for unverified LP lock, fix OHLCV Volume currency unit formatting, show `walletCoverage`, add `SpeechBriefButton` fallback toast.
3. `QuarantineAndRentPanel.tsx`: Disable/hide `"Copy Unsigned CloseAccount Tx"` when `!reclaimPlan.preflight.ok`.
4. Sync `AppFooter.tsx` (`ClearGecko v10.0`), `README.md`, `DEMO_SCRIPT.md`, `NOTES.md`.

### Slice 5 — Production Build, Live Fault/E2E/Playwright Audit, Push & Handoff
- `npm run check:arch`, `npm run build`, live port `3001` `npm run test:live`, Playwright Light+Dark Desktop/Mobile (`0` CSP/console errors, HTML 502 retry, CloseAccount lock, Track-1 accordion), kill port `3001`, secret scan, push `origin/main` + update GitHub About + report `HEAD` SHA to Coordinator.
