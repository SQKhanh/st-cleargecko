import type { Metadata } from "next";
import { headers } from "next/headers";
import { DM_Sans } from "next/font/google";
import { ANTI_FOUC_SCRIPT } from "@/infra/theme-script";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-cg-sans",
  display: "swap",
});

const metadataBaseUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "https://st-cleargecko.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(metadataBaseUrl),
  title: "ClearGecko — Know Before You Swap on Solana",
  description:
    "Instant pre-swap rug check, plain-English risk verdict, round-trip exit simulator, multi-currency Solana Pay QR, and 1-tap Solana Blinks powered by CoinGecko Analyst API, Solana RPC & Jupiter.",
  icons: {
    icon: "/shield-badge.svg",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Reading headers opts SSR pages into middleware CSP nonce propagation while
  // ANTI_FOUC_SCRIPT is authorized statically via SHA-256 hash (0 React #418 DOM nonce mismatch).
  await headers();
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={dmSans.variable}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: ANTI_FOUC_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        {children}
      </body>
    </html>
  );
}
