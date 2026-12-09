import {
  formatCompactFiat,
  formatFiatValue,
} from "./shield-score";
import type { FiatCurrency, TokenShieldReport } from "./types";

function drawRoundedRect(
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
  currency: FiatCurrency = "usd"
): void {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Light Apple/Stripe canvas backdrop
  ctx.fillStyle = "#F8FAFC";
  ctx.fillRect(0, 0, 1200, 630);

  // Main elevated white card
  drawRoundedRect(ctx, 44, 40, 1112, 550, 32);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#E2E8F0";
  ctx.stroke();

  // Top Header brand & UTC timestamp
  ctx.fillStyle = "#0F172A";
  ctx.font = "bold 24px Inter, system-ui, sans-serif";
  ctx.fillText("ClearGecko · Verified Solana Safety Receipt", 86, 100);
  ctx.fillStyle = "#64748B";
  ctx.font = "500 15px Inter, system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(
    `${new Date(report.fetchedAt).toUTCString().replace(" GMT", " UTC")} · 0% Fee`,
    1114,
    100
  );
  ctx.textAlign = "left";

  // Verdict badge color
  const theme =
    report.verdictColor === "emerald"
      ? { bg: "#ECFDF5", fg: "#059669", border: "#A7F3D0" }
      : report.verdictColor === "amber"
        ? { bg: "#FFFBEB", fg: "#D97706", border: "#FDE68A" }
        : { bg: "#FFF1F2", fg: "#E11D48", border: "#FECDD3" };

  // Verdict Banner inside card
  drawRoundedRect(ctx, 84, 130, 1032, 134, 24);
  ctx.fillStyle = theme.bg;
  ctx.fill();
  ctx.strokeStyle = theme.border;
  ctx.stroke();

  // Token Name & Symbol
  ctx.fillStyle = "#0F172A";
  ctx.font = "bold 40px Inter, system-ui, sans-serif";
  const heading =
    report.symbol.toLowerCase() === report.name.toLowerCase()
      ? report.name
      : `${report.name} (${report.symbol})`;
  ctx.fillText(heading, 116, 192);

  ctx.fillStyle = "#475569";
  ctx.font = "500 18px monospace";
  const subParts = [
    `${report.mint.slice(0, 10)}...${report.mint.slice(-8)}`,
    report.onchain.tokenProgram,
    report.equitySession ? report.equitySession.label : null,
  ].filter(Boolean);
  ctx.fillText(subParts.join(" · "), 116, 232);

  // Score Circle
  ctx.beginPath();
  ctx.arc(832, 197, 40, 0, Math.PI * 2);
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 9;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(
    832,
    197,
    40,
    -Math.PI / 2,
    -Math.PI / 2 + (Math.PI * 2 * report.score) / 100
  );
  ctx.strokeStyle = theme.fg;
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.stroke();

  ctx.fillStyle = "#0F172A";
  ctx.font = "bold 25px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(report.score), 832, 206);
  ctx.textAlign = "left";

  // Verdict text (with safe right padding inside 1118px box edge)
  ctx.fillStyle = theme.fg;
  ctx.font = "bold 19px Inter, system-ui, sans-serif";
  ctx.fillText(report.verdictLabel, 890, 192, 212);
  ctx.fillStyle = "#334155";
  ctx.font = "600 18px Inter, system-ui, sans-serif";
  ctx.fillText(
    formatFiatValue(report.priceUsd, currency, report.fiatRates),
    890,
    224,
    212
  );

  // 4 quick stat boxes (Wise Reality Receipt)
  const cashOutStr =
    report.roundTrip250?.sellBackUsd !== null &&
    report.roundTrip250?.sellBackUsd !== undefined
      ? `${formatFiatValue(report.roundTrip250.sellBackUsd, currency, report.fiatRates)} (-${(report.roundTrip250.roundTripLossPct ?? 0).toFixed(1)}%)`
      : "No Exit Route";

  const stats = [
    {
      label: `${formatFiatValue(250, currency, report.fiatRates)} Cash-Out`,
      val: cashOutStr,
    },
    {
      label: "Mint & Freeze",
      val:
        !report.onchain.mintAuthority && !report.onchain.freezeAuthority
          ? "Locked (Safe)"
          : report.assetBadge
            ? "Verified Issuer"
            : "Active Control",
    },
    {
      label: "Pool Liquidity",
      val: formatCompactFiat(report.totalReserveUsd, currency, report.fiatRates),
    },
    {
      label: "Top 10 Holders",
      val:
        report.holders.top10Pct !== null
          ? `${report.holders.top10Pct.toFixed(1)}%`
          : "Indexing",
    },
  ];

  stats.forEach((s, i) => {
    const bx = 84 + i * 264;
    drawRoundedRect(ctx, bx, 290, 244, 96, 18);
    ctx.fillStyle = "#F8FAFC";
    ctx.fill();
    ctx.strokeStyle = "#E2E8F0";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#64748B";
    ctx.font = "600 15px Inter, system-ui, sans-serif";
    ctx.fillText(s.label, bx + 18, 326);

    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 20px Inter, system-ui, sans-serif";
    ctx.fillText(s.val.slice(0, 20), bx + 18, 364);
  });

  // Plain-English takeaways
  ctx.fillStyle = "#475569";
  ctx.font = "bold 15px Inter, system-ui, sans-serif";
  ctx.fillText("PLAIN-ENGLISH VERDICT SUMMARY", 86, 430);

  ctx.fillStyle = "#1E293B";
  ctx.font = "500 17px Inter, system-ui, sans-serif";
  report.plainEnglishBullets.slice(0, 2).forEach((b, idx) => {
    const clean = b.length > 100 ? `${b.slice(0, 97)}...` : b;
    ctx.fillText(`•  ${clean}`, 86, 464 + idx * 32);
  });

  // Footer attribution
  ctx.fillStyle = "#64748B";
  ctx.font = "500 15px Inter, system-ui, sans-serif";
  ctx.fillText(
    "Data provided by CoinGecko API · Solana Mainnet RPC · Jupiter v1 (Independent ClearGecko Score)",
    86,
    556
  );

  const link = document.createElement("a");
  link.download = `cleargecko-${report.symbol.toLowerCase().replace(/[^a-z0-9]/g, "") || "token"}-receipt.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
