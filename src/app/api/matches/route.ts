import { NextResponse } from "next/server";
import { getFullTournamentPayload } from "@/lib/tournament-service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const payload = await getFullTournamentPayload();
    if (!payload) {
      return NextResponse.json({ matches: [], teams: [] });
    }
    return NextResponse.json({
      tournament: payload.tournament,
      matches: payload.matches,
      teams: payload.teams,
    });
  } catch (err) {
    console.error("GET /api/matches error:", err);
    return NextResponse.json(
      { error: "Erro ao carregar jogos." },
      { status: 500 }
    );
  }
}
