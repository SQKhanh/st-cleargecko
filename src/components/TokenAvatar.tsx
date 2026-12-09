"use client";

import React, { useState } from "react";

interface TokenAvatarProps {
  imageUrl: string | null | undefined;
  symbol: string;
  size?: "sm" | "md" | "lg";
}

export function TokenAvatar({ imageUrl, symbol, size = "md" }: TokenAvatarProps) {
  const [failed, setFailed] = useState(false);

  const dims =
    size === "lg"
      ? "h-14 w-14 text-lg"
      : size === "sm"
        ? "h-8 w-8 text-xs"
        : "h-10 w-10 text-sm";

  const isValidImg =
    Boolean(imageUrl) &&
    typeof imageUrl === "string" &&
    imageUrl.startsWith("https://") &&
    !imageUrl.includes("missing.png");

  if (isValidImg && !failed) {
    return (
      <img
        src={imageUrl as string}
        alt={symbol}
        onError={() => setFailed(true)}
        className={`${dims} shrink-0 rounded-2xl border border-slate-200/80 bg-white object-cover shadow-xs`}
      />
    );
  }

  const label = (symbol || "TK").replace(/[^A-Za-z0-9]/g, "").slice(0, 3).toUpperCase() || "TK";
  return (
    <div
      className={`${dims} flex shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-100 to-slate-200/80 font-semibold text-slate-700`}
    >
      {label}
    </div>
  );
}
