import { BOOSTER_POINTS } from "./constants";
import type { BoosterAssignmentDTO, BoosterAssignmentInput, MatchDTO } from "./types";

export interface MapStatInput {
  mapName: string;
  roundsPlayed: number;
  kills: number;
  deaths: number;
  assists: number;
  flashAssists: number;
  damageAssists: number;
  headshots: number;
  kastRounds: number;
  clutchesWon: number;
  tradeKills: number;
  tradedDeaths: number;
  savedLostRounds: number;
  knifeKills: number;
  zeusKills: number;
  shotgunKills: number;
  smgKills: number;
  grenadeKills: number;
  quadRounds: number;
  bestPistolRound: boolean;
  topOfScoreboard: boolean;
  bottomOfScoreboard: boolean;
  aimBot: boolean;
}

export interface BoosterEvaluation {
  points: number;
  triggered: boolean;
  triggerMaps: string[];
}

export function parseMatchStart(value: string): number {
  const text = value.trim();
  const local = /^(\d{1,2})\/(\d{1,2})\/(\d{4})[ T](\d{1,2}):(\d{2})$/.exec(text);
  if (!local) return /^\d{4}-\d{2}-\d{2}(?:$|[T ])/.test(text) ? Date.parse(text) : NaN;
  const [, day, month, year, hour, minute] = local.map(Number);
  const timestamp = Date.UTC(year, month - 1, day, hour, minute);
  const date = new Date(timestamp);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day && date.getUTCHours() === hour && date.getUTCMinutes() === minute
    ? timestamp
    : NaN;
}

type FinishedTeamMatch = Pick<
  MatchDTO,
  "id" | "teamAId" | "teamBId" | "scoreA" | "scoreB" | "winnerTeamId" | "status" | "scheduledAt"
>;

export function teamLostLastFinishedMatch(
  matches: ReadonlyArray<FinishedTeamMatch>,
  teamId: number
): boolean {
  let latest: FinishedTeamMatch | null = null;
  let latestTime = -Infinity;
  for (const match of matches) {
    if (match.status !== "finished") continue;
    if (match.teamAId !== teamId && match.teamBId !== teamId) continue;
    const parsed = parseMatchStart(match.scheduledAt);
    const time = Number.isFinite(parsed) ? parsed : 0;
    if (!latest || time > latestTime || (time === latestTime && match.id > latest.id)) {
      latest = match;
      latestTime = time;
    }
  }
  if (!latest) return false;
  if (latest.winnerTeamId !== null) return latest.winnerTeamId !== teamId;
  const isTeamA = latest.teamAId === teamId;
  const ownScore = isTeamA ? latest.scoreA : latest.scoreB;
  const opponentScore = isTeamA ? latest.scoreB : latest.scoreA;
  return opponentScore > ownScore;
}

export function getFantasyDraftClosesAt(
  tournament: { draftLocked: boolean; status: string; startDate: string },
  fixtures: ReadonlyArray<{ status: string; scheduledAt: string | null }>
): number | null {
  if (tournament.draftLocked || tournament.status === "live" || tournament.status === "finished") {
    return 0;
  }

  let firstKickoff = Infinity;
  for (const match of fixtures) {
    if (match.status === "live" || match.status === "finished") return 0;
    if (match.status !== "scheduled" || !match.scheduledAt) continue;
    const kickoff = parseMatchStart(match.scheduledAt);
    if (Number.isFinite(kickoff)) firstKickoff = Math.min(firstKickoff, kickoff);
  }
  if (Number.isFinite(firstKickoff)) return firstKickoff;

  const announcedStart = parseMatchStart(tournament.startDate);
  return Number.isFinite(announcedStart) ? announcedStart : null;
}

export function getDraftTestClosesAt(
  tournament: { hltvId: number; draftLocked: boolean },
  testWindow: string | undefined,
  now = Date.now()
): number | null {
  const match = /^(\d+):(\d{13})$/.exec(testWindow ?? "");
  if (!match || tournament.draftLocked || Number(match[1]) !== tournament.hltvId) return null;
  const startsAt = Number(match[2]);
  const endsAt = startsAt + 15 * 60_000;
  return now >= startsAt && now < endsAt ? endsAt : null;
}

export function isMatchLocked(
  match: { status: string; scheduledAt: string },
  now = Date.now()
): boolean {
  if (match.status !== "scheduled") return true;
  const start = parseMatchStart(match.scheduledAt);
  return Number.isFinite(start) && start <= now;
}

type BoosterMatch = Pick<MatchDTO, "status" | "scheduledAt">;

export function canAssignBooster(match: BoosterMatch, now = Date.now()): boolean {
  return match.status === "scheduled" && Number.isFinite(parseMatchStart(match.scheduledAt)) && !isMatchLocked(match, now);
}

export function getBoosterOpponent(match: MatchDTO, teamId: number): string {
  return match.teamAId === teamId
    ? match.teamB?.code ?? match.teamBLabel ?? "A definir"
    : match.teamA?.code ?? match.teamALabel ?? "A definir";
}

export function formatBoosterMatchDate(scheduledAt: string): string {
  const start = parseMatchStart(scheduledAt);
  return Number.isFinite(start)
    ? new Intl.DateTimeFormat("pt-PT", {
        timeZone: "Europe/Lisbon", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
      }).format(start)
    : "Hora a confirmar";
}

export function planBoosterChange(
  assignments: ReadonlyArray<BoosterAssignmentInput & Pick<BoosterAssignmentDTO, "locked">>,
  match: BoosterMatch & { id: number },
  playerId: number,
  boosterId: string | null,
  now = Date.now()
): BoosterAssignmentInput[] | null {
  if (!canAssignBooster(match, now)) return null;
  const current = assignments.find((assignment) => assignment.playerId === playerId && assignment.matchId === match.id);
  if (current?.locked || (current?.boosterId ?? null) === boosterId) return null;
  if (boosterId && assignments.some((assignment) => assignment.boosterId === boosterId)) return null;

  const next = assignments.filter((assignment) => assignment !== current).map(
    ({ boosterId, playerId, matchId }) => ({ boosterId, playerId, matchId })
  );
  if (boosterId) next.push({ boosterId, playerId, matchId: match.id });
  return next;
}

interface PlacementInput {
  playerId: number;
  teamId: number;
  kills: number;
  assists: number;
  deaths: number;
  headshots: number;
}

function scoreboardKey(player: Pick<PlacementInput, "kills" | "assists" | "deaths">) {
  return [player.kills, player.assists, -player.deaths] as const;
}

function compareScoreboardKey(
  a: readonly [number, number, number],
  b: readonly [number, number, number]
) {
  if (a[0] !== b[0]) return a[0] - b[0];
  if (a[1] !== b[1]) return a[1] - b[1];
  return a[2] - b[2];
}

export function deriveMapPlacementFlags<T extends PlacementInput>(
  players: T[]
): Array<T & { topOfScoreboard: boolean; bottomOfScoreboard: boolean; aimBot: boolean }> {
  const topIds = new Set<number>();
  const bottomIds = new Set<number>();

  const byTeam = new Map<number, T[]>();
  for (const player of players) {
    const list = byTeam.get(player.teamId) ?? [];
    list.push(player);
    byTeam.set(player.teamId, list);
  }

  for (const teamPlayers of byTeam.values()) {
    if (teamPlayers.length === 0) continue;
    let topKey = scoreboardKey(teamPlayers[0]);
    let bottomKey = topKey;
    for (const player of teamPlayers.slice(1)) {
      const key = scoreboardKey(player);
      if (compareScoreboardKey(key, topKey) > 0) topKey = key;
      if (compareScoreboardKey(key, bottomKey) < 0) bottomKey = key;
    }
    for (const player of teamPlayers) {
      const key = scoreboardKey(player);
      if (compareScoreboardKey(key, topKey) === 0) topIds.add(player.playerId);
      if (compareScoreboardKey(key, bottomKey) === 0) bottomIds.add(player.playerId);
    }
  }

  let bestAim: T | null = null;
  for (const player of players) {
    if (player.kills <= 0 || player.headshots < 0) continue;
    if (
      !bestAim ||
      player.headshots * bestAim.kills > bestAim.headshots * player.kills
    ) {
      bestAim = player;
    }
  }

  const aimIds = new Set<number>();
  if (bestAim) {
    for (const player of players) {
      if (
        player.kills > 0 &&
        player.headshots * bestAim.kills === bestAim.headshots * player.kills
      ) {
        aimIds.add(player.playerId);
      }
    }
  }

  return players.map((player) => ({
    ...player,
    topOfScoreboard: topIds.has(player.playerId),
    bottomOfScoreboard: bottomIds.has(player.playerId),
    aimBot: aimIds.has(player.playerId),
  }));
}

export function evaluateBoosterOnMap(boosterId: string, map: MapStatInput): boolean {
  switch (boosterId) {
    case "BEST_PISTOL_ROUND":
      return map.bestPistolRound;
    case "BOTTOM_OF_SCOREBOARD":
      return map.bottomOfScoreboard;
    case "CLUTCH":
      return map.clutchesWon >= 1;
    case "TOP_OF_SCOREBOARD":
      return map.topOfScoreboard;
    case "AVENGER":
      return map.tradeKills >= 4;
    case "BAIT":
      return map.tradedDeaths >= 4;
    case "RAMBO":
      return map.knifeKills + map.zeusKills + map.shotgunKills >= 1;
    case "FLASH":
      return map.flashAssists >= 4;
    case "MISTER_CONSISTENT":
      return map.roundsPlayed > 0 && map.kastRounds * 100 >= 85 * map.roundsPlayed;
    case "KOBE":
      return map.grenadeKills >= 1;
    case "SAVER":
      return map.savedLostRounds >= 3;
    case "ASSIST":
      return map.damageAssists >= 4;
    case "AIM_BOT":
      return map.aimBot;
    case "QUAD":
      return map.quadRounds >= 1;
    case "CARRY":
      return map.kills >= 20;
    case "CANNON_FODDER":
      return map.roundsPlayed > 0 && map.roundsPlayed - map.deaths <= 5;
    case "FARMER":
      return map.smgKills >= 3;
    case "HELLCASE":
      return true;
    default:
      return false;
  }
}

export function evaluateBoosterForMatch(
  boosterId: string | null | undefined,
  maps: MapStatInput[],
  options: { matchFinished?: boolean } = {}
): BoosterEvaluation {
  if (!boosterId) return { points: 0, triggered: false, triggerMaps: [] };

  if (boosterId === "HELLCASE") {
    const triggered = options.matchFinished !== false;
    return {
      points: triggered ? BOOSTER_POINTS : 0,
      triggered,
      triggerMaps: triggered ? maps.map((map) => map.mapName) : [],
    };
  }

  const triggerMaps = maps
    .filter((map) => evaluateBoosterOnMap(boosterId, map))
    .map((map) => map.mapName);
  const triggered = triggerMaps.length > 0;
  return {
    points: triggered ? BOOSTER_POINTS : 0,
    triggered,
    triggerMaps,
  };
}
