"use client";

import React from "react";
import { Check, CheckCircle2, Copy, ShieldAlert, Terminal, Wallet } from "lucide-react";
import { formatTokenAmount } from "@/domain/format/fiat";
import type { SimulatePreFlightResult } from "@/domain/types";

export interface BuiltTxReceipt {
  transaction: string;
  message: string;
  dryRun: boolean;
  routeSummary: string | null;
  minOutUi: number | null;
  priceImpactPct: number | null;
  networkFeeSol: number;
  txBytes: number;
  preflight?: SimulatePreFlightResult | null;
}

interface SwapTxReceiptBoxProps {
  receipt: BuiltTxReceipt;
  symbol: string;
  copiedTx: boolean;
  onCopyTx: () => void;
  connectedWallet: string | null;
  sendingWalletTx: boolean;
  txSignature: string | null;
  onSignAndSend?: () => void;
}

export function SwapTxReceiptBox({
  receipt,
  symbol,
  copiedTx,
  onCopyTx,
  connectedWallet,
  sendingWalletTx,
  txSignature,
  onSignAndSend,
}: SwapTxReceiptBoxProps) {
  const pf = receipt.preflight;

  return (
    <div className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50/75 p-3.5 text-xs text-emerald-950">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          Verified Solana Transaction Built
        </span>
        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
          {receipt.dryRun ? "Dry-Run Sample Key" : "Connected Wallet"}
        </span>
      </div>

      <div className="mt-2.5 space-y-1.5 text-[11px] tabular-nums">
        <div className="flex justify-between">
          <span className="text-emerald-800/80">DEX Route</span>
          <span className="font-semibold">{receipt.routeSummary}</span>
        </div>
        {receipt.minOutUi !== null && (
          <div className="flex justify-between">
            <span className="text-emerald-800/80">Worst-Case Min Receive</span>
            <span className="font-semibold">
              {formatTokenAmount(receipt.minOutUi, symbol)}
            </span>
          </div>
        )}
        <div className="flex justify-between">
          <span className="text-emerald-800/80">Est. Solana Network Fee</span>
          <span className="font-semibold">
            ~{receipt.networkFeeSol} SOL · ClearGecko fee $0.00
          </span>
        </div>

        {pf && (
          <div className="mt-2 rounded-xl border border-emerald-200/80 bg-white/90 p-2.5 text-[10px] text-slate-700">
            <div className="flex items-center justify-between gap-2 font-semibold text-slate-900">
              <span className="inline-flex items-center gap-1">
                {pf.ok ? (
                  <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                ) : (
                  <ShieldAlert className="h-3 w-3 text-amber-600" />
                )}
                RPC simulateTransaction Pre-Flight
              </span>
              {pf.unitsConsumed !== null && (
                <span className="font-mono text-slate-500">
                  {pf.unitsConsumed.toLocaleString("en-US")} CU
                </span>
              )}
            </div>
            <p className="mt-1 text-slate-600">
              {pf.ok
                ? "Onchain state simulation passed with 0 execution errors."
                : pf.errorMessage}
            </p>
            {pf.decodedIntent && (
              <p
                data-testid="decoded-tx-intent"
                className={`mt-1 font-medium ${
                  pf.decodedIntent.hasDangerousAuthorityOp ? "text-rose-700" : "text-emerald-700"
                }`}
              >
                Intent Decoder: {pf.decodedIntent.plainEnglishSummary}
              </p>
            )}
            {pf.logs.length > 0 && (
              <details className="mt-1">
                <summary className="inline-flex cursor-pointer items-center gap-1 font-medium text-slate-500 hover:text-slate-800">
                  <Terminal className="h-2.5 w-2.5" />
                  Inspect {pf.logs.length} program log line(s)
                </summary>
                <pre className="mt-1 max-h-20 overflow-auto rounded bg-slate-900 p-1.5 font-mono text-[9px] text-emerald-300">
                  {pf.logs.join("\n")}
                </pre>
              </details>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="truncate font-mono text-[10px] text-emerald-900">
            Tx ({receipt.txBytes}B): {receipt.transaction.slice(0, 10)}...
            {receipt.transaction.slice(-6)}
          </span>
          <button
            type="button"
            onClick={onCopyTx}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-[10px] font-semibold text-emerald-900 ring-1 ring-emerald-200 hover:bg-emerald-100"
          >
            {copiedTx ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copiedTx ? "Copied" : "Copy Unsigned Tx"}
          </button>
        </div>

        {connectedWallet && onSignAndSend && (
          <div className="pt-1.5">
            {txSignature ? (
              <a
                href={`https://solscan.io/tx/${txSignature}`}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Submitted! View on Solscan
              </a>
            ) : (
              <button
                type="button"
                onClick={onSignAndSend}
                disabled={sendingWalletTx}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
              >
                <Wallet className="h-3.5 w-3.5" />
                {sendingWalletTx ? "Awaiting Wallet Signature..." : "Sign & Submit Swap"}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
