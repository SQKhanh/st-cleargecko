# ClearGecko v10.0 — Production Hardening & UX Plan (`06-EXECUTION-PLAN.md`)

> **Document Status:** `Completed — ClearGecko v10.0 (Built on Verified v9.1 d8fe5b8)`  
> **Verification Evidence (`Post Final Edit`):** `npm run check:arch` (`exit 0`: `139` modules, `469` deps, `0` violations, `0` tsc errors, `61/61` Vitest), `npm run build` (`exit 0`, `21` routes + `34.5 kB` CSP Middleware), `npm run test:live` (`36/36`), Playwright Chromium E2E Light+Dark Desktop (`1440×900`) & Mobile (`390×844`) + `/methodology` (`0` console errors, `0` uncaught page errors, `0` CSP violations).
> **Mandatory Harness Rule:** Every slice MUST exit `0` on `npm run check:arch` (`eslint` `max-lines <= 300`, `depcruise`, `tsc --noEmit`, `vitest`) before committing cleanly as `KhánhDz <vichuyen.123@gmail.com>`. Zero `eslint-disable` bypasses.

---

## Atomic Slice Plan (`v10.0`)

### Slice 0 — Version Lock & `v10.0` SDD Constitution (`package.json` + `docs/01..06`)
- Bump `package.json` `"version"` -> `"10.0.0"`.
- Formalize `INV-17..INV-22` covering exact 32-byte Base58, fail-closed RPC/mint verification, Unicode NFKC/Bidi spoof defense, strict CSP/host allowlist, CDN cache headers, isolated search LRU, Multi-RPC retry + graceful degradation, `USDS`/`cbBTC`/`wETH`/`PYUSD`/`BERN`/`EmptyWallet` domain parity, Track-1 Beginner Accordion UX, race-safe client fetching, and `CloseAccount` Revert Copy-Tx lock.

### Slice 1 — Domain Hardening, Security Validators & Truthful Scoring (`src/domain/*` + `tests/v10-hardening.test.ts`)
1. `src/domain/validation/solana-address.ts`: Pure 32-byte Base58 decoder in `isValidSolanaAddress` (blocks regex-matching malformed keys like `"2222...2222"`).
2. `src/domain/validation/text.ts`, `src/domain/scoring/spoof-quarantine.ts`, `src/domain/constants.ts`: NFKC + zero-width/Bidi stripping + Fullwidth/Math/Latin-Extended confusable mapping; add `NVDAX, TSLAX, SPYX, USDS, CBBTC, WETH, EURC, JITOSOL, MSOL` to `CANONICAL_PROTECTED_SYMBOLS`; add `USDS`, `EURC`, `cbBTC`, `wETH`, `JitoSOL`, `mSOL`, `JLP` to `REGULATED_ASSETS_BY_MINT`.
3. `src/domain/types/{token,wallet}.ts`: Add `hardCaps?: HardCapApplied[]`, `degradedSources?: string[]`, `EMPTY_WALLET` verdict (`hygieneScore: null`), `walletCoverage` metrics (`inspectedCount`, `totalCount`, `inspectedValuePct`, `uninspectedCount`).
4. `src/domain/scoring/{creator-pillar,market-pillars,safety-caps}.ts`: Surface ALL detected Token-2022 extensions (`8/8` on `PYUSD`); rename LP unknown fallback to `"Unverified / Not Reported"`; prevent false `INSIDER_OR_FROZEN <= 30` on verified deep CoinGecko blue-chips (`>= $250K` liq, `>= $500K` vol, `< 1%` exit loss); enforce high-fee exit caps (`roundTrip >= 5%` -> `<= 48`, `>= 10%` -> `<= 38 HIGH_RUG_RISK` for `BERN`); populate full `hardCaps[]` array.
5. `src/domain/pay/pay-policy.ts`: Enforce `fiatAmount >= 0.01`, reject `0` / scientific `1e+21` in `buildSolanaPayUri`, align `USDS`/`cbBTC`/`wETH`.

### Slice 2 — Infra Security/Cache/CSP & Resilient Multi-RPC/CG/Tx-Decoder (`src/infra/*`, `src/adapters/*`, `next.config.ts`)
1. `src/infra/security.ts`: Scrub `"Solana error #"`, `"TypeError"`, `"SyntaxError"`, `"Cannot read properties of"`; prioritize `x-vercel-forwarded-for` > `x-real-ip` > `x-forwarded-for`; add `limit`/`remaining` + rate-limit header helper; add `readJsonBodyWithLimit(req, 16384)`.
2. `src/infra/cache.ts` & `src/infra/telemetry.ts`: Isolate `searchCacheStore` (`500` entries) from `defaultCacheStore`; fix coalesced `inflightRequests` `staleServed` propagation.
3. `next.config.ts` & `src/app/layout.tsx`: Strict CSP (`0` console violations), move `no-store` off public read GET routes onto mutation routes.
4. `src/adapters/solana/rpc.ts`, `src/adapters/coingecko/client.ts`: Multi-RPC mirrors + bounded retry/backoff; fail-closed `isSolanaExecutableAccount` throwing `UpstreamVerificationError(503)` + rejecting `parsed.type === "mint"`.
5. `src/adapters/solana/tx-decoder.ts` & `src/services/tx-preflight.service.ts`: `<= 4096` input cap, `SystemProgram` (`0, 1, 2, 11`), SPL/Token-2022 (`3, 4, 6, 8, 9, 12`), out-of-bounds `programIdIndex`, `tokenDeltaUi` & inner instructions.

### Slice 3 — Services Fault Isolation & API Route Hardening (`src/services/*`, `src/app/api/*`, `tests/v10-api-fault-injection.test.ts`)
1. `src/services/token-shield.service.ts`: Resilient `Promise.allSettled` on non-critical branches -> `degradedSources[]` (`0` cascading 500s).
2. `src/services/pay-quote.service.ts`: Fail-closed RPC executable/mint guard (`503`), `!onchainSec.rpcVerified` fallback gating, atomic/scientific URI guards.
3. `src/services/wallet-audit.service.ts` & `wallet-holdings.helper.ts`: Fail closed (`503`) if BOTH RPC and CG fail; `"EMPTY_WALLET"` (`hygieneScore: null`); `top25` inspection + `walletCoverage`.
4. Harden all API routes: `@/lib/*` removal, `16KB` POST JSON schema validation, CDN `Cache-Control` headers on public GETs (`s-maxage`), strict `resolveOrigin` host allowlist on Blink API, `version: "10.0.0"` on `/api/health`, `Transfer Fee %` + `Round-Trip Loss %` in `solana-actions.ts`.

### Slice 4 — Beginner-First Accordion UX, Race-Safe Fetch & Reclaim Lock (`src/features/*`, `src/components/*`, `src/lib/fetch-json.ts`)
1. `src/lib/fetch-json.ts` + `AbortController` + monotonic request IDs across shell/chart/compare/pay/wallet/modal; `"Retry"` CTAs; clear stale `report` on `400`/`404`; sync search input on Radar pick.
2. Track-1 Beginner-First `ShieldView` Accordion (`data-testid="technical-details-toggle"`), clear `blinkPayloadPreview` on `mint` change, show ALL `hardCaps[]`, show `"Unverified / Not Reported"` for unverified LP lock, fix OHLCV Volume currency unit formatting, show `walletCoverage`, add `SpeechBriefButton` fallback toast.
3. `QuarantineAndRentPanel.tsx`: Disable/hide `"Copy Unsigned CloseAccount Tx"` when `!reclaimPlan.preflight.ok`.
4. Sync `AppFooter.tsx` (`ClearGecko v10.0`), `README.md`, `DEMO_SCRIPT.md`, `NOTES.md`.

### Slice 5 — Production Build, Live Fault/E2E/Playwright Audit, Push & Handoff
- `npm run check:arch`, `npm run build`, live port `3001` `npm run test:live`, Playwright Light+Dark Desktop/Mobile (`0` CSP/console errors, HTML 502 retry, CloseAccount lock, Track-1 accordion), kill port `3001`, secret scan, push `origin/main` + update GitHub About + report `HEAD` SHA to Coordinator.
