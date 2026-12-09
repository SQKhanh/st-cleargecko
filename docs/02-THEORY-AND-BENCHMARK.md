# Theory, Threat Landscape & Prior Art Benchmark (`02-THEORY-AND-BENCHMARK.md`)

> **Document Status:** `Spec-Driven Engineering Freeze (Research Baseline v6.1 -> v7.0)`  
> **Scope:** Grounding ClearGecko's algorithms, security guardrails, and UX standards in Solana Token-2022 protocol mechanics, AMM liquidity math, account-rent economics, pre-flight simulation security, consumer fintech psychology, and an honest benchmark against incumbent tools.

---

## 1. Solana SPL & Token-2022 On-Chain Threat Taxonomy

Unlike ERC-20 smart contracts where transfer behavior lives inside arbitrary Solidity code, **legacy SPL Token** (`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`) enforces fixed instruction semantics parameterized primarily by `mintAuthority` and `freezeAuthority`. **Token-2022** (`TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb`) breaks this simplicity by attaching modular **Mint & Account Extensions**, several of which introduce severe consumer fund-loss vectors if unregulated:

| Primitive / Vector | Mechanism & Protocol Ground Truth | Why Consumers Lose Money | ClearGecko Target Guardrail (`v6.1` Gap -> `v7.0` Spec) |
|---|---|---|---|
| **`MintAuthority` (Active)** | Holder can arbitrarily inflate circulating supply to `u64::MAX`, collapsing token spot value instantly via AMM arbitrage. | Spot chart looks healthy right before creator mints 1B tokens and drains pools. | **Hard cap `<= 55`**, critical pillar flag unless verified institutional issuer allowlist (e.g., Circle USDC, Paxos PYUSD). |
| **`FreezeAuthority` (Active)** | Holder can flip any holder's Associated Token Account (`ATA`) to `Frozen`, permanently blocking swaps, transfers, or burns ("selective honeypot"). | Buyer enters trade cleanly, cannot sell back while insiders dump. | **Hard cap `<= 30` (`HIGH_RUG_RISK`)** + **hard block in Solana Pay** (`safetyBlocked = true`) unless regulated allowlist. |
| **`PermanentDelegate` (Token-2022)** | Assigns a global authority directly on the mint capable of **transferring or burning any balance from any user wallet or vault PDA without owner signature**; holders cannot revoke this privilege. | Malicious creators can seize customer wallets or drain DEX vaults after purchase. | **Currently (`v6.1`):** capped `<= 35` on Shield, **but MISSING in `buildPayQuote`!** **`v7.0`:** enforce Pay block + allowlist check. |
| **`TransferHook` (Token-2022)** | Forces execution of an arbitrary external Solana program (`ExtraAccountMetaList`) on every token transfer. | Hook can revert only sell/liquidation routes (stealth honeypot), siphon balance via CPI, or reject transfers for un-whitelisted buyers (`DoS`). | **Currently MISSING in `v6.1` (`solana.ts` L129)!** **`v7.0`:** detect extension in `getAccountInfo`, penalize unverified hooks `<= 35`, and verify live via `simulateTransaction`. |
| **`TransferFeeConfig` (Token-2022)** | Deducts percentage basis points (`transferFeeBasisPoints`, max `maximumFee`) atomically on every transfer. | Stealth 50–99% sell tax causes buyers to receive pennies on exit despite clean price charts. | **Currently checks boolean `hasTransferFee` (`-2` pts only, ignoring BPS!)**. **`v7.0`:** parse BPS; `>= 500 bps` (5%) caps caution `<= 45`, `>= 2,000 bps` caps `<= 25` + Pay block. |
| **`DefaultAccountState` / `MintCloseAuthority` / `NonTransferable`** | Newly created ATAs start frozen (`Frozen`), mint can be closed cleanly, or tokens are soulbound/non-transferable. | Recipients receive assets that immediately revert on movement or burn cleanly away. | **Currently MISSING!** **`v7.0`:** parse extensions from `jsonParsed` / extension array & surface deterministic blockers. |
| **Canonical Homoglyph & Ticker Spoofing** | Deployers either substitute non-Latin Unicode homoglyphs (Cyrillic/Armenian `ՍЅᎠТ`) OR reuse canonical ticker symbols (`ETH`, `USDT`, `BONK`) on counterfeit mints. | Users searching by name pick fake lookalikes or receive counterfeit drops. | Cross-script Unicode regex + canonical protected symbol table (`CANONICAL_PROTECTED_SYMBOLS`). |
| **Wash-LP Fake Liquidity Spoof Airdrop** | Scammers airdrop worthless counterfeit tokens (`HVsTZQ...` labeled `ETH` showing `$171.06M`) into victim wallets and seed an illiquid wash pool showing fake `$101M` TVL reserve while keeping **$0 genuine 24h volume** (`gt_score ~ 22`) and zero Jupiter exit route. | Victim sees "$171M" net worth inflation or clicks fake "claim/swap" phishing links (`ScamSniffer` / `Bitquery` documented vector). | **Closed in `v6.0`:** `detectSpoofSymbol` triggers even above `$500K` reserve whenever `volume24hUsd < $10,000`; `classifyPhantomSpoofAirdrop` quarantines fake NAV cleanly. |
| **Dusting & Address Poisoning** | Bots monitor outgoing transfers and send `0.000001` dust from lookalike vanity addresses matching first/last 4–5 characters so victims copy-paste poisoned history. | Next user transfer accidentally sends life savings to lookalike vanity address. | Strict full-address Base58 validation + explicit UI dust disclosure + upcoming anti-vanity history warning. |

---

## 2. Exit Liquidity Reality vs Paper Mark-to-Market Valuation

Traditional portfolio trackers calculate net worth via **Paper Mark-to-Market**:

$$\text{NAV}_{\text{paper}} = \sum_{i} \text{balance}_i \times P_{\text{spot}, i}$$

This equation assumes **infinite market depth at infinitesimal size** ($\Delta q \to 0$) and symmetric buy/sell execution. On Solana AMMs (constant product $x \cdot y = k$, CLMM concentrated ticks, or thin PumpSwap pools), realized cash-out value degrades nonlinearly once exit size $q$ approaches pool base depth $x$:

$$\text{Slippage}_{xy=k}(q) \approx \frac{q}{x + q} \quad \implies \quad \text{CashOut}_i = \text{Quote}_{\text{Jupiter}}(\text{balance}_i,\; \text{mint}_i \to \text{USDC})$$

**Observed Real-World Evidence from ClearGecko's Mainnet Audit (`LIBRA`):**
- Nominal Paper Metrics: CoinGecko `listed = true` (`libra-5`), pool reserve `~$328.4K`, spot `$0.001383`.
- Naive Checklist Scanner Verdict: Mint Authority revoked ✓, Freeze Authority revoked ✓, `$328K` LP ✓ — **looks borderline safe to a beginner.**
- ClearGecko Empirical Reality Check: Top 10 wallets hold **`98.8%`**, 24h volume collapsed to **`$142.90`**, and live Jupiter `$250` Buy → Sell simulation returns **`No Exit Route`** (`sellable = false`), exposing **`-83%+` wallet liquidity haircut** on real mainnet bagholder wallet `2bFsDx...`.

Furthermore, in portfolio valuation, combining multi-source spot feeds (`CoinGecko Wallet API` + `Jupiter USDC sell quotes`) creates a subtle mathematical trap: **positive DEX quote tick variance** (Jupiter bidding 0.1% above CoinGecko's 60s cached spot) can make $\text{CashOut} > \text{Paper}$, confusing consumers into thinking illiquid pools create "free arbitrage profit". ClearGecko enforces **$\text{RealCashOut} \le \text{Paper}$** by syncing native SOL against live CoinGecko spot and isolating feed tick noise (`feedDeltaUsd`) from genuine liquidity loss (`liquidityHaircutUsd`).

---

## 3. Solana Account Storage Economics (`Rent-Exempt Lifecycle`)

Unlike Ethereum where zeroing an ERC-20 balance incurs only storage-slot gas overhead without locked ETH collateral, **Solana requires every live Account (`ATA`, 165 bytes) to hold a refundable lamport deposit** so validators retain state in memory without rent eviction:

| Account Era / Type | Locked Deposit | Recoverability Mechanism | Consumer Reality |
|---|---|---|---|
| **Legacy SPL Token ATA (165 bytes)** | **`0.00203928 SOL`** (`2,039,280` lamports) | `spl-token close` (`CloseAccount` instruction) returns **100%** of lamports to owner wallet once token balance reaches strict `0` (`tx fee ~0.000005 SOL`). | A moderately active user trading 50–150 memecoins silently locks **0.10–0.30 SOL** across forgotten empty accounts. |
| **Updated Standard ATA (`SIMD-0437`) & Surplus** | **`0.00148844 SOL`** on newly initialized accounts | Older open accounts retain `0.00203928 SOL`; surplus can be recovered without closing via `WithdrawExcessLamports`, or fully reclaimed once balance `= 0` via `CloseAccount`. | Existing ecosystem cleaners (`Sol Incinerator`, `SOLTidy`, `Solflare` cleaner) charge ~`5%` cut or tips; ClearGecko's `0% fee` architecture can expose exact reclaimable SOL cleanly alongside safety checks! |

> **Current `v6.1` Gap:** `src/lib/solana.ts` (`L199`) executes `if (!mint || !Number.isFinite(uiAmount) || uiAmount <= 0) continue;`, throwing away **100%** of empty ATA metadata and lamport sums during every wallet scan!

---

## 4. Pre-Flight Transaction Simulation Architecture (`Blowfish` / `Blockaid` Model)

Because Solana transactions bundle multiple arbitrary Cross-Program Invocations (`CPIs`) atomically, industry security engines (`Blowfish`, `Blockaid`, `Pocket Universe`) interpose a **Pre-Flight Sandbox Pipeline** between transaction creation and wallet signature:

1. **Serialize Unsigned Payload** (`VersionedTransaction` or legacy transaction from DEX/dApp).
2. **Execute Sandboxed Mainnet State Fork via `simulateTransaction` RPC**:
   - Required safe flags: `sigVerify: false` (unsigned preview), `replaceRecentBlockhash: true` (prevents stale blockhash errors during preview), `encoding: "base64"`, `accounts: { addresses: [...userATAs, userSolWallet], encoding: "jsonParsed" }` (computes exact post-vs-pre state delta!).
   - Inspect outputs: `value.err` (would revert—catches frozen ATAs, missing Token-2022 `ExtraAccountMetaList`, insufficient rent), `value.unitsConsumed`, `value.logs`, `value.accounts` (exact SOL & token deltas), and `innerInstructions` (exposes hidden authority transfers or unauthorized `Approve`/`SetAuthority` drainer loops).
3. **Target SLA & Known Threats:** Interactive previews target `< 300ms` heuristic verification (`Blockaid` architecture benchmark). Security architects must also respect **anti-simulation traps** (malicious contracts branching on clock/slot conditions so simulation succeeds cleanly while broadcast drains funds—mitigated partially by ClearGecko's static contract authority + liquidity gate BEFORE simulation even runs!).

---

## 5. Consumer Psychology & Fintech UX Foundations

1. **Mitigating Alert Fatigue (`Nielsen Norman Group`):**  
   When scanners color 90% of normal tokens amber/red for trivial reasons (`USDC` labeled unsafe because Circle controls `MintAuthority`, or Token-2022 `NVDAx` penalized for institutional RWA compliance), users learn to ignore all warnings—causing real catastrophic losses on genuine traps (`LIBRA`). ClearGecko solves this through **contextual semantic severity tiers** (Green Safe / Amber Caution / Red Hard Gate) and **Regulated Asset Recognition**.
2. **Progressive Disclosure (`Jakob Nielsen / Wise / Stripe`):**  
   Keep 80% consumer decision tasks (`verdict`, `$250 cash-out`, `3-bullet summary`, `safe action`) on **Level 1**, while deferring technical audits (`6-pillar metrics`, `HTTP latency receipts`, `Raw Blink JSON`, `Top Holders`, `Trading Radar`) to **Level 2/3** accordions/drawers.
3. **NN/g Heuristic #9 — Diagnostic + 3-Part Error Recovery (`Stripe` Pattern):**  
   Errors MUST appear directly adjacent to the offending input (`proximity`), avoid opaque technical codes (`500` / `ERR_QUOTE_FAIL`), and furnish an **immediate 1-click constructive recovery** (e.g., ClearGecko's `Solana Pay Blocked` card explaining *why* `LIBRA` failed, showing zero broken QR, and offering 1-click `Switch to USDC / SOL / BONK`).
4. **Radical Fee & Spread Transparency (`Wise` Principle):**  
   Separate protocol/app fee (`$0.00 / 0% ClearGecko fee`) from underlying FX/DEX liquidity loss (`$249.66` out of `$250 = -0.1%`), displayed in the user's native fiat mental model before commitment.

---

## 6. Protocol Standards (`Solana Pay` & `Solana Actions / Blinks v2`)

- **Solana Pay Transfer Request URI:**  
  `solana:<recipient>?amount=<decimal_units>&spl-token=<mint>&label=<label>&message=<msg>&memo=<memo>`  
  (`spl-token` omitted for native SOL; `amount` scaled cleanly to UI decimals; strict Base58 recipient enforcement avoids misdirected settlements).
- **Solana Actions & Blinks v2 (`Dialect` / Solana Foundation Spec):**
  - Domain manifest `/actions.json` mapping paths to `/api/actions/*` with open CORS (`Access-Control-Allow-Origin: *`, `X-Action-Version: 2.1.3`, `X-Blockchain-Ids: solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`).
  - `GET` returns typed action metadata (`icon`, `title`, `description`, `label`, linked action buttons with parameter inputs); `POST` accepts `{ account }` and returns base64-encoded signable `transaction` + human `message`.
  - Dialect's `https://dial.to/?action=<URL-encoded>` provides universal unfurl previews governed by the **Dialect Actions Registry** allow-list.

---

## 7. Fair Prior Art Benchmark Matrix

| Product / Standard | Core Job Solved Well (What ClearGecko Adopts / Respects) | Real Blind Spot / Consumer Gap | ClearGecko Defensible Edge (`v6.1` -> `v7.0`) |
|---|---|---|---|
| **RugCheck.xyz** | Deep forensic mint authority checks, insider/bundler detection, LP lock analysis, fast free scanning. | Shows checklists & raw insider percentages with **no live Jupiter `$250` Round-Trip exit value**, no local fiat pricing (`VND/EUR`), no US RWA market-hours context, and no Solana Pay / Swap execution guardrails. | Converts static flags into **live cash-out dollars (`$249.66 vs No Exit Route`)**, enforces hard safety caps (`LIBRA 28/100`), prevents false red flags on regulated RWA/stablecoins, and extends directly into guarded Pay & Actions. |
| **Phantom + Blowfish / Blockaid** | Best-in-class wallet signing interception (`<300ms`), state-delta previews, known drainer/phishing domain blocklists. | **Only fires *after* the user has already picked a token, opened a DEX, built a swap, and hit Confirm.** Does NOT prevent aping into illiquid listed rugs (`LIBRA` has valid swap math if tiny size yet zero meaningful liquidity), nor audit full wallet rent/haircut hygiene in advance. | **Pre-decision prevention + execution combined:** screens discovery, cash-out depth, equity market hours, wallet spoofs, AND (`v7.0`) pairs Jupiter quotes with `simulateTransaction` delta checks before signing even starts. |
| **Jupiter Shield / Strict List** | Fast token-list curation + impersonator warnings inside Solana's #1 liquidity aggregator; multi-route optimization. | Binary Strict vs Unverified warnings cause **alert fatigue** on legitimate new tokens/RWAs; lacks plain-English narrative, multi-currency Pay checkout, or holistic wallet Paper-vs-Cash-Out & spoof airdrop quarantine. | Complements Jupiter Quote/Swap API v1 with a consumer-grade 6-pillar plain-English explanation layer, 7-fiat localization, weekly wallet safety/PnL hygiene, and merchant Solana Pay protection. |
| **Birdeye / DexScreener** | Comprehensive real-time multi-DEX OHLCV, trader flows, whale wallets, pool creation telemetry. | **Built for pro traders, overwhelming for consumers:** dense 10-pane UI, complex terminology (`FDV`, `Slippage bps`), no consumer safety gate or pre-sign plain-English receipt. | Applies **NN/g Progressive Disclosure** over live CoinGecko/GeckoTerminal Pro data: `Level 1` 2-second Safe/Caution/High-Risk verdict + Wise receipt, keeping charts & live trades cleanly tucked in `Level 2`. |
| **Wise / Stripe (Off-Chain UX North Star)** | Radical fee/FX transparency (`Wise`), clear visual hierarchy, inline fail-closed validation with 3-step recovery (`Stripe`). | Fiat-only rails; zero on-chain SPL/Solana programmability. | Brings **exact Wise/Stripe consumer ergonomics** to Solana: local fiat checkout, explicit `0% ClearGecko fee`, fail-closed recipient checks, and calm plain-English diagnostics. |
| **Solana Ecosystem Hackathon Peers (Checklist Dashboards)** | CoinGecko API wrappers showing coin price charts, Trending tables, or simple Jupiter swap links. | Thin pass-through UIs exposing raw numbers with zero adversarial defense against wash-LP spoof airdrops, illiquid rugs, invalid typos, or mobile overflow. | **Spec-driven consumer protection engine:** CoinGecko provides 13+ live endpoints, while ClearGecko independently enforces 10 formal safety invariants, full local fiat parity, anti-spoof quarantine, and zero-error Red-Team rigor. |
