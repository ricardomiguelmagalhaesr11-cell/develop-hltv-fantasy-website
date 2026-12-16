import { NextResponse } from "next/server";
import {
  getLeaderboardData,
  getMainTournament,
} from "@/lib/tournament-service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const tournament = await getMainTournament();
    if (!tournament) {
      return NextResponse.json({ leaderboard: [] });
    }

    const url = new URL(req.url);
    const leagueParam = url.searchParams.get("leagueId");
    const leagueId =
      leagueParam && Number.isInteger(Number(leagueParam))
        ? Number(leagueParam)
        : undefined;

    const leaderboard = await getLeaderboardData(tournament.id, leagueId);
    return NextResponse.json({ leaderboard });
  } catch (err) {
    console.error("GET /api/leaderboard error:", err);
    return NextResponse.json(
      { error: "Erro ao carregar classificação." },
      { status: 500 }
    );
  }
}
