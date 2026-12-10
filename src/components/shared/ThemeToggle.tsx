"use client";

import React from "react";
import { Moon, Sun } from "lucide-react";
import { useThemePreference } from "@/hooks/useThemePreference";

interface ThemeToggleProps {
  alwaysLarge?: boolean;
}

export function ThemeToggle({ alwaysLarge = false }: ThemeToggleProps) {
  const { mounted, theme, toggleTheme } = useThemePreference();
  const sizeCls = alwaysLarge ? "h-11 w-11 min-h-[44px] min-w-[44px]" : "h-11 w-11 sm:h-8 sm:w-8";

  if (!mounted) {
    return (
      <span
        aria-hidden="true"
        data-testid="theme-toggle"
        className={`inline-flex items-center justify-center rounded-md border border-slate-200 bg-white ${sizeCls}`}
      >
        <Moon className="h-4 w-4 text-slate-600 dark:hidden" />
        <Sun className="hidden h-4 w-4 text-emerald-400 dark:inline-block" />
      </span>
    );
  }

  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      data-testid="theme-toggle"
      aria-label={isDark ? "Switch to Light theme" : "Switch to Dark theme"}
      title={isDark ? "Switch to Light Mode" : "Switch to Obsidian Dark Mode"}
      className={`inline-flex items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-600 ${sizeCls}`}
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-emerald-400" />
      ) : (
        <Moon className="h-4 w-4 text-slate-600" />
      )}
    </button>
  );
}
