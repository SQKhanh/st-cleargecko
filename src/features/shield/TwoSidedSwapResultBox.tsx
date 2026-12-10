"use client";

import React from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { formatFiatValue, formatTokenAmount } from "@/domain/format/fiat";
import type {
  SwapSideSecuritySummary,
  TwoSidedFiatCostSummary,
} from "@/domain/pay/two-sided-quote";
import type { DecodedTxIntent, FiatCurrency } from "@/domain/types";

export interface TwoSidedSwapResponseData {
  blocked: boolean;
  quoteAvailable: boolean;
  routeSummary: string | null;
  slippageBps?: number;
  inputSide: SwapSideSecuritySummary;
  outputSide: SwapSideSecuritySummary;
  costSummary: TwoSidedFiatCostSummary | null;
  decodedIntent: DecodedTxIntent | null;
  swapTransaction: string | null;
  intentNote: string;
  fiatRates: Record<FiatCurrency, number>;
  fetchedAt: string;
}

interface TwoSidedSwapResultBoxProps {
  data: TwoSidedSwapResponseData;
  fromMint: string;
  toMint: string;
  currency: FiatCurrency;
  connectedWallet: string | null;
  sending: boolean;
  txSig: string | null;
  onConnectWallet: () => Promise<string | null>;
  onRefresh: () => void;
  onSignAndSend: () => Promise<void>;
}

export function TwoSidedSwapResultBox({
  data,
  fromMint,
  toMint,
  currency,
  connectedWallet,
  sending,
  txSig,
  onConnectWallet,
  onRefresh,
  onSignAndSend,
}: TwoSidedSwapResultBoxProps) {
  const jupUrl = `https://jup.ag/swap/${fromMint}-${toMint}`;

  return (
    <>
      <div className="grid grid-cols-2 gap-2 text-xs">
        {[data.inputSide, data.outputSide].map((side) => {
          const tone = side.blocked
            ? "border-rose-200 bg-rose-50/70 text-rose-900"
            : side.verdictColor === "emerald"
              ? "border-emerald-200 bg-emerald-50/60 text-emerald-950"
              : "border-amber-200 bg-amber-50/60 text-amber-950";
          return (
            <div key={`${side.role}:${side.mint}`} className={`rounded-2xl border p-2.5 ${tone}`}>
              <div className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
                {side.role === "input" ? "From Side" : "To Side"}
              </div>
              <div className="mt-0.5 flex items-center justify-between font-bold">
                <span className="truncate">{side.symbol}</span>
                <span className="font-mono text-[11px]">{side.score}/100</span>
              </div>
              <div className="mt-0.5 text-[11px] font-medium">{side.verdictLabel}</div>
            </div>
          );
        })}
      </div>

      {data.blocked ? (
        <div
          data-testid="two-sided-safety-block"
          className="rounded-2xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900"
        >
          <div className="flex items-center gap-1.5 font-bold">
            <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
            Swap Blocked by Two-Sided Safety Gate
          </div>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px]">
            {[...data.inputSide.warningReasons, ...data.outputSide.warningReasons].map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      ) : data.costSummary ? (
        <div
          data-testid="two-sided-cost-box"
          className="space-y-1.5 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs"
        >
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>Route: {data.routeSummary || "Jupiter Direct"}</span>
            <span>Impact: {data.costSummary.priceImpactPct.toFixed(2)}%</span>
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-slate-600">You Pay ({data.inputSide.symbol})</span>
            <span className="font-bold text-slate-900 tabular-nums">
              {formatFiatValue(data.costSummary.paidUsd, currency, data.fiatRates)} ·{" "}
              {formatTokenAmount(data.costSummary.paidTokensUi, data.inputSide.symbol)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Slippage &amp; Fees</span>
            <span
              className={`font-semibold tabular-nums ${
                data.costSummary.effectiveCostPct > 2 ? "text-amber-700" : "text-slate-700"
              }`}
            >
              {data.costSummary.effectiveCostUsd >= 0 ? "-" : "+"}
              {formatFiatValue(
                Math.abs(data.costSummary.effectiveCostUsd),
                currency,
                data.fiatRates
              )}{" "}
              ({data.costSummary.effectiveCostPct >= 0 ? "-" : "+"}
              {Math.abs(data.costSummary.effectiveCostPct).toFixed(2)}%)
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 pt-1.5">
            <span className="font-semibold text-slate-700">
              Net Received ({data.outputSide.symbol})
            </span>
            <span className="font-bold text-emerald-700 tabular-nums">
              {formatFiatValue(data.costSummary.receivedUsd, currency, data.fiatRates)} ·{" "}
              {formatTokenAmount(data.costSummary.receivedTokensUi, data.outputSide.symbol)}
            </span>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          {data.intentNote}
        </div>
      )}

      {!data.blocked && (
        <div
          data-testid="two-sided-intent-box"
          className={`rounded-2xl border p-3 text-xs ${
            data.decodedIntent && data.decodedIntent.dangerousOps.length > 0
              ? "border-rose-200 bg-rose-50 text-rose-900"
              : "border-emerald-200 bg-emerald-50/70 text-emerald-950"
          }`}
        >
          {data.decodedIntent ? (
            data.decodedIntent.dangerousOps.length === 0 ? (
              <div>
                <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                  Pre-Sign Intent Clear: 0 SetAuthority · 0 Approve · 0 Hidden MintTo/NonceAuth
                </div>
                <div className="mt-1 text-[11px] text-emerald-900/80">
                  {data.decodedIntent.instructionCount} instructions ·{" "}
                  {data.decodedIntent.programLabels.join(" · ") || "Jupiter Swap"}
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-1.5 font-bold text-rose-800">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
                  Dangerous Instructions Detected
                </div>
                <div className="mt-1 text-[11px]">
                  {data.decodedIntent.dangerousOps.join(" · ")}
                </div>
              </div>
            )
          ) : (
            <div className="text-[11px] text-slate-700">{data.intentNote}</div>
          )}
        </div>
      )}

      {txSig && (
        <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span className="truncate font-mono">{txSig}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {data.swapTransaction && connectedWallet && !data.blocked ? (
          <button
            type="button"
            disabled={sending}
            onClick={() => void onSignAndSend()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            <Wallet className="h-3.5 w-3.5" />
            {sending ? "Signing..." : "Sign & Send Verified Swap"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void (connectedWallet ? onRefresh() : onConnectWallet())}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Wallet className="h-3.5 w-3.5 text-emerald-600" />
            {connectedWallet ? "Re-Decode Tx Intent" : "Connect Wallet to Sign"}
          </button>
        )}
        <a
          href={jupUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          Open Pair on Jupiter
          <ArrowUpRight className="h-3.5 w-3.5" />
        </a>
      </div>
    </>
  );
}
