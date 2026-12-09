"use client";

import { useEffect, useRef } from "react";
import { driver, type DriveStep, type Driver } from "driver.js";

interface OnboardingTourProps {
  open: boolean;
  onClose: () => void;
  onJumpMode: (mode: "shield" | "pay" | "wallet") => void;
}

function waitForElement(selector: string, timeoutMs = 1500): Promise<Element | null> {
  return new Promise((resolve) => {
    const existing = document.querySelector(selector);
    if (existing) {
      resolve(existing);
      return;
    }
    const start = Date.now();
    const tick = () => {
      const found = document.querySelector(selector);
      if (found || Date.now() - start >= timeoutMs) {
        resolve(found);
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

export function OnboardingTour({
  open,
  onClose,
  onJumpMode,
}: OnboardingTourProps) {
  const driverRef = useRef<Driver | null>(null);
  const onCloseRef = useRef(onClose);
  const onJumpModeRef = useRef(onJumpMode);

  useEffect(() => {
    onCloseRef.current = onClose;
    onJumpModeRef.current = onJumpMode;
  }, [onClose, onJumpMode]);

  useEffect(() => {
    if (!open) {
      if (driverRef.current) {
        driverRef.current.destroy();
        driverRef.current = null;
      }
      return;
    }

    let cancelled = false;

    const launch = async () => {
      // Ensure we always start cleanly from Step 1 on the Shield Check tab
      onJumpModeRef.current("shield");
      const firstEl = await waitForElement('[data-tour="search-presets"]', 1200);
      if (cancelled || !firstEl) return;

      const moveWithMode = async (
        targetMode: "shield" | "pay" | "wallet",
        selector: string,
        advanceFn: () => void
      ) => {
        onJumpModeRef.current(targetMode);
        const target = await waitForElement(selector, 1500);
        if (cancelled) return;
        if (target) {
          const rect = target.getBoundingClientRect();
          const hdrHeight = document.querySelector("header")?.getBoundingClientRect().height ?? 88;
          const desiredTop = window.scrollY + rect.top - (hdrHeight + 24);
          window.scrollTo({ top: Math.max(0, desiredTop), behavior: "instant" });
          setTimeout(() => {
            if (!cancelled) advanceFn();
          }, 90);
        } else {
          advanceFn();
        }
      };

      const steps: DriveStep[] = [
        {
          element: '[data-tour="search-presets"]',
          popover: {
            title: "1. Pick or paste any Solana token",
            description:
              "No address needed. Tap presets like BONK, JUP, or NVDAx (Tokenized NVIDIA stock) — or paste any coin name or mint address here.",
            side: "bottom",
            align: "center",
            onNextClick: () => {
              void moveWithMode("shield", '[data-tour="verdict-card"]', () =>
                driverObj.moveNext()
              );
            },
          },
        },
        {
          element: '[data-tour="verdict-card"]',
          popover: {
            title: "2. Read the 2-second Traffic Light",
            description:
              "Green (75–100) = Safe, Yellow (45–74) = Careful, Red (0–44) = High Rug Risk. Hover or tap any '?' icon for plain-English help without leaving the page.",
            side: "bottom",
            align: "center",
            onPrevClick: () => {
              void moveWithMode("shield", '[data-tour="search-presets"]', () =>
                driverObj.movePrevious()
              );
            },
            onNextClick: () => {
              void moveWithMode("shield", '[data-tour="round-trip-sim"]', () =>
                driverObj.moveNext()
              );
            },
          },
        },
        {
          element: '[data-tour="round-trip-sim"]',
          popover: {
            title: "3. Test if you can actually sell",
            description:
              "Slide $25 to $5,000 to run a live Jupiter Buy → Immediate Exit check back to USDC. Exposes hidden transfer taxes and thin-pool exit traps before you risk money.",
            side: "top",
            align: "center",
            onPrevClick: () => {
              void moveWithMode("shield", '[data-tour="verdict-card"]', () =>
                driverObj.movePrevious()
              );
            },
            onNextClick: () => {
              void moveWithMode("pay", '[data-tour="pay-invoice"]', () =>
                driverObj.moveNext()
              );
            },
          },
        },
        {
          element: '[data-tour="pay-invoice"]',
          popover: {
            title: "4. Pay with any token in 7 currencies",
            description:
              "Merchants price in USD, VND, EUR, or GBP. Buyers pay in any token while ClearGecko verifies Jupiter liquidity and generates a scannable Solana Pay QR.",
            side: "left",
            align: "center",
            onPrevClick: () => {
              void moveWithMode("shield", '[data-tour="round-trip-sim"]', () =>
                driverObj.movePrevious()
              );
            },
            onNextClick: () => {
              void moveWithMode("wallet", '[data-tour="wallet-digest"]', () =>
                driverObj.moveNext()
              );
            },
          },
        },
        {
          element: '[data-tour="wallet-digest"]',
          popover: {
            title: "5. Plain-English Wallet Safety Digest",
            description:
              "Connect Phantom/Solflare or paste any Solana address to separate real verified value from harmless $0 spam airdrop dust — all backed by live CoinGecko & Solana RPC data.",
            side: "bottom",
            align: "center",
            onPrevClick: () => {
              void moveWithMode("pay", '[data-tour="pay-invoice"]', () =>
                driverObj.movePrevious()
              );
            },
            onNextClick: () => {
              onJumpModeRef.current("shield");
              driverObj.destroy();
            },
          },
        },
      ];

      const hdrHeight = document.querySelector("header")?.getBoundingClientRect().height ?? 88;
      const firstRect = firstEl.getBoundingClientRect();
      window.scrollTo({ top: Math.max(0, window.scrollY + firstRect.top - (hdrHeight + 24)), behavior: "instant" });

      const driverObj = driver({
        showProgress: true,
        progressText: "Step {{current}} of {{total}}",
        allowClose: true,
        allowKeyboardControl: true,
        smoothScroll: false,
        stagePadding: 6,
        popoverOffset: 14,
        stageRadius: 20,
        overlayColor: "#0F172A",
        overlayOpacity: 0.45,
        popoverClass: "cleargecko-tour-popover",
        doneBtnText: "Start Scanning",
        nextBtnText: "Next →",
        prevBtnText: "← Back",
        steps,
        onDestroyed: () => {
          driverRef.current = null;
          if (!cancelled) {
            onCloseRef.current();
          }
        },
      });

      driverRef.current = driverObj;
      driverObj.drive(0);
    };

    void launch();

    return () => {
      cancelled = true;
      if (driverRef.current) {
        driverRef.current.destroy();
        driverRef.current = null;
      }
    };
  }, [open]);

  return null;
}
