import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { players, tournaments } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import {
  getMainTournament,
  recalculateStandingsAndScores,
  recalculateTournamentPrices,
} from "@/lib/tournament-service";

const patchSchema = z.object({
  draftLocked: z.boolean().optional(),
  status: z.enum(["upcoming", "live", "finished"]).optional(),
  currentStage: z.string().min(2).max(40).optional(),
  recalculateScores: z.boolean().optional(),
  playerUpdate: z
    .object({
      id: z.number().int().positive(),
      nickname: z.string().trim().min(1).max(30).optional(),
      photoUrl: z.string().trim().max(2048).refine((value) => {
        if (value.startsWith("/images/") && !value.includes("..")) return true;
        try {
          const url = new URL(value);
          return url.protocol === "https:" && !url.username && !url.password;
        } catch {
          return false;
        }
      }, "Use um endereço HTTPS válido para a fotografia.").nullable().optional(),
      country: z.string().trim().min(2).max(5).optional(),
      primaryRole: z
        .enum(["AWPer", "IGL", "Entry", "Rifler", "Support", "Lurker"])
        .optional(),
      rating: z.number().min(0.4).max(2.0).optional(),
      adr: z.number().min(30).max(140).optional(),
      kast: z.number().min(30).max(100).optional(),
      priceOverride: z.number().int().min(100000).max(350000).nullable().optional(),
      isTba: z.boolean().optional(),
    })
    .optional(),
});

export async function PATCH(req: Request) {
  try {
    await requireAdmin();
    const tournament = await getMainTournament();
    if (!tournament) {
      return NextResponse.json({ error: "Torneio não encontrado." }, { status: 404 });
    }

    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 }
      );
    }

    const { draftLocked, status, currentStage, recalculateScores, playerUpdate } =
      parsed.data;

    if (
      draftLocked !== undefined ||
      status !== undefined ||
      currentStage !== undefined
    ) {
      await db
        .update(tournaments)
        .set({
          draftLocked: draftLocked ?? tournament.draftLocked,
          status: status ?? tournament.status,
          currentStage: currentStage ?? tournament.currentStage,
          updatedAt: new Date(),
        })
        .where(eq(tournaments.id, tournament.id));
    }

    if (playerUpdate) {
      const [existing] = await db
        .select()
        .from(players)
        .where(eq(players.id, playerUpdate.id))
        .limit(1);

      if (!existing) {
        return NextResponse.json(
          { error: "Jogador não encontrado." },
          { status: 404 }
        );
      }

      await db
        .update(players)
        .set({
          nickname: playerUpdate.nickname ?? existing.nickname,
          photoUrl: playerUpdate.photoUrl !== undefined ? playerUpdate.photoUrl : existing.photoUrl,
          country: playerUpdate.country?.toUpperCase() ?? existing.country,
          primaryRole: playerUpdate.primaryRole ?? existing.primaryRole,
          rating: playerUpdate.rating ?? existing.rating,
          adr: playerUpdate.adr ?? existing.adr,
          kast: playerUpdate.kast ?? existing.kast,
          priceOverride:
            playerUpdate.priceOverride !== undefined
              ? playerUpdate.priceOverride
              : existing.priceOverride,
          isTba:
            playerUpdate.isTba !== undefined
              ? playerUpdate.isTba
              : existing.isTba,
        })
        .where(eq(players.id, existing.id));

      await recalculateTournamentPrices(tournament.id);
    }

    if (recalculateScores) {
      await recalculateStandingsAndScores(tournament.id);
    }

    const refreshed = await getMainTournament();
    return NextResponse.json({ ok: true, tournament: refreshed });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Acesso restrito a administradores." }, { status: 403 });
    }
    console.error("PATCH /api/admin/tournament error:", err);
    return NextResponse.json({ error: "Erro ao atualizar torneio." }, { status: 500 });
  }
}
