import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  DEFAULT_PRICING_CONFIG,
  fantasyBoosterAssignments,
  fantasyRosterPlayers,
  fantasyRosters,
  leagueMembers,
  matches,
  matchMapPlayerStats,
  matchPlayerStats,
  players,
  teams,
  tournaments,
  users,
  type PricingConfig,
} from "@/db/schema";
import { ensureFantasyBoosterSchema } from "@/db/ensure-booster-schema";
import { FANTASY_BOOSTERS, MAIN_TOURNAMENT_HLTV_ID, usesLegacyFantasyRoles } from "./constants";
import {
  buildCitoMatchSyncRows,
  buildCitoTeamIndex,
  buildGroupStandings,
  buildMatchScoreboard,
  getCitoRomanImperiumResults,
  type CitoMatchSyncRow,
  type CitoResults,
} from "./cito-roman-imperium";
import { evaluateBoosterForMatch, getDraftTestClosesAt, getFantasyDraftClosesAt, isMatchLocked, type MapStatInput } from "./booster-triggers";
import { calculateTournamentPrices } from "./pricing";
import {
  calculateMatchBasePoints,
  evaluateHltvRoleBonus,
  evaluateLegacyRoleBonus,
} from "./scoring";

function scoreRole(
  eventHltvId: number,
  role: string,
  stat: typeof matchPlayerStats.$inferSelect,
  match: typeof matches.$inferSelect,
  won: boolean
) {
  return usesLegacyFantasyRoles(eventHltvId)
    ? evaluateLegacyRoleBonus(role, stat, won)
    : evaluateHltvRoleBonus(role, stat, stat.roleMetrics, {
        ...match,
        won: match.winnerTeamId || match.scoreA !== match.scoreB ? won : null,
      });
}

function mapStatKey(matchId: number, playerId: number) {
  return `${matchId}:${playerId}`;
}

function toMapStatInput(row: typeof matchMapPlayerStats.$inferSelect): MapStatInput {
  return {
    mapName: row.mapName,
    roundsPlayed: row.roundsPlayed,
    kills: row.kills,
    deaths: row.deaths,
    assists: row.assists,
    flashAssists: row.flashAssists,
    damageAssists: row.damageAssists,
    headshots: row.headshots,
    kastRounds: row.kastRounds,
    clutchesWon: row.clutchesWon,
    tradeKills: row.tradeKills,
    tradedDeaths: row.tradedDeaths,
    savedLostRounds: row.savedLostRounds,
    knifeKills: row.knifeKills,
    zeusKills: row.zeusKills,
    shotgunKills: row.shotgunKills,
    smgKills: row.smgKills,
    grenadeKills: row.grenadeKills,
    quadRounds: row.quadRounds,
    bestPistolRound: row.bestPistolRound,
    topOfScoreboard: row.topOfScoreboard,
    bottomOfScoreboard: row.bottomOfScoreboard,
    aimBot: row.aimBot,
  };
}

function groupMapsByMatchPlayer(
  rows: Array<typeof matchMapPlayerStats.$inferSelect>
) {
  const grouped = new Map<string, MapStatInput[]>();
  for (const row of rows) {
    const key = mapStatKey(row.matchId, row.playerId);
    const list = grouped.get(key) ?? [];
    list.push(toMapStatInput(row));
    grouped.set(key, list);
  }
  return grouped;
}


export async function getMainTournament() {
  const rows = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.hltvId, MAIN_TOURNAMENT_HLTV_ID))
    .limit(1);

  if (rows[0]) return rows[0];

  const fallback = await db.select().from(tournaments).limit(1);
  return fallback[0] ?? null;
}

export async function recalculateTournamentPrices(
  tournamentId: number,
  configOverride?: Partial<PricingConfig>
) {
  const [tournament] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);

  if (!tournament) return [];

  const nextConfig: PricingConfig = {
    ...DEFAULT_PRICING_CONFIG,
    ...(tournament.pricingConfig ?? {}),
    ...configOverride,
  };

  if (configOverride) {
    await db
      .update(tournaments)
      .set({ pricingConfig: nextConfig, updatedAt: new Date() })
      .where(eq(tournaments.id, tournamentId));
  }

  const allTeams = await db
    .select()
    .from(teams)
    .where(eq(teams.tournamentId, tournamentId));
  const teamById = new Map(allTeams.map((t) => [t.id, t]));

  const allPlayers = await db
    .select()
    .from(players)
    .where(eq(players.tournamentId, tournamentId));

  const inputs = allPlayers.map((p) => {
    const t = teamById.get(p.teamId);
    return {
      id: p.id,
      nickname: p.nickname,
      teamId: p.teamId,
      teamCode: t?.code ?? "TBD",
      teamName: t?.name ?? "TBD",
      groupName: t?.groupName ?? "Group A",
      hltvRank: t?.hltvRank ?? null,
      vrsRank: t?.vrsRank ?? null,
      primaryRole: p.primaryRole,
      rating: p.rating,
      adr: p.adr,
      kast: p.kast,
      priceOverride: p.priceOverride,
      isTba: p.isTba,
    };
  });

  const priced = calculateTournamentPrices(inputs, nextConfig);

  for (const r of priced) {
    await db
      .update(players)
      .set({
        basePrice: r.basePrice,
        price: r.price,
        expectedPoints: r.expectedPoints,
        priceBreakdown: r.breakdown,
      })
      .where(eq(players.id, r.id));
  }

  return priced;
}

/**
 * Recomputes:
 * 1. Group A / B team standings (W, L, RD, PTS)
 * 2. match_player_stats.baseFantasyPoints for all finished matches
 * 3. players.fantasyPointsTotal
 * 4. fantasy_rosters.totalPoints & lastDelta (including Roles, Captain +25%, and Boosters)
 */
export async function recalculateStandingsAndScores(tournamentId: number) {
  await ensureFantasyBoosterSchema();
  const [event] = await db.select({ hltvId: tournaments.hltvId })
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);
  if (!event) return;

  const allTeams = await db
    .select()
    .from(teams)
    .where(eq(teams.tournamentId, tournamentId));
  const teamById = new Map(allTeams.map((t) => [t.id, t]));

  const standings = new Map<
    number,
    { wins: number; losses: number; roundDiff: number; points: number }
  >();
  for (const t of allTeams) {
    standings.set(t.id, { wins: 0, losses: 0, roundDiff: 0, points: 0 });
  }

  const finishedMatches = await db
    .select()
    .from(matches)
    .where(
      and(eq(matches.tournamentId, tournamentId), eq(matches.status, "finished"))
    )
    .orderBy(asc(matches.id));

  const finishedMatchIds = finishedMatches.map((m) => m.id);
  const allStats =
    finishedMatchIds.length > 0
      ? await db
          .select()
          .from(matchPlayerStats)
          .where(inArray(matchPlayerStats.matchId, finishedMatchIds))
      : [];

  const allMapStats =
    finishedMatchIds.length > 0
      ? await db
          .select()
          .from(matchMapPlayerStats)
          .where(inArray(matchMapPlayerStats.matchId, finishedMatchIds))
          .orderBy(asc(matchMapPlayerStats.mapNumber))
      : [];
  const mapsByMatchPlayer = groupMapsByMatchPlayer(allMapStats);

  const statsByMatch = new Map<number, typeof allStats>();
  for (const s of allStats) {
    const arr = statsByMatch.get(s.matchId) ?? [];
    arr.push(s);
    statsByMatch.set(s.matchId, arr);
  }

  const playerTotals = new Map<number, number>();
  const matchById = new Map(finishedMatches.map((m) => [m.id, m]));
  const latestMatchId = finishedMatches[finishedMatches.length - 1]?.id ?? null;

  for (const m of finishedMatches) {
    const isGroup = m.stage === "Group A" || m.stage === "Group B";
    if (isGroup && m.teamAId && m.teamBId) {
      const stA = standings.get(m.teamAId);
      const stB = standings.get(m.teamBId);
      const rA = m.roundsA || m.scoreA;
      const rB = m.roundsB || m.scoreB;
      if (stA && stB) {
        stA.roundDiff += rA - rB;
        stB.roundDiff += rB - rA;
        if (m.winnerTeamId === m.teamAId || m.scoreA > m.scoreB) {
          stA.wins += 1;
          stA.points += 3;
          stB.losses += 1;
        } else if (m.winnerTeamId === m.teamBId || m.scoreB > m.scoreA) {
          stB.wins += 1;
          stB.points += 3;
          stA.losses += 1;
        }
      }
    }

    const mStats = statsByMatch.get(m.id) ?? [];
    const teamA = m.teamAId ? teamById.get(m.teamAId) : undefined;
    const teamB = m.teamBId ? teamById.get(m.teamBId) : undefined;
    const rankA = teamA?.hltvRank ?? 320;
    const rankB = teamB?.hltvRank ?? 320;

    for (const s of mStats) {
      const won =
        m.winnerTeamId === s.teamId ||
        (s.teamId === m.teamAId && m.scoreA > m.scoreB) ||
        (s.teamId === m.teamBId && m.scoreB > m.scoreA);
      const isSweep =
        m.bestOf >= 3 && (m.scoreA === 0 || m.scoreB === 0);
      const isUnderdogWin =
        won &&
        ((s.teamId === m.teamAId && rankA > rankB + 15) ||
          (s.teamId === m.teamBId && rankB > rankA + 15));

      const detail = calculateMatchBasePoints(s, {
        bestOf: m.bestOf,
        won,
        isSweep,
        isUnderdogWin,
      });

      if (s.baseFantasyPoints !== detail.total) {
        await db
          .update(matchPlayerStats)
          .set({ baseFantasyPoints: detail.total })
          .where(eq(matchPlayerStats.id, s.id));
        s.baseFantasyPoints = detail.total;
      }

      playerTotals.set(
        s.playerId,
        (playerTotals.get(s.playerId) ?? 0) + detail.total
      );
    }
  }

  // Persist standings
  for (const [teamId, st] of standings.entries()) {
    await db
      .update(teams)
      .set({
        wins: st.wins,
        losses: st.losses,
        roundDiff: st.roundDiff,
        points: st.points,
      })
      .where(eq(teams.id, teamId));
  }

  // Persist player totals
  const allPlayers = await db
    .select({ id: players.id })
    .from(players)
    .where(eq(players.tournamentId, tournamentId));
  for (const p of allPlayers) {
    await db
      .update(players)
      .set({ fantasyPointsTotal: playerTotals.get(p.id) ?? 0 })
      .where(eq(players.id, p.id));
  }

  // Index stats by playerId
  const statsByPlayer = new Map<number, typeof allStats>();
  for (const s of allStats) {
    const arr = statsByPlayer.get(s.playerId) ?? [];
    arr.push(s);
    statsByPlayer.set(s.playerId, arr);
  }

  // Recompute all fantasy rosters
  const rosters = await db
    .select()
    .from(fantasyRosters)
    .where(eq(fantasyRosters.tournamentId, tournamentId));

  const rosterIds = rosters.map((r) => r.id);
  const allRosterPlayers =
    rosterIds.length > 0
      ? await db
          .select()
          .from(fantasyRosterPlayers)
          .where(inArray(fantasyRosterPlayers.rosterId, rosterIds))
      : [];

  const rpByRoster = new Map<number, typeof allRosterPlayers>();
  for (const rp of allRosterPlayers) {
    const arr = rpByRoster.get(rp.rosterId) ?? [];
    arr.push(rp);
    rpByRoster.set(rp.rosterId, arr);
  }

  const allAssignments =
    rosterIds.length > 0
      ? await db
          .select()
          .from(fantasyBoosterAssignments)
          .where(inArray(fantasyBoosterAssignments.rosterId, rosterIds))
      : [];
  const assignmentsByRoster = new Map<number, typeof allAssignments>();
  for (const assignment of allAssignments) {
    const arr = assignmentsByRoster.get(assignment.rosterId) ?? [];
    arr.push(assignment);
    assignmentsByRoster.set(assignment.rosterId, arr);
  }

  for (const r of rosters) {
    const slots = rpByRoster.get(r.id) ?? [];
    const rosterAssignments = assignmentsByRoster.get(r.id) ?? [];
    const assignmentByPlayerMatch = new Map<string, string>();
    for (const assignment of rosterAssignments) {
      assignmentByPlayerMatch.set(
        `${assignment.playerId}:${assignment.matchId}`,
        assignment.boosterId
      );
    }
    let totalPoints = 0;
    let lastDelta = 0;

    for (const slot of slots) {
      const pStats = statsByPlayer.get(slot.playerId) ?? [];
      const isCaptain = r.captainPlayerId === slot.playerId;

      for (const s of pStats) {
        const m = matchById.get(s.matchId);
        if (!m) continue;
        const teamA = m.teamAId ? teamById.get(m.teamAId) : undefined;
        const teamB = m.teamBId ? teamById.get(m.teamBId) : undefined;
        const rankA = teamA?.hltvRank ?? 320;
        const rankB = teamB?.hltvRank ?? 320;
        const won =
          m.winnerTeamId === s.teamId ||
          (s.teamId === m.teamAId && m.scoreA > m.scoreB) ||
          (s.teamId === m.teamBId && m.scoreB > m.scoreA);
        const isSweep = m.bestOf >= 3 && (m.scoreA === 0 || m.scoreB === 0);
        const isUnderdogWin =
          won &&
          ((s.teamId === m.teamAId && rankA > rankB + 15) ||
            (s.teamId === m.teamBId && rankB > rankA + 15));

        const baseDetail = calculateMatchBasePoints(s, {
          bestOf: m.bestOf,
          won,
          isSweep,
          isUnderdogWin,
        });
        const roleRes = scoreRole(event.hltvId, slot.assignedRole, s, m, won);
        const boosterId =
          assignmentByPlayerMatch.get(`${slot.playerId}:${m.id}`) ?? null;
        const booster = evaluateBoosterForMatch(
          boosterId,
          mapsByMatchPlayer.get(mapStatKey(m.id, slot.playerId)) ?? [],
          { matchFinished: true }
        );

        let matchTotal = baseDetail.total + roleRes.points + booster.points;
        if (isCaptain && matchTotal > 0) {
          matchTotal += Math.round(matchTotal * 0.25);
        }

        totalPoints += matchTotal;
        if (m.id === latestMatchId) {
          lastDelta += matchTotal;
        }
      }
    }

    await db
      .update(fantasyRosters)
      .set({ totalPoints, lastDelta })
      .where(eq(fantasyRosters.id, r.id));
  }
}

export async function getLeaderboardData(
  tournamentId: number,
  leagueId?: number
) {
  let allowedUserIds: number[] | null = null;
  if (leagueId) {
    const members = await db
      .select({ userId: leagueMembers.userId })
      .from(leagueMembers)
      .where(eq(leagueMembers.leagueId, leagueId));
    allowedUserIds = members.map((m) => m.userId);
    if (allowedUserIds.length === 0) return [];
  }

  const rows = await db
    .select({
      rosterId: fantasyRosters.id,
      rosterName: fantasyRosters.name,
      userId: fantasyRosters.userId,
      username: users.username,
      country: users.country,
      totalSpent: fantasyRosters.totalSpent,
      totalPoints: fantasyRosters.totalPoints,
      lastDelta: fantasyRosters.lastDelta,
      captainPlayerId: fantasyRosters.captainPlayerId,
      isComplete: fantasyRosters.isComplete,
      updatedAt: fantasyRosters.updatedAt,
    })
    .from(fantasyRosters)
    .innerJoin(users, eq(fantasyRosters.userId, users.id))
    .where(
      allowedUserIds
        ? and(
            eq(fantasyRosters.tournamentId, tournamentId),
            inArray(fantasyRosters.userId, allowedUserIds)
          )
        : eq(fantasyRosters.tournamentId, tournamentId)
    )
    .orderBy(desc(fantasyRosters.totalPoints), asc(fantasyRosters.totalSpent), asc(fantasyRosters.id));

  const rosterIds = rows.map((r) => r.rosterId);
  const slotRows =
    rosterIds.length > 0
      ? await db
          .select({
            rosterId: fantasyRosterPlayers.rosterId,
            playerId: fantasyRosterPlayers.playerId,
            assignedRole: fantasyRosterPlayers.assignedRole,
            slotIndex: fantasyRosterPlayers.slotIndex,
            nickname: players.nickname,
            country: players.country,
            teamCode: teams.code,
            teamColor: teams.primaryColor,
            fantasyPointsTotal: players.fantasyPointsTotal,
          })
          .from(fantasyRosterPlayers)
          .innerJoin(players, eq(fantasyRosterPlayers.playerId, players.id))
          .innerJoin(teams, eq(players.teamId, teams.id))
          .where(inArray(fantasyRosterPlayers.rosterId, rosterIds))
          .orderBy(asc(fantasyRosterPlayers.slotIndex))
      : [];

  const slotsByRoster = new Map<number, typeof slotRows>();
  for (const s of slotRows) {
    const arr = slotsByRoster.get(s.rosterId) ?? [];
    arr.push(s);
    slotsByRoster.set(s.rosterId, arr);
  }

  return rows.map((r, idx) => ({
    rank: idx + 1,
    ...r,
    players: slotsByRoster.get(r.rosterId) ?? [],
  }));
}

export async function getRosterBreakdown(rosterId: number) {
  await ensureFantasyBoosterSchema();
  const [row] = await db
    .select({
      id: fantasyRosters.id,
      tournamentId: fantasyRosters.tournamentId,
      eventHltvId: tournaments.hltvId,
      userId: fantasyRosters.userId,
      username: users.username,
      country: users.country,
      name: fantasyRosters.name,
      totalSpent: fantasyRosters.totalSpent,
      totalPoints: fantasyRosters.totalPoints,
      lastDelta: fantasyRosters.lastDelta,
      captainPlayerId: fantasyRosters.captainPlayerId,
      isComplete: fantasyRosters.isComplete,
      updatedAt: fantasyRosters.updatedAt,
    })
    .from(fantasyRosters)
    .innerJoin(users, eq(fantasyRosters.userId, users.id))
    .innerJoin(tournaments, eq(fantasyRosters.tournamentId, tournaments.id))
    .where(eq(fantasyRosters.id, rosterId))
    .limit(1);

  if (!row) return null;
  const { eventHltvId, ...roster } = row;

  const slots = await db
    .select({
      slotIndex: fantasyRosterPlayers.slotIndex,
      assignedRole: fantasyRosterPlayers.assignedRole,
      purchasePrice: fantasyRosterPlayers.purchasePrice,
      playerId: players.id,
      nickname: players.nickname,
      country: players.country,
      primaryRole: players.primaryRole,
      rating: players.rating,
      price: players.price,
      teamId: teams.id,
      teamCode: teams.code,
      teamName: teams.name,
      teamColor: teams.primaryColor,
    })
    .from(fantasyRosterPlayers)
    .innerJoin(players, eq(fantasyRosterPlayers.playerId, players.id))
    .innerJoin(teams, eq(players.teamId, teams.id))
    .where(eq(fantasyRosterPlayers.rosterId, roster.id))
    .orderBy(asc(fantasyRosterPlayers.slotIndex));

  const allTeams = await db
    .select()
    .from(teams)
    .where(eq(teams.tournamentId, roster.tournamentId));
  const teamById = new Map(allTeams.map((t) => [t.id, t]));

  const playerIds = slots.map((s) => s.playerId);
  const statRows =
    playerIds.length > 0
      ? await db
          .select({
            stat: matchPlayerStats,
            match: matches,
          })
          .from(matchPlayerStats)
          .innerJoin(matches, eq(matchPlayerStats.matchId, matches.id))
          .where(
            and(
              inArray(matchPlayerStats.playerId, playerIds),
              eq(matches.status, "finished")
            )
          )
          .orderBy(asc(matches.id))
      : [];

  const assignmentRows =
    playerIds.length > 0
      ? await db
          .select({
            id: fantasyBoosterAssignments.id,
            boosterId: fantasyBoosterAssignments.boosterId,
            playerId: fantasyBoosterAssignments.playerId,
            matchId: fantasyBoosterAssignments.matchId,
            playerTeamId: players.teamId,
            matchStage: matches.stage,
            matchStatus: matches.status,
            matchTeamAId: matches.teamAId,
            matchTeamBId: matches.teamBId,
            scheduledAt: matches.scheduledAt,
          })
          .from(fantasyBoosterAssignments)
          .innerJoin(players, eq(fantasyBoosterAssignments.playerId, players.id))
          .innerJoin(matches, eq(fantasyBoosterAssignments.matchId, matches.id))
          .where(
            and(
              eq(fantasyBoosterAssignments.rosterId, roster.id),
              inArray(fantasyBoosterAssignments.playerId, playerIds)
            )
          )
          .orderBy(asc(fantasyBoosterAssignments.id))
      : [];

  const assignmentMatchIds = [...new Set(assignmentRows.map((a) => a.matchId))];
  const mapRows =
    assignmentMatchIds.length > 0 && playerIds.length > 0
      ? await db
          .select()
          .from(matchMapPlayerStats)
          .where(
            and(
              inArray(matchMapPlayerStats.matchId, assignmentMatchIds),
              inArray(matchMapPlayerStats.playerId, playerIds)
            )
          )
          .orderBy(asc(matchMapPlayerStats.mapNumber))
      : [];
  const mapsByMatchPlayer = groupMapsByMatchPlayer(mapRows);
  const boosterById = new Map(FANTASY_BOOSTERS.map((b) => [b.id, b]));
  const assignmentByPlayerMatch = new Map<string, string>();
  for (const assignment of assignmentRows) {
    assignmentByPlayerMatch.set(
      `${assignment.playerId}:${assignment.matchId}`,
      assignment.boosterId
    );
  }

  const now = Date.now();
  const boosterAssignments = assignmentRows.map((assignment) => {
    const maps =
      mapsByMatchPlayer.get(mapStatKey(assignment.matchId, assignment.playerId)) ?? [];
    const finished = assignment.matchStatus === "finished";
    const evaluation = finished
      ? evaluateBoosterForMatch(assignment.boosterId, maps, { matchFinished: true })
      : { points: 0, triggered: false, triggerMaps: [] };
    let status: "pending" | "in_progress" | "triggered" | "failed" = "pending";
    if (finished) status = evaluation.triggered ? "triggered" : "failed";
    else if (assignment.matchStatus === "live") status = "in_progress";

    const opponentId =
      assignment.matchTeamAId === assignment.playerTeamId
        ? assignment.matchTeamBId
        : assignment.matchTeamAId;

    return {
      id: assignment.id,
      boosterId: assignment.boosterId,
      playerId: assignment.playerId,
      matchId: assignment.matchId,
      playerNickname:
        slots.find((slot) => slot.playerId === assignment.playerId)?.nickname ?? "Jogador",
      matchStage: assignment.matchStage,
      matchStatus: assignment.matchStatus,
      opponentCode: opponentId ? teamById.get(opponentId)?.code ?? "TBD" : "TBD",
      scheduledAt: assignment.scheduledAt,
      status,
      points: evaluation.points,
      triggerMaps: evaluation.triggerMaps,
      locked: isMatchLocked(
        { status: assignment.matchStatus, scheduledAt: assignment.scheduledAt },
        now
      ),
    };
  });

  const detailedSlots = slots.map((slot) => {
    const pStats = statRows.filter((r) => r.stat.playerId === slot.playerId);
    const isCaptain = roster.captainPlayerId === slot.playerId;

    let subtotal = 0;
    const matchLogs = pStats.map(({ stat, match }) => {
      const oppId = match.teamAId === stat.teamId ? match.teamBId : match.teamAId;
      const opp = oppId ? teamById.get(oppId) : undefined;
      const self = teamById.get(stat.teamId);
      const won =
        match.winnerTeamId === stat.teamId ||
        (stat.teamId === match.teamAId && match.scoreA > match.scoreB) ||
        (stat.teamId === match.teamBId && match.scoreB > match.scoreA);
      const isSweep =
        match.bestOf >= 3 && (match.scoreA === 0 || match.scoreB === 0);
      const isUnderdogWin =
        won && (self?.hltvRank ?? 320) > (opp?.hltvRank ?? 320) + 15;

      const base = calculateMatchBasePoints(stat, {
        bestOf: match.bestOf,
        won,
        isSweep,
        isUnderdogWin,
      });
      const role = scoreRole(eventHltvId, slot.assignedRole, stat, match, won);
      const boosterId =
        assignmentByPlayerMatch.get(`${slot.playerId}:${match.id}`) ?? null;
      const boosterEvaluation = boosterId
        ? evaluateBoosterForMatch(
            boosterId,
            mapsByMatchPlayer.get(mapStatKey(match.id, slot.playerId)) ?? [],
            { matchFinished: true }
          )
        : { points: 0, triggered: false, triggerMaps: [] };
      const boosterDef = boosterId ? boosterById.get(boosterId) : null;

      const preCap = base.total + role.points + boosterEvaluation.points;
      const captainBonus = isCaptain && preCap > 0 ? Math.round(preCap * 0.25) : 0;
      const finalPts = preCap + captainBonus;
      subtotal += finalPts;

      return {
        matchId: match.id,
        stage: match.stage,
        mapName: match.mapName,
        opponentCode: opp?.code ?? "TBD",
        won,
        scoreText:
          stat.teamId === match.teamAId
            ? `${match.scoreA}-${match.scoreB}`
            : `${match.scoreB}-${match.scoreA}`,
        kills: stat.kills,
        deaths: stat.deaths,
        assists: stat.assists,
        adr: stat.adr,
        rating: stat.rating,
        basePts: base.total,
        rolePts: role.points,
        roleTier: role.tier,
        roleReason: role.reason,
        boosterId,
        boosterLabel: boosterId ? boosterDef?.label ?? boosterId : null,
        boosterTriggered: boosterId ? boosterEvaluation.triggered : null,
        boosterTriggerMaps: boosterEvaluation.triggerMaps,
        boosterPts: boosterEvaluation.points,
        captainBonus,
        finalPts,
      };
    });

    return {
      ...slot,
      isCaptain,
      pointsEarned: subtotal,
      matchLogs,
    };
  });

  return {
    ...roster,
    boosterAssignments,
    slots: detailedSlots,
  };
}

function resolveDraftCutoff(
  tournament: typeof tournaments.$inferSelect,
  localMatches: ReadonlyArray<{ status: string; scheduledAt: string }>,
  results: Awaited<ReturnType<typeof getCitoRomanImperiumResults>>
) {
  const feedMatches = results.state === "ready"
    ? results.matches.map(({ status, startsAt }) => ({ status, scheduledAt: startsAt }))
    : [];
  return getFantasyDraftClosesAt(tournament, [...localMatches, ...feedMatches]);
}

export async function loadDraftCutoff(tournament: typeof tournaments.$inferSelect) {
  const testClosesAt = getDraftTestClosesAt(tournament, process.env.FANTASY_DRAFT_TEST_WINDOW);
  if (testClosesAt !== null) return testClosesAt;

  const withoutFixtures = getFantasyDraftClosesAt(tournament, []);
  if (withoutFixtures === 0) return 0;

  const [localMatches, results] = await Promise.all([
    db.select({ status: matches.status, scheduledAt: matches.scheduledAt })
      .from(matches)
      .where(eq(matches.tournamentId, tournament.id)),
    getCitoRomanImperiumResults(tournament.hltvId),
  ]);
  return resolveDraftCutoff(tournament, localMatches, results);
}

type LocalMatch = typeof matches.$inferSelect;

function matchSyncFieldsDiffer(local: LocalMatch, row: CitoMatchSyncRow): boolean {
  return (
    local.stage !== row.stage ||
    local.bestOf !== row.bestOf ||
    local.mapName !== row.mapName ||
    local.teamAId !== row.teamAId ||
    local.teamBId !== row.teamBId ||
    local.teamALabel !== row.teamALabel ||
    local.teamBLabel !== row.teamBLabel ||
    local.scoreA !== row.scoreA ||
    local.scoreB !== row.scoreB ||
    local.roundsA !== row.roundsA ||
    local.roundsB !== row.roundsB ||
    local.winnerTeamId !== row.winnerTeamId ||
    local.status !== row.status ||
    local.scheduledAt !== row.scheduledAt
  );
}

function errorHasDatabaseCode(error: unknown, code: string): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth += 1) {
    const candidate = current as { code?: unknown; cause?: unknown };
    if (candidate.code === code) return true;
    current = candidate.cause;
  }
  return false;
}

async function syncCitoDataToDatabase(
  tournament: typeof tournaments.$inferSelect,
  allTeams: Array<typeof teams.$inferSelect>,
  results: CitoResults
): Promise<void> {
  if (results.state !== "ready" || results.eventHltvId !== tournament.hltvId) return;
  try {
    await ensureFantasyBoosterSchema();
    const teamIndex = buildCitoTeamIndex(allTeams);
    const feedRows = buildCitoMatchSyncRows(results, teamIndex);
    if (feedRows.length === 0) return;

    const localMatches = await db
      .select()
      .from(matches)
      .where(eq(matches.tournamentId, tournament.id));
    const byHltvId = new Map<number, LocalMatch>();
    for (const match of localMatches) {
      if (match.hltvMatchId !== null && !byHltvId.has(match.hltvMatchId)) {
        byHltvId.set(match.hltvMatchId, match);
      }
    }

    for (const row of feedRows) {
      const existing = byHltvId.get(row.hltvMatchId);
      if (!existing) {
        try {
          const [inserted] = await db
            .insert(matches)
            .values({ tournamentId: tournament.id, ...row })
            .returning();
          if (inserted) byHltvId.set(row.hltvMatchId, inserted);
        } catch (error) {
          if (!errorHasDatabaseCode(error, "23505")) throw error;
        }
        continue;
      }
      if (!matchSyncFieldsDiffer(existing, row)) continue;
      await db.update(matches).set(row).where(eq(matches.id, existing.id));
      byHltvId.set(row.hltvMatchId, { ...existing, ...row });
    }

    const feedIds = new Set(feedRows.map((row) => row.hltvMatchId));
    const staleMatches = localMatches.filter((match) => match.hltvMatchId === null || !feedIds.has(match.hltvMatchId));
    if (staleMatches.length > 0) {
      const staleIds = staleMatches.map((match) => match.id as number);
      const [statRows, mapRows, boosterRows] = await Promise.all([
        db.select({ matchId: matchPlayerStats.matchId }).from(matchPlayerStats).where(inArray(matchPlayerStats.matchId, staleIds)),
        db.select({ matchId: matchMapPlayerStats.matchId }).from(matchMapPlayerStats).where(inArray(matchMapPlayerStats.matchId, staleIds)),
        db.select({ matchId: fantasyBoosterAssignments.matchId }).from(fantasyBoosterAssignments).where(inArray(fantasyBoosterAssignments.matchId, staleIds)),
      ]);
      const referencedMatchIds = new Set([
        ...statRows.map((row) => row.matchId),
        ...mapRows.map((row) => row.matchId),
        ...boosterRows.map((row) => row.matchId),
      ]);
      for (const match of staleMatches) {
        if (!referencedMatchIds.has(match.id)) {
          await db.delete(matches).where(eq(matches.id, match.id));
        }
      }
    }

    const scoreboard = buildMatchScoreboard(tournament, [], results);
    const standings = buildGroupStandings(allTeams, scoreboard);
    if (!standings) return;
    for (const standing of standings) {
      const team = allTeams.find((candidate) => candidate.id === standing.teamId);
      if (!team) continue;
      if (
        team.wins === standing.wins &&
        team.losses === standing.losses &&
        team.roundDiff === standing.roundDiff &&
        team.points === standing.points
      ) {
        continue;
      }
      await db
        .update(teams)
        .set({
          wins: standing.wins,
          losses: standing.losses,
          roundDiff: standing.roundDiff,
          points: standing.points,
        })
        .where(eq(teams.id, standing.teamId));
    }
  } catch (error) {
    console.error("Cito sync failed:", error);
  }
}

export async function getFullTournamentPayload() {
  const tournament = await getMainTournament();
  if (!tournament) return null;

  const allTeams = await db
    .select()
    .from(teams)
    .where(eq(teams.tournamentId, tournament.id))
    .orderBy(desc(teams.points), desc(teams.roundDiff), asc(teams.hltvRank));

  const teamById = new Map(allTeams.map((t) => [t.id, t]));

  const allPlayers = await db
    .select()
    .from(players)
    .where(eq(players.tournamentId, tournament.id))
    .orderBy(desc(players.price), desc(players.rating));

  const allRosters = await db
    .select({ id: fantasyRosters.id, isComplete: fantasyRosters.isComplete })
    .from(fantasyRosters)
    .where(eq(fantasyRosters.tournamentId, tournament.id));

  const completeCount = Math.max(
    1,
    allRosters.filter((r) => r.isComplete).length || allRosters.length
  );

  const rosterPicks = await db
    .select({ playerId: fantasyRosterPlayers.playerId })
    .from(fantasyRosterPlayers)
    .innerJoin(
      fantasyRosters,
      eq(fantasyRosterPlayers.rosterId, fantasyRosters.id)
    )
    .where(eq(fantasyRosters.tournamentId, tournament.id));

  const pickCounts = new Map<number, number>();
  for (const rp of rosterPicks) {
    pickCounts.set(rp.playerId, (pickCounts.get(rp.playerId) ?? 0) + 1);
  }

  const enrichedPlayers = allPlayers.map((p) => {
    const t = teamById.get(p.teamId);
    const picks = pickCounts.get(p.id) ?? 0;
    return {
      ...p,
      teamCode: t?.code ?? "TBD",
      teamName: t?.name ?? "TBD",
      teamCountry: t?.country ?? "WORLD",
      teamColor: t?.primaryColor ?? "#2d6da3",
      teamSecondaryColor: t?.secondaryColor ?? "#4b8bc7",
      groupName: t?.groupName ?? "Group A",
      hltvRank: t?.hltvRank ?? null,
      vrsRank: t?.vrsRank ?? null,
      pickCount: picks,
      pickPct:
        allRosters.length > 0
          ? Number(((picks / completeCount) * 100).toFixed(1))
          : 0,
    };
  });

  const [leaderboard, citoResults] = await Promise.all([
    getLeaderboardData(tournament.id),
    getCitoRomanImperiumResults(tournament.hltvId),
  ]);

  await syncCitoDataToDatabase(tournament, allTeams, citoResults);

  const allMatches = await db
    .select()
    .from(matches)
    .where(eq(matches.tournamentId, tournament.id))
    .orderBy(asc(matches.id));

  const enrichedMatches = allMatches.map((m) => {
    const tA = m.teamAId ? teamById.get(m.teamAId) : undefined;
    const tB = m.teamBId ? teamById.get(m.teamBId) : undefined;
    return {
      ...m,
      teamA: tA
        ? {
            id: tA.id,
            code: tA.code,
            name: tA.name,
            country: tA.country,
            primaryColor: tA.primaryColor,
            secondaryColor: tA.secondaryColor,
            hltvRank: tA.hltvRank,
          }
        : null,
      teamB: tB
        ? {
            id: tB.id,
            code: tB.code,
            name: tB.name,
            country: tB.country,
            primaryColor: tB.primaryColor,
            secondaryColor: tB.secondaryColor,
            hltvRank: tB.hltvRank,
          }
        : null,
    };
  });

  const scoreboard = buildMatchScoreboard(tournament, enrichedMatches, citoResults);
  const groupStandings = buildGroupStandings(allTeams, scoreboard);
  let teamsPayload = allTeams;
  if (groupStandings && groupStandings.length > 0) {
    const standingByTeamId = new Map(groupStandings.map((row) => [row.teamId, row]));
    const orderByTeamId = new Map(groupStandings.map((row, index) => [row.teamId, index]));
    teamsPayload = allTeams
      .map((team) => {
        const standing = standingByTeamId.get(team.id);
        return standing
          ? {
              ...team,
              wins: standing.wins,
              losses: standing.losses,
              roundDiff: standing.roundDiff,
              points: standing.points,
            }
          : team;
      })
      .sort((a, b) => {
        const orderA = orderByTeamId.get(a.id);
        const orderB = orderByTeamId.get(b.id);
        if (orderA !== undefined && orderB !== undefined) return orderA - orderB;
        if (orderA !== undefined) return -1;
        if (orderB !== undefined) return 1;
        return 0;
      });
  }

  const now = Date.now();
  const draftTestClosesAt = getDraftTestClosesAt(tournament, process.env.FANTASY_DRAFT_TEST_WINDOW, now);
  const draftClosesAt = draftTestClosesAt ?? resolveDraftCutoff(tournament, allMatches, citoResults);
  return {
    tournament,
    draftClosesAt,
    draftTestClosesAt,
    draftClosed: draftClosesAt !== null && draftClosesAt <= now,
    participantCount: allRosters.length,
    teams: teamsPayload,
    players: enrichedPlayers,
    matches: enrichedMatches,
    leaderboard,
  };
}
