import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { leagueMembers, leagues } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

const joinSchema = z.object({
  inviteCode: z.string().trim().min(3, "Indique o código de convite.").max(32),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Inicie sessão para entrar numa liga." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const parsed = joinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Código inválido." },
        { status: 400 }
      );
    }

    const code = parsed.data.inviteCode.toUpperCase();
    const [league] = await db
      .select()
      .from(leagues)
      .where(eq(leagues.inviteCode, code))
      .limit(1);

    if (!league) {
      return NextResponse.json(
        { error: "Código de convite não encontrado." },
        { status: 404 }
      );
    }

    const existing = await db
      .select()
      .from(leagueMembers)
      .where(
        and(
          eq(leagueMembers.leagueId, league.id),
          eq(leagueMembers.userId, user.id)
        )
      )
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json({
        league,
        message: "Já pertence a esta liga.",
      });
    }

    await db.insert(leagueMembers).values({
      leagueId: league.id,
      userId: user.id,
    });

    return NextResponse.json({
      league,
      message: `Entrou na liga "${league.name}"!`,
    });
  } catch (err) {
    console.error("POST /api/leagues/join error:", err);
    return NextResponse.json({ error: "Erro ao entrar na liga." }, { status: 500 });
  }
}
