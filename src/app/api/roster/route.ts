import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  fantasyBoosterAssignments,
  fantasyRosterPlayers,
  fantasyRosters,
  leagueMembers,
  leagues,
  matches,
  players,
} from "@/db/schema";
import { ensureFantasyBoosterSchema } from "@/db/ensure-booster-schema";
import { getCurrentUser } from "@/lib/auth";
import { isMatchLocked } from "@/lib/booster-triggers";
import { getFantasyRole } from "@/lib/constants";
import {
  getMainTournament,
  getRosterBreakdown,
  loadDraftCutoff,
  recalculateStandingsAndScores,
} from "@/lib/tournament-service";


const saveRosterSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "O nome da equipa deve ter pelo menos 2 caracteres.")
    .max(36, "Máximo 36 caracteres."),
  slots: z
    .array(
      z.object({
        playerId: z.number().int().positive(),
        assignedRole: z.string().min(1),
      })
    )
    .max(5, "Uma equipa Fantasy tem no máximo 5 jogadores."),
  captainPlayerId: z.number().int().positive().nullable().optional(),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
    }
    const tournament = await getMainTournament();
    if (!tournament) {
      return NextResponse.json({ roster: null });
    }

    const [row] = await db
      .select({ id: fantasyRosters.id })
      .from(fantasyRosters)
      .where(
        and(
          eq(fantasyRosters.tournamentId, tournament.id),
          eq(fantasyRosters.userId, user.id)
        )
      )
      .limit(1);

    const roster = row ? await getRosterBreakdown(row.id) : null;
    return NextResponse.json({ roster });
  } catch (err) {
    console.error("GET /api/roster error:", err);
    return NextResponse.json({ error: "Erro ao carregar equipa." }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Inicie sessão para guardar a sua equipa Fantasy." },
        { status: 401 }
      );
    }

    const tournament = await getMainTournament();
    if (!tournament) {
      return NextResponse.json({ error: "Torneio não encontrado." }, { status: 404 });
    }

    const draftClosesAt = await loadDraftCutoff(tournament);
    const draftIsClosed = () => draftClosesAt !== null && draftClosesAt <= Date.now();
    const closedResponse = () => NextResponse.json(
      { error: "A Fantasy está fechada. Já não podes criar nem alterar equipas." },
      { status: 403 }
    );
    if (draftIsClosed()) return closedResponse();

    const body = await req.json();
    const parsed = saveRosterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados de equipa inválidos." },
        { status: 400 }
      );
    }

    const { name, slots, captainPlayerId } = parsed.data;
    const [existing] = await db
      .select({ id: fantasyRosters.id })
      .from(fantasyRosters)
      .where(and(eq(fantasyRosters.tournamentId, tournament.id), eq(fantasyRosters.userId, user.id)))
      .limit(1);
    const previousSlots = existing && slots.some((slot) => !getFantasyRole(slot.assignedRole))
      ? await db
          .select({ playerId: fantasyRosterPlayers.playerId, assignedRole: fantasyRosterPlayers.assignedRole })
          .from(fantasyRosterPlayers)
          .where(eq(fantasyRosterPlayers.rosterId, existing.id))
      : [];
    const previousRoles = new Map(previousSlots.map((slot) => [slot.playerId, slot.assignedRole]));


    // Validate unique players & roles
    const uniquePlayerIds = new Set<number>();
    const uniqueRoles = new Set<string>();
    for (const s of slots) {
      if (uniquePlayerIds.has(s.playerId)) {
        return NextResponse.json(
          { error: "Não pode escolher o mesmo jogador duas vezes." },
          { status: 400 }
        );
      }
      uniquePlayerIds.add(s.playerId);

      if (!getFantasyRole(s.assignedRole) && previousRoles.get(s.playerId) !== s.assignedRole) {
        return NextResponse.json(
          { error: `Role inválida: ${s.assignedRole}` },
          { status: 400 }
        );
      }
      if (uniqueRoles.has(s.assignedRole)) {
        return NextResponse.json(
          { error: "Cada jogador deve ter uma role Fantasy única." },
          { status: 400 }
        );
      }
      uniqueRoles.add(s.assignedRole);
    }

    // Load authoritative prices & teamIds from PostgreSQL
    const dbPlayers =
      slots.length > 0
        ? await db
            .select()
            .from(players)
            .where(
              and(
                eq(players.tournamentId, tournament.id),
                inArray(players.id, Array.from(uniquePlayerIds))
              )
            )
        : [];

    if (dbPlayers.length !== slots.length) {
      return NextResponse.json(
        { error: "Um ou mais jogadores selecionados são inválidos." },
        { status: 400 }
      );
    }

    const playerById = new Map(dbPlayers.map((p) => [p.id, p]));
    const teamCounts = new Map<number, number>();
    let totalSpent = 0;

    for (const s of slots) {
      const p = playerById.get(s.playerId)!;
      if (!p.active || p.isTba) {
        return NextResponse.json(
          { error: `${p.nickname} ainda não está disponível para seleção.` },
          { status: 400 }
        );
      }
      const nextCount = (teamCounts.get(p.teamId) ?? 0) + 1;
      if (nextCount > tournament.maxPerTeam) {
        return NextResponse.json(
          {
            error: `Máximo de ${tournament.maxPerTeam} jogadores permitidos da mesma equipa.`,
          },
          { status: 400 }
        );
      }
      teamCounts.set(p.teamId, nextCount);
      totalSpent += p.price;
    }

    if (totalSpent > tournament.budgetCap) {
      return NextResponse.json(
        {
          error: `Orçamento ultrapassado! Total $${totalSpent.toLocaleString()} / Teto $${tournament.budgetCap.toLocaleString()}.`,
        },
        { status: 400 }
      );
    }

    const safeCaptain =
      captainPlayerId && uniquePlayerIds.has(captainPlayerId)
        ? captainPlayerId
        : slots[0]?.playerId ?? null;

    await ensureFantasyBoosterSchema();

    const orphanAssignments = existing ? (await db
      .select({ id: fantasyBoosterAssignments.id, playerId: fantasyBoosterAssignments.playerId,
        status: matches.status, scheduledAt: matches.scheduledAt })
      .from(fantasyBoosterAssignments)
      .innerJoin(matches, eq(matches.id, fantasyBoosterAssignments.matchId))
      .where(eq(fantasyBoosterAssignments.rosterId, existing.id)))
      .filter((assignment) => !uniquePlayerIds.has(assignment.playerId)) : [];
    if (orphanAssignments.some((assignment) => isMatchLocked(assignment))) {
      return NextResponse.json(
        { error: "Não podes remover um jogador com um booster num jogo que já começou." },
        { status: 409 }
      );
    }

    if (draftIsClosed()) return closedResponse();

    let rosterId: number;
    if (existing) {
      const [updated] = await db
        .update(fantasyRosters)
        .set({
          name,
          totalSpent,
          captainPlayerId: safeCaptain,
          isComplete: slots.length === 5,
          updatedAt: new Date(),
        })
        .where(eq(fantasyRosters.id, existing.id))
        .returning({ id: fantasyRosters.id });
      rosterId = updated.id;

      await db
        .delete(fantasyRosterPlayers)
        .where(eq(fantasyRosterPlayers.rosterId, rosterId));
    } else {
      const [created] = await db
        .insert(fantasyRosters)
        .values({
          tournamentId: tournament.id,
          userId: user.id,
          name,
          totalSpent,
          captainPlayerId: safeCaptain,
          isComplete: slots.length === 5,
        })
        .returning({ id: fantasyRosters.id });
      rosterId = created.id;

      // Ensure user is in Global Open league
      const [globalLeague] = await db
        .select({ id: leagues.id })
        .from(leagues)
        .where(eq(leagues.inviteCode, "RICX-GLOBAL"))
        .limit(1);
      if (globalLeague) {
        await db
          .insert(leagueMembers)
          .values({ leagueId: globalLeague.id, userId: user.id })
          .onConflictDoNothing();
      }
    }

    if (slots.length > 0) {
      await db.insert(fantasyRosterPlayers).values(
        slots.map((s, idx) => ({
          rosterId,
          playerId: s.playerId,
          slotIndex: idx,
          assignedRole: s.assignedRole,
          purchasePrice: playerById.get(s.playerId)!.price,
        }))
      );
    }

    const orphanIds = orphanAssignments.map((assignment) => assignment.id);
    if (orphanIds.length > 0) {
      await db
        .delete(fantasyBoosterAssignments)
        .where(inArray(fantasyBoosterAssignments.id, orphanIds));
    }

    await recalculateStandingsAndScores(tournament.id);
    const breakdown = await getRosterBreakdown(rosterId);

    return NextResponse.json({
      roster: breakdown,
      message:
        slots.length === 5
          ? "Equipa Fantasy guardada com sucesso!"
          : `Rascunho guardado (${slots.length}/5 jogadores).`,
    });
  } catch (err) {
    console.error("PUT /api/roster error:", err);
    return NextResponse.json(
      { error: "Erro ao guardar equipa Fantasy." },
      { status: 500 }
    );
  }
}

