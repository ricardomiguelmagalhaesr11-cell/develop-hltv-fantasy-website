import { env } from "node:process";
import { MAIN_TOURNAMENT_HLTV_ID } from "./constants";
import type { MatchDTO, TeamDTO, TournamentDTO } from "./types";

type MatchStatus = "scheduled" | "live" | "finished" | "cancelled" | "postponed";

interface ResultMap {
  name: string;
  status: MatchStatus;
  roundsA: number | null;
  roundsB: number | null;
}

export interface CitoResultMatch {
  hltvMatchId: number;
  stage: string;
  startsAt: string | null;
  status: MatchStatus;
  bestOf: number | null;
  teamA: string;
  teamB: string;
  mapsWonA: number | null;
  mapsWonB: number | null;
  maps: ResultMap[];
}

export type CitoResults =
  | { state: "ready"; eventHltvId: number; matches: CitoResultMatch[] }
  | { state: "not_configured" | "out_of_scope" | "unavailable" };

type ScoreboardTeam = { name: string; code?: string; primaryColor?: string };

export interface ScoreboardMatch {
  id: number;
  localMatchId: number | null;
  stage: string;
  startsAt: string | null;
  status: MatchStatus | null;
  bestOf: number | null;
  teamA: ScoreboardTeam;
  teamB: ScoreboardTeam;
  scoreA: number | null;
  scoreB: number | null;
  localMapName?: string | null;
  maps?: ResultMap[];
}

export interface MatchScoreboard {
  source: "cito" | "database";
  groups: { stage: string; matches: ScoreboardMatch[] }[];
}

export interface GroupStanding {
  teamId: number;
  groupName: string;
  wins: number;
  losses: number;
  roundDiff: number;
  points: number;
}

type CitoRequestInit = RequestInit & { next?: { revalidate: number } };
type CitoFetch = (url: URL, init: CitoRequestInit) => Promise<Response>;

const API_ORIGIN = "https://api.citoapi.com";
const MATCH_LIMIT = 100;
const MAX_ID = 2_147_483_647;
const MAX_MAPS = 7;
const MAX_ROUNDS = 127;
const MAX_RESPONSE_BYTES = 1024 * 1024;
const REQUEST_TIMEOUT_MS = 5_000;
const READY_TTL_MS = 30_000;
const FAILURE_TTL_MS = 10_000;
const REVALIDATE_SECONDS = 240;
export const CITO_LIVE_REFRESH_MS = 300_000;

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown, maxLength = 120): string | null {
  if (typeof value !== "string" || value.length > maxLength) return null;
  return value.trim() || null;
}

function score(value: unknown, max: number): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= max
    ? value
    : null;
}

function matchId(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const digits = /^cs2-match-([1-9]\d{0,9})$/.exec(value)?.[1];
  return digits && value === `cs2-match-${digits}` ? score(Number(digits), MAX_ID) : null;
}

function status(value: unknown): MatchStatus | null {
  switch (text(value, 24)?.toLowerCase()) {
    case "upcoming":
    case "scheduled": return "scheduled";
    case "live":
    case "ongoing":
    case "in_progress": return "live";
    case "completed":
    case "finished": return "finished";
    case "cancelled":
    case "canceled": return "cancelled";
    case "postponed": return "postponed";
    default: return null;
  }
}

function startsAt(value: unknown): string | null {
  const date = text(value, 40);
  if (!date || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(date)) return null;
  const time = Date.parse(date);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function parseMaps(value: unknown, limit: number): ResultMap[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, limit).flatMap((raw) => {
    const map = record(raw);
    const name = text(map?.mapName, 48)?.replace(/^de_/i, "");
    const mapStatus = status(map?.status);
    if (!name || !mapStatus) return [];
    const scored = mapStatus === "live" || mapStatus === "finished";
    return [{
      name,
      status: mapStatus,
      roundsA: scored ? score(map?.team1Score, MAX_ROUNDS) : null,
      roundsB: scored ? score(map?.team2Score, MAX_ROUNDS) : null,
    }];
  });
}

function parseMatches(rows: unknown[], eventId: string): CitoResultMatch[] {
  const unique = new Map<number, Record<string, unknown> | null>();
  for (const value of rows) {
    const row = record(value);
    if (!row || row.eventId !== eventId) continue;
    const id = matchId(row.id);
    if (id !== null) unique.set(id, unique.has(id) ? null : row);
  }

  const matches: CitoResultMatch[] = [];
  for (const [id, row] of unique) {
    if (!row) continue;
    const matchStatus = status(row.status);
    if (!matchStatus) continue;
    const scored = matchStatus === "live" || matchStatus === "finished";
    const teamA = text(row.team1Name);
    const teamB = text(row.team2Name);
    if (scored && (!teamA || !teamB)) continue;

    const bestOf = score(row.bestOf, MAX_MAPS) || null;
    const maxMapsWon = Math.floor((bestOf ?? MAX_MAPS) / 2) + 1;
    let mapsWonA = scored ? score(row.team1Score, maxMapsWon) : null;
    let mapsWonB = scored ? score(row.team2Score, maxMapsWon) : null;
    if (bestOf !== null && mapsWonA !== null && mapsWonB !== null && mapsWonA + mapsWonB > bestOf) {
      mapsWonA = mapsWonB = null;
    }
    matches.push({
      hltvMatchId: id,
      stage: text(row.stageName, 64) ?? "Fase por definir",
      startsAt: startsAt(row.startsAt),
      status: matchStatus,
      bestOf,
      teamA: teamA ?? "TBD",
      teamB: teamB ?? "TBD",
      mapsWonA,
      mapsWonB,
      maps: parseMaps(row.maps, bestOf ?? MAX_MAPS),
    });
  }
  return matches.sort((a, b) => {
    if (a.startsAt === b.startsAt) return a.hltvMatchId - b.hltvMatchId;
    if (a.startsAt === null) return 1;
    if (b.startsAt === null) return -1;
    return a.startsAt < b.startsAt ? -1 : 1;
  });
}

async function readJson(response: Response): Promise<unknown> {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let length = 0;
  let body = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(body + decoder.decode()) as unknown;
      length += value.byteLength;
      if (length > MAX_RESPONSE_BYTES) return null;
      body += decoder.decode(value, { stream: true });
    }
  } finally {
    void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

function freshUntil(response: Response, now: number): number | null {
  const date = Date.parse(response.headers.get("date") ?? "");
  return Number.isFinite(date) && date <= now + READY_TTL_MS
    ? Math.min(date, now) + CITO_LIVE_REFRESH_MS
    : null;
}

async function loadResults(
  request: CitoFetch,
  key: string,
  hltvId: number,
  now: () => number,
  signal: AbortSignal
): Promise<{ results: CitoResults; ttl: number }> {
  const unavailable = { results: { state: "unavailable" } as const, ttl: FAILURE_TTL_MS };
  const eventId = `cs2-event-${hltvId}`;
  const url = new URL(`/api/v1/cs2/events/${eventId}/matches`, API_ORIGIN);
  url.searchParams.set("limit", String(MATCH_LIMIT));
  const init = { method: "GET", headers: { "x-api-key": key }, redirect: "error", signal } satisfies RequestInit;

  try {
    let response = await request(url, { ...init, cache: "force-cache", next: { revalidate: REVALIDATE_SECONDS } });
    let deadline = freshUntil(response, now());
    if (response.ok && (deadline === null || deadline <= now())) {
      void response.body?.cancel().catch(() => undefined);
      signal.throwIfAborted();
      response = await request(url, { ...init, cache: "no-store" });
      deadline = freshUntil(response, now());
    }
    if (!response.ok || (deadline !== null && deadline <= now())) {
      void response.body?.cancel().catch(() => undefined);
      return unavailable;
    }
    const envelope = record(await readJson(response));
    if (envelope?.success !== true || !Array.isArray(envelope.data) || envelope.data.length > MATCH_LIMIT) return unavailable;
    const matches = parseMatches(envelope.data, eventId);
    const ttl = deadline === null ? READY_TTL_MS : Math.min(READY_TTL_MS, deadline - now());
    return matches.length && ttl > 0
      ? { results: { state: "ready", eventHltvId: hltvId, matches }, ttl }
      : unavailable;
  } catch {
    return unavailable;
  }
}

export function createCitoRomanImperiumResultsGetter({
  getApiKey,
  fetch: request,
  now = Date.now,
  timeoutMs = REQUEST_TIMEOUT_MS,
}: {
  getApiKey: () => string | undefined;
  fetch: CitoFetch;
  now?: () => number;
  timeoutMs?: number;
}): (hltvId: number) => Promise<CitoResults> {
  type CacheEntry = { key: string; expiresAt: number; results: Promise<CitoResults> };
  let cached: CacheEntry | undefined;

  return async (hltvId) => {
    if (hltvId !== MAIN_TOURNAMENT_HLTV_ID) return { state: "out_of_scope" };
    const key = getApiKey()?.trim();
    if (!key) {
      cached = undefined;
      return { state: "not_configured" };
    }
    if (cached?.key === key && now() < cached.expiresAt) {
      return structuredClone(await cached.results);
    }

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<{ results: CitoResults; ttl: number }>((resolve) => {
      timer = setTimeout(() => {
        controller.abort();
        resolve({ results: { state: "unavailable" }, ttl: FAILURE_TTL_MS });
      }, timeoutMs);
    });
    const entry: CacheEntry = {
      key,
      expiresAt: Infinity,
      results: Promise.race([loadResults(request, key, hltvId, now, controller.signal), timeout])
        .then(({ results, ttl }) => {
          entry.expiresAt = now() + ttl;
          return results;
        })
        .finally(() => clearTimeout(timer)),
    };
    cached = entry;
    return structuredClone(await entry.results);
  };
}

export const getCitoRomanImperiumResults = createCitoRomanImperiumResultsGetter({
  getApiKey: () => env.CITO_API_KEY,
  fetch: (url, init) => fetch(url, init),
});

export function buildMatchScoreboard(
  tournament: Pick<TournamentDTO, "id" | "hltvId">,
  dbMatches: MatchDTO[],
  results: CitoResults
): MatchScoreboard {
  const local = dbMatches.filter((match) => match.tournamentId === tournament.id);
  const automatic = results.state === "ready" && results.eventHltvId === tournament.hltvId && results.matches.length > 0;
  const localIds = new Map<number, number | null>();
  for (const match of local) {
    if (match.hltvMatchId !== null) {
      localIds.set(match.hltvMatchId, localIds.has(match.hltvMatchId) ? null : match.id);
    }
  }
  const rows: ScoreboardMatch[] = automatic
    ? results.matches.map((match) => ({
        id: match.hltvMatchId,
        localMatchId: localIds.get(match.hltvMatchId) ?? null,
        stage: match.stage,
        startsAt: match.startsAt,
        status: match.status,
        bestOf: match.bestOf,
        teamA: { name: match.teamA },
        teamB: { name: match.teamB },
        scoreA: match.mapsWonA,
        scoreB: match.mapsWonB,
        maps: match.maps,
      }))
    : local.map((match) => ({
        id: match.id,
        localMatchId: match.id,
        stage: match.stage || "Fase por definir",
        startsAt: match.scheduledAt,
        status: status(match.status),
        bestOf: match.bestOf,
        teamA: match.teamA ?? { name: match.teamALabel ?? "TBD" },
        teamB: match.teamB ?? { name: match.teamBLabel ?? "TBD" },
        scoreA: match.scoreA,
        scoreB: match.scoreB,
        localMapName: match.mapName,
      }));
  const groups = new Map<string, ScoreboardMatch[]>();
  for (const row of rows) {
    const group = groups.get(row.stage);
    if (group) group.push(row);
    else groups.set(row.stage, [row]);
  }
  const stageOrder = automatic ? ["Group A", "Group B"] : ["Group A", "Group B", "Playoffs UB", "Playoffs LB", "Grand Final"];
  const rank = (stage: string) => {
    const index = stageOrder.indexOf(stage);
    return index === -1 ? stageOrder.length : index;
  };
  return {
    source: automatic ? "cito" : "database",
    groups: [...groups].sort(([a], [b]) => rank(a) - rank(b)).map(([stage, matches]) => ({ stage, matches })),
  };
}

export function normalizeTeamName(name: string): string {
  return name
    .trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

export interface CitoMatchSyncRow {
  hltvMatchId: number;
  stage: string;
  bestOf: number;
  mapName: string | null;
  teamAId: number | null;
  teamBId: number | null;
  teamALabel: string | null;
  teamBLabel: string | null;
  scoreA: number;
  scoreB: number;
  roundsA: number;
  roundsB: number;
  winnerTeamId: number | null;
  status: string;
  scheduledAt: string;
}

export function buildCitoTeamIndex(
  teams: ReadonlyArray<Pick<TeamDTO, "id" | "name" | "code">>
): Map<string, number> {
  const index = new Map<string, number>();
  const duplicates = new Set<string>();
  for (const team of teams) {
    for (const candidate of [team.code, team.name]) {
      const key = normalizeTeamName(candidate);
      if (!key) continue;
      const existing = index.get(key);
      if (existing === undefined) {
        index.set(key, team.id);
      } else if (existing !== team.id) {
        duplicates.add(key);
      }
    }
  }
  for (const key of duplicates) index.delete(key);
  return index;
}

function isPlaceholderTeam(name: string): boolean {
  const key = normalizeTeamName(name);
  return key === "tbd" || key === "tba" || key === "adefinir";
}

function formatCitoSchedule(iso: string | null): string {
  if (!iso) return "Data a confirmar";
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "Data a confirmar";
  const date = new Date(time);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getUTCDate())}/${pad(date.getUTCMonth() + 1)}/${date.getUTCFullYear()} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

function resolveCitoTeam(
  name: string,
  teamIndex: ReadonlyMap<string, number>
): { id: number | null; label: string | null } {
  if (isPlaceholderTeam(name)) return { id: null, label: "A definir" };
  const id = teamIndex.get(normalizeTeamName(name)) ?? null;
  return { id, label: id === null ? name.trim() || "A definir" : null };
}

export function buildCitoMatchSyncRow(
  match: CitoResultMatch,
  teamIndex: ReadonlyMap<string, number>
): CitoMatchSyncRow {
  const teamA = resolveCitoTeam(match.teamA, teamIndex);
  const teamB = resolveCitoTeam(match.teamB, teamIndex);
  const scoreA = match.mapsWonA ?? 0;
  const scoreB = match.mapsWonB ?? 0;
  let winnerTeamId: number | null = null;
  if (match.status === "finished") {
    if (scoreA > scoreB) winnerTeamId = teamA.id;
    else if (scoreB > scoreA) winnerTeamId = teamB.id;
  }
  const roundsA = match.maps.reduce((total, map) => total + (map.roundsA ?? 0), 0);
  const roundsB = match.maps.reduce((total, map) => total + (map.roundsB ?? 0), 0);
  const onlyMap = match.maps.length === 1 ? match.maps[0] : null;
  const mapName = onlyMap && (onlyMap.status === "live" || onlyMap.status === "finished")
    ? onlyMap.name
    : null;
  return {
    hltvMatchId: match.hltvMatchId,
    stage: match.stage,
    bestOf: match.bestOf ?? 1,
    mapName,
    teamAId: teamA.id,
    teamBId: teamB.id,
    teamALabel: teamA.label,
    teamBLabel: teamB.label,
    scoreA,
    scoreB,
    roundsA,
    roundsB,
    winnerTeamId,
    status: match.status,
    scheduledAt: formatCitoSchedule(match.startsAt),
  };
}

export function buildCitoMatchSyncRows(
  results: CitoResults,
  teamIndex: ReadonlyMap<string, number>
): CitoMatchSyncRow[] {
  if (results.state !== "ready") return [];
  return results.matches.map((match) => buildCitoMatchSyncRow(match, teamIndex));
}

export function buildGroupStandings(
  teams: TeamDTO[],
  scoreboard: MatchScoreboard
): GroupStanding[] | null {
  if (scoreboard.source !== "cito") return null;
  const groupTeams = teams.filter(
    (team) => team.groupName === "Group A" || team.groupName === "Group B"
  );
  const teamByName = new Map<string, TeamDTO>();
  for (const team of groupTeams) {
    const key = normalizeTeamName(team.name);
    if (key && !teamByName.has(key)) teamByName.set(key, team);
  }
  const stats = new Map<number, GroupStanding>();
  for (const team of groupTeams) {
    stats.set(team.id, {
      teamId: team.id,
      groupName: team.groupName,
      wins: 0,
      losses: 0,
      roundDiff: 0,
      points: 0,
    });
  }

  let resolvedMatches = 0;
  for (const { stage, matches } of scoreboard.groups) {
    if (stage !== "Group A" && stage !== "Group B") continue;
    for (const match of matches) {
      if (match.status !== "finished") continue;
      const teamA = teamByName.get(normalizeTeamName(match.teamA.name));
      const teamB = teamByName.get(normalizeTeamName(match.teamB.name));
      if (
        !teamA ||
        !teamB ||
        teamA.id === teamB.id ||
        teamA.groupName !== stage ||
        teamB.groupName !== stage
      ) {
        continue;
      }
      const standingA = stats.get(teamA.id);
      const standingB = stats.get(teamB.id);
      if (!standingA || !standingB) continue;

      let roundsA = 0;
      let roundsB = 0;
      let hasRounds = false;
      for (const map of match.maps ?? []) {
        if (map.roundsA === null || map.roundsB === null) continue;
        roundsA += map.roundsA;
        roundsB += map.roundsB;
        hasRounds = true;
      }

      resolvedMatches += 1;
      if (hasRounds) {
        standingA.roundDiff += roundsA - roundsB;
        standingB.roundDiff += roundsB - roundsA;
      }

      let winner: "A" | "B" | null = null;
      if (
        match.scoreA !== null &&
        match.scoreB !== null &&
        match.scoreA !== match.scoreB
      ) {
        winner = match.scoreA > match.scoreB ? "A" : "B";
      } else if (hasRounds && roundsA !== roundsB) {
        winner = roundsA > roundsB ? "A" : "B";
      }

      if (winner === "A") {
        standingA.wins += 1;
        standingA.points += 3;
        standingB.losses += 1;
      } else if (winner === "B") {
        standingB.wins += 1;
        standingB.points += 3;
        standingA.losses += 1;
      }
    }
  }

  if (resolvedMatches === 0) return null;

  const rankByTeamId = new Map(teams.map((team) => [team.id, team.hltvRank ?? 9999]));
  return [...stats.values()].sort((a, b) => {
    if (a.groupName !== b.groupName) return a.groupName === "Group A" ? -1 : 1;
    if (b.points !== a.points) return b.points - a.points;
    if (b.roundDiff !== a.roundDiff) return b.roundDiff - a.roundDiff;
    if (b.wins !== a.wins) return b.wins - a.wins;
    const rankDiff = (rankByTeamId.get(a.teamId) ?? 9999) - (rankByTeamId.get(b.teamId) ?? 9999);
    if (rankDiff !== 0) return rankDiff;
    return a.teamId - b.teamId;
  });
}

