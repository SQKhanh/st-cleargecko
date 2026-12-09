# ClearGecko v3.0 — Know Before You Swap on Solana

> **Live Demo:** https://st-cleargecko.vercel.app  
> **Built from scratch (December 2026)** for **Long Tail: Consumer Apps with CoinGecko Data**  
> *Instant Pre-Swap Rug Check, Interactive 5-Step Spotlight Tour & Floating UI Plain-English Tooltips, Live Buy→Exit Round-Trip Simulator, Spoof & Tokenized Stock Protection, Multi-Currency Solana Pay QR & 1-Tap Solana Blinks.*

![ClearGecko Desktop Shield Check](docs/screenshots/01-shield-check-desktop.png)

---

## Why ClearGecko?

Crypto beginners lose money every day to tokens with active freeze/mint authorities, Unicode lookalike ticker spoofs (e.g. fake `USDT` using Cyrillic homoglyphs), thin liquidity pools, or asymmetric exit traps — because raw block explorers and 10-tab trading terminals are intimidating.

**ClearGecko** answers **"Is this safe to buy — and can I actually sell it?"** in **under 2 seconds**, built so someone completely new to crypto can use it without help:

- **5-Step Spotlight Guided Tour (`driver.js`) + `@floating-ui/react` Portal Tooltips:** New users can click *20s Guided Tour* (skippable, Esc-dismissible, resets cleanly to Step 1 via `Guide`, scrolls smoothly across Shield, Pay, and Wallet) and hover/tap/Tab `?` glossary badges with collision-aware `flip`/`shift`/`arrow` positioning and 2-layer *"What it means + Watch for"* explanations across 14 crypto concepts.
- **`SAFE TO SWAP` (75–100)** · **`PROCEED WITH CAUTION` (45–74)** · **`HIGH RUG RISK` (0–44)** — backed by **3 plain-English sentences** and a public **`/methodology`** transparency page + in-app **Verify Live Sources** inspector.
- **Zero-wait 5-second experience:** Opens directly onto live **BONK** analysis with **6 one-click presets** spanning memes (`BONK`, `WIF`), DeFi (`JUP`), **Tokenized Stocks / RWA (`NVDAx`)**, live trending pools, and freshly launched rug-test pools.

---

## Key v3.0 Features & Screenshots

### 1. Pre-Swap Rug Shield, Spotlight Onboarding & Floating UI Plain-English Tooltips
- Inspects every Solana token across **6 transparent pillars** (`src/lib/shield-score.ts`) plus **Unicode Homoglyph Spoof Detection** and **Verified Tokenized Stock / RWA classification** (`NVDAx`, `TSLAx`, `SPYx`).
- Displays **CoinGecko Global Market Profile** (Rank, ATH distance, 7D change, Community Bullish %).
- Automatically locks the swap action behind an explicit risk acknowledgement checkbox on `HIGH RUG RISK` tokens.

<p align="center">
  <img src="docs/screenshots/01-shield-check-desktop.png" alt="ClearGecko Safe Verdict (BONK)" width="42%" />
  <img src="docs/screenshots/05-risk-warning-shield.png" alt="ClearGecko High Rug Risk Detection" width="42%" />
  <img src="docs/screenshots/04-shield-check-mobile.png" alt="ClearGecko Mobile Responsive View" width="14%" />
</p>

<p align="center">
  <img src="docs/screenshots/07-v3-spotlight-tour.png" alt="ClearGecko 5-Step Spotlight Guided Tour" width="48%" />
  <img src="docs/screenshots/08-v3-floating-tooltip.png" alt="ClearGecko Floating UI Plain-English Tooltip" width="48%" />
</p>

### 2. Interactive Buy→Exit Round-Trip Simulator, Multi-Timeframe Chart & Side-by-Side Compare
- **Interactive Price + Volume Chart:** Toggle live CoinGecko OHLCV across **`24H (15m)`**, **`48H (1H)`**, and **`30D (Daily)`** with hover crosshair price & volume inspection.
- **Live Jupiter Buy→Exit Round-Trip Simulator:** Slide from `$25` to `$5,000` to simulate buying with USDC **and immediately exiting back to USDC** via Jupiter v1 — catching hidden sell traps or thin exit liquidity before you trade.
- **Side-by-Side Token Battle (`Compare vs...`):** Compare any two tokens across Shield Score, pool liquidity, round-trip exit spread, whale concentration, and creator locks.
- **1-Click Shareable Shield Card (PNG) & Live Blink JSON Inspector:** Download a `1200×630` PNG report card for Telegram/X or test the live Solana Actions v2 payload in-page.

![Side-by-Side Compare and Simulator](docs/screenshots/06-compare-and-simulator.png)

### 3. Pay With Any Token (Multi-Currency Solana Pay QR + Invoice Note)
Merchants and friends price invoices in **7 local currencies (`USD`, `VND`, `EUR`, `GBP`, `CAD`, `AUD`, `PHP`)** with optional invoice notes (e.g., `"Coffee & Matcha"`). Customers pay with `USDC`, `SOL`, `BONK`, `JUP`, `NVDAx`, or any custom SPL mint — ClearGecko converts via live CoinGecko FX, checks settlement liquidity on Jupiter, and generates a scannable **Solana Pay QR**.

![Pay With Any Token Solana Pay QR](docs/screenshots/02-pay-with-any-token.png)

### 4. Plain-English Weekly Wallet Digest & Portfolio Safety Allocation
Connect Phantom/Solflare or paste any Solana wallet to audit SOL, SPL, and Token-2022 balances, view your **Portfolio Safety Allocation** bar (`% Verified Safe` vs `Caution` vs `Unverified Dust`), and copy a **Weekly Wallet Digest** in local fiat currency.

![My Wallet Safety Digest](docs/screenshots/03-wallet-safety-digest.png)

---

## How CoinGecko API is Used

All CoinGecko Analyst API requests execute **exclusively on the server** (`src/lib/coingecko.ts`) using `COINGECKO_API_KEY` (`x-cg-pro-api-key` against `https://pro-api.coingecko.com/api/v3`), backed by a `30–300s` in-memory TTL cache and in-flight deduplication (`src/lib/cache.ts`). **Zero API keys are exposed to the client.**

| Feature | CoinGecko Analyst Endpoint Used | Purpose |
|---|---|---|
| **Token Overview** | `GET /onchain/networks/solana/tokens/{mint}?include=top_pools` | Live USD price, FDV, market cap, total liquidity reserve, 24h volume |
| **Security & Socials** | `GET /onchain/networks/solana/tokens/{mint}/info` | Websites, X/Twitter, Telegram, GT score, categories (Tokenized Stocks), holder stats, dev %, NSFW/honeypot flags |
| **Global Market Context** | `GET /coins/{coingecko_coin_id}` | Global Market Cap Rank, All-Time High & % from ATH, 7D/30D momentum, community bullish sentiment |
| **Whale Concentration** | `GET /onchain/networks/solana/tokens/{mint}/top_holders` | Top 10 holder wallet addresses & percentage shares |
| **Pool Depth & Age** | `GET /onchain/networks/solana/tokens/{mint}/pools?sort=h24_volume_usd_liquidity_desc` | Liquidity across Orca, Raydium, Meteora, PumpSwap + pool creation age |
| **Buy/Sell Pressure** | `GET /onchain/networks/solana/tokens/{mint}/trades` | Last 300 live DEX trades (buy/sell ratio, volume flow, largest single sell) |
| **Multi-Timeframe OHLCV** | `GET /onchain/networks/solana/pools/{pool}/ohlcv/{minute\|hour\|day}` | Interactive `24H (15m)`, `48H (1H)`, and `30D (1D)` price & volume charts |
| **Analyst Megafilter Radar** | `GET /onchain/pools/megafilter?networks=solana&min_reserve_in_usd=250000...` | Exclusive Analyst endpoint powering the *Deep Liquidity* Market Radar tab (with spoof-ticker filtering) |
| **Trending, New & RWA Radar** | `GET /onchain/networks/solana/trending_pools`, `/new_pools`, `/onchain/search/pools?query=xStock` | Live Trending, Fresh Launches, Tokenized Stocks (`xStocks`), and autocomplete search |
| **Wallet Pricing & FX** | `GET /onchain/simple/networks/solana/token_price/{mints}` & `/simple/price` | Batch valuation of wallet tokens + real-time FX across `USD`, `VND`, `EUR`, `GBP`, `CAD`, `AUD`, `PHP` |

> **Attribution:** [Data powered by CoinGecko API](https://www.coingecko.com/en/api) · [On-chain DEX data by GeckoTerminal](https://www.geckoterminal.com)

---

## How Solana is Used

1. **Solana Mainnet RPC (`src/lib/solana.ts`):**
   - `getAccountInfo` (`encoding: "jsonParsed"`) verifies onchain **`mintAuthority`**, **`freezeAuthority`**, supply, decimals, and **Token-2022 extensions** (`transferFeeConfig`, `permanentDelegate`, `transferHook`).
   - `getBalance` + `getTokenAccountsByOwner` scans **both** standard SPL (`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`) and Token-2022 (`TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb`) balances.
2. **Jupiter Quote, Round-Trip Exit Simulator & Swap Transaction API (`src/lib/jupiter.ts`):**
   - Simulates real swap slippage (`$50 / $250 / $1,000`) AND executes live **Buy (`USDC → Token`) + Immediate Sell (`Token → USDC`) round-trip checks** via `https://lite-api.jup.ag/swap/v1/quote` to uncover exit traps.
   - Verifies USDC settlement liquidity before generating Solana Pay QR invoices.
   - Builds live serialized Solana `swapTransaction` payloads via `https://lite-api.jup.ag/swap/v1/swap` for Solana Actions/Blinks.
3. **Solana Actions & Blinks v2 (`src/app/actions.json/route.ts`, `src/app/api/actions/shield/[mint]/route.ts`):**
   - Serves `/actions.json` and `GET / POST / OPTIONS /api/actions/shield/[mint]` with CORS + `X-Action-Version: 2.1.3` + `X-Blockchain-Ids: solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`.
   - Enforces rug protection on Blinks: blocks `HIGH RUG RISK` swaps (`403`) unless explicitly overridden (`?confirmRisk=true`).
4. **Solana Pay & Wallet Connect (`src/components/PayView.tsx`, `src/components/GeckoShieldApp.tsx`):**
   - Generates standard `solana:<recipient>?amount=...&spl-token=...&message=...` QR codes + Phantom/Solflare browser wallet connect.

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
# Open http://localhost:3001
```

### 3. Run Automated Tests, Lint & Production Build
```bash
# Unit tests (14 tests: scoring, spoof detector, RWA stocks, multi-currency math, Solana Actions v2)
npm test

# ESLint + TypeScript + Production build
npm run lint
npm run build

# Start production server on port 3001 and verify all 16 live API & SSR checks
npm run start
# In a second terminal:
npm run test:live
```

---

## Project Structure

```text
src/
├── app/
│   ├── actions.json/route.ts                # Solana Actions v2 discovery rules
│   ├── methodology/page.tsx                 # Transparent scoring & zero-mock methodology
│   ├── shield/[mint]/page.tsx               # Shareable token Shield route
│   ├── api/
│   │   ├── actions/shield/[mint]/route.ts   # Solana Blink GET/POST/OPTIONS handler
│   │   ├── chart/route.ts                   # Multi-timeframe 24h/48h/30d OHLCV proxy
│   │   ├── discover/route.ts                # Trending, Megafilter, RWA & New Pools
│   │   ├── health/route.ts                  # Runtime environment health check
│   │   ├── pay/quote/route.ts               # Multi-currency Solana Pay QR builder
│   │   ├── search/route.ts                  # CoinGecko Solana token search
│   │   ├── shield/[mint]/route.ts           # Full 6-pillar Shield Report API
│   │   ├── simulate/route.ts                # Live Jupiter Buy->Exit round-trip API
│   │   └── wallet/[address]/route.ts        # Wallet SPL/Token-2022 safety digest
│   ├── layout.tsx
│   └── page.tsx                             # SSR-hydrated consumer dashboard
├── components/
│   ├── ComparePanel.tsx                     # Side-by-side 2-token comparison view
│   ├── ExplainTip.tsx                       # Plain-English beginner crypto glossary tooltips
│   ├── GeckoShieldApp.tsx                   # Main ClearGecko nav, search, presets & router
│   ├── OnboardingTour.tsx                   # Skippable 4-step beginner walkthrough
│   ├── PayView.tsx                          # Multi-currency Solana Pay checkout
│   ├── PriceChart.tsx                       # Interactive 24H/48H/30D SVG + Volume chart
│   ├── ShieldView.tsx                       # Verdict banner, 6 pillars, Blink tester & Radar
│   ├── TokenAvatar.tsx                      # Safe token logo with monogram underlay
│   ├── TradeSimulator.tsx                   # Interactive Buy->Exit Jupiter simulator
│   └── WalletView.tsx                       # Wallet allocation bar & digest UI
└── lib/
    ├── cache.ts                             # TTL cache + request deduplication
    ├── coingecko.ts                         # Server-only CoinGecko Analyst API client
    ├── constants.ts                         # Mints, stablecoin & RWA config, fiat FX
    ├── jupiter.ts                           # Jupiter v1 Quote, Round-Trip & Swap Tx
    ├── share-card.ts                        # Client HTML5 Canvas PNG Shield Card
    ├── shield-score.ts                      # 6-pillar risk, spoof guard & fiat helpers
    ├── shield-service.ts                    # Orchestration for Shield, Wallet & Pay
    ├── solana-actions.ts                    # Solana Actions v2 JSON & CORS helpers
    ├── solana.ts                            # Solana Mainnet RPC client
    └── types.ts                             # Shared TypeScript contracts
```
