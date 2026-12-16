import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  fantasyRosterPlayers,
  fantasyRosters,
  leagueMembers,
  leagues,
  players,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { FANTASY_BOOSTERS, FANTASY_ROLES } from "@/lib/constants";
import {
  getMainTournament,
  getRosterBreakdown,
  recalculateStandingsAndScores,
} from "@/lib/tournament-service";

const VALID_ROLES = new Set(FANTASY_ROLES.map((r) => r.id));
const VALID_BOOSTERS = new Set(FANTASY_BOOSTERS.map((b) => b.id));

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
  boosterOne: z.string().nullable().optional(),
  boosterOnePlayerId: z.number().int().positive().nullable().optional(),
  boosterTwo: z.string().nullable().optional(),
  boosterTwoPlayerId: z.number().int().positive().nullable().optional(),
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

    if (tournament.draftLocked && user.role !== "admin") {
      return NextResponse.json(
        { error: "O mercado/draft está trancado. Não é possível alterar o lineup agora." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = saveRosterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados de equipa inválidos." },
        { status: 400 }
      );
    }

    const {
      name,
      slots,
      captainPlayerId,
      boosterOne,
      boosterOnePlayerId,
      boosterTwo,
      boosterTwoPlayerId,
    } = parsed.data;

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

      if (!VALID_ROLES.has(s.assignedRole)) {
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

    const cleanB1 =
      boosterOne &&
      VALID_BOOSTERS.has(boosterOne) &&
      boosterOnePlayerId &&
      uniquePlayerIds.has(boosterOnePlayerId)
        ? { id: boosterOne, playerId: boosterOnePlayerId }
        : null;

    const cleanB2 =
      boosterTwo &&
      VALID_BOOSTERS.has(boosterTwo) &&
      boosterTwo !== cleanB1?.id &&
      boosterTwoPlayerId &&
      uniquePlayerIds.has(boosterTwoPlayerId)
        ? { id: boosterTwo, playerId: boosterTwoPlayerId }
        : null;

    // Upsert roster
    const [existing] = await db
      .select()
      .from(fantasyRosters)
      .where(
        and(
          eq(fantasyRosters.tournamentId, tournament.id),
          eq(fantasyRosters.userId, user.id)
        )
      )
      .limit(1);

    let rosterId: number;
    if (existing) {
      const [updated] = await db
        .update(fantasyRosters)
        .set({
          name,
          totalSpent,
          captainPlayerId: safeCaptain,
          boosterOne: cleanB1?.id ?? null,
          boosterOnePlayerId: cleanB1?.playerId ?? null,
          boosterTwo: cleanB2?.id ?? null,
          boosterTwoPlayerId: cleanB2?.playerId ?? null,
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
          boosterOne: cleanB1?.id ?? null,
          boosterOnePlayerId: cleanB1?.playerId ?? null,
          boosterTwo: cleanB2?.id ?? null,
          boosterTwoPlayerId: cleanB2?.playerId ?? null,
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
