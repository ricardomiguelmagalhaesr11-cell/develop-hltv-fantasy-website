import {
  DEFAULT_PRICING_CONFIG,
  type PriceBreakdown,
  type PricingConfig,
} from "@/db/schema";

export interface PricingPlayerInput {
  id: number;
  nickname: string;
  teamId: number;
  teamCode: string;
  teamName: string;
  groupName: string;
  hltvRank: number | null;
  vrsRank: number | null;
  primaryRole: string;
  rating: number;
  adr: number;
  kast: number;
  priceOverride: number | null;
  isTba?: boolean;
}

export interface PricedPlayerResult {
  id: number;
  basePrice: number;
  price: number;
  expectedPoints: number;
  breakdown: PriceBreakdown;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function roundToThousand(v: number): number {
  return Math.round(v / 1000) * 1000;
}

/**
 * Transparent, balanced HLTV-style Fantasy Pricing Engine.
 * Combines 4 normalized factors (Rating 2.1, Team HLTV/VRS Strength, ADR+KAST,
 * and Role/Stage factor), then maps the tournament pool smoothly around
 * `targetAvg` inside `[minPrice, maxPrice]` so a 5-player roster at a $1,000,000
 * cap forces real trade-offs (stars + mid-tier + value picks).
 */
export function calculateTournamentPrices(
  inputs: PricingPlayerInput[],
  rawConfig?: Partial<PricingConfig>
): PricedPlayerResult[] {
  const cfg: PricingConfig = {
    ...DEFAULT_PRICING_CONFIG,
    ...rawConfig,
  };

  if (inputs.length === 0) return [];

  const totalWeight =
    Math.max(0.01, cfg.wRating + cfg.wTeamRank + cfg.wAdrKast + cfg.wRoleStage);
  const wr = cfg.wRating / totalWeight;
  const wt = cfg.wTeamRank / totalWeight;
  const wa = cfg.wAdrKast / totalWeight;
  const ws = cfg.wRoleStage / totalWeight;

  const scored = inputs.map((p) => {
    // Effective rank blends HLTV and VRS (unranked treated as 320)
    const effectiveRank =
      p.hltvRank && p.vrsRank
        ? Math.round(p.hltvRank * 0.65 + p.vrsRank * 0.35)
        : p.hltvRank ?? p.vrsRank ?? 320;

    // 1. Rating 2.1 normalized (0.88 -> 0.0, 1.24 -> 1.0)
    const ratingNorm = clamp((p.rating - 0.88) / 0.36, -0.15, 1.2);

    // 2. Team Rank log-compressed (Top #25 -> 1.0, #320 -> 0.0)
    const clampedRank = clamp(effectiveRank, 20, 340);
    const teamRankNorm = clamp(
      1 - (Math.log(clampedRank) - Math.log(25)) / (Math.log(320) - Math.log(25)),
      0,
      1.05
    );

    // 3. ADR & KAST normalized
    const adrNorm = clamp((p.adr - 60) / 28, -0.1, 1.15);
    const kastNorm = clamp((p.kast - 64) / 13, -0.1, 1.15);
    const adrKastNorm = adrNorm * 0.58 + kastNorm * 0.42;

    // 4. Role & Stage adjustment
    let roleAdj = 0;
    if (p.primaryRole === "AWPer") roleAdj = cfg.awpStarBonus;
    else if (p.primaryRole === "IGL") roleAdj = cfg.iglSupportPenalty;
    else if (p.primaryRole === "Support") roleAdj = cfg.iglSupportPenalty * 0.65;
    else if (p.primaryRole === "Entry") roleAdj = cfg.awpStarBonus * 0.35;

    let stageAdj = 0;
    if (p.groupName === "Playoffs") stageAdj = cfg.highSeedBonus;
    else if (p.groupName === "Group A") stageAdj = 0.02; // 5 Bo1s guaranteed vs 4 in Group B

    const tbaPenalty = p.isTba ? -0.18 : 0;
    const roleStageNorm = clamp(0.5 + roleAdj * 4.5 + stageAdj * 4 + tbaPenalty, 0, 1);

    const composite =
      ratingNorm * wr +
      teamRankNorm * wt +
      adrKastNorm * wa +
      roleStageNorm * ws;

    return {
      player: p,
      effectiveRank,
      ratingNorm,
      teamRankNorm,
      adrKastNorm,
      roleStageNorm,
      composite,
    };
  });

  const meanComp =
    scored.reduce((acc, s) => acc + s.composite, 0) / scored.length;
  const variance =
    scored.reduce((acc, s) => acc + Math.pow(s.composite - meanComp, 2), 0) /
    scored.length;
  const stdComp = Math.max(0.08, Math.sqrt(variance));

  const halfSpan = (cfg.maxPrice - cfg.minPrice) / 2;

  // Map composite via smooth z-score around targetAvg, keeping extremes strictly inside [minPrice, maxPrice]
  return scored.map((s) => {
    const z = (s.composite - meanComp) / stdComp;
    // Compress slightly beyond ±2.1 sigma so top stars hit ~$236k-$242k and lowest underdogs ~$158k-$165k
    const shaped = Math.tanh(z / 2.25) * 1.12;
    const rawPrice = cfg.targetAvg + shaped * halfSpan;
    const basePrice = roundToThousand(
      clamp(rawPrice, cfg.minPrice, cfg.maxPrice)
    );
    const price =
      s.player.priceOverride != null
        ? roundToThousand(clamp(s.player.priceOverride, 100000, 350000))
        : basePrice;

    // Decompose dollar delta vs targetAvg proportionally for transparent UI breakdown
    const totalDelta = basePrice - cfg.targetAvg;
    const ratingDev = (s.ratingNorm - 0.5) * wr;
    const teamDev = (s.teamRankNorm - 0.45) * wt;
    const adrDev = (s.adrKastNorm - 0.5) * wa;
    const roleDev = (s.roleStageNorm - 0.5) * ws;
    const devSum =
      Math.abs(ratingDev) +
        Math.abs(teamDev) +
        Math.abs(adrDev) +
        Math.abs(roleDev) || 1;

    const ratingDelta = roundToThousand((ratingDev / devSum) * Math.abs(totalDelta) * 1.4);
    const teamDelta = roundToThousand((teamDev / devSum) * Math.abs(totalDelta) * 1.4);
    const adrKastDelta = roundToThousand((adrDev / devSum) * Math.abs(totalDelta) * 1.4);
    const roleStageDelta = totalDelta - (ratingDelta + teamDelta + adrKastDelta);

    // Expected Fantasy pts per series/match (rating + win probability + small role bonus)
    const ratingPtsPerMatch = (s.player.rating - 1.0) * 50;
    const winProb = clamp(0.28 + s.teamRankNorm * 0.48, 0.22, 0.78);
    const winPts = winProb * 6 + (1 - winProb) * -3;
    const expectedRoleBonus =
      s.player.primaryRole === "AWPer" || s.player.primaryRole === "Entry"
        ? 2.8
        : s.player.primaryRole === "Support" || s.player.primaryRole === "IGL"
        ? 2.4
        : 2.2;
    const expectedPoints = Number(
      (ratingPtsPerMatch + winPts + expectedRoleBonus).toFixed(1)
    );

    // Value Index: expected points relative to price (higher = better bargain, baseline ~100)
    const expectedAtPrice = ((price - 160000) / 80000) * 15 - 2;
    const valueIndex = Math.round(100 + (expectedPoints - expectedAtPrice) * 6.5);

    return {
      id: s.player.id,
      basePrice,
      price,
      expectedPoints,
      breakdown: {
        ratingNorm: Number(s.ratingNorm.toFixed(3)),
        teamRankNorm: Number(s.teamRankNorm.toFixed(3)),
        adrKastNorm: Number(s.adrKastNorm.toFixed(3)),
        roleStageNorm: Number(s.roleStageNorm.toFixed(3)),
        composite: Number(s.composite.toFixed(3)),
        ratingDelta,
        teamDelta,
        adrKastDelta,
        roleStageDelta,
        expectedPts: expectedPoints,
        valueIndex,
        effectiveRank: s.effectiveRank,
      },
    };
  });
}

export interface PricingDiagnostics {
  min: number;
  max: number;
  avg: number;
  median: number;
  top5Cost: number;
  bottom5Cost: number;
  buckets: { label: string; count: number; min: number; max: number }[];
  teamAverages: {
    teamId: number;
    teamCode: string;
    teamName: string;
    groupName: string;
    hltvRank: number | null;
    avgPrice: number;
    totalPrice: number;
    maxPlayer: string;
    maxPrice: number;
  }[];
  sampleRosters: {
    title: string;
    subtitle: string;
    valid: boolean;
    totalCost: number;
    players: { nickname: string; teamCode: string; price: number }[];
  }[];
}

export function getPricingDiagnostics(
  inputs: PricingPlayerInput[],
  results: PricedPlayerResult[],
  budgetCap = 1000000
): PricingDiagnostics {
  const byId = new Map(results.map((r) => [r.id, r]));
  const combined = inputs
    .map((p) => ({ ...p, price: byId.get(p.id)?.price ?? 190000, valueIndex: byId.get(p.id)?.breakdown.valueIndex ?? 100 }))
    .sort((a, b) => b.price - a.price);

  const prices = combined.map((c) => c.price);
  const sum = prices.reduce((a, b) => a + b, 0);
  const avg = prices.length ? Math.round(sum / prices.length) : 0;
  const median = prices.length ? prices[Math.floor(prices.length / 2)] : 0;
  const top5Cost = prices.slice(0, 5).reduce((a, b) => a + b, 0);
  const bottom5Cost = prices.slice(-5).reduce((a, b) => a + b, 0);

  const bucketDefs = [
    { label: "$155k–$170k", min: 0, max: 170999 },
    { label: "$171k–$185k", min: 171000, max: 185999 },
    { label: "$186k–$200k", min: 186000, max: 200999 },
    { label: "$201k–$215k", min: 201000, max: 215999 },
    { label: "$216k–$230k", min: 216000, max: 230999 },
    { label: "$231k+", min: 231000, max: 999999 },
  ];

  const buckets = bucketDefs.map((b) => ({
    ...b,
    count: prices.filter((p) => p >= b.min && p <= b.max).length,
  }));

  const teamMap = new Map<number, typeof combined>();
  for (const c of combined) {
    const arr = teamMap.get(c.teamId) ?? [];
    arr.push(c);
    teamMap.set(c.teamId, arr);
  }

  const teamAverages = Array.from(teamMap.entries())
    .map(([teamId, list]) => {
      const sorted = [...list].sort((a, b) => b.price - a.price);
      const totalPrice = sorted.reduce((a, b) => a + b.price, 0);
      return {
        teamId,
        teamCode: sorted[0].teamCode,
        teamName: sorted[0].teamName,
        groupName: sorted[0].groupName,
        hltvRank: sorted[0].hltvRank,
        avgPrice: Math.round(totalPrice / sorted.length),
        totalPrice,
        maxPlayer: sorted[0].nickname,
        maxPrice: sorted[0].price,
      };
    })
    .sort((a, b) => b.avgPrice - a.avgPrice);

  const pickByNick = (nicks: string[]) =>
    nicks
      .map((n) => combined.find((c) => c.nickname.toLowerCase() === n.toLowerCase()))
      .filter((x): x is (typeof combined)[number] => Boolean(x))
      .map((x) => ({ nickname: x.nickname, teamCode: x.teamCode, price: x.price }));

  const makeSample = (title: string, subtitle: string, nicks: string[]) => {
    let list = pickByNick(nicks);
    if (list.length < 5 && combined.length >= 5) {
      list = combined.slice(0, 5).map((x) => ({ nickname: x.nickname, teamCode: x.teamCode, price: x.price }));
    }
    const totalCost = list.reduce((a, b) => a + b.price, 0);
    return {
      title,
      subtitle,
      valid: totalCost <= budgetCap && list.length === 5,
      totalCost,
      players: list,
    };
  };

  // Superteam (intentionally illegal to verify anti-stacking pricing)
  const superteamPlayers = (() => {
    const out: typeof combined = [];
    const counts = new Map<number, number>();
    for (const c of combined) {
      const cnt = counts.get(c.teamId) ?? 0;
      if (cnt < 2) {
        out.push(c);
        counts.set(c.teamId, cnt + 1);
      }
      if (out.length === 5) break;
    }
    return out.map((x) => ({ nickname: x.nickname, teamCode: x.teamCode, price: x.price }));
  })();

  const sampleRosters = [
    {
      title: "Superteam (Top 5 absolutos)",
      subtitle: "Deve ultrapassar o teto de $1M para garantir equilíbrio",
      valid: superteamPlayers.reduce((a, b) => a + b.price, 0) <= budgetCap,
      totalCost: superteamPlayers.reduce((a, b) => a + b.price, 0),
      players: superteamPlayers,
    },
    makeSample(
      "Equilibrada (2+2+1)",
      "1 estrela M80 + 1 estrela SAW + core Grupo A/B",
      ["Lake", "MUTiRiS", "Magic", "arrozdoce", "Hrdina"]
    ),
    makeSample(
      "Núcleo Português",
      "Aposta em SAW, RBLS, Famalicão e value pick",
      ["story", "krazy", "arrozdoce", "rafaxF", "ThozoR"]
    ),
    makeSample(
      "Stars & Underdogs",
      "Duas estrelas caras compensadas por value picks",
      ["Lake", "story", "swiz", "Nicke06", "certa1n"]
    ),
  ];

  return {
    min: prices[prices.length - 1] ?? 0,
    max: prices[0] ?? 0,
    avg,
    median,
    top5Cost,
    bottom5Cost,
    buckets,
    teamAverages,
    sampleRosters,
  };
}
