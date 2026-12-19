"use client";

import { useState } from "react";
import { TEAM_LOGOS } from "@/lib/player-images";

interface TeamCrestProps {
  code: string;
  primaryColor?: string;
  secondaryColor?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}

const SIZE_MAP = {
  xs: { box: 18, font: 7 },
  sm: { box: 22, font: 8 },
  md: { box: 30, font: 9 },
  lg: { box: 42, font: 13 },
  xl: { box: 56, font: 15 },
};

export function TeamCrest({
  code,
  primaryColor = "#2d6da3",
  secondaryColor = "#4b8bc7",
  size = "sm",
  className = "",
}: TeamCrestProps) {
  const { box, font } = SIZE_MAP[size];
  const normalized = (code || "TBD").toUpperCase();
  const label = normalized.slice(0, 4);
  const logo = TEAM_LOGOS[normalized];
  const [failedLogo, setFailedLogo] = useState<string | null>(null);

  if (logo && failedLogo !== logo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/images/teams/${logo}.png`}
        width={box}
        height={box}
        alt={`Emblema ${code}`}
         className={`shrink-0 object-contain ${logo === "zotix" ? "invert " : ""}${className}`}
        loading="lazy"
        onError={() => setFailedLogo(logo)}
      />
    );
  }

  const adjustedFont = label.length >= 4 ? font - 1 : font;
  return (
    <svg width={box} height={box} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" className={`shrink-0 ${className}`} aria-label={`Emblema ${code}`} role="img">
      <path d="M20 2L35 7.5V20.5C35 29.2 28.4 35.6 20 38C11.6 35.6 5 29.2 5 20.5V7.5L20 2Z" fill="#161d24" stroke={primaryColor} strokeWidth="2.5" />
      <path d="M20 5L32 9.5V20.2C32 27.1 26.8 32.3 20 34.4V5Z" fill={primaryColor} fillOpacity="0.28" />
      <path d="M8 9.5L20 5V12L8 15.5V9.5Z" fill={secondaryColor} fillOpacity="0.22" />
      <text x="20" y="24" textAnchor="middle" fill="#f0f3f5" fontSize={adjustedFont * (40 / box) * 0.92} fontWeight="800" fontFamily="Open Sans, sans-serif" letterSpacing="-0.5">{label}</text>
    </svg>
  );
}
