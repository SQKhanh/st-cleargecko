"use client";

import { useEffect, useState } from "react";
import { BONK_MINT, JUP_MINT, NVDAX_MINT, WIF_MINT } from "@/domain/constants";
import type { DiscoveryPoolItem } from "@/domain/types";
import type { PresetItem } from "@/features/shell/TokenSearchBar";
import { safeFetchJson } from "@/shared/fetch-json";

export const FALLBACK_PRESETS: PresetItem[] = [
  { id: "bonk", label: "BONK", tag: "Safe", mint: BONK_MINT },
  { id: "jup", label: "JUP", tag: "DeFi", mint: JUP_MINT },
  { id: "nvdax", label: "NVDAx", tag: "Stock", mint: NVDAX_MINT },
  { id: "wif", label: "WIF", tag: "Meme", mint: WIF_MINT },
  { id: "trending", label: "Trending #1", tag: "Trending", mint: BONK_MINT },
  { id: "new_pool", label: "New Pool", tag: "Rug Test", mint: WIF_MINT },
];

export function useDiscoveryFeeds(initial: {
  presets: PresetItem[];
  trending: DiscoveryPoolItem[];
  newPools: DiscoveryPoolItem[];
  safest: DiscoveryPoolItem[];
  rwa: DiscoveryPoolItem[];
}) {
  const [presets, setPresets] = useState<PresetItem[]>(
    initial.presets.length > 0 ? initial.presets : FALLBACK_PRESETS
  );
  const [trending, setTrending] = useState<DiscoveryPoolItem[]>(initial.trending);
  const [newPools, setNewPools] = useState<DiscoveryPoolItem[]>(initial.newPools);
  const [safest, setSafest] = useState<DiscoveryPoolItem[]>(initial.safest);
  const [rwa, setRwa] = useState<DiscoveryPoolItem[]>(initial.rwa);

  useEffect(() => {
    if (initial.trending.length > 0) return;
    const controller = new AbortController();
    safeFetchJson<{
      presets?: PresetItem[];
      trending?: DiscoveryPoolItem[];
      newPools?: DiscoveryPoolItem[];
      safest?: DiscoveryPoolItem[];
      rwa?: DiscoveryPoolItem[];
    }>("/api/discover", { signal: controller.signal })
      .then((d) => {
        if (Array.isArray(d.presets) && d.presets.length > 0) setPresets(d.presets);
        if (Array.isArray(d.trending)) setTrending(d.trending);
        if (Array.isArray(d.newPools)) setNewPools(d.newPools);
        if (Array.isArray(d.safest)) setSafest(d.safest);
        if (Array.isArray(d.rwa)) setRwa(d.rwa);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [initial.trending.length]);

  return { presets, trending, newPools, safest, rwa };
}
