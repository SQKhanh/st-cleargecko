"use client";

import React from "react";
import { Users } from "lucide-react";

interface PaySplitSelectorProps {
  splitCount: number;
  onChangeSplitCount: (next: number) => void;
}

const PRESET_SPLITS = [1, 2, 3, 4] as const;

export function PaySplitSelector({
  splitCount,
  onChangeSplitCount,
}: PaySplitSelectorProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        <Users className="h-3.5 w-3.5 text-slate-400" />
        Split Bill
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        {PRESET_SPLITS.map((n) => (
          <button
            key={n}
            type="button"
            data-testid={`split-btn-${n}`}
            onClick={() => onChangeSplitCount(n)}
            className={`min-h-[44px] rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums transition sm:min-h-0 ${
              splitCount === n
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            {n === 1 ? "Full (÷1)" : `÷${n}`}
          </button>
        ))}
        <label className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600">
          <span>Custom</span>
          <input
            type="number"
            aria-label="Custom split people count"
            min={1}
            max={20}
            value={splitCount}
            onChange={(e) => {
              const v = Math.trunc(Number(e.target.value));
              if (Number.isFinite(v)) {
                onChangeSplitCount(Math.min(20, Math.max(1, v)));
              }
            }}
            className="w-11 bg-transparent text-center font-semibold text-slate-900 tabular-nums outline-none"
          />
        </label>
      </div>
    </div>
  );
}
