import { formatFiatValue } from "@/domain/format/fiat";
import type { FiatCurrency, TokenShieldReport } from "@/domain/types";
import {
  buildCardStatBoxes,
  formatCardTitle,
  getVerdictTheme,
  RECEIPT_CARD_HEIGHT,
  RECEIPT_CARD_WIDTH,
} from "./card-model";

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function downloadShieldCardPng(
  report: TokenShieldReport,
  currency: FiatCurrency = "usd",
  themeMode: "light" | "dark" = "light"
): void {
  if (typeof document === "undefined") return;
  const width = RECEIPT_CARD_WIDTH;
  const height = RECEIPT_CARD_HEIGHT;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const isDark = themeMode === "dark";
  const cCanvas = isDark ? "#0B0F17" : "#F8FAFC";
  const cCard = isDark ? "#111827" : "#FFFFFF";
  const cBorder = isDark ? "#283548" : "#E2E8F0";
  const cSubtle = isDark ? "#1E293B" : "#F8FAFC";
  const cPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const cSecondary = isDark ? "#94A3B8" : "#475569";
  const cMuted = isDark ? "#94A3B8" : "#64748B";

  ctx.fillStyle = cCanvas;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = cCard;
  ctx.strokeStyle = cBorder;
  ctx.lineWidth = 2;
  roundRect(ctx, 42, 42, width - 84, height - 84, 30);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = cPrimary;
  ctx.font = "bold 24px Inter, system-ui, sans-serif";
  ctx.fillText("ClearGecko · Verified Solana Safety Receipt", 84, 100);

  ctx.fillStyle = cSecondary;
  ctx.font = "500 15px Inter, system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(`${new Date().toUTCString().slice(0, 25)} UTC · 0% Fee`, width - 84, 100);
  ctx.textAlign = "left";

  const theme = getVerdictTheme(report.verdictColor, themeMode);
  ctx.fillStyle = theme.bg;
  ctx.strokeStyle = theme.border;
  roundRect(ctx, 82, 130, width - 164, 136, 24);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = cPrimary;
  ctx.font = "bold 40px Inter, system-ui, sans-serif";
  ctx.fillText(formatCardTitle(report), 116, 192, 620);

  ctx.fillStyle = cSecondary;
  ctx.font = "500 17px monospace";
  const subParts = [
    `${report.mint.slice(0, 10)}...${report.mint.slice(-8)}`,
    report.onchain.tokenProgram,
    report.equitySession ? report.equitySession.label : null,
  ].filter(Boolean);
  ctx.fillText(subParts.join(" · "), 116, 230, 620);

  ctx.beginPath();
  ctx.arc(832, 197, 40, 0, Math.PI * 2);
  ctx.strokeStyle = cBorder;
  ctx.lineWidth = 9;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(832, 197, 40, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * report.score) / 100);
  ctx.strokeStyle = theme.fg;
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.stroke();

  ctx.fillStyle = cPrimary;
  ctx.font = "bold 25px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(report.score), 832, 206);
  ctx.textAlign = "left";

  ctx.fillStyle = theme.fg;
  ctx.font = "bold 19px Inter, system-ui, sans-serif";
  ctx.fillText(report.verdictLabel, 890, 192, 212);
  ctx.fillStyle = cSecondary;
  ctx.font = "600 18px Inter, system-ui, sans-serif";
  ctx.fillText(formatFiatValue(report.priceUsd, currency, report.fiatRates), 890, 224, 212);

  const baseStats = buildCardStatBoxes(report, currency);
  const lockLabel = report.onchain.mintAuthority === null && report.onchain.freezeAuthority === null
    ? "Locked (Safe)"
    : report.assetBadge?.includes("Regulated") || report.assetBadge?.includes("Tokenized")
      ? "Regulated Issuer"
      : "Authority Active";
  const stats = [
    baseStats[0],
    { label: "Mint & Freeze", value: lockLabel },
    baseStats[1],
    baseStats[2],
  ];

  const cardW = 246;
  const gap = 17;
  stats.forEach((st, idx) => {
    const x = 84 + idx * (cardW + gap);
    const y = 290;
    ctx.fillStyle = cSubtle;
    ctx.strokeStyle = cBorder;
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, cardW, 92, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = cMuted;
    ctx.font = "600 15px Inter, system-ui, sans-serif";
    ctx.fillText(st.label, x + 18, y + 34, cardW - 36);

    ctx.fillStyle = cPrimary;
    ctx.font = "bold 19px Inter, system-ui, sans-serif";
    ctx.fillText(st.value, x + 18, y + 68, cardW - 36);
  });

  ctx.fillStyle = cSecondary;
  ctx.font = "bold 15px Inter, system-ui, sans-serif";
  ctx.fillText("PLAIN-ENGLISH VERDICT SUMMARY", 86, 430);

  ctx.fillStyle = cPrimary;
  ctx.font = "500 18px Inter, system-ui, sans-serif";
  report.plainEnglishBullets.slice(0, 2).forEach((line, idx) => {
    const text = line.length > 98 ? `${line.slice(0, 95)}...` : line;
    ctx.fillText(`•  ${text}`, 86, 468 + idx * 34);
  });

  ctx.fillStyle = cSecondary;
  ctx.font = "500 15px Inter, system-ui, sans-serif";
  ctx.fillText(
    "Data provided by CoinGecko API · Solana Mainnet RPC · Jupiter v1 (Independent ClearGecko Score)",
    86,
    height - 72
  );

  const link = document.createElement("a");
  link.download = `cleargecko-${report.symbol.toLowerCase().replace(/[^a-z0-9]/g, "")}-receipt.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
