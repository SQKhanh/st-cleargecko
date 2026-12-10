# ClearGecko v13.2 — Know Before You Swap on Solana

> **Live App:** https://st-cleargecko.vercel.app  
> **GitHub Repository:** https://github.com/SQKhanh/st-cleargecko  
> **Demo Video (<= 3 min):** *Link added at final submission* ([Script](DEMO_SCRIPT.md))  
> **Track:** **Long Tail: Consumer Apps with CoinGecko Data** (`$3,000 USDC` Track #1)  
> *Flagship Editorial Solana Consumer App (`4` clean tabs): Zero-AI-Slop (`0` tells on `kill_ai_slop_scan`) `DM Sans` editorial UI, Above-the-Fold 8/4 Command Stage (`1440×900` fit w/ `Powered by CoinGecko API` + `CoinGecko OHLCV` + `CoinGecko Rank`), TradingView `lightweight-charts` `<canvas>` Candlesticks & Volume Histogram, 8-column `Market Radar` screener (`MarketRadarTable.tsx`), Two-Sided Pre-Swap Route Cost & Read-Only Intent Decoder (`POST /api/swap/two-sided`, `<= 7.5s` budget), Watchlist Safety Drift Monitor (`/api/watchlist/drift` + plain-English `Score Δ +X pts` tooltips), Global `Ctrl+K`/`/` Quick-Jump & Verified JSON Audit Receipt Export (`13.2.0`), Live On-Chain Solana Pay POS Reference Verification (`/api/pay/verify`, `÷1..÷20` Split-Bill across `9` fiat currencies), Weekly Wallet Digest w/ Formula-Safe CSV, Redis L2 Cache (`UPSTASH_REDIS_REST_*` & `KV_REST_API_*`), and `48/48` Multi-Viewport Zero-Overflow & Header-Rect Light/Obsidian-Dark Parity.*

![ClearGecko v13.2 Desktop Shield Check](docs/screenshots/01-shield-check-desktop.png)

---

## Architecture & Engineering Spec Docs (`ClearGecko v13.2`)

| Spec Document | Purpose |
|---|---|
| [docs/01-PRD.md](docs/01-PRD.md) | Product Requirements, Consumer Personas, Tiered Scope & North Star KPIs |
| [docs/02-THEORY-AND-BENCHMARK.md](docs/02-THEORY-AND-BENCHMARK.md) | Token-2022 Threat Model, MEV Sandwich Telemetry, Gigerenzer Natural Frequencies, Address Poisoning & WCAG Dark Mode |
| [docs/03-ARCHITECTURE.md](docs/03-ARCHITECTURE.md) | 5-Layer Clean Architecture (`domain` → `adapters` / `infra` → `services` → `features`), Zero Legacy Shims & Invariants `INV-01..INV-34` |
| [docs/04-UX-CONTRACT.md](docs/04-UX-CONTRACT.md) | Above-the-Fold Editorial FinTech Visual System, `lightweight-charts` Canvas HUD, 8-Column Market Radar Table, Two-Sided Swap Preview, POS Split-Bill UX & `48/48` Zero-Overflow Rules |
| [docs/05-OPERATIONS-RUNBOOK.md](docs/05-OPERATIONS-RUNBOOK.md) | CoinGecko Analyst Quota Math, `<= 8s` Multi-RPC Failover, `<= 5s` Solana Pay Verifier, Upstash `KV_REST_API_*` / `UPSTASH_REDIS_REST_*` w/ `pendingDeleteKeys` Queue + `1x` Singleflight & Deep Health (`/api/health?mode=deep`, `version: 13.2.0`) |
| [docs/06-EXECUTION-PLAN.md](docs/06-EXECUTION-PLAN.md) | Atomic Spec-Driven Plan enforced by `npm run check:arch` (`<= 300` LOC/file + `depcruise`) |

---

## Why ClearGecko?

Existing Solana explorers and alerts overwhelm everyday users with raw jargon (*Alert Fatigue*) — yet still let fake lookalikes, un-sellable rugs, weekend tokenized-stock spread drift, or misdirected payment typos burn real funds.

**ClearGecko** answers **"Is this safe to buy — and how much real cash do I hold back if I exit right now?"** in **under 2 seconds**:

- **Wise-Style Pre-Swap Verdict + Transparent Hard Safety Caps:** Scores **0–100** (`SAFE TO SWAP` 75–100 · `PROCEED WITH CAUTION` 45–74 · `HIGH RUG RISK` 0–44) across 6 transparent pillars, while hard-capping and explicitly displaying `Raw -> Capped` reasoning for un-exitable collapses (`<= 28/100`), extreme concentration / active freeze (`<= 30/100`), unregulated Permanent Delegate / Transfer Hook or `< $5,000` liquidity (`<= 35/100`), honeypots (`<= 15/100`), lookalike ticker spoofs (`<= 20/100`), active unregulated mint (`<= 55/100`), newly launched `< 24h` DEX pools (`<= 64/100` — never `SAFE TO SWAP`), and `< 72h` young pools (`<= 72/100`), plus `> 25%` CoinGecko vs live DEX Price Divergence warnings.
- **Tokenized Stock Market Session Intelligence (`NVDAx`, `TSLAx`, `SPYx`):** Recognizes regulated RWA Token-2022 assets without false red flags AND displays real-time **US Eastern Time (`NYSE / Nasdaq`)** regular, extended, or weekend-closed session status before swaps.
- **1-Tap `Listen (ELI5)` Audio Briefing + `@floating-ui/react` Portal Tooltips + 5-Step `driver.js` Spotlight Tour:** Accessible plain-English help with zero crypto jargon.

![ClearGecko Hard Safety Gate Detecting LIBRA at 28/100 High Rug Risk](docs/screenshots/05-risk-warning-shield.png)

---

## Key Capabilities & Fintech Guardrails

### 1. Pre-Sign Swap Preview Modal, MEV Guard, Human Tx Decoder & Dual-Theme UI
- **Dual Light / Obsidian Dark Theme (`ThemeToggle` + Anti-FOUC):** 1-tap Light (Stripe/Wise daytime) and Obsidian Dark (`#0B0F17` / `#111827`, `WCAG 2.1 AA >= 4.5:1`) with synchronous pre-hydration `<script>`, chart/popover/tour dark parity, theme-aware Safety Receipt PNGs, and a strict `#FFFFFF` QR quiet zone in all modes (`INV-12`).
- **Swap Safely (`SwapPreviewModal` + `TwoSidedSwapForm`):** Supports both **Two-Sided Pre-Swap Route Cost** (choose any `From` & `To` mint, inspect both security verdicts with hard blocks on unsafe tokens, compute exact local currency cost from live CoinGecko FX + Jupiter v1, and inspect offline decoded instructions via `tx-decoder.ts` (`0 SetAuthority · 0 Approve · 0 Hidden MintTo/NonceAuth`) bounded `<= 6s`) and `$25–$250` round-trip check, plus live `Export JSON Audit Receipt` (with Solana Slot, `hardCaps`, and CoinGecko/RPC/Jupiter provenance).
- **Zero-Login Personal Watchlist Drift Monitor (`WatchlistBar` + `/api/watchlist/drift`):** Persists initial `savedScore` / `savedPriceUsd` / `savedLiquidityUsd` baselines locally and compares against live CoinGecko + Solana telemetry via `Check Drift` or `Auto 30s` polling, highlighting `Δ Score · Liq % · Px %` without mutating baselines.
- **Global Quick-Jump (`Ctrl+K` / `/`) & `30D What-If` (`$100 -> $X`):** Keyboard-first command palette across all 4 tabs, preset tickers, pasted mints, and wallets (`ArrowUp`/`ArrowDown`/`Enter`/`Esc`), dynamic `1200×630` OpenGraph cards, and PWA Manifest (`/manifest.webmanifest`).
- **30-Day Holder Momentum & Verify Live Sources:** Honest-scale 30-day holder trend plus HTTP `200 OK` & ms-latency receipts with Solscan/GeckoTerminal verification links.

![ClearGecko v9.1 Obsidian Dark Theme Desktop Shield Check](docs/screenshots/08-dark-mode-shield.png)

### 2. Wallet Paper Value vs Instant Cash-Out, Empty-ATA Rent Reclaim & Anti-Spoof Quarantine (`My Wallet`)
Switch across **4 live Solana wallet presets** — **Clean Retail Wallet** (`vines1vzr...`), **Rug Haircut Test** (`2bFsDxjv...`, exposing an `-83%+` exit liquidity trap), **Trader Wallet ($5.0M PnL)** (`AW4jYyLF...`), and **Spoof $171M ETH** (`JUP6LkbZ...`) — or connect Phantom/Solflare:
- **Reclaim Idle SOL Rent (0% Fee · Empty Accounts Only):** Scans strictly zero-balance SPL / Token-2022 ATAs and builds an RPC-simulated `CloseAccount`-only unsigned transaction (`POST /api/wallet/reclaim`, zero `Burn` instructions) so users recover locked `~0.00204 SOL` / account safely.
- **Anti-Spoof Phantom Airdrop Quarantine (`classifyPhantomSpoofAirdrop` + Canonical Spoof Wash-Pool Defense):** Automatically catches unsellable canonical ticker spoofs and fake phantom airdrops (such as the `$171.06M` fake un-sellable `ETH` token inflating `JUP6LkbZ...` despite fake wash-LP reserve), quarantining `$171.06M` of phantom valuation into an expandable drawer so active net worth (`~$3.90K` real cash-out) and Wallet Hygiene Score stay uncorrupted while real listed rugs (`LIBRA`) retain full `-83%+` liquidity haircuts.
- Syncs native SOL to live CoinGecko `/simple/price` spot so **True Jupiter Cash-Out never exceeds Paper Value**, separating live quote feed variance from real DEX liquidity haircuts.
- Surfaces CoinGecko **Historical Realized & Unrealized DEX PnL**, Top Realized Movers, and per-holding liquidity/risk warnings formatted **100% consistently in selected fiat currency (`USD`, `VND`, `EUR`, `GBP`, `CAD`, `AUD`, `PHP`, `JPY`, `SGD`)**, with inline historical scope explanation and spoof-dust detection.

![My Wallet Safety Digest in VND with Realized PnL and Liquidity Haircut](docs/screenshots/03-wallet-safety-digest.png)

### 3. Guarded Multi-Currency Solana Pay QR (`Pay With Any Token`)
Price invoices in **9 fiat currencies** (`USD`, `VND`, `EUR`, `GBP`, `CAD`, `AUD`, `PHP`, `JPY`, `SGD`) with custom notes and pay in `USDC`, `SOL`, `BONK`, `JUP`, `NVDAx`, or any custom mint:
- **Zero Silent Redirects & Program/Poisoning Block (`INV-06` + `INV-12` + `v9.1`):** Validates Base58 recipient addresses cleanly (`400` on invalid input), hard-blocks Solana Program / System (`1111...1111`), Sysvar, Burn (`1nc1nerator...`), Token Mint & live RPC `executable === true` accounts (`"Address Safety Block"`), AND warns on lookalike prefix+suffix vanity poisoning with middle-character highlighting before payment.
- **Hard Rug & Settlement Block (`INV-07` + `INV-11`):** Refuses QR emission (`safetyBlocked: true`) for un-settleable, frozen, `pausable`, `permanentDelegate`, `transferHook`, spoofed, or `>90%`-concentrated tokens, showing a calm 3-step Stripe recovery box + white QR quiet zone in Dark Mode.

---

## How CoinGecko API is Used

All CoinGecko Analyst API requests execute **exclusively on the server** (`src/adapters/coingecko/`) using `COINGECKO_API_KEY` (`x-cg-pro-api-key` against `https://pro-api.coingecko.com/api/v3`), backed by a pluggable `CacheStore` (`src/infra/cache.ts`: Bounded LRU + singleflight coalescing + `15m` stale-on-error fallback + optional Upstash Redis). **Zero API keys or upstream secrets are exposed to the client.**

> **CoinGecko Attribution & Independence Notice:** Data provided by CoinGecko ([Data powered by CoinGecko API](https://www.coingecko.com/en/api) · [On-chain DEX data by GeckoTerminal](https://www.geckoterminal.com)). CoinGecko provides live market, onchain token, holder, and wallet data; all 0–100 Shield Scores, wallet hygiene ratings, and hard safety gates are computed independently by ClearGecko.

| Feature | CoinGecko Analyst Endpoint Used | Purpose |
|---|---|---|
| **Token Overview** | `GET /onchain/networks/solana/tokens/{mint}?include=top_pools` | Live USD price, FDV, market cap, liquidity reserve, 24h volume |
| **Security & Socials** | `GET /onchain/networks/solana/tokens/{mint}/info` | Websites, X/Twitter, Telegram, GT score, categories (Tokenized Stocks), holder count, honeypot flags |
| **30D Holder Momentum** | `GET /onchain/networks/solana/tokens/{mint}/holders_chart?days=30` | 30-day holder count trajectory & peak/low tracking |
| **Wallet Portfolio Balances** | `GET /onchain/wallets/{address}/balances?networks=solana` | Multi-asset SPL/Token-2022 wallet balances & valuation |
| **Wallet Historical PnL** | `GET /onchain/wallets/{address}/pnl?networks=solana` | Historical realized & unrealized DEX PnL, traded token count, top movers |
| **Global Market Context** | `GET /coins/{coingecko_coin_id}` | Market Cap Rank, All-Time High & % from ATH, 7D/30D trend, sentiment |
| **Whale Concentration** | `GET /onchain/networks/solana/tokens/{mint}/top_holders` | Top 10 holder wallet addresses & concentration checks |
| **Pool Depth & Age** | `GET /onchain/networks/solana/tokens/{mint}/pools?sort=h24_volume_usd_liquidity_desc` | Liquidity across Orca, Raydium, Meteora, PumpSwap + pool age |
| **Buy/Sell Pressure** | `GET /onchain/networks/solana/tokens/{mint}/trades` | Last 300 live DEX trades (buy/sell count & volume flow) |
| **Multi-Timeframe OHLCV** | `GET /onchain/networks/solana/pools/{pool}/ohlcv/{minute\|hour\|day}` | Interactive `24H (15m)`, `48H (1H)`, and `30D (1D)` price & volume charts |
| **Analyst Megafilter Radar** | `GET /onchain/pools/megafilter?networks=solana&min_reserve_in_usd=250000...` | Exclusive Analyst endpoint powering the *Deep Liquidity* discovery tab |
| **Trending, New & RWA Search** | `GET /onchain/networks/solana/trending_pools`, `/new_pools`, `/onchain/search/pools` | Live discovery & search across pools and Tokenized Stocks (`xStocks`) |
| **Spot Sync & Multi-Fiat FX** | `GET /simple/price`, `/onchain/simple/networks/solana/token_price/{mints}` | Live SOL reference sync & 9-currency FX (`USD`, `VND`, `EUR`, `GBP`, `CAD`, `AUD`, `PHP`, `JPY`, `SGD`) |

---

## How Solana is Used

1. **Solana Mainnet RPC (`src/adapters/solana/` & `src/services/`):**
   - `getAccountInfo` (`jsonParsed`) verifies onchain **`mintAuthority`**, **`freezeAuthority`**, supply, decimals, and full **Token-2022 extensions** (`transferFeeConfig` BPS, `permanentDelegate`, `transferHook`, `mintCloseAuthority`, `defaultAccountState`, `nonTransferable`).
   - `getBalance` + `getTokenAccountsByOwner` scans SPL / Token-2022 accounts AND strictly zero-balance (`0` balance) ATAs for safe `CloseAccount` rent reclaim (`src/services/rent-reclaim.service.ts`), plus live `simulateTransaction` pre-flight verification (`src/services/tx-preflight.service.ts`).
2. **Jupiter Swap & Quote API v1 (`src/adapters/jupiter/`):**
   - Simulates `$50 / $250 / $1,000` slippage AND executes live **Buy (`USDC → Token`) + Sell (`Token → USDC`) round-trip exit checks** via `https://lite-api.jup.ag/swap/v1/quote`.
   - Values top wallet holdings via live sell quotes (`Token → USDC`) to calculate true **Instant Cash-Out** vs CoinGecko paper value.
   - Verifies USDC settlement liquidity for Solana Pay QR AND builds unsigned Solana `swapTransaction` payloads (`https://lite-api.jup.ag/swap/v1/swap`) with route, worst-case min receive, and network fee metadata.
3. **Solana Actions & Blinks v2 (`src/app/actions.json/route.ts`, `src/app/.well-known/actions.json/route.ts`, `src/app/api/actions/shield/[mint]/route.ts`):**
   - Serves `/actions.json`, `/.well-known/actions.json`, and `GET / POST / OPTIONS /api/actions/shield/[mint]` with CORS + `X-Action-Version: 2.1.3` + `X-Blockchain-Ids: solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`, using the exact same Shield & authority state as the Web UI.
   - Blocks `HIGH RUG RISK` swaps (`403`) unless explicitly overridden (`?confirmRisk=true`).
4. **Guarded Solana Pay & Wallet Connect (`src/features/pay/PayView.tsx`, `src/hooks/useWalletSession.ts`):**
   - Generates guarded `solana:` Pay URIs & QRs after passing settlement, typo, and creator safety checks + Phantom/Solflare wallet integration.

---

## Security & Reliability Hardening

- **HTTP Security Headers (`next.config.ts`):** Disables `X-Powered-By`, sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `X-Frame-Options: DENY` on app pages while keeping `/actions.json` & `/api/actions/*` CORS-open.
- **API Input Validation, Telemetry & Error Hygiene (`src/infra/security.ts`, `src/infra/telemetry.ts`):** Validates Solana Base58 mints/wallets, strict currency/timeframe/amount allowlists, bounded rate limits, stale-cache fallback, and URL/secret scrubbing across APIs and structured JSON logs.
- **Fund Safety Guarantees:** Zero silent fallback on recipient typos (`400`), hard Solana Pay QR blocks on unsafe tokens, and explicit `$0.00` fee / read-only posture.

---

## Setup & Running Locally

### Prerequisites
- Node.js `>= 20` (tested on `v26.2.0`) and `npm`
- A CoinGecko API key (Analyst / Pro / Demo tier)

### 1. Install & Configure Environment
```bash
git clone https://github.com/SQKhanh/st-cleargecko.git
cd st-cleargecko
npm install
cp .env.example .env.local
```

Edit `.env.local` (never commit `.env.local` to git):
```env
COINGECKO_API_KEY=your_coingecko_key_here
COINGECKO_API_TIER=pro
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
NEXT_PUBLIC_APP_URL=http://localhost:3001
```

### 2. Run Development Server (Port `3001`)
```bash
npm run dev
# Bind local preview at http://127.0.0.1:3001
```

### 3. Run Architecture Gate, Automated Tests & Production Build
```bash
# Architecture Harness Gate (ESLint max-lines <= 300 globally, dependency-cruiser, TypeScript, Vitest unit/route suite)
npm run check:arch

# Next.js Production build
npm run build

# Start production server on port 3001 and verify live SSR/API/Deep-Health/Preflight/OpenGraph checks
npm run start
# In a second terminal:
npm run test:live
```

---

## Project Structure (Clean Layered Architecture · `<= 300` LOC / File)

```text
src/
├── domain/                         # Pure TypeScript business rules (0 React/Next/network deps)
│   ├── constants.ts                # Mint allowlists (REGULATED_ASSETS_BY_MINT), presets & sample wallets
│   ├── types/{security,token,wallet}.ts # Shared domain TypeScript interfaces & DTOs
│   ├── format/{fiat,audit-receipt}.ts   # 9-currency localization & JSON audit receipt builder
│   ├── navigation/{deep-link,quick-jump}.ts # Deep-link codecs & Ctrl+K / / quick-jump resolver
│   ├── scoring/*                   # 6-pillar scoring, Token-2022 risk checks, caps & spoof quarantine
│   ├── pay/{pay-policy,two-sided-quote}.ts # Solana Pay gates & two-sided pre-swap cost/safety math
│   ├── watchlist/watchlist.ts      # Personal watchlist snapshot baselines & drift delta math
│   └── wallet/{wallet-policy,weekly-digest}.ts # Cash-out normalization, ATA rent & tax CSV digest
├── infra/                          # Cross-cutting runtime infrastructure
│   ├── cache.ts                    # Pluggable CacheStore (Bounded LRU + Singleflight + Upstash Redis)
│   ├── security.ts                 # Bounded rate limiter & URL/key-scrubbed error hygiene
│   └── telemetry.ts                # Secret-scrubbed structured JSON request telemetry
├── adapters/                       # External data gateways (CoinGecko Analyst, Solana RPC, Jupiter v1)
├── services/                       # Use-case orchestration (Shield, Wallet Audit, Pay Quote, Preflight, Rent Reclaim)
├── app/                            # Next.js App Router SSR pages, metadata, OpenGraph & /api/* routes
│   ├── api/health/route.ts         # Shallow uptime + ?mode=deep CoinGecko/Solana/Jupiter probes (v13.2.0)
│   ├── api/swap/two-sided/route.ts # Two-sided pre-swap cost, safety gate & read-only tx decoder
│   ├── api/watchlist/drift/route.ts # Batch Watchlist safety/price/liquidity drift endpoint
│   ├── api/pay/verify/route.ts     # Live Solana Pay on-chain reference confirmation
│   ├── api/preflight/route.ts      # Live Solana RPC simulateTransaction pre-flight verification
│   ├── api/prices/route.ts         # Batch Watchlist live price refresh endpoint
│   ├── api/wallet/reclaim/route.ts # Safe empty-ATA CloseAccount-only transaction builder
│   └── ...
├── features/                       # Cohesive UI modules (<= 300 LOC/file)
│   ├── shell/                      # AppHeader, TokenSearchBar, WatchlistBar (Drift), ShellMainSections, AppFooter
│   ├── shield/                     # VerdictHeroCard, SafeExecutionPanel (JSON Export), TwoSidedSwapForm, SwapPreviewModal, PillarsBreakdown, DeepMarketExplorer
│   ├── pay/                        # PayView, PaySplitSelector, PayVerifyStatusBox & PayInvoiceCard
│   └── wallet/                     # WalletSearchHeader, WalletDigestAndPnl, WalletTaxSummaryCard, QuarantineAndRentPanel, HoldingsTable
├── components/                     # Shared pure UI primitives & charts (QuickJumpModal, ExplainTip, PriceChart, HolderTrendCard, ComparePanel)
└── hooks/                          # Client hooks (useClipboardFeedback, useWalletSession, useWatchlistState, useClearGeckoPreferences)
```
