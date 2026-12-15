import React from "react";
import { QUOTE_WINDOW_MS } from "@/domain/quote-time";

// This stream can cross the expiry boundary before the browser hydrates.
// Absolute endpoints remain true without JS, even when delivery is delayed.
export function QuoteWindow({ stamp }: { stamp: string }) {
  const start = new Date(stamp);
  const end = new Date(start.getTime() + QUOTE_WINDOW_MS);
  if (!Number.isFinite(end.getTime())) return <>Quote time unknown.</>;
  const iso = start.toISOString();
  return (
    <>
      <span className="inline-block max-w-full">Snapshot <time dateTime={iso} title={iso}>{iso.slice(11, 23)} UTC</time>.</span>{" "}
      <span className="inline-block max-w-full" title={end.toISOString()}>Stale from {end.toISOString().slice(11, 23)} UTC.</span>
    </>
  );
}
