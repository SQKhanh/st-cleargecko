# ClearGecko v4.0 — Know Before You Swap on Solana

> **Live Demo:** https://st-cleargecko.vercel.app  
> **Built from scratch (December 2026)** for **Long Tail: Consumer Apps with CoinGecko Data**  
> *Instant 5-Second Paper Value vs Real Cash-Out Verdict, 30-Day Holder Momentum, Wallet Realized & Unrealized PnL + Exit Haircut Audit, 1-Tap ELI5 Audio Briefing, Pre-Sign Swap Preview Modal, Spoof & Tokenized Stock Protection, 5-Step Spotlight Tour, Multi-Currency Solana Pay QR & Live Solana Blinks.*

![ClearGecko v4.0 Desktop Shield Check](docs/screenshots/01-shield-check-desktop.png)

---

## Why ClearGecko?

Crypto beginners lose money every day to tokens with active freeze/mint authorities, Unicode lookalike ticker spoofs (e.g. fake `USDT` using Cyrillic homoglyphs), thin liquidity pools, or inflated "paper balances" that cannot actually be sold on a DEX.

**ClearGecko v4.0** answers **"Is this safe to buy — and how much cash do I actually get back if I sell right now?"** in **under 2 seconds**, designed so someone completely new to crypto can use it without help:

- **5-Second "Paper Value vs Real Cash-Out" Reality Check:** Shows both the CoinGecko price/portfolio valuation **and** the live Jupiter instant cash-out exit amount right in the Verdict panel (`$250 Instant Cash-Out`) and across top wallet holdings.
- **1-Tap "Explain Like I'm 5" Audio Briefing (`window.speechSynthesis`) + `@floating-ui/react` Portal Tooltips + 5-Step Spotlight Tour (`driver.js`):** New users can listen to the plain-English summary with one click, follow a skippable 20-second interactive spotlight tour (with auto-scroll & `Esc` dismiss), or hover/tap `?` glossary badges across 14 crypto concepts.
- **`SAFE TO SWAP` (75–100)** · **`PROCEED WITH CAUTION` (45–74)** · **`HIGH RUG RISK` (0–44)** — backed by **3 plain-English sentences**, a transparent **`/methodology`** page, and an in-app **Verify Live Sources** provenance toggle.
- **Zero-wait experience:** Opens directly onto live **BONK** analysis (`~1.4s` SSR) with **6 one-click presets** spanning memes (`BONK`, `WIF`), DeFi (`JUP`), **Tokenized Stocks / RWA (`NVDAx`)**, live trending pools, and freshly launched rug-test pools.

---

## Key v4.0 Features & Screenshots

### 1. Pre-Swap Rug Shield, 30-Day Holder Momentum & Pre-Sign Swap Preview
- **6 Transparent Safety Pillars** (`src/lib/shield-score.ts`) + **Unicode Homoglyph Spoof Detection** + **Verified Tokenized Stock / RWA recognition** (`NVDAx`, `TSLAx`, `SPYx`).
- **CoinGecko Global Market Profile & 30-Day Holder Momentum:** Displays Market Cap Rank, ATH distance, 7D change, Community Bullish %, and a 30-day holder growth curve (`/holders_chart`).
- **Pre-Sign Plain-English Swap Preview (`SwapPreviewModal`):** Replaces blind DEX links with a plain-English execution receipt (`You Pay $50–$250 USDC` → `Estimated Receive` → `Instant Cash-Out Back` → `Best DEX Route` → `Build Blink Swap Tx` or `Open on Jupiter`), and locks high-risk swaps behind an explicit risk checkbox.

![ClearGecko High Rug Risk Detection](docs/screenshots/05-risk-warning-shield.png)

### 2. Wallet Paper Value vs Instant Cash-Out & CoinGecko Wallet PnL (`My Wallet`)
Connect Phantom/Solflare or toggle between **Clean Retail Wallet** (`vines1vzr...`) and **Trader Wallet ($5.0M PnL)** (`AW4jYyLF...`) to inspect:
- **Paper Value vs True Instant Cash-Out:** Audits holdings with CoinGecko's Wallet Balances API + live Jupiter sell quotes to reveal any liquidity haircut before you count on paper gains.
- **Realized & Unrealized DEX PnL (`CoinGecko Wallet PnL`):** Surfaces historical realized profit/loss, unrealized PnL, total tokens traded, and top realized token movers.
- **Portfolio Safety Allocation & Dust Hygiene:** Separates verified holdings from harmless `<$0.05` spam airdrop dust with a 1-click dust filter, ELI5 audio readout, and copyable Weekly Digest.

![My Wallet Safety Digest with PnL and Cash-Out](docs/screenshots/03-wallet-safety-digest.png)

### 3. Interactive Buy→Exit Round-Trip Simulator, Multi-Timeframe Chart, Compare & Solana Pay QR
- **Interactive Price + Volume Chart (`24H` / `48H` / `30D`)** + **Side-by-Side Token Battle (`Compare vs...`)** + **1-Click Shareable Shield Card PNG**.
- **Pay With Any Token:** Price invoices in **7 local currencies (`USD`, `VND`, `EUR`, `GBP`, `CAD`, `AUD`, `PHP`)** with custom memo notes, verify live Jupiter settlement liquidity, and generate a scannable **Solana Pay QR**.

![Pay With Any Token Solana Pay QR](docs/screenshots/02-pay-with-any-token.png)

---

## How CoinGecko API is Used

All CoinGecko Analyst API requests execute **exclusively on the server** (`src/lib/coingecko.ts`) using `COINGECKO_API_KEY` (`x-cg-pro-api-key` against `https://pro-api.coingecko.com/api/v3`), backed by a `30–300s` in-memory TTL cache and in-flight deduplication (`src/lib/cache.ts`). **Zero API keys are exposed to the client.**

> **Attribution & Independent Scoring Notice:** [Data powered by CoinGecko API](https://www.coingecko.com/en/api) · [On-chain DEX data by GeckoTerminal](https://www.geckoterminal.com). CoinGecko provides live market, onchain token, holder, and wallet data; all 0–100 Shield Scores, wallet hygiene ratings, and verdicts are computed independently by ClearGecko.

| Feature | CoinGecko Analyst Endpoint Used | Purpose |
|---|---|---|
| **Token Overview** | `GET /onchain/networks/solana/tokens/{mint}?include=top_pools` | Live USD price, FDV, market cap, total liquidity reserve, 24h volume |
| **Security & Socials** | `GET /onchain/networks/solana/tokens/{mint}/info` | Websites, X/Twitter, Telegram, GT score, categories (Tokenized Stocks), holder count, dev %, honeypot flags |
| **30D Holder Momentum** | `GET /onchain/networks/solana/tokens/{mint}/holders_chart?days=30` | 30-day holder count trajectory & wallet growth delta card (`HolderTrendCard`) |
| **Wallet Portfolio Balances** | `GET /onchain/wallets/{address}/balances?networks=solana` | Instant multi-asset wallet balances & USD paper valuation (`My Wallet`) |
| **Wallet Historical PnL** | `GET /onchain/wallets/{address}/pnl?networks=solana` | Historical realized & unrealized DEX PnL, traded token count, and per-token movers |
| **Global Market Context** | `GET /coins/{coingecko_coin_id}` | Global Market Cap Rank, All-Time High & % from ATH, 7D/30D momentum, community bullish sentiment |
| **Whale Concentration** | `GET /onchain/networks/solana/tokens/{mint}/top_holders` | Top 10 holder wallet addresses & percentage shares |
| **Pool Depth & Age** | `GET /onchain/networks/solana/tokens/{mint}/pools?sort=h24_volume_usd_liquidity_desc` | Liquidity across Orca, Raydium, Meteora, PumpSwap + pool creation age |
| **Buy/Sell Pressure** | `GET /onchain/networks/solana/tokens/{mint}/trades` | Last 300 live DEX trades (buy/sell ratio, volume flow, largest single sell) |
| **Multi-Timeframe OHLCV** | `GET /onchain/networks/solana/pools/{pool}/ohlcv/{minute\|hour\|day}` | Interactive `24H (15m)`, `48H (1H)`, and `30D (1D)` price & volume charts |
| **Analyst Megafilter Radar** | `GET /onchain/pools/megafilter?networks=solana&min_reserve_in_usd=250000...` | Exclusive Analyst endpoint powering the *Deep Liquidity* Market Radar tab (with spoof-ticker filtering) |
| **Trending, New & RWA Radar** | `GET /onchain/networks/solana/trending_pools`, `/new_pools`, `/onchain/search/pools?query=xStock` | Live Trending, Fresh Launches, Tokenized Stocks (`xStocks`), and autocomplete search |
| **Fallback Pricing & FX** | `GET /onchain/simple/networks/solana/token_price/{mints}` & `/simple/price` | Fallback token valuation + real-time FX across `USD`, `VND`, `EUR`, `GBP`, `CAD`, `AUD`, `PHP` |

---

## How Solana is Used

1. **Solana Mainnet RPC (`src/lib/solana.ts`):**
   - `getAccountInfo` (`encoding: "jsonParsed"`) verifies onchain **`mintAuthority`**, **`freezeAuthority`**, supply, decimals, and **Token-2022 extensions** (`transferFeeConfig`, `permanentDelegate`, `transferHook`).
   - `getBalance` + `getTokenAccountsByOwner` scans **both** standard SPL (`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`) and Token-2022 (`TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb`) accounts.
2. **Jupiter Quote, Round-Trip Exit Simulator & Swap Transaction API (`src/lib/jupiter.ts`):**
   - Simulates real swap slippage (`$50 / $250 / $1,000`) AND executes live **Buy (`USDC → Token`) + Immediate Sell (`Token → USDC`) round-trip checks** via `https://lite-api.jup.ag/swap/v1/quote`.
   - Values top wallet holdings via live sell quotes (`Token → USDC`) to calculate true **Instant Cash-Out** vs CoinGecko paper value.
   - Verifies USDC settlement liquidity before generating Solana Pay QR invoices and builds serialized Solana `swapTransaction` payloads via `https://lite-api.jup.ag/swap/v1/swap` for both `SwapPreviewModal` and Solana Blinks.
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
# Unit tests (16 tests: scoring, spoof detector, RWA stocks, signed compact USD, multi-currency math, Solana Actions v2)
npm test

# ESLint + TypeScript + Production build
npm run lint
npm run build

# Start production server on port 3001 and verify all 18 live API & SSR checks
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
│   ├── methodology/page.tsx                 # Transparent scoring, PnL & attribution page
│   ├── shield/[mint]/page.tsx               # Shareable token Shield route
│   ├── api/
│   │   ├── actions/shield/[mint]/route.ts   # Solana Blink GET/POST/OPTIONS handler
│   │   ├── chart/route.ts                   # Multi-timeframe 24h/48h/30d OHLCV proxy
│   │   ├── discover/route.ts                # Trending, Megafilter, RWA & New Pools
│   │   ├── health/route.ts                  # Runtime environment health check
│   │   ├── pay/quote/route.ts               # Multi-currency Solana Pay QR builder
│   │   ├── search/route.ts                  # CoinGecko Solana token search
│   │   ├── shield/[mint]/route.ts           # Full 6-pillar Shield Report + 30D holders
│   │   ├── simulate/route.ts                # Live Jupiter Buy->Exit round-trip API
│   │   └── wallet/[address]/route.ts        # Wallet Balances, PnL & Jupiter Cash-Out API
│   ├── layout.tsx
│   └── page.tsx                             # SSR-hydrated consumer dashboard
├── components/
│   ├── ComparePanel.tsx                     # Side-by-side 2-token comparison view
│   ├── ExplainTip.tsx                       # Floating UI Portal crypto glossary tooltips
│   ├── GeckoShieldApp.tsx                   # Main ClearGecko nav, search, presets & router
│   ├── HolderTrendCard.tsx                  # 30-day holder momentum SVG sparkline card
│   ├── OnboardingTour.tsx                   # Skippable 5-step driver.js spotlight tour
│   ├── PayView.tsx                          # Multi-currency Solana Pay checkout
│   ├── PriceChart.tsx                       # Interactive 24H/48H/30D SVG + Volume chart
│   ├── ShieldView.tsx                       # Verdict banner, 6 pillars, Blink tester & Radar
│   ├── SpeechBriefButton.tsx                # 1-tap ELI5 Web Speech audio summary button
│   ├── SwapPreviewModal.tsx                 # Pre-sign plain-English Jupiter receipt modal
│   ├── TokenAvatar.tsx                      # Safe token logo with monogram underlay
│   ├── TradeSimulator.tsx                   # Interactive Buy->Exit Jupiter simulator
│   └── WalletView.tsx                       # Paper vs Cash-Out, Wallet PnL & Dust UI
└── lib/
    ├── cache.ts                             # TTL cache + request deduplication
    ├── coingecko.ts                         # Server-only CoinGecko Analyst API client
    ├── constants.ts                         # Mints, stablecoin & RWA config, sample wallets
    ├── jupiter.ts                           # Jupiter v1 Quote, Round-Trip & Swap Tx
    ├── share-card.ts                        # Client HTML5 Canvas PNG Shield Card
    ├── shield-score.ts                      # 6-pillar risk, spoof guard & formatting
    ├── shield-service.ts                    # Orchestration for Shield, Wallet & Pay
    ├── solana-actions.ts                    # Solana Actions v2 JSON & CORS helpers
    ├── solana.ts                            # Solana Mainnet RPC client
    └── types.ts                             # Shared TypeScript contracts
```
