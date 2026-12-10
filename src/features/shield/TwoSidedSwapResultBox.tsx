"use client";

import React from "react";
import { ArrowUpRight, CheckCircle2, ShieldAlert, ShieldCheck, Wallet } from "lucide-react";
import { formatFiatValue, formatTokenAmount } from "@/domain/format/fiat";
import type { SwapSideSecuritySummary, TwoSidedFiatCostSummary } from "@/domain/pay/two-sided-quote";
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
  data, fromMint, toMint, currency, connectedWallet, sending, txSig, onConnectWallet, onRefresh, onSignAndSend,
}: TwoSidedSwapResultBoxProps) {
  const jupUrl = `https://jup.ag/swap/${fromMint}-${toMint}`;

  return (
    <>
      <div className="grid grid-cols-2 gap-2 text-xs">
        {[data.inputSide, data.outputSide].map((side) => {
          const tone = side.blocked
            ? "cg-tone-risk"
            : side.verdictColor === "emerald"
              ? "cg-tone-safe"
              : "cg-tone-caution";
          return (
            <div key={`${side.role}:${side.mint}`} className={`rounded-md border p-2.5 ${tone}`}>
              <div className="text-[11px] font-semibold opacity-75">{side.role === "input" ? "From Side" : "To Side"}</div>
              <div className="mt-0.5 flex items-center justify-between font-bold">
                <span className="truncate">{side.symbol}</span>
                <span className="cg-code text-[11px]">{side.score}/100</span>
              </div>
              <div className="mt-0.5 text-[11px] font-medium">{side.verdictLabel}</div>
            </div>
          );
        })}
      </div>

      {data.blocked ? (
        <div data-testid="two-sided-safety-block" className="cg-tone-risk rounded-md border p-3 text-xs">
          <div className="flex items-center gap-1.5 font-bold">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            Swap Blocked by Two-Sided Safety Gate
          </div>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px]">
            {[...data.inputSide.warningReasons, ...data.outputSide.warningReasons].map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      ) : data.costSummary ? (
        <div data-testid="two-sided-cost-box" className="cg-inset space-y-1.5 p-3 text-xs">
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
            <span className={`font-semibold tabular-nums ${data.costSummary.effectiveCostPct > 2 ? "cg-ink-warn" : "text-slate-700"}`}>
              {data.costSummary.effectiveCostUsd >= 0 ? "-" : "+"}
              {formatFiatValue(Math.abs(data.costSummary.effectiveCostUsd), currency, data.fiatRates)} (
              {data.costSummary.effectiveCostPct >= 0 ? "-" : "+"}
              {Math.abs(data.costSummary.effectiveCostPct).toFixed(2)}%)
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-slate-200 pt-1.5">
            <span className="font-semibold text-slate-700">Net Received ({data.outputSide.symbol})</span>
            <span className="font-bold text-emerald-700 tabular-nums">
              {formatFiatValue(data.costSummary.receivedUsd, currency, data.fiatRates)} ·{" "}
              {formatTokenAmount(data.costSummary.receivedTokensUi, data.outputSide.symbol)}
            </span>
          </div>
        </div>
      ) : (
        <div className="cg-tone-caution rounded-md border p-3 text-xs">{data.intentNote}</div>
      )}

      {!data.blocked && (
        <div
          data-testid="two-sided-intent-box"
          className={`rounded-md border p-3 text-xs ${
            data.decodedIntent && data.decodedIntent.dangerousOps.length > 0 ? "cg-tone-risk" : "cg-tone-safe"
          }`}
        >
          {data.decodedIntent ? (
            data.decodedIntent.dangerousOps.length === 0 ? (
              <div>
                <div className="flex items-center gap-1.5 font-bold">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  Pre-Sign Intent Clear: 0 SetAuthority · 0 Approve · 0 Hidden MintTo/NonceAuth
                </div>
                <div className="mt-1 text-[11px] opacity-85">
                  {data.decodedIntent.instructionCount} instructions · {data.decodedIntent.programLabels.join(" · ") || "Jupiter Swap"}
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-1.5 font-bold">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  Dangerous Instructions Detected
                </div>
                <div className="mt-1 text-[11px]">{data.decodedIntent.dangerousOps.join(" · ")}</div>
              </div>
            )
          ) : (
            <div className="text-[11px] text-slate-700">{data.intentNote}</div>
          )}
        </div>
      )}

      {txSig && (
        <div className="cg-tone-safe flex items-center gap-1.5 rounded-md border p-2.5 text-xs">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="cg-code truncate">{txSig}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {data.swapTransaction && connectedWallet && !data.blocked ? (
          <button
            type="button"
            disabled={sending}
            onClick={() => void onSignAndSend()}
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            <Wallet className="h-3.5 w-3.5" />
            {sending ? "Signing..." : "Sign & Send Verified Swap"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void (connectedWallet ? onRefresh() : onConnectWallet())}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Wallet className="h-3.5 w-3.5 text-emerald-600" />
            {connectedWallet ? "Re-Decode Tx Intent" : "Connect Wallet to Sign"}
          </button>
        )}
        <a
          href={jupUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          Open Pair on Jupiter
          <ArrowUpRight className="h-3.5 w-3.5" />
        </a>
      </div>
    </>
  );
}
