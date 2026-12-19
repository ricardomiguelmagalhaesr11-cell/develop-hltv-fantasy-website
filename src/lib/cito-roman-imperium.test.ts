import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { filterScoreboard, MatchesScoreboard } from "../components/MatchesClient";
import {
  buildCitoMatchSyncRows,
  buildCitoTeamIndex,
  buildGroupStandings,
  buildMatchScoreboard,
  CITO_LIVE_REFRESH_MS,
  createCitoRomanImperiumResultsGetter,
  type CitoResults,
} from "./cito-roman-imperium";
import type { MatchDTO, TeamDTO } from "./types";

const nowAtStart = Date.parse("2026-12-16T14:00:00Z");
const tournament = { id: 8, hltvId: 9481 };
const eventId = "cs2-event-9481";
const completed = {
  id: "cs2-match-2401207",
  eventId,
  stageName: "Group A",
  team1Name: "Alpha",
  team2Name: "Beta",
  status: "completed",
  startsAt: "2026-12-16T14:00:00Z",
  bestOf: 1,
  team1Score: 1,
  team2Score: 0,
  maps: [{ mapName: "de_mirage", status: "completed", team1Score: 13, team2Score: 7 }],
};

const localMatch: MatchDTO = {
  id: 41, tournamentId: 8, hltvMatchId: 2401207, stage: "Group A", bestOf: 1,
  mapName: "Mirage", teamAId: null, teamBId: null, teamALabel: "Old Alpha", teamBLabel: "Old Beta",
  scoreA: 13, scoreB: 7, roundsA: 13, roundsB: 7, winnerTeamId: null,
  status: "finished", scheduledAt: "16/12/2026 14:00", teamA: null, teamB: null,
};

function rows(data: unknown[], date = nowAtStart) {
  return Response.json({ success: true, data }, { headers: { date: new Date(date).toUTCString() } });
}

function mockProvider(respond: (url: URL, init: RequestInit) => Response | Promise<Response>, timeoutMs?: number) {
  const calls: { url: URL; init: RequestInit & { next?: { revalidate: number } } }[] = [];
  let key: string | undefined = "test-key";
  let now = nowAtStart;
  const getResults = createCitoRomanImperiumResultsGetter({
    getApiKey: () => key,
    fetch: async (url, init) => {
      calls.push({ url, init });
      return respond(url, init);
    },
    now: () => now,
    timeoutMs,
  });
  return {
    calls,
    getResults: (hltvId = tournament.hltvId) => getResults(hltvId),
    setKey: (value: string | undefined) => { key = value; },
    advance: (ms: number) => { now += ms; },
  };
}

function scoreboardMarkup(scoreboard: ReturnType<typeof buildMatchScoreboard>) {
  return renderToStaticMarkup(createElement(MatchesScoreboard, { scoreboard }));
}

test("scope and key are checked lazily without contacting Cito or serving a prior result", async () => {
  const { calls, getResults, setKey } = mockProvider(() => rows([completed]));
  for (const hltvId of [0, 9482, 9481.5, Number.MAX_SAFE_INTEGER, NaN]) {
    assert.deepEqual(await getResults(hltvId), { state: "out_of_scope" });
  }
  for (const key of [undefined, " \t "]) {
    setKey(key);
    assert.deepEqual(await getResults(), { state: "not_configured" });
  }
  assert.equal(calls.length, 0);
  setKey(" test-key ");
  assert.equal((await getResults()).state, "ready");
  setKey(undefined);
  assert.deepEqual(await getResults(), { state: "not_configured" });
  assert.equal(calls.length, 1);
});

test("uses only the revalidated event matches endpoint and retains maps won separately from rounds", async () => {
  const { calls, getResults } = mockProvider(() => rows([{ ...completed, eventName: "Cup X", odds: "ignored" }]));
  const results = await getResults();
  assert.deepEqual(results, {
    state: "ready",
    eventHltvId: 9481,
    matches: [{
      hltvMatchId: 2401207, stage: "Group A", startsAt: "2026-12-16T14:00:00.000Z",
      status: "finished", bestOf: 1, teamA: "Alpha", teamB: "Beta", mapsWonA: 1, mapsWonB: 0,
      maps: [{ name: "mirage", status: "finished", roundsA: 13, roundsB: 7 }],
    }],
  });
  assert.equal(calls.length, 1);
  const [{ url, init }] = calls;
  assert.equal(url.href, "https://api.citoapi.com/api/v1/cs2/events/cs2-event-9481/matches?limit=100");
  assert.equal(init.method, "GET");
  assert.equal(init.redirect, "error");
  assert.equal(init.cache, "force-cache");
  assert.ok(init.next && init.next.revalidate > 0 && init.next.revalidate * 1000 < CITO_LIVE_REFRESH_MS);
  assert.equal(new Headers(init.headers).get("x-api-key"), "test-key");
  assert.ok(init.signal instanceof AbortSignal);
});

test("filters unscoped, malformed, unknown-status and ambiguous duplicate match IDs", async () => {
  const { getResults } = mockProvider(() => rows([
    null,
    { ...completed, eventId: "cs2-event-9482" },
    { ...completed, eventId: "9481" },
    { ...completed, eventId: undefined },
    completed,
    ...[2401208, "2401208", "cs2-match-0", "cs2-match--1", "cs2-match-02401208", "cs2-match-2401208\n", "cs2-match-2147483648", "cs2-match-9007199254740992"].map((id) => ({ ...completed, id })),
    { ...completed, id: "cs2-match-2401209" },
    { ...completed, id: "cs2-match-2401209", team1Name: "Conflicting team" },
    { ...completed, id: "cs2-match-2401210", status: "unknown" },
    { ...completed, id: "cs2-match-2401211", team2Name: {} },
    { ...completed, id: "cs2-match-2147483647" },
  ]));
  const results = await getResults();
  assert.equal(results.state, "ready");
  assert.deepEqual(results.matches.map((match) => match.hltvMatchId), [2401207, 2147483647]);
});

test("normalizes statuses including TBD fixtures and rejects implausible numbers without inventing zeros", async () => {
  const { getResults } = mockProvider(() => rows([
    { ...completed, id: "cs2-match-1", status: "finished", team1Score: 0, team2Score: 1, maps: undefined },
    { ...completed, id: "cs2-match-2", status: "live", bestOf: 3, team1Score: undefined, team2Score: 0, maps: [
      { mapName: "de_nuke", status: "in_progress", team1Score: 0, team2Score: 128 },
      { mapName: "Anubis", status: "scheduled", team1Score: 0, team2Score: 0 },
      { mapName: "", status: "completed", team1Score: 13, team2Score: 2 },
      { mapName: "Out of range", status: "completed" },
    ] },
    { ...completed, id: "cs2-match-3", status: "upcoming", team1Name: null, team2Name: null, startsAt: "tomorrow", stageName: null, maps: [] },
    { ...completed, id: "cs2-match-4", status: "canceled", maps: [] },
    { ...completed, id: "cs2-match-5", status: "postponed", maps: [] },
    { ...completed, id: "cs2-match-6", bestOf: 100, team1Score: 13, team2Score: "0", maps: [
      { mapName: "Ancient", status: "finished", team1Score: -1, team2Score: 3.5 },
    ] },
    { ...completed, id: "cs2-match-7", bestOf: 1, team1Score: 1, team2Score: 1 },
  ]));
  const results = await getResults();
  assert.equal(results.state, "ready");
  const [finished, live, cancelled, postponed, invalid, invalidTotal, scheduled] = results.matches;
  assert.deepEqual(results.matches.map((match) => match.status), ["finished", "live", "cancelled", "postponed", "finished", "finished", "scheduled"]);
  assert.deepEqual([finished.mapsWonA, finished.mapsWonB, finished.maps], [0, 1, []]);
  assert.deepEqual([live.mapsWonA, live.mapsWonB], [null, 0]);
  assert.deepEqual(live.maps, [
    { name: "nuke", status: "live", roundsA: 0, roundsB: null },
    { name: "Anubis", status: "scheduled", roundsA: null, roundsB: null },
  ]);
  for (const match of [cancelled, postponed, invalid, invalidTotal, scheduled]) {
    assert.deepEqual([match.mapsWonA, match.mapsWonB], [null, null]);
  }
  assert.equal(invalid.bestOf, null);
  assert.deepEqual(invalid.maps, [{ name: "Ancient", status: "finished", roundsA: null, roundsB: null }]);
  assert.deepEqual([scheduled.teamA, scheduled.teamB, scheduled.startsAt, scheduled.stage], ["TBD", "TBD", null, "Fase por definir"]);
});

test("a ready scoreboard never mixes DB results and only links unique exact in-tournament HLTV IDs", async () => {
  const { getResults } = mockProvider(() => rows([
    completed,
    { ...completed, id: "cs2-match-2401208", status: "live", team1Score: 0, team2Score: undefined, stageName: "Upper final", maps: [] },
    { ...completed, id: "cs2-match-2401209", stageName: "Upper final" },
    { ...completed, id: "cs2-match-2401210", status: "scheduled", stageName: "Group B" },
  ]));
  const local = [
    localMatch,
    { ...localMatch, id: 2401208, hltvMatchId: null, teamALabel: "Alpha", teamBLabel: "Beta" },
    { ...localMatch, id: 42, hltvMatchId: 2401208, tournamentId: 9 },
    { ...localMatch, id: 43, hltvMatchId: 2401209 },
    { ...localMatch, id: 44, hltvMatchId: 2401209 },
    { ...localMatch, id: 45, hltvMatchId: 2500000 },
  ];
  const before = structuredClone(local);
  const scoreboard = buildMatchScoreboard(tournament, local, await getResults());
  assert.equal(scoreboard.source, "cito");
  assert.deepEqual(scoreboard.groups.flatMap(({ matches }) => matches.map((match) => [match.id, match.localMatchId])), [
    [2401207, 41], [2401210, null], [2401208, null], [2401209, null],
  ]);
  assert.deepEqual(filterScoreboard(scoreboard, "stage:Upper final", "live").flatMap(({ matches }) => matches.map(({ id }) => id)), [2401208]);
  assert.equal(filterScoreboard(scoreboard, "stage:Group B", "finished").length, 0);
  assert.equal(filterScoreboard(scoreboard, "stage:No longer available", "scheduled")[0].stage, "Group B");
  assert.deepEqual(local, before);

  const html = scoreboardMarkup(scoreboard);
  assert.match(html, /Resultados atualizados/);
  assert.match(html, /Mapas ganhos/);
  assert.match(html, /Rondas: 13–7/);
  assert.match(html, /pontos Fantasy não são atualizados por este calendário/);
  assert.equal(html.match(/Ver detalhes locais/g)?.length, 1);
  assert.doesNotMatch(html, /Old Alpha|Placar local|test-key/);
});

for (const code of [401, 429, 500]) {
  test(`HTTP ${code} returns the labelled DB fallback without retrying immediately`, async () => {
    const { calls, getResults } = mockProvider(() => Response.json({ error: "provider details" }, { status: code }));
    const results = await getResults();
    assert.deepEqual(results, { state: "unavailable" });
    assert.deepEqual(await getResults(), results);
    assert.equal(calls.length, 1);
    const fallback = buildMatchScoreboard(tournament, [localMatch], results);
    assert.equal(fallback.source, "database");
    assert.equal(fallback.groups[0].matches[0].scoreA, 13);
    const html = scoreboardMarkup(fallback);
    assert.match(html, /resultados locais podem estar desatualizados/);
    assert.match(html, /Old Alpha/);
    assert.match(html, /Placar local/);
    assert.doesNotMatch(html, /Mapas ganhos|provider details/);
  });
}

test("missing key, empty results and mismatched event all preserve local filters and rows", async () => {
  const { getResults, setKey } = mockProvider(() => rows([completed]));
  const ready = await getResults();
  assert.equal(ready.state, "ready");
  setKey(undefined);
  for (const results of [await getResults(), { ...ready, eventHltvId: 9482 }, { ...ready, matches: [] }]) {
    const scoreboard = buildMatchScoreboard(tournament, [localMatch, { ...localMatch, id: 42, stage: "Grand Final", status: "scheduled" }], results);
    assert.equal(scoreboard.source, "database");
    assert.equal(filterScoreboard(scoreboard, "playoffs", "scheduled")[0].matches[0].localMatchId, 42);
    assert.equal(filterScoreboard(scoreboard, "playoffs", "finished").length, 0);
  }
});

test("an expired Next response needs a fresh read and falls back if that read fails", async () => {
  let fail = true;
  const { calls, getResults, advance } = mockProvider((_, init) => {
    if (init.cache === "force-cache") return rows([completed], nowAtStart - CITO_LIVE_REFRESH_MS);
    return fail ? new Response(null, { status: 503 }) : rows([completed], nowAtStart + 10_000);
  });
  assert.deepEqual(await getResults(), { state: "unavailable" });
  assert.deepEqual(calls.map(({ init }) => init.cache), ["force-cache", "no-store"]);
  fail = false;
  advance(10_000);
  assert.equal((await getResults()).state, "ready");
  advance(29_000);
  assert.equal((await getResults()).state, "ready");
  assert.equal(calls.length, 4);
  advance(1_000);
  assert.equal((await getResults()).state, "ready");
  assert.equal(calls.length, 6);
});

test("the process cache cannot prolong a response past its freshness limit", async () => {
  const { calls, getResults, advance } = mockProvider((_, init) => init.cache === "no-store"
    ? new Response(null, { status: 503 })
    : rows([completed], nowAtStart - CITO_LIVE_REFRESH_MS + 1_000));
  assert.equal((await getResults()).state, "ready");
  advance(1_000);
  assert.deepEqual(await getResults(), { state: "unavailable" });
  assert.equal(calls.length, 3);
});

test("concurrent reads share a request and callers cannot mutate the cache", async () => {
  let release!: (response: Response) => void;
  const pending = new Promise<Response>((resolve) => { release = resolve; });
  const { calls, getResults } = mockProvider(() => pending);
  const first = getResults();
  const second = getResults();
  assert.equal(calls.length, 1);
  release(rows([completed]));
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a.state, "ready");
  assert.equal(b.state, "ready");
  a.matches[0].teamA = "changed";
  assert.equal(b.matches[0].teamA, "Alpha");
  assert.deepEqual(await getResults(), b);
  assert.equal(calls.length, 1);
});

test("a stalled response falls back and aborts even if fetch ignores its signal", async () => {
  const { calls, getResults } = mockProvider(() => new Promise<Response>(() => {}), 5);
  assert.deepEqual(await getResults(), { state: "unavailable" });
  assert.ok(calls[0].init.signal?.aborted);
});

test("transport failures, malformed, unsuccessful, oversized or unusable bodies fail closed", async () => {
  for (const respond of [
    () => { throw new Error("injected request failure"); },
    () => new Response("{", { headers: { date: new Date(nowAtStart).toUTCString() } }),
    () => Response.json({ success: false, data: [completed] }, { headers: { date: new Date(nowAtStart).toUTCString() } }),
    () => rows([completed, "x".repeat(1024 * 1024)]),
    () => rows(Array.from({ length: 101 }, (_, i) => ({ ...completed, id: `cs2-match-${i + 1}` }))),
    () => rows([]),
    () => rows([{ ...completed, eventId: "cs2-event-9482" }]),
  ]) {
    const { calls, getResults } = mockProvider(respond);
    assert.deepEqual(await getResults(), { state: "unavailable" });
    assert.equal(calls.length, 1);
  }
});

test("group standings follow Cito finished matches, round difference and accent-insensitive team names", async () => {
  const team = (id: number, name: string, groupName: string, hltvRank: number): TeamDTO => ({
    id, tournamentId: 8, code: `T${id}`, name, country: "PT", groupName,
    seedType: "Invite", hltvRank, vrsRank: null, coach: null,
    primaryColor: "#000000", secondaryColor: "#ffffff",
    wins: 0, losses: 0, roundDiff: 0, points: 0,
  });
  const teams = [
    team(1, "Alpha", "Group A", 50),
    team(2, "Beta", "Group A", 10),
    team(3, "Gámma", "Group A", 100),
    team(4, "Delta", "Group B", 20),
  ];
  const { getResults } = mockProvider(() => rows([
    { ...completed, id: "cs2-match-1", team1Name: "Alpha", team2Name: "Beta", team1Score: 1, team2Score: 0,
      maps: [{ mapName: "de_mirage", status: "completed", team1Score: 13, team2Score: 7 }] },
    { ...completed, id: "cs2-match-2", team1Name: "Beta", team2Name: "Gamma", team1Score: 1, team2Score: 0,
      maps: [{ mapName: "de_nuke", status: "completed", team1Score: 13, team2Score: 10 }] },
    { ...completed, id: "cs2-match-3", team1Name: "Gamma", team2Name: "Alpha", team1Score: 1, team2Score: 0,
      maps: [{ mapName: "de_ancient", status: "completed", team1Score: 13, team2Score: 11 }] },
    { ...completed, id: "cs2-match-4", team1Name: "Alpha", team2Name: "Gamma", status: "live",
      team1Score: 0, team2Score: 1, maps: [{ mapName: "de_dust2", status: "live", team1Score: 2, team2Score: 5 }] },
  ]));
  const scoreboard = buildMatchScoreboard(tournament, [], await getResults());
  const standings = buildGroupStandings(teams, scoreboard);
  assert.deepEqual(standings, [
    { teamId: 1, groupName: "Group A", wins: 1, losses: 1, roundDiff: 4, points: 3 },
    { teamId: 3, groupName: "Group A", wins: 1, losses: 1, roundDiff: -1, points: 3 },
    { teamId: 2, groupName: "Group A", wins: 1, losses: 1, roundDiff: -3, points: 3 },
    { teamId: 4, groupName: "Group B", wins: 0, losses: 0, roundDiff: 0, points: 0 },
  ]);
  assert.equal(
    buildGroupStandings(teams, buildMatchScoreboard(tournament, [localMatch], { state: "unavailable" })),
    null
  );
});

test("sync rows map Cito results to local match fields without inventing TBD teams or scores", () => {
  const index = buildCitoTeamIndex([
    { id: 1, code: "FAM", name: "Famalicão" },
    { id: 2, code: "BIGA", name: "BIG Academy" },
  ]);
  assert.equal(index.get("famalicao"), 1);
  assert.equal(index.get("biga"), 2);

  const results: CitoResults = {
    state: "ready",
    eventHltvId: 9481,
    matches: [
      {
        hltvMatchId: 2401207, stage: "Group A", startsAt: "2026-12-16T14:05:00.000Z",
        status: "finished", bestOf: 1, teamA: "Famalicão", teamB: "BIG Academy",
        mapsWonA: 1, mapsWonB: 0,
        maps: [{ name: "Mirage", status: "finished", roundsA: 13, roundsB: 7 }],
      },
      {
        hltvMatchId: 2401243, stage: "Grand final", startsAt: "2026-12-19T15:00:00.000Z",
        status: "scheduled", bestOf: 3, teamA: "Famalicão", teamB: "TBD",
        mapsWonA: null, mapsWonB: null,
        maps: [
          { name: "TBA", status: "scheduled", roundsA: null, roundsB: null },
          { name: "TBA", status: "scheduled", roundsA: null, roundsB: null },
        ],
      },
      {
        hltvMatchId: 2401244, stage: "Showmatch", startsAt: null,
        status: "scheduled", bestOf: 1, teamA: "Unknown Crew", teamB: "TBA",
        mapsWonA: null, mapsWonB: null, maps: [],
      },
    ],
  };

  assert.deepEqual(buildCitoMatchSyncRows(results, index), [
    {
      hltvMatchId: 2401207, stage: "Group A", bestOf: 1, mapName: "Mirage",
      teamAId: 1, teamBId: 2, teamALabel: null, teamBLabel: null,
      scoreA: 1, scoreB: 0, roundsA: 13, roundsB: 7, winnerTeamId: 1,
      status: "finished", scheduledAt: "16/12/2026 14:05",
    },
    {
      hltvMatchId: 2401243, stage: "Grand final", bestOf: 3, mapName: null,
      teamAId: 1, teamBId: null, teamALabel: null, teamBLabel: "A definir",
      scoreA: 0, scoreB: 0, roundsA: 0, roundsB: 0, winnerTeamId: null,
      status: "scheduled", scheduledAt: "19/12/2026 15:00",
    },
    {
      hltvMatchId: 2401244, stage: "Showmatch", bestOf: 1, mapName: null,
      teamAId: null, teamBId: null, teamALabel: "Unknown Crew", teamBLabel: "A definir",
      scoreA: 0, scoreB: 0, roundsA: 0, roundsB: 0, winnerTeamId: null,
      status: "scheduled", scheduledAt: "Data a confirmar",
    },
  ]);
  assert.deepEqual(buildCitoMatchSyncRows({ state: "unavailable" }, index), []);
});
