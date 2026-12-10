"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Compass, QrCode, Search, Shield, Wallet, X } from "lucide-react";
import {
  buildQuickJumpActions,
  type QuickJumpAction,
} from "@/domain/navigation/quick-jump";

interface QuickJumpModalProps {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onExecuteAction: (action: QuickJumpAction) => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

function renderActionIcon(action: QuickJumpAction) {
  if (action.tab === "pay") return <QrCode className="h-4 w-4 text-emerald-600" />;
  if (action.tab === "wallet") return <Wallet className="h-4 w-4 text-slate-600" />;
  if (action.tab === "radar") return <Compass className="h-4 w-4 text-sky-600" />;
  return <Shield className="h-4 w-4 text-emerald-600" />;
}

/**
 * Global Ctrl+K / / quick-jump palette for switching tabs, preset tickers, mints, and wallets (INV-34).
 */
export function QuickJumpModal({
  open,
  onOpen,
  onClose,
  onExecuteAction,
}: QuickJumpModalProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const actions = useMemo(() => buildQuickJumpActions(query), [query]);

  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if (open) {
        if (e.key === "Escape") {
          e.preventDefault();
          onClose();
        }
        return;
      }

      if (isEditableTarget(e.target)) return;

      const isCtrlK =
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === "k";
      const isSlash = !e.ctrlKey && !e.metaKey && !e.altKey && e.key === "/";
      if (isCtrlK || isSlash) {
        e.preventDefault();
        onOpen();
      }
    };

    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  }, [open, onOpen, onClose]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    const prevFocus = document.activeElement as HTMLElement | null;
    const raf = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      window.cancelAnimationFrame(raf);
      prevFocus?.focus?.();
    };
  }, [open]);

  useEffect(() => {
    setActiveIndex((idx) =>
      actions.length === 0 ? 0 : Math.min(idx, actions.length - 1)
    );
  }, [actions.length]);

  if (!open) return null;

  const handleSelect = (action: QuickJumpAction) => {
    onExecuteAction(action);
    onClose();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (actions.length > 0) setActiveIndex((i) => (i + 1) % actions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (actions.length > 0) {
        setActiveIndex((i) => (i - 1 + actions.length) % actions.length);
      }
    } else if (e.key === "Enter" && actions[activeIndex]) {
      e.preventDefault();
      handleSelect(actions[activeIndex]);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick Jump Palette"
      data-testid="quick-jump-dialog"
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 px-4 pt-16 backdrop-blur-xs sm:pt-24"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            data-testid="quick-jump-input"
            placeholder="Type ticker (BONK, JUP, SOL), paste mint or wallet, or jump tabs..."
            className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 outline-none"
          />
          <kbd className="hidden rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 sm:inline">
            ESC
          </kbd>
          <button
            type="button"
            aria-label="Close Quick Jump"
            onClick={onClose}
            className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          role="listbox"
          aria-label="Quick Jump results"
          className="max-h-[340px] overflow-y-auto p-2"
        >
          {actions.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-slate-500">
              No matching tab, ticker, or Solana address found.
            </div>
          ) : (
            actions.map((action, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={action.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-selected={selected ? "true" : "false"}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelect(action)}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left transition ${
                    selected ? "bg-slate-100 text-slate-900" : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white shadow-2xs ring-1 ring-slate-200/80">
                      {renderActionIcon(action)}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-slate-900">
                        {action.label}
                      </div>
                      <div className="truncate text-[11px] text-slate-500">
                        {action.subtitle}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    {action.badge}
                    {selected && <ArrowRight className="h-2.5 w-2.5 text-emerald-600" />}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-4 py-2 text-[11px] text-slate-500">
          <span>↑↓ select · Enter jump · Esc close</span>
          <span>Ctrl+K or / anywhere</span>
        </div>
      </div>
    </div>
  );
}
