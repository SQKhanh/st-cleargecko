# ClearGecko v8.0 — Spec-Driven Execution Plan (`06-EXECUTION-PLAN.md`)

> **Document Status:** `Proposed Blueprint (Awaiting Coordinator & Owner Sign-Off · STRICT CODE FREEZE Active)`  
> **Prior Cycle Status:** `ClearGecko v7.0` (`38646b7..de3bca4` on `SQKhanh/st-cleargecko`) **100% Complete & Live** (`119` modules `<= 300` LOC, `36/36` unit tests, `27/27` live checks, `0` Playwright issues).  
> **Mandatory Rule for `v8.0`:** Every slice MUST exit `0` on `npm run check:arch` (`eslint` `max-lines <= 300` globally + `depcruise` + `tsc` + `vitest`) before committing cleanly with author `KhánhDz <vichuyen.123@gmail.com>`. Zero `eslint-disable` bypasses.

---

## Phase Structure for `ClearGecko v8.0` (5 Atomic Commits)

### Slice 1 — Pure Domain Security & Behavioral Extensions (`src/domain/` + Tests)
**Target Scope (`<= 220` LOC/file, ZERO React/network deps):**
1. **`src/domain/types/token.ts`:**
   - Extend `OnchainSecurityState` with `isPaused?: boolean`, `hasPauseAuthority?: boolean`, `scaledUiMultiplier?: number | null`, `isInterestBearing?: boolean`, `transferHookAuthority?: string | null`.
   - Extend `SimulatePreFlightResult` with `decodedIntent?: DecodedTxIntent | null` (`programLabels`, `instructionCount`, `hasDangerousAuthorityOp`, `plainEnglishSummary`).
   - Add `MevSlippageRecommendation` (`recommendedBps`, `riskLevel`, `sandwichWarning`) cleanly to `TokenShieldReport` (`mevSlippageGuide`).
2. **`src/domain/scoring/mev-slippage.ts` *(new, ~85 LOC)*:**
   - Pure deterministic **Max Safe Slippage (`bps`)** recommendation computed from `totalReserveUsd`, `roundTrip250` buy impact, and 48h OHLCV candle range (`Low..High`), guarding retail from sandwich-bait slippage bands.
3. **`src/domain/scoring/creator-pillar.ts`, `market-pillars.ts`, `safety-caps.ts`:**
   - Enforce **`INV-11`**: `isPaused === true` hard caps `<= 20` (`HIGH_RUG_RISK`); un-exempt `hasPauseAuthority` caps `<= 50`; `scaledUiMultiplier` / `isInterestBearing` emits explicit UI-scaling note; mutable `transferHookAuthority` adds upgrade warning.
   - Integrate `lockedLiquidityPct` (`topPools`) cleanly into `scoreLiquidityDepth` (`LP Burn / Lock` metric + warning when `< 50%` on `< 7d` pools).
4. **`src/domain/pay/pay-policy.ts`:** Enforce `isPaused || hasPauseAuthority` parity inside `evaluatePaySafetyGate` (`INV-07` + `INV-11`).
5. **`src/domain/validation/poisoning.ts` *(new, ~80 LOC)*:**
   - Pure `detectAddressPoisoningSimilarity(candidate, references)` catching `>= 3` prefix + `>= 3` suffix lookalike collisions with differing mid-section + middle-segment display helper (`INV-12`).
6. **`tests/v8-domain-security.test.ts` *(new)*:** Unit tests proving `INV-11` (`pausable`, `scaledUiAmount`, mutable hook), LP Lock warning, MEV slippage bounds, and vanity poisoning detection (`~10+` new tests).
- **Gate:** `npm run check:arch` exits `0`.

---

### Slice 2 — Solana Adapter Token-2022 Parity & Server Tx Intent Decoder (`src/adapters/` + `src/services/`)
**Target Scope:**
1. **`src/adapters/solana/tokens.ts`:**
   - Extract `pausable` (`state.paused`, `state.authority`), `scaledUiAmount` (`state.multiplier`), `interestBearingConfig`, and `transferHook.state.authority` cleanly from `getAccountInfo` (`jsonParsed`) extensions (`<= 240` LOC total).
2. **`src/adapters/solana/tx-decoder.ts` *(new, ~130 LOC)*:**
   - Pure instruction decoder using `@solana/web3.js` v2 message parsing: resolves well-known Solana program IDs (`Jupiter v6`, `SPL Token`, `Token-2022`, `System`, `Compute Budget`, `ATA Program`) and scans instruction opcodes for dangerous `SetAuthority` / `Approve` / unintended `Burn` instructions.
3. **`src/services/tx-preflight.service.ts`:**
   - Run `decodeSolanaTransactionIntent(base64)` alongside live RPC `simulateTransaction` and attach `decodedIntent` to every pre-flight payload (`/api/preflight`, `/api/actions/shield/[mint]`, `/api/wallet/reclaim`).
4. **`src/services/token-shield.service.ts` & `pay-quote.service.ts`:**
   - Pass new Token-2022 fields + `mevSlippageGuide` cleanly into `TokenShieldReport` & `evaluatePaySafetyGate` (`0` extra network requests).
5. **`tests/services-preflight.test.ts`:** Extend tests verifying decoded Jupiter vs dangerous `SetAuthority` instruction detection (`INV-08`).
- **Gate:** `npm run check:arch` exits `0`.

---

### Slice 3 — Dual-Theme Foundation (`Light / Dark`) + Anti-FOUC + Chart/Tour/Receipt Parity
**Target Scope (`0` visual regressions, WCAG `2.1 AA >= 4.5:1`):**
1. **`src/app/globals.css`:**
   - Add `@custom-variant dark (&:where(.dark, .dark *));`, full semantic `--cg-*` CSS variables (`Light` + Obsidian Slate `#0B0F17 / #111827` `Dark`), and `html.dark .driver-popover.cleargecko-tour-popover` overrides preserving the `40px` close-button title margin.
2. **`src/app/layout.tsx` & `src/hooks/useThemePreference.ts` *(new, ~65 LOC)* & `src/components/shared/ThemeToggle.tsx` *(new, ~65 LOC)*:**
   - Blocking synchronous `<script>` inside `<head>` + `<html suppressHydrationWarning>` eliminating FOUC cleanly.
   - 1-tap `ThemeToggle` icon control cleanly integrated into `src/features/shell/AppHeader.tsx` (`Mobile 390px` header stays `<= 100px`).
3. **Component Dark-Mode Parity (`<= 300` LOC each):**
   - `AppHeader.tsx`, `TokenSearchBar.tsx`, `WatchlistBar.tsx`, `AppFooter.tsx`, `ExplainTip.tsx`, `PriceChart.tsx`, `HolderTrendCard.tsx`, `ComparePanel.tsx`, `VerdictHeroCard.tsx`, `ScoreTelemetryCard.tsx`, `PillarsBreakdown.tsx`, `DeepMarketExplorer.tsx`, `SafeExecutionPanel.tsx`, `SwapPreviewModal.tsx`, `SwapTxReceiptBox.tsx`, `Wallet*`, `Pay*`.
   - **Critical Optical Check (`INV-12`):** `PayInvoiceCard.tsx` MUST wrap `<img alt="Solana Pay QR Code">` inside an immutable `bg-white p-3.5 rounded-2xl` quiet-zone box even when Dark Mode is active!
   - **Receipt PNG Parity:** Update `src/lib/cards/card-model.ts` & `receipt-canvas.ts` so `Save Receipt PNG` accepts current `"light" | "dark"` theme cleanly.
- **Gate:** `npm run check:arch` exits `0` + visually verify Light & Dark modes locally.

---

### Slice 4 — Consumer Protection UX Upgrades & `v7.0` Micro-Debt Cleanup (`<= 4` Zones Intact)
**Target Scope (`0` surface bloat):**
1. **`QuarantineAndRentPanel.tsx`:** Fix singular/plural grammar (`1 empty account` vs `N empty accounts`) + render `decodedIntent` confirmation cleanly when simulating `CloseAccount` rent reclaim.
2. **`ScoreTelemetryCard.tsx` & `SwapPreviewModal.tsx` / `SwapTxReceiptBox.tsx`:**
   - Surface compact **`30D What-If ($100 -> $X)`** Gigerenzer/Kahneman counterfactual pill inside `ScoreTelemetryCard` (`0` added cards).
   - Surface **`MEV Safe-Slippage Guide`** + human-readable **`Decoded Program Intent`** checklist (`Verified Programs · 0 SetAuthority/Approve traps`) inside `SwapPreviewModal` / `SwapTxReceiptBox`.
3. **`PayView.tsx`:**
   - Add live **Address Poisoning Vanity Similarity Guard** comparing typed recipient against connected wallet / known presets (middle-digit highlight underline + `[data-testid="poisoning-warning"]`).
4. **Vitest + Component Smoke Verification:** Ensure all new domain & formatting outputs pass localization (`USD/VND/EUR/GBP/CAD/AUD/PHP`) cleanly (`INV-09`).
- **Gate:** `npm run check:arch` exits `0`.

---

### Slice 5 — End-to-End Dual-Theme & Security Release Audit (`ClearGecko v8.0`)
**Verification Checklist Before Commit/Deploy:**
1. **`npm run check:arch`:** `0` lint/max-lines/depcruise/tsc errors; Vitest `>= 46` tests passing 100%.
2. **`npm run build`:** Next.js `0` errors/warnings cleanly.
3. **`npm run test:live` (Port `3001`):** Expanded live checks covering `/api/health?mode=deep`, `/api/preflight` (`decodedIntent`), `LP Lock`, `MEV Slippage`, and `INV-01..INV-12`.
4. **Playwright E2E Dual-Theme Audit (`1440×900` Light + Dark & `390×844` Mobile Light + Dark):**
   - Test instant `ThemeToggle` persistence across page reload (`0` FOUC / `0` hydration console warnings).
   - Assert Dark Mode computed WCAG `>= 4.5:1` contrast, `#FFFFFF` quiet-zone background behind Solana Pay QR code, `driver.js` & `@floating-ui` readability in Dark Mode, Mobile `<= 100px` header, `0` horizontal overflow, and regenerate `README.md` screenshots (`<= 4` showcase PNGs including Dark Mode preview!).
   - Inspect ALL regenerated PNGs cleanly via `read_file`.
5. **Cleanup & Release:** Sync `README.md` (`v8.0`), `DEMO_SCRIPT.md`, `NOTES.md`; kill port `3001` (`listen3001=0`); run secret/brand scan (`GeckoShield=0`, `tracked=.env.example`); commit cleanly authored by `KhánhDz <vichuyen.123@gmail.com>`; push `origin main` -> report to `Coordinator Tổng`.
