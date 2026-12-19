import { FANTASY_BOOSTERS, FANTASY_ROLES } from "./constants";
import { evaluateBoosterOnMap } from "./booster-triggers";
import { evaluateHltvRoleBonus, type StatLineInput } from "./scoring";
import type {
  BoosterRateDTO,
  MatchMapStatLineDTO,
  MatchPowerPlayerDTO,
  MatchStatLineDTO,
  RoleScoreDTO,
  RoleRateDTO,
  TeamDTO,
  MatchDTO,
} from "./types";

const CITO_SUPPORTED_BOOSTERS = new Set([
  "BOTTOM_OF_SCOREBOARD",
  "TOP_OF_SCOREBOARD",
  "MISTER_CONSISTENT",
  "AIM_BOT",
  "CARRY",
  "CANNON_FODDER",
  "HELLCASE",
]);

export function boosterSupportsCitoStats(boosterId: string): boolean {
  return CITO_SUPPORTED_BOOSTERS.has(boosterId);
}

export interface PlayerMatchHistory {
  match: MatchDTO;
  stat: MatchStatLineDTO;
  maps: MatchMapStatLineDTO[];
}

export interface PowerPlayerIdentity {
  playerId: number;
  nickname: string;
  teamId: number;
  teamCode: string;
}

export function buildBoosterRates(
  history: readonly PlayerMatchHistory[],
): Record<string, BoosterRateDTO> {
  const rates: Record<string, BoosterRateDTO> = {};
  const fallback = (entry: PlayerMatchHistory, id: string) => {
    const { match, stat } = entry;
    if (id === "HELLCASE") return true;
    if (match.bestOf !== 1) return null;
    const rounds = match.roundsA + match.roundsB;
    switch (id) {
      case "CLUTCH":
        return stat.clutches > 0;
      case "FLASH":
        return stat.flashAssists >= 4;
      case "CARRY":
        return stat.kills >= 20;
      case "MISTER_CONSISTENT":
        return stat.kast >= 85;
      case "CANNON_FODDER":
        return rounds > 0 ? rounds - stat.deaths <= 5 : null;
      default:
        return null;
    }
  };
  for (const booster of FANTASY_BOOSTERS) {
    const fromMap = boosterSupportsCitoStats(booster.id);
    const evaluable = history.filter(
      (entry) =>
        (fromMap && entry.maps.length > 0) ||
        fallback(entry, booster.id) !== null,
    );
    const supported = fromMap || evaluable.length > 0;
    const triggered = supported
      ? evaluable.filter((entry) =>
          fromMap && entry.maps.length
            ? entry.maps.some((map) => evaluateBoosterOnMap(booster.id, map))
            : fallback(entry, booster.id),
        ).length
      : 0;
    rates[booster.id] = {
      supported,
      sample: supported
        ? evaluable.length
        : history.filter((entry) => entry.maps.length > 0).length,
      triggered,
      pct:
        supported && evaluable.length > 0
          ? Math.round((triggered / evaluable.length) * 100)
          : null,
    };
  }
  return rates;
}

function toStatLineInput(stat: MatchStatLineDTO): StatLineInput {
  return {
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
  };
}

function teamWon(match: MatchDTO, teamId: number): boolean {
  if (match.winnerTeamId !== null) return match.winnerTeamId === teamId;
  if (match.teamAId === teamId) return match.scoreA > match.scoreB;
  if (match.teamBId === teamId) return match.scoreB > match.scoreA;
  return false;
}

export function buildRoleResults(
  stat: MatchStatLineDTO,
  match: MatchDTO,
): Record<string, RoleScoreDTO> {
  const input = toStatLineInput(stat);
  const won = teamWon(match, stat.teamId);
  const results: Record<string, RoleScoreDTO> = {};
  for (const role of FANTASY_ROLES) {
    const result = evaluateHltvRoleBonus(
      role.id,
      input,
      {
        ...stat.roleMetrics,
        roundsPlayed:
          stat.roleMetrics?.roundsPlayed ||
          (match.bestOf === 1 ? match.roundsA + match.roundsB : 0),
      },
      {
        won,
        bestOf: match.bestOf,
        scoreA: match.scoreA,
        scoreB: match.scoreB,
        roundsA: match.roundsA,
        roundsB: match.roundsB,
      },
    );
    results[role.id] = {
      points: result.points,
      tier: result.tier,
      reason: result.reason,
    };
  }
  return results;
}

export function buildRoleRates(
  history: readonly PlayerMatchHistory[],
): Record<string, RoleRateDTO> {
  const counts = new Map(
    FANTASY_ROLES.map((role) => [
      role.id,
      { major: 0, minor: 0, penalty: 0, none: 0 },
    ]),
  );
  for (const entry of history) {
    const results = buildRoleResults(entry.stat, entry.match);
    for (const role of FANTASY_ROLES) {
      const result = results[role.id];
      const count = counts.get(role.id);
      if (
        !result ||
        !count ||
        result.reason === "Sem dados para avaliar a role"
      )
        continue;
      count[result.tier] += 1;
    }
  }
  const rates: Record<string, RoleRateDTO> = {};
  for (const role of FANTASY_ROLES) {
    const count = counts.get(role.id) ?? {
      major: 0,
      minor: 0,
      penalty: 0,
      none: 0,
    };
    const sample = count.major + count.minor + count.penalty + count.none;
    rates[role.id] = {
      ...count,
      sample,
      successPct:
        sample > 0
          ? Math.round(((count.major + count.minor) / sample) * 100)
          : null,
    };
  }
  return rates;
}

export function buildPowerPlayers(
  identities: readonly PowerPlayerIdentity[],
  historyByPlayer: ReadonlyMap<number, PlayerMatchHistory[]>,
): MatchPowerPlayerDTO[] {
  return identities.map((identity) => {
    const history = historyByPlayer.get(identity.playerId) ?? [];
    return {
      ...identity,
      boosterRates: buildBoosterRates(history),
      roleRates: buildRoleRates(history),
    };
  });
}

export interface CitoParsedMapPlayer {
  playerName: string;
  teamName: string;
  kills: number;
  deaths: number;
  assists: number;
  headshots: number;
  adr: number | null;
  kast: number | null;
  rating: number | null;
  firstKills: number;
  firstDeaths: number;
  flashAssists: number;
  multiKills: number;
  clutches: number;
}

export interface CitoParsedMap {
  mapNumber: number;
  mapName: string;
  roundsPlayed: number;
  players: CitoParsedMapPlayer[];
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= maxLength ? trimmed : null;
}

function count(value: unknown, max: number): number | null {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= max
    ? value
    : null;
}

function decimal(value: unknown, max: number): number | null {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= max
    ? value
    : null;
}

function normalizeKast(value: unknown): number | null {
  const parsed = decimal(value, 100);
  if (parsed === null) return null;
  return parsed > 1 ? parsed / 100 : parsed;
}

export function parseCitoMapsPayload(value: unknown): CitoParsedMap[] {
  if (!Array.isArray(value)) return [];
  const maps: CitoParsedMap[] = [];
  const seenMaps = new Set<number>();
  for (const rawMap of value.slice(0, 7)) {
    const map = record(rawMap);
    const mapNumber = count(map?.mapNumber, 7);
    const mapName = text(map?.mapName, 48);
    if (!mapNumber || !mapName || seenMaps.has(mapNumber)) continue;

    const team1Score = count(map?.team1Score, 127);
    const team2Score = count(map?.team2Score, 127);
    const durationRounds = count(map?.durationRounds, 127);
    const roundsPlayed =
      durationRounds ??
      (team1Score !== null && team2Score !== null
        ? team1Score + team2Score
        : 0);
    if (roundsPlayed <= 0) continue;

    const rawStats = Array.isArray(map?.playerStats) ? map.playerStats : [];
    const players: CitoParsedMapPlayer[] = [];
    const seenPlayers = new Set<string>();
    for (const rawStat of rawStats.slice(0, 20)) {
      const stat = record(rawStat);
      const playerName = text(stat?.playerName, 60);
      const teamName = text(stat?.teamName, 120);
      if (!playerName || !teamName || seenPlayers.has(playerName)) continue;
      seenPlayers.add(playerName);

      const kills = count(stat?.kills, 127) ?? 0;
      const headshots =
        count(stat?.headshots, 127) ??
        Math.round(kills * (normalizeKast(stat?.headshotPercent) ?? 0));
      players.push({
        playerName,
        teamName,
        kills,
        deaths: count(stat?.deaths, 127) ?? 0,
        assists: count(stat?.assists, 127) ?? 0,
        headshots,
        adr: decimal(stat?.adr, 300),
        kast: normalizeKast(stat?.kast),
        rating: decimal(stat?.rating, 10),
        firstKills: count(stat?.firstKills, 127) ?? 0,
        firstDeaths: count(stat?.firstDeaths, 127) ?? 0,
        flashAssists: count(stat?.flashAssists, 127) ?? 0,
        multiKills: count(stat?.multiKills, 127) ?? 0,
        clutches: count(stat?.clutches, 127) ?? 0,
      });
    }
    if (players.length === 0) continue;
    seenMaps.add(mapNumber);
    maps.push({ mapNumber, mapName, roundsPlayed, players });
  }
  return maps.sort((a, b) => a.mapNumber - b.mapNumber);
}

export function resolveCitoPlayer(
  playerName: string,
  teamName: string,
  teams: readonly TeamDTO[],
  players: ReadonlyArray<{ id: number; teamId: number; nickname: string }>,
): { playerId: number; teamId: number } | null {
  const normalizedTeam = normalizeKey(teamName);
  const team = teams.find((candidate) => {
    const keys = [candidate.name, candidate.code].map(normalizeKey);
    return keys.includes(normalizedTeam);
  });
  const normalizedPlayer = normalizeKey(playerName);
  const candidates = players.filter(
    (candidate) =>
      normalizeKey(candidate.nickname) === normalizedPlayer &&
      (!team || candidate.teamId === team.id),
  );
  return candidates.length === 1
    ? { playerId: candidates[0].id, teamId: candidates[0].teamId }
    : null;
}

function normalizeKey(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}
