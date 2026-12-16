"use client";

import { UserRound } from "lucide-react";
import { useState } from "react";
import { getPlayerPhoto, type PortraitIdentity } from "@/lib/player-images";

interface PlayerPortraitProps {
  player: PortraitIdentity;
  className?: string;
  loading?: "lazy" | "eager";
  fit?: "contain" | "cover";
}

export function PlayerPortrait({ player, className = "", loading = "lazy", fit = "contain" }: PlayerPortraitProps) {
  const [failedPhotos, setFailedPhotos] = useState<string[]>([]);
  const builtInPhoto = getPlayerPhoto({ ...player, photoUrl: null });
  const photo = [player.photoUrl, builtInPhoto].find(
    (candidate): candidate is string => Boolean(candidate) && !failedPhotos.includes(candidate as string)
  );

  if (!photo) {
    return (
      <div
        className={`flex items-end justify-center ${className}`}
        role="img"
        aria-label={`Fotografia de ${player.nickname} indisponível`}
        title="Fotografia indisponível"
      >
        <UserRound aria-hidden="true" className="h-[72%] w-[72%] text-[#94a7b5]/25" strokeWidth={0.8} />
      </div>
    );
  }

  return (
    // Images from the organizer may come from another HTTPS host.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={photo}
      alt={`Fotografia de ${player.nickname}`}
      loading={loading}
      decoding="async"
      onError={() => setFailedPhotos((previous) => [...previous, photo])}
      className={`${fit === "cover" ? "object-cover object-top" : "object-contain object-bottom"} ${className}`}
    />
  );
}
