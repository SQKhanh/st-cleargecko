import React from "react";
import Link from "next/link";
import { ArrowLeft, Database, ShieldCheck } from "lucide-react";
import { CoinGeckoAttribution } from "@/components/shared/CoinGeckoAttribution";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";

export default async function MethodologyPage({
  searchParams,
}: {
  searchParams?: Promise<{ mint?: string }>;
}) {
  const sp = searchParams ? await searchParams : {};
  const backMint = sp?.mint && isValidSolanaAddress(sp.mint.trim()) ? sp.mint.trim() : null;
  const backHref = backMint ? `/shield/${backMint}` : "/";
  const pillars = [
    {
      name: "1. Creator Permissions",
      weight: "25 pts",
      source: "Solana Mainnet RPC (getAccountInfo jsonParsed)",
      details:
        "Verifies directly onchain whether Mint Authority (ability to print extra supply) and Freeze Authority (ability to lock buyer wallets) are permanently revoked, and checks Token-2022 extensions such as permanent delegates or transfer fees. Regulated stablecoins (USDC/USDT/PYUSD) and GT-verified Tokenized Stocks (NVDAx, TSLAx, SPYx) are fairly identified as regulated institutional issuers.",
    },
    {
      name: "2. Liquidity & Pool Maturity",
      weight: "25 pts",
      source: "CoinGecko Analyst API (/tokens/{mint}/pools)",
      details:
        "Evaluates total USD liquidity reserve across Solana DEX pools (Orca, Raydium, Meteora, PumpSwap), oldest active pool age, and FDV-to-Liquidity ratio to detect ultra-thin pools prone to sudden price crashes.",
    },
    {
      name: "3. Whale Concentration & 30-Day Holder Momentum",
      weight: "15 pts",
      source: "CoinGecko Analyst API (/tokens/{mint}/top_holders, /holders_chart & /info)",
      details:
        "Analyzes Top 1 and Top 10 wallet ownership percentages, total holder count, and 30-day holder growth trend via holders_chart. Unindexed brand-new launches receive a transparent neutral-cautious score rather than fabricated metrics.",
    },
    {
      name: "4. Recent Buy vs Sell Activity",
      weight: "10 pts",
      source: "CoinGecko Analyst API (/tokens/{mint}/trades — 300 trades)",
      details:
        "Computes buy/sell order count ratio, net USD flow, and largest single sell transaction across the latest 300 live DEX trades.",
    },
    {
      name: "5. Real Swap Execution & Exit Cost",
      weight: "15 pts",
      source: "Jupiter Quote API v1 (/swap/v1/quote)",
      details:
        "Benchmarks live price impact for $50, $250, and $1,000 swaps and runs live Buy → Immediate Sell round-trip simulations to uncover asymmetric liquidity or hidden transfer fees.",
    },
    {
      name: "6. Identity & Transparency",
      weight: "10 pts",
      source: "CoinGecko Analyst API (/tokens/{mint}/info & /coins/{id})",
      details:
        "Checks official CoinGecko catalog listing, verified websites, social channels (X/Telegram/Discord), GeckoTerminal verification score, and safety flags.",
    },
  ];

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#F7F8F7] text-slate-900">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6 sm:py-4">
          <Link
            href={backHref}
            className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Back to ClearGecko</span>
          </Link>
          <div className="flex items-center gap-2.5">
            <ThemeToggle alwaysLarge />
            <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600" />
            <span className="text-sm font-bold">ClearGecko Methodology</span>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full min-w-0 max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <section className="max-w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
            <Database className="h-3.5 w-3.5" />
            Zero Mock Data · 100% Verifiable Scoring
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-[-0.025em] sm:text-3xl">
            How ClearGecko Scores Solana Tokens (0–100)
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Every score in ClearGecko is calculated deterministically from live
            onchain Solana RPC state, real-time CoinGecko Analyst API market data,
            and executable Jupiter v1 swap quotes. No scores or balances are ever
            fabricated.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-[10px] border border-slate-200/80 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between">
                <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-xs font-bold text-white">SAFE TO SWAP</span>
                <span className="text-xs font-semibold text-slate-500 tabular-nums">75 – 100</span>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                Controls locked (or verified issuer), healthy pool liquidity, and low swap impact.
              </p>
            </div>
            <div className="rounded-[10px] border border-slate-200/80 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between">
                <span className="rounded-md bg-amber-500 px-2 py-0.5 text-xs font-bold text-white">CAUTION</span>
                <span className="text-xs font-semibold text-slate-500 tabular-nums">45 – 74</span>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                Moderate liquidity, concentrated holders, or elevated slippage — size small.
              </p>
            </div>
            <div className="rounded-[10px] border border-slate-200/80 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between">
                <span className="rounded-md bg-rose-600 px-2 py-0.5 text-xs font-bold text-white">HIGH RUG RISK</span>
                <span className="text-xs font-semibold text-slate-500 tabular-nums">0 – 44</span>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                Active freeze/mint authority, lookalike spoof ticker, or ultra-thin exit liquidity.
              </p>
            </div>
          </div>
        </section>

        <section className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          {pillars.map((p) => (
            <div key={p.name} className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">{p.name}</h2>
                <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700 tabular-nums">
                  Max {p.weight}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                {p.details}
              </p>
              <div className="mt-2 text-[11px] font-semibold text-emerald-700">
                Live Source: {p.source}
              </div>
            </div>
          ))}
        </section>

        <section className="max-w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">
            Wallet Paper Value vs Instant Cash-Out &amp; Historical DEX PnL
          </h2>
          <p className="mt-2 break-words text-xs leading-relaxed text-slate-600">
            ClearGecko&apos;s Wallet Digest combines CoinGecko&apos;s exclusive Wallet Balances (
            <code className="font-mono text-[11px] break-all sm:break-normal">/onchain/wallets/&#123;address&#125;/balances</code>) and
            Wallet PnL (<code className="font-mono text-[11px] break-all sm:break-normal">/onchain/wallets/&#123;address&#125;/pnl</code>)
            with Solana Mainnet RPC account verification and live Jupiter v1 sell quotes across
            your top holdings. Paper valuations that lack DEX exit liquidity are flagged with an
            explicit liquidity haircut.
          </p>
          <p className="mt-2.5 text-[11px] font-medium text-slate-500">
            Attribution &amp; Independence Notice: CoinGecko provides live market, holder, pool,
            and wallet data; all 0–100 Shield Scores, wallet hygiene ratings, and verdicts are
            computed independently by ClearGecko.
          </p>
        </section>

        <section className="rounded-2xl border border-rose-200 bg-rose-50/60 p-5">
          <h2 className="text-sm font-bold text-rose-950">
            Hard Safety Caps, Fund Protection &amp; Spoof Defense
          </h2>
          <ul className="mt-2 space-y-1.5 text-xs text-rose-900">
            <li>• Honeypot flag detected → capped at ≤ 15/100 (HIGH RUG RISK).</li>
            <li>• Unicode homoglyph / lookalike spoof ticker → capped at ≤ 20/100.</li>
            <li>• No executable $250 exit route or &gt;25% round-trip slippage collapse → capped at ≤ 28/100 (HIGH RUG RISK).</li>
            <li>• Extreme non-regulated insider concentration (Top 10 &gt; 90% or Top 1 &gt; 60%) or Active Freeze Authority → capped at ≤ 30/100 (HIGH RUG RISK).</li>
            <li>• Unregulated Permanent Delegate, Mutable Transfer Hook, or Effective Liquidity &lt; $5,000 → capped at ≤ 35/100 (HIGH RUG RISK).</li>
            <li>• Token-2022 Transfer Fee ≥ 5% → capped at ≤ 45/100; Unregulated Pause Authority → ≤ 50/100; Active Unregulated Mint Authority → ≤ 55/100.</li>
            <li>• Newly launched DEX pool (&lt; 24 hours old) → capped at ≤ 64/100 (PROCEED WITH CAUTION, never SAFE TO SWAP); pool &lt; 72 hours old → ≤ 72/100.</li>
            <li>• Solana Pay Guardrails → Uses live Shield assessment to hard-block QR creation for HIGH RUG RISK, &lt;$5K liquidity, frozen, spoofed, or extreme-concentration tokens, and refuses silent fallback on invalid recipients or amounts.</li>
            <li>• Zero-Fee Read-Only Guarantee → ClearGecko charges 0% swap/pay fees and never requests blind off-chain signatures.</li>
          </ul>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-slate-500">
          <CoinGeckoAttribution compact />
          <Link href="/" className="inline-flex min-h-[44px] items-center font-semibold text-emerald-700 hover:underline sm:min-h-0">
            Return to Live Scanner →
          </Link>
        </footer>
      </main>
    </div>
  );
}
