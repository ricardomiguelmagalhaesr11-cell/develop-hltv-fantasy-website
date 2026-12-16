import React from "react";
import { PricingApiClient } from "@/components/PricingApiClient";
import { getCurrentUser } from "@/lib/auth";
import { getFullTournamentPayload } from "@/lib/tournament-service";

export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const [payload, user] = await Promise.all([
    getFullTournamentPayload(),
    getCurrentUser(),
  ]);

  if (!payload) {
    return null;
  }

  const safe = JSON.parse(JSON.stringify(payload));
  return (
    <PricingApiClient
      tournament={safe.tournament}
      players={safe.players}
      initialUser={user}
    />
  );
}
