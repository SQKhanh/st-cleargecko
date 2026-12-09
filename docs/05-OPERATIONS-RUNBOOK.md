# Operations, CoinGecko Quota Model & Scale Runbook (`05-OPERATIONS-RUNBOOK.md`)

> **Document Status:** `Implemented (ClearGecko v7.0 — Telemetry, Deep Health & Resilient Caching Live)`  
> **Upstream Dependencies:** CoinGecko Analyst API (`pro-api.coingecko.com/api/v3`), Solana Mainnet JSON-RPC (`SOLANA_RPC_URL`), Jupiter Swap & Quote API v1 (`lite-api.jup.ag/swap/v1`).

---

## 1. Day-1 Developer Onboarding

### 1.1 Prerequisites & Environment Rules
- **Runtime:** Node.js `>= 20` (production-verified on `v26.2.0`), `npm`, Git.
- **Secret Discipline:** **NEVER** commit, `cat`, or echo `.env*` files or API keys into terminal logs/commits. Copy from template cleanly:
  ```powershell
  # Windows PowerShell 5.1 (use `;`, never `&&`)
  Copy-Item .env.example .env.local
  ```
- **Required Variables (`.env.example`):**
  - `COINGECKO_API_KEY` *(server-only; read ONLY in CoinGecko adapter via `x-cg-pro-api-key`)*
  - `COINGECKO_API_TIER` *(`pro` for Analyst/Pro endpoints, `demo` for free Dev sandbox)*
  - `SOLANA_RPC_URL` *(`https://api.mainnet-beta.solana.com` or dedicated Helius/Triton RPC in prod)*
  - `NEXT_PUBLIC_APP_URL` *(production canonical URL `https://st-cleargecko.vercel.app`; no `localhost` fallbacks in server outputs)*
- **Strict Port Ownership:** Always bind local ClearGecko dev/prod servers to **`3001`** (`npm run dev` / `npm run start`), leaving `3002+` free for sibling apps. Always stop background `3001` processes cleanly before commit/handoff.

### 1.2 Mandatory Codebase Reading Order (Post-Refactor Clean Layers)
1. [docs/01-PRD.md](01-PRD.md) & [docs/03-ARCHITECTURE.md](03-ARCHITECTURE.md) — understand invariants `INV-01..INV-10` first.
2. `src/lib/types.ts` & `src/lib/constants.ts` — domain DTO contracts, protected symbols, regulated allowlist, sample wallets.
3. Scoring & formatting core (`src/lib/shield-score.ts` → target `src/domain/*`).
4. Upstream adapters (`coingecko.ts`, `solana.ts`, `jupiter.ts`, `cache.ts` → target `src/adapters/*`).
5. Route handlers (`src/app/api/*`) & Playwright / Vitest tests (`tests/*`, `scripts/verify_live.mjs`).

### 1.3 Standard Verification Commands (CI & Local Gate)
```powershell
npm test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }         # 24+ unit tests (Vitest, <1s)
npm run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }     # ESLint strict (0 warnings/errors)
npm run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }    # Next.js TypeScript + prod build (0 warnings)
npx next start -p 3001                                            # In background or second terminal
npm run test:live                                                 # 26+ live SSR/API/OG/Red-Team checks
```

---

## 2. CoinGecko Analyst API Quota & Cost Modeling

### 2.1 Plan Constraints (Verified Specification)
- **Tier:** CoinGecko Pro **Analyst Plan** (`pro-api.coingecko.com/api/v3`, header `x-cg-pro-api-key`).
- **Rate Limit:** **`500` requests/minute (RPM)**.
- **Monthly Budget:** **`500,000` call credits/month** (`1 API call = 1 credit`; **HTTP `4xx` and `5xx` errors still consume credits!**).

### 2.2 Per-Flow Call Cost (`v6.1` Measured Baseline vs `v7.0` Optimized)

| User Flow | `v6.1` Cold CoinGecko Calls | Primary Reason / Fan-Out | `v7.0` Target Cold Cost | Cache TTLs |
|---|---|---|---|---|
| **Token Shield** (`/api/shield/[mint]`) | **`7–9` calls** | 7 parallel Wave 1 + `ohlcv` + `coin_profile` Wave 2 | **`6–8` calls** *(skip OHLCV/chart if dead invalid mint)* | `30s` (`trades`) to `300s` (`coinProfile`) |
| **Wallet Safety** (`/api/wallet/[addr]`) | **`3–28` calls** (typ. `14`, worst `27–28`) | Wave 1 `balances + pnl + rates` (3) + Wave 2 fires **up to 12 `info` + 12 `overview` N+1 calls**! | **`3–8` calls** *(shared token-registry lookup + batch `/token_price`, fetch `overview` ONLY for suspicious `>= $50`)* | `45s` (`balances`) to `120s` (`tokenInfo`) |
| **Guarded Solana Pay** (`/api/pay/quote`) | **`1–4` calls** | `rates` + `overview` + `info` + `topHolders` | **`1–4` calls** *(shared with Shield warm cache)* | `45s–60s` |
| **Discovery & Chart / Search** | `5` (`/discover`), `1` (`/chart`), `1` (`/search`) | Global market endpoints | **`5` / `1` / `1`** *(shared across ALL users via global key)* | `45s–120s` |

### 2.3 DAU Load Projections & Threshold Triggers

Assume an average consumer session executes `2` token checks (`~16` cold CG eq.), `1` search (`1`), `1` chart switch (`1`), `0.5` wallet scans (`~7` cold `v6.1` / `~3` `v7.0`), `0.5` pay quotes (`~1.5`), plus shared discovery: **`~28` cold CG calls/DAU (`v6.1`)** vs **`~22` cold CG calls/DAU (`v7.0`)**.

| Traffic Tier | Uncached Credits / Day & Month | At `60%` Cache Hit (Process-Local `v6.1`) | At `85%` Shared Redis Cache + `v7.0` Wallet Opt. | Capacity Verdict & Required Action |
|---|---|---|---|---|
| **`100 DAU`** *(Hackathon / Early Beta)* | `2,800/day` → `84,000/mo` | `~33,600/mo` (`6.7%` quota) | `~10,000/mo` (`2.0%` quota) | **Comfortably safe** on single serverless instance + in-memory LRU cache. |
| **`1,000 DAU`** *(Organic Launch Spike)* | `28,000/day` → `840,000/mo` *(Exceeds 500K!)* | `~336,000/mo` (`67%` quota — risky on cold lambda splits!) | **`~99,000/mo` (`19.8%` quota)** | **Must deploy shared Redis/KV + singleflight coalescing** and fix `v6.1` `cgGet` so `429/5xx` never caches `null` or triggers retries without jitter. |
| **`10,000 DAU`** *(Viral Growth)* | `280,000/day` → `8.4M/mo` | `~3.36M/mo` *(Quota exhaustion + `500 RPM` throttling!)* | `~990,000/mo` *(Still exceeds 500K Analyst credits ~2×)* | **Requires Redis + Wallet N+1 removal** (`>= 92%` shared hit-rate on tokens/discovery = `~450k/mo`) **OR upgrade CoinGecko Growth tier (2M+ credits/mo, 1,000 RPM)**. |

> **Critical `v6.1` Bug Warning:** In `src/lib/coingecko.ts` (`L61–63`), HTTP `429` returns `{ data: null }` cleanly instead of throwing—which populates `memoryStore` with empty `null` entries for `30–300s` AND fails to serve `staleStore`! Fixing this immediately prevents cascading blank UI states during quota bursts.

---

## 3. Observability, Health Check & Structured Telemetry Contract

### 3.1 Production Health Endpoint (`/api/health`)
Current `/api/health/route.ts` (`16` lines) returns only static JSON + boolean existence checks. Upgrade (`v7.0`) to a fast, secret-safe diagnostics contract (`Cache-Control: no-store`):
- **`mode=shallow` (default uptime monitor, `0` upstream calls):** `{ ok: true, service: "ClearGecko", version, cacheEntries, rateBuckets, uptimeSec }`.
- **`mode=deep` (manual operator verify, non-secret):** runs lightweight parallel probes (`COINGECKO_API_KEY` `/ping`, Solana RPC `getSlot`, Jupiter `quote` on `BONK -> USDC`) returning `{ ok, checks: { coingecko: { status, ms }, solanaRpc: { slot, ms }, jupiter: { ms } } }`—**zero URLs, keys, or stack traces emitted**.

### 3.2 Structured JSON Server Logging
Every route failure and slow upstream call (`> 1,500ms`) MUST log strictly structured JSON cleanly scrubbable by Vercel/Datadog without exposing PII/secrets:
```json
{
  "ts": "2026-12-09T17:30:00.000Z",
  "level": "warn",
  "route": "/api/wallet/[address]",
  "reqId": "cg-9a4f1c",
  "durationMs": 1240,
  "cgCalls": 14,
  "cacheHits": 9,
  "staleServed": false,
  "error": "Upstream [redacted] returned HTTP 429"
}
```
- **Forbidden in logs:** `x-cg-pro-api-key`, query tokens (`api_key=`), raw full `SOLANA_RPC_URL` if custom Helius/Alchemy key embedded in URL path, user `IP` plaintext (hash or truncate IPv4 last octet if logged).

---

## 4. Failure Modes & Incident Playbook

| Incident Scenario | Detection Signal | Automated App Behavior (Degraded Mode) | Immediate Operator Remediation |
|---|---|---|---|
| **1. CoinGecko `429 Too Many Requests` or `5xx` Outage** | Spike in `cgGet` HTTP `>= 429`; rising `staleServed=true` logs. | **Must serve `staleStore` snapshot (up to `15m` old)** rather than caching `null` (`v7.0` fix); tighten API rate-limit temporarily; non-critical panels (30D Holders, Discover Radar) return graceful empty state instead of crashing verdict. | Check CoinGecko dashboard RPM & monthly credits; verify `/api/discover` & `/api/actions` have active rate-limit guards (`v6.1` gap!); flush runaway bots or upgrade tier. |
| **2. Solana Mainnet RPC Lag / `429` Timeout** | `rpcCall` > `5000ms` abort or JSON-RPC `-32005` / HTTP `429`. | Rotate automatically across `SOLANA_RPC_URLS` fallback list (primary dedicated RPC -> public mainnet backup, missing in `v6.1`); serve `staleStore` for mint authority if recently seen, or explicitly mark `"Onchain RPC Unverified"` (`never` mark authority Safe!). | Set `SOLANA_RPC_URL` to dedicated Helius/Triton/QuickNode endpoint in Vercel env; redeploy `/health?mode=deep`. |
| **3. Jupiter `lite-api` Down / Unroutable Spike** | `fetchJupiterQuote` fails across both mirrors (`api.jup.ag` / `lite-api.jup.ag`). | Display clear `"Live Jupiter exit quote temporarily unavailable — cannot confirm swap exit"` (`never` fabricate `$250` cash-out!); **Solana Pay `buildPayQuote` pauses volatile token settlement safely** (fail-closed except native `USDC`). | Verify Jupiter v1 status; if endpoint URL changed, update `JUPITER_QUOTE_MIRRORS` in adapter config & deploy hotfix. |
| **4. New Zero-Day Spoof Ticker / Token-2022 Exploit** | Community/monitor reports fake token imitating major asset (`JLP`, `TRUMP`, `BONK`) OR malicious `TransferHook` exploit. | Unlisted non-canonical assets hitting volume/concentration caps already drop below `<= 30`; `simulateTransaction` catches hook execution errors (`v7.0`). | Append canonical mint to `CANONICAL_PROTECTED_SYMBOLS` or blocklisted extensions cleanly in `src/lib/constants.ts`; push hotfix (`~60s` Vercel build); re-run Golden Corpus suite. |
| **5. `COINGECKO_API_KEY` Rotation / Compromise Alert** | Suspected exposure OR planned monthly key hygiene. | N/A | Generate new key in CoinGecko Dev Portal -> update Vercel Production/Preview env vars -> redeploy -> revoke compromised key -> verify `git log --all -p` & `/api/health`. |

---

## 5. Scale & Evolution Roadmap (Phase-Gated)

1. **Phase 1 — Architectural Cleanup & Security Parity (Current Freeze Unlock Target):**
   - Split all 6 god-files (`> 800` lines) cleanly into `domain/` + `adapters/` + `services/` + modular `features/` (`<= 250–350` lines/file).
   - Fix **6 high-leverage correctness bugs**: `cgGet` 429 stale-fallback bug, bounded `1,000`-key LRU + singleflight cache, complete rate-limit + `sanitizePublicError` on `/api/discover` & `/api/actions`, `isRegulatedEntity` cryptographic mint allowlist (`INV-03`), `buildPayQuote` Token-2022 `PermanentDelegate`/`TransferFee` enforcement (`INV-07`), and `TradeSimulator`/`SwapPreviewModal`/`ComparePanel` UX & keyboard fixes + URL routing sync (`/shield/[mint]`).
2. **Phase 2 — High-Value Real Solana Capabilities (No Surface Bloat):**
   - Add **Real Solana `simulateTransaction` Pre-Flight Verification** in `SwapPreviewModal` + optional connected wallet `signAndSendTransaction` execution (displaying verified balance deltas & program log status cleanly).
   - Add **Empty ATA Rent Reclamation Scanner & Batch `CloseAccount` Builder** inside `My Wallet` (`solana.ts` captures `uiAmount === 0` + `lamports` -> surfaces `"Reclaim 0.042 SOL across 21 empty accounts"` at `0%` fee!).
   - Expand Token-2022 parsing to `TransferHook`, `TransferFeeConfig` BPS scaling, `DefaultAccountState`, and `MintCloseAuthority`; optimize `My Wallet` batch pricing to eliminate N+1 CoinGecko calls.
3. **Phase 3 — Production Scale (`> 1,000 DAU`):**
   - Swap process-local `CacheProvider` to **Upstash Redis** + global rate-limit counters without altering a single domain/service line.
   - Add automated cron Golden Corpus regression testing live mainnet tokens (`BONK`, `NVDAx`, `LIBRA`, `JUP6Lkb...` `$171M ETH`) + Lighthouse & Sentry/OpenTelemetry observability.
