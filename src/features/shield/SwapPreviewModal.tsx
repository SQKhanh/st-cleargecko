"use client";

import React, { useEffect, useRef, useState } from "react";
import { ShieldAlert, ShieldCheck, X } from "lucide-react";
import { formatFiatValue } from "@/domain/format/fiat";
import type { FiatCurrency, RiskVerdict, TokenShieldReport } from "@/domain/types";
import { StandardSwapForm } from "./StandardSwapForm";
import { TwoSidedSwapForm } from "./TwoSidedSwapForm";

interface ActiveOutputHeader {
  symbol: string;
  score: number;
  verdict: RiskVerdict;
}

interface SwapPreviewModalProps {
  open: boolean;
  initialUsdAmount?: number;
  onClose: () => void;
  report: TokenShieldReport;
  currency: FiatCurrency;
  connectedWallet: string | null;
  onConnectWallet: () => Promise<string | null>;
  onSignAndSendTx?: (base64Tx: string) => Promise<string>;
}

export function SwapPreviewModal({
  open,
  initialUsdAmount = 50,
  onClose,
  report,
  currency,
  connectedWallet,
  onConnectWallet,
  onSignAndSendTx,
}: SwapPreviewModalProps) {
  const [swapMode, setSwapMode] = useState<"two_sided" | "standard">("two_sided");
  const [twoSidedOutput, setTwoSidedOutput] = useState<ActiveOutputHeader>({
    symbol: report.symbol,
    score: report.score,
    verdict: report.verdict,
  });
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setTwoSidedOutput({
      symbol: report.symbol,
      score: report.score,
      verdict: report.verdict,
    });
  }, [report.mint, report.symbol, report.score, report.verdict]);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      prevFocus?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  const displayedOutput: ActiveOutputHeader =
    swapMode === "two_sided"
      ? twoSidedOutput
      : { symbol: report.symbol, score: report.score, verdict: report.verdict };

  const verdictTone =
    displayedOutput.verdict === "HIGH_RUG_RISK"
      ? "risk"
      : displayedOutput.verdict === "PROCEED_WITH_CAUTION"
        ? "caution"
        : "safe";
  const badgeClass =
    verdictTone === "risk" ? "cg-tone-risk" : verdictTone === "caution" ? "cg-tone-caution" : "cg-tone-safe";
  const BadgeIcon = displayedOutput.verdict === "HIGH_RUG_RISK" ? ShieldAlert : ShieldCheck;
  const zeroFeeLabel = formatFiatValue(0, currency, report.fiatRates);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="swap-modal-title"
      aria-label="Plain-English Swap Preview"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
      onClick={onClose}
    >
      <div
        className="cg-surface max-h-[92vh] w-full max-w-lg overflow-y-auto p-5 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span
              data-testid="swap-modal-verdict-badge"
              data-verdict-tone={verdictTone}
              className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-semibold ${badgeClass}`}
            >
              <BadgeIcon className="h-3.5 w-3.5" />
              {displayedOutput.verdict === "HIGH_RUG_RISK"
                ? "Risk Warning"
                : "Pre-Sign Protection"}{" "}
              · {displayedOutput.score}/100
            </span>
            <h3 id="swap-modal-title" className="mt-2 text-lg font-bold text-slate-900">
              Preview swap into {displayedOutput.symbol}
            </h3>
            <p className="text-xs text-slate-500">
              Read-only execution receipt ({zeroFeeLabel} ClearGecko fee) before signing.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Close swap preview"
            onClick={onClose}
            className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-1 rounded-md bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            data-testid="swap-mode-two-sided"
            onClick={() => setSwapMode("two_sided")}
            className={`rounded py-1.5 transition-colors ${
              swapMode === "two_sided" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Two-Sided Route
          </button>
          <button
            type="button"
            data-testid="swap-mode-standard"
            onClick={() => setSwapMode("standard")}
            className={`rounded py-1.5 transition-colors ${
              swapMode === "standard" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Round-Trip Check
          </button>
        </div>

        {swapMode === "two_sided" ? (
          <TwoSidedSwapForm
            outputMint={report.mint}
            outputSymbol={report.symbol}
            currency={currency}
            fiatRates={report.fiatRates}
            connectedWallet={connectedWallet}
            onConnectWallet={onConnectWallet}
            onSignAndSendTx={onSignAndSendTx}
            onOutputSideChange={setTwoSidedOutput}
          />
        ) : (
          <StandardSwapForm
            open={open}
            initialUsdAmount={initialUsdAmount}
            report={report}
            currency={currency}
            connectedWallet={connectedWallet}
            onConnectWallet={onConnectWallet}
            onSignAndSendTx={onSignAndSendTx}
          />
        )}
      </div>
    </div>
  );
}
