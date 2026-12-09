# ClearGecko v7.0 — Spec-Driven Execution Plan (`06-EXECUTION-PLAN.md`)

> **Status:** `Completed (All 5 Atomic Slices Delivered — 0 Lint/DepCruise/TS/Test Violations)`  
> **Rule:** Every slice MUST leave `npm run check:arch` (`eslint` + `depcruise` + `tsc` + `vitest`) exiting `0` before commit. Zero `eslint-disable` bypasses for `max-lines`.

---

## Mandatory Mechanical Harness (`npm run check:arch`)

- **Command:** `npm run lint && npx depcruise src --config .dependency-cruiser.cjs && npx tsc --noEmit && npm test`
- **Rules enforced by `.dependency-cruiser.cjs`:**
  1. `no-circular`: zero circular dependencies across `src/**`.
  2. `domain-isolation`: `^src/domain` cannot import `react`, `next`, UI packages, `src/lib`, or `adapters/services/features/components/app/hooks`.
  3. `adapter-isolation`: `^src/adapters` cannot import `services/features/components/app/hooks` or `src/domain/scoring`.
  4. `ui-boundary`: `^src/(features|components|hooks)` cannot directly import `^src/(adapters|services)`.
- **Line Budget (`eslint` `max-lines`):** `<= 300` non-blank, non-comment lines per file across refactored modules (widening scope slice-by-slice to **100% of `src/**/*.{ts,tsx}`** by Slice 4).

---

## Atomic Slices (`1 Slice = 1 Green Commit`)

### Slice 1 — Harness Configuration & `src/domain/` Pure Core + Domain Invariants (`INV-01..INV-10`)
- Install `dependency-cruiser`, configure `.dependency-cruiser.cjs`, `eslint.config.mjs` (enforcing `max-lines <= 300` on `src/domain/**`), and `package.json` `check:arch`.
- Split `shield-score.ts` (`813`), `types.ts` (`323`), and `constants.ts` (`81`) into pure `src/domain/`:
  - `src/domain/types/{token,wallet}.ts` + `src/domain/types.ts`
  - `src/domain/constants.ts` (including explicit `REGULATED_ASSETS_BY_MINT` allowlist fixing `INV-03`)
  - `src/domain/format/fiat.ts` & `src/domain/validation/solana-address.ts`
  - `src/domain/scoring/{equity-session,spoof-quarantine,token-pillars,safety-caps}.ts` (adding Token-2022 `transferHook`, `hasDefaultFrozen`, `isNonTransferable`, `hasMintCloseAuthority`, tiered `transferFeeBps`)
  - `src/domain/pay/pay-policy.ts` (`evaluatePaySafetyGate` enforcing `INV-06` + `INV-07`)
  - `src/domain/wallet/wallet-policy.ts` (`computeWalletValuation` + BigInt `computeEmptyAtaRentSummary` for `INV-01`)
- Add unit tests proving every `INV-01..INV-10` rule cleanly.

### Slice 2 — `src/adapters/`, `CacheStore` Interface & 100% API Security Hygiene
- Extract `coingecko.ts` (`839`), `solana.ts` (`227`), `jupiter.ts` (`344`), `cache.ts` (`113`), `security.ts` (`76`) into clean `src/adapters/` + `src/infra/` (`<= 300` LOC each, enforced by ESLint).
- Implement pluggable `CacheStore` & `RateLimiter` interfaces: default **Bounded LRU (`1,000` keys) + Singleflight Coalescing + `15m` Stale-on-Error**, plus **`UpstashRedisCacheStore`** (auto-activated via `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`, documented in `.env.example`).
- Fix `cgGet` / `rpcCall` / `fetchJupiterQuote` to **throw on HTTP 429/5xx** so `staleStore` serves verified fallback instead of caching `null` for 300s.
- Apply `checkRateLimit` + `sanitizePublicError` to **100% of `/api/*` routes** (fixing `/api/discover`, `/api/actions/shield/[mint]`, `/api/health`); add `Cache-Control: public, s-maxage=30, stale-while-revalidate=120` to `/api/discover`.
- Upgrade `solana.ts` Token-2022 extension extraction + `BigInt` decimal shifts + RPC mirror rotation + empty ATA (`uiAmount === 0`) lamport scanning.

### Slice 3 — `src/services/` + `simulateTransaction` Pre-Flight & Safe Empty-ATA Rent Reclaim
- Split `shield-service.ts` (`1,004` LOC) into `src/services/{token-shield,wallet-audit,pay-quote,tx-preflight,rent-reclaim,provenance}.service.ts` (`<= 300` LOC each, enforced by ESLint).
- Enforce full Token-2022 parity (`hasPermanentDelegate`, `transferFeeBps`, `hasTransferHook`) inside `pay-quote.service.ts` (`INV-07`).
- Optimize `wallet-audit.service.ts` Wave 2 using batch `/token_price` first to cut CoinGecko fan-out bursts (`<= 8` calls typical), track explicit `ProviderCallResult` telemetry instead of string cache-key inspection, and scan zero-balance ATAs cleanly.
- Implement **`tx-preflight.service.ts`**: execute real Solana RPC `simulateTransaction` (`sigVerify: false`, `replaceRecentBlockhash: true`) returning compute units, program logs, and actual pre/post balance diffs via `/api/actions/shield/[mint]` / `/api/preflight`.
- Implement **Empty-ATA Rent Reclaim Transaction Builder** (`CloseAccount` ONLY where `uiAmount === 0` strictly—**never** `Burn` non-zero balances!) verified by `simulateTransaction`.

### Slice 4 — UI God-File Surgery (`<= 300` LOC/file Globally) & UX Contract Execution
- Widen ESLint `max-lines: 300` to **ALL `src/**/*.{ts,tsx}`**.
- Refactor `ShieldView.tsx` (`1,192`), `ClearGeckoApp.tsx` (`899`), `WalletView.tsx` (`840`), `PayView.tsx` (`559`), `SwapPreviewModal.tsx` (`340`), and `og-card`/`share-card` (`471`) into cohesive modules under `src/features/`, `src/components/shared/`, `src/hooks/`, and `src/lib/cards/` (`card-model.ts`).
- Deliver all `04-UX-CONTRACT.md` fixes: compress ShieldView to `<= 4` primary progressive zones, consolidate triple `$250` Exit sim, integrate `simulateTransaction` balance diff proof & optional connected signing in `SwapPreviewModal`, surface Safe Empty-ATA Rent Reclaim panel in `My Wallet`, fix `TradeSimulator` keyboard slider debouncing, sync `/shield/[mint]` browser URL, wire Blink `$25/$100` pills cleanly, fix `ComparePanel` dynamic search & prop sync, add `aria-modal`/Escape/focus trap, batch Watchlist price refresh, touch-friendly SVG charts (`useId()`), and fix `hideDust` label copy.

### Slice 5 — Telemetry, Living Docs Sync, Full Audit & Release (`ClearGecko v7.0`)
- Add structured JSON request telemetry (`reqId`, `durationMs`, `cacheHitRatio`, `staleServed`, redacted upstream counts) and `/api/health?mode=deep`.
- Sync `docs/01..06`, `README.md` (with direct Docs Architecture Index & v7.0 screenshots), `DEMO_SCRIPT.md`, `NOTES.md`.
- Run final `npm run check:arch`, `npm run build`, `npm run test:live`, Playwright Desktop & Mobile `390×844` audit, brand/secret/port checks, kill port `3001`, commit authored by `KhánhDz <vichuyen.123@gmail.com>`, and push `origin main`.
