import assert from "node:assert/strict";
import { test } from "node:test";
import { BOOSTER_POINTS, FANTASY_BOOSTERS, FANTASY_ROLES, getFantasyRole, usesLegacyFantasyRoles } from "./constants";
import { evaluateHltvRoleBonus, evaluateLegacyRoleBonus, type FantasyRoleMetrics, type StatLineInput } from "./scoring";
import {
  deriveMapPlacementFlags,
  evaluateBoosterForMatch,
  evaluateBoosterOnMap,
  getDraftTestClosesAt,
  getFantasyDraftClosesAt,
  isMatchLocked,
  parseMatchStart,
  planBoosterChange,
  teamLostLastFinishedMatch,
  type MapStatInput,
} from "./booster-triggers";

function mapStat(overrides: Partial<MapStatInput> = {}): MapStatInput {
  return {
    mapName: "Mirage",
    roundsPlayed: 24,
    kills: 0,
    deaths: 0,
    assists: 0,
    flashAssists: 0,
    damageAssists: 0,
    headshots: 0,
    kastRounds: 0,
    clutchesWon: 0,
    tradeKills: 0,
    tradedDeaths: 0,
    savedLostRounds: 0,
    knifeKills: 0,
    zeusKills: 0,
    shotgunKills: 0,
    smgKills: 0,
    grenadeKills: 0,
    quadRounds: 0,
    bestPistolRound: false,
    topOfScoreboard: false,
    bottomOfScoreboard: false,
    aimBot: false,
    ...overrides,
  };
}

test("the authentic list has 18 boosters and only Hellcase triggers on an empty map", () => {
  assert.equal(FANTASY_BOOSTERS.length, 18);
  assert.equal(BOOSTER_POINTS, 5);
  assert.deepEqual(
    FANTASY_BOOSTERS.filter((booster) => evaluateBoosterOnMap(booster.id, mapStat())).map((booster) => booster.id),
    ["HELLCASE"]
  );
});

test("every booster follows its exact threshold and tie-independent map rule", () => {
  const cases: Array<[string, Partial<MapStatInput>, Partial<MapStatInput>]> = [
    ["BEST_PISTOL_ROUND", { bestPistolRound: true }, {}],
    ["BOTTOM_OF_SCOREBOARD", { bottomOfScoreboard: true }, {}],
    ["CLUTCH", { clutchesWon: 1 }, { clutchesWon: 0 }],
    ["TOP_OF_SCOREBOARD", { topOfScoreboard: true }, {}],
    ["AVENGER", { tradeKills: 4 }, { tradeKills: 3 }],
    ["BAIT", { tradedDeaths: 4 }, { tradedDeaths: 3 }],
    ["RAMBO", { knifeKills: 1 }, {}],
    ["FLASH", { flashAssists: 4 }, { flashAssists: 3 }],
    ["MISTER_CONSISTENT", { roundsPlayed: 20, kastRounds: 17 }, { roundsPlayed: 20, kastRounds: 16 }],
    ["KOBE", { grenadeKills: 1 }, {}],
    ["SAVER", { savedLostRounds: 3 }, { savedLostRounds: 2 }],
    ["ASSIST", { damageAssists: 4 }, { damageAssists: 3 }],
    ["AIM_BOT", { aimBot: true }, {}],
    ["QUAD", { quadRounds: 1 }, {}],
    ["CARRY", { kills: 20 }, { kills: 19 }],
    ["CANNON_FODDER", { roundsPlayed: 20, deaths: 15 }, { roundsPlayed: 20, deaths: 14 }],
    ["FARMER", { smgKills: 3 }, { smgKills: 2 }],
    ["HELLCASE", {}, {}],
  ];
  assert.deepEqual(cases.map(([id]) => id).sort(), FANTASY_BOOSTERS.map(({ id }) => id).sort());
  for (const [id, passing, failing] of cases) {
    assert.equal(evaluateBoosterOnMap(id, mapStat(passing)), true, `${id} should trigger`);
    if (id !== "HELLCASE") {
      assert.equal(evaluateBoosterOnMap(id, mapStat(failing)), false, `${id} should not trigger`);
    }
  }
  assert.equal(evaluateBoosterOnMap("RAMBO", mapStat({ zeusKills: 1 })), true);
  assert.equal(evaluateBoosterOnMap("RAMBO", mapStat({ shotgunKills: 1 })), true);
  assert.equal(evaluateBoosterOnMap("MISTER_CONSISTENT", mapStat({ roundsPlayed: 0, kastRounds: 0 })), false);
  assert.equal(evaluateBoosterOnMap("CANNON_FODDER", mapStat({ roundsPlayed: 0, deaths: 0 })), false);
  assert.equal(evaluateBoosterOnMap("UNKNOWN", mapStat()), false);
});

test("placement flags rank within each team with ties, then aim bot across the map", () => {
  const players = [
    { playerId: 1, teamId: 10, kills: 10, assists: 2, deaths: 5, headshots: 6 },
    { playerId: 2, teamId: 10, kills: 10, assists: 3, deaths: 5, headshots: 5 },
    { playerId: 3, teamId: 10, kills: 9, assists: 9, deaths: 2, headshots: 0 },
    { playerId: 4, teamId: 20, kills: 5, assists: 0, deaths: 9, headshots: 3 },
    { playerId: 5, teamId: 20, kills: 5, assists: 0, deaths: 9, headshots: 3 },
    { playerId: 6, teamId: 20, kills: 0, assists: 0, deaths: 0, headshots: 0 },
  ];
  const flags = deriveMapPlacementFlags(players);
  assert.deepEqual(flags.filter((player) => player.topOfScoreboard).map((player) => player.playerId), [2, 4, 5]);
  assert.deepEqual(flags.filter((player) => player.bottomOfScoreboard).map((player) => player.playerId), [3, 6]);
  assert.deepEqual(flags.filter((player) => player.aimBot).map((player) => player.playerId), [1, 4, 5]);
});

test("a booster pays once when any map triggers and Hellcase only scores finished matches", () => {
  const missed = mapStat({ mapName: "Dust2" });
  const hit = mapStat({ mapName: "Inferno", clutchesWon: 2 });
  assert.deepEqual(evaluateBoosterForMatch("CLUTCH", [missed, hit]), {
    points: 5, triggered: true, triggerMaps: ["Inferno"],
  });
  assert.deepEqual(evaluateBoosterForMatch("CLUTCH", [missed]), {
    points: 0, triggered: false, triggerMaps: [],
  });
  assert.deepEqual(evaluateBoosterForMatch("HELLCASE", []), {
    points: 5, triggered: true, triggerMaps: [],
  });
  assert.deepEqual(evaluateBoosterForMatch("HELLCASE", [hit], { matchFinished: false }), {
    points: 0, triggered: false, triggerMaps: [],
  });
  assert.deepEqual(evaluateBoosterForMatch(null, [hit]), {
    points: 0, triggered: false, triggerMaps: [],
  });
});

test("match locks cover scheduled, live and finished games", () => {
  const now = Date.parse("2026-12-18T12:00:00Z");
  assert.equal(isMatchLocked({ status: "scheduled", scheduledAt: "2026-12-18T13:00:00Z" }, now), false);
  assert.equal(isMatchLocked({ status: "scheduled", scheduledAt: "2026-12-18T11:00:00Z" }, now), true);
  assert.equal(isMatchLocked({ status: "live", scheduledAt: "2026-12-18T13:00:00Z" }, now), true);
  assert.equal(isMatchLocked({ status: "finished", scheduledAt: "2026-12-18T13:00:00Z" }, now), true);
  assert.equal(isMatchLocked({ status: "scheduled", scheduledAt: "18/12/2026 13:00" }, now), false);
  assert.equal(isMatchLocked({ status: "scheduled", scheduledAt: "18/12/2026 11:00" }, now), true);
  assert.equal(isMatchLocked({ status: "scheduled", scheduledAt: "invalid" }, now), false);
});

test("Portuguese match dates are read day first and reject impossible dates", () => {
  assert.equal(parseMatchStart("04/05/2027 19:30"), Date.parse("2027-05-04T19:30:00Z"));
  assert.equal(parseMatchStart("31/04/2027 19:30"), NaN);
  assert.equal(parseMatchStart("01/05/2027 24:00"), NaN);
});

const upcomingTournament = { status: "upcoming", draftLocked: false, startDate: "2026-12-18" };

test("the draft closes at the earliest kickoff instead of midnight when matches are scheduled", () => {
  const cutoff = getFantasyDraftClosesAt(upcomingTournament, [
    { status: "scheduled", scheduledAt: "18/12/2026 21:00" },
    { status: "postponed", scheduledAt: "18/12/2026 12:00" },
    { status: "cancelled", scheduledAt: "18/12/2026 13:00" },
    { status: "scheduled", scheduledAt: null },
    { status: "scheduled", scheduledAt: "2026-12-18T19:00:00+01:00" },
  ]);

  assert.equal(cutoff, Date.parse("2026-12-18T18:00:00Z"));
});

test("a manual lock or a started tournament or match closes the draft immediately", () => {
  assert.equal(getFantasyDraftClosesAt({ ...upcomingTournament, draftLocked: true }, []), 0);
  for (const status of ["live", "finished"]) {
    assert.equal(getFantasyDraftClosesAt({ ...upcomingTournament, status }, []), 0);
    assert.equal(getFantasyDraftClosesAt(upcomingTournament, [{ status, scheduledAt: null }]), 0);
  }
});

test("the announced date is a fallback when no kickoff is known", () => {
  assert.equal(getFantasyDraftClosesAt(upcomingTournament, [
    { status: "scheduled", scheduledAt: "TBD" },
  ]), Date.parse(upcomingTournament.startDate));
  assert.equal(getFantasyDraftClosesAt({ ...upcomingTournament, startDate: "TBD" }, []), null);
});

test("the production test window closes exactly 15 minutes after activation and respects manual locks", () => {
  const startsAt = Date.parse("2026-12-18T19:00:00Z");
  const endsAt = startsAt + 15 * 60_000;
  const tournament = { hltvId: 9481, draftLocked: false };
  const testWindow = `9481:${startsAt}`;
  assert.equal(getDraftTestClosesAt(tournament, undefined, startsAt), null);
  assert.equal(getDraftTestClosesAt(tournament, `${testWindow}:extra`, startsAt), null);
  assert.equal(getDraftTestClosesAt(tournament, testWindow, startsAt - 1), null);
  assert.equal(getDraftTestClosesAt(tournament, testWindow, startsAt), endsAt);
  assert.equal(getDraftTestClosesAt(tournament, testWindow, endsAt - 1), endsAt);
  assert.equal(getDraftTestClosesAt(tournament, testWindow, endsAt), null);
  assert.equal(getDraftTestClosesAt({ ...tournament, hltvId: 9500 }, testWindow, startsAt), null);
  assert.equal(getDraftTestClosesAt({ ...tournament, draftLocked: true }, testWindow, startsAt), null);
});

test("booster confirmation rejects reuse across players and matches and keeps locked history", () => {
  const now = Date.parse("2026-12-18T12:00:00Z");
  const future = { id: 4, status: "scheduled", scheduledAt: "2026-12-18T13:00:00Z" };
  const assigned = [
    { boosterId: "CARRY", playerId: 1, matchId: 2, locked: true },
    { boosterId: "QUAD", playerId: 3, matchId: 4, locked: false },
  ];

  assert.equal(planBoosterChange(assigned, future, 1, "CARRY", now), null);
  assert.equal(planBoosterChange(assigned, future, 2, "QUAD", now), null);
  assert.equal(planBoosterChange(assigned, future, 3, "QUAD", now), null);
  assert.equal(planBoosterChange(assigned, { ...future, id: 2 }, 1, null, now), null);
  assert.equal(planBoosterChange(assigned, future, 3, "ASSIST", Date.parse(future.scheduledAt)), null);
  assert.deepEqual(planBoosterChange(assigned, future, 3, "ASSIST", now), [
    { boosterId: "CARRY", playerId: 1, matchId: 2 },
    { boosterId: "ASSIST", playerId: 3, matchId: 4 },
  ]);
  assert.deepEqual(planBoosterChange(assigned, future, 3, null, now), [
    { boosterId: "CARRY", playerId: 1, matchId: 2 },
  ]);
});

const roleStat: StatLineInput = {
  kills: 20, deaths: 12, assists: 3, flashAssists: 1, adr: 80, kast: 70, rating: 1.2,
  openingKills: 3, awpKills: 7, clutches: 0, multiKills: 4,
};
const wonMatch = { won: true, bestOf: 3, scoreA: 2, scoreB: 0, roundsA: 26, roundsB: 16 };

function rolePoints(role: string, stats: Partial<StatLineInput> = {}, metrics: FantasyRoleMetrics = {}) {
  return evaluateHltvRoleBonus(role, { ...roleStat, ...stats }, { roundsPlayed: 20, ...metrics }, wonMatch).points;
}

test("only the 12 named HLTV roles can be selected, while the ongoing event keeps its original scoring", () => {
  const labels = ["HS Machine", "Main AWP", "Support", "Entry Fragger", "Leader", "Multi Fragger", "Eco Friendly", "Attacker", "Noob", "Defender", "Stathunter", "Camper"];
  assert.deepEqual(FANTASY_ROLES.map((role) => role.label).sort(), labels.sort());
  assert.equal(new Set(FANTASY_ROLES.map((role) => role.hltvId)).size, 12);
  for (const label of labels) assert.equal(getFantasyRole(label)?.label, label);
  for (const retired of ["Fragger", "Clutch", "IGL", "Lurker", "Site Anchor"]) assert.equal(getFantasyRole(retired), undefined);
  assert.equal(usesLegacyFantasyRoles(9500), false);
  assert.equal(usesLegacyFantasyRoles(9481), true);
  assert.equal(evaluateLegacyRoleBonus("Fragger", { ...roleStat, adr: 90 }, true).points, 5);
  assert.equal(evaluateLegacyRoleBonus("Main AWP", { ...roleStat, awpKills: 0 }, true).points, 0);
});

test("HLTV role thresholds distinguish max, small and failure for the numeric roles", () => {
  const cases: Array<[string, Array<[Partial<StatLineInput>, FantasyRoleMetrics]>]> = [
    ["Main AWP", [[{ awpKills: 8 }, {}], [{ awpKills: 7 }, {}], [{ awpKills: 3 }, {}]]],
    ["Support", [[{}, { supportRounds: 6 }], [{}, { supportRounds: 5 }], [{}, { supportRounds: 3 }]]],
    ["Attacker", [[{}, { tRating: 1.31 }], [{}, { tRating: 1.30 }], [{}, { tRating: 0.89 }]]],
    ["Stathunter", [[{ rating: 1.31 }, {}], [{ rating: 1.30 }, {}], [{ rating: 0.99 }, {}]]],
    ["Entry Fragger", [[{ openingKills: 4 }, {}], [{ openingKills: 3 }, {}], [{ openingKills: 1 }, {}]]],
    ["Camper", [[{ deaths: 10 }, {}], [{ deaths: 11 }, {}], [{ deaths: 14 }, {}]]],
    ["Defender", [[{}, { ctRating: 1.36 }], [{}, { ctRating: 1.35 }], [{}, { ctRating: 0.99 }]]],
    ["HS Machine", [[{}, { headshots: 13 }], [{}, { headshots: 12 }], [{}, { headshots: 9 }]]],
    ["Noob", [[{ rating: 0.84 }, {}], [{ rating: 0.85 }, {}], [{ rating: 1.13 }, {}]]],
    ["Multi Fragger", [[{ multiKills: 5 }, {}], [{ multiKills: 4 }, {}], [{ multiKills: 2 }, {}]]],
    ["Eco Friendly", [[{}, { smgKills: 1, shotgunKills: 1 }], [{}, { smgKills: 0, shotgunKills: 1 }], [{}, { smgKills: 0, shotgunKills: 0 }]]],
  ];
  for (const [role, tiers] of cases) {
    assert.deepEqual(tiers.map(([stats, metrics]) => rolePoints(role, stats, metrics)), [5, 2, -2], role);
  }
});

test("Leader distinguishes sweeps, regulation, overtime and defeat; missing data is not a failure", () => {
  const evaluateLeader = (overrides: Partial<typeof wonMatch>) =>
    evaluateHltvRoleBonus("Leader", roleStat, null, { ...wonMatch, ...overrides }).points;
  assert.equal(evaluateLeader({}), 5);
  assert.equal(evaluateLeader({ scoreB: 1 }), 2);
  assert.equal(evaluateLeader({ bestOf: 5, scoreA: 3, scoreB: 0 }), 5);
  assert.equal(evaluateLeader({ bestOf: 1, scoreA: 13, scoreB: 9, roundsA: 13, roundsB: 9 }), 5);
  assert.equal(evaluateLeader({ bestOf: 1, scoreA: 16, scoreB: 14, roundsA: 16, roundsB: 14 }), 2);
  assert.equal(evaluateLeader({ won: false }), -2);
  assert.equal(rolePoints("Support"), 0);
  assert.equal(evaluateHltvRoleBonus("Main AWP", roleStat, null, wonMatch).tier, "none");
});

test("a team is eliminated only when its latest finished match was a loss", () => {
  const match = (overrides: Partial<Parameters<typeof teamLostLastFinishedMatch>[0][number]> = {}) => ({
    id: 1, teamAId: 10, teamBId: 20, scoreA: 0, scoreB: 1, winnerTeamId: 20,
    status: "finished", scheduledAt: "16/12/2026 12:00", ...overrides,
  });
  const olderWin = match({ id: 1, teamAId: 20, teamBId: 10, scoreA: 0, scoreB: 1, winnerTeamId: 10 });
  const latestLoss = match({ id: 2, scheduledAt: "17/12/2026 12:00" });

  assert.equal(teamLostLastFinishedMatch([olderWin, latestLoss], 10), true);
  assert.equal(teamLostLastFinishedMatch([latestLoss, match({ id: 3, scoreA: 1, scoreB: 0, winnerTeamId: 10, scheduledAt: "18/12/2026 12:00" })], 10), false);
  assert.equal(teamLostLastFinishedMatch([latestLoss], 20), false);
  assert.equal(teamLostLastFinishedMatch([match({ winnerTeamId: null, scoreA: 10, scoreB: 13 })], 10), true);
  assert.equal(teamLostLastFinishedMatch([match({ winnerTeamId: null, scoreA: 13, scoreB: 10 })], 10), false);
  assert.equal(teamLostLastFinishedMatch([match({ winnerTeamId: null, scoreA: 10, scoreB: 10 })], 10), false);
  assert.equal(teamLostLastFinishedMatch([match({ status: "scheduled", winnerTeamId: null, scoreA: 0, scoreB: 0 })], 10), false);
});
