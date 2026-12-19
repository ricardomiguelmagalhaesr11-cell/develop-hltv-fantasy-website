import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { players, teams } from "@/db/schema";
import {
  calculateTournamentPrices,
  getPricingDiagnostics,
} from "@/lib/pricing";
import { requireAdmin } from "@/lib/auth";
import { getMainTournament } from "@/lib/tournament-service";

const configSchema = z.object({
  wRating: z.number().min(0).max(100),
  wTeamRank: z.number().min(0).max(100),
  wAdrKast: z.number().min(0).max(100),
  wRoleStage: z.number().min(0).max(100),
  minPrice: z.number().min(120000).max(190000),
  maxPrice: z.number().min(210000).max(290000),
  targetAvg: z.number().min(175000).max(215000),
  highSeedBonus: z.number().min(-0.1).max(0.25).optional(),
  awpStarBonus: z.number().min(-0.1).max(0.2).optional(),
  iglSupportPenalty: z.number().min(-0.2).max(0.1).optional(),
});

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const tournament = await getMainTournament();
    if (!tournament) {
      return NextResponse.json({ error: "Torneio não encontrado." }, { status: 404 });
    }

    const body = await req.json();
    const parsed = configSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Parâmetros de preço inválidos." },
        { status: 400 }
      );
    }

    const allTeams = await db
      .select()
      .from(teams)
      .where(eq(teams.tournamentId, tournament.id));
    const teamById = new Map(allTeams.map((t) => [t.id, t]));

    const allPlayers = await db
      .select()
      .from(players)
      .where(eq(players.tournamentId, tournament.id));

    const inputs = allPlayers.map((p) => {
      const t = teamById.get(p.teamId);
      return {
        id: p.id,
        nickname: p.nickname,
        teamId: p.teamId,
        teamCode: t?.code ?? "TBD",
        teamName: t?.name ?? "TBD",
        groupName: t?.groupName ?? "Group A",
        hltvRank: t?.hltvRank ?? null,
        vrsRank: t?.vrsRank ?? null,
        primaryRole: p.primaryRole,
        rating: p.rating,
        adr: p.adr,
        kast: p.kast,
        priceOverride: p.priceOverride,
        isTba: p.isTba,
      };
    });

    const results = calculateTournamentPrices(inputs, parsed.data);
    const diagnostics = getPricingDiagnostics(inputs, results, tournament.budgetCap);

    return NextResponse.json({ results, diagnostics });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Acesso restrito a administradores." }, { status: 403 });
    }
    console.error("POST /api/pricing/simulate error:", err);
    return NextResponse.json({ error: "Erro ao simular preços." }, { status: 500 });
  }
}
