# Theory, Threat Landscape & Prior Art Benchmark (`02-THEORY-AND-BENCHMARK.md`)

> **Document Status:** `ClearGecko v8.0 Upstream Deep Research Baseline`  
> **Scope:** Grounding ClearGecko's `v8.0` security engine, MEV slippage guard, behavioral economics framing, and dual-theme UI standards in primary protocol specs, 2024–2026 Solana incident telemetry, behavioral science research, and WCAG accessibility engineering.

---

## 1. Solana & Token-2022 Threat Landscape (Protocol Ground Truth)

Legacy SPL Token (`Tokenkeg...`) restricts risk largely to `mintAuthority` and `freezeAuthority`. **SPL Token-2022** (`TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb`) encodes TLV (Type-Length-Value) Mint and Account extensions returned inside Solana JSON-RPC `getAccountInfo` (`encoding: "jsonParsed"`) under `result.value.data.parsed.info.extensions`:

| Vector / Extension | Protocol & On-Chain Telemetry Ground Truth | Real Consumer Exploit / Risk | ClearGecko Guardrail (`v7.0` -> `v8.0`) |
|---|---|---|---|
| **`Pausable` (`pausable`)** | Official Token-2022 `PausableConfig` (`extension: "pausable"`, `{ authority, paused }`). Grants a designated pause authority the power to **globally halt every transfer, mint, and burn across all wallets simultaneously**. | Even when per-account `freezeAuthority === null`, a compromised or malicious `pauseAuthority` can flip `paused: true` and lock all holders + AMM vaults indefinitely. | **`v7.0`: NOT parsed.** **`v8.0`:** Parse `pausable` (`paused`, `authority`); **`paused === true` hard caps `<= 20` + blocks Swap & Solana Pay (`INV-11`)**; active `authority` caps `<= 50` unless allowlisted in `REGULATED_ASSETS_BY_MINT`. |
| **`ScaledUiAmount` (`scaledUiAmount`) & `InterestBearing` (`interestBearingConfig`)** | Official Token-2022 UI scaling extensions (`multiplier`, `effectiveTimestamp`, `rate`). Alters **cosmetic UI token balances** without changing raw atomic ledger balances on chain. | Per Solana Token-2022 documentation, dApps/oracles mixing raw vs scaled balances misprice deposits; malicious creators can tweak `multiplier` abruptly to spoof "x100 airdrop gains" or create UI/pool valuation arbitrage. | **`v7.0`: NOT parsed.** **`v8.0`:** Parse `scaledUiAmount` & `interestBearingConfig`; surface explicit consumer warning badge (`"UI-Scaled Balance — check cash-out before pricing"`), penalize un-exempt arbitrary multipliers. |
| **`TransferHook` (`transferHook`) Upgradeability** | Executes external program via CPI (`programId`) requiring dynamic `ExtraAccountMetaList`. Also exposes `authority` field in `jsonParsed`. | Even if a hook passes simulation today, if `transferHook.authority !== null`, the deployer can **swap or upgrade hook rules tomorrow** to siphon funds or revert exits (`UnknownGravity` / `Solana StackExchange` documented pattern). | **`v7.0`:** detects presence cleanly (`<= 35`). **`v8.0`:** additionally parses `transferHook.authority` & `programId`, warning consumers cleanly when hook authority remains mutable. |
| **`TransferFeeConfig`, `PermanentDelegate`, `DefaultAccountState`, `MintCloseAuthority`, `NonTransferable`** | Deducts `transferFeeBasisPoints` atomically, authorizes arbitrary wallet debits (`PermanentDelegate`), freezes new ATAs (`DefaultAccountState`), or burns mint state. | Stealth `50–99%` exit taxes or balance confiscation. | **Implemented in `v7.0`:** parsed via `fetchSolanaMintSecurity`, tiered caps (`>= 500 bps <= 45`, `>= 2,000 bps <= 25`), enforced in `INV-07` Solana Pay parity. |
| **LP Burn / LP Lock vs Revoked Authorities** | Revoking Mint & Freeze ONLY prevents supply inflation and wallet freezing — **it does NOT prevent deployer LP withdrawal** on Raydium AMM/CPMM/CLMM (`Position NFTs`), Orca Whirlpools, or Meteora DLMM if LP tokens remain unburned (`1111...1111` / Raydium Burn & Earn escrow) or unlocked. | CoinGecko Onchain API exposes `locked_liquidity_percentage` directly per pool, yet naive apps show "$300K liquidity" without stating whether `0%` or `100%` is burned/locked. | **`v7.0`: parsed into `PoolSummary.lockedLiquidityPct` but UNUSED in scoring/UI!** **`v8.0`:** Integrate `lockedLiquidityPct` into Pillar 2 (`Liquidity & Pool Lock`) + Verdict warning if pool age `< 7d` and `lockedLiquidityPct < 50%`. |

---

## 2. Solana MEV / Sandwich Economics & Safe-Slippage Guard

Empirical studies covering 2024–2025 Solana order flow (*Sandwiched.me*, *Bitquery*, *Helius*) establish concrete consumer damage numbers:

- **Scale of Extraction:** Across a 16-month window (early 2024 – mid 2025), sandwich bots extracted **$370M – $500M** from Solana DEX users; roughly **96%** of later attacks targeted volatile memecoins (e.g., Pump.fun / PumpSwap pools).
- **Slippage Amplification (`14×` Multiplier):** Following Jito's March 2024 public mempool shutdown, bots migrated into private RPC relays and wide multi-slot arbitrage. Trades configured with loose slippage (**`20% – 50%`**) suffered sandwich extraction at up to **14× the rate** of tight-slippage swaps (`< 3%`).
- **Aggregator Precedent (Jupiter Ultra V3 `RTSE`):** Jupiter's **Real-Time Slippage Estimator (`RTSE`)** replaced blind static tolerances with dynamic volatility + depth-calibrated slippage caps combined with protected execution routing (`Jupiter Beam`).

### ClearGecko `v8.0` Safe-Slippage Recommender Model
Unlike DEX terminals that bury a tiny gear icon with `1% / 5% / 20%`, ClearGecko computes an explicit consumer recommendation (`recommendSafeSlippageBps`):

$$\text{RecommendedBps} = \text{clamp}\!\Big(\big\lceil \text{Impact}_{usd} \times 100 \big\rceil + \text{VolatilityBufferBps}(|\Delta_{48h}|,\; \text{reserveUsd}),\; 30,\; 300\Big)$$

- **Deep liquid majors** (`reserveUsd >= $500K`, calm OHLCV range) → **`30–50 bps` (`0.3%–0.5%`)**, preventing unnecessary MEV headroom.
- **Volatile mid-caps** (`$50K–$500K`) → **`80–150 bps` (`0.8%–1.5%`)**.
- **Thin high-impact pools** where safe exit requires `> 300 bps` (`3%+`) → Trigger explicit **"High MEV / Sandwich Risk"** warning instead of quietly recommending `15%` bot-bait slippage!

---

## 3. Address Poisoning (`4.5M+` Wallets Hit) & Human-Readable Tx Decoding

### 3.1 Solana Address Poisoning (Dust Transfer Lookalikes)
Because Base58 Solana public keys (`32–44` chars) are visually opaque, users typically skim only the first 4 and last 4 characters. *Bitquery* telemetry documented campaigns automating vanity-address creation (`< 20s` per lookalike) and dusting over **4.5 million Solana wallets** with `$0` or `0.000001` SOL/SPL transfers so victims accidentally copy-paste the poisoned lookalike from transaction history.
- **`v8.0` Defense Layer (`PayView` & `WalletView`):**
  1. Never trust pasted history blindly — detect and alert whenever an entered recipient matches the connected wallet or known sample/preset prefix+suffix (`>= 3` prefix & `>= 3` suffix chars) while differing in the middle characters (**Vanity Lookalike Poisoning Screen**).
  2. Highlight exact **middle characters** visually (`first4 · [highlighted-middle] · last4`) in critical Pay confirmation & Wallet summary cards so users can visually compare middle segments in < 1 second.

### 3.2 Pre-Sign Human-Readable Instruction Decoding (`Blowfish` / `Blockaid` / `Lighthouse` Pattern)
Merely printing `"Transaction Built (696B)"` or `[15,205 CU]` + raw logs fails non-technical consumers. Inspired by `Blowfish`, `Blockaid`, and `Phantom Lighthouse` transaction assertions:
- Decode the actual `Transaction` / `VersionedTransaction` **static account keys + compiled instruction program IDs** right on the server during `/api/preflight` (returning `decodedIntent`):
  - **Program Allowlist Recognition:** Identify human labels (`Jupiter v6 Aggregator`, `System Program`, `SPL Token`, `Token-2022`, `Compute Budget`) vs **Unknown External Program**.
  - **Dangerous Instruction Opcode Scan:** Explicitly assert `0` unexpected `SetAuthority`, `Approve`, `Transfer` (outside Swap/FeePayer scope), or non-empty-ATA `Burn` opcodes — surfacing a green check badge (`"Verified Programs Only · No Hidden SetAuthority / Approve Drainers"`).

---

## 4. Behavioral Economics for Consumer Retention (`Gigerenzer` & Counterfactuals)

| Behavioral Principle | Research Foundation | ClearGecko `v8.0` Consumer Design (Without Bloat) |
|---|---|---|
| **Natural Frequencies & Concrete Outcomes (`Gerd Gigerenzer`)** | Gigerenzer's empirical risk-literacy studies prove people accurately judge absolute cash outcomes & counts (*"$250 buys 130M tokens; selling now returns $249.53; top 10 wallets own 99 out of 100 tokens"*) far better than abstract probabilities (*"5% slippage / skewed Gini"*). | Pair pillar metrics with **cash outcomes** and natural proportions (`"99 of 100 tokens in Top 10"`, `"Loser traps: -$208 lost on a $250 test"`) directly in `Plain-English Safety Summary` and `TradeSimulator`. |
| **Loss Framing & Counterfactual Regret Anchor (`Kahneman & Tversky`)** | Prospect Theory shows concrete gains/losses vs a familiar benchmark anchor sharpen comprehension twice as fast as raw `%` telemetry. | Add a compact **30-Day Counterfactual Pill** inside `ScoreTelemetryCard`: `"$100 30d ago -> $88.50 today"` computed purely from `coinProfile.change30dPct` (`0` extra API calls). |
| **Calm Retention Loops** | Returning for **Utility & Protection**, not FOMO terminal noise (`Adherence to <= 4 Zones`). | Live auto-refreshed `WatchlistBar` chips (with 24h delta + `score` badge), quick `Compare vs...` challenger, and 1-tap `Reclaim Idle SOL Rent` turn casual one-off token scans into weekly portfolio hygiene visits. |

---

## 5. Dual-Theme Engineering & Physical-Digital Contrast Standards

- **Anti-Halation Dark Palette (`WCAG 2.1 AA >= 4.5:1`):** Pure black (`#000000`) causes halation blur for astigmatic readers (~`35–40%` of adults). `v8.0` adopts **Obsidian Slate (`#0B0F17` canvas / `#111827` surface / `#1E293B` elevated panel)** pairing crisp `#F8FAFC` primary ink (`> 14:1` contrast) and `#94A3B8` secondary ink (`> 5.8:1` contrast), while brightening dark-mode emerald/amber/rose foreground tokens (`#34D399`, `#FBBF24`, `#FB7185`) so **every pill, badge, tooltip, chart axis, and `driver.js` step clears `>= 4.5:1` contrast**.
- **Physical QR Scannability Rule (`Quiet Zone Guarantee`):** Standard optical scanners fail frequently on color-inverted (white-on-black) QR codes. Even when ClearGecko is switched to Dark Mode, the Solana Pay QR frame **MUST strictly preserve a `#FFFFFF` canvas with >= `16px` (`>= 4` module) crisp white quiet zone** inside the dark invoice card (`bg-white p-3.5 rounded-2xl shadow-md`).
- **Zero-FOUC Hydration:** Next.js 15 App Router + React 19 requires `<html suppressHydrationWarning>` paired with a synchronous blocking inline theme script in `<head>` setting `.dark` before first paint from `localStorage("cleargecko_theme")` (`light` default for Stripe/Wise brand continuity, optional `dark` / `system`), eliminating white-to-dark flash on page load.

---

## 6. Updated Prior Art Benchmark (`v8.0` Edge)

| Product | Strongest Capability | Remaining Consumer Gap | ClearGecko `v8.0` Defensible Moat |
|---|---|---|---|
| **RugCheck.xyz** | Deep SPL authority, bundler & LP lock forensics. | Abstract checklists; `0` live Jupiter round-trip cash-out; no local fiat (`VND/EUR`); no US stock clock; no Solana Pay / Swaps; no rent reclaim. | **End-to-end decision + execution:** translates flags + `Pausable`/`ScaledUiAmount` + `LP Lock` into cash outcomes, recommends MEV Safe Slippage, simulates & decodes txs, blocks unsafe Solana Pay, and reclaims empty ATA rent at `0%` fee. |
| **Phantom + Blowfish / Blockaid / Lighthouse** | `< 300ms` wallet firewall simulation & phishing blocklists right at signing time. | **Post-decision only** — triggers AFTER user already found token, entered risky slippage, and clicked Swap; doesn't screen listed illiquid traps (`LIBRA`) or audit portfolio cash-out/PnL in fiat ahead of time. | **Pre-decision + Pre-sign protection combined** in a zero-login web app + shareable OG cards + Blinks v2, accessible in both Daytime Light Mode and Nighttime Obsidian Dark Mode. |
