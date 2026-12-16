import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import {
  getMainTournament,
  recalculateTournamentPrices,
} from "@/lib/tournament-service";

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

    const priced = await recalculateTournamentPrices(tournament.id, parsed.data);
    return NextResponse.json({
      ok: true,
      updatedCount: priced.length,
      message: `${priced.length} jogadores recalculados e guardados na base de dados.`,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Acesso restrito a administradores." }, { status: 403 });
    }
    console.error("POST /api/admin/pricing error:", err);
    return NextResponse.json(
      { error: "Erro ao aplicar preços." },
      { status: 500 }
    );
  }
}
