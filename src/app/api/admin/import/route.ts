import { NextResponse } from "next/server";
import { and, eq, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  matches,
  matchMapPlayerStats,
  matchPlayerStats,
  players,
  teams,
} from "@/db/schema";
import { ensureFantasyBoosterSchema } from "@/db/ensure-booster-schema";
import { requireAdmin } from "@/lib/auth";
import { deriveMapPlacementFlags } from "@/lib/booster-triggers";
import {
  getMainTournament,
  recalculateStandingsAndScores,
  recalculateTournamentPrices,
} from "@/lib/tournament-service";

const duelSchema=z.object({wins:z.array(z.number().int().min(0).max(127)).length(5),attempts:z.array(z.number().int().min(0).max(127)).length(5).optional()}).refine(d=>d.wins.every((v,i)=>!d.attempts||v<=d.attempts[i]),'Vitórias acima das tentativas');
const importMatchSchema = z.object({
  mode: z.literal("match_stats"),
  matchId: z.number().int().positive().optional(),
  teamACode: z.string().min(2).max(10).optional(),
  teamBCode: z.string().min(2).max(10).optional(),
  stage: z
    .enum(["Group A", "Group B", "Playoffs UB", "Playoffs LB", "Grand Final"])
    .optional(),
  bestOf: z.union([z.literal(1), z.literal(3), z.literal(5)]).optional(),
  mapName: z.string().max(40).optional(),
  scoreA: z.number().int().min(0).max(60),
  scoreB: z.number().int().min(0).max(60),
  status: z.enum(["scheduled", "live", "finished"]).default("finished"),
  players: z
    .array(
      z.object({
        nickname: z.string().min(1),
        kills: z.number().int().min(0),
        deaths: z.number().int().min(0),
        assists: z.number().int().min(0).default(0),
        flashAssists: z.number().int().min(0).default(0),
        adr: z.number().min(0).default(70),
        kast: z.number().min(0).max(100).default(70),
        rating: z.number().min(0).max(3.5),
        openingKills: z.number().int().min(0).default(0),
        awpKills: z.number().int().min(0).default(0),
        clutches: z.number().int().min(0).default(0),
        multiKills: z.number().int().min(0).default(0),
        roleMetrics: z.object({
          duels:duelSchema.optional(),
          roundsPlayed: z.number().int().min(1).max(889).optional(),
          supportRounds: z.number().int().min(0).max(889).optional(),
          headshots: z.number().int().min(0).optional(),
          smgKills: z.number().int().min(0).optional(),
          shotgunKills: z.number().int().min(0).optional(),
          tRating: z.number().min(0).max(3.5).optional(),
          ctRating: z.number().min(0).max(3.5).optional(),
        }).optional(),
      })
    )
    .default([]),
  maps: z
    .array(
      z.object({
        mapNumber: z.number().int().min(1).max(7),
        mapName: z.string().trim().min(1).max(48),
        roundsPlayed: z.number().int().min(1).max(127),
        players: z
          .array(
            z.object({
              nickname: z.string().min(1),
              kills: z.number().int().min(0).default(0),
              deaths: z.number().int().min(0).default(0),
              assists: z.number().int().min(0).default(0),
              flashAssists: z.number().int().min(0).default(0),
              damageAssists: z.number().int().min(0).optional(),
              headshots: z.number().int().min(0).default(0),
              kastRounds: z.number().int().min(0).default(0),
              duels:duelSchema.optional(),
              clutchesWon: z.number().int().min(0).optional(),
              tradeKills: z.number().int().min(0).optional(),
              tradedDeaths: z.number().int().min(0).optional(),
              savedLostRounds: z.number().int().min(0).optional(),
              knifeKills: z.number().int().min(0).optional(),
              zeusKills: z.number().int().min(0).optional(),
              shotgunKills: z.number().int().min(0).optional(),
              smgKills: z.number().int().min(0).optional(),
              grenadeKills: z.number().int().min(0).optional(),
              quadRounds: z.number().int().min(0).optional(),
              bestPistolRound: z.boolean().default(false),
            })
          )
          .min(1)
          .max(10),
      })
    )
    .max(7)
    .optional(),
});

const importRatingsSchema = z.object({
  mode: z.literal("player_ratings"),
  updates: z.array(
    z.object({
      nickname: z.string().min(1),
      rating: z.number().min(0.4).max(2.0),
      adr: z.number().min(30).max(140).optional(),
      kast: z.number().min(30).max(100).optional(),
    })
  ),
});

export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json({
      integrations: {
        citoConfigured: Boolean(process.env.CITO_API_KEY?.trim()),
        pandascoreConfigured: Boolean(process.env.PANDASCORE_API_KEY),
        gridConfigured: Boolean(process.env.GRID_API_KEY),
        hltvOfficialApi: false,
      },
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Acesso restrito a administradores." }, { status: 403 });
    }
    return NextResponse.json({ error: "Erro ao verificar integrações." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const tournament = await getMainTournament();
    if (!tournament) {
      return NextResponse.json({ error: "Torneio não encontrado." }, { status: 404 });
    }

    const body = await req.json();

    if (body?.mode === "player_ratings") {
      const parsed = importRatingsSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "JSON inválido para atualização de ratings." },
          { status: 400 }
        );
      }

      const allPlayers = await db
        .select()
        .from(players)
        .where(eq(players.tournamentId, tournament.id));
      const byLower = new Map(
        allPlayers.map((p) => [p.nickname.toLowerCase(), p])
      );

      let updated = 0;
      const missing: string[] = [];

      for (const u of parsed.data.updates) {
        const target = byLower.get(u.nickname.toLowerCase());
        if (!target) {
          missing.push(u.nickname);
          continue;
        }
        await db
          .update(players)
          .set({
            rating: u.rating,
            adr: u.adr ?? target.adr,
            kast: u.kast ?? target.kast,
          })
          .where(eq(players.id, target.id));
        updated++;
      }

      await recalculateTournamentPrices(tournament.id);

      return NextResponse.json({
        ok: true,
        updated,
        missing,
        message: `${updated} jogadores atualizados e preços recalculados.`,
      });
    }

    const parsed = importMatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "Formato JSON inválido. Verifique o modelo.",
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const allTeams = await db
      .select()
      .from(teams)
      .where(eq(teams.tournamentId, tournament.id));
    const teamByCode = new Map(
      allTeams.map((t) => [t.code.toUpperCase(), t])
    );

    let targetMatchId = data.matchId ?? null;
    if (!targetMatchId && data.teamACode && data.teamBCode) {
      const tA = teamByCode.get(data.teamACode.toUpperCase());
      const tB = teamByCode.get(data.teamBCode.toUpperCase());
      if (tA && tB) {
        const [found] = await db
          .select()
          .from(matches)
          .where(
            and(
              eq(matches.tournamentId, tournament.id),
              or(
                and(eq(matches.teamAId, tA.id), eq(matches.teamBId, tB.id)),
                and(eq(matches.teamAId, tB.id), eq(matches.teamBId, tA.id))
              )
            )
          )
          .limit(1);
        if (found) {
          targetMatchId = found.id;
        } else {
          const [created] = await db
            .insert(matches)
            .values({
              tournamentId: tournament.id,
              stage: data.stage ?? "Group A",
              bestOf: data.bestOf ?? 1,
              mapName: data.mapName ?? "Mirage",
              teamAId: tA.id,
              teamBId: tB.id,
              status: data.status,
              scheduledAt: "Importado JSON",
            })
            .returning({ id: matches.id });
          targetMatchId = created.id;
        }
      }
    }

    if (!targetMatchId) {
      return NextResponse.json(
        { error: "Indique um matchId válido ou teamACode + teamBCode." },
        { status: 400 }
      );
    }

    const [match] = await db
      .select()
      .from(matches)
      .where(eq(matches.id, targetMatchId))
      .limit(1);
    if (!match) {
      return NextResponse.json({ error: "Jogo não encontrado." }, { status: 404 });
    }

    const allPlayers = await db
      .select()
      .from(players)
      .where(eq(players.tournamentId, tournament.id));
    const byLower = new Map(allPlayers.map((p) => [p.nickname.toLowerCase(), p]));

    const missing: string[] = [];
    const statValues = [];
    for (const ps of data.players) {
      const p = byLower.get(ps.nickname.toLowerCase());
      if (!p) {
        missing.push(ps.nickname);
        continue;
      }
      const entries=data.maps?.flatMap(m=>m.players.filter(v=>v.nickname.toLowerCase()===ps.nickname.toLowerCase()).map(v=>({...v,mapNumber:m.mapNumber})))??[];
      const duels=entries.length&&entries.every(v=>v.duels)?{wins:Array.from({length:5},(_,i)=>entries.reduce((s,v)=>s+v.duels!.wins[i],0)),attempts:entries.every(v=>v.duels?.attempts)?Array.from({length:5},(_,i)=>entries.reduce((s,v)=>s+v.duels!.attempts![i],0)):undefined}:ps.roleMetrics?.duels;
      statValues.push({
        matchId: match.id,
        playerId: p.id,
        teamId: p.teamId,
        kills: ps.kills,
        deaths: ps.deaths,
        assists: ps.assists,
        flashAssists: ps.flashAssists,
        adr: ps.adr,
        kast: ps.kast,
        rating: ps.rating,
        openingKills: ps.openingKills,
        awpKills: ps.awpKills,
        clutches: duels?.wins.reduce((a,b)=>a+b,0)??ps.clutches,
        multiKills: ps.multiKills,
        roleMetrics: {...ps.roleMetrics,source:"manual" as const,duels,mapDetails:Object.fromEntries(entries.map(({nickname,mapNumber,...stats})=>[mapNumber,stats]))},
      });
    }

    const mapValues: Array<typeof matchMapPlayerStats.$inferInsert> = [];
    if (data.maps !== undefined) {
      const seenMapNumbers = new Set<number>();
      const seenMapPlayers = new Set<string>();
      for (const map of data.maps) {
        if (seenMapNumbers.has(map.mapNumber)) {
          return NextResponse.json(
            { error: `Mapa duplicado: ${map.mapNumber}.` },
            { status: 400 }
          );
        }
        seenMapNumbers.add(map.mapNumber);
        const resolvedPlayers = [];
        for (const ps of map.players) {
          const player = byLower.get(ps.nickname.toLowerCase());
          if (!player) {
            return NextResponse.json(
              { error: `Jogador desconhecido nos mapas: ${ps.nickname}` },
              { status: 400 }
            );
          }
          const key = `${map.mapNumber}:${player.id}`;
          if (seenMapPlayers.has(key)) {
            return NextResponse.json(
              { error: `Jogador repetido no mapa ${map.mapNumber}: ${ps.nickname}` },
              { status: 400 }
            );
          }
          seenMapPlayers.add(key);
          resolvedPlayers.push({
            playerId: player.id,
            teamId: player.teamId,
            kills: ps.kills,
            deaths: ps.deaths,
            assists: ps.assists,
            flashAssists: ps.flashAssists,
            damageAssists:
              ps.damageAssists ?? Math.max(0, ps.assists - ps.flashAssists),
            headshots: ps.headshots,
            kastRounds: ps.kastRounds,
            clutchesWon: ps.duels?.wins.slice(1).reduce((a,b)=>a+b,0)??ps.clutchesWon ?? 0,
            tradeKills: ps.tradeKills ?? 0,
            tradedDeaths: ps.tradedDeaths ?? 0,
            savedLostRounds: ps.savedLostRounds ?? 0,
            knifeKills: ps.knifeKills ?? 0,
            zeusKills: ps.zeusKills ?? 0,
            shotgunKills: ps.shotgunKills ?? 0,
            smgKills: ps.smgKills ?? 0,
            grenadeKills: ps.grenadeKills ?? 0,
            quadRounds: ps.quadRounds ?? 0,
            bestPistolRound: ps.bestPistolRound,
          });
        }
        const flaggedPlayers = deriveMapPlacementFlags(resolvedPlayers);
        for (const row of flaggedPlayers) {
          mapValues.push({
            matchId: match.id,
            mapNumber: map.mapNumber,
            mapName: map.mapName,
            roundsPlayed: map.roundsPlayed,
            ...row,
          });
        }
      }
    }

    const winnerTeamId =
      data.status === "finished"
        ? data.scoreA > data.scoreB
          ? match.teamAId
          : data.scoreB > data.scoreA
          ? match.teamBId
          : null
        : null;

    await db
      .update(matches)
      .set({
        scoreA: data.scoreA,
        scoreB: data.scoreB,
        roundsA: data.scoreA,
        roundsB: data.scoreB,
        mapName: data.mapName ?? match.mapName,
        status: data.status,
        winnerTeamId,
      })
      .where(eq(matches.id, match.id));

    await ensureFantasyBoosterSchema();
    if (statValues.length > 0) {
      await db
        .delete(matchPlayerStats)
        .where(eq(matchPlayerStats.matchId, match.id));
      await db.insert(matchPlayerStats).values(statValues);
    }

    if (data.maps !== undefined) {
      await db
        .delete(matchMapPlayerStats)
        .where(eq(matchMapPlayerStats.matchId, match.id));
      if (mapValues.length > 0) {
        await db.insert(matchMapPlayerStats).values(mapValues);
      }
    }

    await recalculateStandingsAndScores(tournament.id);

    return NextResponse.json({
      ok: true,
      importedPlayers: statValues.length,
      importedMaps: data.maps?.length ?? 0,
      missing,
      message: `Jogo #${match.id} importado (${statValues.length} jogadores, ${data.maps?.length ?? 0} mapas) e pontos recalculados!`,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
    }
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Acesso restrito a administradores." }, { status: 403 });
    }
    console.error("POST /api/admin/import error:", err);
    return NextResponse.json({ error: "Erro ao importar JSON." }, { status: 500 });
  }
}
