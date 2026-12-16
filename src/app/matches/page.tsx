import React from "react";
import { MatchesClient } from "@/components/MatchesClient";
import { getCurrentUser } from "@/lib/auth";
import { getFullTournamentPayload } from "@/lib/tournament-service";

export const dynamic = "force-dynamic";

export default async function MatchesPage() {
  const [payload, user] = await Promise.all([
    getFullTournamentPayload(),
    getCurrentUser(),
  ]);

  if (!payload) {
    return null;
  }

  const safe = JSON.parse(JSON.stringify(payload));
  return (
    <MatchesClient
      tournament={safe.tournament}
      teams={safe.teams}
      matches={safe.matches}
      initialUser={user}
    />
  );
}
