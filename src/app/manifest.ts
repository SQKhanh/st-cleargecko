import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ClearGecko — Solana Pre-Swap Safety & Pay",
    short_name: "ClearGecko",
    description:
      "Check Solana tokens in 2 seconds, verify instant DEX cash-out, quarantine scam airdrops, and pay with guarded Solana Pay QR.",
    start_url: "/",
    display: "standalone",
    background_color: "#F8FAFC",
    theme_color: "#0F172A",
    icons: [
      {
        src: "/shield-badge.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
