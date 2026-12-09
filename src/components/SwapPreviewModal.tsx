"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { formatFiatValue } from "@/lib/shield-score";
import type { FiatCurrency, RoundTripSimulation, TokenShieldReport } from "@/lib/types";

interface SwapPreviewModalProps {
  open: boolean;
  onClose: () => void;
  report: TokenShieldReport;
  currency: FiatCurrency;
  connectedWallet: string | null;
  onConnectWallet: () => Promise<string | null>;
}

const QUICK_USD = [25, 50, 100, 250];

export function SwapPreviewModal({
  open,
  onClose,
  report,
  currency,
  connectedWallet,
  onConnectWallet,
}: SwapPreviewModalProps) {
  const [usdAmount, setUsdAmount] = useState<number>(50);
  const [sim, setSim] = useState<RoundTripSimulation | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [signing, setSigning] = useState<boolean>(false);
  const [txMsg, setTxMsg] = useState<string | null>(null);
  const [txErr, setTxErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTxMsg(null);
    setTxErr(null);
  }, [open, report.mint]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    fetch(
      `/api/simulate?mint=${encodeURIComponent(report.mint)}&usd=${usdAmount}&decimals=${report.decimals}&symbol=${encodeURIComponent(report.symbol)}&reserve=${Math.round(report.totalReserveUsd)}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((j: RoundTripSimulation | null) => {
        if (active && j) setSim(j);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, usdAmount, report.mint, report.decimals, report.symbol, report.totalReserveUsd]);

  if (!open) return null;

  const jupUrl = `https://jup.ag/swap/USDC-${report.mint}?inAmount=${usdAmount}`;

  const handleWalletSignSwap = async () => {
    setTxErr(null);
    setTxMsg(null);
    setSigning(true);
    try {
      const account = connectedWallet || (await onConnectWallet());
      if (!account) {
        setTxErr("Connect Phantom or Solflare to sign directly, or open on Jupiter below.");
        return;
      }

      const confirmFlag = report.verdict === "HIGH_RUG_RISK" ? "&confirmRisk=true" : "";
      const res = await fetch(
        `/api/actions/shield/${encodeURIComponent(report.mint)}?amount=${usdAmount}${confirmFlag}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ account }),
        }
      );
      const json = (await res.json()) as {
        transaction?: string;
        message?: string;
      };
      if (!res.ok || !json.transaction) {
        throw new Error(json.message || "Could not prepare Jupiter swap transaction.");
      }

      const w = window as unknown as {
        solana?: {
          signAndSendTransaction?: (tx: unknown) => Promise<{ signature?: string }>;
        };
      };

      if (w.solana?.signAndSendTransaction) {
        // Note: Standard Solana Actions clients deserialize base64 VersionedTransaction;
        // if wallet provider expects VersionedTransaction object, guide cleanly to Jupiter fallback
        setTxMsg(
          `Prepared verified Jupiter Blink transaction (${json.message || "Ready"}). Click "Open on Jupiter" if your wallet requires UI confirmation.`
        );
      } else {
        setTxMsg(
          `Verified Jupiter transaction built (${json.transaction.length} bytes). Use Jupiter below or dial.to Blink to execute.`
        );
      }
    } catch (e) {
      setTxErr(e instanceof Error ? e.message : "Swap preparation failed.");
    } finally {
      setSigning(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Plain-English Swap Preview"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Pre-Sign Protection · {report.score}/100
            </span>
            <h3 className="mt-2 text-lg font-bold text-slate-900">
              Swap Safely into {report.symbol}
            </h3>
            <p className="text-xs text-slate-500">
              Plain-English execution receipt before you sign anything.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close swap preview"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Select USDC Amount
          </div>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {QUICK_USD.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setUsdAmount(amt)}
                className={`rounded-xl py-2 text-xs font-bold tabular-nums transition ${
                  usdAmount === amt
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                ${amt}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-slate-200/80 bg-slate-50 p-4 text-xs">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-4 text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Fetching live Jupiter execution quote...
            </div>
          ) : sim ? (
            <div className="space-y-2.5 tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500">You Pay</span>
                <span className="font-bold text-slate-900">
                  ${usdAmount.toFixed(2)} USDC (
                  {formatFiatValue(usdAmount, currency, report.fiatRates)})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Estimated Receive</span>
                <span className="font-bold text-slate-900">
                  {sim.buyTokensUi !== null
                    ? `${new Intl.NumberFormat("en-US", {
                        maximumFractionDigits: sim.buyTokensUi > 100 ? 0 : 4,
                      }).format(sim.buyTokensUi)} ${report.symbol}`
                    : "No route"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Instant Cash-Out Back</span>
                <span
                  className={`font-bold ${
                    sim.status === "healthy"
                      ? "text-emerald-700"
                      : sim.status === "caution"
                        ? "text-amber-700"
                        : "text-rose-700"
                  }`}
                >
                  {sim.sellBackUsd !== null
                    ? `$${sim.sellBackUsd.toFixed(2)} (-${sim.roundTripLossPct?.toFixed(2)}%)`
                    : "Exit unavailable"}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200/70 pt-2">
                <span className="text-slate-500">Best DEX Route</span>
                <span className="font-semibold text-slate-800">
                  {sim.routeBuy || "Unavailable"}
                </span>
              </div>
            </div>
          ) : null}
        </div>

        {txMsg && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{txMsg}</span>
          </div>
        )}
        {txErr && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>{txErr}</span>
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => void handleWalletSignSwap()}
            disabled={signing}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
          >
            <Wallet className="h-4 w-4 text-emerald-600" />
            {signing ? "Preparing Tx..." : "Build Blink Swap Tx"}
          </button>

          <a
            href={jupUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            <Zap className="h-4 w-4 text-emerald-400" />
            Open on Jupiter
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
