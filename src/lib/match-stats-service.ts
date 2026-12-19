import { analyseRounds, type Extra } from "./round-analysis";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  matches,
  matchMapPlayerStats,
  matchPlayerStats,
  players,
  teams,
} from "@/db/schema";
import { recalculateStandingsAndScores } from "./tournament-service";
import { ensureFantasyBoosterSchema } from "@/db/ensure-booster-schema";
import { deriveMapPlacementFlags, parseMatchStart } from "./booster-triggers";
import {
  buildPowerPlayers,
  parseCitoMapsPayload,
  resolveCitoPlayer,
  type CitoParsedMap,
  type PlayerMatchHistory,
  type PowerPlayerIdentity,
} from "./match-stats";
import type {
  MatchMapStatLineDTO,
  MatchStatLineDTO,
  MatchStatsPayloadDTO,
  MatchStatsSource,
} from "./types";

const API_ORIGIN = "https://api.citoapi.com";
const MAX_RESPONSE_BYTES = 16 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 10_000;

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

async function cito(path: string, key: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_ORIGIN}/api/v1/cs2/${path}`, {
      headers: { "x-api-key": key },
      cache: "no-store",
      redirect: "error",
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const body = await response.text();
    if (Buffer.byteLength(body, "utf8") > MAX_RESPONSE_BYTES) return null;
    const envelope = record(JSON.parse(body));
    if (envelope?.success !== true) return null;
    return envelope.data;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const attempts = new Map<number, number>();
async function fetchCitoMaps(id: number, key: string) {
  const maps = parseCitoMapsPayload(
    await cito(`matches/cs2-match-${id}/maps`, key),
  );
  await Promise.all(
    maps.map(async (map) => {
      const timeline = await cito(
        `maps/cs2-match-${id}-map-${map.mapNumber}/rounds`,
        key,
      );
      analyseRounds(map, timeline);
    }),
  );
  return maps;
}

type Line = CitoParsedMap["players"][number] & {
  teamId: number;
  playerId: number;
  rounds: number;
  mapNumber: number;
};
function aggregate(lines: Line[]) {
  const sum = (fn: (p: Line) => number) => lines.reduce((s, p) => s + fn(p), 0);
  const total = (k: keyof Extra) =>
    lines.every((p) => typeof p.extra[k] === "number")
      ? sum((p) => Number(p.extra[k]))
      : undefined;
  const roundsPlayed = sum((p) => p.rounds);
  const avg = (fn: (p: Line) => number | null | undefined) =>
    sum((p) => (fn(p) ?? 0) * p.rounds) / roundsPlayed;
  const unavailable = [
    ...new Set([
      ...lines.flatMap((p) => p.missing),
      ...(
        ["clutchesWon", "multiKills", "awpKills", "flashAssists"] as const
      ).filter((k) => total(k) === undefined),
    ]),
  ];
  const duels = lines.every((p) => p.extra.duels)
    ? {
        wins: Array.from({ length: 5 }, (_, i) =>
          sum((p) => p.extra.duels!.wins[i]),
        ),
        attempts: lines.every((p) => p.extra.duels?.attempts)
          ? Array.from({ length: 5 }, (_, i) =>
              sum((p) => p.extra.duels!.attempts![i]),
            )
          : undefined,
      }
    : undefined;
  return {
    playerId: lines[0].playerId,
    teamId: lines[0].teamId,
    kills: sum((p) => p.kills),
    deaths: sum((p) => p.deaths),
    assists: sum((p) => p.assists),
    flashAssists: sum((p) => p.flashAssists),
    adr: avg((p) => p.adr),
    kast: 100 * avg((p) => p.kast),
    rating: avg((p) => p.rating),
    openingKills: sum((p) => p.firstKills),
    awpKills: total("awpKills") ?? 0,
    multiKills: sum((p) => p.multiKills),
    clutches: sum((p) => p.clutches),
    roleMetrics: {
      source: "cito" as const,
      refreshed: Date.now(),
      unavailable,
      roundsPlayed,
      duels,
      firstDeaths: sum((p) => p.firstDeaths),
      headshots: unavailable.includes("headshots")
        ? undefined
        : sum((p) => p.headshots),
      smgKills: total("smgKills"),
      shotgunKills: total("shotgunKills"),
      supportRounds: total("supportRounds"),
      tRating:
        total("tRating") === undefined
          ? undefined
          : avg((p) => p.extra.tRating),
      ctRating:
        total("ctRating") === undefined
          ? undefined
          : avg((p) => p.extra.ctRating),
      mapDetails: Object.fromEntries(lines.map((p) => [p.mapNumber, p.extra])),
    },
  };
}
async function persistCitoMaps(
  match: typeof matches.$inferSelect,
  teamRows: Array<typeof teams.$inferSelect>,
  playerRows: Array<typeof players.$inferSelect>,
  maps: CitoParsedMap[],
) {
  if (
    !maps.length ||
    maps.length < (match.bestOf === 1 ? 1 : match.scoreA + match.scoreB)
  )
    return false;
  await ensureFantasyBoosterSchema();
  const byPlayer = new Map<number, Line[]>();
  const mapRows: Array<typeof matchMapPlayerStats.$inferInsert> = [];
  for (const map of maps) {
    const lines = map.players.flatMap((p) => {
      const found = resolveCitoPlayer(
        p.playerName,
        p.teamName,
        teamRows,
        playerRows,
      );
      return found && [match.teamAId, match.teamBId].includes(found.teamId)
        ? [
            {
              ...p,
              ...found,
              rounds: map.roundsPlayed,
              mapNumber: map.mapNumber,
            },
          ]
        : [];
    });
    if (
      new Set(lines.map((p) => p.playerId)).size !== 10 ||
      lines.length !== 10 ||
      lines.some((p) => p.rating === null)
    )
      return false;
    if (lines.filter((p) => p.teamId === match.teamAId).length !== 5)
      return false;
    const flags = deriveMapPlacementFlags(lines);
    lines.forEach((p, i) => {
      byPlayer.set(p.playerId, [...(byPlayer.get(p.playerId) ?? []), p]);
      const x = p.extra;
      mapRows.push({
        matchId: match.id,
        mapNumber: map.mapNumber,
        mapName: map.mapName,
        playerId: p.playerId,
        teamId: p.teamId,
        roundsPlayed: p.rounds,
        kills: p.kills,
        deaths: p.deaths,
        assists: p.assists,
        flashAssists: p.flashAssists,
        headshots: p.headshots,
        kastRounds: Math.round((p.kast ?? 0) * p.rounds),
        clutchesWon: x.duels?.wins.slice(1).reduce((a, b) => a + b, 0) ?? 0,
        tradeKills: x.tradeKills,
        tradedDeaths: x.tradedDeaths,
        savedLostRounds: x.savedLostRounds,
        knifeKills: x.knifeKills,
        zeusKills: x.zeusKills,
        shotgunKills: x.shotgunKills,
        smgKills: x.smgKills,
        grenadeKills: x.grenadeKills,
        quadRounds: x.quadRounds,
        bestPistolRound: x.bestPistolRound,
        damageAssists: x.damageAssists,
        topOfScoreboard: flags[i].topOfScoreboard,
        bottomOfScoreboard: flags[i].bottomOfScoreboard,
        aimBot: flags[i].aimBot,
      });
    });
  }
  const stats = [...byPlayer.values()].map((lines) => ({
    matchId: match.id,
    ...aggregate(lines),
  }));
  await db.transaction(async (tx) => {
    for (const row of stats)
      await tx
        .insert(matchPlayerStats)
        .values(row)
        .onConflictDoUpdate({
          target: [matchPlayerStats.matchId, matchPlayerStats.playerId],
          set: row,
        });
    await tx
      .delete(matchMapPlayerStats)
      .where(eq(matchMapPlayerStats.matchId, match.id));
    await tx.insert(matchMapPlayerStats).values(mapRows);
  });
  await recalculateStandingsAndScores(match.tournamentId);
  return true;
}

export async function syncFinished(ids: number[]) {
  if (!process.env.CITO_API_KEY || !ids.length) return 0;
  const rows = await db
    .select()
    .from(matchPlayerStats)
    .where(inArray(matchPlayerStats.matchId, ids));
  let count = 0,
    checked = 0;
  for (const id of ids) {
    const meta = rows.find((r) => r.matchId === id)?.roleMetrics;
    if (
      meta?.source === "manual" ||
      meta?.source === "demo" ||
      meta?.duels ||
      (meta?.refreshed ?? 0) > Date.now() - 6 * 3600000 ||
      (attempts.get(id) ?? 0) > Date.now() - 900000
    )
      continue;
    const payload = await loadMatchStats(id);
    if (payload?.source === "cito") count++;
    if (++checked >= 3) break;
  }
  return count;
}

export async function loadMatchStats(
  matchId: number,
): Promise<MatchStatsPayloadDTO | null> {
  const [match] = await db
    .select()
    .from(matches)
    .where(eq(matches.id, matchId))
    .limit(1);
  if (!match) return null;

  const teamRows = await db
    .select()
    .from(teams)
    .where(eq(teams.tournamentId, match.tournamentId));
  const playerRows = await db
    .select()
    .from(players)
    .where(eq(players.tournamentId, match.tournamentId));

  let statRows = await db
    .select()
    .from(matchPlayerStats)
    .where(eq(matchPlayerStats.matchId, match.id));
  let mapRows = await db
    .select()
    .from(matchMapPlayerStats)
    .where(eq(matchMapPlayerStats.matchId, match.id))
    .orderBy(asc(matchMapPlayerStats.mapNumber));

  let source: MatchStatsSource =
    statRows.length > 0 || mapRows.length > 0
      ? "database"
      : match.status === "finished"
        ? "unavailable"
        : "not_started";
  let fetchedAt: string | null = null;

  const key = process.env.CITO_API_KEY?.trim();
  if (
    key &&
    match.status === "finished" &&
    match.hltvMatchId !== null &&
    !statRows.some(
      (s) =>
        s.roleMetrics?.duels ||
        s.roleMetrics?.source === "demo" ||
        s.roleMetrics?.source === "manual" ||
        (s.roleMetrics?.refreshed ?? 0) > Date.now() - 6 * 3600000,
    ) &&
    (attempts.get(matchId) ?? 0) < Date.now() - 900000
  ) {
    attempts.set(matchId, Date.now());
    const parsedMaps = await fetchCitoMaps(match.hltvMatchId, key);
    if (
      parsedMaps.length &&
      parsedMaps.length * 10 >= mapRows.length &&
      (await persistCitoMaps(match, teamRows, playerRows, parsedMaps))
    ) {
      statRows = await db
        .select()
        .from(matchPlayerStats)
        .where(eq(matchPlayerStats.matchId, match.id));
      mapRows = await db
        .select()
        .from(matchMapPlayerStats)
        .where(eq(matchMapPlayerStats.matchId, match.id))
        .orderBy(asc(matchMapPlayerStats.mapNumber));
      source =
        statRows.length > 0 || mapRows.length > 0 ? "cito" : "unavailable";
      fetchedAt = new Date().toISOString();
    }
  }

  const playerById = new Map(playerRows.map((player) => [player.id, player]));
  const teamById = new Map(teamRows.map((team) => [team.id, team]));
  const toStat = (
    stat: typeof matchPlayerStats.$inferSelect,
  ): MatchStatLineDTO => ({
    id: stat.id,
    playerId: stat.playerId,
    teamId: stat.teamId,
    nickname: playerById.get(stat.playerId)?.nickname ?? "TBD",
    teamCode: teamById.get(stat.teamId)?.code ?? "TBD",
    kills: stat.kills,
    deaths: stat.deaths,
    assists: stat.assists,
    flashAssists: stat.flashAssists,
    adr: stat.adr,
    kast: stat.kast,
    rating: stat.rating,
    openingKills: stat.openingKills,
    awpKills: stat.awpKills,
    clutches: stat.clutches,
    multiKills: stat.multiKills,
    roleMetrics: stat.roleMetrics ?? null,
    baseFantasyPoints: stat.baseFantasyPoints,
  });
  const toMap = (
    map: typeof matchMapPlayerStats.$inferSelect,
  ): MatchMapStatLineDTO => ({
    id: map.id,
    matchId: map.matchId,
    mapNumber: map.mapNumber,
    mapName: map.mapName,
    playerId: map.playerId,
    teamId: map.teamId,
    nickname: playerById.get(map.playerId)?.nickname ?? "TBD",
    teamCode: teamById.get(map.teamId)?.code ?? "TBD",
    roundsPlayed: map.roundsPlayed,
    kills: map.kills,
    deaths: map.deaths,
    assists: map.assists,
    flashAssists: map.flashAssists,
    damageAssists: map.damageAssists,
    headshots: map.headshots,
    kastRounds: map.kastRounds,
    clutchesWon: map.clutchesWon,
    tradeKills: map.tradeKills,
    tradedDeaths: map.tradedDeaths,
    savedLostRounds: map.savedLostRounds,
    knifeKills: map.knifeKills,
    zeusKills: map.zeusKills,
    shotgunKills: map.shotgunKills,
    smgKills: map.smgKills,
    grenadeKills: map.grenadeKills,
    quadRounds: map.quadRounds,
    bestPistolRound: map.bestPistolRound,
    topOfScoreboard: map.topOfScoreboard,
    bottomOfScoreboard: map.bottomOfScoreboard,
    aimBot: map.aimBot,
  });
  const stats = statRows.map(toStat);
  const maps = mapRows.map(toMap);

  const matchTeamIds = new Set(
    [match.teamAId, match.teamBId].filter((id): id is number => id !== null),
  );
  const identities: PowerPlayerIdentity[] = playerRows
    .filter((player) => matchTeamIds.has(player.teamId))
    .map((player) => ({
      playerId: player.id,
      nickname: player.nickname,
      teamId: player.teamId,
      teamCode: teamById.get(player.teamId)?.code ?? "TBD",
    }));
  const historyByPlayer = new Map<number, PlayerMatchHistory[]>();

  if (identities.length > 0) {
    const playerIds = identities.map((identity) => identity.playerId);
    const historyRows = await db
      .select({ stat: matchPlayerStats, match: matches })
      .from(matchPlayerStats)
      .innerJoin(matches, eq(matchPlayerStats.matchId, matches.id))
      .where(
        and(
          eq(matches.tournamentId, match.tournamentId),
          eq(matches.status, "finished"),
          inArray(matchPlayerStats.playerId, playerIds),
        ),
      )
      .orderBy(desc(matches.id));
    const historyMatchIds = [
      ...new Set(historyRows.map((row) => row.match.id)),
    ];
    const historyMapRows =
      historyMatchIds.length > 0
        ? await db
            .select()
            .from(matchMapPlayerStats)
            .where(
              and(
                inArray(matchMapPlayerStats.matchId, historyMatchIds),
                inArray(matchMapPlayerStats.playerId, playerIds),
              ),
            )
        : [];
    const historyMapsByPlayerMatch = new Map<string, MatchMapStatLineDTO[]>();
    for (const mapRow of historyMapRows) {
      const key = `${mapRow.matchId}:${mapRow.playerId}`;
      const list = historyMapsByPlayerMatch.get(key) ?? [];
      list.push(toMap(mapRow));
      historyMapsByPlayerMatch.set(key, list);
    }
    for (const row of historyRows) {
      const list = historyByPlayer.get(row.stat.playerId) ?? [];
      list.push({
        match: { ...row.match, teamA: null, teamB: null },
        stat: toStat(row.stat),
        maps:
          historyMapsByPlayerMatch.get(
            `${row.match.id}:${row.stat.playerId}`,
          ) ?? [],
      });
      historyByPlayer.set(row.stat.playerId, list);
    }
    for (const [playerId, list] of historyByPlayer) {
      historyByPlayer.set(
        playerId,
        [...list]
          .sort((a, b) => {
            const timeA = parseMatchStart(a.match.scheduledAt);
            const timeB = parseMatchStart(b.match.scheduledAt);
            return (
              (Number.isFinite(timeB) ? timeB : 0) -
                (Number.isFinite(timeA) ? timeA : 0) || b.match.id - a.match.id
            );
          })
          .slice(0, 10),
      );
    }
  }

  return {
    matchId: match.id,
    source,
    fetchedAt,
    stats,
    maps,
    power: buildPowerPlayers(identities, historyByPlayer),
  };
}
