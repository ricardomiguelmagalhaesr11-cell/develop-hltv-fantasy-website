import crypto from "crypto";
import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { leagueMembers, leagues, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import {
  getLeaderboardData,
  getMainTournament,
} from "@/lib/tournament-service";

const createLeagueSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Nome da liga deve ter pelo menos 3 caracteres.")
    .max(40, "Máximo 40 caracteres."),
  description: z.string().trim().max(180).optional(),
  isPublic: z.boolean().optional(),
});

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    const tournament = await getMainTournament();
    if (!tournament) return NextResponse.json({ leagues: [] });

    const allLeagues = await db
      .select({
        id: leagues.id,
        name: leagues.name,
        description: leagues.description,
        inviteCode: leagues.inviteCode,
        isPublic: leagues.isPublic,
        ownerId: leagues.ownerId,
        ownerName: users.username,
        createdAt: leagues.createdAt,
      })
      .from(leagues)
      .innerJoin(users, eq(leagues.ownerId, users.id))
      .where(eq(leagues.tournamentId, tournament.id))
      .orderBy(asc(leagues.id));

    const memberships = await db.select().from(leagueMembers);
    const membersByLeague = new Map<number, number[]>();
    for (const m of memberships) {
      const arr = membersByLeague.get(m.leagueId) ?? [];
      arr.push(m.userId);
      membersByLeague.set(m.leagueId, arr);
    }

    const visible = allLeagues.filter((l) => {
      if (l.isPublic) return true;
      if (!user) return false;
      const list = membersByLeague.get(l.id) ?? [];
      return list.includes(user.id) || user.role === "admin";
    });

    const globalBoard = await getLeaderboardData(tournament.id);

    const enriched = visible.map((l) => {
      const mIds = membersByLeague.get(l.id) ?? [];
      const memberSet = new Set(mIds);
      const isMember = user ? memberSet.has(user.id) : false;
      const leagueBoard = globalBoard
        .filter((e) => memberSet.has(e.userId))
        .map((e, i) => ({ ...e, rank: i + 1 }));
      const myRank = user
        ? leagueBoard.find((e) => e.userId === user.id)?.rank ?? null
        : null;

      return {
        ...l,
        inviteCode: l.isPublic || isMember ? l.inviteCode : "PRIVADA",
        memberCount: mIds.length,
        isMember,
        myRank,
        leader: leagueBoard[0]
          ? {
              username: leagueBoard[0].username,
              rosterName: leagueBoard[0].rosterName,
              totalPoints: leagueBoard[0].totalPoints,
            }
          : null,
      };
    });

    return NextResponse.json({ leagues: enriched });
  } catch (err) {
    console.error("GET /api/leagues error:", err);
    return NextResponse.json({ error: "Erro ao carregar ligas." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Inicie sessão para criar uma liga." },
        { status: 401 }
      );
    }

    const tournament = await getMainTournament();
    if (!tournament) {
      return NextResponse.json({ error: "Torneio não encontrado." }, { status: 404 });
    }

    const body = await req.json();
    const parsed = createLeagueSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 }
      );
    }

    const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
    const inviteCode = `RICX-${suffix}`;

    const [created] = await db
      .insert(leagues)
      .values({
        tournamentId: tournament.id,
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        inviteCode,
        isPublic: parsed.data.isPublic ?? false,
        ownerId: user.id,
      })
      .returning();

    await db.insert(leagueMembers).values({
      leagueId: created.id,
      userId: user.id,
    });

    return NextResponse.json({ league: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/leagues error:", err);
    return NextResponse.json({ error: "Erro ao criar liga." }, { status: 500 });
  }
}
