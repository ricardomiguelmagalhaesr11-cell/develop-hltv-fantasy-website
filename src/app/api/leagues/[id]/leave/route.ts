import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { leagueMembers, leagues } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
    }

    const { id } = await context.params;
    const leagueId = Number(id);
    if (!Number.isInteger(leagueId) || leagueId <= 0) {
      return NextResponse.json({ error: "ID inválido." }, { status: 400 });
    }

    const [league] = await db
      .select()
      .from(leagues)
      .where(eq(leagues.id, leagueId))
      .limit(1);

    if (!league) {
      return NextResponse.json({ error: "Liga não encontrada." }, { status: 404 });
    }
    if (league.inviteCode === "RICX-GLOBAL") {
      return NextResponse.json(
        { error: "Não é possível sair da Liga Global Oficial." },
        { status: 400 }
      );
    }

    await db
      .delete(leagueMembers)
      .where(
        and(
          eq(leagueMembers.leagueId, leagueId),
          eq(leagueMembers.userId, user.id)
        )
      );

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/leagues/[id]/leave error:", err);
    return NextResponse.json({ error: "Erro ao sair da liga." }, { status: 500 });
  }
}
