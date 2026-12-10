# ClearGecko — Product Requirements Document (`01-PRD.md`)

> **Document Status:** `ClearGecko v11.0 Production Release Lock`  
> **Remediation Progress:** `v10.3` (`4770721`) -> `v11.0` closes all 16 Blitz & Torture-Test items (`INV-26..INV-28`: Verified Protocol/Staking pools `INF`/`jupSOL`/`ORCA`/`$250K+` CoinGecko heuristics, compound `<CANONICAL>-SOL`/`_V2`/`-2`/`.REAL` spoof quarantine, 100%-normalized Portfolio Safety Allocation bar with `0px` zero-safe width, strict `<= 8s` multi-RPC timeout + `/api/simulate` & `/api/wallet/reclaim` `503` + V8 JSON error scrub, `1,600`-key orphan-free Redis `deleteByPrefix` + `500ms` timeout / `15s` circuit breaker + `1x` pre-hydration singleflight, `8`-decimal `cbBTC` Pay formatting + `JPY`/`SGD` currencies persisted to `localStorage`, `1024×768` & `320×568` `0px`-overflow square QR UI, live `document.title` sync, `>= 10%` divergence guard, `MintTo`/`AuthorizeNonceAccount` decoding, and crisp SSR `ThemeToggle`).

---

## 1. Root Problem & Jobs-to-be-Done (JTBD)

Everyday Solana consumers rarely lose money because raw chain data is unavailable. They lose money because existing explorers and DEX swap modals force humans to interpret raw hexadecimal authorities, percentage abstractions, silent MEV sandwich bands, vanity lookalike addresses, and bloated multi-pane dashboards right before irreversible transactions.

**ClearGecko `v8.0`** sharpens **3 concrete human-stakes consumer jobs** without violating the `<= 4` calm primary-zone ceiling:

1. **Pre-Swap Financial Reality, MEV Guard & Token-2022 Parity ("Can I safely buy and cash out without getting sandwiched or trapped?"):**  
   *"Before swapping any Solana memecoin, DeFi token, or tokenized stock (`NVDAx`), give me a 2-second plain-English verdict in my native currency, tell me how much actual cash comes back on a `$250` round-trip exit (`$250 -> $249.53`), warn me if LP isn't burned/locked or Token-2022 adds `Pausable`/`ScaledUiAmount`/`TransferHook`, recommend a Safe Max Slippage against sandwich bots, and translate the exact swap instructions + RPC simulation deltas before I sign."*
2. **Wallet Hygiene, Poisoning Defense & Rent Recovery ("What is my wallet truly worth cleanly?"):**  
   *"Inspect any wallet address in read-only mode, strip out fake `$171M` wash-LP phantom airdrops and flag vanity address-poisoning dust, show true Jupiter exit cash-out vs historical PnL in my currency, and let me reclaim locked SOL rent from strictly zero-balance ATAs (`CloseAccount` only, `0%` fee)."*
3. **Fail-Closed Cross-Border Solana Pay & Daylight/Night Comfort ("Can I get paid safely day or night?"):**  
   *"Let merchants price invoices in 7 fiat currencies, block rogue/frozen/hooked tokens before a QR ever renders, catch vanity-poisoned recipient typos immediately, and operate comfortably in Light Mode (daytime retail POS) or Obsidian Dark Mode (night ergonomics) with 100% camera-scannable white QR quiet zones."*

---

## 2. Target Consumer Personas

| Persona | Profile | `v7.0` Need Satisfied | `v8.0` High-Leverage Addition |
|---|---|---|---|
| **"Minh / Alex"** *(Everyday Consumer Swapper)* | Buys `$50–$1,000` tokens in local fiat (`USD`, `VND`, `EUR`); confused by abstract `%` odds and raw slippage sliders. | Traffic-Light verdict + `$250 Cash-Out` + Pre-Sign RPC `simulateTransaction`. | **MEV Safe-Slippage Recommender**, **LP Burn/Lock visibility**, **Token-2022 `Pausable`/`ScaledUiAmount` catch**, **Human Tx Intent summary**, **30D `$100` Counterfactual**, & **Dark Mode**. |
| **"Lan"** *(Cross-Border Merchant / Freelancer)* | Prices invoices (`500,000 VND`) on mobile/desktop; fears frozen settlement tokens or copy-paste recipient mistakes. | 7-fiat Solana Pay QR + Hard Pay Block (`INV-07`) + strict Base58 check (`INV-06`). | **Address Poisoning Lookalike Warning** + **Guaranteed White QR Quiet Zone** when merchant/customer toggles Dark Mode. |
| **"Ken"** *(Active Solana Wallet Citizen)* | Holds 30–250 SPL/Token-2022 ATAs; exposed to spam drops & leftover rent. | Anti-Spoof `$171M` Quarantine + `CloseAccount` rent reclaim (`+SOL`). | **Dust/Poisoning heuristic notice**, singular/plural rent grammar polish (`1 empty account`), & **Day/Night Receipt PNG option**. |

---

## 3. Strict `v8.0` Scope Matrix (No Terminal Bloat)

| Tier | Capabilities | UX Surface Discipline |
|---|---|---|
| **Tier 1 — Core Enhancements (`v8.0` Must-Haves)** | **1. Commercial Dual-Theme System (`Light / Dark`) + Anti-FOUC + WCAG 2.1 AA:** Instant header toggle, OS fallback, high-contrast dark slate (`#0B0F17`), white QR quiet zone, Dark/Light `Save Receipt PNG`.<br>**2. Deep Solana Security Parity:** Token-2022 **`pausable`**, **`scaledUiAmount`**, **`interestBearingConfig`**, **`transferHook` authority status**, plus CoinGecko **`lockedLiquidityPct` (LP Burn/Lock)** integration & caps.<br>**3. Retail MEV Safe-Slippage Guard:** Pool-depth & volatility-aware recommended slippage (`bps`) inside Swap Preview + warning badge when tolerance invites sandwich bots.<br>**4. Human-Readable Tx Instruction Decoder (`Blowfish/Lighthouse` style):** Client/server decoded instruction intent (`Send USDC -> Receive min BONK · Programs verified · 0 SetAuthority/CloseAccount traps`) inside `SwapTxReceiptBox` & `QuarantineAndRentPanel`.<br>**5. Address Poisoning Vanity Screen:** Warns on prefix+suffix lookalike mismatches (`4+4` chars match, middle differs) inside `PayView` & Wallet diagnostics. | Zero new top-level Shield zones (keeps **`<= 4`** primary Shield bands). Theme switch adds `1` compact icon button on `AppHeader`. |
| **Tier 2 — Behavioral Framing & Utility (`0` Extra API Cost)** | - **Gigerenzer Natural Frequency Framing + 30D Counterfactual:** `"What if $100 was held 30 days ago -> $X today"` inside `ScoreTelemetryCard` + concrete dollar loss vs abstract `%` copy.<br>- **Grammar & Micro-Debt Polish:** Fix `"1 empty account"` singular/plural formatting in `QuarantineAndRentPanel.tsx`. | Reuses existing `coinProfile.change30dPct` (`0` added CoinGecko calls). |
| **Explicit Non-Goals** | Candlestick trading terminal UI, perp/leverage analytics, auto-signing wallet drainers, multi-chain EVMs, custodial key storage, SaaS auth/login walls. | Preserves `0%` fee, `0` custody, Apple/Stripe calm. |

---

## 4. Measurable North Star & `v8.0` Success KPIs

| KPI | `v8.0` Target | Verification Gate |
|---|---|---|
| **Architectural Harness Compliance** | **`<= 300`** non-blank/comment LOC across **100%** of `src/**/*.{ts,tsx}`, `0` circular/boundary violations. | `npm run check:arch` (`eslint` + `depcruise` + `tsc` + Vitest `>= 45` tests). |
| **Security Invariant Accuracy** | `0%` false-safe rate on **`pausable`**, aggressive **`scaledUiAmount`**, un-locked zero-age pools, high-slippage MEV traps, or spoofed/un-exitable assets (`INV-01..INV-12`). | Expanded Vitest invariant suite + Live Golden Corpus (`BONK`, `NVDAx`, `LIBRA`, `JUP6Lkb...`). |
| **Dual-Theme Accessibility & Scan Safety** | `>= 4.5:1` (`WCAG 2.1 AA`) text contrast in both Light and Dark themes; `0` inverted QR dark modules; `#FFFFFF` quiet-zone box maintained in Dark Mode; `0` FOUC flashes. | Playwright Dark & Light sweeps at `1440×900` and `390×844` + computed style contrast/overflow assertions. |
| **Zero Regression Live Performance** | `0` console/page/request errors; Mobile header `<= 100px` even with Theme Toggle added; cold Shield CG calls `<= 8`, zero added quota cost for counterfactual/MEV guide. | `npm run test:live` + Playwright desktop/mobile E2E audit. |
