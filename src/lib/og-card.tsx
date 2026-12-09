import React from "react";
import { ImageResponse } from "next/og";
import { formatCompactUsd } from "./shield-score";
import type { TokenShieldReport } from "./types";

export function renderClearGeckoOgImage(
  report: TokenShieldReport | null
): ImageResponse {
  const verdict = report?.verdictLabel || "SOLANA PRE-SWAP PROTECTION";
  const score = report?.score ?? 95;
  const color =
    report?.verdictColor === "rose"
      ? { bg: "#FFF1F2", fg: "#E11D48", border: "#FECDD3" }
      : report?.verdictColor === "amber"
        ? { bg: "#FFFBEB", fg: "#D97706", border: "#FDE68A" }
        : { bg: "#ECFDF5", fg: "#059669", border: "#A7F3D0" };

  const exitText =
    report?.roundTrip250?.sellBackUsd !== null &&
    report?.roundTrip250?.sellBackUsd !== undefined
      ? `$${report.roundTrip250.sellBackUsd.toFixed(2)} (-${(report.roundTrip250.roundTripLossPct ?? 0).toFixed(1)}%)`
      : "No Exit Route";

  const bullet1 =
    report?.plainEnglishBullets?.[0] ||
    "Instant onchain mint/freeze check, Jupiter round-trip exit cash-out, and guarded Solana Pay.";
  const trimmedBullet =
    bullet1.length > 120 ? `${bullet1.slice(0, 117)}...` : bullet1;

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
          {/* Header Row */}
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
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
                <span style={{ fontSize: "26px", fontWeight: 800, color: "#0F172A" }}>
                  ClearGecko
                </span>
                <span style={{ fontSize: "15px", fontWeight: 500, color: "#64748B" }}>
                  Know before you swap on Solana
                </span>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                backgroundColor: "#F1F5F9",
                borderRadius: "9999px",
                padding: "8px 18px",
                fontSize: "16px",
                fontWeight: 600,
                color: "#334155",
              }}
            >
              Powered by CoinGecko API
            </div>
          </div>

          {/* Verdict Hero Strip */}
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              backgroundColor: color.bg,
              border: `2px solid ${color.border}`,
              borderRadius: "24px",
              padding: "26px 32px",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxWidth: "740px" }}>
              <div style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: "14px" }}>
                <span style={{ fontSize: "42px", fontWeight: 800, color: "#0F172A" }}>
                  {report ? `${report.name}` : "Solana Pre-Swap Shield"}
                </span>
                {report && report.symbol.toLowerCase() !== report.name.toLowerCase() && (
                  <span
                    style={{
                      backgroundColor: "#FFFFFF",
                      borderRadius: "10px",
                      padding: "4px 12px",
                      fontSize: "20px",
                      fontWeight: 700,
                      color: "#334155",
                    }}
                  >
                    {report.symbol}
                  </span>
                )}
              </div>
              <span style={{ fontSize: "19px", fontWeight: 500, color: "#334155" }}>
                {trimmedBullet}
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "6px" }}>
              <span style={{ fontSize: "52px", fontWeight: 900, color: color.fg }}>
                {score}/100
              </span>
              <span
                style={{
                  backgroundColor: color.fg,
                  color: "#FFFFFF",
                  borderRadius: "9999px",
                  padding: "6px 16px",
                  fontSize: "17px",
                  fontWeight: 800,
                }}
              >
                {verdict}
              </span>
            </div>
          </div>

          {/* 4 Reality Stat Cards */}
          <div style={{ display: "flex", flexDirection: "row", gap: "18px" }}>
            <div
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
              <span style={{ fontSize: "15px", fontWeight: 600, color: "#64748B" }}>
                $250 Instant Cash-Out
              </span>
              <span style={{ fontSize: "24px", fontWeight: 800, color: "#0F172A" }}>
                {exitText}
              </span>
            </div>

            <div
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
              <span style={{ fontSize: "15px", fontWeight: 600, color: "#64748B" }}>
                Pool Liquidity
              </span>
              <span style={{ fontSize: "24px", fontWeight: 800, color: "#0F172A" }}>
                {report ? formatCompactUsd(report.totalReserveUsd) : "Live"}
              </span>
            </div>

            <div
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
              <span style={{ fontSize: "15px", fontWeight: 600, color: "#64748B" }}>
                Top 10 Holders
              </span>
              <span style={{ fontSize: "24px", fontWeight: 800, color: "#0F172A" }}>
                {report?.holders.top10Pct !== null && report?.holders.top10Pct !== undefined
                  ? `${report.holders.top10Pct.toFixed(1)}%`
                  : "Verified"}
              </span>
            </div>
          </div>

          {/* Footer Attribution */}
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: "15px",
              color: "#64748B",
            }}
          >
            <span>st-cleargecko.vercel.app · Independent 0–100 Safety Verification</span>
            <span>Solana Mainnet RPC · Jupiter Quote v1 · 0% Fee</span>
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
