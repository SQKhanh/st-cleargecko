# ClearGecko — Product Requirements Document (`01-PRD.md`)

> **Document Status:** `Spec-Driven Engineering Freeze (Pre-Refactor v6.1 -> v7.0)`  
> **Codebase Audited:** `e:\DEV\PROJECT\make.fun\superteam.fun\bounties\longtail-consumer\repo` (`44` files in `src/`, `10,253` non-empty code lines / `10,752` total lines; latest pushed tag: `v6.1` commit `c146b12`)  
> **Rule:** Never retrofit requirements to justify existing code bloat. Audit `v6.1` ruthlessly, freeze surface expansion, and define what survives, what gets cut, and what critical consumer capabilities must be built next.

---

## 1. Root Problem & Jobs-to-be-Done (JTBD)

Everyday Solana users do not lose money because CoinGecko or Solscan lack raw numbers. They lose money because **raw on-chain parameters fail to answer two immediate, human-stakes questions** before funds leave or settle in a wallet:

1. **Primary Job — Pre-Swap Reality & Safety Verification ("Can I safely exit this?"):**  
   *"When I am about to swap into—or accept—a Solana memecoin, DeFi token, or tokenized equity (`NVDAx`), tell me in under 2 seconds in plain English and in my own currency whether the creator or contract can freeze, dilute, stealth-tax, impersonate, or trap my money—and show me how much cash I can actually pull back out right now."*
2. **Secondary Job — Honest Portfolio Hygiene & Clean Settlement ("What is my wallet truly worth, and can I settle safely?"):**  
   *"When I inspect my Solana wallet or accept a multi-currency payment via QR, strip out fake `$171M` phantom airdrop hallucinations and `0`-liquidity paper illusions, expose real DEX cash-out haircuts, reclaim idle locked SOL rent from empty accounts, and refuse to generate payment invoices for un-settleable or typo-mismatched transfers."*

Every feature that does not sharpen certainty on **execution risk, real exit value, clean portfolio NAV, or safe settlement** is distracting noise that reintroduces the exact **Alert Fatigue** ClearGecko was built to eliminate.

---

## 2. Target User Personas

| Attribute | Primary Persona A: **"Minh / Alex" — Everyday Consumer Swapper** | Primary Persona B: **"Lan" — Cross-Border Seller / Freelancer** | Secondary Persona: **"Ken" — Solana Airdrop / Active Wallet Citizen** |
|---|---|---|---|
| **Context** | Buys $50–$1,000 spots 1–3×/week via mobile wallet or desktop after seeing tokens on X, Telegram, or DEX feeds. Mentally prices assets in local currency (`VND`, `EUR`, `USD`). | Accepts crypto payments for coffee, SaaS, or freelance invoices priced in local fiat (`500,000 VND`, `$120 USD`, `€80 EUR`) from customers holding mixed SPL assets. | Holds 20–200 token accounts across swaps, campaign drops, and meme cycles; frequently receives unsolicited spam tokens. |
| **Core Financial Fear** | Clicking "Swap" on a token whose Mint is revoked cleanly yet suffers 99% exit loss (`LIBRA`), hidden Token-2022 hooks, weekend US equity spread drift, or lookalike ticker impersonation. | Receiving an un-sellable/frozen token for a physical/digital order, OR pasting a typo wallet address and silently sending customer money into the void. | Mistaking a spoof `$171M ETH` airdrop with wash-LP liquidity for real wealth, clicking phishing links, or bleeding SOL rent across dead zero-balance ATAs. |
| **Trust Barrier** | Intimidated by raw `Solscan`/`Birdeye` 12-panel charts and `Alert Fatigue` checklists (`Mint Authority: Enabled` without saying whether it's regulated USDC or a stealth rug). Needs **calm Wise/Stripe clarity**, verifiable proof on demand, and `$0.00` hidden fee transparency. | Cannot ask buyers at checkout to inspect DEX liquidity pools manually. Needs automatic pre-QR liquidity gating + deterministic Base58 recipient enforcement. | Refuses to blindly connect a main wallet to unknown websites or sign opaque binary instructions without simulated pre-flight balance diffs. |
| **Usage Cadence** | Quick pre-trade check (mobile/desktop) + saved Watchlist checks before execution. | Per-invoice checkout (`Pay With Token`), multiple times weekly. | Weekly wallet hygiene audit (`My Wallet`) & read-only paste check before signing anything. |

---

## 3. Strict Scope Matrix

| Tier | Feature / Capability | Rationale |
|---|---|---|
| **CORE IRREDUCIBLE (Tier 1 — Product Dies Without These)** | **1. Token Shield Verdict + Instant Exit Cash-Out (`$250` Round-Trip):** Plain-English summary, `0–100` transparent score with non-overridable Hard Safety Caps (`<= 30`), on-chain SPL & Token-2022 extension inspection, US Equity Session clock for verified RWA stocks. | Solves JTBD #1 with clear differentiation from checklist-only scanners. |
| | **2. Real Pre-Flight Execution Check & Action:** Unsigned Jupiter swap build paired with actual **Solana RPC `simulateTransaction` balance-change & log verification** + Solana Actions/Blinks v2 (`ConfirmRisk` guard for blocked tokens). | Moves ClearGecko from *read-only dashboard* to *verifiable pre-sign safety layer*. |
| | **3. Wallet Cash-Out Audit, Anti-Spoof Quarantine & Actionable Cleanup:** CoinGecko Balances synced against live Jupiter sell liquidity (`realCashOutUsd <= totalValueUsd`), canonical/wash-LP phantom airdrop quarantine, plus **zero-balance ATA rent-reclaim audit (`0.00203928 / 0.00148844 SOL`)**. | Solves JTBD #2 honestly; transforms passive diagnosis into actionable SOL recovery. |
| | **4. Guarded Multi-Currency Solana Pay Checkout:** Local fiat pricing (`7` currencies) settled into liquid tokens with **strict recipient validation (400 fail-closed)** and **hard settlement block** on frozen/concentrated/spoofed/transfer-hook assets. | Real consumer commerce utility where mistake prevention directly protects funds. |
| **SUPPORTING (Tier 2 — Earn Clarity Behind Progressive Disclosure)** | - Multi-timeframe `24h / 48h / 30d` Price Chart & `30D Holder Momentum`<br>- Personal `localStorage` Watchlist (`Watch` / `Saved`) with live price refresh<br>- Side-by-Side Token Comparison (`ComparePanel`)<br>- Collapsible Live HTTP Provenance Drawer & `/methodology` Audit Page<br>- 1-tap `Listen (ELI5)` Web Speech, `@floating-ui` Glossary & 5-step Guided Tour<br>- Wise-style Client PNG Receipt & Dynamic `1200×630` OpenGraph Share Links | Strong retention, trust verification, and shareability—but MUST remain secondary (`Level 2/3`) so Level 1 stays calm. |
| **EXPLICIT NON-GOALS (Never Build Here)** | - High-frequency candlestick trading terminal, limit orders, copy-trading bots, or perpetuals/leverage<br>- Multi-chain indexing (`Ethereum`, `Base`, `BSC`, `Sui`) — dilutes Solana SPL/Token-2022/Jupiter depth<br>- Custodial private key storage, backend transaction relayers, or hidden swap fee extraction<br>- User login/accounts/OAuth, social comment feeds, or paid SaaS subscriptions | Prevents product bloat and keeps consumer security posture `0%` custodial / `0%` hidden fee. |

---

## 4. Ruthless Self-Audit of `ClearGecko v6.1` (Zero Sugarcoating)

Six rapid review patches (`v1` → `v6.1`) delivered strong live checks (`24/24` unit tests, `26/26` live API checks), **but at an unsustainable architectural and UX cost**: `src/` grew to `10,253` non-empty code lines across `44` files with **6 god-files accounting for ~52% of all code**:
- [ShieldView.tsx](file:///e:/DEV/PROJECT/make.fun/superteam.fun/bounties/longtail-consumer/repo/src/components/ShieldView.tsx): `1,192` lines
- [shield-service.ts](file:///e:/DEV/PROJECT/make.fun/superteam.fun/bounties/longtail-consumer/repo/src/lib/shield-service.ts): `1,004` lines
- [ClearGeckoApp.tsx](file:///e:/DEV/PROJECT/make.fun/superteam.fun/bounties/longtail-consumer/repo/src/components/ClearGeckoApp.tsx): `899` lines
- [WalletView.tsx](file:///e:/DEV/PROJECT/make.fun/superteam.fun/bounties/longtail-consumer/repo/src/components/WalletView.tsx): `840` lines
- [coingecko.ts](file:///e:/DEV/PROJECT/make.fun/superteam.fun/bounties/longtail-consumer/repo/src/lib/coingecko.ts): `839` lines
- [shield-score.ts](file:///e:/DEV/PROJECT/make.fun/superteam.fun/bounties/longtail-consumer/repo/src/lib/shield-score.ts): `813` lines

### 4.1 What Is Bloated, Duplicated, or Broken in `v6.1` (Must Cut / Consolidate)

| Finding | Exact Location in `v6.1` | Why It Hurts the Product | Action Required |
|---|---|---|---|
| **11–13 Simultaneous Visual Blocks on Shield Landing** | `ClearGeckoApp.tsx` (L380–885) + `ShieldView.tsx` (L211–1188) render 10+ sections + 18+ nested sub-cards vertically at once. | Violates Apple/Stripe calm clarity; creates scroll fatigue on Mobile (`390×844`) and buries Level-1 actions. | Compress Shield into 4 focused primary zones with progressive disclosure toggles. |
| **Triple `$250` Exit Simulation Redundancy** | Computed/shown in: (1) `ShieldView.tsx` Hero Card (L509–535), (2) `TradeSimulator.tsx` (default `$250`, L32), and (3) `SwapPreviewModal.tsx` (`/api/simulate` repeating an identical Buy→Exit 3-row receipt, L212–252). | Wastes screen height + duplicates `/api/simulate` network calls for the exact same Jupiter calculation. | Merge `TradeSimulator` directly into the interactive Action / Swap Preview workflow or compact expandable tab; share one calculation state. |
| **Deceptive Fake Buttons in Blink Preview** | `ShieldView.tsx` L875–888 renders `<span>` elements (`Confirm High-Risk $10 Test`, `Swap $25 USDC`, `Swap $100 USDC`) styled like `bg-slate-900` clickable buttons with zero `onClick`. | Consumers click expecting action and get no response—classic UX broken affordance. | Either wire them to open `SwapPreviewModal` pre-filled at `$25 / $100` or restyle clearly as non-interactive preview badges. |
| **Duplicate Header vs Body Controls & Copy/Provenance Code** | Duplicate `Connect Wallet` (`ClearGeckoApp` L470 vs `WalletView` L187), duplicate Currency `<select>` (`ClearGeckoApp` L457 vs `PayView` L238), 4× clipboard-timer state clones, 2× Provenance drawers, 3× Preset arrays (`page.tsx`, `ClearGeckoApp`, `ComparePanel`), 2× PNG card renderers (`share-card.ts` vs `og-card.tsx`). | Inconsistent edits across patches (`ComparePanel` formats `secondary` values with `primary.fiatRates` at L114/154/163; `SwapPreviewModal` passes unused `onConnectWallet` prop at L30). | Extract single shared hooks (`useClipboardFeedback`), shared `ProvenanceDrawer`, single `PRESET_TOKENS` registry, and unified card view-model. |
| **Broken `ComparePanel` State + Hardcoded Choices** | `ComparePanel.tsx` L40 (`useState(defaultTarget)` without `useEffect`) ignores Radar `Compare` clicks if drawer is already open; restricts choices to only `BONK/JUP/NVDAx/WIF`. | Users cannot compare arbitrary tokens (e.g., comparing two meme launches from Radar). | Sync `initialCompareMint` prop + add live search input reusing `/api/search`. |
| **URL & Navigation Disconnection** | `ClearGeckoApp.tsx` loads tokens via client state without syncing `window.history.replaceState` to `/shield/[mint]` (while `/methodology` always links to `/` losing mint context). | Reloading or sharing the browser URL unexpectedly jumps back to `BONK` instead of the token the user inspected. | Sync URL query/path cleanly on token & mode transitions. |
| **Keyboard / Touch Accessibility Bugs** | `TradeSimulator.tsx` L145 fires `runSimulation` only on `onMouseUp`/`onTouchEnd`, leaving keyboard arrow slider values out of sync; `SwapPreviewModal` lacks `aria-modal`, `Escape` handler, and focus trap; SVG charts (`PriceChart`, `HolderTrendCard`) lack touch-scrubbing & `useId()` gradient IDs; `ExplainTip` carries unused keys (`freeze_authority`, `fdv`). | Breaks keyboard & mobile touch accessibility and triggers stale simulation numbers. | Enforce keyboard simulation debouncing, accessible modal dialog primitive, touch chart scrubbers, and remove unused glossary entries. |
| **Misleading `hideDust` Label & Stale Watchlist Prices** | `WalletView.tsx` L686 displays `"Showing Safe Assets (Show Dust)"` while hiding `< $0.05` (keeping unsafe `>= $0.05` rows visible); `ClearGeckoApp.tsx` Watchlist only refreshes prices if you re-open that specific token. | Misleads users into thinking remaining holdings are guaranteed "Safe Assets", while Watchlist numbers drift stale after hours. | Rename toggle to `"Showing >= $0.05 (Show Dust)"`, add risk-tier filter pills, and add single-call batch Watchlist refresh via CoinGecko `token_price`. |

### 4.2 Critical Consumer Product Capabilities Missing in `v6.1`

1. **Zero Real Onchain Pre-Flight `simulateTransaction` Execution Audit:**  
   [SwapPreviewModal.tsx](file:///e:/DEV/PROJECT/make.fun/superteam.fun/bounties/longtail-consumer/repo/src/components/SwapPreviewModal.tsx) fetches a Jupiter swap tx (`POST /api/actions/shield/[mint]`) and prints off-chain quote numbers (`minOutUi`), while leaving `onConnectWallet` unused and defaulting to a read-only `DEFAULT_SAMPLE_WALLET` dry-run. It **never calls Solana RPC `simulateTransaction` (`replaceRecentBlockhash: true`, `sigVerify: false`)** to confirm execution logs, compute units, actual SPL/Token-2022 post-vs-pre wallet balance deltas, or custom `TransferHook` failures—nor can connected users sign/submit directly.
2. **Diagnose-Only Dead End in `My Wallet` (No Rent Reclamation / Remediation):**  
   [solana.ts](file:///e:/DEV/PROJECT/make.fun/superteam.fun/bounties/longtail-consumer/repo/src/lib/solana.ts) (`L199`) silently discards every token account with `uiAmount <= 0`. Active wallets accumulate dozens of empty ATAs locking **`0.00203928 SOL`** (legacy) or **`0.00148844 SOL`** (SIMD-0437) per account. Surfacing reclaimable locked rent (`N empty accounts = X SOL recoverable`) and building a verified safe `CloseAccount` instruction turns `My Wallet` from passive reading into instant tangible cash recovery.
3. **Blind Spots in Token-2022 Security & Pay-Gate Parity:**  
   - [solana.ts](file:///e:/DEV/PROJECT/make.fun/superteam.fun/bounties/longtail-consumer/repo/src/lib/solana.ts) (`L129–130`) parses only `transferFee` & `permanentDelegate`—ignoring **`transferHook`**, **`mintCloseAuthority`**, **`nonTransferable`**, **`defaultAccountState`** (frozen-by-default ATAs), and **`confidentialTransferMint`**. Even `transferFee` ignores actual BPS (`transferFeeBasisPoints`), penalizing a 99% stealth tax by only `-2` points!
   - `buildPayQuote` ([shield-service.ts](file:///e:/DEV/PROJECT/make.fun/superteam.fun/bounties/longtail-consumer/repo/src/lib/shield-service.ts) `L864–955`) omits `hasPermanentDelegate`, `hasTransferFee`, and `mintAuthority` checks—meaning a malicious Token-2022 asset with an active Permanent Delegate could still generate a Solana Pay QR if listed in a pool!
   - `computeShieldScore` ([shield-score.ts](file:///e:/DEV/PROJECT/make.fun/superteam.fun/bounties/longtail-consumer/repo/src/lib/shield-score.ts) `L344–350`) grants `isRegulatedEntity = true` based solely on CoinGecko category text (`/tokenized|real world asset|rwa|xstock/i`) + GT verification—an attacker paying to tag/verify an RWA spoof could bypass Freeze, Mint, and Permanent Delegate caps unless bound to a verified issuer/mint allowlist!
4. **Tail Token Truncation Blindness (`top12` Limit):**  
   `buildWalletSafetyReport` (`shield-service.ts` `L453–467`) caps all analysis at `top12` holdings sorted by `valueUsd`, RPC checks at `top 6`, and Jupiter sell quotes at `top 8`. Unpriced (`$0`) or rank-13+ scam tokens remain unscanned and unflagged.

---

## 5. North Star Metrics & Product Success KPIs

| Metric Category | Metric Definition | Target Threshold (Real Production) | How Measured |
|---|---|---|---|
| **North Star KPI** | **Weekly Protected Decisions per Active User:** Count of sessions where a user completes a Shield/Wallet/Pay safety gate AND either aborts/replaces a High-Risk asset (`LIBRA`, freeze, spoof) or verifies a clean `simulateTransaction` swap. | `>= 65%` High-Risk abort/switch rate; `>= 2.0` checks per weekly retained user | Anonymous event counters (`swap_gate_blocked`, `pay_switch_safe`, `sim_verified`) |
| **Accuracy & Safety Invariant KPI** | **False Safe Rate on Honeypots/Spoofs & Cash-Out Parity:** Share of un-sellable rugs scoring `>= 45`, OR wallets inflating `realCashOutUsd > totalValueUsd`, OR `$1M+` fake spoofs inflating net worth. | `0%` (`0` violations permitted across Golden Corpus + Live Red-Team tests) | Automated Vitest invariant suite + daily Golden Corpus regression against live mainnet |
| **Speed & Reliability KPI** | **End-to-End Verdict Latency & Cache Efficiency:** Wall-clock time from search/preset tap to complete rendered Shield verdict + CoinGecko API cache hit efficiency. | `P50 <= 1.2s`, `P95 <= 3.0s`; Cold CG calls `<= 7` / Shield; Shared cache hit-rate `>= 80%` | Structured server telemetry + `/api/health` timing histograms |
| **Real Solana Utility KPI** | **Pre-Flight Simulations & Reclaimed ATA SOL:** Simulated transaction verifications & closed empty token accounts executed safely without blind-signing failure. | `>= 98%` agreement between pre-flight simulation deltas & on-chain outcome | `simulateTransaction` RPC verification logs & opt-in tx signature receipts |
| **UX Craft & Accessibility KPI** | **Zero Console/Layout Failure & First-Time Clarity:** Mobile `390px` horizontal overflow, nested interactive elements, WCAG focus traps, time-to-first-verdict comprehension without help. | `0` console/page/request errors; Mobile header `<= 100px`; `100%` keyboard navigable | Headless Playwright Red-Team suite on desktop (`1440×900`) & mobile (`390×844`) |
