import React, { Suspense } from "react";
import { MatchesClient, MatchesScoreboard } from "@/components/MatchesClient";
import { getCurrentUser } from "@/lib/auth";
import { buildMatchScoreboard, CITO_LIVE_REFRESH_MS, getCitoRomanImperiumResults } from "@/lib/cito-roman-imperium";
import { MAIN_TOURNAMENT_HLTV_ID } from "@/lib/constants";
import { getFullTournamentPayload } from "@/lib/tournament-service";
import type { MatchDTO, TeamDTO, TournamentDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

async function TournamentScoreboard({ tournament, matches, teams }: {
  tournament: Pick<TournamentDTO, "id" | "hltvId">;
  matches: MatchDTO[];
  teams: TeamDTO[];
}) {
  const results = await getCitoRomanImperiumResults(tournament.hltvId);
  const scoreboard = buildMatchScoreboard(tournament, matches, results);
  const teamKeys = new Map<string, TeamDTO | null>();
  const normalized = (name: string) => name.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  for (const team of teams) {
    const key = normalized(team.name);
    teamKeys.set(key, teamKeys.has(key) ? null : team);
  }

  if (scoreboard.source === "cito") {
    for (const group of scoreboard.groups) {
      for (const match of group.matches) {
        for (const side of [match.teamA, match.teamB]) {
          const team = teamKeys.get(normalized(side.name));
          if (team) {
            side.code = team.code;
            side.primaryColor = team.primaryColor;
          }
        }
      }
    }
  }

  return <MatchesScoreboard scoreboard={scoreboard} />;
}

export default async function MatchesPage() {
  const [payload, user] = await Promise.all([
    getFullTournamentPayload(),
    getCurrentUser(),
  ]);

  if (!payload) return null;

  const { tournament, teams, matches } = payload;
  const refresh = tournament.hltvId === MAIN_TOURNAMENT_HLTV_ID && Boolean(process.env.CITO_API_KEY?.trim());
  return (
    <MatchesClient
      tournament={{ name: tournament.name, hltvId: tournament.hltvId }}
      teams={teams}
      initialUser={user}
      refreshIntervalMs={refresh ? CITO_LIVE_REFRESH_MS : undefined}
    >
      <Suspense fallback={<p className="hltv-box p-4 text-xs text-[#aabcc8]" role="status">A carregar jogos…</p>}>
        <TournamentScoreboard tournament={tournament} matches={matches} teams={teams} />
      </Suspense>
    </MatchesClient>
  );
}
