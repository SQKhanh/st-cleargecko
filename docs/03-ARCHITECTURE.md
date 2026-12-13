# Architecture Constitution, Invariants & Refactor Blueprint (`03-ARCHITECTURE.md`)

> **Document Status:** `ClearGecko v13.2 Flagship Architecture`  
> **Baseline (`aad8f13` -> `v13.2`):** `v13.2` (`164` modules `<= 300` LOC, `602` deps, `0` `depcruise` violations, `84/84` Vitest tests, `APP_VERSION = "13.2.0"` SSOT) adds Round #16 pixel/ergonomic fixes (`VerdictHeroCard` `sm:flex-row` non-overlap & `whitespace-nowrap` verdict badge, `HistogramSeries` `lastValueVisible: false`, pixel-centered Header currency `<select>` wrapper, above-the-fold CoinGecko attribution, plain-English Watchlist Drift tooltips, `Top Holders (8)` count parity, opaque avatar cache render), maintains `0 groups, 0 hits` on `kill_ai_slop_scan.mjs`, and preserves all `INV-01..INV-34`.

### `ClearGecko v13.2` Wave 2 Invariants (`INV-32` .. `INV-34`)
- **`INV-32` (Two-Sided Pre-Swap Route Cost & Read-Only Pre-Sign Intent Decoder):** `POST /api/swap/two-sided` inspects BOTH `inputMint` and `outputMint` in parallel via `buildTokenShieldReport`, blocks/flags clearly if either side is `HIGH_RUG_RISK` or holds unsafe Token-2022 controls, quotes live Jupiter v1 + CoinGecko FX into local fiat (`paid -> cost (% & fiat) -> net received`), and optionally runs a `<= 6s` bounded read-only dry-run swap build decoded by `tx-decoder.ts` (`0 SetAuthority · 0 Approve · 0 Hidden MintTo/NonceAuth`), returning `503` if Jupiter quote fails (`0` HTTP `500`).
- **`INV-33` (Watchlist Safety Drift Monitor & Corrupt-Storage Guard):** `WatchlistItem` snapshots `{ savedScore, savedPriceUsd, savedLiquidityUsd, savedAt }` safely in `localStorage` (`sanitizeWatchlistItems` guards against corrupt JSON, out-of-range scores, and storage quota errors). Updating scores/liquidity via `Check Drift` (`GET /api/watchlist/drift`) or re-scan leaves bookmarked `saved*` baseline immutable and computes `computeWatchlistDrift` (`Score Δ · Liq Δ% · Price Δ%` or `"No Drift"`).
- **`INV-34` (Global Quick-Jump `Ctrl+K` / `/` & Auditable JSON Receipt):** Keyboard shortcuts open `QuickJumpModal` from any view (never stealing focus while typing inside inputs/textareas/selects), supporting 4-tab switching, preset tickers, and arbitrary 32-byte Base58 routing (`ArrowUp/Down/Enter/Esc`). `buildAuditReceiptPayload` exports verifiable JSON audit receipts (`solanaSlot`, `hardCaps`, `dataSources`, `version`, `commitSha`).

### `ClearGecko v12.0` Wave 1 Invariants (`INV-29` .. `INV-31`)
- **`INV-29` (Honest Wallet Digest & Anti-Injection Tax CSV Export):** `buildWeeklyWalletInsights` strictly avoids fabricated trades or PnL on zero-history wallets (`No Realized Trading History` when `totalTokensTraded === 0`), derives `topGainer`, `topLoser`, and `riskyInteractions` solely from live CoinGecko Wallet PnL/Balances + Solana RPC/Jupiter outputs, and `buildWalletTaxCsv` sanitizes every cell via `escapeCsvCell` neutralizing leading `[=+\-@\t\r]` formula payloads.
- **`INV-30` (Solana Pay On-Chain Reference POS Verification & Precision Split-Bill):** Every safe `PayQuoteResult` embeds a valid 32-byte Base58 `reference` pubkey in `solana:...&reference=<pubkey>` + QR Code and supports `splitCount` (`1..20`, accurate per-person conversion preserving 8-decimal micro-BTC precision). `GET /api/pay/verify?reference=<pubkey>` enforces strict 32-byte Base58 validation (`400`), Upstash/memory rate limiting (`X-RateLimit-*`, `Cache-Control: no-store`), `<= 5,000ms` bounded RPC `getSignaturesForAddress` failover (`503` on RPC failure, `0` HTTP `500`), and confirmed slot + Solscan transaction links.
- **`INV-31` (Deep-Links & 1-Tap Cross-Flows Within Strict 4-Tab Discipline):** Full URL state portability for Pay Invoices (`/?tab=pay&to=...&amt=...&cur=...&token=...&split=...&memo=...`), Wallet Audits (`/?tab=wallet&address=...`), and Token Comparisons (`/?compare=mintA,mintB`) plus 1-click `Check Shield` & `Pay With This Token` actions on every wallet holding row, keeping `<= 4` top-level tabs and preventing horizontal page overflow in both themes.

### `ClearGecko v11.0` Hardening Invariants (`INV-26` .. `INV-28`)
- **`INV-26` (`Protcol Pools`, `Compound -SOL Spoofs` & `>= 10% Divergence`):** Verified institutional/liquid-staking protocols (`INF`, `jupSOL`, `ORCA`, `bSOL`, `RAY`, `DRIFT`, `PYTH`) plus live verified CoinGecko protocol pools (`isVerifiedProtocolMintSafe`: `coingeckoCoinId != null`, `reserve >= $250K`, `vol24h >= $100K`, `roundTrip < 2%`, `freezeAuthority === null`, zero dangerous Token-2022 extensions) exempt active `mintAuthority` cleanly from `55/100` score caps and Pay blocks while labeling `"Active Mint Authority (Verified Protocol / Staking Pool)"`. Compound tickers (`USDT-SOL`, `WIF-SOL`, `cbBTC-SOL`, `PYUSD-SOL`, `USDC_V2`, `BONK-2`, `SOL.REAL`) split by `/[-_/.:\s]+/` prior to punctuation stripping trigger unconditional spoof quarantine (`<= 20 HIGH_RUG_RISK`) and Pay block when `!coingeckoCoinId && canonicalMint !== mint`. `detectPriceDivergence` triggers at `>= 10%` (`ratio < 1.1`).
- **`INV-27` (`<= 8s` RPC Failover, `503` Parity, `MintTo`/`Nonce` Tx Decode, V8 JSON Scrub & Redis `0`-Orphan Singleflight):** `rpcCall()` enforces a `<= 8,000ms` total deadline (`2,800ms` per-attempt timeout, immediate mirror failover on timeout). `/api/simulate` and `/api/wallet/reclaim` map RPC/Jupiter/timeout failures strictly to HTTP `503` (`0` HTTP `500` or false `400`). `tx-decoder.ts` flags SPL `MintTo`/`MintToChecked` (`7, 14`) and System `AuthorizeNonceAccount` (`7`). `sanitizePublicError` scrubs V8 Node 20 JSON parse internals (`Expected .* in JSON|Unterminated string|Unexpected end of JSON|is not valid JSON`). `UpstashRedisCacheStore` uses FIFO prefix tracking (`50,000` capacity, zero `.clear()`) + chunked pipelined `DEL` + `/keys/` fallback with `500ms` timeout & `15s` circuit breaker (`0` orphans across `1,600+` keys), and `cachedFetch` registers `inflightRequests` BEFORE `hydrateRemote()` (`1x` cold upstream call under `40` concurrent requests).
- **`INV-28` (`100%` Normalized Allocation Bar, `8`-Decimal Token Pay + `JPY`/`SGD`, `320×568` & `1024×768` Parity & SPA Title Sync):** `Portfolio Safety Allocation` omits zero segments cleanly (never clamping `0%` to `2%`) and normalizes `safePct + cautionPct + riskPct + uninspectedPct === 100.0%`. Pay renders up to `8` fractional digits (`0.00000008 cbBTC`), `< $0.01 USD` for sub-cent dust, supports `JPY` (`¥`) and `SGD` (`S$`) persisted in `localStorage("cleargecko_currency")`, keeps square `1:1` QR + zero overflow on `320×568`, wraps `AppHeader` cleanly at `1024×768` (`xl:flex-nowrap`), renders static dual-theme SVG icons inside `ThemeToggle` before hydration, and synchronizes `document.title` across tokens and tabs.

### `ClearGecko v10.1` Final Remediation Invariants (`INV-23` .. `INV-25`)
- **`INV-23` (`CG-V10-01` Unconditional Canonical Ticker Spoof Lock & `BERN` Dual Caps):** `normalizeTickerForSpoofCheck` strips ALL non-`[A-Z0-9]` punctuation/symbols (`$USDC`, `USDC.`, `U.S.D.C`, `_USDC_` -> `USDC`). `detectSpoofSymbol` ALWAYS flags & caps canonical protected symbol impersonation (`!coingeckoCoinId && canonicalMint !== mint`) REGARDLESS of `totalReserveUsd` (`$500K` LP carveout eliminated). High-fee Token-2022 tokens (`transferFeeBps >= 200`, e.g. `BERN`) ALWAYS surface BOTH `HIGH_TRANSFER_FEE` and `HIGH_ROUND_TRIP_LOSS_10PCT` independently in `hardCaps[]`.
- **`INV-24` (`CG-V10-02` Fail-Closed RPC `401`/`403`, Strict Static `programIdIndex`, Anti-Eviction + Upstash Rate Limiter & Redis Stale L2):** `rpcCall()` fails over across all RPC mirrors on `401`/`403`/`429`/`>=500` and throws `SolanaRpcError(503)` when ALL endpoints fail (never `null`). `tx-decoder.ts` enforces Solana v0 static key ownership for `programIdIndex` (removing `hasAlt` bypass so ANY out-of-bounds `programIdIndex` flags `OOB-Idx(...)` + `hasDangerousAuthorityOp: true`). Rate limiting supports distributed `UpstashRedisRateLimiter` (when `UPSTASH_REDIS_REST_*` set) + namespace-isolated `BoundedMemoryRateLimiter` preserving active blocked (`count >= limit`) buckets across eviction floods, emitting `X-RateLimit-Reset` on all `200`/`429` responses. `UpstashRedisCacheStore` persists `stale:<key>` (`15m` TTL) + tracked prefix keys for distributed stale recovery.
- **`INV-25` (`<= 25` Initial `<main button>` Ceiling, 4th `Market Radar` Tab, Guaranteed Voice Feedback & URL Error Recovery):** Initial `Shield Check` `<main>` contains `<= 25` buttons (`DeepMarketExplorer` promoted to dedicated 4th header tab `"Market Radar"` + initial `?` chrome simplified while preserving 100% of functionality in `1` click); `SpeechBriefButton` triggers visible `[data-testid="speech-fallback-toast"]` whenever `!speechSynthesis`, `getVoices().length === 0`, `onerror`, or `450ms` `onstart` timeout; `404`/invalid mint errors reset URL back to `/` via `replaceState`; legacy `src/lib/` shims are 100% removed (`src/domain/*`, `src/services/*`, `src/adapters/*`, `src/shared/*`).

### `ClearGecko v10.0` Baseline Invariants (`INV-17` .. `INV-22`)
- **`INV-17` (Exact 32-Byte Base58 & Fail-Closed RPC/Mint Checks):** `isValidSolanaAddress` MUST decode Base58 into an exact `32`-byte Ed25519 buffer (rejecting malformed lengths like `"2222...2222"`). `isSolanaExecutableAccount` MUST throw `UpstreamVerificationError(503)` on RPC failure (never fail-open `false`) and reject recipient accounts whose `jsonParsed.parsed.type === "mint"`. Unverified non-regulated mints in Pay fail-closed (`503`).
- **`INV-18` (Unicode NFKC/Bidi Spoof Defense & Complete Tx Decoder + Reclaim Lock):** `hasHomoglyphChars` MUST apply `NFKC`, strip zero-width/Bidi controls (`\u200B-\u200F`, `\u202A-\u202E`, `\uFEFF`), and map Fullwidth/Math/Latin-Extended/Cyrillic/Greek/Armenian confusables (`NVDAX, TSLAX, SPYX, USDS, CBBTC, WETH, EURC, JITOSOL, MSOL`). `tx-decoder.ts` enforces `clean.length <= 4096`, catches out-of-bounds `programIdIndex`, decodes `SystemProgram` (`0, 1, 2, 11`) & SPL/Token-2022 (`3, 4, 6, 8, 9, 12`) + `tokenDeltaUi`. `QuarantineAndRentPanel` disables/hides `"Copy Unsigned CloseAccount Tx"` whenever `!reclaimPlan.preflight.ok`.
- **`INV-19` (CSP, Trusted Host Allowlist, Bounded Body & Error Hygiene):** Enforced `Content-Security-Policy` (`0` Playwright console errors); `/api/actions/shield/[mint]` `resolveOrigin` validates against an explicit host allowlist (never trusting spoofed `x-forwarded-host`); POST endpoints enforce `<= 16KB` body limits + strict JSON schemas; `sanitizePublicError` scrubs `"Solana error #"`, `"TypeError"`, `"SyntaxError"`, `"Cannot read properties of"`; `checkRateLimit` prioritizes `x-vercel-forwarded-for` > `x-real-ip` > `x-forwarded-for` and emits `X-RateLimit-*` + `Retry-After`.
- **`INV-20` (Resilient Multi-RPC Retry, Isolated Caches, CDN Cacheability & Graceful Degradation):** Multi-RPC mirrors & CoinGecko client retry transient `429`/5xx/timeouts with bounded backoff; `searchCacheStore` is isolated from `defaultCacheStore` (`fiatRates`/`discovery`); coalesced inflight requests preserve true `staleServed`; non-critical Shield branches degrade cleanly via `Promise.allSettled` into `degradedSources[]` (`0` cascading 500s); public GET APIs emit CDN `s-maxage` + `stale-while-revalidate` headers while POST/sensitive routes keep `no-store`.
- **`INV-21` (Domain Truthfulness: Blue-Chips, Multi-Cap Array, All Extensions, High-Fee Traps & Empty Wallet):** `REGULATED_ASSETS_BY_MINT` & `CANONICAL_PROTECTED_SYMBOLS` cover `USDS, EURC, cbBTC, wETH, JitoSOL, mSOL, JLP`. Deep verified CoinGecko blue-chips (`>= $250K` liq, `>= $500K` vol, `< 1%` round-trip loss) avoid false `INSIDER_OR_FROZEN <= 30` custody-vault caps. `creator-pillar` enumerates all detected Token-2022 extensions (`8/8` on `PYUSD`). High exit-fee traps (`>= 5%` -> `<= 48`, `>= 10%` -> `<= 38 HIGH_RUG_RISK`, e.g. `BERN`) cap deterministically; `hardCaps[]` surfaces all active caps; unverified LP locks show `"Unverified / Not Reported"`; Pay enforces `fiatAmount >= 0.01` & rejects `0` / `1e+21` URIs; `wallet-audit` inspects `top25` (`walletCoverage`), fails closed (`503`) if both RPC & CoinGecko fail, and treats `0 SOL + 0 tokens` as `"EMPTY_WALLET"` (`hygieneScore: null`).
- **`INV-22` (Beginner-First Accordion UX & Concurrency Safety):** Client fetching uses `safeFetchJson` (rejects non-JSON/HTML `502` + `"Retry"` button), `AbortController`, and monotonic IDs; `blinkPayloadPreview` resets on `report.mint` change; `SpeechBriefButton` shows visible fallback when speech synthesis is unavailable; `ShieldView` separates plain-English verdict + primary CTA from deep technical drawers under a 1-click **"Technical & Developer Details"** accordion (`data-testid="technical-details-toggle"`).

### `ClearGecko v9.0` Baseline Invariants (`INV-13` .. `INV-16`)
- **`INV-13` (Single Source of Truth Across Shield, Blink, Pay & OHLCV):** Web Shield (`/api/shield/[mint]`), Solana Actions/Blinks (`/api/actions/shield/[mint]`), and Solana Pay (`/api/pay/quote`) MUST read from `buildTokenShieldReport` / canonical authority labelers so score, active Mint/Freeze status (`ACTIVE — Regulated Issuer (...)` for Circle USDC & Backed NVDAx), liquidity, and volume NEVER contradict. CoinGecko/GeckoTerminal OHLCV fetches MUST resolve `token=quote` when the target mint is the pool's quote token and reject/invert candles diverging `> 5x` from live spot (`EPjF...` USDC must graph `~$1.00`, never `$282.11`).
- **`INV-14` (Unified High-Risk Pay Block & Price Divergence Transparency):** `/api/pay/quote` MUST block QR creation whenever `shieldScore < 45`, `verdict === "HIGH_RUG_RISK"`, or `effectiveLiquidityUsd < 5,000` (locking both `LIBRA` and `REVBTC`), and `TokenShieldReport` MUST compute & display explicit `rawScore -> hardCapApplied` reasoning alongside any `> 25%` CoinGecko vs live DEX price divergence warning.
- **`INV-15` (New-Launch Pool Age Safety Cap):** Unregulated tokens whose oldest liquidity pool is `< 24h` old (`TWO` 7h Pump.fun pool) MUST be capped at `<= 64/100` (`PROCEED WITH CAUTION`), and `< 72h` old at `<= 72/100` — never `LOWER RISK`.
- **`INV-16` (Attribution Lockups, Responsive Mobile & Endpoint Parity):** Official CoinGecko API & GeckoTerminal SVG combination marks (Light & Dark variants) link cleanly to `coingecko.com/en/api` and `geckoterminal.com`; `30-Day Holder Momentum` computes true `peakDate`; Watchlist auto-syncs live score on scan; `PayInvoiceCard` distinguishes `"Invalid Payment Amount"` from `"Invoice Paused for Address Safety"`; and `/.well-known/actions.json` mirrors `/actions.json` (`HTTP 200` + CORS).

---

## 1. Layered Architecture & Strict Import Boundaries

ClearGecko enforces a **5-layer clean architecture** checked mechanically on every commit via `npm run check:arch` (`.dependency-cruiser.cjs` + ESLint `max-lines: 300` without suppressions):

```mermaid
flowchart LR
    subgraph ClientUI["1. Presentation & Client Hooks (src/features, components, hooks)"]
        Theme["ThemeProvider + Anti-FOUC"]
        Shell["App Shell (Shield / Pay / Wallet)"]
        Cards["Shared Card Model + Canvas PNG"]
    end

    subgraph EdgeAPI["2. Next.js App Router BFF (/api/* & SSR Pages)"]
        Guard["Rate Limiter + Error Hygiene + JSON Telemetry"]
        Routes["/api/{shield,wallet,pay/quote,preflight,wallet/reclaim,prices,health}"]
    end

    subgraph AppServices["3. Application Orchestrators (src/services/*)"]
        Orchestrators["TokenShield / WalletAudit / PayQuote / PreFlight (+Decoded Intent) / RentReclaim"]
    end

    subgraph PureDomain["4. Pure Domain Core (src/domain/* — ZERO React/Next/Network)"]
        Scoring["Scoring + Hard Caps + LP Lock + MEV Slippage + Token-2022 Parity"]
        Policies["Pay Policy + Wallet Policy + Vanity Lookalike Detector"]
        Fmt["Multi-Currency Fiat + Natural Frequency / Counterfactual Formatters"]
    end

    subgraph InfraAdapters["5. Infra & Server Adapters (src/infra/* + src/adapters/*)"]
        Cache["CacheStore (Bounded LRU + Singleflight + 15m Stale / Upstash Redis)"]
        CG["CoinGecko Analyst API (pro-api.coingecko.com)"]
        RPC["Solana Mainnet RPC (Mirror Fallback + simulateTransaction + Tx Decode)"]
        JUP["Jupiter Quote & Swap v1"]
    end

    ClientUI -->|"HTTPS JSON (No Secrets)"| Guard --> Routes --> AppServices
    AppServices --> PureDomain
    AppServices --> InfraAdapters
    InfraAdapters --> CG
    InfraAdapters --> RPC
    InfraAdapters --> JUP
```

### Mandatory `depcruise` Rules (Unchanged Zero-Tolerance Contract)
1. `no-circular` (`error`) — Zero import cycles anywhere in `src/**`.
2. `domain-isolation` (`error`) — `^src/domain` cannot import `react`, `next`, UI packages, `adapters`, `services`, `features`, `components`, `hooks`, or `app`.
3. `adapter-isolation` (`error`) — `^src/adapters` cannot import `services`, `features`, `components`, `app`, `hooks`, or `src/domain/scoring`.
4. `ui-boundary` (`error`) — `^src/(features|components|hooks)` cannot directly import `^src/(adapters|services)`. Client UI communicates exclusively via `/api/*` and `@/domain/*`.

---

## 2. Clean `v8.0` Extension Map (`<= 300` LOC / File Preserved)

All `v8.0` enhancements extend existing layers cleanly via small, single-purpose modules — **zero files allowed above `300` non-blank/comment lines**:

| Layer | Planned `v8.0` Module / Edit | Responsibility (`<= 250` Target LOC) |
|---|---|---|
| **Domain (`src/domain/`)** | `src/domain/validation/poisoning.ts` *(new, ~80 LOC)* | Pure Base58 vanity lookalike detector (`detectAddressPoisoningSimilarity(candidate, referenceList)` flagging prefix `>= 3` + suffix `>= 3` match with differing core) + middle-highlight display helper. |
| | `src/domain/scoring/mev-slippage.ts` *(new, ~90 LOC)* | Pure **Recommended Max Safe Slippage (`bps`)** calculator from `reserveUsd`, `priceImpact250`, and 48h OHLCV high-low range + risk label (`"Low MEV Risk"` / `"Tight Guard Needed"` / `"Sandwich Bait Warning"`). |
| | `src/domain/scoring/creator-pillar.ts` & `safety-caps.ts` & `market-pillars.ts` | Extend `OnchainSecurityState` checks to **`pausable` (`paused`, `pauseAuthority`)**, **`scaledUiAmount` / `interestBearingConfig`**, mutable **`transferHookAuthority`**, and integrate **`lockedLiquidityPct`** (`LP Burn / Lock`) cleanly into `scoreLiquidityDepth`. |
| | `src/domain/types/token.ts` | Add optional typed fields: `isPaused`, `hasPauseAuthority`, `scaledUiMultiplier`, `isInterestBearing`, `transferHookAuthority`, `decodedIntent` inside `SimulatePreFlightResult`, `mevSlippageGuide`, and `lpLockedPct`. |
| **Adapters (`src/adapters/`)** | `src/adapters/solana/tokens.ts` | Parse `pausable`, `scaledUiAmount`, `interestBearingConfig`, `transferHook.state.authority` & `programId` from `getAccountInfo` `jsonParsed`. |
| | `src/adapters/solana/tx-decoder.ts` *(new, ~130 LOC)* | Decode serialized `Transaction` / `VersionedTransaction` message static keys & compiled instructions via `@solana/web3.js` into human-readable program labels + dangerous opcode scan (`SetAuthority`, `Approve`, unexpected `CloseAccount`/`Burn`). |
| **Services (`src/services/`)** | `src/services/tx-preflight.service.ts` | Attach `decodedIntent` (`programLabels`, `instructionCount`, `hasDangerousAuthorityOp`, `plainEnglishSummary`) alongside live RPC `simulateTransaction` delta verification (`<= 180` LOC total). |
| | `src/services/token-shield.service.ts` & `pay-quote.service.ts` | Wire `pausable` / `scaledUiAmount` / `lpLockedPct` / `mevSlippageGuide` cleanly with `0` additional upstream HTTP calls. |
| **Features & Theme (`src/features/` + `src/app/`)** | `src/app/globals.css` & `src/app/layout.tsx` | Semantic Dual-Theme CSS custom properties (`--cg-bg-canvas`, `--cg-bg-surface`, etc.) + synchronous pre-hydration anti-FOUC inline `<script>` (`<html suppressHydrationWarning>`). |
| | `src/components/shared/ThemeToggle.tsx` *(new, ~70 LOC)* + `AppHeader.tsx` | SSR-safe mounted Light / Dark toggle (`Sun` / `Moon`) stored in `localStorage("cleargecko_theme")`, synchronized across `driver.js` tour, `@floating-ui`, and SVG charts. |
| | `src/lib/cards/card-model.ts` & `receipt-canvas.ts` | Optional `theme?: "light" | "dark"` parameter so downloadable Receipt PNG can match the user's active theme cleanly. |
| | `src/features/shield/SwapTxReceiptBox.tsx`, `ScoreTelemetryCard.tsx`, `PayView.tsx`, `QuarantineAndRentPanel.tsx` | Render `decodedIntent`, `mevSlippageGuide`, 30D `$100` Counterfactual pill, `PayView` vanity-poisoning warning + white QR quiet zone, and fix singular/plural `"1 empty account"` copy. |

---

## 3. Formal Domain Invariants (`INV-01` .. `INV-12`)

Every PR must pass Vitest checks proving **all 12 invariants**:

1. **`INV-01` (Cash-Out Ceiling):** $\text{realCashOutUsd} \le \text{totalValueUsd}$ (`liquidityHaircutUsd >= 0`) after syncing native SOL spot price.
2. **`INV-02` (Un-Exitable Hard Cap):** Non-regulated asset failing `$250` Buy → Sell exit (`!roundTrip250.sellable` or loss $\ge 90\%$) MUST score `<= 28` (`HIGH_RUG_RISK`), lock Swap behind checkbox confirmation, and return HTTP `403` on Blink `POST` unless `?confirmRisk=true`.
3. **`INV-03` (Cryptographic Allowlist Immunity):** Institutional immunity (`isRegulatedEntity`) MUST match `REGULATED_ASSETS_BY_MINT` by exact mint public key — NEVER category/metadata strings.
4. **`INV-04` (Canonical Ticker & Wash-LP Spoof Defense):** Non-canonical protected ticker with `totalReserveUsd < 500_000 || volume24hUsd < 10_000` flags spoof and caps score `<= 20`.
5. **`INV-05` (Clean Surgical Quarantine vs Rug Preservation):** Phantom airdrop quarantine excludes unsellable spoof/mega-wash airdrops (`valueUsd >= 1_000 && volume24hUsd < 100 && !sellable`) while retaining CoinGecko-listed illiquid rugs (`LIBRA`) transparently in `holdings`.
6. **`INV-06` (Zero Silent Redirect on Settlement):** `buildPayQuote` rejects invalid/empty recipient addresses (`400`, empty QR/URI) — zero silent defaults.
7. **`INV-07` (Pay Settlement & Token-2022 Extension Parity):** Solana Pay sets `safetyBlocked = true` whenever a non-exempt token triggers `spoofWarning`, honeypot, active freeze, permanent delegate, `pausable` (`paused` or un-exempt authority), un-exempt `transferHook`, `transferFeeBps > 500`, `top10 > 90% || top1 > 60%`, or `!liquiditySufficient`.
8. **`INV-08` (Pre-Flight Simulation & Opcode Safety):** `tx-preflight` runs RPC `simulateTransaction` (`sigVerify: false`, `replaceRecentBlockhash: true`) AND inspects compiled transaction instructions for unexpected `SetAuthority`, `Approve`, or non-zero-balance `Burn` instructions.
9. **`INV-09` (100% Fiat Currency Consistency):** When `currency !== "usd"`, zero primary totals, alerts, chart labels, counterfactuals, or risk notes display raw unlocalized `$`.
10. **`INV-10` (Secret Isolation & Public Error Hygiene):** Zero secrets/upstream URLs leave server boundaries; every `/api/*` route applies bounded rate-limiting, `sanitizePublicError`, and redacted structured JSON telemetry.
11. **`INV-11` (Token-2022 `Pausable` & `ScaledUiAmount` Guard — NEW `v8.0`):** Any non-exempt Token-2022 asset currently paused (`paused === true`) MUST cap `<= 20` (`HIGH_RUG_RISK`) and block Solana Pay (`safetyBlocked = true`); an un-exempt mutable `pauseAuthority` caps `<= 50`; any active `scaledUiAmount` or `interestBearingConfig` MUST emit an explicit UI-scaling warning so consumers never mistake scaled cosmetic units for liquid pool units.
12. **`INV-12` (Optical QR Quiet-Zone & Lookalike Defense — NEW `v8.0`):** Regardless of Light or Dark theme selection, an active Solana Pay invoice QR container MUST retain high-contrast dark modules on a pure `#FFFFFF` quiet zone (`>= 12px` padding), and address-poisoning similarity checks MUST flag prefix+suffix vanity matches (`>= 3 + 3` chars match, differing middle) before user copy/payment action.

---

## 4. Updated ADRs for `ClearGecko v8.0` (`ADR-007` .. `ADR-008`)

### `ADR-007`: Native CSS Semantic Variables + Synchronous Inline Script vs Third-Party `next-themes`
- **Decision:** Implement ClearGecko's dual-theme engine natively via `@custom-variant dark` / CSS semantic variables (`--cg-*` under `:root` & `html.dark`) paired with a tiny `~20`-line pure React `ThemeContext` + synchronous `<head>` inline bootstrapper reading `localStorage("cleargecko_theme")`, rather than adding external `next-themes`.
- **Trade-off:** Requires authoring our own ~50-line React hook + `<script>` block cleanly with React 19 `suppressHydrationWarning`.
- **Why Chosen:** Zero new runtime dependency weight, deterministic synchronous behavior under Next.js 15 App Router SSR, trivially testable in Vitest + Playwright (checking zero FOUC and zero hydration console warnings), and straightforward synchronization with Canvas `receipt-canvas.ts`, `PriceChart.tsx`, and `driver.js`.

### `ADR-008`: Pure On-Demand Tx Opcode Decoding vs External Paid Firewall API (`Blowfish`/`Blockaid`)
- **Decision:** Decode built unsigned Solana swap and rent-reclaim transactions directly inside `src/adapters/solana/tx-decoder.ts` using `@solana/web3.js` v2 message inspection + verified CoinGecko/Solana RPC metadata rather than calling third-party paid firewall SaaS APIs.
- **Why Chosen:** Eliminates third-party latency/vendor key sprawl while delivering deterministic instruction auditing (`Program IDs + Opcode allowlist`) seamlessly alongside live RPC `simulateTransaction` deltas (`INV-08`).
