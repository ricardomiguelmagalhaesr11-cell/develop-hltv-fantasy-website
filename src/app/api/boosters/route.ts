import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  fantasyBoosterAssignments,
  fantasyRosterPlayers,
  fantasyRosters,
  matches,
  players,
} from "@/db/schema";
import { ensureFantasyBoosterSchema } from "@/db/ensure-booster-schema";
import { getCurrentUser } from "@/lib/auth";
import { canAssignBooster, isMatchLocked } from "@/lib/booster-triggers";
import { FANTASY_BOOSTERS } from "@/lib/constants";
import {
  getMainTournament,
  getRosterBreakdown,
  recalculateStandingsAndScores,
} from "@/lib/tournament-service";

const VALID_BOOSTERS = new Set(FANTASY_BOOSTERS.map((booster) => booster.id));

const assignmentSchema = z.object({
  boosterId: z.string().min(1),
  playerId: z.number().int().positive(),
  matchId: z.number().int().positive(),
});

const saveAssignmentsSchema = z.object({
  assignments: z.array(assignmentSchema).max(FANTASY_BOOSTERS.length),
});

export async function PUT(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Inicia sessão para guardar boosters." },
        { status: 401 }
      );
    }

    const tournament = await getMainTournament();
    if (!tournament) {
      return NextResponse.json({ error: "Torneio não encontrado." }, { status: 404 });
    }

    const body = await req.json();
    const parsed = saveAssignmentsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Boosters inválidos." },
        { status: 400 }
      );
    }

    await ensureFantasyBoosterSchema();

    const [roster] = await db
      .select({ id: fantasyRosters.id })
      .from(fantasyRosters)
      .where(
        and(
          eq(fantasyRosters.tournamentId, tournament.id),
          eq(fantasyRosters.userId, user.id)
        )
      )
      .limit(1);
    if (!roster) {
      return NextResponse.json(
        { error: "Guarda a tua equipa antes de atribuir boosters." },
        { status: 400 }
      );
    }

    const rosterPlayers = await db
      .select({
        playerId: fantasyRosterPlayers.playerId,
        teamId: players.teamId,
      })
      .from(fantasyRosterPlayers)
      .innerJoin(players, eq(fantasyRosterPlayers.playerId, players.id))
      .where(eq(fantasyRosterPlayers.rosterId, roster.id));
    const teamByPlayer = new Map(rosterPlayers.map((p) => [p.playerId, p.teamId]));

    const tournamentMatches = await db
      .select()
      .from(matches)
      .where(eq(matches.tournamentId, tournament.id));
    const matchById = new Map(tournamentMatches.map((match) => [match.id, match]));

    const existing = await db
      .select()
      .from(fantasyBoosterAssignments)
      .where(eq(fantasyBoosterAssignments.rosterId, roster.id));

    const incoming = parsed.data.assignments;
    const existingByBooster = new Map(existing.map((assignment) => [assignment.boosterId, assignment]));
    const seenBoosters = new Set<string>();
    const seenPlayerMatches = new Set<string>();
    const now = Date.now();

    for (const assignment of incoming) {
      if (!VALID_BOOSTERS.has(assignment.boosterId)) {
        return NextResponse.json(
          { error: `Booster desconhecido: ${assignment.boosterId}` },
          { status: 400 }
        );
      }
      if (seenBoosters.has(assignment.boosterId)) {
        return NextResponse.json(
          { error: "Cada booster só pode ser usado uma vez por equipa." },
          { status: 400 }
        );
      }
      seenBoosters.add(assignment.boosterId);

      const teamId = teamByPlayer.get(assignment.playerId);
      if (!teamId) {
        return NextResponse.json(
          { error: "O jogador escolhido não faz parte da tua equipa." },
          { status: 400 }
        );
      }

      const playerMatchKey = `${assignment.playerId}:${assignment.matchId}`;
      if (seenPlayerMatches.has(playerMatchKey)) {
        return NextResponse.json(
          { error: "Cada jogador só pode levar um booster por jogo." },
          { status: 400 }
        );
      }
      seenPlayerMatches.add(playerMatchKey);

      const match = matchById.get(assignment.matchId);
      if (!match) {
        return NextResponse.json(
          { error: "O jogo escolhido não pertence a este torneio." },
          { status: 400 }
        );
      }
      if (match.teamAId !== teamId && match.teamBId !== teamId) {
        return NextResponse.json(
          { error: "O jogador não joga nesse encontro." },
          { status: 400 }
        );
      }
      const stored = existingByBooster.get(assignment.boosterId);
      const unchanged = stored?.playerId === assignment.playerId && stored.matchId === assignment.matchId;
      if (!unchanged && !canAssignBooster(match, now)) {
        return NextResponse.json(
          { error: "Só é possível atribuir boosters a jogos por começar com horário confirmado." },
          { status: 409 }
        );
      }
    }

    const incomingByBooster = new Map(incoming.map((assignment) => [assignment.boosterId, assignment]));
    for (const assignment of existing) {
      const match = matchById.get(assignment.matchId);
      if (match && !isMatchLocked(match, now)) continue;
      const next = incomingByBooster.get(assignment.boosterId);
      if (next?.playerId === assignment.playerId && next.matchId === assignment.matchId) continue;
      return NextResponse.json(
        { error: "Um booster já usado num jogo iniciado não pode ser removido nem alterado." },
        { status: 409 }
      );
    }

    await db.transaction(async (tx) => {
      await tx
        .delete(fantasyBoosterAssignments)
        .where(eq(fantasyBoosterAssignments.rosterId, roster.id));
      if (incoming.length > 0) {
        await tx.insert(fantasyBoosterAssignments).values(
          incoming.map((assignment) => ({
            rosterId: roster.id,
            boosterId: assignment.boosterId,
            playerId: assignment.playerId,
            matchId: assignment.matchId,
          }))
        );
      }
    });

    await recalculateStandingsAndScores(tournament.id);
    const breakdown = await getRosterBreakdown(roster.id);

    return NextResponse.json({
      roster: breakdown,
      message: `${incoming.length} booster${incoming.length === 1 ? "" : "s"} guardado${incoming.length === 1 ? "" : "s"}.`,
    });
  } catch (err) {
    console.error("PUT /api/boosters error:", err);
    return NextResponse.json(
      { error: "Erro ao guardar boosters." },
      { status: 500 }
    );
  }
}
