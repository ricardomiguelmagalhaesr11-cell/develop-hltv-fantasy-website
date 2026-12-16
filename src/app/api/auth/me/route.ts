import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { fantasyRosters } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import {
  getMainTournament,
  getRosterBreakdown,
} from "@/lib/tournament-service";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ user: null, roster: null });
    }

    const tournament = await getMainTournament();
    if (!tournament) {
      return NextResponse.json({ user, roster: null });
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
    return NextResponse.json({ user, roster });
  } catch (err) {
    console.error("Auth me error:", err);
    return NextResponse.json({ error: "Erro ao carregar sessão." }, { status: 500 });
  }
}
