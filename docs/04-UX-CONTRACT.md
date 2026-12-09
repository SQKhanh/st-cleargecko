# ClearGecko Consumer UX Contract & Design System (`04-UX-CONTRACT.md`)

> **Document Status:** `Spec-Driven Engineering Freeze (UX Constitution v6.1 -> v7.0)`  
> **North Star:** *Wise radical transparency + Stripe fail-closed error recovery + Apple calm whitespace — usable on Mobile `390px` by a crypto beginner in 2 seconds with zero Alert Fatigue.*

---

## 1. Information Architecture (IA) & URL Contract

ClearGecko stays strictly bounded to **3 focused consumer modes** (matching the top segmented pill bar) plus **1 transparent audit route** (`/methodology`):

| Surface / URL State | Primary Question Answered | Target Landing Content |
|---|---|---|
| **`/` & `/shield/[mint]`** (`Shield Check`) | *"Is this token safe, how much `$250` comes back if I exit, and can I swap safely?"* | Unified Token Search + Presets/Watchlist Bar + Hero Safety Verdict Card + Safe Execution Panel (collapsed Level-2 analytics below). |
| **`/?mode=pay`** (`Pay With Token`) | *"How do I charge `$25` or `500,000 VND` in any safe Solana token without typos or rug settlement?"* | Single 2-Column Checkout Builder (`Amount/Currency → Token → Recipient/Note`) ↔ Live Verification & Solana Pay QR Receipt. |
| **`/?mode=wallet`** (`My Wallet`) | *"What is my true cash-out NAV, what fake/spoof airdrops are quarantined, and how much locked SOL rent can I reclaim?"* | Wallet Connect/Presets + Weekly Digest (`Cash-Out` vs `Paper` + PnL) + Quarantine & Rent Recovery Panel + Filterable Holdings. |
| **`/methodology`** | *"How is `0–100` computed, and do you take fees?"* | Transparent pillar weightings, 8 Hard Safety Caps, Regulated Asset policy, and explicit back-link preserving active `?mint=` context. |

**Mandatory URL Sync Rule (`v7.0` fix):** Inspecting a token from search, preset, watchlist, radar, or wallet **MUST** sync browser URL cleanly (`/shield/[mint]`, avoiding stale resets to `BONK_MINT` on page refresh or link copy).

---

## 2. Strict Above-the-Fold & Progressive Disclosure Budget

`v6.1` regressed into rendering **11–13 top-level blocks** (plus 18+ nested sub-cards) at once in `Shield Check`, re-creating terminal overwhelm. **`v7.0` enforces a hard 3-level Cognitive Disclosure Contract**:

### 2.1 Level Discipline Rules
- **Level 1 — Immediate Decision Zone (Above the Fold at `1440×900` and `390×844`):**
  - Shell Header (`<= 68px` desktop, `<= 100px` mobile)
  - Search Input + Preset Chips (single row desktop) + Conditional Watchlist Strip (ONLY visible when `watchlist.length > 0`)
  - **At most ONE Hero Verdict Card:** Token identity, `0–100` score ring, Traffic Light Verdict badge (`SAFE TO SWAP` / `PROCEED WITH CAUTION` / `HIGH RUG RISK`), `3` plain-English bullets + `Listen (ELI5)`, Live Spot + `$250 Cash-Out` delta, US Market Session chip (if verified RWA), and Primary Safe CTAs (`Swap Safely / Pre-Flight Check`, `Use in Solana Pay`, `Save Receipt PNG`, `Watch`).
- **Level 2 — Supporting Context (Below the Fold, Max 3 Visible Modules by Default):**
  1. `Safe Action, Pre-Flight Simulation & Share` (integrates adjustable USD swap simulator cleanly inside the execution panel—**eliminating duplicate standalone `TradeSimulator` + `SwapPreviewModal` duplication!**).
  2. `Price History` (`24H / 48H / 30D` Chart).
  3. `Token Safety Details` (6-Pillar summary Grid — collapsed/compact per pillar with expandable `Verify Live Sources` HTTP provenance).
- **Level 3 — Power Verification & Discovery (Expandable Drawers / Tabs):**
  - `Compare vs...` drawer (with search input for arbitrary mints, fixed `initialCompareMint` prop sync).
  - `30-Day Holder Momentum`, `Top Holders` (clickable links to Solscan / Wallet Audit), `Live DEX Trade Pulse`, and `Live Solana Market Radar` (showing live Shield score/badge + instant `Watch` toggle).
  - *Hard Ceiling:* **Never render > 4 top-level cards inside `ShieldView` simultaneously before fold.** Do **not** print raw JSON payloads (`<pre>` Blink payload) by default—keep strictly behind `Test Blink` toggle inside Level 3!

---

## 3. Visual & Semantic Signal System (Anti-Alert-Fatigue Design Tokens)

- **Surface Palette (Clean Daylight Fintech):**
  - App Background Canvas: `#F8FAFC` (`Slate 50`)
  - Card Surface: `#FFFFFF` with hairline `border-slate-200/80` and subtle `shadow-[0_1px_3px_rgba(15,23,42,0.04)]`
  - Typography: `Inter` UI prose + `JetBrains Mono` strictly for mint addresses/endpoints + `tabular-nums` on **100%** of prices, percentages, latencies, and scores so numbers never jitter vertically on updates.
- **Strict Semantic Signal Mapping (No Decorative Alarm Colors):**

| State | Color Token | Meaning to Consumer | Mandatory Behavior |
|---|---|---|---|
| **Verified Safe (`75–100`)** | Emerald `#059669` (`bg-emerald-50`, `border-emerald-200`) | Revoked/regulated mint & freeze, executable exit liquidity, clean holder spread. | `Swap Safely` enabled; Solana Pay QR allowed. |
| **Caution / Notice (`45–74` or Informational Advisory)** | Amber `#D97706` (`bg-amber-50`, `border-amber-200`) | Moderate slippage, extended/weekend NYSE equity spread, or **Quarantined Phantom Airdrop** drawer. | Action allowed with explicit plain-English caveat; never screams panic red. |
| **Hard Block / High Risk (`0–44`)** | Rose `#E11D48` (`bg-rose-50`, `border-rose-200`) | Un-exitable trap (`LIBRA`), active Freeze, unregulated Permanent Delegate, Honeypot, Homoglyph/Canonical Spoof. | Primary Swap button **locked (`Swap Guarded`)** unless checkbox explicitly checked; **Solana Pay QR 100% blocked** (`qrDataUrl = ""`). |

---

## 4. Micro-Interaction, Error Recovery & Accessibility (`WCAG 2.1 AA`) Contracts

1. **Zero Deceptive Non-Interactive Controls:**
   - Every element styled as a dark/pill button (`rounded-lg bg-slate-900 text-white`) MUST execute a real click handler (e.g., wiring `$25 USDC` / `$100 USDC` inside Blink preview to open pre-filled Swap Preview, or restyling as passive outlined chips).
   - Zero nested interactive elements (`<button>` inside `<button>` or `<Explaintip>` inside `<button>`) — `ExplainTip` triggers must always sit as siblings in flex containers.
2. **Stripe 3-Part Error & Block Recovery (`NN/g Heuristic #9`):**
   - **Rule:** Every failure/block MUST sit directly adjacent to its trigger (`role="alert"` directly beneath search bar; `Invoice Paused` inside invoice panel), speak human language (zero stack traces, raw URLs, or `400/500`), and provide an **immediate constructive recovery action** (`Dismiss`, `Switch to BONK / USDC / SOL`).
   - Debounced async search MUST abort/suppress stale responses after form submit so dropdown ghosts never cover presets.
3. **Tooltip (`@floating-ui/react`) & Spotlight Tour (`driver.js`) Guarantees:**
   - Glossary `<button aria-label="Explain ...">` opens portal tooltips with `offset(8) + flip() + shift({ padding: 12 })`, enforcing explicit `normal-case font-normal tracking-normal` CSS so uppercase section titles never leak typography into tooltip copy. Remove unused glossary keys cleanly.
   - `driver.js` `.driver-popover-title` reserves strict right clearance (`margin-right: 40px; width: calc(100% - 40px)`) so `titleBox.right < closeBox.left` across **all 5 steps** (`>= 18px` gap). Tour async steps (`Step 5` on Wallet) must degrade gracefully if API takes `> 1,500ms`.
4. **Full Keyboard & Touch Accessibility (`WCAG 2.1 AA`):**
   - **Modals (`SwapPreviewModal`):** Must implement `aria-modal="true"`, `aria-labelledby`, `Escape` close listener, background scroll lock, keyboard focus trapping, and focus restoration to opener button.
   - **Sliders (`TradeSimulator`):** `<input type="range">` must run a debounced simulation inside `onChange` (`not` just `onMouseUp`/`onTouchEnd`) so keyboard arrow keys work 100%.
   - **SVG Charts (`PriceChart`, `HolderTrendCard`):** Must use React `useId()` for `<linearGradient>` IDs (zero global `#gsPriceFill` collision), support touch scrubbing (`onTouchMove`), and keyboard step focus (`tabIndex={0}` + arrow navigation).
   - **Unique Accessible Button Labels:** Never render two visible `<button>` elements with identical text labels on the same view (presets `"Rug Haircut Test"` vs inline `"Inspect Rug Haircut Test"`).
   - **Honest Toggle Labels:** Dust filter toggles must accurately describe filter predicate (`"Hide <$0.05 Dust"` / `"Showing >= $0.05 (Show Dust)"` rather than claiming remaining un-vetted tokens are `"Safe Assets"`).

---

## 5. Mobile `390×844` Viewport & Internationalization Contract

| Checkpoint | Mandatory Quantitative Contract | Verification Gate |
|---|---|---|
| **Horizontal Overflow** | `document.documentElement.scrollWidth <= window.innerWidth` across **100%** of tabs (`Shield` + active Watchlist bar, `Pay`, `Wallet` + Quarantine expanded). | Automated Playwright check on `390×844`. |
| **Compact Sticky Header** | Total `<header>` height `<= 100px` at `390px` (compact nav row + currency switcher + wallet icon pill, current measured `93.5px`). | Measured `getBoundingClientRect().height`. |
| **Single-Line Mobile CTAs** | `Copy Blink URL` & `Copy Solana Pay URI` buttons keep single-line padding (`<= 42px` height at `390px`). | Measured button `height` in Playwright. |
| **Multi-Currency Consistency** | Switching `USD / VND / EUR / GBP / CAD / AUD / PHP` updates header controls, Watchlist chips, Verdict, 6 Pillars, OHLCV chart axes/Vol, Simulator, Checkout Quick Amounts (`all 7` currencies—fixing missing EUR/GBP/CAD/AUD presets!), Wallet Digest, Quarantine (`T ₫` trillions `>= 1e12`), Receipt PNG, and copy notes cleanly. | Automated Vitest FX suite + Playwright `VND` sweep checking `0` leaked USD symbols. |
