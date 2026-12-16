import { NextResponse } from "next/server";
import { getFullTournamentPayload } from "@/lib/tournament-service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const payload = await getFullTournamentPayload();
    if (!payload) {
      return NextResponse.json(
        { error: "Torneio não encontrado." },
        { status: 404 }
      );
    }
    return NextResponse.json(payload);
  } catch (err) {
    console.error("GET /api/tournament error:", err);
    return NextResponse.json(
      { error: "Erro ao carregar dados do torneio." },
      { status: 500 }
    );
  }
}
