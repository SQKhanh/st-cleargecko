"use client";

import { useCallback, useEffect, useState } from "react";

export type ThemeMode = "light" | "dark";

const THEME_STORAGE_KEY = "cleargecko_theme";
const THEME_EVENT = "cleargecko-theme-change";

function readInitialTheme(): ThemeMode {
  if (typeof document !== "undefined") {
    return document.documentElement.classList.contains("dark") ? "dark" : "light";
  }
  return "light";
}

function applyThemeToDom(next: ThemeMode): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.add("cg-theme-switching");
  root.classList.toggle("dark", next === "dark");
  root.style.colorScheme = next;
  // Force synchronous reflow so every node repaints atomically before transition restore
  void root.offsetHeight;
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      root.classList.remove("cg-theme-switching");
    });
  });
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // ignore storage errors cleanly
  }
}

export function useThemePreference() {
  const [mounted, setMounted] = useState(false);
  const [theme, setThemeState] = useState<ThemeMode>("light");

  useEffect(() => {
    setMounted(true);
    setThemeState(readInitialTheme());

    const syncFromDom = () => setThemeState(readInitialTheme());
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<ThemeMode>).detail;
      if (detail === "light" || detail === "dark") setThemeState(detail);
    };

    window.addEventListener("storage", syncFromDom);
    window.addEventListener(THEME_EVENT, onCustom);
    return () => {
      window.removeEventListener("storage", syncFromDom);
      window.removeEventListener(THEME_EVENT, onCustom);
    };
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    applyThemeToDom(next);
    setThemeState(next);
    window.dispatchEvent(new CustomEvent<ThemeMode>(THEME_EVENT, { detail: next }));
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = readInitialTheme() === "dark" ? "light" : "dark";
    setTheme(next);
  }, [setTheme]);

  return {
    mounted,
    theme,
    setTheme,
    toggleTheme,
  };
}
