"use client";

import { useEffect, useRef, useState } from "react";
import type { MatchStatsPayloadDTO } from "@/lib/types";

export type MatchStatsEntry = MatchStatsPayloadDTO | { error: true };

export function useMatchStats(matchId: number | null | undefined) {
  const [cache, setCache] = useState<Record<number, MatchStatsEntry>>({});
  const requested = useRef(new Set<number>());

  useEffect(() => {
    if (!matchId || requested.current.has(matchId)) return;
    requested.current.add(matchId);
    let cancelled = false;
    fetch(`/api/matches/${matchId}/stats`, { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("stats request failed");
        return response.json() as Promise<MatchStatsPayloadDTO>;
      })
      .then((payload) => {
        if (!cancelled) setCache((previous) => ({ ...previous, [matchId]: payload }));
      })
      .catch(() => {
        if (!cancelled) setCache((previous) => ({ ...previous, [matchId]: { error: true } }));
      });
    return () => {
      cancelled = true;
      requested.current.delete(matchId);
    };
  }, [matchId]);

  const entry = matchId ? cache[matchId] : undefined;
  return {
    entry,
    loading: Boolean(matchId && !entry),
  };
}
