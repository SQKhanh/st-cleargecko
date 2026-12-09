import { formatCompactUsd } from "./shield-score";
import type { TokenShieldReport } from "./types";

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

export function downloadShieldCardPng(report: TokenShieldReport): void {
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

  // Top Header brand
  ctx.fillStyle = "#0F172A";
  ctx.font = "bold 26px Inter, system-ui, sans-serif";
  ctx.fillText("ClearGecko · Solana Pre-Swap Safety Report", 86, 102);

  // Verdict badge color
  const theme =
    report.verdictColor === "emerald"
      ? { bg: "#ECFDF5", fg: "#059669", border: "#A7F3D0" }
      : report.verdictColor === "amber"
        ? { bg: "#FFFBEB", fg: "#D97706", border: "#FDE68A" }
        : { bg: "#FFF1F2", fg: "#E11D48", border: "#FECDD3" };

  // Verdict Banner inside card
  drawRoundedRect(ctx, 84, 134, 1032, 132, 24);
  ctx.fillStyle = theme.bg;
  ctx.fill();
  ctx.strokeStyle = theme.border;
  ctx.stroke();

  // Token Name & Symbol
  ctx.fillStyle = "#0F172A";
  ctx.font = "bold 42px Inter, system-ui, sans-serif";
  ctx.fillText(`${report.name} (${report.symbol})`, 116, 196);

  ctx.fillStyle = "#475569";
  ctx.font = "500 20px monospace";
  ctx.fillText(
    `${report.mint.slice(0, 12)}...${report.mint.slice(-10)} · ${report.onchain.tokenProgram}`,
    116,
    236
  );

  // Score Circle
  ctx.beginPath();
  ctx.arc(930, 200, 44, 0, Math.PI * 2);
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(
    930,
    200,
    44,
    -Math.PI / 2,
    -Math.PI / 2 + (Math.PI * 2 * report.score) / 100
  );
  ctx.strokeStyle = theme.fg;
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.stroke();

  ctx.fillStyle = "#0F172A";
  ctx.font = "bold 28px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(report.score), 930, 209);
  ctx.textAlign = "left";

  // Verdict text
  ctx.fillStyle = theme.fg;
  ctx.font = "bold 24px Inter, system-ui, sans-serif";
  ctx.fillText(report.verdictLabel, 992, 196);
  ctx.fillStyle = "#334155";
  ctx.font = "600 18px Inter, system-ui, sans-serif";
  ctx.fillText(`Price: $${report.priceUsd.toPrecision(4)}`, 992, 226);

  // 4 quick stat boxes
  const stats = [
    {
      label: "Mint & Freeze",
      val:
        !report.onchain.mintAuthority && !report.onchain.freezeAuthority
          ? "Locked"
          : "Active / Regulated",
    },
    { label: "Pool Liquidity", val: formatCompactUsd(report.totalReserveUsd) },
    {
      label: "Top 10 Holders",
      val:
        report.holders.top10Pct !== null
          ? `${report.holders.top10Pct.toFixed(1)}%`
          : "Indexing",
    },
    {
      label: "$250 Round-Trip Loss",
      val:
        report.roundTrip250?.roundTripLossPct !== null &&
        report.roundTrip250?.roundTripLossPct !== undefined
          ? `${report.roundTrip250.roundTripLossPct.toFixed(2)}%`
          : "N/A",
    },
  ];

  stats.forEach((s, i) => {
    const bx = 84 + i * 264;
    drawRoundedRect(ctx, bx, 294, 244, 96, 18);
    ctx.fillStyle = "#F8FAFC";
    ctx.fill();
    ctx.strokeStyle = "#E2E8F0";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#64748B";
    ctx.font = "600 16px Inter, system-ui, sans-serif";
    ctx.fillText(s.label, bx + 20, 330);

    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 24px Inter, system-ui, sans-serif";
    ctx.fillText(s.val, bx + 20, 368);
  });

  // Plain-English takeaways
  ctx.fillStyle = "#475569";
  ctx.font = "bold 16px Inter, system-ui, sans-serif";
  ctx.fillText("PLAIN-ENGLISH VERDICT SUMMARY", 86, 434);

  ctx.fillStyle = "#1E293B";
  ctx.font = "500 18px Inter, system-ui, sans-serif";
  report.plainEnglishBullets.slice(0, 2).forEach((b, idx) => {
    const clean = b.length > 98 ? `${b.slice(0, 95)}...` : b;
    ctx.fillText(`•  ${clean}`, 86, 468 + idx * 32);
  });

  // Footer attribution
  ctx.fillStyle = "#64748B";
  ctx.font = "500 16px Inter, system-ui, sans-serif";
  ctx.fillText(
    "Data powered by CoinGecko Analyst API · Solana Mainnet RPC · Jupiter v1",
    86,
    556
  );

  const link = document.createElement("a");
  link.download = `cleargecko-${report.symbol.toLowerCase().replace(/[^a-z0-9]/g, "") || "token"}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
