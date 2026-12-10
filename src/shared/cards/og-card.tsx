import React from "react";
import { ImageResponse } from "next/og";
import type { TokenShieldReport } from "@/domain/types";
import {
  buildCardStatBoxes,
  formatCardTitle,
  getVerdictTheme,
  RECEIPT_CARD_HEIGHT,
  RECEIPT_CARD_WIDTH,
} from "./card-model";

export function renderClearGeckoOgImage(report: TokenShieldReport | null): ImageResponse {
  const verdict = report?.verdictLabel || "SOLANA PRE-SWAP PROTECTION";
  const score = report?.score ?? 95;
  const color = getVerdictTheme(report?.verdictColor);
  const bullet1 =
    report?.plainEnglishBullets?.[0] ||
    "Instant onchain mint/freeze check, Jupiter round-trip exit cash-out, and guarded Solana Pay.";
  const trimmedBullet = bullet1.length > 120 ? `${bullet1.slice(0, 117)}...` : bullet1;
  const statBoxes = buildCardStatBoxes(report, "usd");

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#F8FAFC",
          padding: "44px",
          fontFamily: "system-ui, sans-serif",
          color: "#0F172A",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: "100%",
            height: "100%",
            backgroundColor: "#FFFFFF",
            borderRadius: "32px",
            border: "2px solid #E2E8F0",
            padding: "40px 44px",
          }}
        >
          <div style={{ display: "flex", flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: "14px" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: "44px",
                  height: "44px",
                  borderRadius: "14px",
                  backgroundColor: "#0F172A",
                }}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#34D399"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              </div>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: "26px", fontWeight: 800, color: "#0F172A" }}>ClearGecko</span>
                <span style={{ fontSize: "15px", fontWeight: 500, color: "#64748B" }}>Know before you swap on Solana</span>
              </div>
            </div>
            <div style={{ display: "flex", backgroundColor: "#F1F5F9", borderRadius: "9999px", padding: "8px 18px", fontSize: "16px", fontWeight: 600, color: "#334155" }}>
              Powered by CoinGecko API
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              backgroundColor: color.bg,
              border: `2px solid ${color.border}`,
              borderRadius: "24px",
              padding: "28px 34px",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxWidth: "740px" }}>
              <span style={{ fontSize: "48px", fontWeight: 800, color: "#0F172A", lineHeight: 1.05 }}>
                {formatCardTitle(report)}
              </span>
              <span style={{ fontSize: "20px", fontWeight: 500, color: "#334155", lineHeight: 1.35 }}>
                {trimmedBullet}
              </span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "8px" }}>
              <span style={{ fontSize: "58px", fontWeight: 900, color: color.fg, lineHeight: 1 }}>{score}/100</span>
              <span style={{ backgroundColor: color.fg, color: "#FFFFFF", padding: "6px 16px", borderRadius: "9999px", fontSize: "17px", fontWeight: 700 }}>
                {verdict}
              </span>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "row", gap: "18px" }}>
            {statBoxes.map((b) => (
              <div
                key={b.label}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  flex: 1,
                  backgroundColor: "#F8FAFC",
                  border: "1px solid #E2E8F0",
                  borderRadius: "18px",
                  padding: "16px 20px",
                  gap: "6px",
                }}
              >
                <span style={{ fontSize: "15px", fontWeight: 600, color: "#64748B" }}>{b.label}</span>
                <span style={{ fontSize: "24px", fontWeight: 800, color: "#0F172A" }}>{b.value}</span>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", flexDirection: "row", justifyContent: "space-between", alignItems: "center", fontSize: "15px", color: "#64748B" }}>
            <span>st-cleargecko.vercel.app · Independent 0–100 Safety Verification</span>
            <span>Solana Mainnet RPC · Jupiter Quote v1 · 0% Fee</span>
          </div>
        </div>
      </div>
    ),
    { width: RECEIPT_CARD_WIDTH, height: RECEIPT_CARD_HEIGHT }
  );
}
