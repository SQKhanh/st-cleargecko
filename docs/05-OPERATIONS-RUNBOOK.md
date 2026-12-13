# Operations, CoinGecko Quota Model & Scale Runbook (`05-OPERATIONS-RUNBOOK.md`)

> **Document Status:** `ClearGecko v13.2 Complete Runbook (Two-Sided <= 7.5s Route Budget / <= 2.5s Jupiter Cluster Cap, Drift Batch Endpoint, Upstash & Multi-RPC Resilience)`  
> **Upstream Dependencies:** CoinGecko Analyst API (`pro-api.coingecko.com/api/v3` w/ bounded retry), Solana Mainnet JSON-RPC (`SOLANA_RPC_URL` + multi-mirror `2,800ms`-per-attempt / `8,000ms`-total deadline failover), Jupiter Quote & Swap v1 (`lite-api.jup.ag/swap/v1` w/ `503` degradation).

---

## 1. Runtime Posture & Architecture Verification Gate

### Mandatory CI / Local Gate (`npm run check:arch`)
Every commit in `v8.0` runs:
1. `npm run lint` — ESLint enforcing global **`max-lines <= 300`** (skip blank/comments, `0` bypass suppressions) across **100%** of `src/**/*.{ts,tsx}`.
2. `npx depcruise src --config .dependency-cruiser.cjs` — verifying `0` circular deps and strict layer isolation (`domain` -> pure, `adapters` -> gateway only, `features/components/hooks` -> never importing `adapters`/`services`).
3. `npx tsc --noEmit` — strict TypeScript check (`0` errors).
4. `npm test` — full Vitest suite (`INV-01..INV-12`, adapters, preflight, tx-decoder, MEV slippage, poisoning check, telemetry).

### Zero-Leakage Secret Hygiene Rules
- `COINGECKO_API_KEY` (`x-cg-pro-api-key`) and custom RPC keys NEVER enter `NEXT_PUBLIC_*`, error responses (`sanitizePublicError`), or `telemetry.ts` JSON logs.
- `GET /api/health` (`shallow`) returns `0` upstream probes (`version`, `cache`, `uptimeSec`); `GET /api/health?mode=deep` runs non-secret parallel probes against CoinGecko, Solana RPC (`getSlot`), and Jupiter (`quote`), returning strict boolean + timing telemetry (`0` URLs/keys emitted).

---

## 2. CoinGecko Analyst Quota Model (`v7.0` Baseline -> `v8.0` Zero-Call Discipline)

- **Tier Constraints:** CoinGecko Pro **Analyst Plan** — **`500 RPM`**, **`500,000` call credits / month**.
- **`v8.0` Zero-Extra-Call Guarantee:** Every new `v8.0` capability MUST maintain or further reduce CoinGecko credit consumption per DAU:

| `v8.0` Enhancement | Data Source Used | Added CoinGecko Calls | Added Solana RPC Calls |
|---|---|---|---|
| **Dual Light/Dark Theme (`ThemeToggle`)** | Client CSS variables + `localStorage` | **`0`** | **`0`** |
| **LP Burn / Lock Check (`lockedLiquidityPct`)** | Already fetched inside `/tokens/{mint}/pools` payload | **`0`** | **`0`** |
| **Token-2022 `Pausable` / `ScaledUiAmount` / `InterestBearing` / `TransferHook.authority`** | Already fetched inside `getAccountInfo` (`jsonParsed`) | **`0`** | **`0`** |
| **MEV Safe-Slippage Recommender** | Already fetched `reserveUsd` + `priceImpact250` + `ohlcv48h` | **`0`** | **`0`** |
| **30D `$100` Counterfactual (`Gigerenzer/Kahneman`)** | Already fetched `coinProfile.change30dPct` | **`0`** | **`0`** |
| **Human-Readable Pre-Sign Tx Intent Decoder** | Offline `@solana/web3.js` instruction deserialization on server | **`0`** | **`0`** |
| **Address Poisoning Vanity Check** | Pure local Base58 string analysis in `src/domain/validation/poisoning.ts` | **`0`** | **`0`** |
| **Resulting Quota Per DAU** | Same `~22` cold credits/DAU (`v7.0`) -> **`~99,000/mo` at `1,000 DAU`** with shared Upstash Redis (`~19.8%` Analyst budget) | **Zero Quota Inflation** | **Zero Latency Bloat** |

---

## 3. Operational Edge & Failure Recovery Matrix (`v8.0`)

| Incident Scenario | Automated App Behavior (`v8.0`) | Operator Verification |
|---|---|---|
| **Jupiter timeout or HTTP 503** | Show an unverified estimate and retry. Do not restore the original snapshot after a failed recheck or count a missing wallet quote as a confirmed loss. | Verify the selected mint and amount, then retry. |
| **CoinGecko `429` / `5xx`** | `cgGet` throws -> `cachedFetch` serves verified `staleStore` up to `15m`; structured warning emitted once cleanly (scrubbed of URLs/keys). | `GET /api/health?mode=deep` -> check `coingecko.ok` & `cache.staleEntries`. |
| **Solana RPC timeout / mirror fail** | Multi-endpoint fallback in `src/adapters/solana/rpc.ts`; unknown authority marked explicitly `rpcVerified: false` (never falsely rated Safe); `tx-decoder` still parses static instructions even if live `simulateTransaction` times out. | Set dedicated `SOLANA_RPC_URL` in Vercel env; check `checks.solanaRpc.slot`. |
| **Abrupt Token-2022 `Pausable` / `ScaledUiAmount` launch** | Immediate deterministic cap (`paused <= 20`, mutable `pauseAuthority <= 50`) + Solana Pay hard block (`INV-11`) + consumer UI-scaling banner. | Zero manual hotfix needed unless adding verified institutional exempt mint to `REGULATED_ASSETS_BY_MINT`. |
| **Dark Mode Optical QR Scan Issue** | Prevented structurally by `INV-12` (`bg-white p-3.5` quiet zone isolated from `.dark` tokens). | Playwright Dark Mode check verifies `#ffffff` computed background behind `<img alt="Solana Pay QR Code">`. |
| **Browser Console / Hydration Flash** | Pre-hydration inline script applies `.dark` synchronously; `ThemeToggle` waits for mount before rendering stateful icon; `<html suppressHydrationWarning>`. | Playwright asserts `0` hydration console warnings in Dark & Light modes. |
