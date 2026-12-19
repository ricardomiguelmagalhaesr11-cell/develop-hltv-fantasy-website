import test from "node:test";
import assert from "node:assert/strict";
import { analyseRounds } from "./round-analysis";
import { parseCitoMapsPayload } from "./match-stats";
for (const enemies of [1, 2, 3, 4, 5])
  test(`1v${enemies} counted once at the moment the player is alone`, () => {
    const events: object[] = [];
    const playerStats = Array.from({ length: 10 }, (_, i) => ({
      playerId: `p${i}`,
      playerName: `Player ${i}`,
      teamName: i < 5 ? "A" : "B",
      kills: 0,
      deaths: 0,
    }));
    function frag(a: number, b: number) {
      playerStats[a].kills++;
      playerStats[b].deaths++;
      events.push({
        type: "kill",
        actor: { playerId: `p${a}` },
        target: { playerId: `p${b}` },
        tick: events.length,
        weapon: a===9?{name:"Karambit"}:"AWP",
        tradeKill: false,
        assister: null,
      });
    }
    for (let i = 5; i < 10 - enemies; i++) frag(0, i);
    for (let i = 0; i < 4; i++) frag(9, i);
    for (let i = 10 - enemies; i < 10; i++) frag(4, i);
    const map = parseCitoMapsPayload([
      { mapNumber: 1, mapName: "Nuke", durationRounds: 1, playerStats },
    ])[0];
    const round = { round: 1, winnerTeamName: "A", events };
    assert.equal(
      analyseRounds(map, { rounds: [{ ...round, eventsLocked: true }] }),
      false,
    );
    assert.equal(
      analyseRounds(map, { rounds: [{ ...round, events: events.slice(1) }] }),
      false,
    );
    assert.equal(map.players[4].extra.duels, undefined);
    assert.equal(analyseRounds(map, { rounds: [round] }), true);
    const x = map.players[4].extra;
    assert.equal(x.duels?.wins[enemies - 1], 1);
    assert.equal(x.clutchesWon, 1);
    assert.equal(x.awpKills, enemies);
    assert.equal(map.players[9].extra.knifeKills,4);
    assert.equal(x.knifeKills,0);
    assert.equal(map.players[9].extra.clutchesWon, 0);
  });
