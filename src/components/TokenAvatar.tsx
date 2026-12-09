"use client";

import React, { useEffect, useRef, useState } from "react";

interface TokenAvatarProps {
  imageUrl: string | null | undefined;
  symbol: string;
  size?: "sm" | "md" | "lg";
}

export function TokenAvatar({ imageUrl, symbol, size = "md" }: TokenAvatarProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setFailed(false);
    if (
      imgRef.current &&
      imgRef.current.complete &&
      imgRef.current.naturalWidth > 1
    ) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [imageUrl]);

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

  const label =
    (symbol || "TK")
      .replace(/[^A-Za-z0-9]/g, "")
      .slice(0, 3)
      .toUpperCase() || "TK";

  return (
    <div
      className={`relative ${dims} flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200/80 bg-gradient-to-br from-slate-100 to-slate-200/80 font-semibold text-slate-700 shadow-xs`}
    >
      <span aria-hidden={isValidImg && loaded && !failed}>{label}</span>
      {isValidImg && !failed && (
        <img
          ref={imgRef}
          src={imageUrl as string}
          alt={symbol}
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth > 1) {
              setLoaded(true);
            } else {
              setFailed(true);
            }
          }}
          onError={() => {
            setFailed(true);
            setLoaded(false);
          }}
          className={`absolute inset-0 h-full w-full bg-white object-cover transition-opacity duration-150 ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
    </div>
  );
}
