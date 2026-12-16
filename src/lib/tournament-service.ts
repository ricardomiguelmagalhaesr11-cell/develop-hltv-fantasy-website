import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  DEFAULT_PRICING_CONFIG,
  fantasyRosterPlayers,
  fantasyRosters,
  leagueMembers,
  matches,
  matchPlayerStats,
  players,
  teams,
  tournaments,
  users,
  type PricingConfig,
} from "@/db/schema";
import { MAIN_TOURNAMENT_HLTV_ID } from "./constants";
import { calculateTournamentPrices } from "./pricing";
import {
  calculateMatchBasePoints,
  evaluateBoosterBonus,
  evaluateRoleBonus,
} from "./scoring";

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

  for (const r of rosters) {
    const slots = rpByRoster.get(r.id) ?? [];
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
        const roleRes = evaluateRoleBonus(slot.assignedRole, s, won);
        const b1 =
          r.boosterOnePlayerId === slot.playerId
            ? evaluateBoosterBonus(
                r.boosterOne,
                s,
                { bestOf: m.bestOf, won, isSweep, isUnderdogWin },
                baseDetail,
                roleRes.points
              )
            : 0;
        const b2 =
          r.boosterTwoPlayerId === slot.playerId
            ? evaluateBoosterBonus(
                r.boosterTwo,
                s,
                { bestOf: m.bestOf, won, isSweep, isUnderdogWin },
                baseDetail,
                roleRes.points
              )
            : 0;

        let matchTotal = baseDetail.total + roleRes.points + b1 + b2;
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
  const [roster] = await db
    .select({
      id: fantasyRosters.id,
      tournamentId: fantasyRosters.tournamentId,
      userId: fantasyRosters.userId,
      username: users.username,
      country: users.country,
      name: fantasyRosters.name,
      totalSpent: fantasyRosters.totalSpent,
      totalPoints: fantasyRosters.totalPoints,
      lastDelta: fantasyRosters.lastDelta,
      captainPlayerId: fantasyRosters.captainPlayerId,
      boosterOne: fantasyRosters.boosterOne,
      boosterOnePlayerId: fantasyRosters.boosterOnePlayerId,
      boosterTwo: fantasyRosters.boosterTwo,
      boosterTwoPlayerId: fantasyRosters.boosterTwoPlayerId,
      isComplete: fantasyRosters.isComplete,
      updatedAt: fantasyRosters.updatedAt,
    })
    .from(fantasyRosters)
    .innerJoin(users, eq(fantasyRosters.userId, users.id))
    .where(eq(fantasyRosters.id, rosterId))
    .limit(1);

  if (!roster) return null;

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
      const role = evaluateRoleBonus(slot.assignedRole, stat, won);
      const b1 =
        roster.boosterOnePlayerId === slot.playerId
          ? evaluateBoosterBonus(
              roster.boosterOne,
              stat,
              { bestOf: match.bestOf, won, isSweep, isUnderdogWin },
              base,
              role.points
            )
          : 0;
      const b2 =
        roster.boosterTwoPlayerId === slot.playerId
          ? evaluateBoosterBonus(
              roster.boosterTwo,
              stat,
              { bestOf: match.bestOf, won, isSweep, isUnderdogWin },
              base,
              role.points
            )
          : 0;

      const preCap = base.total + role.points + b1 + b2;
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
        boosterPts: b1 + b2,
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
    slots: detailedSlots,
  };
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

  const leaderboard = await getLeaderboardData(tournament.id);

  return {
    tournament,
    participantCount: allRosters.length,
    teams: allTeams,
    players: enrichedPlayers,
    matches: enrichedMatches,
    leaderboard,
  };
}
