import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { matches } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { getMainTournament } from "@/lib/tournament-service";

const createMatchSchema = z.object({
  stage: z.enum(["Group A", "Group B", "Playoffs UB", "Playoffs LB", "Grand Final"]),
  bestOf: z.union([z.literal(1), z.literal(3), z.literal(5)]),
  mapName: z.string().trim().max(40).nullable().optional(),
  teamAId: z.number().int().positive().nullable().optional(),
  teamBId: z.number().int().positive().nullable().optional(),
  teamALabel: z.string().trim().max(40).nullable().optional(),
  teamBLabel: z.string().trim().max(40).nullable().optional(),
  scheduledAt: z.string().trim().min(3).max(40),
});

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const tournament = await getMainTournament();
    if (!tournament) {
      return NextResponse.json({ error: "Torneio não encontrado." }, { status: 404 });
    }

    const body = await req.json();
    const parsed = createMatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados de jogo inválidos." },
        { status: 400 }
      );
    }

    if (
      parsed.data.teamAId &&
      parsed.data.teamBId &&
      parsed.data.teamAId === parsed.data.teamBId
    ) {
      return NextResponse.json(
        { error: "As duas equipas devem ser diferentes." },
        { status: 400 }
      );
    }

    const [created] = await db
      .insert(matches)
      .values({
        tournamentId: tournament.id,
        stage: parsed.data.stage,
        bestOf: parsed.data.bestOf,
        mapName: parsed.data.mapName ?? null,
        teamAId: parsed.data.teamAId ?? null,
        teamBId: parsed.data.teamBId ?? null,
        teamALabel: parsed.data.teamALabel ?? null,
        teamBLabel: parsed.data.teamBLabel ?? null,
        scheduledAt: parsed.data.scheduledAt,
        status: "scheduled",
      })
      .returning();

    return NextResponse.json({ match: created }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Acesso restrito a administradores." }, { status: 403 });
    }
    console.error("POST /api/admin/matches error:", err);
    return NextResponse.json({ error: "Erro ao criar jogo." }, { status: 500 });
  }
}
