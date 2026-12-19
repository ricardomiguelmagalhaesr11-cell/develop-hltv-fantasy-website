import assert from "node:assert/strict";
import { test } from "node:test";
import {
  countKnives,
  buildBoosterRates,
  buildPowerPlayers,
  buildRoleRates,
  buildRoleResults,
  parseCitoMapsPayload,
} from "./match-stats";
import type { MatchDTO, MatchMapStatLineDTO, MatchStatLineDTO } from "./types";

function map(
  overrides: Partial<MatchMapStatLineDTO> = {},
): MatchMapStatLineDTO {
  return {
    id: 1,
    matchId: 10,
    mapNumber: 1,
    mapName: "Mirage",
    playerId: 1,
    teamId: 1,
    nickname: "Alpha",
    teamCode: "AAA",
    roundsPlayed: 24,
    kills: 20,
    deaths: 18,
    assists: 5,
    flashAssists: 0,
    damageAssists: 0,
    headshots: 10,
    kastRounds: 21,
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
    topOfScoreboard: true,
    bottomOfScoreboard: false,
    aimBot: true,
    ...overrides,
  };
}

function stat(overrides: Partial<MatchStatLineDTO> = {}): MatchStatLineDTO {
  return {
    id: 1,
    playerId: 1,
    teamId: 1,
    nickname: "Alpha",
    teamCode: "AAA",
    kills: 20,
    deaths: 12,
    assists: 4,
    flashAssists: 2,
    adr: 90,
    kast: 78,
    rating: 1.4,
    openingKills: 3,
    awpKills: 4,
    clutches: 1,
    multiKills: 3,
    roleMetrics: { roundsPlayed: 24, headshots: 13 },
    baseFantasyPoints: 0,
    ...overrides,
  };
}

const match: MatchDTO = {
  id: 10,
  tournamentId: 8,
  hltvMatchId: 2401207,
  stage: "Group A",
  bestOf: 1,
  mapName: "Mirage",
  teamAId: 1,
  teamBId: 2,
  teamALabel: null,
  teamBLabel: null,
  scoreA: 1,
  scoreB: 0,
  roundsA: 13,
  roundsB: 7,
  winnerTeamId: 1,
  status: "finished",
  scheduledAt: "16/12/2026 14:00",
  teamA: null,
  teamB: null,
};

test("Cito maps parser keeps valid player lines and derives rounds without inventing data", () => {
  const parsed = parseCitoMapsPayload([
    {
      mapNumber: 2,
      mapName: "Nuke",
      team1Score: 10,
      team2Score: 13,
      playerStats: [
        {
          playerName: "Beta",
          teamName: "Team B",
          kills: 17,
          deaths: 14,
          assists: 3,
          adr: 75.5,
          kast: 0.7,
          rating: 1.05,
          firstKills: 2,
          firstDeaths: 3,
        },
      ],
    },
    {
      mapNumber: 1,
      mapName: "Mirage",
      durationRounds: 20,
      playerStats: [
        {
          playerName: "Alpha",
          teamName: "Team A",
          kills: 20,
          deaths: 10,
          assists: 4,
          headshots: 11,
          adr: 90.5,
          kast: 80,
          rating: 1.4,
          firstKills: 3,
          firstDeaths: 2,
        },
        {
          playerName: "Gamma",
          teamName: "Team A",
          kills: 12,
          headshotPercent: 0.5,
        },
        { playerName: "Alpha", teamName: "Team A", kills: 99 },
        { playerName: "", teamName: "Team A", kills: 9 },
      ],
    },
    { mapNumber: 1, mapName: "Duplicate", playerStats: [] },
    {
      mapNumber: 3,
      mapName: "Empty",
      team1Score: 0,
      team2Score: 0,
      playerStats: [],
    },
  ]);

  assert.equal(parsed.length, 2);
  assert.deepEqual(
    parsed.map((entry) => [entry.mapNumber, entry.mapName, entry.roundsPlayed]),
    [
      [1, "Mirage", 20],
      [2, "Nuke", 23],
    ],
  );
  assert.equal(parsed[0].players.length, 2);
  assert.equal(parsed[0].players[0].kast, 0.8);
  assert.equal(parsed[0].players[1].headshots, 6);
  assert.equal(parsed[0].players[1].deaths, 0);
  assert.equal(parsed[1].players[0].kills, 17);
});

test("booster rates use only metrics supported by Cito and expose the sample size", () => {
  const history = [
    { match, stat: stat(), maps: [map()] },
    {
      match: { ...match, id: 11 },
      stat: stat(),
      maps: [map({ id: 2, mapNumber: 2, kills: 10, topOfScoreboard: false })],
    },
  ];
  const rates = buildBoosterRates(history);
  assert.deepEqual(rates.TOP_OF_SCOREBOARD, {
    supported: true,
    sample: 2,
    triggered: 1,
    pct: 50,
  });
  assert.deepEqual(rates.CARRY, {
    supported: true,
    sample: 2,
    triggered: 1,
    pct: 50,
  });
  assert.deepEqual(rates.HELLCASE, {
    supported: true,
    sample: 2,
    triggered: 2,
    pct: 100,
  });
  assert.deepEqual(rates.AVENGER, {
    supported: false,
    sample: 2,
    triggered: 0,
    pct: null,
  });
  assert.deepEqual(buildBoosterRates([]).TOP_OF_SCOREBOARD, {
    supported: true,
    sample: 0,
    triggered: 0,
    pct: null,
  });
});

test("role rates aggregate success and failure across the last matches", () => {
  const rates = buildRoleRates([
    { match, stat: stat(), maps: [map()] },
    { match: { ...match, id: 11 }, stat: stat({ rating: 0.9 }), maps: [map()] },
  ]);
  assert.equal(rates.Stathunter.sample, 2);
  assert.equal(rates.Stathunter.major, 1);
  assert.equal(rates.Stathunter.penalty, 1);
  assert.equal(rates.Stathunter.successPct, 50);
  assert.equal(rates.Defender.sample, 0);
  assert.equal(rates.Defender.successPct, null);
});

test("role results use the real stat fields and label missing metrics honestly", () => {
  const results = buildRoleResults(stat(), match);
  assert.deepEqual(results.Stathunter, {
    points: 5,
    tier: "major",
    reason: "1.40 Rating",
  });
  assert.equal(results["HS Machine"].points, 5);
  assert.equal(results.Leader.points, 5);
  assert.deepEqual(
    buildRoleResults(stat({ roleMetrics: { roundsPlayed: 24 } }), match)
      .Defender,
    { points: 0, tier: "none", reason: "Sem dados para avaliar a role" },
  );
});

test("power players combine historical booster and role rates", () => {
  const power = buildPowerPlayers(
    [{ playerId: 1, nickname: "Alpha", teamId: 1, teamCode: "AAA" }],
    new Map([[1, [{ match, stat: stat(), maps: [map()] }]]]),
  );
  assert.equal(power.length, 1);
  assert.equal(power[0].nickname, "Alpha");
  assert.equal(power[0].boosterRates.TOP_OF_SCOREBOARD.pct, 100);
  assert.equal(power[0].roleRates.Stathunter.successPct, 100);
});

test("Single map history uses known rounds and does not infer missing headshots", () => {
  const entry = { match, stat: stat({ roleMetrics: null }), maps: [] };
  const roles = buildRoleRates([entry]);
  assert.equal(roles["Main AWP"].minor, 1);
  assert.equal(roles["HS Machine"].sample, 0);
  const rates = buildBoosterRates([entry]);
  assert.equal(rates.CLUTCH.pct, null);
  assert.equal(rates.CARRY.pct, 100);
  assert.equal(rates.FLASH.pct, 0);
  assert.equal(rates.AIM_BOT.pct, null);
  assert.equal(
    buildBoosterRates([{ ...entry, match: { ...match, bestOf: 3 } }]).CARRY.pct,
    null,
  );
});

test("Clutch booster requires a 1v2 or harder, not just a 1v1", () => {
  const check = (wins: number[]) =>
    buildBoosterRates([
      {
        match,
        stat: stat({ roleMetrics: { duels: { wins } } }),
        maps: [map()],
      },
    ]).CLUTCH.pct;
  assert.equal(check([1, 0, 0, 0, 0]), 0);
  assert.equal(check([0, 1, 0, 0, 0]), 100);
  assert.equal(check([0, 0, 0, 1, 0]), 100);
});

test('Power View isolates the last five games and never assumes missing knife data is zero',()=>{
  const player={playerId:1,nickname:'A',teamCode:'AAA',teamId:1};
  const entries=Array.from({length:6},(_,i)=>({match:{...match,id:i},stat:stat(),maps:[map({kills:i===5?22:9,knifeKills:1})]}));
  const [first,second]=buildPowerPlayers([player,{...player,playerId:2}],new Map([[1,entries]]));
  assert.equal(first.boosterRates.CARRY.sample,5);
  assert.equal(first.boosterRates.CARRY.pct,0);
  assert.equal(first.knifeKills,5);
  assert.equal(second.boosterRates.CARRY.pct,null);
  assert.equal(second.knifeKills,null);
  assert.equal(countKnives([{match,stat:stat(),maps:[map()]}]),null);
});
