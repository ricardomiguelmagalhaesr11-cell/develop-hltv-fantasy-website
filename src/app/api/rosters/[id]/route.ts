import { NextResponse } from "next/server";
import { getRosterBreakdown } from "@/lib/tournament-service";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const rosterId = Number(id);
    if (!Number.isInteger(rosterId) || rosterId <= 0) {
      return NextResponse.json({ error: "ID de equipa inválido." }, { status: 400 });
    }

    const roster = await getRosterBreakdown(rosterId);
    if (!roster) {
      return NextResponse.json({ error: "Equipa não encontrada." }, { status: 404 });
    }

    return NextResponse.json({ roster });
  } catch (err) {
    console.error("GET /api/rosters/[id] error:", err);
    return NextResponse.json(
      { error: "Erro ao carregar detalhe da equipa." },
      { status: 500 }
    );
  }
}
