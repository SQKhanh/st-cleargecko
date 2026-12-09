# ClearGecko v6.1 — Know Before You Swap on Solana

> **Live App:** https://st-cleargecko.vercel.app  
> **GitHub Repository:** https://github.com/SQKhanh/st-cleargecko  
> **Demo Video (<= 3 min):** *Link added at final submission* ([Script](DEMO_SCRIPT.md))  
> **Track:** **Long Tail: Consumer Apps with CoinGecko Data** (`$3,000 USDC` Track #1)  
> *Wise/Stripe-Grade Protection Layer for Solana: Instant Cash-Out Reality Check, Anti-Spoof $171M Phantom Airdrop Quarantine, Hard Safety Gates Blocking Dead/Un-Exitables, Tokenized Stock US Market Session Notice, 30-Day Holder Momentum, Dynamic Live OpenGraph Cards & Safety Receipt PNG, Personal Live-Price Watchlist, Wallet Realized/Unrealized PnL in Local Fiat (including `T ₫` Trillions), Pre-Sign Swap Tx Preview, and Guarded Solana Pay QR.*

![ClearGecko v6.1 Desktop Shield Check](docs/screenshots/01-shield-check-desktop.png)

---

## Why ClearGecko?

Existing Solana explorers and alerts overwhelm everyday users with raw jargon (*Alert Fatigue*) — yet still let fake lookalikes, un-sellable rugs, weekend tokenized-stock spread drift, or misdirected payment typos burn real funds.

**ClearGecko** answers **"Is this safe to buy — and how much real cash do I hold back if I exit right now?"** in **under 2 seconds**:

- **Wise-Style Pre-Swap Verdict + Hard Exit-Liquidity Gates:** Scores **0–100** (`SAFE TO SWAP` 75–100 · `PROCEED WITH CAUTION` 45–74 · `HIGH RUG RISK` 0–44) across 6 transparent pillars, while hard-capping un-exitable liquidity collapses (`<= 28/100`), extreme insider concentration (`top 10 > 90%`, `<= 30/100`), active freeze authorities (`<= 30/100`), honeypots (`<= 15/100`), and Unicode homoglyph ticker spoofs (`<= 20/100`).
- **Tokenized Stock Market Session Intelligence (`NVDAx`, `TSLAx`, `SPYx`):** Recognizes regulated RWA Token-2022 assets without false red flags AND displays real-time **US Eastern Time (`NYSE / Nasdaq`)** regular, extended, or weekend-closed session status before swaps.
- **1-Tap `Listen (ELI5)` Audio Briefing + `@floating-ui/react` Portal Tooltips + 5-Step `driver.js` Spotlight Tour:** Accessible plain-English help with zero crypto jargon.

![ClearGecko Hard Safety Gate Detecting LIBRA at 28/100 High Rug Risk](docs/screenshots/05-risk-warning-shield.png)

---

## Key Capabilities & Fintech Guardrails

### 1. Pre-Sign Swap Preview Modal, Dynamic OpenGraph & Safety Receipt PNG
- **Swap Safely (`SwapPreviewModal`):** Displays a read-only `$0.00` fee receipt (`You Pay` → `Estimated Receive` → `Instant Cash-Out Back` → `Best DEX Route`) and builds a verifiable unsigned Jupiter Solana transaction via `POST /api/actions/shield/[mint]` (supporting both connected wallets and dry-run preview inspection with route, worst-case min receive, and network fee).
- **Dynamic Live OpenGraph Previews (`/opengraph-image` & `/shield/[mint]/opengraph-image`) + `Save Receipt PNG`:** Server-rendered `1200×630` CoinGecko-backed preview cards for every shared `/shield/[mint]` link plus 1-tap Wise-style Safety Receipt PNG downloads (`$250 Cash-Out`, Mint/Freeze locks, Pool Liquidity, Top 10 Holders).
- **Zero-Login Personal Watchlist & PWA Manifest (`/manifest.webmanifest`):** 1-tap `Watch` / `Saved` pill persisting saved tokens locally in `localStorage` with live fiat price & 24h `%` change indicator across mobile & desktop without sign-in.
- **30-Day Holder Momentum (`HolderTrendCard`):** Plots 30-day wallet growth (`/holders_chart`) with honest Y-axis bounds and date lows/peaks.
- **Verify Live Sources:** Opens an HTTP & latency receipt (`200 OK`, `ms` timing, cache age, Solscan/GeckoTerminal verification links).

### 2. Wallet Paper Value vs Instant Cash-Out, Anti-Spoof Quarantine & Historical PnL (`My Wallet`)
Switch across **4 live Solana wallet presets** — **Clean Retail Wallet** (`vines1vzr...`), **Rug Haircut Test** (`2bFsDxjv...`, exposing an `-83%+` exit liquidity trap), **Trader Wallet ($5.0M PnL)** (`AW4jYyLF...`), and **Spoof $171M ETH** (`JUP6LkbZ...`) — or connect Phantom/Solflare:
- **Anti-Spoof Phantom Airdrop Quarantine (`classifyPhantomSpoofAirdrop` + Canonical Spoof Wash-Pool Defense):** Automatically catches unsellable canonical ticker spoofs and fake phantom airdrops (such as the `$171.06M` fake un-sellable `ETH` token inflating `JUP6LkbZ...` despite fake wash-LP reserve), quarantining `$171.06M` of phantom valuation into an expandable drawer so active net worth (`~$3.90K` real cash-out) and Wallet Hygiene Score stay uncorrupted while real listed rugs (`LIBRA`) retain full `-83%+` liquidity haircuts.
- Syncs native SOL to live CoinGecko `/simple/price` spot so **True Jupiter Cash-Out never exceeds Paper Value**, separating live quote feed variance from real DEX liquidity haircuts.
- Surfaces CoinGecko **Historical Realized & Unrealized DEX PnL**, Top Realized Movers, and per-holding liquidity/risk warnings formatted **100% consistently in selected fiat currency (`USD`, `VND`, `EUR`, `GBP`, `CAD`, `AUD`, `PHP`)**, with inline historical scope explanation and spoof-dust detection.

![My Wallet Safety Digest in VND with Realized PnL and Liquidity Haircut](docs/screenshots/03-wallet-safety-digest.png)

### 3. Guarded Multi-Currency Solana Pay QR (`Pay With Any Token`)
Price invoices in **7 local currencies** (`USD`, `VND`, `EUR`, `GBP`, `CAD`, `AUD`, `PHP`) with custom notes and pay in `USDC`, `SOL`, `BONK`, `JUP`, `NVDAx`, or any custom mint:
- **Zero Silent Redirects:** Validates Base58 recipient addresses on both client and server (`400`), refusing QR creation on invalid typos — never falling back silently to a default wallet.
- **Hard Rug & Settlement Block:** Refuses QR emission (`safetyBlocked: true`) for un-settleable, frozen, spoofed, or `>90%`-concentrated tokens, showing a calm 3-step Stripe-style recovery box with 1-click switching to `USDC`, `SOL`, or `BONK`.

![Pay With Any Token Multi-Currency Solana Pay QR in VND and BONK](docs/screenshots/02-pay-with-any-token.png)

---

## How CoinGecko API is Used

All CoinGecko Analyst API requests execute **exclusively on the server** (`src/lib/coingecko.ts`) using `COINGECKO_API_KEY` (`x-cg-pro-api-key` against `https://pro-api.coingecko.com/api/v3`), backed by a `30–300s` in-memory TTL cache with stale-on-error resilience (`src/lib/cache.ts`). **Zero API keys or upstream secrets are exposed to the client.**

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
| **Spot Sync & Multi-Fiat FX** | `GET /simple/price`, `/onchain/simple/networks/solana/token_price/{mints}` | Live SOL reference sync & 7-currency FX (`USD`, `VND`, `EUR`, `GBP`, `CAD`, `AUD`, `PHP`) |

---

## How Solana is Used

1. **Solana Mainnet RPC (`src/lib/solana.ts`):**
   - `getAccountInfo` (`jsonParsed`) verifies onchain **`mintAuthority`**, **`freezeAuthority`**, supply, decimals, and **Token-2022 extensions** (`transferFeeConfig`, `permanentDelegate`, `transferHook`).
   - `getBalance` + `getTokenAccountsByOwner` scans both standard SPL (`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`) and Token-2022 (`TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb`) accounts.
2. **Jupiter Swap & Quote API v1 (`src/lib/jupiter.ts`):**
   - Simulates `$50 / $250 / $1,000` slippage AND executes live **Buy (`USDC → Token`) + Sell (`Token → USDC`) round-trip exit checks** via `https://lite-api.jup.ag/swap/v1/quote`.
   - Values top wallet holdings via live sell quotes (`Token → USDC`) to calculate true **Instant Cash-Out** vs CoinGecko paper value.
   - Verifies USDC settlement liquidity for Solana Pay QR AND builds unsigned Solana `swapTransaction` payloads (`https://lite-api.jup.ag/swap/v1/swap`) with route, worst-case min receive, and network fee metadata.
3. **Solana Actions & Blinks v2 (`src/app/actions.json/route.ts`, `src/app/api/actions/shield/[mint]/route.ts`):**
   - Serves `/actions.json` and `GET / POST / OPTIONS /api/actions/shield/[mint]` with CORS + `X-Action-Version: 2.1.3` + `X-Blockchain-Ids: solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`.
   - Blocks `HIGH RUG RISK` swaps (`403`) unless explicitly overridden (`?confirmRisk=true`).
4. **Guarded Solana Pay & Wallet Connect (`src/components/PayView.tsx`, `src/components/ClearGeckoApp.tsx`):**
   - Generates guarded `solana:` Pay URIs & QRs after passing settlement, typo, and creator safety checks + Phantom/Solflare wallet integration.

---

## Security & Reliability Hardening

- **HTTP Security Headers (`next.config.ts`):** Disables `X-Powered-By`, sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `X-Frame-Options: DENY` on app pages while keeping `/actions.json` & `/api/actions/*` CORS-open.
- **API Input Validation & Error Hygiene (`src/lib/security.ts`):** Validates Solana Base58 mints/wallets, strict currency/timeframe/amount allowlists, fixed-window rate limits, stale-cache fallback, and URL/secret scrubbing from error messages.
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
# Open http://localhost:3001
```

### 3. Run Automated Tests, Lint & Production Build
```bash
# Unit tests (24 tests: LIBRA & wash-LP spoof defense, phantom quarantine, watchlist, equity sessions, VND localization, error hygiene, Actions v2)
npm test

# ESLint + TypeScript + Production build
npm run lint
npm run build

# Start production server on port 3001 and verify all 26 live SSR/API/OpenGraph/Red-Team checks
npm run start
# In a second terminal:
npm run test:live
```

---

## Project Structure

```text
src/
├── app/
│   ├── actions.json/route.ts                     # Solana Actions v2 discovery rules
│   ├── manifest.ts                               # PWA web app manifest (/manifest.webmanifest)
│   ├── methodology/page.tsx                      # Transparent scoring, safety caps & zero-fee policy
│   ├── opengraph-image.tsx                       # Dynamic 1200x630 brand OpenGraph image
│   ├── shield/[mint]/page.tsx                    # Shareable token Shield route + dynamic metadata
│   ├── shield/[mint]/opengraph-image.tsx         # Live CoinGecko-backed 1200x630 token OG card
│   ├── api/
│   │   ├── actions/shield/[mint]/route.ts        # Solana Blink GET/POST/OPTIONS handler
│   │   ├── chart/route.ts                        # Multi-timeframe 24h/48h/30d OHLCV proxy
│   │   ├── discover/route.ts                     # Trending, Megafilter, RWA & New Pools
│   │   ├── health/route.ts                       # Runtime environment health check
│   │   ├── pay/quote/route.ts                    # Guarded multi-currency Solana Pay QR builder
│   │   ├── search/route.ts                       # CoinGecko Solana token search
│   │   ├── shield/[mint]/route.ts                # Full 6-pillar Shield Report + 30D holders
│   │   ├── simulate/route.ts                     # Live Jupiter Buy->Exit round-trip API
│   │   └── wallet/[address]/route.ts             # Wallet Balances, PnL, Quarantine & Cash-Out API
│   ├── layout.tsx
│   └── page.tsx                                  # SSR-hydrated consumer dashboard
├── components/
│   ├── ClearGeckoApp.tsx                         # Main ClearGecko nav, search, Watchlist & router
│   ├── ComparePanel.tsx                          # Side-by-side 2-token comparison view
│   ├── ExplainTip.tsx                            # Floating UI Portal crypto glossary tooltips
│   ├── HolderTrendCard.tsx                       # 30-day holder momentum SVG chart (honest scale)
│   ├── OnboardingTour.tsx                        # Skippable 5-step driver.js spotlight tour
│   ├── PayView.tsx                               # Guarded Solana Pay checkout with 3-step recovery
│   ├── PriceChart.tsx                            # Interactive 24H/48H/30D SVG + Volume chart
│   ├── ShieldView.tsx                            # Verdict banner, Watch button, US session & Radar
│   ├── SpeechBriefButton.tsx                     # 1-tap ELI5 Web Speech audio summary button
│   ├── SwapPreviewModal.tsx                      # Pre-sign Swap Receipt & real dry-run Blink tx builder
│   ├── TokenAvatar.tsx                           # Safe token logo with monogram underlay
│   ├── TradeSimulator.tsx                        # Interactive Buy->Exit Jupiter simulator
│   └── WalletView.tsx                            # 4-preset Wallet Cash-Out, Quarantine, PnL & Haircuts
└── lib/
    ├── cache.ts                                  # TTL cache, stale-on-error resilience & telemetry
    ├── coingecko.ts                              # Server-only CoinGecko Analyst API client
    ├── constants.ts                              # Mints, canonical spoof guard, RWA & 4 sample wallets
    ├── jupiter.ts                                # Jupiter v1 Quote, Round-Trip & Swap Tx
    ├── og-card.tsx                               # Shared 1200x630 Next.js ImageResponse card builder
    ├── security.ts                               # Rate limiting & URL/secret-scrubbed error hygiene
    ├── share-card.ts                             # Client HTML5 Canvas 1200x630 Safety Receipt PNG
    ├── shield-score.ts                           # 6-pillar risk, Hard Gates, Quarantine & FX
    ├── shield-service.ts                         # Orchestration for Shield, Wallet & Guarded Pay
    ├── solana-actions.ts                         # Solana Actions v2 JSON & CORS helpers
    ├── solana.ts                                 # Solana Mainnet RPC client
    ├── types.ts                                  # Shared TypeScript contracts
    └── watchlist.ts                              # Zero-login localStorage Watchlist helpers
```
