import { NextResponse } from "next/server";
import { loadMatchStats } from "@/lib/match-stats-service";

export const dynamic = "force-dynamic";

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
    const payload = await loadMatchStats(matchId);
    if (!payload) {
      return NextResponse.json({ error: "Jogo não encontrado." }, { status: 404 });
    }
    return NextResponse.json(payload);
  } catch (err) {
    console.error("GET /api/matches/[id]/stats error:", err);
    return NextResponse.json(
      { error: "Erro ao carregar estatísticas do jogo." },
      { status: 500 }
    );
  }
}
