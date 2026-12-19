import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  matches,
  matchMapPlayerStats,
  matchPlayerStats,
  players,
  teams,
} from "@/db/schema";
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
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 10_000;

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

async function fetchCitoMaps(hltvMatchId: number, key: string): Promise<CitoParsedMap[] | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(
      `${API_ORIGIN}/api/v1/cs2/matches/cs2-match-${hltvMatchId}/maps`,
      {
        headers: { "x-api-key": key },
        cache: "no-store",
        signal: controller.signal,
      }
    );
    if (!response.ok) return null;
    const body = await response.text();
    if (Buffer.byteLength(body, "utf8") > MAX_RESPONSE_BYTES) return null;
    const envelope = record(JSON.parse(body));
    if (envelope?.success !== true) return null;
    return parseCitoMapsPayload(envelope.data);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface AggregatePlayer {
  teamId: number;
  kills: number;
  deaths: number;
  assists: number;
  flashAssists: number;
  headshots: number;
  rounds: number;
  kastWeighted: number;
  adrWeighted: number;
  ratingWeighted: number;
  weightedRounds: number;
  openingKills: number;
  multiKills: number;
  clutches: number;
}

async function persistCitoMaps(
  match: typeof matches.$inferSelect,
  teamRows: Array<typeof teams.$inferSelect>,
  playerRows: Array<typeof players.$inferSelect>,
  parsedMaps: CitoParsedMap[]
): Promise<void> {
  await ensureFantasyBoosterSchema();
  const aggregate = new Map<number, AggregatePlayer>();
  const mapRows: Array<typeof matchMapPlayerStats.$inferInsert> = [];

  for (const map of parsedMaps) {
    const resolved = map.players.flatMap((entry) => {
      const found = resolveCitoPlayer(entry.playerName, entry.teamName, teamRows, playerRows);
      return found ? [{ ...entry, ...found }] : [];
    });
    if (resolved.length === 0) continue;
    const withFlags = deriveMapPlacementFlags(
      resolved.map((entry) => ({
        playerId: entry.playerId,
        teamId: entry.teamId,
        kills: entry.kills,
        assists: entry.assists,
        deaths: entry.deaths,
        headshots: entry.headshots,
      }))
    );

    resolved.forEach((entry, index) => {
      const flags = withFlags[index];
      const kastRounds = entry.kast !== null ? Math.round(entry.kast * map.roundsPlayed) : 0;
      mapRows.push({
        matchId: match.id,
        mapNumber: map.mapNumber,
        mapName: map.mapName,
        playerId: entry.playerId,
        teamId: entry.teamId,
        roundsPlayed: map.roundsPlayed,
        kills: entry.kills,
        deaths: entry.deaths,
        assists: entry.assists,
        flashAssists: entry.flashAssists,
        headshots: entry.headshots,
        kastRounds,
        topOfScoreboard: flags.topOfScoreboard,
        bottomOfScoreboard: flags.bottomOfScoreboard,
        aimBot: flags.aimBot,
      });

      const current = aggregate.get(entry.playerId) ?? {
        teamId: entry.teamId,
        kills: 0,
        deaths: 0,
        assists: 0,
        flashAssists: 0,
        headshots: 0,
        rounds: 0,
        kastWeighted: 0,
        adrWeighted: 0,
        ratingWeighted: 0,
        weightedRounds: 0,
        openingKills: 0,
        multiKills: 0,
        clutches: 0,
      };
      current.kills += entry.kills;
      current.deaths += entry.deaths;
      current.assists += entry.assists;
      current.flashAssists += entry.flashAssists;
      current.headshots += entry.headshots;
      current.rounds += map.roundsPlayed;
      current.openingKills += entry.firstKills;
      current.multiKills += entry.multiKills;
      current.clutches += entry.clutches;
      if (entry.kast !== null) current.kastWeighted += entry.kast * map.roundsPlayed;
      if (entry.adr !== null) current.adrWeighted += entry.adr * map.roundsPlayed;
      if (entry.rating !== null) current.ratingWeighted += entry.rating * map.roundsPlayed;
      current.weightedRounds += map.roundsPlayed;
      aggregate.set(entry.playerId, current);
    });
  }
  if (mapRows.length === 0) return;

  const statRows: Array<typeof matchPlayerStats.$inferInsert> = [...aggregate.entries()].map(
    ([playerId, entry]) => ({
      matchId: match.id,
      playerId,
      teamId: entry.teamId,
      kills: entry.kills,
      deaths: entry.deaths,
      assists: entry.assists,
      flashAssists: entry.flashAssists,
      adr: entry.weightedRounds > 0 ? entry.adrWeighted / entry.weightedRounds : 0,
      kast: entry.weightedRounds > 0 ? (entry.kastWeighted / entry.weightedRounds) * 100 : 0,
      rating: entry.weightedRounds > 0 ? entry.ratingWeighted / entry.weightedRounds : 1,
      openingKills: entry.openingKills,
      multiKills: entry.multiKills,
      clutches: entry.clutches,
      roleMetrics: {
        roundsPlayed: entry.rounds,
        headshots: entry.headshots,
      },
    })
  );

  await db.transaction(async (tx) => {
    if (statRows.length > 0) {
      await tx.insert(matchPlayerStats).values(statRows).onConflictDoNothing();
    }
    await tx.insert(matchMapPlayerStats).values(mapRows).onConflictDoNothing();
  });
}

export async function loadMatchStats(matchId: number): Promise<MatchStatsPayloadDTO | null> {
  const [match] = await db.select().from(matches).where(eq(matches.id, matchId)).limit(1);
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

  let source: MatchStatsSource = statRows.length > 0 || mapRows.length > 0
    ? "database"
    : match.status === "finished" ? "unavailable" : "not_started";
  let fetchedAt: string | null = null;

  const key = process.env.CITO_API_KEY?.trim();
  if (
    key &&
    match.status === "finished" &&
    match.hltvMatchId !== null &&
    mapRows.length === 0
  ) {
    const parsedMaps = await fetchCitoMaps(match.hltvMatchId, key);
    if (parsedMaps && parsedMaps.length > 0) {
      await persistCitoMaps(match, teamRows, playerRows, parsedMaps);
      statRows = await db
        .select()
        .from(matchPlayerStats)
        .where(eq(matchPlayerStats.matchId, match.id));
      mapRows = await db
        .select()
        .from(matchMapPlayerStats)
        .where(eq(matchMapPlayerStats.matchId, match.id))
        .orderBy(asc(matchMapPlayerStats.mapNumber));
      source = statRows.length > 0 || mapRows.length > 0 ? "cito" : "unavailable";
      fetchedAt = new Date().toISOString();
    }
  }

  const playerById = new Map(playerRows.map((player) => [player.id, player]));
  const teamById = new Map(teamRows.map((team) => [team.id, team]));
  const toStat = (stat: typeof matchPlayerStats.$inferSelect): MatchStatLineDTO => ({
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
  const toMap = (map: typeof matchMapPlayerStats.$inferSelect): MatchMapStatLineDTO => ({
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
    [match.teamAId, match.teamBId].filter((id): id is number => id !== null)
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
          inArray(matchPlayerStats.playerId, playerIds)
        )
      )
      .orderBy(desc(matches.id));
    const historyMatchIds = [...new Set(historyRows.map((row) => row.match.id))];
    const historyMapRows = historyMatchIds.length > 0
      ? await db
          .select()
          .from(matchMapPlayerStats)
          .where(
            and(
              inArray(matchMapPlayerStats.matchId, historyMatchIds),
              inArray(matchMapPlayerStats.playerId, playerIds)
            )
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
        maps: historyMapsByPlayerMatch.get(`${row.match.id}:${row.stat.playerId}`) ?? [],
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
            return (Number.isFinite(timeB) ? timeB : 0) - (Number.isFinite(timeA) ? timeA : 0)
              || b.match.id - a.match.id;
          })
          .slice(0, 10)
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
