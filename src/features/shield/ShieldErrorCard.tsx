"use client";

import React from "react";
import { AlertCircle, RotateCcw } from "lucide-react";

interface ShieldErrorCardProps {
  message: string;
  onRetry: () => void;
}

export function ShieldErrorCard({ message, onRetry }: ShieldErrorCardProps) {
  return (
    <div
      data-testid="shield-error-recovery"
      className="cg-surface flex flex-col items-center justify-center gap-3 border-rose-200 p-8 text-center"
    >
      <AlertCircle className="h-7 w-7 text-rose-600" />
      <p className="max-w-md text-sm font-medium text-slate-800">{message}</p>
      <button
        type="button"
        data-testid="shield-retry-btn"
        onClick={onRetry}
        className="inline-flex min-h-[42px] items-center gap-2 rounded-md bg-slate-900 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        Retry Check
      </button>
    </div>
  );
}
