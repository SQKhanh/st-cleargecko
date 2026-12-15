"use client";

import React from "react";
import { Database, ExternalLink } from "lucide-react";
import type { ProvenanceItem } from "@/domain/types";

interface ProvenanceDrawerProps {
  open: boolean;
  onToggle: () => void;
  provenanceDetails?: ProvenanceItem[];
  provenanceFallback: string[];
  className?: string;
}

export function ProvenanceToggleButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="inline-flex min-h-[44px] items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 sm:min-h-0"
    >
      <Database className="h-3 w-3 text-emerald-600" />
      {open ? "Hide Live Sources" : "Verify Live Sources"}
    </button>
  );
}

export function ProvenanceDrawerPanel({
  open,
  provenanceDetails,
  provenanceFallback,
  variant = "card",
}: Omit<ProvenanceDrawerProps, "onToggle" | "className"> & { variant?: "card" | "table-banner" }) {
  if (!open) return null;

  const wrapperCls =
    variant === "table-banner"
      ? "border-b border-slate-100 bg-slate-50 px-5 py-3 text-xs text-slate-700"
      : "cg-inset mb-3 p-3.5 text-xs text-slate-700";

  return (
    <div className={wrapperCls}>
      <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-slate-800">
        <span>Source records at report time</span>
      </div>
      {provenanceDetails && provenanceDetails.length > 0 ? (
        <div className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
          {provenanceDetails.map((item) => (
            <div key={`${item.provider}-${item.label}`} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px]">
              <div>
                <span className="font-semibold text-slate-900">{item.provider}</span>
                <span className="mx-1.5 text-slate-300">·</span>
                <span className="text-slate-700">{item.label}</span>
                <span className="cg-code ml-2 text-[10px] text-slate-400">{item.endpoint}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 tabular-nums">
                <span className="cg-code text-xs text-slate-600">
                  {item.stale && <strong className="cg-ink-warn">Expired record · </strong>}
                  {item.httpStatus !== null && `HTTP ${item.httpStatus} · `}
                  {item.latencyMs === null ? "No timing recorded" : `${item.latencyMs} ms · ${item.ageSeconds}s old`}
                </span>
                {item.verifyUrl && (
                  <a
                    href={item.verifyUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-0.5 font-semibold text-emerald-700 hover:underline sm:min-h-0"
                  >
                    Verify <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <ul className="cg-code space-y-1 text-[11px] text-slate-600">
          {provenanceFallback.map((src) => (
            <li key={src}>{src}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
