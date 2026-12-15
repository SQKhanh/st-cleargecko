import { BONK_MINT, JUP_MINT, NVDAX_MINT, WIF_MINT } from "@/domain/constants";
import type { DiscoveryPoolItem } from "../types";

const PROFANE_RE = /(shit|fuck|ass|porn|dick|cunt|bitch|nigga|nigger|sex|cock|pussy|boob)/i;
export function discoveryPresets(discovery: { trending: DiscoveryPoolItem[]; newPools: DiscoveryPoolItem[] }) {
  const allowed = (t: DiscoveryPoolItem) => !PROFANE_RE.test(`${t.name} ${t.symbol}`);
  const trendingTop =
    discovery.trending.find(
      (t) =>
        t.mint !== BONK_MINT &&
        t.mint !== JUP_MINT &&
        t.mint !== WIF_MINT &&
        t.mint !== NVDAX_MINT &&
        allowed(t)
    ) ?? discovery.trending.find(allowed);

  const newPoolTop = discovery.newPools.find(allowed);

  return [
    { id: "bonk", label: "BONK", tag: "Meme", mint: BONK_MINT },
    { id: "jup", label: "JUP", tag: "DeFi", mint: JUP_MINT },
    { id: "nvdax", label: "NVDAx", tag: "Stock", mint: NVDAX_MINT },
    { id: "wif", label: "WIF", tag: "Meme", mint: WIF_MINT },
    {
      id: "trending",
      label: trendingTop ? trendingTop.symbol.slice(0, 12) : "Trending #1",
      tag: "Trending",
      mint: trendingTop?.mint || BONK_MINT,
    },
    {
      id: "new_pool",
      label: newPoolTop ? newPoolTop.symbol.slice(0, 12) : "New Pool",
      tag: "Rug Test",
      mint: newPoolTop?.mint || WIF_MINT,
    },
  ];
}
