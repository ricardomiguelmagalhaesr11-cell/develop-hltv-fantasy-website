import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { matches, matchPlayerStats, players, teams } from "@/db/schema";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const playerId = Number(id);
    if (!Number.isInteger(playerId) || playerId <= 0) {
      return NextResponse.json(
        { error: "ID de jogador inválido." },
        { status: 400 }
      );
    }

    const [player] = await db
      .select()
      .from(players)
      .where(eq(players.id, playerId))
      .limit(1);

    if (!player) {
      return NextResponse.json(
        { error: "Jogador não encontrado." },
        { status: 404 }
      );
    }

    const [team] = await db
      .select()
      .from(teams)
      .where(eq(teams.id, player.teamId))
      .limit(1);

    const allTeams = await db
      .select()
      .from(teams)
      .where(eq(teams.tournamentId, player.tournamentId));
    const teamById = new Map(allTeams.map((t) => [t.id, t]));

    const historyRows = await db
      .select({
        stat: {
          teamId: matchPlayerStats.teamId,
          kills: matchPlayerStats.kills,
          deaths: matchPlayerStats.deaths,
          assists: matchPlayerStats.assists,
          adr: matchPlayerStats.adr,
          kast: matchPlayerStats.kast,
          rating: matchPlayerStats.rating,
          openingKills: matchPlayerStats.openingKills,
          awpKills: matchPlayerStats.awpKills,
          clutches: matchPlayerStats.clutches,
          roleMetrics:matchPlayerStats.roleMetrics,
          baseFantasyPoints: matchPlayerStats.baseFantasyPoints,
        },
        match: matches,
      })
      .from(matchPlayerStats)
      .innerJoin(matches, eq(matchPlayerStats.matchId, matches.id))
      .where(
        and(
          eq(matchPlayerStats.playerId, playerId),
          eq(matches.status, "finished")
        )
      )
      .orderBy(asc(matches.id));

    const history = historyRows.map(({ stat, match }) => {
      const oppId =
        match.teamAId === stat.teamId ? match.teamBId : match.teamAId;
      const opp = oppId ? teamById.get(oppId) : undefined;
      const won =
        match.winnerTeamId === stat.teamId ||
        (stat.teamId === match.teamAId && match.scoreA > match.scoreB) ||
        (stat.teamId === match.teamBId && match.scoreB > match.scoreA);
      return {
        matchId: match.id,
        stage: match.stage,
        mapName: match.mapName,
        scheduledAt: match.scheduledAt,
        opponentCode: opp?.code ?? "TBD",
        opponentName: opp?.name ?? "TBD",
        scoreText:
          stat.teamId === match.teamAId
            ? `${match.scoreA}-${match.scoreB}`
            : `${match.scoreB}-${match.scoreA}`,
        won,
        kills: stat.kills,
        deaths: stat.deaths,
        assists: stat.assists,
        adr: stat.adr,
        kast: stat.kast,
        rating: stat.rating,
        openingKills: stat.openingKills,
        awpKills: stat.awpKills,
        clutches: stat.clutches,
        duels:stat.roleMetrics?.duels,
        baseFantasyPoints: stat.baseFantasyPoints,
      };
    });

    return NextResponse.json({ player, team, history });
  } catch (err) {
    console.error("GET /api/players/[id] error:", err);
    return NextResponse.json(
      { error: "Erro ao carregar jogador." },
      { status: 500 }
    );
  }
}
