import { ROLE_POINTS } from "./constants";

export interface FantasyRoleMetrics {
  roundsPlayed?: number;
  duels?: import('./round-analysis').Duels;
  source?: 'cito'|'demo'|'manual';
  refreshed?: number;
  unavailable?: string[];
  mapDetails?: Record<number, import('./round-analysis').Extra>;
  firstDeaths?: number;
  supportRounds?: number;
  headshots?: number;
  smgKills?: number;
  shotgunKills?: number;
  tRating?: number;
  ctRating?: number;
}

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

type RoleResult = { points: number; tier: "major" | "minor" | "penalty" | "none"; reason: string };

export function evaluateHltvRoleBonus(
  role: string,
  stat: StatLineInput,
  metrics: FantasyRoleMetrics | null | undefined,
  match: { won: boolean | null; bestOf: number; scoreA: number; scoreB: number; roundsA: number; roundsB: number }
): RoleResult {
  const missing: RoleResult = { points: 0, tier: "none", reason: "Sem dados para avaliar a role" };
  const required: Record<string,string>={'Main AWP':'awpKills','Multi Fragger':'multiKills','Entry Fragger':'firstKills','Stathunter':'rating','Noob':'rating'};
  if(metrics?.unavailable?.includes(required[role])) return missing;
  const result = (tier: keyof typeof ROLE_POINTS, reason: string): RoleResult => ({ points: ROLE_POINTS[tier], tier, reason });
  const bounds = (value: number | undefined, major: number, minor: number, unit: string, lower = false): RoleResult => {
    if (value === undefined || !Number.isFinite(value)) return missing;
    return result(
      (lower ? value < major : value > major) ? "major" : (lower ? value <= minor : value >= minor) ? "minor" : "penalty",
      `${value.toFixed(2)} ${unit}`
    );
  };
  const rounds = metrics?.roundsPlayed ?? 0;
  const rate = (value: number | undefined, total: number) => value !== undefined && total > 0 ? value / total : undefined;
  const percentage = (value: number | undefined, total: number) => value !== undefined && total > 0 ? (value * 100) / total : undefined;
  const rating = Number(stat.rating.toFixed(2));

  switch (role) {
    case "Main AWP": return bounds(rate(stat.awpKills, rounds), 0.35, 0.20, "kills com AWP/ronda");
    case "Support": return bounds(percentage(metrics?.supportRounds, rounds), 25, 17, "% de rondas de suporte");
    case "Attacker": return bounds(metrics?.tRating, 1.30, 0.90, "Rating T");
    case "Stathunter": return bounds(rating, 1.30, 1.00, "Rating");
    case "Entry Fragger": return bounds(rate(stat.openingKills, rounds), 0.15, 0.08, "primeiras kills/ronda");
    case "Camper": return bounds(rate(stat.deaths, rounds), 0.55, 0.65, "mortes/ronda", true);
    case "Defender": return bounds(metrics?.ctRating, 1.35, 1.00, "Rating CT");
    case "HS Machine": return bounds(percentage(metrics?.headshots, stat.kills), 60, 50, "% de headshots");
    case "Noob": return bounds(rating, 0.85, 1.12, "Rating", true);
    case "Multi Fragger": return bounds(percentage(stat.multiKills, rounds), 20, 14, "% de rondas com várias kills");
    case "Eco Friendly": {
      const kills = metrics?.smgKills !== undefined && metrics?.shotgunKills !== undefined
        ? metrics.smgKills + metrics.shotgunKills
        : undefined;
      return bounds(rate(kills, rounds), 0.07, 0.02, "kills com SMG ou shotgun/ronda");
    }
    case "Leader": {
      if (match.won === null) return missing;
      if (!match.won) return result("penalty", "Derrota");
      if (match.bestOf === 1) {
        const winningRounds = Math.max(match.roundsA, match.roundsB, match.scoreA, match.scoreB);
        if (winningRounds < 13) return missing;
        return winningRounds > 13 ? result("minor", "Vitória no prolongamento") : result("major", "Vitória no tempo regulamentar");
      }
      if (match.bestOf === 3 || match.bestOf === 5) {
        if (Math.max(match.scoreA, match.scoreB) !== (match.bestOf + 1) / 2) return missing;
        return Math.min(match.scoreA, match.scoreB) === 0
          ? result("major", "Vitória sem perder mapas")
          : result("minor", "Vitória com mapas perdidos");
      }
      return missing;
    }
    default: return missing;
  }
}

export function evaluateLegacyRoleBonus(role: string, stat: StatLineInput, won: boolean): RoleResult {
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
