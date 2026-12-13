"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, ArrowUpRight, Wallet, Zap } from "lucide-react";
import { DEFAULT_SAMPLE_WALLET, FIAT_CONFIG } from "@/domain/constants";
import { formatCompactFiat } from "@/domain/format/fiat";
import type {
  FiatCurrency,
  RoundTripSimulation,
  SimulatePreFlightResult,
  TokenShieldReport,
} from "@/domain/types";
import { useClipboardFeedback } from "@/hooks/useClipboardFeedback";
import { safeFetchJson } from "@/shared/fetch-json";
import { SwapQuoteSummaryBox } from "./SwapQuoteSummaryBox";
import { SwapTxReceiptBox, type BuiltTxReceipt } from "./SwapTxReceiptBox";

interface StandardSwapFormProps {
  open: boolean;
  initialUsdAmount: number;
  report: TokenShieldReport;
  currency: FiatCurrency;
  connectedWallet: string | null;
  onConnectWallet: () => Promise<string | null>;
  onSignAndSendTx?: (base64Tx: string) => Promise<string>;
}

const QUICK_USD = [25, 50, 100, 250];

export function StandardSwapForm({
  open,
  initialUsdAmount,
  report,
  currency,
  connectedWallet,
  onConnectWallet,
  onSignAndSendTx,
}: StandardSwapFormProps) {
  const [usdAmount, setUsdAmount] = useState<number>(initialUsdAmount);
  const [sim, setSim] = useState<RoundTripSimulation | null>(null);
  const [simErr, setSimErr] = useState<string | null>(null);
  const [simNonce, setSimNonce] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [signing, setSigning] = useState<boolean>(false);
  const [sendingWalletTx, setSendingWalletTx] = useState<boolean>(false);
  const [txSignature, setTxSignature] = useState<string | null>(null);
  const [txReceipt, setTxReceipt] = useState<BuiltTxReceipt | null>(null);
  const [txErr, setTxErr] = useState<string | null>(null);
  const { copy, isCopied } = useClipboardFeedback();

  useEffect(() => {
    if (open) setUsdAmount(initialUsdAmount);
  }, [open, initialUsdAmount]);

  useEffect(() => {
    if (!open) return;
    setTxReceipt(null);
    setTxErr(null);
    setTxSignature(null);
  }, [open, report.mint, usdAmount]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setSim(null);
    setLoading(true);
    setSimErr(null);
    safeFetchJson<RoundTripSimulation>(
      `/api/simulate?mint=${encodeURIComponent(report.mint)}&usd=${usdAmount}&decimals=${report.decimals}&symbol=${encodeURIComponent(report.symbol)}&reserve=${Math.round(report.totalReserveUsd)}`,
      { signal: controller.signal }
    )
      .then((j) => {
        if (j.mint !== report.mint || j.usdAmount !== usdAmount) throw new Error("Mismatched quote. Retry this amount.");
        if (!controller.signal.aborted) setSim(j);
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setSim(null);
          setSimErr(e instanceof Error ? e.message : "Failed to fetch live quote.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [open, usdAmount, report.mint, report.decimals, report.symbol, report.totalReserveUsd, simNonce]);

  const retryQuote = useCallback(() => setSimNonce((n) => n + 1), []);
  const jupUrl = `https://jup.ag/swap/USDC-${report.mint}?inAmount=${usdAmount}`;

  const handleBuildSwapTx = async () => {
    setTxErr(null);
    setTxReceipt(null);
    setTxSignature(null);
    setSigning(true);
    try {
      const account = connectedWallet || DEFAULT_SAMPLE_WALLET;
      const dryRun = !connectedWallet;
      const confirmFlag = report.verdict === "HIGH_RUG_RISK" ? "&confirmRisk=true" : "";
      const json = await safeFetchJson<{
        transaction?: string;
        message?: string;
        meta?: {
          routeSummary?: string | null;
          minOutUi?: number | null;
          priceImpactPct?: number | null;
          networkFeeSol?: number;
          txBytes?: number;
          preflight?: SimulatePreFlightResult | null;
        };
      }>(`/api/actions/shield/${encodeURIComponent(report.mint)}?amount=${usdAmount}${confirmFlag}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account }),
      });
      if (!json.transaction) {
        throw new Error(json.message || "Could not prepare Jupiter swap transaction.");
      }
      setTxReceipt({
        transaction: json.transaction,
        message: json.message || "Verified Solana transaction built.",
        dryRun,
        routeSummary: json.meta?.routeSummary || sim?.routeBuy || "Jupiter Direct",
        minOutUi: json.meta?.minOutUi ?? null,
        priceImpactPct: json.meta?.priceImpactPct ?? sim?.buyImpactPct ?? null,
        networkFeeSol: json.meta?.networkFeeSol ?? 0.000005,
        txBytes: json.meta?.txBytes ?? json.transaction.length,
        preflight: json.meta?.preflight ?? null,
      });
    } catch (e) {
      setTxErr(e instanceof Error ? e.message : "Swap preparation failed.");
    } finally {
      setSigning(false);
    }
  };

  const handleSignAndSend = async () => {
    if (!txReceipt?.transaction || !onSignAndSendTx) return;
    setTxErr(null);
    setSendingWalletTx(true);
    try {
      const sig = await onSignAndSendTx(txReceipt.transaction);
      setTxSignature(sig);
    } catch (e) {
      setTxErr(e instanceof Error ? e.message : "Wallet signature cancelled.");
    } finally {
      setSendingWalletTx(false);
    }
  };

  return (
    <>
      <div className="mt-4">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
          <span>Select Trade Size ({FIAT_CONFIG[currency].code})</span>
          {!connectedWallet && (
            <button
              type="button"
              onClick={() => void onConnectWallet()}
              className="font-semibold normal-case text-emerald-700 hover:underline"
            >
              Connect wallet to sign
            </button>
          )}
        </div>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {QUICK_USD.map((amt) => (
            <button
              key={amt}
              type="button"
              disabled={signing || sendingWalletTx}
              onClick={() => setUsdAmount(amt)}
              className={`rounded-md py-2 text-xs font-bold tabular-nums transition-colors ${
                usdAmount === amt
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {currency === "usd" ? `$${amt}` : formatCompactFiat(amt, currency, report.fiatRates)}
            </button>
          ))}
        </div>
      </div>

      <SwapQuoteSummaryBox
        loading={loading}
        sim={sim?.usdAmount === usdAmount && sim.mint === report.mint ? sim : null}
        simErr={simErr}
        usdAmount={usdAmount}
        currency={currency}
        report={report}
        onRetry={retryQuote}
      />

      {txReceipt && (
        <SwapTxReceiptBox
          receipt={txReceipt}
          symbol={report.symbol}
          copiedTx={isCopied("tx")}
          onCopyTx={() => void copy(txReceipt.transaction, "tx")}
          connectedWallet={connectedWallet}
          sendingWalletTx={sendingWalletTx}
          txSignature={txSignature}
          onSignAndSend={onSignAndSendTx ? () => void handleSignAndSend() : undefined}
        />
      )}

      {txErr && (
        <div className="cg-tone-caution mt-3 flex items-start gap-2 rounded-md border p-3 text-xs">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{txErr}</span>
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => void handleBuildSwapTx()}
          disabled={signing || loading || !sim?.sellable || sim.usdAmount !== usdAmount || sim.mint !== report.mint}
          className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60"
        >
          <Wallet className="h-4 w-4 text-emerald-600" />
          {signing ? "Building & Simulating..." : "Build Blink Swap Tx"}
        </button>

        <a
          href={jupUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center justify-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
        >
          <Zap className="h-4 w-4 text-emerald-400" />
          Open on Jupiter
          <ArrowUpRight className="h-3.5 w-3.5" />
        </a>
      </div>
    </>
  );
}
