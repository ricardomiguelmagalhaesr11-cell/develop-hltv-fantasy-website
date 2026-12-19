import React from "react";
import { EventHubClient } from "@/components/EventHubClient";
import { getCurrentUser } from "@/lib/auth";
import { MAIN_TOURNAMENT_HLTV_ID } from "@/lib/constants";
import { getFullTournamentPayload } from "@/lib/tournament-service";

export const dynamic = "force-dynamic";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const [payload, user, query] = await Promise.all([
    getFullTournamentPayload(),
    getCurrentUser(),
    searchParams,
  ]);

  if (!payload) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#1b1f23] p-6 text-center text-sm text-[#d5d9dc]">
        <div className="hltv-box max-w-md p-6">
          <h1 className="text-base font-extrabold text-white">
            Base de dados por inicializar
          </h1>
          <p className="mt-2 text-xs text-[#929a9e]">
            Execute o seed da Roman Imperium Cup X para carregar as 13 equipas e 65 jogadores.
          </p>
        </div>
      </div>
    );
  }

  return (
    <EventHubClient
      initialData={JSON.parse(JSON.stringify(payload))}
      initialUser={user}
      initialTab={query.tab === "transmissao" && payload.tournament.hltvId === MAIN_TOURNAMENT_HLTV_ID ? "broadcast" : undefined}
    />
  );
}
