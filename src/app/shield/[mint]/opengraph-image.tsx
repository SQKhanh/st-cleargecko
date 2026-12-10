import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { renderClearGeckoOgImage } from "@/shared/cards/og-card";
import { buildTokenShieldReport } from "@/services/token-shield.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function ShieldOpenGraphImage({
  params,
}: {
  params: Promise<{ mint: string }>;
}) {
  try {
    const { mint } = await params;
    if (!isValidSolanaAddress(mint)) {
      return renderClearGeckoOgImage(null);
    }
    const report = await Promise.race([
      buildTokenShieldReport(mint),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 4500)),
    ]);
    return renderClearGeckoOgImage(report);
  } catch {
    return renderClearGeckoOgImage(null);
  }
}
