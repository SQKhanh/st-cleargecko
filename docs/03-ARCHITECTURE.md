# Architecture Constitution, Invariants & Refactor Blueprint (`03-ARCHITECTURE.md`)

> **Document Status:** `Spec-Driven Engineering Freeze (Target Clean Architecture v7.0)`  
> **Codebase Audited:** `src/` (`44` files, `10,253` non-empty lines / `10,752` total lines). Every current line count, call count, and defect cited below reflects direct inspection of `v6.1` (`c146b12`).

---

## 1. System Architecture & Trust Boundaries

ClearGecko is a **server-side BFF (Backend-for-Frontend) safety proxy + consumer UI** built on Next.js App Router (`React 19`, `TypeScript`). All privileged credentials (`COINGECKO_API_KEY`, `SOLANA_RPC_URL`) remain strictly behind the server trust boundary; the browser receives only sanitized domain DTOs and unsigned base64 transactions.

```mermaid
flowchart LR
    subgraph PublicClient["Untrusted Client Boundary (Browser / Blink Wallet)"]
        UI["App Shell & Views\n(Shield / Pay / Wallet)"]
        Canvas["Client Receipt PNG\n(HTML5 Canvas)"]
        LS["localStorage\n(Watchlist & Tour Flag)"]
        Ext["Phantom / Solflare\n(Wallet Adapter)"]
    end

    subgraph EdgeGate["Next.js App Router Edge / Route Handlers"]
        HDR["Security Headers\n(nosniff, DENY, no-store)"]
        VAL["Input Validation & Rate Limit\n(Base58 + Sliding Window)"]
    end

    subgraph CoreDomain["Server Application & Pure Domain Layer (Trusted)"]
        SVC["Use-Case Orchestrators\n(TokenShield / WalletAudit / PayQuote / PreFlight)"]
        DOM["Pure Domain Core\n(Scoring, Hard Caps, Anti-Spoof, Formatters)"]
        OG["Next/OG Satori Renderer\n(1200x630 PNG)"]
        CACHE["Bounded TTL + Singleflight + Stale Store"]
    end

    subgraph Adapters["External Adapter Layer (Server-Only Secrets)"]
        CG["CoinGecko Analyst API\n(pro-api.coingecko.com)"]
        RPC["Solana Mainnet RPC\n(Account / Token-2022 / simulateTransaction)"]
        JUP["Jupiter Quote & Swap v1\n(lite-api.jup.ag)"]
    end

    UI -->|"HTTPS JSON"| HDR --> VAL --> SVC
    SVC --> DOM
    SVC --> CACHE
    CACHE --> CG
    CACHE --> RPC
    CACHE --> JUP
    UI --- Canvas
    UI --- LS
    UI <-->|"Unsigned Tx Sign Only"| Ext
    OG --> SVC
```

---

## 2. Current `v6.1` Baseline Defect & Fan-Out Audit

Before splitting any file, the following **concrete backend defects & call fan-outs** discovered during our `v6.1` code audit MUST be explicitly resolved in `v7.0`:

### 2.1 Measured Cold-Cache Upstream Calls per Flow (`v6.1`)

| Flow / Route | Wave Structure | CoinGecko Calls | Solana RPC Calls | Jupiter Calls | Total Cold Calls | Verified Architectural Bottleneck / Risk |
|---|---|---|---|---|---|---|
| `buildTokenShieldReport` (`GET /api/shield/[mint]`) | `2` waves parallel (`L81–136`) | `7–9` (`45s–300s` TTL) | `1` (`60s` TTL) | `0–4` (`30s` TTL) | **`8–14`** | Reuses `q250` cleanly in Wave 2, **but** Wave 1 still fires `holders_chart`, `trades`, `pools` unconditionally even on dead mints. |
| `buildWalletSafetyReport` (`GET /api/wallet/[addr]`) | `2–3` waves (`L324–641`) | **`3–28`** (`L469–641` fans out up to `top12` `info` + `top12` `overview`) | `3–9` (`3` initial + `top6` security) | `0–8` (`top8` sell quotes) | **`6–44`** | Heavy wallet Wave 2 fan-out (`up to 28 CG calls` in 1 burst!); misses zero-balance ATAs (`solana.ts` L199 drops `uiAmount <= 0`) & skips tokens beyond rank 12. |
| `buildPayQuote` (`POST /api/pay/quote`) | `2` waves (`L814–908`) | `1–4` | `0–1` | `0–1` | **`2–6`** | Enforces spoof/freeze/concentration checks **but skips `hasPermanentDelegate`, `hasTransferFee`, and `mintAuthority`** (`L864–955`). |
| `GET /api/discover` | `1` wave (`L9–12`) | `5` (`60s–120s` TTL) | `0` | `0` | **`5`** | Missing `checkRateLimit` & `sanitizePublicError` (`L62–64`). Applies `isLikelySpoofText` to 3 tabs **but omits `newPools`** (`coingecko.ts` L553–556). |
| `POST /api/actions/shield/[mint]` | `4` sequential steps (`L80–90`) | `7–9` | `1` | `2–6` (`+1` re-quote `150 bps` + `1` swap build) | **`10–16`** | Re-quotes `150 bps` missing `100 bps` Wave-1 cache; **zero `simulateTransaction` verification** before returning tx; route lacks `checkRateLimit`. |
| `GET /api/chart` / `/api/search` / `/api/simulate` | `1–2` waves | `0–1` | `0` | `0–2` | **`1–2`** | Clean and thin; `/api/simulate` duplicates Wave-2 `$250` work when triggered manually. |

### 2.2 Critical Runtime & Security Bugs Found in `v6.1` Backend
1. **Stale-Cache Fallback Bypassed on Upstream 429/5xx:** `cgGet` (`coingecko.ts` L61–63), `rpcCall` (`solana.ts` L23–28), and `fetchJupiterQuote` (`jupiter.ts` L43–50) catch or return `null` on non-OK HTTP responses instead of throwing. As a result, `cachedFetch` (`cache.ts` L55–61) **never reaches `staleStore`**, caching empty `null` failures for the full TTL (`30–300s`).
2. **Unbounded `memoryStore` Growth:** `cache.ts` L52 bounds `staleStore` (`> 1500`) **but never sweeps or bounds `memoryStore` (`L8`)**. Also lacks singleflight in-flight deduplication (two concurrent `/shield/[mint]` requests fire duplicate CoinGecko bursts!).
3. **Hardcoded Provenance Coupling & `>2s` Bug:** `shield-service.ts` L54–73, L190–243 reaches into internal `cg:${path}` cache keys (`snapshot?.ageSeconds > 2` causes `<2s` cache hits to display `cacheHit: false`!) and hardcodes `false` for RPC/Jupiter hits.
4. **Incomplete Rate-Limiting & Error Hygiene:** `/api/discover`, `/api/actions/shield/[mint]` (`GET`/`POST`), and `/api/health` bypass `checkRateLimit`; `/api/discover` and `GET /api/actions/shield/[mint]` leak raw `err.message`. `rateBuckets` (`security.ts` L6) lacks max-entry cap within a single 60s burst.
5. **Regulated Entity Bypass via Metadata String:** `computeShieldScore` (`shield-score.ts` L344–350) sets `isRegulatedEntity = true` from CoinGecko category strings (`/tokenized|real world asset|rwa|xstock/i`) + `gtVerified` rather than a cryptographic/mint allowlist—allowing mislabeled Token-2022 permanent-delegate assets to bypass all hard caps.
6. **Number/Float Precision & Single-RPC SPOF:** `solana.ts` L114 & `jupiter.ts` L281 compute `Math.round(ui * Math.pow(10, decimals))` with JS `number` instead of `BigInt` string shifting; `solana.ts` has no backup RPC URL rotation.

---

## 3. Clean Target Module Blueprint & God-File Surgery (`<= 250–350` Lines/File)

All 6 god-files (`5,587` total lines = **52% of codebase**) MUST split strictly along **4 architectural layers**:
- **`src/domain/`** — Pure deterministic TypeScript (`0` network I/O, `0` React, `0` formatting HTML/Tailwind strings; 100% unit-testable in ms).
- **`src/adapters/`** — External HTTP/RPC gateways + Zod/schema normalization + explicit error throwing on `429/5xx` so `staleStore` activates reliably.
- **`src/services/`** — Multi-source orchestration, bounded Wave concurrency, telemetry capture, Solana pre-flight `simulateTransaction` verification.
- **`src/features/` + `src/components/ui/`** — Lean, composable UI components (`< 250` lines each), shared hooks, and URL-synced shell.

### Exact Decomposition Mapping

| `v6.1` God-File (Lines) | Target Modules (`<= 250–350` Lines Each) | Exact Responsibility Boundary |
|---|---|---|
| **`shield-score.ts` (`813`)** | - `src/domain/scoring/token-pillars.ts` (`~240`)<br>- `src/domain/scoring/safety-caps.ts` (`~160`)<br>- `src/domain/scoring/spoof-quarantine.ts` (`~140`)<br>- `src/domain/scoring/equity-session.ts` (`~80`)<br>- `src/domain/format/fiat.ts` (`~160`) | Pure 6-pillar scoring outputs structured reason codes (no Tailwind color classes, no `$` string concatenation inside domain); separate pure multi-currency fiat/trillion formatter (`USD`, `VND T ₫`, `EUR`...) reused across server & client. |
| **`coingecko.ts` (`839`)** | - `src/adapters/coingecko/client.ts` (`~120`)<br>- `src/adapters/coingecko/tokens.ts` (`~180`)<br>- `src/adapters/coingecko/pools.ts` (`~200`)<br>- `src/adapters/coingecko/wallets.ts` (`~150`)<br>- `src/adapters/coingecko/market.ts` (`~110`) | `client.ts` owns server-only key header, strict error throwing on 429/5xx + `staleStore` fallback; `pools.ts` shares one unified `mapPoolResource()` across trending, new, megafilter, and search (removing duplication + enforcing homoglyph spoof filter on `newPools` too). |
| **`shield-service.ts` (`1,004`)** | - `src/services/token-shield.service.ts` (`~260`)<br>- `src/services/wallet-audit.service.ts` (`~280`)<br>- `src/services/pay-quote.service.ts` (`~200`)<br>- `src/services/tx-preflight.service.ts` (`~180`)<br>- `src/services/provenance.ts` (`~100`) | Each workflow tracks real `ProviderCallResult` receipts from adapter calls directly (zero brittle cache-key strings). `wallet-audit` scans empty ATAs for reclaimable SOL rent and replaces N+1 CoinGecko `overview` fan-out with batch pricing first where possible. `tx-preflight` adds real Solana `simulateTransaction`. |
| **`ClearGeckoApp.tsx` (`899`)** | - `src/features/shell/ClearGeckoShell.tsx` (`~220`)<br>- `src/features/shell/AppHeader.tsx` (`~130`)<br>- `src/features/shell/TokenSearchBar.tsx` (`~180`)<br>- `src/features/shell/WatchlistBar.tsx` (`~140`)<br>- `src/hooks/useWalletSession.ts` (`~80`) + `useClipboardFeedback.ts` (`~40`) | Separates sticky nav, debounced race-safe Search, live-price Watchlist with batch refresh, URL sync (`/shield/[mint]`), and shared wallet/clipboard hooks. Removes duplicate Wallet Connect & Currency controls. |
| **`ShieldView.tsx` (`1,192`)** | - `src/features/shield/ShieldView.tsx` (`~180`)<br>- `src/features/shield/VerdictHeroCard.tsx` (`~220`)<br>- `src/features/shield/SafeExecutionPanel.tsx` (`~220`)<br>- `src/features/shield/PillarsBreakdown.tsx` (`~180`)<br>- `src/features/shield/MarketRadarSection.tsx` (`~180`)<br>- `src/components/shared/ProvenanceDrawer.tsx` (`~100`) | Compresses visual density into 4 clean progressive zones; unifies `$250` Exit Sim & `SwapPreviewModal` (`simulateTransaction` delta view); shares `ProvenanceDrawer` with Wallet; wires or removes fake Blink `<span>` pill buttons; fixes Top Holders links. |
| **`WalletView.tsx` (`840`)** | - `src/features/wallet/WalletView.tsx` (`~180`)<br>- `src/features/wallet/WalletSearchHeader.tsx` (`~130`)<br>- `src/features/wallet/WeeklyDigestCard.tsx` (`~190`)<br>- `src/features/wallet/QuarantineAndRentPanel.tsx` (`~160`)<br>- `src/features/wallet/HoldingsTable.tsx` (`~190`) | Separates PnL/Cash-Out digest, Spoof Quarantine + **Empty ATA Rent Reclaim (`CloseAccount` preview)**, risk-tier filterable `HoldingsTable` (fixes `hideDust` misleading copy + duplicate button labels), and reuses `ProvenanceDrawer`. |
| **`share-card.ts` + `og-card.tsx` (`471`)** | - `src/lib/cards/card-model.ts` (`~90`)<br>- `src/lib/cards/og-card.tsx` (`~180`)<br>- `src/lib/cards/receipt-canvas.ts` (`~150`) | Single shared data/theme/wording builder (`card-model.ts`) so Satori OpenGraph PNG & client Safety Receipt PNG never drift. |

---

## 4. Formal Domain Invariants (`INV-01` .. `INV-10`)

Every pull request must prove all 10 invariants via unit/integration tests; **violating any invariant is a release blocker**:

1. **`INV-01` (Cash-Out Ceiling / Anti-Inflation):** After syncing native SOL spot price and isolating `feedDeltaUsd`, $\text{realCashOutUsd} \le \text{totalValueUsd}$ MUST hold on every wallet (`liquidityHaircutUsd >= 0`).
2. **`INV-02` (Un-Exitable Hard Safety Cap):** Any non-regulated asset failing `$250` Buy → Sell exit (`!roundTrip250.sellable` or loss $\ge 90\%$) MUST score `<= 28` (`HIGH_RUG_RISK`), lock Swap behind explicit user confirmation, and return HTTP `403` on Blink `POST` unless `?confirmRisk=true`.
3. **`INV-03` (Cryptographic Allowlist for Regulated Immunity):** Exemption (`isRegulatedEntity`) from Freeze, Mint, or Token-2022 Permanent Delegate caps MUST require an exact mint address match in a vetted institutional registry (`REGULATED_ASSETS_BY_MINT` — e.g., Circle `USDC`, Tether `USDT`, Paxos `PYUSD`, verified Backed/xStocks mints), **never** untrusted category text.
4. **`INV-04` (Canonical Ticker & Wash-LP Spoof Defense):** A token matching a protected symbol (`ETH`, `WETH`, `BTC`, `WBTC`, `SOL`, `USDC`, `USDT`, `BONK`, `JUP`, `WIF`) with a non-canonical mint and missing `coingeckoCoinId` MUST be flagged as spoof if `totalReserveUsd < 500_000 || volume24hUsd < 10_000`, capped at `<= 20` (`HIGH_RUG_RISK`).
5. **`INV-05` (Clean Surgical Quarantine vs Rug Preservation):** Phantom airdrop quarantine (`quarantined: true`) ONLY hides unsellable spoof tokens or unlisted mega-airdrops (`valueUsd >= 1_000 && volume24hUsd < 100 && !sellable`); genuine CoinGecko-listed illiquid bags (e.g., `LIBRA`) MUST stay visible in `holdings` and `totalValueUsd` to expose honest liquidity haircuts.
6. **`INV-06` (Zero Silent Redirect on Settlement):** `buildPayQuote` MUST reject invalid or empty Solana recipient addresses with HTTP `400` and return empty `qrDataUrl = ""` and `solanaPayUri = ""`—never substituting any default/demo address server-side or client-side.
7. **`INV-07` (Pay Settlement & Token-2022 Extension Parity):** Solana Pay MUST set `safetyBlocked = true` (empty QR/URI) whenever a token exhibits `spoofWarning`, `isHoneypot === "yes"`, un-exempt `freezeAuthority`, un-exempt `hasPermanentDelegate`, un-exempt `hasTransferHook`, `transferFeeBps > 500` (5%+), `extremeConcentration` (`top10 > 90% || top1 > 60%`), or `!liquiditySufficient`.
8. **`INV-08` (Pre-Flight Simulation Fidelity):** Before presenting a built swap/reclaim transaction for user signature in UI, `tx-preflight` MUST run Solana RPC `simulateTransaction` (`sigVerify: false`, `replaceRecentBlockhash: true`) and reject or flag any transaction whose simulated `err !== null` or whose simulated balance delta diverges from Jupiter's `otherAmountThreshold`.
9. **`INV-09` (100% Fiat Currency Consistency):** When `currency !== "usd"`, zero consumer-visible totals, alerts, chart axes/volumes, or risk notes may display raw unlocalized `$` except where explicitly juxtaposed in secondary parentheses (`($3,897.06 USD)` with commas).
10. **`INV-10` (Secret Isolation & Public Error Hygiene):** `COINGECKO_API_KEY`, upstream headers, and internal provider URLs MUST NEVER cross into client bundles or JSON responses; every API route (`discover`, `actions`, `health`, `shield`, `wallet`, `pay`, `search`, `chart`, `simulate`) enforces rate-limit and `sanitizePublicError`.

---

## 5. Standard API Contract, Caching & STRIDE Threat Model

### 5.1 Unified API Envelope & HTTP Semantics
- **Success:** Direct domain payload with strict header `Cache-Control: no-store` on dynamic API JSONs (Actions endpoints keep Dialect headers `X-Action-Version: 2.1.3`, `X-Blockchain-Ids`, `Access-Control-Allow-Origin: *`).
- **Errors (`400`, `403`, `429`, `500`, `502`):** Normalized `{ error: string, code: ErrorCode, retryAfterSeconds?: number }` passed through `sanitizePublicError()` (zero upstream hostnames or keys).
- **Caching (`LRU + Singleflight + Stale-on-Error`):** Cap `memoryStore` at `1,000` entries (LRU eviction + sweep every 60s), share in-flight `Promise` per key (`singleflight`) to prevent thundering herds on hot presets, and **throw on HTTP 429/5xx** inside upstream clients so `staleStore` serves verified fallback snapshots up to `15` minutes rather than caching `null`.

### 5.2 Concise STRIDE Threat Model

| Threat Category | Concrete Attack Vector on ClearGecko | Mitigation (Existing + `v7.0` Upgrade) |
|---|---|---|
| **Spoofing** | Counterfeit `ETH`/`USDC`/Homoglyph tokens + $101M wash-LP fake reserves; vanity address poisoning in wallet history. | Canonical registry + `vol24 < $10K` check (`INV-04`), Unicode cross-script regex, strict full Base58 check (`INV-06`), `REGULATED_ASSETS_BY_MINT` (`INV-03`). |
| **Tampering** | Mutating query params (`?confirmRisk`, currency, negative amounts, prompt-injected token names in AI/audio/OG text). | Zod/allowlist parsing on every API route (`400`), immutable server recomputation of Pay quantities, HTML-safe Canvas/React escaping & Satori string truncation. |
| **Repudiation** | Disputed swap quote mismatch or claiming ClearGecko charged hidden fees/redirected funds. | `txReceipt` + downloadable `1200×630` timestamped `0% Fee` Safety Receipt + pre-flight `simulateTransaction` proof (`INV-08`) + HTTP Provenance log. |
| **Information Disclosure** | `COINGECKO_API_KEY` or paid RPC URL leaked in error traces, Next.js build chunks, logs, or `.git`. | `assertServerOnly()`, `.gitignore` blocking `.env*`, `sanitizePublicError` across **all** API routes (`INV-10`), `poweredByHeader: false`. |
| **Denial of Service** | Flood of unique random invalid mints hitting CoinGecko Pro (`500 RPM` cap) or exhausting unbounded `memoryStore`. | Bounded LRU `1,000`-key cache, singleflight coalescing, sliding-window rate limits enforced on **100% of `/api/*` routes** including `/api/discover` & `/api/actions/*`, `5s` upstream abort timeouts. |
| **Elevation of Privilege** | Crafted Token-2022 asset masquerading via CoinGecko `"Tokenized Stocks"` metadata to bypass Mint/Freeze/Permanent Delegate locks. | Remove metadata string immunity cleanly; enforce cryptographic mint allowlist (`INV-03`) + Token-2022 `TransferHook`/`TransferFee` BPS gates. |

---

## 6. Architecture Decision Records (`ADR-001` .. `ADR-006`)

### `ADR-001`: Server-Side Next.js BFF Proxy vs Direct Browser Fetching
- **Decision:** Route all CoinGecko Pro API, Solana RPC (`jsonParsed` / `simulateTransaction`), and Jupiter Quote/Swap requests through server API routes (`src/app/api/*`).
- **Trade-off:** Adds one network hop (`~10–30ms`) and requires Vercel serverless quota management, vs client-direct calls.
- **Why Chosen:** Protects paid `COINGECKO_API_KEY` completely, unlocks shared cross-user caching (critical for keeping `500k/mo` Pro quota healthy), and enforces deterministic server-side safety gates (`/api/pay/quote`, `/api/actions`).
- **Revisit Trigger:** Move hot shared read endpoints (`/api/discover`, `/api/shield/[mint]`) to edge Redis/KV when concurrent instances > 1 (`> 1,000 DAU`).

### `ADR-002`: Deterministic Scoring Engine + Hard Caps vs Black-Box LLM/ML Risk Scores
- **Decision:** Compute `0–100` verdicts via explicit weighted pillars (`25 + 25 + 15 + 10 + 15 + 10 = 100`) combined with hard non-compensable caps (`INV-02`, `<= 30` freeze/concentration, `<= 20` spoof).
- **Trade-off:** Less flexible for subtle social/narrative scams than an LLM prompt classifier.
- **Why Chosen:** Financial safety demands auditability, zero hallucination, `~0.1ms` execution, and `/methodology` transparency—critical so high liquidity cannot arithmetically mask a frozen or spoofed token.
- **Revisit Trigger:** Add optional asynchronous off-chain text/URL phishing classifier as an advisory badge only (`never` overriding hard on-chain safety caps).

### `ADR-003`: Round-Trip Executable Jupiter Quotes + `simulateTransaction` vs Spot Price Math
- **Decision:** Price exit reality (`$250 Cash-Out`, Wallet `realCashOutUsd`, and Pay liquidity checks) from live executable Jupiter quotes (`USDC -> Token -> USDC`), upgraded in `v7.0` with Solana RPC `simulateTransaction` delta checks before signing.
- **Trade-off:** Adds `2–8` Jupiter calls per scan (`~150–400ms` latency); fails gracefully if Jupiter mirrors rate-limit.
- **Why Chosen:** Spot prices lie on thin or honeypot pools (`LIBRA`). Executable route quotes + sandboxed RPC simulation catch real sell-locks and Token-2022 `TransferHook` failures that static explorers miss.
- **Revisit Trigger:** If Jupiter public `lite-api` imposes strict RPM throttling under load, upgrade to keyed Jupiter Ultra/Metis endpoint + prioritize wallet sell quotes for top `>= $1` unverified assets first.

### `ADR-004`: Bounded In-Memory Cache (`cache.ts`) vs External Redis in Phase 1
- **Decision:** Use zero-infra process-local Map caching (`30s–300s` TTL + `staleStore`) for MVP/Hackathon single-region deployment, redesigned cleanly in `v7.0` behind an interface (`CacheProvider`) with LRU cap (`1,000`) + singleflight.
- **Trade-off:** Cold starts and multi-instance serverless scaling split hit ratios (`per-lambda instance` cache).
- **Why Chosen:** Zero external credentials/ops latency for open-source reviewers & fast local startup.
- **Revisit Trigger:** Daily Active Users exceed **`500–1,000 DAU`** or Vercel spawns multiple regional instances causing `> 60%` cache misses (`Upstash Redis` drop-in replacement).

### `ADR-005`: Zero-Login `localStorage` Watchlist & Read-Only Wallets vs Auth/Postgres
- **Decision:** Store user preferences (`Watchlist`, tour state) strictly in browser `localStorage` and derive wallet audits statelesly from live chain + CoinGecko data.
- **Trade-off:** Watchlist does not sync cross-device and requires client-initiated batch price refresh.
- **Why Chosen:** Eliminates GDPR PII custody, authentication friction, and phishing liability ("Why does a rug checker want wallet sign-in + email?").
- **Revisit Trigger:** Only add optional wallet-signed preferences (`SIWS`) if launching server-push Telegram/email webhook alerts (`Phase 3`).

### `ADR-006`: Dual `ImageResponse` (`node` runtime) + Client HTML5 Canvas vs Headless Browser Screenshots
- **Decision:** Generate social `1200×630` OpenGraph cards via `next/og` `ImageResponse` (`og-card.tsx` with pure inline SVG vectors) and instant user receipts via HTML5 Canvas (`share-card.ts`), backing both with one unified `card-model.ts`.
- **Trade-off:** Requires strict CSS Flexbox rules (`display: "flex"`) and inline `<svg>` vector paths (`no` emoji/unicode fallback glyphs in Satori).
- **Why Chosen:** Renders crisp `55 KB` OG previews in `~350–600ms` without bundling Chromium (~300 MB) into production serverless functions.
- **Revisit Trigger:** Replace only if requiring multi-page PDF tax reports or rich WebGL charts inside exported artifacts.
