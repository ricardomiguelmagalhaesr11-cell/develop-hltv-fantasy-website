import { NextResponse } from "next/server";
import { and, eq, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { matches, matchPlayerStats, players, teams } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import {
  getMainTournament,
  recalculateStandingsAndScores,
  recalculateTournamentPrices,
} from "@/lib/tournament-service";

const importMatchSchema = z.object({
  mode: z.literal("match_stats"),
  matchId: z.number().int().positive().optional(),
  teamACode: z.string().min(2).max(10).optional(),
  teamBCode: z.string().min(2).max(10).optional(),
  stage: z
    .enum(["Group A", "Group B", "Playoffs UB", "Playoffs LB", "Grand Final"])
    .optional(),
  bestOf: z.union([z.literal(1), z.literal(3), z.literal(5)]).optional(),
  mapName: z.string().max(40).optional(),
  scoreA: z.number().int().min(0).max(60),
  scoreB: z.number().int().min(0).max(60),
  status: z.enum(["scheduled", "live", "finished"]).default("finished"),
  players: z.array(
    z.object({
      nickname: z.string().min(1),
      kills: z.number().int().min(0),
      deaths: z.number().int().min(0),
      assists: z.number().int().min(0).default(0),
      flashAssists: z.number().int().min(0).default(0),
      adr: z.number().min(0).default(70),
      kast: z.number().min(0).max(100).default(70),
      rating: z.number().min(0).max(3.5),
      openingKills: z.number().int().min(0).default(0),
      awpKills: z.number().int().min(0).default(0),
      clutches: z.number().int().min(0).default(0),
      multiKills: z.number().int().min(0).default(0),
    })
  ),
});

const importRatingsSchema = z.object({
  mode: z.literal("player_ratings"),
  updates: z.array(
    z.object({
      nickname: z.string().min(1),
      rating: z.number().min(0.4).max(2.0),
      adr: z.number().min(30).max(140).optional(),
      kast: z.number().min(30).max(100).optional(),
    })
  ),
});

export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json({
      integrations: {
        pandascoreConfigured: Boolean(process.env.PANDASCORE_API_KEY),
        gridConfigured: Boolean(process.env.GRID_API_KEY),
        hltvOfficialApi: false,
      },
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Acesso restrito a administradores." }, { status: 403 });
    }
    return NextResponse.json({ error: "Erro ao verificar integrações." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const tournament = await getMainTournament();
    if (!tournament) {
      return NextResponse.json({ error: "Torneio não encontrado." }, { status: 404 });
    }

    const body = await req.json();

    if (body?.mode === "player_ratings") {
      const parsed = importRatingsSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "JSON inválido para atualização de ratings." },
          { status: 400 }
        );
      }

      const allPlayers = await db
        .select()
        .from(players)
        .where(eq(players.tournamentId, tournament.id));
      const byLower = new Map(
        allPlayers.map((p) => [p.nickname.toLowerCase(), p])
      );

      let updated = 0;
      const missing: string[] = [];

      for (const u of parsed.data.updates) {
        const target = byLower.get(u.nickname.toLowerCase());
        if (!target) {
          missing.push(u.nickname);
          continue;
        }
        await db
          .update(players)
          .set({
            rating: u.rating,
            adr: u.adr ?? target.adr,
            kast: u.kast ?? target.kast,
          })
          .where(eq(players.id, target.id));
        updated++;
      }

      await recalculateTournamentPrices(tournament.id);

      return NextResponse.json({
        ok: true,
        updated,
        missing,
        message: `${updated} jogadores atualizados e preços recalculados.`,
      });
    }

    const parsed = importMatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "Formato JSON inválido. Verifique o modelo.",
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const allTeams = await db
      .select()
      .from(teams)
      .where(eq(teams.tournamentId, tournament.id));
    const teamByCode = new Map(
      allTeams.map((t) => [t.code.toUpperCase(), t])
    );

    let targetMatchId = data.matchId ?? null;
    if (!targetMatchId && data.teamACode && data.teamBCode) {
      const tA = teamByCode.get(data.teamACode.toUpperCase());
      const tB = teamByCode.get(data.teamBCode.toUpperCase());
      if (tA && tB) {
        const [found] = await db
          .select()
          .from(matches)
          .where(
            and(
              eq(matches.tournamentId, tournament.id),
              or(
                and(eq(matches.teamAId, tA.id), eq(matches.teamBId, tB.id)),
                and(eq(matches.teamAId, tB.id), eq(matches.teamBId, tA.id))
              )
            )
          )
          .limit(1);
        if (found) {
          targetMatchId = found.id;
        } else {
          const [created] = await db
            .insert(matches)
            .values({
              tournamentId: tournament.id,
              stage: data.stage ?? "Group A",
              bestOf: data.bestOf ?? 1,
              mapName: data.mapName ?? "Mirage",
              teamAId: tA.id,
              teamBId: tB.id,
              status: data.status,
              scheduledAt: "Importado JSON",
            })
            .returning({ id: matches.id });
          targetMatchId = created.id;
        }
      }
    }

    if (!targetMatchId) {
      return NextResponse.json(
        { error: "Indique um matchId válido ou teamACode + teamBCode." },
        { status: 400 }
      );
    }

    const [match] = await db
      .select()
      .from(matches)
      .where(eq(matches.id, targetMatchId))
      .limit(1);
    if (!match) {
      return NextResponse.json({ error: "Jogo não encontrado." }, { status: 404 });
    }

    const allPlayers = await db
      .select()
      .from(players)
      .where(eq(players.tournamentId, tournament.id));
    const byLower = new Map(allPlayers.map((p) => [p.nickname.toLowerCase(), p]));

    const missing: string[] = [];
    const statValues = [];
    for (const ps of data.players) {
      const p = byLower.get(ps.nickname.toLowerCase());
      if (!p) {
        missing.push(ps.nickname);
        continue;
      }
      statValues.push({
        matchId: match.id,
        playerId: p.id,
        teamId: p.teamId,
        kills: ps.kills,
        deaths: ps.deaths,
        assists: ps.assists,
        flashAssists: ps.flashAssists,
        adr: ps.adr,
        kast: ps.kast,
        rating: ps.rating,
        openingKills: ps.openingKills,
        awpKills: ps.awpKills,
        clutches: ps.clutches,
        multiKills: ps.multiKills,
      });
    }

    const winnerTeamId =
      data.status === "finished"
        ? data.scoreA > data.scoreB
          ? match.teamAId
          : data.scoreB > data.scoreA
          ? match.teamBId
          : null
        : null;

    await db
      .update(matches)
      .set({
        scoreA: data.scoreA,
        scoreB: data.scoreB,
        roundsA: data.scoreA,
        roundsB: data.scoreB,
        mapName: data.mapName ?? match.mapName,
        status: data.status,
        winnerTeamId,
      })
      .where(eq(matches.id, match.id));

    if (statValues.length > 0) {
      await db
        .delete(matchPlayerStats)
        .where(eq(matchPlayerStats.matchId, match.id));
      await db.insert(matchPlayerStats).values(statValues);
    }

    await recalculateStandingsAndScores(tournament.id);

    return NextResponse.json({
      ok: true,
      importedPlayers: statValues.length,
      missing,
      message: `Jogo #${match.id} importado (${statValues.length} jogadores) e pontos recalculados!`,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Acesso restrito a administradores." }, { status: 403 });
    }
    console.error("POST /api/admin/import error:", err);
    return NextResponse.json({ error: "Erro ao importar JSON." }, { status: 500 });
  }
}
