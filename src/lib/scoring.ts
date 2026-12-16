export interface StatLineInput {
  kills: number;
  deaths: number;
  assists: number;
  flashAssists: number;
  adr: number;
  kast: number;
  rating: number;
  openingKills: number;
  awpKills: number;
  clutches: number;
  multiKills: number;
}

export interface MatchContextInput {
  bestOf: number;
  won: boolean;
  isSweep: boolean; // 2-0 win or 0-2 loss in Bo3
  isUnderdogWin: boolean;
}

export interface BasePointsDetail {
  ratingPts: number;
  teamResultPts: number;
  sweepPts: number;
  clutchPts: number;
  total: number;
}

/**
 * HLTV-authentic per-match Fantasy base scoring:
 * - Rating 2.1: round((rating - 1.00) * 50)
 * - Match Win / Loss: +6 / -3
 * - Bo3 Sweep bonus/penalty (2-0 / 0-2): +3 / -2
 * - Clutches won: +2 each
 */
export function calculateMatchBasePoints(
  stat: StatLineInput,
  ctx: MatchContextInput
): BasePointsDetail {
  const ratingPts = Math.round((stat.rating - 1.0) * 50);
  const teamResultPts = ctx.won ? 6 : -3;
  const sweepPts =
    ctx.bestOf >= 3 && ctx.isSweep ? (ctx.won ? 3 : -2) : 0;
  const clutchPts = Math.max(0, stat.clutches) * 2;
  const total = ratingPts + teamResultPts + sweepPts + clutchPts;

  return { ratingPts, teamResultPts, sweepPts, clutchPts, total };
}

export function evaluateRoleBonus(
  role: string,
  stat: StatLineInput,
  won: boolean
): { points: number; tier: "major" | "minor" | "none"; reason: string } {
  switch (role) {
    case "Main AWP":
      if (stat.awpKills >= 8)
        return { points: 5, tier: "major", reason: `${stat.awpKills} AWP kills` };
      if (stat.awpKills >= 4)
        return { points: 2, tier: "minor", reason: `${stat.awpKills} AWP kills` };
      return { points: 0, tier: "none", reason: `${stat.awpKills} AWP kills` };

    case "Entry Fragger":
      if (stat.openingKills >= 4)
        return { points: 5, tier: "major", reason: `${stat.openingKills} opening kills` };
      if (stat.openingKills >= 2)
        return { points: 2, tier: "minor", reason: `${stat.openingKills} opening kills` };
      return { points: 0, tier: "none", reason: `${stat.openingKills} opening kills` };

    case "Fragger":
      if (stat.adr >= 90 || stat.multiKills >= 5)
        return { points: 5, tier: "major", reason: `${stat.adr.toFixed(1)} ADR / ${stat.multiKills} MK` };
      if (stat.adr >= 78)
        return { points: 2, tier: "minor", reason: `${stat.adr.toFixed(1)} ADR` };
      return { points: 0, tier: "none", reason: `${stat.adr.toFixed(1)} ADR` };

    case "Support":
      if (stat.assists >= 6 || stat.flashAssists >= 3)
        return { points: 5, tier: "major", reason: `${stat.assists}A / ${stat.flashAssists}FA` };
      if (stat.kast >= 75)
        return { points: 2, tier: "minor", reason: `${stat.kast.toFixed(1)}% KAST` };
      return { points: 0, tier: "none", reason: `${stat.assists}A` };

    case "Clutch":
      if (stat.clutches >= 1)
        return { points: 5, tier: "major", reason: `${stat.clutches} clutch(es)` };
      if (stat.deaths <= 14 && stat.rating >= 1.05)
        return { points: 2, tier: "minor", reason: `${stat.deaths}D & ${stat.rating.toFixed(2)}` };
      return { points: 0, tier: "none", reason: "0 clutches" };

    case "IGL":
      if (won && stat.rating >= 0.95)
        return { points: 5, tier: "major", reason: `Vitória + ${stat.rating.toFixed(2)}` };
      if (stat.assists >= 5)
        return { points: 2, tier: "minor", reason: `${stat.assists} assists` };
      return { points: 0, tier: "none", reason: won ? "Rating < 0.95" : "Derrota" };

    case "Lurker":
      if (stat.kast >= 78 && stat.openingKills <= 1)
        return { points: 5, tier: "major", reason: `${stat.kast.toFixed(1)}% KAST` };
      if (stat.rating >= 1.1)
        return { points: 2, tier: "minor", reason: `${stat.rating.toFixed(2)} Rating` };
      return { points: 0, tier: "none", reason: `${stat.kast.toFixed(1)}% KAST` };

    case "Defender":
      if (stat.kills >= 18 && stat.deaths <= 13)
        return { points: 5, tier: "major", reason: `${stat.kills}-${stat.deaths}` };
      if (stat.kills - stat.deaths >= 3)
        return { points: 2, tier: "minor", reason: `K/D +${stat.kills - stat.deaths}` };
      return { points: 0, tier: "none", reason: `${stat.kills}-${stat.deaths}` };

    default:
      return { points: 0, tier: "none", reason: "—" };
  }
}

export function evaluateBoosterBonus(
  boosterId: string | null | undefined,
  stat: StatLineInput,
  ctx: MatchContextInput,
  basePts: BasePointsDetail,
  rolePts: number
): number {
  if (!boosterId) return 0;
  switch (boosterId) {
    case "DOUBLE_RATING":
      return basePts.ratingPts > 0 ? Math.round(basePts.ratingPts * 0.5) : 0;
    case "INSURANCE": {
      const subtotal = basePts.total + rolePts;
      return subtotal < 0 ? Math.abs(subtotal) : 0;
    }
    case "PISTOL_KING":
      return ctx.won ? 5 : 0;
    case "UNDERDOG":
      return ctx.won && ctx.isUnderdogWin ? 6 : 0;
    case "KAST_WALL":
      return stat.kast >= 76 ? 4 : 0;
    default:
      return 0;
  }
}

/**
 * Generates realistic CS2 player stats for an Admin quick-simulate button
 * so tournament organizers can test Fantasy scoring in 1 click.
 */
export function generateRealisticMatchStats(
  teamAPlayers: { id: number; primaryRole: string; rating: number }[],
  teamBPlayers: { id: number; primaryRole: string; rating: number }[],
  scoreA: number,
  scoreB: number,
  bestOf: number
): {
  roundsA: number;
  roundsB: number;
  stats: (StatLineInput & { playerId: number; teamSide: "A" | "B" })[];
} {
  const aWon = scoreA > scoreB;
  let roundsA = scoreA;
  let roundsB = scoreB;

  if (bestOf >= 3 && scoreA <= 2 && scoreB <= 2) {
    const maps = scoreA + scoreB;
    roundsA = scoreA * 13 + (maps - scoreA) * 9;
    roundsB = scoreB * 13 + (maps - scoreB) * 8;
  } else if (scoreA === 0 && scoreB === 0) {
    roundsA = 13;
    roundsB = 9;
  }

  const totalRounds = Math.max(14, roundsA + roundsB);
  const diff = (roundsA - roundsB) / totalRounds;

  const buildSide = (
    roster: { id: number; primaryRole: string; rating: number }[],
    side: "A" | "B",
    won: boolean,
    signedDiff: number
  ) => {
    const wonRounds = side === "A" ? roundsA : roundsB;
    return roster.map((p, idx) => {
      const jitter = (Math.sin(p.id * 17.3 + totalRounds + idx * 5.1) * 0.16);
      const roleMult =
        p.primaryRole === "AWPer"
          ? 1.06
          : p.primaryRole === "IGL"
          ? 0.91
          : p.primaryRole === "Support"
          ? 0.95
          : 1.01;
      const rating = Number(
        Math.max(
          0.42,
          Math.min(2.05, p.rating * roleMult + signedDiff * 0.55 + jitter)
        ).toFixed(2)
      );
      const kills = Math.max(
        3,
        Math.round(totalRounds * (0.48 + (rating - 0.75) * 0.42))
      );
      const deaths = Math.max(
        4,
        Math.round(totalRounds * (0.78 - (rating - 0.85) * 0.28) + (won ? -1 : 1))
      );
      const assists = Math.max(
        1,
        Math.round(
          (totalRounds / 6) *
            (p.primaryRole === "Support" || p.primaryRole === "IGL" ? 1.55 : 1.0)
        )
      );
      const flashAssists =
        p.primaryRole === "Support"
          ? Math.max(1, Math.round(wonRounds / 4))
          : Math.max(0, Math.round(Math.abs(jitter) * 10));
      const adr = Number(
        Math.max(38, Math.min(132, 48 + rating * 31 + jitter * 18)).toFixed(1)
      );
      const kast = Number(
        Math.max(42, Math.min(96, 52 + rating * 18 + (won ? 5 : -4))).toFixed(1)
      );
      const openingKills =
        p.primaryRole === "Entry"
          ? Math.max(1, Math.round(kills * 0.22))
          : p.primaryRole === "AWPer"
          ? Math.max(1, Math.round(kills * 0.18))
          : Math.max(0, Math.round(kills * 0.1));
      const awpKills =
        p.primaryRole === "AWPer" ? Math.max(2, Math.round(kills * 0.48)) : 0;
      const clutches = rating >= 1.25 && idx % 2 === 0 ? 1 : 0;
      const multiKills = Math.max(0, Math.round(kills / 4.2));

      return {
        playerId: p.id,
        teamSide: side,
        kills,
        deaths,
        assists,
        flashAssists,
        adr,
        kast,
        rating,
        openingKills,
        awpKills,
        clutches,
        multiKills,
      };
    });
  };

  return {
    roundsA,
    roundsB,
    stats: [
      ...buildSide(teamAPlayers, "A", aWon, diff),
      ...buildSide(teamBPlayers, "B", !aWon, -diff),
    ],
  };
}
