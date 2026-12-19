import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { matches, matchPlayerStats, players, teams } from "@/db/schema";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const matchId = Number(id);
    if (!Number.isInteger(matchId) || matchId <= 0) {
      return NextResponse.json({ error: "ID de jogo inválido." }, { status: 400 });
    }

    const [match] = await db
      .select()
      .from(matches)
      .where(eq(matches.id, matchId))
      .limit(1);

    if (!match) {
      return NextResponse.json({ error: "Jogo não encontrado." }, { status: 404 });
    }

    const [teamA] = match.teamAId
      ? await db.select().from(teams).where(eq(teams.id, match.teamAId)).limit(1)
      : [null];
    const [teamB] = match.teamBId
      ? await db.select().from(teams).where(eq(teams.id, match.teamBId)).limit(1)
      : [null];

    const statRows = await db
      .select({
        id: matchPlayerStats.id,
        playerId: matchPlayerStats.playerId,
        teamId: matchPlayerStats.teamId,
        kills: matchPlayerStats.kills,
        deaths: matchPlayerStats.deaths,
        assists: matchPlayerStats.assists,
        flashAssists: matchPlayerStats.flashAssists,
        adr: matchPlayerStats.adr,
        kast: matchPlayerStats.kast,
        rating: matchPlayerStats.rating,
        openingKills: matchPlayerStats.openingKills,
        awpKills: matchPlayerStats.awpKills,
        clutches: matchPlayerStats.clutches,
        roleMetrics: matchPlayerStats.roleMetrics,
        multiKills: matchPlayerStats.multiKills,
        baseFantasyPoints: matchPlayerStats.baseFantasyPoints,
        nickname: players.nickname,
        country: players.country,
        primaryRole: players.primaryRole,
      })
      .from(matchPlayerStats)
      .innerJoin(players, eq(matchPlayerStats.playerId, players.id))
      .where(eq(matchPlayerStats.matchId, matchId))
      .orderBy(desc(matchPlayerStats.rating));

    const rosterA = match.teamAId
      ? await db.select().from(players).where(eq(players.teamId, match.teamAId))
      : [];
    const rosterB = match.teamBId
      ? await db.select().from(players).where(eq(players.teamId, match.teamBId))
      : [];

    return NextResponse.json({
      match: { ...match, teamA, teamB },
      stats: statRows,
      rosterA,
      rosterB,
    });
  } catch (err) {
    console.error("GET /api/matches/[id] error:", err);
    return NextResponse.json(
      { error: "Erro ao carregar detalhes do jogo." },
      { status: 500 }
    );
  }
}
