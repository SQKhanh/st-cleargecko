import { BONK_MINT } from "@/lib/constants";
import { renderClearGeckoOgImage } from "@/lib/og-card";
import { buildTokenShieldReport } from "@/lib/shield-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function HomeOpenGraphImage() {
  try {
    const report = await Promise.race([
      buildTokenShieldReport(BONK_MINT),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
    ]);
    return renderClearGeckoOgImage(report);
  } catch {
    return renderClearGeckoOgImage(null);
  }
}
