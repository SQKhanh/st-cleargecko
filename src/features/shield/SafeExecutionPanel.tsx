"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Code2, Copy, Download, ExternalLink, FileJson, Lock, Share2, Zap } from "lucide-react";
import { TokenAvatar } from "@/components/TokenAvatar";
import { APP_VERSION } from "@/domain/constants";
import { buildAuditReceiptPayload, formatAuditReceiptFilename } from "@/domain/format/audit-receipt";
import { formatCompactFiat } from "@/domain/format/fiat";
import type { FiatCurrency, TokenShieldReport } from "@/domain/types";
import { useClipboardFeedback } from "@/hooks/useClipboardFeedback";
import { useThemePreference } from "@/hooks/useThemePreference";
import { downloadShieldCardPng } from "@/shared/cards/receipt-canvas";
import { safeFetchJson } from "@/shared/fetch-json";

interface SafeExecutionPanelProps {
  report: TokenShieldReport;
  currency: FiatCurrency;
  appOrigin: string;
  unlockHighRiskSwap: boolean;
  onUnlockHighRiskChange: (checked: boolean) => void;
  onOpenSwapModal: (presetUsd?: number) => void;
  onUseForPay: (mint: string) => void;
  embedded?: boolean;
}

export function SafeExecutionPanel({
  report,
  currency,
  appOrigin,
  unlockHighRiskSwap,
  onUnlockHighRiskChange,
  onOpenSwapModal,
  onUseForPay,
  embedded = false,
}: SafeExecutionPanelProps) {
  const [blinkPayloadPreview, setBlinkPayloadPreview] = useState<string | null>(null);
  const [testingBlink, setTestingBlink] = useState(false);
  const [blinkOpen, setBlinkOpen] = useState(false);
  const [jsonExported, setJsonExported] = useState(false);
  const { copy, isCopied } = useClipboardFeedback();
  const { theme } = useThemePreference();

  useEffect(() => {
    setBlinkPayloadPreview(null);
    setJsonExported(false);
  }, [report.mint]);

  const handleExportJsonReceipt = () => {
    const payload = buildAuditReceiptPayload(report, APP_VERSION);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = formatAuditReceiptFilename(report.symbol, report.mint);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setJsonExported(true);
    setTimeout(() => setJsonExported(false), 2000);
  };

  const isHighRisk = report.verdict === "HIGH_RUG_RISK";
  const canSwap = !isHighRisk || unlockHighRiskSwap;
  const baseOrigin = appOrigin || (typeof window !== "undefined" ? window.location.origin : "https://st-cleargecko.vercel.app");
  const blinkApiUrl = `${baseOrigin}/api/actions/shield/${report.mint}`;
  const dialToUrl = `https://dial.to/?action=${encodeURIComponent(`solana-action:${blinkApiUrl}`)}`;

  const handleCopySummary = async () => {
    const line = [
      `ClearGecko Safety Check: ${report.name} (${report.symbol}) — ${report.score}/100 [${report.verdictLabel}]`,
      `Mint: ${report.mint}`,
      `Liquidity: ${formatCompactFiat(report.totalReserveUsd, currency, report.fiatRates)} | Mint/Freeze: ${
        !report.onchain.rpcVerified
          ? "Unverified (RPC unavailable)"
          : report.onchain.mintAuthority === null && report.onchain.freezeAuthority === null
            ? "Revoked"
            : "Active / Regulated"
      }`,
      ...report.plainEnglishBullets.map((b) => `- ${b}`),
    ].join("\n");
    await copy(line, "summary");
  };

  const handleTestLiveBlink = async () => {
    if (blinkPayloadPreview) {
      setBlinkPayloadPreview(null);
      return;
    }
    setTestingBlink(true);
    try {
      const json = await safeFetchJson<Record<string, unknown>>(`/api/actions/shield/${report.mint}`);
      setBlinkPayloadPreview(JSON.stringify(json, null, 2));
    } catch (e) {
      setBlinkPayloadPreview(e instanceof Error ? e.message : "Unable to reach Blink endpoint.");
    } finally {
      setTestingBlink(false);
    }
  };

  return (
    <div className={embedded ? "border-t border-slate-100 pt-3.5" : "cg-surface p-4 sm:p-5"}>
      <h3 className="text-sm font-semibold text-slate-900">Next steps</h3>
      <p className="mt-0.5 text-xs text-slate-500">
        A preview checks a new Jupiter quote. You choose whether to sign.
      </p>

      {isHighRisk && (
        <label className="cg-tone-risk mt-2.5 flex cursor-pointer items-start gap-2 rounded-md border p-2.5 text-xs">
          <input
            type="checkbox"
            checked={unlockHighRiskSwap}
            onChange={(e) => onUnlockHighRiskChange(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-400 text-rose-600"
          />
          <span>ClearGecko flagged <strong>HIGH RUG RISK</strong>. I understand and want to preview anyway.</span>
        </label>
      )}

      <div className="mt-3 space-y-2">
        {canSwap ? (
          <button
            type="button"
            onClick={() => onOpenSwapModal(50)}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 sm:min-h-[40px]"
          >
            <Zap className="h-4 w-4 text-emerald-400" />
            Preview swap
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="inline-flex min-h-[44px] w-full cursor-not-allowed items-center justify-center gap-2 rounded-md bg-slate-200 px-4 py-2 text-sm font-semibold text-slate-500 sm:min-h-[40px]"
          >
            <Lock className="h-4 w-4" />
            Swap locked
          </button>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onUseForPay(report.mint)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:min-h-[38px]"
          >
            Use in Solana Pay
          </button>
          <button
            type="button"
            onClick={() => downloadShieldCardPng(report, currency, theme)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 sm:min-h-[38px]"
          >
            <Download className="h-3.5 w-3.5 text-emerald-600" />
            Save Receipt PNG
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 sm:min-h-[38px]"
          >
            {isCopied("summary") ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <Share2 className="h-3.5 w-3.5" />}
            {isCopied("summary") ? "Copied Note" : "Copy TG/X Note"}
          </button>
          <button
            type="button"
            data-testid="export-json-receipt-btn"
            onClick={handleExportJsonReceipt}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:min-h-[38px]"
          >
            {jsonExported ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <FileJson className="h-3.5 w-3.5 text-emerald-600" />}
            {jsonExported ? "Exported JSON" : "Export JSON"}
          </button>
        </div>
      </div>

      <div className="mt-3 border-t border-slate-100 pt-2.5">
        <button
          type="button"
          data-testid="blink-dev-toggle"
          aria-expanded={blinkOpen}
          onClick={() => setBlinkOpen((v) => !v)}
          className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 sm:min-h-[36px]"
        >
          <span>Developer Blink Tools</span>
          <span className="inline-flex shrink-0 items-center gap-1.5">
            <span className="cg-tone-safe rounded border px-1.5 py-0.5 text-[10px]">Actions v2</span>
            {blinkOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </span>
        </button>

        {blinkOpen && (
          <div className="cg-inset mt-2 space-y-2.5 p-3">
            <div className="flex items-start gap-2.5">
              <TokenAvatar imageUrl={report.imageUrl} symbol={report.symbol} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-bold text-slate-900">
                  {report.symbol} — {report.score}/100 ({report.verdictLabel})
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={isHighRisk && !unlockHighRiskSwap}
                    onClick={() => onOpenSwapModal(25)}
                    className="rounded bg-slate-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {isHighRisk ? "High-Risk $25 Test" : "Swap $25 USDC"}
                  </button>
                  {!isHighRisk && (
                    <button
                      type="button"
                      onClick={() => onOpenSwapModal(100)}
                      className="rounded bg-slate-200 px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-300"
                    >
                      Swap $100
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => void copy(blinkApiUrl, "blink")}
                className="inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
              >
                {isCopied("blink") ? <CheckCircle2 className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                {isCopied("blink") ? "Copied" : "Copy Blink"}
              </button>
              <button
                type="button"
                onClick={() => void handleTestLiveBlink()}
                className="inline-flex items-center justify-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
              >
                <Code2 className="h-3 w-3" />
                {testingBlink ? "..." : blinkPayloadPreview ? "Hide" : "Test"}
              </button>
              <a
                href={dialToUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
              >
                dial.to <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            {blinkPayloadPreview && (
              <pre className="cg-code max-h-40 overflow-auto rounded bg-slate-900 p-2.5 text-[10px] leading-relaxed text-emerald-300">
                {blinkPayloadPreview}
              </pre>
            )}
          </div>
        )}
      </div>

      <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
        <span>
          Powered by <strong className="font-semibold text-slate-800">CoinGecko API</strong>
        </span>
        <span>Solana RPC · Jupiter v1</span>
      </div>
    </div>
  );
}
