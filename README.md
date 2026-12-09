# GeckoShield — Know Before You Swap on Solana

> **Live Demo:** https://st-geckoshield.vercel.app  
> **Built from scratch (December 2026)** for **Long Tail: Consumer Apps with CoinGecko Data**  
> *Instant Pre-Swap Rug Shield, Plain-English Risk Verdict, Multi-Currency Solana Pay QR & 1-Tap Solana Blink for 51M+ Solana Tokens.*

![GeckoShield Desktop Shield Check](docs/screenshots/01-shield-check-desktop.png)

---

## Why GeckoShield?

Crypto beginners lose funds every day to tokens with active freeze/mint authorities, ultra-thin liquidity pools, hidden Token-2022 transfer fees, or deceptive price slippage — because raw block explorers and 10-tab trading terminals are intimidating.

**GeckoShield** hides the complexity behind a crisp, Apple/Stripe-inspired interface that answers one consumer question in **under 2 seconds**:

- **`SAFE TO SWAP` (75–100)** · **`PROCEED WITH CAUTION` (45–74)** · **`HIGH RUG RISK` (0–44)** — backed by **3 plain-English sentences** anyone can understand without help.
- **Zero-wait 5-second experience:** Opens straight onto live **BONK** analysis with **5 one-click preset buttons** (`BONK`, `JUP`, `WIF`, `Live Trending #1`, `Live New Launch #1`).

---

## Key Features & Screenshots

### 1. Pre-Swap Rug Shield & 6-Point Safety Breakdown
Evaluates every Solana token across 6 transparent pillars (`src/lib/shield-score.ts`) with real-time 48h OHLCV charts, live Jupiter swap slippage simulations (`$50 / $250 / $1,000`), top holders, recent 300-trade buy/sell pulse, and an interactive **Solana Action Blink** preview — while automatically detecting `HIGH RUG RISK` pools and locking the swap button behind an explicit confirmation guard.

<p align="center">
  <img src="docs/screenshots/01-shield-check-desktop.png" alt="GeckoShield Safe Verdict (BONK)" width="42%" />
  <img src="docs/screenshots/05-risk-warning-shield.png" alt="GeckoShield High Rug Risk Detection" width="42%" />
  <img src="docs/screenshots/04-shield-check-mobile.png" alt="GeckoShield Mobile Responsive View" width="14%" />
</p>

### 2. Pay With Any Token (Multi-Currency Solana Pay QR)
Merchants and friends price invoices in **7 local currencies (`USD`, `VND`, `EUR`, `GBP`, `CAD`, `AUD`, `PHP`)**. Customers can pay with `USDC`, `SOL`, `BONK`, `JUP`, `WIF`, or any custom SPL mint — GeckoShield quotes the live CoinGecko exchange rate, verifies settlement liquidity via **Jupiter Quote API**, and generates a scannable **Solana Pay QR code**.

![Pay With Any Token Solana Pay QR](docs/screenshots/02-pay-with-any-token.png)

### 3. Plain-English Weekly Wallet Digest
Connect Phantom/Solflare or paste any Solana wallet address to inspect SOL, SPL, and Token-2022 balances, total portfolio value in local currency, a **Wallet Hygiene Score**, and per-token safety tags (`SAFE`, `CAUTION`, `UNVERIFIED`) — recognizing regulated stablecoins like Circle's `USDC` cleanly.

![My Wallet Safety Digest](docs/screenshots/03-wallet-safety-digest.png)

---

## How CoinGecko API is Used

All CoinGecko Analyst API requests execute **exclusively on the server** (`src/lib/coingecko.ts`) using `COINGECKO_API_KEY` (`x-cg-pro-api-key` against `https://pro-api.coingecko.com/api/v3`), backed by a `30–60s` in-memory TTL cache and in-flight deduplication (`src/lib/cache.ts`). **Zero API keys are exposed to the client.**

| Feature | CoinGecko Analyst Endpoint Used | Purpose |
|---|---|---|
| **Token Overview** | `GET /onchain/networks/solana/tokens/{mint}?include=top_pools` | Live USD price, FDV, market cap, total liquidity reserve, 24h volume |
| **Security & Socials** | `GET /onchain/networks/solana/tokens/{mint}/info` | Websites, X/Twitter, Telegram, GT score, holder distribution, dev holding %, NSFW/honeypot flags |
| **Whale Concentration** | `GET /onchain/networks/solana/tokens/{mint}/top_holders` | Top 10 holder wallet addresses & percentage shares |
| **Pool Depth & Age** | `GET /onchain/networks/solana/tokens/{mint}/pools?sort=h24_volume_usd_liquidity_desc` | Liquidity across Orca, Raydium, Meteora, PumpSwap + pool creation age |
| **Buy/Sell Pressure** | `GET /onchain/networks/solana/tokens/{mint}/trades` | Last 300 live DEX trades (buy/sell ratio, volume flow, largest single sell) |
| **48h Price Trend** | `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour?aggregate=1&limit=48` | Interactive 48-hour hourly SVG price trend chart |
| **Live Market Radar** | `GET /onchain/networks/solana/trending_pools` & `/new_pools` | Dynamic Trending & Freshly Launched Solana pools + 1-click live presets |
| **Token Search** | `GET /onchain/search/pools?query={q}&network=solana` | Instant search autocomplete by token name, symbol, or mint address |
| **Wallet Portfolio Pricing** | `GET /onchain/simple/networks/solana/token_price/{mints}` | Batch valuation of all SPL / Token-2022 assets in a Solana wallet |
| **Multi-Currency FX** | `GET /simple/price?ids=solana,usd-coin&vs_currencies=usd,vnd,eur,gbp,cad,aud,php` | Real-time local fiat currency conversion across the entire app & Solana Pay |

> **Attribution:** [Data powered by CoinGecko API](https://www.coingecko.com/en/api) · [On-chain DEX data by GeckoTerminal](https://www.geckoterminal.com)

---

## How Solana is Used

1. **Solana Mainnet RPC (`src/lib/solana.ts`):**
   - `getAccountInfo` (`encoding: "jsonParsed"`) directly inspects onchain **`mintAuthority`**, **`freezeAuthority`**, supply, decimals, and **Token-2022 extensions** (`transferFeeConfig`, `permanentDelegate`) so rug risks are verified trustlessly onchain.
   - `getBalance` + `getTokenAccountsByOwner` scans **both** standard SPL (`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`) and Token-2022 (`TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb`) balances for any wallet.
2. **Jupiter Swap Quote & Transaction API (`src/lib/jupiter.ts`):**
   - Simulates real swap execution at `$50`, `$250`, and `$1,000` via `https://lite-api.jup.ag/swap/v1/quote` to detect true price impact and DEX route availability.
   - Checks USDC settlement liquidity before generating Solana Pay QR invoices.
   - Builds live serialized Solana `swapTransaction` payloads via `https://lite-api.jup.ag/swap/v1/swap` for Solana Actions/Blinks.
3. **Solana Actions & Blinks v2 (`src/app/actions.json/route.ts`, `src/app/api/actions/shield/[mint]/route.ts`):**
   - Serves `/actions.json` and `GET / POST / OPTIONS /api/actions/shield/[mint]` with full CORS and `X-Action-Version: 2.1.3` / `X-Blockchain-Ids: solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp` headers.
   - Protects users on Blinks: `SAFE` / `CAUTION` tokens expose 1-tap `$25`, `$100`, and custom USDC swap buttons, while `HIGH RUG RISK` tokens block unconfirmed swaps (`403`) unless explicitly overridden (`?confirmRisk=true`).
4. **Solana Pay & Wallet Connect (`src/components/PayView.tsx`, `src/components/GeckoShieldApp.tsx`):**
   - Generates standard `solana:<recipient>?amount=...&spl-token=...` QR codes and deep links.
   - Supports Phantom & Solflare browser wallet connection (`window.solana` / `window.solflare`).

---

## Setup & Running Locally

### Prerequisites
- Node.js `>= 20` (tested on `v26.2.0`) and `npm`
- A CoinGecko API key (Analyst / Pro / Demo tier)

### 1. Install & Configure Environment
```bash
git clone https://github.com/SQKhanh/st-geckoshield.git
cd st-geckoshield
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
# Unit tests (scoring logic, multi-currency math, Solana Actions v2 schema)
npm test

# ESLint + TypeScript + Production build
npm run lint
npm run build

# Start production server on port 3001 and verify all live API routes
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
│   ├── shield/[mint]/page.tsx               # Shareable token Shield route
│   ├── api/
│   │   ├── actions/shield/[mint]/route.ts   # Solana Blink GET/POST/OPTIONS handler
│   │   ├── discover/route.ts                # Trending, New Pools & 5 live presets
│   │   ├── health/route.ts                  # Runtime environment health check
│   │   ├── pay/quote/route.ts               # Multi-currency Solana Pay QR builder
│   │   ├── search/route.ts                  # CoinGecko Solana token search
│   │   ├── shield/[mint]/route.ts           # Full 6-pillar Shield Report API
│   │   └── wallet/[address]/route.ts        # Wallet SPL/Token-2022 safety digest
│   ├── layout.tsx
│   └── page.tsx                             # SSR-hydrated consumer dashboard
├── components/
│   ├── GeckoShieldApp.tsx                   # Navigation, search, presets & mode router
│   ├── PayView.tsx                          # Multi-currency Solana Pay checkout
│   ├── PriceChart.tsx                       # Interactive 48h OHLCV SVG chart
│   ├── ShieldView.tsx                       # Verdict banner, 6 pillars & Blink card
│   ├── TokenAvatar.tsx                      # Safe token logo with monogram fallback
│   └── WalletView.tsx                       # Wallet hygiene digest UI
└── lib/
    ├── cache.ts                             # TTL cache + request deduplication
    ├── coingecko.ts                         # Server-only CoinGecko Analyst API client
    ├── constants.ts                         # Mints, stablecoin registry, fiat config
    ├── jupiter.ts                           # Jupiter v1 Quote & Swap Tx client
    ├── shield-score.ts                      # 6-pillar risk scoring & fiat formatting
    ├── shield-service.ts                    # Orchestration for Shield, Wallet & Pay
    ├── solana-actions.ts                    # Solana Actions v2 JSON & CORS helpers
    ├── solana.ts                            # Solana Mainnet RPC client
    └── types.ts                             # Shared TypeScript contracts
```
