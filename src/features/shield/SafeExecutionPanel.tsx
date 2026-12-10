"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Code2, Copy, Download, ExternalLink, FileJson, Lock, Share2, Zap } from "lucide-react";
import { TokenAvatar } from "@/components/TokenAvatar";
import { APP_VERSION } from "@/domain/constants";
import {
  buildAuditReceiptPayload,
  formatAuditReceiptFilename,
} from "@/domain/format/audit-receipt";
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
}

export function SafeExecutionPanel({
  report,
  currency,
  appOrigin,
  unlockHighRiskSwap,
  onUnlockHighRiskChange,
  onOpenSwapModal,
  onUseForPay,
}: SafeExecutionPanelProps) {
  const [blinkPayloadPreview, setBlinkPayloadPreview] = useState<string | null>(null);
  const [testingBlink, setTestingBlink] = useState<boolean>(false);
  const [blinkOpen, setBlinkOpen] = useState<boolean>(false);
  const [jsonExported, setJsonExported] = useState<boolean>(false);
  const { copy, isCopied } = useClipboardFeedback();
  const { theme } = useThemePreference();

  useEffect(() => {
    setBlinkPayloadPreview(null);
    setJsonExported(false);
  }, [report.mint]);

  const handleExportJsonReceipt = () => {
    const payload = buildAuditReceiptPayload(report, APP_VERSION);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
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
  const baseOrigin =
    appOrigin ||
    (typeof window !== "undefined" ? window.location.origin : "https://st-cleargecko.vercel.app");
  const blinkApiUrl = `${baseOrigin}/api/actions/shield/${report.mint}`;
  const dialToUrl = `https://dial.to/?action=${encodeURIComponent(`solana-action:${blinkApiUrl}`)}`;

  const handleCopySummary = async () => {
    const line = [
      `ClearGecko Safety Check: ${report.name} (${report.symbol}) — ${report.score}/100 [${report.verdictLabel}]`,
      `Mint: ${report.mint}`,
      `Liquidity: ${formatCompactFiat(report.totalReserveUsd, currency, report.fiatRates)} | Mint/Freeze: ${
        report.onchain.mintAuthority === null && report.onchain.freezeAuthority === null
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
      setBlinkPayloadPreview(
        e instanceof Error ? e.message : "Unable to reach Blink endpoint."
      );
    } finally {
      setTestingBlink(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      <h3 className="text-sm font-semibold text-slate-900">Safe Action, Share Card &amp; Solana Blink</h3>
      <p className="mt-0.5 text-xs text-slate-500">
        Trade safely on Jupiter with RPC pre-flight verification, download a receipt, or trigger a live Blink.
      </p>

      {isHighRisk && (
        <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-900">
          <input
            type="checkbox"
            checked={unlockHighRiskSwap}
            onChange={(e) => onUnlockHighRiskChange(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-rose-300 text-rose-600"
          />
          <span>
            ClearGecko flagged this token as <strong>HIGH RUG RISK</strong>. Check this box if you explicitly
            understand you could lose funds.
          </span>
        </label>
      )}

      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {canSwap ? (
          <button
            type="button"
            onClick={() => onOpenSwapModal(50)}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800"
          >
            <Zap className="h-4 w-4 text-emerald-400" />
            Swap Safely
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="inline-flex min-h-[44px] cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-500"
          >
            <Lock className="h-4 w-4" />
            Swap Guarded
          </button>
        )}

        <button
          type="button"
          onClick={() => onUseForPay(report.mint)}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          Use in Solana Pay
        </button>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => downloadShieldCardPng(report, currency, theme)}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 sm:min-h-0"
        >
          <Download className="h-3.5 w-3.5 text-emerald-600" />
          Save Receipt PNG
        </button>
        <button
          type="button"
          onClick={() => void handleCopySummary()}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 sm:min-h-0"
        >
          {isCopied("summary") ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Copied Summary
            </>
          ) : (
            <>
              <Share2 className="h-3.5 w-3.5" />
              Copy TG/X Note
            </>
          )}
        </button>
      </div>

      <button
        type="button"
        data-testid="export-json-receipt-btn"
        onClick={handleExportJsonReceipt}
        className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:min-h-0"
      >
        {jsonExported ? (
          <>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            Exported JSON Audit Receipt
          </>
        ) : (
          <>
            <FileJson className="h-3.5 w-3.5 text-emerald-600" />
            Export JSON Audit Receipt
          </>
        )}
      </button>

      <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50/70">
        <button
          type="button"
          data-testid="blink-dev-toggle"
          aria-expanded={blinkOpen}
          onClick={() => setBlinkOpen((v) => !v)}
          className="flex min-h-[44px] w-full items-center justify-between gap-2 px-4 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-600 transition hover:bg-slate-100/70 hover:text-slate-900"
        >
          <span>Developer Blink Tools (Actions v2 &amp; dial.to)</span>
          <span className="inline-flex shrink-0 items-center gap-1.5">
            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">Live Endpoint</span>
            {blinkOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </span>
        </button>

        {blinkOpen && (
          <div className="border-t border-slate-200/70 p-4 pt-3">
            <div className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white p-3">
              <TokenAvatar imageUrl={report.imageUrl} symbol={report.symbol} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-bold text-slate-900">
                  ClearGecko: {report.symbol} — {report.score}/100 ({report.verdictLabel})
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">{report.plainEnglishBullets[0]}</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {isHighRisk ? (
                    <button
                      type="button"
                      disabled={!unlockHighRiskSwap}
                      onClick={() => onOpenSwapModal(25)}
                      className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Confirm High-Risk $25 Test
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenSwapModal(25)}
                        className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-slate-800"
                      >
                        Swap $25 USDC
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenSwapModal(100)}
                        className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-200"
                      >
                        Swap $100 USDC
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={() => void copy(blinkApiUrl, "blink")}
                className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
              >
                {isCopied("blink") ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    Copied Blink URL
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 shrink-0" />
                    Copy Blink URL
                  </>
                )}
              </button>
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <button
                  type="button"
                  onClick={() => void handleTestLiveBlink()}
                  className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                >
                  <Code2 className="h-3.5 w-3.5 shrink-0" />
                  {testingBlink ? "Testing..." : blinkPayloadPreview ? "Hide JSON" : "Test Blink"}
                </button>
                <a
                  href={dialToUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                >
                  dial.to <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              </div>
            </div>

            {blinkPayloadPreview && (
              <pre className="mt-3 max-h-48 overflow-auto rounded-xl bg-slate-900 p-3 font-mono text-[10px] leading-relaxed text-emerald-300">
                {blinkPayloadPreview}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
