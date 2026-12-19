import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { matches, matchPlayerStats, players } from "@/db/schema";
import { ensureFantasyBoosterSchema } from "@/db/ensure-booster-schema";
import { requireAdmin } from "@/lib/auth";
import { generateRealisticMatchStats } from "@/lib/scoring";
import { recalculateStandingsAndScores } from "@/lib/tournament-service";

const statEntrySchema = z.object({
  playerId: z.number().int().positive(),
  teamId: z.number().int().positive(),
  kills: z.number().int().min(0).max(120),
  deaths: z.number().int().min(0).max(120),
  assists: z.number().int().min(0).max(60),
  flashAssists: z.number().int().min(0).max(40).default(0),
  adr: z.number().min(0).max(250),
  kast: z.number().min(0).max(100),
  rating: z.number().min(0).max(3.5),
  openingKills: z.number().int().min(0).max(40).default(0),
  awpKills: z.number().int().min(0).max(80).default(0),
  clutches: z.number().int().min(0).max(20).default(0),
  multiKills: z.number().int().min(0).max(40).default(0),
});

const updateMatchSchema = z.object({
  teamAId: z.number().int().positive().nullable().optional(),
  teamBId: z.number().int().positive().nullable().optional(),
  mapName: z.string().trim().max(40).nullable().optional(),
  scoreA: z.number().int().min(0).max(60),
  scoreB: z.number().int().min(0).max(60),
  roundsA: z.number().int().min(0).max(150).optional(),
  roundsB: z.number().int().min(0).max(150).optional(),
  status: z.enum(["scheduled", "live", "finished"]),
  autoSimulate: z.boolean().optional(),
  stats: z.array(statEntrySchema).optional(),
});

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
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

    const body = await req.json();
    const parsed = updateMatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 }
      );
    }

    const teamAId =
      parsed.data.teamAId !== undefined ? parsed.data.teamAId : match.teamAId;
    const teamBId =
      parsed.data.teamBId !== undefined ? parsed.data.teamBId : match.teamBId;

    let scoreA = parsed.data.scoreA;
    let scoreB = parsed.data.scoreB;
    let roundsA = parsed.data.roundsA ?? scoreA;
    let roundsB = parsed.data.roundsB ?? scoreB;
    let statsToInsert = parsed.data.stats;

    if (parsed.data.autoSimulate && teamAId && teamBId) {
      if (scoreA === 0 && scoreB === 0) {
        scoreA = match.bestOf >= 3 ? 2 : 13;
        scoreB = match.bestOf >= 3 ? 1 : 9;
      }
      const rosterA = await db
        .select()
        .from(players)
        .where(eq(players.teamId, teamAId));
      const rosterB = await db
        .select()
        .from(players)
        .where(eq(players.teamId, teamBId));

      const sim = generateRealisticMatchStats(
        rosterA,
        rosterB,
        scoreA,
        scoreB,
        match.bestOf
      );
      roundsA = sim.roundsA;
      roundsB = sim.roundsB;
      statsToInsert = sim.stats.map((s) => ({
        playerId: s.playerId,
        teamId: s.teamSide === "A" ? teamAId : teamBId,
        kills: s.kills,
        deaths: s.deaths,
        assists: s.assists,
        flashAssists: s.flashAssists,
        adr: s.adr,
        kast: s.kast,
        rating: s.rating,
        openingKills: s.openingKills,
        awpKills: s.awpKills,
        clutches: s.clutches,
        multiKills: s.multiKills,
      }));
    }

    const winnerTeamId =
      parsed.data.status === "finished"
        ? scoreA > scoreB
          ? teamAId
          : scoreB > scoreA
          ? teamBId
          : null
        : null;

    await db
      .update(matches)
      .set({
        teamAId,
        teamBId,
        mapName:
          parsed.data.mapName !== undefined ? parsed.data.mapName : match.mapName,
        scoreA,
        scoreB,
        roundsA,
        roundsB,
        winnerTeamId,
        status: parsed.data.status,
      })
      .where(eq(matches.id, matchId));

    if (statsToInsert && statsToInsert.length > 0) {
      await ensureFantasyBoosterSchema();
      await db
        .delete(matchPlayerStats)
        .where(eq(matchPlayerStats.matchId, matchId));
      await db.insert(matchPlayerStats).values(
        statsToInsert.map((s) => ({
          matchId,
          playerId: s.playerId,
          teamId: s.teamId,
          kills: s.kills,
          deaths: s.deaths,
          assists: s.assists,
          flashAssists: s.flashAssists,
          adr: s.adr,
          kast: s.kast,
          rating: s.rating,
          openingKills: s.openingKills,
          awpKills: s.awpKills,
          clutches: s.clutches,
          multiKills: s.multiKills,
        }))
      );
    }

    await recalculateStandingsAndScores(match.tournamentId);

    return NextResponse.json({
      ok: true,
      message:
        "Jogo guardado! Classificações de grupos e pontuações Fantasy recalculadas.",
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Acesso restrito a administradores." }, { status: 403 });
    }
    console.error("PUT /api/admin/matches/[id] error:", err);
    return NextResponse.json(
      { error: "Erro ao atualizar resultado do jogo." },
      { status: 500 }
    );
  }
}
