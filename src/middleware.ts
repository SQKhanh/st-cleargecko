import { NextResponse, type NextRequest } from "next/server";
import { ANTI_FOUC_SCRIPT_CSP_HASH } from "@/infra/theme-script";

export function middleware(req: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const cspHeader = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' ${ANTI_FOUC_SCRIPT_CSP_HASH} 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://coin-images.coingecko.com https://assets.geckoterminal.com https://assets.coingecko.com https://raw.githubusercontent.com https://arweave.net https://ipfs.io",
    "font-src 'self' https://fonts.gstatic.com data:",
    "connect-src 'self' https://api.mainnet-beta.solana.com https://*.helius-rpc.com https://lite-api.jup.ag https://pro-api.coingecko.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", cspHeader);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  response.headers.set("Content-Security-Policy", cspHeader);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|brand|actions\\.json|\\.well-known|shield-badge\\.svg|favicon\\.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
